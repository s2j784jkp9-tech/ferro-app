import { weekNumber, type Activity, type Entry } from '../core/calendar';
import type { Routine } from '../core/types';
import { addDays, between } from '../food/math';
import { goodSplits, longest, pace } from '../health/stats';
import type { Kind, Session } from '../health/types';
import { clashes, mismatch, openings } from './shifts';
import type { Goal, PlanItem, Settings, Shifts, Times } from './types';

const noon = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
export const mondayOf = (day: string) => addDays(day, -((new Date(noon(day)).getDay() + 6) % 7));
export const weekDays = (monday: string) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));
const mid = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export const isLegs = (x: { kind: Activity; name: string }) => x.kind === 'gym' && /leg|squat|lower/i.test(x.name);

/**
 * The routines for a week with n gym sessions. Chest, back and legs always come first, then the others, then repeats.
 * `off` are routines you took out of every week, and `must` are ones you asked for every week.
 */
export function gymFor(routines: Routine[], n: number, off: string[] = [], must: string[] = []): Routine[] {
  const all = routines.filter((r) => r.exercises.length), on = all.filter((r) => !off.includes(r.id)), usable = on.length ? on : all;
  const core = [/chest|push/i, /back|pull/i, /leg|lower/i].map((re) => usable.find((r) => re.test(r.name))).filter((r): r is Routine => !!r);
  const list = [...new Set([...core, ...usable])];
  if (!list.length) return [];
  const upper = list.filter((r) => !isLegs({ kind: 'gym', name: r.name }));
  const again = upper.length ? upper : list;
  const out = Array.from({ length: n }, (_, i) => (i < list.length ? list[i] : again[(i - list.length) % again.length]));
  // Anything you asked for takes the place of a repeat first, then of whatever comes last.
  const claimed = new Set<number>();
  for (const id of must) {
    const r = usable.find((x) => x.id === id);
    if (!r) continue;
    let i = out.findIndex((x, k) => x.id === id && !claimed.has(k));
    for (let k = n - 1; i < 0 && k >= 0; k--) if (!claimed.has(k) && out.findIndex((x) => x.id === out[k].id) < k) i = k;
    for (let k = n - 1; i < 0 && k >= 0; k--) if (!claimed.has(k)) i = k;
    if (i < 0) break;
    out[i] = r; claimed.add(i);
  }
  return out;
}

export type Target = Pick<PlanItem, 'kind' | 'name' | 'routineId' | 'metres' | 'detail' | 'nth'>;

/** How far to go this week, building slowly from what you have done lately towards your goal. */
export function cardioFor(kind: Kind, n: number, sessions: Session[], monday: string, goal: Goal): Target[] {
  if (!n) return [];
  const now = noon(monday), list = sessions.filter((s) => s.kind === kind && s.startedAt < now + 7 * 86400000);
  const recent = list.filter((s) => s.startedAt > now - 60 * 86400000);
  const t = (metres: number, detail: string, nth: number): Target => ({ kind, metres, detail, nth, routineId: null, name: `${{ swim: 'Swim', run: 'Run', walk: 'Walk' }[kind]} ${kind === 'swim' ? `${metres.toLocaleString('en-AU')} m` : `${(metres / 1000).toFixed(1).replace('.0', '')} km`}` });
  const easyWeek = weekNumber(now) % 4 === 0;
  /** The next step from `base` towards the goal, never more than `step` times as far. */
  const grow = (base: number, step: number) => {
    if (goal.metres == null) return base;
    if (base >= goal.metres) return goal.metres;
    return Math.min(base * step, goal.by ? base + (goal.metres - base) / Math.max(1, between(monday, goal.by) / 7) : goal.metres);
  };
  /** How much longer the sessions have to be for the weekly goal, going up by at most a tenth on what you usually do. */
  const extra = (sum: number) => {
    if (!goal.week || easyWeek) return 0;
    const usual = list.filter((s) => s.startedAt > now - 28 * 86400000).reduce((a, s) => a + s.metres, 0) / 4;
    return Math.max(0, Math.min(goal.week, Math.max(sum, usual * 1.1)) - sum);
  };
  if (kind === 'walk') {
    const usual = Math.max(2000, recent.length ? mid(recent.map((s) => s.metres)) : 4000), long = goal.metres == null || easyWeek ? usual : Math.max(usual, grow(Math.max(usual, longest(recent)), 1.1));
    const plan = Array.from({ length: n }, (_, i) => (i ? usual : long)), more = Math.min(1.25, 1 + extra(plan.reduce((a, x) => a + x, 0)) / plan.reduce((a, x) => a + x, 0));
    return plan.map((m, i) => t(Math.round((m * more) / 500) * 500, 'An easy walk. It also helps your legs recover.', i));
  }
  const per = recent.length ? mid(recent.slice(0, 5).map(pace)) : null;
  if (kind === 'run') {
    const next = grow(Math.max(longest(recent), 2500), 1.1), long = Math.round((easyWeek ? next * 0.8 : next) / 100) * 100, short = Math.max(2000, long * 0.6);
    const more = n > 1 ? extra(long + short * (n - 1)) / (n - 1) : 0, other = Math.max(short, Math.min(long, short + more));
    const say = (per ? `Easy, about ${mmss(Math.round((per * 1.03) / 5) * 5)} a kilometre.` : 'Easy enough to talk.') + ' Walk for a minute whenever you need to.';
    return Array.from({ length: n }, (_, i) => t(i ? Math.round(other / 100) * 100 : long, (easyWeek && !i ? 'A shorter week to recover. ' : '') + say, i));
  }
  const base = Math.max(longest(recent), 800), long = Math.round((easyWeek ? base * 0.8 : grow(base, goal.by ? 1.1 : 1.05)) / 50) * 50;
  const best = recent.flatMap(goodSplits), hundred = best.length ? Math.round((mid(best) * 0.96) / 5) * 5 : null;
  const usual = Math.max(4, Math.min(12, Math.round((base * 0.8 - 400) / 100))), sets = Math.floor(n / 2);
  const reps = sets ? Math.max(usual, Math.min(16, usual + Math.round(extra(long * (n - sets) + (400 + usual * 100) * sets) / sets / 100))) : usual;
  return Array.from({ length: n }, (_, i) => i % 2
    ? t(400 + reps * 100, `200 m easy, then ${reps} × 100 m${hundred ? ` at about ${mmss(hundred)}` : ''} with 20 seconds rest, then 200 m easy.`, i)
    : t(long, (easyWeek ? 'A shorter week to recover. ' : '') + 'Steady and comfortable. Rest at the wall when you need to.', i));
}

export type Placed = { kind: Activity; name: string; day: string; at: number; metres: number | null };
export const hard = (x: Placed) => x.kind === 'run' || isLegs(x) || (x.kind === 'swim' && (x.metres ?? 0) >= 1500);

/** Lower is better. Each rule adds a cost, so the least bad week wins when nothing is perfect. */
export function cost(all: Placed[], days: string[], shifts: Shifts): number {
  let c = 0;
  const on = new Map<string, Placed[]>();
  for (const x of all) { const l = on.get(x.day); if (l) l.push(x); else on.set(x.day, [x]); }
  for (let i = -1; i < days.length; i++) {
    const day = i < 0 ? addDays(days[0], -1) : days[i], today = on.get(day) ?? [], next = on.get(addDays(day, 1)) ?? [];
    const legs = today.some(isLegs);
    if (legs && next.some((x) => x.kind === 'run')) c += 40;
    if (today.some((x) => x.kind === 'run') && next.some(isLegs)) c += 3;
    for (const x of today) for (const y of next) {
      if (x.kind === 'gym' && y.kind === 'gym' && x.name === y.name) c += 30;
      else if (x.kind === y.kind) c += { gym: 0.5, run: 12, swim: 5, walk: 2 }[x.kind];
    }
    if (i < 0) continue;
    if (legs && today.some((x) => x.kind === 'run')) c += 30;
    // Two swims or two runs belong on different days.
    for (const k of ['swim', 'run', 'walk']) if (today.filter((x) => x.kind === k).length > 1) c += 14;
    if (today.length > 1) c += 3 + (today.filter((x) => x.kind === 'gym').length > 1 ? 14 : 0) + (today.filter(hard).length > 1 ? 8 : 0) + (today.length > 2 ? 30 : 0);
    const s = shifts[day], afterNight = shifts[addDays(day, -1)]?.kind === 'night';
    for (const x of today) {
      if ((s?.kind === 'night' || afterNight) && x.kind !== 'walk') c += hard(x) ? 5 : 2;
      else if (s && (x.kind === 'run' || x.kind === 'swim')) c += 2;
      c += i * 0.01;
    }
  }
  // Leave one day a week with nothing harder than a walk.
  if (days.every((d) => (on.get(d) ?? []).some((x) => x.kind !== 'walk'))) c += 9;
  return c;
}

const KEEP: Record<Activity, number> = { gym: 60, run: 58, swim: 50, walk: 20 };

/** Fits the sessions into the open times of a week. `fixed` are sessions already done nearby, and `pins` are ones that already have their place. Both count towards the rules. */
export function fit(want: Target[], fixed: Placed[], days: string[], shifts: Shifts, times: Times, from: string, nowMin = 0, pins: Placed[] = []): PlanItem[] {
  const slots = days.filter((d) => d >= from).flatMap((day) => openings(day, shifts, times).filter((at) => day > from || at > nowMin).map((at) => ({ day, at })))
    // One training session is already in the bank on days that have one, so leave a single opening.
    .filter((s, i, a) => { const n = fixed.filter((f) => f.day === s.day).length; return !n || (n === 1 && a.findIndex((x) => x.day === s.day) !== i) || (n === 1 && a.filter((x) => x.day === s.day).length === 1 && s.at > 900); })
    .filter((s) => !pins.some((p) => p.day === s.day && Math.abs(p.at - s.at) < 90));
  const N = want.length, S = slots.length;
  const total = (pos: number[]) => {
    let c = 0; const all = [...fixed, ...pins];
    pos.forEach((p, i) => { if (p < 0) c += KEEP[want[i].kind] - i * 0.1; else { all.push({ ...want[i], ...slots[p] }); c += mismatch(want[i].kind, slots[p].at, times); } });
    return c + cost(all, days, shifts);
  };
  let best: number[] = Array(N).fill(-1), bestCost = total(best);
  // Several starting points, each improved one move or swap at a time. The same inputs always give the same week.
  for (let start = 0; start < Math.max(1, Math.min(10, S)); start++) {
    const pos: number[] = Array(N).fill(-1);
    want.forEach((_, i) => { if (i < S) pos[i] = (start + i * (start % 2 ? 1 : 2) + Math.floor((i * 2) / Math.max(1, S))) % S; });
    pos.forEach((p, i) => { if (p >= 0 && pos.indexOf(p) !== i) pos[i] = -1; });
    let now = total(pos);
    for (let improved = true, round = 0; improved && round < 40; round++) {
      improved = false;
      for (let i = 0; i < N; i++) for (let s = -1; s < S; s++) {
        if (s === pos[i]) continue;
        const next = [...pos], other = s < 0 ? -1 : pos.indexOf(s);
        if (other >= 0) next[other] = pos[i];
        next[i] = s;
        const c = total(next);
        if (c < now - 1e-6) { next.forEach((p, k) => { pos[k] = p; }); now = c; improved = true; }
      }
    }
    if (now < bestCost - 1e-6) { best = pos; bestCost = now; }
  }
  return want.flatMap((w, i) => (best[i] < 0 ? [] : [{ ...w, ...slots[best[i]], id: `${days[0]}-${i}-${w.kind}` }])).sort((a, b) => (a.day === b.day ? a.at - b.at : a.day < b.day ? -1 : 1));
}

export type Context = { routines: Routine[]; sessions: Session[]; /** Everything logged, from the calendar's entries. */ log: (Entry & { day: string })[]; shifts: Shifts; settings: Settings; today: string; nowMin: number; /** Sessions you placed by hand, which stay where they are. */ held?: PlanItem[] };

const same = (a: Target, b: { kind: Activity; name: string; routineId?: string | null; nth?: number }) => a.kind === b.kind && (a.kind === 'gym' ? (b.routineId ? a.routineId === b.routineId : a.name === b.name) : b.nth == null || a.nth === b.nth);
/** Takes the session closest to `x` off the list. */
function take(want: Target[], x: { kind: Activity; name: string; routineId?: string | null; nth?: number }): Target | undefined {
  let i = want.findIndex((w) => same(w, x));
  if (i < 0) i = want.map((w) => w.kind).lastIndexOf(x.kind);
  return i < 0 ? undefined : want.splice(i, 1)[0];
}

/** Builds a week. For the current week it plans only what is left, and leaves out what is already done. */
export function buildWeek(x: Context, monday: string, gym: number): PlanItem[] {
  const days = weekDays(monday), { week, goals, usual, off, times } = x.settings, held = x.held ?? [], from = x.today > monday ? x.today : monday;
  const want: Target[] = [
    ...gymFor(x.routines, gym, off, usual.flatMap((u) => (u.routineId ? [u.routineId] : []))).map((r): Target => ({ kind: 'gym', name: r.name, routineId: r.id, metres: null, detail: '' })),
    ...cardioFor('run', week.run, x.sessions, monday, goals.run), ...cardioFor('swim', week.swim, x.sessions, monday, goals.swim), ...cardioFor('walk', week.walk, x.sessions, monday, goals.walk),
  ];
  const done = x.log.filter((e) => days.includes(e.day));
  for (const e of done) take(want, { kind: e.kind, name: e.title });
  for (const h of held) take(want, h);
  // Your every-week sessions go in next. One that a shift gets in the way of is planned like any other.
  const pins: PlanItem[] = [];
  for (const u of usual) {
    const day = days[u.weekday], i = want.findIndex((w) => same(w, u));
    if (i < 0 || day < from || held.some((h) => h.usual === u.id)) continue;
    const at = u.at ?? openings(day, x.shifts, times).filter((a) => !pins.some((p) => p.day === day && p.at === a)).sort((a, b) => mismatch(u.kind, a, times) - mismatch(u.kind, b, times))[0];
    if (at == null || (day === x.today && at <= x.nowMin) || clashes(day, at, x.shifts)) continue;
    pins.push({ ...want.splice(i, 1)[0], id: `${monday}-${u.id}`, day, at, set: u.at != null, usual: u.id });
  }
  const near = x.log.filter((e) => e.day >= addDays(monday, -1) && e.day <= days[6]);
  const fixed = near.map((e): Placed => ({ kind: e.kind, name: e.title, day: e.day, at: 0, metres: e.metres ?? null }));
  return [...pins, ...fit(want, fixed, days, x.shifts, times, from, x.today >= monday ? x.nowMin : 0, [...held, ...pins])].sort((a, b) => (a.day === b.day ? a.at - b.at : a.day < b.day ? -1 : 1));
}

const count = (n: number, one: string) => `${['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][n]} ${one}${n === 1 ? '' : 's'}`;

/** Suggests fewer gym sessions in a heavy week of shifts, but never under three. */
export function gymAdvice(days: string[], shifts: Shifts, usual: number): { gym: number; reason: string } | null {
  const w = days.map((d) => shifts[d]).filter((s) => !!s), nights = w.filter((s) => s!.kind === 'night').length, lates = w.filter((s) => s!.kind === 'late').length, dayShifts = w.length - nights - lates;
  const gym = nights >= 3 || w.length >= 6 || (w.length >= 4 && nights + lates >= 3) || (w.length >= 5 && nights >= 2) ? 3 : w.length >= 5 || nights >= 2 ? 4 : usual;
  if (gym >= usual || usual <= 3) return null;
  const parts = [dayShifts ? count(dayShifts, 'day shift') : '', lates ? count(lates, 'late shift') : '', nights ? count(nights, 'night shift') : ''].filter(Boolean);
  return { gym, reason: `You have ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]}.` };
}

export type Status = 'done' | 'missed' | 'next' | 'skipped';
export type Row = { item: PlanItem; status: Status; entry: Entry | null };

/** Matches the plan with what was logged since it was approved. A session done on another day of the week still counts. */
export function track(items: PlanItem[], log: (Entry & { day: string })[], days: string[], today: string, since = 0): { rows: Row[]; extra: (Entry & { day: string })[] } {
  const free = log.filter((e) => days.includes(e.day)), got = new Map<string, Entry & { day: string }>();
  const like = (i: PlanItem, e: Entry) => e.kind === i.kind && (i.kind !== 'gym' || e.title === i.name);
  for (const test of [(i: PlanItem, e: Entry & { day: string }) => e.day === i.day && like(i, e), (i: PlanItem, e: Entry & { day: string }) => like(i, e), (i: PlanItem, e: Entry & { day: string }) => e.day === i.day && e.kind === i.kind])
    for (const i of items) { if (got.has(i.id) || i.done) continue; const k = free.findIndex((e) => e.at >= since && test(i, e)); if (k >= 0) got.set(i.id, free.splice(k, 1)[0]); }
  return { rows: items.map((item) => ({ item, entry: got.get(item.id) ?? null, status: item.done || got.has(item.id) ? 'done' : item.skipped ? 'skipped' : item.day < today ? 'missed' : 'next' })), extra: free };
}

/** A better day for one missed session, or null when the rest of the week has no sensible room. */
export function rescue(missed: PlanItem, rows: Row[], extra: (Entry & { day: string })[], days: string[], shifts: Shifts, times: Times, today: string, nowMin: number): PlanItem | null {
  const others: Placed[] = [...rows.filter((r) => r.item.id !== missed.id && (r.status === 'done' || r.status === 'next')).map((r) => ({ ...r.item, day: r.entry ? (r.entry as Entry & { day: string }).day : r.item.day })), ...extra.map((e) => ({ kind: e.kind, name: e.title, day: e.day, at: 0, metres: e.metres ?? null }))];
  const before = cost(others, days, shifts);
  const options = days.filter((d) => d >= today).flatMap((day) => openings(day, shifts, times).filter((at) => (day > today || at > nowMin) && !others.some((o) => o.day === day && o.at === at)).map((at) => ({ ...missed, day, at })))
    .map((item) => ({ item, c: cost([...others, item], days, shifts) - before + mismatch(item.kind, item.at, times) })).sort((a, b) => a.c - b.c);
  return options[0] && options[0].c < 14 ? options[0].item : null;
}
