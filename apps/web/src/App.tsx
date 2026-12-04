import { useEffect, useRef } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute';
import { useToast } from './components/ui/Toast';
import { AppShell } from './layouts/AppShell';
import { SESSION_EXPIRED_EVENT } from './lib/api';
import DashboardPage from './pages/DashboardPage';
import ExpenseFormPage from './pages/ExpenseFormPage';
import ExpensesPage from './pages/ExpensesPage';
import LoginPage from './pages/LoginPage';
import NotFoundPage from './pages/NotFoundPage';
import PortalPage from './pages/PortalPage';
import RegisterPage from './pages/RegisterPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import SupplierDetailPage from './pages/SupplierDetailPage';
import SuppliersPage from './pages/SuppliersPage';
import VouchersPage from './pages/VouchersPage';

function resolvePageTitle(pathname: string): string {
  if (pathname === '/login') return 'Log in — Risiti';
  if (pathname === '/register') return 'Create account — Risiti';
  if (pathname.startsWith('/portal/')) return 'Supplier portal — Risiti';
  if (pathname === '/' || pathname === '/dashboard') return 'Dashboard — Risiti';
  if (pathname === '/expenses/new') return 'Add expense — Risiti';
  if (pathname.startsWith('/expenses/')) return 'Expense details — Risiti';
  if (pathname.startsWith('/expenses')) return 'Expenses — Risiti';
  if (pathname.startsWith('/suppliers/')) return 'Supplier details — Risiti';
  if (pathname.startsWith('/suppliers')) return 'Suppliers — Risiti';
  if (pathname.startsWith('/vouchers')) return 'Vouchers — Risiti';
  if (pathname.startsWith('/reports')) return 'Reports — Risiti';
  if (pathname.startsWith('/settings')) return 'Settings — Risiti';
  return 'Page not found — Risiti';
}

export default function App() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const lastExpiredNoticeRef = useRef(0);

  useEffect(() => {
    document.title = resolvePageTitle(pathname);
  }, [pathname]);

  useEffect(() => {
    const onExpired = () => {
      const now = Date.now();
      if (now - lastExpiredNoticeRef.current > 2000) {
        lastExpiredNoticeRef.current = now;
        toast.error('Your session has ended. Log in again.');
      }
      navigate('/login', { replace: true });
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [navigate, toast]);

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/portal/:token" element={<PortalPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/expenses" element={<ExpensesPage />} />
          <Route path="/expenses/new" element={<ExpenseFormPage />} />
          <Route path="/expenses/:id" element={<ExpenseFormPage />} />
          <Route path="/suppliers" element={<SuppliersPage />} />
          <Route path="/suppliers/:id" element={<SupplierDetailPage />} />
          <Route path="/vouchers" element={<VouchersPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<NotFoundPage inShell />} />
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
