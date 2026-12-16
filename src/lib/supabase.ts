import { createClient } from '@supabase/supabase-js'
import { DATABASE_CONFIG } from '../utils'

// Your Supabase credentials
const supabaseUrl = DATABASE_CONFIG.supabaseUrl
const supabaseAnonKey = DATABASE_CONFIG.supabaseAnonKey

const createSupabaseClient = () => createClient(supabaseUrl, supabaseAnonKey)
type SupabaseClientInstance = ReturnType<typeof createSupabaseClient>

// Use a global singleton to avoid creating multiple GoTrueClient instances
// (which causes the runtime warning when HMR or multiple imports occur).
declare global {
  var __supabase: SupabaseClientInstance | undefined
}

if (!globalThis.__supabase) {
  globalThis.__supabase = createSupabaseClient()
}

export const supabase = globalThis.__supabase

// Database types for TypeScript
export interface Player {
  id: string
  nickname: string
  real_name?: string
  discord_username?: string
  steam_url?: string
  avatar_url?: string
  current_mmr?: number
  ping_range?: string
  preferred_roles?: string[]
  created_at?: string
  updated_at?: string
}

export interface Registration {
  id: string
  player_id: string
  tournament_season: string
  status: 'pending' | 'approved' | 'rejected'
  additional_info?: string
  registered_at?: string
}

export interface Team {
  id: string
  name: string
  captain_id: string
  created_at?: string
  updated_at?: string
}

export interface TeamMember {
  id: string
  team_id: string
  player_id: string
  role?: string
  joined_at?: string
}