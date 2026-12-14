import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { can, type Permission } from './permissions';
import { useAuth } from './AuthContext';

export function RequireAuth({ children, permission }: { children: ReactNode; permission?: Permission }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (permission && !can(user, permission)) {
    return <p className="error" role="alert">Your role ({user.role}) cannot open this page.</p>;
  }
  return <>{children}</>;
}
