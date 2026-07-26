import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import { TimerProvider } from './context/TimerContext';
import { ToastProvider } from './context/ToastContext';
import { AuthView } from './views/AuthView';
import { BacklogView } from './views/BacklogView';
import { BoardView } from './views/BoardView';
import { DashboardView } from './views/DashboardView';
import { FocusView } from './views/FocusView';
import { ReportsView } from './views/ReportsView';
import { ReviewView } from './views/ReviewView';
import { SettingsView } from './views/SettingsView';

function AuthedApp() {
  const [search, setSearch] = useState('');

  return (
    <DataProvider>
      <TimerProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<AppShell search={search} onSearch={setSearch} />}>
              <Route path="/dashboard" element={<ErrorBoundary><DashboardView /></ErrorBoundary>} />
              <Route path="/board" element={<ErrorBoundary><BoardView /></ErrorBoundary>} />
              <Route path="/backlog" element={<ErrorBoundary><BacklogView /></ErrorBoundary>} />
              <Route path="/reports" element={<ErrorBoundary><ReportsView /></ErrorBoundary>} />
              <Route path="/review" element={<ErrorBoundary><ReviewView /></ErrorBoundary>} />
              <Route path="/focus" element={<ErrorBoundary><FocusView /></ErrorBoundary>} />
              <Route path="/settings" element={<ErrorBoundary><SettingsView /></ErrorBoundary>} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </TimerProvider>
    </DataProvider>
  );
}

function Gate() {
  const { user, ready } = useAuth();
  if (!ready) return <p className="center-note">Opening your project…</p>;
  return user ? <AuthedApp /> : <AuthView />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
