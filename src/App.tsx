import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { RoleProvider } from './components/RoleContext';
import { Dashboard } from './pages/Dashboard';
import { RawMaterialPage } from './pages/RawMaterialPage';
import { AddRawMaterialPage } from './pages/AddRawMaterialPage';
import { InventoryPage } from './pages/InventoryPage';
import { InventoryTraderPage } from './pages/InventoryTraderPage';
import { ReportsPage } from './pages/ReportsPage';
import { CategoriesPage } from './pages/MasterDataPages';

export function App() {
  return (
    <RoleProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<Navigate to="/raw-materials" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/raw-materials" element={<RawMaterialPage />} />
            <Route path="/raw-materials/new" element={<Navigate to="/raw-materials" replace />} />
            <Route path="/raw-materials/:id/edit" element={<AddRawMaterialPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/inventory-trader" element={<InventoryTraderPage />} />
            <Route path="/reports" element={<Navigate to="/reports/raw-material-stock" replace />} />
            <Route path="/reports/:reportType" element={<ReportsPage />} />
            <Route path="/master/categories" element={<CategoriesPage />} />
            <Route path="*" element={<Navigate to="/raw-materials" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </RoleProvider>
  );
}

export default App;
