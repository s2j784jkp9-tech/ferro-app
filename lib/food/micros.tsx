import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { C } from '../theme';
import { Btn, Card, T } from '../ui';
import { nutrientsIn, type Amount } from './ausnut';
import type { Item } from './types';

const SHORT: [name: string, label: string][] = [['Dietary fibre', 'Fibre'], ['Total sugars', 'Sugars'], ['Sodium (Na)', 'Sodium'], ['Iron (Fe)', 'Iron'], ['Calcium (Ca)', 'Calcium'], ['Vitamin C', 'Vitamin C'], ['Vitamin D3 equivalents', 'Vitamin D'], ['Cobalamin (B12)', 'Vitamin B12'], ['Dietary folate equivalents', 'Folate']];
/** Already shown at the top of the page. */
const ABOVE = ['Energy with dietary fibre', 'Protein', 'Total fat', 'Available carbohydrate, without sugar alcohols'];
const show = ({ value: v, unit }: Amount) => `${v >= 10 ? Math.round(v).toLocaleString('en-AU') : Math.round(v * 10) / 10} ${unit === 'ug' ? 'µg' : unit}`;

/** Vitamins, minerals and the rest for one day. Foods without a database match are named, never counted as zero. */
export function Micros({ items }: { items: Item[] }) {
  const [all, setAll] = useState(false);
  const { all: list, missing } = useMemo(() => nutrientsIn(items), [items]);
  if (!items.length) return null;
  const none = missing.length === items.filter((x) => x.kcal > 0).length && missing.length > 0;
  const names = [...new Set(missing)], by = new Map(list.map((x) => [x.name, x])), used = new Set([...ABOVE, ...SHORT.map(([n]) => n)]);
  const line = (label: string, x: Amount) => <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, minHeight: 32, alignItems: 'center' }}><T style={{ flex: 1 }}>{label}</T><T color={none ? C.muted : C.text}>{none ? 'Unknown' : `${missing.length ? 'At least ' : ''}${show(x)}`}</T></View>;
  return (
    <Card style={{ paddingVertical: 12 }}>
      <T f="medium" size={16}>Vitamins and minerals</T>
      {SHORT.map(([name, label]) => line(label, by.get(name)!))}
      {all && !none && list.filter((x) => !used.has(x.name)).map((x) => line(x.name, x))}
      {names.length > 0 && <T size={14} color={C.muted} style={{ marginTop: 4 }}>Not known for {names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ')}.</T>}
      {!none && <Btn kind="plain" color={C.muted} title={all ? 'Show fewer' : 'Show all nutrients'} style={{ alignSelf: 'flex-start', paddingHorizontal: 0, minHeight: 44 }} onPress={() => setAll(!all)} />}
    </Card>
  );
}
