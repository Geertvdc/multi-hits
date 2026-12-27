import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { setHapticsEnabled } from '../ui';
import { DEFAULT_APP_SETTINGS, loadSettings, saveSettings } from './storage';
import type { AppSettings, AppSettingsStore } from './types';

const AppSettingsContext = createContext<AppSettingsStore | null>(null);

/** Sits in the root layout. Screens show right away; `ready` tells when the saved values are in. */
export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [ready, setReady] = useState(false);
  const latest = useRef(settings);
  const loaded = useRef(false);
  /** Changes made while the saved settings were still being read. They win. */
  const early = useRef<Partial<AppSettings>>({});

  const apply = useCallback((next: AppSettings) => {
    latest.current = next;
    setHapticsEnabled(next.haptics);
    setSettings(next);
  }, []);

  useEffect(() => {
    let mounted = true;
    void loadSettings().then((saved) => {
      if (!mounted) return;
      loaded.current = true;
      const changed = Object.keys(early.current).length > 0;
      const next = { ...saved, ...early.current };
      apply(next);
      if (changed) void saveSettings(next);
      setReady(true);
    });
    return () => {
      mounted = false;
    };
  }, [apply]);

  const update = useCallback(
    (changes: Partial<AppSettings>) => {
      const next = { ...latest.current, ...changes };
      apply(next);
      if (loaded.current) void saveSettings(next);
      else early.current = { ...early.current, ...changes };
    },
    [apply],
  );

  const store = useMemo(() => ({ settings, ready, update }), [settings, ready, update]);
  return <AppSettingsContext value={store}>{children}</AppSettingsContext>;
}

export function useAppSettings(): AppSettingsStore {
  const store = useContext(AppSettingsContext);
  if (!store) throw new Error('useAppSettings needs an AppSettingsProvider above it');
  return store;
}
