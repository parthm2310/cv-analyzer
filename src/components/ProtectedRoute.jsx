import { Navigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const ProtectedRoute = ({ children, requireAdmin = false, requireUser = false, requireHR = false }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Redirect admins and HR away from user-only routes (CV analysis, jobs, applications, tests)
  if (requireUser && (user.role === 'admin' || user.role === 'hr')) {
    if (user.role === 'admin') {
      return <Navigate to="/admin" replace />;
    }
    if (user.role === 'hr') {
      return <Navigate to="/hr" replace />;
    }
  }

  // Redirect non-admins away from admin routes
  if (requireAdmin && user.role !== 'admin') {
    return <Navigate to="/" replace />;
  }

  // Redirect non-HR away from HR routes
  if (requireHR && user.role !== 'hr') {
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;

