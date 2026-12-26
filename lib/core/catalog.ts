import type { Equipment, Exercise, Muscle } from './types';
import { slug } from './util';

// name | main muscle | also works | flags: c = compound, a = assisted
const LIST = `
Bench Press (Barbell)|Chest|Triceps,Shoulders|c
Bench Press (Dumbbell)|Chest|Triceps,Shoulders|c
Incline Bench Press (Barbell)|Chest|Shoulders,Triceps|c
Incline Bench Press (Dumbbell)|Chest|Shoulders,Triceps|c
Decline Bench Press (Barbell)|Chest|Triceps|c
Chest Press (Machine)|Chest|Triceps,Shoulders|c
Incline Chest Press (Machine)|Chest|Shoulders,Triceps|c
Chest Fly (Machine)|Chest||
Chest Fly (Dumbbell)|Chest||
Butterfly (Pec Deck)|Chest||
Cable Fly Crossovers|Chest||
Chest Dip|Chest|Triceps,Shoulders|c
Push Up|Chest|Triceps,Shoulders|c
Lat Pulldown (Cable)|Back|Biceps|c
Lat Pulldown (Machine)|Back|Biceps|c
Lat Pulldown - Close Grip (Cable)|Back|Biceps|c
Single Arm Lat Pulldown|Back|Biceps|c
M Torture Vertical Pulldown|Back|Biceps|c
Straight Arm Lat Pulldown (Cable)|Back||
Pullover (Machine)|Back||
Pull Up|Back|Biceps|c
Pull Up (Assisted)|Back|Biceps|ca
Chin Up|Back|Biceps|c
Seated Row (Machine)|Back|Biceps|c
Seated Cable Row - Bar Grip|Back|Biceps|c
Seated Cable Row - V Grip (Cable)|Back|Biceps|c
Iso-Lateral Row (Machine)|Back|Biceps|c
Chest Supported Incline Row (Dumbbell)|Back|Biceps|c
Bent Over Row (Barbell)|Back|Biceps|c
Dumbbell Row|Back|Biceps|c
T Bar Row|Back|Biceps|c
Back Extension (Machine)|Back|Glutes,Hamstrings|
Deadlift (Barbell)|Back|Hamstrings,Glutes|c
Shrug (Dumbbell)|Back||
Overhead Press (Barbell)|Shoulders|Triceps|c
Overhead Press (Dumbbell)|Shoulders|Triceps|c
Shoulder Press (Dumbbell)|Shoulders|Triceps|c
Shoulder Press (Machine Plates)|Shoulders|Triceps|c
Arnold Press (Dumbbell)|Shoulders|Triceps|c
Lateral Raise (Machine)|Shoulders||
Lateral Raise (Dumbbell)|Shoulders||
Lateral Raise (Cable)|Shoulders||
Front Raise (Barbell)|Shoulders||
Front Raise (Dumbbell)|Shoulders||
Face Pull|Shoulders|Back|
Rear Delt Reverse Fly (Machine)|Shoulders|Back|
Rear Delt Reverse Fly (Cable)|Shoulders|Back|
Reverse Fly Single Arm (Cable)|Shoulders|Back|
Bicep Curl (Cable)|Biceps||
Bicep Curl (Barbell)|Biceps||
Bicep Curl (Dumbbell)|Biceps||
Bicep Curl (Machine)|Biceps||
Hammer Curl (Dumbbell)|Biceps||
Seated Incline Curl (Dumbbell)|Biceps||
Preacher Curl (Machine)|Biceps||
Preacher Curl (Barbell)|Biceps||
Concentration Curl|Biceps||
21s Bicep Curl|Biceps||
Triceps Pushdown|Triceps||
Triceps Rope Pushdown|Triceps||
Triceps Extension (Cable)|Triceps||
Triceps Extension (Machine)|Triceps||
Triceps Extension (Dumbbell)|Triceps||
Skullcrusher (Barbell)|Triceps||
Skullcrusher (Dumbbell)|Triceps||
Bench Press - Close Grip (Barbell)|Triceps|Chest,Shoulders|c
Triceps Dip|Triceps|Chest,Shoulders|c
Squat (Barbell)|Quads|Glutes,Hamstrings|c
Front Squat|Quads|Glutes|c
Goblet Squat|Quads|Glutes|c
Hack Squat (Machine)|Quads|Glutes|c
Leg Press (Machine)|Quads|Glutes,Hamstrings|c
Leg Extension (Machine)|Quads||
Lunge (Dumbbell)|Quads|Glutes,Hamstrings|c
Bulgarian Split Squat|Quads|Glutes,Hamstrings|c
Step Up|Quads|Glutes|c
Seated Leg Curl (Machine)|Hamstrings||
Lying Leg Curl (Machine)|Hamstrings||
Romanian Deadlift (Barbell)|Hamstrings|Glutes,Back|c
Romanian Deadlift (Dumbbell)|Hamstrings|Glutes,Back|c
Hip Thrust (Barbell)|Glutes|Hamstrings|c
Hip Thrust (Machine)|Glutes|Hamstrings|c
Hip Abduction (Machine)|Glutes||
Hip Adduction (Machine)|Glutes||
Glute Kickback (Machine)|Glutes||
Standing Calf Raise (Machine)|Calves||
Seated Calf Raise|Calves||
Calf Extension (Machine)|Calves||
Calf Press (Machine)|Calves||
Plank|Core||
Crunch (Cable)|Core||
Crunch (Machine)|Core||
Hanging Leg Raise|Core||
Russian Twist|Core||
Treadmill|Cardio||
Cycling|Cardio||
Rowing Machine|Cardio||
Elliptical Trainer|Cardio||
Stair Machine|Cardio||
Boxing|Cardio||`;

export function equipmentOf(name: string, muscle?: Muscle): Equipment {
  if (muscle === 'Cardio') return 'Cardio';
  const n = name.toLowerCase();
  if (/machine|pec deck|m torture|hip a[bd]duction/.test(n)) return 'Machine';
  if (/cable|pushdown|pulldown|face pull/.test(n)) return 'Cable';
  if (/dumbbell|arnold|hammer/.test(n)) return 'Dumbbell';
  if (/barbell|deadlift|t bar|21s|front squat/.test(n)) return 'Barbell';
  if (/pull up|chin up|push up|dip|plank|leg raise|twist|step up/.test(n)) return 'Bodyweight';
  return 'Other';
}

export const CATALOG: Exercise[] = LIST.trim().split('\n').map((line) => {
  const [name, muscle, also, flags] = line.split('|');
  return {
    id: slug(name), name, muscle: muscle as Muscle,
    secondary: (also ? also.split(',') : []) as Muscle[],
    equipment: equipmentOf(name, muscle as Muscle),
    compound: flags.includes('c'), assisted: flags.includes('a'), custom: false,
  };
});

const HINTS: [RegExp, Muscle][] = [
  [/treadmill|run|cycl|bike|row(ing|er) machine|ellip|stair|box(ing)?|walk/, 'Cardio'],
  [/tricep|skull|pushdown/, 'Triceps'], [/leg curl|hamstring|romanian/, 'Hamstrings'],
  [/curl|bicep/, 'Biceps'], [/calf/, 'Calves'], [/glute|hip|abduct|adduct/, 'Glutes'],
  [/squat|leg|lunge|quad/, 'Quads'], [/shoulder|lateral raise|delt|overhead|front raise/, 'Shoulders'],
  [/chest|bench|fly|pec|push up/, 'Chest'], [/row|pull|lat |back|deadlift|shrug/, 'Back'], [/crunch|plank|ab |core|sit up/, 'Core'],
];

/** Builds an exercise the library does not know, guessing its muscle from the name. */
export function makeExercise(name: string, muscle?: Muscle): Exercise {
  const m = muscle ?? HINTS.find(([re]) => re.test(name.toLowerCase()))?.[1] ?? 'Other';
  return { id: slug(name) || 'exercise', name, muscle: m, secondary: [], equipment: equipmentOf(name, m), compound: false, assisted: /assisted/i.test(name), custom: true };
}
