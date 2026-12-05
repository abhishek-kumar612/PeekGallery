import { useCallback, useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import type { Asset } from 'expo-media-library/legacy';
import { StatusBar } from 'expo-status-bar';
import { Alert, FlatList, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ReelVideo } from '../components/ReelVideo';
import { usePlaybackPreferences } from '../components/PlaybackPreferences';
import { Skeleton } from '../components/Skeleton';
import { VideoInfoModal } from '../components/VideoInfoModal';
import { useScreenActive } from '../hooks/useScreenActive';
import { getFolderVideos } from '../lib/media';
import { limitThumbnailWorkDuringPlayback } from '../lib/thumbnails';
import { clearPlayerSession, getPlayerSession } from '../lib/playerSession';
import { toggleFavourite, useFavourites } from '../lib/favourites';
import { playbackHaptic } from '../lib/playbackHaptics';

function isPortraitVideo(video: Asset | undefined) {
  return !!video && video.width > 0 && video.height > video.width;
}

export default function PlayerScreen() {
  const { hideControls, setHideControls } = usePlaybackPreferences();
  const [session] = useState(getPlayerSession);
  const [videos, setVideos] = useState<Asset[]>(() => session?.videos ?? []);
  const [totalCount, setTotalCount] = useState(() => session?.totalCount ?? 0);
  const [current, setCurrent] = useState(() => session?.selectedIndex ?? 0);
  const [height, setHeight] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [infoVisible, setInfoVisible] = useState(false);
  const [pinching, setPinching] = useState(false);
  const [autoScroll, setAutoScroll] = useState(false);
  const [finishedIndex, setFinishedIndex] = useState<number | null>(null);
  const [swipeInProgress, setSwipeInProgress] = useState(false);
  const [savingFavourite, setSavingFavourite] = useState(false);
  const favourites = useFavourites();
  const currentVideo = videos[current];
  const controlsHidden = isPortraitVideo(currentVideo) && hideControls;
  const isFavourite = !!currentVideo && favourites.videos.some((video) => video.id === currentVideo.id);
  const cursor = useRef(session?.cursor);
  const skippedCount = useRef(session?.skippedCount ?? 0);
  const scan = useRef<AbortController | null>(null);
  const more = useRef(session?.hasMore ?? false);
  const inFlight = useRef(false);
  const generation = useRef(0);
  const list = useRef<FlatList<Asset>>(null);
  const dragging = useRef(false);
  const edgeTouch = useRef<{ x: number; y: number; index: number } | null>(null);
  const leaving = useRef(false);
  const active = useScreenActive();
  const insets = useSafeAreaInsets();
  const initialIndex = useRef(session?.selectedIndex ?? 0).current;

  useEffect(() => {
    if (Platform.OS === 'android' && session) return limitThumbnailWorkDuringPlayback();
  }, [session]);

  useEffect(() => () => {
    generation.current += 1;
    scan.current?.abort();
    clearPlayerSession(session);
  }, [session]);

  const loadMore = useCallback(async () => {
    if (!session || !more.current || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setFailed(false);
    const request = generation.current;
    const previous = cursor.current;
    const controller = new AbortController();
    scan.current = controller;
    try {
      const page = await getFolderVideos(session.folderId, previous, undefined, controller.signal);
      if (request !== generation.current) return;
      skippedCount.current += page.skippedCount;
      setTotalCount(page.totalCount - skippedCount.current);
      cursor.current = page.endCursor;
      more.current = page.hasNextPage && page.assets.length > 0 && page.endCursor !== previous;
      setVideos((existing) => {
        const ids = new Set(existing.map((item) => item.id));
        return [...existing, ...page.assets.filter((item) => !ids.has(item.id))];
      });
    } catch {
      if (request === generation.current) setFailed(true);
    } finally {
      if (request === generation.current) { inFlight.current = false; setLoading(false); }
    }
  }, [session]);

  useEffect(() => {
    if (active && !failed && current >= videos.length - 5) void loadMore();
  }, [active, current, failed, loadMore, videos.length]);

  useEffect(() => {
    if (!autoScroll || !active || infoVisible || pinching || swipeInProgress || dragging.current || leaving.current || finishedIndex !== current) return;

    if (current + 1 < videos.length) {
      setFinishedIndex(null);
      list.current?.scrollToOffset({ offset: (current + 1) * height, animated: true });
    } else if (failed || (!more.current && !inFlight.current)) {
      setFinishedIndex(null);
      setAutoScroll(false);
    }
  }, [active, autoScroll, current, failed, finishedIndex, height, infoVisible, loading, pinching, swipeInProgress, videos.length]);

  const toggleAutoScroll = () => {
    setFinishedIndex(null);
    setAutoScroll((enabled) => !enabled);
  };

  const onLayout = (event: LayoutChangeEvent) => setHeight(event.nativeEvent.layout.height);

  const onFavourite = async () => {
    if (!currentVideo || savingFavourite) return;
    setSavingFavourite(true);
    try {
      await toggleFavourite(currentVideo);
      playbackHaptic();
    }
    catch { Alert.alert('Could not save favourite', 'Please try again. Your video has not been changed.'); }
    finally { setSavingFavourite(false); }
  };

  const onDragStart = () => {
    dragging.current = true;
    if (autoScroll) setSwipeInProgress(true);
  };

  const onTouchStart = (event: GestureResponderEvent) => {
    if (event.nativeEvent.touches.length !== 1 || pinching) { edgeTouch.current = null; return; }
    const touch = event.nativeEvent.touches[0];
    edgeTouch.current = { x: touch.pageX, y: touch.pageY, index: current };
  };

  const onTouchEnd = (event: GestureResponderEvent) => {
    const start = edgeTouch.current;
    edgeTouch.current = null;
    const touch = event.nativeEvent.changedTouches[0];
    if (!start || !touch || pinching || leaving.current || current !== start.index) return;
    const dx = touch.pageX - start.x;
    const dy = touch.pageY - start.y;
    if (Math.abs(dy) < 60 || Math.abs(dy) <= Math.abs(dx) * 1.2) return;
    const beforeFirst = start.index === 0 && dy > 0;
    const afterLast = start.index === videos.length - 1 && dy < 0 && !more.current && !inFlight.current;
    if (beforeFirst || afterLast) {
      leaving.current = true;
      router.back();
    }
  };

  const syncPage = (event: NativeSyntheticEvent<NativeScrollEvent>, settled: boolean) => {
    if (dragging.current || leaving.current || !height || !videos.length) return;
    const offset = event.nativeEvent.contentOffset.y;
    const index = Math.max(0, Math.min(videos.length - 1, Math.round(offset / height)));
    // Switch playback only when a page is aligned, never while the user holds a partial drag.
    if (index !== current && (settled || Math.abs(offset - index * height) <= 2)) {
      setFinishedIndex(null);
      setCurrent(index);
    }
  };

  const onDragEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    dragging.current = false;
    // Native snapping owns the release animation. An already aligned release may have no momentum event.
    const offset = event.nativeEvent.contentOffset.y;
    if (height && Math.abs(event.nativeEvent.velocity?.y ?? 0) < 0.01 && Math.abs(offset - Math.round(offset / height) * height) <= 2) {
      syncPage(event, false);
      if (swipeInProgress) setSwipeInProgress(false);
    }
  };

  const onMomentumEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (dragging.current) return;
    syncPage(event, true);
    if (swipeInProgress) setSwipeInProgress(false);
  };

  return (
    <View style={styles.screen} onLayout={onLayout}>
      {active && controlsHidden && <StatusBar style="light" hidden />}
      {!session || videos.length === 0 ? <View style={styles.message}><Text style={styles.messageText}>This video is no longer available. Go back and try again.</Text></View> :
        height > 0 && <FlatList
          ref={list}
          data={videos}
          scrollEnabled={!pinching}
          onTouchStart={onTouchStart}
          onTouchMove={(event) => { if (event.nativeEvent.touches.length > 1) edgeTouch.current = null; }}
          onTouchEnd={onTouchEnd}
          onTouchCancel={() => { edgeTouch.current = null; }}
          extraData={`${current}:${active}:${height}:${autoScroll}:${hideControls}`}
          keyExtractor={(item) => item.id}
          initialScrollIndex={initialIndex}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          snapToInterval={height}
          snapToAlignment="start"
          disableIntervalMomentum
          decelerationRate="fast"
          onScrollBeginDrag={onDragStart}
          onScrollEndDrag={onDragEnd}
          onScroll={(event) => syncPage(event, false)}
          onMomentumScrollEnd={onMomentumEnd}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={3}
          renderItem={({ item, index }) => <View style={{ height }}>
            {index === current || (active && Math.abs(index - current) === 1)
              ? <ReelVideo
                  key={item.id}
                  id={item.id}
                  uri={item.uri}
                  modified={item.modificationTime}
                  current={index === current}
                  active={active && index === current}
                  bottomInset={insets.bottom}
                  onPinchingChange={setPinching}
                  isLandscape={item.height > 0 && item.width > item.height}
                  controlsHidden={hideControls && isPortraitVideo(item)}
                  onToggleControls={index === current && isPortraitVideo(item)
                    ? () => setHideControls((value) => !value)
                    : undefined}
                  autoScroll={autoScroll}
                  onToggleAutoScroll={toggleAutoScroll}
                  onPlaybackEnd={() => setFinishedIndex(index)}
                  onReplay={() => setFinishedIndex(null)}
                />
              : <View style={styles.screen} />}
          </View>}
        />}
      {!controlsHidden && (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to folder" onPress={() => router.back()} style={[styles.close, { top: insets.top + 10 }]}><Text style={styles.closeText}>‹</Text></Pressable>
          {currentVideo && <View pointerEvents="none" style={[styles.counter, { top: insets.top + 10 }]}>
            <Text accessibilityLabel={`Video ${current + 1} of ${Math.max(totalCount, videos.length)}`} maxFontSizeMultiplier={1.5} style={styles.counterText}>
              {current + 1} / {Math.max(totalCount, videos.length)}
            </Text>
          </View>}
          {currentVideo && <Pressable accessibilityRole="button" accessibilityLabel={isFavourite ? 'Remove from favourites' : 'Add to favourites'} accessibilityState={{ selected: isFavourite, disabled: savingFavourite }} disabled={savingFavourite} onPress={onFavourite} style={[styles.favourite, { top: insets.top + 10 }]}><Text style={[styles.heart, isFavourite && styles.heartSelected]}>{isFavourite ? '♥' : '♡'}</Text></Pressable>}
          {currentVideo && <Pressable accessibilityRole="button" accessibilityLabel="Video information" onPress={() => setInfoVisible(true)} style={[styles.info, { top: insets.top + 10 }]}><Text style={styles.infoText}>i</Text></Pressable>}
          {loading && <View pointerEvents="none" style={[styles.notice, { bottom: insets.bottom + 8 }]}><Skeleton style={styles.loadingBar} /></View>}
          {failed && <Pressable accessibilityRole="button" onPress={loadMore} style={[styles.notice, { bottom: insets.bottom + 8 }]}><Text style={styles.retry}>Couldn't load more videos. Tap to retry.</Text></Pressable>}
        </>
      )}
      <VideoInfoModal asset={videos[current]} visible={infoVisible} onClose={() => setInfoVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  counter: { position: 'absolute', left: 68, height: 42, justifyContent: 'center' },
  counterText: { color: '#FFF', backgroundColor: 'rgba(20,20,25,0.72)', borderRadius: 14, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 5, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  screen: { flex: 1, backgroundColor: '#000' }, close: { position: 'absolute', left: 18, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(20,20,25,0.65)', alignItems: 'center', justifyContent: 'center' }, closeText: { color: '#FFF', fontSize: 30, lineHeight: 34 },
  info: { position: 'absolute', right: 18, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(20,20,25,0.65)', alignItems: 'center', justifyContent: 'center' }, infoText: { color: '#FFF', borderWidth: 1.5, borderColor: '#FFF', borderRadius: 11, width: 20, height: 20, textAlign: 'center', textAlignVertical: 'center', fontSize: 13, fontWeight: '700', lineHeight: 17 },
  favourite: { position: 'absolute', right: 68, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(20,20,25,0.65)', alignItems: 'center', justifyContent: 'center' }, heart: { color: '#FFF', fontSize: 24, width: 28, height: 28, lineHeight: 28, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false }, heartSelected: { color: '#FF3F59' },
  message: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 }, messageText: { color: '#D2CAD8', textAlign: 'center', lineHeight: 22 }, notice: { position: 'absolute', alignSelf: 'center', padding: 9, backgroundColor: 'rgba(20,20,25,0.8)', borderRadius: 12 }, retry: { color: '#E0C6FF', fontSize: 13, fontWeight: '700' }, loadingBar: { width: 55, height: 4, borderRadius: 2 },
});
