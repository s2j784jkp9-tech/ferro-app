import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { dayKey } from '../core/calendar';
import { dayLabel, num, uid } from '../core/util';
import { addFood, deleteFood, saveMeal, savePlan, saveWeight } from '../db';
import { useStore } from '../store';
import { C } from '../theme';
import { Btn, Card, Field, Icon, IconButton, Offer, Screen, Sheet, T, type IconName, Press, Row, useKept } from '../ui';
import { canScan } from '../device';
import { feel } from '../feel';
import { toast } from '../toast';
import { isOld, keepOld } from './foods';
import { addDays, between, checkIn, dayTotals, mealNow, newTarget, NONE, pausedUntil, resize, sum } from './math';
import { Micros } from './micros';
import { amountOf, dbFood, inDb } from './ausnut';
import { Matches, MealUpdate, needsUpdate, Serves, sourceOf, UPDATE_TEXT } from './swap';
import { MEALS, type FoodEntry, type Item, type Meal, type SavedMeal } from './types';

const n0 = (x: number) => Math.round(x).toLocaleString('en-AU');
export const noon = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };

export function Food({ bar }: { bar: React.ReactNode }) {
  const router = useRouter();
  const sql = useSQLiteContext();
  const { food, meals, plan, weights, reload } = useStore();
  const today = dayKey(Date.now());
  const [day, setDay] = useState(today);
  const [open, setOpen] = useState<FoodEntry | null>(null);
  const shown = useKept(open);
  const [saving, setSaving] = useState<Meal | null>(null);
  const [name, setName] = useState('');
  const [older, setOlder] = useState<SavedMeal | null>(null);
  const update = useKept(older);
  const totals = useMemo(() => dayTotals(food), [food]);
  const list = food.filter((e) => e.day === day), t = totals.get(day) ?? NONE;
  const tip = useMemo(() => checkIn(plan, food, weights, today), [plan, food, weights, today]);
  const paused = useMemo(() => pausedUntil(food, today), [food, today]);
  // Saved meals go to the next meal that is not logged, with the ones you eat most at the top.
  const open3 = (['Breakfast', 'Lunch', 'Dinner'] as Meal[]).filter((m) => !list.some((e) => e.meal === m)), hour = day === today ? new Date().getHours() : 0;
  const next: Meal = open3.find((m) => hour < { Breakfast: 11, Lunch: 15, Dinner: 24, Snacks: 24 }[m]) ?? 'Snacks';
  const usual = useMemo(() => {
    const eaten = new Map<string, number>();
    for (const e of food) eaten.set(e.name, (eaten.get(e.name) ?? 0) + 1);
    const times = (m: SavedMeal) => Math.min(...m.items.map((i) => eaten.get(i.name) ?? 0));
    return meals.filter((m) => m.items.length).map((m) => ({ m, n: times(m), total: sum(m.items) })).sort((a, b) => b.n - a.n || a.m.name.localeCompare(b.m.name)).slice(0, 5);
  }, [food, meals]);
  const eat = async (m: SavedMeal) => {
    if (needsUpdate(m)) return setOlder(m);
    const at = Date.now(), added = m.items.map((i, k): FoodEntry => ({ ...i, id: uid(), day, meal: next, at: at + k }));
    await addFood(sql, added); await reload(); feel.done();
    toast(`${m.name} added to ${next.toLowerCase()}`, async () => { for (const e of added) await deleteFood(sql, e); await reload(); });
  };
  const left = plan ? plan.kcal - t.kcal : 0;
  const label = dayLabel(noon(day));
  const go = (mode: string, meal?: Meal, speak?: boolean) => router.push(`/food/add?mode=${mode}&day=${day}&meal=${meal ?? mealNow()}${speak ? '&speak=1' : ''}`);
  return (
    <>
      <Screen title={day === today ? 'Food today' : `Food, ${label.toLowerCase() === 'yesterday' ? 'yesterday' : label}`} bar={bar} right={
        <View style={{ flexDirection: 'row' }}><IconButton name="back" label="Previous day" onPress={() => setDay(addDays(day, -1))} /><IconButton name="chevron" label="Next day" disabled={day >= today} onPress={() => setDay(addDays(day, 1))} /></View>}>
        {plan ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <T f="display" size={48} color={C.food}>{n0(Math.abs(left))}</T><T f="medium" size={16}>kcal {left < 0 ? 'over' : 'left'}</T>
              <View style={{ flex: 1, alignItems: 'flex-end' }}><T size={14} color={C.muted}>{n0(t.kcal)} of {n0(plan.kcal)}</T></View>
            </View>
            <View style={{ flexDirection: 'row', gap: 16 }}>{(['protein', 'carbs', 'fat'] as const).map((k) => (
              <View key={k} style={{ flex: 1, gap: 4 }}>
                <T size={14} color={C.muted}>{k.charAt(0).toUpperCase() + k.slice(1)}</T>
                <T f="display" size={20}>{n0(t[k])} g</T>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: C.raised, overflow: 'hidden' }}><View style={{ height: 8, borderRadius: 4, backgroundColor: k === 'protein' ? C.food : C.muted, width: `${Math.min(100, (t[k] / Math.max(1, plan[k])) * 100)}%` }} /></View>
                <T size={14} color={C.muted}>of {n0(plan[k])} g</T>
              </View>))}
            </View>
          </View>
        ) : (
          <View style={{ backgroundColor: C.food, borderRadius: 16, padding: 16, gap: 12 }}>
            <T f="display" size={20} color={C.dark}>Set your daily target</T>
            <T color={C.dark}>Answer a few questions and the app works out your calories, protein, carbs and fat for reaching 100 kg.</T>
            <Btn kind="dark" title="Work it out" onPress={() => router.push('/food/target')} />
            {t.kcal > 0 && <T color={C.dark}>{n0(t.kcal)} kcal and {n0(t.protein)} g protein so far today.</T>}
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Tile icon="camera" label="Photo a meal" main onPress={() => go('photo')} />
          <Tile icon="mic" label="Speak" main onPress={() => go('describe', undefined, true)} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: -8 }}>
          <Tile icon="pen" label="Describe" onPress={() => go('describe')} />
          <Tile icon="search" label="Search" onPress={() => go('search')} />
          {canScan && <Tile icon="barcode" label="Barcode" onPress={() => router.push(`/food/scan?day=${day}&meal=${mealNow()}`)} />}
        </View>

        <Card style={{ paddingVertical: 2 }}>
          {MEALS.map((m, i) => {
            const items = list.filter((e) => e.meal === m);
            return (
              <View key={m} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: C.line, paddingVertical: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <T f="medium" size={16} style={{ flex: 1 }}>{m}</T>
                  {items.length > 0 && <T f="medium">{n0(sum(items).kcal)}</T>}
                  <View style={{ marginRight: -12 }}><IconButton name="plus" label={`Add to ${m.toLowerCase()}`} color={C.muted} onPress={() => go('search', m)} /></View>
                </View>
                {items.map((e) => (
                  <Row key={e.id} accessibilityRole="button" accessibilityLabel={`${e.name}, ${n0(e.kcal)} kcal`} onPress={() => setOpen(e)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
                    <View style={{ flex: 1 }}><T numberOfLines={1}>{e.name}</T><T size={14} color={C.muted}>{[e.grams ? `${num(e.grams)} g` : '', `${n0(e.protein)} g protein`, `${n0(e.carbs)} g carbs`].filter(Boolean).join(', ')}</T></View>
                    <T>{n0(e.kcal)}</T>
                  </Row>
                ))}
                {items.length > 1 && <Btn kind="plain" color={C.muted} title="Save as a meal" label={`Save ${m.toLowerCase()} as a meal`} style={{ alignSelf: 'flex-start', paddingHorizontal: 0, minHeight: 44 }} onPress={() => { setName(''); setSaving(m); }} />}
              </View>
            );
          })}
        </Card>

        <Micros items={list} />

        <Card style={{ paddingVertical: 12 }}>
          <T f="medium" size={16}>Saved meals</T>
          {usual.length ? <T size={14} color={C.muted}>Tap one to add it to {next === 'Snacks' ? 'snacks' : next.toLowerCase()}.</T> : <T size={14} color={C.muted}>Log a meal with two or more foods, then tap Save as a meal under it. It shows here to add again in one tap.</T>}
          {usual.map(({ m, total }) => (
            <Row key={m.id} accessibilityRole="button" accessibilityLabel={`Add ${m.name} to ${next.toLowerCase()}`} onPress={() => eat(m)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56 }}>
              <View style={{ flex: 1 }}><T numberOfLines={1}>{m.name}</T><T size={14} color={C.muted}>{n0(total.protein)} g protein, {n0(total.carbs)} g carbs</T></View><T>{n0(total.kcal)}</T><Icon name="plus" size={20} color={C.muted} />
            </Row>
          ))}
          {meals.length > usual.length && <Btn kind="plain" color={C.muted} title={`See all ${meals.length}`} style={{ alignSelf: 'flex-start', paddingHorizontal: 0, minHeight: 44 }} onPress={() => go('search', next)} />}
        </Card>

        {tip && plan && <Offer title={tip.title} text={tip.reason} yes="Change it" onYes={async () => { await savePlan(sql, newTarget(plan, tip.kcal, today)); await reload(); }} no={`Keep ${n0(plan.kcal)}`} onNo={async () => { await savePlan(sql, { ...plan, checkedOn: today }); await reload(); }} />}
        {plan && paused && <T size={14} color={C.muted}>Your weekly target check is paused until {dayLabel(noon(paused))}, because AUSNUT numbers differ from the ones you logged before.</T>}
        <Week totals={totals} today={today} target={plan?.kcal ?? null} />
        <WeightCard />
        {plan && <Btn kind="quiet" title="Change my target" onPress={() => router.push('/food/target')} />}
      </Screen>

      <EntrySheet key={shown?.id} open={!!open} entry={shown} today={today} onClose={() => setOpen(null)} />
      <Sheet open={!!saving} onClose={() => setSaving(null)} title="Save as a meal" text="Saved meals show on the Food page, ready to add in one tap.">
        <Field value={name} onChangeText={setName} placeholder="Meal name" accessibilityLabel="Meal name" style={{ backgroundColor: C.card }} />
        <Btn color={C.food} title="Save meal" disabled={!name.trim()} onPress={async () => {
          await saveMeal(sql, { id: uid(), name: name.trim(), items: list.filter((e) => e.meal === saving).map(({ name: n, grams, kcal, protein, carbs, fat, ref }) => ({ name: n, grams, kcal, protein, carbs, fat, ref })) });
          await reload(); setSaving(null);
        }} />
      </Sheet>
      <Sheet open={!!older} onClose={() => setOlder(null)} title={update?.name ?? ''} text={UPDATE_TEXT}>
        {update && <MealUpdate key={update.id} meal={update} onDone={async (m) => { setOlder(null); await saveMeal(sql, m); await eat(m); }} />}
      </Sheet>
    </>
  );
}

const Tile = ({ icon, label, onPress, main }: { icon: IconName; label: string; onPress: () => void; main?: boolean }) => (
  <Press accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ flex: main ? 1.5 : 1, height: 64, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: main ? C.food : C.raised }}>
    <Icon name={icon} size={24} color={main ? C.dark : C.text} /><T f="medium" size={14} color={main ? C.dark : C.text}>{label}</T>
  </Press>
);

function EntrySheet({ open, entry, today, onClose }: { open: boolean; entry: FoodEntry | null; today: string; onClose: () => void }) {
  const sql = useSQLiteContext();
  const { reload } = useStore();
  const [grams, setGrams] = useState(entry?.grams ? num(entry.grams) : '');
  /** Choosing another food: for this entry, or before an older one is eaten again. */
  const [matching, setMatching] = useState<'entry' | 'again' | null>(null);
  useEffect(() => { if (open) { setGrams(entry?.grams ? num(entry.grams) : ''); setMatching(null); } }, [open]);
  if (!entry) return null;
  const g = Number(grams), next = entry.grams && g > 0 ? { ...entry, ...resize(entry, g) } : entry;
  const act = async (f: () => Promise<unknown>) => { onClose(); await f(); await reload(); };
  const again = (x: Item) => act(() => addFood(sql, [{ ...entry, ...x, id: uid(), day: today, at: Date.now() }]));
  const from = sourceOf(entry), listed = inDb(entry.ref);
  if (matching) return (
    <Sheet open={open} onClose={onClose} title={entry.name} text={matching === 'again' ? 'This has the old numbers. Is it one of these? The day you copy it from stays as it is.' : 'Choose the food that fits best.'}>
      <Matches item={next} onPick={(f) => { const x = amountOf(f, next.grams!, entry.name); if (matching === 'again') again(x); else act(() => addFood(sql, [{ ...entry, ...x }])); }} />
      {matching === 'again' ? <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Keep the old numbers" onPress={() => again(keepOld(next))} /> : <Btn kind="plain" color={C.muted} title="Back" onPress={() => setMatching(null)} />}
    </Sheet>
  );
  return (
    <Sheet open={open} onClose={onClose} title={entry.name} text={`${n0(next.kcal)} kcal, ${num(next.protein)} g protein, ${num(next.carbs)} g carbs, ${num(next.fat)} g fat`}>
      {!!entry.grams && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <T f="medium" size={16} style={{ flex: 1 }}>Amount in grams</T>
          <Field value={grams} onChangeText={(x) => setGrams(x.replace(/[^0-9.]/g, ''))} accessibilityLabel="Amount in grams" keyboardType="decimal-pad" selectTextOnFocus maxLength={5} style={{ width: 90, textAlign: 'center', backgroundColor: C.card }} />
        </View>
      )}
      {listed && <Serves list={dbFood(entry.ref)?.serves ?? []} grams={g} onPick={(x) => setGrams(num(x))} />}
      {!!from && <T size={14} color={C.muted}>{listed ? 'AUSNUT: ' : ''}{from}</T>}
      {!!entry.grams && <Btn color={C.food} title="Save amount" disabled={!(g > 0) || g === entry.grams} onPress={() => act(() => addFood(sql, [next]))} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {MEALS.map((m) => <Chip key={m} label={m} on={m === entry.meal} onPress={() => act(() => addFood(sql, [{ ...entry, meal: m }]))} />)}
      </View>
      {entry.day !== today && !!entry.grams && <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Have it again today" onPress={() => (isOld(entry) ? setMatching('again') : again(next))} />}
      {!!entry.grams && (listed || entry.ref === 'estimate') && <Btn kind="quiet" style={{ backgroundColor: C.button }} title={listed ? 'Not the right food?' : 'Find it in AUSNUT'} onPress={() => setMatching('entry')} />}
      <Btn kind="danger" title="Delete" onPress={() => act(async () => { await deleteFood(sql, entry); toast(`${entry.name} deleted`, async () => { await addFood(sql, [entry]); await reload(); }); })} />
    </Sheet>
  );
}

export const Chip = ({ label, on, onPress, color = C.food, tight }: { color?: string; /** For seven in a row. */ tight?: boolean; label: string; on: boolean; onPress: () => void }) => (
  <Press accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={() => { feel.step(); onPress(); }} style={{ minHeight: 44, flexGrow: 1, paddingHorizontal: tight ? 0 : 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? color : C.button }}><T f="medium" size={14} color={on ? C.dark : C.text}>{label}</T></Press>
);

function Week({ totals, today, target }: { totals: Map<string, { kcal: number }>; today: string; target: number | null }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6)).map((d) => ({ d, k: totals.get(d)?.kcal ?? 0 }));
  const past = days.filter((x) => x.d !== today && x.k > 0);
  if (!days.some((x) => x.k)) return null;
  const top = Math.max(target ?? 0, ...days.map((x) => x.k)), h = 96;
  return (
    <Card style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><T f="medium" size={16}>Last 7 days</T>{past.length > 0 && <T size={14} color={C.muted}>{n0(past.reduce((a, x) => a + x.k, 0) / past.length)} kcal average</T>}</View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: h + 40 }}>
        {target && <View accessibilityLabel="Target line" style={{ position: 'absolute', left: 0, right: 0, bottom: 20 + (target / top) * h, borderTopWidth: 2, borderTopColor: C.text, opacity: 0.45, borderStyle: 'dashed' }} />}
        {days.map((x) => (
          <View key={x.d} accessible accessibilityLabel={`${dayLabel(noon(x.d))}, ${x.k ? n0(x.k) + ' kcal' : 'nothing logged'}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            {!!x.k && <T size={12} f="medium" numberOfLines={1} style={{ backgroundColor: C.card, width: 40, textAlign: 'center' }}>{n0(x.k)}</T>}
            <View style={{ alignSelf: 'stretch', height: Math.max(3, (x.k / top) * h), borderRadius: 4, backgroundColor: !x.k ? C.raised : x.d === today ? C.food : C.button }} />
            <T size={12} color={C.muted}>{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(noon(x.d)).getDay()]}</T>
          </View>
        ))}
      </View>
    </Card>
  );
}

function WeightCard() {
  const sql = useSQLiteContext();
  const { weights, plan, reload } = useStore();
  const w = useWindowDimensions().width - 72, h = 90;
  const [kg, setKg] = useState('');
  const today = dayKey(Date.now()), last = weights[weights.length - 1];
  const list = weights.filter((x) => between(x.day, today) <= 120), v = Number(kg);
  const ok = v >= 30 && v <= 350;
  const lo = Math.min(...list.map((x) => x.kg)) - 0.5, hi = Math.max(...list.map((x) => x.kg)) + 0.5, d0 = list[0]?.day ?? today, span = Math.max(1, between(d0, today));
  const x = (d: string) => 6 + (between(d0, d) / span) * (w - 12), y = (k: number) => 6 + ((hi - k) / (hi - lo)) * (h - 12);
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><T f="medium" size={16}>{last ? `Weight ${num(last.kg)} kg` : 'Weight'}</T><T size={14} color={C.muted}>{last ? `${dayLabel(noon(last.day))}${plan ? `, goal ${num(plan.profile.goalKg)}` : ''}` : ''}</T></View>
      {list.length > 1 && (
        <View accessible accessibilityRole="image" accessibilityLabel={`Weight from ${num(list[0].kg)} to ${num(last.kg)} kg`}>
          <Svg width={w} height={h}><Line x1={0} x2={w} y1={h - 1} y2={h - 1} stroke={C.line} /><Path d={list.map((q, i) => `${i ? 'L' : 'M'}${x(q.day).toFixed(1)} ${y(q.kg).toFixed(1)}`).join('')} stroke={C.muted} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />{list.map((q, i) => <Circle key={q.day} cx={x(q.day)} cy={y(q.kg)} r={i === list.length - 1 ? 5 : 3} fill={i === list.length - 1 ? C.food : C.muted} />)}</Svg>
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field value={kg} onChangeText={(t) => setKg(t.replace(',', '.').replace(/[^0-9.]/g, ''))} placeholder="Today's weight in kg" accessibilityLabel="Today's weight in kg" keyboardType="decimal-pad" maxLength={5} style={{ flex: 1, backgroundColor: C.raised }} />
        <Btn color={C.food} kind="light" title="Save" label="Save weight" disabled={!ok} onPress={async () => { await saveWeight(sql, { day: today, kg: Math.round(v * 10) / 10 }); feel.done(); setKg(''); await reload(); }} />
      </View>
    </Card>
  );
}
