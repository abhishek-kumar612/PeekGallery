import { File, Paths } from 'expo-file-system';

export type FolderView = 'grid' | 'list';
export type PlaybackFit = 'contain' | 'cover';
export type FolderSettings = { view: FolderView; columns: 2 | 3; order: 'asc' | 'desc'; playbackFit: PlaybackFit };
export const defaultFolderSettings: FolderSettings = { view: 'grid', columns: 2, order: 'asc', playbackFit: 'contain' };

const file = new File(Paths.document, 'folder-view.txt');
let writes: Promise<void> = Promise.resolve();

export async function loadFolderSettings(): Promise<FolderSettings> {
  try {
    await writes.catch(() => {});
    const value = (await file.text()).trim();
    if (value === 'grid' || value === 'list') return { ...defaultFolderSettings, view: value };
    const saved = JSON.parse(value);
    return {
      view: saved?.view === 'list' ? 'list' : 'grid',
      columns: saved?.columns === 3 ? 3 : 2,
      order: saved?.order === 'desc' ? 'desc' : 'asc',
      playbackFit: saved?.playbackFit === 'cover' ? 'cover' : 'contain',
    };
  } catch {
    return { ...defaultFolderSettings };
  }
}

export function saveFolderSettings(settings: FolderSettings): Promise<void> {
  const value = JSON.stringify(settings);
  writes = writes.catch(() => {}).then(() => file.write(value));
  return writes;
}
