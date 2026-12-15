import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function ProtectedRoute({ children, allowedRoles = null }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="text-sm text-slate-600">Verifying authorized credentials...</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="max-w-lg mx-auto mt-12 nhaa-card p-6 text-center">
        <h2 className="text-lg font-semibold text-[#164B8C]">Access Restricted</h2>
        <p className="mt-2 text-sm text-slate-600">
          Your role ({user.role}) does not have permission to access this clinical or administrative module.
        </p>
      </div>
    );
  }

  return children;
}
