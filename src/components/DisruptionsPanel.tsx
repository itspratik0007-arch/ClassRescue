'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { SLOT_DISPLAY_MAP } from '@/lib/seed/sample-data';
import { SystemState } from '@/lib/types/domain';

export function DisruptionsPanel({ state }: { state: SystemState }) {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
        <h3 className="text-base font-semibold text-white">Disruption Log</h3>
        <p className="text-xs text-slate-400">
          Every reported disruption, extracted parameters, affected lectures, and resolution status.
        </p>

        {state.disruptions.length === 0 ? (
          <p className="mt-6 text-sm text-slate-400">
            No disruptions logged yet. Go to AI Rescue to report a disruption.
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {state.disruptions.map((d) => {
              const badge =
                d.status === 'approved'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : d.status === 'rejected' || d.status === 'no_solution'
                    ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30';

              const Icon =
                d.status === 'approved'
                  ? CheckCircle2
                  : d.status === 'no_solution' || d.status === 'rejected'
                    ? XCircle
                    : AlertTriangle;

              return (
                <div
                  key={d.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-medium text-white">&ldquo;{d.rawInput}&rdquo;</div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${badge}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {d.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-400">
                    <span>Resource: {d.extracted.unavailableResource}</span>
                    <span>
                      Periods:{' '}
                      {d.extracted.affectedPeriods.map((p) => SLOT_DISPLAY_MAP[p]).join(', ')}
                    </span>
                    <span>Affected lectures: {d.affectedLectures.length}</span>
                    <span className="ml-auto flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {new Date(d.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
