import React from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { feel } from './feel';
import { Press, Row } from './motion';
import { T } from './text';
import { C, F } from './theme';

export { Enter, Press, Row } from './motion';
export { Sheet } from './sheet';
export { T } from './text';
/** The last real value, so a panel can keep showing it while it closes. */
export function useKept<V>(v: V | null): V | null {
  const last = React.useRef(v);
  if (v !== null) last.current = v;
  return last.current;
}

const ICONS = {
  home: 'M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z', heart: 'M12 20C5 15.5 3 11.5 3 8.7A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 9 1.7c0 2.8-2 6.8-9 11.300z', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0zM7 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0z',
  food: 'M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 12.5V21M17 21V3c-2 2-2.5 5-2.5 9H17', camera: 'M4 8h3l2-3h6l2 3h3v11H4zM8.5 13a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0z', pen: 'M5 19l1-4L16.5 4.5l3 3L9 18z', barcode: 'M4 6v12M8 6v12M11 6v12M15 6v12M17.5 6v12M20.5 6v12',
  back: 'M15 5l-7 7 7 7', tick: 'M5 12.5l4.5 4.5 9-10.5', more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  mic: 'M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M9 21h6', stop: 'M7 7h10v10H7z',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', close: 'M6 6l12 12M18 6L6 18', gym: 'M3 9v6M6 6.5v11M18 6.5v11M21 9v6M6 12h12', cardio: 'M3 12h4l3-7 4 14 3-7h4', search: 'M11 4.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM16 16l4.5 4.5',
  save: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14', chevron: 'M9 5l7 7-7 7', trophy: 'M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.2 4.5 3.7 4.8M16 6h3.500c0 3-1.2 4.500-3.700 4.800M12 14v4M8.500 20h7',
};
export type IconName = keyof typeof ICONS;
export const Icon = ({ name, size = 24, color = C.text, width = 1.75 }: { name: IconName; size?: number; color?: string; width?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d={ICONS[name]} stroke={color} strokeWidth={name === 'more' ? 3 : width} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

/** A page with an optional back button. Everything scrolls except the header and footer. */
export function Screen({ title, sub, onBack, right, footer, bar, children, scroll = true, lock, pad = 20, lines = 1 }: { /** Holds the page still while something on it is dragged. */ lock?: boolean; lines?: number; title: string; sub?: string; onBack?: () => void; right?: React.ReactNode; footer?: React.ReactNode; /** The floating tab bar. */ bar?: React.ReactNode; children: React.ReactNode; scroll?: boolean; pad?: number }) {
  const inset = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[s.header, { paddingTop: inset.top + 8, paddingLeft: onBack ? 8 : 20 }]}>
        {onBack && <IconButton name="back" label="Back" onPress={onBack} />}
        <View style={{ flex: 1 }}>
          <T f="display" size={onBack ? 24 : 32} numberOfLines={lines} accessibilityRole="header">{title}</T>
          {!!sub && <T size={14} color={C.muted}>{sub}</T>}
        </View>
        {right}
      </View>
      {scroll ? (
        <ScrollView scrollEnabled={!lock} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: bar ? inset.bottom + BAR_SPACE + 8 : footer ? 20 : inset.bottom + 24, gap: 16 }}>{children}</ScrollView>
      ) : <View style={{ flex: 1, paddingHorizontal: pad, gap: 16 }}>{children}</View>}
      {footer}
      {bar}
    </KeyboardAvoidingView>
  );
}

const press = (style: StyleProp<ViewStyle>) => ({ pressed }: { pressed: boolean }) => [style, pressed && { opacity: 0.7 }];

export const IconButton = ({ name, label, onPress, color, size = 24, disabled }: { name: IconName; label: string; onPress: () => void; color?: string; size?: number; disabled?: boolean }) => (
  <Press to={0.9} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[s.icon, disabled && { opacity: 0.3 }]}><Icon name={name} color={color} size={size} /></Press>
);

type Kind = 'primary' | 'light' | 'quiet' | 'plain' | 'dark' | 'outline' | 'danger';
const LOOK: Record<Kind, { bg: string; fg: string; border?: string }> = {
  primary: { bg: C.gym, fg: C.dark }, quiet: { bg: C.raised, fg: C.text }, plain: { bg: 'transparent', fg: C.gym },
  light: { bg: C.text, fg: C.dark }, dark: { bg: C.dark, fg: C.text }, outline: { bg: C.button, fg: C.text }, danger: { bg: 'transparent', fg: C.bad },
};
export const Btn = ({ title, onPress, kind = 'primary', style, disabled, label, color }: { color?: string; title: string; onPress: () => void; kind?: Kind; style?: StyleProp<ViewStyle>; disabled?: boolean; label?: string }) => (
  <Press accessibilityRole="button" accessibilityLabel={label ?? title} disabled={disabled} onPress={onPress}
    style={[s.btn, { backgroundColor: kind === 'primary' && color ? color : LOOK[kind].bg }, !!LOOK[kind].border && { borderWidth: 1, borderColor: LOOK[kind].border }, disabled && { opacity: 0.4 }, style]}>
    <T f="bold" size={16} color={kind === 'plain' && color ? color : LOOK[kind].fg} numberOfLines={1}>{title}</T>
  </Press>
);

export const Card = ({ children, style, onPress, label, row }: { row?: boolean; children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; label?: string }) =>
  onPress && row ? <Row accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.card, s.row, style]}>{children}</Row>
    : onPress ? <Press to={0.98} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[s.card, style]}>{children}</Press> : <View style={[s.card, style]}>{children}</View>;

export function Segments<K extends string>({ items, value, onChange }: { items: { key: K; label: string; color?: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 4, padding: 4, borderRadius: 12, backgroundColor: C.card }}>
      {items.map((i) => {
        const on = i.key === value;
        return <Pressable key={i.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { if (!on) feel.step(); onChange(i.key); }} style={press([s.seg, { backgroundColor: on ? C.button : C.card }])}><T f="medium" color={on ? C.text : C.muted}>{i.label}</T></Pressable>;
      })}
    </View>
  );
}

export const Field = (p: React.ComponentProps<typeof TextInput>) => <TextInput placeholderTextColor={C.muted} selectionColor={C.gym} keyboardAppearance="dark" {...p} style={[s.field, p.style]} />;

/** Room to leave under a page that has the floating tab bar over it. */
export const BAR_SPACE = 104;

/** The main sections, in a pill that floats over the page. Switching is instant, because it happens all day. */
export function TabBar<K extends string>({ items, value, onChange }: { items: { key: K; label: string; icon: IconName; color: string }[]; value: K; onChange: (k: K) => void }) {
  const inset = useSafeAreaInsets(), w = useWindowDimensions().width, h = inset.bottom + BAR_SPACE;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: h, justifyContent: 'flex-end' }}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width={w} height={h}><Defs><LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={C.bg} stopOpacity="0" /><Stop offset="0.35" stopColor={C.bg} stopOpacity="0.6" /><Stop offset="0.8" stopColor={C.bg} stopOpacity="1" /></LinearGradient></Defs><Rect x={0} y={0} width={w} height={h} fill="url(#fade)" /></Svg>
      </View>
      <View style={{ marginHorizontal: 16, marginBottom: Math.max(12, inset.bottom - 8), height: 64, borderRadius: 32, padding: 4, flexDirection: 'row', backgroundColor: C.raised, borderWidth: 1, borderColor: C.button, boxShadow: '0 8px 24px rgba(0,0,0,0.4)' }}>
        {items.map((i) => {
          const on = i.key === value, color = on ? i.color : C.muted;
          return <Pressable key={i.key} accessibilityRole="tab" accessibilityLabel={`${i.label} section`} accessibilityState={{ selected: on }} onPress={() => onChange(i.key)} style={press({ flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: on ? C.button : C.raised })}><Icon name={i.icon} color={color} /><T size={w < 350 ? 11 : 12} f="medium" maxFontSizeMultiplier={1.1} numberOfLines={1} color={on ? C.text : C.muted}>{i.label}</T></Pressable>;
        })}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 16, paddingBottom: 12, minHeight: 56 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  btn: { minHeight: 48, borderRadius: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16 },
  row: { backgroundColor: 'transparent', borderRadius: 0, paddingHorizontal: 0, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line, flexDirection: 'row', alignItems: 'center', gap: 12 },
  seg: { flex: 1, height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  field: { minHeight: 48, borderRadius: 12, backgroundColor: C.card, color: C.text, paddingHorizontal: 16, fontSize: 16, fontFamily: F.medium },
});

/** A number with minus and plus buttons. */
export const Stepper = ({ label, sub, value, show, min, max, step = 1, color = C.text, onChange }: { label: string; sub?: string; value: number; show?: string; min: number; max: number; step?: number; color?: string; onChange: (n: number) => void }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52 }}>
    <View style={{ flex: 1 }}><T f="medium">{label}</T>{!!sub && <T size={14} color={C.muted}>{sub}</T>}</View>
    <IconButton name="minus" label={`${label}, less`} color={color} disabled={value <= min} onPress={() => { feel.step(); onChange(Math.max(min, value - step)); }} />
    <T f="medium" style={{ minWidth: 36, textAlign: 'center' }}>{show ?? String(value)}</T>
    <IconButton name="plus" label={`${label}, more`} color={color} disabled={value >= max} onPress={() => { feel.step(); onChange(Math.min(max, value + step)); }} />
  </View>
);

/** A round tick you can tap. */
export const Tick = ({ on, label, color, onPress }: { on: boolean; label: string; color: string; onPress: () => void }) => (
  <Press to={0.9} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={() => { if (!on) feel.tick(); onPress(); }} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? color : 'transparent', borderWidth: 1.5, borderColor: on ? color : C.button }}><Icon name="tick" size={20} width={2.25} color={on ? C.dark : C.muted} /></View>
  </Press>
);

export type LaneState = 'done' | 'next' | 'missed';
/** The stripe that marks a session, like a pool lane line: broken while it is still to come, solid once it is done. */
export const Lane = ({ color, state, across, tall }: { color: string; state: LaneState; across?: boolean; tall?: number }) => (
  <View style={{ [across ? 'height' : 'width']: 4, height: across ? 4 : tall, alignSelf: tall ? 'center' : 'stretch', flexDirection: across ? 'row' : 'column', gap: 4 }}>
    {(state === 'done' ? [0] : [0, 1, 2]).map((i) => <View key={i} style={{ flex: 1, borderRadius: 2, backgroundColor: state === 'missed' ? C.button : color }} />)}
  </View>
);

/** A suggestion that waits for your answer. */
export const Offer = ({ title, text, yes, onYes, no, onNo }: { title: string; text: string; yes: string; onYes: () => void; no?: string; onNo?: () => void }) => (
  <View style={{ backgroundColor: C.raised, borderRadius: 16, padding: 16, gap: 16 }}>
    <View style={{ gap: 4 }}><T f="display" size={20}>{title}</T><T color={C.muted}>{text}</T></View>
    <View style={{ flexDirection: 'row', gap: 8 }}><Btn kind="light" title={yes} style={{ flex: 1 }} onPress={onYes} />{no && onNo && <Btn kind="outline" title={no} style={{ flex: 1 }} onPress={onNo} />}</View>
  </View>
);
