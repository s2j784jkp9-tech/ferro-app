/** One night, filed under the day you woke up. Times are ISO, lengths are seconds. */
export type Night = { day: string; start: string; end: string; asleep: number; deep: number; rem: number; core: number; awake: number };
/** Heart rate variability (Apple's SDNN, in ms), resting heart rate and VO2 max for a day. */
export type BodyDay = { day: string; hrv: number | null; rhr: number | null; vo2: number | null };
export type RecoveryData = { nights: Night[]; days: BodyDay[] };
