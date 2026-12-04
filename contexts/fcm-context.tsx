'use client'

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { getMessagingInstance, auth } from '@/lib/firebase'

interface FcmContextValue {
  hasPermission: boolean
  requestPermission: () => Promise<string | null>
}

const FcmContext = createContext<FcmContextValue>({
  hasPermission: false,
  requestPermission: async () => null,
})

async function saveToken(token: string): Promise<void> {
  if (!auth.currentUser) return
  try {
    const idToken = await auth.currentUser.getIdToken()
    await fetch('/api/fcm/save-token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ token }),
    })
  } catch {
    // Best-effort — a failed save just means this device won't receive push until next attempt
  }
}

export function FcmProvider({ children }: { children: ReactNode }) {
  const [hasPermission, setHasPermission] = useState(false)

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) {
      if (typeof Notification !== 'undefined') {
        setHasPermission(Notification.permission === 'granted')
      }
      return
    }

    function syncPermission() {
      PushNotifications.checkPermissions().then((status) => {
        const granted = status.receive === 'granted'
        setHasPermission(granted)
        // Permission can already be granted without us ever having registered
        // for a token (e.g. pre-Android-13 devices default to granted, a
        // reinstall invalidated the previous token, or the user flipped it
        // on from system Settings instead of our in-app banner) — always
        // (re)register rather than waiting on a banner that may never show.
        if (granted) PushNotifications.register()
      })
    }

    syncPermission()
    // System Settings changes don't notify the app directly — re-check
    // whenever the WebView regains focus (e.g. returning from Settings).
    document.addEventListener('visibilitychange', syncPermission)
    window.addEventListener('focus', syncPermission)
    return () => {
      document.removeEventListener('visibilitychange', syncPermission)
      window.removeEventListener('focus', syncPermission)
    }
  }, [])

  // Native: listen for the FCM token once registered, and for incoming push while foregrounded
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return

    const registrationHandle = PushNotifications.addListener('registration', (token) => {
      saveToken(token.value)
    })
    const receivedHandle = PushNotifications.addListener('pushNotificationReceived', () => {
      // Android shows a system notification automatically while the app is backgrounded;
      // foreground display, if ever needed, would go here.
    })

    return () => {
      registrationHandle.then((h) => h.remove())
      receivedHandle.then((h) => h.remove())
    }
  }, [])

  // Web: listen for foreground FCM messages
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return
    let unsub: (() => void) | undefined
    getMessagingInstance().then(async (messaging) => {
      if (!messaging) return
      const { onMessage } = await import('firebase/messaging')
      unsub = onMessage(messaging, (payload) => {
        if (Notification.permission === 'granted' && payload.notification) {
          new Notification(payload.notification.title ?? 'Aahanik', {
            body: payload.notification.body,
            icon: '/icon-192x192.png',
            requireInteraction: true,
          })
        }
      })
    })
    return () => unsub?.()
  }, [])

  async function requestPermission(): Promise<string | null> {
    if (Capacitor.isNativePlatform()) {
      const status = await PushNotifications.requestPermissions()
      if (status.receive !== 'granted') return null
      setHasPermission(true)
      // Token arrives async via the 'registration' listener above, which saves it.
      await PushNotifications.register()
      return null
    }

    if (typeof Notification === 'undefined') return null
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') return null
    setHasPermission(true)

    try {
      const messaging = await getMessagingInstance()
      if (!messaging) return null
      const { getToken } = await import('firebase/messaging')
      const token = await getToken(messaging, {
        vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
      })
      if (token) await saveToken(token)
      return token
    } catch {
      return null
    }
  }

  return (
    <FcmContext.Provider value={{ hasPermission, requestPermission }}>
      {children}
    </FcmContext.Provider>
  )
}

export function useFcm() {
  return useContext(FcmContext)
}
