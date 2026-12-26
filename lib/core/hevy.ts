import { CATALOG, makeExercise } from './catalog';
import type { Exercise, Routine, SetData, Workout } from './types';
import { DEFAULT_REST } from './draft';
import { slug } from './util';

export type Imported = { workouts: Workout[]; exercises: Exercise[] };

const known = new Set(CATALOG.map((e) => e.id));
/** Hevy workouts are matched on the minute they started, so importing twice adds nothing. */
/** Routines renamed since they were logged in Hevy, so old and new workouts count as the same one. */
const RENAMED: Record<string, string> = {};
export const tidyName = (n: string) => RENAMED[n] ?? n;
/** Brings an older backup up to date with those names. */
export const tidyBackup = (text: string) => Object.entries(RENAMED).reduce((t, [a, b]) => t.split(JSON.stringify(a)).join(JSON.stringify(b)), text);

export const hevyId = (startedAt: number) => 'hevy-' + Math.floor(startedAt / 60000);

/** Splits CSV text into rows, allowing quoted commas, quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Reads "21 Dec 2026, 11:08" (phone's own time zone), "Dec 21, 2026, 11:08 AM" or an ISO date. */
export function parseDate(s: string): number {
  const t = s.trim();
  const time = /(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?/i.exec(t);
  const dmy = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/i.exec(t);
  const mdy = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i.exec(t);
  const day = dmy ? +dmy[1] : mdy ? +mdy[2] : 0;
  const mon = MONTHS.indexOf((dmy?.[2] ?? mdy?.[1] ?? '').toLowerCase());
  const year = +(dmy?.[3] ?? mdy?.[3] ?? 0);
  if (day && mon >= 0 && year) {
    let h = time ? +time[1] : 0;
    const ap = time?.[4]?.toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return new Date(year, mon, day, h, time ? +time[2] : 0, time?.[3] ? +time[3] : 0).getTime();
  }
  return Date.parse(t.replace(' ', 'T'));
}

/** Reads Hevy's "Export Workouts" file. Pounds and miles are converted. */
export function readHevyCsv(text: string): Imported {
  const [head, ...rows] = parseCsv(text);
  const col = new Map((head ?? []).map((h, i) => [h.trim().toLowerCase(), i]));
  for (const need of ['start_time', 'exercise_title']) if (!col.has(need)) throw new Error('This does not look like a Hevy workout export.');
  const get = (r: string[], k: string) => (col.has(k) ? (r[col.get(k)!] ?? '').trim() : '');
  const n = (r: string[], k: string) => { const v = get(r, k); const x = v === '' ? NaN : Number(v); return Number.isFinite(x) ? x : null; };
  const byStart = new Map<number, Workout>();
  const exercises = new Map<string, Exercise>();
  let prev = '';
  for (const r of rows) {
    const start = parseDate(get(r, 'start_time'));
    const name = get(r, 'exercise_title');
    if (!Number.isFinite(start) || !name) continue;
    const end = parseDate(get(r, 'end_time'));
    let w = byStart.get(start);
    if (!w) { w = { id: hevyId(start), routineId: null, name: tidyName(get(r, 'title')) || 'Workout', startedAt: start, endedAt: Number.isFinite(end) ? end : start, exercises: [] }; byStart.set(start, w); prev = ''; }
    const id = slug(name);
    if (!known.has(id)) exercises.set(id, makeExercise(name));
    // A new exercise starts when the name changes or the set number goes back to the start.
    if (prev !== id || n(r, 'set_index') === 0) w.exercises.push({ exerciseId: id, sets: [] });
    prev = id;
    if (get(r, 'set_type') === 'warmup') continue;
    const lb = n(r, 'weight_lbs'), mi = n(r, 'distance_miles'), km = n(r, 'distance_km');
    const set: SetData = {
      kg: n(r, 'weight_kg') ?? (lb == null ? null : Math.round(lb * 0.45359237 * 100) / 100),
      reps: n(r, 'reps'), sec: n(r, 'duration_seconds'),
      m: km != null ? km * 1000 : mi != null ? Math.round(mi * 1609.344) : null,
    };
    if (set.reps != null || set.sec != null || set.m != null) w.exercises[w.exercises.length - 1].sets.push(set);
  }
  const workouts = [...byStart.values()].map((w) => ({ ...w, exercises: w.exercises.filter((e) => e.sets.length) })).filter((w) => w.exercises.length);
  if (!workouts.length) throw new Error('No workouts were found in that file.');
  return { workouts, exercises: [...exercises.values()] };
}

/** Compact history bundled with the app: [start, end, title, [[exercise name, [[kg, reps, sec, m], …]], …]] */
export type Seed = [number, number, string, [string, (number | null)[][]][]][];
export function readSeed(seed: Seed): Imported {
  const exercises = new Map<string, Exercise>();
  const workouts = seed.map(([startedAt, endedAt, name, list]): Workout => ({
    id: hevyId(startedAt), routineId: null, name: tidyName(name), startedAt, endedAt,
    exercises: list.map(([title, sets]) => {
      const id = slug(title);
      if (!known.has(id)) exercises.set(id, makeExercise(title));
      return { exerciseId: id, sets: sets.map(([kg, reps, sec, m]) => ({ kg: kg ?? null, reps: reps ?? null, sec: sec ?? null, m: m ?? null })) };
    }),
  }));
  return { workouts, exercises: [...exercises.values()] };
}

/** Rebuilds a routine from the recent workouts that share its name: what turns up in at least half of them, in the usual order. */
export function rebuildRoutine(name: string, workouts: Workout[], id: string, recent = 6): Routine | null {
  const list = workouts.filter((w) => w.name === name).sort((a, b) => b.startedAt - a.startedAt).slice(0, recent);
  if (list.length < 3) return null;
  const seen = new Map<string, { at: number[]; sets: number[] }>();
  for (const w of list) w.exercises.forEach((e, i) => {
    const s = seen.get(e.exerciseId) ?? { at: [], sets: [] };
    s.at.push(i); s.sets.push(e.sets.length); seen.set(e.exerciseId, s);
  });
  const mid = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const exercises = [...seen].filter(([, s]) => s.at.length >= list.length / 2).sort((a, b) => mean(a[1].at) - mean(b[1].at))
    .map(([exerciseId, s]) => ({ exerciseId, sets: mid(s.sets), rest: DEFAULT_REST }));
  return exercises.length ? { id, name, exercises } : null;
}

/** Names used often, and lately, enough to be routines rather than one-off titles. */
export function routineNames(workouts: Workout[], min = 5, days = 120): string[] {
  const n = new Map<string, number>();
  const newest = Math.max(...workouts.map((w) => w.startedAt));
  workouts.filter((w) => w.startedAt > newest - days * 86400000).forEach((w) => { if (!/^(morning|afternoon|evening|night) workout/i.test(w.name)) n.set(w.name, (n.get(w.name) ?? 0) + 1); });
  return [...n].filter(([, c]) => c >= min).sort((a, b) => b[1] - a[1]).map(([k]) => k);
}
