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
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, getCompatibleConsumptionUnits, roundDec } from '../lib/unitConversion';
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
        cost_price: String(existing.cost_price || existing.total_recipe_cost || ''),
        selling_price: String(existing.selling_price || ''),
        currency: existing.currency,
        notes: existing.notes || '',
      });
      setIngredients(
        existing.ingredients.map((ing) => ({
          raw_material_id: ing.raw_material_id,
          custom_name: ing.raw_material_name || '',
          quantity: String(ing.quantity),
          unit: ing.unit,
        }))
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
      cost_price: String(item.cost_price || item.total_recipe_cost || ''),
      selling_price: String(item.selling_price || ''),
      currency: item.currency,
      notes: item.notes || '',
    });
    setIngredients(
      item.ingredients.map((ing) => ({
        raw_material_id: ing.raw_material_id,
        custom_name: ing.raw_material_name || '',
        quantity: String(ing.quantity),
        unit: ing.unit,
      }))
    );
    setItemModalOpen(true);
  };

  const addIngredientRow = () => {
    setItemError('');
    setIngredients((prev) => [...prev, { raw_material_id: '', custom_name: '', quantity: '', unit: '' }]);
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
        }));

      if (!itemForm.name.trim()) throw new Error('Food item name is required.');
      if (validIngs.length === 0) {
        throw new Error('Please add at least one ingredient with material, quantity, and unit.');
      }

      const computedRecipeCost = ingredients.reduce((sum, r) => {
        if (r.raw_material_id === '' || !r.quantity) return sum;
        const m = materials.find((x) => x.id === Number(r.raw_material_id));
        if (!m) return sum;
        let factor = 1;
        if (r.unit === 'KG' && m.consumption_unit === 'G') factor = 1000;
        if (r.unit === 'G' && m.consumption_unit === 'KG') factor = 0.001;
        if (r.unit === 'L' && m.consumption_unit === 'ML') factor = 1000;
        if (r.unit === 'ML' && m.consumption_unit === 'L') factor = 0.001;
        return roundDec(sum + Number(r.quantity) * factor * m.cost_per_consumption_unit, 2);
      }, 0);

      const payload = {
        ...itemForm,
        cost_price: itemForm.cost_price !== '' ? Number(itemForm.cost_price) : computedRecipeCost,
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
        <button
          onClick={openCreateItem}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-black text-white text-sm font-medium hover:bg-neutral-800 transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Food Item
        </button>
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

      {/* Available Raw Materials for Factory Recipes */}
      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-black">Available Raw Materials (For Recipes)</h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Raw materials added in Raw Material stock appear here automatically for factory recipes.
            </p>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-black border border-neutral-200">
            {materials.length}
          </span>
        </div>
        {materials.length === 0 ? (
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
                  <th className="px-5 py-3">Recipe / Sales Unit</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {materials.map((m) => {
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
                        <button
                          onClick={() => openRecipeForMaterial(m)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-100"
                        >
                          {hasRecipe ? <Edit3 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                          {hasRecipe ? 'Edit Recipe' : 'Add Recipe'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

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
                value={itemForm.unit}
                onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })}
                placeholder="e.g. Pieces, KG, L, Packet"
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

                  return (
                    <div key={idx} className="flex items-center gap-2">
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
                          setIngredients((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    custom_name: typed,
                                    raw_material_id: matched ? matched.id : '',
                                    unit: matched && !r.unit ? matched.consumption_unit : r.unit,
                                  }
                                : r
                            )
                          );
                        }}
                        placeholder="Select or type ingredient name..."
                        className="flex-1 px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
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
                        className="w-24 px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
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
                        className="px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                      >
                        <option value="">Unit</option>
                        {compatUnits.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => setIngredients((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-neutral-400 hover:text-black"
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
                <div className="pt-2 border-t border-neutral-200 flex items-center justify-between text-xs">
                  <span className="text-neutral-500">Total Recipe Cost (per 1 {itemForm.unit || 'Unit'})</span>
                  <strong className="text-black">
                    {formatCurrency(
                      ingredients.reduce((sum, r) => {
                        if (r.raw_material_id === '' || !r.quantity) return sum;
                        const m = materials.find((x) => x.id === Number(r.raw_material_id));
                        if (!m) return sum;
                        let factor = 1;
                        if (r.unit === 'KG' && m.consumption_unit === 'G') factor = 1000;
                        if (r.unit === 'G' && m.consumption_unit === 'KG') factor = 0.001;
                        if (r.unit === 'L' && m.consumption_unit === 'ML') factor = 1000;
                        if (r.unit === 'ML' && m.consumption_unit === 'L') factor = 0.001;
                        return roundDec(sum + Number(r.quantity) * factor * m.cost_per_consumption_unit, 2);
                      }, 0),
                      itemForm.currency
                    )}
                  </strong>
                </div>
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
