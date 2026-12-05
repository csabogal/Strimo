import { motion } from 'framer-motion'

interface BrandSplashProps {
  label?: string
}

/**
 * Pantalla de carga con identidad de marca y animación tipo resorte.
 */
export const BrandSplash = ({ label = 'Cargando Strimo...' }: BrandSplashProps) => {
  return (
    <div className="h-screen w-full flex flex-col items-center justify-center bg-[#f6f7fb] dark:bg-[#0a0b10] px-6 select-none relative overflow-hidden">
      {/* Resplandor ambiental índigo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-72 h-72 rounded-full bg-indigo-500/15 dark:bg-indigo-500/20 blur-3xl"
      />

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: 'easeOut' }}
        className="relative flex flex-col items-center gap-5"
      >
        <div className="relative">
          <div className="relative w-20 h-20 rounded-3xl bg-white border border-slate-200/80 dark:border-white/15 shadow-lg shadow-indigo-500/10 flex items-center justify-center p-3">
            <img
              src="/img/strimo-logo.png"
              alt="Strimo"
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Strimo
          </span>
          <div className="w-36 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: '100%' }}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
              className="h-full w-1/2 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500"
            />
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {label}
          </span>
        </div>
      </motion.div>
    </div>
  )
}
