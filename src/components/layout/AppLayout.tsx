import { useState, useCallback, useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { MobileNav } from './MobileNav'
import { SearchPalette } from '@/features/search/SearchPalette'
import { useAppStore } from '@/lib/store/appStore'
import { cn } from '@/lib/utils'

/**
 * App layout shell — sidebar (desktop) + topbar + content area + bottom nav (mobile).
 * Wraps all authenticated routes via React Router's <Outlet>.
 * Mobile navigation is fully handled by MobileNav (bottom tab bar + More drawer).
 */
export function AppLayout() {
  const sidebarOpen = useAppStore((s) => s.sidebarOpen)
  const [searchOpen, setSearchOpen] = useState(false)

  // Global Cmd+K search shortcut
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  const handleSearchOpen = useCallback(() => setSearchOpen(true), [])

  return (
    <div className="min-h-screen bg-page">
      {/* Desktop sidebar */}
      <Sidebar />

      {/* Main content area */}
      <div
        className={cn(
          'transition-all duration-200',
          sidebarOpen ? 'lg:pl-60' : 'lg:pl-16',
        )}
      >
        <TopBar onSearchOpen={handleSearchOpen} />

        <main className="p-4 md:p-6 pb-20 lg:pb-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom navigation (hidden on desktop) */}
      <MobileNav />

      {/* Global search palette (Cmd+K) */}
      <SearchPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}
