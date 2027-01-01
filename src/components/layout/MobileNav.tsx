import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  CalendarDays,
  Calendar,
  Sparkles,
  MoreHorizontal,
  Building2,
  Heart,
  MapPin,
  Database,
  Package,
  ImageIcon,
  UserCog,
  MessageSquare,
  X,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface MobileNavItem {
  label: string
  to: string
  icon: React.ReactNode
}

// The 4 primary tabs always visible in the bottom bar
const PRIMARY_ITEMS: MobileNavItem[] = [
  { label: 'Home', to: '/', icon: <LayoutDashboard className="h-5 w-5" /> },
  { label: 'Planner', to: '/planner', icon: <Sparkles className="h-5 w-5" /> },
  { label: 'Calendar', to: '/calendar', icon: <CalendarDays className="h-5 w-5" /> },
  { label: 'Events', to: '/events', icon: <Calendar className="h-5 w-5" /> },
]

// Items shown in the "More" slide-up drawer
const MORE_GROUPS = [
  {
    title: 'Manage',
    items: [
      { label: 'Buildings', to: '/buildings', icon: <Building2 className="h-5 w-5" /> },
      { label: 'Observances', to: '/observances', icon: <Heart className="h-5 w-5" /> },
      { label: 'Local Events', to: '/local-events', icon: <MapPin className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Assets',
    items: [
      { label: 'Event Packages', to: '/assets/packages', icon: <Package className="h-5 w-5" /> },
      { label: 'Poster Templates', to: '/assets/library', icon: <ImageIcon className="h-5 w-5" /> },
    ],
  },
  {
    title: 'Settings',
    items: [
      { label: 'Property Profile', to: '/settings/profile', icon: <UserCog className="h-5 w-5" /> },
      { label: 'Data & Backup', to: '/settings/data', icon: <Database className="h-5 w-5" /> },
      { label: 'Feedback', to: '/settings/feedback', icon: <MessageSquare className="h-5 w-5" /> },
    ],
  },
]

// All "more" routes — used to highlight the More tab when on one of these pages
const MORE_ROUTES = MORE_GROUPS.flatMap((g) => g.items.map((i) => i.to))

/**
 * Bottom tab bar for mobile navigation.
 * Visible only on small screens (< lg breakpoint).
 * Primary tabs always visible; remaining nav in a "More" slide-up drawer.
 */
export function MobileNav() {
  const [moreOpen, setMoreOpen] = useState(false)
  const location = useLocation()

  const isMoreActive = MORE_ROUTES.some((route) => location.pathname.startsWith(route))

  function closeMore() {
    setMoreOpen(false)
  }

  return (
    <>
      {/* More drawer — slide up from bottom */}
      {moreOpen && (
        <div className="lg:hidden fixed inset-0 z-40" onClick={closeMore}>
          {/* Backdrop */}
          <div className="absolute inset-0 bg-black/40" />

          {/* Drawer panel */}
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-surface pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Handle + header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border-default">
              <span className="text-sm font-semibold text-text-primary">More</span>
              <button
                onClick={closeMore}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-page text-text-muted hover:text-text-primary transition-colors"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Nav groups */}
            <nav className="px-4 py-3 space-y-4 pb-6">
              {MORE_GROUPS.map((group) => (
                <div key={group.title}>
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-text-muted px-1">
                    {group.title}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => (
                      <li key={item.to}>
                        <NavLink
                          to={item.to}
                          onClick={closeMore}
                          className={({ isActive }) =>
                            cn(
                              'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors min-h-[44px]',
                              isActive
                                ? 'bg-brand/10 text-brand'
                                : 'text-text-secondary hover:bg-page hover:text-text-primary',
                            )
                          }
                        >
                          {item.icon}
                          <span>{item.label}</span>
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border-default bg-surface lg:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="flex items-center justify-around">
          {PRIMARY_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex flex-col items-center gap-0.5 px-3 py-2 text-[10px] font-medium transition-colors min-h-[56px] min-w-[56px] justify-center',
                  isActive
                    ? 'text-brand'
                    : 'text-text-muted hover:text-text-secondary',
                )
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}

          {/* More tab */}
          <button
            onClick={() => setMoreOpen((prev) => !prev)}
            className={cn(
              'flex flex-col items-center gap-0.5 px-3 py-2 text-[10px] font-medium transition-colors min-h-[56px] min-w-[56px] justify-center',
              isMoreActive || moreOpen
                ? 'text-brand'
                : 'text-text-muted hover:text-text-secondary',
            )}
            aria-label="More navigation"
            aria-expanded={moreOpen}
          >
            <MoreHorizontal className="h-5 w-5" />
            <span>More</span>
          </button>
        </div>
      </nav>
    </>
  )
}
