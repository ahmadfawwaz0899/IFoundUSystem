import { createContext, useContext } from 'react'

export type AuthStatus = 'loading' | 'signed-in' | 'signed-out'

export interface SignUpInput {
  fullName: string
  email: string
  password: string
  phoneWhatsapp: string // already normalised, e.g. "60123456789"
}

export interface AuthContextValue {
  status: AuthStatus
  /** true when mocks are on and no Supabase keys are set: any email/password logs in. */
  isFakeAuth: boolean
  signIn: (email: string, password: string) => Promise<void>
  /** Returns true when the user must confirm their email before logging in. */
  signUp: (input: SignUpInput) => Promise<{ needsVerification: boolean }>
  signOut: () => Promise<void>
  sendPasswordReset: (email: string) => Promise<void>
  resendVerification: (email: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}

/** Thrown when Supabase says the email has not been confirmed yet. */
export class EmailNotConfirmedError extends Error {
  constructor() {
    super('Please confirm your email before logging in.')
    this.name = 'EmailNotConfirmedError'
  }
}
