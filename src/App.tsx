import type { ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { AccountProvider, useAccount } from './contexts/AccountContext'
import BottomNav from './components/BottomNav'
import AccountHeader from './components/AccountHeader'
import PendingBanner from './components/PendingBanner'
import Login from './pages/Login'
import ResetPassword from './pages/ResetPassword'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import Expenses from './pages/Expenses'
import Budgets from './pages/Budgets'
import Income from './pages/Income'
import Settings from './pages/Settings'
import Accounts from './pages/Accounts'
import Pending from './pages/Pending'
import Categories from './pages/Categories'
import Dictate from './pages/Dictate'
import Recurring from './pages/Recurring'
import ProfileSettings from './pages/settings/ProfileSettings'
import NotificationSettings from './pages/settings/NotificationSettings'
import GmailSettings from './pages/settings/GmailSettings'
import About from './pages/settings/About'
import GmailCallback from './pages/GmailCallback'

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh items-center justify-center text-sm text-[var(--tinta-suave)]">
      {children}
    </div>
  )
}

function Shell() {
  const { session, loading: authLoading, passwordRecovery } = useAuth()
  const { accounts, loading: accountsLoading, tieneAcceso } = useAccount()

  if (authLoading) return <Centered>Cargando...</Centered>
  if (passwordRecovery) return <ResetPassword />
  if (!session) return <Login />

  if (accountsLoading) return <Centered>Cargando...</Centered>
  if (accounts.length === 0) return <Onboarding />

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <AccountHeader />
      <PendingBanner />
      <div className="flex-1 overflow-y-auto">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/gastos" element={<Expenses />} />
          <Route path="/pendientes" element={<Pending />} />
          {tieneAcceso('dictado-ia') && <Route path="/dictar" element={<Dictate />} />}
          <Route path="/recurrentes" element={<Recurring />} />
          {tieneAcceso('gmail') && <Route path="/oauth/gmail" element={<GmailCallback />} />}
          <Route path="/presupuestos" element={<Budgets />} />
          <Route path="/ingresos" element={<Income />} />
          <Route path="/ajustes" element={<Settings />} />
          <Route path="/ajustes/perfil" element={<ProfileSettings />} />
          <Route path="/ajustes/notificaciones" element={<NotificationSettings />} />
          {tieneAcceso('gmail') && <Route path="/ajustes/gmail" element={<GmailSettings />} />}
          <Route path="/ajustes/acerca" element={<About />} />
          <Route path="/categorias" element={<Categories />} />
          <Route path="/cuentas" element={<Accounts />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <BottomNav />
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AccountProvider>
          <Shell />
        </AccountProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}
