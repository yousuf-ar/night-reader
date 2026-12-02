import RNFS from 'react-native-fs';
import { StoreState } from '../model/types';

/**
 * Export the whole library state as a JSON backup into the app-scoped
 * external directory (no storage permission required).
 */
export async function exportBackup(state: StoreState): Promise<string> {
  const dir = `${RNFS.ExternalDirectoryPath}/backups`;
  await RNFS.mkdir(dir);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const target = `${dir}/night-reader-backup-${stamp}.json`;
  const payload = JSON.stringify(
    {
      app: 'night-reader',
      schema: 1,
      exportedAt: new Date().toISOString(),
      state,
    },
    null,
    2,
  );
  await RNFS.writeFile(target, payload, 'utf8');
  return target;
}

export async function readBackupFile(path: string): Promise<StoreState> {
  const raw = await RNFS.readFile(path, 'utf8');
  const parsed = JSON.parse(raw);
  if (!parsed || parsed.app !== 'night-reader' || !parsed.state) {
    throw new Error('Not a Night Reader backup file.');
  }
  return parsed.state as StoreState;
}
