import React, { Profiler, useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { OfflineBanner } from '../components/OfflineBanner';
import { PerformanceOverlay } from '../components/PerformanceOverlay';
import { AppStateProvider, useAppState } from '../contexts/AppStateContext';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { PerformanceProvider, usePerformanceRecorder } from '../contexts/PerformanceContext';
import { UI } from '../constants/uiTokens';
import { configureNotificationHandler } from '../services/notificationService';
import { authorizeAction } from '../services/rbacService';

// Pastikan notifikasi tampil saat aplikasi terbuka (foreground)
configureNotificationHandler();

/**
 * =========================================================================
 * ROOT LAYOUT & ROUTE PROTECTION GUARD (Modul 2 + Modul 4)
 * - Membungkus seluruh aplikasi dengan AuthProvider global
 * - Menggunakan useSegments() untuk menjaga rute terlindungi tanpa flicker:
 *   1. Saat isLoading === true: tampilkan perisai pemuatan (tidak redirect)
 *   2. Belum login dan mengakses halaman dalam -> arahkan ke '/' (Login)
 *   3. Sudah login dan masih di halaman login -> arahkan ke '/dashboard'
 * =========================================================================
 */
function RootNavigatorWithGuard() {
  const { session, isLoading, signOut } = useAuth();
  const { isHydrated, preferences } = useAppState();
  const recordProfilerRender = usePerformanceRecorder();
  const segments = useSegments();
  const isClearingInvalidRef = useRef(false);

  const sessionValid = useMemo(
    () => (session ? authorizeAction(session, 'dashboard:view').allowed : false),
    [session]
  );

  const stackScreenOptions = useMemo(
    () => ({
      headerShown: false,
      contentStyle: {
        backgroundColor: preferences.theme === 'dark' ? '#0B1220' : '#F4F8FF',
      },
      animation: 'slide_from_right' as const,
    }),
    [preferences.theme]
  );

  useEffect(() => {
    if (isLoading || !isHydrated) return;

    if (session && !sessionValid) {
      if (!isClearingInvalidRef.current) {
        isClearingInvalidRef.current = true;
        signOut().finally(() => {
          isClearingInvalidRef.current = false;
        });
      }
      return;
    }

    const firstSegment = segments[0] as string | undefined;
    const isOnLoginScreen = !firstSegment || firstSegment === 'index';

    if (!session && !isOnLoginScreen) {
      router.replace('/');
    } else if (session && sessionValid && isOnLoginScreen) {
      router.replace('/dashboard');
    }
  }, [session, sessionValid, isLoading, isHydrated, segments, signOut]);

  // Menangani klik notifikasi (local maupun push) untuk routing otomatis ke halaman tujuan
  useEffect(() => {
    if (Platform.OS === 'web' || isLoading || !isHydrated || !session) return;

    const handleNotificationData = (data: Record<string, unknown> | undefined) => {
      if (!data) return;
      const targetRoute = typeof data.route === 'string' ? data.route : null;
      const type = typeof data.type === 'string' ? data.type : null;

      if (targetRoute === '/barang' || type === 'stock_reminder' || type === 'low_stock_alert') {
        router.push('/barang');
      } else if (targetRoute === '/dashboard') {
        router.push('/dashboard');
      } else if (targetRoute === '/notifications') {
        router.push('/notifications' as any);
      }
    };

    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown>;
      handleNotificationData(data);
    });

    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!response) return;
      const data = response.notification.request.content.data as Record<string, unknown>;
      handleNotificationData(data);
    });

    return () => {
      responseSub.remove();
    };
  }, [session, isLoading, isHydrated]);

  if (isLoading || !isHydrated || (session && !sessionValid)) {
    return (
      <View style={styles.guardLoadingContainer}>
        <ActivityIndicator size="large" color={UI.colors.primary} />
        <Text style={styles.guardLoadingText}>Memverifikasi sesi & memulihkan state...</Text>
      </View>
    );
  }

  return (
    <>
      <StatusBar style={preferences.theme === 'dark' ? 'light' : 'dark'} />
      {/* Indikator Global Offline Handling di seluruh aplikasi */}
      <OfflineBanner />
      {/* Overlay FPS Mini opsional (aktif hanya saat dinyalakan di Monitor Performa) */}
      <PerformanceOverlay />

      {/* Stack Navigator membungkus semua halaman aplikasi dengan React Profiler */}
      <Profiler id="EduStockNavigation" onRender={recordProfilerRender}>
      <Stack screenOptions={stackScreenOptions}>
        {/* Rute 1: Halaman Login & Daftar Akun EduStock (src/app/index.tsx) */}
        <Stack.Screen
          name="index"
          options={{
            title: 'Masuk - EduStock',
          }}
        />

        {/* Rute 2: Halaman Dashboard Inventaris (src/app/dashboard.tsx) */}
        <Stack.Screen
          name="dashboard"
          options={{
            title: 'Dashboard EduStock',
          }}
        />

        {/* Rute 3: Halaman Daftar & Manajemen Barang (src/app/barang.tsx) */}
        <Stack.Screen
          name="barang"
          options={{
            title: 'Daftar Barang',
          }}
        />

        {/* Rute 4: Halaman Scanner Kamera Barcode / QR (src/app/scanner.tsx) */}
        <Stack.Screen
          name="scanner"
          options={{
            title: 'Scan Barcode Barang',
          }}
        />

        {/* Rute 5: Halaman Lokasi & Geofence Gudang (src/app/lokasi.tsx) */}
        <Stack.Screen
          name="lokasi"
          options={{
            title: 'Lokasi & Geofence Gudang',
          }}
        />

        {/* Rute 6: Halaman Transaksi Stok Masuk & Keluar (src/app/transaksi.tsx) */}
        <Stack.Screen
          name="transaksi"
          options={{
            title: 'Transaksi Stok',
          }}
        />

        {/* Rute 7: Halaman Profil Pengguna (src/app/profile.tsx) */}
        <Stack.Screen
          name="profile"
          options={{
            title: 'Profil Pengguna',
          }}
        />

        {/* Rute 8: Halaman Pengaturan & App Lifecycle (src/app/settings.tsx) */}
        <Stack.Screen
          name="settings"
          options={{
            title: 'Pengaturan & Lifecycle',
          }}
        />

        {/* Rute 9: Halaman Monitor Performa (src/app/performance.tsx) */}
        <Stack.Screen
          name="performance"
          options={{
            title: 'Monitor Performa',
          }}
        />

        {/* Rute 10: Halaman Notifikasi & Push Token (src/app/notifications.tsx) */}
        <Stack.Screen
          name="notifications"
          options={{
            title: 'Notifikasi & Push Token',
          }}
        />
      </Stack>
      </Profiler>
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <AppStateProvider>
        <PerformanceProvider>
          <RootNavigatorWithGuard />
        </PerformanceProvider>
      </AppStateProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  guardLoadingContainer: {
    flex: 1,
    backgroundColor: '#F4F8FF',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  guardLoadingText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: UI.colors.secondary,
  },
});
