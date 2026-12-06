export type ActivityId =
  | 'morning-aarti'
  | 'evening-aarti'
  | 'mansi-1'
  | 'mansi-2'
  | 'mansi-3'
  | 'vachnamrut-vanchan'
  | 'swamini-vato-vanchan'
  | 'nitya-prerna-shravan'
  | 'chesta'
  | 'pooja'
  | 'bhajan'
  | 'dhyan'
  | 'seva'
  | 'satsang-sabha'
  | 'niyam'

export interface ActivityDefinition {
  id: string
  name: string
  points: number
  order: number
  /** Only set for bonus tasks where the admin has allowed users to pick custom reminder days. */
  customReminderAllowed?: boolean
}

export interface ActivityLogEntry {
  done: boolean
  pointsEarned: number
  completedAt: Date | null
}

export interface DayLog {
  date: string
  activities: Record<string, ActivityLogEntry>
  totalPoints: number
  allCompleted: boolean
  completedAt?: Date
}

export interface UserProfile {
  uid: string
  displayName: string
  email: string
  photoURL: string | null
  kshetra: string | null
  isAdmin: boolean
  isKshetraAdmin: boolean
  adminKshetras?: string[]
  rajipo: number
  monthlyRajipo: number
  monthlyRajipoMonth: string
  weeklyRajipo: number
  weeklyRajipoWeek: string
  streak: number
  longestStreak: number
  lastCompletedDate: string | null
  fcmTokens: string[]
  createdAt?: Date
  updatedAt?: Date
}

export interface ReminderPref {
  activityId: string
  enabled: boolean
  time: string
  /** 0=Sunday..6=Saturday. Only meaningful when the activity allows custom reminders; empty/undefined means every day. */
  daysOfWeek?: number[]
}

export interface ThisWeeksVanchan {
  vachnamrut: string
  swaminiVato: string
  vachnamrutLink?: string
  swaminiVatoLink?: string
}

export interface AppConfig {
  dailyQuote: string
  guruImages: string[]
  thisWeeksVanchan?: ThisWeeksVanchan
  motivations?: string[]
  motivationDurationHours?: number
  activityYoutubeLinks?: Record<string, string>
  achievementStages?: number[]
  updatedAt?: Date
  updatedBy?: string
}

export type Kshetra =
  | 'K1' | 'K2' | 'K3' | 'K4' | 'K5' | 'K6'
  | 'K7' | 'K8' | 'K9' | 'K10' | 'K11' | 'K12'
  | 'K13' | 'K14' | 'K15' | 'K16' | 'K17'
  | 'BSS' | 'Pre-BSS'

export type BonusTaskType = 'recurring' | 'one-time'

export interface BonusTask {
  id: string
  name: string
  points: number
  type: BonusTaskType
  active: boolean
  order: number
  startDate?: string | null
  endDate?: string | null
  /** When true, users may set a custom reminder (day of week + time) for this task. */
  customReminderAllowed?: boolean
  createdAt?: Date
  createdBy?: string
}

export interface LeaderboardEntry {
  uid: string
  displayName: string
  photoURL: string | null
  rajipo: number
  monthlyRajipo: number
  tasksCompleted: number
  streak: number
  rank: number
  isCurrentUser: boolean
}
