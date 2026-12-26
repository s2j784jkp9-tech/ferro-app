import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as D from '../lib/core/draft';
import { canTick, setText } from '../lib/core/live';
import { review } from '../lib/core/review';
import { advice, sessionsOf } from '../lib/core/strength';
import type { DraftExercise, DraftSet, Exercise, SetData } from '../lib/core/types';
import { clock, minutes, num, plural } from '../lib/core/util';
import { saveRoutine, saveWorkout } from '../lib/db';
import { feel } from '../lib/feel';
import { MuscleMark } from '../lib/muscles';
import { Animated } from '../lib/motion';
import { askForExercise, useNow, useStore } from '../lib/store';
import { C, F } from '../lib/theme';
import { Btn, Field, Icon, IconButton, Offer, Row, Screen, Sheet, T, Press } from '../lib/ui';

export default function WorkoutScreen() {
  useKeepAwake();
  const sql = useSQLiteContext();
  const router = useRouter();
  const { draft, edit, setDraft, workouts, exercises, routines, find, reload } = useStore();
  const now = useNow(!!draft, 1000);
  const [menu, setMenu] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const structure = draft?.exercises.map((e) => `${e.exerciseId}${e.sets.map((s) => +s.done).join('')}`).join() + '|' + draft?.answered.join();
  // Weights and reps do not change the advice, so typing does not run this again.
  const tip = useMemo(() => (draft ? review(draft, workouts, exercises) : null), [structure, workouts, exercises]);

  const leaving = useRef(false);
  if (!draft) return leaving.current ? <View style={{ flex: 1, backgroundColor: C.bg }} /> : <Screen title="Workout" onBack={() => router.dismissTo('/')}><T color={C.muted}>No workout in progress.</T></Screen>;
  const done = D.doneCount(draft), total = D.setCount(draft);
  const routine = routines.find((r) => r.id === draft.routineId);
  const isChanged = routine ? D.changed(draft, routine) : false;
  const target = draft.exercises.find((e) => e.key === menu);
  const index = draft.exercises.findIndex((e) => e.key === menu);

  const pick = (f: (id: string) => void) => { setMenu(null); askForExercise(f); router.push('/pick'); };
  const discard = () => { leaving.current = true; setEnding(false); router.dismissTo('/'); setDraft(null); };
  const save = async (updateRoutine: boolean) => {
    if (saving) return;
    setSaving(true); setProblem('');
    try {
      const w = D.finish(draft);
      let routineId = draft.routineId;
      if (updateRoutine && routine) await saveRoutine(sql, { ...routine, exercises: D.asRoutine(draft) });
      if (!routines.some((r) => r.id === routineId)) routineId = null;
      await saveWorkout(sql, { ...w, routineId });
      leaving.current = true;
      setEnding(false);
      feel.done();
      await reload();
      router.replace(`/history/${w.id}?fresh=1`);
      setDraft(null);
    } catch (e) {
      console.warn(e);
      setProblem('The workout could not be saved. It is still here, so try again.');
      setSaving(false);
    }
  };

  return (
    <>
      <Screen title={draft.name} pad={0} onBack={() => router.dismissTo('/')} sub={`${minutes(now - draft.startedAt)}, ${done} of ${plural(total, 'set')}`}
        right={<Btn title="Finish" onPress={() => setEnding(true)} style={{ minHeight: 44 }} />}
        footer={<RestBar endsAt={draft.restEndsAt} total={draft.restTotal} now={now} onChange={(restEndsAt, restTotal) => edit((d) => ({ ...d, restEndsAt, restTotal }))} onOver={(ended) => edit((d) => (d.restEndsAt === ended ? { ...d, restEndsAt: null, restTotal: 0 } : d))} />}>
        <View>
          {draft.exercises.map((e) => <ExerciseBlock key={e.key} item={e} onMenu={setMenu} />)}
          <View style={{ borderTopWidth: 1, borderTopColor: C.line, padding: 16, gap: 16 }}>
            {!draft.exercises.length && <T color={C.muted}>Add your first exercise to begin.</T>}
            <Btn kind="quiet" title="Add exercise" onPress={() => pick((id) => edit((d) => D.addExercise(d, id, workouts)))} />
            {tip && (
              <Offer title={tip.title} text={tip.reason} yes={tip.yes} onYes={() => edit((d) => D.answer(d, tip, true, workouts))} no={tip.no} onNo={() => edit((d) => D.answer(d, tip, false, workouts))} />
            )}
          </View>
        </View>
      </Screen>

      <Sheet open={!!target} onClose={() => setMenu(null)} title={target ? find(target.exerciseId)?.name ?? 'Exercise' : ''}>
        {target && (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T f="medium" size={16}>Rest between sets</T>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <IconButton name="minus" label="Less rest" disabled={target.rest <= 0} onPress={() => edit((d) => D.setRest(d, target.key, Math.max(0, target.rest - 15)))} />
                <T f="medium" size={16} style={{ width: 52, textAlign: 'center' }}>{target.rest ? clock(target.rest) : 'Off'}</T>
                <IconButton name="plus" label="More rest" disabled={target.rest >= 600} onPress={() => edit((d) => D.setRest(d, target.key, target.rest + 15))} />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn kind="quiet" title="Move up" disabled={index <= 0} style={{ flex: 1, backgroundColor: C.button }} onPress={() => edit((d) => ({ ...d, exercises: D.move(d.exercises, index, -1) }))} />
              <Btn kind="quiet" title="Move down" disabled={index >= draft.exercises.length - 1} style={{ flex: 1, backgroundColor: C.button }} onPress={() => edit((d) => ({ ...d, exercises: D.move(d.exercises, index, 1) }))} />
            </View>
            <Btn kind="quiet" style={{ backgroundColor: C.button }} title="See progress" onPress={() => { setMenu(null); router.push(`/exercise/${target.exerciseId}`); }} />
            <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Swap exercise" onPress={() => pick((id) => edit((d) => D.swapExercise(d, target.key, id, workouts)))} />
            {target.sets.length > 1 && <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Remove last set" onPress={() => edit((d) => D.removeSet(d, target.key, target.sets[target.sets.length - 1].id))} />}
            <Btn kind="danger" title="Remove exercise" onPress={() => { setMenu(null); edit((d) => D.removeExercise(d, target.key)); }} />
          </>
        )}
      </Sheet>

      <Sheet open={ending} onClose={() => setEnding(false)} title={done ? 'Finish this workout?' : 'No sets ticked yet'}
        text={!done ? 'Tick a set to save this workout, or discard it.' : total > done ? `${plural(done, 'set')} will be saved. ${plural(total - done, 'set')} you did not tick will be left out.` : `All ${plural(done, 'set')} done.`}>
        {!!problem && <T f="medium" color={C.bad}>{problem}</T>}
        {done > 0 && <Btn title="Save workout" disabled={saving} onPress={() => save(false)} />}
        {done > 0 && isChanged && <Btn kind="quiet" style={{ backgroundColor: C.button }} title={`Save and update ${routine!.name}`} disabled={saving} onPress={() => save(true)} />}
        <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Keep going" onPress={() => setEnding(false)} />
        <Btn kind="danger" title="Discard workout" disabled={saving} onPress={discard} />
      </Sheet>
    </>
  );
}

const ExerciseBlock = memo(function ExerciseBlock({ item, onMenu }: { item: DraftExercise; onMenu: (key: string) => void }) {
  const { find, workouts, edit } = useStore(), router = useRouter();
  const e = find(item.exerciseId);
  const sessions = useMemo(() => sessionsOf(workouts, item.exerciseId), [workouts, item.exerciseId]);
  const last = sessions[sessions.length - 1]?.sets ?? [];
  const note = e ? advice(e, sessions) : '';
  const cardio = e?.muscle === 'Cardio';
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: C.line, paddingTop: 12, paddingBottom: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 20, paddingRight: 12 }}>
        <Row accessibilityRole="button" accessibilityLabel={`${e?.name ?? 'Exercise'}, muscles and progress`} onPress={() => router.push(`/exercise/${item.exerciseId}`)} style={{ flex: 1, flexDirection: 'row', gap: 12, paddingTop: 2 }}>
          {e && <MuscleMark main={e.muscle} also={e.secondary} />}
          <View style={{ flex: 1 }}><T f="medium">{e?.name ?? 'Exercise'}</T>{e && !cardio && e.muscle !== 'Other' && <T size={14} color={C.muted}>{[e.muscle, ...e.secondary].join(', ')}</T>}{!!note && <T size={14} color={C.muted}>{note}</T>}</View>
        </Row>
        <IconButton name="more" label={`Options for ${e?.name ?? 'exercise'}`} onPress={() => onMenu(item.key)} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, paddingLeft: 20, paddingRight: 12, paddingVertical: 4 }}>
        <T size={14} color={C.muted} style={{ width: 28 }}>Set</T><T size={14} color={C.muted} style={{ flex: 1 }}>Last time</T>
        <T size={14} color={C.muted} style={{ width: 68, textAlign: 'center' }}>{cardio ? 'km' : e?.assisted ? 'kg help' : 'kg'}</T><T size={14} color={C.muted} style={{ width: 56, textAlign: 'center' }}>{cardio ? 'min' : 'Reps'}</T><View style={{ width: 44 }} />
      </View>
      {item.sets.map((s, i) => <SetRow key={s.id} n={i + 1} set={s} last={last[i]} cardio={cardio}
        onEdit={(patch) => edit((d) => D.editSet(d, item.key, s.id, patch))}
        onToggle={() => { if (!s.done) feel.tick(); edit((d) => D.toggleSet(d, item.key, s.id)); }} />)}
      <Btn kind="plain" color={C.muted} title="Add set" label={`Add set to ${e?.name ?? 'exercise'}`} style={{ alignSelf: 'flex-start', marginLeft: 4, minHeight: 44 }} onPress={() => edit((d) => D.addSet(d, item.key))} />
    </View>
  );
});

function SetRow({ n, set, last, cardio, onEdit, onToggle }: { n: number; set: DraftSet; last?: SetData; cardio: boolean; onEdit: (p: Partial<SetData>) => void; onToggle: () => void }) {
  const ready = canTick(set, cardio);
  return (
    <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingLeft: 20, paddingRight: 12, backgroundColor: set.done ? C.gymTint : C.bg, transitionProperty: 'backgroundColor', transitionDuration: 150 }}>
      <T f="medium" style={{ width: 28 }}>{n}</T>
      <T color={C.muted} style={{ flex: 1 }} numberOfLines={1}>{setText(last, cardio)}</T>
      {cardio
        ? <><NumField label={`Set ${n} kilometres`} width={68} value={set.m == null ? null : set.m / 1000} onChange={(v) => onEdit({ m: v == null ? null : v * 1000 })} decimal /><NumField label={`Set ${n} minutes`} width={56} value={set.sec == null ? null : Math.round(set.sec / 6) / 10} onChange={(v) => onEdit({ sec: v == null ? null : Math.round(v * 60) })} decimal /></>
        : <><NumField label={`Set ${n} weight`} width={68} value={set.kg} onChange={(kg) => onEdit({ kg })} decimal /><NumField label={`Set ${n} reps`} width={56} value={set.reps} onChange={(reps) => onEdit({ reps })} /></>}
      <Press to={0.9} accessibilityRole="checkbox" accessibilityState={{ checked: set.done, disabled: !ready }} accessibilityLabel={`Set ${n} done`} disabled={!ready && !set.done} onPress={onToggle} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 32, height: 32, borderRadius: 8, borderWidth: 1.5, borderColor: set.done ? C.gym : C.button, backgroundColor: set.done ? C.gym : 'transparent', opacity: ready || set.done ? 1 : 0.4, alignItems: 'center', justifyContent: 'center' }}><Icon name="tick" size={20} width={2.25} color={set.done ? C.dark : C.muted} /></View>
      </Press>
    </Animated.View>
  );
}

/** A number box that keeps what you type, so "22." can become "22.5". */
function NumField({ value, onChange, width, label, decimal }: { value: number | null; onChange: (v: number | null) => void; width: number; label: string; decimal?: boolean }) {
  const [text, setText] = useState(value == null ? '' : num(value));
  const typed = useRef(value);
  useEffect(() => { if (value !== typed.current) { typed.current = value; setText(value == null ? '' : num(value)); } }, [value]);
  return (
    <Field accessibilityLabel={label} value={text} selectTextOnFocus keyboardType={decimal ? 'decimal-pad' : 'number-pad'} maxLength={6} placeholder="0"
      onChangeText={(raw) => {
        const t = decimal ? raw.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1') : raw.replace(/[^0-9]/g, '');
        setText(t);
        const v = t === '' || t === '.' ? null : Number(t);
        typed.current = v; onChange(v);
      }}
      style={{ width, minHeight: 40, height: 40, paddingHorizontal: 2, paddingVertical: 0, textAlign: 'center', fontSize: 20, fontFamily: F.bold, backgroundColor: 'transparent' }} />
  );
}

function RestBar({ endsAt, total, now, onChange, onOver }: { endsAt: number | null; total: number; now: number; onChange: (endsAt: number | null, total: number) => void; /** This rest ran out. A tick on the lock screen may have started another since. */ onOver: (ended: number) => void }) {
  const inset = useSafeAreaInsets();
  const left = endsAt ? Math.min(total, Math.max(0, Math.ceil((endsAt - now) / 1000))) : 0;
  const running = left > 0;
  useEffect(() => {
    if (!endsAt || left > 0) return;
    // Buzz only if the rest has just run out, not when reopening the app later.
    if (Date.now() - endsAt < 3000) feel.alert();
    onOver(endsAt);
  }, [endsAt, left > 0]);
  if (!running) return null;
  return (
    <View style={{ backgroundColor: C.raised, paddingHorizontal: 20, paddingTop: 16, paddingBottom: inset.bottom + 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, height: 4, backgroundColor: C.gym, transitionProperty: 'width', transitionDuration: 1000, transitionTimingFunction: 'linear', width: `${Math.min(100, (left / Math.max(1, total)) * 100)}%` }} />
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}><T color={C.muted}>Rest</T><T f="display" size={32} style={{ fontVariant: ['tabular-nums'] }}>{clock(left)}</T></View>
      <View style={{ flexDirection: 'row', gap: 8 }}><Btn kind="quiet" title="+30 s" label="Add 30 seconds" style={{ backgroundColor: C.button }} onPress={() => onChange(endsAt! + 30000, Math.max(total, left + 30))} /><Btn title="Skip" label="Skip rest" onPress={() => onChange(null, 0)} /></View>
    </View>
  );
}
