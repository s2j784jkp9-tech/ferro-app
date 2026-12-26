import { between } from '../food/math';
import type { BodyDay, Night, RecoveryData } from './types';

export type Reading = { now: number; day: string; low: number; high: number; state: 'low' | 'usual' | 'high' };

const at = (sorted: number[], p: number) => { const i = (sorted.length - 1) * p, a = Math.floor(i); return sorted[a] + (sorted[Math.min(a + 1, sorted.length - 1)] - sorted[a]) * (i - a); };

/** The latest value next to your own usual range, which is the middle 70% of the 28 days before it. */
export function reading(days: BodyDay[], key: 'hrv' | 'rhr', today: string): Reading | null {
  const list = days.filter((d) => d[key] != null && between(d.day, today) >= 0).sort((a, b) => between(b.day, a.day));
  const last = list[list.length - 1];
  if (!last || between(last.day, today) > 1) return null;
  const base = list.filter((d) => d !== last && between(d.day, last.day) <= 28).map((d) => d[key]!).sort((a, b) => a - b);
  if (base.length < 14) return null;
  const now = last[key]!, low = Math.round(at(base, 0.15)), high = Math.round(at(base, 0.85));
  return { now, day: last.day, low, high, state: now < low ? 'low' : now > high ? 'high' : 'usual' };
}

export const lastNight = (nights: Night[], today: string): Night | null => nights.find((n) => n.day === today) ?? null;

export type Readiness = { level: 'ready' | 'steady' | 'easy' | 'unknown'; reasons: string[] };

/** A plain read of today. It compares you only with yourself. */
export function readiness(d: RecoveryData, today: string, sleepGoal: number): Readiness {
  const hrv = reading(d.days, 'hrv', today), rhr = reading(d.days, 'rhr', today), night = lastNight(d.nights, today);
  if (!hrv && !rhr && !night) return { level: 'unknown', reasons: ['There are no heart or sleep readings for today yet.'] };
  const bad: string[] = [], fine: string[] = [];
  const hours = night ? night.asleep / 60 : null;
  if (rhr) (rhr.state === 'high' ? bad : fine).push(rhr.state === 'high' ? 'Your resting heart rate is above its usual range.' : 'resting heart rate');
  if (hrv) (hrv.state === 'low' ? bad : fine).push(hrv.state === 'low' ? 'Your heart rate variability is below its usual range.' : 'heart rate variability');
  if (hours != null && hours < 360) bad.push('You slept less than 6 hours.');
  const good = fine.length ? [`Your ${fine.join(' and ')} ${fine.length > 1 ? 'are' : 'is'} in ${fine.length > 1 ? 'their' : 'its'} usual range.`] : [];
  if (hours != null && hours >= 360 && hours < sleepGoal - 20) good.push('Sleep was a little short.');
  return { level: bad.length >= 2 ? 'easy' : bad.length ? 'steady' : 'ready', reasons: [...bad, ...good] };
}
