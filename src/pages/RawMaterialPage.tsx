import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  Package,
  History,
  Edit3,
  ArrowUpDown,
  Trash2,
  Search,
  ChefHat,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/unitConversion';
import { FactoryFoodItem, PurchaseBatch, RawMaterial, StockTransaction } from '../types';
import { TopTabs } from '../components/TopTabs';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { AddStockModal } from '../components/AddStockModal';
import { NotificationBell } from '../components/NotificationBell';

export const RawMaterialPage: React.FC = () => {
  const navigate = useNavigate();
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [factoryItems, setFactoryItems] = useState<FactoryFoodItem[]>([]);
  const [orderedMaterialIds, setOrderedMaterialIds] = useState<number[]>([]);
  const [search, setSearch] = useState('');
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [hoveredTx, setHoveredTx] = useState<StockTransaction[]>([]);
  const [selectedMaterial, setSelectedMaterial] = useState<RawMaterial | null>(null);

  // Context menu for right-click stock actions
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; mat: RawMaterial } | null>(null);

  // History Modal State (click to lock log)
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyDetail, setHistoryDetail] = useState<{
    material: RawMaterial;
    batches: PurchaseBatch[];
    transactions: StockTransaction[];
  } | null>(null);

  // Add / Adjust Stock Modal
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustInitialMat, setAdjustInitialMat] = useState<RawMaterial | null>(null);
  const [adjustInitialMode, setAdjustInitialMode] = useState<'existing' | 'new'>('existing');

  const loadData = async () => {
    const [mats, pos, fItems] = await Promise.all([
      api.getRawMaterials({ search: search || undefined }),
      api.getPurchaseOrders(),
      api.getFactoryItems(),
    ]);
    const recipeNames = new Set(fItems.map((f) => f.name.toLowerCase()));
    const mainMats = mats.filter(
      (m) => m.description !== 'Added from factory recipe' && recipeNames.has(m.name.toLowerCase())
    );
    setMaterials(mainMats);
    setFactoryItems(fItems);
    setOrderedMaterialIds(
      pos
        .filter((o) => o.status === 'Ordered' || o.status === 'Draft')
        .flatMap((o) => o.items.map((it) => it.raw_material_id))
    );
    if (mainMats.length > 0 && !selectedMaterial) {
      setSelectedMaterial(mainMats[0]);
    }
  };

  useEffect(() => {
    loadData();
  }, [search]);

  useEffect(() => {
    const closeMenu = () => setCtxMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const handleHover = async (mat: RawMaterial) => {
    setHoveredId(mat.id);
    setSelectedMaterial(mat);
    try {
      const detail = await api.getRawMaterialDetail(mat.id);
      setHoveredTx(detail.transactions.slice(0, 3));
    } catch {
      setHoveredTx([]);
    }
  };

  const openHistory = async (mat: RawMaterial) => {
    setSelectedMaterial(mat);
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const detail = await api.getRawMaterialDetail(mat.id);
      setHistoryDetail(detail);
    } finally {
      setHistoryLoading(false);
    }
  };

  const openAddStockModal = (mat?: RawMaterial, mode: 'existing' | 'new' = 'existing') => {
    setAdjustInitialMat(mat || selectedMaterial || materials[0] || null);
    setAdjustInitialMode(mode);
    setAdjustOpen(true);
  };

  const handleDelete = async (mat: RawMaterial) => {
    if (!confirm(`Delete "${mat.name}"?`)) return;
    await api.deleteRawMaterial(mat.id);
    if (selectedMaterial?.id === mat.id) setSelectedMaterial(null);
    loadData();
  };

  const handleDeleteAll = async () => {
    if (materials.length === 0) return;
    if (!confirm(`Delete ALL ${materials.length} raw materials? This will also remove their stock lots and history.`)) {
      return;
    }
    await api.deleteAllRawMaterials();
    setSelectedMaterial(null);
    loadData();
  };

  const lowStockCount = materials.filter((m) => m.is_low_stock).length;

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
          onRestockClick={(mat) => openAddStockModal(mat, 'existing')}
        />
      </div>

      <TopTabs />

      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-black">Raw material barrel</h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            Lots of the same raw material are combined into one layer. Hover to load the full transaction log.
          </p>
        </div>
        <button
          onClick={() => openAddStockModal()}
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
              <p className="text-xs text-neutral-500 mt-0.5">
                Lots stacked by quantity. Mixed units (g vs box) use stock vs min level.
              </p>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-black border border-neutral-200">
              {materials.length}
            </span>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between">
            {materials.length === 0 ? (
              <div className="py-16 text-center flex flex-col items-center justify-center">
                <p className="text-sm font-semibold text-black">No raw material stock yet</p>
                <p className="text-xs text-neutral-500 mt-1 mb-4">
                  Add stock for an existing raw material to see it stacked here.
                </p>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => openAddStockModal()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add stock
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddStockModal(undefined, 'new')}
                    className="inline-flex items-center px-3.5 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-50"
                  >
                    Manage raw materials
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {materials.map((mat) => {
                  const ratio =
                    mat.min_stock_base > 0
                      ? Math.min(100, Math.max(10, (mat.current_stock_base / (mat.min_stock_base * 2)) * 100))
                      : 100;
                  const isActive = selectedMaterial?.id === mat.id;
                  return (
                    <div
                      key={mat.id}
                      onMouseEnter={() => handleHover(mat)}
                      onClick={() => openHistory(mat)}
                      className={`p-3 rounded-lg border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-black bg-neutral-50/70'
                          : 'border-neutral-200 bg-white hover:border-neutral-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-black">{mat.name}</span>
                        <span className="font-bold text-black">{mat.display_primary}</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            mat.is_low_stock ? 'bg-black' : 'bg-black'
                          }`}
                          style={{ width: `${ratio}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-neutral-500 mt-1.5">
                        <span>
                          {mat.batch_count} batch(es) · Min: {mat.min_stock_display}
                        </span>
                        <span className={mat.is_low_stock ? 'text-black font-semibold' : 'text-black'}>
                          {mat.is_low_stock ? 'Low stock' : 'Healthy'}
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
                  onClick={() => openAddStockModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black text-white text-xs font-medium hover:bg-neutral-800"
                >
                  <Plus className="w-3.5 h-3.5" /> Add stock
                </button>
                <button
                  type="button"
                  onClick={() => openAddStockModal(undefined, 'new')}
                  className="inline-flex items-center px-3.5 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-50"
                >
                  Manage raw materials
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Raw materials */}
        <div className="lg:col-span-7 bg-white border border-neutral-200 rounded-xl shadow-xs flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-black">Raw materials</h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                Hover to preview · click to lock log · right-click for stock actions.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -tranneutral-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="pl-8 pr-3 py-1.5 border border-neutral-200 rounded-lg text-xs w-44 focus:outline-none focus:border-black"
                />
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-neutral-100 text-black border border-neutral-200">
                {materials.length}
              </span>
              {materials.length > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-300 bg-white text-xs font-medium text-black hover:bg-neutral-100"
                  title="Delete All Raw Materials"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete All
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-[#E5E7EB] flex-1">
            {materials.length === 0 ? (
              <div className="py-20 text-center px-6">
                <p className="text-sm font-semibold text-black">No raw material stock yet</p>
                <p className="text-xs text-neutral-500 mt-1">
                  Add stock for an existing raw material to see it stacked here.
                </p>
              </div>
            ) : (
              materials.map((mat) => (
                <div
                  key={mat.id}
                  onMouseEnter={() => handleHover(mat)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => openHistory(mat)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCtxMenu({ x: e.clientX, y: e.clientY, mat });
                  }}
                  className={`p-4 cursor-pointer transition-colors ${
                    selectedMaterial?.id === mat.id ? 'bg-neutral-50/70' : 'hover:bg-neutral-50/40'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {mat.image_url ? (
                        <img
                          src={mat.image_url}
                          alt={mat.name}
                          className="w-10 h-10 rounded-lg object-cover border border-neutral-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-neutral-50 border border-neutral-200 flex items-center justify-center text-black shrink-0">
                          <Package className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-black">{mat.name}</span>
                          <StatusBadge status={mat.status} />
                          {mat.is_low_stock && <StatusBadge status="Low Stock" variant="warning" />}
                        </div>
                        <div className="text-xs text-neutral-500 mt-0.5">
                          {mat.category_name || 'Uncategorized'} · 1 {mat.purchase_unit_name} = {mat.conversion_qty}{' '}
                          {mat.conversion_unit} · Consumption: {mat.consumption_unit}
                        </div>
                        {(() => {
                          const matchedRecipe = factoryItems.find(
                            (f) => f.name.toLowerCase() === mat.name.toLowerCase()
                          );
                          if (!matchedRecipe || matchedRecipe.ingredients.length === 0) return null;
                          return (
                            <div className="text-[11px] text-neutral-700 mt-1 flex items-start gap-1.5">
                              <ChefHat className="w-3.5 h-3.5 shrink-0 mt-0.5 text-black" />
                              <span>
                                <strong>Recipe:</strong>{' '}
                                {matchedRecipe.ingredients
                                  .map((ing) => `${ing.raw_material_name} (${ing.quantity} ${ing.unit})`)
                                  .join(', ')}{' '}
                                · <strong>Cost:</strong>{' '}
                                {formatCurrency(
                                  matchedRecipe.total_recipe_cost ?? matchedRecipe.cost_price ?? 0,
                                  matchedRecipe.currency
                                )}
                              </span>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-left sm:text-right">
                        <div className="text-sm font-bold text-black">{mat.display_primary}</div>
                        <div className="text-[11px] text-neutral-500">
                          {formatCurrency(mat.avg_purchase_price, mat.currency)} / {mat.purchase_unit_name}
                        </div>
                      </div>
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => openAddStockModal(mat)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-black hover:bg-white border border-transparent hover:border-neutral-200"
                          title="Adjust Stock"
                        >
                          <ArrowUpDown className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => navigate(`/raw-materials/${mat.id}/edit`)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-black hover:bg-white border border-transparent hover:border-neutral-200"
                          title="Edit"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(mat)}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-black hover:bg-white border border-transparent hover:border-neutral-200"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Hover Preview Log */}
                  {hoveredId === mat.id && (
                    <div className="mt-3 pt-2.5 border-t border-dashed border-neutral-200 text-xs text-neutral-600 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        {hoveredTx.length > 0 ? (
                          <span>
                            Latest: <strong>{hoveredTx[0].tx_type}</strong> ({hoveredTx[0].input_qty}{' '}
                            {hoveredTx[0].input_unit}) · {hoveredTx[0].created_at}
                          </span>
                        ) : (
                          <span>Available: {mat.available_consumption_qty.toLocaleString()} {mat.consumption_unit}</span>
                        )}
                      </div>
                      <span className="text-black font-medium">Click to lock full log →</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Right-Click Context Menu */}
      {ctxMenu && (
        <div
          style={{ top: ctxMenu.y, left: ctxMenu.x }}
          className="fixed z-50 w-48 bg-white border border-neutral-200 rounded-xl shadow-lg py-1.5 text-xs"
        >
          <button
            onClick={() => openAddStockModal(ctxMenu.mat)}
            className="w-full text-left px-3.5 py-2 hover:bg-neutral-50 flex items-center gap-2 text-black"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-black" /> Add / Adjust Stock
          </button>
          <button
            onClick={() => openHistory(ctxMenu.mat)}
            className="w-full text-left px-3.5 py-2 hover:bg-neutral-50 flex items-center gap-2 text-black"
          >
            <History className="w-3.5 h-3.5" /> View Transaction Log
          </button>
          <button
            onClick={() => navigate(`/raw-materials/${ctxMenu.mat.id}/edit`)}
            className="w-full text-left px-3.5 py-2 hover:bg-neutral-50 flex items-center gap-2 text-black"
          >
            <Edit3 className="w-3.5 h-3.5" /> Edit Material
          </button>
          <button
            onClick={() => handleDelete(ctxMenu.mat)}
            className="w-full text-left px-3.5 py-2 hover:bg-neutral-100 flex items-center gap-2 text-black"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Material
          </button>
        </div>
      )}

      {/* Transaction History & Batches Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={historyDetail ? `${historyDetail.material.name} — Transaction Log` : 'Loading...'}
        subtitle={
          historyDetail
            ? `Available: ${historyDetail.material.display_primary} (${historyDetail.material.available_consumption_qty.toLocaleString()} ${historyDetail.material.consumption_unit})`
            : undefined
        }
        maxWidth="max-w-4xl"
      >
        {historyLoading || !historyDetail ? (
          <div className="py-10 text-center text-sm text-neutral-500">Loading transaction log...</div>
        ) : (
          <div className="space-y-5">
            {(() => {
              const matchedRecipe = factoryItems.find(
                (f) => f.name.toLowerCase() === historyDetail.material.name.toLowerCase()
              );
              if (!matchedRecipe || matchedRecipe.ingredients.length === 0) return null;
              return (
                <div>
                  <h4 className="text-xs font-bold uppercase text-black mb-2 flex items-center gap-1.5">
                    <ChefHat className="w-3.5 h-3.5" />
                    Recipe (Per 1 {matchedRecipe.unit}) — Making Cost:{' '}
                    {formatCurrency(
                      matchedRecipe.total_recipe_cost ?? matchedRecipe.cost_price ?? 0,
                      matchedRecipe.currency
                    )}
                  </h4>
                  <div className="border border-neutral-200 rounded-lg overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 uppercase">
                        <tr>
                          <th className="px-3 py-2">Ingredient</th>
                          <th className="px-3 py-2">Quantity</th>
                          <th className="px-3 py-2 text-right">Cost</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-200">
                        {matchedRecipe.ingredients.map((ing, i) => (
                          <tr key={i}>
                            <td className="px-3 py-2 font-semibold text-black">{ing.raw_material_name}</td>
                            <td className="px-3 py-2">
                              {ing.quantity} {ing.unit}
                            </td>
                            <td className="px-3 py-2 text-right font-medium text-black">
                              {formatCurrency(ing.estimated_cost || 0, matchedRecipe.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-neutral-50 border border-neutral-200 rounded-xl p-4 text-xs">
              <div>
                <span className="text-neutral-500">Conversion:</span>{' '}
                <strong>
                  1 {historyDetail.material.purchase_unit_name} = {historyDetail.material.conversion_qty}{' '}
                  {historyDetail.material.conversion_unit}
                </strong>
              </div>
              <button
                onClick={() => openAddStockModal(historyDetail.material)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black text-white font-medium hover:bg-neutral-800"
              >
                <Plus className="w-3.5 h-3.5" /> Add / Adjust Stock
              </button>
            </div>

            <div className="border border-neutral-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Input Qty</th>
                    <th className="px-3 py-2.5">Base Delta</th>
                    <th className="px-3 py-2.5">Balance After</th>
                    <th className="px-3 py-2.5">Notes / Ref</th>
                    <th className="px-3 py-2.5">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E7EB]">
                  {historyDetail.transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={tx.tx_type} variant={tx.base_qty_delta >= 0 ? 'success' : 'warning'} />
                      </td>
                      <td className="px-3 py-2.5">
                        {tx.input_qty} {tx.input_unit}
                      </td>
                      <td
                        className={`px-3 py-2.5 font-semibold ${
                          tx.base_qty_delta >= 0 ? 'text-black' : 'text-black'
                        }`}
                      >
                        {tx.base_qty_delta >= 0 ? '+' : ''}
                        {tx.base_qty_delta} {historyDetail.material.base_unit}
                      </td>
                      <td className="px-3 py-2.5 font-medium">
                        {tx.balance_after_base} {historyDetail.material.base_unit}
                      </td>
                      <td className="px-3 py-2.5 text-neutral-600">{tx.notes || tx.reference || '—'}</td>
                      <td className="px-3 py-2.5 text-neutral-500">{tx.created_at}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>

      {/* Unified Add Stock Modal (supports existing & new raw material + recipe + conversions) */}
      <AddStockModal
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        materials={materials}
        initialMaterial={adjustInitialMat}
        initialMode={adjustInitialMode}
        onSuccess={async () => {
          await loadData();
          if (historyOpen && selectedMaterial) {
            const detail = await api.getRawMaterialDetail(selectedMaterial.id);
            setHistoryDetail(detail);
          }
        }}
      />
    </div>
  );
};
