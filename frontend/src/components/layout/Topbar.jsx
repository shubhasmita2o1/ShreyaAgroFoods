import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Menu, Search, Bell, ChevronRight, LogOut, UserCircle2, Repeat, Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiRequest } from '../../utils/api.js';
import { ROLE_META } from '../../utils/format.js';

const BREADCRUMB_MAP = {
  '/dashboard': ['Executive Overview', 'Master Dashboard'],
  '/demo-walkthrough': ['Client Presentation', 'Guided 10-Step Tour'],
  '/cnf': ['Distribution Network', 'C&F Depots'],
  '/ss': ['Distribution Network', 'Super Stockists'],
  '/distributors': ['Distribution Network', 'Distributors'],
  '/inventory': ['Supply Chain', 'Central Inventory Engine (FEFO)'],
  '/procurement': ['Supply Chain', 'Procurement & Sourcing'],
  '/sales': ['Supply Chain', 'Sales & O2C Dispatch'],
  '/hrms': ['Workforce', 'HRMS & Attendance'],
  '/face-attendance': ['Workforce', 'Face & GPS Attendance'],
  '/field-force': ['Workforce', 'Field Sales Force Tracking'],
  '/reports': ['Governance & BI', 'HR & Sales Reports'],
  '/governance': ['Governance & BI', 'Notifications & Audit Logs'],
};

export default function Topbar({ onMenuClick }) {
  const { user, demoAccounts, demoMode, demoSwitch, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showSearch, setShowSearch] = useState(false);

  const [alerts, setAlerts] = useState([]);
  const [showAlerts, setShowAlerts] = useState(false);
  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const searchRef = useRef(null);

  useEffect(() => {
    apiRequest('/governance/notifications?unreadOnly=true')
      .then((d) => setAlerts(d.notifications || []))
      .catch(() => {});
  }, [location.pathname, user?.role]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchTerm.trim().length >= 2) {
        apiRequest(`/dashboard/search?q=${encodeURIComponent(searchTerm.trim())}`)
          .then((d) => {
            setSearchResults(d.results || []);
            setShowSearch(true);
          })
          .catch(() => {});
      } else {
        setSearchResults([]);
        setShowSearch(false);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const crumbs = BREADCRUMB_MAP[location.pathname] || ['Workspace', 'Module'];
  const roleInfo = ROLE_META[user?.role] || { label: user?.role };

  const handleRoleSwitch = async (role) => {
    setShowRoleMenu(false);
    const updatedUser = await demoSwitch(role);
    const target = ROLE_META[updatedUser.role]?.home || '/dashboard';
    navigate(target);
  };

  const markAlertRead = async (id, path) => {
    try {
      await apiRequest(`/governance/notifications/${id}/read`, { method: 'PATCH' });
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    } catch {
      // ignore
    }
    setShowAlerts(false);
    if (path) navigate(path);
  };

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 gap-3">
      {/* Left: Mobile menu + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="rounded p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <nav className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
          <span className="font-semibold text-navy-900">Shreya Agro ERP</span>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span>{crumbs[0]}</span>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="font-semibold text-slate-800">{crumbs[1]}</span>
        </nav>
      </div>

      {/* Right: Search, Role Switcher, Alerts, Profile */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Global Search */}
        <div className="relative hidden md:block w-64" ref={searchRef}>
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onFocus={() => searchResults.length > 0 && setShowSearch(true)}
            onBlur={() => setTimeout(() => setShowSearch(false), 180)}
            placeholder="Search SKU, C&F, SS, Order, Emp..."
            className="w-full rounded border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-navy-700 focus:bg-white focus:outline-none"
          />
          {showSearch && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-9 z-50 max-h-72 overflow-y-auto rounded-md border border-slate-200 bg-white shadow-lg">
              {searchResults.map((r, idx) => (
                <button
                  key={`${r.kind}-${r.id}-${idx}`}
                  onMouseDown={() => {
                    setSearchTerm('');
                    setShowSearch(false);
                    navigate(r.path);
                  }}
                  className="flex w-full items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs hover:bg-slate-50"
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate font-semibold text-slate-800">{r.title}</p>
                    <p className="truncate text-[11px] text-slate-500">{r.code} • {r.subtitle}</p>
                  </div>
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                    {r.kind}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick Demo Role Switcher */}
        {demoMode && (
          <div className="relative">
            <button
              onClick={() => {
                setShowRoleMenu(!showRoleMenu);
                setShowAlerts(false);
                setShowProfileMenu(false);
              }}
              className="flex items-center gap-1.5 rounded border border-navy-200 bg-navy-50 px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-navy-100"
            >
              <Repeat className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Role:</span>
              <span>{roleInfo.label}</span>
            </button>

            {showRoleMenu && (
              <div className="absolute right-0 top-10 z-50 w-72 rounded-md border border-slate-200 bg-white py-1.5 shadow-xl">
                <div className="border-b border-slate-100 px-3 py-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Demo Role Switcher (8 Roles)
                  </p>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {demoAccounts.map((acc) => {
                    const meta = ROLE_META[acc.role] || { label: acc.role };
                    const active = user?.role === acc.role;
                    return (
                      <button
                        key={acc.id}
                        onClick={() => handleRoleSwitch(acc.role)}
                        className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50 ${
                          active ? 'bg-navy-50/70 font-semibold text-navy-900' : 'text-slate-700'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{meta.label}</p>
                          <p className="truncate text-[11px] text-slate-500">{acc.full_name}</p>
                        </div>
                        {active && <Check className="h-4 w-4 text-emerald-600 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => {
              setShowAlerts(!showAlerts);
              setShowRoleMenu(false);
              setShowProfileMenu(false);
            }}
            className="relative rounded p-1.5 text-slate-600 hover:bg-slate-100"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {alerts.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                {alerts.length}
              </span>
            )}
          </button>

          {showAlerts && (
            <div className="absolute right-0 top-10 z-50 w-80 rounded-md border border-slate-200 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2">
                <span className="text-xs font-bold text-slate-800">Unread Alerts ({alerts.length})</span>
                <button
                  onClick={() => {
                    setShowAlerts(false);
                    navigate('/governance');
                  }}
                  className="text-[11px] font-semibold text-navy-700 hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {alerts.length === 0 ? (
                  <p className="p-4 text-center text-xs text-slate-500">All alerts acknowledged.</p>
                ) : (
                  alerts.slice(0, 8).map((a) => (
                    <button
                      key={a.id}
                      onClick={() => markAlertRead(a.id, a.link_path)}
                      className="block w-full px-3 py-2.5 text-left hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-[10px] font-bold uppercase ${a.severity === 'CRITICAL' ? 'text-red-600' : 'text-amber-700'}`}>
                          {a.category.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] text-slate-400">Mark read</span>
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-slate-800">{a.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">{a.message}</p>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Menu */}
        <div className="relative">
          <button
            onClick={() => {
              setShowProfileMenu(!showProfileMenu);
              setShowRoleMenu(false);
              setShowAlerts(false);
            }}
            className="flex items-center gap-2 rounded border border-slate-200 px-2 py-1 hover:bg-slate-50"
          >
            <UserCircle2 className="h-5 w-5 text-navy-800" />
            <div className="hidden lg:block text-left">
              <p className="text-xs font-semibold text-slate-800 leading-tight max-w-[140px] truncate">
                {user?.full_name}
              </p>
              <p className="text-[10px] text-slate-500 leading-tight">{roleInfo.label}</p>
            </div>
          </button>

          {showProfileMenu && (
            <div className="absolute right-0 top-10 z-50 w-60 rounded-md border border-slate-200 bg-white py-1 shadow-xl">
              <div className="border-b border-slate-100 px-3 py-2">
                <p className="text-xs font-semibold text-slate-900">{user?.full_name}</p>
                <p className="text-[11px] text-slate-500">{user?.email}</p>
                {(user?.location_name || user?.distributor_name || user?.assigned_territory) && (
                  <p className="mt-1 text-[11px] font-medium text-navy-700">
                    Scope: {user.location_name || user.distributor_name || user.assigned_territory}
                  </p>
                )}
              </div>
              <button
                onClick={() => {
                  setShowProfileMenu(false);
                  logout();
                  navigate('/login');
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-red-700 hover:bg-red-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
