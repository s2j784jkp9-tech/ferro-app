import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { setsIn } from '../../lib/core/review';
import { MuscleHeat } from '../../lib/muscles';
import { recordsIn, volume } from '../../lib/core/strength';
import { longDate, minutes, num, plural } from '../../lib/core/util';
import { deleteWorkout } from '../../lib/db';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';
import { Btn, Card, Enter, Icon, Screen, Sheet, T } from '../../lib/ui';

const Plain = ({ children }: { children: React.ReactNode; order?: number }) => <>{children}</>;

export default function WorkoutDetail() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const router = useRouter();
  const sql = useSQLiteContext();
  const { workouts, find, reload } = useStore();
  const [asking, setAsking] = useState(false);
  const w = workouts.find((x) => x.id === id);
  const records = useMemo(() => (w ? recordsIn(w, workouts, find) : []), [w, workouts, find]);
  const worked = useMemo(() => setsIn(w?.exercises ?? [], find), [w, find]);
  const leave = () => (fresh ? router.dismissTo('/') : router.back());
  if (!w) return <Screen title="Workout" onBack={leave}><T color={C.muted}>This workout is no longer here.</T></Screen>;
  const sets = w.exercises.flatMap((e) => e.sets);
  const lifted = Math.round(volume(sets)), far = sets.reduce((t, x) => t + (x.m ?? 0), 0);
  const stats: [string, string][] = [[minutes(w.endedAt - w.startedAt), 'time'], [String(sets.length), sets.length === 1 ? 'set' : 'sets']];
  if (lifted) stats.push([lifted.toLocaleString('en-AU') + ' kg', 'lifted']);
  else if (far) stats.push([num(far / 1000) + ' km', 'distance']);
  const what = { weight: 'heaviest weight', '1rm': 'estimated 1RM', assist: 'least help' };
  // Only right after finishing, never when looking back.
  const Wrap = fresh ? Enter : Plain;
  return (
    <>
      <Screen title={w.name} sub={longDate(w.startedAt)} onBack={leave} right={fresh ? <Btn title="Done" onPress={leave} style={{ minHeight: 44 }} /> : undefined}>
        <Wrap order={0}><View style={{ backgroundColor: C.gym, borderRadius: 16, padding: 16, gap: 12 }}>
          {!!fresh && <T f="display" size={24} color={C.dark}>Workout saved</T>}
          <View style={{ flexDirection: 'row', gap: 12 }}>{stats.map(([a, b]) => <View key={b} style={{ flex: 1 }}><T f="medium" size={20} color={C.dark}>{a}</T><T size={14} color={C.dark}>{b}</T></View>)}</View>
        </View></Wrap>
        {records.length > 0 && (
          <Card style={{ gap: 12 }}>
            <T f="medium" size={16}>{plural(records.length, 'new best', 'new bests')}</T>
            {records.map((r, i) => (
              <Wrap key={r.exerciseId + r.kind} order={i + 2}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Icon name="trophy" color={C.food} size={20} />
                <View style={{ flex: 1 }}><T f="medium">{find(r.exerciseId)?.name}</T><T size={14} color={C.muted}>{what[r.kind]}, was {num(Math.round(r.before * 10) / 10)} kg</T></View>
                <T f="medium" size={16} color={C.food}>{num(Math.round(r.value * 10) / 10)} kg</T>
              </View></Wrap>
            ))}
          </Card>
        )}
        {worked.size > 0 && <Wrap order={1}><Card style={{ gap: 12 }}><T f="medium" size={16}>Muscles worked</T><MuscleHeat sets={worked} /></Card></Wrap>}
        {w.exercises.map((e, i) => {
          const x = find(e.exerciseId);
          return (
            <Card key={i} onPress={() => router.push(`/exercise/${e.exerciseId}`)} label={x?.name} style={{ gap: 8 }}>
              <T f="medium">{x?.name ?? 'Exercise'}</T>
              {e.sets.map((s, j) => (
                <View key={j} style={{ flexDirection: 'row', gap: 12 }}><T color={C.muted} style={{ width: 18 }}>{j + 1}</T>
                  <T>{s.reps != null ? (s.kg != null ? `${num(s.kg)} kg × ${s.reps}` : plural(s.reps, 'rep')) : [s.m ? `${num(s.m / 1000)} km` : '', s.sec ? `${Math.round(s.sec / 60)} min` : ''].filter(Boolean).join(' in ')}</T></View>
              ))}
            </Card>
          );
        })}
        <Btn kind="danger" title="Delete workout" onPress={() => setAsking(true)} />
      </Screen>
      <Sheet open={asking} onClose={() => setAsking(false)} title="Delete this workout?" text="This also removes it from your progress charts. It cannot be undone.">
        <Btn kind="danger" title="Delete workout" onPress={async () => { setAsking(false); leave(); await deleteWorkout(sql, w.id); await reload(); }} /><Btn kind="quiet" style={{ backgroundColor: C.button }} title="Keep it" onPress={() => setAsking(false)} />
      </Sheet>
    </>
  );
}
