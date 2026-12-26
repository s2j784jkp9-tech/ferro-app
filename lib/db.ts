import type { SQLiteDatabase } from 'expo-sqlite';
import foodSeed from '../seed/food.json';
import seed from '../seed/hevy.json';
import { CATALOG } from './core/catalog';
import { readSeed, rebuildRoutine, routineNames, type Imported, type Seed, tidyBackup } from './core/hevy';
import type { Draft, Exercise, Muscle, Routine, Workout } from './core/types';
import { uid } from './core/util';
import { readFoodSeed } from './food/seed';
import type { FoodEntry, Plan, SavedMeal, Weight } from './food/types';

const VERSION = 3;

/** Creates the tables on first launch and loads the bundled Hevy history. */
export async function setUp(db: SQLiteDatabase) {
  const v = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
  if (v < 1) await createGym(db);
  if (v < 2) await createFood(db);
  if (v < 3) await addRef(db);
  if (v < VERSION) await db.execAsync(`PRAGMA user_version = ${VERSION}`);
}

async function createGym(db: SQLiteDatabase) {
  await db.execAsync(`
CREATE TABLE IF NOT EXISTS exercises (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, muscle TEXT NOT NULL, secondary TEXT NOT NULL, equipment TEXT NOT NULL, compound INTEGER NOT NULL, assisted INTEGER NOT NULL, custom INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS routines (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL, exercises TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS workouts (id TEXT PRIMARY KEY NOT NULL, routine_id TEXT, name TEXT NOT NULL, started_at INTEGER NOT NULL, ended_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sets (workout_id TEXT NOT NULL, exercise_id TEXT NOT NULL, ex_pos INTEGER NOT NULL, set_pos INTEGER NOT NULL, kg REAL, reps INTEGER, sec INTEGER, m REAL, PRIMARY KEY (workout_id, ex_pos, set_pos));
CREATE INDEX IF NOT EXISTS sets_exercise ON sets (exercise_id);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`);
  await db.withTransactionAsync(async () => {
    for (const e of CATALOG) await putExercise(db, e);
    const data = readSeed(seed as unknown as Seed);
    await insertImported(db, data);
    let position = 0;
    for (const name of routineNames(data.workouts)) {
      const r = rebuildRoutine(name, data.workouts, uid());
      if (!r) continue;
      await db.runAsync('INSERT INTO routines (id, name, position, exercises) VALUES (?, ?, ?, ?)', [r.id, r.name, position++, JSON.stringify(r.exercises)]);
      await db.runAsync('UPDATE workouts SET routine_id = ? WHERE name = ?', [r.id, r.name]);
    }
  });
}

/** Version 3 records where each food's numbers came from. */
async function addRef(db: SQLiteDatabase) {
  const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(food)');
  if (!cols.some((c) => c.name === 'ref')) await db.execAsync('ALTER TABLE food ADD COLUMN ref TEXT');
}

async function createFood(db: SQLiteDatabase) {
  await db.execAsync(`
CREATE TABLE IF NOT EXISTS food (id TEXT PRIMARY KEY NOT NULL, day TEXT NOT NULL, at INTEGER NOT NULL, meal TEXT NOT NULL, name TEXT NOT NULL, grams REAL, kcal REAL NOT NULL, protein REAL NOT NULL, carbs REAL NOT NULL, fat REAL NOT NULL, ref TEXT);
CREATE INDEX IF NOT EXISTS food_day ON food (day);
CREATE TABLE IF NOT EXISTS meals (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, items TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS weights (day TEXT PRIMARY KEY NOT NULL, kg REAL NOT NULL);`);
  const start = readFoodSeed(foodSeed);
  await db.withTransactionAsync(async () => {
    for (const e of start.entries) await putFood(db, e);
    for (const w of start.weights) await saveWeight(db, w);
  });
}

const putFood = (db: SQLiteDatabase, e: FoodEntry) =>
  db.runAsync('INSERT OR REPLACE INTO food (id, day, at, meal, name, grams, kcal, protein, carbs, fat, ref) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [e.id, e.day, e.at, e.meal, e.name, e.grams, e.kcal, e.protein, e.carbs, e.fat, e.ref ?? null]);

const putExercise = (db: SQLiteDatabase, e: Exercise) =>
  db.runAsync('INSERT OR IGNORE INTO exercises (id, name, muscle, secondary, equipment, compound, assisted, custom) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [e.id, e.name, e.muscle, JSON.stringify(e.secondary), e.equipment, e.compound ? 1 : 0, e.assisted ? 1 : 0, e.custom ? 1 : 0]);

async function putWorkout(db: SQLiteDatabase, w: Workout) {
  await db.runAsync('INSERT INTO workouts (id, routine_id, name, started_at, ended_at) VALUES (?, ?, ?, ?, ?)', [w.id, w.routineId, w.name, w.startedAt, w.endedAt]);
  for (const [i, e] of w.exercises.entries())
    for (const [j, s] of e.sets.entries())
      await db.runAsync('INSERT INTO sets (workout_id, exercise_id, ex_pos, set_pos, kg, reps, sec, m) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [w.id, e.exerciseId, i, j, s.kg, s.reps, s.sec, s.m]);
}

/** Adds workouts that are not here yet and returns how many were new. Call inside a transaction. */
async function insertImported(db: SQLiteDatabase, data: Imported): Promise<number> {
  const have = new Set((await db.getAllAsync<{ id: string }>('SELECT id FROM workouts')).map((r) => r.id));
  for (const e of data.exercises) await putExercise(db, e);
  let added = 0;
  for (const w of data.workouts) {
    if (have.has(w.id)) continue;
    have.add(w.id);
    const r = await db.getFirstAsync<{ id: string }>('SELECT id FROM routines WHERE name = ?', [w.name]);
    await putWorkout(db, { ...w, routineId: r?.id ?? null });
    added++;
  }
  return added;
}

export async function importWorkouts(db: SQLiteDatabase, data: Imported): Promise<number> {
  let added = 0;
  await db.withTransactionAsync(async () => { added = await insertImported(db, data); });
  return added;
}

export type AllData = { exercises: Exercise[]; routines: Routine[]; workouts: Workout[]; draft: Draft | null; food: FoodEntry[]; meals: SavedMeal[]; weights: Weight[]; plan: Plan | null; /** Small records kept whole: settings, shifts, weekly plans and supplements taken. */ docs: Docs };
export type Docs = Record<string, unknown>;

type SetRow = { workout_id: string; exercise_id: string; ex_pos: number; kg: number | null; reps: number | null; sec: number | null; m: number | null };

/** Reads everything. A few thousand sets load quickly, and the screens then share one copy. Newest workouts first. */
export async function loadAll(db: SQLiteDatabase): Promise<AllData> {
  const ex = await db.getAllAsync<{ id: string; name: string; muscle: Muscle; secondary: string; equipment: Exercise['equipment']; compound: number; assisted: number; custom: number }>('SELECT * FROM exercises ORDER BY name');
  const ro = await db.getAllAsync<{ id: string; name: string; exercises: string }>('SELECT * FROM routines ORDER BY position');
  const wo = await db.getAllAsync<{ id: string; routine_id: string | null; name: string; started_at: number; ended_at: number }>('SELECT * FROM workouts ORDER BY started_at DESC');
  const se = await db.getAllAsync<SetRow>('SELECT * FROM sets ORDER BY workout_id, ex_pos, set_pos');
  const byWorkout = new Map<string, Workout>();
  for (const w of wo) byWorkout.set(w.id, { id: w.id, routineId: w.routine_id, name: w.name, startedAt: w.started_at, endedAt: w.ended_at, exercises: [] });
  let last = '';
  for (const s of se) {
    const w = byWorkout.get(s.workout_id);
    if (!w) continue;
    const key = s.workout_id + ':' + s.ex_pos;
    if (key !== last) { w.exercises.push({ exerciseId: s.exercise_id, sets: [] }); last = key; }
    w.exercises[w.exercises.length - 1].sets.push({ kg: s.kg, reps: s.reps, sec: s.sec, m: s.m });
  }
  const d = await db.getFirstAsync<{ value: string }>("SELECT value FROM kv WHERE key = 'draft'");
  const plan = await db.getFirstAsync<{ value: string }>("SELECT value FROM kv WHERE key = 'plan'");
  const docs = await db.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM kv WHERE key LIKE 'doc:%'");
  const me = await db.getAllAsync<{ id: string; name: string; items: string }>('SELECT * FROM meals ORDER BY name');
  return {
    exercises: ex.map((e) => ({ ...e, secondary: JSON.parse(e.secondary), compound: !!e.compound, assisted: !!e.assisted, custom: !!e.custom })),
    routines: ro.map((r) => ({ id: r.id, name: r.name, exercises: JSON.parse(r.exercises) })),
    workouts: [...byWorkout.values()],
    draft: d ? JSON.parse(d.value) : null,
    food: await db.getAllAsync<FoodEntry>('SELECT * FROM food ORDER BY at'),
    meals: me.map((m) => ({ id: m.id, name: m.name, items: JSON.parse(m.items) })),
    weights: await db.getAllAsync<Weight>('SELECT * FROM weights ORDER BY day'),
    plan: plan ? JSON.parse(plan.value) : null,
    docs: Object.fromEntries(docs.map((d) => [d.key.slice(4), JSON.parse(d.value)])),
  };
}

/** The workout in progress is saved on every change, so closing the app loses nothing. */
export const saveDraft = (db: SQLiteDatabase, d: Draft | null) =>
  d ? db.runAsync("INSERT INTO kv (key, value) VALUES ('draft', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [JSON.stringify(d)])
    : db.runAsync("DELETE FROM kv WHERE key = 'draft'");

export const saveWorkout = (db: SQLiteDatabase, w: Workout) => db.withTransactionAsync(async () => {
  await putWorkout(db, w);
  await saveDraft(db, null);
});
export const deleteWorkout = (db: SQLiteDatabase, id: string) => db.withTransactionAsync(async () => {
  await db.runAsync('DELETE FROM sets WHERE workout_id = ?', [id]);
  await db.runAsync('DELETE FROM workouts WHERE id = ?', [id]);
});

export const saveRoutine = (db: SQLiteDatabase, r: Routine) =>
  db.runAsync('INSERT INTO routines (id, name, position, exercises) VALUES (?, ?, (SELECT COALESCE(MAX(position), -1) + 1 FROM routines), ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, exercises = excluded.exercises', [r.id, r.name, JSON.stringify(r.exercises)]);
export const deleteRoutine = (db: SQLiteDatabase, id: string) => db.withTransactionAsync(async () => {
  await db.runAsync('UPDATE workouts SET routine_id = NULL WHERE routine_id = ?', [id]);
  await db.runAsync('DELETE FROM routines WHERE id = ?', [id]);
});
export const saveExercise = (db: SQLiteDatabase, e: Exercise) => putExercise(db, e);
export const setMuscle = (db: SQLiteDatabase, id: string, muscle: Muscle) => db.runAsync('UPDATE exercises SET muscle = ? WHERE id = ?', [muscle, id]);

export const addFood = (db: SQLiteDatabase, list: FoodEntry[]) => db.withTransactionAsync(async () => { for (const e of list) await putFood(db, e); });
export const deleteFood = (db: SQLiteDatabase, e: FoodEntry) => db.runAsync('DELETE FROM food WHERE id = ?', [e.id]);
export const saveMeal = (db: SQLiteDatabase, m: SavedMeal) => db.runAsync('INSERT OR REPLACE INTO meals (id, name, items) VALUES (?, ?, ?)', [m.id, m.name, JSON.stringify(m.items)]);
export const deleteMeal = (db: SQLiteDatabase, id: string) => db.runAsync('DELETE FROM meals WHERE id = ?', [id]);
export const saveWeight = (db: SQLiteDatabase, w: Weight) => db.runAsync('INSERT OR REPLACE INTO weights (day, kg) VALUES (?, ?)', [w.day, w.kg]);
export const saveDoc = (db: SQLiteDatabase, key: string, value: unknown) => db.runAsync('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', ['doc:' + key, JSON.stringify(value)]);
export const savePlan = (db: SQLiteDatabase, p: Plan) => db.runAsync("INSERT INTO kv (key, value) VALUES ('plan', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [JSON.stringify(p)]);

const TABLES: Record<string, string[]> = {
  exercises: ['id', 'name', 'muscle', 'secondary', 'equipment', 'compound', 'assisted', 'custom'],
  routines: ['id', 'name', 'position', 'exercises'],
  workouts: ['id', 'routine_id', 'name', 'started_at', 'ended_at'],
  sets: ['workout_id', 'exercise_id', 'ex_pos', 'set_pos', 'kg', 'reps', 'sec', 'm'],
  food: ['id', 'day', 'at', 'meal', 'name', 'grams', 'kcal', 'protein', 'carbs', 'fat', 'ref'],
  meals: ['id', 'name', 'items'],
  weights: ['day', 'kg'],
};
type Cell = string | number | null;

export async function makeBackup(db: SQLiteDatabase): Promise<string> {
  const tables: Record<string, Cell[][]> = {};
  for (const [t, cols] of Object.entries(TABLES)) tables[t] = (await db.getAllAsync<Record<string, Cell>>(`SELECT ${cols.join(', ')} FROM ${t}`)).map((r) => cols.map((c) => r[c]));
  const plan = await db.getFirstAsync<{ value: string }>("SELECT value FROM kv WHERE key = 'plan'");
  const docs = await db.getAllAsync<{ key: string; value: string }>("SELECT key, value FROM kv WHERE key LIKE 'doc:%'");
  return JSON.stringify({ app: 'fitness', version: VERSION, tables, plan: plan ? JSON.parse(plan.value) : null, docs: Object.fromEntries(docs.map((d) => [d.key.slice(4), JSON.parse(d.value)])) });
}

/** Replaces everything with a backup. Nothing changes if the file is not valid. */
export async function restoreBackup(db: SQLiteDatabase, text: string) {
  let data: { app?: string; version?: number; tables?: Record<string, Cell[][]>; plan?: Plan | null; docs?: Docs };
  try { data = JSON.parse(tidyBackup(text)); } catch { throw new Error('That file is not a backup from this app.'); }
  if (data.app !== 'fitness' || !data.tables || ['exercises', 'routines', 'workouts', 'sets'].some((t) => !Array.isArray(data.tables![t]))) throw new Error('That file is not a backup from this app.');
  if ((data.version ?? 0) > VERSION) throw new Error('That backup is from a newer version of the app.');
  await db.withTransactionAsync(async () => {
    for (const [t, cols] of Object.entries(TABLES)) {
      // Backups made before the food section have no food in them, so what is here stays.
      if (!data.tables![t]) continue;
      await db.runAsync(`DELETE FROM ${t}`);
      for (const r of data.tables![t]) await db.runAsync(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((_, i) => r[i] ?? null)); // Older backups have fewer columns.
    }
    if (data.plan) await savePlan(db, data.plan);
    if (data.docs) {
      await db.runAsync("DELETE FROM kv WHERE key LIKE 'doc:%'");
      for (const [k, v] of Object.entries(data.docs)) await saveDoc(db, k, v);
    }
    await saveDraft(db, null);
  });
}
