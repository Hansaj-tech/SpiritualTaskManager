'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Send, Loader2 } from 'lucide-react'
import { useAuth } from '@/contexts/auth-context'
import { auth } from '@/lib/firebase'
import { KSHETRA_OPTIONS } from '@/lib/constants'

export default function AdminNotifyPage() {
  const { userProfile } = useAuth()
  const router = useRouter()

  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [targetKshetra, setTargetKshetra] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ sent: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (userProfile && !userProfile.isAdmin) {
      router.replace('/admin')
    }
  }, [userProfile, router])

  async function handleSend() {
    if (!auth.currentUser) return
    setSending(true)
    setResult(null)
    setError(null)
    try {
      const idToken = await auth.currentUser.getIdToken()
      const res = await fetch('/api/fcm/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          targetKshetra: targetKshetra || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Failed to send notification')
      } else {
        setResult({ sent: data.sent })
        setTitle('')
        setBody('')
      }
    } catch {
      setError('Failed to send notification')
    } finally {
      setSending(false)
    }
  }

  const canSend = title.trim().length > 0 && body.trim().length > 0 && !sending

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold text-orange-900">Push Notification</h1>

      <div className="bg-white rounded-2xl border border-orange-100 p-4 flex flex-col gap-4">
        <div>
          <label className="text-sm font-medium text-orange-900 mb-2 block">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Don't forget your evening aarti!"
            maxLength={100}
            className="w-full px-3 py-2 rounded-xl border-2 border-orange-200 text-orange-900 text-sm focus:outline-none focus:border-orange-600"
          />
        </div>

        <div>
          <label className="text-sm font-medium text-orange-900 mb-2 block">Message</label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            maxLength={300}
            placeholder="Write the notification message…"
            className="w-full px-3 py-2 rounded-xl border-2 border-orange-200 text-orange-900 text-sm resize-none focus:outline-none focus:border-orange-600"
          />
        </div>

        <div>
          <label className="text-sm font-medium text-orange-900 mb-2 block">Audience</label>
          <select
            value={targetKshetra}
            onChange={(e) => setTargetKshetra(e.target.value)}
            className="w-full h-10 px-3 rounded-xl border-2 border-orange-200 text-orange-900 text-sm focus:outline-none focus:border-orange-600 bg-white"
          >
            <option value="">All users</option>
            {KSHETRA_OPTIONS.map((k) => (
              <option key={k} value={k}>{k} only</option>
            ))}
          </select>
        </div>

        <p className="text-xs text-orange-400">
          Sends immediately to every device (web and app) currently registered for push notifications
          for the selected audience.
        </p>

        {error && (
          <p className="text-sm text-red-600 bg-red-50 rounded-xl px-3 py-2">{error}</p>
        )}
        {result && (
          <p className="text-sm text-green-700 bg-green-50 rounded-xl px-3 py-2">
            Sent to {result.sent} device{result.sent === 1 ? '' : 's'}.
          </p>
        )}

        <button
          onClick={handleSend}
          disabled={!canSend}
          className="flex items-center justify-center gap-2 h-11 bg-orange-600 text-white font-semibold rounded-xl hover:bg-orange-700 transition-colors disabled:opacity-60"
        >
          {sending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" /> Sending…
            </>
          ) : (
            <>
              <Send className="w-4 h-4" /> Send Notification
            </>
          )}
        </button>
      </div>
    </div>
  )
}
