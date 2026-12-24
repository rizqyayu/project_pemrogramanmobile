import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export const DEFAULT_CHANNEL_ID = 'stock-reminders';

/**
 * Mengatur perilaku notifikasi saat aplikasi sedang terbuka (foreground).
 * Dipanggil sekali di awal aplikasi (misalnya di _layout.tsx).
 */
export function configureNotificationHandler(): void {
  if (Platform.OS === 'web') return;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Membuat notification channel khusus Android (wajib untuk Android 8+).
 */
export async function setupAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
    name: 'Pengingat Cek Stok',
    description: 'Notifikasi pengingat lokal dan push notification EduStock.',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#2563EB',
    sound: 'default',
  });
}

/**
 * Meminta izin notifikasi dari pengguna.
 * Mengembalikan true jika izin diberikan.
 */
export async function requestNotificationPermissionAsync(): Promise<{
  granted: boolean;
  status: string;
  message: string;
}> {
  if (Platform.OS === 'web') {
    return {
      granted: false,
      status: 'unsupported',
      message: 'Notifikasi tidak didukung di web. Gunakan perangkat Android/iOS.',
    };
  }

  await setupAndroidNotificationChannel();

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    return {
      granted: false,
      status: finalStatus,
      message: 'Izin notifikasi ditolak. Aktifkan di Pengaturan perangkat.',
    };
  }

  return {
    granted: true,
    status: finalStatus,
    message: 'Izin notifikasi aktif.',
  };
}

/**
 * Mengambil Expo Push Token untuk pengujian remote push notification.
 * Harus dijalankan di perangkat fisik (bukan emulator/web).
 */
export async function registerForPushNotificationsAsync(): Promise<{
  token: string | null;
  error: string | null;
}> {
  if (Platform.OS === 'web') {
    return {
      token: null,
      error: 'Push notification tidak didukung di browser web.',
    };
  }

  await setupAndroidNotificationChannel();

  if (!Device.isDevice) {
    return {
      token: null,
      error: 'Gunakan perangkat Android/iOS fisik untuk mengambil Expo Push Token.',
    };
  }

  const permission = await requestNotificationPermissionAsync();
  if (!permission.granted) {
    return {
      token: null,
      error: permission.message,
    };
  }

  try {
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    const tokenResponse = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();

    return {
      token: tokenResponse.data,
      error: null,
    };
  } catch (err: any) {
    return {
      token: null,
      error:
        err?.message ||
        'Gagal mengambil Expo Push Token. Pastikan koneksi internet aktif.',
    };
  }
}

/**
 * Mengirim Local Notification langsung (untuk tes cepat).
 */
export async function sendInstantStockReminderAsync(): Promise<string> {
  await setupAndroidNotificationChannel();

  return await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Pengingat Cek Stok EduStock',
      body: 'Waktunya memeriksa stok barang di gudang agar tidak kehabisan.',
      sound: 'default',
      data: {
        type: 'stock_reminder',
        route: '/barang',
      },
    },
    trigger: null,
  });
}

/**
 * Menjadwalkan Local Notification setelah sekian detik dari sekarang.
 */
export async function scheduleStockReminderInSecondsAsync(
  seconds: number,
  title = 'Pengingat Cek Stok EduStock',
  body = 'Saatnya melakukan pengecekan stok barang di katalog EduStock.'
): Promise<string> {
  await setupAndroidNotificationChannel();

  const safeSeconds = Math.max(1, Math.floor(seconds));

  return await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: 'default',
      data: {
        type: 'stock_reminder',
        route: '/barang',
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: safeSeconds,
      channelId: Platform.OS === 'android' ? DEFAULT_CHANNEL_ID : undefined,
    },
  });
}

/**
 * Menjadwalkan Local Notification pada waktu jam & menit tertentu (harian).
 */
export async function scheduleDailyStockReminderAsync(
  hour: number,
  minute: number,
  title = 'Pengingat Harian Cek Stok',
  body = 'Jangan lupa cek stok barang hari ini di aplikasi EduStock.'
): Promise<string> {
  await setupAndroidNotificationChannel();

  const safeHour = Math.min(23, Math.max(0, Math.floor(hour)));
  const safeMinute = Math.min(59, Math.max(0, Math.floor(minute)));

  return await Notifications.scheduleNotificationAsync({
    content: {
      title,
      body,
      sound: 'default',
      data: {
        type: 'stock_reminder',
        route: '/barang',
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: safeHour,
      minute: safeMinute,
      channelId: Platform.OS === 'android' ? DEFAULT_CHANNEL_ID : undefined,
    },
  });
}

/**
 * Melihat daftar notifikasi lokal yang sedang terjadwal.
 */
export async function getScheduledNotificationsAsync(): Promise<
  Notifications.NotificationRequest[]
> {
  if (Platform.OS === 'web') return [];
  return await Notifications.getAllScheduledNotificationsAsync();
}

/**
 * Membatalkan semua notifikasi lokal yang sedang terjadwal.
 */
export async function cancelAllScheduledNotificationsAsync(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
