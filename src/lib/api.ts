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
  getFactoryProductionReport: () =>
    request<import('../types').FactoryProductionLog[]>('/api/reports/factory-production'),

  // Factory Food Items (Inventory Production & Recipes)
  getFactoryItems: () => request<import('../types').FactoryFoodItem[]>('/api/factory-items'),
  createFactoryItem: (payload: any) =>
    request<import('../types').FactoryFoodItem>('/api/factory-items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateFactoryItem: (id: number, payload: any) =>
    request<import('../types').FactoryFoodItem>(`/api/factory-items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteFactoryItem: (id: number) =>
    request<{ deleted: boolean }>(`/api/factory-items/${id}`, { method: 'DELETE' }),
  produceFactoryItem: (
    id: number,
    payload: { quantity_produced: number; production_date?: string; notes?: string }
  ) =>
    request<import('../types').FactoryFoodItem>(`/api/factory-items/${id}/produce`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Inventory Trader & Franchise Purchases
  getTraderDashboard: () => request<any>('/api/trader/dashboard'),
  getTraderProducts: (params?: {
    type?: string;
    category?: string;
    search?: string;
    onlyAvailable?: boolean;
    sort?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.type) q.set('type', params.type);
    if (params?.category) q.set('category', params.category);
    if (params?.search) q.set('search', params.search);
    if (params?.onlyAvailable) q.set('onlyAvailable', 'true');
    if (params?.sort) q.set('sort', params.sort);
    return request<import('../types').TraderProduct[]>(`/api/trader/products?${q.toString()}`);
  },
  createTraderProduct: (payload: any) =>
    request<import('../types').TraderProduct>('/api/trader/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTraderProduct: (id: number, payload: any) =>
    request<import('../types').TraderProduct>(`/api/trader/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  addTraderProductStock: (id: number, payload: { quantity: number; notes?: string }) =>
    request<import('../types').TraderProduct>(`/api/trader/products/${id}/add-stock`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteTraderProduct: (id: number) =>
    request<{ deleted: boolean }>(`/api/trader/products/${id}`, { method: 'DELETE' }),

  getFranchises: () => request<import('../types').FranchiseOutlet[]>('/api/trader/franchises'),
  createFranchise: (payload: { name: string; city?: string; manager?: string }) =>
    request<import('../types').FranchiseOutlet>('/api/trader/franchises', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteFranchise: (id: number) =>
    request<{ deleted: boolean }>(`/api/trader/franchises/${id}`, { method: 'DELETE' }),

  getFranchisePurchases: (params?: {
    franchiseId?: number;
    productId?: number;
    category?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.franchiseId) q.set('franchiseId', String(params.franchiseId));
    if (params?.productId) q.set('productId', String(params.productId));
    if (params?.category) q.set('category', params.category);
    if (params?.startDate) q.set('startDate', params.startDate);
    if (params?.endDate) q.set('endDate', params.endDate);
    return request<import('../types').FranchisePurchase[]>(`/api/trader/purchases?${q.toString()}`);
  },
  checkoutFranchiseCart: (payload: {
    franchise_id: number;
    items: { trader_product_id: number; quantity: number; unit_price?: number }[];
    purchase_date?: string;
    created_by?: string;
    notes?: string;
  }) =>
    request<{ purchases: import('../types').FranchisePurchase[] }>('/api/trader/purchases/checkout', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createFranchisePurchase: (payload: {
    franchise_id: number;
    trader_product_id: number;
    quantity: number;
    unit_price?: number;
    purchase_date?: string;
    notes?: string;
  }) =>
    request<import('../types').FranchisePurchase>('/api/trader/purchases', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getTraderMovements: () => request<import('../types').ProductStockMovement[]>('/api/trader/movements'),
};
