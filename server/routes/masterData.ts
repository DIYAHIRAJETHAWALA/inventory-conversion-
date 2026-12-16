import { Router } from 'express';
import { db } from '../db.ts';

const router = Router();

// --- CATEGORIES ---
router.get('/categories', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM raw_materials rm WHERE rm.category_id = c.id) as material_count
       FROM categories c ORDER BY c.name ASC`
    )
    .all();
  res.json(rows);
});

router.post('/categories', (req, res) => {
  try {
    const { name, description, color } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Category name is required.' });
    const r = db
      .prepare('INSERT INTO categories (name, description, color) VALUES (?, ?, ?)')
      .run(String(name).trim(), String(description || ''), String(color || '#17213B'));
    res.status(201).json(db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(r.lastInsertRowid)));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/categories/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, description, color } = req.body;
    db.prepare('UPDATE categories SET name = ?, description = ?, color = ? WHERE id = ?').run(
      String(name || '').trim(),
      String(description || ''),
      String(color || '#17213B'),
      id
    );
    res.json(db.prepare('SELECT * FROM categories WHERE id = ?').get(id));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/categories/:id', (req, res) => {
  db.prepare('DELETE FROM categories WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

// --- UNITS OF MEASURE ---
router.get('/units', (_req, res) => {
  const rows = db.prepare('SELECT * FROM units_of_measure ORDER BY is_standard DESC, name ASC').all();
  res.json(rows);
});

router.post('/units', (req, res) => {
  try {
    const { name, symbol, family, description } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Unit name is required.' });
    const r = db
      .prepare('INSERT INTO units_of_measure (name, symbol, family, is_standard, description) VALUES (?, ?, ?, 0, ?)')
      .run(String(name).trim(), String(symbol || name).trim(), String(family || 'packaging'), String(description || ''));
    res.status(201).json(db.prepare('SELECT * FROM units_of_measure WHERE id = ?').get(Number(r.lastInsertRowid)));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/units/:id', (req, res) => {
  db.prepare('DELETE FROM units_of_measure WHERE id = ? AND is_standard = 0').run(Number(req.params.id));
  res.json({ deleted: true });
});

// --- MENU PRODUCTS ---
router.get('/products', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT mp.*, r.name as recipe_name
       FROM menu_products mp
       LEFT JOIN recipes r ON mp.recipe_id = r.id
       ORDER BY mp.id DESC`
    )
    .all();
  res.json(rows);
});

router.post('/products', (req, res) => {
  try {
    const { name, sku, category, recipe_id, selling_price, currency, status } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Product name is required.' });
    const r = db
      .prepare(
        'INSERT INTO menu_products (name, sku, category, recipe_id, selling_price, currency, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        String(name).trim(),
        String(sku || `SKU-${Date.now().toString().slice(-4)}`).trim(),
        String(category || 'General'),
        recipe_id ? Number(recipe_id) : null,
        Number(selling_price || 0),
        currency === 'USD' ? 'USD' : 'INR',
        status === 'Inactive' ? 'Inactive' : 'Active'
      );
    res.status(201).json(db.prepare('SELECT * FROM menu_products WHERE id = ?').get(Number(r.lastInsertRowid)));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/products/:id', (req, res) => {
  db.prepare('DELETE FROM menu_products WHERE id = ?').run(Number(req.params.id));
  res.json({ deleted: true });
});

// --- FRANCHISE OUTLETS ---
router.get('/outlets', (_req, res) => {
  res.json(db.prepare('SELECT * FROM franchise_outlets ORDER BY id ASC').all());
});

router.post('/outlets', (req, res) => {
  const { name, city, manager, status, daily_orders, stock_health } = req.body;
  const r = db
    .prepare('INSERT INTO franchise_outlets (name, city, manager, status, daily_orders, stock_health) VALUES (?, ?, ?, ?, ?, ?)')
    .run(
      String(name || '').trim(),
      String(city || '').trim(),
      String(manager || '').trim(),
      status || 'Active',
      Number(daily_orders || 0),
      Number(stock_health || 100)
    );
  res.status(201).json(db.prepare('SELECT * FROM franchise_outlets WHERE id = ?').get(Number(r.lastInsertRowid)));
});

export default router;
