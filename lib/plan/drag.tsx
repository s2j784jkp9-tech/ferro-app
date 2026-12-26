import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { feel } from '../feel';
import { T } from '../text';
import { C } from '../theme';
import { quietToast } from '../toast';
import { clockTime } from './shifts';

export type Block = { key: string; title: string; at: number; length: number; color: string; /** Meals show as a thin line. */ meal?: boolean };
/** A session on its way to a new time. `at` is null over the Any time strip, and `moved` stays false until the finger has gone somewhere. */
export type Drag = { key: string; title: string; color: string; length: number; at: number | null; moved: boolean };

const FROM = 240, TO = 1440, STEP = 15, STRIP = 44;
/** Where the hours sit on the screen while something is being dragged. The whole day fits, so it never has to scroll. */
export function useDayGrid(loose: boolean) {
  const inset = useSafeAreaInsets(), tall = useWindowDimensions().height;
  const head = inset.top + 84, top = head + (loose ? STRIP + 16 : 0), per = (tall - top - inset.bottom - 24) / (TO - FROM);
  return {
    head, top, per,
    y: (min: number) => top + (Math.min(TO, Math.max(FROM, min)) - FROM) * per,
    /** The time under a finger holding the middle of a session, to the nearest quarter hour. */
    time: (y: number, length: number): number | null => (loose && y < head + STRIP + 4 ? null : Math.min(TO - 30, Math.max(FROM, Math.round(((y - top) / per + FROM - length / 2) / STEP) * STEP))),
  };
}
type Grid = ReturnType<typeof useDayGrid>;

/** Hold to pick a session up, then drag it to a time. Taps and scrolling work as usual until the hold. */
export function Draggable({ drag, grid, onDrag, onDrop, children }: { drag: Omit<Drag, 'at' | 'moved'> & { at: number | null }; grid: Grid; onDrag: (d: Drag | null) => void; onDrop: (d: Drag) => void; children: React.ReactNode }) {
  const now = React.useRef<Drag | null>(null);
  const show = (d: Drag | null) => { now.current = d; onDrag(d); };
  const pan = usePanGesture({
    runOnJS: true, activateAfterLongPress: 350,
    onActivate: () => { feel.tick(); quietToast(); show({ ...drag, moved: false }); },
    onUpdate: (e) => {
      const d = now.current;
      if (!d || (!d.moved && Math.abs(e.translationY) < 12)) return;
      const at = grid.time(e.absoluteY, d.length);
      if (d.moved && at === d.at) return;
      feel.step();
      show({ ...d, at, moved: true });
    },
    onDeactivate: (e) => { const d = now.current; if (d?.moved && !e.canceled) onDrop(d); },
    onFinalize: () => { if (now.current) show(null); },
  });
  return <GestureDetector gesture={pan}><View>{children}</View></GestureDetector>;
}

/** The day laid out by the hour, shown over the page while a session is being dragged. */
export function DayGrid({ drag, grid, blocks, loose, note }: { drag: Drag; grid: Grid; blocks: Block[]; loose: boolean; note: string }) {
  const h = (min: number) => Math.max(18, min * grid.per);
  return (
    <View pointerEvents="none" accessibilityElementsHidden style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, zIndex: 10 }]}>
      <View style={{ position: 'absolute', top: grid.head - 68, left: 20, right: 20 }}>
        <T f="display" size={24} numberOfLines={1}>{drag.at == null ? 'Any time' : clockTime(drag.at)}</T>
        <T size={14} color={note ? C.bad : C.muted} numberOfLines={1}>{note || (drag.moved ? 'Let go to put it here' : `Drag ${drag.title} to a time`)}</T>
      </View>
      {loose && <View style={{ position: 'absolute', top: grid.head, left: 20, right: 20, height: STRIP, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderStyle: 'dashed', borderColor: drag.at == null ? drag.color : C.button, backgroundColor: drag.at == null ? drag.color : 'transparent' }}><T f="medium" color={drag.at == null ? C.dark : C.muted}>{drag.at == null ? drag.title : 'Any time'}</T></View>}
      {Array.from({ length: (TO - FROM) / 60 + 1 }, (_, i) => FROM + i * 60).map((m) => (
        <View key={m} style={{ position: 'absolute', top: grid.y(m) - 9, left: 20, right: 20, height: 18, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T size={12} color={C.muted} maxFontSizeMultiplier={1} style={{ width: 44, textAlign: 'right' }}>{clockTime(m)}</T><View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
        </View>
      ))}
      {blocks.map((b) => (
        <View key={b.key} style={{ position: 'absolute', top: grid.y(b.at), left: 76, right: 20, height: b.meal ? 20 : Math.max(18, grid.y(b.at + b.length) - grid.y(b.at)), borderRadius: 6, paddingHorizontal: 8, justifyContent: 'center', backgroundColor: C.raised, borderLeftWidth: 4, borderLeftColor: b.color }}>
          <T size={12} color={C.muted} maxFontSizeMultiplier={1} numberOfLines={1}>{b.title}</T>
        </View>
      ))}
      {drag.at != null && (
        <View style={{ position: 'absolute', top: grid.y(drag.at), left: 76, right: 12, height: h(drag.length), borderRadius: 8, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: drag.color, opacity: 0.94, boxShadow: '0 6px 20px rgba(0,0,0,0.5)' }}>
          <T f="bold" size={14} color={C.dark} maxFontSizeMultiplier={1} numberOfLines={1}>{drag.title}</T>
        </View>
      )}
    </View>
  );
}
