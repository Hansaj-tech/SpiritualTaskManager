interface BapsLogoProps {
  className?: string
}

// Used inside fixed light-colored badges (login, onboarding, guru carousel)
// that don't themselves change with the app's dark mode, so this always
// renders the light-on-cream mark. The navbar's own brand mark swaps with
// the theme separately, since its badge background does too.
export function BapsLogo({ className = 'w-12 h-12 object-contain' }: BapsLogoProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/aahanik-app-icon-light.svg" alt="Aahanik" className={className} />
  )
}
