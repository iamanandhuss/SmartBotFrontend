import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { Toaster } from 'react-hot-toast';
import { AppLayout } from './components/layout/AppLayout';
import LoginPage from './pages/Auth/LoginPage';
import RegisterPage from './pages/Auth/RegisterPage';
import DashboardPage from './pages/Dashboard/DashboardPage';
import EmployeesPage from './pages/Employees/EmployeesPage';
import AttendancePage from './pages/Attendance/AttendancePage';
import ReportsPage from './pages/Reports/ReportsPage';
import AdminReviewPage from './pages/AdminReview/AdminReviewPage';
import PlannedLeavesPage from './pages/Leaves/PlannedLeavesPage';
import StrengthCalendarPage from './pages/StrengthCalendar/StrengthCalendarPage';
import { useAuthStore } from './store/auth.store';

function ManagerOnly({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((state) => state.user?.role);
  return role === 'ADMIN' || role === 'MANAGER' ? <>{children}</> : <Navigate to="/" replace />;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/employees" element={<ManagerOnly><EmployeesPage /></ManagerOnly>} />
            <Route path="/attendance" element={<AttendancePage />} />
            <Route path="/planned-leaves" element={<PlannedLeavesPage />} />
            <Route path="/strength-calendar" element={<ManagerOnly><StrengthCalendarPage /></ManagerOnly>} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/admin-review" element={<ManagerOnly><AdminReviewPage /></ManagerOnly>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" />
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}
