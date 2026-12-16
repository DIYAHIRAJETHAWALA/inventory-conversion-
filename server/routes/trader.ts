import { Router } from 'express';
import { db } from '../db.ts';
import { getEnrichedMaterialById } from '../materialHelper.ts';
import { convertUnit, roundPrecision } from '../unitEngine.ts';

const router = Router();

// --- INVENTORY TRADER DASHBOARD ---
router.get('/dashboard', (_req, res) => {
  try {
    const products = db.prepare('SELECT * FROM trader_products').all() as any[];
    const factoryProducts = products.filter((p) => p.item_type === 'FACTORY');
    const directProducts = products.filter((p) => p.item_type === 'DIRECT');
    const totalAvailableStock = roundPrecision(
      products.reduce((s, p) => s + (p.available_stock || 0), 0),
      2
    );
    const totalPurchasedByFranchises = roundPrecision(
      (db.prepare('SELECT COALESCE(SUM(quantity), 0) as s FROM franchise_purchases').get() as { s: number }).s,
      2
    );
    const lowStockProducts = products.filter((p) => p.available_stock <= 10);
    const recentPurchases = db
      .prepare(
        `SELECT fp.*, fo.name as franchise_name, tp.name as product_name, tp.category
         FROM franchise_purchases fp
         JOIN franchise_outlets fo ON fp.franchise_id = fo.id
         JOIN trader_products tp ON fp.trader_product_id = tp.id
         ORDER BY fp.purchase_date DESC, fp.id DESC
         LIMIT 10`
      )
      .all();

    res.json({
      total_products: products.length,
      factory_produced_products: factoryProducts.length,
      direct_sale_products: directProducts.length,
      total_available_stock: totalAvailableStock,
      total_purchased_by_franchises: totalPurchasedByFranchises,
      remaining_stock: totalAvailableStock,
      low_stock_products: lowStockProducts,
      recent_purchases: recentPurchases,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- INVENTORY TRADER PRODUCTS (Direct + Factory-Synced, NO recipes exposed) ---
router.get('/products', (req, res) => {
  try {
    const type = String(req.query.type || '').trim();
    const category = String(req.query.category || '').trim().toLowerCase();
    const search = String(req.query.search || '').trim().toLowerCase();
    const onlyAvailable = req.query.onlyAvailable === 'true';
    const sort = String(req.query.sort || '').trim();

    let rows = db
      .prepare("SELECT * FROM trader_products WHERE NOT (item_type = 'RAW_MATERIAL' AND available_stock <= 0) ORDER BY id DESC")
      .all() as any[];
    if (type && type !== 'ALL') {
      rows = rows.filter((r) => r.item_type === type);
    }
    if (onlyAvailable) {
      rows = rows.filter((r) => r.available_stock > 0);
    }
    if (category) {
      rows = rows.filter((r) => (r.category || '').toLowerCase() === category);
    }
    if (search) {
      rows = rows.filter(
        (r) =>
          r.name.toLowerCase().includes(search) ||
          (r.category || '').toLowerCase().includes(search) ||
          (r.supplier_name || '').toLowerCase().includes(search)
      );
    }

    if (sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'stock_desc') rows.sort((a, b) => b.available_stock - a.available_stock);
    if (sort === 'stock_asc') rows.sort((a, b) => a.available_stock - b.available_stock);
    if (sort === 'price_asc') rows.sort((a, b) => a.selling_price - b.selling_price);
    if (sort === 'price_desc') rows.sort((a, b) => b.selling_price - a.selling_price);

    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/products', (req, res) => {
  try {
    const {
      name,
      category,
      image_url,
      purchase_unit,
      sales_unit,
      purchase_price,
      selling_price,
      opening_stock,
      available_stock,
      supplier_name,
      description,
      currency,
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Item Name is required.' });
    }
    const initStock = Number(opening_stock ?? available_stock ?? 0);
    if (!Number.isFinite(initStock) || initStock < 0) {
      return res.status(400).json({ error: 'Opening / Available Stock must be 0 or greater.' });
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const r = db
        .prepare(
          `INSERT INTO trader_products (
            item_type, name, category, image_url, purchase_unit, sales_unit,
            purchase_price, selling_price, currency, opening_stock, available_stock, supplier_name, description, status
          ) VALUES ('DIRECT', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`
        )
        .run(
          String(name).trim(),
          String(category || '').trim(),
          String(image_url || ''),
          String(purchase_unit || '').trim(),
          String(sales_unit || 'Pieces').trim(),
          Number(purchase_price || 0),
          Number(selling_price || 0),
          currency === 'USD' ? 'USD' : 'INR',
          initStock,
          initStock,
          String(supplier_name || '').trim(),
          String(description || '').trim()
        );

      const prodId = Number(r.lastInsertRowid);
      if (initStock > 0) {
        db.prepare(
          `INSERT INTO product_stock_movements (
            trader_product_id, movement_type, quantity_delta, balance_after, reference, notes
          ) VALUES (?, 'DIRECT_STOCK_IN', ?, ?, 'INIT', 'Initial direct trading stock')`
        ).run(prodId, initStock, initStock);
      }

      db.exec('COMMIT');
      res.status(201).json(db.prepare('SELECT * FROM trader_products WHERE id = ?').get(prodId));
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/products/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM trader_products WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: 'Product not found.' });

    const {
      name,
      category,
      purchase_unit,
      sales_unit,
      purchase_price,
      selling_price,
      supplier_name,
      status,
      currency,
    } = req.body;

    db.prepare(
      `UPDATE trader_products SET
        name = ?, category = ?, purchase_unit = ?, sales_unit = ?,
        purchase_price = ?, selling_price = ?, supplier_name = ?, status = ?, currency = ?,
        updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      existing.item_type === 'FACTORY' ? existing.name : String(name ?? existing.name).trim(),
      String(category ?? existing.category).trim(),
      String(purchase_unit ?? existing.purchase_unit).trim(),
      String(sales_unit ?? existing.sales_unit).trim(),
      Number(purchase_price ?? existing.purchase_price),
      Number(selling_price ?? existing.selling_price),
      String(supplier_name ?? existing.supplier_name).trim(),
      status === 'Inactive' ? 'Inactive' : 'Active',
      currency === 'USD' ? 'USD' : existing.currency,
      id
    );

    res.json(db.prepare('SELECT * FROM trader_products WHERE id = ?').get(id));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Manual stock addition for DIRECT trading products (no factory recipe required)
router.post('/products/:id/add-stock', (req, res) => {
  try {
    const id = Number(req.params.id);
    const qty = Number(req.body.quantity);
    const notes = String(req.body.notes || '');
    if (!Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Quantity must be greater than 0.' });
    }

    const existing = db.prepare('SELECT * FROM trader_products WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: 'Product not found.' });
    if (existing.item_type === 'FACTORY') {
      return res.status(400).json({ error: 'Factory-produced items must be stocked via Inventory production.' });
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      const newStock = roundPrecision(existing.available_stock + qty, 4);
      db.prepare("UPDATE trader_products SET available_stock = ?, updated_at = datetime('now') WHERE id = ?").run(
        newStock,
        id
      );
      db.prepare(
        `INSERT INTO product_stock_movements (
          trader_product_id, movement_type, quantity_delta, balance_after, reference, notes
        ) VALUES (?, 'DIRECT_STOCK_IN', ?, ?, 'RESTOCK', ?)`
      ).run(id, qty, newStock, notes || 'Manual direct stock addition');
      db.exec('COMMIT');
      res.json(db.prepare('SELECT * FROM trader_products WHERE id = ?').get(id));
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/products/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM trader_products WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: 'Product not found.' });
    if (existing.item_type === 'FACTORY') {
      return res.status(400).json({ error: 'Delete factory-produced items from the Inventory page.' });
    }
    db.prepare('DELETE FROM trader_products WHERE id = ?').run(id);
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// --- FRANCHISE OUTLETS ---
router.get('/franchises', (_req, res) => {
  res.json(db.prepare('SELECT * FROM franchise_outlets ORDER BY id DESC').all());
});

router.post('/franchises', (req, res) => {
  try {
    const { name, city, manager } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Franchise name is required.' });
    }
    const r = db
      .prepare("INSERT INTO franchise_outlets (name, city, manager, status) VALUES (?, ?, ?, 'Active')")
      .run(String(name).trim(), String(city || '').trim(), String(manager || '').trim());
    res.status(201).json(db.prepare('SELECT * FROM franchise_outlets WHERE id = ?').get(Number(r.lastInsertRowid)));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/franchises/:id', (req, res) => {
  db.prepare('DELETE FROM franchise_outlets WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

// --- FRANCHISE PURCHASES & STOCK DEDUCTION ---
router.get('/purchases', (req, res) => {
  try {
    const franchiseId = req.query.franchiseId ? Number(req.query.franchiseId) : null;
    const productId = req.query.productId ? Number(req.query.productId) : null;
    const category = String(req.query.category || '').trim();
    const startDate = String(req.query.startDate || '').trim();
    const endDate = String(req.query.endDate || '').trim();

    let sql = `
      SELECT fp.*, fo.name as franchise_name, fo.city as franchise_city,
             tp.name as product_name, tp.category as product_category, tp.item_type
      FROM franchise_purchases fp
      JOIN franchise_outlets fo ON fp.franchise_id = fo.id
      JOIN trader_products tp ON fp.trader_product_id = tp.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (franchiseId) {
      sql += ' AND fp.franchise_id = ?';
      params.push(franchiseId);
    }
    if (productId) {
      sql += ' AND fp.trader_product_id = ?';
      params.push(productId);
    }
    if (category) {
      sql += ' AND LOWER(tp.category) = LOWER(?)';
      params.push(category);
    }
    if (startDate) {
      sql += ' AND date(fp.purchase_date) >= date(?)';
      params.push(startDate);
    }
    if (endDate) {
      sql += ' AND date(fp.purchase_date) <= date(?)';
      params.push(endDate);
    }
    sql += ' ORDER BY fp.purchase_date DESC, fp.id DESC';

    res.json(db.prepare(sql).all(...params));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Multi-item Purchase Cart Checkout (Atomic SQLite transaction)
router.post('/purchases/checkout', (req, res) => {
  try {
    const { franchise_id, items, purchase_date, created_by, notes } = req.body;
    if (!franchise_id) return res.status(400).json({ error: 'Please select a franchise outlet.' });
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Purchase cart is empty.' });
    }

    const franchise = db.prepare('SELECT * FROM franchise_outlets WHERE id = ?').get(Number(franchise_id)) as any;
    if (!franchise) return res.status(404).json({ error: 'Franchise outlet not found.' });

    const pDate = purchase_date ? `${purchase_date} 12:00:00` : new Date().toISOString().slice(0, 19).replace('T', ' ');
    const userLabel = String(created_by || 'Franchise');

    db.exec('BEGIN IMMEDIATE');
    try {
      const createdPurchases: any[] = [];

      for (const item of items) {
        const qty = Number(item.quantity);
        if (!Number.isFinite(qty) || qty <= 0) {
          throw new Error('Each cart item quantity must be greater than 0.');
        }

        const product = db
          .prepare('SELECT * FROM trader_products WHERE id = ?')
          .get(Number(item.trader_product_id)) as any;
        if (!product) throw new Error(`Product #${item.trader_product_id} not found.`);

        if (product.available_stock + 1e-9 < qty) {
          throw new Error(
            `Insufficient stock for "${product.name}": requested ${qty} ${product.sales_unit}, available ${product.available_stock} ${product.sales_unit}.`
          );
        }

        const price =
          item.unit_price !== undefined && item.unit_price !== '' ? Number(item.unit_price) : product.selling_price;
        const totalAmount = roundPrecision(qty * price, 2);
        const remainingStock = roundPrecision(Math.max(0, product.available_stock - qty), 4);

        db.prepare("UPDATE trader_products SET available_stock = ?, updated_at = datetime('now') WHERE id = ?").run(
          remainingStock,
          product.id
        );

        if (product.item_type === 'FACTORY' && product.factory_food_item_id) {
          db.prepare(
            "UPDATE factory_food_items SET available_stock = ?, updated_at = datetime('now') WHERE id = ?"
          ).run(remainingStock, product.factory_food_item_id);
        }

        if (product.item_type === 'RAW_MATERIAL' && product.raw_material_id) {
          const mat = getEnrichedMaterialById(product.raw_material_id);
          if (mat) {
            const baseDelta = convertUnit(qty, product.sales_unit, mat.base_unit, mat.density_g_per_ml);
            const newMatBase = roundPrecision(Math.max(0, mat.current_stock_base - baseDelta), 6);
            db.prepare(
              "UPDATE raw_materials SET current_stock_base = ?, updated_at = datetime('now') WHERE id = ?"
            ).run(newMatBase, mat.id);
            db.prepare(
              `INSERT INTO stock_transactions (
                raw_material_id, tx_type, input_qty, input_unit, base_qty_delta, balance_after_base,
                currency, reference, notes
              ) VALUES (?, 'ADJUSTMENT_OUT', ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              mat.id,
              qty,
              product.sales_unit,
              -baseDelta,
              newMatBase,
              mat.currency,
              `FR-${franchise.id}`,
              `Sold to ${franchise.name} via Inventory Trader`
            );
          }
        }

        const ins = db
          .prepare(
            `INSERT INTO franchise_purchases (
              franchise_id, trader_product_id, quantity, unit, unit_price, total_amount,
              remaining_stock, currency, order_status, purchase_date, created_by, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Completed', ?, ?, ?)`
          )
          .run(
            franchise.id,
            product.id,
            qty,
            product.sales_unit,
            price,
            totalAmount,
            remainingStock,
            product.currency,
            pDate,
            userLabel,
            String(notes || '')
          );

        db.prepare(
          `INSERT INTO product_stock_movements (
            trader_product_id, movement_type, quantity_delta, balance_after, reference, notes
          ) VALUES (?, 'FRANCHISE_SALE', ?, ?, ?, ?)`
        ).run(
          product.id,
          -qty,
          remainingStock,
          `FR-${franchise.id}`,
          `Purchased by ${franchise.name} (${userLabel})`
        );

        createdPurchases.push(
          db.prepare('SELECT * FROM franchise_purchases WHERE id = ?').get(Number(ins.lastInsertRowid))
        );
      }

      db.exec('COMMIT');
      res.status(201).json({ purchases: createdPurchases });
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/purchases', (req, res) => {
  try {
    const { franchise_id, trader_product_id, quantity, unit_price, purchase_date, notes } = req.body;
    const qty = Number(quantity);
    if (!franchise_id) return res.status(400).json({ error: 'Please select a franchise outlet.' });
    if (!trader_product_id) return res.status(400).json({ error: 'Please select a product.' });
    if (!Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Purchase quantity must be greater than 0.' });
    }

    const franchise = db.prepare('SELECT * FROM franchise_outlets WHERE id = ?').get(Number(franchise_id)) as any;
    if (!franchise) return res.status(404).json({ error: 'Franchise outlet not found.' });

    db.exec('BEGIN IMMEDIATE');
    try {
      const product = db
        .prepare('SELECT * FROM trader_products WHERE id = ?')
        .get(Number(trader_product_id)) as any;
      if (!product) throw new Error('Product not found in Inventory Trader.');

      if (product.available_stock + 1e-9 < qty) {
        throw new Error(
          `Insufficient stock for "${product.name}": requested ${qty} ${product.sales_unit}, available ${product.available_stock} ${product.sales_unit}.`
        );
      }

      const price = unit_price !== undefined && unit_price !== '' ? Number(unit_price) : product.selling_price;
      const totalAmount = roundPrecision(qty * price, 2);
      const remainingStock = roundPrecision(Math.max(0, product.available_stock - qty), 4);

      db.prepare("UPDATE trader_products SET available_stock = ?, updated_at = datetime('now') WHERE id = ?").run(
        remainingStock,
        product.id
      );

      if (product.item_type === 'FACTORY' && product.factory_food_item_id) {
        db.prepare(
          "UPDATE factory_food_items SET available_stock = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(remainingStock, product.factory_food_item_id);
      }

      const pDate = purchase_date ? `${purchase_date} 12:00:00` : new Date().toISOString().slice(0, 19).replace('T', ' ');
      const ins = db
        .prepare(
          `INSERT INTO franchise_purchases (
            franchise_id, trader_product_id, quantity, unit, unit_price, total_amount,
            remaining_stock, currency, purchase_date, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          franchise.id,
          product.id,
          qty,
          product.sales_unit,
          price,
          totalAmount,
          remainingStock,
          product.currency,
          pDate,
          String(notes || '')
        );

      db.prepare(
        `INSERT INTO product_stock_movements (
          trader_product_id, movement_type, quantity_delta, balance_after, reference, notes
        ) VALUES (?, 'FRANCHISE_SALE', ?, ?, ?, ?)`
      ).run(
        product.id,
        -qty,
        remainingStock,
        `FR-${franchise.id}`,
        `Purchased by ${franchise.name}`
      );

      db.exec('COMMIT');
      const created = db
        .prepare(
          `SELECT fp.*, fo.name as franchise_name, tp.name as product_name
           FROM franchise_purchases fp
           JOIN franchise_outlets fo ON fp.franchise_id = fo.id
           JOIN trader_products tp ON fp.trader_product_id = tp.id
           WHERE fp.id = ?`
        )
        .get(Number(ins.lastInsertRowid));
      res.status(201).json(created);
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/movements', (_req, res) => {
  try {
    const rows = db
      .prepare(
        `SELECT psm.*, tp.name as product_name, tp.item_type, tp.sales_unit
         FROM product_stock_movements psm
         JOIN trader_products tp ON psm.trader_product_id = tp.id
         ORDER BY psm.created_at DESC, psm.id DESC
         LIMIT 200`
      )
      .all();
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
