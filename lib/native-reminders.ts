'use client'

import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import type { ReminderPref } from '@/types'

function hashId(str: string): number {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0
  }
  return Math.abs(hash) % 100000
}

// ids base+0..base+7 reserved per activity: base+0 = "every day" schedule,
// base+1..base+7 = Sun..Sat (so switching between "every day" and specific
// days always cancels the other shape cleanly).
function idsForActivity(activityId: string): number[] {
  const base = hashId(activityId) * 10
  return Array.from({ length: 8 }, (_, i) => base + i)
}

export async function ensureNativeReminderPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true
  const status = await LocalNotifications.checkPermissions()
  if (status.display === 'granted') return true
  const req = await LocalNotifications.requestPermissions()
  return req.display === 'granted'
}

/**
 * Schedules (or cancels) a true OS-level repeating notification for this
 * reminder. Unlike the web path's setInterval poll, this fires even when the
 * app process isn't running — required on native since Android WebView JS
 * timers die when the app is backgrounded/closed.
 */
export async function syncNativeReminder(pref: ReminderPref, activityName: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return

  const ids = idsForActivity(pref.activityId)
  await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) })
  if (!pref.enabled) return

  const granted = await ensureNativeReminderPermission()
  if (!granted) return

  const [hour, minute] = pref.time.split(':').map(Number)
  const base = hashId(pref.activityId) * 10
  const title = `Aahanik — Time for ${activityName}`
  const body = '🙏 Your daily practice is waiting.'

  if (!pref.daysOfWeek || pref.daysOfWeek.length === 0) {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: base,
          title,
          body,
          schedule: { on: { hour, minute }, allowWhileIdle: true },
        },
      ],
    })
  } else {
    await LocalNotifications.schedule({
      notifications: pref.daysOfWeek.map((day) => ({
        // weekday: 1=Sunday..7=Saturday; our daysOfWeek is 0=Sunday..6=Saturday
        id: base + day + 1,
        title,
        body,
        schedule: { on: { weekday: day + 1, hour, minute }, allowWhileIdle: true },
      })),
    })
  }
}
