import React, { useEffect, useState } from 'react';
import { NavLink, useParams } from 'react-router-dom';
import { Package, ChefHat, Store, ShoppingBag, ArrowLeftRight } from 'lucide-react';
import { api } from '../lib/api';
import { formatCurrency } from '../lib/unitConversion';
import { StatusBadge } from '../components/StatusBadge';
import { FranchiseOutlet, TraderProduct } from '../types';

export const ReportsPage: React.FC = () => {
  const { reportType = 'raw-material-stock' } = useParams<{ reportType: string }>();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters for Franchise-wise Purchases
  const [franchises, setFranchises] = useState<FranchiseOutlet[]>([]);
  const [products, setProducts] = useState<TraderProduct[]>([]);
  const [filterFranchise, setFilterFranchise] = useState('');
  const [filterProduct, setFilterProduct] = useState('');
  const [filterStartDate, setFilterStartDate] = useState('');
  const [filterEndDate, setFilterEndDate] = useState('');

  useEffect(() => {
    Promise.all([api.getFranchises(), api.getTraderProducts()]).then(([frs, prods]) => {
      setFranchises(frs);
      setProducts(prods);
    });
  }, []);

  useEffect(() => {
    setLoading(true);
    const loader =
      reportType === 'factory-production'
        ? api.getFactoryProductionReport()
        : reportType === 'trader-stock'
        ? api.getTraderProducts()
        : reportType === 'franchise-purchases'
        ? api.getFranchisePurchases({
            franchiseId: filterFranchise ? Number(filterFranchise) : undefined,
            productId: filterProduct ? Number(filterProduct) : undefined,
            startDate: filterStartDate || undefined,
            endDate: filterEndDate || undefined,
          })
        : reportType === 'stock-movement'
        ? api.getTraderMovements()
        : api.getStockReport();

    loader.then(setData).finally(() => setLoading(false));
  }, [reportType, filterFranchise, filterProduct, filterStartDate, filterEndDate]);

  const tabs = [
    { id: 'raw-material-stock', label: 'Raw Material Stock', icon: <Package className="w-4 h-4" /> },
    { id: 'factory-production', label: 'Factory Production', icon: <ChefHat className="w-4 h-4" /> },
    { id: 'trader-stock', label: 'Inventory Trader Stock', icon: <Store className="w-4 h-4" /> },
    { id: 'franchise-purchases', label: 'Franchise-wise Purchases', icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'stock-movement', label: 'Product-wise Stock Movement', icon: <ArrowLeftRight className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="border-b border-neutral-200 pb-4">
        <h1 className="text-2xl font-bold text-black">Inventory &amp; Supply Reports</h1>
        <p className="text-sm text-neutral-500 mt-1">
          Live reports across Raw Materials, Factory Production, Inventory Trader, and Franchise Purchases.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <NavLink
            key={t.id}
            to={`/reports/${t.id}`}
            className={({ isActive }) =>
              `inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                isActive
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50'
              }`
            }
          >
            {t.icon}
            {t.label}
          </NavLink>
        ))}
      </div>

      {reportType === 'franchise-purchases' && (
        <div className="flex flex-wrap items-center gap-2.5 bg-white border border-neutral-200 rounded-xl p-3.5">
          <select
            value={filterFranchise}
            onChange={(e) => setFilterFranchise(e.target.value)}
            className="px-3 py-1.5 border border-neutral-200 rounded-lg text-xs bg-white"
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
            className="px-3 py-1.5 border border-neutral-200 rounded-lg text-xs bg-white"
          >
            <option value="">All Products</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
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
      )}

      <div className="bg-white border border-neutral-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-neutral-500">Loading report...</div>
        ) : data.length === 0 ? (
          <div className="p-10 text-center text-sm text-neutral-500">No records found for this report.</div>
        ) : reportType === 'factory-production' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-3">Produced At</th>
                  <th className="px-4 py-3">Food Item</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Quantity Produced</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {data.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 text-xs text-neutral-500">{r.produced_at}</td>
                    <td className="px-4 py-3 font-semibold text-black">{r.food_item_name}</td>
                    <td className="px-4 py-3 text-neutral-600">{r.category}</td>
                    <td className="px-4 py-3 font-bold text-black">
                      {r.quantity_produced} {r.unit}
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-500">{r.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : reportType === 'trader-stock' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Available Stock</th>
                  <th className="px-4 py-3">Selling Price</th>
                  <th className="px-4 py-3">Supplier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {data.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-semibold text-black">{p.name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.item_type === 'FACTORY' ? 'Factory Produced' : 'Direct Trading'} />
                    </td>
                    <td className="px-4 py-3 text-neutral-600">{p.category || '—'}</td>
                    <td className="px-4 py-3 font-bold text-black">
                      {p.available_stock} {p.sales_unit}
                    </td>
                    <td className="px-4 py-3">{formatCurrency(p.selling_price, p.currency)}</td>
                    <td className="px-4 py-3 text-neutral-600">{p.supplier_name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : reportType === 'franchise-purchases' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-3">Franchise Name</th>
                  <th className="px-4 py-3">Product Name</th>
                  <th className="px-4 py-3">Purchase Date</th>
                  <th className="px-4 py-3">Qty</th>
                  <th className="px-4 py-3">Unit</th>
                  <th className="px-4 py-3">Unit Price</th>
                  <th className="px-4 py-3">Total Amount</th>
                  <th className="px-4 py-3">Remaining Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {data.map((pur) => (
                  <tr key={pur.id}>
                    <td className="px-4 py-3 font-semibold text-black">{pur.franchise_name}</td>
                    <td className="px-4 py-3">{pur.product_name}</td>
                    <td className="px-4 py-3 text-xs text-neutral-500">{pur.purchase_date.slice(0, 10)}</td>
                    <td className="px-4 py-3 font-bold">{pur.quantity}</td>
                    <td className="px-4 py-3">{pur.unit}</td>
                    <td className="px-4 py-3">{formatCurrency(pur.unit_price, pur.currency)}</td>
                    <td className="px-4 py-3 font-bold">{formatCurrency(pur.total_amount, pur.currency)}</td>
                    <td className="px-4 py-3 font-semibold">
                      {pur.remaining_stock} {pur.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : reportType === 'stock-movement' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Movement</th>
                  <th className="px-4 py-3">Qty Delta</th>
                  <th className="px-4 py-3">Balance After</th>
                  <th className="px-4 py-3">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {data.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 text-xs text-neutral-500">{m.created_at}</td>
                    <td className="px-4 py-3 font-semibold text-black">{m.product_name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={m.movement_type}
                        variant={m.quantity_delta >= 0 ? 'neutral' : 'warning'}
                      />
                    </td>
                    <td className="px-4 py-3 font-bold">
                      {m.quantity_delta >= 0 ? '+' : ''}
                      {m.quantity_delta} {m.sales_unit}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {m.balance_after} {m.sales_unit}
                    </td>
                    <td className="px-4 py-3 text-xs text-neutral-500">{m.notes || m.reference || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-neutral-50 text-xs uppercase text-neutral-500 border-b border-neutral-200">
                <tr>
                  <th className="px-4 py-3">Raw Material</th>
                  <th className="px-4 py-3">Available Stock</th>
                  <th className="px-4 py-3">Consumption Unit Eq.</th>
                  <th className="px-4 py-3">Minimum Stock</th>
                  <th className="px-4 py-3">Valuation</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {data.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 font-semibold text-black">{m.name}</td>
                    <td className="px-4 py-3 font-bold text-black">{m.display_primary}</td>
                    <td className="px-4 py-3">
                      {m.available_consumption_qty.toLocaleString()} {m.consumption_unit}
                    </td>
                    <td className="px-4 py-3 text-neutral-500">{m.min_stock_display}</td>
                    <td className="px-4 py-3 font-semibold">{formatCurrency(m.stock_value, m.currency)}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={m.is_low_stock ? 'Low Stock' : 'Healthy'}
                        variant={m.is_low_stock ? 'warning' : 'neutral'}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
