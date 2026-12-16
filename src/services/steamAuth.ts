// src/services/steamAuth.ts
// Frontend helpers for Steam OpenID login flow
import { DATABASE_CONFIG } from '../utils'

export function getSteamAuthUrl(action: string): URL {
  const url = new URL(
    `${DATABASE_CONFIG.supabaseUrl.replace(/\/+$/, '')}/functions/v1/steam-auth`
  )
  url.searchParams.set('action', action)
  url.searchParams.set('apikey', DATABASE_CONFIG.supabaseAnonKey)
  return url
}

export interface SteamSession {
  playerId: string
  nickname: string
  steamId: string
  avatarUrl: string
  isNewAccount: boolean
}

const STEAM_SESSION_KEY = 'steamSession'

export const SteamAuthService = {
  /**
   * Redirect the browser to the Steam login page via the edge function.
   * The edge function handles the OpenID redirect to Steam.
   */
  initiateLogin() {
    window.location.assign(getSteamAuthUrl('init').toString())
  },

  /**
   * Parse the session data returned in the URL after Steam callback.
   * Called on the /steam-callback page.
   */
  parseCallbackUrl(): { session: SteamSession | null; error: string | null } {
    const params = new URLSearchParams(window.location.search)
    const error = params.get('error')
    if (error) return { session: null, error }

    const raw = params.get('session')
    if (!raw) return { session: null, error: 'No session data received' }

    try {
      const session = JSON.parse(raw) as SteamSession
      return { session, error: null }
    } catch {
      return { session: null, error: 'Invalid session data' }
    }
  },

  /** Persist the Steam session to localStorage */
  saveSession(session: SteamSession) {
    localStorage.setItem(
      STEAM_SESSION_KEY,
      JSON.stringify({ ...session, loginTime: new Date().toISOString() })
    )
  },

  /** Get the current Steam session (24h expiry) */
  getSession(): SteamSession | null {
    try {
      const raw = localStorage.getItem(STEAM_SESSION_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      const hours = (Date.now() - new Date(parsed.loginTime).getTime()) / 36e5
      if (hours > 24) {
        this.clearSession()
        return null
      }
      return parsed as SteamSession
    } catch {
      return null
    }
  },

  clearSession() {
    localStorage.removeItem(STEAM_SESSION_KEY)
  },

  isLoggedIn(): boolean {
    return this.getSession() !== null
  },
}

export default SteamAuthService
