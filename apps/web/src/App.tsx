import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';

import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { InspectionStudioPage } from './pages/InspectionStudioPage';
import { ModelLabPage } from './pages/ModelLabPage';
import { PhysicsLabPage } from './pages/PhysicsLabPage';
import { AssetManagementPage } from './pages/AssetManagementPage';
import { PerformanceAnalyticsPage } from './pages/PerformanceAnalyticsPage';
import { InspectionReportsPage } from './pages/InspectionReportsPage';
import { InspectionReportsListPage } from './pages/InspectionReportsListPage';
import { SettingsDocPage } from './pages/SettingsDocPage';

export const App: React.FC = () => {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route element={<AppLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/studio" element={<InspectionStudioPage />} />
              <Route path="/models" element={<ModelLabPage />} />
              <Route path="/physics" element={<PhysicsLabPage />} />
              <Route path="/assets" element={<AssetManagementPage />} />
              <Route path="/analytics" element={<PerformanceAnalyticsPage />} />
              <Route path="/reports" element={<InspectionReportsListPage />} />
              <Route path="/reports/:id" element={<InspectionReportsPage />} />
              <Route path="/settings" element={<SettingsDocPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
};

export default App;
