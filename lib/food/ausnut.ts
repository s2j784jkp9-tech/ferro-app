import type { Item } from './types';

// AUSNUT 2023, © Food Standards Australia New Zealand. scripts/ausnut.py makes the file from the official spreadsheets.
type Raw = { nutrients: [name: string, unit: string][]; foods: string };
export type Serve = { label: string; grams: number };
export type DbFood = { id: string; name: string; /** Per 100 g. */ kcal: number; protein: number; carbs: number; fat: number; serves: Serve[] };
type Kept = DbFood & { words: string[]; /** Brands named in its serves, and cooked when the name says how. */ more: Set<string>; values: string };

const COLUMN = { kj: 0, protein: 3, fat: 4, carbs: 6 };
/** A food measured by AUSNUT has its key here. The other values say why there is none. */
export const inDb = (ref: string | null | undefined): boolean => !!ref && /^F\d+$/.test(ref);

/** Everyday words, swapped for the ones the database uses. */
const PHRASES: [RegExp, string][] = [
  [/\bfull cream\b/g, 'regular fat'], [/\b(no|zero) fat\b|\bfat free\b/g, 'low fat'], [/\b(soy|almond|oat) milk\b/g, '$1 beverage'], [/\bweetbix\b/g, 'weet bix'], [/\b(hot chips|french fries|fries)\b/g, 'potato chips'],
  [/\b(coke|coca[ -]?cola)\b/g, 'cola soft drink'], [/\bsteak and\b/g, 'steak &'], [/\b(ground|minced) (beef|pork|lamb|chicken|turkey)\b/g, '$2 mince'],
];
const SAME: Record<string, string> = { yogurt: 'yoghurt', shrimp: 'prawn', roast: 'roasted', barbecued: 'bbqd', bbq: 'bbqd', wholewheat: 'wholemeal', tomatoe: 'tomato', potatoe: 'potato', mangoe: 'mango', leave: 'leaf', chili: 'chilli', cilantro: 'coriander', aubergine: 'eggplant', courgette: 'zucchini' };
const SKIP = new Set(['a', 'an', 'and', 'the', 'of', 'with', 'in', 'on', 'or', 'some', 'my', 'from', 'for', 'x', 'g', 'ml', 'not', 'further', 'defined', 'to', 'as', 'per', 'type', 'style', 'commercial']);
const stem = (w: string) => { const x = w.length > 4 && w.endsWith('ies') ? w.slice(0, -3) + 'y' : w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w; return SAME[x] ?? x; };
export const wordsOf = (s: string) => [...new Set(s.toLowerCase().replace(/['’]/g, '').split(/[^a-z0-9%<>~]+/).filter((w) => w && !SKIP.has(w)).map(stem))];
/** The words in something typed, said or written by Claude. */
const asking = (s: string) => wordsOf(PHRASES.reduce((t, [from, to]) => t.replace(from, to), s.toLowerCase()));

type Db = { list: Kept[]; byId: Map<string, Kept>; weight: Map<string, number>; nutrients: Raw['nutrients'] };
let db: Db | null = null;
/** Unpacked the first time it is needed, so opening the app stays quick. */
function open(): Db {
  if (db) return db;
  const raw = require('./ausnut2023.json') as Raw;
  const list = raw.foods.split('\n').map((line): Kept => {
    const [id, name, values, serves] = line.split('\t'), v = values.split(',', 7).map(Number), words = wordsOf(name);
    const more = new Set(serves ? wordsOf(serves.replace(/[\d.]+=1? ?/g, ' ')) : []);
    if (/\b(baked|boiled|fried|grilled|roasted|steamed|toasted)\b/.test(name)) more.add('cooked');
    return { id, name, values, words, more, kcal: v[COLUMN.kj] / 4.184, protein: v[COLUMN.protein], carbs: v[COLUMN.carbs], fat: v[COLUMN.fat], serves: serves ? serves.split(';').map((s) => { const at = s.indexOf('='); return { grams: Number(s.slice(0, at)), label: s.slice(at + 1) }; }) : [] };
  });
  const seen = new Map<string, number>();
  for (const f of list) for (const w of new Set([...f.words, ...f.more])) seen.set(w, (seen.get(w) ?? 0) + 1);
  // Rare words say more about a food than common ones.
  const weight = new Map([...seen].map(([w, n]) => [w, Math.log(list.length / n) + 0.5]));
  return (db = { list, byId: new Map(list.map((f) => [f.id, f])), weight, nutrients: raw.nutrients });
}

export const dbFood = (id: string | null | undefined): DbFood | null => (id && inDb(id) ? open().byId.get(id) ?? null : null);

const one = (n: number) => Math.round(n * 10) / 10;
/** An amount of a database food. `name` keeps your own words for it. */
export const amountOf = (f: DbFood, grams: number, name = f.name): Item => {
  const x = grams / 100;
  return { name, grams, kcal: Math.round(f.kcal * x), protein: one(f.protein * x), carbs: one(f.carbs * x), fat: one(f.fat * x), ref: f.id };
};
/** The serve to start from. */
export const usualServe = (f: DbFood): Serve => f.serves.find((s) => /medium|regular|375 ml/.test(s.label)) ?? f.serves.find((s) => !/tablespoon|teaspoon/.test(s.label) && s.grams >= 15) ?? f.serves[0] ?? { label: '100 g', grams: 100 };

/** How well a food fits some words, from 0 to 1. Every word asked for counts, and extra words in the name count a little against it. */
function fit(f: Kept, asked: string[], weight: Map<string, number>, typing: boolean): number {
  let got = 0, all = 0;
  asked.forEach((w, i) => {
    const v = weight.get(w) ?? 9, at = f.words.indexOf(w);
    all += v;
    if (at >= 0) got += v * (at === 0 ? 1.15 : 1);
    else if (f.more.has(w)) got += v * 0.9;
    // The last word may still be half typed.
    else if (typing && i === asked.length - 1 && w.length > 1 && f.words.some((x) => x.startsWith(w))) got += v * 0.8;
  });
  return all ? got / all - 0.012 * Math.max(0, f.words.length - asked.length) : 0;
}

/** Foods with every word typed, best first. */
export function searchDb(q: string, most = 40): DbFood[] {
  const { list, weight } = open(), asked = asking(q);
  if (!asked.length) return [];
  const last = asked[asked.length - 1], has = (f: Kept, w: string) => f.words.includes(w) || f.more.has(w) || (w === last && f.words.some((x) => x.startsWith(w)));
  return list.filter((f) => asked.every((w) => has(f, w)))
    .map((f) => ({ f, s: fit(f, asked, weight, true) })).sort((a, b) => b.s - a.s).slice(0, most).map((x) => x.f);
}

/** The closest foods to a description, even when no name has every word. */
export function closest(text: string, most = 12): { food: DbFood; score: number }[] {
  const { list, weight } = open(), asked = asking(text);
  if (!asked.length) return [];
  return list.map((food) => ({ food, score: fit(food, asked, weight, false) })).filter((x) => x.score > 0.25).sort((a, b) => b.score - a.score).slice(0, most);
}

/** True when two foods are far enough apart, gram for gram, that one is probably the wrong match. */
export function farApart(x: Item, f: DbFood): boolean {
  if (!x.grams) return false;
  const a = (x.kcal / x.grams) * 100;
  return Math.abs(a - f.kcal) > Math.max(40, 0.35 * Math.max(a, f.kcal));
}

export type Amount = { name: string; unit: string; value: number };
/** Every nutrient in what was eaten, and the foods that could not be counted. */
export function nutrientsIn(items: Item[]): { all: Amount[]; missing: string[] } {
  const { byId, nutrients } = open(), total = nutrients.map(() => 0), missing: string[] = [];
  for (const x of items) {
    const f = x.ref && x.grams ? byId.get(x.ref) : undefined;
    if (!f) { if (x.kcal > 0) missing.push(x.name); continue; }
    f.values.split(',').forEach((v, i) => { total[i] += (Number(v) * x.grams!) / 100; });
  }
  return { all: nutrients.map(([name, unit], i) => ({ name, unit, value: total[i] })), missing };
}
