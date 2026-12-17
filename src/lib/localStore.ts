import {
  ConsumptionUnit,
  DisplayFormatMode,
  StandardUnit,
  calculatePurchaseEquivalent,
  convertUnit,
  formatStockDisplay,
  getCostPerConsumptionUnit,
  getMaterialBaseUnit,
  roundPrecision,
  validateMaterialUnitConfig,
} from './unitEngine';
import type {
  Category,
  FactoryFoodItem,
  FactoryProductionLog,
  FranchiseOutlet,
  FranchisePurchase,
  MenuProduct,
  ProductStockMovement,
  PurchaseBatch,
  PurchaseOrder,
  RawMaterial,
  Recipe,
  StockTransaction,
  Supplier,
  TraderProduct,
  UnitOfMeasure,
} from '../types';

const STORAGE_KEY = 'restostock_erp_db_v1';

interface RawMaterialRecord {
  id: number;
  name: string;
  description: string;
  image_url: string;
  category_id: number | null;
  supplier_id: number | null;
  status: 'Active' | 'Inactive';
  purchase_unit_name: string;
  purchase_quantity_default: number;
  conversion_qty: number;
  conversion_unit: StandardUnit;
  consumption_unit: ConsumptionUnit;
  display_mode: DisplayFormatMode;
  display_unit: StandardUnit | null;
  display_pack_name: string | null;
  display_pack_qty: number | null;
  density_g_per_ml: number | null;
  current_stock_base: number;
  closing_stock?: number | null;
  min_stock_base: number;
  avg_purchase_price: number;
  currency: 'INR' | 'USD';
  active_hours: string;
  production_info: string;
  sales_unit: string;
  created_at: string;
  updated_at: string;
}

interface RecipeRecord {
  id: number;
  name: string;
  image_url: string;
  category: string;
  description: string;
  serving_size: number;
  status: 'Active' | 'Inactive';
  ingredients: { id: number; raw_material_id: number; quantity: number; unit: string }[];
  created_at: string;
}

interface PurchaseOrderRecord {
  id: number;
  po_number: string;
  supplier_id: number | null;
  status: 'Draft' | 'Ordered' | 'Received' | 'Cancelled';
  currency: 'INR' | 'USD';
  total_amount: number;
  expected_date: string;
  notes: string;
  created_at: string;
  received_at: string | null;
  items: {
    id: number;
    po_id: number;
    raw_material_id: number;
    purchase_qty: number;
    purchase_unit_name: string;
    conversion_qty: number;
    conversion_unit: string;
    unit_price: number;
    line_total: number;
    base_qty_equivalent: number;
  }[];
}

interface FactoryFoodRecord {
  id: number;
  name: string;
  category: string;
  image_url: string;
  unit: string;
  sales_unit?: string;
  sales_qty?: number;
  manufacturing_date?: string;
  expiry_date?: string;
  available_stock: number;
  cost_price: number;
  selling_price: number;
  currency: 'INR' | 'USD';
  notes: string;
  status: 'Active' | 'Inactive';
  ingredients: { id: number; food_item_id: number; raw_material_id: number; quantity: number; unit: string }[];
  created_at: string;
  updated_at: string;
}

interface LocalDb {
  nextId: Record<string, number>;
  categories: Category[];
  suppliers: Supplier[];
  units_of_measure: UnitOfMeasure[];
  raw_materials: RawMaterialRecord[];
  purchase_batches: PurchaseBatch[];
  stock_transactions: StockTransaction[];
  recipes: RecipeRecord[];
  purchase_orders: PurchaseOrderRecord[];
  menu_products: MenuProduct[];
  franchise_outlets: FranchiseOutlet[];
  factory_food_items: FactoryFoodRecord[];
  factory_production_logs: FactoryProductionLog[];
  trader_products: TraderProduct[];
  franchise_purchases: FranchisePurchase[];
  product_stock_movements: ProductStockMovement[];
}

function nowIso(): string {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

const DEFAULT_CATEGORIES: Category[] = [
  { id: 1, name: 'Sauces & Condiments', description: 'Mayonnaise, ketchup, dressings, and sauces', color: '#17213B' },
  { id: 2, name: 'Dairy & Fats', description: 'Milk, butter, cheese, cream, and oils', color: '#17213B' },
  { id: 3, name: 'Bakery & Flour', description: 'Flour, buns, yeast, and baking supplies', color: '#17213B' },
  { id: 4, name: 'Vegetables & Produce', description: 'Fresh vegetables, herbs, and fruits', color: '#17213B' },
  { id: 5, name: 'Spices & Seasonings', description: 'Salt, sugar, herbs, and spice mixes', color: '#17213B' },
  { id: 6, name: 'Dry Goods & Grains', description: 'Rice, pulses, pasta, and dry staples', color: '#17213B' },
  { id: 7, name: 'Beverages', description: 'Coffee, tea, syrups, and cold drinks', color: '#17213B' },
  { id: 8, name: 'Meat & Poultry', description: 'Chicken, patties, and protein items', color: '#17213B' },
  { id: 9, name: 'Packaging & Supplies', description: 'Boxes, bags, tissue, and disposables', color: '#17213B' },
];

function defaultDb(): LocalDb {
  return {
    nextId: {
      categories: 10,
      suppliers: 1,
      units_of_measure: 16,
      raw_materials: 1,
      purchase_batches: 1,
      stock_transactions: 1,
      recipes: 1,
      purchase_orders: 1,
      po_items: 1,
      menu_products: 1,
      franchise_outlets: 1,
      factory_food_items: 1,
      factory_food_ingredients: 1,
      factory_production_logs: 1,
      trader_products: 1,
      franchise_purchases: 1,
      product_stock_movements: 1,
    },
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    suppliers: [],
    units_of_measure: [
      { id: 1, name: 'Kilogram', symbol: 'KG', family: 'weight', is_standard: 1, description: 'Base weight unit' },
      { id: 2, name: 'Gram', symbol: 'G', family: 'weight', is_standard: 1, description: '0.001 KG' },
      { id: 3, name: 'Quintal', symbol: 'Quintal', family: 'weight', is_standard: 1, description: '100 KG' },
      { id: 4, name: 'Litre', symbol: 'L', family: 'volume', is_standard: 1, description: 'Base liquid volume unit' },
      { id: 5, name: 'Millilitre', symbol: 'ML', family: 'volume', is_standard: 1, description: '0.001 L' },
      { id: 6, name: 'Piece', symbol: 'Piece', family: 'count', is_standard: 1, description: 'Discrete item count' },
      { id: 7, name: 'Unit', symbol: 'Unit', family: 'count', is_standard: 1, description: 'Discrete unit count' },
      { id: 8, name: 'Goon', symbol: 'Goon', family: 'packaging', is_standard: 0, description: 'Custom bulk sack/goon (material-specific conversion)' },
      { id: 9, name: 'Bag', symbol: 'Bag', family: 'packaging', is_standard: 0, description: 'Packaging bag (material-specific conversion)' },
      { id: 10, name: 'Sack', symbol: 'Sack', family: 'packaging', is_standard: 0, description: 'Bulk sack (material-specific conversion)' },
      { id: 11, name: 'Box', symbol: 'Box', family: 'packaging', is_standard: 0, description: 'Box packaging' },
      { id: 12, name: 'Packet', symbol: 'Packet', family: 'packaging', is_standard: 0, description: 'Retail/kitchen packet' },
      { id: 13, name: 'Drum', symbol: 'Drum', family: 'packaging', is_standard: 0, description: 'Bulk liquid drum' },
      { id: 14, name: 'Bottle', symbol: 'Bottle', family: 'packaging', is_standard: 0, description: 'Bottle packaging' },
      { id: 15, name: 'Carton', symbol: 'Carton', family: 'packaging', is_standard: 0, description: 'Master carton' },
    ],
    raw_materials: [],
    purchase_batches: [],
    stock_transactions: [],
    recipes: [],
    purchase_orders: [],
    menu_products: [],
    franchise_outlets: [],
    factory_food_items: [],
    factory_production_logs: [],
    trader_products: [],
    franchise_purchases: [],
    product_stock_movements: [],
  };
}

function loadDb(): LocalDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = defaultDb();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as LocalDb;
    const merged = { ...defaultDb(), ...parsed };
    if (!merged.categories || merged.categories.length === 0) {
      merged.categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
      merged.nextId = { ...merged.nextId, categories: Math.max(merged.nextId?.categories || 1, 10) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch {
    return defaultDb();
  }
}

function saveDb(db: LocalDb): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function allocId(db: LocalDb, table: string): number {
  const id = db.nextId[table] || 1;
  db.nextId[table] = id + 1;
  return id;
}

function enrichRawMaterial(db: LocalDb, row: RawMaterialRecord): RawMaterial {
  const cat = row.category_id ? db.categories.find((c) => c.id === row.category_id) : undefined;
  const sup = row.supplier_id ? db.suppliers.find((s) => s.id === row.supplier_id) : undefined;

  const config = {
    purchaseUnitName: row.purchase_unit_name,
    conversionQty: row.conversion_qty,
    conversionUnit: row.conversion_unit,
    consumptionUnit: row.consumption_unit,
    displayMode: row.display_mode,
    displayUnit: row.display_unit,
    displayPackName: row.display_pack_name,
    displayPackQty: row.display_pack_qty,
    densityGPerMl: row.density_g_per_ml,
  };

  const baseUnit = getMaterialBaseUnit(row.conversion_unit);
  const display = formatStockDisplay(row.current_stock_base, config);
  const minDisplay = formatStockDisplay(row.min_stock_base, config);
  const availableConsumptionQty = convertUnit(row.current_stock_base, baseUnit, row.consumption_unit, row.density_g_per_ml);
  const minConsumptionQty = convertUnit(row.min_stock_base, baseUnit, row.consumption_unit, row.density_g_per_ml);
  const costPerConsumptionUnit = getCostPerConsumptionUnit(row.avg_purchase_price, config);
  const activeBatches = db.purchase_batches.filter((b) => b.raw_material_id === row.id && b.base_qty_remaining > 0);
  const isLowStock = row.current_stock_base <= row.min_stock_base;
  const stockValue = roundPrecision(display.packagesCount * row.avg_purchase_price, 2);

  return {
    ...row,
    category_name: cat?.name,
    category_color: cat?.color,
    supplier_name: sup?.name,
    base_unit: baseUnit,
    display_primary: display.primaryText,
    display_secondary: display.secondaryText,
    packages_count: display.packagesCount,
    whole_packages: display.wholePackages,
    remainder_in_conversion_unit: display.remainderInConversionUnit,
    min_stock_display: minDisplay.primaryText,
    available_consumption_qty: availableConsumptionQty,
    min_consumption_qty: minConsumptionQty,
    cost_per_consumption_unit: costPerConsumptionUnit,
    is_low_stock: isLowStock,
    batch_count: activeBatches.length,
    stock_value: stockValue,
  };
}

function syncRawMaterialToTrader(db: LocalDb, materialId: number): void {
  const row = db.raw_materials.find((m) => m.id === materialId);
  if (!row) return;
  const mat = enrichRawMaterial(db, row);
  const existing = db.trader_products.find((p) => p.raw_material_id === materialId);
  const now = nowIso();

  if (mat.current_stock_base <= 0) {
    if (existing) {
      existing.available_stock = 0;
      existing.updated_at = now;
    }
    return;
  }

  if (existing) {
    existing.name = mat.name;
    existing.category = mat.category_name || 'Raw Material';
    existing.image_url = mat.image_url || '';
    existing.purchase_unit = mat.purchase_unit_name || '';
    existing.sales_unit = mat.consumption_unit;
    existing.purchase_price = mat.cost_per_consumption_unit || 0;
    existing.selling_price = existing.selling_price > 0 ? existing.selling_price : mat.cost_per_consumption_unit || 0;
    existing.available_stock = mat.available_consumption_qty;
    existing.supplier_name = mat.supplier_name || '';
    existing.description = mat.description || '';
    existing.status = mat.status;
    existing.updated_at = now;
  } else {
    db.trader_products.push({
      id: allocId(db, 'trader_products'),
      item_type: 'RAW_MATERIAL',
      factory_food_item_id: null,
      raw_material_id: materialId,
      name: mat.name,
      category: mat.category_name || 'Raw Material',
      image_url: mat.image_url || '',
      purchase_unit: mat.purchase_unit_name || '',
      sales_unit: mat.consumption_unit,
      purchase_price: mat.cost_per_consumption_unit || 0,
      selling_price: mat.cost_per_consumption_unit || 0,
      currency: mat.currency,
      opening_stock: mat.available_consumption_qty,
      available_stock: mat.available_consumption_qty,
      supplier_name: mat.supplier_name || '',
      description: mat.description || '',
      status: mat.status,
      created_at: now,
      updated_at: now,
    });
  }
}

function enrichFactoryItem(db: LocalDb, item: FactoryFoodRecord): FactoryFoodItem {
  const ingredients = item.ingredients.map((ing) => {
    const row = db.raw_materials.find((m) => m.id === ing.raw_material_id);
    const mat = row ? enrichRawMaterial(db, row) : undefined;
    let availableInIngUnit = 0;
    let costPerUnit = 0;
    let totalIngCost = 0;
    if (mat) {
      try {
        availableInIngUnit = convertUnit(mat.current_stock_base, mat.base_unit, ing.unit, mat.density_g_per_ml);
      } catch {
        availableInIngUnit = mat.available_consumption_qty;
      }
      try {
        const oneUnitInMatCons = convertUnit(1, ing.unit, mat.consumption_unit, mat.density_g_per_ml);
        costPerUnit = roundPrecision(oneUnitInMatCons * mat.cost_per_consumption_unit, 4);
        totalIngCost = roundPrecision(ing.quantity * costPerUnit, 2);
      } catch {
        costPerUnit = 0;
        totalIngCost = 0;
      }
    }
    return {
      ...ing,
      unit: ing.unit as ConsumptionUnit,
      raw_material_name: mat?.name || '',
      current_stock_base: mat?.current_stock_base || 0,
      conversion_unit: mat?.conversion_unit || 'KG',
      consumption_unit: mat?.consumption_unit || 'G',
      available_in_unit: availableInIngUnit,
      cost_per_unit: costPerUnit,
      estimated_cost: totalIngCost,
      raw_material_display: mat?.display_primary || '',
    };
  });

  const totalRecipeCost = roundPrecision(
    ingredients.reduce((sum, i) => sum + (i.estimated_cost || 0), 0),
    2
  );
  const logs = db.factory_production_logs
    .filter((l) => l.food_item_id === item.id)
    .sort((a, b) => b.id - a.id)
    .slice(0, 20);

  return {
    ...item,
    total_recipe_cost: totalRecipeCost,
    ingredients,
    production_logs: logs,
  };
}

function resolveOrCreateFactoryMaterial(db: LocalDb, ing: any): number {
  const rate = ing.rate !== undefined && ing.rate !== '' ? Number(ing.rate) : null;
  const rateUnit = (String(ing.rate_unit || ing.unit || 'KG') as StandardUnit) || 'KG';

  const applyRateToRow = (row: RawMaterialRecord) => {
    if (rate !== null && Number.isFinite(rate) && rate >= 0) {
      try {
        const convUnitsPerRateUnit = convertUnit(1, row.conversion_unit, rateUnit, row.density_g_per_ml);
        row.avg_purchase_price = roundPrecision(rate * row.conversion_qty * convUnitsPerRateUnit, 4);
        row.updated_at = nowIso();
      } catch {
        // incompatible unit family; keep existing price
      }
    }
  };

  if (ing.raw_material_id) {
    const id = Number(ing.raw_material_id);
    const row = db.raw_materials.find((m) => m.id === id);
    if (row && rate !== null && rate > 0) applyRateToRow(row);
    return id;
  }
  const customName = String(ing.custom_name || '').trim();
  if (!customName) {
    throw new Error('Each ingredient must have a raw material or custom ingredient name.');
  }
  const existing = db.raw_materials.find((m) => m.name.toLowerCase() === customName.toLowerCase());
  if (existing) {
    if (rate !== null && rate > 0) applyRateToRow(existing);
    return existing.id;
  }

  const unit = (String(ing.unit || 'G') as StandardUnit) || 'G';
  const baseUnitForRate = rate !== null && rate > 0 ? rateUnit : unit;
  const now = nowIso();
  const id = allocId(db, 'raw_materials');
  db.raw_materials.push({
    id,
    name: customName,
    description: 'Added from factory recipe',
    image_url: '',
    category_id: null,
    supplier_id: null,
    status: 'Active',
    purchase_unit_name: baseUnitForRate,
    purchase_quantity_default: 1,
    conversion_qty: 1,
    conversion_unit: baseUnitForRate,
    consumption_unit: unit as ConsumptionUnit,
    display_mode: 'BASE_ONLY',
    display_unit: null,
    display_pack_name: null,
    display_pack_qty: null,
    density_g_per_ml: null,
    current_stock_base: 0,
    min_stock_base: 0,
    avg_purchase_price: rate !== null && Number.isFinite(rate) ? rate : 0,
    currency: 'INR',
    active_hours: '',
    production_info: '',
    sales_unit: unit,
    created_at: now,
    updated_at: now,
  });
  return id;
}

export const localStore = {
  uploadImage: (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    }),

  // --- Raw Materials ---
  getRawMaterials: async (params?: { search?: string; categoryId?: number; status?: string }) => {
    const db = loadDb();
    let list = db.raw_materials.slice().sort((a, b) => b.id - a.id).map((m) => enrichRawMaterial(db, m));
    if (params?.search) {
      const q = params.search.toLowerCase();
      list = list.filter((m) => m.name.toLowerCase().includes(q) || (m.description || '').toLowerCase().includes(q));
    }
    if (params?.categoryId) {
      list = list.filter((m) => m.category_id === params.categoryId);
    }
    if (params?.status && params.status !== 'All') {
      list = list.filter((m) => m.status === params.status);
    }
    return list;
  },

  getRawMaterialDetail: async (id: number) => {
    const db = loadDb();
    const row = db.raw_materials.find((m) => m.id === id);
    if (!row) throw new Error('Raw material not found');
    return {
      material: enrichRawMaterial(db, row),
      batches: db.purchase_batches.filter((b) => b.raw_material_id === id).sort((a, b) => b.id - a.id),
      transactions: db.stock_transactions.filter((t) => t.raw_material_id === id).sort((a, b) => b.id - a.id).slice(0, 50),
    };
  },

  createRawMaterial: async (b: any) => {
    const db = loadDb();
    if (!b.name || !String(b.name).trim()) throw new Error('Raw Material Name is required.');
    const config = {
      purchaseUnitName: String(b.purchase_unit_name || '').trim(),
      conversionQty: Number(b.conversion_qty),
      conversionUnit: b.conversion_unit as StandardUnit,
      consumptionUnit: b.consumption_unit as ConsumptionUnit,
      displayMode: (b.display_mode || 'PACK_AND_TOTAL') as DisplayFormatMode,
      displayUnit: (b.display_unit || null) as StandardUnit | null,
      displayPackName: b.display_pack_name ? String(b.display_pack_name).trim() : null,
      displayPackQty: b.display_pack_qty ? Number(b.display_pack_qty) : null,
      densityGPerMl: b.density_g_per_ml ? Number(b.density_g_per_ml) : null,
    };
    validateMaterialUnitConfig(config);

    const purchaseQty = Number(b.purchase_quantity || 0);
    if (!Number.isFinite(purchaseQty) || purchaseQty < 0) {
      throw new Error('Purchase Quantity must be 0 or greater.');
    }

    const eq = calculatePurchaseEquivalent(purchaseQty, config);
    const baseUnit = getMaterialBaseUnit(config.conversionUnit);
    const currentStockBase =
      b.stock_quantity !== undefined && b.stock_quantity !== '' && Number(b.stock_quantity) >= 0
        ? convertUnit(Number(b.stock_quantity), config.conversionUnit, baseUnit, config.densityGPerMl)
        : eq.baseUnitQty;

    const minStockInput = Number(b.min_stock_level || 0);
    const minStockUnit = b.min_stock_unit || config.conversionUnit;
    let minStockBase = 0;
    if (minStockInput > 0) {
      minStockBase =
        minStockUnit === config.purchaseUnitName
          ? calculatePurchaseEquivalent(minStockInput, config).baseUnitQty
          : convertUnit(minStockInput, minStockUnit, baseUnit, config.densityGPerMl);
    }

    const avgPrice = Number(b.avg_purchase_price ?? b.purchase_price ?? 0);
    const purchasePrice = Number(b.purchase_price ?? avgPrice ?? 0);
    const currency: 'INR' | 'USD' = b.currency === 'USD' ? 'USD' : 'INR';
    const now = nowIso();
    const id = allocId(db, 'raw_materials');

    const record: RawMaterialRecord = {
      id,
      name: String(b.name).trim(),
      description: String(b.description || ''),
      image_url: String(b.image_url || ''),
      category_id: b.category_id ? Number(b.category_id) : null,
      supplier_id: b.supplier_id ? Number(b.supplier_id) : null,
      status: b.status === 'Inactive' ? 'Inactive' : 'Active',
      purchase_unit_name: config.purchaseUnitName,
      purchase_quantity_default: purchaseQty,
      conversion_qty: config.conversionQty,
      conversion_unit: config.conversionUnit,
      consumption_unit: config.consumptionUnit,
      display_mode: config.displayMode,
      display_unit: config.displayUnit,
      display_pack_name: config.displayPackName,
      display_pack_qty: config.displayPackQty,
      density_g_per_ml: config.densityGPerMl,
      current_stock_base: currentStockBase,
      closing_stock: b.closing_stock !== undefined && b.closing_stock !== '' ? Number(b.closing_stock) : null,
      min_stock_base: minStockBase,
      avg_purchase_price: avgPrice,
      currency,
      active_hours: String(b.active_hours || ''),
      production_info: String(b.production_info || b.production || ''),
      sales_unit: String(b.sales_unit || config.consumptionUnit || ''),
      created_at: now,
      updated_at: now,
    };

    db.raw_materials.push(record);

    if (currentStockBase > 0) {
      const batchId = allocId(db, 'purchase_batches');
      const totalCost = roundPrecision(purchaseQty * purchasePrice, 2);
      const sup = record.supplier_id ? db.suppliers.find((s) => s.id === record.supplier_id) : undefined;
      db.purchase_batches.push({
        id: batchId,
        raw_material_id: id,
        raw_material_name: record.name,
        conversion_unit: record.conversion_unit,
        supplier_id: record.supplier_id,
        supplier_name: sup?.name,
        po_id: null,
        batch_code: `BATCH-${String(id).padStart(3, '0')}-01`,
        purchase_qty: purchaseQty,
        purchase_unit_name: config.purchaseUnitName,
        base_qty_received: currentStockBase,
        base_qty_remaining: currentStockBase,
        unit_price: purchasePrice,
        total_cost: totalCost,
        currency,
        received_at: now,
        expiry_date: '',
        notes: 'Initial opening stock',
      });

      db.stock_transactions.push({
        id: allocId(db, 'stock_transactions'),
        raw_material_id: id,
        raw_material_name: record.name,
        conversion_unit: record.conversion_unit,
        purchase_unit_name: record.purchase_unit_name,
        batch_id: batchId,
        tx_type: 'INITIAL',
        input_qty: purchaseQty,
        input_unit: config.purchaseUnitName,
        base_qty_delta: currentStockBase,
        balance_after_base: currentStockBase,
        unit_cost: purchasePrice,
        total_cost: totalCost,
        currency,
        reference: 'Opening Stock',
        notes: `Added ${purchaseQty} ${config.purchaseUnitName} (${eq.conversionUnitQty} ${config.conversionUnit})`,
        created_by: 'System',
        created_at: now,
      });
    }

    syncRawMaterialToTrader(db, id);
    saveDb(db);
    return enrichRawMaterial(db, record);
  },

  updateRawMaterial: async (id: number, b: any) => {
    const db = loadDb();
    const idx = db.raw_materials.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error('Raw material not found');
    const existing = db.raw_materials[idx];

    const config = {
      purchaseUnitName: String(b.purchase_unit_name ?? existing.purchase_unit_name).trim(),
      conversionQty: Number(b.conversion_qty ?? existing.conversion_qty),
      conversionUnit: (b.conversion_unit ?? existing.conversion_unit) as StandardUnit,
      consumptionUnit: (b.consumption_unit ?? existing.consumption_unit) as ConsumptionUnit,
      displayMode: (b.display_mode ?? existing.display_mode) as DisplayFormatMode,
      displayUnit: (b.display_unit !== undefined ? b.display_unit : existing.display_unit) as StandardUnit | null,
      displayPackName: b.display_pack_name !== undefined ? (b.display_pack_name ? String(b.display_pack_name).trim() : null) : existing.display_pack_name,
      displayPackQty: b.display_pack_qty !== undefined ? (b.display_pack_qty ? Number(b.display_pack_qty) : null) : existing.display_pack_qty,
      densityGPerMl: b.density_g_per_ml !== undefined ? (b.density_g_per_ml ? Number(b.density_g_per_ml) : null) : existing.density_g_per_ml,
    };
    validateMaterialUnitConfig(config);

    let minStockBase = existing.min_stock_base;
    if (b.min_stock_level !== undefined) {
      const minInput = Number(b.min_stock_level || 0);
      const minUnit = b.min_stock_unit || config.conversionUnit;
      const baseUnit = getMaterialBaseUnit(config.conversionUnit);
      minStockBase =
        minInput > 0
          ? minUnit === config.purchaseUnitName
            ? calculatePurchaseEquivalent(minInput, config).baseUnitQty
            : convertUnit(minInput, minUnit, baseUnit, config.densityGPerMl)
          : 0;
    }

    const updated: RawMaterialRecord = {
      ...existing,
      name: String(b.name ?? existing.name).trim(),
      description: String(b.description ?? existing.description),
      image_url: String(b.image_url ?? existing.image_url),
      category_id: b.category_id !== undefined ? (b.category_id ? Number(b.category_id) : null) : existing.category_id,
      supplier_id: b.supplier_id !== undefined ? (b.supplier_id ? Number(b.supplier_id) : null) : existing.supplier_id,
      status: (b.status ?? existing.status) === 'Inactive' ? 'Inactive' : 'Active',
      purchase_unit_name: config.purchaseUnitName,
      conversion_qty: config.conversionQty,
      conversion_unit: config.conversionUnit,
      consumption_unit: config.consumptionUnit,
      display_mode: config.displayMode,
      display_unit: config.displayUnit,
      display_pack_name: config.displayPackName,
      display_pack_qty: config.displayPackQty,
      density_g_per_ml: config.densityGPerMl,
      min_stock_base: minStockBase,
      avg_purchase_price: Number(b.avg_purchase_price ?? existing.avg_purchase_price),
      currency: (b.currency ?? existing.currency) === 'USD' ? 'USD' : 'INR',
      active_hours: String(b.active_hours ?? existing.active_hours),
      updated_at: nowIso(),
    };

    db.raw_materials[idx] = updated;
    syncRawMaterialToTrader(db, id);
    saveDb(db);
    return enrichRawMaterial(db, updated);
  },

  deleteRawMaterial: async (id: number) => {
    const db = loadDb();
    const before = db.raw_materials.length;
    db.raw_materials = db.raw_materials.filter((m) => m.id !== id);
    if (db.raw_materials.length === before) throw new Error('Raw material not found');
    db.trader_products = db.trader_products.filter((p) => p.raw_material_id !== id);
    db.purchase_batches = db.purchase_batches.filter((b) => b.raw_material_id !== id);
    db.stock_transactions = db.stock_transactions.filter((t) => t.raw_material_id !== id);
    saveDb(db);
    return { deleted: true };
  },

  deleteAllRawMaterials: async () => {
    const db = loadDb();
    db.trader_products = db.trader_products.filter((p) => p.raw_material_id == null);
    db.raw_materials = [];
    db.purchase_batches = [];
    db.stock_transactions = [];
    saveDb(db);
    return { deletedAll: true };
  },

  adjustStock: async (id: number, body: any) => {
    const db = loadDb();
    const mat = db.raw_materials.find((m) => m.id === id);
    if (!mat) throw new Error('Raw material not found');

    const { tx_type, quantity, unit, unit_price, reference, notes, expiry_date } = body;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Quantity must be greater than 0.');

    const baseUnit = getMaterialBaseUnit(mat.conversion_unit);
    const config = {
      purchaseUnitName: mat.purchase_unit_name,
      conversionQty: mat.conversion_qty,
      conversionUnit: mat.conversion_unit,
      consumptionUnit: mat.consumption_unit,
      displayMode: mat.display_mode,
      densityGPerMl: mat.density_g_per_ml,
    };

    const deltaAbsBase =
      unit === mat.purchase_unit_name
        ? calculatePurchaseEquivalent(qty, config).baseUnitQty
        : convertUnit(qty, unit, baseUnit, mat.density_g_per_ml);

    const isOut = tx_type === 'ADJUSTMENT_OUT' || tx_type === 'CONSUMPTION' || tx_type === 'WASTAGE';
    const baseDelta = isOut ? -deltaAbsBase : deltaAbsBase;
    const newBalance = roundPrecision(mat.current_stock_base + baseDelta, 6);
    if (newBalance < 0) throw new Error('Insufficient stock for this deduction.');

    const price = Number(unit_price ?? mat.avg_purchase_price);
    const totalCost = roundPrecision(qty * price, 2);
    const now = nowIso();
    let batchId: number | null = null;

    if (!isOut) {
      batchId = allocId(db, 'purchase_batches');
      const sup = mat.supplier_id ? db.suppliers.find((s) => s.id === mat.supplier_id) : undefined;
      db.purchase_batches.push({
        id: batchId,
        raw_material_id: id,
        raw_material_name: mat.name,
        conversion_unit: mat.conversion_unit,
        supplier_id: mat.supplier_id,
        supplier_name: sup?.name,
        po_id: null,
        batch_code: `BATCH-${String(id).padStart(3, '0')}-${String(Date.now()).slice(-3)}`,
        purchase_qty: qty,
        purchase_unit_name: unit,
        base_qty_received: deltaAbsBase,
        base_qty_remaining: deltaAbsBase,
        unit_price: price,
        total_cost: totalCost,
        currency: mat.currency,
        received_at: now,
        expiry_date: String(expiry_date || ''),
        notes: String(notes || ''),
      });
    }

    mat.current_stock_base = newBalance;
    mat.updated_at = now;

    db.stock_transactions.push({
      id: allocId(db, 'stock_transactions'),
      raw_material_id: id,
      raw_material_name: mat.name,
      conversion_unit: mat.conversion_unit,
      purchase_unit_name: mat.purchase_unit_name,
      batch_id: batchId,
      tx_type,
      input_qty: qty,
      input_unit: unit,
      base_qty_delta: baseDelta,
      balance_after_base: newBalance,
      unit_cost: price,
      total_cost: totalCost,
      currency: mat.currency,
      reference: String(reference || tx_type),
      notes: String(notes || ''),
      created_by: 'User',
      created_at: now,
    });

    syncRawMaterialToTrader(db, id);
    saveDb(db);
    return enrichRawMaterial(db, mat);
  },

  // --- Recipes ---
  getRecipes: async (): Promise<Recipe[]> => {
    const db = loadDb();
    return db.recipes
      .slice()
      .sort((a, b) => b.id - a.id)
      .map((r) => {
        let totalCost = 0;
        const ingredients = r.ingredients.map((ing) => {
          const row = db.raw_materials.find((m) => m.id === ing.raw_material_id);
          const mat = row ? enrichRawMaterial(db, row) : undefined;
          let cost = 0;
          if (mat) {
            try {
              const qInCons = convertUnit(ing.quantity, ing.unit, mat.consumption_unit, mat.density_g_per_ml);
              cost = roundPrecision(qInCons * mat.cost_per_consumption_unit, 2);
            } catch {
              cost = 0;
            }
          }
          totalCost = roundPrecision(totalCost + cost, 2);
          return {
            ...ing,
            recipe_id: r.id,
            raw_material_name: mat?.name || '',
            consumption_unit: (mat?.consumption_unit || ing.unit) as ConsumptionUnit,
            unit_cost: mat?.cost_per_consumption_unit || 0,
            cost,
            currency: mat?.currency || 'INR',
          };
        });
        return {
          ...r,
          serving_unit: 'Serving',
          ingredients,
          total_cost: totalCost,
          cost_per_serving: r.serving_size > 0 ? roundPrecision(totalCost / r.serving_size, 2) : totalCost,
        };
      });
  },

  createRecipe: async (b: any) => {
    const db = loadDb();
    if (!b.name || !String(b.name).trim()) throw new Error('Recipe name is required.');
    const id = allocId(db, 'recipes');
    db.recipes.push({
      id,
      name: String(b.name).trim(),
      image_url: String(b.image_url || ''),
      category: String(b.category || 'Menu Item'),
      description: String(b.description || ''),
      serving_size: Number(b.serving_size || 1),
      status: b.status === 'Inactive' ? 'Inactive' : 'Active',
      ingredients: (b.ingredients || []).map((ing: any) => ({
        id: allocId(db, 'recipes'),
        raw_material_id: Number(ing.raw_material_id),
        quantity: Number(ing.quantity),
        unit: String(ing.unit),
      })),
      created_at: nowIso(),
    });
    saveDb(db);
    return (await localStore.getRecipes()).find((r) => r.id === id)!;
  },

  updateRecipe: async (id: number, b: any) => {
    const db = loadDb();
    const idx = db.recipes.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error('Recipe not found');
    const existing = db.recipes[idx];
    db.recipes[idx] = {
      ...existing,
      name: String(b.name ?? existing.name).trim(),
      image_url: String(b.image_url ?? existing.image_url),
      category: String(b.category ?? existing.category),
      description: String(b.description ?? existing.description),
      serving_size: Number(b.serving_size ?? existing.serving_size),
      status: (b.status ?? existing.status) === 'Inactive' ? 'Inactive' : 'Active',
      ingredients: Array.isArray(b.ingredients)
        ? b.ingredients.map((ing: any) => ({
            id: allocId(db, 'recipes'),
            raw_material_id: Number(ing.raw_material_id),
            quantity: Number(ing.quantity),
            unit: String(ing.unit),
          }))
        : existing.ingredients,
    };
    saveDb(db);
    return (await localStore.getRecipes()).find((r) => r.id === id)!;
  },

  deleteRecipe: async (id: number) => {
    const db = loadDb();
    db.recipes = db.recipes.filter((r) => r.id !== id);
    saveDb(db);
    return { deleted: true };
  },

  calculateRecipeConsumption: async (id: number, servings: number) => {
    const recipe = (await localStore.getRecipes()).find((r) => r.id === id);
    if (!recipe) throw new Error('Recipe not found');
    const mult = Number(servings || 1) / (recipe.serving_size || 1);
    return {
      recipe_id: recipe.id,
      servings,
      requirements: recipe.ingredients.map((ing) => ({
        raw_material_id: ing.raw_material_id,
        raw_material_name: ing.raw_material_name,
        required_qty: roundPrecision(ing.quantity * mult, 4),
        unit: ing.consumption_unit,
        estimated_cost: roundPrecision((ing.cost || 0) * mult, 2),
      })),
    };
  },

  // --- Purchase Orders ---
  getPurchaseOrders: async (): Promise<PurchaseOrder[]> => {
    const db = loadDb();
    return db.purchase_orders
      .slice()
      .sort((a, b) => b.id - a.id)
      .map((po) => {
        const sup = po.supplier_id ? db.suppliers.find((s) => s.id === po.supplier_id) : undefined;
        return {
          ...po,
          supplier_name: sup?.name || 'Direct / Unassigned',
          items: po.items.map((it) => {
            const mat = db.raw_materials.find((m) => m.id === it.raw_material_id);
            return { ...it, raw_material_name: mat?.name || '', consumption_unit: mat?.consumption_unit || '' };
          }),
        };
      });
  },

  createPurchaseOrder: async (b: any) => {
    const db = loadDb();
    const { supplier_id, currency, expected_date, notes, items, status } = b;
    if (!Array.isArray(items) || items.length === 0) throw new Error('Purchase order must contain at least one item.');
    const poNumber = `PO-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    let totalAmount = 0;
    const poId = allocId(db, 'purchase_orders');

    const preparedItems = items.map((item: any) => {
      const mat = db.raw_materials.find((m) => m.id === Number(item.raw_material_id));
      if (!mat) throw new Error(`Raw material #${item.raw_material_id} not found`);
      const purchaseQty = Number(item.purchase_qty);
      const unitPrice = Number(item.unit_price ?? mat.avg_purchase_price);
      const lineTotal = roundPrecision(purchaseQty * unitPrice, 2);
      totalAmount = roundPrecision(totalAmount + lineTotal, 2);
      const eq = calculatePurchaseEquivalent(purchaseQty, {
        purchaseUnitName: mat.purchase_unit_name,
        conversionQty: mat.conversion_qty,
        conversionUnit: mat.conversion_unit,
        consumptionUnit: mat.consumption_unit,
        displayMode: mat.display_mode,
        densityGPerMl: mat.density_g_per_ml,
      });
      return {
        id: allocId(db, 'po_items'),
        po_id: poId,
        raw_material_id: mat.id,
        purchase_qty: purchaseQty,
        purchase_unit_name: mat.purchase_unit_name,
        conversion_qty: mat.conversion_qty,
        conversion_unit: mat.conversion_unit,
        unit_price: unitPrice,
        line_total: lineTotal,
        base_qty_equivalent: eq.baseUnitQty,
      };
    });

    db.purchase_orders.push({
      id: poId,
      po_number: poNumber,
      supplier_id: supplier_id ? Number(supplier_id) : null,
      status: status === 'Draft' ? 'Draft' : 'Ordered',
      currency: currency === 'USD' ? 'USD' : 'INR',
      total_amount: totalAmount,
      expected_date: String(expected_date || ''),
      notes: String(notes || ''),
      created_at: nowIso(),
      received_at: null,
      items: preparedItems,
    });
    saveDb(db);
    return (await localStore.getPurchaseOrders()).find((p) => p.id === poId)!;
  },

  receivePurchaseOrder: async (id: number) => {
    const db = loadDb();
    const po = db.purchase_orders.find((p) => p.id === id);
    if (!po) throw new Error('Purchase order not found');
    if (po.status === 'Received') throw new Error('Purchase order already received');
    const now = nowIso();
    for (const item of po.items) {
      const mat = db.raw_materials.find((m) => m.id === item.raw_material_id);
      if (!mat) continue;
      const newStock = roundPrecision(mat.current_stock_base + item.base_qty_equivalent, 6);
      mat.current_stock_base = newStock;
      mat.updated_at = now;

      const batchId = allocId(db, 'purchase_batches');
      const sup = po.supplier_id ? db.suppliers.find((s) => s.id === po.supplier_id) : undefined;
      db.purchase_batches.push({
        id: batchId,
        raw_material_id: mat.id,
        raw_material_name: mat.name,
        conversion_unit: mat.conversion_unit,
        supplier_id: po.supplier_id,
        supplier_name: sup?.name,
        po_id: po.id,
        batch_code: `${po.po_number}-${mat.id}`,
        purchase_qty: item.purchase_qty,
        purchase_unit_name: item.purchase_unit_name,
        base_qty_received: item.base_qty_equivalent,
        base_qty_remaining: item.base_qty_equivalent,
        unit_price: item.unit_price,
        total_cost: item.line_total,
        currency: po.currency,
        received_at: now,
        expiry_date: '',
        notes: `Received from ${po.po_number}`,
      });

      db.stock_transactions.push({
        id: allocId(db, 'stock_transactions'),
        raw_material_id: mat.id,
        raw_material_name: mat.name,
        conversion_unit: mat.conversion_unit,
        purchase_unit_name: mat.purchase_unit_name,
        batch_id: batchId,
        tx_type: 'PURCHASE',
        input_qty: item.purchase_qty,
        input_unit: item.purchase_unit_name,
        base_qty_delta: item.base_qty_equivalent,
        balance_after_base: newStock,
        unit_cost: item.unit_price,
        total_cost: item.line_total,
        currency: po.currency,
        reference: po.po_number,
        notes: `PO ${po.po_number} received`,
        created_by: 'User',
        created_at: now,
      });
      syncRawMaterialToTrader(db, mat.id);
    }
    po.status = 'Received';
    po.received_at = now;
    saveDb(db);
    return (await localStore.getPurchaseOrders()).find((p) => p.id === id)!;
  },

  cancelPurchaseOrder: async (id: number) => {
    const db = loadDb();
    const po = db.purchase_orders.find((p) => p.id === id);
    if (!po) throw new Error('Purchase order not found');
    po.status = 'Cancelled';
    saveDb(db);
    return (await localStore.getPurchaseOrders()).find((p) => p.id === id)!;
  },

  deletePurchaseOrder: async (id: number) => {
    const db = loadDb();
    db.purchase_orders = db.purchase_orders.filter((p) => p.id !== id);
    saveDb(db);
    return { deleted: true };
  },

  // --- Suppliers ---
  getSuppliers: async () => loadDb().suppliers.slice().sort((a, b) => b.id - a.id),
  createSupplier: async (b: any) => {
    const db = loadDb();
    const sup: Supplier = {
      id: allocId(db, 'suppliers'),
      name: String(b.name || '').trim(),
      contact_person: String(b.contact_person || ''),
      phone: String(b.phone || ''),
      email: String(b.email || ''),
      address: String(b.address || ''),
      gst_number: String(b.gst_number || ''),
      status: b.status === 'Inactive' ? 'Inactive' : 'Active',
    };
    db.suppliers.push(sup);
    saveDb(db);
    return sup;
  },
  updateSupplier: async (id: number, b: any) => {
    const db = loadDb();
    const idx = db.suppliers.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Supplier not found');
    db.suppliers[idx] = { ...db.suppliers[idx], ...b, id };
    saveDb(db);
    return db.suppliers[idx];
  },
  deleteSupplier: async (id: number) => {
    const db = loadDb();
    db.suppliers = db.suppliers.filter((s) => s.id !== id);
    saveDb(db);
    return { deleted: true };
  },

  // --- Master Data ---
  getCategories: async () => {
    const db = loadDb();
    return db.categories.map((c) => ({
      ...c,
      material_count: db.raw_materials.filter((m) => m.category_id === c.id).length,
    }));
  },
  createCategory: async (b: any) => {
    const db = loadDb();
    const cat: Category = {
      id: allocId(db, 'categories'),
      name: String(b.name || '').trim(),
      description: String(b.description || ''),
      color: String(b.color || '#17213B'),
    };
    db.categories.push(cat);
    saveDb(db);
    return cat;
  },
  updateCategory: async (id: number, b: any) => {
    const db = loadDb();
    const idx = db.categories.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Category not found');
    db.categories[idx] = { ...db.categories[idx], ...b, id };
    saveDb(db);
    return db.categories[idx];
  },
  deleteCategory: async (id: number) => {
    const db = loadDb();
    db.categories = db.categories.filter((c) => c.id !== id);
    saveDb(db);
    return { deleted: true };
  },

  getUnits: async () => loadDb().units_of_measure,
  createUnit: async (b: any) => {
    const db = loadDb();
    const u: UnitOfMeasure = {
      id: allocId(db, 'units_of_measure'),
      name: String(b.name || '').trim(),
      symbol: String(b.symbol || b.name || '').trim(),
      family: b.family || 'packaging',
      is_standard: 0,
      description: String(b.description || ''),
    };
    db.units_of_measure.push(u);
    saveDb(db);
    return u;
  },
  deleteUnit: async (id: number) => {
    const db = loadDb();
    db.units_of_measure = db.units_of_measure.filter((u) => u.id !== id);
    saveDb(db);
    return { deleted: true };
  },

  getProducts: async () => loadDb().menu_products,
  createProduct: async (b: any) => {
    const db = loadDb();
    const id = allocId(db, 'menu_products');
    const p: MenuProduct = {
      id,
      name: String(b.name || '').trim(),
      sku: String(b.sku || `SKU-${id}`),
      category: String(b.category || ''),
      selling_price: Number(b.selling_price || 0),
      currency: b.currency === 'USD' ? 'USD' : 'INR',
      recipe_id: b.recipe_id ? Number(b.recipe_id) : null,
      status: b.status === 'Inactive' ? 'Inactive' : 'Active',
    };
    db.menu_products.push(p);
    saveDb(db);
    return p;
  },
  deleteProduct: async (id: number) => {
    const db = loadDb();
    db.menu_products = db.menu_products.filter((p) => p.id !== id);
    saveDb(db);
    return { deleted: true };
  },

  getOutlets: async () => loadDb().franchise_outlets.slice().sort((a, b) => b.id - a.id),
  createOutlet: async (b: any) => {
    const db = loadDb();
    if (!b.name || !String(b.name).trim()) throw new Error('Outlet name is required.');
    const outlet: FranchiseOutlet = {
      id: allocId(db, 'franchise_outlets'),
      name: String(b.name).trim(),
      city: String(b.city || ''),
      manager: String(b.manager || ''),
      status: b.status === 'Inactive' ? 'Inactive' : 'Active',
      daily_orders: Number(b.daily_orders || 0),
      stock_health: Number(b.stock_health || 100),
    };
    db.franchise_outlets.push(outlet);
    saveDb(db);
    return outlet;
  },

  // --- Reports & Dashboard ---
  getDashboard: async () => {
    const db = loadDb();
    const materials = db.raw_materials.map((m) => enrichRawMaterial(db, m));
    const lowStockMaterials = materials.filter((m) => m.is_low_stock);
    const totalInventoryValue = roundPrecision(materials.reduce((s, m) => s + (m.stock_value || 0), 0), 2);
    return {
      kpis: {
        total_materials: materials.length,
        active_materials: materials.filter((m) => m.status === 'Active').length,
        low_stock_count: lowStockMaterials.length,
        total_inventory_value: totalInventoryValue,
        total_batches: db.purchase_batches.filter((b) => b.base_qty_remaining > 0).length,
        open_purchase_orders: db.purchase_orders.filter((p) => p.status === 'Draft' || p.status === 'Ordered').length,
        total_recipes: db.recipes.length,
        total_suppliers: db.suppliers.length,
        total_factory_items: db.factory_food_items.length,
        total_direct_trading_items: db.trader_products.filter((p) => p.item_type === 'DIRECT').length,
        total_finished_goods: roundPrecision(db.trader_products.reduce((s, p) => s + (p.available_stock || 0), 0), 2),
        total_franchise_purchases: db.franchise_purchases.length,
        total_franchise_sales_amount: roundPrecision(db.franchise_purchases.reduce((s, p) => s + (p.total_amount || 0), 0), 2),
      },
      low_stock_materials: lowStockMaterials,
      recent_transactions: db.stock_transactions.slice().sort((a, b) => b.id - a.id).slice(0, 10),
    };
  },

  getTransactions: async (params?: { type?: string; materialId?: number }) => {
    const db = loadDb();
    let list = db.stock_transactions.slice().sort((a, b) => b.id - a.id);
    if (params?.type && params.type !== 'ALL') list = list.filter((t) => t.tx_type === params.type);
    if (params?.materialId) list = list.filter((t) => t.raw_material_id === params.materialId);
    return list;
  },

  getPurchaseReport: async () => loadDb().purchase_batches.slice().sort((a, b) => b.id - a.id),
  getStockReport: async () => {
    const db = loadDb();
    return db.raw_materials.map((m) => enrichRawMaterial(db, m));
  },
  getConsumptionReport: async () =>
    loadDb().stock_transactions.filter((t) => t.tx_type === 'CONSUMPTION' || t.tx_type === 'ADJUSTMENT_OUT' || t.tx_type === 'WASTAGE').sort((a, b) => b.id - a.id),
  getLowStockReport: async () => {
    const db = loadDb();
    return db.raw_materials.map((m) => enrichRawMaterial(db, m)).filter((m) => m.is_low_stock);
  },
  getFactoryProductionReport: async () => {
    const db = loadDb();
    return db.factory_production_logs
      .slice()
      .sort((a, b) => b.id - a.id)
      .map((l) => {
        const fi = db.factory_food_items.find((f) => f.id === l.food_item_id);
        return { ...l, food_item_name: fi?.name || '', unit: fi?.unit || 'Pieces' };
      });
  },

  // --- Factory Food Items ---
  getFactoryItems: async () => {
    const db = loadDb();
    return db.factory_food_items.slice().sort((a, b) => b.id - a.id).map((i) => enrichFactoryItem(db, i));
  },

  createFactoryItem: async (b: any) => {
    const db = loadDb();
    const { name, category, image_url, unit, sales_unit, sales_qty, manufacturing_date, expiry_date, cost_price, selling_price, currency, notes, ingredients } = b;
    if (!name || !String(name).trim()) throw new Error('Food item name is required.');
    if (!Array.isArray(ingredients) || ingredients.length === 0) {
      throw new Error('At least one recipe ingredient is required.');
    }
    const cleanName = String(name).trim();
    if (db.factory_food_items.some((f) => f.name.toLowerCase() === cleanName.toLowerCase())) {
      throw new Error('A factory food item with this name already exists.');
    }

    const foodItemId = allocId(db, 'factory_food_items');
    const resolvedIngredients = ingredients.map((ing: any) => {
      const matId = resolveOrCreateFactoryMaterial(db, ing);
      const row = db.raw_materials.find((m) => m.id === matId);
      if (!row) throw new Error(`Raw material #${matId} not found.`);
      const mat = enrichRawMaterial(db, row);
      if (!Number(ing.quantity) || Number(ing.quantity) <= 0) {
        throw new Error(`Ingredient "${mat.name}" quantity must be > 0.`);
      }
      convertUnit(Number(ing.quantity), String(ing.unit), mat.base_unit, mat.density_g_per_ml);
      return {
        id: allocId(db, 'factory_food_ingredients'),
        food_item_id: foodItemId,
        raw_material_id: matId,
        quantity: Number(ing.quantity),
        unit: String(ing.unit),
      };
    });

    const now = nowIso();
    const record: FactoryFoodRecord = {
      id: foodItemId,
      name: cleanName,
      category: String(category || 'Factory Food').trim(),
      image_url: String(image_url || ''),
      unit: String(unit || 'Pieces').trim(),
      sales_unit: String(sales_unit || unit || 'Pieces').trim(),
      sales_qty: Number(sales_qty || 1),
      manufacturing_date: String(manufacturing_date || ''),
      expiry_date: String(expiry_date || ''),
      available_stock: 0,
      cost_price: Number(cost_price || 0),
      selling_price: Number(selling_price || 0),
      currency: currency === 'USD' ? 'USD' : 'INR',
      notes: String(notes || ''),
      status: 'Active',
      ingredients: resolvedIngredients,
      created_at: now,
      updated_at: now,
    };

    db.factory_food_items.push(record);
    saveDb(db);
    return enrichFactoryItem(db, record);
  },

  updateFactoryItem: async (id: number, b: any) => {
    const db = loadDb();
    const idx = db.factory_food_items.findIndex((f) => f.id === id);
    if (idx === -1) throw new Error('Factory food item not found.');
    const existing = db.factory_food_items[idx];
    const { name, category, image_url, unit, sales_unit, sales_qty, manufacturing_date, expiry_date, cost_price, selling_price, currency, notes, ingredients } = b;
    if (!name || !String(name).trim()) throw new Error('Food item name is required.');
    if (!Array.isArray(ingredients) || ingredients.length === 0) {
      throw new Error('At least one recipe ingredient is required.');
    }

    const resolvedIngredients = ingredients.map((ing: any) => {
      const matId = resolveOrCreateFactoryMaterial(db, ing);
      const row = db.raw_materials.find((m) => m.id === matId);
      if (!row) throw new Error(`Raw material #${matId} not found.`);
      const mat = enrichRawMaterial(db, row);
      convertUnit(Number(ing.quantity), String(ing.unit), mat.base_unit, mat.density_g_per_ml);
      return {
        id: allocId(db, 'factory_food_ingredients'),
        food_item_id: id,
        raw_material_id: matId,
        quantity: Number(ing.quantity),
        unit: String(ing.unit),
      };
    });

    const updated: FactoryFoodRecord = {
      ...existing,
      name: String(name).trim(),
      category: String(category || 'Factory Food').trim(),
      image_url: String(image_url || ''),
      unit: String(unit || 'Pieces').trim(),
      sales_unit: String(sales_unit || unit || existing.sales_unit || 'Pieces').trim(),
      sales_qty: Number(sales_qty ?? existing.sales_qty ?? 1),
      manufacturing_date: String(manufacturing_date ?? existing.manufacturing_date ?? ''),
      expiry_date: String(expiry_date ?? existing.expiry_date ?? ''),
      cost_price: Number(cost_price ?? existing.cost_price),
      selling_price: Number(selling_price ?? existing.selling_price),
      currency: currency === 'USD' ? 'USD' : 'INR',
      notes: String(notes || ''),
      ingredients: resolvedIngredients,
      updated_at: nowIso(),
    };
    db.factory_food_items[idx] = updated;

    const tp = db.trader_products.find((p) => p.factory_food_item_id === id);
    if (tp) {
      tp.name = updated.name;
      tp.category = updated.category;
      tp.image_url = updated.image_url;
      tp.sales_unit = updated.sales_unit || updated.unit;
      tp.selling_price = updated.selling_price;
      tp.updated_at = nowIso();
    }

    saveDb(db);
    return enrichFactoryItem(db, updated);
  },

  deleteFactoryItem: async (id: number) => {
    const db = loadDb();
    db.factory_food_items = db.factory_food_items.filter((f) => f.id !== id);
    db.trader_products = db.trader_products.filter((p) => p.factory_food_item_id !== id);
    db.factory_production_logs = db.factory_production_logs.filter((l) => l.food_item_id !== id);
    saveDb(db);
    return { deleted: true };
  },

  produceFactoryItem: async (id: number, payload: { quantity_produced: number; production_date?: string; notes?: string }) => {
    const db = loadDb();
    const item = db.factory_food_items.find((f) => f.id === id);
    if (!item) throw new Error('Factory food item not found.');
    const qtyProduced = Number(payload.quantity_produced);
    if (!Number.isFinite(qtyProduced) || qtyProduced <= 0) {
      throw new Error('Production quantity must be greater than 0.');
    }

    // Validate stock for tracked raw materials (skip blocking for recipe-only ingredients)
    const deductions = item.ingredients.map((ing) => {
      const row = db.raw_materials.find((m) => m.id === ing.raw_material_id);
      if (!row) throw new Error(`Raw material #${ing.raw_material_id} not found.`);
      const mat = enrichRawMaterial(db, row);
      const totalRequiredInIngUnit = roundPrecision(ing.quantity * qtyProduced, 6);
      const requiredBase = convertUnit(totalRequiredInIngUnit, ing.unit, mat.base_unit, mat.density_g_per_ml);
      const isRecipeOnly = row.description === 'Added from factory recipe';
      if (!isRecipeOnly && mat.current_stock_base < requiredBase) {
        throw new Error(
          `Insufficient ${mat.name}: need ${totalRequiredInIngUnit} ${ing.unit}, available ${mat.display_primary}.`
        );
      }
      const deductBase = isRecipeOnly ? Math.min(row.current_stock_base, requiredBase) : requiredBase;
      return { row, mat, ing, totalRequiredInIngUnit, requiredBase: deductBase };
    });

    const now = payload.production_date ? `${payload.production_date} 12:00:00` : nowIso();
    for (const d of deductions) {
      const newBalance = Math.max(0, roundPrecision(d.row.current_stock_base - d.requiredBase, 6));
      d.row.current_stock_base = newBalance;
      d.row.updated_at = now;
      db.stock_transactions.push({
        id: allocId(db, 'stock_transactions'),
        raw_material_id: d.row.id,
        raw_material_name: d.row.name,
        conversion_unit: d.row.conversion_unit,
        purchase_unit_name: d.row.purchase_unit_name,
        batch_id: null,
        tx_type: 'CONSUMPTION',
        input_qty: d.totalRequiredInIngUnit,
        input_unit: d.ing.unit,
        base_qty_delta: -d.requiredBase,
        balance_after_base: newBalance,
        unit_cost: d.mat.cost_per_consumption_unit,
        total_cost: roundPrecision(d.totalRequiredInIngUnit * d.mat.cost_per_consumption_unit, 2),
        currency: d.row.currency,
        reference: `Factory Production: ${item.name}`,
        notes: `Produced ${qtyProduced} ${item.unit}`,
        created_by: 'Factory Staff',
        created_at: now,
      });
      syncRawMaterialToTrader(db, d.row.id);
    }

    const newItemStock = roundPrecision(item.available_stock + qtyProduced, 4);
    item.available_stock = newItemStock;
    item.updated_at = now;

    db.factory_production_logs.push({
      id: allocId(db, 'factory_production_logs'),
      food_item_id: id,
      quantity_produced: qtyProduced,
      notes: String(payload.notes || ''),
      produced_at: now,
    });

    let tp = db.trader_products.find((p) => p.factory_food_item_id === id);
    if (tp) {
      tp.available_stock = newItemStock;
      tp.selling_price = item.selling_price;
      tp.updated_at = now;
    } else {
      const createdTp: TraderProduct = {
        id: allocId(db, 'trader_products'),
        item_type: 'FACTORY',
        factory_food_item_id: id,
        raw_material_id: null,
        name: item.name,
        category: item.category,
        image_url: item.image_url,
        purchase_unit: item.unit,
        sales_unit: item.sales_unit || item.unit,
        purchase_price: item.cost_price,
        selling_price: item.selling_price,
        currency: item.currency,
        opening_stock: qtyProduced,
        available_stock: newItemStock,
        supplier_name: 'Factory Production',
        description: item.notes,
        status: 'Active',
        created_at: now,
        updated_at: now,
      };
      db.trader_products.push(createdTp);
      tp = createdTp;
    }

    db.product_stock_movements.push({
      id: allocId(db, 'product_stock_movements'),
      trader_product_id: tp.id,
      product_name: tp.name,
      item_type: tp.item_type,
      sales_unit: tp.sales_unit,
      movement_type: 'PRODUCTION',
      quantity_delta: qtyProduced,
      balance_after: newItemStock,
      reference: 'Factory Production',
      notes: String(payload.notes || `Produced ${qtyProduced} ${item.unit}`),
      created_at: now,
    });

    saveDb(db);
    return enrichFactoryItem(db, item);
  },

  // --- Inventory Trader ---
  getTraderDashboard: async () => {
    const db = loadDb();
    const products = db.trader_products.filter((p) => !(p.item_type === 'RAW_MATERIAL' && p.available_stock <= 0));
    const totalAvailableStock = roundPrecision(products.reduce((s, p) => s + (p.available_stock || 0), 0), 2);
    const totalPurchasedByFranchises = roundPrecision(db.franchise_purchases.reduce((s, p) => s + (p.quantity || 0), 0), 2);
    return {
      total_products: products.length,
      factory_produced_products: products.filter((p) => p.item_type === 'FACTORY').length,
      direct_sale_products: products.filter((p) => p.item_type === 'DIRECT').length,
      total_available_stock: totalAvailableStock,
      total_purchased_by_franchises: totalPurchasedByFranchises,
      remaining_stock: totalAvailableStock,
      low_stock_products: products.filter((p) => p.available_stock <= 10),
      recent_purchases: db.franchise_purchases.slice().sort((a, b) => b.id - a.id).slice(0, 10),
    };
  },

  getTraderProducts: async (params?: {
    type?: string;
    category?: string;
    search?: string;
    onlyAvailable?: boolean;
    sort?: string;
  }) => {
    const db = loadDb();
    let rows = db.trader_products
      .filter((p) => !(p.item_type === 'RAW_MATERIAL' && p.available_stock <= 0))
      .slice()
      .sort((a, b) => b.id - a.id);

    if (params?.type && params.type !== 'ALL') rows = rows.filter((r) => r.item_type === params.type);
    if (params?.onlyAvailable) rows = rows.filter((r) => r.available_stock > 0);
    if (params?.category) rows = rows.filter((r) => (r.category || '').toLowerCase() === params.category!.toLowerCase());
    if (params?.search) {
      const q = params.search.toLowerCase();
      rows = rows.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          (r.category || '').toLowerCase().includes(q) ||
          (r.supplier_name || '').toLowerCase().includes(q)
      );
    }
    if (params?.sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name));
    if (params?.sort === 'stock_desc') rows.sort((a, b) => b.available_stock - a.available_stock);
    if (params?.sort === 'stock_asc') rows.sort((a, b) => a.available_stock - b.available_stock);
    if (params?.sort === 'price_asc') rows.sort((a, b) => a.selling_price - b.selling_price);
    if (params?.sort === 'price_desc') rows.sort((a, b) => b.selling_price - a.selling_price);
    return rows;
  },

  createTraderProduct: async (b: any) => {
    const db = loadDb();
    if (!b.name || !String(b.name).trim()) throw new Error('Product name is required.');
    const stock = Number(b.available_stock ?? b.opening_stock ?? 0);
    const now = nowIso();
    const id = allocId(db, 'trader_products');
    const prod: TraderProduct = {
      id,
      item_type: 'DIRECT',
      factory_food_item_id: null,
      raw_material_id: null,
      name: String(b.name).trim(),
      category: String(b.category || 'Direct Trading').trim(),
      image_url: String(b.image_url || ''),
      purchase_unit: String(b.purchase_unit || b.sales_unit || 'Pieces').trim(),
      sales_unit: String(b.sales_unit || 'Pieces').trim(),
      purchase_price: Number(b.purchase_price || 0),
      selling_price: Number(b.selling_price || 0),
      currency: b.currency === 'USD' ? 'USD' : 'INR',
      opening_stock: stock,
      available_stock: stock,
      supplier_name: String(b.supplier_name || '').trim(),
      description: String(b.description || ''),
      status: 'Active',
      created_at: now,
      updated_at: now,
    };
    db.trader_products.push(prod);
    if (stock > 0) {
      db.product_stock_movements.push({
        id: allocId(db, 'product_stock_movements'),
        trader_product_id: id,
        product_name: prod.name,
        item_type: 'DIRECT',
        sales_unit: prod.sales_unit,
        movement_type: 'DIRECT_STOCK_IN',
        quantity_delta: stock,
        balance_after: stock,
        reference: 'Opening Stock',
        notes: 'Initial direct-sale product stock',
        created_at: now,
      });
    }
    saveDb(db);
    return prod;
  },

  updateTraderProduct: async (id: number, b: any) => {
    const db = loadDb();
    const idx = db.trader_products.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error('Product not found');
    const updated = { ...db.trader_products[idx], ...b, id, updated_at: nowIso() };
    db.trader_products[idx] = updated;
    saveDb(db);
    return updated;
  },

  addTraderProductStock: async (id: number, payload: { quantity: number; notes?: string }) => {
    const db = loadDb();
    const prod = db.trader_products.find((p) => p.id === id);
    if (!prod) throw new Error('Product not found');
    const qty = Number(payload.quantity);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Quantity must be greater than 0.');
    prod.available_stock = roundPrecision(prod.available_stock + qty, 4);
    prod.updated_at = nowIso();
    db.product_stock_movements.push({
      id: allocId(db, 'product_stock_movements'),
      trader_product_id: id,
      product_name: prod.name,
      item_type: prod.item_type,
      sales_unit: prod.sales_unit,
      movement_type: 'DIRECT_STOCK_IN',
      quantity_delta: qty,
      balance_after: prod.available_stock,
      reference: 'Manual Stock Entry',
      notes: String(payload.notes || ''),
      created_at: nowIso(),
    });
    saveDb(db);
    return prod;
  },

  deleteTraderProduct: async (id: number) => {
    const db = loadDb();
    db.trader_products = db.trader_products.filter((p) => p.id !== id);
    saveDb(db);
    return { deleted: true };
  },

  getFranchises: async () => loadDb().franchise_outlets.slice().sort((a, b) => b.id - a.id),
  createFranchise: async (b: { name: string; city?: string; manager?: string }) => localStore.createOutlet(b),
  deleteFranchise: async (id: number) => {
    const db = loadDb();
    db.franchise_outlets = db.franchise_outlets.filter((f) => f.id !== id);
    saveDb(db);
    return { deleted: true };
  },

  getFranchisePurchases: async (params?: {
    franchiseId?: number;
    productId?: number;
    category?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    const db = loadDb();
    let list = db.franchise_purchases.slice().sort((a, b) => b.id - a.id);
    if (params?.franchiseId) list = list.filter((p) => p.franchise_id === params.franchiseId);
    if (params?.productId) list = list.filter((p) => p.trader_product_id === params.productId);
    if (params?.category) list = list.filter((p) => (p.product_category || '').toLowerCase() === params.category!.toLowerCase());
    if (params?.startDate) list = list.filter((p) => p.purchase_date.slice(0, 10) >= params.startDate!);
    if (params?.endDate) list = list.filter((p) => p.purchase_date.slice(0, 10) <= params.endDate!);
    return list;
  },

  checkoutFranchiseCart: async (payload: {
    franchise_id: number;
    items: { trader_product_id: number; quantity: number; unit_price?: number }[];
    purchase_date?: string;
    created_by?: string;
    notes?: string;
  }) => {
    const db = loadDb();
    const franchise = db.franchise_outlets.find((f) => f.id === Number(payload.franchise_id));
    if (!franchise) throw new Error('Franchise outlet not found.');
    if (!Array.isArray(payload.items) || payload.items.length === 0) throw new Error('Cart is empty.');

    const now = payload.purchase_date ? `${payload.purchase_date} 12:00:00` : nowIso();
    const createdPurchases: FranchisePurchase[] = [];

    // Validate all items before deducting
    for (const item of payload.items) {
      const prod = db.trader_products.find((p) => p.id === Number(item.trader_product_id));
      if (!prod) throw new Error(`Product #${item.trader_product_id} not found.`);
      if (item.quantity <= 0) throw new Error(`Quantity for ${prod.name} must be > 0.`);
      if (prod.available_stock < item.quantity) {
        throw new Error(`Insufficient stock for ${prod.name}: available ${prod.available_stock} ${prod.sales_unit}.`);
      }
    }

    for (const item of payload.items) {
      const prod = db.trader_products.find((p) => p.id === Number(item.trader_product_id))!;
      const qty = Number(item.quantity);
      const unitPrice = Number(item.unit_price ?? prod.selling_price);
      const totalAmount = roundPrecision(qty * unitPrice, 2);
      const remainingStock = roundPrecision(prod.available_stock - qty, 4);

      prod.available_stock = remainingStock;
      prod.updated_at = now;

      if (prod.item_type === 'FACTORY' && prod.factory_food_item_id) {
        const fi = db.factory_food_items.find((f) => f.id === prod.factory_food_item_id);
        if (fi) {
          fi.available_stock = remainingStock;
          fi.updated_at = now;
        }
      } else if (prod.item_type === 'RAW_MATERIAL' && prod.raw_material_id) {
        const mat = db.raw_materials.find((m) => m.id === prod.raw_material_id);
        if (mat) {
          const baseUnit = getMaterialBaseUnit(mat.conversion_unit);
          const deductBase = convertUnit(qty, prod.sales_unit, baseUnit, mat.density_g_per_ml);
          const newMatBase = Math.max(0, roundPrecision(mat.current_stock_base - deductBase, 6));
          mat.current_stock_base = newMatBase;
          mat.updated_at = now;
          db.stock_transactions.push({
            id: allocId(db, 'stock_transactions'),
            raw_material_id: mat.id,
            raw_material_name: mat.name,
            conversion_unit: mat.conversion_unit,
            purchase_unit_name: mat.purchase_unit_name,
            batch_id: null,
            tx_type: 'ADJUSTMENT_OUT',
            input_qty: qty,
            input_unit: prod.sales_unit,
            base_qty_delta: -deductBase,
            balance_after_base: newMatBase,
            unit_cost: unitPrice,
            total_cost: totalAmount,
            currency: mat.currency,
            reference: `Franchise Sale: ${franchise.name}`,
            notes: String(payload.notes || `Sold ${qty} ${prod.sales_unit} via Inventory Trader`),
            created_by: payload.created_by || 'Franchise',
            created_at: now,
          });
        }
      }

      const purchase: FranchisePurchase = {
        id: allocId(db, 'franchise_purchases'),
        franchise_id: franchise.id,
        franchise_name: franchise.name,
        trader_product_id: prod.id,
        product_name: prod.name,
        product_category: prod.category,
        item_type: prod.item_type,
        quantity: qty,
        unit: prod.sales_unit,
        unit_price: unitPrice,
        total_amount: totalAmount,
        remaining_stock: remainingStock,
        currency: prod.currency,
        order_status: 'Completed',
        purchase_date: now,
        created_by: payload.created_by || 'Franchise',
        notes: String(payload.notes || ''),
      };
      db.franchise_purchases.push(purchase);
      createdPurchases.push(purchase);

      db.product_stock_movements.push({
        id: allocId(db, 'product_stock_movements'),
        trader_product_id: prod.id,
        product_name: prod.name,
        item_type: prod.item_type,
        sales_unit: prod.sales_unit,
        movement_type: 'FRANCHISE_SALE',
        quantity_delta: -qty,
        balance_after: remainingStock,
        reference: franchise.name,
        notes: `Purchased ${qty} ${prod.sales_unit}`,
        created_at: now,
      });
    }

    saveDb(db);
    return { purchases: createdPurchases };
  },

  createFranchisePurchase: async (payload: {
    franchise_id: number;
    trader_product_id: number;
    quantity: number;
    unit_price?: number;
    purchase_date?: string;
    notes?: string;
  }) => {
    const res = await localStore.checkoutFranchiseCart({
      franchise_id: payload.franchise_id,
      items: [{ trader_product_id: payload.trader_product_id, quantity: payload.quantity, unit_price: payload.unit_price }],
      purchase_date: payload.purchase_date,
      notes: payload.notes,
    });
    return res.purchases[0];
  },

  getTraderMovements: async () => loadDb().product_stock_movements.slice().sort((a, b) => b.id - a.id),
};
