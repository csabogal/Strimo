import { lazy, Suspense } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'sonner'
import { Layout } from './components/Layout'
import { ProtectedRoute } from './components/ProtectedRoute'
import { BrandSplash } from './components/ui/BrandSplash'
import { AuthProvider } from './providers/AuthProvider'

const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })))
const Members = lazy(() => import('./pages/Members').then((m) => ({ default: m.Members })))
const Platforms = lazy(() => import('./pages/Platforms').then((m) => ({ default: m.Platforms })))
const Settings = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })))
const PayPage = lazy(() => import('./pages/PayPage').then((m) => ({ default: m.PayPage })))
const Login = lazy(() => import('./pages/Login').then((m) => ({ default: m.Login })))

const queryClient = new QueryClient()

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Toaster position="top-center" richColors />
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<BrandSplash label="Cargando..." />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/pagar/:token" element={<PayPage />} />

              <Route element={<ProtectedRoute />}>
                <Route path="/" element={<Layout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="members" element={<Members />} />
                  <Route path="platforms" element={<Platforms />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export default App
