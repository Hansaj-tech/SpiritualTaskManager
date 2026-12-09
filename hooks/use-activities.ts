'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  doc,
  collection,
  query,
  orderBy,
  limit,
  where,
  onSnapshot,
  getDocs,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useAuth } from '@/contexts/auth-context'
import {
  getActivityDefs,
  getBonusTasks,
  saveActivityToggle,
  docToDayLog,
} from '@/lib/firestore-helpers'
import { todayKey, getActiveDate, isWithinDateWindow, computeActivityStreak, getWeekDates } from '@/lib/date-utils'
import { ACTIVITY_IDS } from '@/lib/constants'
import type { ActivityDefinition, DayLog, AppConfig } from '@/types'

export interface ActivityState {
  activityDefs: ActivityDefinition[]
  todayLog: DayLog
  activityStreaks: Record<string, number>
  mainStreak: number
  appConfig: AppConfig
  weeklyTaskCount: number | null
  loading: boolean
  toggleActivity: (activityId: string, done: boolean) => Promise<void>
}

type HistoryLog = { date: string; activities: Record<string, { done: boolean }> }

function emptyLog(): DayLog {
  return { date: getActiveDate(), activities: {}, totalPoints: 0, allCompleted: false }
}

export function useActivities(): ActivityState {
  const { user, userProfile } = useAuth()
  const [activityDefs, setActivityDefs] = useState<ActivityDefinition[]>([])
  const [todayLog, setTodayLog] = useState<DayLog>(emptyLog)
  const [historyLogs, setHistoryLogs] = useState<HistoryLog[]>([])
  const [activityStreaks, setActivityStreaks] = useState<Record<string, number>>({})
  const [mainStreak, setMainStreak] = useState(0)
  const [appConfig, setAppConfig] = useState<AppConfig>({ dailyQuote: '', guruImages: [] })
  const [weeklyTaskCount, setWeeklyTaskCount] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)

  // Load activity defs once on mount, merging in any active admin-created recurring bonus rajipo tasks
  useEffect(() => {
    Promise.all([getActivityDefs(), getBonusTasks()]).then(([defs, bonusTasks]) => {
      const activeDate = getActiveDate()
      const recurring = bonusTasks
        .filter((t) => t.type === 'recurring' && t.active && isWithinDateWindow(activeDate, t.startDate, t.endDate))
        .map((t, i) => ({
          id: t.id,
          name: t.name,
          points: t.points,
          order: 1000 + i,
          customReminderAllowed: t.customReminderAllowed,
        }))
      setActivityDefs([...defs, ...recurring])
      setLoading(false)
    })
  }, [])

  // Real-time listener for app config (guru images, daily quote, vanchan, motivations)
  useEffect(() => {
    const configRef = doc(db, 'config', 'app')
    return onSnapshot(configRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data()
        setAppConfig({
          dailyQuote: data.dailyQuote ?? '',
          guruImages: data.guruImages ?? [],
          thisWeeksVanchan: data.thisWeeksVanchan ?? undefined,
          motivations: data.motivations ?? undefined,
          motivationDurationHours: data.motivationDurationHours ?? undefined,
          activityYoutubeLinks: data.activityYoutubeLinks ?? undefined,
          achievementStages: data.achievementStages ?? undefined,
        })
      }
    })
  }, [])

  // Real-time listener for the active day's activity log.
  // Before 6am the active date is yesterday so users can fill the prior day's aahanik.
  useEffect(() => {
    if (!user) return
    const logRef = doc(db, 'users', user.uid, 'activityLogs', getActiveDate())
    const unsub = onSnapshot(logRef, (snap) => {
      if (snap.exists()) {
        setTodayLog(docToDayLog(snap.data()))
      } else {
        setTodayLog(emptyLog())
      }
    })
    return unsub
  }, [user])

  // Real-time listener for historical logs (excludes the active date).
  // Using onSnapshot instead of getDocs eliminates all async race conditions.
  // The limit is a window wide enough that it never truncates a real streak
  // (a lower cap here silently caps computeActivityStreak's output at the
  // window size once a streak outlives it) — Firestore only bills for docs
  // that exist, so this costs nothing until someone's streak passes a year.
  useEffect(() => {
    if (!user) return
    const activeDate = getActiveDate()
    const logsRef = collection(db, 'users', user.uid, 'activityLogs')
    const q = query(logsRef, orderBy('date', 'desc'), limit(400))
    return onSnapshot(q, (snap) => {
      setHistoryLogs(
        snap.docs
          .map(d => ({
            date: d.data().date as string,
            activities: d.data().activities as Record<string, { done: boolean }>,
          }))
          .filter(log => log.date !== activeDate)
      )
    })
  }, [user])

  // Recompute all streaks synchronously whenever the active day's done-set or history changes
  useEffect(() => {
    const activeDate = getActiveDate()  // the date being filled (may be yesterday before 6am)

    // Per-activity streaks (includes admin-created recurring bonus tasks)
    const streaks: Record<string, number> = {}
    for (const def of activityDefs) {
      const id = def.id
      const histDone = historyLogs
        .filter(log => log.activities?.[id]?.done)
        .map(log => log.date)
      const doneDates = todayLog.activities[id]?.done
        ? [activeDate, ...histDone]
        : histDone
      streaks[id] = computeActivityStreak(doneDates, activeDate)
    }
    setActivityStreaks(streaks)

    // Main (all-10) streak
    const allDoneActiveDate = ACTIVITY_IDS.every(id => todayLog.activities[id]?.done)
    const histCompleted = historyLogs
      .filter(log => ACTIVITY_IDS.every(id => log.activities?.[id]?.done))
      .map(log => log.date)
    const mainDates = allDoneActiveDate ? [activeDate, ...histCompleted] : histCompleted
    setMainStreak(computeActivityStreak(mainDates, activeDate))
  }, [todayLog.activities, historyLogs, activityDefs])

  // On Sundays: compute total tasks done for the week (Mon–Sun = max 70)
  useEffect(() => {
    if (!user) return
    if (new Date().getDay() !== 0) return
    const weekDates = getWeekDates(todayKey())
    const monToSat = weekDates.slice(0, 6)
    const logsRef = collection(db, 'users', user.uid, 'activityLogs')
    getDocs(query(logsRef, where('date', 'in', monToSat))).then((snap) => {
      let count = snap.docs.reduce((sum, d) => {
        const acts = d.data().activities as Record<string, { done: boolean }> | undefined
        return sum + ACTIVITY_IDS.filter((id) => acts?.[id]?.done).length
      }, 0)
      count += ACTIVITY_IDS.filter((id) => todayLog.activities[id]?.done).length
      setWeeklyTaskCount(count)
    })
  }, [user, todayLog])

  const toggleActivity = useCallback(
    async (activityId: string, done: boolean) => {
      if (!user || !userProfile) return
      const def = activityDefs.find((a) => a.id === activityId)
      if (!def) return

      // Pre-compute streak from post-toggle state before the optimistic update
      const activeDate = getActiveDate()
      const nextActivities = { ...todayLog.activities, [activityId]: { done } }
      const willAllComplete = ACTIVITY_IDS.every(id => nextActivities[id]?.done)
      const histCompleted = historyLogs
        .filter(log => ACTIVITY_IDS.every(id => log.activities?.[id]?.done))
        .map(log => log.date)
        .sort((a, b) => b.localeCompare(a))
      const streakDates = willAllComplete ? [activeDate, ...histCompleted] : histCompleted
      const streakData = {
        streak: computeActivityStreak(streakDates, activeDate),
        lastCompletedDate: willAllComplete ? activeDate : (histCompleted[0] ?? null),
      }

      // Optimistic update
      setTodayLog((prev) => {
        const updatedActivities = {
          ...prev.activities,
          [activityId]: {
            done,
            pointsEarned: done ? def.points : 0,
            completedAt: done ? new Date() : null,
          },
        }
        const newTotal = activityDefs.reduce((sum, a) => {
          const entry = updatedActivities[a.id]
          return sum + (entry?.done ? (entry.pointsEarned || a.points) : 0)
        }, 0)
        const allCompleted = ACTIVITY_IDS.every((id) => updatedActivities[id]?.done)
        return { ...prev, activities: updatedActivities, totalPoints: newTotal, allCompleted }
      })

      await saveActivityToggle(
        user.uid,
        activityId,
        done,
        def.points,
        todayLog,
        userProfile,
        activityDefs,
        streakData,
        activeDate
      )
    },
    [user, userProfile, activityDefs, todayLog, historyLogs]
  )

  return { activityDefs, todayLog, activityStreaks, mainStreak, appConfig, weeklyTaskCount, loading, toggleActivity }
}
