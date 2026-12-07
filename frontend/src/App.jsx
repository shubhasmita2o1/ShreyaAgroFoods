import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import AppShell from './components/layout/AppShell.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import CnfManagementPage from './pages/CnfManagementPage.jsx';
import SsManagementPage from './pages/SsManagementPage.jsx';
import DistributorManagementPage from './pages/DistributorManagementPage.jsx';
import InventoryEnginePage from './pages/InventoryEnginePage.jsx';
import ProcurementPage from './pages/ProcurementPage.jsx';
import SalesDistributionPage from './pages/SalesDistributionPage.jsx';
import HrmsPage from './pages/HrmsPage.jsx';
import FaceAttendancePage from './pages/FaceAttendancePage.jsx';
import FieldForcePage from './pages/FieldForcePage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import GovernancePage from './pages/GovernancePage.jsx';
import DemoWalkthroughPage from './pages/DemoWalkthroughPage.jsx';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Initializing Shreya Agro ERP...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <AppShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="cnf" element={<CnfManagementPage />} />
            <Route path="ss" element={<SsManagementPage />} />
            <Route path="distributors" element={<DistributorManagementPage />} />
            <Route path="inventory" element={<InventoryEnginePage />} />
            <Route path="procurement" element={<ProcurementPage />} />
            <Route path="sales" element={<SalesDistributionPage />} />
            <Route path="hrms" element={<HrmsPage />} />
            <Route path="face-attendance" element={<FaceAttendancePage />} />
            <Route path="field-force" element={<FieldForcePage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="governance" element={<GovernancePage />} />
            <Route path="demo-walkthrough" element={<DemoWalkthroughPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
