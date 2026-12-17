import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Boxes,
  Store,
  FileBarChart2,
  Menu,
  X,
  Shield,
} from 'lucide-react';
import { useRole, UserRole } from './RoleContext';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: <LayoutDashboard className="w-4 h-4" />, roles: ['Admin'] },
  { label: 'Raw Material', to: '/raw-materials', icon: <Package className="w-4 h-4" />, roles: ['Admin', 'Factory Staff'] },
  { label: 'Inventory', to: '/inventory', icon: <Boxes className="w-4 h-4" />, roles: ['Admin', 'Factory Staff'] },
  { label: 'Inventory Trader', to: '/inventory-trader', icon: <Store className="w-4 h-4" />, roles: ['Admin', 'Factory Staff', 'Franchise'] },
  { label: 'Reports', to: '/reports', icon: <FileBarChart2 className="w-4 h-4" />, roles: ['Admin', 'Factory Staff'] },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { role, setRole } = useRole();
  const navigate = useNavigate();

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole === 'Franchise') {
      navigate('/inventory-trader');
    } else if (nextRole === 'Factory Staff') {
      navigate('/raw-materials');
    } else {
      navigate('/dashboard');
    }
  };

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(role));

  const sidebarContent = (
    <div className="flex flex-col h-full bg-black text-white select-none border-r border-neutral-800">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-white text-black flex items-center justify-center font-bold">
            RS
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">RestoStock ERP</div>
            <div className="text-[11px] text-neutral-400">Inventory &amp; Supply</div>
          </div>
        </div>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 rounded-md text-neutral-400 hover:text-white hover:bg-neutral-900"
          aria-label="Close sidebar"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Role Switcher */}
      <div className="px-4 py-3 border-b border-neutral-800">
        <label className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5 mb-1.5">
          <Shield className="w-3 h-3" />
          Access Role
        </label>
        <select
          value={role}
          onChange={(e) => handleRoleChange(e.target.value as UserRole)}
          className="w-full px-2.5 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs font-medium text-white focus:outline-none"
        >
          <option value="Admin">Admin / Owner</option>
          <option value="Factory Staff">Factory Staff</option>
          <option value="Franchise">Franchise / Outlet</option>
        </select>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                isActive
                  ? 'bg-white text-black font-semibold'
                  : 'text-neutral-300 hover:bg-neutral-900 hover:text-white'
              }`
            }
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-white text-black">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Area (Pure White #FFFFFF) */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        {/* Mobile Header */}
        <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-neutral-200 bg-white sticky top-0 z-30">
          <button
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg border border-neutral-200 text-black hover:bg-neutral-50"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-sm text-black">RestoStock ERP</span>
          <div className="w-8" />
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 bg-white max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
