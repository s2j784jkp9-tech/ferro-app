import type { Draft, Exercise, Muscle, SetData, Workout } from './types';
import { best1rm, sessionsOf } from './strength';
import { plural } from './util';

const DAY = 86400000;
/** Weekly sets for one muscle above which the app speaks up. */
export const HIGH_SETS = 20;
/** A jump over the usual week that is worth flagging, once the week is not tiny. */
export const SPIKE = 1.6;
export const SPIKE_MIN = 12;
/** Sessions without a new best before a change of exercise is worth trying. */
export const STALL_SESSIONS = 5;
export const STALL_WINDOW = 120;

export type Suggestion = {
  id: string;
  kind: 'swap' | 'trim';
  exerciseKey: string;
  toId?: string;
  title: string;
  reason: string;
  yes: string;
  no: string;
};

type Find = (id: string) => Exercise | undefined;

/** Sets per muscle between two times. A set counts fully for its main muscle and half for the others. */
export function setsByMuscle(workouts: Workout[], find: Find, from: number, to: number): Map<Muscle, number> {
  const out = new Map<Muscle, number>();
  const add = (m: Muscle, n: number) => out.set(m, (out.get(m) ?? 0) + n);
  for (const w of workouts) {
    if (w.startedAt < from || w.startedAt >= to) continue;
    for (const x of w.exercises) {
      const e = find(x.exerciseId);
      if (!e || e.muscle === 'Cardio' || e.muscle === 'Other') continue;
      add(e.muscle, x.sets.length);
      e.secondary.forEach((m) => add(m, x.sets.length / 2));
    }
  }
  return out;
}

/** Sets per muscle in one workout, or in a routine as it is planned. */
export function setsIn(list: { exerciseId: string; sets: SetData[] | number }[], find: Find): Map<Muscle, number> {
  const exercises = list.map((e) => ({ exerciseId: e.exerciseId, sets: typeof e.sets === 'number' ? Array.from({ length: e.sets }, () => ({ kg: null, reps: null, sec: null, m: null })) : e.sets }));
  return setsByMuscle([{ id: '', routineId: null, name: '', startedAt: 0, endedAt: 0, exercises }], find, 0, 1);
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Picks a replacement: one the person has done before if possible, then the closest match. */
export function alternative(from: Exercise, all: Exercise[], workouts: Workout[], taken: Set<string>, want: Muscle, avoid?: Muscle): Exercise | undefined {
  const done = new Map<string, number>();
  workouts.forEach((w) => w.exercises.forEach((e) => done.set(e.exerciseId, (done.get(e.exerciseId) ?? 0) + 1)));
  const score = (e: Exercise) => (done.has(e.id) ? 100 + Math.min(20, done.get(e.id)!) : 0) + (e.equipment === from.equipment ? 5 : 0);
  return all
    .filter((e) => e.id !== from.id && !taken.has(e.id) && e.muscle === want && e.compound === from.compound && !e.assisted && !(avoid && e.secondary.includes(avoid)))
    .sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name))[0];
}

/** Looks at the workout in progress and returns at most one change worth making. */
export function review(draft: Draft, workouts: Workout[], all: Exercise[], now = Date.now()): Suggestion | null {
  const map = new Map(all.map((e) => [e.id, e]));
  const find: Find = (id) => map.get(id);
  const taken = new Set(draft.exercises.map((e) => e.exerciseId));
  const untouched = draft.exercises.filter((e) => !e.sets.some((s) => s.done));
  // Each kind of suggestion is made once per workout, so one answer does not lead to another question.
  const asked = (kind: string) => draft.answered.some((id) => id.startsWith(kind + ':'));

  const today: Workout = { id: 'today', routineId: null, name: '', startedAt: now, endedAt: now, exercises: draft.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets })) };
  const week = setsByMuscle([...workouts, today], find, now - 7 * DAY, now + 1);
  const before = setsByMuscle(workouts, find, now - 35 * DAY, now - 7 * DAY);
  // Compare with weeks that had training in them, so a quiet month does not make a normal week look high.
  const trained = new Set(workouts.filter((w) => w.startedAt >= now - 35 * DAY && w.startedAt < now - 7 * DAY).map((w) => Math.floor((now - w.startedAt) / (7 * DAY)))).size;

  // 1. Too much for one muscle this week.
  if (!asked('load')) for (const [muscle, sets] of [...week].sort((a, b) => b[1] - a[1])) {
    const usual = (before.get(muscle) ?? 0) / Math.max(1, trained);
    const high = sets > HIGH_SETS;
    const spike = usual >= 4 && sets >= SPIKE_MIN && sets > usual * SPIKE;
    if (!high && !spike) continue;
    const target = [...untouched].reverse().find((e) => find(e.exerciseId)?.muscle === muscle);
    if (!target) continue;
    const from = find(target.exerciseId)!;
    const id = `load:${muscle}`;
    const n = Math.round(sets);
    const reason = high ? `This workout takes ${lower(muscle)} to ${n} sets this week.` : `This workout takes ${lower(muscle)} to ${n} sets this week. You usually do about ${Math.round(usual)}.`;
    // Move the work to the least-used muscle this workout already trains.
    const others = [...new Set(draft.exercises.map((e) => find(e.exerciseId)?.muscle))].filter((m): m is Muscle => !!m && m !== muscle && m !== 'Cardio' && m !== 'Other');
    others.sort((a, b) => (week.get(a) ?? 0) - (week.get(b) ?? 0));
    for (const m of others) {
      const to = alternative(from, all, workouts, taken, m, muscle);
      // Only move to something they already know. Otherwise one set fewer is the simpler change.
      if (to && workouts.some((w) => w.exercises.some((x) => x.exerciseId === to.id))) return { id, kind: 'swap', exerciseKey: target.key, toId: to.id, title: `Swap ${from.name} for ${to.name}?`, reason, yes: 'Swap it', no: 'Keep mine' };
    }
    if (target.sets.length > 1) return { id, kind: 'trim', exerciseKey: target.key, title: `Drop a set of ${from.name}?`, reason, yes: 'Drop a set', no: 'Keep mine' };
  }

  // 2. An exercise that has stopped improving.
  if (!asked('stall')) for (const t of untouched) {
    const e = find(t.exerciseId);
    if (!e || e.muscle === 'Cardio' || e.assisted) continue;
    const id = `stall:${e.id}`;
    const s = sessionsOf(workouts, e.id).filter((x) => x.at > now - STALL_WINDOW * DAY);
    if (s.length < STALL_SESSIONS + 3) continue;
    const recent = Math.max(...s.slice(-STALL_SESSIONS).map((x) => best1rm(x.sets)));
    const earlier = Math.max(...s.slice(0, -STALL_SESSIONS).map((x) => best1rm(x.sets)));
    if (!earlier || recent > earlier) continue;
    const to = alternative(e, all, workouts, taken, e.muscle);
    if (to) return { id, kind: 'swap', exerciseKey: t.key, toId: to.id, title: `Swap ${e.name} for ${to.name}?`, reason: `No new best in your last ${plural(STALL_SESSIONS, 'session')}. A change can help, and it works the same muscle.`, yes: 'Swap it', no: 'Keep mine' };
  }
  return null;
}
