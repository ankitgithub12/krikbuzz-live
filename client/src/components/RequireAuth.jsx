import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/stores/auth';

export function RequireAuth() {
  const token = useAuth((s) => s.token);
  const { pathname } = useLocation();
  return token ? <Outlet /> : <Navigate to="/login" replace state={{ from: pathname }} />;
}
