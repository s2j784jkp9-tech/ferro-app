import type * as Kit from '@kingstinct/react-native-healthkit';
import { dayKey } from '../core/calendar';
import type { Weight } from '../food/types';
import { nights } from '../recovery/nights';
import type { BodyDay, Night } from '../recovery/types';
import { beats, buildSession, isReal, zones } from './build';
import type { Beats, HealthData, RawWorkout, Session } from './types';

export type HealthKit = Pick<typeof Kit, 'getRequestStatusForAuthorization' | 'requestAuthorization' | 'queryWorkoutSamples' | 'queryQuantitySamples' | 'queryCategorySamples' | 'queryStatisticsCollectionForQuantity'>;
type Workout = Awaited<ReturnType<HealthKit['queryWorkoutSamples']>>[number];

/** Everything the app asks to read. It never writes. Asking for a type that is not listed here stops the app. */
export const READ = [
  'HKWorkoutTypeIdentifier', 'HKWorkoutRouteTypeIdentifier', 'HKQuantityTypeIdentifierHeartRate', 'HKQuantityTypeIdentifierDistanceSwimming', 'HKQuantityTypeIdentifierDistanceWalkingRunning',
  'HKQuantityTypeIdentifierSwimmingStrokeCount', 'HKCategoryTypeIdentifierSleepAnalysis', 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN', 'HKQuantityTypeIdentifierRestingHeartRate',
  'HKQuantityTypeIdentifierVO2Max', 'HKQuantityTypeIdentifierBodyMass',
] as const;

// Apple's codes for workouts and for the marks inside them.
const SPORT: Record<number, RawWorkout['sport']> = { 46: 'swimming', 37: 'running', 52: 'walking', 24: 'walking' /* hikes */ };
const LAP = 3, SEGMENT = 7;
/** Older workouts are not counted. */
const YEARS = 2;
const DAY = 86400000, BPM = 'count/min', HEART = 'HKQuantityTypeIdentifierHeartRate';

/** What is kept for each workout, so only new ones have to be read. Gym workouts only give their highest heart rate. */
type Kept = { end: number; readAt: number; hrMax: number | null; session: Session | null; beats: Beats | null };
export type Keep = { v: 1; workouts: Record<string, Kept>; body: HealthData['body']; weights: Weight[]; readAt: number };
export const EMPTY: Keep = { v: 1, workouts: {}, body: { nights: [], days: [] }, weights: [], readAt: 0 };

const value = (q: unknown) => { const n = (q as { quantity?: number } | undefined)?.quantity; return typeof n === 'number' && Number.isFinite(n) ? n : null; };
const spans = (w: Workout, type: number) => (w.events ?? []).filter((e) => (e.type as number) === type).map((e) => ({ start: +e.startDate, end: +e.endDate })).sort((a, b) => a.start - b.start);

async function heartOf(kit: HealthKit, w: Workout) {
  const ask = async (filter: object) => (await kit.queryQuantitySamples(HEART, { filter, limit: 0, ascending: true, unit: BPM })).map((s) => ({ t: +s.startDate, bpm: s.quantity }));
  const own = await ask({ workout: w });
  // Some apps do not attach heart readings to the workout, so fall back to the time it took.
  return own.length ? own : ask({ date: { startDate: w.startDate, endDate: w.endDate } });
}

async function pathOf(w: Workout) {
  // A route can be missing or not shared, and the session is still worth showing.
  const routes = await w.getWorkoutRoutes().catch(() => []);
  return routes.flatMap((r) => r.locations).filter((l) => l.horizontalAccuracy >= 0).sort((a, b) => +a.date - +b.date).map((l) => ({ lat: l.latitude, lon: l.longitude }));
}

async function readWorkout(kit: HealthKit, w: Workout, now: number): Promise<Kept> {
  const sport = SPORT[w.workoutActivityType as number], end = +w.endDate;
  const stat = (id: (typeof READ)[number], unit: string) => w.getStatistic(id as typeof HEART, unit).catch(() => undefined);
  const hr = await stat(HEART, BPM), top = value(hr?.maximumQuantity), hrMax = top == null ? null : Math.round(top);
  if (!sport) return { end, readAt: now, hrMax, session: null, beats: null };
  const swim = sport === 'swimming', average = value(hr?.averageQuantity), heart = await heartOf(kit, w);
  const raw: RawWorkout = {
    // The same ids as the saved copy, so nothing linked to a session is lost.
    id: 'apple-' + w.uuid.toLowerCase(), sport, start: +w.startDate, end, seconds: value(w.duration) ?? (end - +w.startDate) / 1000,
    metres: value(w.totalDistance) ?? value((await stat(swim ? 'HKQuantityTypeIdentifierDistanceSwimming' : 'HKQuantityTypeIdentifierDistanceWalkingRunning', 'm'))?.sumQuantity),
    hr: average == null ? null : Math.round(average), hrMax,
    climb: swim ? null : value(w.metadata.HKElevationAscended),
    strokes: swim ? value(w.totalSwimmingStrokeCount) ?? value((await stat('HKQuantityTypeIdentifierSwimmingStrokeCount', 'count'))?.sumQuantity) : null,
    pool: swim ? value(w.metadata.HKLapLength) : null,
    laps: swim ? spans(w, LAP) : [], segments: swim ? [] : spans(w, SEGMENT),
    heart, path: swim ? null : await pathOf(w),
  };
  return { end, readAt: now, hrMax, session: isReal(raw) ? { ...buildSession(raw, 1), zones: null } : null, beats: heart.length > 20 ? beats(heart) : null };
}

/** A watch can send the route or heart rate later than the workout, so the last two days are read again. */
const settled = (k: Kept | undefined) => !!k && k.readAt - k.end > 2 * DAY;

export type Progress = { done: number; total: number };

async function readWorkouts(kit: HealthKit, old: Keep['workouts'], now: number, onProgress: (p: Progress) => void, save: (w: Keep['workouts']) => Promise<void>): Promise<Keep['workouts']> {
  const from = new Date(now);
  from.setFullYear(from.getFullYear() - YEARS);
  const all = await kit.queryWorkoutSamples({ filter: { date: { startDate: from } }, limit: 0, ascending: false }), out: Keep['workouts'] = {}, todo: Workout[] = [];
  // Workouts that are too old or were deleted in Apple Health are left behind here, which removes them from the app too.
  for (const w of all) { const id = w.uuid.toLowerCase(), had = old[id]; if (had) out[id] = had; if (settled(had)) w.dispose(); else todo.push(w); }
  for (const [i, w] of todo.entries()) {
    const id = w.uuid.toLowerCase();
    try { out[id] = await readWorkout(kit, w, now); } catch (e) { console.warn('One workout could not be read', e); }
    w.dispose();
    onProgress({ done: i + 1, total: todo.length });
    // The first read can take a while. Saving on the way means it can carry on if the app closes.
    if (i % 20 === 19) await save(out);
  }
  return out;
}

async function readDays(kit: HealthKit, now: number): Promise<BodyDay[]> {
  const from = new Date(now - 120 * DAY);
  from.setHours(0, 0, 0, 0);
  const daily = async (id: 'HKQuantityTypeIdentifierHeartRateVariabilitySDNN' | 'HKQuantityTypeIdentifierRestingHeartRate' | 'HKQuantityTypeIdentifierVO2Max', unit: string, places: number) => {
    const list = await kit.queryStatisticsCollectionForQuantity(id, ['discreteAverage'], from, { day: 1 }, { unit, filter: { date: { startDate: from } } });
    const round = (n: number) => Math.round(n * 10 ** places) / 10 ** places;
    return new Map(list.flatMap((r) => { const n = value(r.averageQuantity); return n == null || !r.startDate ? [] : [[dayKey(+r.startDate), round(n)] as const]; }));
  };
  const hrv = await daily('HKQuantityTypeIdentifierHeartRateVariabilitySDNN', 'ms', 1), rhr = await daily('HKQuantityTypeIdentifierRestingHeartRate', BPM, 0), vo2 = await daily('HKQuantityTypeIdentifierVO2Max', 'ml/(kg*min)', 1);
  return [...new Set([...hrv.keys(), ...rhr.keys(), ...vo2.keys()])].sort().map((day) => ({ day, hrv: hrv.get(day) ?? null, rhr: rhr.get(day) ?? null, vo2: vo2.get(day) ?? null }));
}

async function readNights(kit: HealthKit, now: number): Promise<Night[]> {
  const list = await kit.queryCategorySamples('HKCategoryTypeIdentifierSleepAnalysis', { filter: { date: { startDate: new Date(now - 120 * DAY) } }, limit: 0, ascending: true });
  return nights(list.map((s) => ({ start: +s.startDate, end: +s.endDate, value: s.value as number, source: s.sourceRevision.source.bundleIdentifier })));
}

/** The last weight of each day over the past year. */
async function readWeights(kit: HealthKit, now: number): Promise<Weight[]> {
  const list = await kit.queryQuantitySamples('HKQuantityTypeIdentifierBodyMass', { filter: { date: { startDate: new Date(now - 365 * DAY) } }, limit: 0, ascending: true, unit: 'kg' });
  return [...new Map(list.map((s) => [dayKey(+s.startDate), Math.round(s.quantity * 10) / 10]))].map(([day, kg]) => ({ day, kg }));
}

/** Reads what is new. If one part cannot be read, for example while the phone is locked, the last copy of it stays. */
export async function readAll(kit: HealthKit, old: Keep, now: number, onProgress: (p: Progress) => void, save: (k: Keep) => Promise<void>): Promise<Keep> {
  let failed = false;
  const part = async <T>(name: string, read: Promise<T>, last: T) => { try { return await read; } catch (e) { failed = true; console.warn(`Could not read ${name} from Apple Health`, e); return last; } };
  const days = await part('heart readings', readDays(kit, now), old.body.days), slept = await part('sleep', readNights(kit, now), old.body.nights), weights = await part('weight', readWeights(kit, now), old.weights);
  const rest = { v: 1 as const, body: { nights: slept, days }, weights };
  const workouts = await part('workouts', readWorkouts(kit, old.workouts, now, onProgress, (w) => save({ ...rest, workouts: { ...old.workouts, ...w }, readAt: old.readAt })), old.workouts);
  const keep = { ...rest, workouts, readAt: failed ? old.readAt : now };
  await save(keep);
  return keep;
}

export function toData(k: Keep): HealthData {
  const all = Object.values(k.workouts), topHr = Math.max(0, ...all.map((w) => w.hrMax ?? 0));
  const sessions = all.flatMap((w) => (w.session ? [{ ...w.session, zones: w.beats && topHr ? zones(w.beats, topHr) : null }] : [])).sort((a, b) => b.startedAt - a.startedAt);
  return { sessions, topHr, body: k.body, weights: k.weights };
}

export const isEmpty = (k: Keep) => !Object.keys(k.workouts).length && !k.body.nights.length && !k.body.days.length && !k.weights.length;

/** Your own weigh-ins win. Older ones from Apple Health are left out, so progress still counts from where you started. */
export function joinWeights(own: Weight[], health: Weight[]): Weight[] {
  const have = new Set(own.map((w) => w.day)), from = own[0]?.day ?? '';
  const extra = health.filter((w) => w.day >= from && !have.has(w.day));
  return extra.length ? [...own, ...extra].sort((a, b) => a.day.localeCompare(b.day)) : own;
}
