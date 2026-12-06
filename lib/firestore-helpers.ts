import {
  doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, writeBatch,
  collection, query, orderBy, limit, getDocs, where,
  increment, serverTimestamp, arrayUnion, Timestamp,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { todayKey, currentWeekStart } from '@/lib/date-utils'
import { DEFAULT_ACTIVITIES, ACTIVITY_IDS, BONUS_ACTIVITY_IDS } from '@/lib/constants'
import type { UserProfile, DayLog, AppConfig, ActivityDefinition, ActivityId, ReminderPref, ThisWeeksVanchan, BonusTask, BonusTaskType } from '@/types'

function toDate(val: unknown): Date | null {
  if (!val) return null
  if (val instanceof Timestamp) return val.toDate()
  if (val instanceof Date) return val
  return null
}

export function docToUserProfile(uid: string, data: DocumentData): UserProfile {
  return {
    uid,
    displayName: data.displayName ?? '',
    email: data.email ?? '',
    photoURL: data.photoURL ?? null,
    kshetra: data.kshetra ?? null,
    isAdmin: data.isAdmin ?? false,
    isKshetraAdmin: data.isKshetraAdmin ?? false,
    adminKshetras: data.adminKshetras ?? undefined,
    rajipo: data.rajipo ?? 0,
    monthlyRajipo: data.monthlyRajipo ?? 0,
    monthlyRajipoMonth: data.monthlyRajipoMonth ?? '',
    weeklyRajipo: data.weeklyRajipo ?? 0,
    weeklyRajipoWeek: data.weeklyRajipoWeek ?? '',
    streak: data.streak ?? 0,
    longestStreak: data.longestStreak ?? 0,
    lastCompletedDate: data.lastCompletedDate ?? null,
    fcmTokens: data.fcmTokens ?? [],
    createdAt: toDate(data.createdAt) ?? undefined,
    updatedAt: toDate(data.updatedAt) ?? undefined,
  }
}

export function docToDayLog(data: DocumentData): DayLog {
  const activities: DayLog['activities'] = {}
  const raw = data.activities as Record<string, DocumentData> | undefined
  if (raw) {
    for (const [id, entry] of Object.entries(raw)) {
      activities[id] = {
        done: entry.done ?? false,
        pointsEarned: entry.pointsEarned ?? 0,
        completedAt: toDate(entry.completedAt),
      }
    }
  }
  return {
    date: data.date ?? todayKey(),
    activities,
    totalPoints: data.totalPoints ?? 0,
    allCompleted: data.allCompleted ?? false,
    completedAt: toDate(data.completedAt) ?? undefined,
  }
}

export async function getOrCreateUserProfile(
  uid: string,
  defaults: { displayName: string; email: string; photoURL: string | null }
): Promise<UserProfile> {
  const ref = doc(db, 'users', uid)
  const snap = await getDoc(ref)
  if (snap.exists()) return docToUserProfile(uid, snap.data())

  const newProfile = {
    displayName: defaults.displayName,
    email: defaults.email,
    photoURL: defaults.photoURL,
    kshetra: null,
    isAdmin: false,
    isKshetraAdmin: false,
    rajipo: 0,
    monthlyRajipo: 0,
    monthlyRajipoMonth: '',
    weeklyRajipo: 0,
    weeklyRajipoWeek: '',
    streak: 0,
    longestStreak: 0,
    lastCompletedDate: null,
    fcmTokens: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
  await setDoc(ref, newProfile)
  return { uid, ...newProfile, createdAt: new Date(), updatedAt: new Date() }
}

export async function saveActivityToggle(
  uid: string,
  activityId: string,
  done: boolean,
  pointsEarned: number,
  currentLog: DayLog,
  userProfile: UserProfile,
  activityDefs: ActivityDefinition[],
  streakData: { streak: number; lastCompletedDate: string | null },
  activeDate?: string
): Promise<void> {
  const dateKey = activeDate ?? todayKey()

  const updatedActivities: Record<string, { done: boolean; pointsEarned: number; completedAt: unknown }> = {}
  for (const [id, entry] of Object.entries(currentLog.activities)) {
    updatedActivities[id] = {
      done: entry.done,
      pointsEarned: entry.pointsEarned,
      completedAt: entry.completedAt ?? null,
    }
  }
  updatedActivities[activityId] = {
    done,
    pointsEarned: done ? pointsEarned : 0,
    completedAt: done ? serverTimestamp() : null,
  }

  const newTotal = activityDefs.reduce((sum, a) => {
    const entry = updatedActivities[a.id]
    return sum + (entry?.done ? (entry.pointsEarned || a.points) : 0)
  }, 0)

  const allCompleted = ACTIVITY_IDS.every(id => updatedActivities[id]?.done)
  const rajipoelta = newTotal - (currentLog.totalPoints ?? 0)

  const { streak, lastCompletedDate } = streakData
  const newLongest = Math.max(streak, userProfile.longestStreak)

  const currentMonth = dateKey.slice(0, 7) // YYYY-MM
  const isNewMonth = (userProfile.monthlyRajipoMonth ?? '') !== currentMonth
  const currentWeek = currentWeekStart(dateKey)
  const isNewWeek = (userProfile.weeklyRajipoWeek ?? '') !== currentWeek

  const batch = writeBatch(db)

  const logRef = doc(db, 'users', uid, 'activityLogs', dateKey)
  batch.set(logRef, {
    date: dateKey,
    activities: updatedActivities,
    totalPoints: newTotal,
    allCompleted,
    completedAt: serverTimestamp(),
  }, { merge: true })

  const userRef = doc(db, 'users', uid)
  batch.update(userRef, {
    rajipo: increment(rajipoelta),
    monthlyRajipo: isNewMonth ? Math.max(0, rajipoelta) : increment(rajipoelta),
    monthlyRajipoMonth: currentMonth,
    weeklyRajipo: isNewWeek ? Math.max(0, rajipoelta) : increment(rajipoelta),
    weeklyRajipoWeek: currentWeek,
    streak,
    longestStreak: newLongest,
    lastCompletedDate,
    updatedAt: serverTimestamp(),
  })

  await batch.commit()
}

export async function getActivityDefs(): Promise<ActivityDefinition[]> {
  const ref = doc(db, 'config', 'activities')
  const snap = await getDoc(ref)
  const stored = snap.exists()
    ? (snap.data().activities as Record<string, ActivityDefinition> | undefined)
    : undefined

  const allIds = [...ACTIVITY_IDS, ...BONUS_ACTIVITY_IDS]
  return allIds
    .map((id) => ({
      ...(stored?.[id] ?? DEFAULT_ACTIVITIES[id]),
      id: id as ActivityId,
    }))
    .sort((a, b) => a.order - b.order)
}

export async function getAppConfig(): Promise<AppConfig> {
  const ref = doc(db, 'config', 'app')
  const snap = await getDoc(ref)
  if (!snap.exists()) {
    return { dailyQuote: 'May your seva bring peace and Rajipo.', guruImages: [] }
  }
  const data = snap.data()
  return {
    dailyQuote: data.dailyQuote ?? '',
    guruImages: data.guruImages ?? [],
    thisWeeksVanchan: data.thisWeeksVanchan ?? undefined,
    motivations: data.motivations ?? undefined,
    motivationDurationHours: data.motivationDurationHours ?? undefined,
    activityYoutubeLinks: data.activityYoutubeLinks ?? undefined,
    achievementStages: data.achievementStages ?? undefined,
    updatedAt: toDate(data.updatedAt) ?? undefined,
    updatedBy: data.updatedBy,
  }
}

export async function saveReminder(uid: string, pref: ReminderPref): Promise<void> {
  const ref = doc(db, 'users', uid, 'reminders', pref.activityId)
  await setDoc(ref, pref)
}

export async function updateUserKshetra(uid: string, kshetra: string): Promise<void> {
  const ref = doc(db, 'users', uid)
  await setDoc(ref, { kshetra, updatedAt: serverTimestamp() }, { merge: true })
}

export async function updateUserProfileData(
  uid: string,
  data: { displayName?: string; photoURL?: string | null }
): Promise<void> {
  const ref = doc(db, 'users', uid)
  await updateDoc(ref, { ...data, updatedAt: serverTimestamp() })
}

export async function setUserKshetraAdmin(uid: string, value: boolean, kshetras?: string[]): Promise<void> {
  const ref = doc(db, 'users', uid)
  const update: Record<string, unknown> = { isKshetraAdmin: value, updatedAt: serverTimestamp() }
  if (value && kshetras && kshetras.length > 0) {
    update.adminKshetras = kshetras
  } else if (!value) {
    update.adminKshetras = []
  }
  await updateDoc(ref, update)
}

export async function updateAchievementStages(stages: number[]): Promise<void> {
  const ref = doc(db, 'config', 'app')
  await setDoc(ref, { achievementStages: stages.slice().sort((a, b) => a - b), updatedAt: serverTimestamp() }, { merge: true })
}

export async function saveFcmToken(uid: string, token: string): Promise<void> {
  const ref = doc(db, 'users', uid)
  await updateDoc(ref, { fcmTokens: arrayUnion(token) })
}

export async function getRecentActivityLogs(
  uid: string,
  count = 30
): Promise<Array<{ date: string; activities: Record<string, { done: boolean }> }>> {
  const logsRef = collection(db, 'users', uid, 'activityLogs')
  const q = query(logsRef, orderBy('date', 'desc'), limit(count))
  const snap = await getDocs(q)
  return snap.docs.map(d => ({
    date: d.data().date as string,
    activities: d.data().activities as Record<string, { done: boolean }>,
  }))
}

export async function getActivityLogsForMonth(uid: string, monthKey: string): Promise<DayLog[]> {
  const logsRef = collection(db, 'users', uid, 'activityLogs')
  const q = query(
    logsRef,
    where('date', '>=', `${monthKey}-01`),
    where('date', '<=', `${monthKey}-31`),
    orderBy('date', 'asc')
  )
  const snap = await getDocs(q)
  return snap.docs.map((d) => docToDayLog(d.data()))
}

export async function getOneTimeBonusCompletionsForMonth(
  uid: string,
  monthKey: string
): Promise<Record<string, { pointsEarned: number; completedAt: Date }>> {
  const ref = collection(db, 'users', uid, 'bonusTaskCompletions')
  const snap = await getDocs(ref)
  const result: Record<string, { pointsEarned: number; completedAt: Date }> = {}
  snap.docs.forEach((d) => {
    const data = d.data()
    const completedAt = toDate(data.completedAt)
    if (data.done && completedAt && completedAt.toISOString().slice(0, 7) === monthKey) {
      result[d.id] = { pointsEarned: data.pointsEarned ?? 0, completedAt }
    }
  })
  return result
}

export async function updateActivityPoints(
  activityUpdates: Record<string, number>
): Promise<void> {
  const ref = doc(db, 'config', 'activities')
  const snap = await getDoc(ref)
  const existing: Record<string, ActivityDefinition> = snap.exists()
    ? (snap.data().activities as Record<string, ActivityDefinition>) ?? {}
    : {}

  // Ensure all activities exist (including bonus) so they're visible in Firestore
  for (const id of [...ACTIVITY_IDS, ...BONUS_ACTIVITY_IDS]) {
    if (!existing[id]) {
      existing[id] = { id: id as ActivityId, ...DEFAULT_ACTIVITIES[id] }
    }
  }

  for (const [id, points] of Object.entries(activityUpdates)) {
    if (existing[id]) {
      existing[id].points = points
    } else if (DEFAULT_ACTIVITIES[id as ActivityId]) {
      existing[id] = { id: id as ActivityId, ...DEFAULT_ACTIVITIES[id as ActivityId], points }
    }
  }
  await setDoc(ref, { activities: existing }, { merge: true })
}

export async function updateActivities(
  updates: Record<string, { name?: string; points?: number }>
): Promise<void> {
  const ref = doc(db, 'config', 'activities')
  const snap = await getDoc(ref)
  const existing: Record<string, ActivityDefinition> = snap.exists()
    ? (snap.data().activities as Record<string, ActivityDefinition>) ?? {}
    : {}

  // Ensure all activities exist so they're always visible in Firestore
  for (const id of [...ACTIVITY_IDS, ...BONUS_ACTIVITY_IDS]) {
    if (!existing[id]) {
      existing[id] = { id: id as ActivityId, ...DEFAULT_ACTIVITIES[id] }
    }
  }

  for (const [id, update] of Object.entries(updates)) {
    if (existing[id]) {
      if (update.name !== undefined) existing[id].name = update.name
      if (update.points !== undefined) existing[id].points = update.points
    }
  }
  await setDoc(ref, { activities: existing }, { merge: true })
}

export async function updateDailyQuote(quote: string): Promise<void> {
  const ref = doc(db, 'config', 'app')
  await setDoc(ref, { dailyQuote: quote, updatedAt: serverTimestamp() }, { merge: true })
}

export async function updateThisWeeksVanchan(vanchan: Partial<ThisWeeksVanchan>): Promise<void> {
  const ref = doc(db, 'config', 'app')
  const snap = await getDoc(ref)
  const existing = snap.exists() ? (snap.data().thisWeeksVanchan ?? {}) : {}
  await setDoc(ref, { thisWeeksVanchan: { ...existing, ...vanchan }, updatedAt: serverTimestamp() }, { merge: true })
}

export async function updateMotivations(motivations: string[], durationHours: number): Promise<void> {
  const ref = doc(db, 'config', 'app')
  await setDoc(ref, { motivations, motivationDurationHours: durationHours, updatedAt: serverTimestamp() }, { merge: true })
}

export async function updateGuruImages(images: string[]): Promise<void> {
  const ref = doc(db, 'config', 'app')
  await setDoc(ref, { guruImages: images, updatedAt: serverTimestamp() }, { merge: true })
}

export async function updateActivityYoutubeLinks(links: Record<string, string>): Promise<void> {
  const ref = doc(db, 'config', 'app')
  await setDoc(ref, { activityYoutubeLinks: links, updatedAt: serverTimestamp() }, { merge: true })
}

export function docToBonusTask(id: string, data: DocumentData): BonusTask {
  return {
    id,
    name: data.name ?? '',
    points: data.points ?? 0,
    type: data.type === 'one-time' ? 'one-time' : 'recurring',
    active: data.active ?? true,
    order: data.order ?? 0,
    startDate: data.startDate ?? null,
    endDate: data.endDate ?? null,
    customReminderAllowed: data.customReminderAllowed ?? false,
    createdAt: toDate(data.createdAt) ?? undefined,
    createdBy: data.createdBy ?? undefined,
  }
}

export async function getBonusTasks(): Promise<BonusTask[]> {
  const ref = collection(db, 'bonusTasks')
  const snap = await getDocs(query(ref, orderBy('order', 'asc')))
  return snap.docs.map((d) => docToBonusTask(d.id, d.data()))
}

export async function createBonusTask(
  task: {
    name: string
    points: number
    type: BonusTaskType
    startDate?: string | null
    endDate?: string | null
    customReminderAllowed?: boolean
  },
  createdBy: string
): Promise<string> {
  const ref = collection(db, 'bonusTasks')
  const lastSnap = await getDocs(query(ref, orderBy('order', 'desc'), limit(1)))
  const nextOrder = lastSnap.empty ? 1 : (lastSnap.docs[0].data().order ?? 0) + 1
  const docRef = await addDoc(ref, {
    name: task.name,
    points: task.points,
    type: task.type,
    active: true,
    order: nextOrder,
    startDate: task.startDate ?? null,
    endDate: task.endDate ?? null,
    customReminderAllowed: task.customReminderAllowed ?? false,
    createdAt: serverTimestamp(),
    createdBy,
  })
  return docRef.id
}

export async function updateBonusTask(
  id: string,
  updates: Partial<{
    name: string
    points: number
    active: boolean
    startDate: string | null
    endDate: string | null
    customReminderAllowed: boolean
  }>
): Promise<void> {
  const ref = doc(db, 'bonusTasks', id)
  await updateDoc(ref, updates)
}

export async function deleteBonusTask(id: string): Promise<void> {
  const ref = doc(db, 'bonusTasks', id)
  await deleteDoc(ref)
}

export async function toggleOneTimeBonusTask(
  uid: string,
  taskId: string,
  done: boolean,
  points: number
): Promise<void> {
  const compRef = doc(db, 'users', uid, 'bonusTaskCompletions', taskId)
  const snap = await getDoc(compRef)
  const prevPoints = snap.exists() ? (snap.data().pointsEarned ?? 0) : 0
  const newPoints = done ? points : 0
  const delta = newPoints - prevPoints

  const batch = writeBatch(db)
  batch.set(compRef, {
    done,
    pointsEarned: newPoints,
    completedAt: done ? serverTimestamp() : null,
  }, { merge: true })

  const userRef = doc(db, 'users', uid)
  batch.update(userRef, {
    rajipo: increment(delta),
    monthlyRajipo: increment(delta),
    weeklyRajipo: increment(delta),
    updatedAt: serverTimestamp(),
  })

  await batch.commit()
}
