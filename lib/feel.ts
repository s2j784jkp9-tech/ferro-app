import * as Haptics from 'expo-haptics';

const quiet = (p: Promise<unknown>) => { p.catch(() => {}); };
/** Touch feedback. One for each thing you did, never while scrolling, and never the only sign that something happened. */
export const feel = {
  /** A value moved by one step, or a choice changed. */
  step: () => quiet(Haptics.selectionAsync()),
  /** Something was ticked off. */
  tick: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Something finished and was saved. */
  done: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** The rest is over. */
  alert: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
