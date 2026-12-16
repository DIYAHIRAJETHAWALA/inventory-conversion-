import React, { useEffect, useState } from 'react';
import { Plus, Trash2, ChefHat, Calculator, AlertCircle, Upload, Clock } from 'lucide-react';
import { api } from '../lib/api';
import {
  computeLivePreview,
  formatCurrency,
  getCompatibleConsumptionUnits,
  getCompatibleDisplayUnits,
} from '../lib/unitConversion';
import { ConsumptionUnit, DisplayFormatMode, RawMaterial, Recipe, StandardUnit } from '../types';
import { Modal } from './Modal';

interface AddStockModalProps {
  open: boolean;
  onClose: () => void;
  materials: RawMaterial[];
  initialMaterial?: RawMaterial | null;
  initialMode?: 'existing' | 'new' | 'recipe';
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

interface DraftIngredient {
  raw_material_id: number | null;
  custom_name?: string;
  quantity: string;
  consumption_unit: ConsumptionUnit | '';
}

export const AddStockModal: React.FC<AddStockModalProps> = ({
  open,
  onClose,
  materials,
  initialMaterial,
  initialMode,
  onSuccess,
}) => {
  const [mode, setMode] = useState<'new' | 'recipe'>(initialMode === 'recipe' ? 'recipe' : 'new');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [changingMat, setChangingMat] = useState(false);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Existing material stock intake form (all blank initially)
  const [stockForm, setStockForm] = useState({
    quantity: '',
    unit: '',
    expiry_date: '',
    tx_type: 'PURCHASE',
    notes: '',
  });

  // New raw material + stock form (all blank initially for manual entry)
  const [newForm, setNewForm] = useState({
    name: '',
    purchase_unit_name: '',
    conversion_qty: '',
    conversion_unit: 'KG' as StandardUnit,
    purchase_quantity: '',
    purchase_price: '',
    currency: 'INR' as 'INR' | 'USD',
    consumption_unit: 'G' as ConsumptionUnit,
    display_mode: 'PACK_AND_TOTAL' as DisplayFormatMode,
    display_unit: '',
    display_pack_name: '',
    display_pack_qty: '',
    min_stock_level: '',
    expiry_date: '',
  });

  // Create Recipe tab state (matches Add Recipe screenshot)
  const [recipeForm, setRecipeForm] = useState({
    name: '',
    description: '',
    image_url: '',
    making_price: '',
    selling_price: '',
    has_active_hours: false,
    active_hours_start: '',
    active_hours_end: '',
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Process / Recipe ingredients
  const [includeRecipe, setIncludeRecipe] = useState(false);
  const [recipeProcess, setRecipeProcess] = useState('');
  const [recipeIngredients, setRecipeIngredients] = useState<DraftIngredient[]>([]);

  useEffect(() => {
    if (!open) return;
    setError('');
    api.getRecipes().then(setRecipes).catch(() => setRecipes([]));

    if (initialMode === 'recipe') {
      setMode('recipe');
    } else {
      setMode('new');
    }
    setSelectedId(null);
    setChangingMat(false);
    setIncludeRecipe(false);
    setRecipeProcess('');
    setRecipeIngredients([]);
    setRecipeForm({
      name: '',
      description: '',
      image_url: '',
      making_price: '',
      selling_price: '',
      has_active_hours: false,
      active_hours_start: '',
      active_hours_end: '',
    });
    setNewForm({
      name: '',
      purchase_unit_name: '',
      conversion_qty: '',
      conversion_unit: 'KG',
      purchase_quantity: '',
      purchase_price: '',
      currency: 'INR',
      consumption_unit: 'G',
      display_mode: 'PACK_AND_TOTAL',
      display_unit: '',
      display_pack_name: '',
      display_pack_qty: '',
      min_stock_level: '',
      expiry_date: '',
    });
  }, [open, materials, initialMaterial, initialMode]);

  const selectedMat = materials.find((m) => m.id === selectedId) || materials[0] || null;
  const linkedRecipes = selectedMat
    ? recipes.filter(
        (r) =>
          r.name.toLowerCase().includes(selectedMat.name.toLowerCase()) ||
          r.ingredients.some((ing) => ing.raw_material_id === selectedMat.id)
      )
    : [];

  const handleNewConvUnitChange = (u: StandardUnit) => {
    const compat = getCompatibleConsumptionUnits(u);
    const nextCons = compat.includes(newForm.consumption_unit) ? newForm.consumption_unit : compat[0];
    setNewForm({
      ...newForm,
      conversion_unit: u,
      consumption_unit: nextCons,
    });
  };

  const newPreview = computeLivePreview({
    purchaseUnitName: newForm.purchase_unit_name,
    purchaseQuantity: Number(newForm.purchase_quantity || 0),
    conversionQty: Number(newForm.conversion_qty || 0),
    conversionUnit: newForm.conversion_unit,
    consumptionUnit: newForm.consumption_unit,
    displayMode: newForm.display_mode,
    displayUnit: (newForm.display_unit || newForm.conversion_unit) as StandardUnit,
    displayPackName: newForm.display_pack_name,
    displayPackQty: newForm.display_pack_qty ? Number(newForm.display_pack_qty) : undefined,
    purchasePrice: Number(newForm.purchase_price || 0),
  });

  const handleRecipePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setError('');
    try {
      const url = await api.uploadImage(file);
      setRecipeForm((f) => ({ ...f, image_url: url }));
    } catch (err: any) {
      setError(err.message || 'Photo upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const addIngredientRow = () => {
    setRecipeIngredients((prev) => [
      ...prev,
      {
        raw_material_id: null,
        custom_name: '',
        quantity: '',
        consumption_unit: '',
      },
    ]);
  };

  const renderIngredientRows = () => (
    <div className="space-y-2">
      {recipeIngredients.length === 0 ? (
        <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50/60 text-center text-xs text-neutral-500">
          Add raw materials or type custom ingredients.
        </div>
      ) : (
        recipeIngredients.map((row, idx) => (
          <div key={idx} className="flex items-center gap-2">
            {materials.length > 0 && row.raw_material_id !== null ? (
              <select
                value={row.raw_material_id}
                onChange={(e) => {
                  if (e.target.value === 'custom') {
                    setRecipeIngredients((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, raw_material_id: null, custom_name: '' } : r))
                    );
                  } else {
                    const m = materials.find((x) => x.id === Number(e.target.value));
                    setRecipeIngredients((prev) =>
                      prev.map((r, i) =>
                        i === idx
                          ? {
                              ...r,
                              raw_material_id: Number(e.target.value),
                              consumption_unit: m ? m.consumption_unit : r.consumption_unit,
                            }
                          : r
                      )
                    );
                  }
                }}
                className="flex-1 px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
              >
                {materials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
                <option value="custom">+ Type Custom Ingredient</option>
              </select>
            ) : (
              <input
                type="text"
                placeholder="Ingredient name (e.g. Flour)"
                value={row.custom_name || ''}
                onChange={(e) =>
                  setRecipeIngredients((prev) =>
                    prev.map((r, i) => (i === idx ? { ...r, custom_name: e.target.value } : r))
                  )
                }
                className="flex-1 px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
              />
            )}
            <input
              type="number"
              step="any"
              min="0.001"
              placeholder="Qty"
              value={row.quantity}
              onChange={(e) =>
                setRecipeIngredients((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
                )
              }
              className="w-24 px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
            />
            <select
              required
              value={row.consumption_unit}
              onChange={(e) =>
                setRecipeIngredients((prev) =>
                  prev.map((r, i) => (i === idx ? { ...r, consumption_unit: e.target.value as ConsumptionUnit | '' } : r))
                )
              }
              className="px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
            >
              <option value="">Unit</option>
              {(['KG', 'G', 'L', 'ML', 'Piece', 'Unit'] as ConsumptionUnit[]).map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setRecipeIngredients((prev) => prev.filter((_, i) => i !== idx))}
              className="p-1.5 text-neutral-400 hover:text-black"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))
      )}
    </div>
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      if (mode === 'recipe') {
        if (!recipeForm.name.trim()) throw new Error('Recipe Name is required.');
        const validIngs = recipeIngredients
          .filter(
            (r) =>
              (r.raw_material_id || r.custom_name?.trim()) &&
              Number(r.quantity) > 0 &&
              r.consumption_unit !== ''
          )
          .map((r) => ({
            raw_material_id: r.raw_material_id,
            custom_name: r.custom_name?.trim(),
            quantity: Number(r.quantity),
            consumption_unit: r.consumption_unit,
          }));
        if (validIngs.length === 0) {
          throw new Error('Please add at least one ingredient with name, quantity > 0, and unit.');
        }

        const hoursText = recipeForm.has_active_hours
          ? ` [Active: ${recipeForm.active_hours_start || '00:00'} - ${recipeForm.active_hours_end || '23:59'}]`
          : '';
        const priceNote =
          recipeForm.making_price || recipeForm.selling_price
            ? ` [Making: ${recipeForm.making_price || '0'}, Selling: ${recipeForm.selling_price || '0'}]`
            : '';

        await api.createRecipe({
          name: recipeForm.name.trim(),
          image_url: recipeForm.image_url,
          category: 'Recipe',
          description: `${recipeForm.description.trim()}${hoursText}${priceNote}`.trim(),
          serving_size: 1,
          serving_unit: 'Serving',
          status: 'Active',
          ingredients: validIngs,
        });
      } else {
        if (!newForm.name.trim()) throw new Error('Raw Material Name is required.');
        if (!newForm.purchase_unit_name.trim()) throw new Error('Purchase Unit Name is required.');
        if (!newForm.conversion_qty || Number(newForm.conversion_qty) <= 0) {
          throw new Error('Conversion Quantity must be greater than 0.');
        }

        const created = await api.createRawMaterial({
          name: newForm.name.trim(),
          description: recipeProcess.trim(),
          status: 'Active',
          purchase_unit_name: newForm.purchase_unit_name.trim(),
          purchase_quantity: Number(newForm.purchase_quantity || 0),
          conversion_qty: Number(newForm.conversion_qty),
          conversion_unit: newForm.conversion_unit,
          purchase_price: Number(newForm.purchase_price || 0),
          avg_purchase_price: Number(newForm.purchase_price || 0),
          currency: newForm.currency,
          consumption_unit: newForm.consumption_unit,
          display_mode: newForm.display_mode,
          display_unit: newForm.display_unit.trim() || null,
          display_pack_name: newForm.display_pack_name.trim() || null,
          display_pack_qty: newForm.display_pack_qty ? Number(newForm.display_pack_qty) : null,
          min_stock_level: Number(newForm.min_stock_level || 0),
          min_stock_unit: newForm.conversion_unit,
        });

        if (includeRecipe && recipeIngredients.length > 0) {
          const validIngs = recipeIngredients
            .filter((r) => (r.raw_material_id || r.custom_name?.trim()) && Number(r.quantity) > 0)
            .map((r) => ({
              raw_material_id: r.raw_material_id,
              custom_name: r.custom_name?.trim(),
              quantity: Number(r.quantity),
              consumption_unit: r.consumption_unit,
            }));
          if (validIngs.length > 0) {
            await api.createRecipe({
              name: `${created.name} Making Process`,
              category: 'Prepared Material',
              description: recipeProcess.trim(),
              serving_size: 1,
              serving_unit: created.consumption_unit,
              status: 'Active',
              ingredients: validIngs,
            });
          }
        }
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const compatConsUnits = getCompatibleConsumptionUnits(newForm.conversion_unit);
  const compatDispUnits = getCompatibleDisplayUnits(newForm.conversion_unit);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'recipe' ? 'Add Recipe' : 'Add Stock'}
      subtitle={
        mode === 'recipe'
          ? 'Define a recipe with ingredients, photo, and optional prices.'
          : 'Add stock for an existing raw material, create a new raw material, or create a recipe.'
      }
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Mode Switcher: Only New Raw Material & Create Recipe */}
        <div className="flex items-center gap-1.5 p-1 rounded-lg bg-neutral-100 border border-neutral-200">
          <button
            type="button"
            onClick={() => setMode('new')}
            className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              mode === 'new' ? 'bg-white text-black shadow-xs' : 'text-neutral-600 hover:text-black'
            }`}
          >
            + New Raw Material
          </button>
          <button
            type="button"
            onClick={() => setMode('recipe')}
            className={`flex-1 py-1.5 rounded-md text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 ${
              mode === 'recipe' ? 'bg-white text-black shadow-xs' : 'text-neutral-600 hover:text-black'
            }`}
          >
            <ChefHat className="w-3.5 h-3.5" />
            Create Recipe
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-neutral-100 border border-neutral-300 text-xs text-black">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'recipe' ? (
          /* CREATE RECIPE FORM (matches uploaded Add Recipe screenshots) */
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-black mb-1">
                Name <span className="text-black">*</span>
              </label>
              <input
                type="text"
                required
                value={recipeForm.name}
                onChange={(e) => setRecipeForm({ ...recipeForm, name: e.target.value })}
                placeholder="e.g. House Marinara"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-black mb-1">Description</label>
              <textarea
                rows={2}
                value={recipeForm.description}
                onChange={(e) => setRecipeForm({ ...recipeForm, description: e.target.value })}
                placeholder="e.g. Slow-cooked tomato sauce with herbs"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-black mb-1">Photo</label>
              <label className="flex flex-col items-center justify-center p-5 border border-dashed border-neutral-200 rounded-xl bg-white hover:bg-neutral-50 cursor-pointer transition-colors">
                {recipeForm.image_url ? (
                  <img
                    src={recipeForm.image_url}
                    alt="Recipe preview"
                    className="h-20 w-20 rounded-lg object-cover border border-neutral-200"
                  />
                ) : (
                  <>
                    <div className="w-9 h-9 rounded-full bg-neutral-100 text-black flex items-center justify-center mb-2">
                      <Upload className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-semibold text-black">
                      {uploadingPhoto ? 'Uploading...' : 'Select photo from device'}
                    </span>
                    <span className="text-[11px] text-neutral-500 mt-0.5">JPG, PNG, WebP · max 5 MB</span>
                  </>
                )}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  onChange={handleRecipePhotoUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Making Price</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={recipeForm.making_price}
                  onChange={(e) => setRecipeForm({ ...recipeForm, making_price: e.target.value })}
                  placeholder="e.g. 40.00"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Selling Price</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={recipeForm.selling_price}
                  onChange={(e) => setRecipeForm({ ...recipeForm, selling_price: e.target.value })}
                  placeholder="e.g. 120.00"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
            </div>

            {/* Active Hours */}
            <div className="p-3 rounded-xl border border-neutral-200 space-y-2">
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-black cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recipeForm.has_active_hours}
                    onChange={(e) =>
                      setRecipeForm({ ...recipeForm, has_active_hours: e.target.checked })
                    }
                    className="rounded border-neutral-300 accent-black"
                  />
                  <Clock className="w-3.5 h-3.5 text-neutral-500" />
                  Active Hours
                </label>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-neutral-100 text-black border border-neutral-300">
                  24-hour format
                </span>
              </div>
              {recipeForm.has_active_hours && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input
                    type="time"
                    value={recipeForm.active_hours_start}
                    onChange={(e) =>
                      setRecipeForm({ ...recipeForm, active_hours_start: e.target.value })
                    }
                    className="px-2.5 py-1.5 border border-neutral-200 rounded-lg text-xs"
                  />
                  <input
                    type="time"
                    value={recipeForm.active_hours_end}
                    onChange={(e) =>
                      setRecipeForm({ ...recipeForm, active_hours_end: e.target.value })
                    }
                    className="px-2.5 py-1.5 border border-neutral-200 rounded-lg text-xs"
                  />
                </div>
              )}
            </div>

            {/* Ingredients */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-black">Ingredients</span>
                <button
                  type="button"
                  onClick={addIngredientRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-50"
                >
                  <Plus className="w-3.5 h-3.5" /> Add ingredient
                </button>
              </div>
              {renderIngredientRows()}
            </div>
          </div>
        ) : (
          /* NEW RAW MATERIAL + STOCK MANUAL ENTRY */
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-black mb-1">
                Raw Material Name <span className="text-black">*</span>
              </label>
              <input
                type="text"
                required
                value={newForm.name}
                onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
                placeholder="e.g. Burger Bun, Arabica Coffee Beans"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>

            <div className="p-3.5 rounded-xl border border-neutral-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-black">
                  Purchase Unit &amp; Conversion
                </span>
                <Calculator className="w-4 h-4 text-black" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">Purchase Unit *</label>
                  <input
                    type="text"
                    required
                    list="modal-pack-units"
                    value={newForm.purchase_unit_name}
                    onChange={(e) => setNewForm({ ...newForm, purchase_unit_name: e.target.value })}
                    placeholder="Goon, Bag, Box..."
                    className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
                  />
                  <datalist id="modal-pack-units">
                    {SUGGESTED_PURCHASE_UNITS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">
                    1 {newForm.purchase_unit_name || 'Unit'} =
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.0001"
                    required
                    value={newForm.conversion_qty}
                    onChange={(e) => setNewForm({ ...newForm, conversion_qty: e.target.value })}
                    placeholder="e.g. 25"
                    className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">Conv. Unit</label>
                  <select
                    value={newForm.conversion_unit}
                    onChange={(e) => handleNewConvUnitChange(e.target.value as StandardUnit)}
                    className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                  >
                    {CONVERSION_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">Purchase Qty</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={newForm.purchase_quantity}
                    onChange={(e) => setNewForm({ ...newForm, purchase_quantity: e.target.value })}
                    placeholder="e.g. 10"
                    className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">
                    Consumption Unit
                  </label>
                  <select
                    value={newForm.consumption_unit}
                    onChange={(e) =>
                      setNewForm({ ...newForm, consumption_unit: e.target.value as ConsumptionUnit })
                    }
                    className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                  >
                    {compatConsUnits.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">
                    Display Format (e.g. Goons, Packets, Box...)
                  </label>
                  <input
                    type="text"
                    list="modal-pack-units"
                    value={newForm.display_pack_name}
                    onChange={(e) =>
                      setNewForm({
                        ...newForm,
                        display_mode: 'PACK_AND_TOTAL',
                        display_pack_name: e.target.value,
                      })
                    }
                    placeholder={newForm.purchase_unit_name || 'Goons, Packets, Box, Crate...'}
                    className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">
                    Display Unit (e.g. KG, G, ML, L, Pouch...)
                  </label>
                  <input
                    type="text"
                    list="modal-display-units"
                    value={newForm.display_unit}
                    onChange={(e) => setNewForm({ ...newForm, display_unit: e.target.value })}
                    placeholder="KG, G, ML, L, Pouch, Sachet..."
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
                    Price / {newForm.purchase_unit_name || 'Unit'}
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={newForm.purchase_price}
                      onChange={(e) => setNewForm({ ...newForm, purchase_price: e.target.value })}
                      placeholder="0.00"
                      className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
                    />
                    <select
                      value={newForm.currency}
                      onChange={(e) => setNewForm({ ...newForm, currency: e.target.value as 'INR' | 'USD' })}
                      className="px-2 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
                    >
                      <option value="INR">INR</option>
                      <option value="USD">USD</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">
                    Min Stock ({newForm.conversion_unit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={newForm.min_stock_level}
                    onChange={(e) => setNewForm({ ...newForm, min_stock_level: e.target.value })}
                    placeholder="e.g. 50"
                    className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-black mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={newForm.expiry_date}
                    onChange={(e) => setNewForm({ ...newForm, expiry_date: e.target.value })}
                    className="w-full px-2.5 py-2 border border-neutral-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-neutral-50 border border-neutral-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>
                  1 {newForm.purchase_unit_name || 'Unit'} = {newForm.conversion_qty || 0} {newForm.conversion_unit}
                  {' · '}
                  Display: <strong className="text-black">{newPreview.displayExample}</strong>
                </span>
                <span className="font-semibold text-black">
                  {formatCurrency(newPreview.totalCost, newForm.currency)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Optional Making Process / Recipe Section (for Existing & New Raw Material tabs) */}
        {mode !== 'recipe' && (
          <div className="border border-neutral-200 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-black cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeRecipe}
                  onChange={(e) => setIncludeRecipe(e.target.checked)}
                  className="rounded border-neutral-300 accent-black"
                />
                <ChefHat className="w-4 h-4 text-black" />
                Add Making Process / Recipe (Optional)
              </label>
            </div>

            {includeRecipe && (
              <div className="space-y-2.5 pt-1">
                <textarea
                  rows={2}
                  value={recipeProcess}
                  onChange={(e) => setRecipeProcess(e.target.value)}
                  placeholder="Describe making process (e.g. Mix flour, yeast, butter; proof 45 mins; bake at 200°C)..."
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-xs"
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-neutral-500 uppercase">
                    Recipe Ingredients (Does not deduct stock)
                  </span>
                  <button
                    type="button"
                    onClick={addIngredientRow}
                    className="text-xs font-medium text-black hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Add Ingredient
                  </button>
                </div>
                {renderIngredientRows()}
              </div>
            )}
          </div>
        )}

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
            {saving ? 'Saving...' : mode === 'recipe' ? 'Create Recipe' : 'Add Stock'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
