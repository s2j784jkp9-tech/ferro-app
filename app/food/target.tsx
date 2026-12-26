import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { View } from 'react-native';
import { dayKey } from '../../lib/core/calendar';
import { num } from '../../lib/core/util';
import { savePlan, saveWeight } from '../../lib/db';
import { FLOOR, macros, makeTarget } from '../../lib/food/math';
import { Chip, noon } from '../../lib/food/screen';
import type { Carbs, Plan, Profile } from '../../lib/food/types';
import { useStore } from '../../lib/store';
import { C } from '../../lib/theme';
import { Btn, Card, Field, IconButton, Screen, T } from '../../lib/ui';

const ACTIVITY: { v: Profile['activity']; label: string }[] = [{ v: 1.35, label: 'Mostly sitting, little training' }, { v: 1.5, label: 'Mostly sitting, training most days' }, { v: 1.65, label: 'On my feet at work, training most days' }];
const CARBS: { v: Carbs; label: string }[] = [{ v: 'balanced', label: 'Balanced' }, { v: 'lower', label: 'Lower' }, { v: 'low', label: 'Low' }];
const nice = (day: string) => new Date(noon(day)).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
const n0 = (x: number) => Math.round(x).toLocaleString('en-AU');

export default function Target() {
  const router = useRouter();
  const sql = useSQLiteContext();
  const { plan, weights, reload } = useStore();
  const last = weights[weights.length - 1], old = plan?.profile, today = dayKey(Date.now());
  const [kg, setKg] = useState(last ? num(last.kg) : '');
  const [cm, setCm] = useState(old ? String(old.heightCm) : '');
  const [age, setAge] = useState(old ? String(old.age) : '');
  const [sex, setSex] = useState<Profile['sex'] | null>(old?.sex ?? null);
  const [activity, setActivity] = useState<Profile['activity'] | null>(old?.activity ?? null);
  const [goal, setGoal] = useState(num(old?.goalKg ?? 100));
  const [mine, setMine] = useState<number | null>(plan?.kcal ?? null);
  const [carbs, setCarbs] = useState<Carbs>(old?.carbs ?? 'balanced');
  const w = Number(kg), h = Number(cm), a = Number(age), g = Number(goal);
  const wrong = kg && (w < 35 || w > 350) ? 'Check your weight.' : cm && (h < 120 || h > 230) ? 'Enter your height in centimetres.' : age && (a < 18 || a > 100) ? 'This works for ages 18 to 100.' : goal && (g < 35 || g > 350) ? 'Check your goal weight.' : g && h && g / (h / 100) ** 2 < 18.5 ? 'That goal is below the healthy range for your height.' : '';
  const ready = !wrong && w > 0 && h > 0 && a > 0 && g > 0 && sex && activity;
  const t = ready ? makeTarget({ sex, heightCm: h, age: a, activity, carbs, goalKg: g, goalDay: old?.goalDay ?? '2027-12-31' }, w, today) : null;
  const shown: Plan | null = t ? (mine ? { ...t.plan, ...macros(mine, g, carbs) } : t.plan) : null;
  const box = (label: string, v: string, set: (x: string) => void, unit: string) => (
    <View style={{ flex: 1, gap: 4 }}><T size={14} color={C.muted}>{label}</T><Field value={v} onChangeText={(x) => { setMine(null); set(x.replace(',', '.').replace(/[^0-9.]/g, '')); }} accessibilityLabel={`${label} in ${unit}`} placeholder={unit} keyboardType="decimal-pad" maxLength={5} /></View>
  );
  return (
    <Screen title="Your daily target" onBack={() => router.back()}>
      <View style={{ flexDirection: 'row', gap: 12 }}>{box('Weight', kg, setKg, 'kg')}{box('Height', cm, setCm, 'cm')}</View>
      <View style={{ flexDirection: 'row', gap: 12 }}>{box('Age', age, setAge, 'years')}{box('Goal weight', goal, setGoal, 'kg')}</View>
      <View style={{ gap: 8 }}><T size={14} color={C.muted}>Sex, used in the energy formula</T><View style={{ flexDirection: 'row', gap: 8 }}><Chip color={C.text} label="Male" on={sex === 'male'} onPress={() => { setMine(null); setSex('male'); }} /><Chip color={C.text} label="Female" on={sex === 'female'} onPress={() => { setMine(null); setSex('female'); }} /></View></View>
      <View style={{ gap: 8 }}><T size={14} color={C.muted}>A usual week</T><View style={{ gap: 8 }}>{ACTIVITY.map((x) => <Chip color={C.text} key={x.v} label={x.label} on={activity === x.v} onPress={() => { setMine(null); setActivity(x.v); }} />)}</View></View>
      <View style={{ gap: 8 }}><T size={14} color={C.muted}>Carbs</T><View style={{ flexDirection: 'row', gap: 8 }}>{CARBS.map((x) => <Chip color={C.text} key={x.v} label={x.label} on={carbs === x.v} onPress={() => setCarbs(x.v)} />)}</View></View>
      {!!wrong && <T f="medium" color={C.bad}>{wrong}</T>}
      {t && shown && (
        <>
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <IconButton name="minus" label="50 kcal less" disabled={shown.kcal - 50 < FLOOR[sex!]} onPress={() => setMine(shown.kcal - 50)} />
              <View style={{ alignItems: 'center' }}><T f="display" size={48} color={C.food}>{n0(shown.kcal)}</T><T size={14} color={C.muted}>kcal a day</T></View>
              <IconButton name="plus" label="50 kcal more" disabled={shown.kcal >= 6000} onPress={() => setMine(shown.kcal + 50)} />
            </View>
            <View style={{ flexDirection: 'row' }}>{([['protein', shown.protein], ['carbs', shown.carbs], ['fat', shown.fat]] as const).map(([k, v]) => <View key={k} style={{ flex: 1, alignItems: 'center' }}><T f="medium" size={20}>{v} g</T><T size={14} color={C.muted}>{k}</T></View>)}</View>
          </Card>
          <T color={C.muted}>{`You use about ${n0(t.maintenance)} kcal a day. `}{t.plan.rate ? (mine && mine !== t.plan.kcal ? `You have changed this from the starting estimate of ${n0(t.plan.kcal)}.` : `This aims to lose ${num(t.plan.rate)} kg a week and reach ${num(g)} kg around ${nice(t.reach)}.${t.slower ? ' Getting there by the end of 2027 would mean cutting too hard.' : ''}`) : 'You are at or below your goal, so this keeps you steady.'} It is a starting estimate. After two weeks of logging food and weighing in, the app checks it against your results.</T>
          {carbs !== 'balanced' && <T color={C.muted}>Fewer carbs means more protein and fat for the same calories. Long or hard sessions can feel tougher, so have more of your carbs before long swims and runs.</T>}
          <Btn color={C.food} title="Use this target" onPress={async () => { if (w !== last?.kg) await saveWeight(sql, { day: today, kg: w }); 
            // A new split of the same calories does not restart the weekly check-in.
            await savePlan(sql, plan && plan.kcal === shown.kcal ? { ...shown, setOn: plan.setOn, checkedOn: plan.checkedOn } : shown); await reload(); router.back(); }} />
        </>
      )}
    </Screen>
  );
}
