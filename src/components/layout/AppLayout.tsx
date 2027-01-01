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

        {/* PCG persistent footer bar */}
        <footer className="hidden lg:flex items-center justify-between px-6 py-2 border-t border-border bg-surface text-xs text-text-muted">
          <span>
            A free tool by{' '}
            <a
              href="https://propertyconsultinggroup.ca/resident-experience/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-brand hover:underline"
            >
              Property Consulting Group
            </a>
            {' '}— Multifamily Retention Consulting
          </span>
          <a
            href="https://propertyconsultinggroup.ca/contact/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-brand hover:underline"
          >
            Need help building a full retention program? Book a briefing
          </a>
        </footer>
      </div>

      {/* Mobile bottom navigation (hidden on desktop) */}
      <MobileNav />

      {/* Global search palette (Cmd+K) */}
      <SearchPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}
