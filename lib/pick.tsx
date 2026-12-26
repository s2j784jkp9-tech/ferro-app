import React, { useState } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import { View } from 'react-native';
import { Press } from './motion';
import { feel } from './feel';
import { T } from './text';
import { C } from './theme';
import { Stepper } from './ui';
import { addDays, between } from './food/math';
import { dayLabel } from './core/util';
import { clockTime } from './plan/shifts';

const Choice = ({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) => (
  <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => { feel.step(); onPress(); }} style={{ minHeight: 44, flexGrow: 1, flexBasis: '22%', borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.text : C.button }}>
    <T f="medium" size={14} color={on ? C.dark : C.text}>{label}</T>
  </Press>
);

const date = (min: number) => new Date(2026, 0, 1, 0, min);
/** The minute a chosen time means between `min` and `max`, which can run past midnight. A time outside them moves to the nearer end. */
export function fitTime(v: number, min: number, max: number): number {
  if (v >= min) return Math.min(v, max);
  return v + 1440 <= max ? v + 1440 : min - v <= v + 1440 - max ? min : max;
}
/** A time of day, to the minute, on the iPhone's own wheel. */
export function TimeRow({ label, sub, value, min, max, onChange }: { label: string; sub?: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const [reset, setReset] = useState(0), late = max >= 1440;
  const pick = (d: Date) => {
    const v = d.getHours() * 60 + d.getMinutes(), to = fitTime(v, min, max);
    if (to !== value) onChange(to);
    // Nothing changed in the app, so the wheel has to be told to go back.
    else if (v !== value % 1440) setReset((n) => n + 1);
  };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingRight: 4 }}>
      <View style={{ flex: 1 }}><T f="medium">{label}</T>{!!sub && <T size={14} color={C.muted}>{sub}</T>}</View>
      <DateTimePicker key={reset} mode="time" display="compact" themeVariant="dark" accessibilityLabel={label} value={date(value % 1440)} minimumDate={late ? undefined : date(min)} maximumDate={late ? undefined : date(max)} onValueChange={(_, d) => pick(d)} />
    </View>
  );
}

/** A time of day: tap close to it, then choose the exact minute. `null` is any time, offered only when `loose` is on. */
export function TimePick({ value, loose, start, onChange }: { value: number | null; loose?: boolean; /** What the wheel shows when no time is chosen yet. */ start: number; onChange: (v: number | null) => void }) {
  return (
    <View style={{ gap: 8 }}>
      {loose && <Choice label="Any time" on={value == null} onPress={() => onChange(null)} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[360, 480, 600, 720, 900, 1020, 1080, 1200].map((t) => <Choice key={t} label={clockTime(t)} on={value === t} onPress={() => onChange(t)} />)}</View>
      <TimeRow label="Starts at" sub={value == null ? 'Any time, until you choose one' : undefined} value={value ?? start} min={240} max={1425} onChange={onChange} />
    </View>
  );
}

const noon = (day: string) => new Date(`${day}T12:00:00`).getTime();
/** A date to reach something by, in whole weeks from today. `null` is no date. */
export function DatePick({ value, today, onChange }: { value: string | null; today: string; onChange: (v: string | null) => void }) {
  const weeks = value ? Math.max(1, Math.ceil(between(today, value) / 7)) : 12;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Choice label="No date" on={value == null} onPress={() => onChange(null)} />
        {([[4, '1 month'], [13, '3 months'], [26, '6 months']] as const).map(([n, label]) => <Choice key={n} label={label} on={value === addDays(today, n * 7)} onPress={() => onChange(addDays(today, n * 7))} />)}
      </View>
      {value && <Stepper label={dayLabel(noon(value))} sub={weeks === 1 ? '1 week from now' : `${weeks} weeks from now`} value={weeks} min={1} max={104} onChange={(n) => onChange(addDays(value, (n - weeks) * 7))} />}
    </View>
  );
}
