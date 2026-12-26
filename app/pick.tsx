import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { makeExercise } from '../lib/core/catalog';
import { saveExercise } from '../lib/db';
import { picked, useStore } from '../lib/store';
import { C } from '../lib/theme';
import { Btn, Card, Field, Screen, T } from '../lib/ui';

export default function Pick() {
  const router = useRouter();
  const sql = useSQLiteContext();
  const { exercises, workouts, find, reload } = useStore();
  const [q, setQ] = useState('');
  const uses = useMemo(() => {
    const n = new Map<string, number>();
    workouts.forEach((w) => w.exercises.forEach((e) => n.set(e.exerciseId, (n.get(e.exerciseId) ?? 0) + 1)));
    return n;
  }, [workouts]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  // Every word can match the name or the muscle, so "cable back" works. Exercises you use most come first.
  const shown = exercises.filter((e) => words.every((w) => `${e.name} ${e.muscle}`.toLowerCase().includes(w))).sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  const choose = (id: string) => { router.back(); picked(id); };
  const name = q.trim();
  const create = async () => {
    const e = makeExercise(name.charAt(0).toUpperCase() + name.slice(1));
    if (!find(e.id)) { await saveExercise(sql, e); await reload(); }
    choose(e.id);
  };
  return (
    <Screen title="Choose exercise" scroll={false} onBack={() => router.back()}>
      <Field value={q} onChangeText={setQ} placeholder="Name or muscle" accessibilityLabel="Search exercises" autoFocus autoCorrect={false} clearButtonMode="while-editing" />
      <FlatList
        data={shown} keyExtractor={(e) => e.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}
        ListFooterComponent={name.length > 2 && !shown.some((e) => e.name.toLowerCase() === name.toLowerCase()) ? <Btn kind="quiet" title={`Create “${name}”`} style={{ marginTop: 16 }} onPress={create} /> : null}
        renderItem={({ item: e }) => (
          <Card onPress={() => choose(e.id)} label={e.name} row>
            <View style={{ flex: 1 }}><T f="medium" size={16}>{e.name}</T><T size={14} color={C.muted}>{e.muscle}</T></View>
          </Card>
        )}
      />
    </Screen>
  );
}
