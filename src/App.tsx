import type { ReactNode } from "react"
import { Navigate, Route, Routes } from "react-router-dom"

import { useAuth } from "@/auth/AuthContext"
import { AppShell } from "@/components/AppShell"
import { PlantLoader } from "@/components/PlantLoader"
import { TabGuard } from "@/components/TabGuard"
import type { TabKey } from "@/lib/tabPermissions"
import { AcceptInvitePage } from "@/pages/AcceptInvitePage"
import { ActivityPage } from "@/pages/ActivityPage"
import { JobApprovalPage } from "@/pages/AccountantPage"
import { PaymentApprovalPage } from "@/pages/PaymentApprovalPage"
import { AdminPage } from "@/pages/AdminPage"
import { ColourPaletterPage } from "@/pages/ColourPaletterPage"
import { CustomersPage } from "@/pages/CustomersPage"
import { DashboardPage } from "@/pages/DashboardPage"
import { DepartmentNowPage } from "@/pages/DepartmentNowPage"
import { DepartmentsPage } from "@/pages/DepartmentsPage"
import { ForgotPasswordPage } from "@/pages/ForgotPasswordPage"
import { LandingPage } from "@/pages/LandingPage"
import { LoginPage } from "@/pages/LoginPage"
import { MaterialRecordPage } from "@/pages/MaterialRecordPage"
import { MaterialsPage } from "@/pages/MaterialsPage"
import { ProductRecordPage } from "@/pages/ProductRecordPage"
import { PaymentsPage } from "@/pages/PaymentsPage"
import { ProductionPage } from "@/pages/ProductionPage"
import { ProductsPage } from "@/pages/ProductsPage"
import { ProfilePage } from "@/pages/ProfilePage"
import { PurchasesPage } from "@/pages/PurchasesPage"
import { ReportsPage } from "@/pages/ReportsPage"
import { ResetPasswordPage } from "@/pages/ResetPasswordPage"
import { DispatchPage } from "@/pages/DispatchPage"
import { SalesPage } from "@/pages/SalesPage"
import { SettingsPage } from "@/pages/SettingsPage"
import { StaffPage } from "@/pages/StaffPage"
import { WorkerTimelinePage } from "@/pages/WorkerTimelinePage"
import { SuppliersPage } from "@/pages/SuppliersPage"

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()
  if (!ready) return <PlantLoader />
  if (!user) return <Navigate to="/login" replace />
  return children
}

function Guarded({ tab, children }: { tab: TabKey; children: ReactNode }) {
  return <TabGuard tabKey={tab}>{children}</TabGuard>
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth()
  if (!ready) return <PlantLoader />
  if (user) return <Navigate to="/dashboard" replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route
        path="/login"
        element={
          <GuestOnly>
            <LoginPage />
          </GuestOnly>
        }
      />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/accept-invite" element={<AcceptInvitePage />} />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="dashboard" element={<Guarded tab="dashboard"><DashboardPage /></Guarded>} />
        <Route path="users" element={<Guarded tab="users"><AdminPage /></Guarded>} />
        <Route path="admin" element={<Navigate to="/users" replace />} />
        <Route path="members" element={<Navigate to="/users" replace />} />
        <Route path="accountant" element={<Navigate to="/accountant/jobs" replace />} />
        <Route path="accountant/jobs" element={<Guarded tab="accountant"><JobApprovalPage /></Guarded>} />
        <Route path="accountant/payments" element={<Guarded tab="accountant"><PaymentApprovalPage /></Guarded>} />
        <Route path="activity" element={<Guarded tab="activity"><ActivityPage /></Guarded>} />
        <Route path="staff" element={<Guarded tab="staff"><StaffPage /></Guarded>} />
        <Route path="departments" element={<Guarded tab="departments"><DepartmentsPage /></Guarded>} />
        <Route path="departments/:operationId/now" element={<Guarded tab="departments"><DepartmentNowPage /></Guarded>} />
        <Route path="people" element={<Guarded tab="departments"><WorkerTimelinePage /></Guarded>} />
        <Route path="people/login/:userId" element={<Guarded tab="departments"><WorkerTimelinePage /></Guarded>} />
        <Route path="people/:workerId" element={<Guarded tab="departments"><WorkerTimelinePage /></Guarded>} />
        <Route path="reports" element={<Guarded tab="reports"><ReportsPage /></Guarded>} />
        <Route path="payments" element={<Guarded tab="payments"><PaymentsPage /></Guarded>} />
        <Route path="products" element={<Guarded tab="products"><ProductsPage /></Guarded>} />
        <Route path="products/:productId" element={<Guarded tab="products"><ProductRecordPage /></Guarded>} />
        <Route path="materials" element={<Guarded tab="materials"><MaterialsPage /></Guarded>} />
        <Route path="materials/:materialId" element={<Guarded tab="materials"><MaterialRecordPage /></Guarded>} />
        <Route path="trading" element={<Navigate to="/products?view=bought" replace />} />
        <Route path="bom" element={<Navigate to="/products" replace />} />
        <Route path="production" element={<Guarded tab="production"><ProductionPage /></Guarded>} />
        <Route path="suppliers" element={<Guarded tab="suppliers"><SuppliersPage /></Guarded>} />
        <Route path="purchases" element={<Guarded tab="purchases"><PurchasesPage /></Guarded>} />
        <Route path="sales" element={<Guarded tab="sales"><SalesPage /></Guarded>} />
        <Route path="dispatch" element={<Guarded tab="dispatch"><DispatchPage /></Guarded>} />
        <Route path="customers" element={<Guarded tab="customers"><CustomersPage /></Guarded>} />
        <Route path="settings" element={<Navigate to="/settings/company" replace />} />
        <Route path="settings/company" element={<Guarded tab="settings"><SettingsPage /></Guarded>} />
        <Route path="settings/colour-paletter" element={<Guarded tab="settings"><ColourPaletterPage /></Guarded>} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  )
}
