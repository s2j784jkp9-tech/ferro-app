import type { Weight } from '../food/types';
import type { RecoveryData } from '../recovery/types';

export type Kind = 'swim' | 'run' | 'walk';

/** Part of a session: 100 m in the pool, 1 km on land. The last one can be shorter. */
export type Split = { m: number; s: number };

/** One swim, run or walk, worked out from what Apple Health recorded. */
export type Session = {
  id: string;
  kind: Kind;
  startedAt: number;
  endedAt: number;
  /** Time on the clock, without pauses you made on the watch. */
  seconds: number;
  /** Swims only: time spent swimming, without rests at the wall. */
  moving: number | null;
  metres: number;
  hr: number | null;
  hrMax: number | null;
  climb: number | null;
  strokes: number | null;
  pool: number | null;
  splits: Split[];
  /** Seconds in heart rate zones 1 to 5. */
  zones: number[] | null;
  /** The shape of the route in metres east and south of its middle. It holds no location. */
  route: [number, number][] | null;
};

/** A workout as Apple Health stores it, ready for buildSession. */
export type RawWorkout = {
  id: string;
  sport: 'swimming' | 'running' | 'walking';
  start: number;
  end: number;
  seconds: number;
  metres: number | null;
  hr: number | null;
  hrMax: number | null;
  climb: number | null;
  strokes: number | null;
  pool: number | null;
  /** Pool lengths. */
  laps: { start: number; end: number }[];
  /** Apple's distance markers. Kilometres and miles arrive mixed together. */
  segments: { start: number; end: number }[];
  heart: { t: number; bpm: number }[] | null;
  path: { lat: number; lon: number }[] | null;
};

/** Pairs of heart rate and seconds spent at it. */
export type Beats = [number, number][];

/** Everything the app takes from Apple Health. */
export type HealthData = {
  /** Newest first. */
  sessions: Session[];
  /** Highest heart rate seen, which the zones are based on. */
  topHr: number;
  body: RecoveryData;
  weights: Weight[];
};
