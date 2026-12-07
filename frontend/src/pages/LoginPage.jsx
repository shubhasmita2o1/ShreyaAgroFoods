import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, ArrowRight, KeyRound, Lock, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_META } from '../utils/format.js';

export default function LoginPage() {
  const { demoAccounts, demoMode, login, demoSwitch } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('admin@shreyaagro.in');
  const [password, setPassword] = useState('Shreya@2026');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(identifier, password);
      navigate(ROLE_META[user.role]?.home || '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickRole = async (acc) => {
    setError('');
    setSubmitting(true);
    try {
      const user = await demoSwitch({ userId: acc.id, role: acc.role });
      navigate(ROLE_META[user.role]?.home || '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-6xl">
        {/* Top Corporate Identity */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-300 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-md bg-navy-900 text-white font-bold text-lg shadow-sm">
              SA
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-navy-950">SHREYA AGRO FOODS LTD.</h1>
              <p className="text-xs font-medium text-slate-600">
                Integrated FMCG Inventory &amp; Workforce Management System
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
            <ShieldCheck className="h-4 w-4" />
            Client Validation &amp; Onboarding Demo
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Credential Login */}
          <div className="lg:col-span-5 rounded-md border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-navy-700">
                Enterprise Sign In
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">Access ERP Workspace</h2>
              <p className="mt-1 text-xs text-slate-500">
                One integrated platform to manage inventory, distribution, workforce attendance and field sales operations across India.
              </p>

              {error && (
                <div className="mt-4 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Corporate Email or Username
                  </label>
                  <input
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                    className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-navy-700 focus:outline-none"
                    placeholder="admin@shreyaagro.in"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-navy-700 focus:outline-none"
                    />
                    <Lock className="pointer-events-none absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                >
                  {submitting ? 'Authenticating...' : 'Sign In to ERP'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="mt-6 rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <KeyRound className="h-3.5 w-3.5 text-navy-700" />
                Demo Credentials
              </div>
              <p className="mt-1">
                Default Password for all 8 demo accounts: <code className="rounded bg-white px-1.5 py-0.5 font-mono text-navy-900 border border-slate-200">Shreya@2026</code>
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Role-based access control (RBAC) is enforced on both Express API endpoints and React UI workspaces.
              </p>
            </div>
          </div>

          {/* Right: 8-Role Quick Demo Selector */}
          <div className="lg:col-span-7 rounded-md border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-navy-700">
                  Client Presentation Mode
                </p>
                <h2 className="text-lg font-bold text-slate-900">Quick Demo Role Selector (8 Roles)</h2>
              </div>
              <span className="rounded bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                {demoMode ? '1-Click Role Launch' : 'Demo Mode Off'}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {demoAccounts.map((acc) => {
                const meta = ROLE_META[acc.role] || { label: acc.role, badge: 'Role', description: '' };
                return (
                  <button
                    key={acc.id}
                    type="button"
                    disabled={submitting || !demoMode}
                    onClick={() => handleQuickRole(acc)}
                    className="group flex flex-col justify-between rounded-md border border-slate-200 bg-slate-50/70 p-3.5 text-left transition-colors hover:border-navy-700 hover:bg-navy-50/40 disabled:opacity-60"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-navy-900 group-hover:text-navy-700">
                          {meta.label}
                        </span>
                        <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          {meta.badge}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-slate-700 truncate">{acc.full_name}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-2">{meta.description}</p>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/80 pt-2 text-[11px] text-slate-500">
                      <span className="truncate font-mono">{acc.email}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-navy-700 shrink-0">
                        <UserCheck className="h-3 w-3" /> Launch
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
