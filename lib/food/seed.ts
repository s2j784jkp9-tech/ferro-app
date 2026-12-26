import type { FoodEntry, Weight } from './types';

/** Days logged in Lose It! arrive from Apple Health as one total each. */
export function readFoodSeed(s: { days: { day: string; kcal: number; protein: number; carbs: number; fat: number }[]; weights: Weight[] }): { entries: FoodEntry[]; weights: Weight[] } {
  return { weights: s.weights, entries: s.days.map((d) => ({ id: 'loseit-' + d.day, at: new Date(d.day + 'T12:00:00').getTime(), meal: 'Snacks', name: 'Whole day from Lose It!', grams: null, ...d })) };
}
