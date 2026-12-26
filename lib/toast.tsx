import React, { useEffect, useRef, useState } from 'react';
import { Animated, EASE_OUT, Press } from './motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { T } from './text';
import { C } from './theme';

type Message = { text: string; undo?: () => void };
let show: (m: Message) => void = () => {};
/** A short note at the bottom of the screen, with a way back when something was changed or removed. */
export const toast = (text: string, undo?: () => unknown) => show({ text, undo: undo && (() => { undo(); }) });

let clear: () => void = () => {};
/** Takes the note away early, when something else needs the space. */
export const quietToast = () => clear();

export function Toaster() {
  const inset = useSafeAreaInsets();
  const [m, setM] = useState<Message>({ text: '' });
  const [on, setOn] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hide = () => { clearTimeout(timer.current); setOn(false); };
  useEffect(() => {
    show = (x) => { setM(x); setOn(true); clearTimeout(timer.current); timer.current = setTimeout(() => setOn(false), x.undo ? 6000 : 3000); };
    clear = hide;
    return () => { show = clear = () => {}; clearTimeout(timer.current); };
  }, []);
  return (
    <Animated.View accessibilityLiveRegion="polite" pointerEvents={on ? 'auto' : 'none'} style={{
      position: 'absolute', left: 16, right: 16, bottom: Math.max(12, inset.bottom - 8) + 76, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 4, borderRadius: 12, backgroundColor: C.text,
      opacity: on ? 1 : 0, transform: [{ translateY: on ? 0 : 16 }], transitionProperty: ['opacity', 'transform'], transitionDuration: on ? 250 : 180, transitionTimingFunction: EASE_OUT,
    }}>
      <T color={C.dark} numberOfLines={2} style={{ flex: 1, paddingVertical: 8 }}>{m.text}</T>
      {m.undo && <Press accessibilityRole="button" accessibilityLabel="Undo" disabled={!on} onPress={() => { m.undo!(); hide(); }} style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}><T f="bold" color={C.dark}>Undo</T></Press>}
    </Animated.View>
  );
}
