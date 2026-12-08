import { NavLink } from 'react-router-dom'
import { Home, ScanLine, User } from 'lucide-react'
import { cn } from '@/lib/utils'
import { usePendingIncomingCount } from '@/api/claims'

export function BottomNav() {
  const { data: pendingCount = 0 } = usePendingIncomingCount()

  return (
    <nav
      aria-label="Primary navigation"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-card/95 backdrop-blur-md"
    >
      <div className="mx-auto grid h-16 max-w-xl grid-cols-3 items-center px-2">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            cn(
              'flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium transition-colors',
              isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
            )
          }
        >
          <Home className="size-5" />
          <span>Home</span>
        </NavLink>

        <div className="flex justify-center">
          <NavLink
            to="/scan"
            aria-label="Scan item with camera"
            className={({ isActive }) =>
              cn(
                '-mt-6 flex size-14 flex-col items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background transition-transform active:scale-95',
                isActive && 'ring-primary/25',
              )
            }
          >
            <ScanLine className="size-6" />
          </NavLink>
        </div>

        <NavLink
          to="/profile"
          className={({ isActive }) =>
            cn(
              'relative flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-medium transition-colors',
              isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
            )
          }
        >
          <span className="relative">
            <User className="size-5" />
            {pendingCount > 0 && (
              <span
                aria-label={`${pendingCount} claims to review`}
                className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white"
              >
                {pendingCount > 9 ? '9+' : pendingCount}
              </span>
            )}
          </span>
          <span>Profile</span>
        </NavLink>
      </div>
    </nav>
  )
}
