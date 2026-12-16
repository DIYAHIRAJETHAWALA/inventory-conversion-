import { Router } from 'express';
import { db } from '../db.ts';
import { getEnrichedMaterialById, syncRawMaterialToTrader } from '../materialHelper.ts';
import { convertUnit, roundPrecision, UnitConversionError } from '../unitEngine.ts';

const router = Router();

function enrichFactoryItem(item: any) {
  const ingRows = db
    .prepare(
      `SELECT ffi.*, rm.name as raw_material_name, rm.current_stock_base, rm.conversion_unit, rm.consumption_unit
       FROM factory_food_ingredients ffi
       JOIN raw_materials rm ON ffi.raw_material_id = rm.id
       WHERE ffi.food_item_id = ?
       ORDER BY ffi.id ASC`
    )
    .all(item.id) as any[];

  const ingredients = ingRows.map((ing) => {
    const mat = getEnrichedMaterialById(ing.raw_material_id);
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

  const logs = db
    .prepare('SELECT * FROM factory_production_logs WHERE food_item_id = ? ORDER BY produced_at DESC, id DESC LIMIT 20')
    .all(item.id);

  return {
    ...item,
    total_recipe_cost: totalRecipeCost,
    ingredients,
    production_logs: logs,
  };
}

router.get('/', (_req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM factory_food_items ORDER BY id DESC').all();
    res.json(rows.map(enrichFactoryItem));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function resolveOrCreateFactoryMaterial(ing: any): number {
  if (ing.raw_material_id) {
    return Number(ing.raw_material_id);
  }
  const customName = String(ing.custom_name || '').trim();
  if (!customName) {
    throw new UnitConversionError('Each ingredient must have a raw material or custom ingredient name.');
  }
  const existing = db
    .prepare('SELECT id FROM raw_materials WHERE LOWER(name) = LOWER(?)')
    .get(customName) as { id: number } | undefined;
  if (existing) return existing.id;

  const unit = String(ing.unit || 'G');
  const res = db
    .prepare(
      `INSERT INTO raw_materials (
        name, description, status, purchase_unit_name, purchase_quantity_default,
        conversion_qty, conversion_unit, consumption_unit, sales_unit, display_mode,
        current_stock_base, min_stock_base, avg_purchase_price, currency
      ) VALUES (?, 'Added from factory recipe', 'Active', ?, 1, 1, ?, ?, ?, 'BASE_ONLY', 0, 0, 0, 'INR')`
    )
    .run(customName, unit, unit, unit, unit);
  return Number(res.lastInsertRowid);
}

router.post('/', (req, res) => {
  try {
    const { name, category, image_url, unit, cost_price, selling_price, currency, notes, ingredients } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Food item name is required.' });
    }
    if (!Array.isArray(ingredients) || ingredients.length === 0) {
      return res.status(400).json({ error: 'At least one recipe ingredient is required.' });
    }

    // Resolve & validate all ingredients
    const resolvedIngredients = ingredients.map((ing: any) => {
      const matId = resolveOrCreateFactoryMaterial(ing);
      const mat = getEnrichedMaterialById(matId);
      if (!mat) {
        throw new Error(`Raw material #${matId} not found.`);
      }
      if (!Number(ing.quantity) || Number(ing.quantity) <= 0) {
        throw new Error(`Ingredient "${mat.name}" quantity must be > 0.`);
      }
      convertUnit(Number(ing.quantity), String(ing.unit), mat.base_unit, mat.density_g_per_ml);
      return {
        raw_material_id: matId,
        quantity: Number(ing.quantity),
        unit: String(ing.unit),
      };
    });

    db.exec('BEGIN IMMEDIATE');
    try {
      const insertItem = db
        .prepare(
          `INSERT INTO factory_food_items (name, category, image_url, unit, available_stock, cost_price, selling_price, currency, notes, status)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, 'Active')`
        )
        .run(
          String(name).trim(),
          String(category || 'Factory Food').trim(),
          String(image_url || ''),
          String(unit || 'Pieces').trim(),
          Number(cost_price || 0),
          Number(selling_price || 0),
          currency === 'USD' ? 'USD' : 'INR',
          String(notes || '')
        );

      const foodItemId = Number(insertItem.lastInsertRowid);
      const insertIng = db.prepare(
        'INSERT INTO factory_food_ingredients (food_item_id, raw_material_id, quantity, unit) VALUES (?, ?, ?, ?)'
      );
      for (const ing of resolvedIngredients) {
        insertIng.run(foodItemId, ing.raw_material_id, ing.quantity, ing.unit);
      }

      // IMPORTANT: Do NOT insert into trader_products yet!
      // Factory-produced items appear in Inventory Trader ONLY after finished stock is produced.

      db.exec('COMMIT');
      const created = db.prepare('SELECT * FROM factory_food_items WHERE id = ?').get(foodItemId);
      res.status(201).json(enrichFactoryItem(created));
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err: any) {
    if (err instanceof UnitConversionError) {
      return res.status(400).json({ error: err.message });
    }
    if (String(err.message || '').includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: 'A factory food item with this name already exists.' });
    }
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM factory_food_items WHERE id = ?').get(id) as any;
    if (!existing) return res.status(404).json({ error: 'Factory food item not found.' });

    const { name, category, image_url, unit, cost_price, selling_price, currency, notes, ingredients } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'Food item name is required.' });
    if (!Array.isArray(ingredients) || ingredients.length === 0) {
      return res.status(400).json({ error: 'At least one recipe ingredient is required.' });
    }

    const resolvedIngredients = ingredients.map((ing: any) => {
      const matId = resolveOrCreateFactoryMaterial(ing);
      const mat = getEnrichedMaterialById(matId);
      if (!mat) throw new Error(`Raw material #${matId} not found.`);
      convertUnit(Number(ing.quantity), String(ing.unit), mat.base_unit, mat.density_g_per_ml);
      return {
        raw_material_id: matId,
        quantity: Number(ing.quantity),
        unit: String(ing.unit),
      };
    });

    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare(
        `UPDATE factory_food_items SET name = ?, category = ?, image_url = ?, unit = ?, cost_price = ?, selling_price = ?, currency = ?, notes = ?, updated_at = datetime('now')
         WHERE id = ?`
      ).run(
        String(name).trim(),
        String(category || 'Factory Food').trim(),
        String(image_url ?? existing.image_url ?? ''),
        String(unit || 'Pieces').trim(),
        Number(cost_price ?? existing.cost_price ?? 0),
        Number(selling_price || 0),
        currency === 'USD' ? 'USD' : 'INR',
        String(notes || ''),
        id
      );

      db.prepare('DELETE FROM factory_food_ingredients WHERE food_item_id = ?').run(id);
      const insertIng = db.prepare(
        'INSERT INTO factory_food_ingredients (food_item_id, raw_material_id, quantity, unit) VALUES (?, ?, ?, ?)'
      );
      for (const ing of resolvedIngredients) {
        insertIng.run(id, ing.raw_material_id, ing.quantity, ing.unit);
      }

      db.prepare(
        `UPDATE trader_products SET name = ?, category = ?, image_url = ?, sales_unit = ?, selling_price = ?, currency = ?, updated_at = datetime('now')
         WHERE factory_food_item_id = ?`
      ).run(
        String(name).trim(),
        String(category || 'Factory Food').trim(),
        String(image_url ?? existing.image_url ?? ''),
        String(unit || 'Pieces').trim(),
        Number(selling_price || 0),
        currency === 'USD' ? 'USD' : 'INR',
        id
      );

      db.exec('COMMIT');
      const updated = db.prepare('SELECT * FROM factory_food_items WHERE id = ?').get(id);
      res.json(enrichFactoryItem(updated));
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err: any) {
    if (err instanceof UnitConversionError) return res.status(400).json({ error: err.message });
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const info = db.prepare('DELETE FROM factory_food_items WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ error: 'Factory food item not found.' });
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Produce N units -> deducts required raw materials in atomic transaction & syncs Inventory Trader stock
router.post('/:id/produce', (req, res) => {
  try {
    const id = Number(req.params.id);
    const qtyProduced = Number(req.body.quantity_produced);
    const notes = String(req.body.notes || '');
    const prodDate = req.body.production_date
      ? `${req.body.production_date} 12:00:00`
      : new Date().toISOString().slice(0, 19).replace('T', ' ');

    if (!Number.isFinite(qtyProduced) || qtyProduced <= 0) {
      return res.status(400).json({ error: 'Production quantity must be greater than 0.' });
    }

    const foodItem = db.prepare('SELECT * FROM factory_food_items WHERE id = ?').get(id) as any;
    if (!foodItem) return res.status(404).json({ error: 'Factory food item not found.' });

    const ingredients = db
      .prepare('SELECT * FROM factory_food_ingredients WHERE food_item_id = ?')
      .all(id) as any[];
    if (ingredients.length === 0) {
      return res.status(400).json({ error: 'Cannot produce: no recipe ingredients configured.' });
    }

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const ing of ingredients) {
        const mat = getEnrichedMaterialById(ing.raw_material_id);
        if (!mat) throw new Error(`Raw material #${ing.raw_material_id} not found.`);

        const totalRequiredInIngUnit = roundPrecision(ing.quantity * qtyProduced, 6);
        const requiredBase = convertUnit(
          totalRequiredInIngUnit,
          ing.unit,
          mat.base_unit,
          mat.density_g_per_ml
        );

        if (mat.current_stock_base + 1e-9 < requiredBase) {
          throw new Error(
            `Insufficient stock for "${mat.name}": need ${totalRequiredInIngUnit} ${ing.unit} (${roundPrecision(requiredBase, 4)} ${mat.base_unit}), available ${roundPrecision(mat.current_stock_base, 4)} ${mat.base_unit}.`
          );
        }

        const newMatStock = roundPrecision(Math.max(0, mat.current_stock_base - requiredBase), 6);
        db.prepare("UPDATE raw_materials SET current_stock_base = ?, updated_at = datetime('now') WHERE id = ?").run(
          newMatStock,
          mat.id
        );

        db.prepare(
          `INSERT INTO stock_transactions (
            raw_material_id, tx_type, input_qty, input_unit, base_qty_delta, balance_after_base,
            currency, reference, notes
          ) VALUES (?, 'CONSUMPTION', ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          mat.id,
          totalRequiredInIngUnit,
          ing.unit,
          -requiredBase,
          newMatStock,
          mat.currency,
          `PROD-${foodItem.id}`,
          `Produced ${qtyProduced} ${foodItem.unit} of ${foodItem.name}`
        );
        syncRawMaterialToTrader(mat.id);
      }

      const newFoodStock = roundPrecision(foodItem.available_stock + qtyProduced, 4);
      db.prepare(
        "UPDATE factory_food_items SET available_stock = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(newFoodStock, id);

      db.prepare(
        'INSERT INTO factory_production_logs (food_item_id, quantity_produced, notes, produced_at) VALUES (?, ?, ?, ?)'
      ).run(id, qtyProduced, notes, prodDate);

      // Sync to Inventory Trader (create row on first production, or update existing)
      const traderRow = db
        .prepare('SELECT id, available_stock FROM trader_products WHERE factory_food_item_id = ?')
        .get(id) as any;

      let traderProductId: number;
      let newTraderStock: number;

      if (traderRow) {
        traderProductId = traderRow.id;
        newTraderStock = roundPrecision(traderRow.available_stock + qtyProduced, 4);
        db.prepare(
          "UPDATE trader_products SET available_stock = ?, image_url = ?, selling_price = ?, updated_at = datetime('now') WHERE id = ?"
        ).run(newTraderStock, foodItem.image_url || '', foodItem.selling_price || 0, traderProductId);
      } else {
        newTraderStock = newFoodStock;
        const insTrader = db
          .prepare(
            `INSERT INTO trader_products (
              item_type, factory_food_item_id, name, category, image_url, purchase_unit, sales_unit,
              purchase_price, selling_price, currency, opening_stock, available_stock, supplier_name, description, status
            ) VALUES ('FACTORY', ?, ?, ?, ?, 'Factory Production', ?, ?, ?, ?, ?, ?, 'Factory', ?, 'Active')`
          )
          .run(
            id,
            foodItem.name,
            foodItem.category || 'Factory Food',
            foodItem.image_url || '',
            foodItem.unit || 'Pieces',
            foodItem.cost_price || 0,
            foodItem.selling_price || 0,
            foodItem.currency || 'INR',
            newTraderStock,
            newTraderStock,
            foodItem.notes || ''
          );
        traderProductId = Number(insTrader.lastInsertRowid);
      }

      db.prepare(
        `INSERT INTO product_stock_movements (
          trader_product_id, movement_type, quantity_delta, balance_after, reference, notes
        ) VALUES (?, 'PRODUCTION', ?, ?, ?, ?)`
      ).run(
        traderProductId,
        qtyProduced,
        newTraderStock,
        `PROD-${id}`,
        notes || `Factory production of ${qtyProduced} ${foodItem.unit}`
      );

      db.exec('COMMIT');
      const updated = db.prepare('SELECT * FROM factory_food_items WHERE id = ?').get(id);
      res.json(enrichFactoryItem(updated));
    } catch (innerErr) {
      db.exec('ROLLBACK');
      throw innerErr;
    }
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
