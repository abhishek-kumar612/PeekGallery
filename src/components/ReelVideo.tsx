import { useCallback, useEffect, useRef, useState } from 'react';
import { useEvent, useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Alert, Animated, Platform, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';

import { Skeleton } from './Skeleton';
import { FolderThumbnail } from './FolderThumbnail';
import { PlaybackProgress } from './PlaybackProgress';
import { usePlaybackPreferences } from './PlaybackPreferences';
import { playbackHaptic } from '../lib/playbackHaptics';
import { PlaybackSpeedSheet, type PlaybackSpeed } from './PlaybackSpeedSheet';

type Props = { id: string; uri: string; modified: number; current: boolean; active: boolean; bottomInset: number; onPinchingChange: (pinching: boolean) => void; isLandscape: boolean; controlsHidden: boolean; onToggleControls?: () => void; autoScroll: boolean; onToggleAutoScroll: () => void; onPlaybackEnd: () => void; onReplay: () => void };

const fullscreenCorners = [0, 90, 180, 270];

export function ReelVideo({ id, uri, modified, current, active, bottomInset, onPinchingChange, isLandscape, controlsHidden, onToggleControls, autoScroll, onToggleAutoScroll, onPlaybackEnd, onReplay }: Props) {
  const { fullscreen, setFullscreen, muted, setMuted } = usePlaybackPreferences();
  const [paused, setPaused] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);
  const [firstFrameRendered, setFirstFrameRendered] = useState(false);
  const [speeding, setSpeeding] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [speedSheetVisible, setSpeedSheetVisible] = useState(false);
  const [finished, setFinished] = useState(false);
  const notifiedEnd = useRef(false);
  const videoFit = !isLandscape && (fullscreen || controlsHidden) ? 'cover' : 'contain';
  const [nativeFullscreen, setNativeFullscreen] = useState(false);
  const nativeFullscreenOpen = useRef(false);
  const videoView = useRef<VideoView>(null);
  const mounted = useRef(true);
  const speedHeld = useRef(false);
  const selectedSpeed = useRef<PlaybackSpeed>(1);
  const suppressPress = useRef(false);
  const holdOnRight = useRef(false);
  const pinching = useRef(false);
  const pinchStart = useRef<{ distance: number; x: number; y: number } | null>(null);
  const bounds = useRef({ width: 0, height: 0 });
  const zoom = useRef(new Animated.Value(1)).current;
  const zoomX = useRef(new Animated.Value(0)).current;
  const zoomY = useRef(new Animated.Value(0)).current;
  const retryGeneration = useRef(0);
  const wasCurrent = useRef(current);
  const isCurrent = useRef(current);
  isCurrent.current = current;
  const shouldPlay = useRef(active && !paused);
  shouldPlay.current = active && !paused;
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = true;
    if (Platform.OS === 'android') {
      // Nearby reels also buffer, so keep each player's share of the app heap small.
      instance.bufferOptions = {
        preferredForwardBufferDuration: 4,
        maxBufferBytes: 12 * 1024 * 1024,
        minBufferForPlayback: 0.5,
        prioritizeTimeOverSizeThreshold: false,
      };
    }
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  const rewindFinishedVideo = useCallback(() => {
    player.currentTime = 0;
    notifiedEnd.current = false;
    setFinished(false);
    onReplay();
  }, [onReplay, player]);

  useEffect(() => { player.loop = nativeFullscreen || !autoScroll; }, [autoScroll, nativeFullscreen, player]);
  useEffect(() => { player.muted = muted; }, [muted, player]);

  useEventListener(player, 'playToEnd', () => {
    if (!current || !autoScroll || nativeFullscreenOpen.current) return;
    if (speedHeld.current) {
      speedHeld.current = false;
      player.playbackRate = selectedSpeed.current;
      setSpeeding(false);
    }
    setPaused(true);
    setFinished(true);
  });

  useEffect(() => {
    // Android opens a separate Activity for fullscreen, so the reel screen can become inactive.
    if (nativeFullscreen) return;
    if (active && !paused) player.play();
    else player.pause();
  }, [active, nativeFullscreen, paused, player]);

  useEffect(() => {
    const view = videoView.current;
    if (!fullscreen || !isLandscape || !active || !view || nativeFullscreenOpen.current || status === 'error' || retryFailed) return;
    nativeFullscreenOpen.current = true;
    if (finished) rewindFinishedVideo();
    setNativeFullscreen(true);
    void view.enterFullscreen().catch(() => {
      if (!mounted.current || !nativeFullscreenOpen.current) return;
      nativeFullscreenOpen.current = false;
      setNativeFullscreen(false);
      if (isCurrent.current) {
        setFullscreen(false);
        Alert.alert('Could not open full screen', 'You can keep watching in Fit mode.');
      }
    });
  }, [active, finished, fullscreen, isLandscape, retryFailed, rewindFinishedVideo, setFullscreen, status]);

  useEffect(() => {
    if (active && autoScroll && finished && !speedSheetVisible && !nativeFullscreen && !nativeFullscreenOpen.current && !notifiedEnd.current) {
      notifiedEnd.current = true;
      onPlaybackEnd();
    }
  }, [active, autoScroll, finished, nativeFullscreen, onPlaybackEnd, speedSheetVisible]);

  useEffect(() => {
    if (!active && speedHeld.current) {
      speedHeld.current = false;
      player.playbackRate = selectedSpeed.current;
      setSpeeding(false);
    }
  }, [active, player]);

  const resetZoom = () => {
    pinchStart.current = null;
    Animated.parallel([
      Animated.timing(zoom, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(zoomX, { toValue: 0, duration: 180, useNativeDriver: true }),
      Animated.timing(zoomY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  };

  const endPinch = () => {
    if (!pinching.current) return;
    pinching.current = false;
    resetZoom();
    onPinchingChange(false);
  };

  useEffect(() => {
    if (!active && pinching.current) endPinch();
  // The reset is needed only when this reel stops being active.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  const pinchPoints = (event: GestureResponderEvent) => {
    const [a, b] = event.nativeEvent.touches;
    if (!a || !b) return null;
    return { distance: Math.hypot(b.pageX - a.pageX, b.pageY - a.pageY), x: (a.locationX + b.locationX) / 2, y: (a.locationY + b.locationY) / 2 };
  };

  const startPinch = (event: GestureResponderEvent) => {
    const points = pinchPoints(event);
    if (!points || points.distance < 1) return;
    zoom.stopAnimation(); zoomX.stopAnimation(); zoomY.stopAnimation();
    zoom.setValue(1); zoomX.setValue(0); zoomY.setValue(0);
    pinchStart.current = points;
    pinching.current = true;
    suppressPress.current = true;
    endSpeedHold();
    onPinchingChange(true);
  };

  const movePinch = (event: GestureResponderEvent) => {
    const start = pinchStart.current;
    const points = pinchPoints(event);
    if (!start || !points) return;
    const scale = Math.max(1, Math.min(4, points.distance / start.distance));
    zoom.setValue(scale);
    zoomX.setValue((1 - scale) * (start.x - bounds.current.width / 2) + points.x - start.x);
    zoomY.setValue((1 - scale) * (start.y - bounds.current.height / 2) + points.y - start.y);
  };

  useEffect(() => {
    if (wasCurrent.current && !current) {
      retryGeneration.current += 1;
      player.pause();
      player.currentTime = 0;
      selectedSpeed.current = 1;
      player.playbackRate = 1;
      setSpeed(1);
      setSpeedSheetVisible(false);
      nativeFullscreenOpen.current = false;
      setNativeFullscreen(false);
      setFinished(false);
      notifiedEnd.current = false;
      setPaused(false);
      setRetrying(false);
      setRetryFailed(false);
      setFirstFrameRendered(false);
    }
    wasCurrent.current = current;
  }, [current, player]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      retryGeneration.current += 1;
      zoom.stopAnimation();
      zoomX.stopAnimation();
      zoomY.stopAnimation();
    };
  }, [zoom, zoomX, zoomY]);

  const retry = async () => {
    const request = ++retryGeneration.current;
    setRetrying(true);
    setRetryFailed(false);
    setFirstFrameRendered(false);
    try {
      await player.replaceAsync(uri);
      if (mounted.current && request === retryGeneration.current && shouldPlay.current) player.play();
    } catch {
      if (mounted.current && request === retryGeneration.current) setRetryFailed(true);
    } finally {
      if (mounted.current && request === retryGeneration.current) setRetrying(false);
    }
  };

  const startSpeedHold = () => {
    suppressPress.current = true;
    if (!active || status === 'error' || retryFailed) return;
    if (!holdOnRight.current) {
      playbackHaptic('hold');
      setSpeedSheetVisible(true);
      return;
    }
    if (finished) rewindFinishedVideo();
    speedHeld.current = true;
    player.playbackRate = 2;
    playbackHaptic('hold');
    if (paused) player.play();
    setSpeeding(true);
  };

  const endSpeedHold = () => {
    if (!speedHeld.current) return;
    speedHeld.current = false;
    player.playbackRate = selectedSpeed.current;
    if (paused) player.pause();
    setSpeeding(false);
  };

  const selectSpeed = (value: PlaybackSpeed) => {
    selectedSpeed.current = value;
    player.playbackRate = value;
    setSpeed(value);
    setSpeedSheetVisible(false);
  };

  const togglePlayback = () => {
    if (suppressPress.current) return;
    if (finished) rewindFinishedVideo();
    setPaused((value) => !value);
  };

  const toggleAutoScroll = () => {
    if (!autoScroll && finished) {
      rewindFinishedVideo();
      setPaused(false);
    }
    onToggleAutoScroll();
  };

  const toggleFullscreen = () => {
    if (!active || nativeFullscreenOpen.current) return;
    playbackHaptic();
    setFullscreen((value) => !value);
  };

  const exitLandscape = () => {
    if (!nativeFullscreenOpen.current) return;
    nativeFullscreenOpen.current = false;
    setFullscreen(false);
    if (player.status === 'readyToPlay') setPaused(!player.playing);
    setNativeFullscreen(false);
  };

  const progressBottom = Math.max(bottomInset, 8);
  const controlsBottom = progressBottom + 11;

  return (
    <View style={styles.container} onLayout={(event) => { bounds.current = event.nativeEvent.layout; }}
      onStartShouldSetResponderCapture={(event) => active && event.nativeEvent.touches.length >= 2}
      onMoveShouldSetResponderCapture={(event) => active && event.nativeEvent.touches.length >= 2}
      onResponderGrant={startPinch} onResponderMove={movePinch}
      onResponderEnd={(event) => { if (event.nativeEvent.touches.length < 2 && pinchStart.current) resetZoom(); }}
      onResponderRelease={endPinch} onResponderTerminate={endPinch}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: zoomX }, { translateY: zoomY }, { scale: zoom }] }]}>
        {current && <VideoView ref={videoView} player={player} nativeControls={false} fullscreenOptions={isLandscape ? { enable: true, orientation: 'landscape' } : { enable: false }} onFullscreenExit={isLandscape ? exitLandscape : undefined} contentFit={videoFit} surfaceType="textureView" onFirstFrameRender={() => { if (isCurrent.current) setFirstFrameRendered(true); }} style={StyleSheet.absoluteFill} />}
        {(!current || !firstFrameRendered) && <View pointerEvents="none" style={StyleSheet.absoluteFill}><FolderThumbnail id={id} uri={uri} modified={modified} visible={active || !current} contentFit={videoFit} /></View>}
      </Animated.View>
      {current && !controlsHidden && (status === 'loading' || status === 'idle') && <View pointerEvents="none" style={styles.loading}><Skeleton style={styles.loadingBar} /></View>}
      {current && (status === 'error' || retryFailed) ? <View style={styles.error}><Text style={styles.errorTitle}>Can't play this video</Text><Text style={styles.errorText}>It may have been moved, deleted, or use an unsupported format. Swipe to continue.</Text><Pressable accessibilityRole="button" onPress={retry} disabled={retrying} style={styles.retry}><Text style={styles.retryText}>{retrying ? 'Trying…' : 'Try again'}</Text></Pressable></View> : current ?
        <Pressable accessibilityRole="button" accessibilityLabel={paused ? 'Play video' : 'Pause video'} accessibilityHint="Hold the left side for playback options or the right side for double speed" delayLongPress={250} onPressIn={(event) => { suppressPress.current = false; holdOnRight.current = bounds.current.width > 0 && event.nativeEvent.locationX >= bounds.current.width / 2; }} onLongPress={startSpeedHold} onPressOut={endSpeedHold} onPress={togglePlayback} style={StyleSheet.absoluteFill}>
          {paused && !speeding && !controlsHidden && <View pointerEvents="none" style={styles.pauseOverlay}><Text style={styles.playIcon}>▶</Text></View>}
        </Pressable> : null}
      {current && speeding && !controlsHidden && <View pointerEvents="none" style={[styles.speedBadge, { bottom: Math.max(bottomInset, 8) + 22 }]}><Text style={styles.speedText}>2× speed</Text></View>}
      {current && !controlsHidden && status !== 'error' && !retryFailed && (
        <>
          <PlaybackProgress player={player} bottom={progressBottom} active={active && !nativeFullscreen} />
          {!nativeFullscreen && (
            <View pointerEvents="box-none" style={[styles.controls, { bottom: controlsBottom }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={muted ? 'Unmute video' : 'Mute video'}
                onPress={() => {
                  if (!active) return;
                  playbackHaptic();
                  setMuted((value) => !value);
                }}
                style={({ pressed }) => [styles.control, pressed && styles.controlPressed]}
              >
                <View pointerEvents="none" style={styles.controlBackground}>
                  <View style={styles.speakerIcon}>
                    <View style={styles.speakerBody} />
                    <View style={styles.speakerCone} />
                    {muted ? (
                      <>
                        <View style={[styles.muteStroke, { transform: [{ rotate: '45deg' }] }]} />
                        <View style={[styles.muteStroke, { transform: [{ rotate: '-45deg' }] }]} />
                      </>
                    ) : <View style={styles.soundWave} />}
                  </View>
                </View>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={fullscreen ? 'Exit full screen' : 'Enter full screen'}
                onPress={toggleFullscreen}
                style={({ pressed }) => [styles.control, pressed && styles.controlPressed]}
              >
                <View pointerEvents="none" style={styles.controlBackground}>
                  <View style={styles.fullscreenIcon}>
                    {fullscreenCorners.map((angle, index) => (
                      <View
                        key={angle}
                        style={[
                          styles.fullscreenCorner,
                          {
                            left: index === 0 || index === 3 ? 0 : 9,
                            top: index < 2 ? 0 : 9,
                            transform: [{ rotate: `${angle + (fullscreen ? 180 : 0)}deg` }],
                          },
                        ]}
                      />
                    ))}
                  </View>
                </View>
              </Pressable>
            </View>
          )}
        </>
      )}
      {current && <PlaybackSpeedSheet visible={speedSheetVisible} speed={speed} bottomInset={bottomInset} autoScroll={autoScroll} onToggleAutoScroll={toggleAutoScroll} controlsHidden={controlsHidden} onToggleControls={onToggleControls} onSelect={selectSpeed} onClose={() => setSpeedSheetVisible(false)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  controls: { position: 'absolute', right: 10, flexDirection: 'row', gap: 2 },
  control: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  controlBackground: { width: 35, height: 35, borderRadius: 17.5, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(24, 23, 32, 0.58)' },
  controlPressed: { opacity: 0.7 },
  speakerIcon: { width: 16, height: 14, justifyContent: 'center' },
  speakerBody: { width: 5, height: 6, borderRadius: 1, backgroundColor: '#F5EEFF' },
  speakerCone: { position: 'absolute', left: 3, borderRightWidth: 6, borderTopWidth: 6, borderBottomWidth: 6, borderRightColor: '#F5EEFF', borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  soundWave: { position: 'absolute', right: 0, width: 5, height: 10, borderRightWidth: 1.5, borderTopRightRadius: 5, borderBottomRightRadius: 5, borderColor: '#F5EEFF' },
  muteStroke: { position: 'absolute', right: 0, width: 6, height: 1.5, borderRadius: 1, backgroundColor: '#F5EEFF' },
  fullscreenIcon: { width: 14, height: 14 },
  fullscreenCorner: { position: 'absolute', width: 5, height: 5, borderTopWidth: 1.5, borderLeftWidth: 1.5, borderColor: '#F5EEFF' },
  container: { flex: 1, backgroundColor: '#000', overflow: 'hidden' }, loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' }, loadingBar: { width: 70, height: 5, borderRadius: 4 },
  pauseOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' }, playIcon: { color: '#FFF', backgroundColor: 'rgba(0,0,0,0.55)', overflow: 'hidden', fontSize: 26, paddingVertical: 15, paddingHorizontal: 20, borderRadius: 38 },
  speedBadge: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(24, 23, 32, 0.85)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 7 }, speedText: { color: '#F5EEFF', fontWeight: '700', fontSize: 13 },
  error: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', padding: 32 }, errorTitle: { color: '#F7F5FB', fontSize: 18, fontWeight: '700' }, errorText: { color: '#B9B3C1', textAlign: 'center', fontSize: 14, lineHeight: 21, marginTop: 10 }, retry: { padding: 12, marginTop: 10 }, retryText: { color: '#D3B5FF', fontWeight: '700' },
});
