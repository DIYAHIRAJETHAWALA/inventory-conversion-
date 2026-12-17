import React, { useEffect, useState } from 'react';
import { Calculator, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import {
  computeLivePreview,
  formatCurrency,
  getCompatibleConsumptionUnits,
  roundDec,
} from '../lib/unitConversion';
import { ConsumptionUnit, DisplayFormatMode, RawMaterial, StandardUnit, Category, Supplier } from '../types';
import { Modal } from './Modal';

interface AddStockModalProps {
  open: boolean;
  onClose: () => void;
  materials: RawMaterial[];
  initialMaterial?: RawMaterial | null;
  initialMode?: 'existing' | 'new';
  onSuccess: () => void;
}

const SUGGESTED_PURCHASE_UNITS = [
  'Goons',
  'Packet',
  'Crate',
  'Pieces',
  'Sachet',
  'Bag',
  'Sack',
  'Box',
  'Carton',
  'Drum',
  'Bottle',
  'Tin',
  'Jar',
  'Can',
  'Pouch',
  'Tray',
  'Bundle',
  'Kg',
  'Litre',
];

const CONVERSION_UNITS: StandardUnit[] = ['KG', 'G', 'Quintal', 'L', 'ML', 'Piece', 'Unit'];
const DISPLAY_UNIT_SUGGESTIONS = [
  'KG',
  'G',
  'L',
  'ML',
  'Quintal',
  'Piece',
  'Unit',
  'Pac',
  'Packet',
  'Box',
  'Pouch',
  'Sachet',
  'Crate',
  'Goons',
];

export const AddStockModal: React.FC<AddStockModalProps> = ({
  open,
  onClose,
  onSuccess,
}) => {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [stockManualOverride, setStockManualOverride] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  const [form, setForm] = useState({
    name: '',
    category_id: '',
    supplier_id: '',
    purchase_unit_name: '',
    conversion_qty: '',
    conversion_unit: 'KG' as StandardUnit,
    sales_unit: 'G' as ConsumptionUnit,
    purchase_quantity: '',
    production_info: '',
    stock_quantity: '',
    closing_stock: '',
    purchase_price: '',
    currency: 'INR' as 'INR' | 'USD',
    display_mode: 'PACK_AND_TOTAL' as DisplayFormatMode,
    display_unit: '',
    display_pack_name: '',
    min_stock_level: '',
    expiry_date: '',
    description: '',
  });

  useEffect(() => {
    if (!open) return;
    setError('');
    setStockManualOverride(false);
    Promise.all([api.getCategories(), api.getSuppliers()])
      .then(([cats, sups]) => {
        setCategories(cats);
        setSuppliers(sups);
      })
      .catch(() => {});
    setForm({
      name: '',
      category_id: '',
      supplier_id: '',
      purchase_unit_name: '',
      conversion_qty: '',
      conversion_unit: 'KG',
      sales_unit: 'G',
      purchase_quantity: '',
      production_info: '',
      stock_quantity: '',
      closing_stock: '',
      purchase_price: '',
      currency: 'INR',
      display_mode: 'PACK_AND_TOTAL',
      display_unit: '',
      display_pack_name: '',
      min_stock_level: '',
      expiry_date: '',
      description: '',
    });
  }, [open]);

  const handleConvUnitChange = (u: StandardUnit) => {
    const compat = getCompatibleConsumptionUnits(u);
    const nextSales = compat.includes(form.sales_unit) ? form.sales_unit : compat[0];
    setForm((prev) => {
      const nextStock =
        !stockManualOverride && prev.purchase_quantity && prev.conversion_qty
          ? String(roundDec(Number(prev.purchase_quantity) * Number(prev.conversion_qty), 4))
          : prev.stock_quantity;
      return {
        ...prev,
        conversion_unit: u,
        sales_unit: nextSales,
        stock_quantity: nextStock,
      };
    });
  };

  const updatePurchaseOrConv = (patch: { purchase_quantity?: string; conversion_qty?: string }) => {
    setForm((prev) => {
      const next = { ...prev, ...patch };
      if (!stockManualOverride) {
        const pq = Number(next.purchase_quantity || 0);
        const cq = Number(next.conversion_qty || 0);
        next.stock_quantity = pq > 0 && cq > 0 ? String(roundDec(pq * cq, 4)) : '';
      }
      return next;
    });
  };

  const preview = computeLivePreview({
    purchaseUnitName: form.purchase_unit_name,
    purchaseQuantity: Number(form.purchase_quantity || 0),
    conversionQty: Number(form.conversion_qty || 0),
    conversionUnit: form.conversion_unit,
    consumptionUnit: form.sales_unit,
    displayMode: form.display_mode,
    displayUnit: (form.display_unit || form.conversion_unit) as StandardUnit,
    displayPackName: form.display_pack_name,
    purchasePrice: Number(form.purchase_price || 0),
  });

  const compatSalesUnits = getCompatibleConsumptionUnits(form.conversion_unit);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (!form.name.trim()) throw new Error('Raw Material Name is required.');
      if (!form.purchase_unit_name.trim()) throw new Error('Purchase Unit is required.');
      if (!form.conversion_qty || Number(form.conversion_qty) <= 0) {
        throw new Error('Conversion Quantity (1 Purchase Unit =) must be greater than 0.');
      }

      await api.createRawMaterial({
        name: form.name.trim(),
        description: form.description.trim(),
        category_id: form.category_id ? Number(form.category_id) : null,
        supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
        status: 'Active',
        purchase_unit_name: form.purchase_unit_name.trim(),
        purchase_quantity: Number(form.purchase_quantity || 0),
        conversion_qty: Number(form.conversion_qty),
        conversion_unit: form.conversion_unit,
        consumption_unit: form.sales_unit,
        sales_unit: form.sales_unit,
        production_info: form.production_info.trim(),
        stock_quantity: form.stock_quantity !== '' ? Number(form.stock_quantity) : undefined,
        closing_stock: form.closing_stock !== '' ? Number(form.closing_stock) : undefined,
        purchase_price: Number(form.purchase_price || 0),
        avg_purchase_price: Number(form.purchase_price || 0),
        currency: form.currency,
        display_mode: form.display_mode,
        display_unit: form.display_unit.trim() || null,
        display_pack_name: form.display_pack_name.trim() || null,
        min_stock_level: Number(form.min_stock_level || 0),
        min_stock_unit: form.conversion_unit,
        expiry_date: form.expiry_date,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to add raw material stock');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Stock"
      subtitle="Add raw material stock, purchase unit, consumption unit, and unit conversions."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-neutral-100 border border-neutral-300 text-xs text-black">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* 1. Raw Material Name, Category, Supplier */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-xs font-semibold text-black mb-1">
              Raw Material Name <span className="text-black">*</span>
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Flour, Sugar, Mayonnaise"
              className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-black mb-1">Category</label>
            <select
              value={form.category_id}
              onChange={(e) => setForm({ ...form, category_id: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm bg-white"
            >
              <option value="">Select Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-black mb-1">Supplier</label>
            <select
              value={form.supplier_id}
              onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
              className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm bg-white"
            >
              <option value="">Select Supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Unit & Stock Configuration */}
        <div className="p-3.5 rounded-xl border border-neutral-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-black">
              Stock &amp; Unit Conversion
            </span>
            <Calculator className="w-4 h-4 text-black" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            {/* 2. Purchase Unit */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Purchase Unit *
              </label>
              <input
                type="text"
                required
                list="modal-pack-units"
                value={form.purchase_unit_name}
                onChange={(e) => setForm({ ...form, purchase_unit_name: e.target.value })}
                placeholder="Goons, Bag, Box..."
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
              <datalist id="modal-pack-units">
                {SUGGESTED_PURCHASE_UNITS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>

            {/* Conversion Qty */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                1 {form.purchase_unit_name || 'Unit'} = *
              </label>
              <input
                type="number"
                step="any"
                min="0.0001"
                required
                value={form.conversion_qty}
                onChange={(e) => updatePurchaseOrConv({ conversion_qty: e.target.value })}
                placeholder="e.g. 25"
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            </div>

            {/* Conversion Unit */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">Conv. Unit</label>
              <select
                value={form.conversion_unit}
                onChange={(e) => handleConvUnitChange(e.target.value as StandardUnit)}
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
              >
                {CONVERSION_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Purchase Quantity */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Purchase Quantity
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.purchase_quantity}
                onChange={(e) => updatePurchaseOrConv({ purchase_quantity: e.target.value })}
                placeholder="e.g. 10"
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            {/* 3. Consumption Unit */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Consumption Unit *
              </label>
              <select
                value={form.sales_unit}
                onChange={(e) => setForm({ ...form, sales_unit: e.target.value as ConsumptionUnit })}
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
              >
                {compatSalesUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            {/* 5. Production */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Production
              </label>
              <input
                type="text"
                value={form.production_info}
                onChange={(e) => setForm({ ...form, production_info: e.target.value })}
                placeholder="e.g. Bakery / Kitchen batch"
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            </div>

            {/* 6. Opening Stock */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Opening Stock ({form.conversion_unit})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.stock_quantity}
                onChange={(e) => {
                  setStockManualOverride(true);
                  setForm({ ...form, stock_quantity: e.target.value });
                }}
                placeholder="Auto or manual qty"
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            </div>

            {/* 7. Closing Stock */}
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Closing Stock ({form.conversion_unit})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.closing_stock}
                onChange={(e) => setForm({ ...form, closing_stock: e.target.value })}
                placeholder="Manual closing qty"
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            </div>
          </div>

          {/* Display Format & Display Unit */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Display Format
              </label>
              <input
                type="text"
                list="modal-pack-units"
                value={form.display_pack_name}
                onChange={(e) =>
                  setForm({ ...form, display_mode: 'PACK_AND_TOTAL', display_pack_name: e.target.value })
                }
                placeholder={form.purchase_unit_name || 'Goons, Packets, Box...'}
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Display Unit
              </label>
              <input
                type="text"
                list="modal-display-units"
                value={form.display_unit}
                onChange={(e) => setForm({ ...form, display_unit: e.target.value })}
                placeholder="KG, G, ML, L, Pouch..."
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
              <datalist id="modal-display-units">
                {DISPLAY_UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Price / {form.purchase_unit_name || 'Unit'}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.purchase_price}
                  onChange={(e) => setForm({ ...form, purchase_price: e.target.value })}
                  placeholder="0.00"
                  className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
                />
                <select
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value as 'INR' | 'USD' })}
                  className="px-2 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">
                Min Stock ({form.conversion_unit})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.min_stock_level}
                onChange={(e) => setForm({ ...form, min_stock_level: e.target.value })}
                placeholder="e.g. 50"
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">Expiry Date</label>
              <input
                type="date"
                value={form.expiry_date}
                onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-black mb-1">Description</label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Optional notes"
                className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              1 {form.purchase_unit_name || 'Unit'} = {form.conversion_qty || 0} {form.conversion_unit}
              {' · '}
              Display: <strong className="text-black">{preview.displayExample}</strong>
            </span>
            <span className="font-semibold text-black">
              {formatCurrency(preview.totalCost, form.currency)}
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm border border-neutral-200 rounded-lg text-black hover:bg-neutral-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm bg-black text-white rounded-lg font-medium hover:bg-neutral-800 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Add Stock'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
