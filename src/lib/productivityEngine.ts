export type KanbanColumnId = 'backlog' | 'in_progress' | 'review' | 'done';
export type KanbanPriority = 'low' | 'medium' | 'high';

export interface KanbanChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface KanbanCard {
  id: string;
  column: KanbanColumnId;
  title: string;
  priority: KanbanPriority;
  dueDate: string;
  checklist: KanbanChecklistItem[];
}

export interface HabitItem {
  id: string;
  name: string;
  completedDates: string[]; // YYYY-MM-DD
}

export interface DailyTask {
  id: string;
  title: string;
  done: boolean;
}

export interface MeetingSlot {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function getLastNDaysKeys(days = 30, fromDate = new Date()): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(fromDate);
    d.setDate(d.getDate() - i);
    keys.push(toIsoDateKey(d));
  }
  return keys;
}

export function computeCurrentStreak(completedDates: readonly string[], fromDate = new Date()): number {
  const set = new Set(completedDates);
  let streak = 0;
  const cursor = new Date(fromDate);
  // Allow continuing streak if today is not yet checked off by starting at yesterday if needed
  if (!set.has(toIsoDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (set.has(toIsoDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function buildMeetingMarkdown(
  title: string,
  timezone: string,
  slots: readonly MeetingSlot[]
): string {
  if (slots.length === 0) return `### ${title || 'Availability'}\n_No time slots selected._`;
  const lines = [
    `### ${title || 'Available Meeting Times'}`,
    `Timezone: ${timezone || 'Local'}`,
    '',
    ...slots.map((s) => `- **${s.date}** · ${s.startTime} – ${s.endTime}`),
  ];
  return lines.join('\n');
}

function formatIcsStamp(dateStr: string, timeStr: string): string {
  const cleanDate = dateStr.replace(/-/g, '');
  const [hh = '09', mm = '00'] = timeStr.split(':');
  return `${cleanDate}T${pad2(Number(hh))}${pad2(Number(mm))}00`;
}

function escapeIcsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

export function buildIcsCalendarInvite(options: {
  title: string;
  description?: string;
  location?: string;
  slots: readonly MeetingSlot[];
}): string {
  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DropPress//Offline Scheduler//EN',
    'CALSCALE:GREGORIAN',
  ];

  options.slots.forEach((slot, idx) => {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:droppress-${slot.date}-${idx}-${nowStamp}@local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${formatIcsStamp(slot.date, slot.startTime)}`);
    lines.push(`DTEND:${formatIcsStamp(slot.date, slot.endTime)}`);
    lines.push(`SUMMARY:${escapeIcsText(options.title || 'Meeting Slot')}`);
    if (options.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(options.description)}`);
    }
    if (options.location) {
      lines.push(`LOCATION:${escapeIcsText(options.location)}`);
    }
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function validateImportedKanban(raw: unknown): KanbanCard[] {
  if (!Array.isArray(raw)) throw new Error('Kanban JSON must be an array of cards.');
  const validCols = new Set<KanbanColumnId>(['backlog', 'in_progress', 'review', 'done']);
  const validPriorities = new Set<KanbanPriority>(['low', 'medium', 'high']);

  return raw
    .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === 'object'))
    .map((row, idx) => ({
      id: typeof row.id === 'string' && row.id ? row.id : `card-${Date.now()}-${idx}`,
      column: validCols.has(row.column as KanbanColumnId)
        ? (row.column as KanbanColumnId)
        : 'backlog',
      title: typeof row.title === 'string' && row.title.trim() ? row.title.trim() : 'Untitled task',
      priority: validPriorities.has(row.priority as KanbanPriority)
        ? (row.priority as KanbanPriority)
        : 'medium',
      dueDate: typeof row.dueDate === 'string' ? row.dueDate : '',
      checklist: Array.isArray(row.checklist)
        ? row.checklist
            .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
            .map((c, cIdx) => ({
              id: typeof c.id === 'string' ? c.id : `chk-${idx}-${cIdx}`,
              text: typeof c.text === 'string' ? c.text : '',
              done: Boolean(c.done),
            }))
        : [],
    }));
}
