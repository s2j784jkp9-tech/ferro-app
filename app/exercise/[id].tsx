import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { Linking, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { best1rm, heaviest, lightest, sessionsOf } from '../../lib/core/strength';
import type { Muscle } from '../../lib/core/types';
import { dayLabel, num, plural } from '../../lib/core/util';
import { setMuscle } from '../../lib/db';
import { MuscleMap } from '../../lib/muscles';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';
import { Btn, Card, Screen, Sheet, T, Press } from '../../lib/ui';

const MUSCLES: Muscle[] = ['Chest', 'Back', 'Shoulders', 'Biceps', 'Triceps', 'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Core', 'Cardio', 'Other'];
const one = (n: number) => num(Math.round(n * 10) / 10);

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const sql = useSQLiteContext();
  const { find, workouts, reload } = useStore();
  const [choosing, setChoosing] = useState(false);
  const e = find(id);
  const sessions = useMemo(() => sessionsOf(workouts, id), [workouts, id]);
  if (!e) return <Screen title="Exercise" onBack={() => router.back()}><T color={C.muted}>This exercise is no longer here.</T></Screen>;
  const cardio = e.muscle === 'Cardio';
  const value = (s: (typeof sessions)[number]) => (e.assisted ? lightest(s.sets) : best1rm(s.sets));
  const points = cardio ? [] : sessions.map((s) => ({ at: s.at, v: value(s) })).filter((p) => p.v > 0 && Number.isFinite(p.v));
  const sets = sessions.flatMap((s) => s.sets);
  const stats: [string, string][] = cardio ? [] : e.assisted
    ? [[points.length ? one(Math.min(...points.map((p) => p.v))) + ' kg' : 'None', 'least help'], [String(sessions.length), 'sessions']]
    : [[points.length ? one(Math.max(...points.map((p) => p.v))) + ' kg' : 'None', 'best 1RM estimate'], [heaviest(sets) ? num(heaviest(sets)) + ' kg' : 'None', 'heaviest set'], [String(sessions.length), 'sessions']];
  return (
    <>
      <Screen title={e.name} lines={2} sub={[e.muscle, ...e.secondary].join(', ')} onBack={() => router.back()}>
        <MuscleMap main={e.muscle} also={e.secondary} />
        {!e.custom && <Btn kind="quiet" title="Watch how to do it" onPress={() => Linking.openURL(`https://www.youtube.com/results?search_query=${encodeURIComponent(e.name + ' proper form')}`)} />}
        {!sessions.length && <T color={C.muted}>Your progress shows here after you log this exercise.</T>}
        {sessions.length > 0 && stats.length > 0 && <View style={{ flexDirection: 'row', gap: 8 }}>{stats.map(([a, b], i) => <View key={b} style={{ flex: 1 }}><T f="display" size={24} color={i ? C.text : C.gym}>{a}</T><T size={14} color={C.muted}>{b}</T></View>)}</View>}
        {points.length > 1 && <Chart points={points.slice(-40)} title={e.assisted ? 'Help from the machine' : 'Estimated 1RM'} />}
        {[...sessions].reverse().slice(0, 30).map((s) => (
          <Card key={s.workoutId} onPress={() => router.push(`/history/${s.workoutId}`)} label={`Workout ${dayLabel(s.at)}`} style={{ paddingVertical: 12, gap: 2 }}>
            <T f="medium">{dayLabel(s.at)}</T>
            <T color={C.muted}>{s.sets.map((x) => (x.reps != null ? (x.kg != null ? `${num(x.kg)} × ${x.reps}` : plural(x.reps, 'rep')) : [x.m ? `${num(x.m / 1000)} km` : '', x.sec ? `${Math.round(x.sec / 60)} min` : ''].filter(Boolean).join(' in '))).join(',  ')}</T>
          </Card>
        ))}
        {sessions.length > 30 && <T size={14} color={C.muted}>Showing your last 30 of {plural(sessions.length, 'session')}.</T>}
        <Btn kind="quiet" title={`Main muscle: ${e.muscle}`} onPress={() => setChoosing(true)} />
      </Screen>
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Main muscle" text="Used to count your weekly sets.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {MUSCLES.map((m) => <Press key={m} accessibilityRole="button" accessibilityState={{ selected: m === e.muscle }} onPress={async () => { setChoosing(false); await setMuscle(sql, e.id, m); await reload(); }} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 12, justifyContent: 'center', backgroundColor: m === e.muscle ? C.gym : C.button }}><T f="medium" color={m === e.muscle ? C.dark : C.text}>{m}</T></Press>)}
        </View>
      </Sheet>
    </>
  );
}

function Chart({ points, title }: { points: { at: number; v: number }[]; title: string }) {
  const w = useWindowDimensions().width - 40 - 32, h = 120, p = 8;
  const lo = Math.min(...points.map((x) => x.v)), hi = Math.max(...points.map((x) => x.v));
  const t0 = points[0].at, t1 = points[points.length - 1].at;
  // Spaced by date, so breaks in training show as gaps.
  const x = (t: number) => p + ((t - t0) / Math.max(1, t1 - t0)) * (w - 2 * p);
  const y = (v: number) => (hi === lo ? h / 2 : p + ((hi - v) / (hi - lo)) * (h - 2 * p));
  const d = points.map((q, i) => `${i ? 'L' : 'M'}${x(q.at).toFixed(1)} ${y(q.v).toFixed(1)}`).join('');
  const end = points[points.length - 1];
  return (
    <Card style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T f="medium" size={16}>{title}</T><T size={14} color={C.muted}>{one(lo)} to {one(hi)} kg</T></View>
      <View accessible accessibilityRole="image" accessibilityLabel={`${title} went from ${one(points[0].v)} to ${one(end.v)} kg`}>
        <Svg width={w} height={h}>
          <Line x1={0} x2={w} y1={y(hi)} y2={y(hi)} stroke={C.line} /><Line x1={0} x2={w} y1={y(lo)} y2={y(lo)} stroke={C.line} />
          <Path d={d} stroke={C.gym} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={x(end.at)} cy={y(end.v)} r={5} fill={C.gym} />
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={14} color={C.muted}>{dayLabel(t0)}</T><T size={14} color={C.muted}>{dayLabel(t1)}</T></View>
    </Card>
  );
}
