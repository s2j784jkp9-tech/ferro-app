import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { DEFAULT_REST, lastSets, move } from '../../lib/core/draft';
import type { Routine } from '../../lib/core/types';
import { plural, uid } from '../../lib/core/util';
import { deleteRoutine, saveRoutine } from '../../lib/db';
import { askForExercise, useStore } from '../../lib/store';
import { C } from '../../lib/theme';
import { Btn, Card, Field, IconButton, Screen, Sheet, T } from '../../lib/ui';

export default function EditRoutine() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const sql = useSQLiteContext();
  const { routines, workouts, find, reload } = useStore();
  const saved = routines.find((r) => r.id === id);
  const [r, setR] = useState<Routine>(() => saved ?? { id: uid(), name: '', exercises: [] });
  const [sheet, setSheet] = useState<'delete' | 'leave' | null>(null);
  const [problem, setProblem] = useState('');
  const first = useRef(JSON.stringify(r)).current;
  const dirty = JSON.stringify(r) !== first;

  const setList = (f: (l: Routine['exercises']) => Routine['exercises']) => setR((x) => ({ ...x, exercises: f(x.exercises) }));
  const leave = () => { setSheet(null); router.back(); };
  const save = async () => {
    const name = r.name.trim();
    if (!name) { setProblem('Give the routine a name first.'); setSheet(null); return; }
    try { await saveRoutine(sql, { ...r, name }); await reload(); leave(); }
    catch (e) { console.warn(e); setProblem('The routine could not be saved. Try again.'); setSheet(null); }
  };
  const add = () => {
    askForExercise((x) => setList((l) => [...l, { exerciseId: x, sets: lastSets(workouts, x).length || 3, rest: DEFAULT_REST }]));
    router.push('/pick');
  };

  return (
    <>
      <Screen title={saved ? 'Edit routine' : 'New routine'} onBack={() => (dirty ? setSheet('leave') : leave())} right={<Btn title="Save" onPress={save} style={{ minHeight: 44 }} />}>
        <Field value={r.name} onChangeText={(name) => { setProblem(''); setR((x) => ({ ...x, name })); }} placeholder="Routine name" accessibilityLabel="Routine name" returnKeyType="done" />
        {!!problem && <T f="medium" color={C.bad}>{problem}</T>}
        {r.exercises.map((e, i) => {
          const name = find(e.exerciseId)?.name ?? 'Exercise';
          const setCount = (by: number) => setList((l) => l.map((x, j) => (j === i ? { ...x, sets: x.sets + by } : x)));
          return (
            <Card key={e.exerciseId + i} style={{ paddingVertical: 12, paddingRight: 8, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <T f="medium" size={16} style={{ flex: 1 }}>{name}</T>
                <IconButton name="up" label={`Move ${name} up`} disabled={i === 0} onPress={() => setList((l) => move(l, i, -1))} />
                <IconButton name="down" label={`Move ${name} down`} disabled={i === r.exercises.length - 1} onPress={() => setList((l) => move(l, i, 1))} />
                <IconButton name="close" label={`Remove ${name}`} color={C.muted} onPress={() => setList((l) => l.filter((_, j) => j !== i))} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -10 }}>
                <IconButton name="minus" label={`Fewer sets of ${name}`} color={C.gym} disabled={e.sets <= 1} onPress={() => setCount(-1)} />
                <T style={{ width: 52, textAlign: 'center' }}>{plural(e.sets, 'set')}</T>
                <IconButton name="plus" label={`More sets of ${name}`} color={C.gym} disabled={e.sets >= 12} onPress={() => setCount(1)} />
              </View>
            </Card>
          );
        })}
        {!r.exercises.length && <T color={C.muted}>Add the exercises you do in this session.</T>}
        <Btn kind="quiet" title="Add exercise" onPress={add} />
        {saved && <Btn kind="danger" title="Delete routine" onPress={() => setSheet('delete')} />}
      </Screen>
      <Sheet open={sheet === 'leave'} onClose={() => setSheet(null)} title="Save your changes?">
        <Btn title="Save" onPress={save} /><Btn kind="danger" title="Leave without saving" onPress={leave} />
      </Sheet>
      <Sheet open={sheet === 'delete'} onClose={() => setSheet(null)} title={`Delete ${saved?.name}?`} text="Workouts you have already done stay in your history.">
        <Btn kind="danger" title="Delete routine" onPress={async () => { await deleteRoutine(sql, r.id); await reload(); leave(); }} /><Btn kind="quiet" style={{ backgroundColor: C.button }} title="Keep it" onPress={() => setSheet(null)} />
      </Sheet>
    </>
  );
}
