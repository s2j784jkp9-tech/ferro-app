import { amountOf, dbFood, inDb } from './ausnut';
import type { Carbs, Estimate, FoodEntry, Found, Item, Meal, Nutrients, Plan, Profile, Weight } from './types';

export const NONE: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
export const sum = (list: Nutrients[]): Nutrients => list.reduce((t, x) => ({ kcal: t.kcal + x.kcal, protein: t.protein + x.protein, carbs: t.carbs + x.carbs, fat: t.fat + x.fat }), NONE);
const one = (n: number) => Math.round(n * 10) / 10;
export const times = <T extends Nutrients>(x: T, f: number): T => ({ ...x, kcal: Math.round(x.kcal * f), protein: one(x.protein * f), carbs: one(x.carbs * f), fat: one(x.fat * f) });
export const resize = <X extends Item>(x: X, grams: number): X => {
  // Database foods are worked out again from 100 g, so nothing is lost to rounding.
  const f = dbFood(x.ref);
  return f ? { ...x, ...amountOf(f, grams, x.name) } : x.grams ? { ...times(x, grams / x.grams), grams } : x;
};

export const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number), t = new Date(y, m - 1, d + n);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
};
const serial = (day: string) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
export const between = (a: string, b: string) => serial(b) - serial(a);

export function mealNow(t = new Date()): Meal {
  const h = t.getHours() + t.getMinutes() / 60;
  return h >= 4 && h < 10.5 ? 'Breakfast' : h >= 10.5 && h < 15 ? 'Lunch' : h >= 17 && h < 21.5 ? 'Dinner' : 'Snacks';
}

/** The estimate with the answers applied: extra items added, and portions scaled. */
export function applyAnswers(e: Estimate, answers: (number | null)[]): Found[] {
  const chosen = e.questions.map((q, i) => (answers[i] == null ? null : q.options[answers[i]!])).filter((o) => !!o);
  const f = chosen.reduce((t, o) => t * o!.factor, 1);
  return [...e.items.map((x) => (f === 1 ? x : { ...times(x, f), grams: x.grams == null ? null : Math.round(x.grams * f) })), ...chosen.flatMap((o) => (o!.add ? [o!.add] : []))];
}

export const KCAL_PER_KG = 7700;
/** The app never suggests eating less than this. */
export const FLOOR = { male: 1500, female: 1200 };
const round = (n: number, to: number) => Math.round(n / to) * to;

/**
 * Splits calories. Balanced sets protein and fat from goal weight and leaves the rest to carbs.
 * The lower carb splits set carbs first, raise protein, and leave the rest to fat.
 */
export function macros(kcal: number, goalKg: number, style: Carbs = 'balanced'): Nutrients {
  if (style === 'balanced') {
    const protein = round(goalKg * 1.8, 5), fat = Math.min(round(goalKg * 0.8, 5), round((kcal * 0.35) / 9, 5));
    return { kcal, protein, fat, carbs: Math.max(0, round((kcal - protein * 4 - fat * 9) / 4, 5)) };
  }
  const quarter = round((kcal * 0.25) / 4, 5), carbs = style === 'low' ? Math.min(130, quarter) : quarter;
  const protein = Math.min(round(goalKg * 2.2, 5), round((kcal * 0.35) / 4, 5));
  return { kcal, protein, carbs, fat: round((kcal - protein * 4 - carbs * 4) / 9, 5) };
}

export type Target = { plan: Plan; maintenance: number; /** The day the goal weight would be reached. */ reach: string; slower: boolean };

/** A daily target from the Mifflin-St Jeor equation and the weight and date being aimed for. */
export function makeTarget(p: Profile, kg: number, today: string): Target {
  const rest = 10 * kg + 6.25 * p.heightCm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
  const maintenance = round(rest * p.activity, 10);
  const weeks = Math.max(1, between(today, p.goalDay) / 7), left = Math.max(0, kg - p.goalKg);
  // At most 1% of body weight or 1 kg a week, and never more than a quarter below maintenance.
  const most = Math.min(1, kg * 0.01, (maintenance * 0.25 * 7) / KCAL_PER_KG);
  const wanted = Math.min(left / weeks, most);
  const kcal = Math.max(FLOOR[p.sex], round(maintenance - (wanted * KCAL_PER_KG) / 7, 50));
  const rate = Math.max(0, Math.min(wanted, ((maintenance - kcal) * 7) / KCAL_PER_KG + 0.03));
  const reach = left && rate ? addDays(today, Math.round((left / rate) * 7)) : p.goalDay;
  return { plan: { ...macros(kcal, p.goalKg, p.carbs), rate: Math.round(rate * 100) / 100, profile: p, setOn: today, checkedOn: today }, maintenance, reach, slower: between(p.goalDay, reach) > 7 };
}

/** Kilograms gained or lost a week, from a straight line through the weigh-ins. */
export function trend(weights: Weight[], today: string, days = 28): { perWeek: number; count: number; span: number } | null {
  const w = weights.filter((x) => between(x.day, today) <= days && between(x.day, today) >= 0).sort((a, b) => between(b.day, a.day));
  if (w.length < 2) return null;
  const xs = w.map((x) => serial(x.day)), mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = w.reduce((a, b) => a + b.kg, 0) / w.length;
  const den = xs.reduce((t, x) => t + (x - mx) ** 2, 0);
  if (!den) return null;
  return { perWeek: (xs.reduce((t, x, i) => t + (x - mx) * (w[i].kg - my), 0) / den) * 7, count: w.length, span: xs[xs.length - 1] - xs[0] };
}

export const dayTotals = (entries: FoodEntry[]) => {
  const out = new Map<string, Nutrients>();
  for (const e of entries) out.set(e.day, sum([out.get(e.day) ?? NONE, e]));
  return out;
};

/** AUSNUT numbers differ from the older ones, so the first 3 weeks after changing over would compare unlike with unlike. Gives the day the check starts again, or null. */
export function pausedUntil(entries: FoodEntry[], today: string): string | null {
  const first = entries.reduce<string | null>((a, e) => (inDb(e.ref) && (!a || e.day < a) ? e.day : a), null);
  if (!first || !entries.some((e) => e.day < first && e.ref == null)) return null;
  const until = addDays(first, 21);
  return today < until ? until : null;
}

export type CheckIn = { kcal: number; title: string; reason: string };

/** Once a week, compares what you ate with what your weight did and suggests a small change. */
export function checkIn(plan: Plan | null, entries: FoodEntry[], weights: Weight[], today: string): CheckIn | null {
  if (pausedUntil(entries, today)) return null;
  if (!plan || between(plan.setOn, today) < 14 || between(plan.checkedOn, today) < 7) return null;
  const days = [...dayTotals(entries)].filter(([d, t]) => between(d, today) >= 1 && between(d, today) <= 21 && t.kcal >= 800);
  const t = trend(weights, today, 21);
  // Too little to go on would give bad advice.
  if (days.length < 10 || !t || t.count < 3 || t.span < 10) return null;
  const eaten = days.reduce((a, [, x]) => a + x.kcal, 0) / days.length;
  const maintenance = eaten - (t.perWeek / 7) * KCAL_PER_KG;
  const ideal = maintenance - (plan.rate / 7) * KCAL_PER_KG;
  const kcal = Math.max(FLOOR[plan.profile.sex], round(plan.kcal + Math.max(-150, Math.min(150, ideal - plan.kcal)), 50));
  const change = kcal - plan.kcal;
  if (Math.abs(change) < 75) return null;
  const n = (x: number) => Math.abs(x).toFixed(1);
  const did = Math.abs(t.perWeek) < 0.05 ? 'Your weight has held steady' : `You ${t.perWeek < 0 ? 'lost' : 'gained'} about ${n(t.perWeek)} kg a week`;
  return { kcal, title: `${change < 0 ? 'Lower' : 'Raise'} your target to ${kcal.toLocaleString('en-AU')} kcal?`, reason: `${did} over the last 3 weeks. Your plan is to lose ${n(plan.rate)} kg a week.` };
}

export const daysWithoutCheck = (plan: Plan, today: string) => between(plan.checkedOn, today);
export const newTarget = (plan: Plan, kcal: number, today: string): Plan => ({ ...plan, ...macros(kcal, plan.profile.goalKg, plan.profile.carbs), checkedOn: today });
