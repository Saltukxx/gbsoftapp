import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardProvider, useDashboard } from './hooks/useDashboardData.jsx';
import { AuthProvider, useAuth } from './hooks/useAuth.jsx';
import { useRoute } from './hooks/useRoute.jsx';
import SmartShiftPlanner from './pages/SmartShiftPlanner.jsx';
import Welcome from './pages/Welcome.jsx';
import Dashboard from './pages/Dashboard.jsx';
import FleetOverview from './pages/FleetOverview.jsx';
import AddWorker from './pages/AddWorker.jsx';
import VehicleIssues from './pages/VehicleIssues.jsx';
import ReportVehicleIssue from './pages/ReportVehicleIssue.jsx';
import RegionShiftConfig from './pages/RegionShiftConfig.jsx';
import SatelliteProcessing from './pages/SatelliteProcessing.jsx';
import ManageUsers from './pages/ManageUsers.jsx';
import Personnel from './pages/Personnel.jsx';
import NotificationHub from './components/NotificationHub.jsx';
import LoadingOverlay from './components/LoadingOverlay.jsx';
import AppNavigation from './components/AppNavigation.jsx';
import Login from './pages/Login.jsx';
import Onboarding from './pages/Onboarding.jsx';
import NeighborhoodRatings from './pages/NeighborhoodRatings.jsx';
import OperationsReports from './pages/OperationsReports.jsx';
import VoiceInbox from './pages/VoiceInbox.jsx';
import MayorBriefing from './pages/MayorBriefing.jsx';
import VoiceCommandCenter from './pages/VoiceCommandCenter.jsx';
import UserProfile from './pages/UserProfile.jsx';
import LoginHistory from './pages/LoginHistory.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import { buildFeaturePathMap, getFeaturePagesForRole, normalizeFeaturePath } from './constants/features.js';

function AppShell() {
  const { state, actions } = useDashboard();
  const { user } = useAuth();
  const { pathname, navigate } = useRoute();
  const role = user?.role || 'admin';
  const pages = useMemo(() => getFeaturePagesForRole(role), [role]);
  const pageMap = useMemo(() => {
    const map = new Map();
    pages.forEach((page) => {
      map.set(page.id, page);
    });
    return map;
  }, [pages]);
  const pathMap = useMemo(() => buildFeaturePathMap(pages), [pages]);
  const defaultPageId = pages[0]?.id || 'dashboard';

  const [activePage, setActivePage] = useState(() => {
    const normalized = normalizeFeaturePath(pathname);
    const match = pathMap.get(normalized);
    return match?.id || defaultPageId;
  });

  useEffect(() => {
    const normalized = normalizeFeaturePath(pathname);
    const match = pathMap.get(normalized);
    const nextId = match?.id || defaultPageId;
    setActivePage((prev) => (prev === nextId ? prev : nextId));
  }, [pathname, pathMap, defaultPageId]);

  const handleNavigate = useCallback(
    (pageId) => {
      const target = pageMap.get(pageId) || pageMap.get(defaultPageId);
      if (!target) {
        return;
      }
      setActivePage(target.id);
      navigate(target.path || '/', { replace: false });
    },
    [navigate, pageMap, defaultPageId]
  );

  const isSupervisor = role === 'supervisor';
  const isAdmin = role === 'admin';
  const isMayor = role === 'mayor';

  return (
    <div className="relative min-h-screen overflow-x-hidden w-full">
      <AppNavigation activePage={activePage} pages={pages} onSelect={handleNavigate} />

      <div className="px-4 pb-16 pt-6 sm:px-6 lg:px-8 max-w-full">
        {activePage === 'welcome' && (
          <Welcome onNavigate={handleNavigate} pages={pages} />
        )}
        {isAdmin && activePage === 'satellite-processing' && (
          <SatelliteProcessing onBack={() => handleNavigate('dashboard')} />
        )}
        {isAdmin && activePage === 'dashboard' && (
          <Dashboard onNavigate={handleNavigate} />
        )}
        {isAdmin && activePage === 'onboarding' && (
          <Onboarding onSelectPage={handleNavigate} />
        )}
        {isAdmin && activePage === 'personnel' && (
          <Personnel onBack={() => handleNavigate('dashboard')} />
        )}
        {isAdmin && activePage === 'planner' && (
          <SmartShiftPlanner onBack={() => handleNavigate('dashboard')} />
        )}
        {isAdmin && activePage === 'fleet' && (
          <FleetOverview onBack={() => handleNavigate('dashboard')} />
        )}
        {isAdmin && activePage === 'add-worker' && (
          <AddWorker onBack={() => handleNavigate('dashboard')} />
        )}
        {isAdmin && activePage === 'region-config' && (
          <RegionShiftConfig onBack={() => handleNavigate('dashboard')} />
        )}
        {isAdmin && activePage === 'neighborhood-ratings' && (
          <NeighborhoodRatings onBack={() => handleNavigate('dashboard')} />
        )}
        {isAdmin && activePage === 'user-admin' && (
          <ManageUsers onBack={() => handleNavigate('dashboard')} />
        )}
        {isAdmin && activePage === 'operations-reports' && (
          <OperationsReports onBack={() => handleNavigate('dashboard')} />
        )}
        {(role === 'admin' || role === 'supervisor' || role === 'mayor') && activePage === 'voice-command-center' && (
          <VoiceCommandCenter onBack={isAdmin ? () => handleNavigate('dashboard') : null} />
        )}
        {isMayor && activePage === 'mayor-briefing' && <MayorBriefing />}
        {activePage === 'user-profile' && <UserProfile onBack={() => handleNavigate('dashboard')} />}
        {activePage === 'login-history' && <LoginHistory onBack={() => handleNavigate('dashboard')} />}
        {activePage === 'change-password' && <ChangePassword onBack={() => handleNavigate('profile')} />}
        {activePage === 'vehicle-issues' && (
          <VehicleIssues
            onBack={isAdmin ? () => handleNavigate('dashboard') : null}
            onReport={() => handleNavigate('report-issue')}
          />
        )}
        {activePage === 'report-issue' && (
          <ReportVehicleIssue onBack={() => handleNavigate('vehicle-issues')} />
        )}
        {(role === 'admin' || role === 'supervisor') && activePage === 'voice-inbox' && (
          <VoiceInbox onBack={isAdmin ? () => handleNavigate('dashboard') : null} />
        )}
      </div>

      <NotificationHub messages={state.notifications} onDismiss={actions.dismissNotification} />
      <LoadingOverlay visible={state.loading} />
    </div>
  );
}

function AppContent() {
  const { isAuthenticated } = useAuth();
  const { pathname } = useRoute();

  // Public routes that don't require authentication
  if (!isAuthenticated) {
    if (pathname === '/forgot-password') {
      return <ForgotPassword />;
    }
    if (pathname === '/reset-password' || pathname.startsWith('/reset-password?')) {
      return <ResetPassword />;
    }
    return <Login />;
  }

  return (
    <DashboardProvider>
      <AppShell />
    </DashboardProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
