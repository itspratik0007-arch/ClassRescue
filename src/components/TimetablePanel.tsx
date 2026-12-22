'use client';

import React, { useMemo, useState } from 'react';
import { Calendar, Edit3, Filter, Info, Layers, X } from 'lucide-react';
import { SLOT_DISPLAY_MAP, TIME_SLOTS } from '@/lib/seed/sample-data';
import { SystemState, TimeSlotId, TimetableEntry } from '@/lib/types/domain';

interface TimetablePanelProps {
  state: SystemState;
  onManualEdit: (payload: {
    entryId: string;
    facultyId: string;
    roomId: string;
    timeSlot: TimeSlotId;
  }) => Promise<{ ok: boolean; error?: string }>;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

export function TimetablePanel({ state, onManualEdit }: TimetablePanelProps) {
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [classFilter, setClassFilter] = useState('ALL');
  const [facultyFilter, setFacultyFilter] = useState('ALL');
  const [roomFilter, setRoomFilter] = useState('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [selectedVersion, setSelectedVersion] = useState<number>(state.activeVersionNumber);

  const [selectedEntry, setSelectedEntry] = useState<TimetableEntry | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [editFacultyId, setEditFacultyId] = useState('');
  const [editRoomId, setEditRoomId] = useState('');
  const [editSlot, setEditSlot] = useState<TimeSlotId>('10-11');
  const [editError, setEditError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Sync version selector when activeVersionNumber advances
  const displayedVersionObj =
    state.versions.find((v) => v.versionNumber === selectedVersion) ??
    state.versions[state.versions.length - 1];

  const entriesSource =
    selectedVersion === state.activeVersionNumber
      ? state.activeEntries
      : displayedVersionObj?.snapshot ?? state.activeEntries;

  const filteredEntries = useMemo(() => {
    return entriesSource.filter((e) => {
      if (classFilter !== 'ALL' && e.className !== classFilter) return false;
      if (facultyFilter !== 'ALL' && e.facultyName !== facultyFilter) return false;
      if (roomFilter !== 'ALL' && e.roomName !== roomFilter) return false;
      if (subjectFilter !== 'ALL' && e.subjectName !== subjectFilter) return false;
      return true;
    });
  }, [entriesSource, classFilter, facultyFilter, roomFilter, subjectFilter]);

  const currentHour = new Date().getHours();

  const openEntryModal = (entry: TimetableEntry) => {
    setSelectedEntry(entry);
    setEditMode(false);
    setEditFacultyId(entry.facultyId);
    setEditRoomId(entry.roomId);
    setEditSlot(entry.timeSlot);
    setEditError(null);
  };

  const handleSaveEdit = async () => {
    if (!selectedEntry) return;
    setSaving(true);
    setEditError(null);
    const res = await onManualEdit({
      entryId: selectedEntry.id,
      facultyId: editFacultyId,
      roomId: editRoomId,
      timeSlot: editSlot,
    });
    setSaving(false);
    if (!res.ok) {
      setEditError(res.error ?? 'Failed to save edit');
      return;
    }
    setSelectedEntry(null);
    setSelectedVersion(state.activeVersionNumber + 1);
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4">
        <div className="flex items-center gap-3">
          <div className="flex rounded-xl border border-slate-700/80 bg-slate-950 p-1">
            <button
              onClick={() => setViewMode('daily')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'daily'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Daily View
            </button>
            <button
              onClick={() => setViewMode('weekly')}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                viewMode === 'weekly'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Weekly View
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Layers className="h-4 w-4 text-violet-400" />
            <span>Version:</span>
            <select
              value={selectedVersion}
              onChange={(e) => setSelectedVersion(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
            >
              {state.versions.map((v) => (
                <option key={v.versionNumber} value={v.versionNumber}>
                  v{v.versionNumber} — {v.label}
                  {v.versionNumber === state.activeVersionNumber ? ' (Active)' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Filter className="h-3.5 w-3.5 text-slate-400" />
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200"
          >
            <option value="ALL">All Classes</option>
            {state.classes.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            value={facultyFilter}
            onChange={(e) => setFacultyFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200"
          >
            <option value="ALL">All Faculty</option>
            {state.faculty.map((f) => (
              <option key={f.id} value={f.name}>
                {f.name}
              </option>
            ))}
          </select>
          <select
            value={roomFilter}
            onChange={(e) => setRoomFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200"
          >
            <option value="ALL">All Rooms</option>
            {state.rooms.map((r) => (
              <option key={r.id} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-slate-200"
          >
            <option value="ALL">All Subjects</option>
            {state.subjects.map((s) => (
              <option key={s.id} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Daily or Weekly Grid */}
      {viewMode === 'daily' ? (
        <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-400" />
              <h3 className="text-base font-semibold text-white">
                Daily Schedule ({state.academicDate})
              </h3>
            </div>
            <span className="text-xs text-slate-400">
              Click any lecture card to inspect details or edit manually
            </span>
          </div>

          <div className="space-y-4">
            {TIME_SLOTS.map((slot) => {
              const slotEntries = filteredEntries.filter((e) => e.timeSlot === slot.id);
              const isCurrent = currentHour >= slot.startHour && currentHour < slot.endHour;
              const isUpcoming = currentHour < slot.startHour;

              return (
                <div
                  key={slot.id}
                  className={`rounded-xl border p-4 ${
                    isCurrent
                      ? 'border-blue-500/40 bg-blue-500/5'
                      : 'border-slate-800 bg-slate-950/50'
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-white">
                        {slot.label}
                      </span>
                      {isCurrent && (
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                          Current Period
                        </span>
                      )}
                      {isUpcoming && (
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-medium uppercase text-slate-400">
                          Upcoming
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-slate-500">
                      {slotEntries.length} session(s)
                    </span>
                  </div>

                  {slotEntries.length === 0 ? (
                    <p className="text-xs text-slate-500">No lectures scheduled in this slot.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                      {slotEntries.map((entry) => (
                        <button
                          key={entry.id}
                          onClick={() => openEntryModal(entry)}
                          className={`group text-left rounded-xl border p-3.5 transition ${
                            entry.isModified
                              ? 'border-blue-500/50 bg-blue-500/10 hover:border-blue-400'
                              : 'border-slate-800 bg-slate-900/80 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-semibold text-blue-300">
                              {entry.className}
                            </span>
                            {entry.isModified && (
                              <span className="rounded-md bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                                Modified
                              </span>
                            )}
                          </div>
                          <div className="mt-2 text-base font-semibold text-white">
                            {entry.subjectName}
                          </div>
                          <div className="mt-1 flex items-center justify-between text-xs text-slate-400">
                            <span>Faculty: {entry.facultyName}</span>
                            <span>
                              {entry.roomType === 'lab' ? entry.roomName : `Room ${entry.roomName}`}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5">
          <h3 className="mb-4 text-base font-semibold text-white">Weekly Timetable Matrix</h3>
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="p-2.5">Slot</th>
                {WEEKDAYS.map((day) => (
                  <th key={day} className="p-2.5">
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {TIME_SLOTS.map((slot) => (
                <tr key={slot.id}>
                  <td className="p-2.5 font-mono font-semibold text-slate-300">
                    {SLOT_DISPLAY_MAP[slot.id]}
                  </td>
                  {WEEKDAYS.map((day) => {
                    const dayEntries = filteredEntries.filter((e) => e.timeSlot === slot.id);
                    return (
                      <td key={day} className="p-2 align-top">
                        <div className="space-y-1.5">
                          {dayEntries.map((entry) => (
                            <button
                              key={`${day}-${entry.id}`}
                              onClick={() => openEntryModal(entry)}
                              className={`block w-full rounded-lg border p-2 text-left transition ${
                                entry.isModified
                                  ? 'border-blue-500/40 bg-blue-500/10'
                                  : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                              }`}
                            >
                              <div className="font-semibold text-white">
                                {entry.className} • {entry.subjectName}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {entry.facultyName} | {entry.roomName}
                              </div>
                            </button>
                          ))}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Lecture Details & Manual Edit Modal */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Info className="h-5 w-5 text-blue-400" />
                <h4 className="text-lg font-semibold text-white">
                  {selectedEntry.className} — {selectedEntry.subjectName}
                </h4>
              </div>
              <button
                onClick={() => setSelectedEntry(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!editMode ? (
              <div className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between border-b border-slate-800 pb-2">
                  <span className="text-slate-400">Time Slot</span>
                  <span className="font-mono text-white">
                    {SLOT_DISPLAY_MAP[selectedEntry.timeSlot]}
                  </span>
                </div>
                <div className="flex justify-between border-b border-slate-800 pb-2">
                  <span className="text-slate-400">Faculty</span>
                  <span className="text-white">{selectedEntry.facultyName}</span>
                </div>
                <div className="flex justify-between border-b border-slate-800 pb-2">
                  <span className="text-slate-400">Room</span>
                  <span className="text-white">{selectedEntry.roomName}</span>
                </div>
                <div className="flex justify-between border-b border-slate-800 pb-2">
                  <span className="text-slate-400">Version</span>
                  <span className="font-mono text-blue-300">v{selectedEntry.versionNumber}</span>
                </div>
                {selectedEntry.modificationNote && (
                  <div className="rounded-xl bg-blue-500/10 p-3 text-xs text-blue-200">
                    {selectedEntry.modificationNote}
                  </div>
                )}
                {selectedVersion === state.activeVersionNumber && (
                  <button
                    onClick={() => setEditMode(true)}
                    className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700"
                  >
                    <Edit3 className="h-4 w-4" />
                    Manual Coordinator Edit
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-sm">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Time Slot</label>
                  <select
                    value={editSlot}
                    onChange={(e) => setEditSlot(e.target.value as TimeSlotId)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {TIME_SLOTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Faculty</label>
                  <select
                    value={editFacultyId}
                    onChange={(e) => setEditFacultyId(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {state.faculty.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Room</label>
                  <select
                    value={editRoomId}
                    onChange={(e) => setEditRoomId(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {state.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.roomType})
                      </option>
                    ))}
                  </select>
                </div>

                {editError && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                    {editError}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  <button
                    onClick={() => setEditMode(false)}
                    className="flex-1 rounded-xl border border-slate-700 py-2 text-slate-300 hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    disabled={saving}
                    className="flex-1 rounded-xl bg-blue-600 py-2 font-medium text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    {saving ? 'Validating...' : 'Validate & Save'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
