import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './components/Login';
import Register from './components/Register';
import AuthCallback from './components/AuthCallback';
import Profile from './components/Profile';
import AdminDashboard from './components/AdminDashboard';
import HRDashboard from './components/HRDashboard';
import UploadResume from './components/UploadResume';
import BrowseJobs from './components/BrowseJobs';
import AnalyzeJob from './components/AnalyzeJob';
import Results from './components/Results';

import Dashboard from './components/Dashboard';
import Navbar from './components/Navbar';
import InterviewRoom from './components/InterviewRoom';

function App() {
  return (
    <Router>
      <AuthProvider>
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      <ToastContainer position="top-right" autoClose={3000} />
          <Navbar />
          
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route
              path="/"
              element={
                <ProtectedRoute requireUser={true}>
                  <Dashboard />
                </ProtectedRoute>
              }
              />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <Profile />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireAdmin={true}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/hr"
              element={
                <ProtectedRoute requireHR={true}>
                  <HRDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/interview/:id"
              element={
                <ProtectedRoute>
                  <InterviewRoom />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 mt-12">
        <div className="text-center text-gray-600">
          <p>© 2025 Smart CV Analyzer. All rights reserved.</p>
        </div>
      </footer>
    </div>
      </AuthProvider>
    </Router>
  );
}

export default App;
