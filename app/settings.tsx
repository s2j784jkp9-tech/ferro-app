import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { dayKey } from '../lib/core/calendar';
import { dayLabel, plural, slug, uid } from '../lib/core/util';
import { canRemind, needsKey } from '../lib/device';
import { clockTime } from '../lib/plan/shifts';
import { Chip } from '../lib/food/screen';
import { allowReminders } from '../lib/notify';
import { remindTime } from '../lib/plan/remind';
import { usualText } from '../lib/plan/session';
import { feel } from '../lib/feel';
import type { Reminders, Settings as S, Supplement } from '../lib/plan/types';
import type { Health } from '../lib/health';
import { TimeRow } from '../lib/pick';
import { useStore } from '../lib/store';
import { C } from '../lib/theme';
import { Btn, Card, Field, IconButton, Row, Screen, Stepper, T } from '../lib/ui';

const REMIND: { k: keyof Reminders; label: string; sub: string }[] = [
  { k: 'supplements', label: 'Supplements', sub: 'If not ticked by the times above' },
  { k: 'session', label: 'Gym and cardio', sub: 'If a planned session is not done' },
  { k: 'meals', label: 'Log your food', sub: 'If nothing is logged that day' },
  { k: 'weighIn', label: 'Weigh in and weekly check', sub: 'Sunday morning' },
];

export default function Settings() {
  const router = useRouter();
  const x = useStore(), { settings: s, saveDoc } = x;
  const [name, setName] = useState('');
  const [when, setWhen] = useState<Supplement['when']>('breakfast');
  const [note, setNote] = useState('');
  const set = (p: Partial<S>) => saveDoc('settings', { ...s, ...p });
  const off = x.routines.filter((r) => s.off.includes(r.id));
  const week = (k: keyof S['week'], label: string, min: number, max: number, sub?: string) => <Stepper label={label} sub={sub} value={s.week[k]} min={min} max={max} onChange={(n) => set({ week: { ...s.week, [k]: n } })} />;
  return (
    <Screen title="Settings" onBack={() => router.back()}>
      <T f="medium" size={16}>Sessions in a usual week</T>
      <Card style={{ paddingVertical: 4, paddingRight: 8 }}>{week('gym', 'Gym', 3, 6, 'Never planned below 3')}{week('swim', 'Swims', 0, 4)}{week('run', 'Runs', 0, 4)}{week('walk', 'Walks', 0, 6)}</Card>
      <T size={14} color={C.muted}>This changes new plans. For a week you have already approved, choose Plan it again.</T>

      {(s.usual.length > 0 || off.length > 0) && <>
        <T f="medium" style={{ marginTop: 8 }}>Every week</T>
        <Card style={{ paddingVertical: 4, paddingRight: 8 }}>
          {[...s.usual].sort((a, b) => a.weekday - b.weekday || (a.at ?? 0) - (b.at ?? 0)).map((u) => (
            <View key={u.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52 }}><View style={{ flex: 1 }}><T f="medium" size={16}>{x.routines.find((r) => r.id === u.routineId)?.name ?? u.name}</T><T size={14} color={C.muted}>{usualText(u)}</T></View><IconButton name="close" size={20} color={C.muted} label={`Stop keeping ${u.name} every week`} onPress={() => set({ usual: s.usual.filter((q) => q.id !== u.id) })} /></View>
          ))}
          {off.map((r) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52 }}><View style={{ flex: 1 }}><T f="medium" size={16}>{r.name}</T><T size={14} color={C.muted}>Left out of new weeks</T></View><IconButton name="plus" size={20} color={C.muted} label={`Plan ${r.name} again`} onPress={() => set({ off: s.off.filter((q) => q !== r.id) })} /></View>
          ))}
        </Card>
        <T size={14} color={C.muted}>Sessions you chose to keep every week, and routines you left out.</T>
      </>}

      <T f="medium" style={{ marginTop: 8 }}>When you like to train</T>
      <Card style={{ paddingVertical: 4, paddingRight: 8 }}>
        <TimeRow label="Gym" value={s.times.gym} min={s.times.early + 90} max={s.times.late - 90} onChange={(n) => set({ times: { ...s.times, gym: n } })} />
        <TimeRow label="Early cardio" value={s.times.early} min={270} max={Math.min(600, s.times.gym - 90)} onChange={(n) => set({ times: { ...s.times, early: n } })} />
        <TimeRow label="Late cardio" value={s.times.late} min={Math.max(900, s.times.gym + 90)} max={1200} onChange={(n) => set({ times: { ...s.times, late: n } })} />
      </Card>
      <T size={14} color={C.muted}>Free days show no times unless you choose one, only this order. Work days use these times when they fit around your shift.</T>

      <T f="medium" style={{ marginTop: 8 }}>Sleep</T>
      <Card style={{ paddingVertical: 4, paddingRight: 8 }}><Stepper label="Hours to aim for" value={s.sleepGoal} show={`${Math.floor(s.sleepGoal / 60)}:${String(s.sleepGoal % 60).padStart(2, '0')}`} min={360} max={600} step={15} onChange={(n) => set({ sleepGoal: n })} /></Card>

      <T f="medium" style={{ marginTop: 8 }}>Supplements</T>
      <Card style={{ paddingVertical: 4, paddingRight: 8 }}>
        {s.supplements.map((p) => {
          const t = remindTime(p), choose = (remind: number | 'bed') => set({ supplements: s.supplements.map((q) => (q.id === p.id ? { ...q, remind } : q)) });
          return (
            <View key={p.id} style={{ paddingVertical: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52 }}><View style={{ flex: 1 }}><T f="medium" size={16}>{p.name}</T><T size={14} color={C.muted}>{p.when === 'bed' ? 'Before bed' : 'With breakfast'}</T></View><IconButton name="close" size={20} color={C.muted} label={`Remove ${p.name}`} onPress={() => set({ supplements: s.supplements.filter((q) => q.id !== p.id) })} /></View>
              {s.reminders.supplements && <>
                <View style={{ flexDirection: 'row', gap: 8, paddingRight: 12 }}><Chip color={C.recovery} label="Remind at a time" on={t !== 'bed'} onPress={() => { if (t === 'bed') choose(p.when === 'bed' ? 1260 : 720); }} /><Chip color={C.recovery} label="30 min before bed" on={t === 'bed'} onPress={() => choose('bed')} /></View>
                {t !== 'bed' && <TimeRow label="If not ticked by" value={t} min={300} max={1439} onChange={choose} />}
              </>}
            </View>
          );
        })}
        <View style={{ gap: 8, paddingVertical: 12, paddingRight: 12 }}>
          <Field value={name} onChangeText={setName} placeholder="Add another" accessibilityLabel="Supplement name" maxLength={40} style={{ backgroundColor: C.raised }} />
          {!!name.trim() && <><View style={{ flexDirection: 'row', gap: 8 }}><Chip color={C.recovery} label="With breakfast" on={when === 'breakfast'} onPress={() => setWhen('breakfast')} /><Chip color={C.recovery} label="Before bed" on={when === 'bed'} onPress={() => setWhen('bed')} /></View>
            <Btn title="Add" label="Add supplement" color={C.recovery} onPress={() => { set({ supplements: [...s.supplements, { id: `${slug(name) || 's'}-${uid()}`, name: name.trim(), when }] }); setName(''); }} /></>}
        </View>
      </Card>

      <T f="medium" style={{ marginTop: 8 }}>Reminders</T>
      <Card style={{ paddingVertical: 4 }}>
        {REMIND.map((r) => (
          <Row key={r.k} accessibilityRole="switch" accessibilityLabel={r.label} accessibilityState={{ checked: s.reminders[r.k] }} onPress={() => { feel.step(); set({ reminders: { ...s.reminders, [r.k]: !s.reminders[r.k] } }); }} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56 }}>
            <View style={{ flex: 1 }}><T f="medium" size={16}>{r.label}</T><T size={14} color={C.muted}>{r.sub}</T></View>
            <View style={{ width: 50, height: 30, borderRadius: 15, padding: 4, backgroundColor: s.reminders[r.k] ? C.recovery : C.button, alignItems: s.reminders[r.k] ? 'flex-end' : 'flex-start' }}><View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: C.text }} /></View>
          </Row>
        ))}
      </Card>
      {(s.reminders.session || s.reminders.meals) && <Card style={{ paddingVertical: 4, paddingRight: 8 }}>
        {s.reminders.session && <TimeRow label="Gym and cardio" sub="Later if the session is planned for later" value={s.remindAt.session} min={600} max={1439} onChange={(n) => set({ remindAt: { ...s.remindAt, session: n } })} />}
        {s.reminders.meals && <TimeRow label="Food" value={s.remindAt.food} min={960} max={1439} onChange={(n) => set({ remindAt: { ...s.remindAt, food: n } })} />}
      </Card>}
      <T size={14} color={C.muted}>These come once, and only if the thing is not done. Swims, runs and walks from your watch count once you have opened Ferro.</T>
      {canRemind ? <Btn kind="quiet" title="Allow notifications" onPress={async () => setNote((await allowReminders(x)) ? 'Reminders are on.' : 'Turn on notifications for this app in the iPhone Settings app.')} /> : <T size={14} color={C.muted}>Reminders arrive in the phone app. This page keeps your choices.</T>}
      {!!note && <T f="medium">{note}</T>}

      {needsKey && <><T f="medium" style={{ marginTop: 8 }}>Photo estimates</T><Estimates ai={x.ai} /></>}

      <T f="medium" style={{ marginTop: 8 }}>Apple Health</T>
      <AppleHealth health={x.health} />

      <T f="medium" style={{ marginTop: 8 }}>Food numbers</T>
      <T size={14} color={C.muted}>From AUSNUT 2023, © Food Standards Australia New Zealand, used under the Creative Commons Attribution licence (creativecommons.org/licenses/by/4.0). Ferro uses a shortened copy: calories are converted from kilojoules, and some serve names are tidied. Food Standards Australia New Zealand does not endorse Ferro.</T>
      <T size={14} color={C.muted}>The values are averages for foods sold in Australia. Real foods vary with brand, season and cooking, and the values may not suit other countries. Barcodes come from Open Food Facts, and anything marked Estimate comes from Claude.</T>

      <Btn kind="quiet" title="Import and backup" onPress={() => router.push('/data')} />
    </Screen>
  );
}

function AppleHealth({ health: h }: { health: Health }) {
  const [bad, setBad] = useState(false);
  const { data: d, progress: p } = h;
  if (!h.status) return null;
  if (h.status === 'saved') return <T size={14} color={C.muted}>Swims, runs, walks, sleep and heart readings are a saved copy here. The installed app reads them from Apple Health.</T>;
  const read = new Date(h.readAt), today = dayKey(h.readAt) === dayKey(Date.now());
  const when = today ? `at ${clockTime(read.getHours() * 60 + read.getMinutes())}` : dayLabel(h.readAt).replace(/^Yesterday$/, 'yesterday').replace(/^(?!yesterday)/, 'on ');
  return (
    <Card style={{ gap: 12 }}>
      {p ? <><T f="medium" size={16}>{p.total > 5 ? `Reading ${p.done} of ${p.total} workouts` : 'Checking Apple Health'}</T>{p.total > 20 && <T color={C.muted}>This takes longer the first time. You can keep using the app.</T>}</>
        : h.status === 'ask' ? <><T f="medium" size={16}>Not connected</T><T color={C.muted}>Until you connect it, swims, runs, walks, sleep and heart readings are a saved copy. On the next screen, choose Turn On All.</T></>
        : h.status === 'empty' ? <><T f="medium" size={16}>Nothing came through</T><T color={C.muted}>On your iPhone, open Settings, Privacy & Security, Health, then Ferro, and turn everything on. The saved copy shows until then.</T></>
        : <><T f="medium" size={16}>Connected</T><T color={C.muted}>{plural(d.sessions.length, 'swim, run or walk', 'swims, runs and walks')} from the last two years, {plural(d.body.nights.length, 'night')} of sleep and {plural(d.body.days.length, 'day')} of heart readings.{h.readAt ? ` Last checked ${when}.` : ''}</T>
          {(!d.sessions.length || !d.body.nights.length || !d.body.days.length) && <T color={C.muted}>If something is missing, open Settings on your iPhone, Privacy & Security, Health, then Ferro, and turn everything on.</T>}</>}
      {bad && <T f="medium">Apple Health did not open. Try again.</T>}
      {h.status === 'ask' ? !p && <Btn kind="light" title="Connect Apple Health" onPress={() => { setBad(false); h.connect().catch((e) => { console.warn('Could not connect Apple Health', e); setBad(true); }); }} />
        : <><Btn kind="quiet" title="Check again" disabled={!!p} onPress={() => h.refresh()} />{h.status === 'on' && <Btn kind="plain" color={C.muted} title="Read everything again" disabled={!!p} onPress={() => h.refresh(true)} />}</>}
    </Card>
  );
}

function Estimates({ ai }: { ai: ReturnType<typeof useStore>['ai'] }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState('');
  const run = async (f: () => Promise<void>) => { setBusy(true); setBad(''); try { await f(); setKey(''); feel.done(); } catch (e) { setBad(e instanceof Error ? e.message : 'That did not work. Try again.'); } setBusy(false); };
  return (
    <Card style={{ gap: 12 }}>
      {ai.on ? <><T f="medium" size={16}>Connected</T><T color={C.muted}>The photo and description of a meal, and the foods found in it, go to Anthropic when you tap Estimate. Nothing else does. You can see what you have spent at platform.claude.com.</T></>
        : <><T f="medium" size={16}>Not connected</T><T color={C.muted}>Create a key at platform.claude.com, then paste it here. It is kept in your iPhone's Keychain and is never part of a backup.</T>
          <Field value={key} onChangeText={setKey} placeholder="sk-ant-…" accessibilityLabel="Anthropic key" secureTextEntry autoCapitalize="none" autoCorrect={false} editable={!busy} style={{ backgroundColor: C.raised }} /></>}
      {!!bad && <T f="medium" color={C.bad}>{bad}</T>}
      {ai.on ? <Btn kind="quiet" title="Remove the key" disabled={busy} onPress={() => run(ai.disconnect)} /> : <Btn kind="light" title={busy ? 'Checking the key' : 'Connect'} label="Connect estimates" disabled={busy || !key.trim()} onPress={() => run(() => ai.connect(key))} />}
    </Card>
  );
}
