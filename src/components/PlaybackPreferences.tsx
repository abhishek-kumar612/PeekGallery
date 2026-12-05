import { createContext, useContext, useState, type Dispatch, type PropsWithChildren, type SetStateAction } from 'react';

type PlaybackPreferences = {
  fullscreen: boolean;
  setFullscreen: Dispatch<SetStateAction<boolean>>;
  muted: boolean;
  setMuted: Dispatch<SetStateAction<boolean>>;
  hideControls: boolean;
  setHideControls: Dispatch<SetStateAction<boolean>>;
};

const PlaybackPreferencesContext = createContext<PlaybackPreferences | null>(null);

export function PlaybackPreferencesProvider({ children }: PropsWithChildren) {
  const [fullscreen, setFullscreen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [hideControls, setHideControls] = useState(false);

  return (
    <PlaybackPreferencesContext.Provider value={{ fullscreen, setFullscreen, muted, setMuted, hideControls, setHideControls }}>
      {children}
    </PlaybackPreferencesContext.Provider>
  );
}

export function usePlaybackPreferences() {
  const preferences = useContext(PlaybackPreferencesContext);
  if (!preferences) throw new Error('Playback preferences require a provider.');
  return preferences;
}
