'use client'

import { useState, useEffect, useCallback } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '@/lib/firebase'
import { useAuth } from '@/contexts/auth-context'
import { getBonusTasks, toggleOneTimeBonusTask } from '@/lib/firestore-helpers'
import { todayKey, isWithinDateWindow } from '@/lib/date-utils'
import type { BonusTask } from '@/types'

export interface OneTimeBonusTasksState {
  tasks: BonusTask[]
  completions: Record<string, boolean>
  loading: boolean
  toggle: (task: BonusTask, done: boolean) => Promise<void>
}

export function useOneTimeBonusTasks(): OneTimeBonusTasksState {
  const { user } = useAuth()
  const [tasks, setTasks] = useState<BonusTask[]>([])
  const [completions, setCompletions] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getBonusTasks().then((all) => {
      const today = todayKey()
      setTasks(all.filter((t) => t.type === 'one-time' && t.active && isWithinDateWindow(today, t.startDate, t.endDate)))
      setLoading(false)
    })
  }, [])

  useEffect(() => {
    if (!user) return
    const ref = collection(db, 'users', user.uid, 'bonusTaskCompletions')
    return onSnapshot(ref, (snap) => {
      const map: Record<string, boolean> = {}
      snap.docs.forEach((d) => { map[d.id] = d.data().done === true })
      setCompletions(map)
    })
  }, [user])

  const toggle = useCallback(
    async (task: BonusTask, done: boolean) => {
      if (!user) return
      setCompletions((prev) => ({ ...prev, [task.id]: done }))
      await toggleOneTimeBonusTask(user.uid, task.id, done, task.points)
    },
    [user]
  )

  return { tasks, completions, loading, toggle }
}
