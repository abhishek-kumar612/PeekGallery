import { useEffect, useState } from 'react';
import { Image } from 'expo-image';
import type { VideoThumbnail } from 'expo-video';
import { StyleSheet, Text, View } from 'react-native';

import { getCachedVideoThumbnail, getVideoThumbnail } from '../lib/thumbnails';
import { Skeleton } from './Skeleton';

type Props = { id: string; uri: string; modified: number; visible: boolean; contentFit?: 'cover' | 'contain' };

export function FolderThumbnail({ id, uri, modified, visible, contentFit = 'cover' }: Props) {
  const key = `${id}:${modified}`;
  const [result, setResult] = useState<{ key: string; thumbnail?: VideoThumbnail; failed?: boolean }>(() => ({ key, thumbnail: getCachedVideoThumbnail(key) }));

  useEffect(() => {
    if (!visible || (result.key === key && (result.thumbnail || result.failed))) return;
    let mounted = true;
    const controller = new AbortController();
    const cached = getCachedVideoThumbnail(key);
    if (cached) { setResult({ key, thumbnail: cached }); return; }
    void getVideoThumbnail(key, uri, controller.signal).then((image) => {
      if (mounted) setResult({ key, thumbnail: image });
    }).catch(() => {
      if (mounted) setResult({ key, failed: true });
    });
    return () => { mounted = false; controller.abort(); };
  }, [key, uri, visible, result]);

  if (result.key === key && result.thumbnail) return <Image source={result.thumbnail} style={StyleSheet.absoluteFill} contentFit={contentFit} />;
  if (result.key === key && result.failed) return <View style={[StyleSheet.absoluteFill, styles.fallback]} accessibilityLabel="Thumbnail unavailable"><Text style={styles.fallbackText}>▧</Text></View>;
  return visible ? <Skeleton style={StyleSheet.absoluteFill} /> : null;
}

const styles = StyleSheet.create({ fallback: { alignItems: 'center', justifyContent: 'center' }, fallbackText: { color: '#8D8999', fontSize: 24 } });
