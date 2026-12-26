import type { Workout } from './types';
import type { Kind, Session } from '../health/types';

export type Activity = 'gym' | Kind;
/** Anything that counts as training on a day. */
export type Entry = { id: string; kind: Activity; at: number; sets: number; title: string; metres?: number };

/** Local date as a sortable key, such as 2026-12-24. */
export const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** A number that goes up by one each Monday. Built from the calendar date, so clock changes do not matter. */
export function weekNumber(t: number): number {
  const d = new Date(t);
  // 1 January 1970 was a Thursday, so shifting by three days makes weeks start on Monday.
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 + 3) / 7);
}

/** Weeks in a row with at least one workout. This week counts once you train, and does not break the streak before it ends. */
export function weekStreak(times: number[], now = Date.now()): { current: number; best: number } {
  const weeks = [...new Set(times.map(weekNumber))].sort((a, b) => a - b);
  let best = 0, run = 0, prev = NaN;
  for (const w of weeks) { run = w === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = w; }
  const have = new Set(weeks);
  let w = weekNumber(now);
  if (!have.has(w)) w--;
  let current = 0;
  while (have.has(w)) { current++; w--; }
  return { current, best };
}

/** The days of a month in rows of seven from Monday, with null for the gaps at each end. */
export function monthGrid(year: number, month: number): (number | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return cells;
}

const far = (s: Session) => (s.kind === 'swim' ? `${s.metres.toLocaleString('en-AU')} m` : `${(s.metres / 1000).toFixed(1)} km`);
export const NAMES: Record<Activity, string> = { gym: 'Gym', swim: 'Swim', run: 'Run', walk: 'Walk' };

export const entries = (workouts: Workout[], sessions: Session[]): Entry[] => [
  ...workouts.map((w): Entry => ({ id: w.id, kind: 'gym', at: w.startedAt, sets: w.exercises.reduce((n, e) => n + e.sets.length, 0), title: w.name })),
  ...sessions.map((s): Entry => ({ id: s.id, kind: s.kind, at: s.startedAt, sets: 0, title: `${NAMES[s.kind]} ${far(s)}`, metres: s.metres })),
].sort((a, b) => a.at - b.at);

export function byDay(list: Entry[]): Map<string, Entry[]> {
  const out = new Map<string, Entry[]>();
  for (const e of list) { const k = dayKey(e.at); out.set(k, [...(out.get(k) ?? []), e]); }
  return out;
}

/** Shade for a day: 0 is no training, 3 is a big day. */
export const heat = (sets: number) => (sets === 0 ? 0 : sets < 10 ? 1 : sets < 15 ? 2 : 3);
