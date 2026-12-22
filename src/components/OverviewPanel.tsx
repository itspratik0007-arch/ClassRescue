'use client';

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Cpu,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SLOT_DISPLAY_MAP } from '@/lib/seed/sample-data';
import { SystemState } from '@/lib/types/domain';

interface OverviewPanelProps {
  state: SystemState;
  onQuickRescue: (prompt: string) => void;
  onNavigate: (tab: string) => void;
}

export function OverviewPanel({
  state,
  onQuickRescue,
  onNavigate,
}: OverviewPanelProps) {
  const [quickInput, setQuickInput] = useState('');

  const pendingProposals = state.proposals.filter((p) => p.status === 'pending');
  const resolvedCount = state.disruptions.filter((d) => d.status === 'approved').length;
  const activeDisruptionsCount = state.disruptions.filter(
    (d) => d.status === 'proposed' || d.status === 'no_solution' || d.status === 'pending'
  ).length;
  const affectedLecturesCount = state.disruptions
    .filter((d) => d.status === 'proposed' || d.status === 'no_solution')
    .reduce((sum, d) => sum + d.affectedLectures.length, 0);

  const classrooms = state.rooms.filter((r) => r.roomType === 'classroom');
  const labs = state.rooms.filter((r) => r.roomType === 'lab');

  const healthConfig = {
    green: {
      label: 'All Schedules Valid',
      desc: 'Zero conflicts detected across all active classes, faculty, and rooms.',
      badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      dot: 'bg-emerald-400',
      icon: CheckCircle2,
    },
    yellow: {
      label: 'Disruption / Approval Pending',
      desc: 'A timetable recovery proposal is awaiting coordinator review.',
      badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      dot: 'bg-amber-400',
      icon: AlertTriangle,
    },
    red: {
      label: 'Unresolved Conflict',
      desc: 'One or more lectures lack a valid replacement resource.',
      badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      dot: 'bg-rose-400',
      icon: ShieldAlert,
    },
  }[state.healthStatus];

  const HealthIcon = healthConfig.icon;

  // Compute slot utilization for chart from actual activeEntries
  const slotChartData = ['10-11', '11-12', '12-1'].map((slot) => {
    const lecturesInSlot = state.activeEntries.filter((e) => e.timeSlot === slot);
    const modifiedInSlot = lecturesInSlot.filter((e) => e.isModified).length;
    return {
      slot: SLOT_DISPLAY_MAP[slot as keyof typeof SLOT_DISPLAY_MAP],
      scheduled: lecturesInSlot.length,
      modified: modifiedInSlot,
    };
  });

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickInput.trim()) return;
    onQuickRescue(quickInput.trim());
    setQuickInput('');
  };

  return (
    <div className="space-y-6">
      {/* Top Health Banner + Quick AI Rescue */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="lg:col-span-5 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                College Timetable Health
              </p>
              <div className="mt-2 flex items-center gap-2.5">
                <span className={`h-3 w-3 rounded-full ${healthConfig.dot} animate-pulse`} />
                <h2 className="text-xl font-semibold text-white">{healthConfig.label}</h2>
              </div>
              <p className="mt-1.5 text-sm text-slate-400">{healthConfig.desc}</p>
            </div>
            <div className={`rounded-xl border px-3 py-2 ${healthConfig.badge}`}>
              <HealthIcon className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
            <span className="rounded-md bg-slate-800/80 px-2 py-1 font-mono text-blue-300">
              Active Version: v{state.activeVersionNumber}
            </span>
            <span>Date: {state.academicDate}</span>
            <span className="ml-auto text-slate-500">
              {state.storageMode === 'supabase' ? 'Supabase PostgreSQL' : 'Server Store'}
            </span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="lg:col-span-7 rounded-2xl border border-blue-500/20 bg-gradient-to-br from-slate-900/90 via-slate-900/70 to-indigo-950/40 p-5 backdrop-blur-md"
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
            <Sparkles className="h-4 w-4" />
            Quick AI Rescue Command
          </div>
          <p className="mt-1 text-sm text-slate-300">
            Describe a disruption in plain English to extract constraints, detect clashes, and
            generate a verified recovery plan.
          </p>
          <form onSubmit={handleQuickSubmit} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder='e.g. "Patil sir is on leave after 11." or "Lab 2 PCs are down today."'
              className="flex-1 rounded-xl border border-slate-700/80 bg-slate-950/80 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500"
            >
              Analyze & Recover
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              'Patil sir is on leave after 11.',
              'Lab 2 PCs are down today.',
              'Joshi sir is on leave at 12.',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => onQuickRescue(sample)}
                className="rounded-lg border border-slate-700/70 bg-slate-800/50 px-2.5 py-1 text-xs text-slate-300 transition hover:border-blue-500/50 hover:text-blue-300"
              >
                {sample}
              </button>
            ))}
          </div>
        </motion.div>
      </div>

      {/* KPI Statistics derived strictly from real SystemState */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          {
            label: 'Lectures Today',
            value: state.activeEntries.length,
            icon: BookOpen,
            accent: 'text-blue-400',
          },
          {
            label: 'Faculty Members',
            value: state.faculty.length,
            icon: Users,
            accent: 'text-violet-400',
          },
          {
            label: 'Classrooms',
            value: `${classrooms.filter((r) => r.isOperational).length}/${classrooms.length}`,
            icon: Building2,
            accent: 'text-cyan-400',
          },
          {
            label: 'Laboratories',
            value: `${labs.filter((r) => r.isOperational).length}/${labs.length}`,
            icon: Cpu,
            accent: 'text-indigo-400',
          },
          {
            label: 'Active Disruptions',
            value: activeDisruptionsCount,
            icon: AlertTriangle,
            accent: activeDisruptionsCount > 0 ? 'text-amber-400' : 'text-slate-400',
          },
          {
            label: 'Repairs Approved',
            value: resolvedCount,
            icon: CheckCircle2,
            accent: 'text-emerald-400',
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">{stat.label}</span>
                <Icon className={`h-4 w-4 ${stat.accent}`} />
              </div>
              <div className="mt-2 text-2xl font-bold text-white">{stat.value}</div>
            </div>
          );
        })}
      </div>

      {/* Main Content Grid: Today's Timetable Preview + Chart + Pending Approvals */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Today's Timetable Preview */}
        <div className="lg:col-span-7 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-white">Today&apos;s Timetable Preview</h3>
              <p className="text-xs text-slate-400">
                Active Schedule v{state.activeVersionNumber} •{' '}
                {state.activeEntries.filter((e) => e.isModified).length} modified entries
              </p>
            </div>
            <button
              onClick={() => onNavigate('timetable')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300"
            >
              Open Full Timetable →
            </button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                  <th className="pb-2.5 pr-3">Time</th>
                  <th className="pb-2.5 pr-3">Class</th>
                  <th className="pb-2.5 pr-3">Subject</th>
                  <th className="pb-2.5 pr-3">Faculty</th>
                  <th className="pb-2.5">Room</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {state.activeEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className={
                      entry.isModified ? 'bg-blue-500/10' : 'hover:bg-slate-800/30'
                    }
                  >
                    <td className="py-2.5 pr-3 font-mono text-xs text-slate-300">
                      {SLOT_DISPLAY_MAP[entry.timeSlot]}
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-white">{entry.className}</td>
                    <td className="py-2.5 pr-3 text-slate-200">
                      {entry.subjectName}
                      {entry.isModified && (
                        <span className="ml-2 rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-medium text-blue-300">
                          Modified
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-300">{entry.facultyName}</td>
                    <td className="py-2.5 text-slate-300">{entry.roomName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Slot Distribution Chart */}
        <div className="lg:col-span-5 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-white">Lecture Load by Slot</h3>
              <p className="text-xs text-slate-400">
                Scheduled vs. recovered sessions across active periods
              </p>
            </div>
            <Activity className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-4 h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={slotChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="slot" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '0.75rem',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="scheduled" name="Total Lectures" fill="#3b82f6" radius={[6, 6, 0, 0]} />
                <Bar dataKey="modified" name="Recovered" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Pending Approvals & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">
              Pending Coordinator Approvals ({pendingProposals.length})
            </h3>
            {affectedLecturesCount > 0 && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs text-amber-300">
                {affectedLecturesCount} affected lecture(s)
              </span>
            )}
          </div>
          {pendingProposals.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">
              No pending proposals. All schedules are currently up to date.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {pendingProposals.map((prop) => (
                <div
                  key={prop.id}
                  className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      Proposal on v{prop.baseVersionNumber} ({prop.changes.length} change)
                    </p>
                    <p className="text-xs text-slate-400">
                      {prop.changes.map((c) => c.summary).join(' ')}
                    </p>
                  </div>
                  <button
                    onClick={() => onNavigate('ai-rescue')}
                    className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                  >
                    Review
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-white">Recent Activity & Modifications</h3>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          {state.approvals.length === 0 && state.disruptions.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">
              No disruptions or modifications recorded yet. Use Quick AI Rescue above to test a
              scenario.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {state.approvals.slice(0, 4).map((apr) => (
                <div
                  key={apr.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/50 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold uppercase text-blue-300">
                      {apr.decision}
                    </span>{' '}
                    <span className="text-slate-300">{apr.coordinatorNote}</span>
                  </div>
                  {apr.resultingVersionNumber && (
                    <span className="font-mono text-emerald-400">
                      v{apr.resultingVersionNumber}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
