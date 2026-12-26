import { dayKey, type Entry } from '../core/calendar';
import { mondayOf, track, weekDays, type Row } from './build';
import type { WeekPlan } from './types';

export type Logged = Entry & { day: string };
export const byDate = (list: Entry[]): Logged[] => list.map((e) => ({ ...e, day: dayKey(e.at) }));
export const weekKey = (monday: string) => `week-${monday}`;
export const takenKey = (day: string) => `taken-${day}`;

/** The week a day is in: its plan, if there is one, matched with what was logged. */
export function weekOf(docs: Record<string, unknown>, log: Logged[], day: string, today: string): { monday: string; days: string[]; plan: WeekPlan | null; rows: Row[]; extra: Logged[] } {
  const monday = mondayOf(day), days = weekDays(monday), plan = (docs[weekKey(monday)] as WeekPlan | undefined) ?? null;
  return { monday, days, plan, ...track(plan?.items ?? [], log, days, today, plan?.approvedAt ?? 0) };
}
export const dayOf = (r: Row) => (r.entry ? (r.entry as Logged).day : r.item.day);
