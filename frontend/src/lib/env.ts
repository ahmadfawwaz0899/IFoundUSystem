// Reads the VITE_* environment variables in one place.

export const env = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8000',
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '',
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '',
  useMocks: import.meta.env.VITE_USE_MOCKS === 'true',
}

/**
 * When mocks are on AND no Supabase keys are set, we fake a logged-in user
 * (allowed by Section 10 of the brief). With Supabase keys set, real auth is used
 * even while the API itself is mocked.
 */
export const useFakeAuth = env.useMocks && (!env.supabaseUrl || !env.supabaseAnonKey)
