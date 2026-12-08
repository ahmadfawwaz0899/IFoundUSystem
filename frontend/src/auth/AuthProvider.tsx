import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AuthContext, EmailNotConfirmedError, type AuthContextValue, type AuthStatus, type SignUpInput } from './AuthContext'
import { supabase } from '@/lib/supabase'
import { useFakeAuth } from '@/lib/env'
import { isMockSignedIn, setMockSignedIn, setUnauthorizedHandler } from '@/lib/authToken'

const origin = typeof window !== 'undefined' ? window.location.origin : ''

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>(() =>
    useFakeAuth ? (isMockSignedIn() ? 'signed-in' : 'signed-out') : 'loading',
  )

  // Listen for Supabase session changes when real auth is enabled.
  useEffect(() => {
    if (useFakeAuth) return
    const client = supabase!
    client.auth.getSession().then(({ data }) => {
      setStatus(data.session ? 'signed-in' : 'signed-out')
    })
    const { data: listener } = client.auth.onAuthStateChange((_event, session) => {
      setStatus(session ? 'signed-in' : 'signed-out')
    })
    return () => listener.subscription.unsubscribe()
  }, [])

  const signOut = useCallback(async () => {
    if (useFakeAuth) setMockSignedIn(false)
    else await supabase!.auth.signOut()
    queryClient.clear() // drop cached data from the previous user
    setStatus('signed-out')
  }, [queryClient])

  // If the backend returns 401, sign out (ProtectedRoute then redirects to /login).
  useEffect(() => {
    setUnauthorizedHandler(() => {
      void signOut()
    })
    return () => setUnauthorizedHandler(null)
  }, [signOut])

  const signIn = useCallback(async (email: string, password: string) => {
    if (useFakeAuth) {
      setMockSignedIn(true)
      setStatus('signed-in')
      return
    }
    const { error } = await supabase!.auth.signInWithPassword({ email, password })
    if (error) {
      if (error.code === 'email_not_confirmed') throw new EmailNotConfirmedError()
      if (error.code === 'invalid_credentials') throw new Error('Wrong email or password.')
      throw new Error(error.message)
    }
  }, [])

  const signUp = useCallback(async (input: SignUpInput) => {
    if (useFakeAuth) return { needsVerification: true }
    const { data, error } = await supabase!.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        // The backend copies these into the user's profile automatically (Section 9.1).
        data: { full_name: input.fullName, phone_whatsapp: input.phoneWhatsapp },
        emailRedirectTo: `${origin}/login`,
      },
    })
    if (error) throw new Error(error.message)
    // When email confirmation is on, Supabase returns no session until the user confirms.
    return { needsVerification: !data.session }
  }, [])

  const sendPasswordReset = useCallback(async (email: string) => {
    if (useFakeAuth) return
    const { error } = await supabase!.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/reset-password`,
    })
    if (error) throw new Error(error.message)
  }, [])

  const resendVerification = useCallback(async (email: string) => {
    if (useFakeAuth) return
    const { error } = await supabase!.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: `${origin}/login` },
    })
    if (error) throw new Error(error.message)
  }, [])

  const updatePassword = useCallback(async (password: string) => {
    if (useFakeAuth) return
    const { error } = await supabase!.auth.updateUser({ password })
    if (error) throw new Error(error.message)
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      isFakeAuth: useFakeAuth,
      signIn,
      signUp,
      signOut,
      sendPasswordReset,
      resendVerification,
      updatePassword,
    }),
    [status, signIn, signUp, signOut, sendPasswordReset, resendVerification, updatePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
