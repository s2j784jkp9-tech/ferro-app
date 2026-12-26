import React, { useMemo, useState } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { cubicBezier, Easing, FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';

// Motion here only ever answers a touch or explains a change, so it stays short.
export const EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
const Box = Animated.createAnimatedComponent(Pressable);
type P = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> };

/** A button that gives slightly the moment you touch it. */
export function Press({ style, to = 0.97, disabled, ...p }: P & { to?: number }) {
  const [down, setDown] = useState(false);
  const still = useReducedMotion();
  return (
    <Box {...p} disabled={disabled} pressRetentionOffset={16} onPressIn={() => setDown(true)} onPressOut={() => setDown(false)}
      style={[{ transitionProperty: ['transform', 'opacity'], transitionDuration: 120, transitionTimingFunction: EASE_OUT }, style, still ? down && { opacity: 0.7 } : { transform: [{ scale: down ? to : 1 }] }]} />
  );
}

/** A line in a list. It dims instead of shrinking, because a full-width line that shrinks looks broken. */
export const Row = ({ style, ...p }: P) => <Pressable {...p} pressRetentionOffset={16} style={({ pressed }) => [style, pressed && { opacity: 0.55 }]} />;

/** Eases something in once. Kept for rare moments, such as finishing a workout. */
export function Enter({ children, order = 0, style }: { children: React.ReactNode; order?: number; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const entering = useMemo(() => (still ? FadeIn.duration(200) : FadeInDown.duration(280).delay(order * 50).easing(Easing.bezier(0.23, 1, 0.32, 1))), [still, order]);
  return <Animated.View entering={entering} style={style}>{children}</Animated.View>;
}
export { Animated };
