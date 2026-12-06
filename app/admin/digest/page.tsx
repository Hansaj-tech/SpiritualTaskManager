'use client'

import { useMemo } from 'react'
import { useAdminUsers } from '@/hooks/use-admin'
import { currentWeekStart, todayKey } from '@/lib/date-utils'
import { Loader2, Trophy } from 'lucide-react'

const MEDALS = ['🥇', '🥈', '🥉']

function sortKshetras(keys: string[]): string[] {
  return [...keys].sort((a, b) => {
    const numA = parseInt(a.replace('K', ''))
    const numB = parseInt(b.replace('K', ''))
    if (!isNaN(numA) && !isNaN(numB)) return numA - numB
    if (!isNaN(numA)) return -1
    if (!isNaN(numB)) return 1
    return a.localeCompare(b)
  })
}

export default function AdminDigestPage() {
  const { users, loading, error } = useAdminUsers()
  const currentWeek = currentWeekStart(todayKey())

  const byKshetra = useMemo(() => {
    const groups: Record<string, { displayName: string; points: number }[]> = {}
    for (const u of users) {
      if (!u.kshetra) continue
      const points = u.weeklyRajipoWeek === currentWeek ? u.weeklyRajipo : 0
      if (!groups[u.kshetra]) groups[u.kshetra] = []
      groups[u.kshetra].push({ displayName: u.displayName, points })
    }
    const top3: Record<string, { displayName: string; points: number }[]> = {}
    for (const k of Object.keys(groups)) {
      top3[k] = groups[k].sort((a, b) => b.points - a.points).slice(0, 3)
    }
    return top3
  }, [users, currentWeek])

  const kshetraKeys = sortKshetras(Object.keys(byKshetra))

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
      </div>
    )
  }

  if (error) {
    return <p className="text-sm text-red-600 text-center py-8">{error}</p>
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold text-orange-900">Weekly Leaderboard Digest</h1>
        <span className="text-sm text-orange-500">{kshetraKeys.length} kshetras</span>
      </div>
      <p className="text-xs text-orange-400 -mt-2">
        Top 3 by Rajipo earned since Sunday. Resets automatically each week.
      </p>

      {kshetraKeys.length === 0 ? (
        <p className="text-sm text-orange-400 text-center py-8">No kshetras with members yet.</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {kshetraKeys.map((k) => (
            <div key={k} className="bg-white rounded-2xl border border-orange-100 p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-orange-900 text-sm">{k} Kshetra</span>
                <Trophy className="w-4 h-4 text-orange-300" />
              </div>
              {byKshetra[k].map((m, i) => (
                <div key={i} className="flex items-center gap-2.5">
                  <span className="w-5 text-center text-sm flex-shrink-0">{MEDALS[i]}</span>
                  <span className="flex-1 text-sm font-medium text-orange-800 truncate">{m.displayName}</span>
                  <span className="text-sm font-bold text-orange-600 flex-shrink-0">{m.points}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
