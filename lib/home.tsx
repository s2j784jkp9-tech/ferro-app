import { useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { dayKey } from './core/calendar';
import { newDraft } from './core/draft';
import { longDate, num, plural } from './core/util';
import { addDays, dayTotals, NONE, sum } from './food/math';
import { noon } from './food/screen';
import type { Meal } from './food/types';
import { goalText } from './goals';
import { longest } from './health/stats';
import { advise, tooMuch } from './plan/advice';
import { rescue, type Row as PlanRow } from './plan/build';
import { bedtime, holding, lengthOf, mealTimes, overlap } from './plan/day';
import { DayGrid, Draggable, useDayGrid, type Block, type Drag } from './plan/drag';
import { SessionSheet, type Asked } from './plan/session';
import { anyTime, clockTime, firstNext, relaxed, SHIFT_NAMES } from './plan/shifts';
import { dayOf, takenKey, weekKey, weekOf } from './plan/state';
import { WeekStrip } from './plan/strip';
import type { PlanItem, Supplement, WeekPlan } from './plan/types';
import { feel } from './feel';
import { useNow, useStore } from './store';
import { toast } from './toast';
import { C } from './theme';
import { Btn, Card, Icon, IconButton, Lane, Offer, Screen, T, Tick, type LaneState, Row } from './ui';

const n0 = (x: number) => Math.round(x).toLocaleString('en-AU');
type Line = { key: string; at: number; /** No set time, shown as Any time. */ loose?: boolean; title: string; sub?: string; color?: string; dim?: boolean; lane?: LaneState; supps?: Supplement[]; action?: React.ReactNode; /** What it runs into. */ clash?: string; /** A session you can open, and move while it is still to come. */ row?: PlanRow };

/** When the next session is, in a few plain words. */
export function whenText(at: number, shift: { start: number; end: number } | undefined, loose: boolean): string {
  if (loose) return 'Any time today';
  if (!shift) return `Today at ${clockTime(at)}`;
  return at >= shift.end && at < shift.end + 180 ? `${clockTime(at)}, after your shift` : at < shift.start ? `${clockTime(at)}, before your shift` : `Today at ${clockTime(at)}`;
}

export function Home({ bar, onSection }: { bar: React.ReactNode; onSection: (s: 'gym' | 'cardio' | 'food') => void }) {
  const router = useRouter();
  const x = useStore();
  const { docs, log, shifts, settings, food, plan, weights, workouts, routines, sessions, find, draft, setDraft, saveDoc, health } = x;
  const now = new Date(useNow(true, 60000)), today = dayKey(now.getTime()), nowMin = now.getHours() * 60 + now.getMinutes();
  const w = useMemo(() => weekOf(docs, log, today, today), [docs, log, today]);
  const mine = w.rows.filter((r) => dayOf(r) === today && r.status !== 'skipped').sort((a, b) => a.item.at - b.item.at), extra = w.extra.filter((e) => e.day === today);
  const shift = shifts[today], taken = (docs[takenKey(today)] as string[] | undefined) ?? [];
  const eaten = food.filter((e) => e.day === today), t = dayTotals(eaten).get(today) ?? NONE;
  const lifts = useMemo(() => holding(workouts, routines, find), [workouts, routines, find]);

  // One missed session at a time, with a better day if there is one.
  const missed = w.rows.find((r) => r.status === 'missed');
  const better = useMemo(() => (missed ? rescue(missed.item, w.rows, w.extra, w.days, shifts, settings.times, today, nowMin) : null), [missed, w, shifts, settings.times, today]);
  // Every change to the plan can be taken back for a few seconds.
  const change = (f: (p: WeekPlan) => WeekPlan, note: string) => { const before = w.plan; if (!before) return; saveDoc(weekKey(w.monday), f(before)); toast(note, () => saveDoc(weekKey(w.monday), before)); };

  const hero = mine.find((r) => r.status === 'next');
  const finish = (r: PlanRow) => change((p) => ({ ...p, items: p.items.map((i) => (i.id === r.item.id ? { ...i, done: true } : i)) }), `${r.item.name} done`);
  const start = (item: PlanItem) => {
    if (!draft) setDraft(newDraft(routines.find((q) => q.id === item.routineId) ?? null, workouts));
    router.push('/workout');
  };
  const toggle = (id: string) => saveDoc(takenKey(today), taken.includes(id) ? taken.filter((y) => y !== id) : [...taken, id]);
  const at = (h: 'breakfast' | 'bed') => settings.supplements.filter((s) => s.when === h);

  const lines: Line[] = [];
  // Tonight's bedtime can depend on a session early next week.
  const nextWeek = docs[weekKey(addDays(w.monday, 7))] as WeekPlan | undefined, planned = [...(w.plan?.items ?? []), ...(nextWeek?.items ?? [])];
  const meals = mealTimes(today, shifts);
  // Lunch waits until a session in the middle of the day is over.
  const before = relaxed(today, shifts) ? undefined : mine.find((r) => !r.item.set && meals.Lunch != null && r.item.at <= meals.Lunch && r.item.at > meals.Lunch - 90);
  if (before) meals.Lunch = before.item.at + 90;
  const toCome = (['Breakfast', 'Lunch', 'Dinner'] as Meal[]).filter((m) => meals[m] != null && !eaten.some((e) => e.meal === m));
  for (const m of ['Breakfast', 'Lunch', 'Dinner'] as Meal[]) {
    if (meals[m] == null) continue;
    const got = eaten.filter((e) => e.meal === m), s = sum(got);
    const last = plan && toCome.length > 0 && toCome[toCome.length - 1] === m;
    lines.push({ key: m, at: meals[m]!, title: m, dim: got.length > 0, sub: got.length ? `${n0(s.kcal)} kcal, ${n0(s.protein)} g protein` : last ? `${n0(Math.max(0, plan!.kcal - t.kcal))} kcal and ${n0(Math.max(0, plan!.protein - t.protein))} g protein left today` : 'Not logged yet', color: C.food, supps: m === 'Breakfast' ? at('breakfast') : [],
      action: got.length ? null : <IconButton name="plus" color={C.muted} label={`Log ${m.toLowerCase()}`} onPress={() => router.push(`/food/add?mode=photo&day=${today}&meal=${m}`)} /> });
  }
  if (shift) lines.push({ key: 'shift', at: shift.start, title: `${SHIFT_NAMES[shift.kind]}, until ${clockTime(shift.end)}`, dim: nowMin > shift.end });
  const free = relaxed(today, shifts), lengths = new Map(mine.map((r) => [r.item.id, lengthOf(r.item, workouts, sessions)]));
  // Meals you have already logged cannot be in the way.
  const ahead = Object.fromEntries(Object.entries(meals).filter(([m]) => !eaten.some((e) => e.meal === m)));
  const runsInto = (item: PlanItem, at: number) => overlap(today, at, lengths.get(item.id) ?? 60, shifts, ahead, mine.filter((o) => o.item.id !== item.id && o.status === 'next' && !anyTime(o.item, shifts)).map((o) => ({ name: o.item.name, at: o.item.at, length: lengths.get(o.item.id)! })));
  for (const r of mine) lines.push({ key: r.item.id, row: r, clash: r.status === 'next' && !anyTime(r.item, shifts) ? runsInto(r.item, r.item.at) : '', at: r.item.at, loose: r.status !== 'done' && anyTime(r.item, shifts), title: r.item.name, color: C[r.item.kind], dim: r.status === 'done',
    sub: r.status === 'done' ? 'Done' : r === hero ? undefined : r.item.kind === 'gym' ? plural(routines.find((q) => q.id === r.item.routineId)?.exercises.length ?? 0, 'exercise') : r.item.detail,
    lane: r.status === 'done' ? 'done' : 'next', action: r.status !== 'next' || r === hero ? null : r.item.kind === 'gym' ? <Btn title={draft ? 'Resume' : 'Start'} label={draft ? `Resume ${draft.name}` : `Start ${r.item.name}`} kind="quiet" style={{ minHeight: 44 }} onPress={() => start(r.item)} />
      : <Tick on={false} color={C[r.item.kind]} label={`Mark ${r.item.name} as done`} onPress={() => finish(r)} /> });
  for (const e of extra) { const d = new Date(e.at); lines.push({ key: e.id, at: d.getHours() * 60 + d.getMinutes(), title: e.title, sub: 'Done', color: C[e.kind], dim: true, lane: 'done' }); }
  const bed = bedtime(today, shifts, settings.sleepGoal, firstNext(today, planned, shifts));
  if (bed != null) lines.push({ key: 'bed', at: bed - 30, title: `Asleep by ${clockTime(bed + 15)}`, sub: `For ${num(settings.sleepGoal / 60)} hours`, color: C.recovery, supps: at('bed') });
  lines.sort((a, b) => a.at - b.at);

  const first = weights[0]?.kg, kg = weights[weights.length - 1]?.kg, goal = plan?.profile.goalKg ?? 100, held = lifts.filter((l) => l.held).length;
  const share = kg && first > goal ? Math.min(1, Math.max(0, (first - kg) / (first - goal))) : 0;
  const goals: { name: string; value: string; color: string; go: 'gym' | 'cardio' }[] = [
    ...(['run', 'swim', 'walk'] as const).flatMap((k) => { const g = settings.goals[k], far = longest(sessions.filter((s) => s.kind === k)); return g.metres ? [{ name: { run: 'Run', swim: 'Swim', walk: 'Walk' }[k], value: `${num(Math.floor(far / 50) / 20)} of ${goalText({ ...g, seconds: null, by: null })}`, color: C[k], go: 'cardio' as const }] : []; }),
    ...(lifts.length ? [{ name: 'Strength', value: `${held} of ${lifts.length} lifts holding`, color: C.gym, go: 'gym' as const }] : []),
  ];

  // Rules worked out on the phone. One suggestion at a time, and never while a missed session needs an answer.
  const week = { rows: w.rows, extra: w.extra, days: w.days, shifts, times: settings.times, today, nowMin }, hushed = w.plan?.hushed ?? [];
  const tip = useMemo(() => (w.plan && !missed ? advise(week, hushed) ?? tooMuch(week, routines, workouts, find, hushed) : null), [w, missed, shifts, settings.times, today, routines, workouts, find]);

  // Letting go after a hold is not a tap, so nothing opens for a moment.
  const [drag, showDrag] = useState<Drag | null>(null), release = useRef({ at: 0 }).current;
  const setDrag = (d: Drag | null) => { release.at = Date.now(); showDrag(d); };
  const [asked, setAsk] = useState<Asked | null>(null);
  // The week as it was when the sheet opened, for Undo.
  const was = useRef(w.plan), setAsked = (a: Asked | null) => { if (a && Date.now() - release.at < 400) return; if (a) was.current = w.plan; setAsk(a); };
  const grid = useDayGrid(free), dragged = drag && mine.find((r) => r.item.id === drag.key)?.item;
  const drop = (d: Drag) => {
    const clash = d.at == null ? '' : runsInto(mine.find((r) => r.item.id === d.key)!.item, d.at);
    change((p) => ({ ...p, items: p.items.map((i) => (i.id !== d.key ? i : d.at == null ? { ...i, set: false } : { ...i, at: d.at, set: true, mine: true })) }), `${d.title} ${d.at == null ? 'can be any time' : `moved to ${clockTime(d.at)}`}${clash ? `. ${clash}` : ''}`);
  };
  const movable = (r: PlanRow, child: React.ReactNode) => (r.status !== 'next' ? child
    : <Draggable grid={grid} onDrag={setDrag} onDrop={drop} drag={{ key: r.item.id, title: r.item.name, color: C[r.item.kind], length: lengths.get(r.item.id)!, at: anyTime(r.item, shifts) ? null : r.item.at }}>{child}</Draggable>);
  const blocks: Block[] = !drag ? [] : [
    ...(shift ? [{ key: 'shift', title: SHIFT_NAMES[shift.kind], at: shift.start, length: shift.end - shift.start, color: C.muted }] : []),
    ...mine.filter((r) => r.item.id !== drag.key && r.status === 'next' && !anyTime(r.item, shifts)).map((r) => ({ key: r.item.id, title: r.item.name, at: r.item.at, length: lengths.get(r.item.id)!, color: C[r.item.kind] })),
    ...(Object.entries(meals) as [Meal, number][]).map(([m, at]) => ({ key: m, title: m, at, length: 30, color: C.food, meal: true })),
  ];

  return (
    <>
      <Screen lock={!!drag} title={dayName(today)} sub={longDate(now.getTime()).replace(/^\S+ /, '')} bar={bar} right={<IconButton name="gear" label="Settings" onPress={() => router.push('/settings')} />}>
        {health.status === 'ask' && !health.progress && (
          <Offer title="Connect Apple Health" text="New swims, runs, walks, sleep and heart readings then show up by themselves. The app only reads, and it stays on your phone." yes="Connect"
            onYes={() => health.connect().then((ok) => ok && router.push('/settings')).catch((e) => { console.warn('Could not connect Apple Health', e); toast('Apple Health did not open. Try again in Settings.'); })} />
        )}
        {!w.plan && (
          <Offer title="Your week is ready to check" text="It fits gym, swims, a run and walks around your shifts and what you have already done." yes="See the plan" onYes={() => router.push('/plan')} />
        )}
        {missed && w.plan && (
          <Offer title={better ? `Move ${missed.item.name} to ${dayName(better.day)}?` : `Skip ${missed.item.name} this week?`} text={better ? `It was planned for ${dayName(missed.item.day)}.` : `It was planned for ${dayName(missed.item.day)}, and there is no good space left.`}
            yes={better ? 'Move it' : 'Skip it'} onYes={() => change((p) => ({ ...p, items: p.items.map((i) => (i.id !== missed.item.id ? i : better ?? { ...i, skipped: true })) }), better ? `Moved to ${dayName(better.day)}` : `${missed.item.name} skipped`)}
            no={better ? 'Skip it' : 'I did it'} onNo={() => change((p) => ({ ...p, items: p.items.map((i) => (i.id !== missed.item.id ? i : better ? { ...i, skipped: true } : { ...i, done: true })) }), better ? `${missed.item.name} skipped` : `${missed.item.name} done`)} />
        )}
        {tip && <Offer title={tip.title} text={tip.reason} yes={tip.yes} onYes={() => change((p) => ({ ...p, items: tip.apply(p.items) }), tip.note)} no="Leave it" onNo={() => change((p) => ({ ...p, hushed: [...(p.hushed ?? []), tip.id] }), 'Left as it is')} />}
        {hero && movable(hero, (
          <View style={{ backgroundColor: C[hero.item.kind], borderRadius: 16, padding: 20, gap: 16 }}>
            <Row accessibilityRole="button" accessibilityLabel={`${hero.item.name}, change the time`} onPress={() => setAsked({ mode: 'edit', item: hero.item, done: false })} style={{ gap: 4 }}>
              <T f="medium" size={14} color={C.dark}>{whenText(hero.item.at, shift, anyTime(hero.item, shifts))}</T>
              <T f="display" size={32} color={C.dark} numberOfLines={2}>{hero.item.name}</T>
              <T color={C.dark}>{hero.item.kind === 'gym' ? routines.find((q) => q.id === hero.item.routineId)?.exercises.map((e) => find(e.exerciseId)?.name).filter(Boolean).slice(0, 3).join(', ') : hero.item.detail}</T>
            </Row>
            {hero.item.kind === 'gym' ? <Btn kind="dark" title={draft ? 'Resume workout' : 'Start workout'} label={draft ? `Resume ${draft.name}` : `Start ${hero.item.name}`} onPress={() => start(hero.item)} />
              : <Btn kind="dark" title="Mark as done" label={`Mark ${hero.item.name} as done`} onPress={() => { feel.done(); finish(hero); }} />}
          </View>
        ))}
        <Card style={{ paddingVertical: 4, paddingLeft: 16, paddingRight: 12 }}>
          {lines.map((l, i) => (
            <View key={l.key} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: C.line, paddingVertical: 8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
                {l.row ? <View style={{ flex: 1 }}>{movable(l.row, <Row accessibilityRole="button" accessibilityLabel={`${l.title}, ${l.loose ? 'any time' : clockTime(l.at)}`} accessibilityHint="Opens the day and time" onPress={() => setAsked({ mode: 'edit', item: l.row!.item, done: l.row!.status === 'done' })} style={INNER}><Inner l={l} /></Row>)}</View> : <View style={[INNER, { flex: 1 }]}><Inner l={l} /></View>}
                {l.action}
              </View>
              {(l.supps ?? []).map((s) => (
                <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 100 }}>
                  <T style={{ flex: 1 }} color={taken.includes(s.id) ? C.muted : C.text}>{s.name}</T><Tick on={taken.includes(s.id)} color={C.recovery} label={`${s.name} taken`} onPress={() => toggle(s.id)} />
                </View>
              ))}
            </View>
          ))}
        </Card>
        {!!hero && <T size={14} color={C.muted}>Hold a session and drag it to a time, or tap it to change the day and time.</T>}
        <View style={{ gap: 12, marginTop: 8 }}><T f="medium">This week</T><WeekStrip days={w.days} today={today} rows={w.rows} extra={w.extra} onPress={() => router.push('/plan')} /></View>
        <View style={{ gap: 12, marginTop: 8 }}>
          <T f="medium">Goals</T>
          <Card style={{ paddingVertical: 8 }}>
            {!!kg && (
              <Row accessibilityRole="button" accessibilityLabel={`Weight, ${num(kg)} kg, goal ${num(goal)}`} onPress={() => onSection('food')} style={{ paddingVertical: 8, gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><T f="display" size={32} style={{ flex: 1 }}>{num(kg)} kg</T><T size={14} color={C.muted}>goal {num(goal)} kg</T></View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: C.button, overflow: 'hidden' }}><View style={{ height: 8, borderRadius: 4, backgroundColor: C.food, width: `${Math.max(2, Math.round(share * 100))}%` }} /></View>
              </Row>
            )}
            {goals.map((g) => (
              <Row key={g.name} accessibilityRole="button" accessibilityLabel={`${g.name}, ${g.value}`} onPress={() => onSection(g.go)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderTopWidth: 1, borderTopColor: C.line }}>
                <Lane tall={20} color={g.color} state="done" /><T style={{ flex: 1 }}>{g.name}</T><T color={C.muted}>{g.value}</T><Icon name="chevron" size={20} color={C.muted} />
              </Row>
            ))}
          </Card>
        </View>
      </Screen>
      {w.plan && <SessionSheet monday={w.monday} items={w.plan.items} asked={asked} onClose={() => setAsked(null)} onStart={start}
        commit={(items) => { const next = { ...w.plan!, items }; saveDoc(weekKey(w.monday), next); return next; }} undo={((p) => () => saveDoc(weekKey(w.monday), p))(was.current)} />}
      {drag && dragged && <DayGrid drag={drag} grid={grid} blocks={blocks} loose={free} note={drag.at == null || !drag.moved ? '' : runsInto(dragged, drag.at)} />}
    </>
  );
}

const INNER = { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 } as const;
const Inner = ({ l }: { l: Line }) => (
  <>
    <T size={14} color={C.muted} numberOfLines={1} style={{ width: 72 }}>{l.loose ? 'Any time' : clockTime(l.at)}</T>
    <Lane color={l.color ?? C.button} state={l.lane ?? (l.dim || l.key === 'shift' ? 'done' : 'next')} />
    <View style={{ flex: 1 }}><T f="medium" numberOfLines={2} color={l.dim ? C.muted : C.text}>{l.title}</T>{!!l.sub && <T size={14} color={C.muted}>{l.sub}</T>}{!!l.clash && <T size={14} color={C.bad}>{l.clash}</T>}</View>
  </>
);

export const dayName = (day: string) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(noon(day)).getDay()];
