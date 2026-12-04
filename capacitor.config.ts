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
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
    },
  },
}

export default config
