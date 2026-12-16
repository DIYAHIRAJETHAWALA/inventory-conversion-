import React, { useEffect, useState } from 'react';
import { Store, MapPin, UserCheck, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { FranchiseOutlet } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';

export const FranchiseNetwork: React.FC = () => {
  const [outlets, setOutlets] = useState<FranchiseOutlet[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', city: '', manager: '', daily_orders: 120, stock_health: 95 });

  const load = () => api.getOutlets().then(setOutlets);
  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch('/api/master/outlets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    setForm({ name: '', city: '', manager: '', daily_orders: 120, stock_health: 95 });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17213B]">Franchise Network</h1>
          <p className="text-sm text-slate-500 mt-1">
            Monitor central kitchen and franchise outlet stock health and daily order volume.
          </p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D3541B] text-white text-sm font-medium hover:bg-[#b94715] transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add Outlet
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {outlets.map((o) => (
          <div key={o.id} className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-xs">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-[#E5E7EB] text-[#17213B]">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-[#17213B]">{o.name}</h3>
                  <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5" /> {o.city}
                  </p>
                </div>
              </div>
              <StatusBadge status={o.status} />
            </div>
            <div className="mt-4 pt-4 border-t border-[#E5E7EB] grid grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Manager</span>
                <span className="font-medium text-[#17213B] flex items-center gap-1 mt-0.5">
                  <UserCheck className="w-3.5 h-3.5 text-slate-400" /> {o.manager}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Daily Orders</span>
                <span className="font-semibold text-[#17213B] mt-0.5 block">{o.daily_orders}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Stock Health</span>
                <span className="font-semibold text-emerald-600 mt-0.5 block">{o.stock_health}%</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Franchise Outlet">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#17213B] mb-1">Outlet Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              placeholder="e.g. Indiranagar Roastery"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">City *</label>
              <input
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Manager *</label>
              <input
                required
                value={form.manager}
                onChange={(e) => setForm({ ...form, manager: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#D3541B] text-white rounded-lg font-medium">
              Save Outlet
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
