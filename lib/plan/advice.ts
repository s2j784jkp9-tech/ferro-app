import type { Entry } from '../core/calendar';
import { HIGH_SETS, setsByMuscle, setsIn } from '../core/review';
import type { Exercise, Routine, Workout } from '../core/types';
import { addDays } from '../food/math';
import { cost, hard, isLegs, type Placed, type Row } from './build';
import { anyTime, clashes, clockTime, mismatch, openings } from './shifts';
import type { PlanItem, Shifts, Times } from './types';

const NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
type On = Placed & { /** Only sessions still to come have one. */ item?: PlanItem };
type Issue = { id: string; text: string; /** What could move to fix it. */ items: PlanItem[] };
export type Advice = { id: string; title: string; reason: string; yes: string; note: string; /** The week with the change made. */ apply: (items: PlanItem[]) => PlanItem[] };
export type Week = { rows: Row[]; extra: (Entry & { day: string })[]; days: string[]; shifts: Shifts; times: Times; today: string; nowMin: number };

/** What is worth changing in a week, most important first. */
function issues(all: On[], w: Week): Issue[] {
  const out: Issue[] = [], day = (d: string) => NAMES[w.days.indexOf(d)] ?? 'the day before';
  const add = (rule: string, text: string, who: On[]) => {
    const items = who.flatMap((x) => x.item ?? []);
    if (items.length) out.push({ id: `${rule}:${who.map((x) => `${x.item?.id ?? x.name}@${x.day}`).sort().join()}`, text, items });
  };
  for (const x of all) if (x.item && clashes(x.day, x.at, w.shifts)) add('shift', `${x.name} on ${day(x.day)} runs into your shift or the sleep after it.`, [x]);
  for (const d of [addDays(w.days[0], -1), ...w.days]) {
    const on = all.filter((x) => x.day === d), next = all.filter((x) => x.day === addDays(d, 1));
    const legs = on.filter(isLegs), runs = on.filter((x) => x.kind === 'run'), after = next.filter((x) => x.kind === 'run');
    if (legs.length && after.length) add('legs', `${legs[0].name} is the day before your run, so your legs may still be tired.`, [...legs, ...after]);
    if (runs.length && after.length) add('runs', `You have runs on ${day(d)} and ${day(addDays(d, 1))}, with no day between them.`, [...runs, ...after]);
    for (const x of on) for (const y of next) if (x.kind === 'gym' && y.kind === 'gym' && x.name === y.name) add('again', `${x.name} is on two days in a row, so those muscles get no rest.`, [x, y]);
    if (d < w.days[0]) continue;
    const big = on.filter(hard);
    if (on.length > 2) add('many', `${day(d)} has ${on.length} sessions.`, on);
    else if (legs.length && runs.length) add('both', `${legs[0].name} and your run are both on ${day(d)}.`, [...legs, ...runs]);
    else if (big.length > 1) add('hard', `${day(d)} has two hard sessions.`, big);
  }
  if (w.days.every((d) => all.some((x) => x.day === d && x.kind !== 'walk'))) add('rest', 'This week has no rest day.', all.filter((x) => x.item && x.kind !== 'walk'));
  return out;
}

/** Sessions done or still to come in a week, with the day each belongs to. */
function placed(w: Week): On[] {
  return [
    ...w.rows.flatMap((r): On[] => (r.status === 'next' ? [{ ...r.item, item: r.item }] : r.status === 'done' ? [{ kind: r.item.kind, name: r.item.name, day: (r.entry as (Entry & { day: string }) | null)?.day ?? r.item.day, at: r.entry ? 0 : r.item.at, metres: r.item.metres }] : [])),
    ...w.extra.map((e): On => ({ kind: e.kind, name: e.title, day: e.day, at: 0, metres: e.metres ?? null })),
  ];
}

type Slot = Pick<PlanItem, 'day' | 'at' | 'set'>;
const put = (i: PlanItem, s: Slot): PlanItem => ({ ...i, day: s.day, at: s.at, set: s.set, mine: true });

/** One change worth making to the week, or null. Everything here is worked out on the phone. */
export function advise(w: Week, hushed: string[] = []): Advice | null {
  const all = placed(w), found = issues(all, w), next = all.flatMap((x) => x.item ?? []);
  const score = (l: On[]) => cost(l, w.days, w.shifts) + l.reduce((a, x) => a + (x.item ? mismatch(x.kind, x.at, w.times) * (x.item.set ? 0 : 1) + (clashes(x.day, x.at, w.shifts) ? 40 : 0) : 0), 0);
  const now = score(all);
  for (const issue of found) {
    if (hushed.includes(issue.id)) continue;
    let best: { c: number; changed: PlanItem[] } | null = null;
    const attempt = (changed: PlanItem[]) => {
      const list = all.map((x): On => { const i = x.item && changed.find((q) => q.id === x.item!.id); return i ? { ...i, item: i } : x; }), c = score(list);
      if (c > now - 2 || (best && c >= best.c)) return;
      const left = issues(list, w);
      // The change has to solve this without causing something else.
      if (left.length < found.length && !left.some((x) => x.id === issue.id)) best = { c, changed };
    };
    for (const i of issue.items) {
      for (const day of w.days) {
        if (day < w.today || day === i.day) continue;
        const slots: Slot[] = [...(i.set ? [{ day, at: i.at, set: true }] : []), ...openings(day, w.shifts, w.times).map((at) => ({ day, at, set: false }))];
        for (const s of slots) if ((day > w.today || s.at > w.nowMin) && !clashes(day, s.at, w.shifts) && !next.some((o) => o.id !== i.id && o.day === day && Math.abs(o.at - s.at) < 75)) attempt([put(i, s)]);
      }
      if (issue.id.startsWith('shift:')) for (const at of openings(i.day, w.shifts, w.times)) if ((i.day > w.today || at > w.nowMin) && !next.some((o) => o.id !== i.id && o.day === i.day && Math.abs(o.at - at) < 75)) attempt([put(i, { day: i.day, at, set: false })]);
      for (const o of next) if (o.day !== i.day) attempt([put(i, o), put(o, i)]);
    }
    const win = best as { c: number; changed: PlanItem[] } | null;
    if (!win) continue;
    const [a, b] = win.changed, on = (x: PlanItem) => NAMES[w.days.indexOf(x.day)], when = (x: PlanItem) => (anyTime(x, w.shifts) ? on(x) : `${on(x)} at ${clockTime(x.at)}`);
    const was = w.rows.find((r) => r.item.id === a.id)!.item, sameDay = was.day === a.day;
    return {
      id: issue.id, reason: `${issue.text} ${b ? `${a.name} would be on ${when(a)}, and ${b.name} on ${when(b)}.` : sameDay ? `There is room at ${clockTime(a.at)}.` : `There is room on ${when(a)}.`}`,
      title: b ? `Swap ${a.name} and ${b.name}?` : `Move ${a.name} to ${sameDay ? clockTime(a.at) : on(a)}?`, yes: b ? 'Swap them' : 'Move it',
      note: b ? `${a.name} and ${b.name} swapped` : `${a.name} moved to ${when(a)}`,
      apply: (items) => items.map((x) => win.changed.find((q) => q.id === x.id) ?? x),
    };
  }
  return null;
}

/** Speaks up when the gym sessions planned for a week add up to a lot of sets for one muscle, and one of them is a repeat. */
export function tooMuch(w: Week, routines: Routine[], workouts: Workout[], find: (id: string) => Exercise | undefined, hushed: string[] = []): Advice | null {
  const start = new Date(`${w.days[0]}T00:00:00`).getTime(), end = new Date(`${addDays(w.days[0], 7)}T00:00:00`).getTime();
  const gym = w.rows.filter((r) => r.item.kind === 'gym' && (r.status === 'next' || r.status === 'done')), next = gym.filter((r) => r.status === 'next').map((r) => r.item);
  if (gym.length + w.extra.filter((e) => e.kind === 'gym').length <= 3) return null;
  const planned = new Map(next.map((i) => [i.id, setsIn(routines.find((r) => r.id === i.routineId)?.exercises ?? [], find)]));
  const total = setsByMuscle(workouts, find, start, end);
  for (const m of planned.values()) for (const [k, n] of m) total.set(k, (total.get(k) ?? 0) + n);
  for (const [muscle, sets] of [...total].sort((a, b) => b[1] - a[1])) {
    if (sets <= HIGH_SETS) break;
    const id = `sets:${muscle}:${Math.round(sets)}`;
    if (hushed.includes(id)) continue;
    const share = (i: PlanItem) => planned.get(i.id)?.get(muscle) ?? 0;
    const spare = next.filter((i) => share(i) > 0 && (gym.some((r) => r.item.id !== i.id && r.item.name === i.name) || w.extra.some((e) => e.title === i.name))).sort((a, b) => share(b) - share(a) || (a.day < b.day ? 1 : -1))[0];
    if (!spare) continue;
    const day = NAMES[w.days.indexOf(spare.day)];
    return {
      id, title: `Drop ${spare.name} on ${day}?`, yes: 'Drop it', note: `${spare.name} on ${day} removed`,
      reason: `This week adds up to ${Math.round(sets)} sets for ${muscle.toLowerCase()}, and Ferro suggests easing off above ${HIGH_SETS}. You have ${spare.name} on another day too.`,
      apply: (items) => items.filter((x) => x.id !== spare.id),
    };
  }
  return null;
}
