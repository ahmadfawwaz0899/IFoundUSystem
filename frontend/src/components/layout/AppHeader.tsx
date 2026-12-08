import { Link } from 'react-router-dom'
import { Menu, Search, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface AppHeaderProps {
  onOpenMenu: () => void
}

export function AppHeader({ onOpenMenu }: AppHeaderProps) {
  return (
    <header className="pt-safe fixed inset-x-0 top-0 z-40 border-b border-border/80 bg-card/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-3">
        <Link
          to="/"
          className="flex min-h-11 items-center gap-2 rounded-lg px-1.5 text-foreground transition-opacity hover:opacity-85"
          aria-label="IFoundU Home"
        >
          <span className="flex size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs">
            <Sparkles className="size-4" />
          </span>
          <span className="text-lg font-bold tracking-tight">
            IFound<span className="text-primary">U</span>
          </span>
        </Link>

        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" asChild className="size-11 rounded-full">
            <Link to="/search" aria-label="Search items">
              <Search className="size-5" />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-11 rounded-full"
            onClick={onOpenMenu}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </Button>
        </div>
      </div>
    </header>
  )
}
