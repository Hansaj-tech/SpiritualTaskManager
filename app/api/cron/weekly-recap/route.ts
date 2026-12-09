import { NextRequest, NextResponse } from 'next/server'
import { adminDb, adminMessaging } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { format, subDays } from 'date-fns'

// Vercel Cron: every Monday, 09:00 UTC — see vercel.json.
// Recaps the Monday-Sunday week that just ended, personalized per user.
// Skipped on the 1st of the month: that's the one day this can land on the
// same run as the monthly-report cron (day-of-month 1 can fall on a Monday),
// which would otherwise double-push. Any other Monday is at least a few days
// clear of the 1st, which is just normal weekly cadence, not a pile-up.
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization') ?? ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const today = new Date()
    if (today.getDate() === 1) {
      return NextResponse.json({ success: true, sent: 0, skipped: 'same-day-as-monthly-report' })
    }

    const weekEnd = subDays(today, 1) // yesterday — Sunday, since this runs Mondays
    const weekStart = subDays(weekEnd, 6) // Monday
    const priorWeekEnd = subDays(weekStart, 1)
    const priorWeekStart = subDays(priorWeekEnd, 6)

    const weekStartKey = format(weekStart, 'yyyy-MM-dd')
    const weekEndKey = format(weekEnd, 'yyyy-MM-dd')
    const priorWeekStartKey = format(priorWeekStart, 'yyyy-MM-dd')

    const usersSnap = await adminDb().collection('users').get()

    const results = await Promise.all(
      usersSnap.docs.map(async (userDoc) => {
        const user = userDoc.data()
        const tokens = user.fcmTokens as string[] | undefined
        if (!tokens?.length) return null

        const logsSnap = await adminDb()
          .collection('users')
          .doc(userDoc.id)
          .collection('activityLogs')
          .where('date', '>=', priorWeekStartKey)
          .where('date', '<=', weekEndKey)
          .get()

        let thisWeek = 0
        let priorWeek = 0
        for (const logDoc of logsSnap.docs) {
          const data = logDoc.data()
          const points = (data.totalPoints as number | undefined) ?? 0
          if ((data.date as string) >= weekStartKey) thisWeek += points
          else priorWeek += points
        }

        if (thisWeek === 0) return null // nothing done — skip rather than nag

        const streak = (user.streak as number | undefined) ?? 0
        const body = recapBody(thisWeek, priorWeek, streak)

        const result = await adminMessaging().sendEachForMulticast({
          tokens,
          notification: { title: 'Your week in review', body },
        })

        const stale = tokens.filter(
          (_, idx) =>
            !result.responses[idx].success &&
            result.responses[idx].error?.code === 'messaging/registration-token-not-registered'
        )

        return { ref: userDoc.ref, sent: result.successCount, stale }
      })
    )

    let sent = 0
    const batch = adminDb().batch()
    let hasStaleUpdates = false
    for (const r of results) {
      if (!r) continue
      sent += r.sent
      if (r.stale.length) {
        batch.update(r.ref, { fcmTokens: FieldValue.arrayRemove(...r.stale) })
        hasStaleUpdates = true
      }
    }
    if (hasStaleUpdates) await batch.commit()

    return NextResponse.json({ success: true, sent })
  } catch (err) {
    console.error('weekly-recap cron error:', err)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}

// Mirrors the two copy variants already previewed to the user: an "up"
// (or steady/first-week) framing with streak + comparison, and a gentler
// no-comparison framing when the week fell short of the one before it.
function recapBody(thisWeek: number, priorWeek: number, streak: number): string {
  const line1 = `${thisWeek} Rajipo earned this week`
  if (priorWeek > 0 && thisWeek < priorWeek) {
    return `${line1}\nKeep going — every practice counts`
  }
  const streakPart = streak >= 2 ? `${streak}-day streak` : null
  const comparePart = priorWeek > 0 ? `up from ${priorWeek} last week` : null
  const tail = [streakPart, comparePart].filter(Boolean).join('  •  ')
  return tail ? `${line1}\n${tail}` : line1
}
