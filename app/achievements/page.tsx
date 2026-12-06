'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Download, Loader2 } from 'lucide-react'
import { format, subMonths } from 'date-fns'
import { AchievementTab } from '@/components/profile/achievement-tab'
import { useAuth } from '@/contexts/auth-context'
import { useTheme } from '@/contexts/theme-context'
import { getAppConfig, getActivityLogsForMonth, getActivityDefs, getBonusTasks, getOneTimeBonusCompletionsForMonth } from '@/lib/firestore-helpers'
import { generateMonthlyReportPdf } from '@/lib/monthly-report'
import type { AppConfig } from '@/types'

function lastNMonths(n: number): { key: string; label: string }[] {
  const now = new Date()
  return Array.from({ length: n }, (_, i) => {
    const d = subMonths(now, i)
    return { key: format(d, 'yyyy-MM'), label: format(d, 'MMMM yyyy') }
  })
}

export default function AchievementsPage() {
  const router = useRouter()
  const { userProfile } = useAuth()
  const { isDark } = useTheme()
  const [appConfig, setAppConfig] = useState<AppConfig | null>(null)
  const months = lastNMonths(12)
  const [selectedMonth, setSelectedMonth] = useState(months[1].key) // default: last completed month
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    getAppConfig().then(setAppConfig)
  }, [])

  async function handleDownloadReport() {
    if (!userProfile) return
    setDownloading(true)
    try {
      const [logs, activityDefs, bonusTasks, oneTimeCompletions] = await Promise.all([
        getActivityLogsForMonth(userProfile.uid, selectedMonth),
        getActivityDefs(),
        getBonusTasks(),
        getOneTimeBonusCompletionsForMonth(userProfile.uid, selectedMonth),
      ])
      generateMonthlyReportPdf(userProfile, selectedMonth, logs, activityDefs, bonusTasks, oneTimeCompletions, isDark)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="min-h-screen bg-orange-50 dark:bg-stone-950">
      <header className="sticky top-0 z-40 bg-white dark:bg-stone-900 border-b border-orange-100 dark:border-stone-700 shadow-sm">
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center gap-3">
          <button
            onClick={() => router.back()}
            className="w-8 h-8 rounded-full hover:bg-orange-50 dark:hover:bg-stone-800 flex items-center justify-center text-orange-600"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="font-semibold text-orange-900 dark:text-orange-50">Achievements</h1>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-6 flex flex-col gap-5">
        <AchievementTab
          rajipo={userProfile?.rajipo ?? 0}
          stages={appConfig?.achievementStages}
        />

        <div id="monthly-report" className="bg-white dark:bg-stone-900 rounded-2xl border border-orange-100 dark:border-stone-700 p-4 flex flex-col gap-3 scroll-mt-20">
          <div>
            <p className="text-sm font-bold text-orange-900 dark:text-orange-50">Monthly Report</p>
            <p className="text-xs text-orange-400 dark:text-stone-400">Download a PDF summary of any month&apos;s activity.</p>
          </div>
          <div className="flex gap-2">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="flex-1 h-10 px-3 rounded-xl border-2 border-orange-200 dark:border-stone-700 dark:bg-stone-800 text-sm text-orange-900 dark:text-orange-50 focus:outline-none focus:border-orange-600 bg-white"
            >
              {months.map((m) => (
                <option key={m.key} value={m.key}>{m.label}</option>
              ))}
            </select>
            <button
              onClick={handleDownloadReport}
              disabled={downloading}
              className="flex items-center justify-center gap-1.5 px-4 h-10 bg-orange-600 text-white font-semibold text-sm rounded-xl hover:bg-orange-700 transition-colors disabled:opacity-60 flex-shrink-0"
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              PDF
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
