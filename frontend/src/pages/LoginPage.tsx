import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { EmailNotConfirmedError, useAuth } from '@/auth/AuthContext'

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Please enter your password'),
})

type LoginValues = z.infer<typeof loginSchema>

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { signIn, sendPasswordReset, isFakeAuth } = useAuth()
  const [showPassword, setShowPassword] = useState(false)
  const [forgotOpen, setForgotOpen] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [sendingReset, setSendingReset] = useState(false)

  const from = (location.state as { from?: string } | null)?.from || '/'

  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await signIn(values.email, values.password)
      toast.success('Welcome back!')
      navigate(from, { replace: true })
    } catch (err) {
      if (err instanceof EmailNotConfirmedError) {
        toast.info('Please confirm your email address first.')
        navigate('/verify-email', { state: { email: values.email } })
        return
      }
      toast.error(err instanceof Error ? err.message : 'Could not log in')
    }
  })

  async function handleDemoLogin() {
    await signIn('ahmad.wan@example.com', 'password123')
    toast.success('Signed in as demo user (Ahmad Wan)')
    navigate(from, { replace: true })
  }

  async function handleForgotSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!resetEmail.trim() || !resetEmail.includes('@')) {
      toast.error('Please enter a valid email address.')
      return
    }
    setSendingReset(true)
    try {
      await sendPasswordReset(resetEmail.trim())
      toast.success('Password reset link sent! Check your email.')
      setForgotOpen(false)
      setResetEmail('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send reset email')
    } finally {
      setSendingReset(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-background px-4 py-10">
      <div className="mx-auto w-full max-w-sm space-y-6">
        <div className="text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
            <Sparkles className="size-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            IFound<span className="text-primary">U</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            AI-powered Lost & Found. Sign in to continue.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-email">Email</Label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className="h-11 rounded-xl"
                {...form.register('email')}
              />
              {form.formState.errors.email && (
                <p className="text-xs font-medium text-destructive">{form.formState.errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="login-password">Password</Label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(form.getValues('email'))
                    setForgotOpen(true)
                  }}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  className="h-11 rounded-xl pr-11"
                  {...form.register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-1 top-1 flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
              {form.formState.errors.password && (
                <p className="text-xs font-medium text-destructive">
                  {form.formState.errors.password.message}
                </p>
              )}
            </div>

            <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full rounded-xl">
              {form.formState.isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Logging in…
                </>
              ) : (
                'Log in'
              )}
            </Button>
          </form>

          {isFakeAuth && (
            <div className="mt-4 border-t border-border pt-4">
              <p className="mb-2 text-center text-xs text-muted-foreground">
                Mock mode is active (no Supabase keys configured).
              </p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void handleDemoLogin()}
                className="h-11 w-full rounded-xl"
              >
                Continue as Demo User (Ahmad Wan)
              </Button>
            </div>
          )}
        </div>

        <p className="text-center text-sm text-muted-foreground">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="font-semibold text-primary hover:underline">
            Sign up
          </Link>
        </p>
      </div>

      {/* Forgot password dialog */}
      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle>Reset your password</DialogTitle>
            <DialogDescription>
              Enter your account email and we&apos;ll send you a reset link.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-email">Email</Label>
              <Input
                id="reset-email"
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11 rounded-xl"
                required
              />
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setForgotOpen(false)} className="h-11 flex-1 rounded-xl">
                Cancel
              </Button>
              <Button type="submit" disabled={sendingReset} className="h-11 flex-1 rounded-xl">
                {sendingReset ? <Loader2 className="size-4 animate-spin" /> : 'Send link'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
