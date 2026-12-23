import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Camera,
  HelpCircle,
  Info,
  LogOut,
  PackageCheck,
  PackageSearch,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { useAuth } from '@/auth/AuthContext'
import { useMe } from '@/api/me'
import { useShowAllScores } from '@/lib/demoSettings'
import { env } from '@/lib/env'

interface MenuSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type ModalKind = 'how' | 'about' | 'settings' | null

export function MenuSheet({ open, onOpenChange }: MenuSheetProps) {
  const navigate = useNavigate()
  const { signOut } = useAuth()
  const { data: me } = useMe()
  const [modal, setModal] = useState<ModalKind>(null)
  const [showAll, setShowAll] = useShowAllScores()

  function go(to: string) {
    onOpenChange(false)
    navigate(to)
  }

  function openModal(kind: ModalKind) {
    onOpenChange(false)
    setModal(kind)
  }

  async function handleLogout() {
    onOpenChange(false)
    await signOut()
    toast.success('Signed out')
    navigate('/login', { replace: true })
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-[84vw] max-w-xs p-0">
          <SheetHeader className="border-b border-border bg-muted/40 px-5 py-5 text-left">
            <SheetTitle className="flex items-center gap-2 text-lg font-bold">
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Sparkles className="size-4" />
              </span>
              IFoundU
            </SheetTitle>
            <SheetDescription className="truncate">
              {me ? `Signed in as ${me.full_name}` : 'AI-powered Lost & Found'}
            </SheetDescription>
          </SheetHeader>

          <div className="flex flex-1 flex-col justify-between overflow-y-auto px-3 py-3">
            <div className="space-y-1">
              <p className="px-3 pb-1 pt-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Post an item
              </p>
              <MenuButton
                icon={<PackageCheck className="size-5 text-found-foreground" />}
                label="Post a found item"
                onClick={() => go('/items/new?type=found')}
              />
              <MenuButton
                icon={<PackageSearch className="size-5 text-lost-foreground" />}
                label="Post a lost item"
                onClick={() => go('/items/new?type=lost')}
              />

              <Separator className="my-3" />

              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Information
              </p>
              <MenuButton
                icon={<HelpCircle className="size-5 text-muted-foreground" />}
                label="How it works"
                onClick={() => openModal('how')}
              />
              <MenuButton
                icon={<Info className="size-5 text-muted-foreground" />}
                label="About IFoundU"
                onClick={() => openModal('about')}
              />
              <MenuButton
                icon={<Settings className="size-5 text-muted-foreground" />}
                label="Settings"
                onClick={() => openModal('settings')}
              />
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <Button
                variant="ghost"
                className="h-11 w-full justify-start gap-3 px-3 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={handleLogout}
              >
                <LogOut className="size-5" />
                Log out
              </Button>
              <p className="px-3 pb-1 text-[11px] text-muted-foreground">
                Place data © OpenStreetMap contributors
              </p>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* How it works dialog */}
      <Dialog open={modal === 'how'} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>How IFoundU works</DialogTitle>
            <DialogDescription>Three privacy-first steps to reunite items with their owners.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-4 pt-1 text-sm">
            <li className="flex gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                <Camera className="size-4" />
              </span>
              <div>
                <p className="font-medium text-foreground">1. Post or scan with a photo</p>
                <p className="text-muted-foreground">
                  Finders post a photo and a verification question only the real owner can answer. Owners can
                  snap a photo to match against found items.
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                <Sparkles className="size-4" />
              </span>
              <div>
                <p className="font-medium text-foreground">2. AI calculates match scores</p>
                <p className="text-muted-foreground">
                  Our visual and text AI ranks candidates with a match percentage so you spot your item fast.
                </p>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-semibold text-primary">
                <ShieldCheck className="size-4" />
              </span>
              <div>
                <p className="font-medium text-foreground">3. Verify before sharing contacts</p>
                <p className="text-muted-foreground">
                  Submit a claim answering the verification question. WhatsApp and email buttons unlock only
                  after the poster approves the claim.
                </p>
              </div>
            </li>
          </ol>
        </DialogContent>
      </Dialog>

      {/* About dialog */}
      <Dialog open={modal === 'about'} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>About IFoundU</DialogTitle>
            <DialogDescription>Final Year Project — AI-Powered Lost & Found System</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm text-muted-foreground">
            <p>
              <strong className="text-foreground">IFoundU</strong> helps campus and community members recover
              lost belongings faster by combining image & text AI matching with a privacy-preserving claim
              approval workflow.
            </p>
            <p>
              Personal contact details (WhatsApp and email) are never displayed publicly and are only shared
              between two users once a verification claim is approved.
            </p>
            <p className="rounded-lg bg-muted px-3 py-2 text-xs">
              API mode: <span className="font-semibold text-foreground">{env.useMocks ? 'Mock API (MSW)' : 'Live Backend'}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Place data © OpenStreetMap contributors (ODbL).
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Settings dialog (includes Demo mode switch for FYP presentation) */}
      <Dialog open={modal === 'settings'} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Settings</DialogTitle>
            <DialogDescription>App preferences and FYP presentation options.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-1">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-border bg-muted/30 p-3.5">
              <div className="space-y-1">
                <Label htmlFor="demo-show-all" className="text-sm font-medium">
                  Show all scores (Demo mode)
                </Label>
                <p className="text-xs text-muted-foreground">
                  Include low-scoring items below 60% as &ldquo;Not a match&rdquo; during Scan to demonstrate
                  how unrelated items score low.
                </p>
              </div>
              <Switch
                id="demo-show-all"
                checked={showAll}
                onCheckedChange={(checked) => {
                  setShowAll(checked)
                  toast.info(checked ? 'Demo mode on: showing all scores' : 'Demo mode off: showing matches ≥ 60%')
                }}
              />
            </div>

            <div className="rounded-xl border border-dashed border-border p-3.5 text-xs text-muted-foreground">
              Notifications, language preferences and campus selection will be added in a future release.
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function MenuButton({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted"
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}
