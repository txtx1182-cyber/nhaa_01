import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { Layout } from './components/Layout.jsx';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';

import { HomePage } from './pages/HomePage.jsx';
import { VictimSupportPage } from './pages/VictimSupportPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { TherapistDashboard } from './pages/TherapistDashboard.jsx';
import { ActiveSessionPage } from './pages/ActiveSessionPage.jsx';
import { CaseManagementPage } from './pages/CaseManagementPage.jsx';
import { CaseReportViewerPage } from './pages/CaseReportViewerPage.jsx';
import { PdfExportPage } from './pages/PdfExportPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/support" element={<VictimSupportPage />} />
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/therapist"
              element={
                <ProtectedRoute allowedRoles={['therapist', 'supervisor', 'admin']}>
                  <TherapistDashboard />
                </ProtectedRoute>
              }
            />

            <Route
              path="/sessions"
              element={
                <ProtectedRoute allowedRoles={['therapist', 'supervisor', 'admin']}>
                  <ActiveSessionPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/sessions/:sessionId"
              element={
                <ProtectedRoute allowedRoles={['therapist', 'supervisor', 'admin']}>
                  <ActiveSessionPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/cases"
              element={
                <ProtectedRoute allowedRoles={['therapist', 'supervisor', 'admin']}>
                  <CaseManagementPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cases/:caseId"
              element={
                <ProtectedRoute allowedRoles={['therapist', 'supervisor', 'admin']}>
                  <CaseManagementPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/reports"
              element={
                <ProtectedRoute allowedRoles={['therapist', 'supervisor', 'admin']}>
                  <CaseReportViewerPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cases/:caseId/report"
              element={
                <ProtectedRoute allowedRoles={['therapist', 'supervisor', 'admin']}>
                  <CaseReportViewerPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/exports"
              element={
                <ProtectedRoute allowedRoles={['therapist', 'supervisor', 'admin']}>
                  <PdfExportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cases/:caseId/export"
              element={
                <ProtectedRoute allowedRoles={['therapist', 'supervisor', 'admin']}>
                  <PdfExportPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin', 'supervisor']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
