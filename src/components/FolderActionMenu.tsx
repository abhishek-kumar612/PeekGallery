import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type FolderMenuAnchor = { x: number; y: number; width: number; height: number };

const actions = ['Rename', 'Pin', 'Hide'] as const;
const iconColor = '#C7A5FF';
const rowHeight = 46;
const menuHeight = rowHeight * actions.length + 14;

function ActionIcon({ action }: { action: typeof actions[number] }) {
  return <View style={styles.icon} accessible={false}>
    {action === 'Rename' && <View style={styles.pencil}><View style={styles.pencilTip} /></View>}
    {action === 'Pin' && <View style={styles.pin}><View style={styles.pinHead} /><View style={styles.pinBody} /><View style={styles.pinPoint} /></View>}
    {action === 'Hide' && <><View style={styles.eye}><View style={styles.pupil} /></View><View style={styles.eyeSlash} /></>}
  </View>;
}

export function FolderActionMenu({ anchor, onClose }: { anchor: FolderMenuAnchor; onClose: () => void }) {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  const leftEdge = insets.left + 12;
  const rightEdge = anchor.width - insets.right - 12;
  const width = Math.min(176, rightEdge - leftEdge);
  const left = Math.max(leftEdge, Math.min(anchor.x - 24, rightEdge - width));
  const bottom = anchor.height - insets.bottom - 12;
  const below = anchor.y + 10;
  const top = Math.max(insets.top + 12, below + menuHeight <= bottom ? below : anchor.y - menuHeight - 10);

  return <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
    <Pressable accessibilityRole="button" accessibilityLabel="Dismiss folder actions" onPress={onClose} style={styles.backdrop} />
    <View accessibilityRole="menu" accessibilityLabel="Folder actions" style={[styles.menu, { top, left, width }]}>
      {actions.map((action) => (
        <View key={action} accessible accessibilityRole="menuitem" accessibilityLabel={action} accessibilityState={{ disabled: true }} style={styles.row}>
          <ActionIcon action={action} />
          <Text maxFontSizeMultiplier={1.5} style={styles.label}>{action}</Text>
        </View>
      ))}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(6,6,12,0.32)' },
  menu: { position: 'absolute', padding: 6, borderWidth: 1, borderColor: '#4B4059', borderRadius: 16, backgroundColor: '#201C2A', elevation: 8, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  row: { height: rowHeight, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10 },
  label: { color: '#F2EAFB', fontSize: 15, fontWeight: '600' },
  icon: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  pencil: { width: 14, height: 5, borderWidth: 1.5, borderColor: iconColor, borderRadius: 1, transform: [{ rotate: '-45deg' }] },
  pencilTip: { position: 'absolute', left: -4, top: -1.5, borderRightWidth: 3, borderTopWidth: 2.5, borderBottomWidth: 2.5, borderRightColor: iconColor, borderTopColor: 'transparent', borderBottomColor: 'transparent' },
  pin: { width: 12, height: 17, alignItems: 'center', transform: [{ rotate: '28deg' }] },
  pinHead: { width: 9, height: 2, borderRadius: 1, backgroundColor: iconColor },
  pinBody: { width: 7, height: 7, borderWidth: 1.5, borderColor: iconColor, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  pinPoint: { width: 1.5, height: 6, borderRadius: 1, backgroundColor: iconColor },
  eye: { width: 18, height: 11, borderWidth: 1.5, borderColor: iconColor, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  pupil: { width: 4, height: 4, borderRadius: 2, backgroundColor: iconColor },
  eyeSlash: { position: 'absolute', width: 21, height: 1.5, backgroundColor: iconColor, transform: [{ rotate: '-45deg' }] },
});
