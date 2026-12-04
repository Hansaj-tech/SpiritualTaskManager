'use client'

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithCredential,
  GoogleAuthProvider,
  signOut,
  type User,
} from 'firebase/auth'
import { onSnapshot, doc } from 'firebase/firestore'
import { Capacitor } from '@capacitor/core'
import { FirebaseAuthentication } from '@capacitor-firebase/authentication'
import { auth, db, googleProvider } from '@/lib/firebase'
import {
  getOrCreateUserProfile,
  docToUserProfile,
  updateUserKshetra,
  updateUserProfileData,
} from '@/lib/firestore-helpers'
import type { UserProfile } from '@/types'
import Cookies from 'js-cookie'

interface AuthContextValue {
  user: User | null
  userProfile: UserProfile | null
  loading: boolean
  loginWithGoogle: () => Promise<void>
  logout: () => Promise<void>
  updateKshetra: (kshetra: string) => Promise<void>
  updateProfile: (data: { displayName?: string; photoURL?: string | null }) => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let unsubProfile: (() => void) | null = null

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      // Tear down previous profile listener whenever auth state changes
      if (unsubProfile) { unsubProfile(); unsubProfile = null }

      if (firebaseUser) {
        Cookies.set('aahanik-uid', firebaseUser.uid, { expires: 30, sameSite: 'Lax' })
        setUser(firebaseUser)
        try {
          const profile = await getOrCreateUserProfile(firebaseUser.uid, {
            displayName: firebaseUser.displayName ?? '',
            email: firebaseUser.email ?? '',
            photoURL: firebaseUser.photoURL,
          })
          setUserProfile(profile)
          if (profile.kshetra) {
            Cookies.set('aahanik-onboarded', '1', { expires: 30, sameSite: 'Lax' })
          }
        } catch {
          // Firestore unavailable — user can still navigate; profile loads on retry
        }

        // Keep userProfile in sync with Firestore in real-time so streak/rajipo
        // values are always current (not frozen at login time).
        unsubProfile = onSnapshot(doc(db, 'users', firebaseUser.uid), (snap) => {
          if (snap.exists()) {
            const updated = docToUserProfile(firebaseUser.uid, snap.data())
            setUserProfile(updated)
            if (updated.kshetra) {
              Cookies.set('aahanik-onboarded', '1', { expires: 30, sameSite: 'Lax' })
            }
          }
        })
      } else {
        setUser(null)
        setUserProfile(null)
        Cookies.remove('aahanik-uid')
        Cookies.remove('aahanik-onboarded')
      }
      setLoading(false)
    })

    return () => {
      unsubAuth()
      if (unsubProfile) unsubProfile()
    }
  }, [])

  async function loginWithGoogle() {
    if (Capacitor.isNativePlatform()) {
      // signInWithPopup/signInWithRedirect don't work inside a native WebView —
      // Google blocks OAuth there. Use the native Google Sign-In flow instead,
      // then bridge the resulting credential into the Firebase Auth JS SDK so
      // the rest of the app (onAuthStateChanged, Firestore rules, etc.) behaves
      // identically to the web flow.
      // useCredentialManager:false falls back to the classic GoogleSignInClient
      // intent flow. The newer Credential Manager API (the default) has known
      // "[16] Account reauth failed" issues on some emulator images.
      const result = await FirebaseAuthentication.signInWithGoogle({ useCredentialManager: false })
      const idToken = result.credential?.idToken
      if (!idToken) throw new Error('Google sign-in did not return an ID token')
      const credential = GoogleAuthProvider.credential(idToken)
      await signInWithCredential(auth, credential)
      return
    }
    await signInWithPopup(auth, googleProvider)
  }

  async function logout() {
    await signOut(auth)
    Cookies.remove('aahanik-uid')
    Cookies.remove('aahanik-onboarded')
  }

  async function updateKshetra(kshetra: string) {
    if (!user) return
    await updateUserKshetra(user.uid, kshetra)
    setUserProfile(prev => (prev ? { ...prev, kshetra } : null))
    Cookies.set('aahanik-onboarded', '1', { expires: 30, sameSite: 'Lax' })
  }

  async function updateProfile(data: { displayName?: string; photoURL?: string | null }) {
    if (!user) return
    await updateUserProfileData(user.uid, data)
    setUserProfile(prev => (prev ? { ...prev, ...data } : null))
  }

  async function refreshProfile() {
    if (!user) return
    const profile = await getOrCreateUserProfile(user.uid, {
      displayName: user.displayName ?? '',
      email: user.email ?? '',
      photoURL: user.photoURL,
    })
    setUserProfile(profile)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        loading,
        loginWithGoogle,
        logout,
        updateKshetra,
        updateProfile,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
