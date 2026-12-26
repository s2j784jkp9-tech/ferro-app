import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { num } from '../core/util';
import { feel } from '../feel';
import { C } from '../theme';
import { Btn, Field, Icon, Press, Row, T } from '../ui';
import { amountOf, dbFood, inDb, searchDb, type DbFood, type Serve } from './ausnut';
import { isOld, keepOld, likely, suggest, useDb } from './foods';
import type { Item, SavedMeal } from './types';

const n0 = (x: number) => Math.round(x).toLocaleString('en-AU');

/** Where a food's numbers come from, in a few words. */
export const sourceOf = (x: Item) => (inDb(x.ref) ? dbFood(x.ref)?.name ?? 'AUSNUT' : x.ref === 'estimate' ? 'Estimate' : x.ref === 'barcode' ? 'From the barcode' : '');

/** Database foods to choose from, with a search for when none of them is right. */
export function Matches({ item, onPick }: { item: Item; onPick: (f: DbFood) => void }) {
  const [q, setQ] = useState('');
  const first = useMemo(() => likely(item.name, 4), [item.name]);
  const list = q.trim() ? searchDb(q, 4) : first;
  return (
    <View style={{ gap: 4 }}>
      <Field value={q} onChangeText={setQ} placeholder="Search all foods" accessibilityLabel="Search all foods" autoCorrect={false} clearButtonMode="while-editing" style={{ backgroundColor: C.card }} />
      {list.map((f) => (
        <Row key={f.id} accessibilityRole="button" accessibilityLabel={`Use ${f.name}`} onPress={() => { feel.step(); onPick(f); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <T size={14} numberOfLines={2} style={{ flex: 1 }}>{f.name}</T><T>{n0(amountOf(f, item.grams || 100).kcal)}</T>
        </Row>
      ))}
      {!list.length && <T color={C.muted}>{q.trim() ? 'Nothing matches that. Try a simpler word.' : 'No close match. Search for it above.'}</T>}
    </View>
  );
}

/** Serves from the database. Tapping one fills in its weight. */
export const Serves = ({ list, grams, onPick }: { list: Serve[]; grams: number; onPick: (g: number) => void }) => list.length ? (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{list.slice(0, 6).map((s) => {
    const on = s.grams === grams;
    return <Press key={s.label} accessibilityRole="button" accessibilityLabel={`${s.label}, ${num(s.grams)} grams`} accessibilityState={{ selected: on }} onPress={() => { feel.step(); onPick(s.grams); }} style={{ minHeight: 44, maxWidth: '100%', paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.food : C.button }}><T f="medium" size={14} numberOfLines={1} color={on ? C.dark : C.text}>{s.label}</T></Press>;
  })}</View>
) : null;

export const needsUpdate = (m: SavedMeal) => m.items.some(isOld);

/** Offers database numbers for the older foods in a saved meal. The answer is kept, so it is asked once. */
export function MealUpdate({ meal, onDone }: { meal: SavedMeal; onDone: (m: SavedMeal) => void }) {
  const [picks, setPicks] = useState(() => meal.items.map((x) => (isOld(x) ? suggest(x) : null)));
  const [open, setOpen] = useState<number | null>(null);
  if (open != null) return (
    <>
      <T f="medium" size={16}>{meal.items[open].name}</T>
      <Matches item={meal.items[open]} onPick={(f) => { setPicks((p) => p.map((x, i) => (i === open ? f : x))); setOpen(null); }} />
      <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Keep this one as it is" onPress={() => { setPicks((p) => p.map((x, i) => (i === open ? null : x))); setOpen(null); }} />
    </>
  );
  return (
    <>
      {meal.items.map((x, i) => isOld(x) && (
        <Row key={i} accessibilityRole="button" accessibilityLabel={`Change the match for ${x.name}`} onPress={() => setOpen(i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <View style={{ flex: 1 }}><T numberOfLines={1}>{x.name}</T><T size={14} color={C.muted} numberOfLines={2}>{picks[i]?.name ?? 'No close match. Tap to find one.'}</T></View>
          <T color={C.muted}>{picks[i] ? `${n0(x.kcal)} to ${n0(useDb(x, picks[i]).kcal)}` : n0(x.kcal)}</T><Icon name="chevron" size={20} color={C.muted} />
        </Row>
      ))}
      <Btn color={C.food} title="Use the AUSNUT numbers" disabled={!picks.some(Boolean)} onPress={() => onDone({ ...meal, items: meal.items.map((x, i) => useDb(x, picks[i])) })} />
      <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Keep the old numbers" onPress={() => onDone({ ...meal, items: meal.items.map(keepOld) })} />
    </>
  );
}
export const UPDATE_TEXT = 'These foods still have the old numbers. AUSNUT has official ones. Tap a food to change its match.';
