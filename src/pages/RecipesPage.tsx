import React, { useEffect, useState } from 'react';
import { ChefHat, Plus, Trash2, Calculator, Upload, Edit3, CheckCircle2, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, getCompatibleConsumptionUnits, roundDec } from '../lib/unitConversion';
import { ConsumptionUnit, RawMaterial, Recipe } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';

interface DraftIngredient {
  raw_material_id: number | null;
  custom_name?: string;
  quantity: number | '';
  consumption_unit: ConsumptionUnit | '';
}

export const RecipesPage: React.FC = () => {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);

  // Calculator state (calculates required consumption without deducting stock)
  const [calcServings, setCalcServings] = useState<number>(10);
  const [calcResult, setCalcResult] = useState<any>(null);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    name: '',
    image_url: '',
    category: 'Beverages',
    description: '',
    serving_size: '1',
    serving_unit: 'Serving',
    status: 'Active' as 'Active' | 'Inactive',
  });
  const [ingredients, setIngredients] = useState<DraftIngredient[]>([]);

  const load = async () => {
    const [recs, mats] = await Promise.all([api.getRecipes(), api.getRawMaterials()]);
    setRecipes(recs);
    setMaterials(mats);
    if (recs.length > 0 && !selectedRecipe) {
      setSelectedRecipe(recs[0]);
      setCalcServings(recs[0].serving_size * 5);
    } else if (selectedRecipe) {
      const found = recs.find((r) => r.id === selectedRecipe.id);
      if (found) setSelectedRecipe(found);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setError('');
    setForm({
      name: '',
      image_url: '',
      category: '',
      description: '',
      serving_size: '',
      serving_unit: '',
      status: 'Active',
    });
    setIngredients([]);
    setModalOpen(true);
  };

  const openEdit = (recipe: Recipe) => {
    setEditingId(recipe.id);
    setError('');
    setForm({
      name: recipe.name,
      image_url: recipe.image_url,
      category: recipe.category,
      description: recipe.description,
      serving_size: String(recipe.serving_size),
      serving_unit: recipe.serving_unit,
      status: recipe.status,
    });
    setIngredients(
      recipe.ingredients.map((ing) => ({
        raw_material_id: ing.raw_material_id,
        quantity: ing.quantity,
        consumption_unit: ing.consumption_unit,
      }))
    );
    setModalOpen(true);
  };

  const addIngredientRow = () => {
    setError('');
    setIngredients([
      ...ingredients,
      {
        raw_material_id: null,
        custom_name: '',
        quantity: '',
        consumption_unit: '',
      },
    ]);
  };

  const updateIngredientRow = (index: number, patch: Partial<DraftIngredient>) => {
    setIngredients((prev) =>
      prev.map((row, idx) => {
        if (idx !== index) return row;
        const next = { ...row, ...patch };
        if (patch.raw_material_id !== undefined) {
          const mat = materials.find((m) => m.id === patch.raw_material_id);
          if (mat) next.consumption_unit = mat.consumption_unit;
        }
        return next;
      })
    );
  };

  const removeIngredientRow = (index: number) => {
    setIngredients((prev) => prev.filter((_, idx) => idx !== index));
  };

  const computeDraftRowCost = (row: DraftIngredient) => {
    if (!row.raw_material_id) return 0;
    const mat = materials.find((m) => m.id === row.raw_material_id);
    if (!mat) return 0;
    const qtyNum = Number(row.quantity || 0);
    let factor = 1;
    if (row.consumption_unit !== mat.consumption_unit) {
      if (row.consumption_unit === 'KG' && mat.consumption_unit === 'G') factor = 1000;
      if (row.consumption_unit === 'G' && mat.consumption_unit === 'KG') factor = 0.001;
      if (row.consumption_unit === 'L' && mat.consumption_unit === 'ML') factor = 1000;
      if (row.consumption_unit === 'ML' && mat.consumption_unit === 'L') factor = 0.001;
    }
    return roundDec(qtyNum * factor * mat.cost_per_consumption_unit, 2);
  };

  const draftTotalCost = roundDec(
    ingredients.reduce((sum, row) => sum + computeDraftRowCost(row), 0),
    2
  );
  const draftServingCost = roundDec(
    draftTotalCost / (Number(form.serving_size) > 0 ? Number(form.serving_size) : 1),
    2
  );

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await api.uploadImage(file);
    setForm((f) => ({ ...f, image_url: url }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        serving_size: Number(form.serving_size) || 1,
        ingredients: ingredients.map((ing) => ({
          ...ing,
          quantity: Number(ing.quantity || 0),
        })),
      };
      if (editingId) {
        await api.updateRecipe(editingId, payload);
      } else {
        await api.createRecipe(payload);
      }
      setModalOpen(false);
      await load();
    } catch (err: any) {
      setError(err.message || 'Failed to save recipe');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this recipe?')) return;
    await api.deleteRecipe(id);
    if (selectedRecipe?.id === id) setSelectedRecipe(null);
    load();
  };

  const handleCalculate = async () => {
    if (!selectedRecipe) return;
    const res = await api.calculateRecipeConsumption(selectedRecipe.id, calcServings);
    setCalcResult(res);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-black">Recipe Management</h1>
          <p className="text-sm text-neutral-500 mt-1">
            Build menu recipes, auto-calculate ingredient &amp; serving costs, and estimate raw material consumption.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-black text-white text-sm font-medium hover:bg-neutral-800"
        >
          <Plus className="w-4 h-4" />
          Create Recipe
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Recipe List */}
        <div className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200">
            <h2 className="text-sm font-bold text-black">Saved Recipes ({recipes.length})</h2>
          </div>
          <div className="divide-y divide-[#E5E7EB]">
            {recipes.map((r) => (
              <div
                key={r.id}
                onClick={() => {
                  setSelectedRecipe(r);
                  setCalcResult(null);
                  setCalcServings(r.serving_size * 5);
                }}
                className={`p-4 cursor-pointer transition-colors ${
                  selectedRecipe?.id === r.id ? 'bg-neutral-50' : 'hover:bg-neutral-50/50'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {r.image_url ? (
                      <img
                        src={r.image_url}
                        alt={r.name}
                        className="w-11 h-11 rounded-lg object-cover border border-neutral-200"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-neutral-100 text-black flex items-center justify-center">
                        <ChefHat className="w-5 h-5" />
                      </div>
                    )}
                    <div>
                      <div className="text-sm font-bold text-black">{r.name}</div>
                      <div className="text-xs text-neutral-500">
                        {r.category} · {r.ingredients.length} ingredients · {r.serving_size} {r.serving_unit}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-black">{formatCurrency(r.total_cost, 'INR')}</div>
                    <div className="text-[11px] text-neutral-500">
                      {formatCurrency(r.cost_per_serving, 'INR')}/serving
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Selected Recipe Detail & Consumption Calculator */}
        <div className="lg:col-span-7 space-y-6">
          {selectedRecipe ? (
            <>
              <div className="bg-white border border-neutral-200 rounded-xl p-6 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-neutral-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold text-black">{selectedRecipe.name}</h2>
                      <StatusBadge status={selectedRecipe.status} />
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">{selectedRecipe.description || 'No description'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => openEdit(selectedRecipe)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-black hover:bg-neutral-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={() => handleDelete(selectedRecipe.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-black hover:bg-neutral-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                </div>

                {/* Ingredients Table */}
                <div className="border border-neutral-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 border-b border-neutral-200">
                      <tr>
                        <th className="px-4 py-3">Raw Material</th>
                        <th className="px-4 py-3">Quantity</th>
                        <th className="px-4 py-3">Consumption Unit</th>
                        <th className="px-4 py-3 text-right">Cost (Auto)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E7EB]">
                      {selectedRecipe.ingredients.map((ing, i) => (
                        <tr key={i}>
                          <td className="px-4 py-3 font-semibold text-black">{ing.raw_material_name}</td>
                          <td className="px-4 py-3">{ing.quantity}</td>
                          <td className="px-4 py-3">{ing.consumption_unit}</td>
                          <td className="px-4 py-3 text-right font-semibold text-black">
                            {formatCurrency(ing.cost || 0, ing.currency || 'INR')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-neutral-50 border-t border-neutral-200 text-sm">
                      <tr>
                        <td colSpan={3} className="px-4 py-3 font-semibold text-black">
                          Total Recipe Cost ({selectedRecipe.serving_size} {selectedRecipe.serving_unit})
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-black">
                          {formatCurrency(selectedRecipe.total_cost, 'INR')}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={3} className="px-4 py-2 text-xs text-neutral-500">
                          Cost per Serving
                        </td>
                        <td className="px-4 py-2 text-right text-xs font-bold text-black">
                          {formatCurrency(selectedRecipe.cost_per_serving, 'INR')}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                {/* Required Raw Material Consumption Calculator (Read-Only / No Deduction) */}
                <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-black" />
                      <span className="text-xs font-bold uppercase text-black">
                        Production Consumption Calculator (Preview Only — Does Not Deduct Stock)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={calcServings}
                        onChange={(e) => setCalcServings(Number(e.target.value))}
                        className="w-24 px-3 py-1.5 border border-neutral-200 rounded-lg text-sm bg-white"
                      />
                      <span className="text-xs text-neutral-500">servings</span>
                      <button
                        onClick={handleCalculate}
                        className="px-3.5 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-[#1f2d50]"
                      >
                        Calculate Required Qty
                      </button>
                    </div>
                  </div>

                  {calcResult && (
                    <div className="bg-white border border-neutral-200 rounded-lg overflow-hidden mt-2">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 uppercase">
                          <tr>
                            <th className="px-3 py-2">Raw Material</th>
                            <th className="px-3 py-2">Required Qty</th>
                            <th className="px-3 py-2">Available Stock</th>
                            <th className="px-3 py-2">Est. Cost</th>
                            <th className="px-3 py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5E7EB]">
                          {calcResult.requirements.map((req: any) => (
                            <tr key={req.raw_material_id}>
                              <td className="px-3 py-2 font-semibold text-black">{req.raw_material_name}</td>
                              <td className="px-3 py-2 font-bold">
                                {req.required_qty} {req.consumption_unit}
                              </td>
                              <td className="px-3 py-2">
                                {req.available_in_unit.toLocaleString()} {req.consumption_unit}
                              </td>
                              <td className="px-3 py-2">{formatCurrency(req.estimated_cost, req.currency)}</td>
                              <td className="px-3 py-2">
                                {req.sufficient ? (
                                  <span className="inline-flex items-center gap-1 text-black font-medium">
                                    <CheckCircle2 className="w-3.5 h-3.5" /> Sufficient
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-black font-medium">
                                    <AlertTriangle className="w-3.5 h-3.5" /> Shortage
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white border border-neutral-200 rounded-xl p-10 text-center text-sm text-neutral-500">
              Select a recipe to view ingredients and cost breakdown.
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Recipe Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Recipe' : 'Create Recipe'}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          {error && (
            <div className="p-3 rounded-lg bg-neutral-100 border border-neutral-300 text-xs text-black">{error}</div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Recipe Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Cold Coffee"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Category</label>
              <input
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Serving Size</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={form.serving_size}
                  onChange={(e) => setForm({ ...form, serving_size: e.target.value })}
                  className="w-24 px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
                <input
                  value={form.serving_unit}
                  onChange={(e) => setForm({ ...form, serving_unit: e.target.value })}
                  placeholder="e.g. Glass (350 ML)"
                  className="flex-1 px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Recipe Image</label>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-200 rounded-lg text-xs cursor-pointer hover:bg-neutral-50">
                  <Upload className="w-3.5 h-3.5" /> Upload
                  <input type="file" accept=".jpg,.jpeg,.png,.webp" onChange={handleImageUpload} className="hidden" />
                </label>
                {form.image_url && (
                  <img src={form.image_url} alt="" className="w-9 h-9 rounded object-cover border border-neutral-200" />
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-black mb-1">Description</label>
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
          </div>

          {/* Recipe Ingredients Table */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase text-black">Recipe Ingredients</h4>
              <button
                type="button"
                onClick={addIngredientRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-black hover:bg-neutral-50"
              >
                <Plus className="w-3.5 h-3.5" /> Add Ingredient
              </button>
            </div>
            <div className="border border-neutral-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Raw Material / Ingredient</th>
                    <th className="px-3 py-2">Quantity</th>
                    <th className="px-3 py-2">Consumption Unit</th>
                    <th className="px-3 py-2">Cost (Auto)</th>
                    <th className="px-3 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {ingredients.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-xs text-neutral-500">
                        Click <strong>+ Add Ingredient</strong> above to add ingredients to this recipe.
                      </td>
                    </tr>
                  ) : (
                    ingredients.map((row, idx) => {
                      const mat = row.raw_material_id
                        ? materials.find((m) => m.id === row.raw_material_id)
                        : undefined;
                      const compatUnits = mat
                        ? getCompatibleConsumptionUnits(mat.conversion_unit)
                        : (['G', 'KG', 'L', 'ML', 'Piece', 'Unit'] as ConsumptionUnit[]);
                      return (
                        <tr key={idx}>
                          <td className="px-3 py-2 space-y-1">
                            {materials.length > 0 && (
                              <select
                                value={row.raw_material_id ?? 'custom'}
                                onChange={(e) => {
                                  if (e.target.value === 'custom') {
                                    updateIngredientRow(idx, { raw_material_id: null, custom_name: '' });
                                  } else {
                                    updateIngredientRow(idx, {
                                      raw_material_id: Number(e.target.value),
                                      custom_name: '',
                                    });
                                  }
                                }}
                                className="w-full px-2 py-1.5 border border-neutral-200 rounded bg-white"
                              >
                                {materials.map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}
                                  </option>
                                ))}
                                <option value="custom">+ Type Custom Ingredient</option>
                              </select>
                            )}
                            {row.raw_material_id === null && (
                              <input
                                type="text"
                                required
                                placeholder="Ingredient name (e.g. Arabica Coffee)"
                                value={row.custom_name || ''}
                                onChange={(e) =>
                                  updateIngredientRow(idx, { custom_name: e.target.value })
                                }
                                className="w-full px-2 py-1.5 border border-neutral-200 rounded"
                              />
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              step="any"
                              min="0.001"
                              required
                              placeholder="Qty"
                              value={row.quantity}
                              onChange={(e) =>
                                updateIngredientRow(idx, {
                                  quantity: e.target.value === '' ? '' : Number(e.target.value),
                                })
                              }
                              className="w-24 px-2 py-1.5 border border-neutral-200 rounded"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <select
                              required
                              value={row.consumption_unit}
                              onChange={(e) =>
                                updateIngredientRow(idx, {
                                  consumption_unit: e.target.value as ConsumptionUnit | '',
                                })
                              }
                              className="px-2 py-1.5 border border-neutral-200 rounded bg-white"
                            >
                              <option value="">Unit</option>
                              {compatUnits.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="px-3 py-2 font-semibold text-black">
                            {formatCurrency(computeDraftRowCost(row), mat?.currency || 'INR')}
                          </td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              onClick={() => removeIngredientRow(idx)}
                              className="p-1 text-neutral-400 hover:text-black"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-end gap-6 text-xs pt-1">
              <span>
                Total Recipe Cost: <strong className="text-black">{formatCurrency(draftTotalCost, 'INR')}</strong>
              </span>
              <span>
                Cost / Serving: <strong className="text-black">{formatCurrency(draftServingCost, 'INR')}</strong>
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm border border-neutral-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm bg-black text-white rounded-lg font-semibold hover:bg-neutral-800"
            >
              Save Recipe
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
