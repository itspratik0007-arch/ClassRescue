'use client';

import React from 'react';
import { Building2, Cpu, Users } from 'lucide-react';
import { SLOT_DISPLAY_MAP } from '@/lib/seed/sample-data';
import { SystemState } from '@/lib/types/domain';

export function ResourcesPanel({ state }: { state: SystemState }) {
  const subjectNameById = new Map(state.subjects.map((s) => [s.id, s.name]));

  return (
    <div className="space-y-6">
      {/* Faculty Matrix */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <Users className="h-5 w-5 text-violet-400" />
          Faculty Availability & Subject Eligibility
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Replacement engine only assigns faculty who are explicitly free and verified eligible.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <th className="pb-2.5 pr-4">Faculty</th>
                <th className="pb-2.5 pr-4">Department</th>
                <th className="pb-2.5 pr-4">Configured Free Periods</th>
                <th className="pb-2.5">Eligible Subjects</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {state.faculty.map((f) => (
                <tr key={f.id}>
                  <td className="py-3 pr-4 font-semibold text-white">
                    {f.name}{' '}
                    <span className="ml-1 font-mono text-xs text-slate-500">({f.shortCode})</span>
                  </td>
                  <td className="py-3 pr-4 text-slate-300">{f.department}</td>
                  <td className="py-3 pr-4">
                    {f.freeSlots.length === 0 ? (
                      <span className="text-xs text-slate-500">None (Fully booked)</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {f.freeSlots.map((s) => (
                          <span
                            key={s}
                            className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-xs text-emerald-300"
                          >
                            {SLOT_DISPLAY_MAP[s]}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {f.eligibleSubjectIds.map((sid) => (
                        <span
                          key={sid}
                          className="rounded-md bg-blue-500/15 px-2 py-0.5 text-xs text-blue-300"
                        >
                          {subjectNameById.get(sid) ?? sid}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Rooms & Laboratories */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
        <div className="flex items-center gap-2 text-base font-semibold text-white">
          <Building2 className="h-5 w-5 text-cyan-400" />
          Classrooms & Laboratories
        </div>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {state.rooms.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  {r.roomType === 'lab' ? r.name : `Room ${r.name}`}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                    r.roomType === 'lab'
                      ? 'bg-indigo-500/20 text-indigo-300'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {r.roomType === 'lab' && <Cpu className="h-3 w-3" />}
                  {r.roomType}
                </span>
              </div>
              <div className="mt-2 text-xs text-slate-400">Capacity: {r.capacity} students</div>
              <div className="mt-2 text-xs">
                <span className="text-slate-400">Free Periods: </span>
                {r.freeSlots.length === 0 ? (
                  <span className="text-slate-500">None</span>
                ) : (
                  <span className="font-mono text-emerald-300">
                    {r.freeSlots.map((s) => SLOT_DISPLAY_MAP[s]).join(', ')}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
