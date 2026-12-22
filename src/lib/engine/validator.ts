import {
  ExtractedDisruption,
  Faculty,
  Room,
  Subject,
  TimeSlotId,
  TimetableEntry,
  ValidationCheck,
  ValidationReport,
} from '@/lib/types/domain';

export interface ValidateTimetableOptions {
  entries: TimetableEntry[];
  faculty: Faculty[];
  rooms: Room[];
  subjects: Subject[];
  activeDisruptions?: ExtractedDisruption[];
}

/**
 * Independent deterministic timetable validation engine.
 * Never relies on AI for schedule validity.
 */
export function validateTimetable({
  entries,
  faculty,
  rooms,
  subjects,
  activeDisruptions = [],
}: ValidateTimetableOptions): ValidationReport {
  const checks: ValidationCheck[] = [];
  const facultyMap = new Map(faculty.map((f) => [f.id, f]));
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  // 1. Faculty Clash Check (One teacher assigned to >1 lecture in the same slot)
  const facultySlotMap = new Map<string, TimetableEntry[]>();
  for (const entry of entries) {
    const key = `${entry.facultyId}::${entry.timeSlot}`;
    const list = facultySlotMap.get(key) ?? [];
    list.push(entry);
    facultySlotMap.set(key, list);
  }
  let facultyClashFound = false;
  for (const [, group] of facultySlotMap) {
    if (group.length > 1) {
      facultyClashFound = true;
      checks.push({
        id: `fc-${group[0].facultyId}-${group[0].timeSlot}`,
        category: 'faculty_clash',
        name: 'Faculty Clash Detection',
        passed: false,
        message: `Faculty ${group[0].facultyName} is double-booked at ${group[0].timeSlot} for ${group.map((g) => g.className).join(' and ')}.`,
        affectedEntryIds: group.map((g) => g.id),
      });
    }
  }
  if (!facultyClashFound) {
    checks.push({
      id: 'fc-pass',
      category: 'faculty_clash',
      name: 'Faculty Clash Detection',
      passed: true,
      message: 'No faculty member is assigned to multiple lectures in the same time slot.',
    });
  }

  // 2. Class Clash Check (One class assigned to >1 lecture in the same slot)
  const classSlotMap = new Map<string, TimetableEntry[]>();
  for (const entry of entries) {
    const key = `${entry.classId}::${entry.timeSlot}`;
    const list = classSlotMap.get(key) ?? [];
    list.push(entry);
    classSlotMap.set(key, list);
  }
  let classClashFound = false;
  for (const [, group] of classSlotMap) {
    if (group.length > 1) {
      classClashFound = true;
      checks.push({
        id: `cc-${group[0].classId}-${group[0].timeSlot}`,
        category: 'class_clash',
        name: 'Class Clash Detection',
        passed: false,
        message: `Class ${group[0].className} has overlapping lectures at ${group[0].timeSlot}: ${group.map((g) => g.subjectName).join(' and ')}.`,
        affectedEntryIds: group.map((g) => g.id),
      });
    }
  }
  if (!classClashFound) {
    checks.push({
      id: 'cc-pass',
      category: 'class_clash',
      name: 'Class Clash Detection',
      passed: true,
      message: 'No class has overlapping lectures in the same time slot.',
    });
  }

  // 3. Room Clash Check (One room assigned to >1 lecture in the same slot)
  const roomSlotMap = new Map<string, TimetableEntry[]>();
  for (const entry of entries) {
    const key = `${entry.roomId}::${entry.timeSlot}`;
    const list = roomSlotMap.get(key) ?? [];
    list.push(entry);
    roomSlotMap.set(key, list);
  }
  let roomClashFound = false;
  for (const [, group] of roomSlotMap) {
    if (group.length > 1) {
      roomClashFound = true;
      checks.push({
        id: `rc-${group[0].roomId}-${group[0].timeSlot}`,
        category: 'room_clash',
        name: 'Room Clash Detection',
        passed: false,
        message: `Room ${group[0].roomName} is double-booked at ${group[0].timeSlot} for ${group.map((g) => g.className).join(' and ')}.`,
        affectedEntryIds: group.map((g) => g.id),
      });
    }
  }
  if (!roomClashFound) {
    checks.push({
      id: 'rc-pass',
      category: 'room_clash',
      name: 'Room Clash Detection',
      passed: true,
      message: 'No room or laboratory is double-booked in any time slot.',
    });
  }

  // 4. Resource Availability Violation (Disrupted faculty/rooms still assigned)
  let availabilityViolationFound = false;
  for (const disruption of activeDisruptions) {
    const targetName = disruption.unavailableResource.trim().toLowerCase();
    const affectedSlots = new Set<TimeSlotId>(disruption.affectedPeriods);

    for (const entry of entries) {
      if (!affectedSlots.has(entry.timeSlot)) continue;

      if (
        disruption.resourceCategory === 'faculty' &&
        entry.facultyName.toLowerCase() === targetName
      ) {
        availabilityViolationFound = true;
        checks.push({
          id: `ra-fac-${entry.id}`,
          category: 'resource_availability',
          name: 'Resource Availability Check',
          passed: false,
          message: `Unavailable faculty ${entry.facultyName} is still assigned to ${entry.className} (${entry.subjectName}) at ${entry.timeSlot}.`,
          affectedEntryIds: [entry.id],
        });
      }

      if (
        (disruption.resourceCategory === 'room' || disruption.resourceCategory === 'lab') &&
        entry.roomName.toLowerCase() === targetName
      ) {
        availabilityViolationFound = true;
        checks.push({
          id: `ra-room-${entry.id}`,
          category: 'resource_availability',
          name: 'Resource Availability Check',
          passed: false,
          message: `Unavailable room ${entry.roomName} is still assigned to ${entry.className} (${entry.subjectName}) at ${entry.timeSlot}.`,
          affectedEntryIds: [entry.id],
        });
      }
    }
  }
  if (!availabilityViolationFound) {
    checks.push({
      id: 'ra-pass',
      category: 'resource_availability',
      name: 'Resource Availability Check',
      passed: true,
      message: 'All assigned faculty and rooms are available during their scheduled periods.',
    });
  }

  // 5. Laboratory Compatibility Check
  let labViolationFound = false;
  for (const entry of entries) {
    const subject = subjectMap.get(entry.subjectId);
    const room = roomMap.get(entry.roomId);
    const requiresLab = subject ? subject.requiresLab : entry.requiresLab;
    const roomType = room ? room.roomType : entry.roomType;

    if (requiresLab && roomType !== 'lab') {
      labViolationFound = true;
      checks.push({
        id: `lab-${entry.id}`,
        category: 'lab_compatibility',
        name: 'Laboratory Compatibility Check',
        passed: false,
        message: `${entry.subjectName} for ${entry.className} requires a laboratory, but was assigned to ordinary classroom ${entry.roomName}.`,
        affectedEntryIds: [entry.id],
      });
    }
  }
  if (!labViolationFound) {
    checks.push({
      id: 'lab-pass',
      category: 'lab_compatibility',
      name: 'Laboratory Compatibility Check',
      passed: true,
      message: 'All laboratory sessions are assigned to valid laboratory rooms.',
    });
  }

  // 6. Faculty Eligibility Check
  let eligibilityViolationFound = false;
  for (const entry of entries) {
    const fac = facultyMap.get(entry.facultyId);
    if (fac && !fac.eligibleSubjectIds.includes(entry.subjectId)) {
      eligibilityViolationFound = true;
      checks.push({
        id: `elig-${entry.id}`,
        category: 'faculty_eligibility',
        name: 'Faculty Subject Eligibility Check',
        passed: false,
        message: `${fac.name} is not configured as eligible to teach ${entry.subjectName} (${entry.className}).`,
        affectedEntryIds: [entry.id],
      });
    }
  }
  if (!eligibilityViolationFound) {
    checks.push({
      id: 'elig-pass',
      category: 'faculty_eligibility',
      name: 'Faculty Subject Eligibility Check',
      passed: true,
      message: 'Every assigned faculty member is verified eligible for their subject.',
    });
  }

  const conflicts = checks.filter((c) => !c.passed);
  return {
    totalChecks: checks.length,
    passedChecks: checks.filter((c) => c.passed).length,
    failedChecks: conflicts.length,
    isValid: conflicts.length === 0,
    checks,
    conflicts,
    validatedAt: new Date().toISOString(),
  };
}
