import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { Detail, Hero } from '../../lib/cardio';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';
import { Card, Screen, T } from '../../lib/ui';

const TITLE = { swim: 'Swim', run: 'Run', walk: 'Walk' };

export default function SessionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const s = useStore().sessions.find((x) => x.id === id);
  if (!s) return <Screen title="Session" onBack={() => router.back()}><T color={C.muted}>This session is no longer here.</T></Screen>;
  const more: [string, string][] = [];
  if (s.hrMax) more.push([`${s.hrMax} bpm`, 'highest heart rate']);
  if (s.climb && s.kind !== 'swim') more.push([`${s.climb} m`, 'climbed']);
  if (s.strokes && s.pool) more.push([String(Math.round(s.strokes / (s.metres / s.pool))), `strokes per ${s.pool} m`]);
  return (
    <Screen title={TITLE[s.kind]} onBack={() => router.back()}>
      <Hero s={s} />
      <Detail s={s} />
      {more.length > 0 && <Card style={{ flexDirection: 'row', gap: 12 }}>{more.map(([a, b]) => <View key={b} style={{ flex: 1 }}><T f="medium" size={16}>{a}</T><T size={14} color={C.muted}>{b}</T></View>)}</Card>}
    </Screen>
  );
}
