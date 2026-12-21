import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { hobbies } from '@/data/hobbies';

// ============================================================================
// KRITERIA MODUL 6 - LOKAL & TERJADWAL: Top-Level Foreground Notification Handler
// Mengonfigurasi agar banner dan suara notifikasi tetap tampil saat aplikasi
// berada di foreground (latar depan). Menggunakan properti NotificationBehavior
// sesuai Expo SDK 58 (`shouldShowBanner`, `shouldShowList`, `shouldPlaySound`, `shouldSetBadge`).
// ============================================================================
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

// Gunakan channel ID baru agar Android OS tidak memakai cache channel lama yang rusak
export const ANDROID_DEFAULT_CHANNEL_ID = 'default';
export const ANDROID_ALERT_CHANNEL_ID = 'gatherin-alerts';

/**
 * Payload terstruktur untuk notifikasi GatherIn dan deep-linking in-app.
 */
export interface NotificationRoutePayload {
  screen?: string;
  eventId?: string;
  id?: string;
  title?: string;
  name?: string;
  category?: string;
  description?: string;
  location?: string;
  time?: string;
  members?: string | number;
  maxMembers?: string | number;
  host?: string;
  isJoined?: string;
  isFavorite?: string;
  [key: string]: unknown;
}

export interface GatheringNotificationContent {
  title: string;
  body: string;
  data?: NotificationRoutePayload;
}

export interface DeviceChannelSetupResult {
  ok: boolean;
  isPhysicalDevice: boolean;
  error: string | null;
}

export interface PushTokenFetchResult {
  token: string | null;
  permissionStatus: string;
  error: string | null;
}

export interface PushRegistrationResult {
  token: string | null;
  permissionStatus: string;
  isPhysicalDevice: boolean;
  error: string | null;
}

export type NotificationLifecycleSource = 'foreground' | 'background-tap' | 'cold-start';

export interface NotificationMonitorRecord {
  id: string;
  source: NotificationLifecycleSource;
  title: string | null;
  body: string | null;
  data: Record<string, unknown>;
  receivedAt: string;
}

export type ResolvedNotificationTarget =
  | { pathname: '/'; params?: undefined }
  | { pathname: '/notifications'; params?: undefined }
  | { pathname: '/favorites'; params?: undefined }
  | { pathname: '/search'; params?: undefined }
  | { pathname: '/explore'; params?: undefined }
  | { pathname: '/detail/[id]'; params: Record<string, string> };

// ============================================================================
// Store ringan untuk Monitor Payload Notifikasi Terakhir (Seksi 3 Pusat Notif)
// ============================================================================
type MonitorListener = (record: NotificationMonitorRecord | null) => void;
let lastNotificationRecord: NotificationMonitorRecord | null = null;
const monitorListeners = new Set<MonitorListener>();

export function recordLastNotificationEvent(
  source: NotificationLifecycleSource,
  notification: Notifications.Notification
): NotificationMonitorRecord {
  const { content, identifier } = notification.request;
  const record: NotificationMonitorRecord = {
    id: identifier,
    source,
    title: content.title ?? null,
    body: content.body ?? null,
    data: (content.data as Record<string, unknown>) ?? {},
    receivedAt: new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  };

  lastNotificationRecord = record;
  monitorListeners.forEach((listener) => listener(record));
  return record;
}

export function getLastNotificationEvent(): NotificationMonitorRecord | null {
  return lastNotificationRecord;
}

export function subscribeLastNotificationEvent(listener: MonitorListener): () => void {
  monitorListeners.add(listener);
  return () => {
    monitorListeners.delete(listener);
  };
}

// ============================================================================
// Helper Internal: Konfigurasi Channel Android Tanpa Custom Sound Rusak
// CATATAN PENTING ANDROID:
// Jangan kirim `sound: 'default'` di setNotificationChannelAsync, karena di
// expo-notifications Android (AndroidXNotificationsChannelManager.java), string
// apa pun dianggap nama file custom sound di res/raw/ dan menyebabkan error/bisu.
// Mengosongkan properti `sound` otomatis menggunakan Settings.System.DEFAULT_NOTIFICATION_URI.
// ============================================================================
async function configureAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;

  const channelConfig: Notifications.NotificationChannelInput = {
    name: 'GatherIn Notifications',
    // eslint-disable-next-line import/namespace
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 250, 250, 250],
    enableVibrate: true,
    lightColor: '#B9F36A',
    // eslint-disable-next-line import/namespace
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  };

  try {
    await Notifications.setNotificationChannelAsync(ANDROID_ALERT_CHANNEL_ID, channelConfig);
    await Notifications.setNotificationChannelAsync(ANDROID_DEFAULT_CHANNEL_ID, channelConfig);
  } catch (err) {
    console.warn('[Modul 6 - Android Channel Setup Warning]:', err);
  }
}

async function ensureLocalNotificationReady(): Promise<{ granted: boolean; error?: string }> {
  if (Platform.OS === 'web') {
    return {
      granted: false,
      error:
        'Notifikasi native Expo tidak didukung di browser web. Jalankan di HP Android/iOS melalui Expo Go.',
    };
  }

  // Android 13+ mewajibkan minimal 1 Notification Channel dibuat sebelum dialog izin tampil
  await configureAndroidNotificationChannels();

  const existingPerm = await Notifications.getPermissionsAsync();
  let isGranted = existingPerm.granted || existingPerm.status === 'granted';

  if (!isGranted) {
    const requestedPerm = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });
    isGranted = requestedPerm.granted || requestedPerm.status === 'granted';
  }

  if (!isGranted) {
    return {
      granted: false,
      error:
        'Izin notifikasi ditolak. Buka Pengaturan HP → Aplikasi → Expo Go → Notifikasi, lalu aktifkan izin notifikasi.',
    };
  }

  return { granted: true };
}

// ============================================================================
// KRITERIA MODUL 6 - LOKAL & TERJADWAL: Fungsi Notifikasi Lokal, Timer, Harian & Pembatalan
// ============================================================================

/**
 * Memicu notifikasi lokal instan dengan custom payload data.
 * Pada Android diarahkan ke channel `gatherin-alerts` (MAX importance) agar langsung
 * muncul sebagai Heads-Up Banner; pada iOS menggunakan `trigger: null`.
 */
export async function scheduleInstantGatheringNotification(
  payload: GatheringNotificationContent
): Promise<string> {
  const ready = await ensureLocalNotificationReady();
  if (!ready.granted) {
    throw new Error(ready.error ?? 'Izin notifikasi belum diberikan.');
  }

  // KRITERIA MODUL 6 - LOKAL & TERJADWAL: Notifikasi instan (trigger: null / channel instan Android)
  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: payload.title,
      body: payload.body,
      sound: true,
      data: payload.data ?? { screen: '/notifications' },
    },
    trigger: Platform.OS === 'android' ? { channelId: ANDROID_ALERT_CHANNEL_ID } : null,
  });

  return notificationId;
}

/**
 * Menjadwalkan pengingat gathering tertunda (default 5 detik) dan mengembalikan
 * string `notificationId` unik agar dapat dibatalkan secara spesifik.
 */
export async function scheduleDelayedGatheringReminder(
  payload: GatheringNotificationContent,
  seconds = 5
): Promise<string> {
  const ready = await ensureLocalNotificationReady();
  if (!ready.granted) {
    throw new Error(ready.error ?? 'Izin notifikasi belum diberikan.');
  }

  const safeSeconds = Math.max(1, Math.floor(seconds));

  // KRITERIA MODUL 6 - LOKAL & TERJADWAL: Trigger TIME_INTERVAL & pengembalian notificationId unik
  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: payload.title,
      body: payload.body,
      sound: true,
      data: payload.data ?? { screen: '/' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: safeSeconds,
      repeats: false,
      ...(Platform.OS === 'android' ? { channelId: ANDROID_ALERT_CHANNEL_ID } : {}),
    },
  });

  return notificationId;
}

/**
 * Menjadwalkan pengingat harian berulang (`SchedulableTriggerInputTypes.DAILY`)
 * untuk mengecek agenda komunitas GatherIn setiap hari pada jam & menit tertentu.
 */
export async function scheduleDailyGatheringReminder(
  hour = 8,
  minute = 0
): Promise<string> {
  const ready = await ensureLocalNotificationReady();
  if (!ready.granted) {
    throw new Error(ready.error ?? 'Izin notifikasi belum diberikan.');
  }

  const safeHour = Math.min(23, Math.max(0, Math.floor(hour)));
  const safeMinute = Math.min(59, Math.max(0, Math.floor(minute)));
  const formattedTime = `${String(safeHour).padStart(2, '0')}:${String(safeMinute).padStart(2, '0')}`;

  // KRITERIA MODUL 6 - LOKAL & TERJADWAL: Trigger DAILY berulang setiap hari
  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Agenda GatherIn Hari Ini 🗓️',
      body: `Selamat pagi! Cek ajakan kumpul komunitas terbaru hari ini (Pengingat harian ${formattedTime} WIB).`,
      sound: true,
      data: {
        screen: '/',
        type: 'daily-reminder',
        scheduledTime: formattedTime,
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: safeHour,
      minute: safeMinute,
      ...(Platform.OS === 'android' ? { channelId: ANDROID_ALERT_CHANNEL_ID } : {}),
    },
  });

  return notificationId;
}

/**
 * Membatalkan HANYA satu notifikasi terjadwal tertentu berdasarkan `notificationId`.
 * Tidak menghapus seluruh antrean notifikasi lainnya.
 */
export async function cancelSpecificReminder(notificationId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  // KRITERIA MODUL 6 - LOKAL & TERJADWAL: Pembatalan selektif berdasarkan notificationId
  await Notifications.cancelScheduledNotificationAsync(notificationId);
}

/**
 * Membatalkan seluruh jadwal notifikasi dan membersihkan tray notifikasi aktif.
 */
export async function clearAllReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  // KRITERIA MODUL 6 - LOKAL & TERJADWAL: Pembersihan seluruh jadwal dan tray notifikasi
  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.dismissAllNotificationsAsync();
}

// ============================================================================
// KRITERIA MODUL 6 - TOKEN PUSH: 4 Tahap Native Pendaftaran Token Push
// ============================================================================

/**
 * Tahap 1 & 2: Validasi perangkat fisik (`Device.isDevice`) dan konfigurasi
 * Android Notification Channel (`AndroidImportance.MAX` tanpa custom sound rusak).
 */
export async function setupDeviceAndChannel(): Promise<DeviceChannelSetupResult> {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      isPhysicalDevice: false,
      error: 'Push Token hanya tersedia pada perangkat fisik Android/iOS, bukan browser web.',
    };
  }

  // KRITERIA MODUL 6 - TOKEN PUSH: Step 1 — Validasi perangkat fisik (Device.isDevice)
  if (!Device.isDevice) {
    return {
      ok: false,
      isPhysicalDevice: false,
      error:
        'Harus menggunakan perangkat fisik (HP Android/iOS) untuk Remote Push Notifications. Emulator/Simulator tidak dapat menghasilkan ExponentPushToken valid.',
    };
  }

  // KRITERIA MODUL 6 - TOKEN PUSH: Step 2 — Registrasi Android Notification Channel (Android 8.0+)
  await configureAndroidNotificationChannels();

  return {
    ok: true,
    isPhysicalDevice: true,
    error: null,
  };
}

/**
 * Tahap 3 & 4: Pemeriksaan/permintaan izin notifikasi OS dan pengambilan
 * `ExponentPushToken[...]` melalui Expo Push Service.
 */
export async function fetchDevicePushToken(): Promise<PushTokenFetchResult> {
  // KRITERIA MODUL 6 - TOKEN PUSH: Step 3 — Cek & minta izin notifikasi OS
  const existingPerm = await Notifications.getPermissionsAsync();
  let finalStatus: string = existingPerm.status;
  let isGranted = existingPerm.granted || existingPerm.status === 'granted';

  if (!isGranted) {
    const requestedPerm = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });
    finalStatus = requestedPerm.status;
    isGranted = requestedPerm.granted || requestedPerm.status === 'granted';
  }

  if (!isGranted) {
    return {
      token: null,
      permissionStatus: finalStatus,
      error:
        'Izin notifikasi ditolak pengguna. Aktifkan izin notifikasi di pengaturan perangkat untuk memperoleh Expo Push Token.',
    };
  }

  // Deteksi batasan resmi Expo SDK 53+ pada Expo Go Android
  if (Platform.OS === 'android' && isRunningInExpoGo()) {
    return {
      token: null,
      permissionStatus: finalStatus,
      error:
        'Batasan Resmi Expo SDK 53+ (termasuk SDK 58): Pengambilan Remote Push Token (FCM) telah dihapus dari aplikasi Expo Go di Android. Notifikasi Lokal & Terjadwal tetap berjalan penuh di Expo Go! Untuk menguji Remote Push Token asli di Android, bangun Development Build (`npx eas-cli@latest build --profile development --platform android`) atau uji di iOS dengan EAS projectId.',
    };
  }

  // KRITERIA MODUL 6 - TOKEN PUSH: Step 4 — Ekstraksi projectId & pengambilan ExponentPushToken
  try {
    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId ??
      process.env.EXPO_PUBLIC_EAS_PROJECT_ID;

    if (!projectId) {
      return {
        token: null,
        permissionStatus: finalStatus,
        error:
          'EAS "projectId" belum terkonfigurasi di app.json (extra.eas.projectId). Jalankan `npx eas-cli@latest init` di terminal atau isi EXPO_PUBLIC_EAS_PROJECT_ID di .env agar Expo Push Server dapat menerbitkan ExponentPushToken.',
      };
    }

    const pushTokenData = await Notifications.getExpoPushTokenAsync({ projectId });

    return {
      token: pushTokenData.data,
      permissionStatus: finalStatus,
      error: null,
    };
  } catch (error: unknown) {
    const rawMsg = error instanceof Error ? error.message : String(error);
    return {
      token: null,
      permissionStatus: finalStatus,
      error: `Gagal mengambil Expo Push Token: ${rawMsg}`,
    };
  }
}

/**
 * Orkestrator Pendaftaran Token Push (Step 1 -> Step 4) secara berurutan.
 */
export async function registerForPushNotificationsAsync(): Promise<PushRegistrationResult> {
  const setup = await setupDeviceAndChannel();
  if (!setup.ok) {
    return {
      token: null,
      permissionStatus: 'unavailable',
      isPhysicalDevice: setup.isPhysicalDevice,
      error: setup.error,
    };
  }

  const tokenResult = await fetchDevicePushToken();
  return {
    token: tokenResult.token,
    permissionStatus: tokenResult.permissionStatus,
    isPhysicalDevice: true,
    error: tokenResult.error,
  };
}

// ============================================================================
// KRITERIA MODUL 6 - LIFECYCLE & ROUTING: Helper Perutean Payload (Dispatcher)
// ============================================================================

/**
 * Mengekstrak tujuan layar dari `data?.screen` agar aman bagi Expo Router GatherIn.
 * Mendukung rute statis (`/`, `/notifications`, `/favorites`, `/search`, `/explore`)
 * serta rute dinamis `/detail/[id]` (beserta fallback metadata dari daftar lokal `hobbies`).
 * Jika `screen` kosong atau tidak valid, selalu fallback aman ke `'/'`.
 */
export function resolveNotificationDestination(
  data: Record<string, unknown> | undefined
): ResolvedNotificationTarget {
  if (!data || typeof data !== 'object') {
    return { pathname: '/' };
  }

  const payload = data as NotificationRoutePayload;
  const rawScreen = typeof payload.screen === 'string' ? payload.screen.trim() : '';

  if (!rawScreen) {
    return { pathname: '/' };
  }

  // Rute statis yang valid di GatherIn
  if (rawScreen === '/' || rawScreen === '/index') {
    return { pathname: '/' };
  }
  if (rawScreen === '/notifications' || rawScreen === '/push') {
    return { pathname: '/notifications' };
  }
  if (rawScreen === '/favorites') {
    return { pathname: '/favorites' };
  }
  if (rawScreen === '/search') {
    return { pathname: '/search' };
  }
  if (rawScreen === '/explore') {
    return { pathname: '/explore' };
  }

  // Rute dinamis detail kegiatan: `/detail/<id>` atau `/detail/[id]`
  if (rawScreen.startsWith('/detail/')) {
    const segmentId = rawScreen.slice('/detail/'.length).trim();
    const resolvedId =
      segmentId && segmentId !== '[id]'
        ? segmentId
        : String(payload.eventId ?? payload.id ?? '');

    if (!resolvedId) {
      return { pathname: '/' };
    }

    // Lengkapi parameter detail dari katalog lokal jika payload remote hanya mengirim screen/eventId
    const localFallback = hobbies.find((item) => item.id === resolvedId);

    const params: Record<string, string> = {
      id: resolvedId,
      name:
        typeof payload.name === 'string' && payload.name
          ? payload.name
          : typeof payload.title === 'string' && payload.title
          ? payload.title
          : localFallback?.name ?? `Kegiatan #${resolvedId}`,
      category:
        typeof payload.category === 'string' && payload.category
          ? payload.category
          : localFallback?.category ?? 'Umum',
      description:
        typeof payload.description === 'string' && payload.description
          ? payload.description
          : localFallback?.description ?? 'Dibuka dari tautan notifikasi GatherIn.',
      location:
        typeof payload.location === 'string' && payload.location
          ? payload.location
          : localFallback?.location ?? 'Area Kampus UMM',
      time:
        typeof payload.time === 'string' && payload.time
          ? payload.time
          : localFallback?.time ?? 'Hari ini',
      members:
        payload.members !== undefined && payload.members !== null
          ? String(payload.members)
          : String(localFallback?.members ?? 1),
      maxMembers:
        payload.maxMembers !== undefined && payload.maxMembers !== null
          ? String(payload.maxMembers)
          : String(localFallback?.maxMembers ?? 10),
      host:
        typeof payload.host === 'string' && payload.host
          ? payload.host
          : localFallback?.host ?? 'Mahasiswa GatherIn',
      isJoined: typeof payload.isJoined === 'string' ? payload.isJoined : 'false',
      isFavorite: typeof payload.isFavorite === 'string' ? payload.isFavorite : 'false',
    };

    return {
      pathname: '/detail/[id]',
      params,
    };
  }

  // Fallback aman jika screen tidak terdaftar di Expo Router GatherIn
  return { pathname: '/' };
}
