import { File, Paths } from 'expo-file-system';

export type FolderAction = 'pin' | 'hide';
export type FolderOrganization = { pinned: string[]; hidden: string[] };
export const defaultFolderOrganization: FolderOrganization = { pinned: [], hidden: [] };
const allFolderKey = 'all';

const file = new File(Paths.document, 'folder-organization.json');

function readKeys(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((key): key is string => typeof key === 'string' && key.length > 0 && key !== allFolderKey))];
}

export async function loadFolderOrganization(): Promise<FolderOrganization> {
  try {
    const saved = JSON.parse(await file.text());
    const pinned = readKeys(saved?.pinned);
    const pinnedKeys = new Set(pinned);
    return { pinned, hidden: readKeys(saved?.hidden).filter((key) => !pinnedKeys.has(key)) };
  } catch {
    return defaultFolderOrganization;
  }
}

export function saveFolderOrganization(value: FolderOrganization) {
  file.write(JSON.stringify(value));
}

export function toggleFolderAction(value: FolderOrganization, key: string, action: FolderAction): FolderOrganization {
  if (key === allFolderKey) return value;
  const pinned = value.pinned.filter((id) => id !== key);
  const hidden = value.hidden.filter((id) => id !== key);
  if (action === 'pin' && !value.pinned.includes(key)) pinned.push(key);
  if (action === 'hide' && !value.hidden.includes(key)) hidden.push(key);
  return { pinned, hidden };
}

export function organizeFolders<T>(folders: T[], keyOf: (folder: T) => string, value: FolderOrganization): T[] {
  const byKey = new Map(folders.map((folder) => [keyOf(folder), folder]));
  const all = byKey.get(allFolderKey);
  byKey.delete(allFolderKey);
  const hiddenKeys = new Set(value.hidden);
  const pinned: T[] = [];
  for (const key of value.pinned) {
    const folder = byKey.get(key);
    if (folder !== undefined) {
      pinned.push(folder);
      byKey.delete(key);
    }
  }
  const normal: T[] = [];
  const hidden: T[] = [];
  for (const [key, folder] of byKey) {
    (hiddenKeys.has(key) ? hidden : normal).push(folder);
  }
  return [...(all === undefined ? [] : [all]), ...pinned, ...normal, ...hidden];
}
