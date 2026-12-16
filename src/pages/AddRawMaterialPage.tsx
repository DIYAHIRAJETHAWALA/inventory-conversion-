import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Upload, Calculator, AlertCircle, Save } from 'lucide-react';
import { api } from '../lib/api';
import {
  computeLivePreview,
  formatCurrency,
  getCompatibleConsumptionUnits,
  getUnitFamily,
} from '../lib/unitConversion';
import { Category, ConsumptionUnit, DisplayFormatMode, StandardUnit, Supplier } from '../types';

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

const CONVERSION_UNITS: { value: StandardUnit; label: string }[] = [
  { value: 'KG', label: 'KG (Kilogram)' },
  { value: 'G', label: 'G (Gram)' },
  { value: 'Quintal', label: 'Quintal (100 KG)' },
  { value: 'L', label: 'L (Litre)' },
  { value: 'ML', label: 'ML (Millilitre)' },
  { value: 'Piece', label: 'Piece' },
  { value: 'Unit', label: 'Unit' },
];

export const AddRawMaterialPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    image_url: '',
    category_id: '',
    supplier_id: '',
    status: 'Active' as 'Active' | 'Inactive',
    purchase_unit_name: '',
    purchase_quantity: '',
    conversion_qty: '',
    conversion_unit: 'KG' as StandardUnit,
    purchase_price: '',
    currency: 'INR' as 'INR' | 'USD',
    consumption_unit: 'G' as ConsumptionUnit,
    display_mode: 'PACK_AND_TOTAL' as DisplayFormatMode,
    display_unit: '',
    display_pack_name: '',
    display_pack_qty: '',
    min_stock_level: '',
    min_stock_unit: 'KG',
    avg_purchase_price: '',
    active_hours: '',
  });

  useEffect(() => {
    Promise.all([api.getCategories(), api.getSuppliers()]).then(([cats, sups]) => {
      setCategories(cats);
      setSuppliers(sups);
      if (!isEdit && cats.length > 0) {
        setForm((f) => ({
          ...f,
          category_id: f.category_id || String(cats[0].id),
          supplier_id: f.supplier_id || (sups[0] ? String(sups[0].id) : ''),
        }));
      }
    });

    if (isEdit && id) {
      api.getRawMaterialDetail(Number(id)).then(({ material }) => {
        setForm({
          name: material.name,
          description: material.description,
          image_url: material.image_url,
          category_id: material.category_id ? String(material.category_id) : '',
          supplier_id: material.supplier_id ? String(material.supplier_id) : '',
          status: material.status,
          purchase_unit_name: material.purchase_unit_name,
          purchase_quantity: String(material.purchase_quantity_default),
          conversion_qty: String(material.conversion_qty),
          conversion_unit: material.conversion_unit,
          purchase_price: String(material.avg_purchase_price),
          currency: material.currency,
          consumption_unit: material.consumption_unit,
          display_mode: material.display_mode,
          display_unit: material.display_unit || material.conversion_unit,
          display_pack_name: (material as any).display_pack_name || '',
          display_pack_qty: (material as any).display_pack_qty ? String((material as any).display_pack_qty) : '',
          min_stock_level: String(material.min_stock_base),
          min_stock_unit: material.base_unit,
          avg_purchase_price: String(material.avg_purchase_price),
          active_hours: material.active_hours || '',
        });
      });
    }
  }, [id, isEdit]);

  // Keep consumption_unit compatible when conversion_unit changes
  const handleConversionUnitChange = (newUnit: StandardUnit) => {
    const compat = getCompatibleConsumptionUnits(newUnit);
    const nextCons = compat.includes(form.consumption_unit) ? form.consumption_unit : compat[0];
    const nextDisplay =
      form.display_mode === 'QUINTAL' && getUnitFamily(newUnit) !== 'weight'
        ? 'PACK_AND_TOTAL'
        : form.display_mode;
    setForm({
      ...form,
      conversion_unit: newUnit,
      consumption_unit: nextCons,
      display_mode: nextDisplay,
      min_stock_unit: newUnit,
    });
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const url = await api.uploadImage(file);
      setForm((f) => ({ ...f, image_url: url }));
    } catch (err: any) {
      setError(err.message || 'Image upload failed');
    } finally {
      setUploading(false);
    }
  };

  const preview = computeLivePreview({
    purchaseUnitName: form.purchase_unit_name,
    purchaseQuantity: Number(form.purchase_quantity || 0),
    conversionQty: Number(form.conversion_qty || 0),
    conversionUnit: form.conversion_unit,
    consumptionUnit: form.consumption_unit,
    displayMode: form.display_mode,
    displayUnit: form.display_unit as StandardUnit,
    displayPackName: form.display_pack_name,
    displayPackQty: form.display_pack_qty ? Number(form.display_pack_qty) : undefined,
    purchasePrice: Number(form.purchase_price || 0),
  });

  const compatConsumptionUnits = getCompatibleConsumptionUnits(form.conversion_unit);
  const unitFamily = getUnitFamily(form.conversion_unit);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!form.name.trim()) {
      setError('Raw Material Name is required.');
      return;
    }
    if (!form.purchase_unit_name.trim()) {
      setError('Purchase Unit Name is required.');
      return;
    }
    if (Number(form.conversion_qty) <= 0) {
      setError('Conversion Quantity must be greater than 0.');
      return;
    }
    if (!preview.compatible) {
      setError(
        `Incompatible units: ${form.conversion_unit} cannot be converted to ${form.consumption_unit}.`
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description,
        image_url: form.image_url,
        category_id: form.category_id ? Number(form.category_id) : null,
        supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
        status: form.status,
        purchase_unit_name: form.purchase_unit_name.trim(),
        purchase_quantity: Number(form.purchase_quantity || 0),
        conversion_qty: Number(form.conversion_qty),
        conversion_unit: form.conversion_unit,
        purchase_price: Number(form.purchase_price || 0),
        avg_purchase_price: Number(form.avg_purchase_price || form.purchase_price || 0),
        currency: form.currency,
        consumption_unit: form.consumption_unit,
        display_mode: form.display_mode,
        display_unit: form.display_unit,
        display_pack_name: form.display_pack_name.trim() || null,
        display_pack_qty: form.display_pack_qty ? Number(form.display_pack_qty) : null,
        min_stock_level: Number(form.min_stock_level || 0),
        min_stock_unit: form.min_stock_unit,
        active_hours: form.active_hours,
      };

      if (isEdit && id) {
        await api.updateRawMaterial(Number(id), payload);
      } else {
        await api.createRawMaterial(payload);
      }
      navigate('/raw-materials');
    } catch (err: any) {
      setError(err.message || 'Failed to save raw material');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <button
            type="button"
            onClick={() => navigate('/raw-materials')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#17213B] mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Raw Materials
          </button>
          <h1 className="text-2xl font-bold text-[#17213B]">
            {isEdit ? 'Edit Raw Material' : 'Add Raw Material'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure custom purchase packaging, conversion rules, consumption units, and display format.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* A. BASIC INFORMATION */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl p-6 shadow-xs space-y-4">
          <div className="border-b border-[#E5E7EB] pb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#17213B]">
              A. Basic Information
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#17213B] mb-1">
                Raw Material Name <span className="text-[#D3541B]">*</span>
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Arabica Coffee Beans"
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm focus:outline-none focus:border-[#17213B]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Notes on origin, grade, or storage instructions..."
                className="w-full px-3.5 py-2 border border-[#E5E7EB] rounded-lg text-sm focus:outline-none focus:border-[#17213B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Category</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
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
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as 'Active' | 'Inactive' })}
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Primary Supplier</label>
              <select
                value={form.supplier_id}
                onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
              >
                <option value="">Select Supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">
                Upload Photo (JPG, PNG, WebP)
              </label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E5E7EB] bg-white text-xs font-medium text-[#17213B] hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  {uploading ? 'Uploading...' : 'Choose Image'}
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
                {form.image_url && (
                  <img
                    src={form.image_url}
                    alt="Preview"
                    className="w-10 h-10 rounded-lg object-cover border border-[#E5E7EB]"
                  />
                )}
              </div>
            </div>
          </div>
        </section>

        {/* B. PURCHASE INFORMATION */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl p-6 shadow-xs space-y-4">
          <div className="border-b border-[#E5E7EB] pb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#17213B]">
                B. Purchase Information &amp; Custom Unit Conversion
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Define your own purchase packaging unit and its exact conversion for this material.
              </p>
            </div>
            <Calculator className="w-5 h-5 text-[#D3541B]" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">
                Purchase Unit Name <span className="text-[#D3541B]">*</span>
              </label>
              <input
                type="text"
                required
                list="purchase-unit-suggestions"
                value={form.purchase_unit_name}
                onChange={(e) => setForm({ ...form, purchase_unit_name: e.target.value })}
                placeholder="e.g. Goon, Bag, Drum"
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
              />
              <datalist id="purchase-unit-suggestions">
                {SUGGESTED_PURCHASE_UNITS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">
                Conversion Quantity (1 {form.purchase_unit_name || 'Unit'} =)
              </label>
              <input
                type="number"
                step="any"
                min="0.0001"
                required
                value={form.conversion_qty}
                onChange={(e) => setForm({ ...form, conversion_qty: e.target.value })}
                placeholder="e.g. 25"
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Conversion Unit</label>
              <select
                value={form.conversion_unit}
                onChange={(e) => handleConversionUnitChange(e.target.value as StandardUnit)}
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
              >
                {CONVERSION_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">
                {isEdit ? 'Default Purchase Qty' : 'Initial Purchase Quantity'}
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.purchase_quantity}
                onChange={(e) => setForm({ ...form, purchase_quantity: e.target.value })}
                placeholder="e.g. 10"
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">
                Purchase Price (per {form.purchase_unit_name || 'Unit'})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.purchase_price}
                onChange={(e) =>
                  setForm({
                    ...form,
                    purchase_price: e.target.value,
                    avg_purchase_price: e.target.value,
                  })
                }
                placeholder="e.g. 18500"
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Currency</label>
              <select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value as 'INR' | 'USD' })}
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Supplier</label>
              <select
                value={form.supplier_id}
                onChange={(e) => setForm({ ...form, supplier_id: e.target.value })}
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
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
        </section>

        {/* C & D. CONSUMPTION UNIT & DISPLAY UNIT */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* C. CONSUMPTION UNIT */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-6 shadow-xs space-y-4">
            <div className="border-b border-[#E5E7EB] pb-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#17213B]">
                C. Consumption Unit (Recipes)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Used in recipe calculations. Only compatible {unitFamily} units are enabled.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Consumption Unit</label>
              <select
                value={form.consumption_unit}
                onChange={(e) => setForm({ ...form, consumption_unit: e.target.value as ConsumptionUnit })}
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
              >
                {compatConsumptionUnits.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="p-3 rounded-lg border border-[#E5E7EB] bg-slate-50 text-xs text-slate-600 space-y-1">
              <div>
                Equivalent Stock in Consumption Unit:{' '}
                <strong className="text-[#17213B]">
                  {preview.eqConsQty.toLocaleString()} {form.consumption_unit}
                </strong>
              </div>
              <div>
                Calculated Recipe Cost:{' '}
                <strong className="text-[#17213B]">
                  {formatCurrency(preview.costPerConsumptionUnit, form.currency)} / {form.consumption_unit}
                </strong>
              </div>
            </div>
          </section>

          {/* D. DISPLAY UNIT */}
          <section className="bg-white border border-[#E5E7EB] rounded-xl p-6 shadow-xs space-y-4">
            <div className="border-b border-[#E5E7EB] pb-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#17213B]">
                D. Display Unit (Inventory View)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Independent of purchase &amp; consumption units.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-black mb-1">
                  Display Format (e.g. Goons, Packets, Box...)
                </label>
                <input
                  type="text"
                  list="purchase-unit-suggestions"
                  value={form.display_pack_name}
                  onChange={(e) =>
                    setForm({ ...form, display_mode: 'PACK_AND_TOTAL', display_pack_name: e.target.value })
                  }
                  placeholder={form.purchase_unit_name || 'Goons, Packets, Box, Crate...'}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-black mb-1">
                  Display Unit (e.g. KG, G, ML, L, Pouch...)
                </label>
                <input
                  type="text"
                  list="edit-display-units"
                  value={form.display_unit}
                  onChange={(e) => setForm({ ...form, display_unit: e.target.value })}
                  placeholder="KG, G, ML, L, Pouch, Sachet..."
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
                <datalist id="edit-display-units">
                  {['KG', 'G', 'L', 'ML', 'Quintal', 'Piece', 'Unit', 'Pac', 'Packet', 'Box', 'Pouch', 'Sachet', 'Crate', 'Goons'].map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="p-3 rounded-lg border border-[#E5E7EB] bg-slate-50 text-xs">
              <span className="text-slate-500 block">Live Inventory Display Preview:</span>
              <span className="text-sm font-bold text-[#17213B] mt-0.5 block">{preview.displayExample}</span>
            </div>
          </section>
        </div>

        {/* E. MINIMUM STOCK AND PRICING */}
        <section className="bg-white border border-[#E5E7EB] rounded-xl p-6 shadow-xs space-y-4">
          <div className="border-b border-[#E5E7EB] pb-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-[#17213B]">
              E. Minimum Stock and Pricing
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Minimum Stock Level</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={form.min_stock_level}
                  onChange={(e) => setForm({ ...form, min_stock_level: e.target.value })}
                  placeholder="e.g. 50"
                  className="w-full px-3 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
                />
                <select
                  value={form.min_stock_unit}
                  onChange={(e) => setForm({ ...form, min_stock_unit: e.target.value })}
                  className="px-2.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
                >
                  <option value={form.conversion_unit}>{form.conversion_unit}</option>
                  {form.purchase_unit_name.trim() && (
                    <option value={form.purchase_unit_name}>{form.purchase_unit_name}</option>
                  )}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Average Purchase Price</label>
              <input
                type="number"
                step="any"
                min="0"
                value={form.avg_purchase_price}
                onChange={(e) => setForm({ ...form, avg_purchase_price: e.target.value })}
                placeholder="e.g. 18500"
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Currency</label>
              <select
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value as 'INR' | 'USD' })}
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm bg-white"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Active Hours (Optional)</label>
              <input
                type="text"
                value={form.active_hours}
                onChange={(e) => setForm({ ...form, active_hours: e.target.value })}
                placeholder="e.g. 06:00 - 23:00"
                className="w-full px-3.5 py-2.5 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/raw-materials')}
            className="px-5 py-2.5 rounded-lg border border-[#E5E7EB] bg-white text-sm font-medium text-[#17213B] hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#D3541B] text-white text-sm font-semibold hover:bg-[#b94715] disabled:opacity-60 shadow-xs"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : isEdit ? 'Update Raw Material' : 'Save Raw Material'}
          </button>
        </div>
      </form>
    </div>
  );
};
