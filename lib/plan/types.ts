import type { Activity } from '../core/calendar';
import type { Kind } from '../health/types';

export type ShiftKind = 'day' | 'late' | 'night';
/** Minutes after midnight on the day it starts. A night shift ends after 1440. */
export type Shift = { kind: ShiftKind; start: number; end: number };
export type Shifts = Record<string, Shift>;

export type PlanItem = {
  id: string;
  kind: Activity;
  name: string;
  routineId: string | null;
  metres: number | null;
  /** How to do it, such as the sets for a swim. */
  detail: string;
  day: string;
  at: number;
  /** You chose the exact time, so it shows on free days too. */
  set?: boolean;
  /** Which of the week's swims, runs or walks this is. The first run is the long one. */
  nth?: number;
  /** The every-week choice this came from. */
  usual?: string;
  /** You chose not to do it after missing it. */
  skipped?: boolean;
  /** Ticked off by hand. */
  done?: boolean;
  /** You picked this day yourself, so the app leaves it alone. */
  mine?: boolean;
};
export type WeekPlan = { items: PlanItem[]; gym: number; /** When you approved it. Only sessions logged after this count towards it. */ approvedAt: number; /** Suggestions you turned down. */ hushed?: string[] };

/** A session you want on the same day every week. Weekday 0 is Monday, and no time means any time. */
export type Usual = { id: string; kind: Activity; name: string; routineId: string | null; nth?: number; weekday: number; at: number | null };

/** What you are working towards in one kind of cardio. Anything left empty is not a goal. */
export type Goal = { metres: number | null; /** To cover that distance in. */ seconds: number | null; by: string | null; /** Metres a week. */ week: number | null };
export type Goals = Record<Kind, Goal>;

export type Supplement = { id: string; name: string; when: 'breakfast' | 'bed'; /** When to remind you, in minutes after midnight, or half an hour before bed. */ remind?: number | 'bed' };
/** Each one is sent only if the thing is not done yet. `meals` is the evening one, for a day with no food logged. */
export type Reminders = { session: boolean; meals: boolean; supplements: boolean; weighIn: boolean };
/** When you like to train on a day you are free, in minutes after midnight. */
export type Times = { early: number; gym: number; late: number };
export type Settings = {
  times: Times;
  week: { gym: number; swim: number; run: number; walk: number };
  /** Minutes of sleep to aim for. */
  sleepGoal: number;
  supplements: Supplement[];
  reminders: Reminders;
  /** When to ask about sessions and food, in minutes after midnight. */
  remindAt: { session: number; food: number };
  /** The times last used for each kind of shift. */
  shiftTimes: Record<ShiftKind, [number, number]>;
  goals: Goals;
  usual: Usual[];
  /** Routines you took out of every week. */
  off: string[];
};

export const DEFAULTS: Settings = {
  times: { early: 390, gym: 690, late: 1020 },
  week: { gym: 5, swim: 2, run: 1, walk: 2 },
  sleepGoal: 450,
  supplements: [{ id: 'creatine', name: 'Creatine', when: 'breakfast' }, { id: 'magnesium', name: 'Magnesium glycinate', when: 'bed' }],
  reminders: { session: true, meals: true, supplements: true, weighIn: true },
  remindAt: { session: 1140, food: 1230 },
  shiftTimes: { day: [450, 990], late: [780, 1320], night: [1260, 1860] },
  goals: {
    run: { metres: 10000, seconds: null, by: '2027-06-30', week: null },
    swim: { metres: 2500, seconds: null, by: null, week: null },
    walk: { metres: null, seconds: null, by: null, week: null },
  },
  usual: [],
  off: [],
};
