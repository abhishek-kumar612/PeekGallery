import { createContext, useContext, useEffect, useRef, type PropsWithChildren } from 'react';
import { AccessibilityInfo, Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

const SkeletonOpacity = createContext<Animated.Value | null>(null);

export function SkeletonProvider({ children }: PropsWithChildren) {
  const opacity = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    let mounted = true;
    let animation: Animated.CompositeAnimation | undefined;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!mounted || reduced) return;
      animation = Animated.loop(Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 850, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.55, duration: 850, useNativeDriver: true }),
      ]));
      animation.start();
    }).catch(() => {});
    return () => { mounted = false; animation?.stop(); };
  }, [opacity]);
  return <SkeletonOpacity.Provider value={opacity}>{children}</SkeletonOpacity.Provider>;
}

export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const opacity = useContext(SkeletonOpacity);
  return <Animated.View accessible={false} style={[styles.fill, style, opacity ? { opacity } : undefined]} />;
}

export function SkeletonGrid({ variant, count = 6 }: { variant: 'folder-grid' | 'folder-list' | 'video'; count?: number }) {
  const isList = variant === 'folder-list';
  const isVideo = variant === 'video';
  return <View accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.grid}>
    {Array.from({ length: count }, (_, index) => <View key={index} style={[styles.item, isVideo ? styles.videoItem : isList ? styles.listItem : styles.folderItem]}>
      <Skeleton style={isList ? styles.listArt : [styles.art, isVideo ? styles.videoArt : styles.folderArt]} />
      {!isVideo && <View style={isList ? styles.listDetails : undefined}><Skeleton style={styles.title} /><Skeleton style={styles.caption} /></View>}
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  fill: { backgroundColor: '#2C2936' }, grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  item: { marginBottom: 14 }, folderItem: { width: '49%', paddingRight: 4 }, videoItem: { width: '32%', marginBottom: 6 }, listItem: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 14 },
  art: { width: '100%' }, folderArt: { aspectRatio: 1.12, borderRadius: 20 }, videoArt: { aspectRatio: 0.78, borderRadius: 12 }, listArt: { width: 78, height: 78, borderRadius: 15 }, listDetails: { flex: 1 },
  title: { width: '65%', height: 13, borderRadius: 6, marginTop: 11 }, caption: { width: '37%', height: 10, borderRadius: 5, marginTop: 8 },
});
