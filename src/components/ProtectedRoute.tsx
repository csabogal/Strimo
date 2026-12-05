import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { BrandSplash } from './ui/BrandSplash'

export const ProtectedRoute = () => {
  const { session, loading } = useAuth()

  if (loading) {
    return <BrandSplash />
  }

  if (!session) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}
