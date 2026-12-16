import React, { useEffect, useState } from 'react';
import { Truck, Plus, Phone, Mail, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { Supplier } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';

export const SuppliersPage: React.FC = () => {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    contact_person: '',
    phone: '',
    email: '',
    address: '',
    gst_number: '',
    status: 'Active',
  });

  const load = () => api.getSuppliers().then(setSuppliers);
  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createSupplier(form);
    setOpen(false);
    setForm({ name: '', contact_person: '', phone: '', email: '', address: '', gst_number: '', status: 'Active' });
    load();
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this supplier?')) return;
    await api.deleteSupplier(id);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#17213B]">Suppliers</h1>
          <p className="text-sm text-slate-500 mt-1">Manage raw material vendors, GST details, and contact info.</p>
        </div>
        <button
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#D3541B] text-white text-sm font-medium hover:bg-[#b94715]"
        >
          <Plus className="w-4 h-4" />
          Add Supplier
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {suppliers.map((s) => (
          <div key={s.id} className="bg-white border border-[#E5E7EB] rounded-xl p-5 shadow-xs space-y-3">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-lg bg-slate-50 border border-[#E5E7EB] text-[#17213B]">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-[#17213B]">{s.name}</h3>
                  <p className="text-xs text-slate-500">{s.contact_person || 'No contact person'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={s.status} />
                <button onClick={() => handleDelete(s.id)} className="text-slate-400 hover:text-rose-600 p-1">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-[#E5E7EB]">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-slate-400" /> {s.phone || '—'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5 text-slate-400" /> {s.email || '—'}
                </span>
              </div>
              <div>
                Address: {s.address || '—'} · GST: <span className="font-medium">{s.gst_number || '—'}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add Supplier">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#17213B] mb-1">Supplier Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Contact Person</label>
              <input
                value={form.contact_person}
                onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Phone</label>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#17213B] mb-1">GST Number</label>
              <input
                value={form.gst_number}
                onChange={(e) => setForm({ ...form, gst_number: e.target.value })}
                className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#17213B] mb-1">Address</label>
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 border border-[#E5E7EB] rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm border border-[#E5E7EB] rounded-lg">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 text-sm bg-[#D3541B] text-white rounded-lg font-medium">
              Save Supplier
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
