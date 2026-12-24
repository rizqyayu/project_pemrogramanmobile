import { Feather } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Platform,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccessDeniedView } from '../components/AccessDeniedView';
import {
  PrimaryGradientButton,
  SecondaryOutlineButton,
  SoftBlueBackdrop,
} from '../components/SoftBlueUI';
import { cardShadow, getAppPalette, UI } from '../constants/uiTokens';
import { useAppState } from '../contexts/AppStateContext';
import { useAuth } from '../contexts/AuthContext';
import {
  cancelAllScheduledNotificationsAsync,
  getScheduledNotificationsAsync,
  registerForPushNotificationsAsync,
  requestNotificationPermissionAsync,
  scheduleDailyStockReminderAsync,
  scheduleStockReminderInSecondsAsync,
  sendInstantStockReminderAsync,
} from '../services/notificationService';
import { showAppAlert } from '../utils/feedback';

export default function NotificationsScreen() {
  const { session } = useAuth();
  const { preferences } = useAppState();
  const palette = getAppPalette(preferences.theme);

  const [permissionText, setPermissionText] = useState('Belum diperiksa');
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [isLoadingToken, setIsLoadingToken] = useState(false);

  const [delaySeconds, setDelaySeconds] = useState('5');
  const [dailyHour, setDailyHour] = useState('08');
  const [dailyMinute, setDailyMinute] = useState('00');

  const [scheduledList, setScheduledList] = useState<Notifications.NotificationRequest[]>([]);
  const [lastReceivedText, setLastReceivedText] = useState<string | null>(null);

  const loadScheduled = useCallback(async () => {
    const items = await getScheduledNotificationsAsync();
    setScheduledList(items);
  }, []);

  useEffect(() => {
    void loadScheduled();

    if (Platform.OS === 'web') return;

    const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
      const title = notification.request.content.title || 'Notifikasi';
      const body = notification.request.content.body || '';
      setLastReceivedText(`${title}: ${body}`);
    });

    return () => {
      receivedSub.remove();
    };
  }, [loadScheduled]);

  if (!session) {
    return (
      <SoftBlueBackdrop darkMode={palette.isDark}>
        <SafeAreaView style={styles.safeArea}>
          <AccessDeniedView
            title="Sesi Autentikasi Diperlukan"
            message="Silakan masuk terlebih dahulu untuk mengakses fitur notifikasi."
            actionLabel="Masuk ke Halaman Login"
            onAction={() => router.replace('/')}
          />
        </SafeAreaView>
      </SoftBlueBackdrop>
    );
  }

  const handleRequestPermission = async () => {
    const result = await requestNotificationPermissionAsync();
    setPermissionText(result.message);
    showAppAlert('Izin Notifikasi', result.message);
  };

  const handleGetPushToken = async () => {
    setIsLoadingToken(true);
    setTokenError(null);
    const result = await registerForPushNotificationsAsync();
    setIsLoadingToken(false);

    if (result.token) {
      setPushToken(result.token);
      setPermissionText('Izin notifikasi aktif.');
    } else {
      setPushToken(null);
      setTokenError(result.error);
      showAppAlert('Expo Push Token', result.error || 'Gagal mengambil token.');
    }
  };

  const handleSendInstant = async () => {
    if (Platform.OS === 'web') {
      showAppAlert('Info', 'Gunakan perangkat Android/iOS untuk menguji notifikasi lokal.');
      return;
    }
    const perm = await requestNotificationPermissionAsync();
    setPermissionText(perm.message);
    if (!perm.granted) {
      showAppAlert('Izin Ditolak', perm.message);
      return;
    }
    await sendInstantStockReminderAsync();
    showAppAlert('Berhasil', 'Notifikasi lokal pengingat cek stok dikirim.');
  };

  const handleScheduleSeconds = async () => {
    if (Platform.OS === 'web') {
      showAppAlert('Info', 'Gunakan perangkat Android/iOS untuk menguji jadwal notifikasi.');
      return;
    }
    const seconds = parseInt(delaySeconds, 10);
    if (isNaN(seconds) || seconds < 1) {
      showAppAlert('Input Tidak Valid', 'Masukkan jumlah detik minimal 1.');
      return;
    }
    const perm = await requestNotificationPermissionAsync();
    setPermissionText(perm.message);
    if (!perm.granted) {
      showAppAlert('Izin Ditolak', perm.message);
      return;
    }
    await scheduleStockReminderInSecondsAsync(seconds);
    await loadScheduled();
    showAppAlert('Terjadwal', `Notifikasi cek stok akan muncul dalam ${seconds} detik.`);
  };

  const handleScheduleDaily = async () => {
    if (Platform.OS === 'web') {
      showAppAlert('Info', 'Gunakan perangkat Android/iOS untuk menguji jadwal harian.');
      return;
    }
    const hour = parseInt(dailyHour, 10);
    const minute = parseInt(dailyMinute, 10);
    if (isNaN(hour) || hour < 0 || hour > 23 || isNaN(minute) || minute < 0 || minute > 59) {
      showAppAlert('Waktu Tidak Valid', 'Jam harus 0–23 dan menit harus 0–59.');
      return;
    }
    const perm = await requestNotificationPermissionAsync();
    setPermissionText(perm.message);
    if (!perm.granted) {
      showAppAlert('Izin Ditolak', perm.message);
      return;
    }
    await scheduleDailyStockReminderAsync(hour, minute);
    await loadScheduled();
    const hh = String(hour).padStart(2, '0');
    const mm = String(minute).padStart(2, '0');
    showAppAlert('Terjadwal Harian', `Pengingat cek stok dijadwalkan setiap pukul ${hh}:${mm}.`);
  };

  const handleCancelAll = async () => {
    await cancelAllScheduledNotificationsAsync();
    await loadScheduled();
    showAppAlert('Dibatalkan', 'Semua jadwal notifikasi lokal telah dibatalkan.');
  };

  return (
    <SoftBlueBackdrop darkMode={palette.isDark}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.headerBar}>
          <TouchableOpacity
            style={[
              styles.backBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            onPress={() => router.back()}
          >
            <Feather name="arrow-left" size={20} color={palette.text} />
          </TouchableOpacity>
          <View style={styles.headerTitleBox}>
            <Text style={[styles.headerTitle, { color: palette.text }]}>
              Notifikasi & Push Token
            </Text>
            <Text style={[styles.headerSubtitle, { color: palette.secondary }]}>
              Pengingat Lokal • Expo Push • Routing
            </Text>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Card 1: Izin & Expo Push Token */}
          <View
            style={[
              styles.card,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <Feather name="smartphone" size={18} color={UI.colors.primary} />
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Izin & Expo Push Token
              </Text>
            </View>
            <Text style={[styles.desc, { color: palette.secondary }]}>
              Status: {permissionText}
            </Text>

            <View style={styles.buttonGap}>
              <SecondaryOutlineButton
                label="Minta Izin Notifikasi"
                onPress={() => void handleRequestPermission()}
              />
              <PrimaryGradientButton
                label={isLoadingToken ? 'Mengambil Token...' : 'Ambil Expo Push Token'}
                onPress={() => void handleGetPushToken()}
              />
            </View>

            {pushToken && (
              <View
                style={[
                  styles.tokenBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.tokenLabel, { color: palette.text }]}>
                  Expo Push Token (salin untuk uji di expo.dev/notifications):
                </Text>
                <Text selectable style={[styles.tokenValue, { color: UI.colors.primary }]}>
                  {pushToken}
                </Text>
              </View>
            )}

            {tokenError && (
              <Text style={[styles.errorText, { color: UI.colors.danger }]}>
                {tokenError}
              </Text>
            )}
          </View>

          {/* Card 2: Local Notification Pengingat Cek Stok */}
          <View
            style={[
              styles.card,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <Feather name="bell" size={18} color={UI.colors.primary} />
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Pengingat Lokal Cek Stok
              </Text>
            </View>
            <Text style={[styles.desc, { color: palette.secondary }]}>
              Saat notifikasi ditekan, aplikasi otomatis mengarah ke halaman Daftar Barang.
            </Text>

            <PrimaryGradientButton
              label="Kirim Notifikasi Sekarang"
              onPress={() => void handleSendInstant()}
            />

            <View style={[styles.divider, { backgroundColor: palette.border }]} />

            <Text style={[styles.label, { color: palette.text }]}>
              Jadwalkan dalam hitungan detik
            </Text>
            <View style={styles.row}>
              <TextInput
                style={[
                  styles.input,
                  {
                    color: palette.text,
                    borderColor: palette.border,
                    backgroundColor: palette.surfaceMuted,
                  },
                ]}
                value={delaySeconds}
                onChangeText={setDelaySeconds}
                keyboardType="numeric"
                placeholder="5"
                placeholderTextColor={palette.secondary}
              />
              <View style={styles.flexBtn}>
                <SecondaryOutlineButton
                  label="Jadwalkan Detik"
                  onPress={() => void handleScheduleSeconds()}
                />
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: palette.border }]} />

            <Text style={[styles.label, { color: palette.text }]}>
              Jadwal Harian (Jam : Menit)
            </Text>
            <View style={styles.row}>
              <TextInput
                style={[
                  styles.inputSmall,
                  {
                    color: palette.text,
                    borderColor: palette.border,
                    backgroundColor: palette.surfaceMuted,
                  },
                ]}
                value={dailyHour}
                onChangeText={setDailyHour}
                keyboardType="numeric"
                maxLength={2}
                placeholder="08"
                placeholderTextColor={palette.secondary}
              />
              <Text style={[styles.colon, { color: palette.text }]}>:</Text>
              <TextInput
                style={[
                  styles.inputSmall,
                  {
                    color: palette.text,
                    borderColor: palette.border,
                    backgroundColor: palette.surfaceMuted,
                  },
                ]}
                value={dailyMinute}
                onChangeText={setDailyMinute}
                keyboardType="numeric"
                maxLength={2}
                placeholder="00"
                placeholderTextColor={palette.secondary}
              />
              <View style={styles.flexBtn}>
                <SecondaryOutlineButton
                  label="Simpan Harian"
                  onPress={() => void handleScheduleDaily()}
                />
              </View>
            </View>
          </View>

          {/* Card 3: Jadwal Aktif & Notifikasi Terakhir */}
          <View
            style={[
              styles.card,
              cardShadow,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeader}>
              <Feather name="clock" size={18} color={UI.colors.primary} />
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Jadwal Aktif ({scheduledList.length})
              </Text>
            </View>

            {scheduledList.length === 0 ? (
              <Text style={[styles.desc, { color: palette.secondary }]}>
                Belum ada notifikasi lokal yang dijadwalkan.
              </Text>
            ) : (
              scheduledList.map((item) => (
                <View
                  key={item.identifier}
                  style={[
                    styles.scheduleItem,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.scheduleTitle, { color: palette.text }]}>
                    {item.content.title}
                  </Text>
                  <Text style={[styles.scheduleBody, { color: palette.secondary }]}>
                    {item.content.body}
                  </Text>
                </View>
              ))
            )}

            <View style={styles.buttonGap}>
              <SecondaryOutlineButton
                label="Refresh Jadwal"
                onPress={() => void loadScheduled()}
              />
              <SecondaryOutlineButton
                label="Batalkan Semua Jadwal"
                onPress={() => void handleCancelAll()}
              />
            </View>

            {lastReceivedText && (
              <View
                style={[
                  styles.tokenBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.tokenLabel, { color: palette.text }]}>
                  Notifikasi Foreground Terakhir:
                </Text>
                <Text style={[styles.desc, { color: palette.secondary }]}>
                  {lastReceivedText}
                </Text>
              </View>
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
    </SoftBlueBackdrop>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleBox: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 40,
    gap: 16,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  desc: {
    fontSize: 13,
    lineHeight: 19,
  },
  buttonGap: {
    gap: 10,
  },
  tokenBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  tokenLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  tokenValue: {
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  errorText: {
    fontSize: 12,
    lineHeight: 18,
  },
  divider: {
    height: 1,
    marginVertical: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    width: 72,
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    textAlign: 'center',
  },
  inputSmall: {
    width: 56,
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    fontSize: 14,
    textAlign: 'center',
  },
  colon: {
    fontSize: 18,
    fontWeight: '700',
  },
  flexBtn: {
    flex: 1,
  },
  scheduleItem: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  scheduleTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  scheduleBody: {
    fontSize: 12,
  },
});
