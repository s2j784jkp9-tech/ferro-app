import { dayKey, type Activity } from '../core/calendar';
import { addDays } from '../food/math';
import type { PlanItem, Shift, ShiftKind, Shifts, Times } from './types';

export const SHIFT_NAMES: Record<ShiftKind, string> = { day: 'Day shift', late: 'Late shift', night: 'Night shift' };

export const kindOf = (start: number, end: number): ShiftKind => (end > 1560 || start >= 1080 ? 'night' : start >= 690 ? 'late' : 'day');

/** Minutes after midnight as a time, such as 5:30 pm. */
export function clockTime(min: number): string {
  const m = ((min % 1440) + 1440) % 1440, h = Math.floor(m / 60), mm = m % 60;
  return `${h % 12 || 12}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;
}
export const hours = (s: Shift) => `${clockTime(s.start)} to ${clockTime(s.end)}`;

export type CalendarEvent = { title: string; start: Date; end: Date; allDay: boolean; calendar: string };

const WORK_CALENDAR = /shift|roster|work/i;
const WORK_TITLE = /\b(shift|roster(ed)?|night|nights|evening|late|on[ -]?call|ward (call|cover))\b/i;

/** Picks the shifts out of calendar events. A calendar named Shifts, Roster or Work is trusted. Otherwise the title has to say so. */
export function readShifts(events: CalendarEvent[]): Shifts {
  const long = events.filter((e) => { const h = (e.end.getTime() - e.start.getTime()) / 3600000; return !e.allDay && h >= 4 && h <= 16; });
  const own = long.filter((e) => WORK_CALENDAR.test(e.calendar));
  const out: Shifts = {};
  for (const e of own.length ? own : long.filter((x) => WORK_TITLE.test(x.title))) {
    const day = dayKey(e.start.getTime()), start = e.start.getHours() * 60 + e.start.getMinutes(), end = start + Math.round((e.end.getTime() - e.start.getTime()) / 60000);
    const had = out[day];
    // Two parts of one split shift count as one long one.
    out[day] = had ? { kind: kindOf(Math.min(had.start, start), Math.max(had.end, end)), start: Math.min(had.start, start), end: Math.max(had.end, end) } : { kind: kindOf(start, end), start, end };
  }
  return out;
}

/** Times of day with room to train. Free days use the times you like, and work days use what fits around the shift. */
export function openings(day: string, shifts: Shifts, t: Times): number[] {
  const s = shifts[day], last = shifts[addDays(day, -1)], afterNight = last?.kind === 'night';
  // No early start straight after a late finish.
  const early = (last?.end ?? 0) <= 1260 ? [t.early] : [];
  if (!s) return afterNight ? [Math.max(t.late, 960)] : [...early, t.gym, t.late];
  if (s.kind === 'night') return afterNight ? [Math.min(1020, s.start - 210)] : [...early, t.gym, Math.min(t.late, s.start - 240)];
  if (s.kind === 'late') return afterNight ? [] : [...early, Math.max(t.early + 120, Math.min(t.gym, s.start - 180))];
  if (afterNight) return [];
  return [...early.filter((e) => s.start - e >= 135), ...(s.end <= 1200 ? [s.end + 60] : [])];
}

/** Days without work have no set times. The time kept with a session only puts the day in order. */
export const relaxed = (day: string, shifts: Shifts) => !shifts[day];
/** True when a session can happen at any time: a free day, and no time chosen for it. */
export const anyTime = (x: Pick<PlanItem, 'day' | 'set'>, shifts: Shifts) => !x.set && relaxed(x.day, shifts);

/** How far a time is from when you like to do that kind of session. Gym suits the middle of the day, and the rest suit early or late. */
export function mismatch(kind: Activity, at: number, t: Times): number {
  const off = kind === 'gym' ? Math.abs(at - t.gym) : Math.min(Math.abs(at - t.early), Math.abs(at - t.late));
  return Math.min(7, off / 40);
}

/** True when a session overlaps work, or the sleep after a night shift. */
export function clashes(day: string, at: number, shifts: Shifts): boolean {
  const s = shifts[day], last = shifts[addDays(day, -1)];
  return (!!s && at + 75 > s.start - 30 && at < s.end + 15) || (!!last && last.kind === 'night' && at < last.end - 1440 + 360);
}

/** The first session with a set time on the day after this one. */
export const firstNext = (day: string, items: PlanItem[], shifts: Shifts): number | undefined => { const l = items.filter((i) => i.day === addDays(day, 1) && !i.skipped && !i.done && !anyTime(i, shifts)).map((i) => i.at); return l.length ? Math.min(...l) : undefined; };

/** When to go to bed, early enough for work or a session the next morning. Null when you work that night. */
export function bedtime(day: string, shifts: Shifts, sleepGoal: number, firstSession?: number): number | null {
  if (shifts[day]?.kind === 'night') return null;
  const next = shifts[addDays(day, 1)];
  const usual = next?.kind === 'day' ? next.start - 75 : next?.kind === 'late' ? 480 : 420;
  const wake = firstSession == null ? usual : Math.min(usual, firstSession - 30);
  return Math.max(wake + 1440 - sleepGoal - 15, (shifts[day]?.end ?? 0) + 60);
}
