import { NextRequest, NextResponse } from 'next/server'
import { adminDb, adminMessaging } from '@/lib/firebase-admin'
import { FieldValue } from 'firebase-admin/firestore'
import { subMonths } from 'date-fns'

// Vercel Cron: 1st of each month, 09:00 UTC — see vercel.json.
// Sends everyone a push pointing at the month that just ended.
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization') ?? ''
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const monthLabel = subMonths(new Date(), 1).toLocaleDateString('en-US', { month: 'long' })
    const title = `Your ${monthLabel} Report is ready`
    const body = 'See your Rajipo, streaks, and bonus tasks for the month — tap to download your PDF.'

    const usersSnap = await adminDb().collection('users').get()
    const allTokens: string[] = []
    for (const doc of usersSnap.docs) {
      const tokens = doc.data().fcmTokens as string[] | undefined
      if (tokens?.length) allTokens.push(...tokens)
    }

    if (allTokens.length === 0) {
      return NextResponse.json({ success: true, sent: 0 })
    }

    let sent = 0
    const staleTokens: string[] = []

    for (let i = 0; i < allTokens.length; i += 500) {
      const batch = allTokens.slice(i, i + 500)
      const result = await adminMessaging().sendEachForMulticast({
        tokens: batch,
        notification: { title, body },
      })
      sent += result.successCount

      result.responses.forEach((resp, idx) => {
        if (!resp.success && resp.error?.code === 'messaging/registration-token-not-registered') {
          staleTokens.push(batch[idx])
        }
      })
    }

    if (staleTokens.length > 0) {
      const batchOp = adminDb().batch()
      for (const doc of usersSnap.docs) {
        const tokens = doc.data().fcmTokens as string[] | undefined
        if (!tokens) continue
        const hasStale = staleTokens.some((t) => tokens.includes(t))
        if (hasStale) {
          batchOp.update(doc.ref, { fcmTokens: FieldValue.arrayRemove(...staleTokens) })
        }
      }
      await batchOp.commit()
    }

    return NextResponse.json({ success: true, sent })
  } catch (err) {
    console.error('monthly-report cron error:', err)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
