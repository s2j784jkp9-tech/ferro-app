import { File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { healthKit } from '../device';
import { EMPTY, isEmpty, READ, readAll, toData, type HealthKit, type Keep, type Progress } from './apple';
import { saved } from './snapshot';
import type { HealthData } from './types';

/**
 * `saved`: Apple Health cannot be read here, so the saved copy shows. `ask`: it can, once you allow it.
 * `on`: connected. `empty`: connected, but nothing came back. iPhone never says whether that is because access is off.
 */
export type HealthStatus = 'saved' | 'ask' | 'on' | 'empty';
export type Health = {
  data: HealthData;
  status: HealthStatus | null;
  /** While it reads. */
  progress: Progress | null;
  readAt: number;
  connect: () => Promise<boolean>;
  /** `all` forgets what was read before and starts again. */
  refresh: (all?: boolean) => Promise<void>;
};

const NOTHING: HealthData = { sessions: [], topHr: 0, body: { nights: [], days: [] }, weights: [] };
const ALLOWED = 2;

// Kept in the cache folder on purpose: it can always be read again, and it stays out of iCloud backups.
const file = () => new File(Paths.cache, 'health.json');
async function load(): Promise<Keep> {
  try { const f = file(); if (f.exists) { const k = JSON.parse(await f.text()); if (k?.v === EMPTY.v) return k; } } catch (e) { console.warn('Reading Apple Health from the start', e); }
  return EMPTY;
}
async function save(k: Keep) {
  try { const f = file(); if (!f.exists) f.create(); await f.write(JSON.stringify(k)); } catch (e) { console.warn('Could not keep a copy of the health readings', e); }
}

export function useHealth(): Health {
  const [keep, setKeep] = useState<Keep | null>(null);
  const [status, setStatus] = useState<HealthStatus | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const kit = useRef<HealthKit | null>(null), last = useRef<Keep>(EMPTY), busy = useRef<Promise<void> | null>(null);

  const allowed = async () => (await kit.current!.getRequestStatusForAuthorization({ toRead: READ })) === ALLOWED;
  const refresh = useCallback((all = false) => {
    if (busy.current) return busy.current;
    const run = async () => {
      if (!kit.current || !(await allowed())) return;
      setProgress({ done: 0, total: 0 });
      const k = await readAll(kit.current, all ? EMPTY : last.current, Date.now(), setProgress, save);
      last.current = k;
      setKeep(k);
      setStatus(isEmpty(k) ? 'empty' : 'on');
    };
    busy.current = run().catch((e) => console.warn('Could not read Apple Health', e)).finally(() => { busy.current = null; setProgress(null); });
    return busy.current;
  }, []);
  const connect = useCallback(async () => {
    if (!kit.current) return false;
    await kit.current.requestAuthorization({ toRead: READ });
    // Closing Apple's screen without an answer leaves it to be asked again.
    if (!(await allowed())) return false;
    refresh();
    return true;
  }, [refresh]);

  useEffect(() => {
    let later: ReturnType<typeof setTimeout> | undefined, off = false;
    // The watch often sends a workout a few seconds after you open the phone, so it looks twice.
    const look = () => { clearTimeout(later); refresh(); later = setTimeout(refresh, 30000); };
    (async () => {
      try {
        kit.current = await healthKit();
        if (!kit.current) return setStatus('saved');
        if (!(await allowed())) return setStatus('ask');
        last.current = await load();
        if (!isEmpty(last.current)) { setKeep(last.current); setStatus('on'); }
        if (!off) look();
      } catch (e) { console.warn('Apple Health is not available', e); setStatus('saved'); }
    })();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') look(); });
    return () => { off = true; clearTimeout(later); sub.remove(); };
  }, [refresh]);

  const data = useMemo(() => (status === 'on' && keep ? toData(keep) : status ? saved : NOTHING), [status, keep]);
  return useMemo(() => ({ data, status, progress, readAt: keep?.readAt ?? 0, connect, refresh }), [data, status, progress, keep, connect, refresh]);
}
