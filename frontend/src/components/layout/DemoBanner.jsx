import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RotateCcw, PlayCircle, Info } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

export default function DemoBanner({ onDataReset }) {
  const { demoMode, resetDemoData } = useAuth();
  const navigate = useNavigate();
  const [resetting, setResetting] = useState(false);

  if (!demoMode) return null;

  const handleReset = async () => {
    if (!window.confirm('Restore all demo inventory, orders, attendance, and field visits back to initial seeded state?')) {
      return;
    }
    setResetting(true);
    try {
      await resetDemoData();
      if (onDataReset) onDataReset();
      window.location.reload();
    } catch (err) {
      alert(err.message);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-xs text-amber-950">
      <div className="flex items-center gap-2">
        <Info className="h-3.5 w-3.5 shrink-0 text-amber-700" />
        <span>
          <strong className="font-semibold">CLIENT DEMO MODE</strong> — Shreya Agro Foods Ltd. (Simulated financial transactions, biometric face check &amp; checkpoint GPS)
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => navigate('/demo-walkthrough')}
          className="inline-flex items-center gap-1 rounded border border-navy-700 bg-navy-900 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-navy-800"
        >
          <PlayCircle className="h-3 w-3" />
          10-Step Guided Tour
        </button>
        <button
          onClick={handleReset}
          disabled={resetting}
          className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
        >
          <RotateCcw className={`h-3 w-3 ${resetting ? 'animate-spin' : ''}`} />
          {resetting ? 'Resetting...' : 'Reset Demo Data'}
        </button>
      </div>
    </div>
  );
}
