export type StandardUnit = 'KG' | 'G' | 'Quintal' | 'L' | 'ML' | 'Piece' | 'Unit';
export type ConsumptionUnit = 'KG' | 'G' | 'L' | 'ML' | 'Piece' | 'Unit';
export type DisplayFormatMode =
  | 'PACK_AND_TOTAL'
  | 'PACK_PLUS_REM'
  | 'PACK_ONLY'
  | 'BASE_ONLY'
  | 'QUINTAL'
  | 'CONSUMPTION_UNIT';

export interface Category {
  id: number;
  name: string;
  description: string;
  color: string;
  material_count?: number;
}

export interface Supplier {
  id: number;
  name: string;
  contact_person: string;
  phone: string;
  email: string;
  address: string;
  gst_number: string;
  status: 'Active' | 'Inactive';
}

export interface UnitOfMeasure {
  id: number;
  name: string;
  symbol: string;
  family: 'weight' | 'volume' | 'count' | 'packaging';
  is_standard: number;
  description: string;
}

export interface RawMaterial {
  id: number;
  name: string;
  description: string;
  image_url: string;
  category_id: number | null;
  category_name?: string;
  category_color?: string;
  supplier_id: number | null;
  supplier_name?: string;
  status: 'Active' | 'Inactive';
  purchase_unit_name: string;
  purchase_quantity_default: number;
  conversion_qty: number;
  conversion_unit: StandardUnit;
  consumption_unit: ConsumptionUnit;
  display_mode: DisplayFormatMode;
  display_unit?: StandardUnit | null;
  density_g_per_ml: number | null;
  current_stock_base: number;
  closing_stock?: number | null;
  min_stock_base: number;
  avg_purchase_price: number;
  currency: 'INR' | 'USD';
  active_hours: string;
  created_at: string;
  updated_at: string;
  // Computed fields from server
  base_unit: 'KG' | 'L' | 'Piece';
  display_primary: string;
  display_secondary: string;
  packages_count: number;
  whole_packages: number;
  remainder_in_conversion_unit: number;
  min_stock_display: string;
  available_consumption_qty: number;
  min_consumption_qty: number;
  cost_per_consumption_unit: number;
  is_low_stock: boolean;
  batch_count: number;
  stock_value: number;
}

export interface PurchaseBatch {
  id: number;
  raw_material_id: number;
  raw_material_name?: string;
  conversion_unit?: string;
  supplier_id: number | null;
  supplier_name?: string;
  po_id: number | null;
  batch_code: string;
  purchase_qty: number;
  purchase_unit_name: string;
  base_qty_received: number;
  base_qty_remaining: number;
  unit_price: number;
  total_cost: number;
  currency: 'INR' | 'USD';
  received_at: string;
  expiry_date: string;
  notes: string;
}

export interface StockTransaction {
  id: number;
  raw_material_id: number;
  raw_material_name?: string;
  conversion_unit?: string;
  purchase_unit_name?: string;
  batch_id: number | null;
  tx_type: 'INITIAL' | 'PURCHASE' | 'ADJUSTMENT_IN' | 'ADJUSTMENT_OUT' | 'CONSUMPTION' | 'WASTAGE';
  input_qty: number;
  input_unit: string;
  base_qty_delta: number;
  balance_after_base: number;
  unit_cost: number;
  total_cost: number;
  currency: 'INR' | 'USD';
  reference: string;
  notes: string;
  created_by: string;
  created_at: string;
}

export interface PurchaseOrderItem {
  id?: number;
  raw_material_id: number;
  raw_material_name?: string;
  purchase_qty: number;
  purchase_unit_name?: string;
  conversion_qty?: number;
  conversion_unit?: string;
  unit_price: number;
  line_total?: number;
  base_qty_equivalent?: number;
}

export interface PurchaseOrder {
  id: number;
  po_number: string;
  supplier_id: number | null;
  supplier_name: string;
  status: 'Draft' | 'Ordered' | 'Received' | 'Cancelled';
  currency: 'INR' | 'USD';
  total_amount: number;
  expected_date: string;
  received_at: string | null;
  notes: string;
  created_at: string;
  items: PurchaseOrderItem[];
}

export interface RecipeIngredient {
  id?: number;
  raw_material_id: number;
  raw_material_name?: string;
  raw_material_image?: string;
  quantity: number;
  consumption_unit: ConsumptionUnit;
  notes?: string;
  cost?: number;
  unit_cost?: number;
  currency?: 'INR' | 'USD';
  available_in_unit?: number;
  is_sufficient?: boolean;
}

export interface Recipe {
  id: number;
  name: string;
  image_url: string;
  category: string;
  description: string;
  serving_size: number;
  serving_unit: string;
  status: 'Active' | 'Inactive';
  ingredients: RecipeIngredient[];
  total_cost: number;
  cost_per_serving: number;
  created_at: string;
}

export interface MenuProduct {
  id: number;
  name: string;
  sku: string;
  category: string;
  recipe_id: number | null;
  recipe_name?: string;
  selling_price: number;
  currency: 'INR' | 'USD';
  status: 'Active' | 'Inactive';
}

export interface FranchiseOutlet {
  id: number;
  name: string;
  city: string;
  manager: string;
  status: string;
  daily_orders: number;
  stock_health: number;
}

export interface FactoryFoodIngredient {
  id?: number;
  food_item_id?: number;
  raw_material_id: number;
  raw_material_name?: string;
  quantity: number;
  unit: ConsumptionUnit;
  available_in_unit?: number;
  cost_per_unit?: number;
  estimated_cost?: number;
  raw_material_display?: string;
}

export interface FactoryProductionLog {
  id: number;
  food_item_id: number;
  food_item_name?: string;
  unit?: string;
  category?: string;
  quantity_produced: number;
  notes: string;
  produced_at: string;
}

export interface FactoryFoodItem {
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
  total_recipe_cost?: number;
  currency: 'INR' | 'USD';
  notes: string;
  status: 'Active' | 'Inactive';
  ingredients: FactoryFoodIngredient[];
  production_logs: FactoryProductionLog[];
  created_at: string;
}

export interface TraderProduct {
  id: number;
  item_type: 'DIRECT' | 'FACTORY' | 'RAW_MATERIAL';
  factory_food_item_id: number | null;
  raw_material_id?: number | null;
  name: string;
  category: string;
  image_url: string;
  purchase_unit: string;
  sales_unit: string;
  purchase_price: number;
  selling_price: number;
  currency: 'INR' | 'USD';
  opening_stock: number;
  available_stock: number;
  supplier_name: string;
  description: string;
  status: 'Active' | 'Inactive';
  created_at: string;
  updated_at?: string;
}

export interface FranchisePurchase {
  id: number;
  franchise_id: number;
  franchise_name?: string;
  franchise_city?: string;
  trader_product_id: number;
  product_name?: string;
  product_category?: string;
  item_type?: 'DIRECT' | 'FACTORY' | 'RAW_MATERIAL';
  quantity: number;
  unit: string;
  unit_price: number;
  total_amount: number;
  remaining_stock: number;
  currency: 'INR' | 'USD';
  order_status: string;
  purchase_date: string;
  created_by: string;
  notes: string;
}

export interface ProductStockMovement {
  id: number;
  trader_product_id: number;
  product_name?: string;
  item_type?: 'DIRECT' | 'FACTORY' | 'RAW_MATERIAL';
  sales_unit?: string;
  movement_type: 'PRODUCTION' | 'DIRECT_STOCK_IN' | 'FRANCHISE_SALE' | 'ADJUSTMENT';
  quantity_delta: number;
  balance_after: number;
  reference: string;
  notes: string;
  created_at: string;
}
