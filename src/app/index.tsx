import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Alert, Animated, AppState, FlatList, Image, Linking, Pressable, RefreshControl, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as MediaLibrary from 'expo-media-library/legacy';
import { router } from 'expo-router';

import { getFolderVideos, getVideoFolders, isValidVideo, type VideoFolder } from '../lib/media';
import { FolderThumbnail } from '../components/FolderThumbnail';
import { SkeletonGrid } from '../components/Skeleton';
import { defaultFolderSettings, loadFolderSettings, saveFolderSettings, type FolderSettings } from '../lib/viewPreference';
import { FolderSettingsModal } from '../components/FolderSettingsModal';
import { FolderActionMenu, type FolderMenuAnchor } from '../components/FolderActionMenu';
import { useScreenActive } from '../hooks/useScreenActive';
import { loadFavourites, useFavourites } from '../lib/favourites';
import { defaultFolderOrganization, loadFolderOrganization, organizeFolders, saveFolderOrganization, toggleFolderAction, type FolderAction } from '../lib/folderOrganization';
import { playbackHaptic } from '../lib/playbackHaptics';

type HomeFolder = Omit<VideoFolder, 'latest'> & { latest?: VideoFolder['latest']; kind?: 'all' | 'favourites' };
const folderKey = (folder: HomeFolder) => folder.kind ?? `album:${folder.id}`;

export default function HomeScreen() {
  const screenActive = useScreenActive();
  const [permission, requestPermission, getPermission] = MediaLibrary.usePermissions({ granularPermissions: ['video'] });
  const [folders, setFolders] = useState<VideoFolder[]>([]);
  const [allFolder, setAllFolder] = useState<HomeFolder | null>(null);
  const favourites = useFavourites();
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [visibleFolders, setVisibleFolders] = useState<Set<string>>(new Set());
  const [settings, setSettings] = useState<FolderSettings>(defaultFolderSettings);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [organization, setOrganization] = useState(defaultFolderOrganization);
  const [folderMenu, setFolderMenu] = useState<{ key: string; anchor: FolderMenuAnchor } | null>(null);
  const screenRef = useRef<ComponentRef<typeof View>>(null);
  const [saveError, setSaveError] = useState(false);
  const saveGeneration = useRef(0);
  const { width } = useWindowDimensions();
  const folderView = settings.view;
  const sortedFolders = useMemo<HomeFolder[]>(() => {
    const ordered = settings.order === 'desc' ? [...folders].reverse() : folders;
    const specialFolders: HomeFolder[] = [];
    if (allFolder) specialFolders.push(allFolder);
    const validFavourites = favourites.videos.filter(isValidVideo);
    if (validFavourites.length > 0) {
      specialFolders.push({ id: '__peek_favourites__', title: 'Favourites', count: validFavourites.length, latest: validFavourites[0], kind: 'favourites' });
    }
    return organizeFolders([...specialFolders, ...ordered], folderKey, organization);
  }, [allFolder, folders, settings.order, favourites.videos, organization]);
  const hiddenKeys = useMemo(() => new Set(organization.hidden), [organization.hidden]);
  const folderWidth = Math.max(0, (width - 44 - (settings.columns - 1) * 14) / settings.columns);
  const [viewLoaded, setViewLoaded] = useState(false);
  const [permissionError, setPermissionError] = useState(false);
  const [requestingPermission, setRequestingPermission] = useState(false);
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: HomeFolder }[] }) => {
    setVisibleFolders(new Set(viewableItems.map(({ item }) => item.id)));
  }).current;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 10 }).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const refresh = useCallback(() => setRefreshKey((value) => value + 1), []);
  const pullToRefresh = useCallback(() => { setRefreshing(true); refresh(); }, [refresh]);
  const closeFolderMenu = useCallback(() => setFolderMenu(null), []);

  const openFolderMenu = (key: string, event: GestureResponderEvent) => {
    const { pageX, pageY } = event.nativeEvent;
    screenRef.current?.measure((_x, _y, width, height, screenX, screenY) => {
      if (width <= 0 || height <= 0) return;
      setFolderMenu({ key, anchor: { x: pageX - screenX, y: pageY - screenY, width, height } });
      playbackHaptic('hold');
    });
  };

  const applyFolderAction = (action: FolderAction) => {
    if (!folderMenu) return;
    const next = toggleFolderAction(organization, folderMenu.key, action);
    closeFolderMenu();
    try {
      saveFolderOrganization(next);
      setOrganization(next);
      playbackHaptic('confirm');
    } catch {
      Alert.alert('Could not save folder changes', 'Please try again.');
    }
  };

  useEffect(() => {
    let active = true;
    void Promise.all([loadFolderSettings(), loadFolderOrganization()]).then(([value, savedOrganization]) => {
      if (active) {
        setSettings(value);
        setOrganization(savedOrganization);
        setViewLoaded(true);
      }
    });
    return () => { active = false; };
  }, []);

  const updateSettings = (next: FolderSettings) => {
    const request = ++saveGeneration.current;
    setSettings(next);
    setSaveError(false);
    void saveFolderSettings(next).catch(() => { if (request === saveGeneration.current) setSaveError(true); });
  };

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission().catch(() => setPermissionError(true));
    });
    return () => subscription.remove();
  }, [getPermission]);

  useEffect(() => {
    if (!permission?.granted) {
      setFolders([]);
      setAllFolder(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    void Promise.allSettled([getVideoFolders(controller.signal), getFolderVideos(undefined, undefined, 1, controller.signal)]).then(([albums, library]) => {
      if (!active) return;
      if (albums.status === 'fulfilled') setFolders(albums.value);
      if (library.status === 'fulfilled') {
        const { totalCount, skippedCount, assets } = library.value;
        setAllFolder({ id: '__peek_all__', title: 'All', count: totalCount - skippedCount, latest: assets[0], kind: 'all' });
      }
      setError(albums.status === 'rejected' || library.status === 'rejected');
    }).finally(() => {
      if (active) { setLoading(false); setRefreshing(false); }
    });
    return () => { active = false; controller.abort(); };
  }, [permission?.granted, permission?.accessPrivileges, refreshKey]);

  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 400, useNativeDriver: true }).start();
  }, [opacity]);

  const allowAccess = async () => {
    setPermissionError(false);
    setRequestingPermission(true);
    try {
      if (permission?.canAskAgain === false) await Linking.openSettings();
      else await requestPermission();
    } catch {
      setPermissionError(true);
    } finally {
      setRequestingPermission(false);
    }
  };

  return (
    <View ref={screenRef} collapsable={false} style={styles.screen}>
      <SafeAreaView style={styles.screen} accessibilityElementsHidden={folderMenu !== null} importantForAccessibility={folderMenu ? 'no-hide-descendants' : 'auto'}>
      <Animated.View style={[styles.container, { opacity }]}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Image source={require('../../assets/peekgallery-color-mark.png')} style={styles.logo} />
            <Text style={styles.brand}>peek<Text style={styles.brandAccent}>gallery</Text></Text>
          </View>
          {permission?.granted && <View style={styles.headerActions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Folder settings" disabled={!viewLoaded} onPress={() => setSettingsVisible(true)} style={styles.refresh}><Text style={styles.settingsIcon}>⚙</Text></Pressable>
          </View>}
        </View>

        {permission === null && permissionError ? (
          <View style={styles.state}><Text style={styles.stateTitle}>Couldn't check video access</Text><Pressable accessibilityRole="button" onPress={() => { setPermissionError(false); void getPermission().catch(() => setPermissionError(true)); }} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View>
        ) : permission === null ? (
          <SkeletonGrid variant={folderView === 'grid' ? 'folder-grid' : 'folder-list'} />
        ) : !permission.granted ? (
          <View style={styles.stateCard}>
            <View style={styles.iconBox}><Text style={styles.icon}>▶</Text></View>
            <Text style={styles.stateTitle}>Your videos, your space</Text>
            <Text style={styles.stateText}>Allow video access to find the moments saved on your device.</Text>
            {permissionError && <Text style={styles.errorText}>Couldn't open media access. Please try again.</Text>}
            <Pressable accessibilityRole="button" disabled={requestingPermission} onPress={allowAccess} style={({ pressed }) => [styles.button, (pressed || requestingPermission) && styles.pressed]}>
              <Text style={styles.buttonText}>{requestingPermission ? 'Opening…' : permission.canAskAgain ? 'Allow video access' : 'Open settings'}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {permission.accessPrivileges === 'limited' && <Text style={styles.notice}>Showing the videos you allowed access to.</Text>}
            {(loading && !refreshing) || !viewLoaded ? <SkeletonGrid variant={folderView === 'grid' ? 'folder-grid' : 'folder-list'} /> :
              error && sortedFolders.length === 0 ? <View style={styles.state}><Text style={styles.stateTitle}>Couldn't load folders</Text><Text style={styles.stateText}>Check your video access and try again.</Text><Pressable accessibilityRole="button" onPress={refresh} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View> :
              <FlatList key={`${folderView}-${settings.columns}`} data={sortedFolders} extraData={visibleFolders} keyExtractor={folderKey} numColumns={folderView === 'grid' ? settings.columns : 1} columnWrapperStyle={folderView === 'grid' ? styles.columns : undefined} contentContainerStyle={styles.list} showsVerticalScrollIndicator={false} onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig} alwaysBounceVertical refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pullToRefresh} tintColor="#C7A5FF" colors={['#C7A5FF']} progressBackgroundColor="#1B1A24" />}
                ListHeaderComponent={error || favourites.error ? <View>{error && <Pressable accessibilityRole="button" onPress={pullToRefresh} style={styles.retry}><Text style={styles.retryText}>Couldn't refresh folders. Tap to retry.</Text></Pressable>}{favourites.error && <Pressable accessibilityRole="button" onPress={() => { void loadFavourites(); }} style={styles.retry}><Text style={styles.retryText}>Couldn't load favourites. Tap to retry.</Text></Pressable>}</View> : undefined}
                ListEmptyComponent={<View style={styles.state}><Text style={styles.stateTitle}>No videos found</Text><Text style={styles.stateText}>Videos saved on your device will appear here.</Text></View>}
                renderItem={({ item, index }) => {
                  const key = folderKey(item);
                  const canOrganize = item.kind !== 'all';
                  const hidden = canOrganize && hiddenKeys.has(key);
                  const videoCount = `${item.count} ${item.count === 1 ? 'video' : 'videos'}`;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Open ${item.title}, ${videoCount}${hidden ? ', hidden folder' : ''}`}
                      accessibilityHint={canOrganize ? 'Hold for folder actions' : undefined}
                      delayLongPress={300}
                      onLongPress={canOrganize ? (event) => openFolderMenu(key, event) : undefined}
                      onPress={() => router.push({ pathname: '/folder/[id]', params: { id: item.id, title: item.title, kind: item.kind ?? 'album' } })}
                      style={({ pressed }) => [
                        folderView === 'grid' ? [styles.folder, { width: folderWidth }] : styles.folderRow,
                        hidden && styles.hiddenFolder,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={[styles.folderArt, index % 2 === 1 && styles.folderArtAlt, folderView === 'list' && styles.folderArtRow, hidden && styles.hiddenArt]}>
                        {item.latest && <FolderThumbnail id={item.latest.id} uri={item.latest.uri} modified={item.latest.modificationTime} visible={screenActive && visibleFolders.has(item.id)} />}
                        <View pointerEvents="none" style={[styles.folderOverlay, hidden && styles.hiddenOverlay]} />
                      </View>
                      <View style={folderView === 'list' ? styles.folderDetailsRow : undefined}>
                        <Text style={[styles.folderName, folderView === 'list' && styles.folderNameRow, hidden && styles.hiddenName]} numberOfLines={1}>{item.title}</Text>
                        <Text style={styles.folderCount}>{videoCount}</Text>
                      </View>
                    </Pressable>
                  );
                }}
              />}
          </>
        )}
      </Animated.View>
      <FolderSettingsModal visible={settingsVisible} settings={settings} onChange={updateSettings} onClose={() => setSettingsVisible(false)} saveError={saveError} />
      </SafeAreaView>
      {folderMenu && <FolderActionMenu anchor={folderMenu.anchor} pinned={organization.pinned.includes(folderMenu.key)} hidden={hiddenKeys.has(folderMenu.key)} onAction={applyFolderAction} onClose={closeFolderMenu} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B0B12' }, container: { flex: 1, paddingHorizontal: 22 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, paddingBottom: 22 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, logo: { width: 36, height: 36, resizeMode: 'contain' },
  brand: { color: '#F8F7FC', fontSize: 20, fontWeight: '700', letterSpacing: -0.8 }, brandAccent: { color: '#C6A6FF' },
  refresh: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#1B1A24', alignItems: 'center', justifyContent: 'center' }, settingsIcon: { color: '#D8D1E5', fontSize: 23 }, notice: { color: '#BFB1D3', fontSize: 12, marginBottom: 12 },
  headerActions: { flexDirection: 'row', gap: 8 }, listIcon: { gap: 4 }, listLine: { width: 17, height: 2, borderRadius: 1, backgroundColor: '#D8D1E5' }, gridIcon: { width: 18, flexDirection: 'row', flexWrap: 'wrap', gap: 3 }, gridSquare: { width: 7, height: 7, borderRadius: 1, backgroundColor: '#D8D1E5' },
  list: { paddingBottom: 36, flexGrow: 1 }, columns: { gap: 14 }, folder: { marginBottom: 22 }, folderArt: { aspectRatio: 1.12, borderRadius: 20, backgroundColor: '#29203B', overflow: 'hidden' }, folderArtAlt: { backgroundColor: '#1C3037' }, folderCount: { color: '#B3AFBC', fontSize: 12, fontWeight: '700', marginTop: 4 }, folderName: { color: '#F5F2F8', fontWeight: '800', fontSize: 15, marginTop: 11 },
  folderOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(8, 8, 18, 0.3)' },
  hiddenFolder: { opacity: 0.68 }, hiddenArt: { backgroundColor: '#38383D' }, hiddenOverlay: { backgroundColor: 'rgba(64, 64, 69, 0.55)' }, hiddenName: { color: '#CDCAD2' },
  folderRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 }, folderArtRow: { width: 78, height: 78, aspectRatio: undefined, borderRadius: 15 }, folderDetailsRow: { flex: 1 }, folderNameRow: { marginTop: 0 },
  retry: { marginTop: 12, padding: 10 }, retryText: { color: '#C7A5FF', fontWeight: '700' }, errorText: { color: '#FFB5B5', textAlign: 'center', marginTop: 12 },
  state: { flex: 1, minHeight: 140, alignItems: 'center', justifyContent: 'center', gap: 12 }, stateCard: { borderRadius: 24, padding: 25, backgroundColor: '#181720', borderColor: '#2A2734', borderWidth: 1, alignItems: 'center' }, iconBox: { height: 58, width: 58, borderRadius: 20, backgroundColor: '#30223F', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }, icon: { color: '#D5B2FF', fontSize: 19 }, stateTitle: { color: '#F7F5FB', fontSize: 18, fontWeight: '700', textAlign: 'center' }, stateText: { color: '#A6A1B2', fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 8 }, button: { alignSelf: 'stretch', backgroundColor: '#C7A5FF', padding: 16, borderRadius: 16, alignItems: 'center', marginTop: 24 }, pressed: { opacity: 0.75 }, buttonText: { color: '#20142F', fontWeight: '700', fontSize: 14 },
});
