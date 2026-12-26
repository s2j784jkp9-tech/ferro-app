import type { Draft, DraftExercise, DraftSet, Routine, SetData, Workout } from './types';
import type { Suggestion } from './review';
import { sessionsOf } from './strength';
import { uid } from './util';

export const DEFAULT_REST = 120;
const blank: SetData = { kg: null, reps: null, sec: null, m: null };
const clean = ({ kg, reps, sec, m }: SetData): SetData => ({ kg, reps, sec, m });

/** The sets from the last time an exercise was done. */
export const lastSets = (workouts: Workout[], exerciseId: string): SetData[] => sessionsOf(workouts, exerciseId).pop()?.sets ?? [];

/** Starts an exercise filled in with last time's numbers. */
export function draftExercise(exerciseId: string, count: number, rest: number, workouts: Workout[]): DraftExercise {
  const last = lastSets(workouts, exerciseId);
  const sets: DraftSet[] = Array.from({ length: Math.max(1, count) }, (_, i) => ({ ...clean(last[i] ?? last[last.length - 1] ?? blank), id: uid(), done: false }));
  return { key: uid(), exerciseId, rest, sets };
}

export function newDraft(routine: Routine | null, workouts: Workout[], now = Date.now()): Draft {
  return {
    id: uid(), routineId: routine?.id ?? null, name: routine?.name ?? 'Workout', startedAt: now,
    exercises: (routine?.exercises ?? []).map((e) => draftExercise(e.exerciseId, e.sets, e.rest, workouts)),
    answered: [], restEndsAt: null, restTotal: 0,
  };
}

const mapEx = (d: Draft, key: string, f: (e: DraftExercise) => DraftExercise): Draft => ({ ...d, exercises: d.exercises.map((e) => (e.key === key ? f(e) : e)) });

export const editSet = (d: Draft, key: string, setId: string, patch: Partial<SetData>) =>
  mapEx(d, key, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }));

/** Ticks or unticks a set. Ticking starts the rest timer. */
export function toggleSet(d: Draft, key: string, setId: string, now = Date.now()): Draft {
  let on = false, rest = 0;
  const next = mapEx(d, key, (e) => {
    rest = e.rest;
    return { ...e, sets: e.sets.map((s) => { if (s.id !== setId) return s; on = !s.done; return { ...s, done: on }; }) };
  });
  if (!on) return next;
  return rest > 0 ? { ...next, last: setId, restEndsAt: now + rest * 1000, restTotal: rest } : { ...next, last: setId };
}

export const addSet = (d: Draft, key: string) => mapEx(d, key, (e) => ({ ...e, sets: [...e.sets, { ...clean(e.sets[e.sets.length - 1] ?? blank), id: uid(), done: false }] }));
export function removeSet(d: Draft, key: string, setId: string): Draft {
  const next = mapEx(d, key, (e) => ({ ...e, sets: e.sets.filter((s) => s.id !== setId) }));
  return { ...next, exercises: next.exercises.filter((e) => e.sets.length) };
}
export const setRest = (d: Draft, key: string, rest: number) => mapEx(d, key, (e) => ({ ...e, rest }));
export const removeExercise = (d: Draft, key: string): Draft => ({ ...d, exercises: d.exercises.filter((e) => e.key !== key) });
export const addExercise = (d: Draft, exerciseId: string, workouts: Workout[]): Draft => ({ ...d, exercises: [...d.exercises, draftExercise(exerciseId, lastSets(workouts, exerciseId).length || 3, DEFAULT_REST, workouts)] });

export function move<T>(list: T[], from: number, by: number): T[] {
  const to = from + by;
  if (to < 0 || to >= list.length) return list;
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}

export const swapExercise = (d: Draft, key: string, exerciseId: string, workouts: Workout[]) =>
  mapEx(d, key, (e) => ({ ...draftExercise(exerciseId, e.sets.length, e.rest, workouts), key: e.key }));

export function answer(d: Draft, s: Suggestion, yes: boolean, workouts: Workout[]): Draft {
  let next: Draft = { ...d, answered: [...d.answered, s.id] };
  if (yes && s.kind === 'swap' && s.toId) next = swapExercise(next, s.exerciseKey, s.toId, workouts);
  if (yes && s.kind === 'trim') next = mapEx(next, s.exerciseKey, (e) => ({ ...e, sets: e.sets.slice(0, -1) }));
  return next;
}

export const doneCount = (d: Draft) => d.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
export const setCount = (d: Draft) => d.exercises.reduce((n, e) => n + e.sets.length, 0);

/** Keeps only ticked sets. */
export function finish(d: Draft, now = Date.now()): Workout {
  return {
    id: d.id, routineId: d.routineId, name: d.name, startedAt: d.startedAt, endedAt: now,
    exercises: d.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.filter((s) => s.done).map(clean) })).filter((e) => e.sets.length),
  };
}

/** The routine this workout would turn into. */
export const asRoutine = (d: Draft) => d.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.length, rest: e.rest }));
export function changed(d: Draft, r: Routine): boolean {
  return JSON.stringify(asRoutine(d)) !== JSON.stringify(r.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets, rest: e.rest })));
}
