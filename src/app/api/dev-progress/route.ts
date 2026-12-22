import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const jsonPath = path.join(process.cwd(), 'project_state.json');
    const raw = await fs.readFile(jsonPath, 'utf-8');
    const projectState = JSON.parse(raw);
    return NextResponse.json({ ok: true, projectState });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : 'Failed to read project state' },
      { status: 500 }
    );
  }
}
