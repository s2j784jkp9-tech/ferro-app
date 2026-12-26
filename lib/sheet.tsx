import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, Extrapolation, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { T } from './text';
import { C } from './theme';

const CURVE = Easing.bezier(0.32, 0.72, 0, 1);

export type SheetProps = { open: boolean; onClose: () => void; title: string; text?: string; children: React.ReactNode };

/** A panel that slides up for choices and confirmations. Drag or flick it down to close it. */
export function Sheet({ open, onClose, title, text, children }: SheetProps) {
  const inset = useSafeAreaInsets(), still = useReducedMotion(), tall = useWindowDimensions().height;
  // It stays on screen, showing what it last held, until it has slid away.
  const [shown, setShown] = useState(open);
  const last = useRef({ title, text, children });
  if (open) last.current = { title, text, children };
  const y = useSharedValue(tall), size = useSharedValue(0), from = useSharedValue(0), wanted = useSharedValue(open);

  useEffect(() => {
    wanted.set(open);
    if (open) {
      setShown(true);
      if (size.get()) y.set(withTiming(0, { duration: still ? 0 : 300, easing: CURVE }));
    } else if (shown) {
      y.set(withTiming(size.get() || tall, { duration: still ? 0 : 200, easing: CURVE }, (finished) => { if (finished) { size.set(0); scheduleOnRN(setShown, false); } }));
    }
  }, [open]);

  const pan = usePanGesture({
    activeOffsetY: [-10, 10],
    onActivate: () => { 'worklet'; cancelAnimation(y); from.set(y.get()); },
    onUpdate: (e) => {
      'worklet';
      const next = from.get() + e.translationY;
      // Pulling up past the top resists instead of stopping dead.
      y.set(next >= 0 ? next : (next * size.get() * 0.2) / (size.get() + Math.abs(next)));
    },
    onDeactivate: (e) => {
      'worklet';
      // Where a flick was heading matters more than how far it got.
      const landing = y.get() + ((e.velocityY / 1000) * 0.998) / (1 - 0.998);
      if (landing > size.get() * 0.5) y.set(withSpring(size.get(), { duration: 300, dampingRatio: 1, velocity: e.velocityY, overshootClamping: true }, (finished) => { if (finished) scheduleOnRN(onClose); }));
      else y.set(withSpring(0, { duration: 300, dampingRatio: 0.85, velocity: e.velocityY }));
    },
  });
  const panel = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const shade = useAnimatedStyle(() => ({ opacity: size.get() ? interpolate(y.get(), [0, size.get()], [1, 0], Extrapolation.CLAMP) : 0 }));

  const now = last.current;
  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.6)' }, shade]}><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={{ flex: 1 }} /></Animated.View>
          <GestureDetector gesture={pan}>
            <Animated.View pointerEvents={open ? 'auto' : 'none'} accessibilityViewIsModal style={[s.sheet, { paddingBottom: inset.bottom + 16 }, panel]}
              onLayout={(e) => {
                const h = e.nativeEvent.layout.height, first = !size.get();
                size.set(h);
                if (first && wanted.get()) { y.set(still ? 0 : h); y.set(withTiming(0, { duration: still ? 0 : 300, easing: CURVE })); }
              }}>
              <View style={s.grab} />
              <T f="display" size={20}>{now.title}</T>
              {!!now.text && <T color={C.muted}>{now.text}</T>}
              <View style={{ gap: 8, marginTop: 8 }}>{now.children}</View>
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
      </GestureHandlerRootView>
    </Modal>
  );
}

const s = StyleSheet.create({
  sheet: { backgroundColor: C.raised, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12, gap: 8 },
  grab: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: C.button, marginBottom: 8 },
});
