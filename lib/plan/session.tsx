import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { dayKey } from '../core/calendar';
import { uid } from '../core/util';
import { Chip } from '../food/screen';
import { TimePick } from '../pick';
import { useStore } from '../store';
import { C } from '../theme';
import { toast } from '../toast';
import { Btn, Sheet, T, useKept } from '../ui';
import { cardioFor, mondayOf, weekDays, type Target } from './build';
import { lengthOf, mealTimes, overlap } from './day';
import { anyTime, clashes, clockTime, mismatch, openings, relaxed } from './shifts';
import { weekKey } from './state';
import type { PlanItem, WeekPlan } from './types';
import { everyWeek, type Change } from './usual';

const DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export type Asked = { mode: 'edit'; item: PlanItem; done: boolean } | { mode: 'add' };
type Props = {
  monday: string;
  /** Every session planned for the week. */
  items: PlanItem[];
  asked: Asked | null;
  onClose: () => void;
  /** Saves the week and hands back what was saved. */
  commit: (items: PlanItem[]) => WeekPlan;
  /** Puts the week back as it was. Left out when there was no approved week before. */
  undo?: () => void;
  onStart?: (item: PlanItem) => void;
};

/** Everything you can do to one session: pick its day and time, tick it off, remove it, or add another. Changes to the plan end by asking whether to keep them every week. */
export function SessionSheet({ monday, items, asked, onClose, commit, undo, onStart }: Props) {
  const { docs, shifts, settings, routines, sessions, workouts, draft, saveDoc, food } = useStore();
  const kept = useKept(asked), now = new Date(), today = dayKey(now.getTime()), nowMin = now.getHours() * 60 + now.getMinutes();
  const days = weekDays(monday), free = days.filter((d) => d >= today);
  const [item, setItem] = useState<PlanItem | null>(null);
  const [ask, setAsk] = useState<{ how: Change; item: PlanItem; plan: WeekPlan; note: string; back?: () => void } | null>(null);
  useEffect(() => { if (asked) { setAsk(null); setItem(asked.mode === 'edit' ? asked.item : null); } }, [asked]);

  /** The free time that day closest to when you like to do this kind of session. */
  const opening = (day: string, x: { kind: PlanItem['kind']; id?: string }) => {
    const used = items.filter((i) => i.day === day && i.id !== x.id && !i.skipped).map((i) => i.at), all = openings(day, shifts, settings.times).filter((a) => day > today || a > nowMin).sort((a, b) => mismatch(x.kind, a, settings.times) - mismatch(x.kind, b, settings.times));
    return all.find((a) => !used.includes(a)) ?? all[0] ?? settings.times.late;
  };
  const adding = kept?.mode === 'add', first = kept?.mode === 'edit' ? kept.item : null, over = kept?.mode === 'edit' && kept.done;
  const choose = (x: Target) => {
    const on = (d: string) => items.filter((i) => i.day === d && !i.skipped).length, day = [...free].sort((a, b) => on(a) - on(b))[0] ?? days[6];
    setItem({ ...x, id: uid(), day, at: opening(day, x), mine: true });
  };
  const when = (i: PlanItem) => `${DAY[days.indexOf(i.day)]}${anyTime(i, shifts) ? '' : ` at ${clockTime(i.at)}`}`;
  const finish = (note: string, back?: () => void) => { onClose(); toast(note, back); };
  const change = (how: Change, next: PlanItem, list: PlanItem[], note: string) => setAsk({ how, item: next, plan: commit(list), note, back: undo });
  const save = () => {
    const next = { ...item!, mine: true, skipped: false };
    if (adding) change('add', next, [...items, next], `${next.name} added on ${when(next)}`);
    else change('move', next, items.map((i) => (i.id === next.id ? next : i)), `${next.name} moved to ${when(next)}`);
  };
  const always = async () => {
    const { how, item: i, plan, note, back } = ask!;
    const out = everyWeek(how, i, settings, { ...docs, [weekKey(monday)]: plan }, shifts), before = Object.fromEntries(Object.keys(out).map((k) => [k, k === 'settings' ? settings : docs[k]]));
    for (const [k, v] of Object.entries(out)) await saveDoc(k, v);
    finish(`${note}, every week`, back && (async () => { for (const [k, v] of Object.entries(before)) if (v) await saveDoc(k, v); back(); }));
  };
  // Swiping the question away means this week only.
  const close = () => (ask ? finish(ask.note, ask.back) : onClose());

  const moved = !!item && (adding || !first || item.day !== first.day || !!item.set !== !!first.set || (!!item.set && item.at !== first.at));
  const others = item ? items.filter((i) => i.id !== item.id && i.day === item.day && !i.skipped && !i.done && !anyTime(i, shifts)).map((i) => ({ name: i.name, at: i.at, length: lengthOf(i, workouts, sessions) })) : [];
  const meals = item ? mealTimes(item.day, shifts) : {};
  if (item?.day === today) for (const e of food) if (e.day === today) delete meals[e.meal];
  const runs = item && !over && !anyTime(item, shifts) ? overlap(item.day, item.at, lengthOf(item, workouts, sessions), shifts, meals, others) || (clashes(item.day, item.at, shifts) ? 'Close to your shift or the sleep after it' : '') : '';

  const title = ask ? 'Keep this every week?' : !item ? 'Add a session' : item.name;
  const text = ask
    ? ask.how === 'remove' ? `${ask.item.name} is off this week. You can leave it out of the weeks after too.` : `${ask.note}. In a week where a shift gets in the way, Ferro finds another time.`
    : !item ? 'Choose one, then pick its day and time.' : over ? 'Done.' : item.detail || undefined;
  return (
    <Sheet open={!!asked} onClose={close} title={title} text={text}>
      {ask ? (
        <>
          <Btn kind="light" title="Just this week" onPress={() => finish(ask.note, ask.back)} />
          <Btn kind="quiet" style={{ backgroundColor: C.button }} title={ask.how === 'remove' ? 'Leave it out every week' : 'Every week from now on'} onPress={always} />
        </>
      ) : !item ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {routines.filter((r) => r.exercises.length).map((r) => <Chip color={C.text} key={r.id} label={r.name} on={false} onPress={() => choose({ kind: 'gym', name: r.name, routineId: r.id, metres: null, detail: '' })} />)}
          {(['swim', 'run', 'walk'] as const).map((k) => <Chip color={C.text} key={k} label={k.charAt(0).toUpperCase() + k.slice(1)} on={false} onPress={() => choose(cardioFor(k, k === 'walk' ? 1 : 2, sessions, monday, settings.goals[k]).at(-1)!)} />)}
        </View>
      ) : (
        <>
          {!over && !adding && item.kind === 'gym' && first?.day === today && onStart && !moved && <Btn title={draft ? `Resume ${draft.name}` : 'Start workout'} onPress={() => { onClose(); onStart(item); }} />}
          {!over && free.length > 0 && <>
            <View style={{ flexDirection: 'row', gap: 4 }}>{free.map((d) => <View key={d} style={{ flex: 1 }}><Chip color={C.text} tight label={DAY[days.indexOf(d)].slice(0, 3)} on={d === item.day} onPress={() => setItem({ ...item, day: d, at: item.set ? item.at : opening(d, item) })} /></View>)}</View>
            <TimePick value={anyTime(item, shifts) ? null : item.at} loose={relaxed(item.day, shifts)} start={item.at} onChange={(at) => setItem(at == null ? { ...item, set: false } : { ...item, at, set: true })} />
            {!!runs && <T f="medium" color={C.bad}>{runs}. You can still use this time.</T>}
          </>}
          {moved && <Btn kind="light" title={adding ? `Add to ${DAY[days.indexOf(item.day)]}` : 'Save'} onPress={save} />}
          {!moved && !over && item.day <= today && <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Mark as done" onPress={() => { commit(items.map((i) => (i.id === item.id ? { ...i, done: true } : i))); finish(`${item.name} done`, undo); }} />}
          {!!first?.done && <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Not done after all" onPress={() => { commit(items.map((i) => (i.id === first.id ? { ...i, done: false } : i))); finish(`${first.name} is back on the plan`, undo); }} />}
          {!adding && !moved && <Btn kind="danger" title="Remove from the plan" onPress={() => {
            const list = items.filter((i) => i.id !== item.id), note = `${item.name} removed`;
            if (over) { commit(list); finish(note, undo); } else change('remove', item, list, note);
          }} />}
        </>
      )}
    </Sheet>
  );
}

/** When a session you keep every week happens. */
export const usualText = (u: { weekday: number; at: number | null }) => `${DAY[u.weekday]}${u.at == null ? ', any time' : ` at ${clockTime(u.at)}`}`;
