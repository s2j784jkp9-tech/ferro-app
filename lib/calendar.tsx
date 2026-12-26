import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { byDay, dayKey, entries, heat, monthGrid, NAMES, weekStreak, type Activity, type Entry } from './core/calendar';
import type { Workout } from './core/types';
import { longDate, monthLabel, plural } from './core/util';
import type { Session } from './health/types';
import { C } from './theme';
import { Btn, Card, IconButton, Sheet, T, Press } from './ui';

const SHADE = ['transparent', '#452b24', '#8f4a37', C.gym];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const KINDS: Activity[] = ['gym', 'swim', 'run', 'walk'];

/** One month of training: a coloured dot for each activity, shaded by how many gym sets you did. */
export function TrainingCalendar({ workouts, sessions, onOpen }: { workouts: Workout[]; sessions: Session[]; onOpen: (e: Entry) => void }) {
  const today = new Date();
  const index = (t: number) => { const d = new Date(t); return d.getFullYear() * 12 + d.getMonth(); };
  const last = index(today.getTime());
  const [at, setAt] = useState(last);
  const [choose, setChoose] = useState<Entry[] | null>(null);
  const all = useMemo(() => entries(workouts, sessions), [workouts, sessions]);
  const days = useMemo(() => byDay(all), [all]);
  const streak = useMemo(() => weekStreak(all.map((e) => e.at)), [all, dayKey(today.getTime())]);
  const first = Math.min(last, ...all.map((e) => index(e.at)));
  const year = Math.floor(at / 12), month = at % 12;
  const cells = monthGrid(year, month);
  const inMonth = all.filter((e) => index(e.at) === at);
  const counts = KINDS.map((k) => ({ k, n: inMonth.filter((e) => e.kind === k).length }));
  return (
    <>
      <Card style={{ flexDirection: 'row', gap: 16, marginBottom: 12 }}>
        <View style={{ flex: 1 }}><T f="display" size={32} color={C.gym}>{plural(streak.current, 'week')}</T><T size={14} color={C.muted}>current streak</T></View>
        <View style={{ flex: 1 }}><T f="display" size={32}>{plural(streak.best, 'week')}</T><T size={14} color={C.muted}>best streak</T></View>
      </Card>
      <Card style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16, marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton name="back" label="Previous month" disabled={at <= first} onPress={() => setAt(at - 1)} />
          <T f="medium" size={16}>{monthLabel(new Date(year, month, 1).getTime())}</T>
          <IconButton name="chevron" label="Next month" disabled={at >= last} onPress={() => setAt(at + 1)} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, marginBottom: 8 }}>
          {counts.map(({ k, n }) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: C[k] }} />
              <T size={14} f={n ? 'medium' : 'body'} color={n ? C.text : C.muted}>{n} {NAMES[k].toLowerCase()}</T>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', marginBottom: 2 }}>
          {DAYS.map((d) => <T key={d} size={12} color={C.muted} style={{ flex: 1, textAlign: 'center' }}>{d}</T>)}
        </View>
        {Array.from({ length: cells.length / 7 }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            {cells.slice(r * 7, r * 7 + 7).map((day, c) => {
              if (!day) return <View key={c} style={{ flex: 1, height: 52 }} />;
              const t = new Date(year, month, day).getTime();
              const done = days.get(dayKey(t)) ?? [];
              const sets = done.reduce((n, e) => n + e.sets, 0);
              const level = heat(sets);
              const isToday = dayKey(t) === dayKey(today.getTime());
              const kinds = KINDS.filter((k) => done.some((e) => e.kind === k));
              const ink = level === 3 ? C.dark : done.length ? C.text : t > today.getTime() ? '#6b6b70' : C.muted;
              const face = (
                <View style={{ flex: 1, alignItems: 'center', gap: 4, paddingTop: 4 }}>
                  <View style={{ width: 36, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: SHADE[level], borderWidth: isToday ? 1.5 : 0, borderColor: C.text }}>
                    <T f={done.length ? 'medium' : 'body'} size={14} color={ink}>{day}</T>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 4, height: 6 }}>{kinds.map((k) => <View key={k} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C[k] }} />)}</View>
                </View>
              );
              return done.length ? (
                <Press to={0.92} key={c} accessibilityRole="button" accessibilityLabel={`${longDate(t)}, ${done.map((e) => e.title).join(', ')}`} style={{ flex: 1, height: 52 }} onPress={() => (done.length === 1 ? onOpen(done[0]) : setChoose(done))}>{face}</Press>
              ) : <View key={c} style={{ flex: 1, height: 52 }}>{face}</View>;
            })}
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4, marginTop: 8, paddingRight: 4 }}>
          <T size={12} color={C.muted}>Fewer gym sets</T>
          {SHADE.slice(1).map((s) => <View key={s} style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: s }} />)}
          <T size={12} color={C.muted}>More</T>
        </View>
      </Card>
      <Sheet open={!!choose} onClose={() => setChoose(null)} title={choose ? longDate(choose[0].at) : ''}>
        {choose?.map((e) => <Btn key={e.id} kind="quiet" style={{ backgroundColor: C.button }} title={e.kind === 'gym' ? `Gym: ${e.title}` : e.title} onPress={() => { setChoose(null); onOpen(e); }} />)}
      </Sheet>
    </>
  );
}
