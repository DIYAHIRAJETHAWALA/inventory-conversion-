import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { RoleProvider, useRole, UserRole } from './components/RoleContext';
import { Dashboard } from './pages/Dashboard';
import { RawMaterialPage } from './pages/RawMaterialPage';
import { AddRawMaterialPage } from './pages/AddRawMaterialPage';
import { InventoryPage } from './pages/InventoryPage';
import { InventoryTraderPage } from './pages/InventoryTraderPage';
import { ReportsPage } from './pages/ReportsPage';
import { CategoriesPage } from './pages/MasterDataPages';

const RoleGuard: React.FC<{ allow: UserRole[]; children: React.ReactNode }> = ({ allow, children }) => {
  const { role } = useRole();
  if (!allow.includes(role)) {
    const fallback = role === 'Franchise' ? '/inventory-trader' : '/raw-materials';
    return <Navigate to={fallback} replace />;
  }
  return <>{children}</>;
};

const HomeRedirect: React.FC = () => {
  const { role } = useRole();
  if (role === 'Franchise') return <Navigate to="/inventory-trader" replace />;
  if (role === 'Factory Staff') return <Navigate to="/raw-materials" replace />;
  return <Navigate to="/dashboard" replace />;
};

export function App() {
  return (
    <RoleProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route
              path="/dashboard"
              element={
                <RoleGuard allow={['Admin']}>
                  <Dashboard />
                </RoleGuard>
              }
            />
            <Route
              path="/raw-materials"
              element={
                <RoleGuard allow={['Admin', 'Factory Staff']}>
                  <RawMaterialPage />
                </RoleGuard>
              }
            />
            <Route
              path="/raw-materials/new"
              element={
                <RoleGuard allow={['Admin', 'Factory Staff']}>
                  <Navigate to="/raw-materials" replace />
                </RoleGuard>
              }
            />
            <Route
              path="/raw-materials/:id/edit"
              element={
                <RoleGuard allow={['Admin', 'Factory Staff']}>
                  <AddRawMaterialPage />
                </RoleGuard>
              }
            />
            <Route
              path="/inventory"
              element={
                <RoleGuard allow={['Admin', 'Factory Staff']}>
                  <InventoryPage />
                </RoleGuard>
              }
            />
            <Route
              path="/inventory-trader"
              element={
                <RoleGuard allow={['Admin', 'Factory Staff', 'Franchise']}>
                  <InventoryTraderPage />
                </RoleGuard>
              }
            />
            <Route
              path="/reports"
              element={
                <RoleGuard allow={['Admin', 'Factory Staff']}>
                  <Navigate to="/reports/raw-material-stock" replace />
                </RoleGuard>
              }
            />
            <Route
              path="/reports/:reportType"
              element={
                <RoleGuard allow={['Admin', 'Factory Staff']}>
                  <ReportsPage />
                </RoleGuard>
              }
            />
            <Route
              path="/master/categories"
              element={
                <RoleGuard allow={['Admin', 'Factory Staff']}>
                  <CategoriesPage />
                </RoleGuard>
              }
            />
            <Route path="*" element={<HomeRedirect />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </RoleProvider>
  );
}

export default App;
