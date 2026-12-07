'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Download, Loader2, FileText, Flame, CalendarCheck, BarChart3, Gift, Bell } from 'lucide-react'
import { format, subMonths } from 'date-fns'
import { useAuth } from '@/contexts/auth-context'
import { useTheme } from '@/contexts/theme-context'
import { getActivityLogsForMonth, getActivityDefs, getBonusTasks, getOneTimeBonusCompletionsForMonth } from '@/lib/firestore-helpers'
import { generateMonthlyReportPdf } from '@/lib/monthly-report'

function lastNMonths(n: number): { key: string; label: string }[] {
  const now = new Date()
  return Array.from({ length: n }, (_, i) => {
    const d = subMonths(now, i)
    return { key: format(d, 'yyyy-MM'), label: format(d, 'MMMM yyyy') }
  })
}

const INCLUDED = [
  { icon: BarChart3, title: 'Rajipo earned', desc: 'Total points you gathered through the month.' },
  { icon: CalendarCheck, title: 'Days completed', desc: 'How many days you finished your full Aahanik.' },
  { icon: Flame, title: 'Best streak', desc: 'Your longest run of consecutive complete days.' },
  { icon: FileText, title: 'Daily heatmap', desc: 'A day-by-day view of your completion across the month.' },
  { icon: BarChart3, title: 'Activity breakdown', desc: 'How often you did each daily activity.' },
  { icon: Gift, title: 'Bonus Rajipo', desc: 'Recurring and one-time bonus tasks you completed.' },
]

export default function MonthlyReportPage() {
  const router = useRouter()
  const { userProfile } = useAuth()
  const { isDark } = useTheme()
  const months = lastNMonths(12)
  const [selectedMonth, setSelectedMonth] = useState(months[1].key) // default: last completed month
  const [downloading, setDownloading] = useState(false)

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
      await generateMonthlyReportPdf(userProfile, selectedMonth, logs, activityDefs, bonusTasks, oneTimeCompletions, isDark)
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
          <h1 className="font-semibold text-orange-900 dark:text-orange-50">Monthly Report</h1>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-6 flex flex-col gap-5">
        {/* Hero */}
        <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-3xl px-6 py-7 text-center text-white shadow-lg">
          <div className="w-14 h-14 rounded-2xl bg-white/20 flex items-center justify-center mx-auto mb-3">
            <FileText className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-extrabold">Your month, in one page</h2>
          <p className="text-sm text-orange-50/90 mt-1.5 leading-relaxed">
            A personal PDF summary of your spiritual practice — perfect to keep, reflect on, or share with family.
          </p>
        </div>

        {/* Download card */}
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-orange-100 dark:border-stone-700 p-4 flex flex-col gap-3">
          <div>
            <p className="text-sm font-bold text-orange-900 dark:text-orange-50">Choose a month</p>
            <p className="text-xs text-orange-400 dark:text-stone-400">Download a report for any of the last 12 months.</p>
          </div>
          <div className="flex gap-2">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="flex-1 h-11 px-3 rounded-xl border-2 border-orange-200 dark:border-stone-700 dark:bg-stone-800 text-sm text-orange-900 dark:text-orange-50 focus:outline-none focus:border-orange-600 bg-white"
            >
              {months.map((m) => (
                <option key={m.key} value={m.key}>{m.label}</option>
              ))}
            </select>
            <button
              onClick={handleDownloadReport}
              disabled={downloading}
              className="flex items-center justify-center gap-1.5 px-5 h-11 bg-orange-600 text-white font-semibold text-sm rounded-xl hover:bg-orange-700 transition-colors disabled:opacity-60 flex-shrink-0"
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              PDF
            </button>
          </div>
        </div>

        {/* What's inside */}
        <div className="bg-white dark:bg-stone-900 rounded-2xl border border-orange-100 dark:border-stone-700 p-4 flex flex-col gap-3">
          <p className="text-xs font-semibold text-orange-500 uppercase tracking-wide">What&apos;s inside</p>
          <div className="flex flex-col gap-3">
            {INCLUDED.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-stone-800 flex items-center justify-center flex-shrink-0">
                  <Icon className="w-4 h-4 text-orange-600 dark:text-orange-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-orange-900 dark:text-orange-50">{title}</p>
                  <p className="text-xs text-orange-400 dark:text-stone-400 leading-snug">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Auto-notification note */}
        <div className="flex items-start gap-3 bg-orange-100/60 dark:bg-stone-900 rounded-2xl border border-orange-100 dark:border-stone-700 px-4 py-3.5">
          <Bell className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
          <p className="text-xs text-orange-700 dark:text-orange-300 leading-relaxed">
            At the start of each month we&apos;ll send you a reminder that your previous month&apos;s report is ready to download.
          </p>
        </div>
      </main>
    </div>
  )
}
