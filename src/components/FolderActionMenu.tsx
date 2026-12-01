import { useEffect } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { FolderAction } from '../lib/folderOrganization';

export type FolderMenuAnchor = { x: number; y: number; width: number; height: number };

const actions = ['pin', 'hide'] as const;
const iconColor = '#C7A5FF';
const iconBackground = '#332940';
const rowHeight = 50;
const rowGap = 4;
const menuPadding = 7;
const menuHeight = rowHeight * actions.length + rowGap + 2 * (menuPadding + 1);

function ActionIcon({ action, selected }: { action: FolderAction; selected: boolean }) {
  const showSlash = action === 'pin' ? selected : !selected;
  return <View style={styles.icon} accessible={false}>
    {action === 'pin' ? (
      <View style={styles.pin}>
        <View style={styles.pinHead} />
        <View style={styles.pinStem} />
        <View style={styles.pinShoulder} />
        <View style={styles.pinPoint} />
      </View>
    ) : (
      <><View style={styles.eye} /><View style={styles.pupil} /></>
    )}
    {showSlash && <View style={styles.slashCutout}><View style={styles.slash} /></View>}
  </View>;
}

type Props = { anchor: FolderMenuAnchor; pinned: boolean; hidden: boolean; onAction: (action: FolderAction) => void; onClose: () => void };

export function FolderActionMenu({ anchor, pinned, hidden, onAction, onClose }: Props) {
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
  const width = Math.min(194, rightEdge - leftEdge);
  const left = Math.max(leftEdge, Math.min(anchor.x - 30, rightEdge - width));
  const bottom = anchor.height - insets.bottom - 12;
  const below = anchor.y + 10;
  const top = Math.max(insets.top + 12, below + menuHeight <= bottom ? below : anchor.y - menuHeight - 10);

  return <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
    <Pressable accessibilityRole="button" accessibilityLabel="Dismiss folder actions" onPress={onClose} style={styles.backdrop} />
    <View accessibilityRole="menu" accessibilityLabel="Folder actions" style={[styles.menu, { top, left, width }]}>
      {actions.map((action) => {
        const selected = action === 'pin' ? pinned : hidden;
        const label = action === 'pin' ? (selected ? 'Unpin' : 'Pin') : (selected ? 'Unhide' : 'Hide');
        return <Pressable key={action} accessibilityRole="menuitem" accessibilityLabel={label} onPress={() => onAction(action)} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
          <ActionIcon action={action} selected={selected} />
          <Text maxFontSizeMultiplier={1.5} style={styles.label}>{label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(6,6,12,0.32)' },
  menu: { position: 'absolute', padding: menuPadding, gap: rowGap, borderWidth: 1, borderColor: '#4B4059', borderRadius: 19, backgroundColor: '#211D2B', elevation: 9, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } },
  row: { height: rowHeight, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 9, borderRadius: 12 },
  rowPressed: { backgroundColor: '#3B3049' },
  label: { color: '#F5EFFB', fontSize: 16, fontWeight: '700' },
  icon: { width: 34, height: 34, borderRadius: 10, backgroundColor: iconBackground, alignItems: 'center', justifyContent: 'center' },
  pin: { width: 16, height: 20, alignItems: 'center', transform: [{ rotate: '35deg' }] },
  pinHead: { width: 12, height: 3, borderRadius: 1.5, backgroundColor: iconColor },
  pinStem: { width: 7, height: 6, backgroundColor: iconColor },
  pinShoulder: { width: 14, height: 4, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 1, borderBottomRightRadius: 1, backgroundColor: iconColor },
  pinPoint: { width: 1.5, height: 7, borderRadius: 1, backgroundColor: iconColor },
  eye: { width: 15, height: 15, borderWidth: 1.6, borderColor: iconColor, borderTopLeftRadius: 11, borderBottomRightRadius: 11, borderTopRightRadius: 3, borderBottomLeftRadius: 3, transform: [{ rotate: '45deg' }] },
  pupil: { position: 'absolute', width: 5, height: 5, borderRadius: 3, backgroundColor: iconColor },
  slashCutout: { position: 'absolute', width: 24, height: 4, borderRadius: 2, backgroundColor: iconBackground, justifyContent: 'center', transform: [{ rotate: '-45deg' }] },
  slash: { height: 1.6, borderRadius: 1, backgroundColor: iconColor },
});
