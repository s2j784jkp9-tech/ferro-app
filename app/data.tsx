import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { readHevyCsv } from '../lib/core/hevy';
import { plural } from '../lib/core/util';
import { importWorkouts, makeBackup, restoreBackup } from '../lib/db';
import { useStore } from '../lib/store';
import { C } from '../lib/theme';
import { Btn, Card, Screen, T } from '../lib/ui';

async function pickText(): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
  return r.canceled ? null : new File(r.assets[0].uri).text();
}

export default function Data() {
  const router = useRouter();
  const sql = useSQLiteContext();
  const { reload, setDraft } = useStore();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [asking, setAsking] = useState(false);
  const run = async (f: () => Promise<string | null>) => {
    setBusy(true); setNote(null);
    try { const text = await f(); if (text) setNote({ text }); }
    catch (e) { setNote({ text: e instanceof Error ? e.message : 'That did not work. Try again.', bad: true }); }
    setBusy(false);
  };
  const hevy = () => run(async () => {
    const text = await pickText();
    if (text == null) return null;
    const n = await importWorkouts(sql, readHevyCsv(text));
    await reload();
    return n ? `Added ${plural(n, 'workout')}.` : 'Every workout in that file is already here.';
  });
  const backup = () => run(async () => {
    const file = new File(Paths.cache, `ferro-backup-${new Date().toISOString().slice(0, 10)}.json`);
    if (file.exists) file.delete();
    file.create();
    await file.write(await makeBackup(sql));
    await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
    return null;
  });
  const restore = () => run(async () => {
    const text = await pickText();
    if (text == null) return null;
    await restoreBackup(sql, text);
    setDraft(null);
    await reload();
    return 'Backup restored.';
  });
  return (
      <Screen title="Import and backup" onBack={() => router.back()}>
        {note && <Card style={{ borderWidth: 2, borderColor: note.bad ? C.bad : C.recovery }}><T f="medium">{note.text}</T></Card>}
        <Card style={{ gap: 12 }}>
          <T f="medium" size={16}>Hevy</T>
          <T color={C.muted}>In Hevy, go to Profile, Settings, Export & Import Data, then Export Workouts. Save the file and choose it here. Workouts you already have are skipped.</T>
          <Btn title="Import a Hevy file" disabled={busy} onPress={hevy} />
        </Card>
        <Card style={{ gap: 12 }}>
          <T f="medium" size={16}>Backup</T>
          <T color={C.muted}>Saves your workouts, food, weights and plans to one file. Keep it in iCloud Drive.</T>
          <Btn kind="quiet" title="Save a backup" disabled={busy} onPress={backup} />
          {asking ? (
            <>
              <T f="medium">Restoring replaces everything in the app with what is in the file.</T>
              <Btn title="Choose a backup file" disabled={busy} onPress={() => { setAsking(false); restore(); }} />
              <Btn kind="plain" title="Cancel" onPress={() => setAsking(false)} />
            </>
          ) : <Btn kind="plain" title="Restore a backup" disabled={busy} onPress={() => setAsking(true)} />}
        </Card>
      </Screen>
  );
}
