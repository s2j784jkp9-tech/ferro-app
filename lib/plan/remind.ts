import { addDays } from '../food/math';
import { mealTimes } from './day';
import { anyTime, bedtime, firstNext } from './shifts';
import type { PlanItem, Settings, Shifts, Supplement, WeekPlan } from './types';
import { takenKey, weekKey } from './state';

/** What a reminder's Done button ticks off. */
export type Done = { kind: 'supplement'; id: string; day: string } | { kind: 'session'; id: string; monday: string };
/** The id stays the same from day to day of planning, so setting a reminder again replaces it. */
export type Reminder = { id: string; at: number; title: string; body: string; done?: Done };
type Input = {
  settings: Settings; shifts: Shifts; /** Every planned session, for working out bedtimes. */ items: PlanItem[];
  /** Sessions not done yet, with the week they belong to. */ open: (PlanItem & { monday: string })[];
  today: string; /** Any food logged today. */ ate: boolean; /** Supplements taken on a day. */ taken: (day: string) => string[]; now: number;
};

const when = (day: string, min: number) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 0, min).getTime(); };

/** When to ask about a supplement. Until you choose, midday, or before bed for the ones you take then. */
export const remindTime = (s: Supplement): number | 'bed' => s.remind ?? (s.when === 'bed' ? 'bed' : 720);

/** Every reminder for the next seven days, one for each thing and only if it is not done. The phone allows 64 at once, so this stays under that. */
export function reminders({ settings: s, shifts, items, open, today: from, ate, taken, now }: Input): Reminder[] {
  const out: Reminder[] = [];
  // Yesterday is included because its bedtime can be after midnight.
  for (let i = -1; i < 7; i++) {
    const day = addDays(from, i), breakfast = mealTimes(day, shifts).Breakfast ?? 480, bed = bedtime(day, shifts, s.sleepGoal, firstNext(day, items, shifts));
    // A session planned for later than the usual time gets an hour and a half to be finished first.
    if (s.reminders.session) for (const p of open.filter((o) => o.day === day)) out.push({ id: `session-${p.id}`, at: when(day, anyTime(p, shifts) ? s.remindAt.session : Math.max(s.remindAt.session, p.at + 90)), title: `${p.name} is not ticked off`, body: 'Tap Done if you have finished it.', done: { kind: 'session', id: p.id, monday: p.monday } });
    if (s.reminders.supplements) for (const x of s.supplements) {
      const t = remindTime(x), min = t === 'bed' ? (bed == null ? null : bed - 30) : Math.max(t, breakfast);
      // After a night shift breakfast is late, so nothing wakes you before it.
      if (min != null && !taken(day).includes(x.id)) out.push({ id: `supplement-${x.id}-${day}`, at: when(day, min), title: `${x.name} is not ticked off`, body: 'Tap Done if you have taken it.', done: { kind: 'supplement', id: x.id, day } });
    }
    if (s.reminders.meals && !(i === 0 && ate)) out.push({ id: `food-${day}`, at: when(day, s.remindAt.food), title: 'Log your food', body: 'Nothing is logged for today yet.' });
    const [y, m, d] = day.split('-').map(Number);
    if (s.reminders.weighIn && new Date(y, m - 1, d).getDay() === 0) out.push({ id: `weigh-${day}`, at: when(day, Math.max(breakfast, 480) - 15), title: 'Weigh in and check your week', body: 'Weigh yourself before breakfast, then look at next week.' });
  }
  return out.filter((r) => r.at > now + 60000).sort((a, b) => a.at - b.at).slice(0, 60);
}

/** The small records that change when reminders are answered with Done. Answering twice, or for something since removed, changes nothing. */
export function answered(docs: Record<string, unknown>, dones: Done[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}, read = (k: string) => out[k] ?? docs[k];
  for (const d of dones) {
    if (d.kind === 'supplement') {
      const k = takenKey(d.day), have = (read(k) as string[] | undefined) ?? [];
      if (!have.includes(d.id)) out[k] = [...have, d.id];
    } else {
      const k = weekKey(d.monday), plan = read(k) as WeekPlan | undefined;
      if (plan?.items.some((i) => i.id === d.id && !i.done)) out[k] = { ...plan, items: plan.items.map((i) => (i.id === d.id ? { ...i, done: true } : i)) };
    }
  }
  return out;
}
