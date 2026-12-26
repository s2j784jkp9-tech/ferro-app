import { useRouter } from 'expo-router';
import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { dayKey } from '../core/calendar';
import { dayLabel, longDate, num } from '../core/util';
import { addDays, between } from '../food/math';
import { noon } from '../food/screen';
import { dayOf, takenKey, weekOf } from '../plan/state';
import { useStore } from '../store';
import { C } from '../theme';
import { Btn, Card, Screen, T, Tick } from '../ui';
import { lastNight, reading, readiness, type Reading } from './stats';

const hm = (sec: number) => `${Math.floor(sec / 3600)} h ${String(Math.round((sec % 3600) / 60)).padStart(2, '0')}`;
const short = (sec: number) => `${Math.floor(sec / 3600)}:${String(Math.round((sec % 3600) / 60)).padStart(2, '0')}`;

export function Recovery({ bar }: { bar: React.ReactNode }) {
  const router = useRouter();
  const { body, health, settings, docs, log, saveDoc } = useStore();
  const today = dayKey(Date.now()), latest = [...body.days, ...body.nights].reduce((a, d) => (d.day > a ? d.day : a), '');
  // Older readings are still worth showing, as long as the page says how old they are.
  const day = latest && latest < today ? latest : today, old = day !== today;
  const r = readiness(body, day, settings.sleepGoal), hrv = reading(body.days, 'hrv', day), rhr = reading(body.days, 'rhr', day), night = lastNight(body.nights, day);
  const w = weekOf(docs, log, today, today), next = w.rows.find((x) => dayOf(x) === today && x.status === 'next')?.item;
  const what = next ? (next.kind === 'gym' ? next.name : next.kind === 'swim' ? 'your swim' : `your ${next.kind}`) : 'training';
  const title = old ? 'Recovery' : { ready: `Ready for ${what}`, steady: next ? `Take ${what} steady` : 'Take today steady', easy: 'Make today an easy one', unknown: 'Recovery' }[r.level];
  const taken = (docs[takenKey(today)] as string[] | undefined) ?? [];
  const week = Array.from({ length: 7 }, (_, i) => addDays(day, i - 6)), nights = week.map((d) => body.nights.find((n) => n.day === d)), had = nights.filter((n) => !!n).length;
  const vo2 = body.days.filter((d) => d.vo2 != null), v = vo2[vo2.length - 1];
  const top = Math.max(settings.sleepGoal * 60, ...nights.map((n) => n?.asleep ?? 0)), h = 90;
  const stages = night && night.deep + night.rem > 0 ? ([['Deep', night.deep, C.recovery], ['Core', night.core, '#6b6b70'], ['REM', night.rem, C.muted], ['Awake', night.awake, C.button]] as const) : [];
  return (
    <Screen title={title} lines={2} sub={old ? `Last readings from ${longDate(noon(day))}` : undefined} bar={bar}>
      <T>{r.reasons.join(' ')}{r.level === 'easy' ? ' A walk or an easy swim suits today better than a hard session.' : ''}</T>

      <Card style={{ gap: 8 }}>
        <T f="medium" size={16}>Supplements today</T>
        {settings.supplements.map((s) => (
          <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}><T f="medium" size={16}>{s.name}</T><T size={14} color={C.muted}>{s.when === 'bed' ? 'before bed' : 'with breakfast'}</T></View>
            <View style={{ flexDirection: 'row', gap: 4 }} accessible accessibilityLabel={`Taken ${Array.from({ length: 6 }, (_, i) => (docs[takenKey(addDays(today, i - 6))] as string[] | undefined)?.includes(s.id)).filter(Boolean).length} of the 6 days before today`}>{Array.from({ length: 6 }, (_, i) => { const on = (docs[takenKey(addDays(today, i - 6))] as string[] | undefined)?.includes(s.id); return <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: on ? C.recovery : C.raised }} />; })}</View>
            <Tick on={taken.includes(s.id)} color={C.recovery} label={`${s.name} taken`} onPress={() => saveDoc(takenKey(today), taken.includes(s.id) ? taken.filter((y) => y !== s.id) : [...taken, s.id])} />
          </View>
        ))}
        {!settings.supplements.length && <T color={C.muted}>None added yet.</T>}
        <Btn kind="plain" color={C.muted} title="Change supplements" style={{ alignSelf: 'flex-start', paddingHorizontal: 0, minHeight: 44 }} onPress={() => router.push('/settings')} />
      </Card>

      {night && (
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}><T f="medium" size={16}>{old ? 'That night' : 'Last night'}</T><T f="display" size={32} color={C.recovery}>{hm(night.asleep)}</T></View>
          {stages.length > 0 && <View style={{ flexDirection: 'row', height: 16, borderRadius: 8, overflow: 'hidden', gap: 2 }}>{stages.map(([k, s, c]) => <View key={k} style={{ flex: Math.max(1, s), backgroundColor: c }} />)}</View>}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{stages.map(([k, s, c]) => <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><View style={{ width: 9, height: 9, borderRadius: 4, backgroundColor: c }} /><T size={14}>{k} {short(s)}</T></View>)}</View>
        </Card>
      )}
      <Card style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T f="medium" size={16}>Sleep, last 7 nights</T><T size={14} color={C.muted}>Goal {short(settings.sleepGoal * 60)}</T></View>
        {had > 0 && <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: h + 40 }}>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 20 + ((settings.sleepGoal * 60) / top) * h, borderTopWidth: 2, borderTopColor: C.text, opacity: 0.45, borderStyle: 'dashed' }} />
          {week.map((d, i) => { const n = nights[i]; return (
            <View key={d} accessible accessibilityLabel={`${dayLabel(noon(d))}, ${n ? hm(n.asleep) : 'no sleep recorded'}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
              {!!n && <T size={12} f="medium" style={{ backgroundColor: C.card }}>{short(n.asleep)}</T>}
              <View style={{ alignSelf: 'stretch', height: n ? (n.asleep / top) * h : 3, borderRadius: 4, backgroundColor: !n ? C.raised : i === 6 ? C.recovery : C.button }} />
              <T size={12} color={C.muted}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(noon(d)).getDay()]}</T>
            </View>); })}
        </View>}
        {had < 5 && <T size={14} color={C.muted}>{had ? `Your watch recorded ${had} of the last 7 nights.` : 'Your watch recorded no sleep in the last 7 nights.'} Wear it to bed and this gets much more useful.</T>}
      </Card>
      {hrv && <Body title="Heart rate variability" unit="ms" r={hrv} days={body.days} k="hrv" />}
      {rhr && <Body title="Resting heart rate" unit="bpm" r={rhr} days={body.days} k="rhr" />}
      {v && <Card style={{ flexDirection: 'row', alignItems: 'center' }}><View style={{ flex: 1 }}><T f="medium" size={16}>Cardio fitness</T><T size={14} color={C.muted}>VO2 max from your watch, {dayLabel(noon(v.day)).replace(/^(Today|Yesterday)$/, (q) => q.toLowerCase())}</T></View><T f="display" size={32}>{num(v.vo2!)}</T></Card>}
      {old && <T size={14} color={C.muted}>{health.status === 'on' ? 'Newer readings show here once your watch sends them to your iPhone.' : health.status === 'saved' ? 'These readings are a saved copy. The installed app reads new ones from Apple Health.' : 'These readings are a saved copy. Connect Apple Health in Settings to see new ones.'}</T>}
    </Screen>
  );
}

/** Four weeks of one measure, with your usual range shaded. */
function Body({ title, unit, r, days, k }: { title: string; unit: string; r: Reading; days: { day: string; hrv: number | null; rhr: number | null }[]; k: 'hrv' | 'rhr' }) {
  const w = useWindowDimensions().width - 72, h = 70;
  const list = days.filter((d) => d[k] != null && between(d.day, r.day) >= 0 && between(d.day, r.day) <= 28);
  const lo = Math.min(r.low, ...list.map((d) => d[k]!)), hi = Math.max(r.high, ...list.map((d) => d[k]!)), y = (v: number) => 5 + ((hi - v) / Math.max(1, hi - lo)) * (h - 10), x = (d: string) => 5 + ((28 - between(d, r.day)) / 28) * (w - 10);
  return (
    <Card style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}><T f="medium" size={16} style={{ flex: 1 }}>{title}</T><T f="display" size={32} color={r.state === 'usual' ? C.text : C.food}>{Math.round(r.now)}</T><T size={14}>{unit}</T></View>
      <View accessible accessibilityRole="image" accessibilityLabel={`${title} over four weeks`}>
        <Svg width={w} height={h}><Rect x={0} y={y(r.high)} width={w} height={Math.max(2, y(r.low) - y(r.high))} rx={4} fill={C.raised} /><Path d={list.map((d, i) => `${i ? 'L' : 'M'}${x(d.day).toFixed(1)} ${y(d[k]!).toFixed(1)}`).join('')} stroke={C.muted} strokeWidth={2} fill="none" strokeLinejoin="round" /><Circle cx={x(r.day)} cy={y(r.now)} r={4.5} fill={C.recovery} /></Svg>
      </View>
      <T size={14} color={C.muted}>Usual {r.low} to {r.high}{r.state === 'usual' ? '' : `, so this is ${r.state}`}</T>
    </Card>
  );
}
