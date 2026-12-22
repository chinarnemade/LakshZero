
import { useEffect, useState } from 'react'
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom'
import {
  BookOpen,
  ChartNoAxesCombined,
  FileText,
  House,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Target,
  TrendingUp,
  Video,
  X
} from 'lucide-react'
import clsx from 'clsx'

import useAuth from '../hooks/useAuth'
import { getMe } from '../lib/api'
import { applyTheme, getThemeFor } from '../lib/theme'

const NAV = [
  ['/dashboard', 'Dashboard', House],
  ['/session-analysis', 'Session Analysis', Video],
  ['/progress', 'Session vs Session - Comparison', ChartNoAxesCombined],
  ['/overall-progress', 'Overall Progress', TrendingUp],
  ['/training-diary', 'Training Diary', BookOpen],
  ['/reports', 'Reports', FileText],
  ['/settings', 'Settings', Settings],
]

const APP_NAME = 'LakshZero'
const TAGLINE = 'See the movement behind every shot'

export default function AppShell() {
  const { logout } = useAuth()
  const navigate = useNavigate()

  const [me, setMe] = useState(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)

  const load = () =>
    getMe()
      .then(r => {
        setMe(r.data)
        applyTheme(getThemeFor(r.data))
      })
      .catch(() => {})

  useEffect(() => {
    load()
  }, [])

  if (me?.needs_onboarding) {
    return <Navigate to="/onboarding" replace />
  }

  const name = me?.athlete_name || 'Athlete'
  const initials = name
    .split(' ')
    .map(x => x[0])
    .join('')
    .slice(0, 2)

  const signOut = async () => {
    await logout()
    navigate('/')
  }

  return (
    <div className="min-h-screen md:flex bg-bodyzero-bg">

      {/* Mobile header */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 bg-bodyzero-sidebar border-b border-bodyzero-border">
        <div className="flex items-center gap-3 min-w-0">
          <Target
            size={32}
            className="text-bodyzero-accent-bright shrink-0"
          />

          <div className="min-w-0">
            <p className="font-extrabold text-2xl leading-tight tracking-tight">
              {APP_NAME}
            </p>

            <p className="text-xs text-bodyzero-muted leading-snug mt-1">
              {TAGLINE}
            </p>
          </div>
        </div>

        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Toggle navigation"
          className="shrink-0 ml-3"
        >
          {mobileOpen ? <X /> : <Menu />}
        </button>
      </header>

      {/* Sidebar */}
      <aside
        className={clsx(
          'flex flex-col shrink-0 bg-bodyzero-sidebar border-r border-bodyzero-border',
          'transition-[width] duration-300',
          'md:sticky md:top-0 md:h-screen',
          collapsed ? 'md:w-[76px]' : 'md:w-[264px]',
          mobileOpen ? 'flex' : 'hidden md:flex'
        )}
      >

        {/* Logo and brand */}
        <div
          className={clsx(
            'min-h-[94px] flex items-center border-b border-bodyzero-border',
            collapsed ? 'justify-center' : 'px-5 gap-3'
          )}
        >
          <Target
            size={32}
            className="text-bodyzero-accent-bright shrink-0"
          />

          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="font-extrabold text-2xl tracking-tight leading-tight">
                {APP_NAME}
              </p>

              <p className="text-xs text-bodyzero-muted leading-snug mt-1">
                {TAGLINE}
              </p>
            </div>
          )}

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden md:block ml-auto p-1.5 rounded-lg hover:bg-bodyzero-card text-bodyzero-muted"
            title={collapsed ? 'Expand navigation' : 'Collapse navigation'}
            aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}
          >
            {collapsed
              ? <PanelLeftOpen size={19} />
              : <PanelLeftClose size={19} />
            }
          </button>
        </div>

        {/* Athlete profile */}
        <div
          className={clsx(
            'flex items-center border-b border-bodyzero-border',
            collapsed ? 'justify-center py-5' : 'gap-3 px-4 py-5'
          )}
        >
          <div className="w-11 h-11 rounded-full bg-bodyzero-accent/20 text-bodyzero-accent-bright flex items-center justify-center font-semibold shrink-0">
            {initials}
          </div>

          {!collapsed && (
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate">
                {name}
              </p>
              <p className="text-xs text-bodyzero-muted">
                Athlete
              </p>
            </div>
          )}
        </div>

        {/* Navigation */}
        <nav
          className={clsx(
            'flex flex-col gap-1 py-4 flex-1',
            collapsed ? 'px-2' : 'px-3'
          )}
        >
          {NAV.map(([to, label, Icon]) => (
            <NavLink
              key={label}
              to={to}
              title={collapsed ? label : undefined}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                clsx(
                  'flex items-center rounded-xl transition-all duration-200 text-sm',
                  collapsed
                    ? 'justify-center p-3'
                    : 'gap-3 px-3 py-3',
                  isActive
                    ? 'bg-bodyzero-accent/20 text-bodyzero-text font-semibold'
                    : 'text-bodyzero-muted hover:bg-bodyzero-card hover:text-bodyzero-text'
                )
              }
            >
              <Icon size={20} className="shrink-0" />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Shooter illustration */}
        {!collapsed && (
          <div className="mt-auto w-full overflow-hidden bg-bodyzero-sidebar">
            <img
              src="/images/bodyzero-shooter-sidebar.png"
              alt=""
              className="block w-full h-auto object-contain mix-blend-multiply"
              style={{
                maskImage: 'linear-gradient(to bottom, transparent 0%, black 12%, black 92%, transparent 100%)',
                WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 12%, black 92%, transparent 100%)',
              }}
            />
          </div>
        )}

        {/* Logout */}
        <div className="border-t border-bodyzero-border p-3">
          <button
            onClick={signOut}
            title={collapsed ? 'Log out' : undefined}
            className={clsx(
              'flex items-center w-full rounded-lg py-2.5 text-sm text-bodyzero-muted hover:bg-bodyzero-card',
              collapsed ? 'justify-center' : 'gap-3 px-3'
            )}
          >
            <LogOut size={19} />
            {!collapsed && 'Log out'}
          </button>
        </div>
      </aside>

      {/* Page */}
      <main className="flex-1 min-w-0 min-h-screen p-4 sm:p-5 lg:p-7 print:p-0">
        <Outlet context={me && { ...me, reload: load }} />
      </main>
    </div>
  )
}
