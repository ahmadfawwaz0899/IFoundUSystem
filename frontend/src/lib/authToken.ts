// Gives the API client a way to get the current access token and to react to 401s,
// without importing React. AuthProvider fills these in.
import { supabase } from '@/lib/supabase'
import { useFakeAuth } from '@/lib/env'

const MOCK_FLAG = 'ifoundu-mock-signed-in' // only a "logged in" flag for fake auth, never a token
export const MOCK_ACCESS_TOKEN = 'mock-access-token'

export function isMockSignedIn(): boolean {
  return localStorage.getItem(MOCK_FLAG) === '1'
}

export function setMockSignedIn(value: boolean) {
  if (value) localStorage.setItem(MOCK_FLAG, '1')
  else localStorage.removeItem(MOCK_FLAG)
}

/** The Supabase access token for the Authorization header (supabase-js refreshes it when needed). */
export async function getAccessToken(): Promise<string | null> {
  if (useFakeAuth) return isMockSignedIn() ? MOCK_ACCESS_TOKEN : null
  const { data } = await supabase!.auth.getSession()
  return data.session?.access_token ?? null
}

let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

export function handleUnauthorized() {
  unauthorizedHandler?.()
}
