import type { Draft, DraftExercise, DraftSet, Exercise, SetData } from './types';
import { num, plural } from './util';

/** A set as the lock screen shows it. Swift reads the same fields in modules/ferro-live/ios/LiveWorkout.swift. */
export type LiveSet = { id: string; exercise: string; label: string; load: string; ready: boolean; rest: number };
export type LiveWorkout = { id: string; name: string; done: number; total: number; restEndsAt: number | null; restTotal: number; queue: LiveSet[] };
/** A set ticked on the lock screen. */
export type LiveTick = { workout: string; set: string; at: number };

export const canTick = (s: SetData, cardio: boolean) => (cardio ? s.sec != null || s.m != null : s.reps != null && s.reps > 0);

export function setText(s: SetData | undefined, cardio: boolean, assisted = false): string {
  if (!s) return '';
  if (cardio) return [s.m ? `${num(s.m / 1000)} km` : '', s.sec ? `${Math.round(s.sec / 60)} min` : ''].filter(Boolean).join(', ');
  return s.reps == null ? '' : s.kg == null ? plural(s.reps, 'rep') : `${num(s.kg)} kg${assisted ? ' help' : ''} × ${s.reps}`;
}

/** The workout for the lock screen. Sets to do start with the exercise you ticked last, then follow the list and come back to any you left. */
export function liveWorkout(d: Draft, find: (id: string) => Exercise | undefined): LiveWorkout {
  const from = Math.max(0, d.exercises.findIndex((e) => e.sets.some((s) => s.id === d.last)));
  const order = [...d.exercises.slice(from), ...d.exercises.slice(0, from)], sets = d.exercises.flatMap((e) => e.sets);
  const show = (e: DraftExercise, s: DraftSet, i: number): LiveSet => {
    const x = find(e.exerciseId), cardio = x?.muscle === 'Cardio', ready = canTick(s, cardio);
    return { id: s.id, exercise: x?.name ?? 'Exercise', label: `Set ${i + 1} of ${e.sets.length}`, load: ready ? setText(s, cardio, x?.assisted) : `add ${cardio ? 'time' : 'reps'} in Ferro`, ready, rest: e.rest };
  };
  return {
    id: d.id, name: d.name, done: sets.filter((s) => s.done).length, total: sets.length, restEndsAt: d.restEndsAt, restTotal: d.restTotal,
    queue: order.flatMap((e) => e.sets.flatMap((s, i) => (s.done ? [] : [show(e, s, i)]))),
  };
}

/** Adds sets ticked on the lock screen. It only ever ticks, so adding the same one twice changes nothing. */
export function addTicks(d: Draft, ticks: LiveTick[], now = Date.now()): Draft {
  let next = d;
  for (const t of ticks) {
    const e = t.workout === d.id ? next.exercises.find((x) => x.sets.some((s) => s.id === t.set && !s.done)) : undefined;
    if (!e) continue;
    const ends = t.at + e.rest * 1000;
    next = {
      ...next, last: t.set, exercises: next.exercises.map((x) => (x !== e ? x : { ...x, sets: x.sets.map((s) => (s.id === t.set ? { ...s, done: true } : s)) })),
      ...(e.rest > 0 ? (ends > now ? { restEndsAt: ends, restTotal: e.rest } : { restEndsAt: null, restTotal: 0 }) : {}),
    };
  }
  return next;
}
