import { useEffect, useSyncExternalStore } from 'react';
import { File, Paths } from 'expo-file-system';
import type { Asset } from 'expo-media-library/legacy';

type Snapshot = { videos: Asset[]; loaded: boolean; error: boolean };
const file = new File(Paths.document, 'favourites.json');
let snapshot: Snapshot = { videos: [], loaded: false, error: false };
const listeners = new Set<() => void>();
let pendingLoad: Promise<void> | undefined;
let writes: Promise<void> = Promise.resolve();

function publish(next: Snapshot) { snapshot = next; listeners.forEach((listener) => listener()); }
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function getSnapshot() { return snapshot; }

export function loadFavourites(): Promise<void> {
  if (snapshot.loaded) return Promise.resolve();
  if (pendingLoad) return pendingLoad;
  pendingLoad = (async () => {
    try {
      if (!file.exists) { publish({ videos: [], loaded: true, error: false }); return; }
      const data: unknown = JSON.parse(await file.text());
      if (!Array.isArray(data) || !data.every((item) => item && typeof item.id === 'string' && typeof item.uri === 'string')) throw new Error('Invalid favourites data');
      publish({ videos: data as Asset[], loaded: true, error: false });
    } catch {
      publish({ ...snapshot, loaded: false, error: true });
    }
  })().finally(() => { pendingLoad = undefined; });
  return pendingLoad;
}

export function useFavourites() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => { void loadFavourites(); }, []);
  return state;
}

export function toggleFavourite(asset: Asset): Promise<void> {
  const operation = writes.catch(() => {}).then(async () => {
    await loadFavourites();
    if (!snapshot.loaded) throw new Error('Could not load favourites');
    const videos = snapshot.videos.some((item) => item.id === asset.id)
      ? snapshot.videos.filter((item) => item.id !== asset.id)
      : [asset, ...snapshot.videos];
    file.write(JSON.stringify(videos));
    publish({ videos, loaded: true, error: false });
  });
  writes = operation;
  return operation;
}
