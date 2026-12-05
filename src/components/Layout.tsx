import { Link, Outlet, useLocation } from 'react-router-dom'
import { LayoutDashboard, Users, MonitorPlay, Settings, LogOut, type LucideIcon } from 'lucide-react'
import { motion } from 'framer-motion'
import clsx from 'clsx'
import { useAuth } from '../hooks/useAuth'
import { ThemeToggle } from './ui/ThemeToggle'

interface NavItemProps {
  to: string
  icon: LucideIcon
  label: string
}

const SidebarItem = ({ to, icon: Icon, label }: NavItemProps) => {
  const location = useLocation()
  const isActive = location.pathname === to

  return (
    <Link to={to} className="block relative">
      <div
        className={clsx(
          'relative flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] rounded-xl transition-colors text-sm font-medium',
          isActive
            ? 'text-white'
            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white',
        )}
      >
        {isActive && (
          <motion.span
            layoutId="sidebar-active-pill"
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="absolute inset-0 rounded-xl bg-indigo-600 shadow-sm"
          />
        )}
        <Icon size={18} className="relative z-10" />
        <span className="relative z-10">{label}</span>
      </div>
    </Link>
  )
}

const MobileNavItem = ({ to, icon: Icon, label }: NavItemProps) => {
  const location = useLocation()
  const isActive = location.pathname === to

  return (
    <Link
      to={to}
      className={clsx(
        'relative flex flex-col items-center justify-center gap-1 py-2 px-3 min-w-[64px] min-h-[52px] transition-colors',
        isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400',
      )}
    >
      {isActive && (
        <motion.span
          layoutId="mobile-nav-indicator"
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className="absolute top-0 w-8 h-0.5 rounded-full bg-indigo-600 dark:bg-indigo-400"
        />
      )}
      <Icon size={20} />
      <span className="text-[11px] font-medium">{label}</span>
    </Link>
  )
}

export const Layout = () => {
  const { user, signOut } = useAuth()
  const location = useLocation()

  return (
    <div className="flex h-screen bg-[#f6f7fb] dark:bg-[#0a0b10] text-slate-900 dark:text-slate-100 overflow-hidden selection:bg-indigo-500/20">
      {/* Sidebar Desktop */}
      <aside className="w-64 flex-shrink-0 border-r border-slate-200 dark:border-white/8 bg-white dark:bg-[#11131c] p-5 hidden md:flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between px-1 mb-8">
            <div className="inline-flex items-center rounded-xl bg-white px-2.5 py-1 border border-slate-200/80 dark:border-white/10">
              <img
                src="/img/strimo-wordmark-light.png"
                alt="Strimo"
                className="h-7 w-auto object-contain"
              />
            </div>
            <ThemeToggle compact />
          </div>

          <nav className="space-y-1.5">
            <SidebarItem to="/" icon={LayoutDashboard} label="Dashboard" />
            <SidebarItem to="/members" icon={Users} label="Miembros" />
            <SidebarItem to="/platforms" icon={MonitorPlay} label="Plataformas" />
            <SidebarItem to="/settings" icon={Settings} label="Configuración" />
          </nav>
        </div>

        <div className="space-y-3">
          {user?.email && (
            <p className="px-3 text-xs text-slate-500 dark:text-slate-400 truncate" title={user.email}>
              {user.email}
            </p>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 min-h-[44px] text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors rounded-xl hover:bg-red-50 dark:hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut size={18} />
            <span>Cerrar Sesión</span>
          </button>

          <div className="px-3 pt-3 border-t border-slate-200 dark:border-white/8">
            <p className="text-[11px] text-slate-500 dark:text-slate-500 font-medium">
              © {new Date().getFullYear()} Strimo · csabogal
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Mobile Top Header */}
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-white dark:bg-[#11131c] border-b border-slate-200 dark:border-white/8">
          <div className="inline-flex items-center rounded-lg bg-white px-2 py-0.5 border border-slate-200/80 dark:border-white/10">
            <img
              src="/img/strimo-wordmark-light.png"
              alt="Strimo"
              className="h-6 w-auto object-contain"
            />
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="Cerrar sesión"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors cursor-pointer"
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto overflow-x-hidden pb-20 md:pb-0">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="p-4 sm:p-6 md:p-8 max-w-6xl mx-auto"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 dark:bg-[#11131c]/95 backdrop-blur-md border-t border-slate-200 dark:border-white/10 z-40">
        <div className="flex justify-around items-center">
          <MobileNavItem to="/" icon={LayoutDashboard} label="Inicio" />
          <MobileNavItem to="/members" icon={Users} label="Miembros" />
          <MobileNavItem to="/platforms" icon={MonitorPlay} label="Plataformas" />
          <MobileNavItem to="/settings" icon={Settings} label="Ajustes" />
        </div>
      </nav>
    </div>
  )
}
