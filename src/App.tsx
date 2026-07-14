import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Login from './pages/Login';
import Register from './pages/Register';
import Pending from './pages/Pending';
import Layout from './components/Layout';
import MyComplaints from './pages/resident/MyComplaints';
import RaiseComplaint from './pages/resident/RaiseComplaint';
import NoticeBoard from './pages/resident/NoticeBoard';
import Dashboard from './pages/admin/Dashboard';
import AllComplaints from './pages/admin/AllComplaints';
import Members from './pages/admin/Members';
import { UserRole } from './types';

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Public Routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          
          {/* Pending Status Route */}
          <Route path="/pending" element={<Pending />} />
          
          {/* Protected Routes with Layout */}
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              {/* Resident & Common Routes */}
              <Route path="/complaints" element={<MyComplaints />} />
              <Route path="/complaints/new" element={<RaiseComplaint />} />
              <Route path="/notices" element={<NoticeBoard />} />
              
              {/* Admin Only Routes */}
              <Route element={<ProtectedRoute allowedRoles={[UserRole.ADMIN]} />}>
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/complaints/all" element={<AllComplaints />} />
                <Route path="/admin/members" element={<Members />} />
              </Route>

              {/* Default Redirect */}
              <Route path="/" element={<Navigate to="/complaints" replace />} />
            </Route>
          </Route>
        </Routes>
      </Router>
    </AuthProvider>
  );
}
