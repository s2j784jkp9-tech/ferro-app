import cardio from '../../seed/cardio.json';
import recovery from '../../seed/recovery.json';
import type { HealthData } from './types';

/** Shown until Apple Health is connected. */
export const saved = { ...cardio, body: recovery, weights: [] } as unknown as HealthData;
