import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { dayKey } from '../lib/core/calendar';
import { newDraft } from '../lib/core/draft';
import { uid } from '../lib/core/util';
import { canReadCalendar, readCalendar } from '../lib/device';
import { addDays } from '../lib/food/math';
import { Chip, noon } from '../lib/food/screen';
import { dayName } from '../lib/home';
import { advise, tooMuch, type Advice } from '../lib/plan/advice';
import { buildWeek, gymAdvice, mondayOf, track, weekDays } from '../lib/plan/build';
import { SessionSheet, type Asked } from '../lib/plan/session';
import { ShareWeek } from '../lib/plan/share';
import { anyTime, clashes, clockTime, hours, kindOf, readShifts, SHIFT_NAMES } from '../lib/plan/shifts';
import { dayOf, weekKey } from '../lib/plan/state';
import { dates } from '../lib/plan/summary';
import type { PlanItem, Shift, ShiftKind, WeekPlan } from '../lib/plan/types';
import { feel } from '../lib/feel';
import { TimeRow } from '../lib/pick';
import { useStore } from '../lib/store';
import { toast } from '../lib/toast';
import { C } from '../lib/theme';
import { Btn, IconButton, Lane, Offer, Screen, Sheet, T, Press, Row, useKept } from '../lib/ui';

export default function Plan() {
  const router = useRouter();
  const { docs, log, shifts, settings, routines, sessions, workouts, draft, setDraft, saveDoc, find } = useStore();
  const p = useLocalSearchParams<{ week?: string }>();
  const now = new Date(), today = dayKey(now.getTime()), nowMin = now.getHours() * 60 + now.getMinutes(), thisWeek = mondayOf(today);
  const [monday, setMonday] = useState(p.week ?? thisWeek);
  const days = weekDays(monday), saved = (docs[weekKey(monday)] as WeekPlan | undefined) ?? null;
  const advice = gymAdvice(days, shifts, settings.week.gym);
  const [answer, setAnswer] = useState<Record<string, number>>({});
  const [again, setAgain] = useState<Record<string, boolean>>({});
  const [asked, setAsked] = useState<Asked | null>(null);
  const [shiftDay, setShiftDay] = useState<string | null>(null);
  const shiftShown = useKept(shiftDay);
  const [note, setNote] = useState('');
  const [sharing, setSharing] = useState(false);

  const drafting = !saved || !!again[monday];
  const gym = answer[monday] ?? settings.week.gym;
  // Planning again replaces everything except sessions you ticked off by hand, and ones still to come that you placed yourself.
  // Logged ones show up from the log.
  const ticked = saved?.items.filter((i) => i.done) ?? [], held = saved ? track(saved.items, log, days, today, saved.approvedAt).rows.filter((r) => r.status === 'next' && r.item.mine).map((r) => r.item) : [], kept = [...ticked, ...held];
  const fresh = useMemo(() => {
    const byHand = ticked.map((i) => ({ id: i.id, kind: i.kind, at: noon(i.day), sets: 0, title: i.name, metres: i.metres ?? undefined, day: i.day }));
    return drafting ? buildWeek({ routines, sessions, log: [...log, ...byHand], shifts, settings, today, nowMin, held }, monday, gym) : [];
  }, [drafting, saved, routines, sessions, log, shifts, settings, today, monday, gym]);
  const items = drafting ? [...kept, ...fresh] : saved!.items;
  const since = drafting ? Infinity : saved!.approvedAt;
  const { rows, extra } = track(items, log, days, today, since);
  const clash = drafting ? [] : items.filter((i) => !i.mine && !i.done && i.day >= today && clashes(i.day, i.at, shifts));

  const save = (list: PlanItem[]): WeekPlan => {
    const next = { items: list, gym: drafting ? gym : saved!.gym, approvedAt: drafting ? Date.now() : saved!.approvedAt, hushed: drafting ? [] : saved!.hushed } satisfies WeekPlan;
    saveDoc(weekKey(monday), next);
    setAgain((a) => ({ ...a, [monday]: false }));
    return next;
  };
  const use = () => { save([...kept, ...fresh.map((i) => ({ ...i, id: uid() }))]); feel.done(); toast(monday === thisWeek ? 'This week is set' : 'Your week is set'); };
  // The week as it was when a sheet opened, for Undo. A week you had not approved yet has nothing to go back to.
  const was = useRef<WeekPlan | null>(null), ask = (a: Asked) => { was.current = drafting ? null : saved; setAsked(a); };
  const back = (p: WeekPlan | null) => p ? () => saveDoc(weekKey(monday), p) : undefined;
  const hushed = saved?.hushed ?? [], week = { rows, extra, days, shifts, times: settings.times, today, nowMin };
  const tip = useMemo(() => (!drafting && !clash.length ? advise(week, hushed) ?? tooMuch(week, routines, workouts, find, hushed) : null), [drafting, saved, log, shifts, settings.times, monday, today, routines, workouts, find]);
  const take = (t: Advice) => { const before = saved; save(t.apply(items)); feel.done(); toast(t.note, back(before)); };
  const setShift = (list: string[], s: Shift | null) => {
    const next = Object.fromEntries(Object.entries(shifts).filter(([d]) => !list.includes(d) && d >= addDays(today, -60)));
    if (s) for (const d of list) next[d] = s;
    return saveDoc('shifts', next);
  };
  const readAll = async () => {
    setNote('');
    try {
      const found = readShifts(await readCalendar(new Date(noon(thisWeek) - 43200000), new Date(noon(addDays(thisWeek, 28)))));
      const n = Object.keys(found).length;
      const keep = Object.fromEntries(Object.entries(shifts).filter(([d]) => d < thisWeek && d >= addDays(today, -60)));
      if (n) await saveDoc('shifts', { ...keep, ...found });
      setNote(n ? `Found ${n} shift${n === 1 ? '' : 's'} in the next four weeks.` : 'No shifts were found. Name the calendar Shifts, or put the word shift in the event title.');
    } catch (e) { setNote(e instanceof Error ? e.message : 'The calendar could not be read.'); }
  };
  const start = (item: PlanItem) => { if (!draft) setDraft(newDraft(routines.find((q) => q.id === item.routineId) ?? null, workouts)); router.push('/workout'); };

  return (
    <>
      <Screen title={monday === thisWeek ? 'This week' : monday === addDays(thisWeek, 7) ? 'Next week' : 'Your week'} sub={dates(days[0], days[6])} onBack={() => router.back()}
        right={<View style={{ flexDirection: 'row' }}><IconButton name="back" label="Previous week" disabled={monday <= thisWeek} onPress={() => setMonday(addDays(monday, -7))} /><IconButton name="chevron" label="Next week" disabled={monday >= addDays(thisWeek, 21)} onPress={() => setMonday(addDays(monday, 7))} /></View>}
        footer={drafting ? <View style={{ backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 24 }}><Btn kind="light" title="Use this plan" style={{ minHeight: 56 }} onPress={use} /></View> : undefined}>
        {drafting && advice && answer[monday] === undefined && (
          <Offer title={`Drop to ${advice.gym} gym sessions?`} text={`${advice.reason} ${advice.gym === 3 ? 'This keeps chest, back and legs.' : 'The rest stays the same.'}`} yes={`Use ${advice.gym}`} onYes={() => setAnswer((a) => ({ ...a, [monday]: advice.gym }))} no={`Keep ${settings.week.gym}`} onNo={() => setAnswer((a) => ({ ...a, [monday]: settings.week.gym }))} />
        )}
        {clash.length > 0 && <Offer title="Your shifts have changed" text={`${clash.map((i) => i.name).slice(0, 3).join(', ')} no longer ${clash.length > 1 ? 'fit' : 'fits'}.`} yes="Plan it again" onYes={() => setAgain((a) => ({ ...a, [monday]: true }))} no="Leave it" onNo={() => save(items.map((i) => (clash.includes(i) ? { ...i, mine: true } : i)))} />}
        {tip && <Offer title={tip.title} text={tip.reason} yes={tip.yes} onYes={() => take(tip)} no="Leave it" onNo={() => saveDoc(weekKey(monday), { ...saved!, hushed: [...hushed, tip.id] })} />}
        <View style={{ gap: 8 }}>
          {days.map((d) => {
            const s = shifts[d], list = rows.filter((r) => dayOf(r) === d && r.status !== 'skipped').sort((a, b) => a.item.at - b.item.at), more = extra.filter((e) => e.day === d);
            return (
              <View key={d} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 40 }}><T f="medium" color={d === today ? C.text : C.muted}>{dayName(d).slice(0, 3)}</T><T size={14} color={d === today ? C.text : C.muted}>{Number(d.slice(-2))}</T></View>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.card, borderRadius: 12, paddingVertical: 8, paddingLeft: 16, paddingRight: 8, minHeight: 60, borderWidth: 1, borderColor: d === today ? C.muted : C.card }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    {more.map((e) => <Session key={e.id} name={e.title} at="Done" color={C[e.kind]} done onPress={() => router.push(e.kind === 'gym' ? `/history/${e.id}` : `/cardio/${e.id}`)} />)}
                    {list.map((r) => <Session key={r.item.id} name={r.item.name} at={r.status === 'done' ? 'Done' : r.status === 'missed' ? 'Missed' : anyTime(r.item, shifts) ? '' : clockTime(r.item.at)} color={C[r.item.kind]} done={r.status === 'done'} missed={r.status === 'missed'} onPress={() => ask({ mode: 'edit', item: r.item, done: r.status === 'done' })} />)}
                    {!more.length && !list.length && <T color={C.muted}>{d < today ? 'Nothing logged' : 'Rest'}</T>}
                  </View>
                  <Press accessibilityRole="button" accessibilityLabel={`Shift on ${dayName(d)}, ${s ? SHIFT_NAMES[s.kind] : 'free'}`} onPress={() => setShiftDay(d)} style={{ minWidth: 56, maxWidth: 118, minHeight: 48, borderRadius: 8, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 8 }}>
                    <T f="medium" size={14} color={s ? C.text : C.muted}>{s ? SHIFT_NAMES[s.kind].replace(' shift', '') : 'Free'}</T>{s && <T size={12} color={C.muted} style={{ textAlign: 'right' }}>{hours(s)}</T>}
                  </Press>
                </View>
              </View>
            );
          })}
        </View>
        <T size={14} color={C.muted}>Free days have no set times until you choose one. Tap Free to add work. Tap a session to change its day or time, or remove it.</T>
        {canReadCalendar && <Btn kind="quiet" title="Read shifts from my calendar" onPress={readAll} />}
        {!!note && <T f="medium">{note}</T>}
        <View style={{ flexDirection: 'row', gap: 8 }}><Btn kind="quiet" title="Add a session" style={{ flex: 1 }} onPress={() => ask({ mode: 'add' })} />{!drafting && <Btn kind="quiet" title="Plan it again" style={{ flex: 1 }} onPress={() => setAgain((a) => ({ ...a, [monday]: true }))} />}</View>
        {monday === thisWeek && <Btn kind="quiet" title="Share weekly summary" onPress={() => setSharing(true)} />}
        <Btn kind="plain" color={C.muted} title="Change sessions and times" onPress={() => router.push('/settings')} />
      </Screen>

      <SessionSheet monday={monday} items={items} asked={asked} onClose={() => setAsked(null)} commit={save} undo={back(was.current)} onStart={start} />

      <ShareWeek open={sharing} today={today} onClose={() => setSharing(false)} />

      <ShiftSheet key={shiftShown ?? ''} open={!!shiftDay} day={shiftShown} days={days.filter((d) => d >= today)} onClose={() => setShiftDay(null)} onSave={setShift} />
    </>
  );
}

const Session = ({ name, at, color, done, missed, onPress }: { name: string; at: string; color: string; done?: boolean; missed?: boolean; onPress: () => void }) => (
  <Row accessibilityRole="button" accessibilityLabel={at ? `${name}, ${at}` : name} onPress={onPress} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
    <Lane tall={36} color={color} state={done ? 'done' : missed ? 'missed' : 'next'} />
    <View style={{ flex: 1 }}><T f="medium" numberOfLines={1} color={missed ? C.muted : C.text}>{name}</T>{!!at && <T size={14} color={C.muted}>{at}</T>}</View>
  </Row>
);

function ShiftSheet({ open, day, days, onClose, onSave }: { open: boolean; day: string | null; days: string[]; onClose: () => void; onSave: (days: string[], s: Shift | null) => Promise<void> }) {
  const [also, setAlso] = useState<string[]>([]);
  const { shifts, settings, saveDoc, docs } = useStore();
  const now = day ? shifts[day] : undefined;
  const [kind, setKind] = useState<ShiftKind | null>(now?.kind ?? null);
  const [t, setT] = useState<[number, number]>(now ? [now.start, now.end] : settings.shiftTimes.day);
  // Opening it again starts from what is saved, not from an abandoned edit.
  useEffect(() => { if (open) { setAlso([]); setKind(now?.kind ?? null); setT(now ? [now.start, now.end] : settings.shiftTimes.day); } }, [open]);
  if (!day) return null;
  const choose = (k: ShiftKind | null) => { setKind(k); if (k) setT(settings.shiftTimes[k]); };
  const save = async () => {
    onClose();
    await onSave([day, ...also], kind ? { kind: kindOf(t[0], t[1]), start: t[0], end: t[1] } : null);
    // Next time this kind of shift starts with the same times.
    if (kind && (settings.shiftTimes[kind][0] !== t[0] || settings.shiftTimes[kind][1] !== t[1])) await saveDoc('settings', { ...(docs.settings as object | undefined), shiftTimes: { ...settings.shiftTimes, [kind]: t } });
  };
  return (
    <Sheet open={open} onClose={onClose} title={`${dayName(day)}: work or free?`}>
      <View style={{ flexDirection: 'row', gap: 8 }}><Chip color={C.text} label="Free" on={!kind} onPress={() => choose(null)} />{(['day', 'late', 'night'] as const).map((k) => <Chip color={C.text} key={k} label={k.charAt(0).toUpperCase() + k.slice(1)} on={kind === k} onPress={() => choose(k)} />)}</View>
      {kind && <View>
        <TimeRow label="Starts" value={t[0]} min={0} max={1439} onChange={(v) => setT([v, Math.max(v + 240, Math.min(v + 960, t[1]))])} />
        <TimeRow label="Ends" sub={t[1] > 1440 ? 'the next morning' : undefined} value={t[1]} min={t[0] + 240} max={t[0] + 960} onChange={(v) => setT([t[0], v])} />
      </View>}
      {days.length > 1 && <View style={{ gap: 8 }}><T f="medium">Same for</T><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{days.filter((d) => d !== day).map((d) => <Chip color={C.text} key={d} label={dayName(d).slice(0, 3)} on={also.includes(d)} onPress={() => setAlso((a) => (a.includes(d) ? a.filter((x) => x !== d) : [...a, d]))} />)}</View></View>}
      <Btn kind="light" title="Save" label="Save shift" onPress={save} />
    </Sheet>
  );
}
