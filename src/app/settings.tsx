import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Linking,
  Platform,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccessDeniedView } from '../components/AccessDeniedView';
import { SecondaryOutlineButton, SoftBlueBackdrop } from '../components/SoftBlueUI';
import { cardShadow, getAppPalette, UI } from '../constants/uiTokens';
import { useAppState } from '../contexts/AppStateContext';
import { useAuth } from '../contexts/AuthContext';
import {
  getNotificationPermissionStatus,
  NotificationPermissionResult,
  requestNotificationPermission,
} from '../services/lowStockNotificationService';
import { getRoleShortTitle } from '../services/rbacService';
import { showAppAlert, showAppConfirm } from '../utils/feedback';

/**
 * =========================================================================
 * HALAMAN PENGATURAN & APP LIFECYCLE (src/app/settings.tsx)
 * - Mengelola preferensi (Tema, Notifikasi, Peringatan Stok) via Global State
 * - Auto-save & rehydrate melalui @react-native-async-storage/async-storage
 * - Memantau AppState (active / background / inactive) secara real-time
 * =========================================================================
 */
export default function SettingsScreen() {
  const { session } = useAuth();
  const {
    isHydrated,
    profile,
    preferences,
    lifecycle,
    updatePreferences,
    resetPreferencesAndLogs,
  } = useAppState();

  const palette = getAppPalette(preferences.theme);
  const isAppActive = lifecycle.currentAppState === 'active';
  const [notifPerm, setNotifPerm] = useState<NotificationPermissionResult | null>(null);

  const refreshNotifPermission = useCallback(async () => {
    const status = await getNotificationPermissionStatus();
    return status;
  }, []);

  useEffect(() => {
    let active = true;
    void refreshNotifPermission().then((res) => {
      if (active) setNotifPerm(res);
    });
    return () => {
      active = false;
    };
  }, [refreshNotifPermission]);

  const handleRequestNotifPermission = async () => {
    const result = await requestNotificationPermission({ forcePrompt: true });
    setNotifPerm(result);

    if (result.granted) {
      showAppAlert('Notifikasi Aktif', 'Peringatan lokal stok menipis siap dikirim ke perangkat Anda.');
      return;
    }

    if (Platform.OS !== 'web' && !result.canAskAgain) {
      showAppConfirm(
        'Izin Notifikasi Ditolak',
        'Izin notifikasi ditolak di pengaturan sistem HP. Buka Pengaturan perangkat untuk mengaktifkannya?',
        'Buka Pengaturan',
        () => {
          void Linking.openSettings();
        }
      );
      return;
    }

    showAppAlert('Izin Notifikasi', result.message);
  };

  if (!session) {
    return (
      <SoftBlueBackdrop darkMode={palette.isDark}>
        <SafeAreaView style={styles.safeArea}>
          <AccessDeniedView
            title="Sesi Autentikasi Diperlukan"
            message="Silakan masuk terlebih dahulu untuk mengakses pengaturan aplikasi."
            actionLabel="Masuk ke Halaman Login"
            onAction={() => router.replace('/')}
          />
        </SafeAreaView>
      </SoftBlueBackdrop>
    );
  }

  const handleReset = async () => {
    await resetPreferencesAndLogs();
    showAppAlert(
      'Pengaturan Direset',
      'Preferensi dan log AppState telah dikembalikan ke pengaturan awal.'
    );
  };

  return (
    <SoftBlueBackdrop darkMode={palette.isDark}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* Header Bar */}
        <View style={styles.headerBar}>
          <TouchableOpacity
            style={[
              styles.headerIconBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            activeOpacity={0.75}
            onPress={() => router.back()}
          >
            <Feather name="arrow-left" size={18} color={palette.text} />
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <Text style={[styles.headerTitle, { color: palette.text }]}>Pengaturan</Text>
            <Text style={[styles.headerSub, { color: palette.secondary }]}>
              Preferensi, AsyncStorage & App Lifecycle
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.headerIconBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            activeOpacity={0.75}
            onPress={() => router.push('/profile' as any)}
          >
            <Feather name="user" size={18} color={UI.colors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Kartu 1: Ringkasan User Tersinkronisasi */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderLeft}>
                <View style={[styles.iconBadge, { backgroundColor: palette.primarySoftBg }]}>
                  <Feather name="user-check" size={16} color={UI.colors.primary} />
                </View>
                <View>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Akun & Profil Tersinkronisasi
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.secondary }]}>
                    Tampil otomatis saat diubah dari halaman Profile
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.editChip, { backgroundColor: palette.primarySoftBg }]}
                onPress={() => router.push('/profile' as any)}
              >
                <Text style={styles.editChipText}>Edit</Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.profileSyncBox,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <View style={styles.profileSyncAvatar}>
                <Text style={styles.profileSyncAvatarText}>
                  {(profile.name || 'U').charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.syncName, { color: palette.text }]}>{profile.name}</Text>
                <Text style={[styles.syncEmail, { color: palette.secondary }]}>
                  {profile.email} • {getRoleShortTitle(session.user.role)}
                </Text>
                <Text style={[styles.syncBio, { color: palette.textBody }]} numberOfLines={2}>
                  {profile.bio}
                </Text>
              </View>
            </View>
          </View>

          {/* Kartu 2: Preferensi Aplikasi (Persisted via AsyncStorage) */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderLeft}>
                <View style={[styles.iconBadge, { backgroundColor: palette.primarySoftBg }]}>
                  <Feather name="sliders" size={16} color={UI.colors.primary} />
                </View>
                <View>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Preferensi Aplikasi
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.secondary }]}>
                    Disimpan otomatis ke AsyncStorage
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.settingRow, { borderBottomColor: palette.border }]}>
              <View style={styles.settingInfo}>
                <Text style={[styles.settingLabel, { color: palette.text }]}>
                  Tema Gelap (Dark Mode)
                </Text>
                <Text style={[styles.settingDesc, { color: palette.secondary }]}>
                  Ubah tampilan latar & kartu di Home, Profile, dan Settings
                </Text>
              </View>
              <Switch
                value={preferences.theme === 'dark'}
                onValueChange={(val) =>
                  void updatePreferences({ theme: val ? 'dark' : 'light' })
                }
                trackColor={{ false: '#CBD5E1', true: UI.colors.primaryMid }}
                thumbColor={preferences.theme === 'dark' ? '#FFFFFF' : '#F8FAFC'}
              />
            </View>

            <View style={[styles.settingRow, { borderBottomColor: palette.border }]}>
              <View style={styles.settingInfo}>
                <Text style={[styles.settingLabel, { color: palette.text }]}>
                  Notifikasi Aktivitas Gudang
                </Text>
                <Text style={[styles.settingDesc, { color: palette.secondary }]}>
                  Aktifkan pengingat mutasi stok dan sinkronisasi harian
                </Text>
              </View>
              <Switch
                value={preferences.notificationsEnabled}
                onValueChange={(val) =>
                  void updatePreferences({ notificationsEnabled: val })
                }
                trackColor={{ false: '#CBD5E1', true: UI.colors.primaryMid }}
                thumbColor={preferences.notificationsEnabled ? '#FFFFFF' : '#F8FAFC'}
              />
            </View>

            <View style={[styles.settingRow, { borderBottomWidth: 0, paddingBottom: 2 }]}>
              <View style={styles.settingInfo}>
                <Text style={[styles.settingLabel, { color: palette.text }]}>
                  Peringatan Stok Minimum
                </Text>
                <Text style={[styles.settingDesc, { color: palette.secondary }]}>
                  Tampilkan indikator prioritas barang di bawah batas aman
                </Text>
              </View>
              <Switch
                value={preferences.lowStockAlertEnabled}
                onValueChange={(val) =>
                  void updatePreferences({ lowStockAlertEnabled: val })
                }
                trackColor={{ false: '#CBD5E1', true: UI.colors.primaryMid }}
                thumbColor={preferences.lowStockAlertEnabled ? '#FFFFFF' : '#F8FAFC'}
              />
            </View>

            <View
              style={[
                styles.storageBanner,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Feather
                name={notifPerm?.granted ? 'bell' : 'bell-off'}
                size={14}
                color={notifPerm?.granted ? UI.colors.success : UI.colors.warningDark}
              />
              <Text style={[styles.storageBannerText, { color: palette.textBody }]}>
                Izin Notifikasi Lokal:{' '}
                {notifPerm?.status === 'granted'
                  ? 'Aktif'
                  : notifPerm?.status === 'denied'
                  ? 'Ditolak'
                  : notifPerm?.status === 'unsupported'
                  ? 'Khusus Android/iOS'
                  : 'Belum Diaktifkan'}
              </Text>
              {notifPerm && !notifPerm.granted && Platform.OS !== 'web' && (
                <TouchableOpacity
                  style={[styles.editChip, { backgroundColor: palette.primarySoftBg }]}
                  onPress={() => void handleRequestNotifPermission()}
                >
                  <Text style={styles.editChipText}>Izinkan</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.editChip, { backgroundColor: palette.primarySoftBg }]}
                onPress={() => router.push('/notifications' as any)}
              >
                <Text style={styles.editChipText}>Atur</Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.storageBanner,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Feather
                name={isHydrated ? 'database' : 'loader'}
                size={14}
                color={UI.colors.primary}
              />
              <Text style={[styles.storageBannerText, { color: palette.textBody }]}>
                AsyncStorage: {isHydrated ? 'Rehidrasi Aktif' : 'Memuat'} • Tersimpan:{' '}
                {lifecycle.lastSavedAt || 'Belum ada perubahan'}
              </Text>
            </View>
          </View>

          {/* Kartu 3: App Lifecycle Monitor (AppState) */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderLeft}>
                <View
                  style={[
                    styles.iconBadge,
                    {
                      backgroundColor: isAppActive
                        ? UI.colors.successBg
                        : UI.colors.warningBg,
                    },
                  ]}
                >
                  <Feather
                    name="activity"
                    size={16}
                    color={isAppActive ? UI.colors.success : UI.colors.warningDark}
                  />
                </View>
                <View>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Status App Lifecycle (AppState)
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.secondary }]}>
                    Deteksi transisi foreground & background secara otomatis
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.liveStateBadge,
                  {
                    backgroundColor: isAppActive
                      ? UI.colors.successBg
                      : UI.colors.warningBg,
                    borderColor: isAppActive
                      ? UI.colors.successBorder
                      : UI.colors.warningBorder,
                  },
                ]}
              >
                <View
                  style={[
                    styles.liveDot,
                    {
                      backgroundColor: isAppActive
                        ? UI.colors.success
                        : UI.colors.warning,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.liveStateText,
                    { color: isAppActive ? UI.colors.success : UI.colors.warningDark },
                  ]}
                >
                  {lifecycle.currentAppState.toUpperCase()}
                </Text>
              </View>
            </View>

            <View style={styles.metricsGrid}>
              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                  Terakhir Aktif (Foreground)
                </Text>
                <Text style={[styles.metricValue, { color: palette.text }]}>
                  {lifecycle.lastActiveAt}
                </Text>
              </View>

              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                  Terakhir ke Background
                </Text>
                <Text style={[styles.metricValue, { color: palette.text }]}>
                  {lifecycle.lastBackgroundAt || 'Belum pernah'}
                </Text>
              </View>
            </View>

            <View style={styles.metricsGrid}>
              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                  Masuk Background
                </Text>
                <Text style={[styles.metricCount, { color: UI.colors.primary }]}>
                  {lifecycle.backgroundCount}x
                </Text>
              </View>

              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                  Kembali Aktif
                </Text>
                <Text style={[styles.metricCount, { color: UI.colors.success }]}>
                  {lifecycle.foregroundCount}x
                </Text>
              </View>
            </View>

            <Text style={[styles.logsHeading, { color: palette.textBody }]}>
              Riwayat Transisi Lifecycle Terbaru
            </Text>

            <View style={styles.logsList}>
              {lifecycle.logs.slice(0, 6).map((entry) => (
                <View
                  key={entry.id}
                  style={[
                    styles.logItem,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.logTopRow}>
                    <Text style={[styles.logTransition, { color: UI.colors.primary }]}>
                      {entry.from} → {entry.to}
                    </Text>
                    <Text style={[styles.logTime, { color: palette.secondary }]}>
                      {entry.timestamp}
                    </Text>
                  </View>
                  <Text style={[styles.logNote, { color: palette.textBody }]}>{entry.note}</Text>
                </View>
              ))}
            </View>

            <SecondaryOutlineButton
              label="Reset Preferensi & Log Lifecycle"
              iconLeft={<Feather name="refresh-cw" size={14} color={UI.colors.primary} />}
              onPress={handleReset}
              style={{ marginTop: 4 }}
            />
          </View>

          {/* Kartu 4: Monitor Performa Aplikasi */}
          <TouchableOpacity
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            activeOpacity={0.82}
            onPress={() => router.push('/performance' as any)}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.cardHeaderLeft}>
                <View style={[styles.iconBadge, { backgroundColor: palette.primarySoftBg }]}>
                  <Feather name="zap" size={16} color={UI.colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Monitor Performa (FPS, CPU, RAM)
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.secondary }]}>
                    Ukur FPS real-time, rekam baseline, & panduan profiling
                  </Text>
                </View>
              </View>
              <Feather name="chevron-right" size={18} color={UI.colors.primary} />
            </View>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </SoftBlueBackdrop>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight : 0,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 14,
  },
  card: {
    borderRadius: UI.radius.xl,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    ...cardShadow,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 11.5,
  },
  editChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: UI.radius.pill,
  },
  editChipText: {
    color: UI.colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  profileSyncBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: UI.radius.md,
    borderWidth: 1,
  },
  profileSyncAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: UI.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileSyncAvatarText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  syncName: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  syncEmail: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
  },
  syncBio: {
    fontSize: 12,
    marginTop: 3,
    lineHeight: 16,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  settingInfo: {
    flex: 1,
    gap: 2,
  },
  settingLabel: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  settingDesc: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  storageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    borderRadius: UI.radius.sm,
    borderWidth: 1,
  },
  storageBannerText: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  liveStateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: UI.radius.pill,
    borderWidth: 1,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  liveStateText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  metricBox: {
    flex: 1,
    padding: 11,
    borderRadius: UI.radius.md,
    borderWidth: 1,
    gap: 3,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 12,
    fontWeight: '700',
  },
  metricCount: {
    fontSize: 18,
    fontWeight: '800',
  },
  logsHeading: {
    fontSize: 12.5,
    fontWeight: '700',
    marginTop: 2,
  },
  logsList: {
    gap: 8,
  },
  logItem: {
    padding: 10,
    borderRadius: UI.radius.sm,
    borderWidth: 1,
    gap: 3,
  },
  logTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  logTransition: {
    fontSize: 12,
    fontWeight: '800',
  },
  logTime: {
    fontSize: 10.5,
    fontWeight: '500',
  },
  logNote: {
    fontSize: 11.5,
    lineHeight: 15,
  },
});
