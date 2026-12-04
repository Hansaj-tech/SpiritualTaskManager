import type { CapacitorConfig } from '@capacitor/cli'

// Points the native shell at the live deployed site. For local dev-server
// testing instead, temporarily swap this to 'http://localhost:3000' (Android
// emulator/physical device via `adb reverse tcp:3000 tcp:3000`) and set
// cleartext: true.
const PROD_URL = 'https://www.aahanik.online'

const config: CapacitorConfig = {
  appId: 'online.aahanik.app',
  appName: 'Aahanik',
  webDir: 'public',
  server: {
    url: PROD_URL,
    cleartext: false,
    // Local bundled fallback page (public/offline.html) shown instead of the
    // default system error page when the main frame fails to load — no
    // internet, server down, etc. Keep its "Retry" button's URL in sync with
    // PROD_URL above if that ever changes.
    errorPath: 'offline.html',
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_notify',
      iconColor: '#e05c00',
    },
  },
}

export default config
