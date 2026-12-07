import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Boxes, Warehouse, Store, Users, Factory,
  ShoppingCart, UserCheck, Camera, MapPin, BarChart3,
  Bell, PlayCircle, ChevronLeft, ChevronRight, X, ShieldCheck,
} from 'lucide-react';
import { hasAnyRole } from '../../utils/format.js';

const NAV_GROUPS = [
  {
    title: 'Overview',
    items: [
      { to: '/dashboard', label: 'Master Dashboard', icon: LayoutDashboard, roles: [] },
      { to: '/demo-walkthrough', label: 'Guided Demo Tour', icon: PlayCircle, roles: [] },
    ],
  },
  {
    title: 'Distribution Network',
    items: [
      { to: '/cnf', label: 'C&F Depots', icon: Warehouse, roles: ['SUPER_ADMIN', 'INVENTORY_MANAGER', 'CNF_MANAGER', 'SALES_MANAGER'] },
      { to: '/ss', label: 'Super Stockists (SS)', icon: Store, roles: ['SUPER_ADMIN', 'INVENTORY_MANAGER', 'CNF_MANAGER', 'SS_MANAGER', 'SALES_MANAGER'] },
      { to: '/distributors', label: 'Distributors', icon: Users, roles: ['SUPER_ADMIN', 'INVENTORY_MANAGER', 'SS_MANAGER', 'DISTRIBUTOR', 'SALES_MANAGER', 'SALES_EXECUTIVE'] },
    ],
  },
  {
    title: 'Supply Chain & Sales',
    items: [
      { to: '/inventory', label: 'Central Inventory (FEFO)', icon: Boxes, roles: ['SUPER_ADMIN', 'INVENTORY_MANAGER', 'CNF_MANAGER', 'SS_MANAGER'] },
      { to: '/procurement', label: 'Procurement & Mfg', icon: Factory, roles: ['SUPER_ADMIN', 'INVENTORY_MANAGER', 'CNF_MANAGER'] },
      { to: '/sales', label: 'Sales & O2C Dispatch', icon: ShoppingCart, roles: ['SUPER_ADMIN', 'INVENTORY_MANAGER', 'CNF_MANAGER', 'SS_MANAGER', 'DISTRIBUTOR', 'SALES_MANAGER', 'SALES_EXECUTIVE'] },
    ],
  },
  {
    title: 'Workforce & Field Force',
    items: [
      { to: '/hrms', label: 'HRMS & Attendance', icon: UserCheck, roles: ['SUPER_ADMIN', 'HR_MANAGER', 'SALES_MANAGER'] },
      { to: '/face-attendance', label: 'Face & GPS Punch', icon: Camera, roles: [] },
      { to: '/field-force', label: 'Field Sales Tracking', icon: MapPin, roles: ['SUPER_ADMIN', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'HR_MANAGER'] },
    ],
  },
  {
    title: 'Governance & BI',
    items: [
      { to: '/reports', label: 'HR & Sales Reports', icon: BarChart3, roles: ['SUPER_ADMIN', 'HR_MANAGER', 'SALES_MANAGER', 'INVENTORY_MANAGER'] },
      { to: '/governance', label: 'Alerts & Audit Logs', icon: Bell, roles: [] },
    ],
  },
];

export default function Sidebar({ user, collapsed, setCollapsed, mobileOpen, setMobileOpen }) {
  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-navy-900 text-slate-200 transition-all duration-200 ${
          collapsed ? 'w-16' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand */}
        <div className="flex h-14 items-center justify-between border-b border-navy-800 px-3.5">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-white text-navy-900 font-bold text-sm">
              SA
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-xs font-bold tracking-wide text-white">SHREYA AGRO</p>
                <p className="truncate text-[10px] text-slate-300">FMCG Enterprise ERP</p>
              </div>
            )}
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded p-1 text-slate-300 hover:bg-navy-800 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden rounded p-1 text-slate-300 hover:bg-navy-800 hover:text-white lg:block"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
          {NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => hasAnyRole(user, item.roles));
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.title}>
                {!collapsed && (
                  <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {group.title}
                  </p>
                )}
                <div className="space-y-0.5">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileOpen(false)}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex items-center gap-2.5 rounded px-2.5 py-2 text-xs font-medium transition-colors ${
                            isActive
                              ? 'bg-navy-700 text-white shadow-sm'
                              : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                          }`
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Footer badge */}
        {!collapsed && (
          <div className="border-t border-navy-800 p-3">
            <div className="flex items-center gap-2 rounded bg-navy-950/60 px-2.5 py-2 text-[11px] text-slate-300">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">Pan-India Operations</p>
                <p className="truncate text-[10px] text-slate-400">FEFO + O2C + Field GPS</p>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  );
}
