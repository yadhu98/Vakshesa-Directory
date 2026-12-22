
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';

import LandingScreen from './screens/LandingScreen';
import LoginScreen from './screens/LoginScreen';
import DirectoryScreen from './screens/DirectoryScreen';
import EditProfileScreen from './screens/EditProfileScreen';
import RegisterScreen from './screens/RegisterScreen';
import ChangePasswordScreen from './screens/ChangePasswordScreen';
import EnhancedProfileScreen from './screens/EnhancedProfileScreen';
import AdminScreen from './screens/AdminScreen';
import AnnouncementsScreen from './screens/AnnouncementsScreen';
import CalendarScreen from './screens/CalendarScreen';
import FamilyTreeScreen from './screens/FamilyTreeScreen';
import FooterNav from './components/FooterNav';
import TapFeedback from './components/TapFeedback';
import FeedScreen from './screens/FeedScreen';
import Sahayi from './components/assistant/Sahayi';
import InstallPrompt from './components/InstallPrompt';
import { isAdminUser } from './services/api';

// Protected Route Component
const ProtectedRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const token = localStorage.getItem('authToken');
  const userData = localStorage.getItem('userData');
  
  if (!token || !userData) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
};

// Admin-only Route Component
const AdminRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  if (!isAdminUser()) {
    return <Navigate to="/directory" replace />;
  }

  return children;
};

// Routes Component
const AppRoutes: React.FC = () => {
  const location = useLocation();
  const showFooter = !['/', '/login', '/register'].includes(location.pathname);
  
  return (
    <>
      <TapFeedback />
      <div className="vk-route" key={location.pathname}>
      <Routes location={location}>
        {/* Public Routes */}
        <Route path="/" element={<LandingScreen />} />
        <Route path="/login" element={<LoginScreen />} />
        <Route path="/register" element={<RegisterScreen />} />
        
        {/* Protected Routes */}
        <Route 
          path="/directory" 
          element={
            <ProtectedRoute>
              <DirectoryScreen />
            </ProtectedRoute>
          } 
        />
        <Route path="/feed" element={<ProtectedRoute><FeedScreen /></ProtectedRoute>} />
        <Route
          path="/announcements"
          element={<ProtectedRoute><AnnouncementsScreen /></ProtectedRoute>}
        />
        <Route
          path="/calendar"
          element={<ProtectedRoute><CalendarScreen /></ProtectedRoute>}
        />
        <Route path="/family-tree" element={<ProtectedRoute><FamilyTreeScreen /></ProtectedRoute>} />
        <Route 
          path="/edit-profile" 
          element={
            <ProtectedRoute>
              <EditProfileScreen />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/change-password" 
          element={
            <ProtectedRoute>
              <ChangePasswordScreen />
            </ProtectedRoute>
          } 
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AdminRoute>
                <AdminScreen />
              </AdminRoute>
            </ProtectedRoute>
          }
        />

        <Route 
          path="/profile/:userId" 
          element={
            <ProtectedRoute>
              <EnhancedProfileScreen />
            </ProtectedRoute>
          } 
        />
        
        {/* 404 Fallback - redirect to home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </div>
      {showFooter && <FooterNav />}
      <Sahayi />
      <InstallPrompt />
    </>
  );
};

const App: React.FC = () => {
  return (
    <Router>
      <AppRoutes />
    </Router>
  );
};

export default App;
