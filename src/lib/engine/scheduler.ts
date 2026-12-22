import { TIME_SLOTS } from '@/lib/seed/sample-data';
import {
  ChangeDetail,
  ExtractedDisruption,
  Faculty,
  ModificationConstraint,
  ProposedSchedule,
  Room,
  Subject,
  TimeSlotId,
  TimetableEntry,
} from '@/lib/types/domain';
import { validateTimetable } from '@/lib/engine/validator';

/**
 * Identifies all timetable entries impacted by a parsed disruption.
 * Unrelated lectures are never touched.
 */
export function identifyAffectedLectures(
  entries: TimetableEntry[],
  disruption: ExtractedDisruption
): TimetableEntry[] {
  const target = disruption.unavailableResource.trim().toLowerCase();
  const periods = new Set<TimeSlotId>(disruption.affectedPeriods);

  return entries.filter((entry) => {
    if (!periods.has(entry.timeSlot)) return false;

    if (disruption.resourceCategory === 'faculty') {
      return entry.facultyName.toLowerCase() === target;
    }
    if (
      disruption.resourceCategory === 'room' ||
      disruption.resourceCategory === 'lab'
    ) {
      return entry.roomName.toLowerCase() === target;
    }
    if (disruption.resourceCategory === 'lecture') {
      return (
        entry.subjectName.toLowerCase().includes(target) ||
        entry.className.toLowerCase() === target
      );
    }
    return false;
  });
}

function isFacultyUnavailableInDisruptions(
  facultyName: string,
  slot: TimeSlotId,
  disruptions: ExtractedDisruption[]
): boolean {
  const nameLower = facultyName.toLowerCase();
  return disruptions.some(
    (d) =>
      d.resourceCategory === 'faculty' &&
      d.unavailableResource.toLowerCase() === nameLower &&
      d.affectedPeriods.includes(slot)
  );
}

function isRoomUnavailableInDisruptions(
  roomName: string,
  slot: TimeSlotId,
  disruptions: ExtractedDisruption[]
): boolean {
  const nameLower = roomName.toLowerCase();
  return disruptions.some(
    (d) =>
      (d.resourceCategory === 'room' || d.resourceCategory === 'lab') &&
      d.unavailableResource.toLowerCase() === nameLower &&
      d.affectedPeriods.includes(slot)
  );
}

function isFacultyFreeAtSlot(
  fac: Faculty,
  slot: TimeSlotId,
  workingEntries: TimetableEntry[],
  currentEntry: TimetableEntry,
  disruptions: ExtractedDisruption[]
): boolean {
  if (!fac.isActive) return false;
  if (isFacultyUnavailableInDisruptions(fac.name, slot, disruptions)) return false;

  const hasClash = workingEntries.some(
    (e) => e.id !== currentEntry.id && e.facultyId === fac.id && e.timeSlot === slot
  );
  if (hasClash) return false;

  // Already assigned to this exact entry & slot
  if (fac.id === currentEntry.facultyId && slot === currentEntry.timeSlot) {
    return true;
  }

  // Otherwise must explicitly have this slot in configured freeSlots
  return fac.freeSlots.includes(slot);
}

function isRoomFreeAtSlot(
  room: Room,
  slot: TimeSlotId,
  workingEntries: TimetableEntry[],
  currentEntry: TimetableEntry,
  disruptions: ExtractedDisruption[]
): boolean {
  if (!room.isOperational) return false;
  if (isRoomUnavailableInDisruptions(room.name, slot, disruptions)) return false;

  const hasClash = workingEntries.some(
    (e) => e.id !== currentEntry.id && e.roomId === room.id && e.timeSlot === slot
  );
  if (hasClash) return false;

  // Already assigned to this exact entry & slot
  if (room.id === currentEntry.roomId && slot === currentEntry.timeSlot) {
    return true;
  }

  // Otherwise must explicitly have this slot in configured freeSlots
  return room.freeSlots.includes(slot);
}

function isClassFreeAtSlot(
  classId: string,
  slot: TimeSlotId,
  workingEntries: TimetableEntry[],
  currentEntry: TimetableEntry
): boolean {
  return !workingEntries.some(
    (e) => e.id !== currentEntry.id && e.classId === classId && e.timeSlot === slot
  );
}

export interface GenerateProposalParams {
  disruptionId: string;
  baseVersionNumber: number;
  baseEntries: TimetableEntry[];
  disruption: ExtractedDisruption;
  priorDisruptions?: ExtractedDisruption[];
  faculty: Faculty[];
  rooms: Room[];
  subjects: Subject[];
  modificationConstraint?: ModificationConstraint;
}

/**
 * Generates a deterministic, conflict-free replacement proposal
 * and validates it with the independent clash detection engine.
 */
export function generateReplacementProposal({
  disruptionId,
  baseVersionNumber,
  baseEntries,
  disruption,
  priorDisruptions = [],
  faculty,
  rooms,
  subjects,
  modificationConstraint,
}: GenerateProposalParams): ProposedSchedule {
  const allActiveDisruptions = [...priorDisruptions, disruption];
  const affected = identifyAffectedLectures(baseEntries, disruption);
  const workingEntries: TimetableEntry[] = baseEntries.map((e) => ({ ...e }));
  const changes: ChangeDetail[] = [];
  const unresolvedLectures: ProposedSchedule['unresolvedLectures'] = [];

  const excludedFaculty = new Set(
    (modificationConstraint?.excludeFacultyNames ?? []).map((n) => n.toLowerCase())
  );
  const excludedRooms = new Set(
    (modificationConstraint?.excludeRoomNames ?? []).map((n) => n.toLowerCase())
  );

  for (const targetEntry of affected) {
    const idx = workingEntries.findIndex((e) => e.id === targetEntry.id);
    if (idx === -1) continue;

    const subject = subjects.find((s) => s.id === targetEntry.subjectId);
    const requiresLab = subject ? subject.requiresLab : targetEntry.requiresLab;

    // Candidate slots: prefer requested slot, then original slot, then other slots
    const orderedSlots: TimeSlotId[] = [];
    if (modificationConstraint?.preferTimeSlot) {
      orderedSlots.push(modificationConstraint.preferTimeSlot);
    }
    if (!orderedSlots.includes(targetEntry.timeSlot)) {
      orderedSlots.push(targetEntry.timeSlot);
    }
    for (const s of TIME_SLOTS) {
      if (!orderedSlots.includes(s.id)) orderedSlots.push(s.id);
    }

    const candidates: Array<{
      slot: TimeSlotId;
      fac: Faculty;
      room: Room;
      score: number;
    }> = [];

    for (const slot of orderedSlots) {
      // Class must be free in this slot
      if (!isClassFreeAtSlot(targetEntry.classId, slot, workingEntries, targetEntry)) {
        continue;
      }

      // Eligible & available faculty in this slot
      const validFaculty = faculty.filter((f) => {
        if (excludedFaculty.has(f.name.toLowerCase())) return false;
        if (!f.eligibleSubjectIds.includes(targetEntry.subjectId)) return false;
        return isFacultyFreeAtSlot(f, slot, workingEntries, targetEntry, allActiveDisruptions);
      });

      // Compatible & available rooms in this slot
      const validRooms = rooms.filter((r) => {
        if (excludedRooms.has(r.name.toLowerCase())) return false;
        if (requiresLab && r.roomType !== 'lab') return false;
        return isRoomFreeAtSlot(r, slot, workingEntries, targetEntry, allActiveDisruptions);
      });

      for (const fac of validFaculty) {
        for (const room of validRooms) {
          let score = 0;
          if (slot === targetEntry.timeSlot) score += 100; // Prefer keeping original time
          if (fac.id === targetEntry.facultyId) score += 50; // Prefer keeping original faculty
          if (room.id === targetEntry.roomId) score += 40; // Prefer keeping original room
          if (
            modificationConstraint?.preferFacultyName &&
            fac.name.toLowerCase() === modificationConstraint.preferFacultyName.toLowerCase()
          ) {
            score += 200;
          }
          if (
            modificationConstraint?.preferRoomName &&
            room.name.toLowerCase() === modificationConstraint.preferRoomName.toLowerCase()
          ) {
            score += 200;
          }

          candidates.push({ slot, fac, room, score });
        }
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    // Pick the highest-scoring candidate that passes full independent validation
    let chosen: (typeof candidates)[number] | null = null;
    const validAlternatives: string[] = [];

    for (const cand of candidates) {
      const testEntries = workingEntries.map((e, i) =>
        i === idx
          ? {
              ...e,
              timeSlot: cand.slot,
              facultyId: cand.fac.id,
              facultyName: cand.fac.name,
              roomId: cand.room.id,
              roomName: cand.room.name,
              roomType: cand.room.roomType,
              isModified: true,
            }
          : e
      );

      const check = validateTimetable({
        entries: testEntries,
        faculty,
        rooms,
        subjects,
        activeDisruptions: allActiveDisruptions,
      });

      if (check.isValid) {
        if (!chosen) {
          chosen = cand;
        } else if (validAlternatives.length < 3) {
          validAlternatives.push(
            `${cand.slot} | ${cand.fac.name} | ${cand.room.roomType === 'lab' ? cand.room.name : `Room ${cand.room.name}`}`
          );
        }
      }
    }

    if (!chosen) {
      const missing: string[] = [];
      if (requiresLab) {
        missing.push('Available compatible laboratory');
      } else {
        missing.push('Available eligible faculty or classroom');
      }
      unresolvedLectures.push({
        entry: targetEntry,
        reason: `No conflict-free replacement found for ${targetEntry.className} ${targetEntry.subjectName} (${targetEntry.timeSlot}). All eligible faculty or ${requiresLab ? 'laboratories' : 'rooms'} are either occupied or unavailable.`,
        missingResources: missing,
      });
      continue;
    }

    // Apply chosen candidate to workingEntries
    const changeTypes: ChangeDetail['changeTypes'] = [];
    const summaryParts: string[] = [];
    if (chosen.fac.id !== targetEntry.facultyId) {
      changeTypes.push('faculty');
      summaryParts.push(`Faculty changed from ${targetEntry.facultyName} to ${chosen.fac.name}`);
    }
    if (chosen.room.id !== targetEntry.roomId) {
      changeTypes.push('room');
      summaryParts.push(`Room changed from ${targetEntry.roomName} to ${chosen.room.name}`);
    }
    if (chosen.slot !== targetEntry.timeSlot) {
      changeTypes.push('time_slot');
      summaryParts.push(`Time slot shifted from ${targetEntry.timeSlot} to ${chosen.slot}`);
    }

    const summary =
      summaryParts.length > 0
        ? summaryParts.join('; ') + '.'
        : 'Schedule verified with no resource changes.';

    const reasonParts: string[] = [];
    if (chosen.fac.id !== targetEntry.facultyId) {
      reasonParts.push(
        `${chosen.fac.name} is free during ${chosen.slot} and verified eligible to teach ${targetEntry.subjectName}.`
      );
    } else {
      reasonParts.push(`${chosen.fac.name} remains available at ${chosen.slot}.`);
    }
    if (chosen.room.id !== targetEntry.roomId) {
      reasonParts.push(
        `${chosen.room.roomType === 'lab' ? chosen.room.name : `Room ${chosen.room.name}`} is available at ${chosen.slot} and meets ${requiresLab ? 'laboratory' : 'classroom'} requirements.`
      );
    } else {
      reasonParts.push(
        `${chosen.room.roomType === 'lab' ? chosen.room.name : `Room ${chosen.room.name}`} remains available with zero conflicts.`
      );
    }

    workingEntries[idx] = {
      ...workingEntries[idx],
      timeSlot: chosen.slot,
      facultyId: chosen.fac.id,
      facultyName: chosen.fac.name,
      roomId: chosen.room.id,
      roomName: chosen.room.name,
      roomType: chosen.room.roomType,
      isModified: true,
      modificationNote: summary,
      versionNumber: baseVersionNumber + 1,
    };

    changes.push({
      entryId: targetEntry.id,
      className: targetEntry.className,
      subjectName: targetEntry.subjectName,
      original: {
        timeSlot: targetEntry.timeSlot,
        facultyName: targetEntry.facultyName,
        roomName: targetEntry.roomName,
      },
      proposed: {
        timeSlot: chosen.slot,
        facultyName: chosen.fac.name,
        roomName: chosen.room.name,
      },
      changeTypes,
      summary,
      reason: reasonParts.join(' '),
      alternatives: validAlternatives,
    });
  }

  // Final full-timetable validation
  const finalValidation = validateTimetable({
    entries:
      unresolvedLectures.length > 0 ? baseEntries.map((e) => ({ ...e })) : workingEntries,
    faculty,
    rooms,
    subjects,
    activeDisruptions: allActiveDisruptions,
  });

  const hasSolution = unresolvedLectures.length === 0 && finalValidation.isValid;

  return {
    id: `prop-${Date.now()}`,
    disruptionId,
    baseVersionNumber,
    originalSnapshot: baseEntries.map((e) => ({ ...e })),
    proposedSnapshot: hasSolution
      ? workingEntries
      : baseEntries.map((e) => ({ ...e })),
    changes,
    unresolvedLectures,
    validationReport: finalValidation,
    status: hasSolution ? 'pending' : 'no_solution',
    modificationInstruction: modificationConstraint?.rawInstruction,
    createdAt: new Date().toISOString(),
  };
}
