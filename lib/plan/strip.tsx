import React from 'react';
import { View } from 'react-native';
import { NAMES, type Activity } from '../core/calendar';
import { C } from '../theme';
import { Lane, T, type LaneState, Press } from '../ui';
import { dayOf, type Logged } from './state';
import type { Row } from './build';

export type Chip = { key: string; kind: Activity; text: string; state: LaneState };
export const chipsFor = (day: string, rows: Row[], extra: Logged[]): Chip[] => [
  ...extra.filter((e) => e.day === day).map((e): Chip => ({ key: e.id, kind: e.kind, text: e.kind === 'gym' ? e.title : NAMES[e.kind], state: 'done' })),
  ...rows.filter((r) => dayOf(r) === day && r.status !== 'skipped').map((r): Chip => ({ key: r.item.id, kind: r.item.kind, text: r.item.kind === 'gym' ? r.item.name : NAMES[r.item.kind], state: r.status === 'done' ? 'done' : r.status === 'missed' ? 'missed' : 'next' })),
];

/** The week at a glance. A solid line is done, and a broken one is still to come. */
export const WeekStrip = ({ days, today, rows, extra, onPress }: { days: string[]; today: string; rows: Row[]; extra: Logged[]; onPress: () => void }) => (
  <Press to={0.98} accessibilityRole="button" accessibilityLabel="Open your week" onPress={onPress} style={{ flexDirection: 'row', gap: 4, backgroundColor: C.card, borderRadius: 16, paddingVertical: 16, paddingHorizontal: 12 }}>
    {days.map((d, i) => (
      <View key={d} style={{ flex: 1, gap: 12 }}>
        <T size={12} f={d === today ? 'medium' : 'body'} color={d === today ? C.text : C.muted} style={{ textAlign: 'center' }}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]}</T>
        {chipsFor(d, rows, extra).slice(0, 2).map((c) => (
          <View key={c.key} style={{ gap: 4 }}>
            <Lane across color={C[c.kind]} state={c.state} />
            <T size={12} numberOfLines={1} color={c.state === 'done' ? C.text : C.muted} style={{ textAlign: 'center' }}>{c.text}</T>
          </View>
        ))}
      </View>
    ))}
  </Press>
);
