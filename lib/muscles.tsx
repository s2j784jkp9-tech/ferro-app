import React, { useCallback } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Muscle } from './core/types';
import { C } from './theme';
import { T } from './ui';

type P = [number, number][];
/** Turns points into a smooth closed shape. */
function shape(p: P, mirror = false): string {
  const q: P = p.map(([x, y]) => [mirror ? 100 - x : x, y]), n = q.length, f = (v: number) => v.toFixed(1);
  let d = `M${f(q[0][0])} ${f(q[0][1])}`;
  for (let i = 0; i < n; i++) {
    const a = q[(i - 1 + n) % n], b = q[i], c = q[(i + 1) % n], e = q[(i + 2) % n], k = 6;
    d += `C${f(b[0] + (c[0] - a[0]) / k)} ${f(b[1] + (c[1] - a[1]) / k)} ${f(c[0] - (e[0] - b[0]) / k)} ${f(c[1] - (e[1] - b[1]) / k)} ${f(c[0])} ${f(c[1])}`;
  }
  return d + 'Z';
}

// Points for the right half of a figure 100 wide, drawn again mirrored for the left.
const BODY: P[] = [
  [[50, 3], [57, 6], [59, 14], [56, 22], [50, 25]],
  [[46, 22], [56, 22], [57, 30], [70, 35], [76, 42], [73, 58], [67, 78], [67, 94], [71, 108], [60, 116], [46, 114]],
  [[71, 36], [79, 41], [84, 55], [85, 70], [78, 73], [74, 59], [69, 46]],
  [[78, 69], [85, 69], [90, 86], [91, 102], [86, 104], [80, 90]],
  [[86, 101], [91, 101], [93, 109], [89, 115], [86, 110]],
  [[49, 108], [70, 105], [73, 124], [68, 150], [56, 152], [51, 130]],
  [[56, 148], [68, 148], [70, 167], [65, 196], [58, 196], [55, 170]],
  [[57, 193], [65, 193], [70, 202], [57, 204]],
];
const FRONT: Partial<Record<Muscle, P>> = {
  Chest: [[51, 41], [61, 37], [70, 43], [70, 51], [62, 57], [51, 54]],
  Shoulders: [[70, 36], [78, 40], [82, 50], [76, 54], [71, 47]],
  Biceps: [[75, 55], [81, 53], [84, 65], [79, 71], [75, 64]],
  Core: [[51, 59], [61, 61], [63, 78], [61, 97], [51, 105]],
  Quads: [[54, 112], [69, 109], [71, 126], [66, 146], [57, 147], [54, 130]],
};
const REAR: Partial<Record<Muscle, P>> = {
  Back: [[51, 32], [62, 36], [70, 47], [69, 62], [62, 77], [51, 84]],
  Shoulders: FRONT.Shoulders!,
  Triceps: FRONT.Biceps!,
  Glutes: [[51, 94], [65, 94], [70, 106], [64, 116], [51, 115]],
  Hamstrings: [[54, 119], [69, 117], [70, 132], [65, 148], [57, 148], [54, 134]],
  Calves: [[56, 152], [67, 152], [69, 165], [64, 181], [58, 181], [55, 167]],
};

type Paint = (m: Muscle) => string;
const Figure = React.memo(({ map, paint, size }: { map: Partial<Record<Muscle, P>>; paint: Paint; size: number }) => (
  <Svg width={size} height={size * 2.08} viewBox="0 0 100 208">
    {OUTLINE.map((d, i) => <Path key={i} d={d} fill={C.raised} />)}
    {Object.entries(map).flatMap(([m, p]) => [<Path key={m} d={shape(p)} fill={paint(m as Muscle)} />, <Path key={m + 'b'} d={shape(p, true)} fill={paint(m as Muscle)} />])}
  </Svg>
));
const OUTLINE = BODY.flatMap((p) => [shape(p), shape(p, true)]);
const ALSO = '#94513f';

/** Front and back of the body, with the main muscle bright and the others dimmer. */
export function MuscleMap({ main, also }: { main: Muscle; also: Muscle[] }) {
  const paint = useCallback<Paint>((m) => (m === main ? C.gym : also.includes(m) ? ALSO : C.button), [main, also]);
  if (main === 'Cardio' || main === 'Other') return null;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Works ${[main, ...also].join(', ').toLowerCase()}`} style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16 }}>
      <Figure map={FRONT} paint={paint} size={92} /><Figure map={REAR} paint={paint} size={92} />
      <View style={{ gap: 8 }}>
        <Key color={C.gym} text={main} />{also.length > 0 && <Key color={ALSO} text={also.join(', ')} />}
      </View>
    </View>
  );
}
const Key = ({ color, text }: { color: string; text: string }) => <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, maxWidth: 110 }}><View style={{ width: 12, height: 12, borderRadius: 6, marginTop: 4, backgroundColor: color }} /><T size={14} style={{ flex: 1 }}>{text}</T></View>;

/** One exercise's muscles, small enough to sit beside its name. */
export function MuscleMark({ main, also }: { main: Muscle; also: Muscle[] }) {
  const paint = useCallback<Paint>((m) => (m === main ? C.gym : also.includes(m) ? ALSO : C.button), [main, also]);
  if (main === 'Cardio' || main === 'Other') return null;
  return <View style={{ flexDirection: 'row', gap: 2 }}><Figure map={FRONT} paint={paint} size={24} /><Figure map={REAR} paint={paint} size={24} /></View>;
}

/** Light orange for a set or two, then darker the more a muscle has done. */
const SHADES = ['#ffd9c7', '#ffa883', '#f26a3d', '#b8380f'];
/** The most sets each shade stands for. The last one has no limit. */
const SESSION = [2, 5, 9], WEEK = [2, 9, 15];
const shade = (n: number, steps: number[]) => { const i = steps.findIndex((x) => n <= x); return SHADES[i < 0 ? steps.length : i]; };
const show = (n: number) => String(Math.round(n * 2) / 2);

/** Every muscle shaded by how many sets it did. `small` leaves out the list and the key. */
export function MuscleHeat({ sets, week, small }: { sets: Map<Muscle, number>; week?: boolean; small?: boolean }) {
  const steps = week ? WEEK : SESSION, paint = useCallback<Paint>((m) => { const n = sets.get(m) ?? 0; return n > 0 ? shade(n, steps) : C.button; }, [sets, steps]);
  const list = [...sets].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]), size = small ? 44 : 80;
  const label = list.length ? list.map(([m, n]) => `${m} ${show(n)} sets`).join(', ') : 'No muscles worked yet';
  const maps = <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flexDirection: 'row', gap: small ? 4 : 8 }}><Figure map={FRONT} paint={paint} size={size} /><Figure map={REAR} paint={paint} size={size} /></View>;
  if (small) return maps;
  return (
    <View style={{ gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
        {maps}
        <View accessibilityElementsHidden style={{ flex: 1, gap: 4 }}>
          {list.map(([m, n]) => <View key={m} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: shade(n, steps) }} /><T size={14} style={{ flex: 1 }} numberOfLines={1}>{m}</T><T size={14} color={C.muted}>{show(n)}</T></View>)}
          {!list.length && <T size={14} color={C.muted}>Muscles light up here as you train.</T>}
        </View>
      </View>
      {list.length > 0 && <View style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>{SHADES.map((c, i) => (
          <View key={c} style={{ flex: 1, gap: 4 }}><View style={{ height: 6, borderRadius: 3, backgroundColor: c }} /><T size={12} color={C.muted}>{i === 0 ? `1 to ${steps[0]}` : i === steps.length ? `${steps[i - 1] + 1} or more` : `${steps[i - 1] + 1} to ${steps[i]}`}</T></View>
        ))}</View>
        <T size={12} color={C.muted}>Sets. A muscle that helps in an exercise counts as half.</T>
      </View>}
    </View>
  );
}
