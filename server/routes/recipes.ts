import { Router } from 'express';
import { db } from '../db.ts';
import { getEnrichedMaterialById } from '../materialHelper.ts';
import { convertUnit, roundPrecision, UnitConversionError } from '../unitEngine.ts';

const router = Router();

function enrichRecipe(recipe: any) {
  const ingRows = db
    .prepare('SELECT * FROM recipe_ingredients WHERE recipe_id = ? ORDER BY id ASC')
    .all(recipe.id) as any[];

  let totalCost = 0;
  const ingredients = ingRows.map((ing) => {
    const mat = getEnrichedMaterialById(ing.raw_material_id);
    if (!mat) {
      return {
        ...ing,
        raw_material_name: 'Unknown Material',
        cost: 0,
        currency: 'INR',
        available_in_unit: 0,
      };
    }

    // Convert ingredient quantity into material's consumption unit if different, then multiply by cost_per_consumption_unit
    let qtyInMatConsUnit = ing.quantity;
    try {
      qtyInMatConsUnit = convertUnit(
        ing.quantity,
        ing.consumption_unit,
        mat.consumption_unit,
        mat.density_g_per_ml
      );
    } catch {
      qtyInMatConsUnit = ing.quantity;
    }

    const cost = roundPrecision(qtyInMatConsUnit * mat.cost_per_consumption_unit, 4);
    totalCost = roundPrecision(totalCost + cost, 4);

    let availableInIngUnit = 0;
    try {
      availableInIngUnit = convertUnit(
        mat.current_stock_base,
        mat.base_unit,
        ing.consumption_unit,
        mat.density_g_per_ml
      );
    } catch {
      availableInIngUnit = mat.available_consumption_qty;
    }

    return {
      ...ing,
      raw_material_name: mat.name,
      raw_material_image: mat.image_url,
      cost: roundPrecision(cost, 2),
      unit_cost: mat.cost_per_consumption_unit,
      currency: mat.currency,
      available_in_unit: availableInIngUnit,
      is_sufficient: availableInIngUnit >= ing.quantity,
    };
  });

  const servingSize = recipe.serving_size > 0 ? recipe.serving_size : 1;
  const costPerServing = roundPrecision(totalCost / servingSize, 2);

  return {
    ...recipe,
    ingredients,
    total_cost: roundPrecision(totalCost, 2),
    cost_per_serving: costPerServing,
  };
}

router.get('/', (_req, res) => {
  try {
    const recipes = db.prepare('SELECT * FROM recipes ORDER BY id DESC').all();
    res.json(recipes.map(enrichRecipe));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', (req, res) => {
  try {
    const recipe = db.prepare('SELECT * FROM recipes WHERE id = ?').get(Number(req.params.id));
    if (!recipe) return res.status(404).json({ error: 'Recipe not found' });
    res.json(enrichRecipe(recipe));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function resolveOrCreateIngredientMaterial(ing: any): number {
  if (ing.raw_material_id) {
    return Number(ing.raw_material_id);
  }
  const customName = String(ing.custom_name || '').trim();
  if (!customName) {
    throw new UnitConversionError('Each ingredient must have a raw material or ingredient name.');
  }
  const existing = db
    .prepare('SELECT id FROM raw_materials WHERE LOWER(name) = LOWER(?)')
    .get(customName) as { id: number } | undefined;
  if (existing) return existing.id;

  const unit = String(ing.consumption_unit || 'G');
  const unitCost = Number(ing.unit_cost || 0);
  const res = db
    .prepare(
      `INSERT INTO raw_materials (
        name, description, status, purchase_unit_name, purchase_quantity_default,
        conversion_qty, conversion_unit, consumption_unit, display_mode,
        current_stock_base, min_stock_base, avg_purchase_price, currency
      ) VALUES (?, ?, 'Active', ?, 1, 1, ?, ?, 'BASE_ONLY', 0, 0, ?, 'INR')`
    )
    .run(customName, 'Added from recipe', unit, unit, unit, unitCost);
  return Number(res.lastInsertRowid);
}

router.post('/', (req, res) => {
  try {
    const { name, image_url, category, description, serving_size, serving_unit, status, ingredients } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Recipe name is required.' });
    }
    if (!Array.isArray(ingredients) || ingredients.length === 0) {
      return res.status(400).json({ error: 'At least one ingredient is required.' });
    }

    // Resolve/validate all ingredient units against raw materials
    const resolvedIngredients = ingredients.map((ing: any) => {
      const matId = resolveOrCreateIngredientMaterial(ing);
      const mat = getEnrichedMaterialById(matId);
      if (!mat) {
        throw new Error(`Invalid raw material ID: ${matId}`);
      }
      convertUnit(Number(ing.quantity), ing.consumption_unit, mat.consumption_unit, mat.density_g_per_ml);
      return {
        raw_material_id: matId,
        quantity: Number(ing.quantity),
        consumption_unit: String(ing.consumption_unit),
        notes: String(ing.notes || ''),
      };
    });

    const rRes = db
      .prepare(
        `INSERT INTO recipes (name, image_url, category, description, serving_size, serving_unit, status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(name).trim(),
        String(image_url || ''),
        String(category || 'General'),
        String(description || ''),
        Number(serving_size) > 0 ? Number(serving_size) : 1,
        String(serving_unit || 'Serving'),
        status === 'Inactive' ? 'Inactive' : 'Active'
      );

    const recipeId = Number(rRes.lastInsertRowid);
    const insertIng = db.prepare(
      'INSERT INTO recipe_ingredients (recipe_id, raw_material_id, quantity, consumption_unit, notes) VALUES (?, ?, ?, ?, ?)'
    );

    for (const ing of resolvedIngredients) {
      insertIng.run(recipeId, ing.raw_material_id, ing.quantity, ing.consumption_unit, ing.notes);
    }

    const created = db.prepare('SELECT * FROM recipes WHERE id = ?').get(recipeId);
    res.status(201).json(enrichRecipe(created));
  } catch (err: any) {
    if (err instanceof UnitConversionError) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM recipes WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Recipe not found' });

    const { name, image_url, category, description, serving_size, serving_unit, status, ingredients } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Recipe name is required.' });
    }
    if (!Array.isArray(ingredients) || ingredients.length === 0) {
      return res.status(400).json({ error: 'At least one ingredient is required.' });
    }

    const resolvedIngredients = ingredients.map((ing: any) => {
      const matId = resolveOrCreateIngredientMaterial(ing);
      const mat = getEnrichedMaterialById(matId);
      if (!mat) {
        throw new Error(`Invalid raw material ID: ${matId}`);
      }
      convertUnit(Number(ing.quantity), ing.consumption_unit, mat.consumption_unit, mat.density_g_per_ml);
      return {
        raw_material_id: matId,
        quantity: Number(ing.quantity),
        consumption_unit: String(ing.consumption_unit),
        notes: String(ing.notes || ''),
      };
    });

    db.prepare(
      `UPDATE recipes SET name = ?, image_url = ?, category = ?, description = ?,
       serving_size = ?, serving_unit = ?, status = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(
      String(name).trim(),
      String(image_url || ''),
      String(category || 'General'),
      String(description || ''),
      Number(serving_size) > 0 ? Number(serving_size) : 1,
      String(serving_unit || 'Serving'),
      status === 'Inactive' ? 'Inactive' : 'Active',
      id
    );

    db.prepare('DELETE FROM recipe_ingredients WHERE recipe_id = ?').run(id);
    const insertIng = db.prepare(
      'INSERT INTO recipe_ingredients (recipe_id, raw_material_id, quantity, consumption_unit, notes) VALUES (?, ?, ?, ?, ?)'
    );
    for (const ing of resolvedIngredients) {
      insertIng.run(id, ing.raw_material_id, ing.quantity, ing.consumption_unit, ing.notes);
    }

    const updated = db.prepare('SELECT * FROM recipes WHERE id = ?').get(id);
    res.json(enrichRecipe(updated));
  } catch (err: any) {
    if (err instanceof UnitConversionError) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const info = db.prepare('DELETE FROM recipes WHERE id = ?').run(Number(req.params.id));
    if (info.changes === 0) return res.status(404).json({ error: 'Recipe not found' });
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Calculate required raw material consumption for N servings (does NOT deduct stock)
router.post('/:id/calculate', (req, res) => {
  try {
    const id = Number(req.params.id);
    const recipeRow = db.prepare('SELECT * FROM recipes WHERE id = ?').get(id);
    if (!recipeRow) return res.status(404).json({ error: 'Recipe not found' });

    const enriched = enrichRecipe(recipeRow);
    const targetServings = Number(req.body.servings) > 0 ? Number(req.body.servings) : enriched.serving_size;
    const multiplier = targetServings / (enriched.serving_size > 0 ? enriched.serving_size : 1);

    const requirements = enriched.ingredients.map((ing: any) => {
      const requiredQty = roundPrecision(ing.quantity * multiplier, 3);
      const estimatedCost = roundPrecision(ing.cost * multiplier, 2);
      return {
        raw_material_id: ing.raw_material_id,
        raw_material_name: ing.raw_material_name,
        required_qty: requiredQty,
        consumption_unit: ing.consumption_unit,
        available_in_unit: ing.available_in_unit,
        sufficient: ing.available_in_unit >= requiredQty,
        estimated_cost: estimatedCost,
        currency: ing.currency,
      };
    });

    res.json({
      recipe_id: id,
      recipe_name: enriched.name,
      target_servings: targetServings,
      total_estimated_cost: roundPrecision(enriched.total_cost * multiplier, 2),
      requirements,
      deducted: false,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
