import {
  ClassGroup,
  Faculty,
  Room,
  Subject,
  SystemState,
  TimeSlot,
  TimeSlotId,
  TimetableEntry,
} from '@/lib/types/domain';

export const TIME_SLOTS: TimeSlot[] = [
  { id: '10-11', label: '10:00 AM – 11:00 AM', startHour: 10, endHour: 11 },
  { id: '11-12', label: '11:00 AM – 12:00 PM', startHour: 11, endHour: 12 },
  { id: '12-1', label: '12:00 PM – 1:00 PM', startHour: 12, endHour: 13 },
];

export const SLOT_DISPLAY_MAP: Record<TimeSlotId, string> = {
  '10-11': '10–11',
  '11-12': '11–12',
  '12-1': '12–1',
};

export const INITIAL_SUBJECTS: Subject[] = [
  { id: 'sub-dsa', code: 'CS301', name: 'DSA', requiresLab: false },
  { id: 'sub-dbms-lab', code: 'CS302L', name: 'DBMS Lab', requiresLab: true },
  { id: 'sub-maths', code: 'MA301', name: 'Maths', requiresLab: false },
];

export const INITIAL_CLASSES: ClassGroup[] = [
  { id: 'cls-sya', name: 'SY-A', semester: 3, studentCount: 60 },
  { id: 'cls-syb', name: 'SY-B', semester: 3, studentCount: 60 },
];

export const INITIAL_FACULTY: Faculty[] = [
  {
    id: 'fac-patil',
    name: 'Patil',
    shortCode: 'PTL',
    department: 'Computer Engineering',
    freeSlots: [], // Busy 10-11 (SY-A DSA) and 11-12 (SY-B DSA)
    eligibleSubjectIds: ['sub-dsa'],
    isActive: true,
  },
  {
    id: 'fac-kulkarni',
    name: 'Kulkarni',
    shortCode: 'KLK',
    department: 'Computer Engineering',
    freeSlots: ['12-1'], // Free period: 12-1
    eligibleSubjectIds: ['sub-dbms-lab', 'sub-dsa'],
    isActive: true,
  },
  {
    id: 'fac-joshi',
    name: 'Joshi',
    shortCode: 'JSH',
    department: 'Applied Mathematics',
    freeSlots: ['10-11', '11-12'], // Free period: 10-12
    eligibleSubjectIds: ['sub-maths'],
    isActive: true,
  },
  {
    id: 'fac-deshmukh',
    name: 'Deshmukh',
    shortCode: 'DSM',
    department: 'Computer Engineering',
    freeSlots: ['11-12', '12-1'], // Free period: 11-1
    eligibleSubjectIds: ['sub-dsa', 'sub-dbms-lab'],
    isActive: true,
  },
];

export const INITIAL_ROOMS: Room[] = [
  {
    id: 'room-301',
    name: '301',
    roomType: 'classroom',
    capacity: 60,
    freeSlots: [], // Occupied 10-11
    isOperational: true,
  },
  {
    id: 'room-302',
    name: '302',
    roomType: 'classroom',
    capacity: 60,
    freeSlots: [], // Occupied 11-12, 12-1
    isOperational: true,
  },
  {
    id: 'room-303',
    name: '303',
    roomType: 'classroom',
    capacity: 60,
    freeSlots: ['10-11', '11-12', '12-1'], // Free 10-1
    isOperational: true,
  },
  {
    id: 'room-lab1',
    name: 'Lab 1',
    roomType: 'lab',
    capacity: 30,
    freeSlots: ['12-1'], // Free 12-1
    isOperational: true,
  },
  {
    id: 'room-lab2',
    name: 'Lab 2',
    roomType: 'lab',
    capacity: 30,
    freeSlots: [], // Occupied 11-12
    isOperational: true,
  },
];

export const INITIAL_TIMETABLE_ENTRIES: TimetableEntry[] = [
  {
    id: 'entry-1',
    dayOfWeek: 'Monday',
    timeSlot: '10-11',
    classId: 'cls-sya',
    className: 'SY-A',
    subjectId: 'sub-dsa',
    subjectName: 'DSA',
    requiresLab: false,
    facultyId: 'fac-patil',
    facultyName: 'Patil',
    roomId: 'room-301',
    roomName: '301',
    roomType: 'classroom',
    isModified: false,
    versionNumber: 1,
  },
  {
    id: 'entry-2',
    dayOfWeek: 'Monday',
    timeSlot: '11-12',
    classId: 'cls-sya',
    className: 'SY-A',
    subjectId: 'sub-dbms-lab',
    subjectName: 'DBMS Lab',
    requiresLab: true,
    facultyId: 'fac-kulkarni',
    facultyName: 'Kulkarni',
    roomId: 'room-lab2',
    roomName: 'Lab 2',
    roomType: 'lab',
    isModified: false,
    versionNumber: 1,
  },
  {
    id: 'entry-3',
    dayOfWeek: 'Monday',
    timeSlot: '11-12',
    classId: 'cls-syb',
    className: 'SY-B',
    subjectId: 'sub-dsa',
    subjectName: 'DSA',
    requiresLab: false,
    facultyId: 'fac-patil',
    facultyName: 'Patil',
    roomId: 'room-302',
    roomName: '302',
    roomType: 'classroom',
    isModified: false,
    versionNumber: 1,
  },
  {
    id: 'entry-4',
    dayOfWeek: 'Monday',
    timeSlot: '12-1',
    classId: 'cls-syb',
    className: 'SY-B',
    subjectId: 'sub-maths',
    subjectName: 'Maths',
    requiresLab: false,
    facultyId: 'fac-joshi',
    facultyName: 'Joshi',
    roomId: 'room-302',
    roomName: '302',
    roomType: 'classroom',
    isModified: false,
    versionNumber: 1,
  },
];

export function createInitialSystemState(
  storageMode: 'supabase' | 'local_server_fallback' = 'local_server_fallback'
): SystemState {
  const today = new Date().toISOString().split('T')[0];
  const entries = INITIAL_TIMETABLE_ENTRIES.map((e) => ({ ...e }));

  return {
    timetableName: 'SY Computer Engineering — Master Schedule',
    academicDate: today,
    activeVersionNumber: 1,
    healthStatus: 'green',
    faculty: INITIAL_FACULTY.map((f) => ({ ...f, freeSlots: [...f.freeSlots], eligibleSubjectIds: [...f.eligibleSubjectIds] })),
    classes: INITIAL_CLASSES.map((c) => ({ ...c })),
    subjects: INITIAL_SUBJECTS.map((s) => ({ ...s })),
    rooms: INITIAL_ROOMS.map((r) => ({ ...r, freeSlots: [...r.freeSlots] })),
    activeEntries: entries,
    versions: [
      {
        versionNumber: 1,
        label: 'Original Timetable (v1)',
        snapshot: entries.map((e) => ({ ...e })),
        createdBy: 'System Seed',
        createdAt: new Date().toISOString(),
      },
    ],
    disruptions: [],
    proposals: [],
    approvals: [],
    notifications: [],
    storageMode,
  };
}
