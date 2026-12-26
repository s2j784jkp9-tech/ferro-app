export type Meal = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snacks';
export const MEALS: Meal[] = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];

export type Nutrients = { kcal: number; protein: number; carbs: number; fat: number };
/** A food and how much of it. Grams can be unknown, as for a whole day copied from another app. */
export type Item = Nutrients & { name: string; grams: number | null; /** Where the numbers come from: an AUSNUT key, 'estimate', 'barcode', or 'own' for older numbers kept on purpose. Nothing when logged before AUSNUT was added. */ ref?: string | null };
/** A food as Claude first describes it, with words to look it up by. */
export type Guess = Item & { search: string };
/** A food after matching. `guess` is Claude's own estimate, to check the match against and to go back to. */
export type Found = Item & { guess?: Item };
export type FoodEntry = Item & { id: string; day: string; at: number; meal: Meal };
export type SavedMeal = { id: string; name: string; items: Item[] };
export type Weight = { day: string; kg: number };

/** How much of the day's energy comes from carbs. */
export type Carbs = 'balanced' | 'lower' | 'low';
export type Profile = { carbs?: Carbs; sex: 'male' | 'female'; heightCm: number; age: number; activity: 1.35 | 1.5 | 1.65; goalKg: number; goalDay: string };
export type Plan = Nutrients & {
  /** Kilograms a week this target aims to lose. */
  rate: number;
  profile: Profile;
  setOn: string;
  /** Last day the weekly check-in was answered. */
  checkedOn: string;
};

/** A question about something a photo cannot show, such as cooking oil. */
export type Question<X = Found> = { text: string; options: { label: string; add: X | null; factor: number }[] };
export type Estimate<X = Found> = { items: X[]; questions: Question<X>[] };
/** A photo from the camera or library. */
export type Photo = { uri: string; width?: number; height?: number; file?: unknown };
