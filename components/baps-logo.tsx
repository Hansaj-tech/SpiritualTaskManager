interface BapsLogoProps {
  className?: string
}

export function BapsLogo({ className = 'w-12 h-12 object-contain' }: BapsLogoProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/app-logo.png"
      alt="Aahanik"
      className={className}
    />
  )
}
