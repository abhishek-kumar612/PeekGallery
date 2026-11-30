import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { FolderSettings } from '../lib/viewPreference';
import { playbackHaptic } from '../lib/playbackHaptics';

type Props = { visible: boolean; settings: FolderSettings; onChange: (settings: FolderSettings) => void; onClose: () => void; saveError: boolean };

export function FolderSettingsModal({ visible, settings, onChange, onClose, saveError }: Props) {
  const choice = (label: string, selected: boolean, icon: 'grid' | 'list' | 'two' | 'three' | 'asc' | 'desc', onPress: () => void) => (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: selected }} onPress={() => {
      if (!selected) playbackHaptic();
      onPress();
    }} style={[styles.choice, selected && styles.selected]}>
      {icon === 'list' ? <View style={styles.listIcon}>{[0, 1, 2].map((i) => <View key={i} style={[styles.line, selected && styles.selectedShape]} />)}</View> :
        icon === 'asc' || icon === 'desc' ? <Text style={[styles.orderIcon, selected && styles.selectedText]}>{icon === 'asc' ? 'A↓Z' : 'Z↓A'}</Text> :
        <View style={[styles.gridIcon, icon === 'three' && styles.gridIconThree]}>{Array.from({ length: icon === 'three' ? 6 : 4 }, (_, i) => <View key={i} style={[styles.square, icon === 'three' && styles.smallSquare, selected && styles.selectedShape]} />)}</View>}
    </Pressable>
  );
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.backdrop} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close settings" onPress={onClose} />
      <View style={styles.card}>
        <View style={styles.header}><Text style={styles.title}>Settings</Text><Pressable accessibilityRole="button" accessibilityLabel="Close settings" onPress={onClose} hitSlop={8}><Text style={styles.close}>×</Text></Pressable></View>
        <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
          <View style={styles.settingRow}><Text style={styles.label}>Layout</Text><View style={styles.options} accessibilityRole="radiogroup">{choice('Grid layout', settings.view === 'grid', 'grid', () => onChange({ ...settings, view: 'grid' }))}{choice('List layout', settings.view === 'list', 'list', () => onChange({ ...settings, view: 'list' }))}</View></View>
          <View style={styles.settingRow}><View style={styles.labelGroup}><Text style={styles.label}>Grid columns</Text><Text style={styles.hint}>Applies to grid layout</Text></View><View style={styles.options} accessibilityRole="radiogroup">{choice('2 columns', settings.columns === 2, 'two', () => onChange({ ...settings, columns: 2 }))}{choice('3 columns', settings.columns === 3, 'three', () => onChange({ ...settings, columns: 3 }))}</View></View>
          <View style={styles.settingRow}><Text style={styles.label}>Folder order</Text><View style={styles.options} accessibilityRole="radiogroup">{choice('A to Z', settings.order === 'asc', 'asc', () => onChange({ ...settings, order: 'asc' }))}{choice('Z to A', settings.order === 'desc', 'desc', () => onChange({ ...settings, order: 'desc' }))}</View></View>
          {saveError && <Text style={styles.error}>Couldn't save settings. Try changing an option again.</Text>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.72)' },
  card: { width: '100%', maxWidth: 420, maxHeight: '80%', borderRadius: 24, padding: 22, backgroundColor: '#211F2BEF', borderWidth: 1, borderColor: '#4A4358' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }, title: { color: '#F8F5FF', fontSize: 19, fontWeight: '800' }, close: { color: '#DAD3E3', fontSize: 29, paddingHorizontal: 4 },
  settingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 11 }, labelGroup: { flex: 1 }, label: { color: '#DAD3E3', fontSize: 14, fontWeight: '700', flexShrink: 1 }, options: { flexDirection: 'row', gap: 8 }, choice: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 13, borderWidth: 1, borderColor: '#45404E', backgroundColor: '#292632' }, selected: { backgroundColor: '#C7A5FF', borderColor: '#C7A5FF' },
  gridIcon: { width: 19, flexDirection: 'row', flexWrap: 'wrap', gap: 3 }, gridIconThree: { width: 21 }, square: { width: 8, height: 8, borderRadius: 2, backgroundColor: '#DAD3E3' }, smallSquare: { width: 5, height: 6, borderRadius: 1 }, listIcon: { gap: 4 }, line: { width: 20, height: 3, borderRadius: 2, backgroundColor: '#DAD3E3' }, selectedShape: { backgroundColor: '#21172E' }, orderIcon: { color: '#DAD3E3', fontWeight: '800', fontSize: 14 }, selectedText: { color: '#21172E' }, hint: { color: '#A9A2B6', fontSize: 11, marginTop: 4 }, error: { color: '#FFB5B5', marginTop: 16, fontSize: 13 },
});
