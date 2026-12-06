import jsPDF from 'jspdf'
import { format, parseISO, getDaysInMonth, differenceInCalendarDays } from 'date-fns'
import type { DayLog, ActivityDefinition, UserProfile } from '@/types'
import { ACTIVITY_IDS } from '@/lib/constants'

type RGB = [number, number, number]
const PRIMARY: RGB = [224, 92, 0]
const PRIMARY_DARK: RGB = [191, 76, 0]
const SOFT: RGB = [255, 243, 224]
const BORDER: RGB = [255, 224, 178]
const TEXT: RGB = [26, 15, 0]
const MUTED: RGB = [138, 106, 70]
const MID: RGB = [255, 206, 143]
const HIGH: RGB = [255, 160, 71]

function longestCompletedStreak(doneDates: string[]): number {
  if (doneDates.length === 0) return 0
  const sorted = [...doneDates].sort()
  let best = 1
  let run = 1
  for (let i = 1; i < sorted.length; i++) {
    const diff = differenceInCalendarDays(parseISO(sorted[i]), parseISO(sorted[i - 1]))
    run = diff === 1 ? run + 1 : 1
    best = Math.max(best, run)
  }
  return best
}

/**
 * Builds and downloads a one-page PDF summary of a user's activity for a
 * given month, entirely client-side from data already fetched for this view.
 */
export function generateMonthlyReportPdf(
  profile: Pick<UserProfile, 'displayName' | 'kshetra'>,
  monthKey: string, // 'YYYY-MM'
  logs: DayLog[],
  activityDefs: ActivityDefinition[]
): void {
  const monthDate = parseISO(`${monthKey}-01`)
  const monthLabel = format(monthDate, 'MMMM yyyy')
  const daysInMonth = getDaysInMonth(monthDate)
  const firstWeekday = monthDate.getDay() // 0=Sun..6=Sat

  const logByDate = new Map(logs.map((l) => [l.date, l]))
  const totalPoints = logs.reduce((s, l) => s + (l.totalPoints || 0), 0)
  const completedDates = logs.filter((l) => l.allCompleted).map((l) => l.date)
  const bestStreak = longestCompletedStreak(completedDates)
  const avgCompletion = daysInMonth
    ? Math.round(
        (logs.reduce((s, l) => {
          const doneCount = ACTIVITY_IDS.filter((id) => l.activities[id]?.done).length
          return s + doneCount / ACTIVITY_IDS.length
        }, 0) /
          daysInMonth) *
          100
      )
    : 0

  const mainIds: string[] = ACTIVITY_IDS
  const activityRows = activityDefs
    .filter((a) => mainIds.includes(a.id) || logs.some((l) => l.activities[a.id]))
    .map((a) => ({ name: a.name, done: logs.filter((l) => l.activities[a.id]?.done).length }))

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = 210
  const marginX = 18
  let y = 20

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.setTextColor(...PRIMARY_DARK)
  doc.text('Aahanik', marginX, y)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...MUTED)
  doc.text('Monthly Report', pageW - marginX, y - 4, { align: 'right' })
  doc.text(monthLabel, pageW - marginX, y + 1, { align: 'right' })
  y += 4
  doc.setDrawColor(...BORDER)
  doc.line(marginX, y, pageW - marginX, y)
  y += 10

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(...TEXT)
  doc.text(profile.displayName || 'Member', marginX, y)
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...MUTED)
  doc.text(profile.kshetra ? `${profile.kshetra} Kshetra` : '—', marginX, y)
  y += 10

  const stats: [string, string][] = [
    [String(totalPoints), 'Rajipo'],
    [`${completedDates.length}/${daysInMonth}`, 'Days done'],
    [String(bestStreak), 'Best streak'],
    [`${avgCompletion}%`, 'Avg. complete'],
  ]
  const statGap = 3
  const statW = (pageW - marginX * 2 - statGap * 3) / 4
  stats.forEach(([val, label], i) => {
    const x = marginX + i * (statW + statGap)
    doc.setFillColor(...SOFT)
    doc.roundedRect(x, y, statW, 18, 2, 2, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.setTextColor(...PRIMARY_DARK)
    doc.text(val, x + statW / 2, y + 9, { align: 'center' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(label.toUpperCase(), x + statW / 2, y + 14.5, { align: 'center' })
  })
  y += 26

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...MUTED)
  doc.text('DAILY COMPLETION', marginX, y)
  y += 5

  const dowLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
  const cellGap = 1.5
  const cell = (pageW - marginX * 2 - cellGap * 6) / 7
  dowLabels.forEach((d, i) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(...MUTED)
    doc.text(d, marginX + i * (cell + cellGap) + cell / 2, y, { align: 'center' })
  })
  y += 3

  let col = firstWeekday
  let row = 0
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${monthKey}-${String(day).padStart(2, '0')}`
    const log = logByDate.get(dateKey)
    const doneCount = log ? ACTIVITY_IDS.filter((id) => log.activities[id]?.done).length : 0
    const pct = doneCount / ACTIVITY_IDS.length
    const fill = pct === 0 ? SOFT : pct < 0.5 ? MID : pct < 1 ? HIGH : PRIMARY
    const x = marginX + col * (cell + cellGap)
    const yy = y + row * (cell + cellGap)
    doc.setFillColor(...fill)
    doc.roundedRect(x, yy, cell, cell, 1, 1, 'F')
    col++
    if (col > 6) {
      col = 0
      row++
    }
  }
  const rowsUsed = row + (col > 0 ? 1 : 0)
  y += rowsUsed * (cell + cellGap) + 8

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...MUTED)
  doc.text('BY ACTIVITY', marginX, y)
  y += 6

  const barX = pageW - marginX - 40
  activityRows.forEach((a) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(...TEXT)
    doc.text(a.name, marginX, y)

    const pct = Math.min(1, a.done / daysInMonth)
    doc.setFillColor(...SOFT)
    doc.roundedRect(barX, y - 3, 30, 2.4, 1, 1, 'F')
    doc.setFillColor(...PRIMARY)
    doc.roundedRect(barX, y - 3, 30 * pct, 2.4, 1, 1, 'F')

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...PRIMARY_DARK)
    doc.text(`${a.done}/${daysInMonth}`, pageW - marginX, y, { align: 'right' })

    y += 7
  })

  y += 6
  doc.setDrawColor(...BORDER)
  doc.line(marginX, y, pageW - marginX, y)
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...MUTED)
  doc.text('Generated by Aahanik · aahanik.online', pageW / 2, y, { align: 'center' })

  doc.save(`Aahanik-Report-${format(monthDate, 'MMM-yyyy')}.pdf`)
}
