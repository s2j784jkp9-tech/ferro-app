import type { Item } from './types';

export const FIELDS = 'product_name,brands,nutriments,serving_quantity';

/** Turns an Open Food Facts product into a food, using its serving size when there is one. */
export function readProduct(json: any): Item | null {
  const p = json?.product, n = p?.nutriments;
  const get = (k: string) => { const v = Number(n?.[k + '_100g']); return Number.isFinite(v) ? v : null; };
  const kcal = get('energy-kcal') ?? (get('energy') == null ? null : get('energy')! / 4.184);
  const name = [String(p?.brands ?? '').split(',')[0].trim(), String(p?.product_name ?? '').trim()].filter(Boolean).join(' ');
  if (kcal == null || !name) return null;
  const serving = Number(p.serving_quantity), grams = serving > 0 && serving < 2000 ? Math.round(serving) : 100, f = grams / 100;
  const g = (k: string) => Math.round((get(k) ?? 0) * f * 10) / 10;
  return { name: name.slice(0, 60), grams, kcal: Math.round(kcal * f), protein: g('proteins'), carbs: g('carbohydrates'), fat: g('fat'), ref: 'barcode' };
}

export async function lookUp(code: string): Promise<Item> {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}?fields=${FIELDS}`, { headers: { 'User-Agent': 'FitnessApp/0.1 (personal use)' } });
  const item = r.ok || r.status === 404 ? readProduct(await r.json().catch(() => null)) : null;
  if (!item) throw new Error(r.ok || r.status === 404 ? 'That product is not in the database. Try a photo of the label instead.' : 'The product database could not be reached. Try again.');
  return item;
}
