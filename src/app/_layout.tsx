import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { PlaybackPreferencesProvider } from '../components/PlaybackPreferences';
import { SkeletonProvider } from '../components/Skeleton';

export default function RootLayout() {
  return (
    <SkeletonProvider>
      <StatusBar style="light" />
      <PlaybackPreferencesProvider>
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0B0B12' } }} />
      </PlaybackPreferencesProvider>
    </SkeletonProvider>
  );
}
