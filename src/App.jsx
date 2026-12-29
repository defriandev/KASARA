import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Spinner } from './components/ui/Spinner.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { MonthProvider } from './context/MonthContext.jsx';
import { AddExpensePage } from './pages/AddExpensePage.jsx';
import { AddIncomePage } from './pages/AddIncomePage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage.jsx';
import { HistoryPage } from './pages/HistoryPage.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { ReceiptScannerPage } from './pages/ReceiptScannerPage.jsx';
import { RegisterPage } from './pages/RegisterPage.jsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';

function SessionLoader() {
  return (
    <div className="app-shell">
      <div className="loading-box" style={{ margin: 'auto' }}>
        <Spinner size={24} label="Memuat sesi KASARA" />
        <span>Memuat sesi KASARA...</span>
      </div>
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { user, loading, isPasswordRecovery } = useAuth();
  if (loading) return <SessionLoader />;
  if (isPasswordRecovery) return <Navigate to="/reset-password" replace />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user, loading, isPasswordRecovery } = useAuth();
  if (loading) return <SessionLoader />;
  if (isPasswordRecovery) return <Navigate to="/reset-password" replace />;
  if (user) return <Navigate to="/" replace />;
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/register"
        element={
          <PublicOnlyRoute>
            <RegisterPage />
          </PublicOnlyRoute>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <PublicOnlyRoute>
            <ForgotPasswordPage />
          </PublicOnlyRoute>
        }
      />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/income/new"
        element={
          <ProtectedRoute>
            <AddIncomePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/expense/new"
        element={
          <ProtectedRoute>
            <AddExpensePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/scan"
        element={
          <ProtectedRoute>
            <ReceiptScannerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/history"
        element={
          <ProtectedRoute>
            <HistoryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MonthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </MonthProvider>
    </AuthProvider>
  );
}
