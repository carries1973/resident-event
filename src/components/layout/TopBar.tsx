import { Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BuildingSelector } from './BuildingSelector'
import { NotificationBell } from './NotificationBell'

interface TopBarProps {
  onSearchOpen?: () => void
}

/**
 * Top bar — building selector, search trigger, notifications.
 * Mobile navigation is handled by the bottom tab bar (MobileNav).
 */
export function TopBar({ onSearchOpen }: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border-default bg-surface px-4">
      {/* Building selector */}
      <BuildingSelector />

      {/* Spacer */}
      <div className="flex-1" />

      {/* Search trigger */}
      <Button
        variant="outline"
        size="sm"
        className="hidden sm:flex gap-2 text-text-muted"
        onClick={onSearchOpen}
      >
        <Search className="h-4 w-4" />
        <span className="text-sm">Search...</span>
        <kbd className="ml-2 pointer-events-none hidden select-none items-center gap-1 rounded border border-border-default bg-page px-1.5 text-[10px] font-medium text-text-muted sm:inline-flex">
          <span className="text-xs">⌘</span>K
        </kbd>
      </Button>

      {/* Search icon (mobile) */}
      <Button
        variant="ghost"
        size="icon"
        className="sm:hidden"
        onClick={onSearchOpen}
        aria-label="Search"
      >
        <Search className="h-5 w-5" />
      </Button>

      {/* Notification bell */}
      <NotificationBell />
    </header>
  )
}
