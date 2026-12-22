'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Edit2,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { SLOT_DISPLAY_MAP, TIME_SLOTS } from '@/lib/seed/sample-data';
import {
  ExtractedDisruption,
  ProposedSchedule,
  StudentNotification,
  SystemState,
  TimeSlotId,
  TimetableEntry,
} from '@/lib/types/domain';

interface AiRescuePanelProps {
  state: SystemState;
  initialPrompt?: string;
  onStateUpdated: (nextState: SystemState) => void;
}

export function AiRescuePanel({
  state,
  initialPrompt,
  onStateUpdated,
}: AiRescuePanelProps) {
  const [rawInput, setRawInput] = useState(initialPrompt ?? '');
  const [extracting, setExtracting] = useState(false);
  const [proposing, setProposing] = useState(false);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [extracted, setExtracted] = useState<ExtractedDisruption | null>(null);
  const [affectedPreview, setAffectedPreview] = useState<TimetableEntry[]>([]);
  const [clarificationReply, setClarificationReply] = useState('');

  // Active proposal (either just created or latest pending/no_solution from state)
  const latestPending = state.proposals.find(
    (p) => p.status === 'pending' || p.status === 'no_solution'
  );
  const [activeProposal, setActiveProposal] = useState<ProposedSchedule | null>(
    latestPending ?? null
  );
  const [recentNotices, setRecentNotices] = useState<StudentNotification[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showModifyInput, setShowModifyInput] = useState(false);
  const [modifyInstruction, setModifyInstruction] = useState('');

  useEffect(() => {
    if (initialPrompt) {
      setRawInput(initialPrompt);
      void handleExtract(initialPrompt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  useEffect(() => {
    if (!activeProposal && latestPending) {
      setActiveProposal(latestPending);
    }
  }, [latestPending, activeProposal]);

  const handleExtract = async (inputOverride?: string) => {
    const text = (inputOverride ?? rawInput).trim();
    if (!text) return;

    setError(null);
    setRecentNotices([]);
    setExtracting(true);
    try {
      const res = await fetch('/api/disruptions/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawInput: text }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Failed to analyze disruption');
        return;
      }
      setExtracted(data.extracted);
      setAffectedPreview(data.affectedLectures ?? []);
      setActiveProposal(null);
    } catch {
      setError('Network error while analyzing disruption.');
    } finally {
      setExtracting(false);
    }
  };

  const handleClarificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clarificationReply.trim()) return;
    const combined = `${rawInput.trim()} ${clarificationReply.trim()}`;
    setRawInput(combined);
    setClarificationReply('');
    await handleExtract(combined);
  };

  const togglePeriod = (slot: TimeSlotId) => {
    if (!extracted) return;
    const exists = extracted.affectedPeriods.includes(slot);
    const nextPeriods = exists
      ? extracted.affectedPeriods.filter((p) => p !== slot)
      : [...extracted.affectedPeriods, slot];
    setExtracted({
      ...extracted,
      affectedPeriods: nextPeriods,
      needsClarification: nextPeriods.length === 0 || !extracted.unavailableResource,
    });
  };

  const handleGenerateProposal = async () => {
    if (!extracted) return;
    setError(null);
    setProposing(true);
    try {
      const res = await fetch('/api/disruptions/propose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawInput, extracted }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? 'Failed to generate proposal');
        return;
      }
      setActiveProposal(data.proposal);
      onStateUpdated(data.state);
    } catch {
      setError('Network error while generating replacement proposal.');
    } finally {
      setProposing(false);
    }
  };

  const handleProposalAction = async (
    action: 'approve' | 'reject' | 'modify'
  ) => {
    if (!activeProposal) return;
    if (action === 'modify' && !modifyInstruction.trim()) return;

    setError(null);
    setActing(true);
    try {
      const res = await fetch(`/api/proposals/${activeProposal.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          action === 'modify'
            ? { action: 'modify', instruction: modifyInstruction.trim() }
            : { action }
        ),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error ?? `Failed to ${action} proposal`);
        return;
      }

      onStateUpdated(data.state);

      if (action === 'approve') {
        setActiveProposal(data.proposal);
        setRecentNotices(data.notifications ?? []);
        setExtracted(null);
      } else if (action === 'reject') {
        setActiveProposal(null);
        setExtracted(null);
      } else if (action === 'modify') {
        setActiveProposal(data.proposal);
        setShowModifyInput(false);
        setModifyInstruction('');
      }
    } catch {
      setError('Network error while processing coordinator action.');
    } finally {
      setActing(false);
    }
  };

  const copyNotice = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Step 1: Natural Language Input */}
      <div className="rounded-2xl border border-blue-500/25 bg-gradient-to-br from-slate-900/90 to-slate-950 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-blue-400">
            <Sparkles className="h-4 w-4" />
            AI Disruption Understanding (Active Base: v{state.activeVersionNumber})
          </div>
          <span className="text-xs text-slate-400">
            Natural language → Structured constraints → Deterministic verification
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleExtract();
          }}
          className="mt-3 flex flex-col gap-3 sm:flex-row"
        >
          <input
            type="text"
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder='Describe disruption (e.g. "Patil sir is on leave after 11." or "Lab 2 PCs are down today.")'
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={extracting || !rawInput.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
          >
            {extracting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Interpreting...
              </>
            ) : (
              <>
                Interpret Disruption
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </form>

        {/* Demo Scenario Quick Triggers */}
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Demo Scenarios:</span>
          {[
            { label: 'Demo 1: Patil leave after 11', text: 'Patil sir is on leave after 11.' },
            { label: 'Demo 2: Lab 2 PCs down', text: 'Lab 2 PCs are down today.' },
            { label: 'Ambiguity: Missing time', text: 'Patil sir is unavailable.' },
            { label: 'Demo 4: No valid solution', text: 'Joshi sir is on leave today.' },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setRawInput(preset.text);
                void handleExtract(preset.text);
              }}
              className="rounded-lg border border-slate-700/80 bg-slate-800/60 px-2.5 py-1 text-slate-300 transition hover:border-blue-500/60 hover:text-blue-300"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Step 2: Interpreted Disruption Card & Clarification */}
      {extracted && (
        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-white">
              Interpreted Disruption Parameters
            </h3>
            <span className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
              Source: {extracted.extractionSource === 'gemini' ? 'Google Gemini AI' : 'Deterministic Parser'}
            </span>
          </div>

          {extracted.needsClarification ? (
            <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
              <p className="text-sm font-medium text-amber-200">
                Clarification Required: {extracted.clarificationQuestion}
              </p>
              <form onSubmit={handleClarificationSubmit} className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={clarificationReply}
                  onChange={(e) => setClarificationReply(e.target.value)}
                  placeholder='e.g. "after 11" or "from 10 to 12"'
                  className="flex-1 rounded-xl border border-amber-500/30 bg-slate-950 px-3.5 py-2 text-sm text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400"
                >
                  Clarify & Re-analyze
                </button>
              </form>
            </div>
          ) : (
            <>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="text-xs text-slate-400">Unavailable Resource</div>
                  <input
                    type="text"
                    value={extracted.unavailableResource}
                    onChange={(e) =>
                      setExtracted({ ...extracted, unavailableResource: e.target.value })
                    }
                    className="mt-1 w-full bg-transparent font-semibold text-white focus:outline-none"
                  />
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="text-xs text-slate-400">Category & Type</div>
                  <div className="mt-1 font-semibold capitalize text-blue-300">
                    {extracted.resourceCategory} • {extracted.disruptionType.replace('_', ' ')}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="text-xs text-slate-400">Time Window</div>
                  <div className="mt-1 font-semibold text-white">
                    {extracted.startTime} – {extracted.endTime}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="text-xs text-slate-400">Affected Periods (Click to toggle)</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {TIME_SLOTS.map((slot) => {
                      const active = extracted.affectedPeriods.includes(slot.id);
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => togglePeriod(slot.id)}
                          className={`rounded-md px-2 py-0.5 font-mono text-xs transition ${
                            active
                              ? 'bg-blue-600 text-white'
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {SLOT_DISPLAY_MAP[slot.id]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Affected Lectures Preview */}
              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Identified Affected Lectures ({affectedPreview.length})
                  </span>
                </div>
                {affectedPreview.length === 0 ? (
                  <p className="mt-2 text-sm text-slate-400">
                    No active lectures in v{state.activeVersionNumber} are impacted by this
                    disruption.
                  </p>
                ) : (
                  <div className="mt-2.5 flex flex-wrap gap-2.5">
                    {affectedPreview.map((lec) => (
                      <div
                        key={lec.id}
                        className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100"
                      >
                        <span className="font-semibold">{lec.className}</span> • {lec.subjectName} •{' '}
                        <span className="font-mono">{SLOT_DISPLAY_MAP[lec.timeSlot]}</span> •{' '}
                        {lec.facultyName} • {lec.roomName}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-4 flex justify-end">
                <button
                  onClick={handleGenerateProposal}
                  disabled={proposing || affectedPreview.length === 0}
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
                >
                  {proposing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Running Replacement & Clash Engine...
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      Generate Conflict-Free Proposal
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Step 3: Side-by-Side Original vs Proposed Updated Timetable */}
      {activeProposal && (
        <div className="space-y-5 rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-lg font-semibold text-white">
                Timetable Recovery Comparison (Base v{activeProposal.baseVersionNumber})
              </h3>
              <p className="text-xs text-slate-400">
                Original timetable is preserved until explicit coordinator approval.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="flex items-center gap-1.5 rounded-md bg-amber-500/15 px-2.5 py-1 text-amber-300">
                <span className="h-2 w-2 rounded-full bg-amber-400" /> Affected / Original
              </span>
              <span className="flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2.5 py-1 text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> Proposed Recovery
              </span>
              <span className="flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1 text-slate-300">
                <span className="h-2 w-2 rounded-full bg-slate-500" /> Unchanged
              </span>
            </div>
          </div>

          {/* No Valid Solution Banner */}
          {activeProposal.status === 'no_solution' && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                <XCircle className="h-5 w-5" />
                No Valid Conflict-Free Replacement Found
              </div>
              <div className="mt-2 space-y-2 text-sm text-rose-200">
                {activeProposal.unresolvedLectures.map((u) => (
                  <div key={u.entry.id}>
                    <p>{u.reason}</p>
                    <p className="text-xs text-rose-300/80">
                      Missing: {u.missingResources.join(', ')}. Existing timetable has been preserved.
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Side-by-Side Comparison Grid */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* LEFT: ORIGINAL TIMETABLE */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">
                Original Timetable (v{activeProposal.baseVersionNumber})
              </div>
              <div className="space-y-2.5">
                {activeProposal.originalSnapshot.map((entry) => {
                  const isChanged = activeProposal.changes.some(
                    (c) => c.entryId === entry.id
                  );
                  const isUnresolved = activeProposal.unresolvedLectures.some(
                    (u) => u.entry.id === entry.id
                  );
                  return (
                    <div
                      key={entry.id}
                      className={`rounded-xl border p-3 text-sm ${
                        isUnresolved
                          ? 'border-rose-500/50 bg-rose-500/10'
                          : isChanged
                            ? 'border-amber-500/40 bg-amber-500/10'
                            : 'border-slate-800 bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span className="text-white">
                          {entry.className} | {entry.subjectName}
                        </span>
                        <span className="font-mono text-xs text-slate-300">
                          {SLOT_DISPLAY_MAP[entry.timeSlot]}
                        </span>
                      </div>
                      <div className="mt-1 flex justify-between text-xs text-slate-400">
                        <span>Faculty: {entry.facultyName}</span>
                        <span>Room: {entry.roomName}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* RIGHT: PROPOSED UPDATED TIMETABLE */}
            <div className="rounded-xl border border-blue-500/30 bg-slate-950/70 p-4">
              <div className="mb-3 text-xs font-bold uppercase tracking-wider text-blue-400">
                Proposed Updated Timetable
              </div>
              <div className="space-y-2.5">
                {activeProposal.proposedSnapshot.map((entry) => {
                  const change = activeProposal.changes.find(
                    (c) => c.entryId === entry.id
                  );
                  return (
                    <div
                      key={entry.id}
                      className={`rounded-xl border p-3 text-sm ${
                        change
                          ? 'border-emerald-500/50 bg-emerald-500/10'
                          : 'border-slate-800 bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between font-medium">
                        <span className="text-white">
                          {entry.className} | {entry.subjectName}
                        </span>
                        <span
                          className={`font-mono text-xs ${
                            change?.changeTypes.includes('time_slot')
                              ? 'rounded bg-emerald-500/20 px-1.5 py-0.5 font-bold text-emerald-300'
                              : 'text-slate-300'
                          }`}
                        >
                          {SLOT_DISPLAY_MAP[entry.timeSlot]}
                        </span>
                      </div>
                      <div className="mt-1 flex justify-between text-xs">
                        <span
                          className={
                            change?.changeTypes.includes('faculty')
                              ? 'font-semibold text-emerald-300'
                              : 'text-slate-400'
                          }
                        >
                          Faculty: {entry.facultyName}
                        </span>
                        <span
                          className={
                            change?.changeTypes.includes('room')
                              ? 'font-semibold text-emerald-300'
                              : 'text-slate-400'
                          }
                        >
                          Room: {entry.roomName}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Change Explanations */}
          {activeProposal.changes.length > 0 && (
            <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Change Summary & Deterministic Reasoning
              </div>
              {activeProposal.changes.map((c) => (
                <div key={c.entryId} className="text-sm">
                  <p className="font-semibold text-emerald-300">
                    {c.className} ({c.subjectName}): {c.summary}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-300">{c.reason}</p>
                  {c.alternatives.length > 0 && (
                    <p className="mt-1 text-xs text-slate-400">
                      Other valid alternatives: {c.alternatives.join(' • ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Independent Clash Detection Validation Report */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck
                  className={`h-4 w-4 ${
                    activeProposal.validationReport.isValid
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                />
                Independent Clash Detection Report
              </div>
              <div className="flex gap-3 text-xs font-mono">
                <span className="text-slate-300">
                  Total: {activeProposal.validationReport.totalChecks}
                </span>
                <span className="text-emerald-400">
                  Passed: {activeProposal.validationReport.passedChecks}
                </span>
                <span
                  className={
                    activeProposal.validationReport.failedChecks > 0
                      ? 'text-rose-400'
                      : 'text-slate-400'
                  }
                >
                  Failed: {activeProposal.validationReport.failedChecks}
                </span>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {activeProposal.validationReport.checks.map((chk) => (
                <div
                  key={chk.id}
                  className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                    chk.passed
                      ? 'border-emerald-500/20 bg-emerald-500/5 text-emerald-200'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                  }`}
                >
                  {chk.passed ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                  )}
                  <div>
                    <div className="font-semibold">{chk.name}</div>
                    <div className="text-[11px] opacity-80">{chk.message}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Coordinator Action Buttons */}
          {activeProposal.status === 'pending' && (
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => void handleProposalAction('approve')}
                  disabled={acting || !activeProposal.validationReport.isValid}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/30 transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  APPROVE CHANGES
                </button>
                <button
                  onClick={() => setShowModifyInput((v) => !v)}
                  disabled={acting}
                  className="inline-flex items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-500/10 px-5 py-3 text-sm font-semibold text-blue-300 transition hover:bg-blue-500/20"
                >
                  <Edit2 className="h-4 w-4" />
                  REQUEST MODIFICATION
                </button>
                <button
                  onClick={() => void handleProposalAction('reject')}
                  disabled={acting}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-5 py-3 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/20"
                >
                  <XCircle className="h-4 w-4" />
                  REJECT PROPOSAL
                </button>
              </div>

              {showModifyInput && (
                <div className="flex flex-col gap-2 rounded-xl border border-blue-500/30 bg-slate-950 p-3 sm:flex-row">
                  <input
                    type="text"
                    value={modifyInstruction}
                    onChange={(e) => setModifyInstruction(e.target.value)}
                    placeholder='e.g. "Try another faculty member." or "Move to 12-1"'
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                  />
                  <button
                    onClick={() => void handleProposalAction('modify')}
                    disabled={acting || !modifyInstruction.trim()}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                  >
                    Re-generate Proposal
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Step 4: Generated Student Notifications */}
      {recentNotices.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <div className="flex items-center gap-2 text-base font-semibold text-emerald-300">
            <MessageSquare className="h-5 w-5" />
            Timetable Updated! Student Notices Generated
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {recentNotices.map((n) => (
              <div
                key={n.id}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-4 text-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-blue-300">
                    {n.className} (v{n.timetableVersionNumber})
                  </span>
                  <button
                    onClick={() => void copyNotice(n.id, n.message)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
                  >
                    {copiedId === n.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Notice
                      </>
                    )}
                  </button>
                </div>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-xs text-slate-200">
                  {n.message}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
