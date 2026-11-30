import { useEffect, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { AppState } from 'react-native';

export function useScreenActive() {
  const focused = useIsFocused();
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => subscription.remove();
  }, []);

  return focused && appActive;
}
