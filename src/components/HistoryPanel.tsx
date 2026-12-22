'use client';

import React, { useState } from 'react';
import { Check, Copy, History, MessageSquare } from 'lucide-react';
import { SLOT_DISPLAY_MAP } from '@/lib/seed/sample-data';
import { SystemState } from '@/lib/types/domain';

export function HistoryPanel({ state }: { state: SystemState }) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyNotice = async (id: string, msg: string) => {
    await navigator.clipboard.writeText(msg);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Timetable Version History */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <History className="h-5 w-5 text-blue-400" />
          Timetable Version Snapshots ({state.versions.length})
        </div>
        <div className="mt-4 space-y-4">
          {[...state.versions].reverse().map((v) => (
            <div
              key={v.versionNumber}
              className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-blue-500/20 px-2 py-0.5 font-mono text-xs font-bold text-blue-300">
                    v{v.versionNumber}
                  </span>
                  <span className="font-semibold text-white">{v.label}</span>
                  {v.versionNumber === state.activeVersionNumber && (
                    <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                      Active
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500">
                  {new Date(v.createdAt).toLocaleString()}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {v.snapshot.map((entry) => (
                  <div
                    key={entry.id}
                    className={`rounded-lg border p-2.5 text-xs ${
                      entry.isModified
                        ? 'border-blue-500/40 bg-blue-500/10'
                        : 'border-slate-800 bg-slate-900/60'
                    }`}
                  >
                    <div className="font-semibold text-white">
                      {entry.className} • {entry.subjectName}
                    </div>
                    <div className="text-slate-400">
                      {SLOT_DISPLAY_MAP[entry.timeSlot]} | {entry.facultyName} | {entry.roomName}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Student Notifications Archive */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <MessageSquare className="h-5 w-5 text-emerald-400" />
          Generated Student Notifications ({state.notifications.length})
        </div>
        {state.notifications.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">No student notices generated yet.</p>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {state.notifications.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-blue-300">
                    {n.className} • Timetable v{n.timetableVersionNumber}
                  </span>
                  <button
                    onClick={() => void copyNotice(n.id, n.message)}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-slate-200 hover:bg-slate-700"
                  >
                    {copiedId === n.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-slate-200">
                  {n.message}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
