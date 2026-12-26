import { isRunningInExpoGo } from 'expo';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as SecureStore from 'expo-secure-store';
import { answer, API, headers, keyProblem, MODEL, pickRequest, problem, request } from './food/claude';
import { readEstimate } from './food/estimate';
import { applyPicks, guesses, readPicks, shortlist } from './food/match';
import type { Estimate, Photo } from './food/types';
import type { HealthKit } from './health/apple';
import type { CalendarEvent } from './plan/shifts';

/** Barcodes need the phone's own camera view. */
export const canScan = true;
/** Estimates here use your own Anthropic key, which stays in the iPhone's Keychain. */
export const needsKey = true;
const KEY = 'anthropic-key';

export const hasKey = async () => !!(await SecureStore.getItemAsync(KEY));
export const forgetKey = () => SecureStore.deleteItemAsync(KEY);

/** Checks the key with Anthropic, which costs nothing, then keeps it. */
export async function saveKey(typed: string): Promise<void> {
  const key = typed.trim(), bad = keyProblem(key);
  if (bad) throw new Error(bad);
  await call(`/models/${MODEL}`, key);
  await SecureStore.setItemAsync(KEY, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

async function call(path: string, key: string, body?: unknown, signal?: AbortSignal): Promise<any> {
  const ctl = new AbortController(), stop = () => ctl.abort(), timer = setTimeout(stop, 90000);
  if (signal?.aborted) stop();
  signal?.addEventListener('abort', stop);
  try {
    let r: Response;
    try { r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: headers(key), body: body ? JSON.stringify(body) : undefined, signal: ctl.signal }); }
    catch { throw new Error(ctl.signal.aborted ? 'That took too long. Try again.' : 'Ferro could not reach Claude. Check your internet connection.'); }
    const reply = await r.json().catch(() => null);
    if (r.ok) return reply;
    console.warn('Claude said no', r.status, reply?.error?.type);
    throw new Error(problem(r.status, reply));
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', stop); }
}

/** A smaller copy of the photo. Making it also drops the place the photo was taken. */
async function shrink(p: Photo): Promise<string> {
  try {
    const wide = (p.width ?? 1) >= (p.height ?? 0), long = Math.max(p.width ?? 0, p.height ?? 0), edit = ImageManipulator.manipulate(p.uri);
    if (!long || long > 1280) edit.resize(wide ? { width: 1280 } : { height: 1280 });
    const { base64 } = await (await edit.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
    if (base64) return base64;
  } catch (e) { console.warn('Could not prepare the photo', e); }
  throw new Error('That photo could not be read. Try another one.');
}

export async function estimate(text: string, photo: Photo | null, signal?: AbortSignal): Promise<Estimate> {
  const key = await SecureStore.getItemAsync(KEY);
  if (!key) throw new Error('Add your Anthropic key in Settings first.');
  const found = readEstimate(answer(await call('/messages', key, request(text, photo ? await shrink(photo) : null), signal)));
  const foods = guesses(found), options = foods.map(shortlist);
  try { return applyPicks(found, readPicks(answer(await call('/messages', key, pickRequest(foods, options), signal)), options)); }
  // The meal can still be logged with the estimates, and each food matched by hand.
  catch (e) { if (signal?.aborted) throw e; console.warn('Could not match the foods', e); return applyPicks(found, []); }
}

/** Reminders come from the phone itself, so they work with the app closed. */
export const canRemind = true;
/** The calendar needs the installed app. In Expo Go this explains that instead. */
export const canReadCalendar = true;

/** Every event in the iPhone calendar between two dates. Google Calendar is included once it is added to the iPhone. */
export async function readCalendar(from: Date, to: Date): Promise<CalendarEvent[]> {
  if (isRunningInExpoGo()) throw new Error('Reading your calendar needs the installed app. Tap each day to set your shifts for now.');
  const cal = await import('expo-calendar');
  if (!(await cal.requestCalendarPermissions()).granted) throw new Error('Allow calendar access in Settings to read your shifts.');
  const calendars = await cal.getCalendars(cal.EntityTypes.EVENT), names = new Map(calendars.map((c) => [c.id, c.title]));
  if (!calendars.length) return [];
  const events = await cal.listEvents(calendars, from, to);
  return events.map((e) => ({ title: e.title ?? '', start: new Date(e.startDate), end: new Date(e.endDate), allDay: !!e.allDay, calendar: names.get(e.calendarId) ?? '' }));
}

/** Apple Health, or null where it cannot be read. Expo Go must never load the library, because that stops the app. */
export async function healthKit(): Promise<HealthKit | null> {
  if (isRunningInExpoGo()) return null;
  const kit = await import('@kingstinct/react-native-healthkit');
  return kit.isHealthDataAvailable() ? kit : null;
}

/** Speaking needs the installed app, because Expo Go does not have the library. */
export const canSpeak = !isRunningInExpoGo();

/** Turns speech into words until you stop it. `onText` gets everything said so far. Returns a way to stop, which still hands over the last words. */
export async function listen(on: { text: (said: string) => void; end: (problem?: string) => void }): Promise<{ stop: () => void; cancel: () => void }> {
  const { ExpoSpeechRecognitionModule: mic } = await import('expo-speech-recognition');
  if (!(await mic.requestPermissionsAsync()).granted) throw new Error('Allow the microphone and speech recognition for Ferro in the iPhone Settings app.');
  let said = '', now = '', problem: string | undefined, over = false, stopped = false, local = mic.supportsOnDeviceRecognition();
  const all = () => [said, now].filter(Boolean).join(' ');
  const begin = () => mic.start({ lang: 'en-AU', interimResults: true, continuous: true, addsPunctuation: true, iosTaskHint: 'dictation', requiresOnDeviceRecognition: local });
  const finish = () => { if (over) return; over = true; subs.forEach((s) => s.remove()); on.end(all() ? undefined : problem); };
  const subs = [
    mic.addListener('result', (e) => {
      now = e.results[0]?.transcript.trim() ?? '';
      // After a pause the phone settles what it heard and starts again from nothing.
      if (e.isFinal) { said = all(); now = ''; }
      on.text(all());
    }),
    mic.addListener('error', (e) => {
      if (e.error === 'aborted') return;
      problem = e.error === 'no-speech' ? 'Nothing was heard. Try again a little closer to the phone.'
        : e.error === 'network' ? 'Speaking needs the internet right now. Check your connection, or type it instead.'
        : e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'Turn on the microphone and speech recognition for Ferro in the iPhone Settings app, and Dictation under General, Keyboard.'
        : 'The microphone stopped. Try again, or type it instead.';
    }),
    mic.addListener('end', () => {
      // Without the Australian English files on the phone, Apple's servers can do it instead.
      if (local && problem && !all() && !stopped) { local = false; problem = undefined; try { begin(); return; } catch (e) { console.warn('Could not start listening', e); } }
      finish();
    }),
  ];
  begin();
  return { stop: () => { stopped = true; mic.stop(); }, cancel: () => { over = true; subs.forEach((s) => s.remove()); mic.abort(); } };
}
