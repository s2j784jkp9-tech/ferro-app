import { weekNumber } from '../core/calendar';
import type { Kind, Session } from './types';

export const unit = (k: Kind) => (k === 'swim' ? 100 : 1000);
/** Seconds per 100 m or per kilometre. Swims use time spent swimming when it is known. */
export const pace = (s: Session) => ((s.moving ?? s.seconds) / s.metres) * unit(s.kind);
export const longest = (list: Session[]) => Math.max(0, ...list.map((s) => s.metres));

/** Total metres in each of the last n weeks, oldest first. */
export function weekly(list: Session[], n = 8, now = Date.now()): { monday: number; metres: number }[] {
  const d = new Date(now), w = weekNumber(now);
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  return Array.from({ length: n }, (_, i) => {
    const back = n - 1 - i;
    return { monday: new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - back * 7).getTime(), metres: list.filter((s) => weekNumber(s.startedAt) === w - back).reduce((t, s) => t + s.metres, 0) };
  });
}

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/** Full splits, without those the watch got wrong. A missed or extra pool turn makes one split far too fast or slow. */
export function goodSplits(s: Session): number[] {
  const full = s.splits.filter((p) => p.m === unit(s.kind)).map((p) => p.s);
  if (s.kind !== 'swim' || full.length < 3) return full;
  const mid = median(full);
  return full.filter((x) => x >= mid * 0.75 && x <= mid * 1.5);
}

/** The fastest full split. */
export function fastest(list: Session[]): number | null {
  const all = list.flatMap(goodSplits);
  return all.length ? Math.min(...all) : null;
}

/** Best time over n whole kilometres in a row. */
export function bestRun(list: Session[], n: number): number | null {
  const out: number[] = [];
  for (const s of list) {
    const full = s.splits.filter((p) => p.m === 1000);
    for (let i = 0; i + n <= full.length; i++) out.push(full.slice(i, i + n).reduce((t, p) => t + p.s, 0));
  }
  return out.length ? Math.min(...out) : null;
}

/** Likely time for a longer distance from recent sessions (Riegel's formula). Needs at least a third of the distance. */
export function predict(list: Session[], metres: number, now = Date.now(), days = 120): number | null {
  const t = list.filter((s) => s.startedAt > now - days * 86400000 && s.metres >= metres / 3).map((s) => s.seconds * Math.pow(metres / s.metres, 1.06));
  return t.length ? Math.min(...t) : null;
}

/** One plain sentence about how the pace held up. */
export function paceNote(s: Session): string {
  const full = goodSplits(s);
  if (s.kind === 'walk' || full.length < (s.kind === 'swim' ? 6 : 3)) return '';
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const n = s.kind === 'swim' ? 3 : 1;
  const a = mean(full.slice(0, n)), b = mean(full.slice(-n)), diff = Math.round(b - a);
  const say = (n: number, word: string) => (s.kind === 'swim' ? `Your last three 100s were ${n} seconds ${word} on average than your first three.` : `Your last kilometre was ${n} seconds ${word} than your first.`);
  if (diff > a * 0.03) return say(diff, 'slower') + ' Try starting easier.';
  if (diff < -a * 0.03) return say(-diff, 'faster');
  return 'You held an even pace from start to finish.';
}
