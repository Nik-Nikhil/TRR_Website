import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const OPEN_DOTA_API = 'https://api.opendota.com/api'
const ALLOWED_ORIGINS = new Set([
  'https://www.trresports.in',
  'https://trresports.in',
  'http://localhost:5173',
])

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('Origin') ?? ''
  const corsHeaders = {
    'Access-Control-Allow-Origin': ALLOWED_ORIGINS.has(origin) ? origin : '',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }

  if (request.method === 'OPTIONS') {
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return new Response(null, { status: 403, headers: corsHeaders })
    }
    return new Response(null, { status: 204, headers: corsHeaders })
  }
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return json({ error: 'Origin not allowed' }, 403, corsHeaders)
  }
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405, corsHeaders)
  }
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return json({ error: 'Match-data service is not configured' }, 500, corsHeaders)
  }

  try {
    const body = await request.json()
    const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown'
    const clientHash = await hashClientAddress(forwardedFor)
    const { data: withinQuota, error: quotaError } = await supabase.rpc('consume_match_sync_quota', {
      p_client_hash: clientHash,
      p_limit: 120,
      p_window_seconds: 60,
    })
    if (quotaError) {
      console.error('Unable to check match sync quota:', quotaError.message)
      return json({ error: 'Match-data service could not verify request limits' }, 500, corsHeaders)
    }
    if (!withinQuota) {
      return json({ error: 'Match-data rate limit reached. Try again in a minute.' }, 429, corsHeaders)
    }

    if (body.action === 'history') {
      const steamId = String(body.steamId ?? '')
      const offset = Number(body.offset ?? 0)
      const limit = Number(body.limit ?? 20)
      if (!/^\d{17}$/.test(steamId)) return json({ error: 'Invalid Steam ID' }, 400, corsHeaders)
      if (!Number.isInteger(offset) || offset < 0 || offset > 5000) {
        return json({ error: 'History offset must be between 0 and 5000' }, 400, corsHeaders)
      }
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        return json({ error: 'History page size must be between 1 and 100' }, 400, corsHeaders)
      }

      const accountId = (BigInt(steamId) - BigInt('76561197960265728')).toString()
      const response = await fetch(
        `${OPEN_DOTA_API}/players/${accountId}/matches?limit=${limit}&offset=${offset}&significant=0`,
      )
      if (!response.ok) {
        return json({ error: `OpenDota returned HTTP ${response.status}` }, 502, corsHeaders)
      }

      const matches = await response.json()
      if (!Array.isArray(matches)) {
        return json({ error: 'OpenDota did not return a public match list' }, 422, corsHeaders)
      }

      if (matches.length > 0) {
        const rows = matches.map((match: Record<string, unknown>) => ({
          account_id: accountId,
          match_id: match.match_id,
          player_slot: match.player_slot,
          radiant_win: match.radiant_win,
          duration: match.duration,
          hero_id: match.hero_id,
          kills: match.kills ?? 0,
          deaths: match.deaths ?? 0,
          assists: match.assists ?? 0,
          start_time: match.start_time,
          game_mode: match.game_mode ?? null,
          lobby_type: match.lobby_type ?? null,
          synced_at: new Date().toISOString(),
        }))
        const { error } = await supabase
          .from('player_match_history')
          .upsert(rows, { onConflict: 'account_id,match_id' })
        if (error) {
          console.error('Unable to cache OpenDota history:', error.message)
          return json({ error: 'Could not save match history to Supabase' }, 500, corsHeaders)
        }
      }

      return json({ accountId, synced: matches.length }, 200, corsHeaders)
    }

    if (body.action === 'match') {
      const matchId = String(body.matchId ?? '')
      if (!/^\d{6,15}$/.test(matchId)) return json({ error: 'Invalid match ID' }, 400, corsHeaders)

      const response = await fetch(`${OPEN_DOTA_API}/matches/${matchId}`)
      if (!response.ok) {
        return json({ error: `OpenDota returned HTTP ${response.status} for match ${matchId}` }, 502, corsHeaders)
      }

      const matchData = await response.json()
      if (!Array.isArray(matchData.players)) {
        return json({ error: 'OpenDota has no public details for this match' }, 422, corsHeaders)
      }

      const { error } = await supabase
        .from('dota_match_details')
        .upsert({
          match_id: matchId,
          match_data: matchData,
          synced_at: new Date().toISOString(),
        }, { onConflict: 'match_id' })
      if (error) {
        console.error('Unable to cache match details:', error.message)
        return json({ error: 'Could not save match details to Supabase' }, 500, corsHeaders)
      }

      const playerRows = matchData.players
        .filter((player: Record<string, unknown>) => player.account_id != null)
        .map((player: Record<string, unknown>) => ({
          account_id: player.account_id,
          match_id: matchId,
          player_slot: player.player_slot,
          radiant_win: matchData.radiant_win,
          duration: matchData.duration,
          hero_id: player.hero_id,
          kills: player.kills ?? 0,
          deaths: player.deaths ?? 0,
          assists: player.assists ?? 0,
          start_time: matchData.start_time,
          game_mode: matchData.game_mode ?? null,
          lobby_type: matchData.lobby_type ?? null,
          synced_at: new Date().toISOString(),
        }))
      if (playerRows.length > 0) {
        const { error: historyError } = await supabase
          .from('player_match_history')
          .upsert(playerRows, { onConflict: 'account_id,match_id' })
        if (historyError) {
          console.error('Unable to cache match participants:', historyError.message)
          return json({ error: 'Match saved, but participant history could not be cached' }, 500, corsHeaders)
        }
      }

      return json({ matchId, synced: true }, 200, corsHeaders)
    }

    return json({ error: 'Unknown action' }, 400, corsHeaders)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('Match-data request failed:', message)
    return json({ error: 'Unable to sync match data right now' }, 500, corsHeaders)
  }
})

function json(data: unknown, status: number, headers: HeadersInit): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  })
}

async function hashClientAddress(address: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(address))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}
