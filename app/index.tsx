import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { TrainingCalendar } from '../lib/calendar';
import { Cardio } from '../lib/cardio';
import { newDraft, doneCount, setCount } from '../lib/core/draft';
import { setsByMuscle, setsIn } from '../lib/core/review';
import { MuscleHeat } from '../lib/muscles';
import { mondayOf } from '../lib/plan/build';
import { best1rm, heaviest, lightest, volume } from '../lib/core/strength';
import type { Exercise, Routine, Workout } from '../lib/core/types';
import { dayLabel, minutes, monthLabel, num, plural } from '../lib/core/util';
import { Food } from '../lib/food/screen';
import { dayKey } from '../lib/core/calendar';
import { Home } from '../lib/home';
import { weekOf } from '../lib/plan/state';
import { Recovery } from '../lib/recovery/screen';
import type { Kind } from '../lib/health/types';
import { useStore } from '../lib/store';
import { C } from '../lib/theme';
import { BAR_SPACE, Btn, Card, Field, Icon, IconButton, Screen, Segments, Sheet, TabBar, T } from '../lib/ui';

type Tab = 'routines' | 'history' | 'exercises';
type Section = 'home' | 'gym' | 'cardio' | 'food' | 'recovery';

export default function Main() {
  const [section, setSection] = useState<Section>('home');
  const [kind, setKind] = useState<Kind>('swim');
  const bar = <TabBar<Section> value={section} onChange={setSection} items={[{ key: 'home', label: 'Home', icon: 'home', color: C.text }, { key: 'gym', label: 'Gym', icon: 'gym', color: C.gym }, { key: 'cardio', label: 'Cardio', icon: 'cardio', color: C[kind] }, { key: 'food', label: 'Food', icon: 'food', color: C.food }, { key: 'recovery', label: 'Recovery', icon: 'heart', color: C.recovery }]} />;
  if (section === 'home') return <Home bar={bar} onSection={setSection} />;
  if (section === 'recovery') return <Recovery bar={bar} />;
  return section === 'gym' ? <Gym bar={bar} /> : section === 'food' ? <Food bar={bar} /> : <Cardio bar={bar} kind={kind} onKind={setKind} />;
}

function Gym({ bar }: { bar: React.ReactNode }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('routines');
  const { draft } = useStore();
  return (
    <Screen title="Gym" scroll={false} bar={bar} right={<IconButton name="save" label="Import and backup" onPress={() => router.push('/data')} />}>
      {draft && (
        <Card onPress={() => router.push('/workout')} label={`Resume ${draft.name}`} style={{ backgroundColor: C.gym, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 }}>
          <View><T f="display" size={20} color={C.dark}>{draft.name} in progress</T><T color={C.dark}>{doneCount(draft)} of {plural(setCount(draft), 'set')} done</T></View>
          <Icon name="chevron" color={C.dark} />
        </Card>
      )}
      <Segments<Tab> value={tab} onChange={setTab} items={[{ key: 'routines', label: 'Routines' }, { key: 'history', label: 'History' }, { key: 'exercises', label: 'Exercises' }]} />
      {tab === 'routines' ? <Routines /> : tab === 'history' ? <History /> : <Exercises />}
    </Screen>
  );
}

function Routines() {
  const router = useRouter();
  const { routines, workouts, draft, setDraft, find, docs, log } = useStore();
  const [pending, setPending] = useState<{ routine: Routine | null } | null>(null);
  const begin = (routine: Routine | null) => { setPending(null); setDraft(newDraft(routine, workouts)); router.push('/workout'); };
  // One bright button: today's planned routine, or the one you have left the longest.
  const today = dayKey(Date.now()), planned = weekOf(docs, log, today, today).rows.find((r) => r.status === 'next' && r.item.day === today && r.item.kind === 'gym')?.item.routineId;
  const lastDone = (r: Routine) => workouts.find((w) => w.routineId === r.id)?.startedAt ?? 0;
  const suggested = planned ?? [...routines].filter((r) => r.exercises.length).sort((a, b) => lastDone(a) - lastDone(b))[0]?.id;
  // The maps only change when a workout, routine or exercise does.
  const monday = mondayOf(today), week = useMemo(() => setsByMuscle(workouts, find, new Date(`${monday}T00:00:00`).getTime(), Infinity), [workouts, find, monday]);
  const maps = useMemo(() => new Map(routines.map((r) => [r.id, setsIn(r.exercises, find)])), [routines, find]);
  const start = (routine: Routine | null) => (draft ? setPending({ routine }) : begin(routine));
  return (
    <>
      <FlatList
        data={routines} keyExtractor={(r) => r.id} contentContainerStyle={{ gap: 12, paddingBottom: BAR_SPACE + 40 }}
        ListHeaderComponent={<Card style={{ gap: 12 }}><T f="medium" size={16}>Muscles this week</T><MuscleHeat sets={week} week /></Card>}
        ListEmptyComponent={<T color={C.muted}>Make a routine for the exercises you do together, then start it with one tap.</T>}
        ListFooterComponent={<View style={{ gap: 8 }}><Btn kind="quiet" title="New routine" onPress={() => router.push('/routine/new')} /><Btn kind="plain" color={C.text} title="Start an empty workout" onPress={() => start(null)} /></View>}
        renderItem={({ item: r }) => {
          const last = workouts.find((w) => w.routineId === r.id);
          return (
            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <T f="display" size={24}>{r.name}</T>
                  <T size={14} color={C.muted}>{last ? `Last done ${dayLabel(last.startedAt).replace(/^(Today|Yesterday)$/, (x) => x.toLowerCase())}` : 'Not done yet'}</T>
                </View>
                <View style={{ marginTop: -8, marginRight: -12 }}><IconButton name="pen" size={20} color={C.muted} label={`Edit ${r.name}`} onPress={() => router.push(`/routine/${r.id}`)} /></View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <T size={14} color={C.muted} style={{ flex: 1 }}>{r.exercises.map((e) => find(e.exerciseId)?.name ?? 'Exercise').join(', ') || 'No exercises yet'}</T>
                {r.exercises.length > 0 && <MuscleHeat sets={maps.get(r.id)!} small />}
              </View>
              <Btn kind={r.id === suggested && !draft ? 'primary' : 'quiet'} title="Start workout" label={`Start ${r.name}`} disabled={!r.exercises.length} onPress={() => start(r)} />
            </Card>
          );
        }}
      />
      <Sheet open={!!pending} onClose={() => setPending(null)} title={`${draft?.name ?? 'A workout'} is still open`} text="Starting another workout throws away the one in progress.">
        <Btn title="Go back to it" onPress={() => { setPending(null); router.push('/workout'); }} />
        <Btn kind="danger" title="Discard it and start" onPress={() => begin(pending?.routine ?? null)} />
      </Sheet>
    </>
  );
}

function History() {
  const router = useRouter();
  const { workouts, sessions } = useStore();
  return (
    <FlatList
      data={workouts} keyExtractor={(w) => w.id} contentContainerStyle={{ gap: 8, paddingBottom: BAR_SPACE + 40 }} initialNumToRender={12}
      ListHeaderComponent={workouts.length || sessions.length ? <TrainingCalendar workouts={workouts} sessions={sessions} onOpen={(i) => router.push(i.kind === 'gym' ? `/history/${i.id}` : `/cardio/${i.id}`)} /> : null}
      ListEmptyComponent={<T color={C.muted}>Finished workouts appear here.</T>}
      renderItem={({ item: w, index }) => {
        const month = monthLabel(w.startedAt);
        const first = index === 0 || monthLabel(workouts[index - 1].startedAt) !== month;
        return (
          <View style={{ gap: 8 }}>
            {first && <T f="medium" size={16} style={{ marginTop: index ? 14 : 0 }}>{month}</T>}
            <Card onPress={() => router.push(`/history/${w.id}`)} label={`${w.name}, ${dayLabel(w.startedAt)}`} style={{ paddingVertical: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><T f="medium" size={16} style={{ flex: 1 }} numberOfLines={1}>{w.name}</T><T color={C.muted}>{dayLabel(w.startedAt)}</T></View>
              <T size={14} color={C.muted}>{summary(w)}</T>
            </Card>
          </View>
        );
      }}
    />
  );
}
const summary = (w: Workout) => {
  const sets = w.exercises.flatMap((e) => e.sets);
  const v = Math.round(volume(sets));
  return [minutes(w.endedAt - w.startedAt), plural(sets.length, 'set'), v ? `${v.toLocaleString('en-AU')} kg lifted` : ''].filter(Boolean).join(', ');
};

function Exercises() {
  const router = useRouter();
  const { exercises, workouts } = useStore();
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const used = new Map<string, Workout['exercises'][number]['sets']>();
    workouts.forEach((w) => w.exercises.forEach((e) => used.set(e.exerciseId, [...(used.get(e.exerciseId) ?? []), ...e.sets])));
    return exercises.map((e) => ({ e, sets: used.get(e.id) ?? [] })).sort((a, b) => b.sets.length - a.sets.length || a.e.name.localeCompare(b.e.name));
  }, [exercises, workouts]);
  const best = (e: Exercise, sets: Workout['exercises'][number]['sets']) => {
    if (!sets.length) return '';
    if (e.muscle === 'Cardio') return plural(sets.length, 'time');
    if (e.assisted) return Number.isFinite(lightest(sets)) ? `${num(lightest(sets))} kg help` : '';
    return best1rm(sets) ? `${num(heaviest(sets))} kg` : '';
  };
  const shown = rows.filter((r) => r.e.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <Field value={q} onChangeText={setQ} placeholder="Search exercises" accessibilityLabel="Search exercises" autoCorrect={false} clearButtonMode="while-editing" />
      <FlatList
        data={shown} keyExtractor={(r) => r.e.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: BAR_SPACE + 40 }}
        ListEmptyComponent={<T color={C.muted}>No exercise matches “{q.trim()}”.</T>}
        renderItem={({ item: { e, sets } }) => (
          <Card onPress={() => router.push(`/exercise/${e.id}`)} label={e.name} row>
            <View style={{ flex: 1 }}><T f="medium" size={16}>{e.name}</T><T size={14} color={C.muted}>{e.muscle}</T></View>
            <T f="medium">{best(e, sets)}</T>
          </Card>
        )}
      />
    </>
  );
}
