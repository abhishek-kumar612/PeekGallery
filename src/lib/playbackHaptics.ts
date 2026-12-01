import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const androidFeedback = {
  selection: Haptics.AndroidHaptics.Segment_Tick,
  hold: Haptics.AndroidHaptics.Gesture_Start,
  confirm: Haptics.AndroidHaptics.Context_Click,
};

export function playbackHaptic(kind: keyof typeof androidFeedback = 'selection') {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;

  const feedback = Platform.OS === 'android'
    ? Haptics.performAndroidHapticsAsync(androidFeedback[kind])
    : kind === 'selection' ? Haptics.selectionAsync() : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

  // Haptics are optional on devices and builds without native support.
  void feedback.catch(() => {});
}
