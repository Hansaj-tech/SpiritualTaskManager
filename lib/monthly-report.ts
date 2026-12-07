import jsPDF, { GState } from 'jspdf'
import { format, parseISO, getDaysInMonth, differenceInCalendarDays } from 'date-fns'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import type { DayLog, ActivityDefinition, UserProfile, BonusTask } from '@/types'
import { ACTIVITY_IDS } from '@/lib/constants'

type RGB = [number, number, number]

interface Palette {
  bg: RGB
  panel: RGB
  panelAlt: RGB
  text: RGB
  muted: RGB
  accent: RGB
  heat1: RGB
  heat2: RGB
}

// Header is the fixed brand mark — identical orange band in both themes.
const HEADER_BG: RGB = [255, 143, 64]
const HEADER_WORDMARK: RGB = [24, 18, 13]
const HEADER_SUB: RGB = [90, 54, 22]

// Black + orange only. Only the body (background, panels, text) swaps
// between light and dark — one accent color throughout, no secondary hue.
function getPalette(isDark: boolean): Palette {
  if (isDark) {
    return {
      bg: [18, 15, 13],
      panel: [35, 29, 24],
      panelAlt: [27, 23, 19],
      text: [244, 238, 230],
      muted: [158, 146, 132],
      accent: [255, 143, 64],
      heat1: [84, 62, 46],
      heat2: [176, 98, 48],
    }
  }
  return {
    bg: [255, 255, 255],
    panel: [247, 237, 227],
    panelAlt: [251, 245, 238],
    text: [26, 20, 14],
    muted: [122, 110, 98],
    accent: [224, 92, 0],
    heat1: [240, 211, 184],
    heat2: [255, 165, 97],
  }
}

export interface OneTimeCompletion {
  pointsEarned: number
  completedAt: Date
}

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

function sectionLabel(doc: jsPDF, text: string, x: number, y: number, pal: Palette): void {
  doc.setFillColor(...pal.accent)
  doc.roundedRect(x, y - 2.6, 2.4, 2.4, 0.6, 0.6, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...pal.muted)
  doc.text(text, x + 4.5, y)
}

function highlightLine(avgCompletion: number): string {
  if (avgCompletion >= 85) return 'Outstanding consistency this month — Jai Swaminarayan!'
  if (avgCompletion >= 60) return 'Strong month overall — keep the momentum going.'
  if (avgCompletion >= 30) return 'A steady start — there is room to build further next month.'
  return 'Every activity counts — a fresh month is a fresh start.'
}

/**
 * Builds and downloads a one-page PDF summary of a user's activity for a
 * given month, entirely client-side from data already fetched for this view.
 * Colors follow the caller's current app theme (light or dark).
 */
export async function generateMonthlyReportPdf(
  profile: Pick<UserProfile, 'displayName' | 'kshetra'>,
  monthKey: string, // 'YYYY-MM'
  logs: DayLog[],
  activityDefs: ActivityDefinition[],
  bonusTasks: BonusTask[] = [],
  oneTimeCompletions: Record<string, OneTimeCompletion> = {},
  isDark: boolean = false
): Promise<void> {
  const pal = getPalette(isDark)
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

  const recurringBonusRows = bonusTasks
    .filter((t) => t.type === 'recurring')
    .map((t) => {
      const done = logs.filter((l) => l.activities[t.id]?.done).length
      return { name: t.name, done, points: done * t.points }
    })
    .filter((r) => r.done > 0)

  const oneTimeRows = bonusTasks
    .filter((t) => t.type === 'one-time' && oneTimeCompletions[t.id])
    .map((t) => ({ name: t.name, points: oneTimeCompletions[t.id].pointsEarned }))

  const bonusTotal =
    recurringBonusRows.reduce((s, r) => s + r.points, 0) + oneTimeRows.reduce((s, r) => s + r.points, 0)

  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = 210
  const pageH = 297
  const marginX = 18
  const contentW = pageW - marginX * 2
  let y = 0

  doc.setFillColor(...pal.bg)
  doc.rect(0, 0, pageW, pageH, 'F')

  // ---- Header: fixed black band, identical in both themes ----
  const bandH = 34
  doc.setFillColor(...HEADER_BG)
  doc.rect(0, 0, pageW, bandH, 'F')
  doc.setFillColor(255, 255, 255)
  doc.setGState(new GState({ opacity: 0.05 }))
  doc.triangle(pageW * 0.62, 0, pageW, 0, pageW, bandH * 0.85, 'F')
  doc.setGState(new GState({ opacity: 1 }))

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.setTextColor(...HEADER_WORDMARK)
  doc.text('Aahanik', marginX, 20)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(...HEADER_SUB)
  doc.text('MONTHLY REPORT', pageW - marginX, 14, { align: 'right' })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...HEADER_WORDMARK)
  doc.text(monthLabel, pageW - marginX, 22, { align: 'right' })

  y = bandH + 13

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(...pal.text)
  doc.text(profile.displayName || 'Member', marginX, y)
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...pal.muted)
  doc.text(profile.kshetra ? `${profile.kshetra} Kshetra` : '—', marginX, y)
  y += 11

  // ---- Row: hero stat (left) + compact secondary stats (right) ----
  const rowStatsY = y
  const rowStatsH = 34
  const heroW = 100
  doc.setFillColor(...pal.panel)
  doc.roundedRect(marginX, rowStatsY, heroW, rowStatsH, 3, 3, 'F')
  doc.setFillColor(...pal.accent)
  doc.roundedRect(marginX, rowStatsY, 3, rowStatsH, 1.5, 1.5, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(30)
  doc.setTextColor(...pal.accent)
  doc.text(String(totalPoints), marginX + 12, rowStatsY + 19)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...pal.muted)
  doc.text('RAJIPO EARNED', marginX + 12, rowStatsY + 25.5)
  doc.setFont('helvetica', 'italic')
  doc.setFontSize(8)
  doc.setTextColor(...pal.text)
  const wrappedHighlight = doc.splitTextToSize(highlightLine(avgCompletion), heroW - 18)
  doc.text(wrappedHighlight, marginX + 12, rowStatsY + 30.5)

  const secondary: [string, string][] = [
    ['Days done', `${completedDates.length}/${daysInMonth}`],
    ['Best streak', String(bestStreak)],
    ['Avg. complete', `${avgCompletion}%`],
  ]
  const secX = marginX + heroW + 6
  const secW = pageW - marginX - secX
  const secGap = 2.5
  const secH = (rowStatsH - secGap * 2) / 3
  secondary.forEach(([label, val], i) => {
    const sy = rowStatsY + i * (secH + secGap)
    doc.setFillColor(...pal.panel)
    doc.roundedRect(secX, sy, secW, secH, 2, 2, 'F')
    doc.setFillColor(...pal.accent)
    doc.roundedRect(secX, sy, 2, secH, 1, 1, 'F')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...pal.muted)
    doc.text(label.toUpperCase(), secX + 5, sy + secH / 2 + 1.1)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11.5)
    doc.setTextColor(...pal.accent)
    doc.text(val, pageW - marginX - 3, sy + secH / 2 + 1.1, { align: 'right' })
  })

  y = rowStatsY + rowStatsH + 10

  // ---- Row: heatmap (left) + bonus Rajipo (right) ----
  const rowGlanceY = y
  const heatmapColW = 72
  const bonusColX = marginX + heatmapColW + 8
  const bonusColW = pageW - marginX - bonusColX

  sectionLabel(doc, 'DAILY COMPLETION', marginX, rowGlanceY, pal)
  const dowLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
  const cellGap = 1.2
  const cell = 8.5
  let hy = rowGlanceY + 8
  dowLabels.forEach((d, i) => {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6)
    doc.setTextColor(...pal.muted)
    doc.text(d, marginX + i * (cell + cellGap) + cell / 2, hy, { align: 'center' })
  })
  hy += 3
  let col = firstWeekday
  let row = 0
  for (let day = 1; day <= daysInMonth; day++) {
    const dateKey = `${monthKey}-${String(day).padStart(2, '0')}`
    const log = logByDate.get(dateKey)
    const doneCount = log ? ACTIVITY_IDS.filter((id) => log.activities[id]?.done).length : 0
    const pct = doneCount / ACTIVITY_IDS.length
    const fill = pct === 0 ? pal.panelAlt : pct < 0.5 ? pal.heat1 : pct < 1 ? pal.heat2 : pal.accent
    const x = marginX + col * (cell + cellGap)
    const yy = hy + row * (cell + cellGap)
    doc.setFillColor(...fill)
    doc.roundedRect(x, yy, cell, cell, 1, 1, 'F')
    col++
    if (col > 6) {
      col = 0
      row++
    }
  }
  const heatmapRows = row + (col > 0 ? 1 : 0)
  const heatmapBottom = hy + heatmapRows * (cell + cellGap)

  sectionLabel(doc, `BONUS RAJIPO  ·  ${bonusTotal} pts`, bonusColX, rowGlanceY, pal)
  let by = rowGlanceY + 8
  if (recurringBonusRows.length === 0 && oneTimeRows.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...pal.muted)
    doc.text('No bonus tasks completed this month.', bonusColX, by)
    by += 6
  } else {
    let rowIdx = 0
    const allBonusRows = [
      ...recurringBonusRows.map((r) => ({ label: `${r.name} (recurring)`, value: `${r.done}× · ${r.points} pts` })),
      ...oneTimeRows.map((r) => ({ label: `${r.name} (one-time)`, value: `${r.points} pts` })),
    ]
    allBonusRows.forEach((r) => {
      if (rowIdx % 2 === 0) {
        doc.setFillColor(...pal.panelAlt)
        doc.rect(bonusColX - 2, by - 4, bonusColW + 4, 6.4, 'F')
      }
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(...pal.text)
      const wrapped = doc.splitTextToSize(r.label, bonusColW - 2)
      doc.text(wrapped[0], bonusColX, by)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.5)
      doc.setTextColor(...pal.accent)
      doc.text(r.value, bonusColX + bonusColW, by + 3.6, { align: 'right' })
      by += 6.4
      rowIdx++
    })
  }

  y = Math.max(heatmapBottom, by) + 10

  // ---- Full width: By Activity ----
  sectionLabel(doc, 'BY ACTIVITY', marginX, y, pal)
  y += 6

  const barX = pageW - marginX - 42
  activityRows.forEach((a, i) => {
    if (i % 2 === 0) {
      doc.setFillColor(...pal.panelAlt)
      doc.rect(marginX - 3, y - 4, contentW + 6, 6, 'F')
    }
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9.5)
    doc.setTextColor(...pal.text)
    doc.text(a.name, marginX, y)

    const pct = Math.min(1, a.done / daysInMonth)
    doc.setFillColor(...pal.panel)
    doc.roundedRect(barX, y - 2.7, 32, 2.4, 1.2, 1.2, 'F')
    doc.setFillColor(...pal.accent)
    doc.roundedRect(barX, y - 2.7, 32 * pct, 2.4, 1.2, 1.2, 'F')

    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...pal.accent)
    doc.text(`${a.done}/${daysInMonth}`, pageW - marginX, y, { align: 'right' })

    y += 6
  })

  y += 8
  doc.setFillColor(...pal.accent)
  doc.roundedRect(pageW / 2 - 7, y, 14, 0.7, 0.35, 0.35, 'F')
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...pal.muted)
  doc.text('Generated by Aahanik · aahanik.online', pageW / 2, y, { align: 'center' })

  const fileName = `Aahanik-Report-${format(monthDate, 'MMM-yyyy')}.pdf`

  if (Capacitor.isNativePlatform()) {
    // Android's WebView doesn't hand blob: downloads off to the system
    // download manager, so doc.save() silently does nothing there. Write the
    // bytes to disk via Filesystem instead, then hand them to the native
    // share sheet so the user can save/open/send the PDF wherever they like.
    const dataUri = doc.output('datauristring')
    const base64 = dataUri.replace(/^data:.+;base64,/, '')
    const written = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
    })
    await Share.share({ title: 'Aahanik Monthly Report', files: [written.uri] })
    return
  }

  doc.save(fileName)
}
