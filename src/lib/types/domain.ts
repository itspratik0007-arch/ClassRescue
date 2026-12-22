export type TimeSlotId = '10-11' | '11-12' | '12-1';

export interface TimeSlot {
  id: TimeSlotId;
  label: string;
  startHour: number;
  endHour: number;
}

export interface Faculty {
  id: string;
  name: string;
  shortCode: string;
  department: string;
  freeSlots: TimeSlotId[];
  eligibleSubjectIds: string[];
  isActive: boolean;
}

export interface ClassGroup {
  id: string;
  name: string;
  semester: number;
  studentCount: number;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  requiresLab: boolean;
}

export interface Room {
  id: string;
  name: string;
  roomType: 'classroom' | 'lab';
  capacity: number;
  freeSlots: TimeSlotId[];
  isOperational: boolean;
}

export interface TimetableEntry {
  id: string;
  dayOfWeek: string;
  timeSlot: TimeSlotId;
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  requiresLab: boolean;
  facultyId: string;
  facultyName: string;
  roomId: string;
  roomName: string;
  roomType: 'classroom' | 'lab';
  isModified: boolean;
  modificationNote?: string;
  versionNumber: number;
}

export type ResourceCategory = 'faculty' | 'room' | 'lab' | 'lecture';

export type DisruptionType =
  | 'leave'
  | 'room_unavailable'
  | 'lab_failure'
  | 'late_arrival'
  | 'reschedule'
  | 'other';

export interface ExtractedDisruption {
  disruptionType: DisruptionType;
  unavailableResource: string;
  resourceCategory: ResourceCategory;
  startTime: string;
  endTime: string;
  affectedDate: string;
  affectedPeriods: TimeSlotId[];
  additionalConstraints: string[];
  needsClarification: boolean;
  clarificationQuestion?: string;
  confidence: number;
  extractionSource: 'gemini' | 'fallback';
}

export interface DisruptionRecord {
  id: string;
  rawInput: string;
  extracted: ExtractedDisruption;
  status: 'pending' | 'proposed' | 'approved' | 'rejected' | 'no_solution';
  affectedLectures: TimetableEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ChangeDetail {
  entryId: string;
  className: string;
  subjectName: string;
  original: {
    timeSlot: TimeSlotId;
    facultyName: string;
    roomName: string;
  };
  proposed: {
    timeSlot: TimeSlotId;
    facultyName: string;
    roomName: string;
  };
  changeTypes: Array<'faculty' | 'room' | 'time_slot'>;
  summary: string;
  reason: string;
  alternatives: string[];
}

export interface ValidationCheck {
  id: string;
  category:
    | 'faculty_clash'
    | 'class_clash'
    | 'room_clash'
    | 'resource_availability'
    | 'lab_compatibility'
    | 'faculty_eligibility';
  name: string;
  passed: boolean;
  message: string;
  affectedEntryIds?: string[];
}

export interface ValidationReport {
  totalChecks: number;
  passedChecks: number;
  failedChecks: number;
  isValid: boolean;
  checks: ValidationCheck[];
  conflicts: ValidationCheck[];
  validatedAt: string;
}

export interface ProposedSchedule {
  id: string;
  disruptionId: string;
  baseVersionNumber: number;
  originalSnapshot: TimetableEntry[];
  proposedSnapshot: TimetableEntry[];
  changes: ChangeDetail[];
  unresolvedLectures: Array<{
    entry: TimetableEntry;
    reason: string;
    missingResources: string[];
  }>;
  validationReport: ValidationReport;
  status: 'pending' | 'approved' | 'rejected' | 'superseded' | 'no_solution';
  modificationInstruction?: string;
  createdAt: string;
}

export interface TimetableVersion {
  versionNumber: number;
  label: string;
  snapshot: TimetableEntry[];
  disruptionId?: string;
  createdBy: string;
  createdAt: string;
}

export interface ApprovalRecord {
  id: string;
  disruptionId: string;
  proposalId: string;
  decision: 'approved' | 'rejected' | 'modified';
  coordinatorNote?: string;
  resultingVersionNumber?: number;
  decidedBy: string;
  createdAt: string;
}

export interface StudentNotification {
  id: string;
  disruptionId: string;
  timetableVersionNumber: number;
  className: string;
  message: string;
  createdAt: string;
}

export interface ModificationConstraint {
  excludeFacultyNames?: string[];
  excludeRoomNames?: string[];
  preferTimeSlot?: TimeSlotId;
  preferFacultyName?: string;
  preferRoomName?: string;
  rawInstruction: string;
}

export interface SystemState {
  timetableName: string;
  academicDate: string;
  activeVersionNumber: number;
  healthStatus: 'green' | 'yellow' | 'red';
  faculty: Faculty[];
  classes: ClassGroup[];
  subjects: Subject[];
  rooms: Room[];
  activeEntries: TimetableEntry[];
  versions: TimetableVersion[];
  disruptions: DisruptionRecord[];
  proposals: ProposedSchedule[];
  approvals: ApprovalRecord[];
  notifications: StudentNotification[];
  storageMode: 'supabase' | 'local_server_fallback';
}
