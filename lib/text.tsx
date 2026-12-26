import React from 'react';
import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { C, F } from './theme';

type TP = TextProps & { size?: number; color?: string; f?: keyof typeof F; style?: StyleProp<TextStyle> };
/** Text in the app's fonts. It follows the iPhone's text size, up to the point where tables stop fitting. */
export const T = ({ size = 16, color = C.text, f = 'body', style, ...p }: TP) => (
  <Text maxFontSizeMultiplier={1.4} {...p} style={[{ fontSize: size, lineHeight: Math.round(size * (f === 'display' ? 1.12 : 1.35)), color, fontFamily: F[f], fontVariant: ['tabular-nums'] }, f === 'display' && { letterSpacing: -size * 0.02 }, style]} />
);
