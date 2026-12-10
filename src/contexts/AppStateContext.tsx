import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppLifecycleState,
  AppPreferences,
  LifecycleLogEntry,
  User,
  UserProfileState,
} from '../types';
import { useAuth } from './AuthContext';
import { setLowStockNotificationsEnabled } from '../services/lowStockNotificationService';

const STORAGE_KEY_APP_STATE = 'edustock_sprint10_global_state_v1';
const MAX_LIFECYCLE_LOGS = 12;

interface PersistedAppPayload {
  profilesByKey: Record<string, UserProfileState>;
  preferences: AppPreferences;
  lifecycleMeta: {
    lastActiveAt: string;
    lastBackgroundAt: string | null;
    backgroundCount: number;
    foregroundCount: number;
    lastSavedAt: string | null;
    logs: LifecycleLogEntry[];
  };
}

interface AppStateContextValue {
  isHydrated: boolean;
  profile: UserProfileState;
  preferences: AppPreferences;
  lifecycle: AppLifecycleState;
  updateProfile: (patch: Partial<UserProfileState>) => Promise<void>;
  resetProfileToDefault: () => Promise<void>;
  updatePreferences: (patch: Partial<AppPreferences>) => Promise<void>;
  resetPreferencesAndLogs: () => Promise<void>;
}

const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'light',
  notificationsEnabled: true,
  lowStockAlertEnabled: true,
};

function formatLifecycleTimestamp(date: Date = new Date()): string {
  const time = date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const day = date.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${time} • ${day}`;
}

function getDefaultBioForRole(role?: User['role']): string {
  if (role === 'Admin Gudang') {
    return 'Administrator Gudang & Pengelola Master Inventaris EduStock';
  }
  if (role === 'Pemilik Toko / Manajer') {
    return 'Manajer Operasional & Monitoring Valuasi Aset EduStock';
  }
  return 'Staff Operasional Gudang & Pencatatan Mutasi Stok';
}

function getUserProfileKey(user: User | null): string {
  if (!user) return 'guest';
  return user.authUid || user.username || user.email || String(user.id);
}

function buildDefaultProfile(user: User | null): UserProfileState {
  return {
    name: user?.name || 'Pengguna EduStock',
    email: user?.email || 'user@edustock.app',
    bio: getDefaultBioForRole(user?.role),
  };
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

/**
 * =========================================================================
 * GLOBAL APP STATE PROVIDER (Sprint 10: Global State, Persistence, Lifecycle)
 * - Task 01: Single source of truth untuk data profil user & preferensi
 * - Task 02: Auto-persist & rehydrate via @react-native-async-storage/async-storage
 * - Task 03: Pemantau AppState (active / background / inactive) + console & UI log
 * =========================================================================
 */
export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const { user, updateSessionUser } = useAuth();
  const userKey = getUserProfileKey(user);

  const [isHydrated, setIsHydrated] = useState<boolean>(false);
  const [profilesByKey, setProfilesByKey] = useState<Record<string, UserProfileState>>({});
  const [preferences, setPreferences] = useState<AppPreferences>(DEFAULT_PREFERENCES);

  const [currentAppState, setCurrentAppState] = useState<string>(
    () => AppState.currentState || 'active'
  );
  const [lifecycleMeta, setLifecycleMeta] = useState<PersistedAppPayload['lifecycleMeta']>(() => {
    const nowStr = formatLifecycleTimestamp();
    return {
      lastActiveAt: nowStr,
      lastBackgroundAt: null,
      backgroundCount: 0,
      foregroundCount: 0,
      lastSavedAt: null,
      logs: [
        {
          id: `init-${Date.now()}`,
          from: 'init',
          to: AppState.currentState || 'active',
          timestamp: nowStr,
          note: 'Aplikasi dimulai di status aktif',
        },
      ],
    };
  });

  // Refs untuk mencegah stale closure saat AppState event atau penulisan AsyncStorage cepat
  const appStateRef = useRef<string>(AppState.currentState || 'active');
  const profilesRef = useRef<Record<string, UserProfileState>>(profilesByKey);
  const preferencesRef = useRef<AppPreferences>(preferences);
  const lifecycleMetaRef = useRef<PersistedAppPayload['lifecycleMeta']>(lifecycleMeta);

  useEffect(() => {
    profilesRef.current = profilesByKey;
    preferencesRef.current = preferences;
    lifecycleMetaRef.current = lifecycleMeta;
  }, [profilesByKey, preferences, lifecycleMeta]);

  const persistPayload = useCallback(
    async (
      nextProfiles: Record<string, UserProfileState>,
      nextPreferences: AppPreferences,
      nextLifecycleMeta: PersistedAppPayload['lifecycleMeta']
    ) => {
      const savedAt = formatLifecycleTimestamp();
      const updatedMeta = {
        ...nextLifecycleMeta,
        lastSavedAt: savedAt,
      };
      lifecycleMetaRef.current = updatedMeta;
      setLifecycleMeta(updatedMeta);

      const payload: PersistedAppPayload = {
        profilesByKey: nextProfiles,
        preferences: nextPreferences,
        lifecycleMeta: updatedMeta,
      };

      try {
        await AsyncStorage.setItem(STORAGE_KEY_APP_STATE, JSON.stringify(payload));
        console.log('[EduStock AsyncStorage] State tersimpan pada', savedAt);
      } catch (error) {
        console.warn('[EduStock AsyncStorage] Gagal menyimpan state:', error);
      }
    },
    []
  );

  // Task 02: Rehydrate state dari AsyncStorage saat aplikasi dibuka
  useEffect(() => {
    let isMounted = true;

    async function rehydrateState() {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY_APP_STATE);
        if (!isMounted) return;

        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedAppPayload>;
          if (parsed.profilesByKey && typeof parsed.profilesByKey === 'object') {
            profilesRef.current = parsed.profilesByKey;
            setProfilesByKey(parsed.profilesByKey);
          }
          if (parsed.preferences && typeof parsed.preferences === 'object') {
            const mergedPrefs: AppPreferences = {
              ...DEFAULT_PREFERENCES,
              ...parsed.preferences,
            };
            preferencesRef.current = mergedPrefs;
            setLowStockNotificationsEnabled(
              mergedPrefs.notificationsEnabled && mergedPrefs.lowStockAlertEnabled
            );
            setPreferences(mergedPrefs);
          }
          if (parsed.lifecycleMeta && typeof parsed.lifecycleMeta === 'object') {
            const nowStr = formatLifecycleTimestamp();
            const restoredLogs = Array.isArray(parsed.lifecycleMeta.logs)
              ? parsed.lifecycleMeta.logs
              : [];
            const rehydrateEntry: LifecycleLogEntry = {
              id: `rehydrate-${Date.now()}`,
              from: 'storage',
              to: AppState.currentState || 'active',
              timestamp: nowStr,
              note: 'State & preferensi dipulihkan (rehydrate) dari AsyncStorage',
            };
            const mergedMeta: PersistedAppPayload['lifecycleMeta'] = {
              lastActiveAt: nowStr,
              lastBackgroundAt: parsed.lifecycleMeta.lastBackgroundAt ?? null,
              backgroundCount: parsed.lifecycleMeta.backgroundCount ?? 0,
              foregroundCount: parsed.lifecycleMeta.foregroundCount ?? 0,
              lastSavedAt: parsed.lifecycleMeta.lastSavedAt ?? null,
              logs: [rehydrateEntry, ...restoredLogs].slice(0, MAX_LIFECYCLE_LOGS),
            };
            lifecycleMetaRef.current = mergedMeta;
            setLifecycleMeta(mergedMeta);
          }
          console.log('[EduStock AsyncStorage] Rehidrasi berhasil dari penyimpanan lokal.');
        } else {
          console.log('[EduStock AsyncStorage] Belum ada data tersimpan, menggunakan nilai default.');
        }
      } catch (error) {
        console.warn('[EduStock AsyncStorage] Gagal rehidrasi state:', error);
      } finally {
        if (isMounted) {
          setIsHydrated(true);
        }
      }
    }

    void rehydrateState();

    return () => {
      isMounted = false;
    };
  }, []);

  // Task 03: Pantau perubahan AppState (active <-> background / inactive)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
      const prevAppState = appStateRef.current;
      if (prevAppState === nextAppState) return;

      appStateRef.current = nextAppState;
      setCurrentAppState(nextAppState);

      const nowStr = formatLifecycleTimestamp();
      const prevMeta = lifecycleMetaRef.current;
      const isReturningActive =
        nextAppState === 'active' &&
        (prevAppState === 'background' || prevAppState === 'inactive');
      const isGoingBackground = nextAppState === 'background' || nextAppState === 'inactive';

      const note = isReturningActive
        ? 'Aplikasi kembali ke foreground (active) — state tetap utuh'
        : isGoingBackground
        ? 'Aplikasi berpindah ke background/inactive — menyimpan state ke AsyncStorage'
        : `Perubahan status aplikasi: ${prevAppState} → ${nextAppState}`;

      const logEntry: LifecycleLogEntry = {
        id: `lifecycle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        from: prevAppState,
        to: nextAppState,
        timestamp: nowStr,
        note,
      };

      const nextMeta: PersistedAppPayload['lifecycleMeta'] = {
        ...prevMeta,
        lastActiveAt: nextAppState === 'active' ? nowStr : prevMeta.lastActiveAt,
        lastBackgroundAt: isGoingBackground ? nowStr : prevMeta.lastBackgroundAt,
        backgroundCount: isGoingBackground
          ? prevMeta.backgroundCount + 1
          : prevMeta.backgroundCount,
        foregroundCount: isReturningActive
          ? prevMeta.foregroundCount + 1
          : prevMeta.foregroundCount,
        logs: [logEntry, ...prevMeta.logs].slice(0, MAX_LIFECYCLE_LOGS),
      };

      lifecycleMetaRef.current = nextMeta;
      setLifecycleMeta(nextMeta);

      console.log(
        `[EduStock Lifecycle] AppState berubah: ${prevAppState} -> ${nextAppState} (${nowStr})`
      );

      // Pastikan state penting langsung tersimpan ketika berpindah ke background atau kembali active
      if (isGoingBackground || isReturningActive) {
        void persistPayload(profilesRef.current, preferencesRef.current, nextMeta);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [persistPayload]);

  // Gabungkan profil default dari AuthContext dengan perubahan tersimpan di AsyncStorage
  const profile: UserProfileState = useMemo(() => {
    const base = buildDefaultProfile(user);
    const stored = profilesByKey[userKey];
    if (!stored) return base;
    return {
      name: stored.name?.trim() ? stored.name : base.name,
      email: stored.email?.trim() ? stored.email : base.email,
      bio: stored.bio?.trim() ? stored.bio : base.bio,
    };
  }, [profilesByKey, user, userKey]);

  const updateProfile = useCallback(
    async (patch: Partial<UserProfileState>): Promise<void> => {
      const current = {
        ...buildDefaultProfile(user),
        ...profilesRef.current[userKey],
      };
      const updatedProfile: UserProfileState = {
        name: patch.name !== undefined ? patch.name.trim() : current.name,
        email: patch.email !== undefined ? patch.email.trim() : current.email,
        bio: patch.bio !== undefined ? patch.bio.trim() : current.bio,
      };

      const nextProfiles = {
        ...profilesRef.current,
        [userKey]: updatedProfile,
      };
      profilesRef.current = nextProfiles;
      setProfilesByKey(nextProfiles);

      // Sinkronkan juga ke session AuthContext agar header, mutasi, & halaman lain konsisten
      await updateSessionUser({
        name: updatedProfile.name,
        email: updatedProfile.email,
      });

      await persistPayload(nextProfiles, preferencesRef.current, lifecycleMetaRef.current);
    },
    [persistPayload, updateSessionUser, user, userKey]
  );

  const resetProfileToDefault = useCallback(async (): Promise<void> => {
    const nextProfiles = { ...profilesRef.current };
    delete nextProfiles[userKey];
    profilesRef.current = nextProfiles;
    setProfilesByKey(nextProfiles);

    const defaults = buildDefaultProfile(user);
    await updateSessionUser({
      name: defaults.name,
      email: defaults.email,
    });

    await persistPayload(nextProfiles, preferencesRef.current, lifecycleMetaRef.current);
  }, [persistPayload, updateSessionUser, user, userKey]);

  const updatePreferences = useCallback(
    async (patch: Partial<AppPreferences>): Promise<void> => {
      const nextPreferences: AppPreferences = {
        ...preferencesRef.current,
        ...patch,
      };
      preferencesRef.current = nextPreferences;
      setLowStockNotificationsEnabled(
        nextPreferences.notificationsEnabled && nextPreferences.lowStockAlertEnabled
      );
      setPreferences(nextPreferences);

      await persistPayload(profilesRef.current, nextPreferences, lifecycleMetaRef.current);
    },
    [persistPayload]
  );

  const resetPreferencesAndLogs = useCallback(async (): Promise<void> => {
    const nowStr = formatLifecycleTimestamp();
    const freshMeta: PersistedAppPayload['lifecycleMeta'] = {
      lastActiveAt: nowStr,
      lastBackgroundAt: null,
      backgroundCount: 0,
      foregroundCount: 0,
      lastSavedAt: nowStr,
      logs: [
        {
          id: `reset-${Date.now()}`,
          from: 'reset',
          to: AppState.currentState || 'active',
          timestamp: nowStr,
          note: 'Preferensi dan log lifecycle direset ke default',
        },
      ],
    };

    preferencesRef.current = DEFAULT_PREFERENCES;
    lifecycleMetaRef.current = freshMeta;
    setLowStockNotificationsEnabled(
      DEFAULT_PREFERENCES.notificationsEnabled && DEFAULT_PREFERENCES.lowStockAlertEnabled
    );
    setPreferences(DEFAULT_PREFERENCES);
    setLifecycleMeta(freshMeta);

    await persistPayload(profilesRef.current, DEFAULT_PREFERENCES, freshMeta);
  }, [persistPayload]);

  const lifecycle: AppLifecycleState = useMemo(
    () => ({
      currentAppState,
      ...lifecycleMeta,
    }),
    [currentAppState, lifecycleMeta]
  );

  const value = useMemo<AppStateContextValue>(
    () => ({
      isHydrated,
      profile,
      preferences,
      lifecycle,
      updateProfile,
      resetProfileToDefault,
      updatePreferences,
      resetPreferencesAndLogs,
    }),
    [
      isHydrated,
      profile,
      preferences,
      lifecycle,
      updateProfile,
      resetProfileToDefault,
      updatePreferences,
      resetPreferencesAndLogs,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState harus dipanggil di dalam <AppStateProvider>.');
  }
  return ctx;
}
