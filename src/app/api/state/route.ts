import { NextResponse } from 'next/server';
import { z } from 'zod';
import { loadSystemState, resetSystemState, saveSystemState } from '@/lib/db/repository';
import { validateTimetable } from '@/lib/engine/validator';

export async function GET() {
  try {
    const state = await loadSystemState();
    return NextResponse.json({ ok: true, state });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Failed to load state' },
      { status: 500 }
    );
  }
}

const StateActionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('reset') }),
  z.object({
    action: z.literal('manual_edit'),
    entryId: z.string(),
    facultyId: z.string(),
    roomId: z.string(),
    timeSlot: z.enum(['10-11', '11-12', '12-1']),
  }),
]);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = StateActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: 'Invalid request payload', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.action === 'reset') {
      const state = await resetSystemState();
      return NextResponse.json({ ok: true, state });
    }

    const state = await loadSystemState();
    const { entryId, facultyId, roomId, timeSlot } = parsed.data;
    const fac = state.faculty.find((f) => f.id === facultyId);
    const room = state.rooms.find((r) => r.id === roomId);

    if (!fac || !room) {
      return NextResponse.json({ ok: false, error: 'Faculty or room not found' }, { status: 404 });
    }

    const updatedEntries = state.activeEntries.map((e) =>
      e.id === entryId
        ? {
            ...e,
            timeSlot,
            facultyId: fac.id,
            facultyName: fac.name,
            roomId: room.id,
            roomName: room.name,
            roomType: room.roomType,
            isModified: true,
            modificationNote: 'Manual coordinator edit',
            versionNumber: state.activeVersionNumber + 1,
          }
        : e
    );

    const validation = validateTimetable({
      entries: updatedEntries,
      faculty: state.faculty,
      rooms: state.rooms,
      subjects: state.subjects,
      activeDisruptions: state.disruptions
        .filter((d) => d.status === 'approved')
        .map((d) => d.extracted),
    });

    if (!validation.isValid) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Manual edit introduces a scheduling conflict',
          validationReport: validation,
        },
        { status: 409 }
      );
    }

    const nextVersion = state.activeVersionNumber + 1;
    state.activeEntries = updatedEntries;
    state.activeVersionNumber = nextVersion;
    state.versions.push({
      versionNumber: nextVersion,
      label: `Manual Edit (v${nextVersion})`,
      snapshot: updatedEntries.map((e) => ({ ...e })),
      createdBy: 'Coordinator',
      createdAt: new Date().toISOString(),
    });

    const saved = await saveSystemState(state);
    return NextResponse.json({ ok: true, state: saved, validationReport: validation });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Server error' },
      { status: 500 }
    );
  }
}
