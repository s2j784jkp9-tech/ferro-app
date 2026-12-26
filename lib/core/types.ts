export type Muscle = 'Chest' | 'Back' | 'Shoulders' | 'Biceps' | 'Triceps' | 'Quads' | 'Hamstrings' | 'Glutes' | 'Calves' | 'Core' | 'Cardio' | 'Other';
export type Equipment = 'Barbell' | 'Dumbbell' | 'Machine' | 'Cable' | 'Bodyweight' | 'Cardio' | 'Other';

export type Exercise = {
  id: string;
  name: string;
  muscle: Muscle;
  secondary: Muscle[];
  equipment: Equipment;
  /** Works several joints, such as a press or a row. */
  compound: boolean;
  /** The weight is help from the machine, so lower is harder. */
  assisted: boolean;
  custom: boolean;
};

export type SetData = { kg: number | null; reps: number | null; sec: number | null; m: number | null };

/** A finished workout, as read back from the database. */
export type Workout = {
  id: string;
  routineId: string | null;
  name: string;
  startedAt: number;
  endedAt: number;
  exercises: { exerciseId: string; sets: SetData[] }[];
};

export type Routine = {
  id: string;
  name: string;
  exercises: { exerciseId: string; sets: number; rest: number }[];
};

export type DraftSet = SetData & { id: string; done: boolean };
export type DraftExercise = { key: string; exerciseId: string; rest: number; sets: DraftSet[] };
/** The workout in progress. */
export type Draft = {
  id: string;
  routineId: string | null;
  name: string;
  startedAt: number;
  exercises: DraftExercise[];
  /** Suggestions already answered, so they are not asked again. */
  answered: string[];
  restEndsAt: number | null;
  restTotal: number;
  /** The set ticked last. */
  last?: string;
};
