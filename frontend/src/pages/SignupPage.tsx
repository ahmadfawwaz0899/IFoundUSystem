import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff, Loader2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/auth/AuthContext'
import { isValidPhone, normalizePhone } from '@/lib/format'

const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Please enter your full name').max(100, 'Max 100 characters'),
    email: z.string().trim().email('Please enter a valid email address'),
    phoneWhatsapp: z
      .string()
      .trim()
      .min(1, 'WhatsApp number is required')
      .refine((raw) => isValidPhone(normalizePhone(raw)), 'Enter a valid WhatsApp number (e.g. 012-345 6789)'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  })

type SignupValues = z.infer<typeof signupSchema>

export function SignupPage() {
  const navigate = useNavigate()
  const { signUp } = useAuth()
  const [showPassword, setShowPassword] = useState(false)

  const form = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phoneWhatsapp: '',
      password: '',
      confirmPassword: '',
    },
  })

  const rawPhone = form.watch('phoneWhatsapp')
  const normalizedPreview = rawPhone ? normalizePhone(rawPhone) : ''

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const normalized = normalizePhone(values.phoneWhatsapp)
      const { needsVerification } = await signUp({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        password: values.password,
        phoneWhatsapp: normalized,
      })
      if (needsVerification) {
        toast.success('Account created! Please check your email to verify.')
        navigate('/verify-email', { state: { email: values.email.trim() }, replace: true })
      } else {
        toast.success('Account created! Welcome to IFoundU.')
        navigate('/', { replace: true })
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create account')
    }
  })

  return (
    <div className="flex min-h-dvh flex-col justify-center bg-background px-4 py-8">
      <div className="mx-auto w-full max-w-sm space-y-5">
        <div className="text-center">
          <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
            <Sparkles className="size-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Create your account</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Join IFoundU to post, scan and claim lost items safely.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="signup-name">Full name</Label>
              <Input
                id="signup-name"
                autoComplete="name"
                placeholder="Ali Ahmad"
                className="h-11 rounded-xl"
                {...form.register('fullName')}
              />
              {form.formState.errors.fullName && (
                <p className="text-xs font-medium text-destructive">{form.formState.errors.fullName.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signup-email">Email</Label>
              <Input
                id="signup-email"
                type="email"
                autoComplete="email"
                placeholder="ali@example.com"
                className="h-11 rounded-xl"
                {...form.register('email')}
              />
              {form.formState.errors.email && (
                <p className="text-xs font-medium text-destructive">{form.formState.errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signup-whatsapp">WhatsApp number</Label>
              <Input
                id="signup-whatsapp"
                type="tel"
                autoComplete="tel"
                placeholder="012-345 6789"
                className="h-11 rounded-xl"
                {...form.register('phoneWhatsapp')}
              />
              <p className="text-xs text-muted-foreground">
                Kept private. Only shared after a claim is approved.
                {normalizedPreview && isValidPhone(normalizedPreview) && (
                  <span className="ml-1 font-medium text-foreground">Will save as +{normalizedPreview}</span>
                )}
              </p>
              {form.formState.errors.phoneWhatsapp && (
                <p className="text-xs font-medium text-destructive">
                  {form.formState.errors.phoneWhatsapp.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="signup-password">Password (min 8 characters)</Label>
              <div className="relative">
                <Input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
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

            <div className="space-y-1.5">
              <Label htmlFor="signup-confirm">Confirm password</Label>
              <Input
                id="signup-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                className="h-11 rounded-xl"
                {...form.register('confirmPassword')}
              />
              {form.formState.errors.confirmPassword && (
                <p className="text-xs font-medium text-destructive">
                  {form.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full rounded-xl">
              {form.formState.isSubmitting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Creating account…
                </>
              ) : (
                'Sign up'
              )}
            </Button>
          </form>
        </div>

        <p className="text-center text-sm text-muted-foreground">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  )
}
