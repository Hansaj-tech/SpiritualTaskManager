'use client'

import * as Checkbox from '@radix-ui/react-checkbox'
import { Check, CalendarClock } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { BonusTask } from '@/types'

interface BonusTaskRowProps {
  task: BonusTask
  done: boolean
  onToggle: (done: boolean) => void
}

export function BonusTaskRow({ task, done, onToggle }: BonusTaskRowProps) {
  return (
    <div className={cn(done && 'bg-orange-100/60 dark:bg-stone-800/60')}>
      <div className="flex items-center gap-3 px-4 py-3.5">
        <Checkbox.Root
          checked={done}
          onCheckedChange={(val) => onToggle(val === true)}
          className={cn(
            'w-6 h-6 rounded-lg border-2 flex items-center justify-center flex-shrink-0 transition-all duration-200 outline-none',
            done
              ? 'border-orange-500 bg-orange-500 shadow-sm'
              : 'border-orange-200 dark:border-stone-600 bg-white dark:bg-stone-800 hover:border-orange-400 active:scale-95'
          )}
        >
          <Checkbox.Indicator>
            <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
          </Checkbox.Indicator>
        </Checkbox.Root>

        <div className="flex-1 min-w-0">
          <span
            className={cn(
              'text-sm font-medium block truncate',
              done ? 'text-orange-300 line-through' : 'text-orange-900 dark:text-orange-50'
            )}
          >
            {task.name}
          </span>
          {task.endDate && (
            <span className="text-xs text-orange-400 flex items-center gap-1">
              <CalendarClock className="w-3 h-3" /> Ends {task.endDate}
            </span>
          )}
        </div>

        <span
          className={cn(
            'text-xs font-bold px-2 py-1 rounded-lg flex-shrink-0',
            done ? 'text-orange-400 bg-orange-100 dark:bg-stone-700' : 'text-orange-500 bg-orange-50 dark:bg-stone-800'
          )}
        >
          +{task.points}
        </span>
      </div>
    </div>
  )
}
