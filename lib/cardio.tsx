import { useRouter } from 'expo-router';
import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { clock, dayLabel, longDate, num, time } from './core/util';
import { bestRun, fastest, goodSplits, longest, pace, paceNote, predict, unit, weekly } from './health/stats';
import { Goals } from './goals';
import { ZONES } from './health/build';
import type { Kind, Session } from './health/types';
import { useStore } from './store';
import { C } from './theme';
import { Btn, Card, Icon, Lane, Screen, Segments, T } from './ui';

const km = (m: number, d = 1) => `${(m / 1000).toFixed(d)} km`;
export const distance = (s: { kind: Kind; metres: number }) => (s.kind === 'swim' ? `${s.metres.toLocaleString('en-AU')} m` : km(s.metres));
const per = (k: Kind) => (k === 'swim' ? 'per 100 m' : 'per km');
const MANY = { swim: 'swims', run: 'runs', walk: 'walks' };

export function Cardio({ kind, onKind, bar }: { kind: Kind; onKind: (k: Kind) => void; bar: React.ReactNode }) {
  const router = useRouter();
  const { sessions } = useStore();
  const [all, setAll] = React.useState(false);
  const list = sessions.filter((s) => s.kind === kind);
  const c = C[kind];
  return (
    <Screen title="Cardio" bar={bar}>
      <Segments<Kind> value={kind} onChange={(k) => { setAll(false); onKind(k); }} items={[{ key: 'swim', label: 'Swim', color: C.swim }, { key: 'run', label: 'Run', color: C.run }, { key: 'walk', label: 'Walk', color: C.walk }]} />
      <Goals kind={kind} list={list} />
      {!list.length ? <T color={C.muted}>Record a {kind} on your Apple Watch and it shows up here.</T> : (
        <>
          <Hero s={list[0]} />
          <Detail s={list[0]} />
          <Weeks kind={kind} list={list} />
          <Bests kind={kind} list={list} />
          <View>
            <T f="medium" size={16} style={{ marginTop: 8, marginBottom: 4 }}>All {MANY[kind]}</T>
            {list.slice(0, all ? undefined : 8).map((s) => (
              <Card key={s.id} onPress={() => router.push(`/cardio/${s.id}`)} label={`${distance(s)}, ${dayLabel(s.startedAt)}`} row>
                <Lane color={c} state="done" /><View style={{ flex: 1 }}><T f="medium">{distance(s)}</T><T size={14} color={C.muted}>{time(s.seconds)}, {clock(pace(s))} {per(kind)}</T></View>
                <T size={14} color={C.muted}>{dayLabel(s.startedAt)}</T><Icon name="chevron" size={20} color={C.muted} />
              </Card>
            ))}
            {!all && list.length > 8 && <Btn kind="quiet" title={`Show all ${list.length}`} style={{ marginTop: 12 }} onPress={() => setAll(true)} />}
          </View>
        </>
      )}
    </Screen>
  );
}

export function Hero({ s }: { s: Session }) {
  const stats: [string, string][] = [[time(s.seconds), s.kind === 'swim' && s.moving ? 'with rests' : 'time'], [clock(pace(s)), per(s.kind)], [s.hr ? String(s.hr) : 'None', 'avg bpm']];
  if (s.kind === 'swim' && s.moving) stats.splice(1, 0, [time(s.moving), 'swimming']);
  return (
    <View style={{ backgroundColor: C[s.kind], borderRadius: 16, paddingHorizontal: 16, paddingVertical: 16 }}>
      <T f="medium" color={C.dark}>{longDate(s.startedAt)}{s.pool ? `, ${s.pool} m pool` : ''}</T>
      <T f="display" size={48} color={C.dark}>{distance(s)}</T>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>{stats.map(([a, b]) => <View key={b} style={{ flex: 1 }}><T f="medium" size={20} color={C.dark}>{a}</T><T size={14} color={C.dark}>{b}</T></View>)}</View>
    </View>
  );
}

/** Route, splits and heart rate for one session. Leaves out what was not recorded. */
export function Detail({ s }: { s: Session }) {
  return <>{s.route && <Route s={s} />}{s.splits.length > 1 && <Splits s={s} />}{s.zones && <Zones s={s} />}</>;
}

const Head = ({ title, right }: { title: string; right?: string }) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><T f="medium" size={16}>{title}</T>{!!right && <T size={14} color={C.muted}>{right}</T>}</View>;

function Route({ s }: { s: Session }) {
  const w = useWindowDimensions().width - 40, h = 170, p = 18, r = s.route!;
  const xs = r.map((q) => q[0]), ys = r.map((q) => q[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), dx = Math.max(1, Math.max(...xs) - x0), dy = Math.max(1, Math.max(...ys) - y0);
  const k = Math.min((w - 2 * p) / dx, (h - 2 * p) / dy), ox = (w - dx * k) / 2, oy = (h - dy * k) / 2;
  const pt = (q: [number, number]) => [ox + (q[0] - x0) * k, oy + (q[1] - y0) * k];
  const d = r.map((q, i) => `${i ? 'L' : 'M'}${pt(q).map((v) => v.toFixed(1)).join(' ')}`).join('');
  const [ax, ay] = pt(r[0]), [bx, by] = pt(r[r.length - 1]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Shape of the route" style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: C.card }}>
      <Svg width={w} height={h}>
        <Path d={d} stroke={C[s.kind]} strokeWidth={4} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={bx} cy={by} r={7} fill={C[s.kind]} stroke={C.bg} strokeWidth={3} /><Circle cx={ax} cy={ay} r={7} fill={C.text} stroke={C.bg} strokeWidth={3} />
      </Svg>
    </View>
  );
}

function Splits({ s }: { s: Session }) {
  const u = unit(s.kind), note = paceNote(s);
  const rows = s.splits.map((p) => ({ ...p, pace: (p.s / p.m) * u }));
  const full = rows.filter((r) => r.m === u), sorted = full.map((r) => r.pace).sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)] ?? rows[0].pace;
  // Lengths the watch miscounted would flatten the rest of the chart, so bars stop at these limits.
  const lo = Math.max(Math.min(...sorted, mid), mid * 0.75), hi = Math.min(Math.max(...sorted, mid), mid * 1.4);
  // A longer bar is more time, for every kind of session.
  const share = (v: number) => (hi === lo ? 1 : 0.45 + 0.55 * ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)));
  // A miscounted turn can look like the fastest length, so the highlight goes to the best believable one.
  const c = C[s.kind], quick = Math.min(...goodSplits(s));
  if (s.kind === 'swim') return (
    <Card style={{ gap: 12 }}>
      <Head title="Time for each 100 m" right={`Fastest ${clock(quick)}`} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 96 }}>{full.map((r, i) => <View key={i} accessible accessibilityLabel={`${(i + 1) * 100} m, ${clock(r.s)}`} style={{ flex: 1, height: share(r.pace) * 96, borderRadius: 4, backgroundColor: r.s === quick ? c : C.button }} />)}</View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={14} color={C.muted}>{clock(full[0]?.s ?? 0)} first</T><T size={14} color={C.muted}>{clock(full[full.length - 1]?.s ?? 0)} last</T></View>
      {!!note && <T size={14} color={C.muted}>{note}</T>}
    </Card>
  );
  return (
    <Card style={{ gap: 8 }}>
      <Head title="Time for each kilometre" right="Longer is slower" />
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 24 }}>
          <T size={14} color={C.muted} style={{ width: 26 }}>{r.m === u ? i + 1 : (i + r.m / 1000).toFixed(1)}</T>
          <View style={{ flex: 1 }}><View style={{ height: 12, borderRadius: 4, width: `${share(r.pace) * 100}%`, backgroundColor: r.m === u && r.pace === sorted[0] ? c : C.button }} /></View>
          <T f="medium" size={14} style={{ width: 44, textAlign: 'right' }}>{clock(r.pace)}</T>
        </View>
      ))}
      {!!note && <T size={14} color={C.muted}>{note}</T>}
    </Card>
  );
}

function Zones({ s }: { s: Session }) {
  const { topHr } = useStore();
  const z = s.zones!.map((sec, i) => ({ n: i + 1, sec })).filter((x) => x.sec >= 30);
  const most = Math.max(...z.map((x) => x.sec));
  const range = (n: number) => (n === 1 ? `under ${Math.round(ZONES[0] * topHr)}` : n === 5 ? `over ${Math.round(ZONES[3] * topHr)}` : `${Math.round(ZONES[n - 2] * topHr)}–${Math.round(ZONES[n - 1] * topHr) - 1}`);
  return (
    <Card style={{ gap: 12 }}>
      <Head title="Heart rate zones" right={s.hrMax ? `Highest ${s.hrMax} bpm` : ''} />
      <View style={{ flexDirection: 'row', gap: 4, height: 18 }}>{z.map((x) => <View key={x.n} style={{ flex: x.sec, borderRadius: 4, backgroundColor: x.sec === most ? C[s.kind] : C.button }} />)}</View>
      <View style={{ flexDirection: 'row', gap: 8 }}>{z.map((x) => <View key={x.n} style={{ flex: 1 }}><T f="medium" size={14}>{Math.max(1, Math.round(x.sec / 60))} min</T><T size={12} color={C.muted}>Zone {x.n}</T><T size={12} color={C.muted}>{range(x.n)}</T></View>)}</View>
    </Card>
  );
}

function Weeks({ kind, list }: { kind: Kind; list: Session[] }) {
  const w = weekly(list), top = Math.max(1, ...w.map((x) => x.metres));
  return (
    <Card style={{ gap: 8 }}>
      <Head title="Kilometres a week" right="Last 8 weeks" />
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end', height: 124 }}>
        {w.map((x, i) => (
          <View key={x.monday} accessible accessibilityLabel={`Week of ${longDate(x.monday)}, ${km(x.metres)}`} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <T f="medium" size={12} color={x.metres ? C.text : C.muted}>{x.metres ? num(Math.round(x.metres / 100) / 10) : '0'}</T>
            <View style={{ alignSelf: 'stretch', height: Math.max(3, (x.metres / top) * 82), borderRadius: 4, backgroundColor: !x.metres ? C.raised : i === 7 ? C[kind] : C.button }} />
            <T size={12} color={C.muted} numberOfLines={1} style={{ height: 15, width: 60, textAlign: 'center' }}>{i === 7 ? 'Now' : i % 2 ? '' : dayLabel(x.monday, x.monday + 9 * 86400000)}</T>
          </View>
        ))}
      </View>
    </Card>
  );
}

function Bests({ kind, list }: { kind: Kind; list: Session[] }) {
  const goal = useStore().settings.goals[kind].metres;
  const quick = fastest(list), five = bestRun(list, 5), guess = kind === 'walk' || !goal ? null : predict(list, goal);
  const long = (sec: number) => { const m = Math.round(sec / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60}`; };
  const items: [string, string][] = [];
  if (kind === 'run' && five) items.push([time(five), 'Best 5 km']);
  if (quick) items.push([clock(quick), kind === 'swim' ? 'Best 100 m' : 'Best kilometre']);
  if (guess) items.push([long(guess), `${num(goal! / 1000)} km estimate${kind === 'swim' ? ', with rests' : ''}`]);
  if (kind !== 'run') items.push([km(longest(list)), kind === 'swim' ? 'Longest swim' : 'Longest walk']);
  if (kind === 'walk') { const year = new Date().getFullYear(); items.push([String(list.filter((s) => new Date(s.startedAt).getFullYear() === year).length), 'Walks this year']); }
  return <View style={{ flexDirection: 'row', gap: 12 }}>{items.slice(0, 3).map(([a, b]) => <View key={b} style={{ flex: 1 }}><T f="display" size={24}>{a}</T><T size={14} color={C.muted}>{b}</T></View>)}</View>;
}
