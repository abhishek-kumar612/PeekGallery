import { useEffect, useRef } from 'react';
import { useEventListener } from 'expo';
import type { VideoPlayer } from 'expo-video';
import { Animated, Easing, StyleSheet, View } from 'react-native';

export function PlaybackProgress({ player, bottom, active }: { player: VideoPlayer; bottom: number; active: boolean }) {
  const progress = useRef(new Animated.Value(0)).current;
  const previous = useRef(0);

  useEffect(() => {
    if (!active) return;
    player.timeUpdateEventInterval = 0.2;
    return () => {
      progress.stopAnimation();
      player.timeUpdateEventInterval = 0;
    };
  }, [active, player, progress]);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (!active) return;
    const duration = player.duration;
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(currentTime)) return;
    const value = Math.min(1, Math.max(0, currentTime / duration));
    if (value < previous.current) {
      progress.stopAnimation();
      progress.setValue(value);
    } else {
      Animated.timing(progress, { toValue: value, duration: 190, easing: Easing.linear, useNativeDriver: true }).start();
    }
    previous.current = value;
  });

  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    if (active && !isPlaying) {
      progress.stopAnimation();
      // The latest timeUpdate is enough here. Reading currentTime blocks on Android's main thread.
      progress.setValue(previous.current);
    }
  });

  return <View pointerEvents="none" accessibilityLabel="Video playback progress" style={[styles.track, { bottom }]}>
    <Animated.View style={[styles.fill, { transform: [{ scaleX: progress }] }]} />
  </View>;
}

const styles = StyleSheet.create({
  track: { position: 'absolute', left: 16, right: 16, height: 3, backgroundColor: 'rgba(220, 213, 232, 0.4)', borderRadius: 2, overflow: 'hidden' },
  fill: { width: '100%', height: '100%', backgroundColor: '#C7A5FF', transformOrigin: 'left center' },
});
