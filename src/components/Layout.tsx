import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { Package, Boxes, ChefHat, Menu, X } from 'lucide-react';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
}

const INVENTORY_SUPPLY_ITEMS: NavItem[] = [
  { label: 'Raw Material', to: '/raw-materials', icon: <Package className="w-4 h-4" /> },
  { label: 'Inventory of Factory', to: '/inventory', icon: <Boxes className="w-4 h-4" /> },
  { label: 'Recipe Management', to: '/recipes', icon: <ChefHat className="w-4 h-4" /> },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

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

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1">
        <div className="space-y-1">
          {INVENTORY_SUPPLY_ITEMS.map((item) => (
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
        </div>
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
