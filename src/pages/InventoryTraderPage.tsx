import React, { useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Store,
  Package,
  ShoppingCart,
  Trash2,
  Edit3,
  AlertCircle,
  Filter,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency, roundDec } from '../lib/unitConversion';
import { FactoryFoodItem, FranchiseOutlet, FranchisePurchase, RawMaterial, TraderProduct } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { AddStockModal } from '../components/AddStockModal';
import { useRole } from '../components/RoleContext';

interface CartItem {
  product: TraderProduct;
  quantity: number;
}

export const InventoryTraderPage: React.FC = () => {
  const { role } = useRole();
  const isFranchiseRole = role === 'Franchise';
  const canManage = role === 'Admin' || role === 'Factory Staff';

  const [products, setProducts] = useState<TraderProduct[]>([]);
  const [rawMaterials, setRawMaterials] = useState<RawMaterial[]>([]);
  const [factoryItems, setFactoryItems] = useState<FactoryFoodItem[]>([]);
  const [franchises, setFranchises] = useState<FranchiseOutlet[]>([]);
  const [purchases, setPurchases] = useState<FranchisePurchase[]>([]);
  const [dashStats, setDashStats] = useState<any>(null);

  const [activeTab, setActiveTab] = useState<'catalog' | 'purchases' | 'storage'>('catalog');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'DIRECT' | 'FACTORY'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sortBy, setSortBy] = useState('');
  const [search, setSearch] = useState('');

  // Purchase History Filters
  const [filterFranchise, setFilterFranchise] = useState('');
  const [filterProduct, setFilterProduct] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');

  // Purchase Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartFranchiseId, setCartFranchiseId] = useState('');
  const [cartDate, setCartDate] = useState(new Date().toISOString().slice(0, 10));
  const [cartNotes, setCartNotes] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [cartError, setCartError] = useState('');
  const [cartSaving, setCartSaving] = useState(false);
  const [qtyInputs, setQtyInputs] = useState<Record<number, string>>({});

  // Add / Edit Direct Trading Product Modal
  const [directModalOpen, setDirectModalOpen] = useState(false);
  const [editingProdId, setEditingProdId] = useState<number | null>(null);
  const [directError, setDirectError] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [directForm, setDirectForm] = useState({
    name: '',
    category: '',
    image_url: '',
    purchase_unit: '',
    sales_unit: '',
    purchase_price: '',
    selling_price: '',
    opening_stock: '',
    supplier_name: '',
    description: '',
    currency: 'INR' as 'INR' | 'USD',
  });

  // Full Add Stock Modal (unit conversion & stock intake)
  const [fullAddStockOpen, setFullAddStockOpen] = useState(false);
  // Factory / Direct + Add Stock Modal
  const [addStockOpen, setAddStockOpen] = useState(false);
  const [addStockKind, setAddStockKind] = useState<'DIRECT' | 'FACTORY'>('DIRECT');
  const [addStockTargetId, setAddStockTargetId] = useState('');
  const [addStockQty, setAddStockQty] = useState('');
  const [addStockDate, setAddStockDate] = useState(new Date().toISOString().slice(0, 10));
  const [addStockNotes, setAddStockNotes] = useState('');
  const [addStockError, setAddStockError] = useState('');

  // Add Franchise Modal
  const [franchiseModalOpen, setFranchiseModalOpen] = useState(false);
  const [franchiseForm, setFranchiseForm] = useState({ name: '', city: '', manager: '' });

  const loadAll = async () => {
    const [prods, mats, fItems, frs, purs, dash] = await Promise.all([
      api.getTraderProducts({
        type: typeFilter,
        category: categoryFilter || undefined,
        search: search || undefined,
        onlyAvailable: isFranchiseRole,
        sort: sortBy || undefined,
      }),
      api.getRawMaterials(),
      api.getFactoryItems(),
      api.getFranchises(),
      api.getFranchisePurchases({
        franchiseId: filterFranchise ? Number(filterFranchise) : undefined,
        productId: filterProduct ? Number(filterProduct) : undefined,
        category: filterCategory || undefined,
        startDate: filterStartDate || undefined,
        endDate: filterEndDate || undefined,
      }),
      api.getTraderDashboard(),
    ]);
    setProducts(prods);
    setRawMaterials(mats);
    setFactoryItems(fItems);
    setFranchises(frs);
    setPurchases(purs);
    setDashStats(dash);
    if (!cartFranchiseId && frs.length > 0) {
      setCartFranchiseId(String(frs[0].id));
    }
  };

  useEffect(() => {
    loadAll();
  }, [typeFilter, categoryFilter, sortBy, search, isFranchiseRole, filterFranchise, filterProduct, filterCategory, filterStartDate, filterEndDate]);

  const categories = Array.from(new Set(products.map((p) => p.category).filter(Boolean)));

  const openCreateDirect = () => {
    setEditingProdId(null);
    setDirectError('');
    setDirectForm({
      name: '',
      category: '',
      image_url: '',
      purchase_unit: '',
      sales_unit: '',
      purchase_price: '',
      selling_price: '',
      opening_stock: '',
      supplier_name: '',
      description: '',
      currency: 'INR',
    });
    setDirectModalOpen(true);
  };

  const openEditDirect = (prod: TraderProduct) => {
    setEditingProdId(prod.id);
    setDirectError('');
    setDirectForm({
      name: prod.name,
      category: prod.category,
      image_url: prod.image_url || '',
      purchase_unit: prod.purchase_unit,
      sales_unit: prod.sales_unit,
      purchase_price: String(prod.purchase_price),
      selling_price: String(prod.selling_price),
      opening_stock: String(prod.available_stock),
      supplier_name: prod.supplier_name,
      description: prod.description || '',
      currency: prod.currency,
    });
    setDirectModalOpen(true);
  };

  const handleSaveDirect = async (e: React.FormEvent) => {
    e.preventDefault();
    setDirectError('');
    try {
      const payload = {
        name: directForm.name.trim(),
        category: directForm.category.trim(),
        image_url: directForm.image_url,
        purchase_unit: directForm.purchase_unit.trim(),
        sales_unit: directForm.sales_unit.trim() || 'Pieces',
        purchase_price: Number(directForm.purchase_price || 0),
        selling_price: Number(directForm.selling_price || 0),
        opening_stock: Number(directForm.opening_stock || 0),
        supplier_name: directForm.supplier_name.trim(),
        description: directForm.description.trim(),
        currency: directForm.currency,
      };
      if (editingProdId) {
        await api.updateTraderProduct(editingProdId, payload);
      } else {
        await api.createTraderProduct(payload);
      }
      setDirectModalOpen(false);
      await loadAll();
    } catch (err: any) {
      setDirectError(err.message || 'Failed to save product');
    }
  };

  const openAddStockModal = (preselectedProd?: TraderProduct) => {
    setAddStockError('');
    setAddStockQty('');
    setAddStockDate(new Date().toISOString().slice(0, 10));
    setAddStockNotes('');
    if (preselectedProd?.item_type === 'FACTORY' && preselectedProd.factory_food_item_id) {
      setAddStockKind('FACTORY');
      setAddStockTargetId(String(preselectedProd.factory_food_item_id));
    } else if (preselectedProd?.item_type === 'DIRECT') {
      setAddStockKind('DIRECT');
      setAddStockTargetId(String(preselectedProd.id));
    } else {
      const directList = products.filter((p) => p.item_type === 'DIRECT');
      if (directList.length > 0) {
        setAddStockKind('DIRECT');
        setAddStockTargetId(String(directList[0].id));
      } else {
        setAddStockKind('FACTORY');
        setAddStockTargetId(factoryItems[0] ? String(factoryItems[0].id) : '');
      }
    }
    setAddStockOpen(true);
  };

  const handleAddStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddStockError('');
    try {
      const qty = Number(addStockQty);
      if (!Number.isFinite(qty) || qty <= 0) throw new Error('Quantity must be greater than 0.');
      if (!addStockTargetId) throw new Error('Please select a product.');

      if (addStockKind === 'FACTORY') {
        await api.produceFactoryItem(Number(addStockTargetId), {
          quantity_produced: qty,
          production_date: addStockDate,
          notes: addStockNotes.trim(),
        });
      } else {
        await api.addTraderProductStock(Number(addStockTargetId), {
          quantity: qty,
          notes: addStockNotes.trim() || `Stock added on ${addStockDate}`,
        });
      }
      setAddStockOpen(false);
      await loadAll();
    } catch (err: any) {
      setAddStockError(err.message || 'Failed to add stock');
    }
  };

  const addToCart = (prod: TraderProduct) => {
    const rawQty = Number(qtyInputs[prod.id] || 1);
    if (!Number.isFinite(rawQty) || rawQty <= 0) return;

    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === prod.id);
      if (existing) {
        const nextQty = Math.min(prod.available_stock, existing.quantity + rawQty);
        return prev.map((c) => (c.product.id === prod.id ? { ...c, quantity: nextQty } : c));
      }
      return [...prev, { product: prod, quantity: Math.min(prod.available_stock, rawQty) }];
    });
    setQtyInputs((prev) => ({ ...prev, [prod.id]: '' }));
    setCartOpen(true);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setCartError('');
    setCartSaving(true);
    try {
      if (!cartFranchiseId) throw new Error('Please select a franchise outlet.');
      if (cart.length === 0) throw new Error('Cart is empty.');

      await api.checkoutFranchiseCart({
        franchise_id: Number(cartFranchiseId),
        items: cart.map((c) => ({
          trader_product_id: c.product.id,
          quantity: c.quantity,
          unit_price: c.product.selling_price,
        })),
        purchase_date: cartDate,
        created_by: role,
        notes: cartNotes.trim(),
      });

      setCart([]);
      setCartNotes('');
      setCartOpen(false);
      await loadAll();
    } catch (err: any) {
      setCartError(err.message || 'Checkout failed');
    } finally {
      setCartSaving(false);
    }
  };

  const handleCreateFranchise = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createFranchise(franchiseForm);
    setFranchiseModalOpen(false);
    setFranchiseForm({ name: '', city: '', manager: '' });
    await loadAll();
  };

  const cartTotal = roundDec(
    cart.reduce((s, c) => s + c.quantity * c.product.selling_price, 0),
    2
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-neutral-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold text-black">Inventory Trader</h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            {isFranchiseRole
              ? 'Browse available factory & direct-sale products, add to cart, and confirm franchise purchases.'
              : 'Manage factory-produced & direct-sale products, stock additions, and franchise purchases.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {canManage && (
            <>
              <button
                onClick={() => setFranchiseModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-50"
              >
                <Store className="w-4 h-4" />
                Add Franchise
              </button>
              <button
                onClick={() => setFullAddStockOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-50"
              >
                <Plus className="w-4 h-4" />
                Add Stock
              </button>
              <button
                onClick={openCreateDirect}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-black hover:bg-neutral-50"
              >
                <Plus className="w-4 h-4" />
                Add Product
              </button>
            </>
          )}
          <button
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-black text-white text-xs font-semibold hover:bg-neutral-800"
          >
            <ShoppingCart className="w-4 h-4" />
            Purchase Cart ({cart.length})
          </button>
        </div>
      </div>

      {/* Inventory Trader Dashboard KPIs */}
      {dashStats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
            <span className="text-[11px] font-semibold uppercase text-neutral-500">Total Products</span>
            <div className="text-xl font-bold text-black mt-1">{dashStats.total_products}</div>
          </div>
          <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
            <span className="text-[11px] font-semibold uppercase text-neutral-500">Factory Products</span>
            <div className="text-xl font-bold text-black mt-1">{dashStats.factory_produced_products}</div>
          </div>
          <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
            <span className="text-[11px] font-semibold uppercase text-neutral-500">Direct-Sale</span>
            <div className="text-xl font-bold text-black mt-1">{dashStats.direct_sale_products}</div>
          </div>
          <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
            <span className="text-[11px] font-semibold uppercase text-neutral-500">Available Stock</span>
            <div className="text-xl font-bold text-black mt-1">{dashStats.total_available_stock}</div>
          </div>
          <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
            <span className="text-[11px] font-semibold uppercase text-neutral-500">Franchise Purchased</span>
            <div className="text-xl font-bold text-black mt-1">{dashStats.total_purchased_by_franchises}</div>
          </div>
          <div className="bg-white border border-neutral-200 rounded-xl p-3.5">
            <span className="text-[11px] font-semibold uppercase text-neutral-500 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Low Stock
            </span>
            <div className="text-xl font-bold text-black mt-1">{dashStats.low_stock_products?.length ?? 0}</div>
          </div>
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 border-b border-neutral-200">
        <button
          onClick={() => setActiveTab('catalog')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'catalog'
              ? 'border-black text-black font-semibold'
              : 'border-transparent text-neutral-500 hover:text-black'
          }`}
        >
          Products Catalog ({products.length})
        </button>
        <button
          onClick={() => setActiveTab('purchases')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'purchases'
              ? 'border-black text-black font-semibold'
              : 'border-transparent text-neutral-500 hover:text-black'
          }`}
        >
          Franchise Purchase History ({purchases.length})
        </button>
        <button
          onClick={() => setActiveTab('storage')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'storage'
              ? 'border-black text-black font-semibold'
              : 'border-transparent text-neutral-500 hover:text-black'
          }`}
        >
          Franchise Stock Storage
        </button>
      </div>

      {/* TAB 1: PRODUCTS CATALOG */}
      {activeTab === 'catalog' && (
        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['ALL', 'FACTORY', 'DIRECT'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    typeFilter === t
                      ? 'bg-black text-white border-black'
                      : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
                  }`}
                >
                  {t === 'ALL' ? 'All Items' : t === 'FACTORY' ? 'Factory-Produced' : 'Direct-Sale'}
                </button>
              ))}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-1.5 border border-neutral-200 rounded-lg text-xs bg-white"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-1.5 border border-neutral-200 rounded-lg text-xs bg-white"
              >
                <option value="">Sort: Newest</option>
                <option value="name">Name (A-Z)</option>
                <option value="stock_desc">Stock (High-Low)</option>
                <option value="stock_asc">Stock (Low-High)</option>
                <option value="price_asc">Price (Low-High)</option>
                <option value="price_desc">Price (High-Low)</option>
              </select>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products..."
                className="pl-9 pr-3 py-2 border border-neutral-200 rounded-lg text-sm w-56 focus:outline-none focus:border-black"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Available Stock</th>
                  <th className="px-4 py-3">Selling Price</th>
                  <th className="px-4 py-3 text-right">Purchase / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-12 text-center text-sm text-neutral-500">
                      No available products yet. Produce factory items in Inventory or add Direct-Sale products.
                    </td>
                  </tr>
                ) : (
                  products.map((p) => (
                    <tr key={p.id} className="hover:bg-neutral-50/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {p.image_url ? (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="w-9 h-9 rounded-lg object-cover border border-neutral-200 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-neutral-100 border border-neutral-200 flex items-center justify-center text-black shrink-0">
                              <Package className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-black">{p.name}</div>
                            {p.supplier_name && (
                              <div className="text-[11px] text-neutral-500">Supplier: {p.supplier_name}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={
                            p.item_type === 'FACTORY'
                              ? 'Factory Produced'
                              : p.item_type === 'RAW_MATERIAL'
                              ? 'Raw Material'
                              : 'Direct Sale'
                          }
                          variant={p.item_type === 'FACTORY' ? 'navy' : 'neutral'}
                        />
                      </td>
                      <td className="px-4 py-3 text-neutral-600">{p.category || '—'}</td>
                      <td className="px-4 py-3 font-bold text-black">
                        {p.available_stock} {p.sales_unit}
                      </td>
                      <td className="px-4 py-3 font-semibold text-black">
                        {formatCurrency(p.selling_price, p.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <input
                            type="number"
                            min="1"
                            max={p.available_stock}
                            step="any"
                            placeholder="Qty"
                            value={qtyInputs[p.id] || ''}
                            onChange={(e) => setQtyInputs((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            className="w-16 px-2 py-1 border border-neutral-200 rounded text-xs"
                          />
                          <button
                            onClick={() => addToCart(p)}
                            disabled={p.available_stock <= 0}
                            className="px-2.5 py-1 rounded-md bg-black text-white text-xs font-medium hover:bg-neutral-800 disabled:opacity-40"
                          >
                            Add to Cart
                          </button>
                          {canManage && p.item_type === 'DIRECT' && (
                            <>
                              <button
                                onClick={() => openEditDirect(p)}
                                className="p-1.5 text-neutral-400 hover:text-black"
                                title="Edit"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={async () => {
                                  if (!confirm(`Delete "${p.name}"?`)) return;
                                  await api.deleteTraderProduct(p.id);
                                  loadAll();
                                }}
                                className="p-1.5 text-neutral-400 hover:text-black"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: FRANCHISE PURCHASE HISTORY */}
      {activeTab === 'purchases' && (
        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-black">
              <Filter className="w-4 h-4" />
              Franchise Purchase History
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterFranchise}
                onChange={(e) => setFilterFranchise(e.target.value)}
                className="px-2.5 py-1.5 border border-neutral-200 rounded-lg text-xs bg-white"
              >
                <option value="">All Franchises</option>
                {franchises.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <select
                value={filterProduct}
                onChange={(e) => setFilterProduct(e.target.value)}
                className="px-2.5 py-1.5 border border-neutral-200 rounded-lg text-xs bg-white"
              >
                <option value="">All Products</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="px-2.5 py-1.5 border border-neutral-200 rounded-lg text-xs bg-white"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={filterStartDate}
                onChange={(e) => setFilterStartDate(e.target.value)}
                className="px-2.5 py-1.5 border border-neutral-200 rounded-lg text-xs"
              />
              <input
                type="date"
                value={filterEndDate}
                onChange={(e) => setFilterEndDate(e.target.value)}
                className="px-2.5 py-1.5 border border-neutral-200 rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-3">Franchise</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Price/Unit</th>
                  <th className="px-4 py-3">Total Amount</th>
                  <th className="px-4 py-3">Remaining Stock</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {purchases.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-sm text-neutral-500">
                      No franchise purchases recorded yet.
                    </td>
                  </tr>
                ) : (
                  purchases.map((pur) => (
                    <tr key={pur.id} className="hover:bg-neutral-50/60">
                      <td className="px-4 py-3 font-semibold text-black">{pur.franchise_name}</td>
                      <td className="px-4 py-3 text-black">{pur.product_name}</td>
                      <td className="px-4 py-3 text-xs text-neutral-500">{pur.purchase_date.slice(0, 10)}</td>
                      <td className="px-4 py-3 font-bold">
                        {pur.quantity} {pur.unit}
                      </td>
                      <td className="px-4 py-3">{formatCurrency(pur.unit_price, pur.currency)}</td>
                      <td className="px-4 py-3 font-bold">{formatCurrency(pur.total_amount, pur.currency)}</td>
                      <td className="px-4 py-3 font-semibold">
                        {pur.remaining_stock} {pur.unit}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={pur.order_status || 'Completed'} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: FRANCHISE STOCK STORAGE */}
      {activeTab === 'storage' && (
        <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-black">Franchise Stock Storage</h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Food items and raw stock purchased by each franchise from Factory / Inventory Trader.
              </p>
            </div>
            <select
              value={filterFranchise}
              onChange={(e) => setFilterFranchise(e.target.value)}
              className="px-3 py-2 border border-neutral-200 rounded-lg text-xs bg-white"
            >
              <option value="">All Franchises</option>
              {franchises.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
          {(() => {
            const grouped = new Map<
              string,
              {
                franchise_name: string;
                product_name: string;
                category: string;
                unit: string;
                total_qty: number;
                total_value: number;
                currency: 'INR' | 'USD';
                last_date: string;
              }
            >();
            for (const pur of purchases) {
              const key = `${pur.franchise_id}-${pur.trader_product_id}`;
              const prev = grouped.get(key);
              if (prev) {
                prev.total_qty += pur.quantity;
                prev.total_value += pur.total_amount;
                if (pur.purchase_date > prev.last_date) prev.last_date = pur.purchase_date;
              } else {
                grouped.set(key, {
                  franchise_name: pur.franchise_name || `Franchise #${pur.franchise_id}`,
                  product_name: pur.product_name || `Product #${pur.trader_product_id}`,
                  category: pur.product_category || '—',
                  unit: pur.unit,
                  total_qty: pur.quantity,
                  total_value: pur.total_amount,
                  currency: pur.currency,
                  last_date: pur.purchase_date,
                });
              }
            }
            const rows = Array.from(grouped.values());
            return (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Franchise</th>
                      <th className="px-4 py-3">Food Item / Material</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Stored Stock</th>
                      <th className="px-4 py-3">Total Value</th>
                      <th className="px-4 py-3">Last Restocked</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-neutral-500">
                          No franchise stock stored yet. Purchase items from the Products Catalog to stock a franchise.
                        </td>
                      </tr>
                    ) : (
                      rows.map((r, idx) => (
                        <tr key={idx} className="hover:bg-neutral-50">
                          <td className="px-4 py-3 font-semibold text-black">{r.franchise_name}</td>
                          <td className="px-4 py-3 font-medium text-black">{r.product_name}</td>
                          <td className="px-4 py-3 text-neutral-600">{r.category}</td>
                          <td className="px-4 py-3 font-bold text-black">
                            {r.total_qty} {r.unit}
                          </td>
                          <td className="px-4 py-3 font-semibold text-black">
                            {formatCurrency(r.total_value, r.currency)}
                          </td>
                          <td className="px-4 py-3 text-neutral-600">{r.last_date.slice(0, 10)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </div>
      )}

      {/* Full Add Stock Modal (same unit-conversion modal in Inventory Trader) */}
      <AddStockModal
        open={fullAddStockOpen}
        onClose={() => setFullAddStockOpen(false)}
        materials={rawMaterials}
        onSuccess={loadAll}
        initialMode="new"
      />

      {/* Modal: Purchase Cart Checkout */}
      <Modal
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        title="Franchise Purchase Cart"
        subtitle="Confirm purchase to automatically deduct stock from Inventory Trader."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCheckout} className="space-y-4">
          {cartError && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-neutral-100 border border-neutral-300 text-xs text-black">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{cartError}</span>
            </div>
          )}

          {franchises.length === 0 ? (
            <div className="p-4 rounded-xl border border-neutral-200 bg-neutral-50 text-xs text-neutral-600">
              No franchise outlets added yet. Ask Admin / Factory Staff to add a Franchise Outlet first.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Select Franchise *</label>
                <select
                  required
                  value={cartFranchiseId}
                  onChange={(e) => setCartFranchiseId(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm bg-white"
                >
                  <option value="">Select Franchise...</option>
                  {franchises.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Purchase Date</label>
                <input
                  type="date"
                  value={cartDate}
                  onChange={(e) => setCartDate(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
            </div>
          )}

          <div className="border border-neutral-200 rounded-xl overflow-hidden">
            {cart.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500">
                Your purchase cart is empty. Add products from the catalog.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500 uppercase">
                  <tr>
                    <th className="px-3 py-2">Product</th>
                    <th className="px-3 py-2">Qty</th>
                    <th className="px-3 py-2">Price</th>
                    <th className="px-3 py-2">Subtotal</th>
                    <th className="px-3 py-2">Remaining</th>
                    <th className="px-3 py-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {cart.map((c) => (
                    <tr key={c.product.id}>
                      <td className="px-3 py-2 font-semibold text-black">{c.product.name}</td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0.001"
                          max={c.product.available_stock}
                          step="any"
                          value={c.quantity}
                          onChange={(e) =>
                            setCart((prev) =>
                              prev.map((x) =>
                                x.product.id === c.product.id
                                  ? { ...x, quantity: Number(e.target.value) }
                                  : x
                              )
                            )
                          }
                          className="w-20 px-2 py-1 border border-neutral-200 rounded"
                        />
                      </td>
                      <td className="px-3 py-2">
                        {formatCurrency(c.product.selling_price, c.product.currency)}
                      </td>
                      <td className="px-3 py-2 font-bold">
                        {formatCurrency(c.quantity * c.product.selling_price, c.product.currency)}
                      </td>
                      <td className="px-3 py-2">
                        {roundDec(c.product.available_stock - c.quantity, 2)} {c.product.sales_unit}
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => setCart((prev) => prev.filter((x) => x.product.id !== c.product.id))}
                          className="text-neutral-400 hover:text-black"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {cart.length > 0 && (
            <div className="flex items-center justify-between px-1 text-sm">
              <span className="text-neutral-500">Total Purchase Amount</span>
              <strong className="text-black text-base">{formatCurrency(cartTotal, 'INR')}</strong>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setCartOpen(false)}
              className="px-4 py-2 text-sm border border-neutral-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={cartSaving || cart.length === 0 || franchises.length === 0}
              className="px-5 py-2 text-sm bg-black text-white rounded-lg font-semibold disabled:opacity-40"
            >
              {cartSaving ? 'Confirming...' : 'Confirm Purchase'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: + Add Stock (Factory or Direct) */}
      <Modal
        open={addStockOpen}
        onClose={() => setAddStockOpen(false)}
        title="Add Stock"
        subtitle="Record finished factory production or manual direct-sale stock."
      >
        <form onSubmit={handleAddStockSubmit} className="space-y-4">
          {addStockError && (
            <div className="p-3 rounded-lg bg-neutral-100 border border-neutral-300 text-xs text-black">
              {addStockError}
            </div>
          )}

          <div className="flex items-center gap-2 p-1 rounded-lg bg-neutral-100 border border-neutral-200">
            <button
              type="button"
              onClick={() => {
                setAddStockKind('DIRECT');
                const d = products.filter((p) => p.item_type === 'DIRECT');
                setAddStockTargetId(d[0] ? String(d[0].id) : '');
              }}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold ${
                addStockKind === 'DIRECT' ? 'bg-white text-black shadow-xs' : 'text-neutral-600'
              }`}
            >
              Direct-Sale Product
            </button>
            <button
              type="button"
              onClick={() => {
                setAddStockKind('FACTORY');
                setAddStockTargetId(factoryItems[0] ? String(factoryItems[0].id) : '');
              }}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold ${
                addStockKind === 'FACTORY' ? 'bg-white text-black shadow-xs' : 'text-neutral-600'
              }`}
            >
              Factory-Produced Item
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-black mb-1">Select Product *</label>
            <select
              required
              value={addStockTargetId}
              onChange={(e) => setAddStockTargetId(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm bg-white"
            >
              <option value="">Select Product...</option>
              {addStockKind === 'FACTORY'
                ? factoryItems.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} (Current: {f.available_stock} {f.unit})
                    </option>
                  ))
                : products
                    .filter((p) => p.item_type === 'DIRECT')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Current: {p.available_stock} {p.sales_unit})
                      </option>
                    ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Quantity *</label>
              <input
                type="number"
                step="any"
                min="0.001"
                required
                value={addStockQty}
                onChange={(e) => setAddStockQty(e.target.value)}
                placeholder="e.g. 500"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Production / Stock Date</label>
              <input
                type="date"
                value={addStockDate}
                onChange={(e) => setAddStockDate(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-black mb-1">Notes</label>
            <input
              type="text"
              value={addStockNotes}
              onChange={(e) => setAddStockNotes(e.target.value)}
              className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setAddStockOpen(false)}
              className="px-4 py-2 text-sm border border-neutral-200 rounded-lg"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm bg-black text-white rounded-lg font-medium">
              Save Stock
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add / Edit Direct Trading Product */}
      <Modal
        open={directModalOpen}
        onClose={() => setDirectModalOpen(false)}
        title={editingProdId ? 'Edit Direct-Sale Product' : 'Add Direct-Sale Product'}
        subtitle="External items purchased from suppliers (no recipe required)."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveDirect} className="space-y-4">
          {directError && (
            <div className="p-3 rounded-lg bg-neutral-100 border border-neutral-300 text-xs text-black">
              {directError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Product Name *</label>
              <input
                type="text"
                required
                value={directForm.name}
                onChange={(e) => setDirectForm({ ...directForm, name: e.target.value })}
                placeholder="e.g. Cold Drink Bottles, Tissue Paper"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Category</label>
              <input
                type="text"
                value={directForm.category}
                onChange={(e) => setDirectForm({ ...directForm, category: e.target.value })}
                placeholder="e.g. Beverages, Packaging"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Purchase Unit</label>
              <input
                type="text"
                value={directForm.purchase_unit}
                onChange={(e) => setDirectForm({ ...directForm, purchase_unit: e.target.value })}
                placeholder="e.g. Carton, Box, Crate"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Selling Unit *</label>
              <input
                type="text"
                required
                value={directForm.sales_unit}
                onChange={(e) => setDirectForm({ ...directForm, sales_unit: e.target.value })}
                placeholder="e.g. Pieces, Bottle, Packet"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Purchase Price</label>
              <input
                type="number"
                step="any"
                min="0"
                value={directForm.purchase_price}
                onChange={(e) => setDirectForm({ ...directForm, purchase_price: e.target.value })}
                placeholder="0.00"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Selling Price *</label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={directForm.selling_price}
                onChange={(e) => setDirectForm({ ...directForm, selling_price: e.target.value })}
                placeholder="0.00"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            {!editingProdId && (
              <div>
                <label className="block text-xs font-semibold text-black mb-1">Opening Stock</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={directForm.opening_stock}
                  onChange={(e) => setDirectForm({ ...directForm, opening_stock: e.target.value })}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Supplier Name</label>
              <input
                type="text"
                value={directForm.supplier_name}
                onChange={(e) => setDirectForm({ ...directForm, supplier_name: e.target.value })}
                placeholder="External supplier"
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Product Image</label>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-200 rounded-lg text-xs cursor-pointer hover:bg-neutral-50">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingImg ? 'Uploading...' : 'Upload'}
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploadingImg(true);
                      try {
                        const url = await api.uploadImage(file);
                        setDirectForm((f) => ({ ...f, image_url: url }));
                      } finally {
                        setUploadingImg(false);
                      }
                    }}
                    className="hidden"
                  />
                </label>
                {directForm.image_url && (
                  <img
                    src={directForm.image_url}
                    alt=""
                    className="w-8 h-8 rounded object-cover border border-neutral-200"
                  />
                )}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-black mb-1">Description</label>
              <input
                type="text"
                value={directForm.description}
                onChange={(e) => setDirectForm({ ...directForm, description: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={() => setDirectModalOpen(false)}
              className="px-4 py-2 text-sm border border-neutral-200 rounded-lg"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-sm bg-black text-white rounded-lg font-medium">
              {editingProdId ? 'Update Product' : 'Save Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Franchise Outlet */}
      <Modal open={franchiseModalOpen} onClose={() => setFranchiseModalOpen(false)} title="Add Franchise Outlet">
        <form onSubmit={handleCreateFranchise} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-black mb-1">Franchise Name *</label>
            <input
              type="text"
              required
              value={franchiseForm.name}
              onChange={(e) => setFranchiseForm({ ...franchiseForm, name: e.target.value })}
              placeholder="e.g. Franchise A"
              className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-black mb-1">City</label>
              <input
                type="text"
                value={franchiseForm.city}
                onChange={(e) => setFranchiseForm({ ...franchiseForm, city: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-black mb-1">Contact / Manager</label>
              <input
                type="text"
                value={franchiseForm.manager}
                onChange={(e) => setFranchiseForm({ ...franchiseForm, manager: e.target.value })}
                className="w-full px-3 py-2 border border-neutral-200 rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFranchiseModalOpen(false)}
              className="px-4 py-2 text-sm border border-neutral-200 rounded-lg"
            >
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-black text-white rounded-lg font-medium">
              Save Franchise
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
