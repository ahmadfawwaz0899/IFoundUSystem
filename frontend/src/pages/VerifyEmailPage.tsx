import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, Loader2, MailCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/auth/AuthContext'

export function VerifyEmailPage() {
  const location = useLocation()
  const { resendVerification } = useAuth()
  const initialEmail = (location.state as { email?: string } | null)?.email ?? ''
  const [email, setEmail] = useState(initialEmail)
  const [resending, setResending] = useState(false)

  async function handleResend() {
    if (!email.trim() || !email.includes('@')) {
      toast.error('Please enter the email you signed up with.')
      return
    }
    setResending(true)
    try {
      await resendVerification(email.trim())
      toast.success('Confirmation email resent! Check your inbox and spam folder.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not resend email')
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-sm space-y-5">
        <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-xs">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <MailCheck className="size-7" />
          </div>
          <h1 className="text-xl font-bold text-foreground">Check your email</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            We&apos;ve sent a confirmation link to{' '}
            {initialEmail ? (
              <strong className="text-foreground">{initialEmail}</strong>
            ) : (
              'your email address'
            )}
            . Tap the link in your inbox, then log in.
          </p>

          {!initialEmail && (
            <div className="mt-4 space-y-1.5 text-left">
              <Label htmlFor="verify-email-input">Your email</Label>
              <Input
                id="verify-email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11 rounded-xl"
              />
            </div>
          )}

          <div className="mt-5 space-y-2.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleResend()}
              disabled={resending}
              className="h-11 w-full rounded-xl"
            >
              {resending ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Resending…
                </>
              ) : (
                'Resend confirmation email'
              )}
            </Button>

            <Button asChild className="h-11 w-full rounded-xl">
              <Link to="/login">
                <ArrowLeft className="size-4" />
                Back to Log in
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
