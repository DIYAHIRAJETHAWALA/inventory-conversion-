import { Router } from 'express';
import { db } from '../db.ts';
import { RawMaterialRow } from '../materialHelper.ts';
import { calculatePurchaseEquivalent, roundPrecision } from '../unitEngine.ts';

const router = Router();

function enrichPO(po: any) {
  const items = db
    .prepare(
      `SELECT poi.*, rm.name as raw_material_name, rm.consumption_unit, rm.display_mode
       FROM purchase_order_items poi
       JOIN raw_materials rm ON poi.raw_material_id = rm.id
       WHERE poi.po_id = ?`
    )
    .all(po.id);
  const supplier = po.supplier_id
    ? db.prepare('SELECT name FROM suppliers WHERE id = ?').get(po.supplier_id)
    : null;

  return {
    ...po,
    supplier_name: (supplier as any)?.name || 'Direct / Unassigned',
    items,
  };
}

router.get('/', (_req, res) => {
  try {
    const pos = db.prepare('SELECT * FROM purchase_orders ORDER BY id DESC').all();
    res.json(pos.map(enrichPO));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', (req, res) => {
  try {
    const { supplier_id, currency, expected_date, notes, items, status } = req.body;
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Purchase order must contain at least one item.' });
    }

    const poNumber = `PO-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    let totalAmount = 0;

    const preparedItems = items.map((item: any) => {
      const mat = db
        .prepare('SELECT * FROM raw_materials WHERE id = ?')
        .get(Number(item.raw_material_id)) as unknown as RawMaterialRow | undefined;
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

    const poRes = db
      .prepare(
        `INSERT INTO purchase_orders (po_number, supplier_id, status, currency, total_amount, expected_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        poNumber,
        supplier_id ? Number(supplier_id) : null,
        status === 'Draft' ? 'Draft' : 'Ordered',
        currency === 'USD' ? 'USD' : 'INR',
        totalAmount,
        String(expected_date || ''),
        String(notes || '')
      );

    const poId = Number(poRes.lastInsertRowid);
    const insertItem = db.prepare(
      `INSERT INTO purchase_order_items (
        po_id, raw_material_id, purchase_qty, purchase_unit_name,
        conversion_qty, conversion_unit, unit_price, line_total, base_qty_equivalent
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const it of preparedItems) {
      insertItem.run(
        poId,
        it.raw_material_id,
        it.purchase_qty,
        it.purchase_unit_name,
        it.conversion_qty,
        it.conversion_unit,
        it.unit_price,
        it.line_total,
        it.base_qty_equivalent
      );
    }

    const created = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(poId);
    res.status(201).json(enrichPO(created));
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Receive PO -> adds batches, updates raw_materials.current_stock_base & logs stock_transactions
router.post('/:id/receive', (req, res) => {
  try {
    const id = Number(req.params.id);
    const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id) as any;
    if (!po) return res.status(404).json({ error: 'Purchase order not found' });
    if (po.status === 'Received') {
      return res.status(400).json({ error: 'Purchase order is already received.' });
    }
    if (po.status === 'Cancelled') {
      return res.status(400).json({ error: 'Cancelled purchase order cannot be received.' });
    }

    const items = db.prepare('SELECT * FROM purchase_order_items WHERE po_id = ?').all(id) as any[];

    for (const item of items) {
      const mat = db
        .prepare('SELECT * FROM raw_materials WHERE id = ?')
        .get(item.raw_material_id) as unknown as RawMaterialRow;
      if (!mat) continue;

      const newStock = roundPrecision(mat.current_stock_base + item.base_qty_equivalent, 6);
      const batchCode = `${po.po_number}-M${mat.id}`;

      const batchRes = db
        .prepare(
          `INSERT INTO purchase_batches (
            raw_material_id, supplier_id, po_id, batch_code, purchase_qty, purchase_unit_name,
            base_qty_received, base_qty_remaining, unit_price, total_cost, currency, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          mat.id,
          po.supplier_id,
          po.id,
          batchCode,
          item.purchase_qty,
          item.purchase_unit_name,
          item.base_qty_equivalent,
          item.base_qty_equivalent,
          item.unit_price,
          item.line_total,
          po.currency,
          `Received via ${po.po_number}`
        );

      // Update weighted average price if material had stock, otherwise set directly
      const prevPacks = mat.conversion_qty > 0 ? mat.current_stock_base / mat.conversion_qty : 0;
      const totalPacks = prevPacks + item.purchase_qty;
      const newAvgPrice =
        totalPacks > 0
          ? roundPrecision(
              (prevPacks * mat.avg_purchase_price + item.purchase_qty * item.unit_price) / totalPacks,
              2
            )
          : item.unit_price;

      db.prepare(
        "UPDATE raw_materials SET current_stock_base = ?, avg_purchase_price = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(newStock, newAvgPrice, mat.id);

      db.prepare(
        `INSERT INTO stock_transactions (
          raw_material_id, batch_id, tx_type, input_qty, input_unit,
          base_qty_delta, balance_after_base, unit_cost, total_cost, currency, reference, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        mat.id,
        Number(batchRes.lastInsertRowid),
        'PURCHASE',
        item.purchase_qty,
        item.purchase_unit_name,
        item.base_qty_equivalent,
        newStock,
        item.unit_price,
        item.line_total,
        po.currency,
        po.po_number,
        `Received ${item.purchase_qty} ${item.purchase_unit_name} (${roundPrecision(item.purchase_qty * item.conversion_qty, 3)} ${item.conversion_unit})`
      );
    }

    db.prepare("UPDATE purchase_orders SET status = 'Received', received_at = datetime('now') WHERE id = ?").run(id);
    const updated = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    res.json(enrichPO(updated));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/cancel', (req, res) => {
  try {
    const id = Number(req.params.id);
    db.prepare("UPDATE purchase_orders SET status = 'Cancelled' WHERE id = ? AND status != 'Received'").run(id);
    const updated = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    res.json(enrichPO(updated));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    const info = db.prepare('DELETE FROM purchase_orders WHERE id = ?').run(id);
    if (info.changes === 0) return res.status(404).json({ error: 'Purchase order not found' });
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
