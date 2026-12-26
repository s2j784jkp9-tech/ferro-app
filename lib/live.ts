import { requireOptionalNativeModule } from 'expo';
import type { LiveTick, LiveWorkout } from './core/live';

type Waiting = { ticks: LiveTick[]; dones: string[] };
type Native = {
  show: (json: string) => Promise<void>;
  end: () => Promise<void>;
  rest: (end: number | null) => Promise<void>;
  waiting: () => Waiting;
  forget: (ticks: string[], dones: string[]) => void;
  addListener: (name: 'onWaiting', f: () => void) => { remove: () => void };
};
/** The iPhone code in modules/ferro-live. Expo Go does not have it, so everything here does nothing there. */
const native = requireOptionalNativeModule<Native>('FerroLive');

export const canLive = !!native;
let queue: Promise<unknown> = Promise.resolve();
const run = (f: () => Promise<void> | undefined) => { queue = queue.then(f).catch((e) => console.warn('The lock screen workout was not updated', e)); };

/** Shows a workout on the lock screen, or takes it off. */
export const showLive = (w: LiveWorkout | null) => run(() => (w ? native?.show(JSON.stringify(w)) : native?.end()));
/** Buzzes when a rest ends, even with the phone locked. `null` takes it away. */
export const restBuzz = async (end: number | null) => { await native?.rest(end); };
/** Sets ticked and reminders answered while the app was closed. They wait until `forgetWaiting`, so nothing is lost if saving fails. */
export const waiting = (): Waiting => native?.waiting() ?? { ticks: [], dones: [] };
export const forgetWaiting = (ticks: string[], dones: string[]) => { if (ticks.length || dones.length) native?.forget(ticks, dones); };
export const onWaiting = (f: () => void) => native?.addListener('onWaiting', f);
