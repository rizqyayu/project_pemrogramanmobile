import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AndroidImportance,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';
import { Barang } from '../types';

const STORAGE_KEY_NOTIFIED_LOW_STOCK = 'edustock_low_stock_notified_keys_v1';
const LOW_STOCK_CHANNEL_ID = 'low-stock-alerts';

export type NotificationPermissionStatus =
  | 'granted'
  | 'denied'
  | 'undetermined'
  | 'unsupported';

export interface NotificationPermissionResult {
  granted: boolean;
  status: NotificationPermissionStatus;
  canAskAgain: boolean;
  message: string;
}

export type LowStockEvaluationAction =
  | 'notified'
  | 'suppressed_duplicate'
  | 'reset'
  | 'safe'
  | 'disabled'
  | 'permission_denied'
  | 'unsupported'
  | 'error';

export interface LowStockCheckResult {
  action: LowStockEvaluationAction;
  shouldNotify: boolean;
  itemKey: string;
  title?: string;
  body?: string;
  notificationId?: string;
  errorMessage?: string;
}

// Konfigurasi handler agar notifikasi lokal tampil sebagai banner + list saat aplikasi aktif (foreground)
if (Platform.OS !== 'web') {
  try {
    setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch (err) {
    console.warn('[EduStock Notif] Gagal mendaftarkan notification handler:', err);
  }
}

let lowStockAlertsEnabled = true;
let channelConfigured = false;
let hasPromptedOnceThisSession = false;
let hydratedFromStorage = false;
let hydratePromise: Promise<void> | null = null;
const notifiedLowStockKeys = new Set<string>();
const inFlightKeys = new Set<string>();

export function setLowStockNotificationsEnabled(enabled: boolean): void {
  lowStockAlertsEnabled = enabled;
}

export function getLowStockItemKey(
  item: Pick<Barang, 'id' | 'cloud_id'>
): string {
  if (item.cloud_id) {
    return `cloud:${item.cloud_id}`;
  }
  return `local:${item.id}`;
}

export function formatLowStockNotificationContent(
  item: Pick<Barang, 'nama_barang' | 'stok'>
): { title: string; body: string } {
  const safeStok = Math.max(0, Number(item.stok) || 0);
  return {
    title: 'Peringatan Stok Menipis',
    body: `Stok ${item.nama_barang} tersisa ${safeStok} pcs. Segera lakukan restock!`,
  };
}

/**
 * Fungsi murni evaluasi transisi status stok terhadap set barang yang sudah ternotifikasi.
 * - stok <= stok_minimum dan belum tercatat -> 'notified' (tampilkan notifikasi)
 * - stok <= stok_minimum dan sudah tercatat -> 'suppressed_duplicate' (cegah duplikat)
 * - stok > stok_minimum dan sebelumnya tercatat -> 'reset' (reset status agar siap notif lagi)
 * - stok > stok_minimum dan tidak tercatat -> 'safe'
 */
export function evaluateLowStockTransition(
  notifiedSet: Set<string>,
  itemKey: string,
  stok: number,
  stokMinimum: number
): 'notified' | 'suppressed_duplicate' | 'reset' | 'safe' {
  const normalizedStok = Math.max(0, Number(stok) || 0);
  const normalizedMin = Math.max(0, Number(stokMinimum) || 0);
  const isLow = normalizedStok <= normalizedMin;

  if (!isLow) {
    if (notifiedSet.has(itemKey)) {
      notifiedSet.delete(itemKey);
      return 'reset';
    }
    return 'safe';
  }

  if (notifiedSet.has(itemKey)) {
    return 'suppressed_duplicate';
  }

  notifiedSet.add(itemKey);
  return 'notified';
}

async function ensureNotifiedKeysHydrated(): Promise<void> {
  if (hydratedFromStorage) return;
  if (hydratePromise) {
    await hydratePromise;
    return;
  }

  hydratePromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY_NOTIFIED_LOW_STOCK);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const key of parsed) {
            if (typeof key === 'string' && key.length > 0) {
              notifiedLowStockKeys.add(key);
            }
          }
        }
      }
    } catch (err) {
      console.warn('[EduStock Notif] Gagal memuat status notifikasi dari AsyncStorage:', err);
    } finally {
      hydratedFromStorage = true;
      hydratePromise = null;
    }
  })();

  await hydratePromise;
}

async function persistNotifiedKeys(): Promise<void> {
  try {
    await AsyncStorage.setItem(
      STORAGE_KEY_NOTIFIED_LOW_STOCK,
      JSON.stringify(Array.from(notifiedLowStockKeys))
    );
  } catch (err) {
    console.warn('[EduStock Notif] Gagal menyimpan status notifikasi ke AsyncStorage:', err);
  }
}

export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android' || channelConfigured) return;

  try {
    await setNotificationChannelAsync(LOW_STOCK_CHANNEL_ID, {
      name: 'Peringatan Stok Menipis',
      description: 'Notifikasi lokal perangkat saat jumlah stok barang mencapai atau di bawah batas minimum.',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#EF4444',
      sound: 'default',
      showBadge: false,
    });
    channelConfigured = true;
  } catch (err) {
    console.warn('[EduStock Notif] Gagal membuat notification channel Android:', err);
  }
}

function mapPermissionStatus(
  status: string | undefined
): NotificationPermissionStatus {
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  return 'undetermined';
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionResult> {
  if (Platform.OS === 'web') {
    return {
      granted: false,
      status: 'unsupported',
      canAskAgain: false,
      message: 'Notifikasi sistem perangkat berjalan di Android/iOS (Expo Go / Dev Build), bukan browser web.',
    };
  }

  try {
    const perms = await getPermissionsAsync();
    const mapped = mapPermissionStatus(perms.status);
    return {
      granted: mapped === 'granted',
      status: mapped,
      canAskAgain: perms.canAskAgain ?? true,
      message:
        mapped === 'granted'
          ? 'Izin notifikasi perangkat aktif.'
          : mapped === 'denied'
          ? 'Izin notifikasi ditolak. Aktifkan izin notifikasi di Pengaturan HP.'
          : 'Izin notifikasi belum diberikan.',
    };
  } catch (err: any) {
    return {
      granted: false,
      status: 'denied',
      canAskAgain: false,
      message: err?.message || 'Gagal memeriksa izin notifikasi perangkat.',
    };
  }
}

export async function requestNotificationPermission(
  options?: { forcePrompt?: boolean }
): Promise<NotificationPermissionResult> {
  if (Platform.OS === 'web') {
    return {
      granted: false,
      status: 'unsupported',
      canAskAgain: false,
      message: 'Notifikasi sistem perangkat hanya tersedia pada perangkat Android/iOS.',
    };
  }

  try {
    await ensureAndroidNotificationChannel();
    const existing = await getPermissionsAsync();

    if (existing.status === 'granted') {
      return {
        granted: true,
        status: 'granted',
        canAskAgain: existing.canAskAgain ?? true,
        message: 'Izin notifikasi perangkat sudah aktif.',
      };
    }

    if (
      !options?.forcePrompt &&
      (hasPromptedOnceThisSession || existing.canAskAgain === false)
    ) {
      const mapped = mapPermissionStatus(existing.status);
      return {
        granted: false,
        status: mapped,
        canAskAgain: existing.canAskAgain ?? false,
        message:
          mapped === 'denied'
            ? 'Izin notifikasi ditolak. Aktifkan melalui Pengaturan sistem HP agar peringatan stok muncul.'
            : 'Izin notifikasi belum diberikan.',
      };
    }

    hasPromptedOnceThisSession = true;
    const requested = await requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: false,
        allowSound: true,
      },
    });

    const mapped = mapPermissionStatus(requested.status);
    return {
      granted: mapped === 'granted',
      status: mapped,
      canAskAgain: requested.canAskAgain ?? false,
      message:
        mapped === 'granted'
          ? 'Izin notifikasi berhasil diaktifkan.'
          : 'Izin notifikasi ditolak oleh pengguna. Peringatan di aplikasi tetap berjalan tanpa popup sistem.',
    };
  } catch (err: any) {
    console.warn('[EduStock Notif] Error meminta izin notifikasi:', err);
    return {
      granted: false,
      status: 'denied',
      canAskAgain: false,
      message: err?.message || 'Gagal meminta izin notifikasi perangkat.',
    };
  }
}

export async function initializeLowStockNotifications(): Promise<NotificationPermissionResult> {
  await ensureNotifiedKeysHydrated();
  return await requestNotificationPermission();
}

/**
 * Memeriksa status stok terbaru sebuah barang dan mengirim Local Notification
 * apabila stok <= stok_minimum tanpa duplikat sampai stok kembali aman (> stok_minimum).
 */
export async function checkAndNotifyLowStock(
  item: Pick<Barang, 'id' | 'cloud_id' | 'kode_barang' | 'nama_barang' | 'stok' | 'stok_minimum'>
): Promise<LowStockCheckResult> {
  const itemKey = getLowStockItemKey(item);
  const { title, body } = formatLowStockNotificationContent(item);

  await ensureNotifiedKeysHydrated();

  // Jika stok sudah kembali aman (> batas minimum), selalu reset status notifikasi meskipun toggle alert dimatikan
  const normalizedStok = Math.max(0, Number(item.stok) || 0);
  const normalizedMin = Math.max(0, Number(item.stok_minimum) || 0);

  if (normalizedStok > normalizedMin) {
    const outcome = evaluateLowStockTransition(
      notifiedLowStockKeys,
      itemKey,
      normalizedStok,
      normalizedMin
    );
    if (outcome === 'reset') {
      await persistNotifiedKeys();
    }
    return {
      action: outcome,
      shouldNotify: false,
      itemKey,
    };
  }

  if (!lowStockAlertsEnabled) {
    return {
      action: 'disabled',
      shouldNotify: false,
      itemKey,
    };
  }

  if (notifiedLowStockKeys.has(itemKey) || inFlightKeys.has(itemKey)) {
    return {
      action: 'suppressed_duplicate',
      shouldNotify: false,
      itemKey,
    };
  }

  if (Platform.OS === 'web') {
    return {
      action: 'unsupported',
      shouldNotify: false,
      itemKey,
      title,
      body,
      errorMessage: 'Local notification sistem perangkat tidak didukung di browser web.',
    };
  }

  inFlightKeys.add(itemKey);
  try {
    const permission = await requestNotificationPermission();
    if (!permission.granted) {
      return {
        action: 'permission_denied',
        shouldNotify: false,
        itemKey,
        title,
        body,
        errorMessage: permission.message,
      };
    }

    // Re-check setelah await izin untuk mencegah duplikasi race condition
    if (notifiedLowStockKeys.has(itemKey)) {
      return {
        action: 'suppressed_duplicate',
        shouldNotify: false,
        itemKey,
      };
    }

    await ensureAndroidNotificationChannel();

    // Tandai sebelum schedule agar panggilan cepat berturut-turut tidak mengirim duplikat
    notifiedLowStockKeys.add(itemKey);

    const notificationId = await scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: 'default',
        data: {
          type: 'low_stock_alert',
          barangId: item.id,
          cloudId: item.cloud_id ?? null,
          kodeBarang: item.kode_barang,
          stok: normalizedStok,
          stokMinimum: normalizedMin,
        },
      },
      trigger:
        Platform.OS === 'android'
          ? { channelId: LOW_STOCK_CHANNEL_ID }
          : null,
    });

    await persistNotifiedKeys();

    return {
      action: 'notified',
      shouldNotify: true,
      itemKey,
      title,
      body,
      notificationId,
    };
  } catch (err: any) {
    notifiedLowStockKeys.delete(itemKey);
    console.warn('[EduStock Notif] Gagal menjadwalkan notifikasi stok menipis:', err);
    return {
      action: 'error',
      shouldNotify: false,
      itemKey,
      title,
      body,
      errorMessage: err?.message || 'Gagal menampilkan notifikasi lokal.',
    };
  } finally {
    inFlightKeys.delete(itemKey);
  }
}

export function resetLowStockNotificationCacheForTest(): void {
  notifiedLowStockKeys.clear();
  inFlightKeys.clear();
}
