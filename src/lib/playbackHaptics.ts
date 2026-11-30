import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export function playbackHaptic(kind: 'selection' | 'hold' = 'selection') {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;

  const feedback = Platform.OS === 'android'
    ? Haptics.performAndroidHapticsAsync(kind === 'hold' ? Haptics.AndroidHaptics.Gesture_Start : Haptics.AndroidHaptics.Segment_Tick)
    : kind === 'hold' ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light) : Haptics.selectionAsync();

  // Playback controls still work on devices and builds without native haptics.
  void feedback.catch(() => {});
}
