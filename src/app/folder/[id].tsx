import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import type { Asset } from 'expo-media-library/legacy';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FolderThumbnail } from '../../components/FolderThumbnail';
import { SkeletonGrid } from '../../components/Skeleton';
import { getFolderVideos, isValidVideo } from '../../lib/media';
import { useScreenActive } from '../../hooks/useScreenActive';
import { setPlayerSession } from '../../lib/playerSession';
import { loadFavourites, useFavourites } from '../../lib/favourites';

const thumbnailDwellMs = 180;

function durationLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = String(total % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}` : `${minutes}:${remainder}`;
}

export default function FolderScreen() {
  const screenActive = useScreenActive();
  const { id, title, kind } = useLocalSearchParams<{ id: string; title?: string; kind?: string }>();
  const isFavourites = kind === 'favourites';
  const albumId = kind === 'all' ? undefined : id;
  const favourites = useFavourites();
  const validFavourites = useMemo(() => favourites.videos.filter(isValidVideo), [favourites.videos]);
  const [videos, setVideos] = useState<Asset[]>([]);
  const [visible, setVisible] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const cursor = useRef<string | undefined>(undefined);
  const skippedCount = useRef(0);
  const scan = useRef<AbortController | null>(null);
  const inFlight = useRef(false);
  const more = useRef(true);
  const generation = useRef(0);
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: Asset }[] }) => {
    setVisible(new Set(viewableItems.map(({ item }) => item.id)));
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 10 }).current;

  const loadMore = useCallback(async () => {
    if (isFavourites) {
      setLoading(true);
      await loadFavourites();
      setLoading(false);
      return;
    }
    if (!id) { setFailed(true); setLoading(false); return; }
    if (inFlight.current || !more.current) return;
    const request = generation.current;
    const previousCursor = cursor.current;
    const controller = new AbortController();
    scan.current = controller;
    inFlight.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const page = await getFolderVideos(albumId, previousCursor, undefined, controller.signal);
      if (request !== generation.current) return;
      skippedCount.current += page.skippedCount;
      setTotalCount(page.totalCount - skippedCount.current);
      // A repeating cursor cannot make progress and would otherwise trigger endless queries.
      more.current = page.hasNextPage && page.assets.length > 0 && page.endCursor !== previousCursor;
      cursor.current = page.endCursor;
      setHasMore(more.current);
      setVideos((existing) => {
        const seen = new Set(existing.map((asset) => asset.id));
        return [...existing, ...page.assets.filter((asset) => !seen.has(asset.id))];
      });
    } catch {
      if (request === generation.current) setFailed(true);
    } finally {
      if (request === generation.current) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }, [albumId, id, isFavourites]);

  useEffect(() => {
    generation.current += 1;
    cursor.current = undefined;
    skippedCount.current = 0;
    setTotalCount(null);
    inFlight.current = false;
    more.current = true;
    setVideos([]);
    setVisible(new Set());
    setHasMore(true);
    setFailed(false);
    void loadMore();
    return () => { generation.current += 1; scan.current?.abort(); };
  }, [loadMore]);

  useEffect(() => {
    if (!isFavourites || !screenActive) return;
    setVideos(validFavourites);
    setLoading(!favourites.loaded && !favourites.error);
    setFailed(favourites.error);
    more.current = false;
    setHasMore(false);
  }, [isFavourites, screenActive, favourites.loaded, favourites.error, validFavourites]);

  const folderCount = isFavourites
    ? (favourites.loaded ? validFavourites.length : null)
    : totalCount === null ? null : Math.max(totalCount, videos.length);

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back to folders" hitSlop={8} style={({ pressed }) => [styles.back, pressed && styles.pressed]}><Text style={styles.backText}>‹</Text></Pressable>
        <View style={styles.headerTitle}>
          <Text style={styles.title} numberOfLines={1}>{title || 'Videos'}</Text>
          {folderCount !== null && <Text style={styles.folderCount}>{folderCount.toLocaleString()} {folderCount === 1 ? 'video' : 'videos'}</Text>}
        </View>
        <View style={styles.headerSpacer} />
      </View>
      {failed && videos.length === 0 ? (
        <View style={styles.message}><Text style={styles.messageTitle}>Couldn't load videos</Text><Text style={styles.messageText}>Check media access and try again.</Text><Pressable accessibilityRole="button" onPress={loadMore} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View>
      ) : loading && videos.length === 0 ? (
        <View style={styles.content}><SkeletonGrid variant="video" count={12} /></View>
      ) : (
        <FlatList
          data={videos}
          keyExtractor={(item) => item.id}
          numColumns={3}
          extraData={visible}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          onEndReached={() => { if (!failed && hasMore) void loadMore(); }}
          onEndReachedThreshold={0.5}
          initialNumToRender={18}
          maxToRenderPerBatch={9}
          windowSize={5}
          ListEmptyComponent={!loading ? <View style={styles.message}><Text style={styles.messageTitle}>No videos found</Text><Text style={styles.messageText}>This folder may have changed.</Text></View> : undefined}
          ListFooterComponent={loading ? <SkeletonGrid variant="video" count={3} /> : failed ? <Pressable accessibilityRole="button" onPress={loadMore} style={styles.footer}><Text style={styles.retryText}>Couldn't load more. Tap to retry.</Text></Pressable> : undefined}
          renderItem={({ item, index }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`Play ${item.filename}, ${durationLabel(item.duration)}`} onPress={() => {
              if (!id) return;
              setPlayerSession({
                folderId: albumId,
                videos: [...videos],
                totalCount: isFavourites ? videos.length : folderCount ?? videos.length,
                skippedCount: skippedCount.current,
                selectedIndex: index,
                cursor: cursor.current,
                hasMore: more.current,
              });
              router.push('/player');
            }} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
              <FolderThumbnail id={item.id} uri={item.uri} modified={item.modificationTime} visible={screenActive && visible.has(item.id)} loadDelayMs={thumbnailDwellMs} />
              <View style={styles.duration}><Text style={styles.durationText}>{durationLabel(item.duration)}</Text></View>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B0B12' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
  back: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#1B1A24', alignItems: 'center', justifyContent: 'center' },
  backText: { color: '#F5F2F8', fontSize: 32, lineHeight: 36 }, pressed: { opacity: 0.7 },
  headerTitle: { flex: 1, gap: 2 },
  title: { color: '#F5F2F8', fontSize: 19, fontWeight: '800', textAlign: 'center' }, headerSpacer: { width: 42 },
  folderCount: { color: '#B3AFBC', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  content: { paddingHorizontal: 12, paddingBottom: 28, flexGrow: 1 }, row: { gap: 6 },
  tile: { flex: 1, maxWidth: '33.333%', aspectRatio: 0.78, borderRadius: 12, backgroundColor: '#24212D', overflow: 'hidden', marginBottom: 6, justifyContent: 'flex-end', alignItems: 'flex-end', padding: 7 },
  duration: { backgroundColor: 'rgba(0,0,0,0.7)', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 }, durationText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  footer: { padding: 20, alignItems: 'center' }, message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }, messageTitle: { color: '#F5F2F8', fontSize: 18, fontWeight: '700' }, messageText: { color: '#A6A1B2', fontSize: 14, textAlign: 'center', marginTop: 8 }, retry: { marginTop: 20, padding: 12 }, retryText: { color: '#C7A5FF', fontSize: 14, fontWeight: '700' },
});
