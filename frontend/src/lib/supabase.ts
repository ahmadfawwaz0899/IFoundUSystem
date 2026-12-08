// Supabase client used ONLY for sign up / log in / log out / password reset.
// supabase-js stores and refreshes the session itself; we never store tokens ourselves.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env, useFakeAuth } from '@/lib/env'

export const supabase: SupabaseClient | null = useFakeAuth
  ? null
  : createClient(env.supabaseUrl || 'http://missing-supabase-url', env.supabaseAnonKey || 'missing-key', {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
