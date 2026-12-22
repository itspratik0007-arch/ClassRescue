import { NextResponse } from 'next/server';
import { z } from 'zod';
import { extractDisruptionWithAI } from '@/lib/ai/gemini';
import { loadSystemState } from '@/lib/db/repository';
import { identifyAffectedLectures } from '@/lib/engine/scheduler';

const ExtractSchema = z.object({
  rawInput: z.string().min(3, 'Please describe the disruption.'),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ExtractSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.errors[0]?.message ?? 'Invalid input' },
        { status: 400 }
      );
    }

    const state = await loadSystemState();
    const extracted = await extractDisruptionWithAI(parsed.data.rawInput);
    const affectedLectures = extracted.needsClarification
      ? []
      : identifyAffectedLectures(state.activeEntries, extracted);

    return NextResponse.json({
      ok: true,
      extracted,
      affectedLectures,
      activeVersionNumber: state.activeVersionNumber,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Extraction failed' },
      { status: 500 }
    );
  }
}
