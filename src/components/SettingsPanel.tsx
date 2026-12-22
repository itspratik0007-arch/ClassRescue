'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Database, ExternalLink, RotateCcw, Settings } from 'lucide-react';
import { SystemState } from '@/lib/types/domain';

interface SettingsPanelProps {
  state: SystemState;
  onResetDemo: () => Promise<void>;
}

export function SettingsPanel({ state, onResetDemo }: SettingsPanelProps) {
  const [resetting, setResetting] = useState(false);

  const handleReset = async () => {
    setResetting(true);
    await onResetDemo();
    setResetting(false);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <Settings className="h-5 w-5 text-blue-400" />
          System Configuration & Persistence
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Database className="h-4 w-4 text-emerald-400" />
              Database Mode
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {state.storageMode === 'supabase'
                ? 'Connected to Supabase PostgreSQL.'
                : 'Running on Server-Side Persistent Store (configure NEXT_PUBLIC_SUPABASE_URL & keys in .env.local to connect Supabase).'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="text-sm font-semibold text-white">Demo Environment Reset</div>
            <p className="mt-1 text-xs text-slate-400">
              Restore the initial AIgnite 2026 timetable (v1) and clear all disruptions.
            </p>
            <button
              onClick={handleReset}
              disabled={resetting}
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-rose-600/20 px-4 py-2 text-xs font-semibold text-rose-300 border border-rose-500/40 hover:bg-rose-600/30 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {resetting ? 'Resetting...' : 'Reset Sample Timetable (v1)'}
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold text-white">
              Development Progress Tracker (Developer View)
            </h4>
            <p className="text-xs text-slate-400">
              Separate live progress view backed by project_state.json.
            </p>
          </div>
          <Link
            href="/dev"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-blue-300 hover:bg-slate-700"
          >
            Open /dev Tracker
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
