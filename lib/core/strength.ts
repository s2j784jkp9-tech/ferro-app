import type { Exercise, SetData, Workout } from './types';
import { daysAgo, num } from './util';

/** Estimated one-rep max (Epley). Above 12 reps the formula runs high, so reps are capped there. */
export function e1rm(kg: number | null, reps: number | null): number {
  if (!kg || !reps || kg <= 0 || reps <= 0) return 0;
  return reps === 1 ? kg : kg * (1 + Math.min(reps, 12) / 30);
}

export type Session = { workoutId: string; at: number; sets: SetData[] };

/** Every time an exercise was done, oldest first. */
export function sessionsOf(workouts: Workout[], exerciseId: string): Session[] {
  return workouts
    .flatMap((w) => w.exercises.filter((e) => e.exerciseId === exerciseId && e.sets.length).map((e) => ({ workoutId: w.id, at: w.startedAt, sets: e.sets })))
    .sort((a, b) => a.at - b.at);
}

export const best1rm = (sets: SetData[]) => Math.max(0, ...sets.map((s) => e1rm(s.kg, s.reps)));
export const heaviest = (sets: SetData[]) => Math.max(0, ...sets.filter((s) => (s.reps ?? 0) > 0).map((s) => s.kg ?? 0));
export const lightest = (sets: SetData[]) => Math.min(Infinity, ...sets.filter((s) => (s.reps ?? 0) > 0 && s.kg != null).map((s) => s.kg!));
export const volume = (sets: SetData[]) => sets.reduce((t, s) => t + (s.kg ?? 0) * (s.reps ?? 0), 0);

export type Record = { exerciseId: string; kind: 'weight' | '1rm' | 'assist'; value: number; before: number };

/** Records set in one workout, compared with everything before it. A first attempt is not a record. */
export function recordsIn(workout: Workout, all: Workout[], ex: (id: string) => Exercise | undefined): Record[] {
  const out: Record[] = [];
  for (const id of new Set(workout.exercises.map((e) => e.exerciseId))) {
    const e = ex(id);
    if (!e || e.muscle === 'Cardio') continue;
    const now = workout.exercises.filter((x) => x.exerciseId === id).flatMap((x) => x.sets);
    const past = sessionsOf(all.filter((w) => w.startedAt < workout.startedAt), id).flatMap((s) => s.sets);
    if (!past.length) continue;
    if (e.assisted) {
      const a = lightest(now), b = lightest(past);
      if (Number.isFinite(a) && a < b) out.push({ exerciseId: id, kind: 'assist', value: a, before: b });
      continue;
    }
    if (heaviest(now) > heaviest(past)) out.push({ exerciseId: id, kind: 'weight', value: heaviest(now), before: heaviest(past) });
    if (best1rm(now) > best1rm(past) + 0.05) out.push({ exerciseId: id, kind: '1rm', value: best1rm(now), before: best1rm(past) });
  }
  return out;
}

const STEP = { Barbell: 2.5, Dumbbell: 2, Cable: 2.5, Machine: 5, Bodyweight: 2.5, Cardio: 0, Other: 2.5 };

/** The next weight up: one the person has used on this exercise if it is a small jump, else the usual step. */
export function nextWeight(e: Exercise, kg: number, sessions: Session[]): number {
  const used = sessions.flatMap((s) => s.sets).map((s) => s.kg ?? 0).filter((k) => k > kg && k <= Math.max(kg * 1.08, kg + 2.5));
  return used.length ? Math.min(...used) : kg + STEP[e.equipment];
}

/** One plain line of advice under the exercise name. */
export function advice(e: Exercise, sessions: Session[], now = Date.now()): string {
  if (e.muscle === 'Cardio') return sessions.length ? '' : 'First time in this app.';
  const last = sessions[sessions.length - 1];
  if (!last) return 'First time. Start light and find a weight you can control.';
  const gap = daysAgo(last.at, now);
  if (gap > 28) return `${Math.round(gap / 7)} weeks since last time. Start at or below that weight.`;
  if (e.assisted) return 'Less help from the machine is harder. Lower it when the reps feel easy.';
  const top = heaviest(last.sets);
  if (!top) return '';
  const atTop = last.sets.filter((s) => s.kg === top);
  const reps = sessions.slice(-3).flatMap((s) => s.sets).map((s) => s.reps ?? 0).filter(Boolean);
  // The rep target is the number this person usually works to.
  const counts = new Map<number, number>();
  reps.forEach((r) => counts.set(r, (counts.get(r) ?? 0) + 1));
  const target = Math.max(6, [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 8);
  if (atTop.length >= 2 && atTop.every((s) => (s.reps ?? 0) >= target)) return `${target} reps on ${atTop.length} sets at ${num(top)} kg. Try ${num(nextWeight(e, top, sessions))} kg.`;
  if (atTop.some((s) => (s.reps ?? 0) < target)) return `Get ${target} reps at ${num(top)} kg before adding weight.`;
  return `Try ${num(top)} kg for a second set today.`;
}
