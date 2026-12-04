'use client'

import { useState, useEffect } from 'react'
import { Plus, Trash2, Loader2, Check } from 'lucide-react'
import { useAuth } from '@/contexts/auth-context'
import { getBonusTasks, createBonusTask, updateBonusTask, deleteBonusTask } from '@/lib/firestore-helpers'
import type { BonusTask, BonusTaskType } from '@/types'

export function BonusTasksEditor() {
  const { user } = useAuth()
  const [tasks, setTasks] = useState<BonusTask[]>([])
  const [loading, setLoading] = useState(true)

  const [name, setName] = useState('')
  const [points, setPoints] = useState(10)
  const [type, setType] = useState<BonusTaskType>('recurring')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [customReminderAllowed, setCustomReminderAllowed] = useState(false)
  const [creating, setCreating] = useState(false)

  const [rowState, setRowState] = useState<Record<string, 'saving' | 'saved' | undefined>>({})

  useEffect(() => {
    getBonusTasks().then((t) => {
      setTasks(t)
      setLoading(false)
    })
  }, [])

  async function handleCreate() {
    const trimmed = name.trim()
    if (!trimmed || !user) return
    setCreating(true)
    const id = await createBonusTask(
      {
        name: trimmed,
        points,
        type,
        startDate: startDate || null,
        endDate: endDate || null,
        customReminderAllowed,
      },
      user.uid
    )
    setTasks((prev) => [
      ...prev,
      {
        id,
        name: trimmed,
        points,
        type,
        active: true,
        order: prev.length ? Math.max(...prev.map((t) => t.order)) + 1 : 1,
        startDate: startDate || null,
        endDate: endDate || null,
        customReminderAllowed,
      },
    ])
    setName('')
    setPoints(10)
    setStartDate('')
    setEndDate('')
    setCustomReminderAllowed(false)
    setCreating(false)
  }

  function updateLocal(id: string, patch: Partial<BonusTask>) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }

  async function handleSaveRow(task: BonusTask) {
    setRowState((prev) => ({ ...prev, [task.id]: 'saving' }))
    await updateBonusTask(task.id, {
      name: task.name,
      points: task.points,
      active: task.active,
      startDate: task.startDate ?? null,
      endDate: task.endDate ?? null,
      customReminderAllowed: task.customReminderAllowed ?? false,
    })
    setRowState((prev) => ({ ...prev, [task.id]: 'saved' }))
    setTimeout(() => setRowState((prev) => ({ ...prev, [task.id]: undefined })), 1500)
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this bonus task? This cannot be undone.')) return
    setTasks((prev) => prev.filter((t) => t.id !== id))
    await deleteBonusTask(id)
  }

  if (loading) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="w-6 h-6 text-orange-500 animate-spin" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Create form */}
      <div className="bg-white rounded-2xl border border-orange-100 p-4 flex flex-col gap-3">
        <p className="text-xs font-semibold text-orange-600 uppercase tracking-wide">New Bonus Rajipo Task</p>

        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Task name…"
          className="w-full h-10 px-3 rounded-xl border-2 border-orange-200 text-sm text-orange-900 focus:outline-none focus:border-orange-600"
        />

        <div className="flex gap-2">
          <div className="flex-1">
            <label className="text-xs text-orange-400">Points</label>
            <input
              type="number"
              min={0}
              max={1000}
              value={points}
              onChange={(e) => setPoints(Number(e.target.value))}
              className="w-full h-9 px-3 rounded-xl border-2 border-orange-200 text-sm text-orange-900 focus:outline-none focus:border-orange-600"
            />
          </div>
          <div className="flex-1">
            <label className="text-xs text-orange-400">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as BonusTaskType)}
              className="w-full h-9 px-3 rounded-xl border-2 border-orange-200 text-sm text-orange-900 focus:outline-none focus:border-orange-600 bg-white"
            >
              <option value="recurring">Recurring (daily)</option>
              <option value="one-time">One-time</option>
            </select>
          </div>
        </div>

        <div className="flex gap-2">
          <div className="flex-1">
            <label className="text-xs text-orange-400">Start date (optional)</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border-2 border-orange-200 text-sm text-orange-900 focus:outline-none focus:border-orange-600"
            />
          </div>
          <div className="flex-1">
            <label className="text-xs text-orange-400">End date (optional)</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full h-9 px-3 rounded-xl border-2 border-orange-200 text-sm text-orange-900 focus:outline-none focus:border-orange-600"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-orange-700">
          <input
            type="checkbox"
            checked={customReminderAllowed}
            onChange={(e) => setCustomReminderAllowed(e.target.checked)}
            className="accent-orange-600"
          />
          Allow custom reminder (user picks day of week + time)
        </label>

        <p className="text-xs text-orange-400">
          Recurring tasks appear on every user&apos;s dashboard each day, like the existing Bonus Rajipo activities. One-time
          tasks appear once and disappear for a user after they&apos;re marked done. Dates limit when a task is visible (leave
          blank for no limit).
        </p>

        <button
          onClick={handleCreate}
          disabled={creating || !name.trim()}
          className="flex items-center justify-center gap-1.5 h-10 bg-orange-600 text-white font-semibold rounded-xl hover:bg-orange-700 transition-colors disabled:opacity-60"
        >
          <Plus className="w-4 h-4" />
          {creating ? 'Adding…' : 'Add Task'}
        </button>
      </div>

      {/* Existing tasks */}
      {tasks.length === 0 ? (
        <p className="text-sm text-orange-400 text-center py-4">No bonus tasks yet.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {tasks.map((task) => (
            <div key={task.id} className="bg-white rounded-2xl border border-orange-100 p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-2 py-0.5 rounded-lg bg-orange-100 text-orange-600 uppercase tracking-wide flex-shrink-0">
                  {task.type === 'recurring' ? 'Recurring' : 'One-time'}
                </span>
                <label className="flex items-center gap-1.5 text-xs text-orange-500 ml-auto flex-shrink-0">
                  <input
                    type="checkbox"
                    checked={task.active}
                    onChange={(e) => updateLocal(task.id, { active: e.target.checked })}
                    className="accent-orange-600"
                  />
                  Active
                </label>
                <button
                  onClick={() => handleDelete(task.id)}
                  className="p-1.5 rounded-lg text-orange-300 hover:text-red-500 hover:bg-red-50 transition-colors flex-shrink-0"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={task.name}
                  onChange={(e) => updateLocal(task.id, { name: e.target.value })}
                  className="flex-1 h-9 px-3 rounded-xl border-2 border-orange-200 text-sm text-orange-900 focus:outline-none focus:border-orange-600"
                />
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={task.points}
                  onChange={(e) => updateLocal(task.id, { points: Number(e.target.value) })}
                  className="w-20 h-9 px-2 rounded-xl border-2 border-orange-200 text-center text-sm text-orange-900 font-semibold focus:outline-none focus:border-orange-600 flex-shrink-0"
                />
              </div>

              <div className="flex gap-2">
                <input
                  type="date"
                  value={task.startDate ?? ''}
                  onChange={(e) => updateLocal(task.id, { startDate: e.target.value || null })}
                  className="flex-1 h-9 px-3 rounded-xl border-2 border-orange-200 text-sm text-orange-900 focus:outline-none focus:border-orange-600"
                />
                <input
                  type="date"
                  value={task.endDate ?? ''}
                  onChange={(e) => updateLocal(task.id, { endDate: e.target.value || null })}
                  className="flex-1 h-9 px-3 rounded-xl border-2 border-orange-200 text-sm text-orange-900 focus:outline-none focus:border-orange-600"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-orange-500">
                <input
                  type="checkbox"
                  checked={task.customReminderAllowed ?? false}
                  onChange={(e) => updateLocal(task.id, { customReminderAllowed: e.target.checked })}
                  className="accent-orange-600"
                />
                Allow custom reminder (user picks day of week + time)
              </label>

              <button
                onClick={() => handleSaveRow(task)}
                disabled={rowState[task.id] === 'saving'}
                className="h-9 rounded-xl text-sm font-semibold bg-orange-100 text-orange-700 hover:bg-orange-200 transition-colors disabled:opacity-60 flex items-center justify-center gap-1.5"
              >
                {rowState[task.id] === 'saved' ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Saved
                  </>
                ) : rowState[task.id] === 'saving' ? (
                  'Saving…'
                ) : (
                  'Save'
                )}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
