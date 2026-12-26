import type { Exercise, Routine, Workout } from '../core/types';
import { best1rm, sessionsOf } from '../core/strength';
import { addDays } from '../food/math';
import type { Meal } from '../food/types';
import type { Session } from '../health/types';
import { bedtime, clockTime } from './shifts';
import type { PlanItem, Shifts } from './types';

/** Usual meal times for a day, moved around the shift. */
export function mealTimes(day: string, shifts: Shifts): Partial<Record<Meal, number>> {
  const s = shifts[day], afterNight = shifts[addDays(day, -1)]?.kind === 'night';
  if (afterNight) return { Breakfast: 870, Dinner: 1140 };
  if (s?.kind === 'day') return { Breakfast: Math.max(300, s.start - 45), Lunch: 750, Dinner: Math.max(1140, s.end + 60) };
  if (s?.kind === 'late') return { Breakfast: 510, Lunch: Math.min(720, s.start - 60), Dinner: 1080 };
  return { Breakfast: 480, Lunch: 750, Dinner: 1140 };
}

export { bedtime };

export type Lift = { id: string; name: string; now: number; before: number; held: boolean };
/** The big lifts in your routines, and whether the last six weeks are within 5% of the best in the months before. */
export function holding(workouts: Workout[], routines: Routine[], find: (id: string) => Exercise | undefined, now = Date.now()): Lift[] {
  const DAY = 86400000, ids = new Set(routines.flatMap((r) => r.exercises.map((e) => e.exerciseId))), out: Lift[] = [];
  for (const id of ids) {
    const e = find(id);
    if (!e || e.assisted || !e.compound) continue;
    const s = sessionsOf(workouts, id).filter((x) => x.at > now - 180 * DAY), recent = s.filter((x) => x.at > now - 42 * DAY), before = s.filter((x) => x.at <= now - 42 * DAY);
    if (recent.length < 1 || before.length < 2) continue;
    const a = Math.max(...recent.map((x) => best1rm(x.sets))), b = Math.max(...before.map((x) => best1rm(x.sets)));
    if (!a || !b) continue;
    out.push({ id, name: e.name, now: a, before: b, held: a >= b * 0.95 });
  }
  return out;
}

/** About how many minutes a session takes, from the last few times you did it. */
export function lengthOf(x: Pick<PlanItem, 'kind' | 'name' | 'metres'>, workouts: Workout[], sessions: Session[]): number {
  const mid = (a: number[]) => [...a].sort((p, q) => p - q)[Math.floor(a.length / 2)];
  if (x.kind === 'gym') {
    const past = workouts.filter((w) => w.name === x.name).slice(0, 5).map((w) => (w.endedAt - w.startedAt) / 60000);
    return past.length ? Math.min(150, Math.max(30, Math.round(mid(past) / 5) * 5)) : 60;
  }
  const past = sessions.filter((s) => s.kind === x.kind && s.metres > 0).slice(0, 5).map((s) => s.seconds / s.metres);
  const per = past.length ? mid(past) : { swim: 1.6, run: 0.4, walk: 0.7 }[x.kind];
  return Math.min(240, Math.max(15, Math.round(((x.metres ?? 3000) * per) / 300) * 5));
}

/** What a session at this time would run into, in a few words. Meals stay where they are. */
export function overlap(day: string, at: number, length: number, shifts: Shifts, meals: Partial<Record<Meal, number>>, others: { name: string; at: number; length: number }[]): string {
  const s = shifts[day], last = shifts[addDays(day, -1)], end = at + length;
  if ((s && at < s.end && end > s.start) || (last && at < last.end - 1440)) return 'Overlaps your shift';
  const o = others.find((x) => at < x.at + x.length && end > x.at);
  if (o) return `Overlaps ${o.name}`;
  // A few minutes either way is close enough.
  const m = (Object.keys(meals) as Meal[]).find((k) => meals[k] != null && at < meals[k]! + 30 && end > meals[k]! + 10);
  return m ? `Overlaps ${m.toLowerCase()} at ${clockTime(meals[m]!)}` : '';
}
