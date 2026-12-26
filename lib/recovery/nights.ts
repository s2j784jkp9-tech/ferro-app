import { dayKey } from '../core/calendar';
import type { Night } from './types';

/** One stretch of sleep as Apple Health stores it. */
export type SleepSample = { start: number; end: number; value: number; source: string };

// Apple's codes. 0 is "in bed" and 1 is sleep without a stage, which older watches and some apps record.
const IN_BED = 0, AWAKE = 2, DEEP = 4, REM = 5;
/** Longer than this between two stretches makes them separate sleeps. */
const GAP = 2 * 3600000;

/**
 * One night per day, filed under the day you woke up. After a night shift that is your sleep during the day.
 * Each watch or app is read by itself so the same sleep is never counted twice. Sleep with stages wins, then the longest.
 */
export function nights(samples: SleepSample[]): Night[] {
  const sources = new Map<string, SleepSample[]>();
  for (const s of samples) if (s.value !== IN_BED && s.end > s.start) sources.set(s.source, [...(sources.get(s.source) ?? []), s]);
  const best = new Map<string, Night>();
  for (const list of sources.values()) {
    const blocks: SleepSample[][] = [];
    let end = -Infinity;
    for (const s of list.sort((a, b) => a.start - b.start || a.end - b.end)) {
      if (s.start - end > GAP) blocks.push([]);
      const start = Math.max(s.start, end);
      if (s.end <= start) continue;
      blocks[blocks.length - 1].push({ ...s, start });
      end = s.end;
    }
    for (const b of blocks) {
      // Lying awake before and after does not count towards the night.
      const first = b.findIndex((s) => s.value !== AWAKE), last = b.findLastIndex((s) => s.value !== AWAKE);
      if (first < 0) continue;
      const part = b.slice(first, last + 1), total = (f: (v: number) => boolean) => Math.round(part.reduce((t, s) => t + (f(s.value) ? s.end - s.start : 0), 0) / 1000);
      const deep = total((v) => v === DEEP), rem = total((v) => v === REM), asleep = total((v) => v !== AWAKE);
      const up = part[part.length - 1].end, day = dayKey(up), had = best.get(day);
      const night = { day, start: new Date(part[0].start).toISOString(), end: new Date(up).toISOString(), asleep, deep, rem, core: asleep - deep - rem, awake: total((v) => v === AWAKE) };
      const staged = deep + rem > 0, hadStages = !!had && had.deep + had.rem > 0;
      if (!had || (staged !== hadStages ? staged : asleep > had.asleep)) best.set(day, night);
    }
  }
  return [...best.values()].sort((a, b) => a.day.localeCompare(b.day));
}
