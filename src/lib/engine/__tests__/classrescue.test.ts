import { describe, expect, it } from 'vitest';
import {
  fallbackExtractDisruption,
  parseModificationInstruction,
} from '@/lib/ai/gemini';
import { generateStudentNotices } from '@/lib/engine/notifications';
import {
  generateReplacementProposal,
  identifyAffectedLectures,
} from '@/lib/engine/scheduler';
import { validateTimetable } from '@/lib/engine/validator';
import {
  createInitialSystemState,
  INITIAL_FACULTY,
  INITIAL_ROOMS,
  INITIAL_SUBJECTS,
} from '@/lib/seed/sample-data';

describe('ClassRescue Deterministic Scheduling & Validation Engine', () => {
  it('detects faculty, class, room clashes, lab compatibility, and eligibility violations', () => {
    const state = createInitialSystemState();
    const validReport = validateTimetable({
      entries: state.activeEntries,
      faculty: INITIAL_FACULTY,
      rooms: INITIAL_ROOMS,
      subjects: INITIAL_SUBJECTS,
    });
    expect(validReport.isValid).toBe(true);
    expect(validReport.failedChecks).toBe(0);

    // Introduce a lab compatibility violation (DBMS Lab in classroom 303) & faculty clash
    const brokenEntries = state.activeEntries.map((e) =>
      e.id === 'entry-2'
        ? {
            ...e,
            roomId: 'room-303',
            roomName: '303',
            roomType: 'classroom' as const,
            facultyId: 'fac-patil', // Patil already teaches SY-B at 11-12 AND is ineligible for DBMS Lab
            facultyName: 'Patil',
          }
        : e
    );

    const invalidReport = validateTimetable({
      entries: brokenEntries,
      faculty: INITIAL_FACULTY,
      rooms: INITIAL_ROOMS,
      subjects: INITIAL_SUBJECTS,
    });
    expect(invalidReport.isValid).toBe(false);
    expect(invalidReport.conflicts.some((c) => c.category === 'faculty_clash')).toBe(true);
    expect(invalidReport.conflicts.some((c) => c.category === 'lab_compatibility')).toBe(true);
    expect(invalidReport.conflicts.some((c) => c.category === 'faculty_eligibility')).toBe(true);
  });

  it('handles ambiguous natural-language input without inventing missing time', () => {
    const extracted = fallbackExtractDisruption('Patil sir is unavailable.');
    expect(extracted.needsClarification).toBe(true);
    expect(extracted.clarificationQuestion).toContain('Patil');
    expect(extracted.affectedPeriods).toHaveLength(0);
  });

  it('DEMO 1: Patil sir on leave after 11 replaces only SY-B DSA with Deshmukh in Room 302', () => {
    const state = createInitialSystemState();
    const extracted = fallbackExtractDisruption('Patil sir is on leave after 11.');
    expect(extracted.needsClarification).toBe(false);
    expect(extracted.affectedPeriods).toEqual(['11-12', '12-1']);

    const affected = identifyAffectedLectures(state.activeEntries, extracted);
    expect(affected).toHaveLength(1);
    expect(affected[0].className).toBe('SY-B');
    expect(affected[0].timeSlot).toBe('11-12');

    const proposal = generateReplacementProposal({
      disruptionId: 'dis-demo-1',
      baseVersionNumber: 1,
      baseEntries: state.activeEntries,
      disruption: extracted,
      faculty: state.faculty,
      rooms: state.rooms,
      subjects: state.subjects,
    });

    expect(proposal.status).toBe('pending');
    expect(proposal.validationReport.isValid).toBe(true);
    expect(proposal.changes).toHaveLength(1);
    expect(proposal.changes[0].proposed.facultyName).toBe('Deshmukh');
    expect(proposal.changes[0].proposed.roomName).toBe('302');
    expect(proposal.changes[0].proposed.timeSlot).toBe('11-12');

    // SY-A 10-11 DSA with Patil must remain untouched
    const syaDsa = proposal.proposedSnapshot.find((e) => e.id === 'entry-1');
    expect(syaDsa?.facultyName).toBe('Patil');
    expect(syaDsa?.isModified).toBe(false);
  });

  it('DEMO 2: Lab 2 PCs down today shifts SY-A DBMS Lab to 12-1 in Lab 1 with Kulkarni', () => {
    const state = createInitialSystemState();
    const extracted = fallbackExtractDisruption('Lab 2 PCs are down today.');
    expect(extracted.needsClarification).toBe(false);
    expect(extracted.resourceCategory).toBe('lab');

    const proposal = generateReplacementProposal({
      disruptionId: 'dis-demo-2',
      baseVersionNumber: 1,
      baseEntries: state.activeEntries,
      disruption: extracted,
      faculty: state.faculty,
      rooms: state.rooms,
      subjects: state.subjects,
    });

    expect(proposal.status).toBe('pending');
    expect(proposal.validationReport.isValid).toBe(true);
    expect(proposal.changes[0].proposed.timeSlot).toBe('12-1');
    expect(proposal.changes[0].proposed.roomName).toBe('Lab 1');
    expect(proposal.changes[0].proposed.facultyName).toBe('Kulkarni');
  });

  it('DEMO 3: Multiple disruptions preserve previous approved changes across versions', () => {
    const state = createInitialSystemState();
    const d1 = fallbackExtractDisruption('Patil sir is on leave after 11.');
    const p1 = generateReplacementProposal({
      disruptionId: 'dis-1',
      baseVersionNumber: 1,
      baseEntries: state.activeEntries,
      disruption: d1,
      faculty: state.faculty,
      rooms: state.rooms,
      subjects: state.subjects,
    });
    expect(p1.status).toBe('pending');

    // Simulate approval of v2
    const v2Entries = p1.proposedSnapshot;

    const d2 = fallbackExtractDisruption('Lab 2 PCs are not working today.');
    const p2 = generateReplacementProposal({
      disruptionId: 'dis-2',
      baseVersionNumber: 2,
      baseEntries: v2Entries,
      disruption: d2,
      priorDisruptions: [d1],
      faculty: state.faculty,
      rooms: state.rooms,
      subjects: state.subjects,
    });

    expect(p2.status).toBe('pending');
    expect(p2.validationReport.isValid).toBe(true);

    // Verify first approved change (SY-B DSA -> Deshmukh) is preserved!
    const sybDsa = p2.proposedSnapshot.find((e) => e.id === 'entry-3');
    expect(sybDsa?.facultyName).toBe('Deshmukh');

    // Verify second change (SY-A DBMS Lab -> Lab 1 at 12-1) is applied!
    const syaDbms = p2.proposedSnapshot.find((e) => e.id === 'entry-2');
    expect(syaDbms?.roomName).toBe('Lab 1');
    expect(syaDbms?.timeSlot).toBe('12-1');

    // Verify student notice generation
    const notices = generateStudentNotices('dis-2', 3, p2.changes);
    expect(notices).toHaveLength(1);
    expect(notices[0].className).toBe('SY-A');
    expect(notices[0].message).toContain('Lab 1');
  });

  it('DEMO 4: No valid solution preserves existing timetable and reports missing resource', () => {
    const state = createInitialSystemState();
    const extracted = fallbackExtractDisruption('Joshi sir is on leave today.');
    const proposal = generateReplacementProposal({
      disruptionId: 'dis-demo-4',
      baseVersionNumber: 1,
      baseEntries: state.activeEntries,
      disruption: extracted,
      faculty: state.faculty,
      rooms: state.rooms,
      subjects: state.subjects,
    });

    expect(proposal.status).toBe('no_solution');
    expect(proposal.unresolvedLectures).toHaveLength(1);
    expect(proposal.unresolvedLectures[0].entry.subjectName).toBe('Maths');
    expect(proposal.proposedSnapshot).toEqual(state.activeEntries);
  });

  it('parses modification instructions deterministically', async () => {
    const mod = await parseModificationInstruction(
      'Try another faculty member.',
      ['Deshmukh'],
      ['302']
    );
    expect(mod.excludeFacultyNames).toEqual(['Deshmukh']);
  });
});
