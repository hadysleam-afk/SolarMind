import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { AuthProvider } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import { RequireSession } from './components/common/RequireSession';

import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { InspectionStudioPage } from './pages/InspectionStudioPage';
import { ModelLabPage } from './pages/ModelLabPage';
import { PhysicsLabPage } from './pages/PhysicsLabPage';
import { AssetManagementPage } from './pages/AssetManagementPage';
import { ReadingsImportPage } from './pages/ReadingsImportPage';
import { BatchUploadPage } from './pages/BatchUploadPage';
import { PerformanceAnalyticsPage } from './pages/PerformanceAnalyticsPage';
import { InspectionReportsPage } from './pages/InspectionReportsPage';
import { InspectionReportsListPage } from './pages/InspectionReportsListPage';
import { SettingsDocPage } from './pages/SettingsDocPage';
import { TeamPage } from './pages/TeamPage';
import { CleaningDecisionPage } from './pages/CleaningDecisionPage';
import { WorkOrdersPage } from './pages/WorkOrdersPage';
import { WorkOrderDetailPage } from './pages/WorkOrderDetailPage';
import { PrioritiesPage } from './pages/PrioritiesPage';

export const App: React.FC = () => {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <Routes>
            <Route element={<AppLayout />}>
              {/* Public showcase pages: they need no account. */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/models" element={<ModelLabPage />} />
              <Route path="/physics" element={<PhysicsLabPage />} />
              <Route path="/settings" element={<SettingsDocPage />} />
              {/* Account data: the API answers 401 without a token, so the app asks for a sign-in. */}
              <Route
                path="/cleaning"
                element={
                  <RequireSession allowDemo>
                    <CleaningDecisionPage />
                  </RequireSession>
                }
              />
              <Route
                path="/priorities"
                element={
                  <RequireSession allowDemo>
                    <PrioritiesPage />
                  </RequireSession>
                }
              />
              <Route
                path="/work-orders"
                element={
                  <RequireSession>
                    <WorkOrdersPage />
                  </RequireSession>
                }
              />
              <Route
                path="/work-orders/:id"
                element={
                  <RequireSession>
                    <WorkOrderDetailPage />
                  </RequireSession>
                }
              />
              <Route
                path="/team"
                element={
                  <RequireSession>
                    <TeamPage />
                  </RequireSession>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <RequireSession allowDemo>
                    <DashboardPage />
                  </RequireSession>
                }
              />
              <Route
                path="/studio"
                element={
                  <RequireSession allowDemo>
                    <InspectionStudioPage />
                  </RequireSession>
                }
              />
              <Route
                path="/assets"
                element={
                  <RequireSession>
                    <AssetManagementPage />
                  </RequireSession>
                }
              />
              <Route
                path="/import"
                element={
                  <RequireSession>
                    <ReadingsImportPage />
                  </RequireSession>
                }
              />
              <Route
                path="/batch-upload"
                element={
                  <RequireSession>
                    <BatchUploadPage />
                  </RequireSession>
                }
              />
              <Route
                path="/analytics"
                element={
                  <RequireSession>
                    <PerformanceAnalyticsPage />
                  </RequireSession>
                }
              />
              <Route
                path="/reports"
                element={
                  <RequireSession>
                    <InspectionReportsListPage />
                  </RequireSession>
                }
              />
              <Route
                path="/reports/:id"
                element={
                  <RequireSession>
                    <InspectionReportsPage />
                  </RequireSession>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
};

export default App;
