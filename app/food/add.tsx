import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { dayKey } from '../../lib/core/calendar';
import { num, uid } from '../../lib/core/util';
import { addFood, deleteMeal, saveMeal } from '../../lib/db';
import { canSpeak, estimate, listen } from '../../lib/device';
import { MAX_TEXT } from '../../lib/food/estimate';
import { amountOf, dbFood, farApart, inDb, type DbFood } from '../../lib/food/ausnut';
import { isOld, keepOld, searchFoods, searchNames, type Choice } from '../../lib/food/foods';
import { applyAnswers, dayTotals, NONE, resize, sum } from '../../lib/food/math';
import { Chip } from '../../lib/food/screen';
import { Matches, MealUpdate, needsUpdate, Serves, sourceOf, UPDATE_TEXT } from '../../lib/food/swap';
import { MEALS, type Estimate, type Found, type Item, type Meal, type Photo, type SavedMeal } from '../../lib/food/types';
import { feel } from '../../lib/feel';
import { useStore } from '../../lib/store';
import { toast } from '../../lib/toast';
import { C } from '../../lib/theme';
import { Btn, Card, Field, Icon, IconButton, Screen, Segments, Sheet, T, Press, Row } from '../../lib/ui';

type Mode = 'photo' | 'describe' | 'search';
const n0 = (x: number) => Math.round(x).toLocaleString('en-AU');

export default function AddFood() {
  const p = useLocalSearchParams<{ mode?: string; day?: string; meal?: string; speak?: string }>();
  const router = useRouter();
  const sql = useSQLiteContext();
  const { reload } = useStore();
  const day = p.day ?? dayKey(Date.now());
  const [mode, setMode] = useState<Mode>((p.mode as Mode) ?? 'search');
  const [meal, setMeal] = useState<Meal>((p.meal as Meal) ?? 'Lunch');
  const [found, setFound] = useState<{ e: Estimate; photo: Photo | null } | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const save = async (items: Item[]) => {
    try {
      const at = Date.now();
      await addFood(sql, items.map((x, i) => ({ ...x, id: uid(), day, meal, at: at + i })));
      await reload();
      feel.done();
      router.dismissTo('/');
    } catch (e) { console.warn(e); setError('That was not saved. Check your connection and try again.'); }
  };
  if (found) return <Check e={found.e} photo={found.photo} meal={meal} onMeal={setMeal} day={day} error={error} onBack={() => { setError(''); setFound(null); }} onSave={save} />;
  return (
    <Screen title={`Add to ${meal.toLowerCase()}`} onBack={() => router.back()}>
      <Segments<Mode> value={mode} onChange={setMode} items={[{ key: 'photo', label: 'Photo', color: C.food }, { key: 'describe', label: 'Describe', color: C.food }, { key: 'search', label: 'Search', color: C.food }]} />
      {!!error && <T f="medium" color={C.bad}>{error}</T>}
      {mode === 'search' ? <Search onSave={save} /> : <Ask key={mode} speak={mode === 'describe' && !!p.speak} photoMode={mode === 'photo'} photo={photo} setPhoto={setPhoto} text={text} setText={setText} onFound={(e, photo) => { setError(''); setFound({ e, photo }); }} />}
    </Screen>
  );
}

function Ask({ speak, photoMode, photo, setPhoto, text, setText, onFound }: { /** Starts listening straight away. */ speak: boolean; photoMode: boolean; photo: Photo | null; setPhoto: (p: Photo | null) => void; text: string; setText: (t: string) => void; onFound: (e: Estimate, photo: Photo | null) => void }) {
  const { ai } = useStore(), router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const stop = useRef<AbortController | null>(null);
  // Leaving this screen stops the estimate.
  useEffect(() => () => stop.current?.abort(), []);
  const take = async (camera: boolean) => {
    setError('');
    try {
      const o = { mediaTypes: ['images' as const], quality: 0.8 };
      if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) return setError('Allow camera access in Settings to take a photo.');
      const r = camera ? await ImagePicker.launchCameraAsync(o) : await ImagePicker.launchImageLibraryAsync(o);
      if (!r.canceled) setPhoto(r.assets[0] as Photo);
    } catch { setError('The photo could not be opened. Try another one.'); }
  };
  const run = async () => {
    const ctl = new AbortController();
    stop.current = ctl; setBusy(true); setError('');
    try { const e = await estimate(text.trim(), photoMode ? photo : null, ctl.signal); if (!ctl.signal.aborted) onFound(e, photoMode ? photo : null); }
    catch (e) { if (!ctl.signal.aborted) setError(e instanceof Error ? e.message : 'That did not work. Try again.'); }
    if (stop.current === ctl) setBusy(false);
  };
  // Speech adds to whatever is already in the box, and stays there for you to fix.
  const mic = useRef<Awaited<ReturnType<typeof listen>> | null>(null), gone = useRef(false);
  const [hearing, setHearing] = useState<'off' | 'starting' | 'on' | 'stopping'>('off');
  const talk = async () => {
    if (hearing === 'on') { setHearing('stopping'); mic.current?.stop(); return; }
    if (hearing !== 'off') return;
    if (!canSpeak) return setError('Speaking works in the installed app. Here, type it or use the keyboard microphone.');
    const before = text.trim();
    setError(''); setHearing('starting');
    try {
      const m = await listen({
        text: (said) => setText([before, said].filter(Boolean).join(' ').slice(0, MAX_TEXT)),
        end: (bad) => { mic.current = null; if (gone.current) return; setHearing('off'); if (bad) setError(bad); },
      });
      if (gone.current) return m.cancel();
      mic.current = m; setHearing((h) => (h === 'starting' ? 'on' : h)); feel.tick();
    } catch (e) { if (!gone.current) { setHearing('off'); setError(e instanceof Error ? e.message : 'The microphone did not start. Try again.'); } }
  };
  useEffect(() => { gone.current = false; if (speak) talk(); return () => { gone.current = true; mic.current?.cancel(); }; }, []);
  const live = hearing !== 'off';
  const ready = !live && (photoMode ? !!photo : text.trim().length > 2);
  return (
    <>
      {photoMode && (photo ? (
        <View><Image source={{ uri: photo.uri }} accessibilityLabel="Your meal" style={{ width: '100%', height: 240, borderRadius: 16, backgroundColor: C.card }} resizeMode="cover" />
          {!busy && <Btn kind="quiet" title="Use a different photo" style={{ marginTop: 8 }} onPress={() => setPhoto(null)} />}</View>
      ) : (
        <View style={{ gap: 8 }}><Btn color={C.food} title="Take a photo" onPress={() => take(true)} /><Btn kind="quiet" title="Choose a photo" onPress={() => take(false)} /></View>
      ))}
      <Field value={text} onChangeText={setText} multiline maxLength={MAX_TEXT} editable={!busy && !live} placeholder={photoMode ? 'Add a description if it helps, such as “chicken curry, small bowl”' : 'What did you eat? For example, “two eggs on sourdough with butter”'} accessibilityLabel="Description of the meal" style={{ minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }} />
      {!busy && (
        <Press accessibilityRole="button" accessibilityLabel={live ? 'Stop listening' : 'Speak'} disabled={hearing === 'stopping'} onPress={talk} style={{ minHeight: 56, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: live ? C.food : C.raised }}>
          <Icon name={live ? 'stop' : 'mic'} color={live ? C.dark : C.text} /><T f="bold" size={16} color={live ? C.dark : C.text}>{hearing === 'on' ? 'Listening. Tap when you are done' : hearing === 'off' ? (text.trim() ? 'Speak to add more' : 'Speak') : 'One moment'}</T>
        </Press>
      )}
      {!!error && <T f="medium" color={C.bad}>{error}</T>}
      {!ai.on && <Card style={{ gap: 12 }}><T color={C.muted}>Estimates need an Anthropic key. You add it once in Settings.</T><Btn kind="light" title="Set up estimates" onPress={() => router.push('/settings')} /></Card>}
      {busy ? (
        <Card style={{ gap: 12 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><ActivityIndicator color={C.food} /><T f="medium">Working out your meal…</T></View><T color={C.muted}>This can take up to a minute.</T><Btn kind="quiet" title="Stop" onPress={() => { stop.current?.abort(); setBusy(false); }} /></Card>
      ) : <Btn color={C.food} title="Estimate" disabled={!ready || !ai.on} onPress={run} />}
    </>
  );
}

function Check({ e, photo, meal, onMeal, day, error, onBack, onSave }: { e: Estimate; photo: Photo | null; meal: Meal; onMeal: (m: Meal) => void; day: string; error: string; onBack: () => void; onSave: (i: Item[]) => Promise<void> }) {
  const { plan, food } = useStore();
  const [items, setItems] = useState(e.items);
  const [answers, setAnswers] = useState<(number | null)[]>(e.questions.map(() => null));
  const [editing, setEditing] = useState<number | null>(null);
  const [grams, setGrams] = useState('');
  const [matching, setMatching] = useState(false);
  const [busy, setBusy] = useState(false);
  const all = applyAnswers({ items, questions: e.questions }, answers), t = sum(all);
  const left = plan ? plan.kcal - (dayTotals(food).get(day) ?? NONE).kcal - t.kcal : null;
  const open = editing == null ? null : items[editing];
  const change = (f: (x: Found) => Found) => { setItems((l) => l.map((x, k) => (k === editing ? f(x) : x))); setMatching(false); };
  const odd = (x: Found) => { const f = dbFood(x.ref); return !!f && !!x.guess && farApart(x.guess, f); };
  return (
    <>
      <Screen title={meal} onBack={onBack} right={<View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, paddingRight: 4 }}><T f="display" size={32} color={C.food}>{n0(t.kcal)}</T><T f="medium" color={C.food}>kcal</T></View>}
        footer={<Footer>{left != null && <T size={14} color={C.muted} style={{ textAlign: 'center' }}>{left >= 0 ? `${n0(left)} kcal left ${day === dayKey(Date.now()) ? 'today' : 'that day'} after this` : `${n0(-left)} kcal over your target after this`}</T>}{!!error && <T f="medium" color={C.bad}>{error}</T>}<Btn color={C.food} title={`Save ${meal.toLowerCase()}`} disabled={busy || !all.length} onPress={async () => { setBusy(true); await onSave(all); setBusy(false); }} style={{ minHeight: 56, borderRadius: 16 }} /></Footer>}>
        {photo && <Image source={{ uri: photo.uri }} accessibilityLabel="Your meal" style={{ width: '100%', height: 180, borderRadius: 16, backgroundColor: C.card }} resizeMode="cover" />}
        {e.questions.map((q, i) => (
          <View key={i} style={{ backgroundColor: C.food, borderRadius: 16, padding: 16, gap: 12 }}>
            <T f="display" size={20} color={C.dark}>{q.text}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{q.options.map((o, j) => {
              const on = answers[i] === j;
              return <Press key={j} accessibilityRole="button" accessibilityLabel={o.label} accessibilityState={{ selected: on }} onPress={() => { feel.step(); setAnswers((a) => a.map((x, k) => (k === i ? (on ? null : j) : x))); }} style={{ flexGrow: 1, flexBasis: '45%', minHeight: 48, paddingHorizontal: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.dark : '#ffe9ad' }}><T f="medium" color={on ? C.text : C.dark} style={{ textAlign: 'center' }}>{o.label}</T></Press>;
            })}</View>
          </View>
        ))}
        <Card style={{ paddingVertical: 2, paddingRight: 8 }}>
          {all.map((x, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: C.line }}>
              <View style={{ flex: 1 }}><T f="medium">{x.name}</T>{!!x.grams && <T size={14} color={C.muted}>About {num(x.grams)} g, {n0(x.carbs)} g carbs</T>}
                <T size={14} color={C.muted} numberOfLines={2}>{sourceOf(x)}</T>
                {odd(x) && <T size={14} f="medium" color={C.food}>Check this match. Claude expected about {n0((x.guess!.kcal / x.guess!.grams!) * x.grams!)} kcal.</T>}</View>
              <T f="medium">{n0(x.kcal)}</T>
              {i < items.length ? <IconButton name="pen" size={20} color={C.muted} label={`Edit ${x.name}`} onPress={() => { setEditing(i); setMatching(false); setGrams(items[i].grams ? num(items[i].grams!) : ''); }} /> : <View style={{ width: 44 }} />}
            </View>
          ))}
        </Card>
        <View style={{ flexDirection: 'row' }}>{([['protein', t.protein], ['carbs', t.carbs], ['fat', t.fat]] as const).map(([k, v]) => <View key={k} style={{ flex: 1, alignItems: 'center' }}><T f="medium" size={20}>{n0(v)} g</T><T size={14} color={C.muted}>{k}</T></View>)}</View>
        <T size={14} color={C.muted}>Check the foods and amounts, because {photo ? 'a photo cannot show everything' : 'a description can miss things'}. Numbers come from AUSNUT, except where it says Estimate.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{MEALS.map((m) => <Chip key={m} label={m} on={m === meal} onPress={() => onMeal(m)} />)}</View>
      </Screen>
      <Sheet open={!!open} onClose={() => setEditing(null)} title={open?.name ?? ''} text={open ? sourceOf(open) : ''}>
        {open && !!open.grams && matching && <>
          <Matches item={open} onPick={(f) => change((x) => ({ ...amountOf(f, x.grams!, x.name), guess: x.guess }))} />
          {inDb(open.ref) && open.guess && <Btn kind="quiet" style={{ backgroundColor: C.button }} title="Use Claude's estimate" onPress={() => change((x) => ({ ...resize(x.guess!, x.grams!), guess: x.guess }))} />}
          <Btn kind="plain" color={C.muted} title="Back" onPress={() => setMatching(false)} /></>}
        {open && !!open.grams && !matching && <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><T f="medium" size={16} style={{ flex: 1 }}>Amount in grams</T><Field value={grams} onChangeText={(x) => setGrams(x.replace(/[^0-9.]/g, ''))} accessibilityLabel="Amount in grams" keyboardType="decimal-pad" selectTextOnFocus maxLength={5} style={{ width: 90, textAlign: 'center', backgroundColor: C.card }} /></View>
          <Btn color={C.food} title="Update" disabled={!(Number(grams) > 0)} onPress={() => { setItems((l) => l.map((x, k) => (k === editing ? resize(x, Number(grams)) : x))); setEditing(null); }} />
          <Btn kind="quiet" style={{ backgroundColor: C.button }} title={inDb(open.ref) ? 'Not the right food?' : 'Find it in AUSNUT'} onPress={() => setMatching(true)} /></>}
        {!matching && <Btn kind="danger" title="Remove" onPress={() => { setItems((l) => l.filter((_, k) => k !== editing)); setEditing(null); }} />}
      </Sheet>
    </>
  );
}

const Footer = ({ children }: { children: React.ReactNode }) => <View style={{ backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24, gap: 8 }}>{children}</View>;

/** One of your own foods, or one from the database with a serve to start from. */
type Pick = { item: Item; food: DbFood | null; serve?: string };
const fromDb = (c: Choice): Pick => ({ item: amountOf(c.food, c.grams, c.name), food: c.food, serve: c.serve });
function Search({ onSave }: { onSave: (i: Item[]) => Promise<void> }) {
  const sql = useSQLiteContext();
  const { food, meals, reload, ai } = useStore();
  const [q, setQ] = useState('');
  const [pick, setPick] = useState<Pick | null>(null);
  const [saved, setSaved] = useState<SavedMeal | null>(null);
  const [grams, setGrams] = useState('');
  const [updating, setUpdating] = useState(false);
  // Your own foods first, most often eaten at the top.
  const mine = useMemo(() => {
    const m = new Map<string, { x: Item; n: number }>();
    for (const { name, grams: g, kcal, protein, carbs, fat, ref } of food) if (g) m.set(name, { x: { name, grams: g, kcal, protein, carbs, fat, ref }, n: (m.get(name)?.n ?? 0) + 1 });
    return [...m.values()].sort((a, b) => b.n - a.n).map((v) => v.x);
  }, [food]);
  const own = searchNames(mine, q).slice(0, q ? 8 : 12), names = new Set(own.map((x) => x.name));
  const rest = useMemo(() => searchFoods(q), [q]).filter((x) => !names.has(x.name));
  const ml = searchNames(meals, q);
  const choose = (x: Pick) => { setPick(x); setGrams(num(x.item.grams!)); };
  const now = pick && Number(grams) > 0 ? resize(pick.item, Number(grams)) : null;
  const old = !!pick && isOld(pick.item);
  const line = (p: Pick, sub: string, x = p.item) => (
    <Row key={x.name} accessibilityRole="button" accessibilityLabel={x.name} onPress={() => choose(p)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.line }}>
      <View style={{ flex: 1 }}><T f="medium" size={16} numberOfLines={3}>{x.name}</T><T size={14} color={C.muted}>{sub}</T></View><T>{n0(x.kcal)}</T>
    </Row>
  );
  return (
    <>
      <Field value={q} onChangeText={setQ} placeholder="Search foods and saved meals" accessibilityLabel="Search foods" autoCorrect={false} clearButtonMode="while-editing" />
      {ml.length > 0 && <View><T f="medium" size={16}>Saved meals</T>{ml.map((m) => (
        <Row key={m.id} accessibilityRole="button" accessibilityLabel={m.name} onPress={() => setSaved(m)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <View style={{ flex: 1 }}><T f="medium" size={16}>{m.name}</T><T size={14} color={C.muted} numberOfLines={1}>{m.items.map((i) => i.name).join(', ')}</T></View><T>{n0(sum(m.items).kcal)}</T>
        </Row>))}</View>}
      {own.length > 0 && <View><T f="medium" size={16}>Your foods</T>{own.map((x) => line({ item: x, food: dbFood(x.ref) }, `${num(x.grams!)} g, ${n0(x.protein)} g protein, ${n0(x.carbs)} g carbs`))}</View>}
      {rest.length > 0 && <View><T f="medium" size={16}>{q.trim() ? 'All foods' : 'Common foods'}</T>{rest.map(fromDb).map((x) => line(x, `${x.serve}, ${n0(x.item.protein)} g protein, ${n0(x.item.carbs)} g carbs`))}</View>}
      {!own.length && !rest.length && !ml.length && <T color={C.muted}>Nothing matches “{q.trim()}”. {ai.on ? 'Try Describe instead, which can estimate any food.' : 'Try a simpler word.'}</T>}
      <Sheet open={!!pick} onClose={() => setPick(null)} title={pick?.item.name ?? ''} text={now ? `${n0(now.kcal)} kcal, ${num(now.protein)} g protein, ${num(now.carbs)} g carbs, ${num(now.fat)} g fat` : 'Enter an amount.'}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><View style={{ flex: 1 }}><T f="medium" size={16}>Amount in grams</T>{!!pick?.serve && <T size={14} color={C.muted}>{pick.serve} is about {num(pick.item.grams!)} g</T>}</View><Field value={grams} onChangeText={(x) => setGrams(x.replace(/[^0-9.]/g, ''))} accessibilityLabel="Amount in grams" keyboardType="decimal-pad" selectTextOnFocus maxLength={5} style={{ width: 90, textAlign: 'center', backgroundColor: C.card }} /></View>
        {pick?.food && <Serves list={pick.food.serves} grams={Number(grams)} onPick={(g) => setGrams(num(g))} />}
        {pick && inDb(pick.item.ref) && pick.food && pick.food.name !== pick.item.name && <T size={14} color={C.muted}>AUSNUT: {pick.food.name}</T>}
        {old && now && <><T f="medium" style={{ marginTop: 8 }}>These are the old numbers. Is it one of these?</T><Matches key={pick.item.name} item={now} onPick={(f) => setPick({ item: amountOf(f, Number(grams), pick.item.name), food: f })} /></>}
        <Btn kind={old ? 'quiet' : 'primary'} style={old && { backgroundColor: C.button }} color={C.food} title={old ? 'Add with the old numbers' : 'Add'} label="Add this food" disabled={!now} onPress={() => { const x = keepOld(now!); setPick(null); onSave([x]); }} />
      </Sheet>
      <Sheet open={!!saved} onClose={() => { setSaved(null); setUpdating(false); }} title={saved?.name ?? ''} text={updating ? UPDATE_TEXT : saved ? `${saved.items.map((i) => i.name).join(', ')}. ${n0(sum(saved.items).kcal)} kcal, ${n0(sum(saved.items).protein)} g protein.` : ''}>
        {updating && saved ? <MealUpdate key={saved.id} meal={saved} onDone={async (m) => { setSaved(null); setUpdating(false); await saveMeal(sql, m); onSave(m.items); }} />
          : <Btn color={C.food} title="Add this meal" onPress={() => { const m = saved!; if (needsUpdate(m)) return setUpdating(true); setSaved(null); onSave(m.items); }} />}
        {!updating && <Btn kind="danger" title="Delete saved meal" onPress={async () => { const m = saved!; setSaved(null); await deleteMeal(sql, m.id); await reload(); toast(`${m.name} deleted`, async () => { await saveMeal(sql, m); await reload(); }); }} />}
      </Sheet>
    </>
  );
}
