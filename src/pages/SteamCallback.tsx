import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import SteamAuthService, { getSteamAuthUrl } from '../services/steamAuth'
import AuthService from '../services/auth'

interface VerifiedSteamLogin {
  playerId: string
  nickname: string
  steamId: string
  avatarUrl: string
  isNewAccount: boolean
}

function isVerifiedSteamLogin(value: unknown): value is VerifiedSteamLogin {
  if (typeof value !== 'object' || value === null) return false
  const result = value as Record<string, unknown>
  return (
    typeof result.playerId === 'string' &&
    typeof result.nickname === 'string' &&
    typeof result.steamId === 'string' &&
    typeof result.avatarUrl === 'string' &&
    typeof result.isNewAccount === 'boolean'
  )
}

function getServerError(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('error' in value)) return null
  return typeof value.error === 'string' ? value.error : null
}

export default function SteamCallback() {
  const navigate = useNavigate()
  const callbackStarted = useRef(false)
  const [status, setStatus] = useState<'loading' | 'error'>(() => {
    const params = new URLSearchParams(window.location.search)
    return params.has('error') || params.get('openid.mode') === 'cancel' ||
      (params.get('openid.mode') !== 'id_res' && !SteamAuthService.isLoggedIn())
      ? 'error'
      : 'loading'
  })
  const [errorMsg, setErrorMsg] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.has('error')) return params.get('error') ?? 'Steam login failed.'
    if (params.get('openid.mode') === 'cancel') return 'Steam login was cancelled.'
    if (params.get('openid.mode') !== 'id_res' && !SteamAuthService.isLoggedIn()) {
      return 'No Steam response was received.'
    }
    return ''
  })
  const [debugInfo] = useState(() => {
    const params: Record<string, string> = {}
    new URLSearchParams(window.location.search).forEach((value, key) => {
      params[key] = value
    })
    return JSON.stringify(params, null, 2)
  })
  const [showDebug, setShowDebug] = useState(false)

  const finishLogin = useCallback((data: VerifiedSteamLogin) => {
    SteamAuthService.saveSession({
      playerId: data.playerId,
      nickname: data.nickname,
      steamId: data.steamId,
      avatarUrl: data.avatarUrl,
      isNewAccount: data.isNewAccount,
    })
    const saved = AuthService.setPlayerSession({
      playerId: data.playerId,
      nickname: data.nickname,
      steamId: data.steamId,
      isNewAccount: data.isNewAccount,
    })
    if (!saved) {
      SteamAuthService.clearSession()
      setErrorMsg('Could not save your login session. Please try again.')
      setStatus('error')
      return
    }

    const destination = data.isNewAccount
      ? `/onboarding?playerId=${data.playerId}&steamName=${encodeURIComponent(data.nickname)}`
      : `/players/${data.playerId}`
    navigate(destination, { replace: true })
  }, [navigate])

  const handleSteamCallback = useCallback(async (params: Record<string, string>) => {
    try {
      const claimedId = params['openid.claimed_id'] ?? ''
      const steamId = claimedId.split('/').pop() ?? ''
      if (!/^\d{17}$/.test(steamId)) {
        setErrorMsg('The Steam response did not contain a valid Steam ID.')
        setStatus('error')
        return
      }

      const res = await fetch(getSteamAuthUrl('verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params }),
      })
      const data: unknown = await res.json().catch(() => null)

      if (!res.ok || !isVerifiedSteamLogin(data)) {
        setErrorMsg(
          getServerError(data) ??
          `Steam verification failed (server error ${res.status}).`
        )
        setStatus('error')
        return
      }

      finishLogin(data)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err))
      setStatus('error')
    }
  }, [finishLogin])

  useEffect(() => {
    const search = new URLSearchParams(window.location.search)
    const params: Record<string, string> = {}
    search.forEach((value, key) => { params[key] = value })

    const error = search.get('error')
    const mode = search.get('openid.mode')
    if (error || mode === 'cancel') return

    if (mode === 'id_res') {
      if (!callbackStarted.current) {
        callbackStarted.current = true
        // The handler updates state only after its async verification request resolves.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void handleSteamCallback(params)
      }
      return
    }

    if (SteamAuthService.isLoggedIn()) {
      const session = SteamAuthService.getSession()
      if (session) {
        navigate(`/players/${session.playerId}`, { replace: true })
        return
      }
    }

  }, [handleSteamCallback, navigate])

  return (
    <div className="fixed inset-0 flex items-center justify-center overflow-y-auto bg-black/90 px-4 py-6">
      {status === 'loading' ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center gap-4 text-center"
        >
          <div className="relative h-16 w-16">
            <div className="absolute inset-0 animate-spin rounded-full border-4 border-[#1b2838] border-t-[#66c0f4]" />
            <img src="https://store.steampowered.com/favicon.ico" alt="Steam" className="absolute inset-0 m-auto h-8 w-8" />
          </div>
          <p className="text-lg font-semibold text-[#66c0f4]">Signing in with Steam…</p>
          <p className="text-sm text-gray-400">Setting up your profile</p>
        </motion.div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex w-full max-w-lg flex-col items-center gap-4 text-center"
        >
          <div className="text-5xl" aria-hidden="true">⚠️</div>
          <h2 className="text-xl font-bold text-white">Steam Login Failed</h2>
          <p className="break-all text-sm text-red-300">{errorMsg}</p>
          <button onClick={() => setShowDebug((visible) => !visible)} className="text-xs text-gray-400 underline hover:text-gray-200">
            {showDebug ? 'Hide' : 'Show'} debug info
          </button>
          {showDebug && (
            <pre className="max-h-48 w-full overflow-auto rounded-lg p-3 text-left font-mono text-xs text-gray-400 break-all"
              style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
              {debugInfo}
            </pre>
          )}
          <button onClick={() => navigate('/player-login')}
            className="mt-2 rounded-lg border border-[#66c0f4]/40 bg-[#1b2838] px-6 py-2 text-[#66c0f4] transition-colors hover:bg-[#2a475e]">
            Back to Login
          </button>
        </motion.div>
      )}
    </div>
  )
}
