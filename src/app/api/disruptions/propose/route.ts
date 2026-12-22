import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadSystemState, saveSystemState } from '@/lib/db/repository';
import {
  generateReplacementProposal,
  identifyAffectedLectures,
} from '@/lib/engine/scheduler';
import { DisruptionRecord, ExtractedDisruption } from '@/lib/types/domain';

const ProposeSchema = z.object({
  rawInput: z.string().min(1),
  extracted: z.object({
    disruptionType: z.enum([
      'leave',
      'room_unavailable',
      'lab_failure',
      'late_arrival',
      'reschedule',
      'other',
    ]),
    unavailableResource: z.string().min(1),
    resourceCategory: z.enum(['faculty', 'room', 'lab', 'lecture']),
    startTime: z.string(),
    endTime: z.string(),
    affectedDate: z.string(),
    affectedPeriods: z.array(z.enum(['10-11', '11-12', '12-1'])).min(1),
    additionalConstraints: z.array(z.string()).default([]),
    needsClarification: z.boolean().default(false),
    clarificationQuestion: z.string().optional(),
    confidence: z.number().default(0.9),
    extractionSource: z.enum(['gemini', 'fallback']).default('fallback'),
  }),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ProposeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Incomplete disruption parameters', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const state = await loadSystemState();
    const extracted: ExtractedDisruption = parsed.data.extracted;
    const affectedLectures = identifyAffectedLectures(state.activeEntries, extracted);

    const disruptionId = `dis-${Date.now()}`;
    const now = new Date().toISOString();

    // Gather previously approved disruptions so we never violate earlier constraints
    const priorDisruptions = state.disruptions
      .filter((d) => d.status === 'approved')
      .map((d) => d.extracted);

    const proposal = generateReplacementProposal({
      disruptionId,
      baseVersionNumber: state.activeVersionNumber,
      baseEntries: state.activeEntries,
      disruption: extracted,
      priorDisruptions,
      faculty: state.faculty,
      rooms: state.rooms,
      subjects: state.subjects,
    });

    const disruptionRecord: DisruptionRecord = {
      id: disruptionId,
      rawInput: parsed.data.rawInput,
      extracted,
      status: proposal.status === 'no_solution' ? 'no_solution' : 'proposed',
      affectedLectures,
      createdAt: now,
      updatedAt: now,
    };

    state.disruptions.unshift(disruptionRecord);
    state.proposals.unshift(proposal);
    state.healthStatus =
      proposal.status === 'no_solution' ? 'red' : 'yellow';

    const savedState = await saveSystemState(state);

    return NextResponse.json({
      ok: true,
      disruption: disruptionRecord,
      proposal,
      state: savedState,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Proposal generation failed' },
      { status: 500 }
    );
  }
}
