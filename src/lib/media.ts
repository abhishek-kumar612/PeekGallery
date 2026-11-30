import * as MediaLibrary from 'expo-media-library/legacy';
import { Platform } from 'react-native';

// Android videos often have missing or older recorded dates, especially downloads.
const videoSort: MediaLibrary.SortByValue[] = Platform.OS === 'android'
  ? [['modificationTime', false], ['default', false]]
  : [['creationTime', false]];

export type VideoFolder = {
  id: string;
  title: string;
  count: number;
  latest: MediaLibrary.Asset;
};

export function isValidVideo(asset: MediaLibrary.Asset): boolean {
  if (asset.mediaType !== 'video' || !asset.uri || !Number.isFinite(asset.duration) || asset.duration <= 0) return false;
  if (![asset.width, asset.height].every((dimension) => Number.isFinite(dimension) && dimension > 0)) return false;

  // Android's default Media3 extractors cannot open these legacy containers.
  return Platform.OS !== 'android' || !/\.(asf|wmv|rm|rmvb)$/i.test(asset.filename);
}

export async function getFolderVideos(album: string | undefined, after?: string, first = 36, signal?: AbortSignal) {
  let cursor = after;
  let skippedCount = 0;

  while (true) {
    const page = await MediaLibrary.getAssetsAsync({
      album,
      mediaType: 'video',
      // When a cover is invalid, look for the next one in batches.
      first: skippedCount ? Math.max(first, 36) : first,
      after: cursor,
      sortBy: videoSort,
    });
    const assets = page.assets.filter(isValidVideo);
    skippedCount += page.assets.length - assets.length;
    const hasNextPage = !signal?.aborted && page.hasNextPage && page.assets.length > 0 && page.endCursor !== cursor;
    if (assets.length > 0 || !hasNextPage) return { ...page, assets, hasNextPage, skippedCount };
    cursor = page.endCursor;
  }
}

// The legacy entry point supports album-scoped, video-only paged queries in SDK 58.
export async function getVideoFolders(signal?: AbortSignal): Promise<VideoFolder[]> {
  const albums = await MediaLibrary.getAlbumsAsync();
  const results: VideoFolder[] = [];
  const batchSize = 4;

  for (let i = 0; i < albums.length; i += batchSize) {
    if (signal?.aborted) return [];
    const batch = await Promise.all(
      albums.slice(i, i + batchSize).map(async (album) => {
        const page = await getFolderVideos(album.id, undefined, 1, signal);
        const latest = page.assets[0];
        return latest ? { id: album.id, title: album.title, count: page.totalCount - page.skippedCount, latest } : null;
      })
    );
    if (signal?.aborted) return [];
    for (const folder of batch) {
      if (folder) results.push(folder);
    }
  }

  return results.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }) || a.id.localeCompare(b.id));
}
