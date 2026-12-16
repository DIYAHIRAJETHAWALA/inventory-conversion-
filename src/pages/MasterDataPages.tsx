import React, { useEffect, useState } from 'react';
import { Ruler, Tags, UtensilsCrossed, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/unitConversion';
import { Category, MenuProduct, Recipe, UnitOfMeasure } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';

export const UnitsOfMeasurePage: React.FC = () => {
  const [units, setUnits] = useState<UnitOfMeasure[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', symbol: '', family: 'packaging', description: '' });

  const load = () => api.getUnits().then(setUnits);
  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createUnit(form);
    setOpen(false);
    setForm({ name: '', symbol: '', family: 'packaging', description: '' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17213B]">Units of Measure</h1>
          <p className="text-sm text-slate-500 mt-1">
            Standard base units and custom packaging unit names. Packaging conversions are configured per raw material.
          </p>
        </div>
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D3541B] text-white text-sm font-medium hover:bg-[#b94715]"
        >
          <Plus className="w-4 h-4" />
          Add Custom Unit
        </button>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-[#E5E7EB]">
            <tr>
              <th className="px-4 py-3">Unit Name</th>
              <th className="px-4 py-3">Symbol</th>
              <th className="px-4 py-3">Family</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3 w-14"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {units.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50/60">
                <td className="px-4 py-3 font-semibold text-[#17213B] flex items-center gap-2">
                  <Ruler className="w-4 h-4 text-slate-400" /> {u.name}
                </td>
                <td className="px-4 py-3 font-mono text-xs">{u.symbol}</td>
                <td className="px-4 py-3 capitalize">{u.family}</td>
                <td className="px-4 py-3 text-slate-500 text-xs">{u.description || '—'}</td>
                <td className="px-4 py-3">
                  <StatusBadge
                    status={u.is_standard ? 'Standard' : 'Custom Packaging'}
                    variant={u.is_standard ? 'navy' : 'success'}
                  />
                </td>
                <td className="px-4 py-3">
                  {!u.is_standard && (
                    <button
                      onClick={() => api.deleteUnit(u.id).then(load)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Custom Packaging Unit">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#17213B] mb-1">Unit Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value, symbol: e.target.value })}
              placeholder="e.g. Tin, Crate, Jar"
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#17213B] mb-1">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#D3541B] text-white rounded-lg font-medium">
              Save Unit
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const CategoriesPage: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', color: '#D3541B' });

  const load = () => api.getCategories().then(setCategories);
  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createCategory(form);
    setOpen(false);
    setForm({ name: '', description: '', color: '#D3541B' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17213B]">Raw Material Categories</h1>
          <p className="text-sm text-slate-500 mt-1">Organize raw materials into logical procurement groups.</p>
        </div>
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D3541B] text-white text-sm font-medium hover:bg-[#b94715]"
        >
          <Plus className="w-4 h-4" />
          Add Category
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {categories.map((c) => (
          <div key={c.id} className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-xs space-y-2">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.color }} />
                <h3 className="font-bold text-[#17213B]">{c.name}</h3>
              </div>
              <button
                onClick={() => api.deleteCategory(c.id).then(load)}
                className="text-slate-400 hover:text-rose-600"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">{c.description || 'No description'}</p>
            <div className="pt-2 text-xs font-medium text-[#17213B] flex items-center gap-1.5">
              <Tags className="w-3.5 h-3.5 text-slate-400" />
              {c.material_count ?? 0} raw material(s)
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Category">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#17213B] mb-1">Category Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#17213B] mb-1">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#D3541B] text-white rounded-lg font-medium">
              Save Category
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export const ProductsPage: React.FC = () => {
  const [products, setProducts] = useState<MenuProduct[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    category: 'Beverages',
    recipe_id: '',
    selling_price: '200',
    currency: 'INR',
  });

  const load = async () => {
    const [prods, recs] = await Promise.all([api.getProducts(), api.getRecipes()]);
    setProducts(prods);
    setRecipes(recs);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createProduct({
      ...form,
      recipe_id: form.recipe_id ? Number(form.recipe_id) : null,
      selling_price: Number(form.selling_price),
    });
    setOpen(false);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17213B]">Products / Menu Items</h1>
          <p className="text-sm text-slate-500 mt-1">Link restaurant menu items to their underlying recipes and margins.</p>
        </div>
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D3541B] text-white text-sm font-medium hover:bg-[#b94715]"
        >
          <Plus className="w-4 h-4" />
          Add Menu Item
        </button>
      </div>

      <div className="bg-white border border-[#E5E7EB] rounded-xl shadow-xs overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-[#E5E7EB]">
            <tr>
              <th className="px-4 py-3">Menu Item</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Linked Recipe</th>
              <th className="px-4 py-3">Selling Price</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E7EB]">
            {products.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/60">
                <td className="px-4 py-3 font-semibold text-[#17213B] flex items-center gap-2">
                  <UtensilsCrossed className="w-4 h-4 text-[#D3541B]" /> {p.name}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.sku}</td>
                <td className="px-4 py-3">{p.category}</td>
                <td className="px-4 py-3 text-slate-600">{p.recipe_name || 'Not linked'}</td>
                <td className="px-4 py-3 font-semibold">{formatCurrency(p.selling_price, p.currency)}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={p.status} />
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => api.deleteProduct(p.id).then(load)}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Menu Item">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Item Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">SKU</label>
              <input
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="e.g. BEV-05"
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Linked Recipe</label>
              <select
                value={form.recipe_id}
                onChange={(e) => setForm({ ...form, recipe_id: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm bg-white"
              >
                <option value="">None</option>
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Selling Price</label>
              <input
                type="number"
                step="any"
                value={form.selling_price}
                onChange={(e) => setForm({ ...form, selling_price: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#D3541B] text-white rounded-lg font-medium">
              Save Menu Item
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
