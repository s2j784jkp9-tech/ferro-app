import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { dayKey, weekNumber } from './core/calendar';
import { dayLabel, num, time } from './core/util';
import { longest, predict } from './health/stats';
import type { Kind, Session } from './health/types';
import { DatePick } from './pick';
import type { Goal } from './plan/types';
import { useStore } from './store';
import { C } from './theme';
import { Btn, Field, IconButton, Sheet, T } from './ui';

const km = (m: number) => `${num(Math.round(m / 10) / 100)} km`;
const by = (day: string) => `by ${dayLabel(new Date(`${day}T12:00:00`).getTime())}`;
/** A goal in a few words, such as "10 km in 1:00:00 by 30 Jun 2027". */
export const goalText = (g: Goal) => [km(g.metres!), g.seconds ? `in ${time(g.seconds)}` : '', g.by ? by(g.by) : ''].filter(Boolean).join(' ');

const Bar = ({ left, right, share, color }: { left: string; right: string; share: number; color: string }) => (
  <View style={{ gap: 8 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><T f="medium" style={{ flexShrink: 1 }}>{left}</T><T size={14} color={C.muted} style={{ flexShrink: 0 }}>{right}</T></View>
    <View style={{ height: 10, borderRadius: 4, backgroundColor: C.raised, overflow: 'hidden' }}><View style={{ height: 10, borderRadius: 4, backgroundColor: color, width: `${Math.min(1, share) * 100}%` }} /></View>
  </View>
);

/** Your goals for one kind of cardio and how close you are. */
export function Goals({ kind, list }: { kind: Kind; list: Session[] }) {
  const { settings } = useStore(), [open, setOpen] = useState(false);
  const g = settings.goals[kind], c = C[kind], thisWeek = weekNumber(Date.now()), week = list.filter((s) => weekNumber(s.startedAt) === thisWeek);
  const done = week.reduce((a, s) => a + s.metres, 0), far = longest(list), guess = g.metres && g.seconds ? predict(list, g.metres) : null;
  // Walks keep their count for the week until you set something else.
  const count = kind === 'walk' && !g.metres && !g.week && settings.week.walk > 0;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <View style={{ flex: 1, gap: 12 }}>
          {g.metres != null && <Bar left={goalText(g)} right={g.seconds && far >= g.metres ? (guess ? `about ${time(guess)} now` : 'No recent time') : `${km(far)} longest`} share={g.seconds && far >= g.metres ? (guess ? g.seconds / guess : 0) : far / g.metres} color={c} />}
          {g.week != null && <Bar left={`${km(g.week)} a week`} right={`${km(done)} this week`} share={done / g.week} color={c} />}
          {count && <Bar left={`${settings.week.walk} ${settings.week.walk === 1 ? 'walk' : 'walks'} a week`} right={`${week.length} this week`} share={week.length / settings.week.walk} color={c} />}
          {g.metres == null && g.week == null && !count && <T color={C.muted}>No {kind} goal yet.</T>}
        </View>
        <View style={{ marginRight: -12 }}><IconButton name="pen" size={20} color={C.muted} label={`Change ${kind} goals`} onPress={() => setOpen(true)} /></View>
      </View>
      <GoalSheet kind={kind} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const read = (s: string) => { const n = Number(s.replace(',', '.')); return s.trim() && Number.isFinite(n) && n > 0 ? n : null; };
function Amount({ label, sub, unit, value, onChange }: { label: string; sub?: string; unit: string; value: string; onChange: (s: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52 }}>
      <View style={{ flex: 1 }}><T f="medium">{label}</T>{!!sub && <T size={14} color={C.muted}>{sub}</T>}</View>
      <Field value={value} onChangeText={(x) => onChange(x.replace(/[^0-9.,]/g, ''))} placeholder="None" accessibilityLabel={`${label}, ${unit}`} keyboardType="decimal-pad" selectTextOnFocus maxLength={6} style={{ width: 84, textAlign: 'center', backgroundColor: C.card, paddingHorizontal: 8 }} />
      <T color={C.muted} style={{ width: 28 }}>{unit}</T>
    </View>
  );
}

function GoalSheet({ kind, open, onClose }: { kind: Kind; open: boolean; onClose: () => void }) {
  const { settings, saveDoc } = useStore(), g = settings.goals[kind], today = dayKey(Date.now());
  const [far, setFar] = useState(''), [mins, setMins] = useState(''), [week, setWeek] = useState(''), [date, setDate] = useState<string | null>(null);
  useEffect(() => { if (open) { setFar(g.metres ? num(g.metres / 1000) : ''); setMins(g.seconds ? num(g.seconds / 60) : ''); setWeek(g.week ? num(g.week / 1000) : ''); setDate(g.by); } }, [open]);
  const d = read(far), w = read(week), m = read(mins);
  const save = () => {
    onClose();
    saveDoc('settings', { ...settings, goals: { ...settings.goals, [kind]: { metres: d && Math.round(d * 1000), seconds: d && m ? Math.round(m * 60) : null, by: d ? date : null, week: w && Math.round(w * 1000) } satisfies Goal } });
  };
  return (
    <Sheet open={open} onClose={onClose} title={`${{ swim: 'Swim', run: 'Run', walk: 'Walk' }[kind]} goals`} text="Leave a box empty if you do not want that goal. New weekly plans build towards these slowly.">
      <Amount label="Distance in one go" unit="km" value={far} onChange={setFar} />
      {!!d && <Amount label="In a time of" sub="If you want one" unit="min" value={mins} onChange={setMins} />}
      {!!d && <DatePick value={date} today={today} onChange={setDate} />}
      <Amount label="Total each week" unit="km" value={week} onChange={setWeek} />
      <Btn color={C[kind]} title="Save goals" onPress={save} />
    </Sheet>
  );
}
