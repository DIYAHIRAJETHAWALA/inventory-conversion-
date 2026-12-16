import { Router } from 'express';
import { db } from '../db.ts';
import { getAllEnrichedMaterials } from '../materialHelper.ts';
import { roundPrecision } from '../unitEngine.ts';

const router = Router();

router.get('/dashboard', (_req, res) => {
  try {
    const materials = getAllEnrichedMaterials();
    const lowStockMaterials = materials.filter((m) => m.is_low_stock);
    const totalInventoryValue = roundPrecision(
      materials.reduce((sum, m) => sum + (m.stock_value || 0), 0),
      2
    );
    const activeMaterialsCount = materials.filter((m) => m.status === 'Active').length;
    const totalBatches = (
      db.prepare('SELECT COUNT(*) as cnt FROM purchase_batches WHERE base_qty_remaining > 0').get() as {
        cnt: number;
      }
    ).cnt;
    const openPOs = (
      db.prepare("SELECT COUNT(*) as cnt FROM purchase_orders WHERE status IN ('Draft', 'Ordered')").get() as {
        cnt: number;
      }
    ).cnt;
    const recipesCount = (db.prepare('SELECT COUNT(*) as cnt FROM recipes').get() as { cnt: number }).cnt;
    const suppliersCount = (db.prepare('SELECT COUNT(*) as cnt FROM suppliers').get() as { cnt: number }).cnt;
    const factoryItemsCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM factory_food_items').get() as { cnt: number }
    ).cnt;
    const directTradingCount = (
      db.prepare("SELECT COUNT(*) as cnt FROM trader_products WHERE item_type = 'DIRECT'").get() as {
        cnt: number;
      }
    ).cnt;
    const totalFinishedGoods = roundPrecision(
      (
        db.prepare('SELECT COALESCE(SUM(available_stock), 0) as s FROM trader_products').get() as {
          s: number;
        }
      ).s,
      2
    );
    const totalFranchisePurchases = (
      db.prepare('SELECT COUNT(*) as cnt FROM franchise_purchases').get() as { cnt: number }
    ).cnt;
    const totalFranchiseSalesAmount = roundPrecision(
      (
        db.prepare('SELECT COALESCE(SUM(total_amount), 0) as s FROM franchise_purchases').get() as {
          s: number;
        }
      ).s,
      2
    );

    const recentTransactions = db
      .prepare(
        `SELECT st.*, rm.name as raw_material_name, rm.conversion_unit
         FROM stock_transactions st
         JOIN raw_materials rm ON st.raw_material_id = rm.id
         ORDER BY st.created_at DESC, st.id DESC
         LIMIT 10`
      )
      .all();

    res.json({
      kpis: {
        total_materials: materials.length,
        active_materials: activeMaterialsCount,
        low_stock_count: lowStockMaterials.length,
        total_inventory_value: totalInventoryValue,
        total_batches: totalBatches,
        open_purchase_orders: openPOs,
        total_recipes: recipesCount,
        total_suppliers: suppliersCount,
        total_factory_items: factoryItemsCount,
        total_direct_trading_items: directTradingCount,
        total_finished_goods: totalFinishedGoods,
        total_franchise_purchases: totalFranchisePurchases,
        total_franchise_sales_amount: totalFranchiseSalesAmount,
      },
      low_stock_materials: lowStockMaterials,
      recent_transactions: recentTransactions,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/transactions', (req, res) => {
  try {
    const type = String(req.query.type || '').trim();
    const materialId = req.query.materialId ? Number(req.query.materialId) : null;

    let sql = `
      SELECT st.*, rm.name as raw_material_name, rm.conversion_unit, rm.purchase_unit_name
      FROM stock_transactions st
      JOIN raw_materials rm ON st.raw_material_id = rm.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (type && type !== 'All') {
      sql += ' AND st.tx_type = ?';
      params.push(type);
    }
    if (materialId) {
      sql += ' AND st.raw_material_id = ?';
      params.push(materialId);
    }
    sql += ' ORDER BY st.created_at DESC, st.id DESC LIMIT 200';

    res.json(db.prepare(sql).all(...params));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/purchase', (_req, res) => {
  const batches = db
    .prepare(
      `SELECT pb.*, rm.name as raw_material_name, rm.conversion_unit, s.name as supplier_name
       FROM purchase_batches pb
       JOIN raw_materials rm ON pb.raw_material_id = rm.id
       LEFT JOIN suppliers s ON pb.supplier_id = s.id
       ORDER BY pb.received_at DESC`
    )
    .all();
  res.json(batches);
});

router.get('/stock', (_req, res) => {
  res.json(getAllEnrichedMaterials());
});

router.get('/consumption', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT st.*, rm.name as raw_material_name, rm.conversion_unit
       FROM stock_transactions st
       JOIN raw_materials rm ON st.raw_material_id = rm.id
       WHERE st.tx_type IN ('CONSUMPTION', 'ADJUSTMENT_OUT', 'WASTAGE')
       ORDER BY st.created_at DESC`
    )
    .all();
  res.json(rows);
});

router.get('/low-stock', (_req, res) => {
  const materials = getAllEnrichedMaterials().filter((m) => m.is_low_stock);
  res.json(materials);
});

router.get('/factory-production', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT fpl.*, ffi.name as food_item_name, ffi.unit, ffi.category
       FROM factory_production_logs fpl
       JOIN factory_food_items ffi ON fpl.food_item_id = ffi.id
       ORDER BY fpl.produced_at DESC, fpl.id DESC`
    )
    .all();
  res.json(rows);
});

export default router;
