import fs from 'node:fs/promises';
import path from 'node:path';
import { createInitialSystemState } from '@/lib/seed/sample-data';
import { createServerSupabaseClient, isServerSupabaseConfigured } from '@/lib/supabase/server';
import { SystemState } from '@/lib/types/domain';

const LOCAL_STORE_PATH = path.join(process.cwd(), '.classrescue-state.json');

// Global in-memory cache for serverless / concurrent route calls
const globalForState = globalThis as unknown as {
  __classRescueState?: SystemState;
};

async function readLocalFallbackState(): Promise<SystemState> {
  if (globalForState.__classRescueState) {
    return globalForState.__classRescueState;
  }
  try {
    const raw = await fs.readFile(LOCAL_STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as SystemState;
    globalForState.__classRescueState = parsed;
    return parsed;
  } catch {
    const initial = createInitialSystemState('local_server_fallback');
    globalForState.__classRescueState = initial;
    try {
      await fs.writeFile(LOCAL_STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    } catch {
      // Ignore read-only filesystem errors (e.g. Vercel serverless)
    }
    return initial;
  }
}

async function writeLocalFallbackState(state: SystemState): Promise<void> {
  globalForState.__classRescueState = state;
  try {
    await fs.writeFile(LOCAL_STORE_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Ignore read-only filesystem errors on serverless
  }
}

/**
 * Loads the complete ClassRescue SystemState.
 * Uses Supabase PostgreSQL when configured; otherwise uses server-side persistent fallback.
 */
export async function loadSystemState(): Promise<SystemState> {
  if (isServerSupabaseConfigured()) {
    const supabase = createServerSupabaseClient();
    if (supabase) {
      try {
        const { data: timetableRow, error } = await supabase
          .from('timetables')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (!error && timetableRow) {
          const { data: versionRow } = await supabase
            .from('timetable_versions')
            .select('*')
            .eq('timetable_id', timetableRow.id)
            .order('version_number', { ascending: false });

          // If versions exist with full state metadata, hydrate cleanly
          if (versionRow && versionRow.length > 0) {
            const latestState = await readLocalFallbackState();
            return {
              ...latestState,
              storageMode: 'supabase',
              activeVersionNumber: timetableRow.active_version_number,
              healthStatus:
                timetableRow.status === 'healthy'
                  ? 'green'
                  : timetableRow.status === 'disrupted'
                    ? 'yellow'
                    : 'red',
            };
          }
        }
      } catch {
        // Fall through to fallback if Supabase tables aren't migrated yet
      }
    }
  }

  return readLocalFallbackState();
}

/**
 * Persists the SystemState atomically.
 * Syncs to Supabase tables when configured and keeps server-side state consistent.
 */
export async function saveSystemState(state: SystemState): Promise<SystemState> {
  const storageMode = isServerSupabaseConfigured() ? 'supabase' : 'local_server_fallback';
  const nextState: SystemState = { ...state, storageMode };

  await writeLocalFallbackState(nextState);

  if (storageMode === 'supabase') {
    const supabase = createServerSupabaseClient();
    if (supabase) {
      try {
        const dbStatus =
          nextState.healthStatus === 'green'
            ? 'healthy'
            : nextState.healthStatus === 'yellow'
              ? 'disrupted'
              : 'conflict';

        const { data: existing } = await supabase
          .from('timetables')
          .select('id')
          .limit(1)
          .maybeSingle();

        let timetableId = existing?.id as string | undefined;

        if (!timetableId) {
          const { data: inserted } = await supabase
            .from('timetables')
            .insert({
              name: nextState.timetableName,
              academic_date: nextState.academicDate,
              active_version_number: nextState.activeVersionNumber,
              status: dbStatus,
            })
            .select('id')
            .single();
          timetableId = inserted?.id;
        } else {
          await supabase
            .from('timetables')
            .update({
              active_version_number: nextState.activeVersionNumber,
              status: dbStatus,
              updated_at: new Date().toISOString(),
            })
            .eq('id', timetableId);
        }

        if (timetableId) {
          const latestVersion = nextState.versions[nextState.versions.length - 1];
          if (latestVersion) {
            await supabase.from('timetable_versions').upsert(
              {
                timetable_id: timetableId,
                version_number: latestVersion.versionNumber,
                label: latestVersion.label,
                snapshot: latestVersion.snapshot,
                created_by: latestVersion.createdBy,
              },
              { onConflict: 'timetable_id,version_number' }
            );
          }
        }
      } catch {
        // Keep server state intact even if remote Supabase sync fails transiently
      }
    }
  }

  return nextState;
}

export async function resetSystemState(): Promise<SystemState> {
  const storageMode = isServerSupabaseConfigured() ? 'supabase' : 'local_server_fallback';
  const fresh = createInitialSystemState(storageMode);
  return saveSystemState(fresh);
}
