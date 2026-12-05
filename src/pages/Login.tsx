import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Lock, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { ThemeToggle } from '../components/ui/ThemeToggle'

export const Login = () => {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSignUp, setIsSignUp] = useState(false)

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({ email, password })
        if (error) throw error
        toast.success('Cuenta creada. Revisa tu correo para confirmarla.')
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        toast.success('Sesión iniciada')
        navigate('/')
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error en la autenticación'
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#f6f7fb] dark:bg-[#0a0b10] flex flex-col justify-center p-4 sm:p-6 relative overflow-hidden">
      {/* Resplandor ambiental índigo sutil */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[28rem] h-[28rem] rounded-full bg-indigo-500/10 dark:bg-indigo-500/15 blur-3xl"
      />

      <div className="fixed top-4 right-4 z-10">
        <ThemeToggle compact />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: 'easeOut' }}
        className="w-full max-w-md mx-auto relative z-10"
      >
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#11131c] p-6 sm:p-8 shadow-xl shadow-indigo-950/5 dark:shadow-black/40">
          <div className="mb-6 text-center">
            <div className="inline-flex items-center justify-center rounded-2xl bg-white px-5 py-3 border border-slate-200 dark:border-white/10 shadow-xs mb-4">
              <img
                src="/img/strimo-wordmark-stacked.png"
                alt="Strimo"
                className="h-24 w-auto object-contain"
              />
            </div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
              {isSignUp ? 'Crear cuenta' : 'Iniciar sesión'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {isSignUp
                ? 'Cada cuenta mantiene sus miembros y cobros aislados.'
                : 'Ingresa para gestionar tus suscripciones compartidas.'}
            </p>
          </div>

          <form
            onSubmit={(e) => void handleAuth(e)}
            className="space-y-4"
          >
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
              <Input
                type="email"
                placeholder="tu@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10"
                required
              />
            </div>

            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
              <Input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-10"
                required
              />
            </div>

            <Button type="submit" isLoading={isLoading} className="w-full">
              {isSignUp ? 'Crear Cuenta' : 'Iniciar Sesión'}
            </Button>
          </form>

          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={() => setIsSignUp(!isSignUp)}
              className="text-sm text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors py-2 px-4 min-h-[44px] cursor-pointer"
            >
              {isSignUp ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Regístrate'}
            </button>
          </div>
        </div>
      </motion.div>
    </main>
  )
}
