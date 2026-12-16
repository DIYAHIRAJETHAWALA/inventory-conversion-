import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { RawMaterialPage } from './pages/RawMaterialPage';
import { AddRawMaterialPage } from './pages/AddRawMaterialPage';
import { InventoryPage } from './pages/InventoryPage';
import { CategoriesPage } from './pages/MasterDataPages';
import { RecipesPage } from './pages/RecipesPage';

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Navigate to="/raw-materials" replace />} />
          <Route path="/raw-materials" element={<RawMaterialPage />} />
          <Route path="/raw-materials/new" element={<Navigate to="/raw-materials" replace />} />
          <Route path="/raw-materials/:id/edit" element={<AddRawMaterialPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/recipes" element={<RecipesPage />} />
          <Route path="/master/categories" element={<CategoriesPage />} />
          <Route path="*" element={<Navigate to="/raw-materials" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
