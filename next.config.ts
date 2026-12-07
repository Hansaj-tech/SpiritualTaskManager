import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The app only ever renders avatars via plain <img> tags, never next/image,
  // so no remotePatterns are needed — leaving this wildcarded let the
  // Next.js Image Optimization endpoint (/_next/image) fetch any attacker-
  // supplied https URL.
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          // Firebase signInWithPopup requires the opener page to allow
          // popup communication. Vercel's default 'same-origin' blocks it.
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
};

export default nextConfig;
