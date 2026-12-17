import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  ChefHat,
  Trash2,
  Edit3,
  Play,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Upload,
  Download,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, getCompatibleConsumptionUnits, roundDec } from '../lib/unitConversion';
import { convertUnit } from '../lib/unitEngine';
import { ConsumptionUnit, FactoryFoodItem, RawMaterial } from '../types';
import { TopTabs } from '../components/TopTabs';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { NotificationBell } from '../components/NotificationBell';

interface DraftFoodIngredient {
  raw_material_id: number | '';
  custom_name: string;
  quantity: string;
  unit: ConsumptionUnit | '';
  rate: string;
  rate_unit: ConsumptionUnit | '';
}

export const InventoryPage: React.FC = () => {
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [foodItems, setFoodItems] = useState<FactoryFoodItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<FactoryFoodItem | null>(null);

  // Add / Edit Food Item & Recipe Modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [itemError, setItemError] = useState('');
  const [savingItem, setSavingItem] = useState(false);
  const [itemForm, setItemForm] = useState({
    name: '',
    category: '',
    image_url: '',
    unit: 'Pieces',
    sales_unit: 'Pieces',
    sales_qty: '',
    manufacturing_date: '',
    expiry_date: '',
    cost_price: '',
    selling_price: '',
    currency: 'INR' as 'INR' | 'USD',
    notes: '',
  });
  const [uploadingImage, setUploadingImage] = useState(false);
  const [ingredients, setIngredients] = useState<DraftFoodIngredient[]>([]);

  // Produce Modal
  const [produceOpen, setProduceOpen] = useState(false);
  const [produceTarget, setProduceTarget] = useState<FactoryFoodItem | null>(null);
  const [produceQty, setProduceQty] = useState('');
  const [produceDate, setProduceDate] = useState(new Date().toISOString().slice(0, 10));
  const [produceNotes, setProduceNotes] = useState('');
  const [produceError, setProduceError] = useState('');
  const [producing, setProducing] = useState(false);
  const [quickQty, setQuickQty] = useState<Record<number, number>>({});
  const [quickBusyId, setQuickBusyId] = useState<number | null>(null);

  const loadAll = async () => {
    const [mats, items] = await Promise.all([api.getRawMaterials(), api.getFactoryItems()]);
    setMaterials(mats);
    setFoodItems(items);
    if (items.length > 0 && !selectedItem) {
      setSelectedItem(items[0]);
    } else if (selectedItem) {
      const updated = items.find((i) => i.id === selectedItem.id);
      setSelectedItem(updated || items[0] || null);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openCreateItem = () => {
    setEditingId(null);
    setItemError('');
    setItemForm({
      name: '',
      category: '',
      image_url: '',
      unit: 'Pieces',
      sales_unit: 'Pieces',
      sales_qty: '',
      manufacturing_date: '',
      expiry_date: '',
      cost_price: '',
      selling_price: '',
      currency: 'INR',
      notes: '',
    });
    setIngredients([]);
    setItemModalOpen(true);
  };

  const openRecipeForMaterial = (m: RawMaterial) => {
    const existing = foodItems.find((f) => f.name.toLowerCase() === m.name.toLowerCase());
    if (existing) {
      setEditingId(existing.id);
      setItemError('');
      setItemForm({
        name: existing.name,
        category: existing.category,
        image_url: existing.image_url || '',
        unit: existing.unit,
        sales_unit: existing.sales_unit || existing.unit,
        sales_qty: existing.sales_qty ? String(existing.sales_qty) : '',
        manufacturing_date: existing.manufacturing_date || '',
        expiry_date: existing.expiry_date || '',
        cost_price: String(existing.cost_price || existing.total_recipe_cost || ''),
        selling_price: String(existing.selling_price || ''),
        currency: existing.currency,
        notes: existing.notes || '',
      });
      setIngredients(
        existing.ingredients.map((ing) => {
          const mat = materials.find((x) => x.id === ing.raw_material_id);
          const rateUnit = (mat?.conversion_unit && mat.conversion_unit !== 'Quintal'
            ? mat.conversion_unit
            : ing.unit) as ConsumptionUnit;
          const rateVal =
            mat && mat.avg_purchase_price > 0 && mat.conversion_qty > 0
              ? roundDec(mat.avg_purchase_price / mat.conversion_qty, 4)
              : ing.cost_per_unit || 0;
          return {
            raw_material_id: ing.raw_material_id,
            custom_name: ing.raw_material_name || '',
            quantity: String(ing.quantity),
            unit: ing.unit,
            rate: rateVal > 0 ? String(rateVal) : '',
            rate_unit: rateUnit,
          };
        })
      );
      setItemModalOpen(true);
      return;
    }

    setEditingId(null);
    setItemError('');
    setItemForm({
      name: m.name,
      category: m.category_name || '',
      image_url: m.image_url || '',
      unit: m.consumption_unit || 'Pieces',
      sales_unit: m.consumption_unit || 'Pieces',
      sales_qty: '',
      manufacturing_date: '',
      expiry_date: '',
      cost_price: '',
      selling_price: m.cost_per_consumption_unit ? String(m.cost_per_consumption_unit) : '',
      currency: m.currency || 'INR',
      notes: '',
    });
    setIngredients([]);
    setItemModalOpen(true);
  };

  const openEditItem = (item: FactoryFoodItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(item.id);
    setItemError('');
    setItemForm({
      name: item.name,
      category: item.category,
      image_url: item.image_url || '',
      unit: item.unit,
      sales_unit: item.sales_unit || item.unit,
      sales_qty: item.sales_qty ? String(item.sales_qty) : '',
      manufacturing_date: item.manufacturing_date || '',
      expiry_date: item.expiry_date || '',
      cost_price: String(item.cost_price || item.total_recipe_cost || ''),
      selling_price: String(item.selling_price || ''),
      currency: item.currency,
      notes: item.notes || '',
    });
    setIngredients(
      item.ingredients.map((ing) => {
        const mat = materials.find((x) => x.id === ing.raw_material_id);
        const rateUnit = (mat?.conversion_unit && mat.conversion_unit !== 'Quintal'
          ? mat.conversion_unit
          : ing.unit) as ConsumptionUnit;
        const rateVal =
          mat && mat.avg_purchase_price > 0 && mat.conversion_qty > 0
            ? roundDec(mat.avg_purchase_price / mat.conversion_qty, 4)
            : ing.cost_per_unit || 0;
        return {
          raw_material_id: ing.raw_material_id,
          custom_name: ing.raw_material_name || '',
          quantity: String(ing.quantity),
          unit: ing.unit,
          rate: rateVal > 0 ? String(rateVal) : '',
          rate_unit: rateUnit,
        };
      })
    );
    setItemModalOpen(true);
  };

  const addIngredientRow = () => {
    setItemError('');
    setIngredients((prev) => [
      ...prev,
      { raw_material_id: '', custom_name: '', quantity: '', unit: '', rate: '', rate_unit: '' },
    ]);
  };

  const computeDraftIngCost = (r: DraftFoodIngredient): number => {
    const qty = Number(r.quantity);
    if (!Number.isFinite(qty) || qty <= 0 || !r.unit) return 0;
    const mat =
      r.raw_material_id !== ''
        ? materials.find((x) => x.id === Number(r.raw_material_id))
        : materials.find((x) => x.name.toLowerCase() === r.custom_name.trim().toLowerCase());

    const rateVal = Number(r.rate);
    const rateUnit = r.rate_unit || r.unit;
    if (Number.isFinite(rateVal) && rateVal > 0 && rateUnit) {
      try {
        const qtyInRateUnit = convertUnit(qty, r.unit, rateUnit, mat?.density_g_per_ml);
        return roundDec(qtyInRateUnit * rateVal, 2);
      } catch {
        return 0;
      }
    }
    if (mat && mat.cost_per_consumption_unit > 0) {
      try {
        const qtyInMatCons = convertUnit(qty, r.unit, mat.consumption_unit, mat.density_g_per_ml);
        return roundDec(qtyInMatCons * mat.cost_per_consumption_unit, 2);
      } catch {
        return 0;
      }
    }
    return 0;
  };

  const draftRecipeCost = roundDec(
    ingredients.reduce((sum, r) => sum + computeDraftIngCost(r), 0),
    2
  );

  const exportCostingExcel = () => {
    if (foodItems.length === 0) return;
    const esc = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

    const rowsHtml: string[] = [];
    rowsHtml.push(
      '<tr><th colspan="6" style="font-size:16px;font-weight:bold;background:#111;color:#fff;padding:8px;">Food Items Costing Report</th></tr>'
    );
    rowsHtml.push(
      '<tr style="background:#f3f4f6;font-weight:bold;"><th>Food Item</th><th>Unit</th><th>Making Cost</th><th>Sale Price</th><th>Profit</th><th>R.M % / Margin %</th></tr>'
    );

    for (const item of foodItems) {
      const making = item.total_recipe_cost ?? item.cost_price ?? 0;
      const sale = item.selling_price || 0;
      const profit = roundDec(sale - making, 2);
      const rmPct = sale > 0 ? roundDec((making / sale) * 100, 2) : 0;
      const marginPct = sale > 0 ? roundDec((profit / sale) * 100, 2) : 0;
      rowsHtml.push(
        `<tr><td><b>${esc(item.name)}</b></td><td>${esc(item.unit)}</td><td>${making.toFixed(2)}</td><td>${sale.toFixed(2)}</td><td>${profit.toFixed(2)}</td><td>RM ${rmPct.toFixed(2)}% | Margin ${marginPct.toFixed(2)}%</td></tr>`
      );
    }

    rowsHtml.push('<tr><td colspan="6"></td></tr>');
    rowsHtml.push(
      '<tr><th colspan="6" style="font-size:14px;font-weight:bold;background:#111;color:#fff;padding:6px;">Detailed Recipe Costing Breakdown</th></tr>'
    );

    for (const item of foodItems) {
      const making = item.total_recipe_cost ?? item.cost_price ?? 0;
      const sale = item.selling_price || 0;
      const profit = roundDec(sale - making, 2);
      const rmPct = sale > 0 ? roundDec((making / sale) * 100, 2) : 0;
      const marginPct = sale > 0 ? roundDec((profit / sale) * 100, 2) : 0;

      rowsHtml.push(
        `<tr style="background:#e5e7eb;font-weight:bold;"><td colspan="2">${esc(item.name.toUpperCase())} (${esc(item.unit)})</td><td>Qty</td><td>Unit</td><td>Rate / Unit</td><td>Cost</td></tr>`
      );
      for (const ing of item.ingredients) {
        rowsHtml.push(
          `<tr><td colspan="2">${esc(ing.raw_material_name || '')}</td><td>${ing.quantity}</td><td>${esc(ing.unit)}</td><td>${(ing.cost_per_unit || 0).toFixed(4)}</td><td>${(ing.estimated_cost || 0).toFixed(2)}</td></tr>`
        );
      }
      rowsHtml.push(`<tr><td colspan="5"><b>MAKING</b></td><td><b>${making.toFixed(2)}</b></td></tr>`);
      rowsHtml.push(`<tr><td colspan="5"><b>SALE</b></td><td><b>${sale.toFixed(2)}</b></td></tr>`);
      rowsHtml.push(`<tr><td colspan="5"><b>PROFIT</b></td><td><b>${profit.toFixed(2)}</b></td></tr>`);
      rowsHtml.push(`<tr><td colspan="5"><b>R.M %</b></td><td><b>${rmPct.toFixed(2)}%</b></td></tr>`);
      rowsHtml.push(`<tr><td colspan="5"><b>MARGIN %</b></td><td><b>${marginPct.toFixed(2)}%</b></td></tr>`);
      rowsHtml.push('<tr><td colspan="6"></td></tr>');
    }

    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8" /></head><body><table border="1" cellspacing="0" cellpadding="4">${rowsHtml.join('')}</table></body></html>`;
    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `food-items-costing-${new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setItemError('');
    setSavingItem(true);
    try {
      const validIngs = ingredients
        .filter(
          (r) =>
            (r.raw_material_id !== '' || r.custom_name.trim() !== '') &&
            Number(r.quantity) > 0 &&
            r.unit !== ''
        )
        .map((r) => ({
          raw_material_id: r.raw_material_id !== '' ? Number(r.raw_material_id) : null,
          custom_name: r.custom_name.trim(),
          quantity: Number(r.quantity),
          unit: r.unit,
          rate: r.rate !== '' ? Number(r.rate) : undefined,
          rate_unit: r.rate_unit || r.unit,
        }));

      if (!itemForm.name.trim()) throw new Error('Food item name is required.');
      if (validIngs.length === 0) {
        throw new Error('Please add at least one ingredient with material, quantity, and unit.');
      }

      const payload = {
        ...itemForm,
        cost_price: itemForm.cost_price !== '' ? Number(itemForm.cost_price) : draftRecipeCost,
        selling_price: Number(itemForm.selling_price || 0),
        ingredients: validIngs,
      };

      if (editingId) {
        await api.updateFactoryItem(editingId, payload);
      } else {
        await api.createFactoryItem(payload);
      }
      setItemModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setItemError(err.message || 'Failed to save factory food item');
    } finally {
      setSavingItem(false);
    }
  };

  const handleDeleteItem = async (item: FactoryFoodItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm(`Delete "${item.name}"? This will also remove it from Inventory Trader.`)) return;
    await api.deleteFactoryItem(item.id);
    if (selectedItem?.id === item.id) setSelectedItem(null);
    await loadAll();
  };

  const openProduceModal = (item: FactoryFoodItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setProduceTarget(item);
    setProduceQty('');
    setProduceDate(new Date().toISOString().slice(0, 10));
    setProduceNotes('');
    setProduceError('');
    setProduceOpen(true);
  };

  const handleProduceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!produceTarget) return;
    setProduceError('');
    setProducing(true);
    try {
      const qty = Number(produceQty);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error('Production quantity must be greater than 0.');
      }
      await api.produceFactoryItem(produceTarget.id, {
        quantity_produced: qty,
        production_date: produceDate,
        notes: produceNotes.trim(),
      });
      setProduceOpen(false);
      await loadAll();
    } catch (err: any) {
      setProduceError(err.message || 'Production failed');
    } finally {
      setProducing(false);
    }
  };

  const produceQtyNum = Number(produceQty || 0);

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb Bar */}
      <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
        <div className="flex items-center gap-2 text-xs text-neutral-500">
          <span>Inventory &amp; Supply</span>
          <span>&gt;</span>
          <span className="font-semibold text-black">Inventory (Factory Production &amp; Recipes)</span>
        </div>
        <NotificationBell materials={materials} />
      </div>

      <TopTabs />

      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-black">Factory Production &amp; Recipes</h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            Manufacture factory food items with raw material recipes. Produced stock syncs automatically to Inventory Trader.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            onClick={exportCostingExcel}
            disabled={foodItems.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-neutral-200 bg-white text-black text-sm font-medium hover:bg-neutral-50 transition-colors disabled:opacity-40"
          >
            <Download className="w-4 h-4" />
            Export Costing Excel
          </button>
          <button
            onClick={openCreateItem}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-black text-white text-sm font-medium hover:bg-neutral-800 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Food Item
          </button>
        </div>
      </div>

      {/* Two-Panel Barrel Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT PANEL: Barrel stock & Recipe Detail */}
        <div className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-black">Factory Barrel Stock</h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Finished factory-produced food items &amp; recipe consumption details.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-black border border-neutral-200">
              {foodItems.length}
            </span>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
            {foodItems.length === 0 ? (
              <div className="py-16 text-center flex flex-col items-center justify-center">
                <p className="text-sm font-semibold text-black">No factory food items yet</p>
                <p className="text-xs text-neutral-500 mt-1 mb-4">
                  Add a food item (e.g., Burger Bun, Mayonnaise) with its recipe to start production.
                </p>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={openCreateItem}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Food Item
                  </button>
                  <Link
                    to="/raw-materials"
                    className="inline-flex items-center px-3.5 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-50"
                  >
                    Manage raw materials
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  {foodItems.map((item) => {
                    const isSelected = selectedItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSelectedItem(item)}
                        className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                          isSelected ? 'border-black bg-neutral-50' : 'border-neutral-200 hover:border-neutral-300'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-black">{item.name}</span>
                          <span className="font-bold text-black">
                            {item.available_stock} {item.unit}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-neutral-500 mt-1">
                          <span>{item.ingredients.length} ingredient(s) per 1 {item.unit}</span>
                          <span>{formatCurrency(item.selling_price, item.currency)} / {item.unit}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Selected Item Recipe Breakdown */}
                {selectedItem && (
                  <div className="border-t border-neutral-200 pt-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-black flex items-center gap-1.5">
                        <ChefHat className="w-3.5 h-3.5" />
                        Recipe: {selectedItem.name} (Per 1 {selectedItem.unit})
                      </span>
                      <button
                        onClick={() => openProduceModal(selectedItem)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-black text-white text-xs font-medium hover:bg-neutral-800"
                      >
                        <Play className="w-3 h-3" /> Produce
                      </button>
                    </div>
                    <div className="border border-neutral-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 uppercase">
                          <tr>
                            <th className="px-3 py-2">Ingredient</th>
                            <th className="px-3 py-2">Per Unit</th>
                            <th className="px-3 py-2 text-right">Raw Stock</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-neutral-200">
                          {selectedItem.ingredients.map((ing, i) => (
                            <tr key={i}>
                              <td className="px-3 py-2 font-semibold text-black">{ing.raw_material_name}</td>
                              <td className="px-3 py-2">
                                {ing.quantity} {ing.unit}
                              </td>
                              <td className="px-3 py-2 text-right text-neutral-600">
                                {ing.available_in_unit?.toLocaleString()} {ing.unit}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Factory Food Items & Production */}
        <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-black">Factory Food Items &amp; Recipes</h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Click Produce to manufacture units, deduct raw materials, and sync stock to Inventory Trader.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-black border border-neutral-200">
              {foodItems.length}
            </span>
          </div>

          <div className="divide-y divide-neutral-200 flex-1">
            {foodItems.length === 0 ? (
              <div className="py-20 text-center px-6">
                <p className="text-sm font-semibold text-black">No factory food items added yet</p>
                <p className="text-xs text-neutral-500 mt-1">
                  Click &ldquo;Add Food Item&rdquo; to create your first factory-produced item and its recipe.
                </p>
              </div>
            ) : (
              foodItems.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelectedItem(item)}
                  className={`p-4 cursor-pointer transition-colors ${
                    selectedItem?.id === item.id ? 'bg-neutral-50/80' : 'hover:bg-neutral-50/40'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.name}
                          className="w-10 h-10 rounded-lg object-cover border border-neutral-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center text-black shrink-0">
                          <ChefHat className="w-4 h-4" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-black">{item.name}</span>
                          <StatusBadge status={item.category || 'Factory Food'} />
                        </div>
                        <div className="text-xs text-neutral-500 mt-1">
                          Recipe:{' '}
                          {item.ingredients
                            .map((ing) => `${ing.raw_material_name} (${ing.quantity} ${ing.unit})`)
                            .join(', ')}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <div className="text-right mr-1">
                        <div className="text-sm font-bold text-black">
                          {item.available_stock} {item.unit}
                        </div>
                        <div className="text-[11px] text-neutral-500">
                          {formatCurrency(item.selling_price, item.currency)} / {item.unit}
                        </div>
                      </div>
                      <div className="inline-flex items-center gap-2">
                        <div className="inline-flex items-center border border-neutral-200 rounded-lg bg-white overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              setQuickQty((prev) => ({
                                ...prev,
                                [item.id]: Math.max(1, (prev[item.id] || 1) - 1),
                              }))
                            }
                            className="px-2 py-1 text-xs font-bold text-black hover:bg-neutral-100"
                            title="Decrease quantity"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={quickQty[item.id] || 1}
                            onChange={(e) =>
                              setQuickQty((prev) => ({
                                ...prev,
                                [item.id]: Math.max(1, Number(e.target.value) || 1),
                              }))
                            }
                            className="w-10 text-center text-xs font-semibold text-black border-x border-neutral-200 py-1 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setQuickQty((prev) => ({
                                ...prev,
                                [item.id]: (prev[item.id] || 1) + 1,
                              }))
                            }
                            className="px-2 py-1 text-xs font-bold text-black hover:bg-neutral-100"
                            title="Increase quantity"
                          >
                            +
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={quickBusyId === item.id}
                          onClick={async () => {
                            const qtyToAdd = quickQty[item.id] || 1;
                            setQuickBusyId(item.id);
                            try {
                              await api.produceFactoryItem(item.id, {
                                quantity_produced: qtyToAdd,
                                production_date: new Date().toISOString().slice(0, 10),
                              });
                              await loadAll();
                            } catch (err: any) {
                              alert(err.message || 'Failed to add production quantity');
                            } finally {
                              setQuickBusyId(null);
                            }
                          }}
                          className="px-3 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium hover:bg-black disabled:opacity-50"
                          title="Quick add produced quantity"
                        >
                          {quickBusyId === item.id ? '...' : '+ Add'}
                        </button>
                      </div>
                      <button
                        onClick={(e) => openProduceModal(item, e)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Produce
                      </button>
                      <button
                        onClick={(e) => openEditItem(item, e)}
                        className="p-1.5 rounded-lg border border-neutral-200 text-neutral-500 hover:text-black hover:bg-white"
                        title="Edit Food Item & Recipe"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={(e) => handleDeleteItem(item, e)}
                        className="p-1.5 rounded-lg border border-neutral-200 text-neutral-500 hover:text-black hover:bg-white"
                        title="Delete Food Item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Available Raw Materials for Factory Recipes (main stock items only, excluding recipe-only ingredients) */}
      {(() => {
        const mainMaterials = materials.filter((m) => m.description !== 'Added from factory recipe');
        return (
          <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-black">Available Raw Materials (For Recipes)</h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Main raw material / food stock items added on the Raw Material page appear here.
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-black border border-neutral-200">
                {mainMaterials.length}
              </span>
            </div>
            {mainMaterials.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500">
                No raw materials added yet. Add stock on the Raw Material page to use them in factory recipes.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 uppercase">
                    <tr>
                      <th className="px-5 py-3">Raw Material Name</th>
                      <th className="px-5 py-3">Category</th>
                      <th className="px-5 py-3">Available Stock</th>
                      <th className="px-5 py-3">Consumption Unit</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {mainMaterials.map((m) => {
                      const hasRecipe = foodItems.some((f) => f.name.toLowerCase() === m.name.toLowerCase());
                      return (
                        <tr key={m.id} className="hover:bg-neutral-50">
                          <td className="px-5 py-3 font-semibold text-black">{m.name}</td>
                          <td className="px-5 py-3 text-neutral-600">{m.category_name || '—'}</td>
                          <td className="px-5 py-3 font-medium text-black">{m.display_primary}</td>
                          <td className="px-5 py-3 text-neutral-700">
                            {m.available_consumption_qty} {m.consumption_unit}
                          </td>
                          <td className="px-5 py-3">
                            <StatusBadge
                              status={m.is_low_stock ? 'Low Stock' : 'In Stock'}
                              variant={m.is_low_stock ? 'neutral' : 'navy'}
                            />
                          </td>
                          <td className="px-5 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              <button
                                onClick={() => openRecipeForMaterial(m)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-100"
                              >
                                {hasRecipe ? <Edit3 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                                {hasRecipe ? 'Edit Recipe' : 'Add Recipe'}
                              </button>
                              <button
                                onClick={async () => {
                                  if (!confirm(`Delete raw material "${m.name}"?`)) return;
                                  await api.deleteRawMaterial(m.id);
                                  await loadAll();
                                }}
                                className="p-1.5 rounded-lg border border-neutral-200 bg-white text-neutral-500 hover:text-black hover:bg-neutral-100"
                                title="Delete Raw Material"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* Add / Edit Food Item & Recipe Modal */}
      <Modal
        open={itemModalOpen}
        onClose={() => setItemModalOpen(false)}
        title={editingId ? 'Edit Factory Food Item & Recipe' : 'Add Factory Food Item & Recipe'}
        subtitle="Define the food item and select raw materials from your Raw Material database."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveItem} className="space-y-4">
          {itemError && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-neutral-100 border border-neutral-300 text-xs text-black">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{itemError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Food Item Name *</label>
              <input
                type="text"
                required
                value={itemForm.name}
                onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                placeholder="e.g. Burger Bun, Mayonnaise, Pizza Base"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Category</label>
              <input
                type="text"
                value={itemForm.category}
                onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
                placeholder="e.g. Bakery, Sauces, Patties"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Output Unit *</label>
              <input
                type="text"
                required
                list="factory-unit-options"
                value={itemForm.unit}
                onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })}
                placeholder="KG, G, Box, Crate, Packet, Pieces..."
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
              <datalist id="factory-unit-options">
                {['KG', 'G', 'Box', 'Crate', 'Packet', 'Pieces', 'L', 'ML', 'Goon', 'Bag', 'Sack', 'Carton', 'Pouch', 'Sachet'].map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Sales Unit *</label>
                <input
                  type="text"
                  required
                  list="factory-unit-options"
                  value={itemForm.sales_unit}
                  onChange={(e) => setItemForm({ ...itemForm, sales_unit: e.target.value })}
                  placeholder="KG, G, Box, Packet..."
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Qty to Sale</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={itemForm.sales_qty}
                  onChange={(e) => setItemForm({ ...itemForm, sales_qty: e.target.value })}
                  placeholder="e.g. 10"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Manufacturing Date</label>
              <input
                type="date"
                value={itemForm.manufacturing_date}
                onChange={(e) => setItemForm({ ...itemForm, manufacturing_date: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Expiry Date</label>
              <input
                type="date"
                value={itemForm.expiry_date}
                onChange={(e) => setItemForm({ ...itemForm, expiry_date: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Cost Price</label>
              <input
                type="number"
                step="any"
                min="0"
                value={itemForm.cost_price}
                onChange={(e) => setItemForm({ ...itemForm, cost_price: e.target.value })}
                placeholder="Auto from recipe or manual"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Selling Price (to Franchises)</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={itemForm.selling_price}
                  onChange={(e) => setItemForm({ ...itemForm, selling_price: e.target.value })}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
                <select
                  value={itemForm.currency}
                  onChange={(e) => setItemForm({ ...itemForm, currency: e.target.value as 'INR' | 'USD' })}
                  className="px-2.5 py-2 border border-neutral-200 rounded-lg text-sm bg-white"
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Product Image (JPG, PNG, WebP)</label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-200 rounded-lg text-xs font-medium text-black hover:bg-neutral-50 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingImage ? 'Uploading...' : 'Upload Photo'}
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingImage(true);
                      try {
                        const url = await api.uploadImage(file);
                        setItemForm((f) => ({ ...f, image_url: url }));
                      } finally {
                        setUploadingImage(false);
                      }
                    }}
                    className="hidden"
                  />
                </label>
                {itemForm.image_url && (
                  <img
                    src={itemForm.image_url}
                    alt=""
                    className="w-9 h-9 rounded-lg object-cover border border-neutral-200"
                  />
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-black mb-1">Description</label>
              <input
                type="text"
                value={itemForm.notes}
                onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
                placeholder="Preparation or product notes"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
          </div>

          {/* Recipe Ingredients Section */}
          <div className="border border-neutral-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold uppercase text-black">
                  Recipe Ingredients (Per 1 {itemForm.unit || 'Unit'})
                </h4>
                <p className="text-[11px] text-neutral-500">
                  Select raw materials from your Raw Material database.
                </p>
              </div>
              <button
                type="button"
                onClick={addIngredientRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800"
              >
                <Plus className="w-3.5 h-3.5" /> + Add Ingredients
              </button>
            </div>

            {ingredients.length === 0 ? (
              <div className="p-4 text-center text-xs text-neutral-500 border border-dashed border-neutral-200 rounded-lg">
                Click <strong>+ Add Ingredients</strong> to select raw materials for this recipe.
              </div>
            ) : (
              <div className="space-y-2">
                {ingredients.map((row, idx) => {
                  const mat =
                    row.raw_material_id !== ''
                      ? materials.find((m) => m.id === Number(row.raw_material_id))
                      : undefined;
                  const compatUnits = mat
                    ? getCompatibleConsumptionUnits(mat.conversion_unit)
                    : (['G', 'KG', 'ML', 'L', 'Piece', 'Unit'] as ConsumptionUnit[]);

                  const lineCost = computeDraftIngCost(row);
                  const rateUnitOptions = ['KG', 'G', 'L', 'ML', 'Piece', 'Unit'] as ConsumptionUnit[];

                  return (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 p-2 rounded-lg border border-neutral-100 bg-neutral-50/50">
                      <input
                        type="text"
                        required
                        list="factory-raw-material-list"
                        value={row.custom_name}
                        onChange={(e) => {
                          const typed = e.target.value;
                          const matched = materials.find(
                            (m) => m.name.toLowerCase() === typed.trim().toLowerCase()
                          );
                          const matchedRateUnit = matched
                            ? ((matched.conversion_unit !== 'Quintal'
                                ? matched.conversion_unit
                                : matched.consumption_unit) as ConsumptionUnit)
                            : '';
                          const matchedRateVal =
                            matched && matched.avg_purchase_price > 0 && matched.conversion_qty > 0
                              ? String(roundDec(matched.avg_purchase_price / matched.conversion_qty, 4))
                              : '';
                          setIngredients((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    custom_name: typed,
                                    raw_material_id: matched ? matched.id : '',
                                    unit: matched && !r.unit ? matched.consumption_unit : r.unit,
                                    rate: matched && !r.rate ? matchedRateVal : r.rate,
                                    rate_unit: matched && !r.rate_unit ? matchedRateUnit : r.rate_unit,
                                  }
                                : r
                            )
                          );
                        }}
                        placeholder="Ingredient name..."
                        className="sm:col-span-4 px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                      />
                      <input
                        type="number"
                        step="any"
                        min="0.0001"
                        required
                        placeholder="Qty"
                        value={row.quantity}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
                          )
                        }
                        className="sm:col-span-2 px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                      />
                      <select
                        required
                        value={row.unit}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, unit: e.target.value as ConsumptionUnit | '' } : r
                            )
                          )
                        }
                        className="sm:col-span-1 px-2 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                      >
                        <option value="">Unit</option>
                        {compatUnits.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        placeholder="Rate (₹)"
                        value={row.rate}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((r, i) => (i === idx ? { ...r, rate: e.target.value } : r))
                          )
                        }
                        className="sm:col-span-2 px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                      />
                      <select
                        value={row.rate_unit || row.unit}
                        onChange={(e) =>
                          setIngredients((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, rate_unit: e.target.value as ConsumptionUnit | '' } : r
                            )
                          )
                        }
                        className="sm:col-span-1 px-2 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                      >
                        <option value="">/ Unit</option>
                        {rateUnitOptions.map((u) => (
                          <option key={u} value={u}>
                            / {u}
                          </option>
                        ))}
                      </select>
                      <div className="sm:col-span-1 text-right text-xs font-semibold text-black">
                        {formatCurrency(lineCost, itemForm.currency)}
                      </div>
                      <button
                        type="button"
                        onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
                        className="sm:col-span-1 p-1.5 text-neutral-400 hover:text-black flex justify-end"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
                <datalist id="factory-raw-material-list">
                  {materials.map((m) => (
                    <option key={m.id} value={m.name} />
                  ))}
                </datalist>
                {(() => {
                  const sale = Number(itemForm.selling_price || 0);
                  const profit = roundDec(sale - draftRecipeCost, 2);
                  const rmPct = sale > 0 ? roundDec((draftRecipeCost / sale) * 100, 2) : 0;
                  const marginPct = sale > 0 ? roundDec((profit / sale) * 100, 2) : 0;
                  return (
                    <div className="pt-3 border-t border-neutral-200 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-200">
                        <div className="text-[11px] text-neutral-500">Making Cost</div>
                        <div className="font-bold text-black">{formatCurrency(draftRecipeCost, itemForm.currency)}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-200">
                        <div className="text-[11px] text-neutral-500">Sale Price</div>
                        <div className="font-bold text-black">{formatCurrency(sale, itemForm.currency)}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-200">
                        <div className="text-[11px] text-neutral-500">Profit</div>
                        <div className="font-bold text-black">{formatCurrency(profit, itemForm.currency)}</div>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-200">
                        <div className="text-[11px] text-neutral-500">R.M %</div>
                        <div className="font-bold text-black">{rmPct.toFixed(2)}%</div>
                      </div>
                      <div className="p-2 rounded-lg bg-neutral-50 border border-neutral-200">
                        <div className="text-[11px] text-neutral-500">Margin %</div>
                        <div className="font-bold text-black">{marginPct.toFixed(2)}%</div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setItemModalOpen(false)}
              className="px-4 py-2 text-sm border border-neutral-200 rounded-lg text-black hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingItem}
              className="px-5 py-2 text-sm bg-black text-white rounded-lg font-medium hover:bg-neutral-800 disabled:opacity-60"
            >
              {savingItem ? 'Saving...' : editingId ? 'Update Food Item' : 'Save Food Item'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Produce Food Item Modal (Calculates raw material consumption & deducts atomically) */}
      <Modal
        open={produceOpen}
        onClose={() => setProduceOpen(false)}
        title={`Produce ${produceTarget?.name || ''}`}
        subtitle="Enter production quantity. Required raw materials will be deducted and finished stock will sync to Inventory Trader."
        maxWidth="max-w-2xl"
      >
        {produceTarget && (
          <form onSubmit={handleProduceSubmit} className="space-y-4">
            {produceError && (
              <div className="flex items-center gap-2 p-3 rounded-lg bg-neutral-100 border border-neutral-300 text-xs text-black">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{produceError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-black mb-1">
                  Production Quantity ({produceTarget.unit}) *
                </label>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  required
                  value={produceQty}
                  onChange={(e) => setProduceQty(e.target.value)}
                  placeholder={`e.g. 100 ${produceTarget.unit}`}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Production Date</label>
                <input
                  type="date"
                  value={produceDate}
                  onChange={(e) => setProduceDate(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Production Notes</label>
                <input
                  type="text"
                  value={produceNotes}
                  onChange={(e) => setProduceNotes(e.target.value)}
                  placeholder="Optional batch note"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
            </div>

            {/* Live Required Raw Material Calculation Table */}
            <div className="border border-neutral-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2.5 bg-neutral-50 border-b border-neutral-200 text-xs font-bold uppercase text-black">
                Total Raw Material Consumption Required
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-neutral-200 text-neutral-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Ingredient</th>
                    <th className="px-3 py-2">Available</th>
                    <th className="px-3 py-2">Used Stock</th>
                    <th className="px-3 py-2">Remaining</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {produceTarget.ingredients.map((ing, idx) => {
                    const totalReq = roundDec(ing.quantity * produceQtyNum, 3);
                    const avail = ing.available_in_unit ?? 0;
                    const remaining = roundDec(avail - totalReq, 3);
                    const ok = avail + 1e-9 >= totalReq;
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-2 font-semibold text-black">{ing.raw_material_name}</td>
                        <td className="px-3 py-2">
                          {avail.toLocaleString()} {ing.unit}
                        </td>
                        <td className="px-3 py-2 font-bold text-black">
                          {totalReq} {ing.unit}
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          {remaining.toLocaleString()} {ing.unit}
                        </td>
                        <td className="px-3 py-2">
                          {ok ? (
                            <span className="inline-flex items-center gap-1 text-black font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Sufficient
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-black font-bold">
                              <AlertTriangle className="w-3.5 h-3.5" /> Shortage
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
              <button
                type="button"
                onClick={() => setProduceOpen(false)}
                className="px-4 py-2 text-sm border border-neutral-200 rounded-lg text-black hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={producing}
                className="px-5 py-2 text-sm bg-black text-white rounded-lg font-medium hover:bg-neutral-800 disabled:opacity-60"
              >
                {producing ? 'Producing...' : 'Confirm Production'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
