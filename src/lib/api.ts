async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  uploadImage: async (file: File): Promise<string> => {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/upload', { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.url;
  },

  // Raw Materials
  getRawMaterials: (params?: { search?: string; categoryId?: number; status?: string }) => {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.categoryId) q.set('categoryId', String(params.categoryId));
    if (params?.status) q.set('status', params.status);
    return request<import('../types').RawMaterial[]>(`/api/raw-materials?${q.toString()}`);
  },
  getRawMaterialDetail: (id: number) =>
    request<{
      material: import('../types').RawMaterial;
      batches: import('../types').PurchaseBatch[];
      transactions: import('../types').StockTransaction[];
    }>(`/api/raw-materials/${id}`),
  createRawMaterial: (payload: any) =>
    request<import('../types').RawMaterial>('/api/raw-materials', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateRawMaterial: (id: number, payload: any) =>
    request<import('../types').RawMaterial>(`/api/raw-materials/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteRawMaterial: (id: number) =>
    request<{ deleted: boolean }>(`/api/raw-materials/${id}`, { method: 'DELETE' }),
  deleteAllRawMaterials: () =>
    request<{ deletedAll: boolean }>('/api/raw-materials', { method: 'DELETE' }),
  adjustStock: (id: number, payload: any) =>
    request<import('../types').RawMaterial>(`/api/raw-materials/${id}/adjust`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Recipes
  getRecipes: () => request<import('../types').Recipe[]>('/api/recipes'),
  createRecipe: (payload: any) =>
    request<import('../types').Recipe>('/api/recipes', { method: 'POST', body: JSON.stringify(payload) }),
  updateRecipe: (id: number, payload: any) =>
    request<import('../types').Recipe>(`/api/recipes/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteRecipe: (id: number) =>
    request<{ deleted: boolean }>(`/api/recipes/${id}`, { method: 'DELETE' }),
  calculateRecipeConsumption: (id: number, servings: number) =>
    request<any>(`/api/recipes/${id}/calculate`, {
      method: 'POST',
      body: JSON.stringify({ servings }),
    }),

  // Purchase Orders
  getPurchaseOrders: () => request<import('../types').PurchaseOrder[]>('/api/purchase-orders'),
  createPurchaseOrder: (payload: any) =>
    request<import('../types').PurchaseOrder>('/api/purchase-orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  receivePurchaseOrder: (id: number) =>
    request<import('../types').PurchaseOrder>(`/api/purchase-orders/${id}/receive`, { method: 'POST' }),
  cancelPurchaseOrder: (id: number) =>
    request<import('../types').PurchaseOrder>(`/api/purchase-orders/${id}/cancel`, { method: 'PATCH' }),
  deletePurchaseOrder: (id: number) =>
    request<{ deleted: boolean }>(`/api/purchase-orders/${id}`, { method: 'DELETE' }),

  // Suppliers
  getSuppliers: () => request<import('../types').Supplier[]>('/api/suppliers'),
  createSupplier: (payload: any) =>
    request<import('../types').Supplier>('/api/suppliers', { method: 'POST', body: JSON.stringify(payload) }),
  updateSupplier: (id: number, payload: any) =>
    request<import('../types').Supplier>(`/api/suppliers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSupplier: (id: number) =>
    request<{ deleted: boolean }>(`/api/suppliers/${id}`, { method: 'DELETE' }),

  // Master Data
  getCategories: () => request<import('../types').Category[]>('/api/master/categories'),
  createCategory: (payload: any) =>
    request<import('../types').Category>('/api/master/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (id: number, payload: any) =>
    request<import('../types').Category>(`/api/master/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteCategory: (id: number) =>
    request<{ deleted: boolean }>(`/api/master/categories/${id}`, { method: 'DELETE' }),

  getUnits: () => request<import('../types').UnitOfMeasure[]>('/api/master/units'),
  createUnit: (payload: any) =>
    request<import('../types').UnitOfMeasure>('/api/master/units', { method: 'POST', body: JSON.stringify(payload) }),
  deleteUnit: (id: number) =>
    request<{ deleted: boolean }>(`/api/master/units/${id}`, { method: 'DELETE' }),

  getProducts: () => request<import('../types').MenuProduct[]>('/api/master/products'),
  createProduct: (payload: any) =>
    request<import('../types').MenuProduct>('/api/master/products', { method: 'POST', body: JSON.stringify(payload) }),
  deleteProduct: (id: number) =>
    request<{ deleted: boolean }>(`/api/master/products/${id}`, { method: 'DELETE' }),

  getOutlets: () => request<import('../types').FranchiseOutlet[]>('/api/master/outlets'),

  // Reports & Dashboard
  getDashboard: () => request<any>('/api/reports/dashboard'),
  getTransactions: (params?: { type?: string; materialId?: number }) => {
    const q = new URLSearchParams();
    if (params?.type) q.set('type', params.type);
    if (params?.materialId) q.set('materialId', String(params.materialId));
    return request<import('../types').StockTransaction[]>(`/api/reports/transactions?${q.toString()}`);
  },
  getPurchaseReport: () => request<import('../types').PurchaseBatch[]>('/api/reports/purchase'),
  getStockReport: () => request<import('../types').RawMaterial[]>('/api/reports/stock'),
  getConsumptionReport: () => request<import('../types').StockTransaction[]>('/api/reports/consumption'),
  getLowStockReport: () => request<import('../types').RawMaterial[]>('/api/reports/low-stock'),
};
