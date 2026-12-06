import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { BADGE_TIERS } from '@/components/profile/achievement-tab'

// Canvas-safe hex gradient stops per tier — mirrors each tier's Tailwind
// gradient class (which can't be read directly on a <canvas>).
const TIER_GRADIENTS: [string, string, string][] = [
  ['#B45309', '#F59E0B', '#CA8A04'], // Bronze
  ['#64748B', '#9CA3AF', '#CBD5E1'], // Silver
  ['#FACC15', '#FCD34D', '#EAB308'], // Gold
  ['#67E8F9', '#BAE6FD', '#60A5FA'], // Diamond
  ['#A78BFA', '#D8B4FE', '#818CF8'], // Platinum
]

const WIDTH = 1080
const HEIGHT = 1920

/** Renders a shareable 9:16 PNG for a badge-milestone celebration. */
export function renderAchievementCardBlob(
  displayName: string,
  tierIndex: number,
  points: number
): Promise<Blob | null> {
  const tier = BADGE_TIERS[Math.min(tierIndex, BADGE_TIERS.length - 1)]
  const [c1, c2, c3] = TIER_GRADIENTS[Math.min(tierIndex, TIER_GRADIENTS.length - 1)]

  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.resolve(null)

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, WIDTH * 0.3, HEIGHT)
  bg.addColorStop(0, c1)
  bg.addColorStop(0.5, c2)
  bg.addColorStop(1, c3)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  // Soft highlight near the top
  const glow = ctx.createRadialGradient(WIDTH / 2, HEIGHT * 0.1, 0, WIDTH / 2, HEIGHT * 0.1, WIDTH * 0.7)
  glow.addColorStop(0, 'rgba(255,255,255,0.35)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  const textDark = '#4a2500'
  const textFaint = 'rgba(74,37,0,0.72)'

  // Top wordmark
  ctx.fillStyle = textFaint
  ctx.font = '700 28px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('A A H A N I K', WIDTH / 2, 150)

  // Badge circle
  const badgeY = HEIGHT * 0.38
  const badgeR = 160
  const circleGlow = ctx.createRadialGradient(WIDTH / 2, badgeY - badgeR * 0.3, 0, WIDTH / 2, badgeY, badgeR)
  circleGlow.addColorStop(0, 'rgba(255,255,255,0.7)')
  circleGlow.addColorStop(0.6, 'rgba(255,255,255,0.22)')
  circleGlow.addColorStop(1, 'rgba(255,255,255,0.18)')
  ctx.fillStyle = circleGlow
  ctx.beginPath()
  ctx.arc(WIDTH / 2, badgeY, badgeR, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.lineWidth = 3
  ctx.stroke()

  ctx.font = '170px system-ui, "Noto Color Emoji", sans-serif'
  ctx.fillStyle = textDark
  ctx.fillText(tier.emoji, WIDTH / 2, badgeY + 12)

  // Tier name + milestone
  ctx.fillStyle = textDark
  ctx.font = '800 72px system-ui, sans-serif'
  ctx.fillText(tier.name.toUpperCase(), WIDTH / 2, badgeY + badgeR + 110)

  ctx.fillStyle = textFaint
  ctx.font = '600 38px system-ui, sans-serif'
  ctx.fillText(`${points.toLocaleString()} Rajipo milestone`, WIDTH / 2, badgeY + badgeR + 170)

  // Name + quote
  ctx.fillStyle = textDark
  ctx.font = '700 46px system-ui, sans-serif'
  ctx.fillText(displayName, WIDTH / 2, HEIGHT * 0.76)

  ctx.fillStyle = textFaint
  ctx.font = '400 32px system-ui, sans-serif'
  wrapCenteredText(ctx, 'Hari Saday Sathe Che — God is always with you. 🙏', WIDTH / 2, HEIGHT * 0.81, 760, 44)

  // Footer
  ctx.fillStyle = 'rgba(74,37,0,0.55)'
  ctx.font = '700 26px system-ui, sans-serif'
  ctx.fillText('AAHANIK.ONLINE', WIDTH / 2, HEIGHT - 90)

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

function wrapCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  startY: number,
  maxWidth: number,
  lineHeight: number
): void {
  const words = text.split(' ')
  let line = ''
  let y = startY
  for (const word of words) {
    const test = line ? `${line} ${word}` : word
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, y)
      line = word
      y += lineHeight
    } else {
      line = test
    }
  }
  if (line) ctx.fillText(line, cx, y)
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve((reader.result as string).split(',')[1] ?? '')
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}

/**
 * Shares the rendered card via the native share sheet, falling back to a
 * direct download. Android's WebView doesn't reliably support either
 * navigator.share(files) or an <a download> click, so native goes through
 * @capacitor/filesystem + @capacitor/share instead.
 */
export async function shareAchievementCard(
  displayName: string,
  tierIndex: number,
  points: number
): Promise<void> {
  const blob = await renderAchievementCardBlob(displayName, tierIndex, points)
  if (!blob) return

  const fileName = `aahanik-${BADGE_TIERS[tierIndex]?.name.toLowerCase() ?? 'badge'}.png`

  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(blob)
    const written = await Filesystem.writeFile({
      path: fileName,
      data: base64,
      directory: Directory.Cache,
    })
    await Share.share({ title: 'My Aahanik Achievement', files: [written.uri] })
    return
  }

  const file = new File([blob], fileName, { type: 'image/png' })
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My Aahanik Achievement' })
      return
    } catch {
      // user cancelled or share failed — fall through to download
    }
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}
