import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseModificationInstruction } from '@/lib/ai/gemini';
import { loadSystemState, saveSystemState } from '@/lib/db/repository';
import { generateStudentNotices } from '@/lib/engine/notifications';
import { generateReplacementProposal } from '@/lib/engine/scheduler';
import { validateTimetable } from '@/lib/engine/validator';

const ActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('approve'),
    note: z.string().optional(),
  }),
  z.object({
    action: z.literal('reject'),
    note: z.string().optional(),
  }),
  z.object({
    action: z.literal('modify'),
    instruction: z.string().min(2),
  }),
]);

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: proposalId } = await context.params;
    const body = await req.json();
    const parsed = ActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Invalid action payload' },
        { status: 400 }
      );
    }

    const state = await loadSystemState();
    const proposalIdx = state.proposals.findIndex((p) => p.id === proposalId);
    if (proposalIdx === -1) {
      return NextResponse.json({ ok: false, error: 'Proposal not found' }, { status: 404 });
    }

    const proposal = state.proposals[proposalIdx];
    const disruptionIdx = state.disruptions.findIndex(
      (d) => d.id === proposal.disruptionId
    );
    if (disruptionIdx === -1) {
      return NextResponse.json({ ok: false, error: 'Disruption not found' }, { status: 404 });
    }
    const disruption = state.disruptions[disruptionIdx];

    // Prevent duplicate approvals or stale proposals
    if (proposal.status !== 'pending') {
      return NextResponse.json(
        { ok: false, error: `Proposal is already ${proposal.status}.` },
        { status: 409 }
      );
    }

    if (proposal.baseVersionNumber !== state.activeVersionNumber) {
      return NextResponse.json(
        {
          ok: false,
          error: `Stale proposal: built on v${proposal.baseVersionNumber}, but active timetable is v${state.activeVersionNumber}. Please re-run the disruption.`,
        },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();

    if (parsed.data.action === 'reject') {
      proposal.status = 'rejected';
      disruption.status = 'rejected';
      disruption.updatedAt = now;
      state.approvals.unshift({
        id: `apr-${Date.now()}`,
        disruptionId: disruption.id,
        proposalId: proposal.id,
        decision: 'rejected',
        coordinatorNote: parsed.data.note ?? 'Rejected by coordinator',
        decidedBy: 'Coordinator',
        createdAt: now,
      });

      const hasPending = state.proposals.some((p) => p.status === 'pending');
      state.healthStatus = hasPending ? 'yellow' : 'green';

      const savedState = await saveSystemState(state);
      return NextResponse.json({ ok: true, state: savedState, proposal });
    }

    if (parsed.data.action === 'modify') {
      const currentFac = proposal.changes.map((c) => c.proposed.facultyName);
      const currentRooms = proposal.changes.map((c) => c.proposed.roomName);
      const constraint = await parseModificationInstruction(
        parsed.data.instruction,
        currentFac,
        currentRooms
      );

      const priorDisruptions = state.disruptions
        .filter((d) => d.status === 'approved')
        .map((d) => d.extracted);

      const nextProposal = generateReplacementProposal({
        disruptionId: disruption.id,
        baseVersionNumber: state.activeVersionNumber,
        baseEntries: state.activeEntries,
        disruption: disruption.extracted,
        priorDisruptions,
        faculty: state.faculty,
        rooms: state.rooms,
        subjects: state.subjects,
        modificationConstraint: constraint,
      });

      proposal.status = 'superseded';
      state.proposals.unshift(nextProposal);
      state.approvals.unshift({
        id: `apr-${Date.now()}`,
        disruptionId: disruption.id,
        proposalId: proposal.id,
        decision: 'modified',
        coordinatorNote: parsed.data.instruction,
        decidedBy: 'Coordinator',
        createdAt: now,
      });

      state.healthStatus =
        nextProposal.status === 'no_solution' ? 'red' : 'yellow';

      const savedState = await saveSystemState(state);
      return NextResponse.json({
        ok: true,
        state: savedState,
        proposal: nextProposal,
      });
    }

    // APPROVE: Re-validate immediately before committing!
    const allDisruptions = [
      ...state.disruptions
        .filter((d) => d.status === 'approved')
        .map((d) => d.extracted),
      disruption.extracted,
    ];

    const revalidation = validateTimetable({
      entries: proposal.proposedSnapshot,
      faculty: state.faculty,
      rooms: state.rooms,
      subjects: state.subjects,
      activeDisruptions: allDisruptions,
    });

    if (!revalidation.isValid) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Pre-commit validation failed; cannot approve conflicting schedule.',
          validationReport: revalidation,
        },
        { status: 409 }
      );
    }

    const nextVersionNumber = state.activeVersionNumber + 1;
    const committedEntries = proposal.proposedSnapshot.map((e) => ({
      ...e,
      versionNumber: nextVersionNumber,
    }));

    proposal.status = 'approved';
    proposal.validationReport = revalidation;
    disruption.status = 'approved';
    disruption.updatedAt = now;

    state.activeEntries = committedEntries;
    state.activeVersionNumber = nextVersionNumber;
    state.versions.push({
      versionNumber: nextVersionNumber,
      label: `Approved Recovery (v${nextVersionNumber}) — ${disruption.extracted.unavailableResource}`,
      snapshot: committedEntries.map((e) => ({ ...e })),
      disruptionId: disruption.id,
      createdBy: 'Coordinator',
      createdAt: now,
    });

    state.approvals.unshift({
      id: `apr-${Date.now()}`,
      disruptionId: disruption.id,
      proposalId: proposal.id,
      decision: 'approved',
      coordinatorNote: parsed.data.note ?? 'Approved and committed',
      resultingVersionNumber: nextVersionNumber,
      decidedBy: 'Coordinator',
      createdAt: now,
    });

    const newNotices = generateStudentNotices(
      disruption.id,
      nextVersionNumber,
      proposal.changes
    );
    state.notifications.unshift(...newNotices);

    const hasPending = state.proposals.some((p) => p.status === 'pending');
    state.healthStatus = hasPending ? 'yellow' : 'green';

    const savedState = await saveSystemState(state);
    return NextResponse.json({
      ok: true,
      state: savedState,
      proposal,
      notifications: newNotices,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Approval action failed' },
      { status: 500 }
    );
  }
}
