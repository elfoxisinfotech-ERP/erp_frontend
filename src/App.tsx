import type { ReactNode } from "react"
import { Navigate, Route, Routes } from "react-router-dom"

import { useAuth } from "@/auth/AuthContext"
import { AppShell } from "@/components/AppShell"
import { PlantLoader } from "@/components/PlantLoader"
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
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="users" element={<AdminPage />} />
        <Route path="admin" element={<Navigate to="/users" replace />} />
        <Route path="members" element={<Navigate to="/users" replace />} />
        <Route path="accountant" element={<Navigate to="/accountant/jobs" replace />} />
        <Route path="accountant/jobs" element={<JobApprovalPage />} />
        <Route path="accountant/payments" element={<PaymentApprovalPage />} />
        <Route path="activity" element={<ActivityPage />} />
        <Route path="staff" element={<StaffPage />} />
        <Route path="departments" element={<DepartmentsPage />} />
        <Route path="departments/:operationId/now" element={<DepartmentNowPage />} />
        <Route path="people" element={<WorkerTimelinePage />} />
        <Route path="people/login/:userId" element={<WorkerTimelinePage />} />
        <Route path="people/:workerId" element={<WorkerTimelinePage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="products/:productId" element={<ProductRecordPage />} />
        <Route path="materials" element={<MaterialsPage />} />
        <Route path="materials/:materialId" element={<MaterialRecordPage />} />
        <Route path="trading" element={<Navigate to="/products?view=bought" replace />} />
        <Route path="bom" element={<Navigate to="/products" replace />} />
        <Route path="production" element={<ProductionPage />} />
        <Route path="suppliers" element={<SuppliersPage />} />
        <Route path="purchases" element={<PurchasesPage />} />
        <Route path="sales" element={<SalesPage />} />
        <Route path="customers" element={<CustomersPage />} />
        <Route path="settings" element={<Navigate to="/settings/company" replace />} />
        <Route path="settings/company" element={<SettingsPage />} />
        <Route path="settings/colour-paletter" element={<ColourPaletterPage />} />
        <Route path="profile" element={<ProfilePage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  )
}
