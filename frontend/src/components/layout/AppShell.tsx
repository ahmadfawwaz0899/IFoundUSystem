import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { AppHeader } from './AppHeader'
import { BottomNav } from './BottomNav'
import { MenuSheet } from './MenuSheet'

/**
 * Mobile-first shell: fixed top header, scrollable centred content column,
 * and fixed 3-button bottom navigation.
 */
export function AppShell() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <AppHeader onOpenMenu={() => setMenuOpen(true)} />
      <main className="mx-auto w-full max-w-xl px-4 pb-24 pt-18">
        <Outlet />
      </main>
      <BottomNav />
      <MenuSheet open={menuOpen} onOpenChange={setMenuOpen} />
    </div>
  )
}
