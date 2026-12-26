import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { useSQLiteContext } from 'expo-sqlite';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { addTicks, liveWorkout } from './core/live';
import type { Draft, Exercise } from './core/types';
import * as db from './db';
import { forgetKey, hasKey, needsKey, saveKey } from './device';
import { useHealth, type Health } from './health';
import { joinWeights } from './health/apple';
import type { Session } from './health/types';
import { byDate } from './plan/state';
import { DEFAULTS, type Settings, type Shifts } from './plan/types';
import { entries, type Entry } from './core/calendar';
import type { RecoveryData } from './recovery/types';
import { canLive, forgetWaiting, onWaiting, showLive, waiting } from './live';
import { answered, type Done } from './plan/remind';
import { useReminders, useRestAlert } from './notify';

Notifications.setNotificationHandler({
  // While the app is open the timer on screen is enough, so only the sound plays. Reminders still show.
  handleNotification: async (n) => { const show = n.request.content.data?.kind === 'plan'; return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: true, shouldSetBadge: false }; },
});

type Store = db.AllData & {
  find: (id: string) => Exercise | undefined;
  /** Swims, runs and walks, newest first. */
  sessions: Session[];
  topHr: number;
  body: RecoveryData;
  /** The link to Apple Health. */
  health: Health;
  /** Photo and text estimates. `on` once they can be used. */
  ai: { on: boolean; connect: (key: string) => Promise<void>; disconnect: () => Promise<void> };
  settings: Settings;
  shifts: Shifts;
  /** Everything trained, with the day it was done. */
  log: (Entry & { day: string })[];
  /** Saves one of the small records and shows it at once. */
  saveDoc: (key: string, value: unknown) => Promise<void>;
  /** Reads everything again after a change to the database. */
  reload: () => Promise<void>;
  /** Changes the workout in progress and saves it. */
  edit: (f: (d: Draft) => Draft) => void;
  setDraft: (d: Draft | null) => void;
};
const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore needs StoreProvider');
  return s;
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const sql = useSQLiteContext();
  const [data, setData] = useState<db.AllData | null>(null);
  const health = useHealth();
  const [aiOn, setAiOn] = useState(!needsKey);
  useEffect(() => { if (needsKey) hasKey().then(setAiOn).catch((e) => console.warn('Could not check for the key', e)); }, []);
  const ai = useMemo(() => ({ on: aiOn, connect: async (key: string) => { await saveKey(key); setAiOn(true); }, disconnect: async () => { await forgetKey(); setAiOn(false); } }), [aiOn]);
  const loaded = useRef(false);
  const reload = useCallback(async () => {
    const fresh = await db.loadAll(sql);
    // The copy in memory is the latest one once the app is running.
    setData((x) => (x ? { ...fresh, draft: x.draft } : fresh));
    loaded.current = true;
  }, [sql]);
  useEffect(() => { reload(); }, [reload]);
  const saveDoc = useCallback(async (key: string, value: unknown) => {
    setData((x) => x && { ...x, docs: { ...x.docs, [key]: value } });
    try { await db.saveDoc(sql, key, value); } catch (e) { console.warn('That change was not saved', e); }
  }, [sql]);

  const draft = data?.draft ?? null;
  const setDraft = useCallback((d: Draft | null) => setData((x) => x && { ...x, draft: d }), []);
  const edit = useCallback((f: (d: Draft) => Draft) => setData((x) => (x?.draft ? { ...x, draft: f(x.draft) } : x)), []);

  // Saves run one after another so an older version can never land last.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  useEffect(() => {
    if (!loaded.current) return;
    const ticks = fromLock.current.splice(0);
    queue.current = queue.current.then(() => db.saveDraft(sql, draft)).then(() => forgetWaiting(ticks, [])).catch((e) => console.warn('Could not save the workout in progress', e));
  }, [sql, draft]);

  // Sets ticked on the lock screen, and reminders answered with Done, are read when the app opens or while it is running.
  const latest = useRef(data), fromLock = useRef<string[]>([]);
  latest.current = data;
  const collect = useCallback(async () => {
    const x = latest.current, { ticks, dones } = waiting();
    if (!x || (!ticks.length && !dones.length)) return;
    if (x.draft && addTicks(x.draft, ticks) !== x.draft) {
      fromLock.current.push(...ticks.map((t) => t.set));
      setData((y) => (y?.draft ? { ...y, draft: addTicks(y.draft, ticks) } : y));
    } else forgetWaiting(ticks.map((t) => t.set), []);
    try {
      const docs = answered(x.docs, dones.map((d) => JSON.parse(d) as Done));
      if (Object.keys(docs).length) setData((y) => y && { ...y, docs: { ...y.docs, ...docs } });
      for (const [k, v] of Object.entries(docs)) await db.saveDoc(sql, k, v);
      forgetWaiting([], dones);
    } catch (e) { console.warn('A reminder answered with Done was not saved', e); }
  }, [sql]);
  const ready = !!data;
  useEffect(() => {
    if (!ready || !canLive) return;
    collect();
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') collect(); }), lock = onWaiting(collect);
    return () => { app.remove(); lock?.remove(); };
  }, [ready, collect]);

  // Typing a weight changes the workout on every key, so the lock screen waits for a pause, or for you to leave the app.
  const known = data?.exercises;
  useEffect(() => {
    if (!known || !canLive) return;
    if (!draft) return showLive(null);
    let sent = false;
    const send = () => { if (sent) return; sent = true; const map = new Map(known.map((e) => [e.id, e])); showLive(liveWorkout(draft, (id) => map.get(id))); };
    const t = setTimeout(send, 300), sub = AppState.addEventListener('change', (s) => { if (s !== 'active') send(); });
    return () => { clearTimeout(t); sub.remove(); };
  }, [draft, known]);

  useRestAlert(draft?.restEndsAt ?? null);

  const value = useMemo(() => {
    if (!data) return null;
    const map = new Map(data.exercises.map((e) => [e.id, e]));
    const kept = data.docs.settings as Partial<Settings> | undefined;
    return {
      ...data, ...health.data, health, ai, weights: joinWeights(data.weights, health.data.weights), find: (id: string) => map.get(id), reload, edit, setDraft, saveDoc,
      settings: { ...DEFAULTS, ...kept }, shifts: (data.docs.shifts as Shifts | undefined) ?? {}, log: byDate(entries(data.workouts, health.data.sessions)),
    };
  }, [data, health, ai, reload, edit, setDraft, saveDoc]);
  useReminders(value);
  useEffect(() => { if (value) SplashScreen.hideAsync().catch(() => {}); }, [!value]);
  return value && <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Current time, refreshed while `on` is true. */
export function useNow(on: boolean, every = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [on, every]);
  return now;
}

/** Hands the exercise chosen on the picker page back to whoever opened it. */
let onPick: ((id: string) => void) | null = null;
export const askForExercise = (f: (id: string) => void) => { onPick = f; };
export const picked = (id: string) => { const f = onPick; onPick = null; f?.(id); };
