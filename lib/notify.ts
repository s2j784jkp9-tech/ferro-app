import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { dayKey } from './core/calendar';
import type { Draft } from './core/types';
import { canRemind } from './device';
import { addDays } from './food/math';
import type { FoodEntry } from './food/types';
import { canLive, restBuzz } from './live';
import { reminders, type Reminder } from './plan/remind';
import { takenKey, weekKey, weekOf, type Logged } from './plan/state';
import type { Settings, Shifts, WeekPlan } from './plan/types';
import { mondayOf } from './plan/build';

type State = { settings: Settings; shifts: Shifts; docs: Record<string, unknown>; food: FoodEntry[]; draft: Draft | null; log: Logged[] } | null;

/** Replaces the planned reminders. The rest timer's alert is left alone. */
async function schedule(list: Reminder[]) {
  if (!(await Notifications.getPermissionsAsync()).granted) return;
  const keep = new Set(list.map((r) => r.id));
  // Anything done goes first, in case the app is closed part way through.
  for (const n of await Notifications.getAllScheduledNotificationsAsync()) if (n.content.data?.kind === 'plan' && !keep.has(n.identifier)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  if (canLive) await Notifications.setNotificationCategoryAsync('tickable', [{ identifier: 'done', buttonTitle: 'Done', options: { opensAppToForeground: false } }]);
  for (const r of list) await Notifications.scheduleNotificationAsync({ identifier: r.id, content: { title: r.title, body: r.done && !canLive ? 'Tick it off in Ferro.' : r.body, sound: true, ...(r.done && canLive ? { categoryIdentifier: 'tickable' } : {}), data: { kind: 'plan', ...(r.done ? { done: JSON.stringify(r.done) } : {}) } }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at) } });
}

export function dueReminders(x: NonNullable<State>, now = Date.now()): Reminder[] {
  const today = dayKey(now), monday = mondayOf(today), weeks = [monday, addDays(monday, 7)];
  const items = weeks.flatMap((m) => (x.docs[weekKey(m)] as WeekPlan | undefined)?.items ?? []);
  // A session counts as done once it is logged or ticked. The one you are in the middle of is left alone.
  const open = weeks.flatMap((m) => weekOf(x.docs, x.log, m, today).rows.filter((r) => r.status === 'next' && !(r.item.day === today && x.draft?.routineId && r.item.routineId === x.draft.routineId)).map((r) => ({ ...r.item, monday: m })));
  return reminders({ settings: x.settings, shifts: x.shifts, items, open, today, ate: x.food.some((e) => e.day === today), taken: (day) => (x.docs[takenKey(day)] as string[] | undefined) ?? [], now });
}

let queue: Promise<unknown> = Promise.resolve();
const plan = (list: Reminder[]) => { queue = queue.then(() => schedule(list)).catch((e) => console.warn('Reminders were not set', e)); };

/** Keeps the next week of reminders matched to the plan. Opening the app once a week is enough to keep them coming. */
export function useReminders(x: State) {
  const list = x && canRemind ? dueReminders(x) : [], key = JSON.stringify(list), late = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!canRemind || !x) return;
    const go = () => { clearTimeout(t); late.current = null; plan(list); }, t = setTimeout(go, 1500);
    late.current = go;
    return () => clearTimeout(t);
  }, [key, !x]);
  // Leaving the app straight after a tick must still cancel its reminder.
  useEffect(() => { const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') late.current?.(); }); return () => sub.remove(); }, []);
}

/** Asks to send notifications, then sets them. */
export async function allowReminders(x: NonNullable<State>): Promise<boolean> {
  const ok = (await Notifications.requestPermissionsAsync()).granted;
  if (ok) await schedule(dueReminders(x));
  return ok;
}

let rest: Promise<unknown> = Promise.resolve();
/** Sets the alert for the end of a rest, so it reaches you with the phone locked. The iPhone code owns it, because a lock screen tick sets it too, with Ferro asleep. */
export function useRestAlert(endsAt: number | null) {
  const known = useRef<number | null>(null);
  useEffect(() => {
    rest = rest.then(async () => {
      const left = () => Math.ceil(((endsAt ?? 0) - Date.now()) / 1000), was = known.current;
      known.current = endsAt;
      if (left() < 1) {
        // Only a rest cut short has an alert to take away. After one that ran out, the alert waiting may belong to a newer tick.
        if (was && was > Date.now()) await (canLive ? restBuzz(null) : Notifications.cancelScheduledNotificationAsync('rest-over'));
        return;
      }
      const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
      if (!granted && (!canAskAgain || !(await Notifications.requestPermissionsAsync()).granted)) return;
      if (left() < 1) return;
      if (canLive) await restBuzz(endsAt);
      else await Notifications.scheduleNotificationAsync({ identifier: 'rest-over', content: { title: 'Rest is over', body: 'Time for your next set.', sound: true }, trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: left() } });
    }).catch((e) => console.warn('Rest alert not set', e));
  }, [endsAt]);
}
