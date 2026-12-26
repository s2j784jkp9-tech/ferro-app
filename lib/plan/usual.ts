import { uid } from '../core/util';
import { addDays } from '../food/math';
import { mondayOf } from './build';
import { clashes } from './shifts';
import type { PlanItem, Settings, Shifts, Usual, WeekPlan } from './types';

export type Change = 'move' | 'add' | 'remove';
const MOST = { gym: 6, swim: 4, run: 4, walk: 6 }, LEAST = { gym: 3, swim: 0, run: 0, walk: 0 };
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const alike = (a: PlanItem, b: PlanItem) => a.kind === b.kind && (a.kind === 'gym' ? a.routineId === b.routineId : a.nth === b.nth);
const weekday = (day: string) => (new Date(`${day}T12:00:00`).getDay() + 6) % 7;

/**
 * Makes one change to this week hold for every week: in the settings new weeks are planned from, and in later weeks you
 * have already approved. Returns the records to save. `item` is how the session looks after the change.
 */
export function everyWeek(how: Change, item: PlanItem, settings: Settings, docs: Record<string, unknown>, shifts: Shifts): Record<string, unknown> {
  const monday = mondayOf(item.day), key = `week-${monday}`, out: Record<string, unknown> = {}, n = settings.week[item.kind];
  const id = item.usual ?? uid(), rest = settings.usual.filter((u) => u.id !== id), here = docs[key] as WeekPlan | undefined;
  const pin: Usual = { id, kind: item.kind, name: item.kind === 'gym' ? item.name : item.name.split(' ')[0], routineId: item.routineId, nth: item.nth, weekday: weekday(item.day), at: item.set ? item.at : null };
  const count = clamp(how === 'add' ? n + 1 : how === 'remove' ? n - 1 : n, Math.min(n, LEAST[item.kind]), MOST[item.kind]);
  // A routine that is still in the week another day was only a repeat, so it stays available.
  const gone = how === 'remove' && item.routineId && !here?.items.some((i) => i.id !== item.id && i.routineId === item.routineId) ? [item.routineId] : [];
  out.settings = { ...settings, usual: how === 'remove' ? rest : [...rest, pin], week: { ...settings.week, [item.kind]: count }, off: [...settings.off.filter((r) => how === 'remove' || r !== item.routineId), ...gone] } satisfies Settings;
  if (how !== 'remove' && here) out[key] = { ...here, items: here.items.map((i) => (i.id === item.id ? { ...i, usual: id } : i)) } satisfies WeekPlan;

  for (const [k, v] of Object.entries(docs)) {
    if (!k.startsWith('week-') || k <= key || !v) continue;
    const w = v as WeekPlan, day = addDays(k.slice(5), pin.weekday), open = w.items.filter((i) => !i.done && !i.skipped);
    const match = open.find((i) => i.usual === id) ?? (how === 'add' ? undefined : open.find((i) => alike(i, item) && !i.usual && !i.mine));
    if (how === 'remove') { if (match) out[k] = { ...w, items: w.items.filter((i) => i !== match) } satisfies WeekPlan; continue; }
    if (clashes(day, item.at, shifts)) continue;
    const at = { day, at: item.at, set: item.set, usual: id };
    if (match) out[k] = { ...w, items: w.items.map((i) => (i === match ? { ...i, ...at } : i)) } satisfies WeekPlan;
    else if (how === 'add') out[k] = { ...w, items: [...w.items, { ...item, ...at, id: uid(), done: false, skipped: false }] } satisfies WeekPlan;
  }
  return out;
}
