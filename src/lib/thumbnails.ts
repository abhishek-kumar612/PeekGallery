import { createVideoPlayer, type VideoThumbnail } from 'expo-video';

const cache = new Map<string, VideoThumbnail>();
const queue: (() => void)[] = [];
let active = 0;
let playbackSessions = 0;
const MAX_ACTIVE = 2;
const MAX_CACHED = 120;

export function getCachedVideoThumbnail(key: string): VideoThumbnail | undefined {
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
  }
  return cached;
}

function runNext() {
  const limit = playbackSessions > 0 ? 1 : MAX_ACTIVE;
  while (active < limit && queue.length) {
    active += 1;
    queue.shift()?.();
  }
}

export function limitThumbnailWorkDuringPlayback(): () => void {
  playbackSessions += 1;
  return () => {
    playbackSessions -= 1;
    runNext();
  };
}

export function getVideoThumbnail(key: string, uri: string, signal?: AbortSignal): Promise<VideoThumbnail> {
  const cached = getCachedVideoThumbnail(key);
  if (cached) {
    return Promise.resolve(cached);
  }
  const promise = new Promise<VideoThumbnail>((resolve, reject) => {
    const cancelled = () => {
      const index = queue.indexOf(job);
      if (index !== -1) {
        queue.splice(index, 1);
        signal?.removeEventListener('abort', cancelled);
        reject(new Error('Thumbnail request cancelled'));
      }
    };
    const job = () => {
      signal?.removeEventListener('abort', cancelled);
      void (async () => {
        let player: ReturnType<typeof createVideoPlayer> | undefined;
        try {
          if (signal?.aborted) throw new Error('Thumbnail request cancelled');
          const existing = cache.get(key);
          if (existing) { resolve(existing); return; }
          player = createVideoPlayer(null);
          // Frame extraction uses the source directly and does not need a playback buffer.
          player.bufferOptions = { preferredForwardBufferDuration: 0.5, maxBufferBytes: 2 * 1024 * 1024, prioritizeTimeOverSizeThreshold: false };
          await player.replaceAsync(uri);
          if (signal?.aborted) throw new Error('Thumbnail request cancelled');
          const [thumbnail] = await player.generateThumbnailsAsync(0, { maxWidth: 240, maxHeight: 240 });
          if (signal?.aborted) throw new Error('Thumbnail request cancelled');
          if (!thumbnail) throw new Error('No thumbnail available');
          cache.set(key, thumbnail);
          if (cache.size > MAX_CACHED) {
            const oldest = cache.keys().next().value;
            if (oldest) cache.delete(oldest);
          }
          resolve(thumbnail);
        } catch (error) {
          reject(error);
        } finally {
          try {
            player?.release();
          } catch (error) {
            console.warn('Could not release thumbnail player', error);
          } finally {
            active -= 1;
            runNext();
          }
        }
      })();
    };
    if (signal?.aborted) { reject(new Error('Thumbnail request cancelled')); return; }
    queue.push(job);
    signal?.addEventListener('abort', cancelled, { once: true });
  });
  runNext();
  return promise;
}
