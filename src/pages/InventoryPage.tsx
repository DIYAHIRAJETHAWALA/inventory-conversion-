import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus,
  ShoppingCart,
  CheckCircle2,
  XCircle,
  Trash2,
  Search,
  ChefHat,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, roundDec } from '../lib/unitConversion';
import { MenuProduct, PurchaseOrder, RawMaterial, Recipe, Supplier } from '../types';
import { TopTabs } from '../components/TopTabs';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { NotificationBell } from '../components/NotificationBell';
import { AddStockModal } from '../components/AddStockModal';

export const InventoryPage: React.FC = () => {
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [products, setProducts] = useState<MenuProduct[]>([]);
  const [hoveredPoId, setHoveredPoId] = useState<number | null>(null);
  const [selectedPo, setSelectedPo] = useState<PurchaseOrder | null>(null);

  // Add Inventory Stock (Recipe) Modal - matches screenshot 2
  const [showAddInventoryStock, setShowAddInventoryStock] = useState(false);
  const [recipeSearch, setRecipeSearch] = useState('');
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [invUnits, setInvUnits] = useState('');
  const [invSellingPrice, setInvSellingPrice] = useState('');
  const [invCurrency, setInvCurrency] = useState<'INR' | 'USD'>('INR');
  const [showRecipeBuilder, setShowRecipeBuilder] = useState(false);

  // New Purchase Order Modal (for Restock from Notification Bell)
  const [showCreatePO, setShowCreatePO] = useState(false);
  const [poForm, setPoForm] = useState({
    supplier_id: '',
    expected_date: '',
    notes: '',
    currency: 'INR' as 'INR' | 'USD',
  });
  const [poItems, setPoItems] = useState<{ raw_material_id: number; purchase_qty: number; unit_price: number }[]>([]);

  // Locked PO Detail Modal
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  const loadAll = async () => {
    const [mats, pos, sups, recs, prods] = await Promise.all([
      api.getRawMaterials(),
      api.getPurchaseOrders(),
      api.getSuppliers(),
      api.getRecipes(),
      api.getProducts(),
    ]);
    setMaterials(mats);
    setOrders(pos);
    setSuppliers(sups);
    setRecipes(recs);
    setProducts(prods);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openAddInventoryStock = () => {
    setRecipeSearch('');
    setSelectedRecipe(null);
    setInvUnits('');
    setInvSellingPrice('');
    setInvCurrency('INR');
    setShowAddInventoryStock(true);
  };

  const handleSaveInventoryStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecipe) return;
    await api.createProduct({
      name: `${selectedRecipe.name} (${invUnits || 1} ${selectedRecipe.serving_unit || 'Units'})`,
      sku: `INV-${selectedRecipe.id}-${Date.now().toString().slice(-4)}`,
      category: selectedRecipe.category || 'Prepared',
      recipe_id: selectedRecipe.id,
      selling_price: Number(invSellingPrice || 0),
      currency: invCurrency,
      status: 'Active',
    });
    setShowAddInventoryStock(false);
    await loadAll();
  };

  const filteredRecipes = recipes.filter((r) =>
    r.name.toLowerCase().includes(recipeSearch.trim().toLowerCase())
  );

  const openCreatePO = (targetMat?: RawMaterial) => {
    setPoForm({
      supplier_id: targetMat?.supplier_id
        ? String(targetMat.supplier_id)
        : suppliers[0]
        ? String(suppliers[0].id)
        : '',
      expected_date: '',
      notes: '',
      currency: targetMat?.currency || 'INR',
    });
    const mat = targetMat || materials[0];
    if (mat) {
      setPoItems([
        {
          raw_material_id: mat.id,
          purchase_qty: 5,
          unit_price: mat.avg_purchase_price,
        },
      ]);
    } else {
      setPoItems([]);
    }
    setShowCreatePO(true);
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createPurchaseOrder({
      ...poForm,
      supplier_id: poForm.supplier_id ? Number(poForm.supplier_id) : null,
      items: poItems,
    });
    setShowCreatePO(false);
    await loadAll();
  };

  const handleReceivePO = async (po: PurchaseOrder, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!confirm(`Mark ${po.po_number} as Received? This will add purchase batches and update factory stock.`)) return;
    await api.receivePurchaseOrder(po.id);
    await loadAll();
  };

  const handleCancelPO = async (po: PurchaseOrder, e?: React.MouseEvent) => {
    e?.stopPropagation();
    await api.cancelPurchaseOrder(po.id);
    await loadAll();
  };

  const handleDeletePO = async (po: PurchaseOrder, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!confirm(`Delete ${po.po_number}?`)) return;
    await api.deletePurchaseOrder(po.id);
    await loadAll();
  };

  const lowStockCount = materials.filter((m) => m.is_low_stock).length;

  const orderedMaterialIds = orders
    .filter((o) => o.status === 'Ordered' || o.status === 'Draft')
    .flatMap((o) => o.items.map((it) => it.raw_material_id));

  return (
    <div className="space-y-5">
      {/* Top Breadcrumb Bar */}
      <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
        <div className="flex items-center gap-2 text-xs text-neutral-500">
          <span>Inventory &amp; Supply</span>
          <span>&gt;</span>
          <span className="font-semibold text-black">Inventory</span>
        </div>
        <NotificationBell
          materials={materials}
          orderedMaterialIds={orderedMaterialIds}
          onRestockClick={(mat) => openCreatePO(mat)}
        />
      </div>

      <TopTabs />

      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-black">Inventory barrel</h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            Factory stock and purchase orders are combined into one layer. Hover to preview or click to open details.
          </p>
        </div>
        <button
          onClick={openAddInventoryStock}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-black text-white text-sm font-medium hover:bg-neutral-800 transition-colors shadow-xs self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add stock
        </button>
      </div>

      {/* Two-Panel Barrel Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* LEFT PANEL: Barrel stock */}
        <div className="lg:col-span-5 bg-white border border-neutral-200 rounded-xl shadow-xs flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-black">Barrel stock</h2>
              <p className="text-xs text-neutral-500 mt-0.5">Current factory storage stacked by quantity.</p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-black border border-neutral-200">
              {products.length + materials.length}
            </span>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between">
            {products.length === 0 && materials.length === 0 ? (
              <div className="py-16 text-center flex flex-col items-center justify-center">
                <p className="text-sm font-semibold text-black">No factory stock yet</p>
                <p className="text-xs text-neutral-500 mt-1 mb-4">
                  Create a purchase order or add raw material stock to see it stacked here.
                </p>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={openAddInventoryStock}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add stock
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
              <div className="space-y-3">
                {products.map((p) => (
                  <div key={`prod-${p.id}`} className="p-3 rounded-lg border border-neutral-200 bg-neutral-50/60">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-bold text-black flex items-center gap-1.5">
                        <ChefHat className="w-3.5 h-3.5" />
                        {p.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-black">
                          {formatCurrency(p.selling_price, p.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteProduct(p.id);
                            loadAll();
                          }}
                          className="text-neutral-400 hover:text-black"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      Recipe: {p.recipe_name || '—'} · {p.category}
                    </div>
                  </div>
                ))}
                {materials.map((m) => {
                  const ratio =
                    m.min_stock_base > 0
                      ? Math.min(100, Math.max(10, (m.current_stock_base / (m.min_stock_base * 2)) * 100))
                      : 100;
                  return (
                    <div key={m.id} className="p-3 rounded-lg border border-neutral-200 bg-white">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-black">{m.name}</span>
                        <span className="font-bold text-black">{m.display_primary}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${m.is_low_stock ? 'bg-black' : 'bg-black'}`}
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-neutral-500 mt-1.5">
                        <span>{formatCurrency(m.stock_value, m.currency)}</span>
                        <span>
                          {m.available_consumption_qty.toLocaleString()} {m.consumption_unit}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {materials.length > 0 && (
              <div className="pt-5 mt-5 border-t border-neutral-200 flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => openCreatePO()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800"
                >
                  <Plus className="w-3.5 h-3.5" /> New Purchase Order
                </button>
                <Link
                  to="/raw-materials"
                  className="inline-flex items-center px-3.5 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-50"
                >
                  Manage raw materials
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Purchase Orders */}
        <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl shadow-xs flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-black">Purchase Orders</h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Hover to preview · click to lock order details · receive stock into factory barrel.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-black border border-neutral-200">
              {orders.length}
            </span>
          </div>

          <div className="divide-y divide-[#E5E7EB] flex-1">
            {orders.length === 0 ? (
              <div className="py-20 text-center px-6">
                <p className="text-sm font-semibold text-black">No purchase orders yet</p>
                <p className="text-xs text-neutral-500 mt-1">
                  Click "Add stock" to create your first factory purchase order.
                </p>
              </div>
            ) : (
              orders.map((po) => (
                <div
                  key={po.id}
                  onMouseEnter={() => setHoveredPoId(po.id)}
                  onMouseLeave={() => setHoveredPoId(null)}
                  onClick={() => {
                    setSelectedPo(po);
                    setDetailModalOpen(true);
                  }}
                  className="p-4 cursor-pointer hover:bg-neutral-50/50 transition-colors"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-neutral-50 border border-neutral-200 flex items-center justify-center text-black shrink-0">
                        <ShoppingCart className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-black">{po.po_number}</span>
                          <StatusBadge status={po.status} />
                        </div>
                        <div className="text-xs text-neutral-500 mt-0.5">
                          Supplier: <strong className="text-black">{po.supplier_name}</strong> ·{' '}
                          {po.items.length} item(s) · Expected: {po.expected_date || 'Immediate'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <div className="text-right">
                        <div className="text-sm font-bold text-black">
                          {formatCurrency(po.total_amount, po.currency)}
                        </div>
                      </div>
                      {(po.status === 'Ordered' || po.status === 'Draft') && (
                        <>
                          <button
                            onClick={(e) => handleReceivePO(po, e)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Receive
                          </button>
                          <button
                            onClick={(e) => handleCancelPO(po, e)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-black hover:bg-neutral-100"
                            title="Cancel PO"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        onClick={(e) => handleDeletePO(po, e)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-medium text-neutral-500 hover:text-black hover:bg-neutral-100"
                        title="Delete PO"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {hoveredPoId === po.id && po.items.length > 0 && (
                    <div className="mt-3 pt-2.5 border-t border-dashed border-neutral-200 text-xs text-neutral-600 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Items:{' '}
                        {po.items
                          .map((it) => `${it.raw_material_name} (${it.purchase_qty} ${it.purchase_unit_name})`)
                          .join(', ')}
                      </span>
                      <span className="text-black font-medium">Click for full breakdown →</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* PO Detail Modal */}
      <Modal
        open={detailModalOpen}
        onClose={() => setDetailModalOpen(false)}
        title={selectedPo ? `${selectedPo.po_number} — Order Details` : 'Order Details'}
        subtitle={selectedPo ? `Supplier: ${selectedPo.supplier_name} · Status: ${selectedPo.status}` : undefined}
        maxWidth="max-w-3xl"
      >
        {selectedPo && (
          <div className="space-y-4">
            <div className="border border-neutral-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Raw Material</th>
                    <th className="px-3 py-2.5">Purchase Qty</th>
                    <th className="px-3 py-2.5">Converted Equivalent</th>
                    <th className="px-3 py-2.5">Unit Price</th>
                    <th className="px-3 py-2.5 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {selectedPo.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-3 py-2.5 font-semibold text-black">{it.raw_material_name}</td>
                      <td className="px-3 py-2.5">
                        {it.purchase_qty} {it.purchase_unit_name}
                      </td>
                      <td className="px-3 py-2.5 text-neutral-600">
                        {roundDec((it.purchase_qty || 0) * (it.conversion_qty || 1), 3)} {it.conversion_unit}
                      </td>
                      <td className="px-3 py-2.5">{formatCurrency(it.unit_price, selectedPo.currency)}</td>
                      <td className="px-3 py-2.5 text-right font-semibold">
                        {formatCurrency(it.line_total || 0, selectedPo.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Inventory Stock Modal (matches uploaded screenshot) */}
      <Modal
        open={showAddInventoryStock}
        onClose={() => setShowAddInventoryStock(false)}
        title="Add Inventory Stock"
        subtitle="Pick a recipe, then record how many units to store and the selling price."
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveInventoryStock} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-black mb-1.5">Recipe</label>
            <div className="border border-neutral-200 rounded-xl overflow-hidden bg-white">
              <div className="relative border-b border-neutral-200">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recipeSearch}
                  onChange={(e) => setRecipeSearch(e.target.value)}
                  placeholder="Search recipes..."
                  className="w-full pl-9 pr-3 py-2.5 text-sm focus:outline-none"
                />
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-neutral-200">
                {filteredRecipes.length === 0 ? (
                  <div className="py-8 text-center text-xs text-neutral-500">
                    No matching recipe.
                  </div>
                ) : (
                  filteredRecipes.map((r) => {
                    const isSelected = selectedRecipe?.id === r.id;
                    return (
                      <button
                        type="button"
                        key={r.id}
                        onClick={() => setSelectedRecipe(r)}
                        className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between text-xs transition-colors ${
                          isSelected ? 'bg-black text-white' : 'hover:bg-neutral-50 text-black'
                        }`}
                      >
                        <span className="font-semibold flex items-center gap-2">
                          <ChefHat className="w-3.5 h-3.5" />
                          {r.name}
                        </span>
                        <span className={isSelected ? 'text-neutral-200' : 'text-neutral-500'}>
                          {r.ingredients.length} ingredients
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
            <p className="text-xs text-neutral-500 mt-2">
              Create a recipe first, then add inventory stock here.{' '}
              <button
                type="button"
                onClick={() => {
                  setShowAddInventoryStock(false);
                  setShowRecipeBuilder(true);
                }}
                className="font-semibold text-black underline hover:no-underline"
              >
                Open recipe builder
              </button>
            </p>
          </div>

          {selectedRecipe && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Units to Store *</label>
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  required
                  value={invUnits}
                  onChange={(e) => setInvUnits(e.target.value)}
                  placeholder="e.g. 10"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Selling Price</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={invSellingPrice}
                  onChange={(e) => setInvSellingPrice(e.target.value)}
                  placeholder="e.g. 120.00"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Currency</label>
                <select
                  value={invCurrency}
                  onChange={(e) => setInvCurrency(e.target.value as 'INR' | 'USD')}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm bg-white"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                </select>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setShowAddInventoryStock(false)}
              className="px-4 py-2 text-sm border border-neutral-200 rounded-lg text-black hover:bg-neutral-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!selectedRecipe}
              className="px-5 py-2 text-sm bg-black text-white rounded-lg font-semibold hover:bg-neutral-800 disabled:opacity-40"
            >
              Add Stock
            </button>
          </div>
        </form>
      </Modal>

      {/* Recipe Builder Modal (opened from "Open recipe builder") */}
      <AddStockModal
        open={showRecipeBuilder}
        onClose={() => setShowRecipeBuilder(false)}
        materials={materials}
        initialMode="recipe"
        onSuccess={loadAll}
      />

      {/* Create Purchase Order Modal */}
      <Modal
        open={showCreatePO}
        onClose={() => setShowCreatePO(false)}
        title="Add Stock via Purchase Order"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreatePO} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Supplier</label>
              <select
                value={poForm.supplier_id}
                onChange={(e) => setPoForm({ ...poForm, supplier_id: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm bg-white"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Expected Date</label>
              <input
                type="date"
                value={poForm.expected_date}
                onChange={(e) => setPoForm({ ...poForm, expected_date: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Currency</label>
              <select
                value={poForm.currency}
                onChange={(e) => setPoForm({ ...poForm, currency: e.target.value as 'INR' | 'USD' })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm bg-white"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-black">Order Items</span>
              <button
                type="button"
                onClick={() =>
                  materials[0] &&
                  setPoItems([
                    ...poItems,
                    {
                      raw_material_id: materials[0].id,
                      purchase_qty: 1,
                      unit_price: materials[0].avg_purchase_price,
                    },
                  ])
                }
                className="text-xs font-medium text-black hover:underline"
              >
                + Add Line Item
              </button>
            </div>
            <div className="border border-neutral-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Material</th>
                    <th className="px-3 py-2">Qty (Purchase Unit)</th>
                    <th className="px-3 py-2">Unit Price</th>
                    <th className="px-3 py-2">Equivalent</th>
                    <th className="px-3 py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {poItems.map((it, idx) => {
                    const mat = materials.find((m) => m.id === it.raw_material_id);
                    return (
                      <tr key={idx}>
                        <td className="px-3 py-2">
                          <select
                            value={it.raw_material_id}
                            onChange={(e) => {
                              const m = materials.find((x) => x.id === Number(e.target.value));
                              setPoItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? {
                                        ...r,
                                        raw_material_id: Number(e.target.value),
                                        unit_price: m ? m.avg_purchase_price : r.unit_price,
                                      }
                                    : r
                                )
                              );
                            }}
                            className="w-full px-2 py-1.5 border border-neutral-200 rounded bg-white"
                          >
                            {materials.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name} ({m.purchase_unit_name})
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="any"
                            min="0.1"
                            value={it.purchase_qty}
                            onChange={(e) =>
                              setPoItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, purchase_qty: Number(e.target.value) } : r
                                )
                              )
                            }
                            className="w-24 px-2 py-1.5 border border-neutral-200 rounded"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={it.unit_price}
                            onChange={(e) =>
                              setPoItems((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, unit_price: Number(e.target.value) } : r
                                )
                              )
                            }
                            className="w-28 px-2 py-1.5 border border-neutral-200 rounded"
                          />
                        </td>
                        <td className="px-3 py-2 text-neutral-600">
                          {mat
                            ? `${roundDec(it.purchase_qty * mat.conversion_qty, 3)} ${mat.conversion_unit}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            onClick={() => setPoItems((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-neutral-400 hover:text-black"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreatePO(false)}
              className="px-4 py-2 text-sm border border-neutral-200 rounded-lg"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm bg-black text-white rounded-lg font-semibold">
              Create Purchase Order
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
