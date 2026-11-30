import { useEffect, useState } from 'react';
import { File, FileMode } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';
import type { Asset } from 'expo-media-library/legacy';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = bytes / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) { size /= 1024; unit += 1; }
  return `${size.toFixed(size < 10 ? 2 : 1)} ${units[unit]}`;
}

function dateLabel(asset: Asset): string {
  const time = asset.creationTime > 0 ? asset.creationTime : asset.modificationTime;
  if (!Number.isFinite(time) || time <= 0) return 'Unavailable';
  const date = new Date(time);
  return Number.isNaN(date.getTime()) ? 'Unavailable' : date.toLocaleString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

function getSize(uri: string): number | null {
  try {
    let size: number | null | undefined;
    if (uri.startsWith('file://')) {
      const info = new File(uri).info();
      size = info.exists ? info.size : null;
    } else if (uri.startsWith('content://')) {
      // Query the descriptor size without asking the provider to read the video.
      const handle = new File(uri).open(FileMode.ReadOnly);
      try { size = handle.size; } finally { handle.close(); }
    }
    return typeof size === 'number' && Number.isFinite(size) && size > 0 ? size : null;
  } catch {
    return null;
  }
}

export function VideoInfoModal({ asset, visible, onClose }: { asset: Asset | undefined; visible: boolean; onClose: () => void }) {
  const [size, setSize] = useState<string>('Loading…');

  useEffect(() => {
    if (!visible || !asset) return;
    let active = true;
    setSize('Loading…');
    void (async () => {
      let bytes = getSize(asset.uri);
      if (bytes === null && Platform.OS === 'android') {
        try {
          const uri = await MediaLibrary.getAssetContentUriAsync(asset.id);
          if (active) bytes = getSize(uri);
        } catch {
          // The media provider may no longer grant access to this video.
        }
      }
      if (active) setSize(bytes === null ? 'Unavailable' : fileSize(bytes));
    })();
    return () => { active = false; };
  }, [asset, visible]);

  const resolution = asset && asset.width > 0 && asset.height > 0 ? `${asset.width} × ${asset.height}` : 'Unavailable';

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <View style={styles.backdrop} accessibilityViewIsModal>
      <Pressable accessibilityRole="button" accessibilityLabel="Close video information" onPress={onClose} style={StyleSheet.absoluteFill} />
      <View style={styles.card}>
        <View style={styles.header}><Text style={styles.heading}>Video info</Text><Pressable accessibilityRole="button" accessibilityLabel="Close video information" onPress={onClose} hitSlop={8} style={styles.close}><Text style={styles.closeText}>×</Text></Pressable></View>
        <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
          <View style={styles.row}><Text style={styles.label}>Name</Text><Text selectable style={styles.value}>{asset?.filename || 'Unavailable'}</Text></View>
          <View style={styles.divider} />
          <View style={styles.row}><Text style={styles.label}>Date & time</Text><Text style={styles.value}>{asset ? dateLabel(asset) : 'Unavailable'}</Text></View>
          <View style={styles.divider} />
          <View style={styles.row}><Text style={styles.label}>Size</Text><Text style={styles.value}>{size}</Text></View>
          <View style={styles.divider} />
          <View style={styles.row}><Text style={styles.label}>Resolution</Text><Text style={styles.value}>{resolution}</Text></View>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0, 0, 0, 0.72)' },
  card: { width: '100%', maxWidth: 420, maxHeight: '80%', borderRadius: 24, paddingHorizontal: 22, paddingTop: 18, paddingBottom: 12, backgroundColor: '#211F2BEF', borderWidth: 1, borderColor: '#4A4358' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }, heading: { color: '#F8F5FF', fontSize: 19, fontWeight: '800' }, close: { height: 38, width: 38, alignItems: 'center', justifyContent: 'center' }, closeText: { color: '#DAD3E3', fontSize: 27 },
  row: { paddingVertical: 14 }, label: { color: '#A9A2B6', fontSize: 12, fontWeight: '700', marginBottom: 6 }, value: { color: '#F6F2FA', fontSize: 15, fontWeight: '600', lineHeight: 21 }, divider: { height: StyleSheet.hairlineWidth, backgroundColor: '#514A5A' },
});
