import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SkeletonProvider } from '../components/Skeleton';

export default function RootLayout() {
  return (
    <SkeletonProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0B0B12' } }} />
    </SkeletonProvider>
  );
}
