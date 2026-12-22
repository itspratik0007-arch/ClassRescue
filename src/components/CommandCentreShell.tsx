'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CalendarDays,
  History,
  LayoutDashboard,
  Menu,
  Settings,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { AiRescuePanel } from '@/components/AiRescuePanel';
import { DisruptionsPanel } from '@/components/DisruptionsPanel';
import { HistoryPanel } from '@/components/HistoryPanel';
import { OverviewPanel } from '@/components/OverviewPanel';
import { ResourcesPanel } from '@/components/ResourcesPanel';
import { SettingsPanel } from '@/components/SettingsPanel';
import { TimetablePanel } from '@/components/TimetablePanel';
import { SystemState, TimeSlotId } from '@/lib/types/domain';

interface CommandCentreShellProps {
  initialState: SystemState;
}

const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'timetable', label: 'Timetable', icon: CalendarDays },
  { id: 'ai-rescue', label: 'AI Rescue', icon: Sparkles },
  { id: 'disruptions', label: 'Disruptions', icon: AlertTriangle },
  { id: 'resources', label: 'Resources', icon: Boxes },
  { id: 'history', label: 'Change History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;

export function CommandCentreShell({ initialState }: CommandCentreShellProps) {
  const [state, setState] = useState<SystemState>(initialState);
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickPrompt, setQuickPrompt] = useState<string | undefined>(undefined);

  const handleQuickRescue = (prompt: string) => {
    setQuickPrompt(prompt);
    setActiveTab('ai-rescue');
  };

  const handleManualEdit = async (payload: {
    entryId: string;
    facultyId: string;
    roomId: string;
    timeSlot: TimeSlotId;
  }): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'manual_edit', ...payload }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error ?? 'Failed to save edit' };
    }
    setState(data.state);
    return { ok: true };
  };

  const handleResetDemo = async () => {
    const res = await fetch('/api/state', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reset' }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setState(data.state);
      setQuickPrompt(undefined);
    }
  };

  const pendingCount = state.proposals.filter((p) => p.status === 'pending').length;

  return (
    <div className="flex min-h-screen bg-[#070b14] text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800/80 bg-[#0a101d] transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-violet-600 shadow-lg shadow-blue-900/40">
              <Shield className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-base font-bold tracking-tight text-white">ClassRescue</div>
              <div className="text-[10px] font-medium uppercase tracking-wider text-blue-400">
                Command Centre
              </div>
            </div>
          </div>
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30'
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 ${active ? 'text-blue-400' : 'text-slate-500'}`} />
                  {item.label}
                </span>
                {item.id === 'ai-rescue' && pendingCount > 0 && (
                  <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 p-4 text-xs text-slate-400">
          <div className="font-medium text-slate-200">Coordinator Mode</div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            AIgnite 2026 • Deterministic Recovery
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-[#070b14]/85 px-5 py-3.5 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-800 p-1.5 text-slate-300 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-base font-semibold text-white sm:text-lg">
                {NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Overview'}
              </h1>
              <p className="text-xs text-slate-400">{state.timetableName}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="hidden rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 font-mono text-blue-300 sm:inline-block">
              v{state.activeVersionNumber}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium ${
                state.healthStatus === 'green'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : state.healthStatus === 'yellow'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  state.healthStatus === 'green'
                    ? 'bg-emerald-400'
                    : state.healthStatus === 'yellow'
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                }`}
              />
              {state.healthStatus === 'green'
                ? 'Valid'
                : state.healthStatus === 'yellow'
                  ? 'Pending Review'
                  : 'Conflict'}
            </span>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-6">
          {activeTab === 'overview' && (
            <OverviewPanel
              state={state}
              onQuickRescue={handleQuickRescue}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === 'timetable' && (
            <TimetablePanel state={state} onManualEdit={handleManualEdit} />
          )}
          {activeTab === 'ai-rescue' && (
            <AiRescuePanel
              state={state}
              initialPrompt={quickPrompt}
              onStateUpdated={setState}
            />
          )}
          {activeTab === 'disruptions' && <DisruptionsPanel state={state} />}
          {activeTab === 'resources' && <ResourcesPanel state={state} />}
          {activeTab === 'history' && <HistoryPanel state={state} />}
          {activeTab === 'settings' && (
            <SettingsPanel state={state} onResetDemo={handleResetDemo} />
          )}
        </main>
      </div>
    </div>
  );
}
