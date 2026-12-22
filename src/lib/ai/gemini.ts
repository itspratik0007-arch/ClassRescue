import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import {
  ExtractedDisruption,
  ModificationConstraint,
  TimeSlotId,
} from '@/lib/types/domain';

const ExtractedDisruptionSchema = z.object({
  disruptionType: z.enum([
    'leave',
    'room_unavailable',
    'lab_failure',
    'late_arrival',
    'reschedule',
    'other',
  ]),
  unavailableResource: z.string(),
  resourceCategory: z.enum(['faculty', 'room', 'lab', 'lecture']),
  startTime: z.string(),
  endTime: z.string(),
  affectedDate: z.string(),
  affectedPeriods: z.array(z.enum(['10-11', '11-12', '12-1'])),
  additionalConstraints: z.array(z.string()),
  needsClarification: z.boolean(),
  clarificationQuestion: z.string().optional(),
  confidence: z.number().min(0).max(1),
});

const ModificationConstraintSchema = z.object({
  excludeFacultyNames: z.array(z.string()).optional(),
  excludeRoomNames: z.array(z.string()).optional(),
  preferTimeSlot: z.enum(['10-11', '11-12', '12-1']).optional(),
  preferFacultyName: z.string().optional(),
  preferRoomName: z.string().optional(),
});

const KNOWN_FACULTY = ['Patil', 'Kulkarni', 'Joshi', 'Deshmukh'];
const KNOWN_ROOMS = ['301', '302', '303', 'Lab 1', 'Lab 2'];

/**
 * Deterministic NLP fallback used when GEMINI_API_KEY is not configured or offline.
 */
export function fallbackExtractDisruption(rawInput: string): ExtractedDisruption {
  const text = rawInput.trim();
  const lower = text.toLowerCase();
  const today = new Date().toISOString().split('T')[0];

  // Detect resource
  let unavailableResource = '';
  let resourceCategory: ExtractedDisruption['resourceCategory'] = 'faculty';
  let disruptionType: ExtractedDisruption['disruptionType'] = 'leave';

  for (const fac of KNOWN_FACULTY) {
    if (lower.includes(fac.toLowerCase())) {
      unavailableResource = fac;
      resourceCategory = 'faculty';
      break;
    }
  }

  if (!unavailableResource) {
    for (const room of KNOWN_ROOMS) {
      if (lower.includes(room.toLowerCase())) {
        unavailableResource = room;
        resourceCategory = room.toLowerCase().includes('lab') ? 'lab' : 'room';
        disruptionType = room.toLowerCase().includes('lab')
          ? 'lab_failure'
          : 'room_unavailable';
        break;
      }
    }
  }

  if (lower.includes('late')) {
    disruptionType = 'late_arrival';
  } else if (lower.includes('reschedul')) {
    disruptionType = 'reschedule';
  } else if (lower.includes('pc') || lower.includes('computer') || lower.includes('down')) {
    if (resourceCategory === 'lab') disruptionType = 'lab_failure';
  }

  // Detect time periods
  const periods: TimeSlotId[] = [];
  let startTime = 'Unspecified';
  let endTime = 'Unspecified';

  if (
    lower.includes('today') ||
    lower.includes('whole day') ||
    lower.includes('all day') ||
    lower.includes('not working') ||
    lower.includes('down')
  ) {
    periods.push('10-11', '11-12', '12-1');
    startTime = '10:00 AM';
    endTime = '1:00 PM';
  } else if (lower.includes('after 11') || lower.includes('post eleven') || lower.includes('post 11')) {
    periods.push('11-12', '12-1');
    startTime = '11:00 AM';
    endTime = '1:00 PM';
  } else if (lower.includes('after 12') || lower.includes('post 12')) {
    periods.push('12-1');
    startTime = '12:00 PM';
    endTime = '1:00 PM';
  } else if (lower.includes('10') && lower.includes('12')) {
    periods.push('10-11', '11-12');
    startTime = '10:00 AM';
    endTime = '12:00 PM';
  } else if (lower.includes('11') && (lower.includes('1') || lower.includes('13'))) {
    periods.push('11-12', '12-1');
    startTime = '11:00 AM';
    endTime = '1:00 PM';
  } else if (lower.includes('10')) {
    periods.push('10-11');
    startTime = '10:00 AM';
    endTime = '11:00 AM';
  } else if (lower.includes('11')) {
    periods.push('11-12');
    startTime = '11:00 AM';
    endTime = '12:00 PM';
  } else if (lower.includes('12')) {
    periods.push('12-1');
    startTime = '12:00 PM';
    endTime = '1:00 PM';
  }

  // Ambiguity check: never invent missing time or resource!
  if (!unavailableResource) {
    return {
      disruptionType: 'other',
      unavailableResource: '',
      resourceCategory: 'faculty',
      startTime: 'Unspecified',
      endTime: 'Unspecified',
      affectedDate: today,
      affectedPeriods: [],
      additionalConstraints: [],
      needsClarification: true,
      clarificationQuestion:
        'Which faculty member, classroom, or laboratory is affected by this disruption?',
      confidence: 0.3,
      extractionSource: 'fallback',
    };
  }

  if (periods.length === 0) {
    return {
      disruptionType,
      unavailableResource,
      resourceCategory,
      startTime: 'Unspecified',
      endTime: 'Unspecified',
      affectedDate: today,
      affectedPeriods: [],
      additionalConstraints: [],
      needsClarification: true,
      clarificationQuestion: `For which time period is ${unavailableResource} unavailable? (e.g., "after 11", "10 to 12", or "all day")`,
      confidence: 0.55,
      extractionSource: 'fallback',
    };
  }

  return {
    disruptionType,
    unavailableResource,
    resourceCategory,
    startTime,
    endTime,
    affectedDate: today,
    affectedPeriods: periods,
    additionalConstraints: [],
    needsClarification: false,
    confidence: 0.9,
    extractionSource: 'fallback',
  };
}

/**
 * Extracts structured disruption info using Google Gemini API with strict Zod validation.
 * Falls back gracefully if GEMINI_API_KEY is missing.
 */
export async function extractDisruptionWithAI(
  rawInput: string
): Promise<ExtractedDisruption> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return fallbackExtractDisruption(rawInput);
  }

  const today = new Date().toISOString().split('T')[0];

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `Extract structured timetable disruption details from the coordinator's message.
Available timetable slots are ONLY: "10-11" (10:00 AM - 11:00 AM), "11-12" (11:00 AM - 12:00 PM), "12-1" (12:00 PM - 1:00 PM).
Known faculty: ${KNOWN_FACULTY.join(', ')}.
Known rooms/labs: ${KNOWN_ROOMS.join(', ')}.
Current date: ${today}.

Rules:
- NEVER invent missing time periods or resources.
- If the time period is missing (e.g. "Patil sir is unavailable"), set needsClarification=true and ask a clear clarificationQuestion.
- "after 11" or "post eleven" means ["11-12", "12-1"] (startTime "11:00 AM", endTime "1:00 PM").
- "today" or "not working today" or "down today" means all slots ["10-11", "11-12", "12-1"].

Coordinator message: "${rawInput}"`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            disruptionType: {
              type: Type.STRING,
              enum: [
                'leave',
                'room_unavailable',
                'lab_failure',
                'late_arrival',
                'reschedule',
                'other',
              ],
            },
            unavailableResource: { type: Type.STRING },
            resourceCategory: {
              type: Type.STRING,
              enum: ['faculty', 'room', 'lab', 'lecture'],
            },
            startTime: { type: Type.STRING },
            endTime: { type: Type.STRING },
            affectedDate: { type: Type.STRING },
            affectedPeriods: {
              type: Type.ARRAY,
              items: { type: Type.STRING, enum: ['10-11', '11-12', '12-1'] },
            },
            additionalConstraints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            needsClarification: { type: Type.BOOLEAN },
            clarificationQuestion: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
          },
          required: [
            'disruptionType',
            'unavailableResource',
            'resourceCategory',
            'startTime',
            'endTime',
            'affectedDate',
            'affectedPeriods',
            'additionalConstraints',
            'needsClarification',
            'confidence',
          ],
        },
      },
    });

    const text = response.text;
    if (!text) {
      return fallbackExtractDisruption(rawInput);
    }

    const parsed = ExtractedDisruptionSchema.safeParse(JSON.parse(text));
    if (!parsed.success) {
      return fallbackExtractDisruption(rawInput);
    }

    return {
      ...parsed.data,
      extractionSource: 'gemini',
    };
  } catch {
    return fallbackExtractDisruption(rawInput);
  }
}

/**
 * Parses a coordinator's natural-language modification request (e.g. "Try another faculty member").
 */
export async function parseModificationInstruction(
  instruction: string,
  currentAssignedFaculty: string[],
  currentAssignedRooms: string[]
): Promise<ModificationConstraint> {
  const lower = instruction.toLowerCase();
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Parse this timetable modification instruction into structured constraints.
Currently proposed faculty: ${currentAssignedFaculty.join(', ')}
Currently proposed rooms: ${currentAssignedRooms.join(', ')}
Known faculty: ${KNOWN_FACULTY.join(', ')}
Known rooms: ${KNOWN_ROOMS.join(', ')}
Valid time slots: "10-11", "11-12", "12-1".
Instruction: "${instruction}"`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              excludeFacultyNames: { type: Type.ARRAY, items: { type: Type.STRING } },
              excludeRoomNames: { type: Type.ARRAY, items: { type: Type.STRING } },
              preferTimeSlot: { type: Type.STRING, enum: ['10-11', '11-12', '12-1'] },
              preferFacultyName: { type: Type.STRING },
              preferRoomName: { type: Type.STRING },
            },
          },
        },
      });
      if (response.text) {
        const parsed = ModificationConstraintSchema.safeParse(JSON.parse(response.text));
        if (parsed.success) {
          return { ...parsed.data, rawInstruction: instruction };
        }
      }
    } catch {
      // Fall through to deterministic parser
    }
  }

  const constraint: ModificationConstraint = { rawInstruction: instruction };
  if (lower.includes('another faculty') || lower.includes('different faculty') || lower.includes('other teacher')) {
    constraint.excludeFacultyNames = currentAssignedFaculty;
  }
  if (lower.includes('another room') || lower.includes('different room')) {
    constraint.excludeRoomNames = currentAssignedRooms;
  }
  if (lower.includes('10-11') || lower.includes('10 to 11')) constraint.preferTimeSlot = '10-11';
  if (lower.includes('11-12') || lower.includes('11 to 12')) constraint.preferTimeSlot = '11-12';
  if (lower.includes('12-1') || lower.includes('12 to 1')) constraint.preferTimeSlot = '12-1';

  for (const fac of KNOWN_FACULTY) {
    if (lower.includes(fac.toLowerCase()) && !lower.includes('not ' + fac.toLowerCase())) {
      constraint.preferFacultyName = fac;
    }
  }
  for (const room of KNOWN_ROOMS) {
    if (lower.includes(room.toLowerCase())) {
      constraint.preferRoomName = room;
    }
  }

  return constraint;
}
