import { Router } from 'express';
import { db } from '../db.ts';
import {
  getAllEnrichedMaterials,
  getEnrichedMaterialById,
  RawMaterialRow,
  syncRawMaterialToTrader,
} from '../materialHelper.ts';
import {
  calculatePurchaseEquivalent,
  convertUnit,
  getMaterialBaseUnit,
  roundPrecision,
  UnitConversionError,
  validateMaterialUnitConfig,
} from '../unitEngine.ts';

const router = Router();

router.get('/', (req, res) => {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
    const status = String(req.query.status || '').trim();

    let materials = getAllEnrichedMaterials();
    if (search) {
      materials = materials.filter(
        (m) =>
          m.name.toLowerCase().includes(search) ||
          (m.category_name || '').toLowerCase().includes(search) ||
          m.purchase_unit_name.toLowerCase().includes(search)
      );
    }
    if (categoryId) {
      materials = materials.filter((m) => m.category_id === categoryId);
    }
    if (status && status !== 'All') {
      materials = materials.filter((m) => m.status === status);
    }
    res.json(materials);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const material = getEnrichedMaterialById(id);
    if (!material) {
      return res.status(404).json({ error: 'Raw material not found' });
    }

    const batches = db
      .prepare(
        `SELECT pb.*, s.name as supplier_name
         FROM purchase_batches pb
         LEFT JOIN suppliers s ON pb.supplier_id = s.id
         WHERE pb.raw_material_id = ?
         ORDER BY pb.received_at DESC, pb.id DESC`
      )
      .all(id);

    const transactions = db
      .prepare(
        `SELECT * FROM stock_transactions
         WHERE raw_material_id = ?
         ORDER BY created_at DESC, id DESC
         LIMIT 50`
      )
      .all(id);

    res.json({ material, batches, transactions });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', (req, res) => {
  try {
    const b = req.body;
    if (!b.name || !String(b.name).trim()) {
      return res.status(400).json({ error: 'Raw Material Name is required.' });
    }

    const config = {
      purchaseUnitName: String(b.purchase_unit_name || '').trim(),
      conversionQty: Number(b.conversion_qty),
      conversionUnit: b.conversion_unit,
      consumptionUnit: b.consumption_unit,
      displayMode: b.display_mode || 'PACK_AND_TOTAL',
      displayUnit: b.display_unit || null,
      displayPackName: b.display_pack_name ? String(b.display_pack_name).trim() : null,
      displayPackQty: b.display_pack_qty ? Number(b.display_pack_qty) : null,
      densityGPerMl: b.density_g_per_ml ? Number(b.density_g_per_ml) : null,
    };

    validateMaterialUnitConfig(config);

    const purchaseQty = Number(b.purchase_quantity || 0);
    if (!Number.isFinite(purchaseQty) || purchaseQty < 0) {
      return res.status(400).json({ error: 'Purchase Quantity must be 0 or greater.' });
    }

    const eq = calculatePurchaseEquivalent(purchaseQty, config);
    const explicitStockInput =
      b.stock_quantity !== undefined && b.stock_quantity !== '' && Number(b.stock_quantity) >= 0
        ? convertUnit(Number(b.stock_quantity), config.conversionUnit, getMaterialBaseUnit(config.conversionUnit), config.densityGPerMl)
        : eq.baseUnitQty;
    const minStockInput = Number(b.min_stock_level || 0);
    const minStockUnit = b.min_stock_unit || config.conversionUnit;
    const baseUnit = getMaterialBaseUnit(config.conversionUnit);

    let minStockBase = 0;
    if (minStockInput > 0) {
      if (minStockUnit === config.purchaseUnitName) {
        minStockBase = calculatePurchaseEquivalent(minStockInput, config).baseUnitQty;
      } else {
        minStockBase = convertUnit(minStockInput, minStockUnit, baseUnit, config.densityGPerMl);
      }
    }

    const avgPrice = Number(b.avg_purchase_price ?? b.purchase_price ?? 0);
    const purchasePrice = Number(b.purchase_price ?? avgPrice ?? 0);
    const currency = b.currency === 'USD' ? 'USD' : 'INR';

    const insertRes = db
      .prepare(
        `INSERT INTO raw_materials (
          name, description, image_url, category_id, supplier_id, status,
          purchase_unit_name, purchase_quantity_default, conversion_qty, conversion_unit,
          consumption_unit, sales_unit, production_info, display_mode, display_unit, display_pack_name, display_pack_qty,
          density_g_per_ml, current_stock_base, min_stock_base,
          avg_purchase_price, currency, active_hours
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(b.name).trim(),
        String(b.description || ''),
        String(b.image_url || ''),
        b.category_id ? Number(b.category_id) : null,
        b.supplier_id ? Number(b.supplier_id) : null,
        b.status === 'Inactive' ? 'Inactive' : 'Active',
        config.purchaseUnitName,
        purchaseQty || 1,
        config.conversionQty,
        config.conversionUnit,
        config.consumptionUnit,
        String(b.sales_unit || config.consumptionUnit),
        String(b.production_info || ''),
        config.displayMode,
        config.displayUnit,
        config.displayPackName,
        config.displayPackQty,
        config.densityGPerMl,
        explicitStockInput,
        minStockBase,
        avgPrice,
        currency,
        String(b.active_hours || '')
      );

    const materialId = Number(insertRes.lastInsertRowid);

    // If initial purchase quantity > 0, record batch & stock ledger entry
    if (purchaseQty > 0) {
      const batchCode = `BATCH-${materialId}-${Date.now().toString().slice(-5)}`;
      const totalCost = roundPrecision(purchaseQty * purchasePrice, 2);
      const batchRes = db
        .prepare(
          `INSERT INTO purchase_batches (
            raw_material_id, supplier_id, batch_code, purchase_qty, purchase_unit_name,
            base_qty_received, base_qty_remaining, unit_price, total_cost, currency, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          materialId,
          b.supplier_id ? Number(b.supplier_id) : null,
          batchCode,
          purchaseQty,
          config.purchaseUnitName,
          eq.baseUnitQty,
          eq.baseUnitQty,
          purchasePrice,
          totalCost,
          currency,
          `Initial purchase: ${purchaseQty} ${config.purchaseUnitName} = ${eq.conversionUnitQty} ${config.conversionUnit}`
        );

      db.prepare(
        `INSERT INTO stock_transactions (
          raw_material_id, batch_id, tx_type, input_qty, input_unit,
          base_qty_delta, balance_after_base, unit_cost, total_cost, currency, reference, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        materialId,
        Number(batchRes.lastInsertRowid),
        'PURCHASE',
        purchaseQty,
        config.purchaseUnitName,
        eq.baseUnitQty,
        eq.baseUnitQty,
        purchasePrice,
        totalCost,
        currency,
        batchCode,
        `${purchaseQty} ${config.purchaseUnitName} (${eq.conversionUnitQty} ${config.conversionUnit})`
      );
    }

    syncRawMaterialToTrader(materialId);
    const created = getEnrichedMaterialById(materialId);
    res.status(201).json(created);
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
    const existing = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(id) as unknown as RawMaterialRow | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Raw material not found' });
    }

    const b = req.body;
    const config = {
      purchaseUnitName: String(b.purchase_unit_name ?? existing.purchase_unit_name).trim(),
      conversionQty: Number(b.conversion_qty ?? existing.conversion_qty),
      conversionUnit: b.conversion_unit ?? existing.conversion_unit,
      consumptionUnit: b.consumption_unit ?? existing.consumption_unit,
      displayMode: b.display_mode ?? existing.display_mode,
      displayUnit: b.display_unit !== undefined ? b.display_unit : existing.display_unit,
      displayPackName: b.display_pack_name !== undefined ? b.display_pack_name : existing.display_pack_name,
      displayPackQty: b.display_pack_qty !== undefined ? (b.display_pack_qty ? Number(b.display_pack_qty) : null) : existing.display_pack_qty,
      densityGPerMl: b.density_g_per_ml !== undefined ? (b.density_g_per_ml ? Number(b.density_g_per_ml) : null) : existing.density_g_per_ml,
    };

    validateMaterialUnitConfig(config);

    let minStockBase = existing.min_stock_base;
    if (b.min_stock_level !== undefined) {
      const minInput = Number(b.min_stock_level);
      const minUnit = b.min_stock_unit || config.conversionUnit;
      const baseUnit = getMaterialBaseUnit(config.conversionUnit);
      if (minUnit === config.purchaseUnitName) {
        minStockBase = calculatePurchaseEquivalent(minInput, config).baseUnitQty;
      } else {
        minStockBase = convertUnit(minInput, minUnit, baseUnit, config.densityGPerMl);
      }
    }

    db.prepare(
      `UPDATE raw_materials SET
        name = ?, description = ?, image_url = ?, category_id = ?, supplier_id = ?, status = ?,
        purchase_unit_name = ?, purchase_quantity_default = ?, conversion_qty = ?, conversion_unit = ?,
        consumption_unit = ?, display_mode = ?, display_unit = ?, display_pack_name = ?, display_pack_qty = ?, density_g_per_ml = ?, min_stock_base = ?,
        avg_purchase_price = ?, currency = ?, active_hours = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      String(b.name ?? existing.name).trim(),
      String(b.description ?? existing.description),
      String(b.image_url ?? existing.image_url),
      b.category_id !== undefined ? (b.category_id ? Number(b.category_id) : null) : existing.category_id,
      b.supplier_id !== undefined ? (b.supplier_id ? Number(b.supplier_id) : null) : existing.supplier_id,
      b.status ?? existing.status,
      config.purchaseUnitName,
      Number(b.purchase_quantity_default ?? existing.purchase_quantity_default),
      config.conversionQty,
      config.conversionUnit,
      config.consumptionUnit,
      config.displayMode,
      config.displayUnit,
      config.displayPackName,
      config.displayPackQty,
      config.densityGPerMl,
      minStockBase,
      Number(b.avg_purchase_price ?? existing.avg_purchase_price),
      b.currency ?? existing.currency,
      String(b.active_hours ?? existing.active_hours),
      id
    );

    syncRawMaterialToTrader(id);
    res.json(getEnrichedMaterialById(id));
  } catch (err: any) {
    if (err instanceof UnitConversionError) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
});

router.delete('/', (_req, res) => {
  try {
    db.prepare('DELETE FROM trader_products WHERE raw_material_id IS NOT NULL').run();
    db.prepare('DELETE FROM raw_materials').run();
    res.json({ deletedAll: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM trader_products WHERE raw_material_id = ?').run(id);
    const info = db.prepare('DELETE FROM raw_materials WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ error: 'Raw material not found' });
    }
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Stock adjustment or direct purchase intake
router.post('/:id/adjust', (req, res) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(id) as unknown as RawMaterialRow | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Raw material not found' });
    }

    const { tx_type, quantity, unit, unit_price, reference, notes, expiry_date } = req.body;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Quantity must be greater than 0.' });
    }

    const config = {
      purchaseUnitName: existing.purchase_unit_name,
      conversionQty: existing.conversion_qty,
      conversionUnit: existing.conversion_unit,
      consumptionUnit: existing.consumption_unit,
      displayMode: existing.display_mode,
      densityGPerMl: existing.density_g_per_ml,
    };

    const baseUnit = getMaterialBaseUnit(existing.conversion_unit);
    let baseDeltaMag = 0;

    if (unit === existing.purchase_unit_name) {
      baseDeltaMag = calculatePurchaseEquivalent(qty, config).baseUnitQty;
    } else {
      baseDeltaMag = convertUnit(qty, unit, baseUnit, existing.density_g_per_ml);
    }

    const isOutbound = tx_type === 'ADJUSTMENT_OUT' || tx_type === 'CONSUMPTION' || tx_type === 'WASTAGE';
    const baseDelta = isOutbound ? -baseDeltaMag : baseDeltaMag;
    const newBalance = roundPrecision(existing.current_stock_base + baseDelta, 6);

    if (newBalance < 0) {
      return res.status(400).json({
        error: `Insufficient stock. Available: ${roundPrecision(existing.current_stock_base, 4)} ${baseUnit}, requested deduction: ${roundPrecision(baseDeltaMag, 4)} ${baseUnit}.`,
      });
    }

    let batchId: number | null = null;
    const price = Number(unit_price ?? existing.avg_purchase_price);

    if (tx_type === 'PURCHASE' || tx_type === 'ADJUSTMENT_IN') {
      const batchCode = reference || `BATCH-${id}-${Date.now().toString().slice(-5)}`;
      const totalCost = unit === existing.purchase_unit_name ? roundPrecision(qty * price, 2) : 0;
      const bRes = db
        .prepare(
          `INSERT INTO purchase_batches (
            raw_material_id, supplier_id, batch_code, purchase_qty, purchase_unit_name,
            base_qty_received, base_qty_remaining, unit_price, total_cost, currency, expiry_date, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          existing.supplier_id,
          batchCode,
          qty,
          unit,
          baseDeltaMag,
          baseDeltaMag,
          price,
          totalCost,
          existing.currency,
          String(expiry_date || ''),
          notes || `${tx_type} intake`
        );
      batchId = Number(bRes.lastInsertRowid);
    }

    db.prepare("UPDATE raw_materials SET current_stock_base = ?, updated_at = datetime('now') WHERE id = ?").run(
      newBalance,
      id
    );

    db.prepare(
      `INSERT INTO stock_transactions (
        raw_material_id, batch_id, tx_type, input_qty, input_unit,
        base_qty_delta, balance_after_base, unit_cost, total_cost, currency, reference, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      batchId,
      tx_type || 'ADJUSTMENT_IN',
      qty,
      unit,
      baseDelta,
      newBalance,
      price,
      unit === existing.purchase_unit_name ? roundPrecision(qty * price, 2) : 0,
      existing.currency,
      reference || '',
      notes || ''
    );

    syncRawMaterialToTrader(id);
    res.json(getEnrichedMaterialById(id));
  } catch (err: any) {
    if (err instanceof UnitConversionError) {
      return res.status(400).json({ error: err.message });
    }
    res.status(500).json({ error: err.message });
  }
});

export default router;
