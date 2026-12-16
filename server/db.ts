import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'restostock.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      color TEXT DEFAULT '#17213B',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_person TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      gst_number TEXT DEFAULT '',
      status TEXT DEFAULT 'Active',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS units_of_measure (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      symbol TEXT NOT NULL,
      family TEXT NOT NULL, -- weight | volume | count | packaging
      is_standard INTEGER DEFAULT 0,
      description TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS raw_materials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'Active',
      purchase_unit_name TEXT NOT NULL,
      purchase_quantity_default REAL NOT NULL DEFAULT 1,
      conversion_qty REAL NOT NULL,
      conversion_unit TEXT NOT NULL,
      consumption_unit TEXT NOT NULL,
      display_mode TEXT NOT NULL DEFAULT 'PACK_AND_TOTAL',
      display_unit TEXT DEFAULT NULL,
      display_pack_name TEXT DEFAULT NULL,
      display_pack_qty REAL DEFAULT NULL,
      density_g_per_ml REAL DEFAULT NULL,
      current_stock_base REAL NOT NULL DEFAULT 0,
      min_stock_base REAL NOT NULL DEFAULT 0,
      avg_purchase_price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      active_hours TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_number TEXT NOT NULL UNIQUE,
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'Ordered', -- Draft | Ordered | Received | Cancelled
      currency TEXT NOT NULL DEFAULT 'INR',
      total_amount REAL NOT NULL DEFAULT 0,
      expected_date TEXT DEFAULT '',
      received_at TEXT DEFAULT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      raw_material_id INTEGER NOT NULL REFERENCES raw_materials(id) ON DELETE CASCADE,
      purchase_qty REAL NOT NULL,
      purchase_unit_name TEXT NOT NULL,
      conversion_qty REAL NOT NULL,
      conversion_unit TEXT NOT NULL,
      unit_price REAL NOT NULL,
      line_total REAL NOT NULL,
      base_qty_equivalent REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      raw_material_id INTEGER NOT NULL REFERENCES raw_materials(id) ON DELETE CASCADE,
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      po_id INTEGER REFERENCES purchase_orders(id) ON DELETE SET NULL,
      batch_code TEXT NOT NULL,
      purchase_qty REAL NOT NULL,
      purchase_unit_name TEXT NOT NULL,
      base_qty_received REAL NOT NULL,
      base_qty_remaining REAL NOT NULL,
      unit_price REAL NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      received_at TEXT DEFAULT (datetime('now')),
      expiry_date TEXT DEFAULT '',
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS stock_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      raw_material_id INTEGER NOT NULL REFERENCES raw_materials(id) ON DELETE CASCADE,
      batch_id INTEGER REFERENCES purchase_batches(id) ON DELETE SET NULL,
      tx_type TEXT NOT NULL, -- INITIAL | PURCHASE | ADJUSTMENT_IN | ADJUSTMENT_OUT | CONSUMPTION | WASTAGE
      input_qty REAL NOT NULL,
      input_unit TEXT NOT NULL,
      base_qty_delta REAL NOT NULL,
      balance_after_base REAL NOT NULL,
      unit_cost REAL NOT NULL DEFAULT 0,
      total_cost REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      reference TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_by TEXT DEFAULT 'System',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      image_url TEXT DEFAULT '',
      category TEXT DEFAULT 'Beverages',
      description TEXT DEFAULT '',
      serving_size REAL NOT NULL DEFAULT 1,
      serving_unit TEXT DEFAULT 'Serving',
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS recipe_ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
      raw_material_id INTEGER NOT NULL REFERENCES raw_materials(id) ON DELETE CASCADE,
      quantity REAL NOT NULL,
      consumption_unit TEXT NOT NULL,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS menu_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      sku TEXT NOT NULL UNIQUE,
      category TEXT DEFAULT 'Main Course',
      recipe_id INTEGER REFERENCES recipes(id) ON DELETE SET NULL,
      selling_price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS franchise_outlets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT '',
      manager TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      daily_orders INTEGER NOT NULL DEFAULT 0,
      stock_health INTEGER NOT NULL DEFAULT 100
    );

    CREATE TABLE IF NOT EXISTS factory_food_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT DEFAULT 'Factory Food',
      image_url TEXT DEFAULT '',
      unit TEXT NOT NULL DEFAULT 'Pieces',
      available_stock REAL NOT NULL DEFAULT 0,
      cost_price REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS factory_food_ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      food_item_id INTEGER NOT NULL REFERENCES factory_food_items(id) ON DELETE CASCADE,
      raw_material_id INTEGER NOT NULL REFERENCES raw_materials(id) ON DELETE CASCADE,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS factory_production_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      food_item_id INTEGER NOT NULL REFERENCES factory_food_items(id) ON DELETE CASCADE,
      quantity_produced REAL NOT NULL,
      notes TEXT DEFAULT '',
      produced_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS trader_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      item_type TEXT NOT NULL DEFAULT 'DIRECT', -- DIRECT | FACTORY | RAW_MATERIAL
      factory_food_item_id INTEGER UNIQUE REFERENCES factory_food_items(id) ON DELETE CASCADE,
      raw_material_id INTEGER UNIQUE REFERENCES raw_materials(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT DEFAULT '',
      image_url TEXT DEFAULT '',
      purchase_unit TEXT DEFAULT '',
      sales_unit TEXT NOT NULL DEFAULT 'Pieces',
      purchase_price REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'INR',
      opening_stock REAL NOT NULL DEFAULT 0,
      available_stock REAL NOT NULL DEFAULT 0,
      supplier_name TEXT DEFAULT '',
      description TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS franchise_purchases (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      franchise_id INTEGER NOT NULL REFERENCES franchise_outlets(id) ON DELETE CASCADE,
      trader_product_id INTEGER NOT NULL REFERENCES trader_products(id) ON DELETE CASCADE,
      quantity REAL NOT NULL,
      unit TEXT NOT NULL,
      unit_price REAL NOT NULL,
      total_amount REAL NOT NULL,
      remaining_stock REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'INR',
      order_status TEXT NOT NULL DEFAULT 'Completed',
      purchase_date TEXT NOT NULL DEFAULT (datetime('now')),
      created_by TEXT DEFAULT 'System',
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS product_stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trader_product_id INTEGER NOT NULL REFERENCES trader_products(id) ON DELETE CASCADE,
      movement_type TEXT NOT NULL, -- PRODUCTION | DIRECT_STOCK_IN | FRANCHISE_SALE | ADJUSTMENT
      quantity_delta REAL NOT NULL,
      balance_after REAL NOT NULL,
      reference TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  try {
    db.exec('ALTER TABLE raw_materials ADD COLUMN display_unit TEXT DEFAULT NULL;');
  } catch {
    // column already exists
  }
  try {
    db.exec('ALTER TABLE raw_materials ADD COLUMN display_pack_name TEXT DEFAULT NULL;');
  } catch {
    // column already exists
  }
  try {
    db.exec('ALTER TABLE raw_materials ADD COLUMN display_pack_qty REAL DEFAULT NULL;');
  } catch {
    // column already exists
  }
  try {
    db.exec("ALTER TABLE raw_materials ADD COLUMN production_info TEXT DEFAULT '';");
  } catch {
    // column already exists
  }
  try {
    db.exec("ALTER TABLE raw_materials ADD COLUMN sales_unit TEXT DEFAULT '';");
  } catch {
    // column already exists
  }

  const safeAlters = [
    "ALTER TABLE factory_food_items ADD COLUMN image_url TEXT DEFAULT '';",
    'ALTER TABLE factory_food_items ADD COLUMN cost_price REAL NOT NULL DEFAULT 0;',
    "ALTER TABLE trader_products ADD COLUMN image_url TEXT DEFAULT '';",
    'ALTER TABLE trader_products ADD COLUMN opening_stock REAL NOT NULL DEFAULT 0;',
    "ALTER TABLE trader_products ADD COLUMN description TEXT DEFAULT '';",
    "ALTER TABLE franchise_purchases ADD COLUMN order_status TEXT NOT NULL DEFAULT 'Completed';",
    "ALTER TABLE franchise_purchases ADD COLUMN created_by TEXT DEFAULT 'System';",
    'ALTER TABLE trader_products ADD COLUMN raw_material_id INTEGER DEFAULT NULL;',
  ];
  for (const sql of safeAlters) {
    try {
      db.exec(sql);
    } catch {
      // already exists
    }
  }

  seedInitialData();
}

function seedInitialData(): void {
  const uomCount = db.prepare('SELECT COUNT(*) as cnt FROM units_of_measure').get() as { cnt: number };
  if (uomCount.cnt > 0) return;

  // Standard & Packaging Units of Measure (no sample materials/orders/recipes)
  const insertUom = db.prepare(
    'INSERT INTO units_of_measure (name, symbol, family, is_standard, description) VALUES (?, ?, ?, ?, ?)'
  );
  insertUom.run('Kilogram', 'KG', 'weight', 1, 'Base weight unit');
  insertUom.run('Gram', 'G', 'weight', 1, '0.001 KG');
  insertUom.run('Quintal', 'Quintal', 'weight', 1, '100 KG');
  insertUom.run('Litre', 'L', 'volume', 1, 'Base liquid volume unit');
  insertUom.run('Millilitre', 'ML', 'volume', 1, '0.001 L');
  insertUom.run('Piece', 'Piece', 'count', 1, 'Discrete item count');
  insertUom.run('Unit', 'Unit', 'count', 1, 'Discrete unit count');
  insertUom.run('Goon', 'Goon', 'packaging', 0, 'Custom bulk sack/goon (material-specific conversion)');
  insertUom.run('Bag', 'Bag', 'packaging', 0, 'Packaging bag (material-specific conversion)');
  insertUom.run('Sack', 'Sack', 'packaging', 0, 'Bulk sack (material-specific conversion)');
  insertUom.run('Box', 'Box', 'packaging', 0, 'Box packaging');
  insertUom.run('Packet', 'Packet', 'packaging', 0, 'Retail/kitchen packet');
  insertUom.run('Drum', 'Drum', 'packaging', 0, 'Bulk liquid drum');
  insertUom.run('Bottle', 'Bottle', 'packaging', 0, 'Bottle packaging');
  insertUom.run('Carton', 'Carton', 'packaging', 0, 'Master carton');
}
