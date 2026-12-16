import {
  ConsumptionUnit,
  DisplayFormatMode,
  StandardUnit,
  convertUnit,
  formatStockDisplay,
  getCostPerConsumptionUnit,
  getMaterialBaseUnit,
  roundPrecision,
} from './unitEngine.ts';
import { db } from './db.ts';

export interface RawMaterialRow {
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
  display_unit: StandardUnit | null;
  display_pack_name: string | null;
  display_pack_qty: number | null;
  density_g_per_ml: number | null;
  current_stock_base: number;
  min_stock_base: number;
  avg_purchase_price: number;
  currency: 'INR' | 'USD';
  active_hours: string;
  created_at: string;
  updated_at: string;
}

export function enrichRawMaterial(row: RawMaterialRow) {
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
  const availableConsumptionQty = convertUnit(
    row.current_stock_base,
    baseUnit,
    row.consumption_unit,
    row.density_g_per_ml
  );
  const minConsumptionQty = convertUnit(
    row.min_stock_base,
    baseUnit,
    row.consumption_unit,
    row.density_g_per_ml
  );
  const costPerConsumptionUnit = getCostPerConsumptionUnit(row.avg_purchase_price, config);

  const batchStats = db
    .prepare(
      'SELECT COUNT(*) as batch_count, COALESCE(SUM(total_cost), 0) as total_batch_value FROM purchase_batches WHERE raw_material_id = ? AND base_qty_remaining > 0'
    )
    .get(row.id) as { batch_count: number; total_batch_value: number };

  const isLowStock = row.current_stock_base <= row.min_stock_base;
  const stockValue = roundPrecision(display.packagesCount * row.avg_purchase_price, 2);

  return {
    ...row,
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
    batch_count: batchStats.batch_count,
    stock_value: stockValue,
  };
}

export function getAllEnrichedMaterials() {
  const rows = db
    .prepare(
      `SELECT rm.*, c.name as category_name, c.color as category_color, s.name as supplier_name
       FROM raw_materials rm
       LEFT JOIN categories c ON rm.category_id = c.id
       LEFT JOIN suppliers s ON rm.supplier_id = s.id
       ORDER BY rm.id DESC`
    )
    .all() as unknown as RawMaterialRow[];

  return rows.map(enrichRawMaterial);
}

export function getEnrichedMaterialById(id: number) {
  const row = db
    .prepare(
      `SELECT rm.*, c.name as category_name, c.color as category_color, s.name as supplier_name
       FROM raw_materials rm
       LEFT JOIN categories c ON rm.category_id = c.id
       LEFT JOIN suppliers s ON rm.supplier_id = s.id
       WHERE rm.id = ?`
    )
    .get(id) as unknown as RawMaterialRow | undefined;

  if (!row) return null;
  return enrichRawMaterial(row);
}

export function syncRawMaterialToTrader(materialId: number): void {
  const mat = getEnrichedMaterialById(materialId);
  if (!mat) return;

  const existing = db
    .prepare('SELECT id FROM trader_products WHERE raw_material_id = ?')
    .get(materialId) as { id: number } | undefined;

  if (mat.current_stock_base <= 0) {
    if (existing) {
      db.prepare("UPDATE trader_products SET available_stock = 0, updated_at = datetime('now') WHERE id = ?").run(
        existing.id
      );
    }
    return;
  }

  if (existing) {
    db.prepare(
      `UPDATE trader_products SET
        name = ?, category = ?, image_url = ?, purchase_unit = ?, sales_unit = ?,
        purchase_price = ?, selling_price = CASE WHEN selling_price = 0 THEN ? ELSE selling_price END,
        currency = ?, available_stock = ?, supplier_name = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      mat.name,
      mat.category_name || 'Raw Material',
      mat.image_url || '',
      mat.purchase_unit_name,
      mat.consumption_unit,
      mat.avg_purchase_price,
      mat.cost_per_consumption_unit,
      mat.currency,
      mat.available_consumption_qty,
      mat.supplier_name || '',
      existing.id
    );
  } else {
    db.prepare(
      `INSERT INTO trader_products (
        item_type, raw_material_id, name, category, image_url, purchase_unit, sales_unit,
        purchase_price, selling_price, currency, opening_stock, available_stock, supplier_name, description, status
      ) VALUES ('RAW_MATERIAL', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`
    ).run(
      mat.id,
      mat.name,
      mat.category_name || 'Raw Material',
      mat.image_url || '',
      mat.purchase_unit_name,
      mat.consumption_unit,
      mat.avg_purchase_price,
      mat.cost_per_consumption_unit,
      mat.currency,
      mat.available_consumption_qty,
      mat.available_consumption_qty,
      mat.supplier_name || '',
      mat.description || ''
    );
  }
}
