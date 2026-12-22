import fs from 'node:fs/promises';
import path from 'node:path';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Circle, Clock, AlertOctagon } from 'lucide-react';

export const dynamic = 'force-dynamic';

interface TaskItem {
  id: string;
  name: string;
  status: 'COMPLETED' | 'IN_PROGRESS' | 'NOT_STARTED' | 'BLOCKED' | 'NEEDS_REVIEW';
}

interface ProjectStateJson {
  project: string;
  subtitle: string;
  phase: string;
  overallCompletion: number;
  currentTask: string;
  lastCheckpoint: string;
  lastUpdated: string;
  nextRecommendedTask: string;
  blockers: string[];
  tasks: TaskItem[];
}

export default async function DevProgressPage() {
  let state: ProjectStateJson | null = null;
  try {
    const raw = await fs.readFile(path.join(process.cwd(), 'project_state.json'), 'utf-8');
    state = JSON.parse(raw) as ProjectStateJson;
  } catch {
    state = null;
  }

  if (!state) {
    return (
      <div className="min-h-screen bg-[#070b14] p-8 text-slate-200">
        Unable to load project_state.json.
      </div>
    );
  }

  const completed = state.tasks.filter((t) => t.status === 'COMPLETED');
  const pending = state.tasks.filter(
    (t) => t.status === 'NOT_STARTED' || t.status === 'IN_PROGRESS' || t.status === 'NEEDS_REVIEW'
  );
  const blocked = state.tasks.filter((t) => t.status === 'BLOCKED');

  return (
    <div className="min-h-screen bg-[#070b14] p-6 text-slate-100 sm:p-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs text-blue-400 hover:text-blue-300"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Coordinator Dashboard
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-white">
              {state.project} — Live Development Progress
            </h1>
            <p className="text-xs text-slate-400">{state.subtitle}</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold text-blue-400">{state.overallCompletion}%</div>
            <div className="text-xs text-slate-400">Overall Completion</div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-xs text-slate-400">Current Phase / Task</div>
            <div className="mt-1 font-semibold text-white">{state.currentTask}</div>
            <div className="mt-1 text-xs text-blue-400">{state.phase}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-xs text-slate-400">Completed Tasks</div>
            <div className="mt-1 text-2xl font-bold text-emerald-400">
              {completed.length} / {state.tasks.length}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-xs text-slate-400">Pending / Active</div>
            <div className="mt-1 text-2xl font-bold text-amber-400">{pending.length}</div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="text-xs text-slate-400">Blocked</div>
            <div className="mt-1 text-2xl font-bold text-rose-400">{blocked.length}</div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 text-sm">
          <div>
            <span className="text-slate-400">Last Checkpoint:</span>{' '}
            <span className="text-white">{state.lastCheckpoint}</span>
          </div>
          <div className="mt-1">
            <span className="text-slate-400">Last Updated:</span>{' '}
            <span className="font-mono text-xs text-slate-300">{state.lastUpdated}</span>
          </div>
          <div className="mt-1">
            <span className="text-slate-400">Next Recommended Task:</span>{' '}
            <span className="text-blue-300">{state.nextRecommendedTask}</span>
          </div>
        </div>

        {state.blockers.length > 0 && (
          <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
            <div className="text-xs font-semibold uppercase text-amber-300">
              External / Configuration Notes
            </div>
            <ul className="mt-2 list-disc pl-5 text-xs text-amber-200">
              {state.blockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
          <h2 className="mb-3 text-base font-semibold text-white">All Tracked Tasks</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {state.tasks.map((task) => {
              const Icon =
                task.status === 'COMPLETED'
                  ? CheckCircle2
                  : task.status === 'IN_PROGRESS'
                    ? Clock
                    : task.status === 'BLOCKED'
                      ? AlertOctagon
                      : Circle;
              const color =
                task.status === 'COMPLETED'
                  ? 'text-emerald-400'
                  : task.status === 'IN_PROGRESS'
                    ? 'text-blue-400'
                    : task.status === 'BLOCKED'
                      ? 'text-rose-400'
                      : 'text-slate-500';
              return (
                <div
                  key={task.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3.5 py-2.5 text-xs"
                >
                  <span className="flex items-center gap-2 text-slate-200">
                    <Icon className={`h-4 w-4 ${color}`} />
                    {task.name}
                  </span>
                  <span className={`font-mono ${color}`}>{task.status}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
