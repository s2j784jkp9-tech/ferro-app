import type { Beats, Kind, RawWorkout, Session, Split } from './types';

const KIND: Record<RawWorkout['sport'], Kind> = { swimming: 'swim', running: 'run', walking: 'walk' };

/** Starts of heart rate zones 2 to 5, as a share of the highest heart rate. */
export const ZONES = [0.6, 0.7, 0.8, 0.9];

/** Leaves out taps on the wrong button: under five minutes, or no real distance. */
export const isReal = (w: RawWorkout) => w.seconds >= 300 && (w.metres ?? 0) >= 200;

/** Follows the markers that join end to start from the beginning, and picks the set that matches whole kilometres. */
export function kilometres(w: RawWorkout): Split[] {
  const metres = w.metres ?? 0, whole = Math.floor(metres / 1000);
  const near = (a: number, b: number) => Math.abs(a - b) < 1500;
  for (const first of w.segments.filter((s) => near(s.start, w.start))) {
    const chain = [first];
    for (let next; (next = w.segments.find((s) => s !== chain[chain.length - 1] && near(s.start, chain[chain.length - 1].end) && s.end > s.start)); ) chain.push(next);
    // Kilometre markers outnumber mile markers, so only one chain has the right count.
    if (chain.length < whole || chain.length > whole + 1 || !whole) continue;
    const out = chain.slice(0, whole).map((s) => ({ m: 1000, s: Math.round((s.end - s.start) / 1000) }));
    const rest = Math.round(metres - whole * 1000), tail = Math.round((w.end - chain[whole - 1].end) / 1000);
    if (rest >= 100 && tail > 0) out.push({ m: rest, s: tail });
    return out;
  }
  return [];
}

/** Pairs pool lengths into 100 m, counting only time spent swimming. */
export function hundreds(w: RawWorkout): Split[] {
  const pool = w.pool ?? 0;
  if (!pool || w.laps.length * pool < (w.metres ?? 0) * 0.9) return [];
  const per = Math.max(1, Math.round(100 / pool)), out: Split[] = [];
  for (let i = 0; i < w.laps.length; i += per) {
    const part = w.laps.slice(i, i + per);
    out.push({ m: part.length * pool, s: Math.round(part.reduce((t, l) => t + (l.end - l.start) / 1000, 0)) });
  }
  return out;
}

/** Seconds spent at each heart rate. This is all the app keeps, so zones can be worked out again if your highest heart rate goes up. */
export function beats(heart: { t: number; bpm: number }[]): Beats {
  const out = new Map<number, number>();
  heart.forEach((h, i) => {
    // A reading stands until the next one. Gaps over 30 seconds are not counted.
    const gap = i + 1 < heart.length ? Math.min(30, Math.max(0, (heart[i + 1].t - h.t) / 1000)) : 0;
    if (gap) out.set(h.bpm, (out.get(h.bpm) ?? 0) + gap);
  });
  return [...out];
}

export function zones(b: Beats, topHr: number): number[] {
  const out = [0, 0, 0, 0, 0];
  for (const [bpm, s] of b) out[ZONES.filter((z) => bpm >= z * topHr).length] += s;
  return out.map(Math.round);
}

export const zoneSeconds = (heart: { t: number; bpm: number }[], topHr: number) => zones(beats(heart), topHr);

/** Turns coordinates into a plain shape, so the app keeps no locations. */
export function shape(path: { lat: number; lon: number }[], keep = 160): [number, number][] {
  const lat0 = path.reduce((t, p) => t + p.lat, 0) / path.length, lon0 = path.reduce((t, p) => t + p.lon, 0) / path.length;
  const k = Math.cos((lat0 * Math.PI) / 180) * 111320, step = Math.max(1, (path.length - 1) / (keep - 1));
  return Array.from({ length: Math.min(keep, path.length) }, (_, i) => path[Math.min(path.length - 1, Math.round(i * step))])
    .map((p) => [Math.round((p.lon - lon0) * k), Math.round((lat0 - p.lat) * 110574)]);
}

export function buildSession(w: RawWorkout, topHr: number): Session {
  const kind = KIND[w.sport];
  const splits = kind === 'swim' ? hundreds(w) : kilometres(w);
  return {
    id: w.id, kind, startedAt: w.start, endedAt: w.end, seconds: Math.round(w.seconds), metres: Math.round(w.metres ?? 0),
    moving: kind === 'swim' && splits.length ? splits.reduce((t, s) => t + s.s, 0) : null,
    hr: w.hr, hrMax: w.hrMax, climb: w.climb == null ? null : Math.round(w.climb), strokes: w.strokes, pool: w.pool, splits,
    zones: w.heart && w.heart.length > 20 ? zoneSeconds(w.heart, topHr) : null,
    route: w.path && w.path.length > 10 ? shape(w.path) : null,
  };
}
