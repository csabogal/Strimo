import { Moon, Sun } from 'lucide-react'
import { useTheme } from '../../hooks/useTheme'

interface ThemeToggleProps {
  compact?: boolean
}

export const ThemeToggle = ({ compact = false }: ThemeToggleProps) => {
  const { theme, toggleTheme } = useTheme()

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      className="inline-flex items-center justify-center gap-2 min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181b27] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer active:scale-95 text-xs font-medium"
    >
      {theme === 'dark' ? (
        <Sun size={16} className="text-amber-400" />
      ) : (
        <Moon size={16} className="text-indigo-600" />
      )}
      {!compact && <span>{theme === 'dark' ? 'Claro' : 'Oscuro'}</span>}
    </button>
  )
}
