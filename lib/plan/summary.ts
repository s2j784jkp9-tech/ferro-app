import { NAMES, type Activity } from '../core/calendar';
import { plural } from '../core/util';
import { dayTotals } from '../food/math';
import type { FoodEntry } from '../food/types';
import { weekOf, type Logged } from './state';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Two days as "21 to 27 December". */
export const dates = (a: string, b: string) => { const [x, y] = [a, b].map((d) => d.split('-').map(Number)); return `${x[2]}${x[1] === y[1] ? '' : ' ' + MONTHS[x[1] - 1]} to ${y[2]} ${MONTHS[y[1] - 1]}`; };

/** Days with less than this were probably not logged in full. The weekly check-in uses the same line. */
const FULL_DAY = 800;
const KINDS: Activity[] = ['gym', 'swim', 'run', 'walk'];
const whole = (n: number) => Math.round(n).toLocaleString('en-AU');

/**
 * One week in a few lines, to share outside the app: sessions, distances, and average calories and protein.
 * It takes only what it needs, so weight, sleep and heart readings cannot end up in it.
 */
export function weekSummary({ docs, log, food }: { docs: Record<string, unknown>; log: Logged[]; food: FoodEntry[] }, day: string, today: string): string {
  const { days, plan, rows, extra } = weekOf(docs, log, day, today), last = days[6];
  const done = rows.filter((r) => r.status === 'done'), count = (k: Activity, list: { kind: Activity }[]) => list.filter((x) => x.kind === k).length;
  const out = [`Ferro weekly summary, ${dates(days[0], last)} ${last.slice(0, 4)}${today <= last ? ' (so far)' : ''}`, ''];

  if (plan && rows.length) {
    out.push(`Sessions: ${done.length} of ${rows.length} planned done${extra.length ? `, plus ${extra.length} extra` : ''}`);
    for (const k of KINDS) {
      const n = count(k, rows.map((r) => r.item)), more = count(k, extra);
      if (n || more) out.push(`- ${NAMES[k]}: ${[n ? `${count(k, done.map((r) => r.item))} of ${n}` : '', more ? `${more} extra` : ''].filter(Boolean).join(', plus ')}`);
    }
  } else {
    out.push(`Sessions: ${extra.length} done, no plan set`);
    for (const k of KINDS) if (count(k, extra)) out.push(`- ${NAMES[k]}: ${count(k, extra)}`);
  }

  const far = KINDS.flatMap((k) => {
    const m = log.reduce((t, e) => t + (e.kind === k && days.includes(e.day) ? e.metres ?? 0 : 0), 0);
    return m ? [`- ${NAMES[k]}: ${k === 'swim' ? `${whole(m)} m` : `${(m / 1000).toFixed(1)} km`}`] : [];
  });
  out.push('', ...(far.length ? ['Distances:', ...far] : ['Distances: none recorded']));

  // Today only counts once dinner is in, so a half-logged day does not drag the average down.
  const ate = food.some((e) => e.day === today && e.meal === 'Dinner');
  const full = [...dayTotals(food.filter((e) => days.includes(e.day) && (e.day !== today || ate))).values()].filter((t) => t.kcal >= FULL_DAY);
  const mean = (k: 'kcal' | 'protein') => whole(full.reduce((t, x) => t + x[k], 0) / full.length);
  out.push('', full.length ? `Food: average ${mean('kcal')} kcal and ${mean('protein')} g protein a day, from ${plural(full.length, 'full day')} logged` : 'Food: no full days logged');
  return out.join('\n');
}
