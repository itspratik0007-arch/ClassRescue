import { ChangeDetail, StudentNotification, TimeSlotId } from '@/lib/types/domain';

const FRIENDLY_SLOT: Record<TimeSlotId, string> = {
  '10-11': '10 AM to 11 AM',
  '11-12': '11 AM to 12 PM',
  '12-1': '12 PM to 1 PM',
};

/**
 * Generates concise, WhatsApp-ready student notices for each approved change.
 */
export function generateStudentNotices(
  disruptionId: string,
  versionNumber: number,
  changes: ChangeDetail[]
): StudentNotification[] {
  const now = new Date().toISOString();

  return changes.map((change, idx) => {
    const origSlot = FRIENDLY_SLOT[change.original.timeSlot];
    const newSlot = FRIENDLY_SLOT[change.proposed.timeSlot];
    const roomLabel =
      change.proposed.roomName.toLowerCase().includes('lab')
        ? change.proposed.roomName
        : `Room ${change.proposed.roomName}`;

    const lines: string[] = [`Notice for ${change.className}:`];

    if (
      change.changeTypes.includes('faculty') &&
      !change.changeTypes.includes('time_slot') &&
      !change.changeTypes.includes('room')
    ) {
      lines.push(
        `Today's ${change.subjectName} lecture scheduled from ${origSlot} will be conducted by ${change.proposed.facultyName} sir instead of ${change.original.facultyName} sir.`
      );
      lines.push(`The classroom remains unchanged: ${roomLabel}.`);
    } else if (change.changeTypes.includes('time_slot')) {
      lines.push(
        `Today's ${change.subjectName} session (${origSlot}) has been rescheduled to ${newSlot} in ${roomLabel} with ${change.proposed.facultyName} sir.`
      );
    } else {
      lines.push(
        `Update for today's ${change.subjectName} lecture (${newSlot}): Faculty: ${change.proposed.facultyName} sir | Venue: ${roomLabel}.`
      );
    }

    lines.push(`[Timetable v${versionNumber}]`);

    return {
      id: `notif-${Date.now()}-${idx}`,
      disruptionId,
      timetableVersionNumber: versionNumber,
      className: change.className,
      message: lines.join('\n'),
      createdAt: now,
    };
  });
}
