import { useCallback, useEffect, useRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { playbackHaptic } from '../lib/playbackHaptics';

export type PlaybackSpeed = 0.5 | 1 | 1.5 | 2;
const speeds: PlaybackSpeed[] = [0.5, 1, 1.5, 2];
const TOGGLE_CLOSE_DELAY_MS = 200;

type Props = { visible: boolean; speed: PlaybackSpeed; bottomInset: number; fullScreen: boolean; onToggleFullScreen: () => void; onOpenLandscape?: () => void; onDismiss?: () => void; autoScroll: boolean; onToggleAutoScroll: () => void; onSelect: (speed: PlaybackSpeed) => void; onClose: () => void };

export function PlaybackSpeedSheet({ visible, speed, bottomInset, fullScreen, onToggleFullScreen, onOpenLandscape, onDismiss, autoScroll, onToggleAutoScroll, onSelect, onClose }: Props) {
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelDelayedClose = useCallback(() => {
    if (closeTimer.current === null) return;
    clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }, []);

  useEffect(() => {
    if (!visible) cancelDelayedClose();
    return cancelDelayedClose;
  }, [visible, cancelDelayedClose]);

  const closeSheet = () => {
    cancelDelayedClose();
    onClose();
  };

  const toggleAndClose = (toggle: () => void) => {
    cancelDelayedClose();
    playbackHaptic();
    toggle();
    closeTimer.current = setTimeout(closeSheet, TOGGLE_CLOSE_DELAY_MS);
  };

  const selectFullScreen = () => {
    if (!onOpenLandscape) {
      toggleAndClose(onToggleFullScreen);
      return;
    }
    cancelDelayedClose();
    playbackHaptic();
    onOpenLandscape();
  };

  return <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={closeSheet} onDismiss={onDismiss}>
    <View style={styles.backdrop} accessibilityViewIsModal>
      <Pressable accessibilityRole="button" accessibilityLabel="Close playback options" onPress={closeSheet} style={StyleSheet.absoluteFill} />
      <View style={[styles.sheet, { paddingBottom: Math.max(bottomInset, 20) + 8 }]}>
        <View style={styles.handle} />
        <View style={styles.headingRow}><View style={styles.headingText}><Text style={styles.title}>Playback options</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close playback options" onPress={() => { playbackHaptic(); closeSheet(); }} hitSlop={8} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable></View>
        <View style={styles.sectionHeading}><View style={styles.iconBox} accessible={false}><Text style={styles.speedIcon}>◷</Text></View><Text style={styles.sectionTitle}>Playback speed</Text></View>
        <View style={styles.options} accessibilityRole="radiogroup">
          {speeds.map((option) => <Pressable key={option} accessibilityRole="radio" accessibilityLabel={`${option} times speed`} accessibilityState={{ checked: speed === option }} onPress={() => { cancelDelayedClose(); playbackHaptic(); onSelect(option); }} style={[styles.option, speed === option && styles.selected]}><Text style={[styles.optionText, speed === option && styles.selectedText]}>{option}×</Text></Pressable>)}
        </View>
        <Pressable
          accessibilityRole={onOpenLandscape ? 'button' : 'switch'}
          accessibilityLabel={onOpenLandscape ? 'Open landscape full screen' : 'Full screen for this video'}
          accessibilityState={onOpenLandscape ? undefined : { checked: fullScreen }}
          onPress={selectFullScreen}
          style={styles.fullScreenRow}
        >
          <View style={styles.iconBox} accessible={false}><View style={styles.expandIcon}><View style={[styles.corner, styles.topLeft]} /><View style={[styles.corner, styles.topRight]} /><View style={[styles.corner, styles.bottomLeft]} /><View style={[styles.corner, styles.bottomRight]} /></View></View>
          <Text style={styles.sectionTitle}>Full screen</Text>
          {onOpenLandscape ? <View style={styles.chevron} /> : <View style={[styles.toggle, fullScreen && styles.toggleSelected]}><View style={[styles.knob, fullScreen && styles.knobSelected]} /></View>}
        </Pressable>
        <Pressable accessibilityRole="switch" accessibilityLabel="Auto scroll" accessibilityState={{ checked: autoScroll }} onPress={() => toggleAndClose(onToggleAutoScroll)} style={styles.fullScreenRow}>
          <View style={styles.iconBox} accessible={false}>
            <View style={styles.autoScrollIcon}>
              <View style={styles.reelFrame}><View style={styles.reelPlay} /></View>
              <View style={[styles.scrollChevron, styles.firstChevron]} />
              <View style={[styles.scrollChevron, styles.secondChevron]} />
            </View>
          </View>
          <Text style={styles.sectionTitle}>Auto scroll</Text>
          <View style={[styles.toggle, autoScroll && styles.toggleSelected]}><View style={[styles.knob, autoScroll && styles.knobSelected]} /></View>
        </Pressable>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0, 0, 0, 0.65)' },
  sheet: { backgroundColor: '#1B1923', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 22, paddingTop: 10, borderWidth: 1, borderColor: '#3B3547' },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: '#70697B', alignSelf: 'center', marginBottom: 18 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 }, headingText: { flex: 1 }, title: { color: '#F8F5FF', fontSize: 20, fontWeight: '800' }, close: { height: 36, width: 36, borderRadius: 18, backgroundColor: '#302C3A', alignItems: 'center', justifyContent: 'center' }, closeText: { color: '#DAD3E3', fontSize: 25, lineHeight: 29 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 }, sectionTitle: { flex: 1, color: '#F8F5FF', fontSize: 15, fontWeight: '700' }, iconBox: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#30283E', alignItems: 'center', justifyContent: 'center' }, speedIcon: { color: '#C7A5FF', fontSize: 23, lineHeight: 27, textAlign: 'center', includeFontPadding: false },
  options: { flexDirection: 'row', gap: 8 }, option: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 13, borderWidth: 1, borderColor: '#45404E', backgroundColor: '#292632' }, selected: { borderColor: '#C7A5FF', backgroundColor: '#C7A5FF' }, optionText: { color: '#DAD3E3', fontSize: 15, fontWeight: '700' }, selectedText: { color: '#21172E' },
  fullScreenRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20, paddingTop: 18, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#514A5A' }, toggle: { width: 46, height: 27, borderRadius: 14, padding: 3, justifyContent: 'center', backgroundColor: '#514A5A' }, toggleSelected: { backgroundColor: '#C7A5FF' }, knob: { width: 21, height: 21, borderRadius: 11, backgroundColor: '#F8F5FF' }, knobSelected: { alignSelf: 'flex-end', backgroundColor: '#21172E' },
  chevron: { width: 9, height: 9, marginRight: 7, borderTopWidth: 2, borderRightWidth: 2, borderColor: '#C7A5FF', transform: [{ rotate: '45deg' }] },
  expandIcon: { width: 18, height: 18 }, corner: { position: 'absolute', width: 6, height: 6, borderColor: '#C7A5FF' }, topLeft: { top: 0, left: 0, borderTopWidth: 2, borderLeftWidth: 2 }, topRight: { top: 0, right: 0, borderTopWidth: 2, borderRightWidth: 2 }, bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 2, borderLeftWidth: 2 }, bottomRight: { bottom: 0, right: 0, borderBottomWidth: 2, borderRightWidth: 2 },
  autoScrollIcon: { width: 24, height: 20, justifyContent: 'center' },
  reelFrame: { width: 13, height: 19, borderWidth: 1.5, borderColor: '#C7A5FF', borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  reelPlay: { marginLeft: 1, borderTopWidth: 2.5, borderBottomWidth: 2.5, borderLeftWidth: 4, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: '#C7A5FF' },
  scrollChevron: { position: 'absolute', right: 1, width: 6, height: 6, borderRightWidth: 1.5, borderBottomWidth: 1.5, borderColor: '#C7A5FF', transform: [{ rotate: '45deg' }] },
  firstChevron: { top: 4, opacity: 0.65 },
  secondChevron: { top: 10 },
});
