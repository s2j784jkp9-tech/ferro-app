import { CameraView, useCameraPermissions } from 'expo-camera';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { dayKey } from '../../lib/core/calendar';
import { num, uid } from '../../lib/core/util';
import { addFood } from '../../lib/db';
import { lookUp } from '../../lib/food/barcode';
import { resize } from '../../lib/food/math';
import type { Item, Meal } from '../../lib/food/types';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';
import { Btn, Field, Screen, T } from '../../lib/ui';

export default function Scan() {
  const p = useLocalSearchParams<{ day?: string; meal?: string }>();
  const router = useRouter();
  const sql = useSQLiteContext();
  const { reload } = useStore();
  const [allowed, ask] = useCameraPermissions();
  const [item, setItem] = useState<Item | null>(null);
  const [grams, setGrams] = useState('');
  const [note, setNote] = useState('');
  const busy = useRef(false);
  const meal = (p.meal as Meal) ?? 'Snacks';
  const seen = async (code: string) => {
    if (busy.current) return;
    busy.current = true; setNote('Looking it up…');
    try { const x = await lookUp(code); setItem(x); setGrams(num(x.grams!)); setNote(''); }
    catch (e) { setNote(e instanceof Error ? e.message : 'That did not work. Try again.'); setTimeout(() => { busy.current = false; }, 2500); }
  };
  const now = item && Number(grams) > 0 ? resize(item, Number(grams)) : null;
  return (
    <Screen title="Scan a barcode" onBack={() => router.back()}>
      {item ? (
        <>
          <T f="display" size={24}>{item.name}</T>
          <T color={C.muted}>{now ? `${now.kcal} kcal, ${num(now.protein)} g protein, ${num(now.carbs)} g carbs, ${num(now.fat)} g fat` : 'Enter an amount.'}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><T f="medium" size={16} style={{ flex: 1 }}>Amount in grams</T><Field value={grams} onChangeText={(x) => setGrams(x.replace(/[^0-9.]/g, ''))} accessibilityLabel="Amount in grams" keyboardType="decimal-pad" selectTextOnFocus style={{ width: 90, textAlign: 'center' }} /></View>
          <Btn color={C.food} title={`Add to ${meal.toLowerCase()}`} disabled={!now} onPress={async () => { await addFood(sql, [{ ...now!, id: uid(), day: p.day ?? dayKey(Date.now()), meal, at: Date.now() }]); await reload(); router.dismissTo('/'); }} />
          <Btn kind="quiet" title="Scan another" onPress={() => { setItem(null); busy.current = false; }} />
          <T size={14} color={C.muted}>From Open Food Facts, which anyone can edit. Check it against the packet.</T>
        </>
      ) : allowed?.granted ? (
        <><View style={{ height: 320, borderRadius: 16, overflow: 'hidden', backgroundColor: C.card }}><CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }} onBarcodeScanned={(r) => seen(r.data)} /></View><T color={C.muted}>{note || 'Point the camera at the barcode.'}</T></>
      ) : <><T>Scanning needs the camera.</T><Btn color={C.food} title="Allow the camera" onPress={ask} /></>}
    </Screen>
  );
}
