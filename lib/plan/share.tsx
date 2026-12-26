import { useState } from 'react';
import { Share, View } from 'react-native';
import { addDays } from '../food/math';
import { Chip } from '../food/screen';
import { useStore } from '../store';
import { C } from '../theme';
import { toast } from '../toast';
import { Btn, Card, Sheet, T } from '../ui';
import { mondayOf } from './build';
import { weekSummary } from './summary';

/** Shows exactly what will be shared before the iPhone's own share menu opens. */
export function ShareWeek({ open, today, onClose }: { open: boolean; today: string; onClose: () => void }) {
  const store = useStore(), monday = mondayOf(today);
  // Early in the week, the week worth sharing is the one that just ended.
  const [last, setLast] = useState(today < addDays(monday, 3));
  const text = open ? weekSummary(store, last ? addDays(monday, -7) : monday, today) : '';
  const share = async () => {
    try { if ((await Share.share({ message: text })).action === Share.sharedAction) onClose(); }
    catch (e) { console.warn('Could not share the summary', e); onClose(); toast('The summary could not be shared. Try again.'); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Share weekly summary" text="Only the text below is shared. It leaves out weight, sleep and heart readings.">
      <View style={{ flexDirection: 'row', gap: 8 }}><Chip color={C.text} label="Last week" on={last} onPress={() => setLast(true)} /><Chip color={C.text} label="This week" on={!last} onPress={() => setLast(false)} /></View>
      <Card style={{ backgroundColor: C.bg }}><T selectable>{text}</T></Card>
      <Btn kind="light" title="Share" label="Share this summary" onPress={share} />
    </Sheet>
  );
}
