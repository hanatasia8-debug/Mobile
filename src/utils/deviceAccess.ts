import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

/**
 * Utility Device Access (Modul 5)
 * Membungkus pemanggilan API native `expo-haptics` secara aman lintas platform
 * serta menyusun teks undangan gathering untuk disalin via `expo-clipboard`.
 */

// KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Helper umpan balik getaran taktil (expo-haptics)
export async function triggerHapticImpact(
  style: Haptics.ImpactFeedbackStyle = Haptics.ImpactFeedbackStyle.Medium
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.impactAsync(style);
  } catch {
    // Abaikan secara aman jika perangkat tidak mendukung motor haptics
  }
}

// KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Helper notifikasi getaran taktil sukses/peringatan/error (expo-haptics)
export async function triggerHapticNotification(
  type: Haptics.NotificationFeedbackType = Haptics.NotificationFeedbackType.Success
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.notificationAsync(type);
  } catch {
    // Abaikan secara aman jika perangkat tidak mendukung motor haptics
  }
}

// KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Helper getaran seleksi ringan (expo-haptics)
export async function triggerHapticSelection(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Haptics.selectionAsync();
  } catch {
    // Abaikan secara aman jika perangkat tidak mendukung motor haptics
  }
}

export interface GatheringInvitePayload {
  title: string;
  category: string;
  time: string;
  locationName: string;
  hostName: string;
  members: number;
  maxMembers: number;
  gpsLocation?: Location.LocationObject | null;
}

/**
 * Menyusun pesan undangan GatherIn siap salin untuk fitur `expo-clipboard`.
 * Jika koordinat GPS dari `expo-location` sudah diambil, koordinat ikut dilampirkan.
 */
export function formatGatheringInvitation(payload: GatheringInvitePayload): string {
  const lines = [
    `🎉 Yuk kumpul bareng di GatherIn!`,
    `📌 Acara: ${payload.title} (${payload.category})`,
    `🕒 Waktu: ${payload.time}`,
    `📍 Lokasi: ${payload.locationName}`,
    `👤 Host: ${payload.hostName}`,
    `👥 Kuota: ${payload.members}/${payload.maxMembers} peserta`,
  ];

  if (payload.gpsLocation) {
    const { latitude, longitude, accuracy } = payload.gpsLocation.coords;
    const accuracyText =
      accuracy !== null && accuracy !== undefined ? ` (±${accuracy.toFixed(1)}m)` : '';
    lines.push(
      `🛰️ Titik Check-in GPS: ${latitude.toFixed(6)}, ${longitude.toFixed(6)}${accuracyText}`
    );
  }

  lines.push(`— Dibagikan melalui aplikasi GatherIn`);
  return lines.join('\n');
}
