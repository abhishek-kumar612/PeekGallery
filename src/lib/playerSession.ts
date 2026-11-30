import type { Asset } from 'expo-media-library/legacy';

export type PlayerSession = {
  folderId: string | undefined;
  videos: Asset[];
  totalCount: number;
  skippedCount: number;
  selectedIndex: number;
  cursor?: string;
  hasMore: boolean;
};

// Navigation passes only a short route; the session stays in memory until the player opens.
let session: PlayerSession | null = null;

export function setPlayerSession(value: PlayerSession) { session = value; }
export function getPlayerSession(): PlayerSession | null { return session; }
export function clearPlayerSession(value: PlayerSession | null) {
  if (session === value) session = null;
}
