import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../features/auth/AuthContext';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { LoginPage } from '../features/auth/LoginPage';
import { SignupPage } from '../features/auth/SignupPage';
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { AppLayout } from '../layouts/AppLayout';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { GlaucomaAnalysisPage } from '../features/analysis/GlaucomaAnalysisPage';
import { PatientsPage } from '../features/patients/PatientsPage';
import { EHRDirectoryPage } from '../features/ehr/EHRDirectoryPage';
import { PatientEHRPage } from '../features/ehr/PatientEHRPage';
import { AnalysisHistoryPage } from '../features/history/AnalysisHistoryPage';
import { AnalysisReportPage } from '../features/history/AnalysisReportPage';
import { SettingsPage } from '../features/settings/SettingsPage';

export function AppRoutes() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public authentication routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Protected clinician workspace */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/analysis" element={<GlaucomaAnalysisPage />} />
            <Route path="/patients" element={<PatientsPage />} />
            <Route path="/ehr" element={<EHRDirectoryPage />} />
            <Route path="/ehr/:patientId" element={<PatientEHRPage />} />
            <Route path="/history" element={<AnalysisHistoryPage />} />
            <Route path="/history/:id" element={<AnalysisReportPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

