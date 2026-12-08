import * as Clipboard from 'expo-clipboard'; // KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Import expo-clipboard
import * as Haptics from 'expo-haptics'; // KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Import expo-haptics
import * as Location from 'expo-location'; // KRITERIA MODUL 5 - LIBRARY MODUL: Import expo-location
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { joinActivityWithPromise } from '@/services/activityService';
import { isFavorite as checkIsFavorite, toggleFavorite } from '@/services/favoriteService';
import { detailStyles as styles, PALETTE } from '@/styles';
import { type DetailScreenParams, type HobbyCategory, type HobbyData } from '@/types/activity';
import {
  formatGatheringInvitation,
  triggerHapticImpact,
  triggerHapticNotification,
  triggerHapticSelection,
} from '@/utils/deviceAccess';

/**
 * Halaman Detail Kegiatan: src/app/detail/[id].tsx
 *
 * MODUL 2 & 3 (Tetap Utuh):
 * 1. Dynamic Route (`/detail/[id]`) dengan useLocalSearchParams
 * 2. Async Promise join validation (.then(), .resolve(), .reject())
 * 3. Pre-built async storage untuk tracking favorite (AsyncStorage)
 *
 * MODUL 5 (Device Access):
 * 4. Library Modul 5 (`expo-location`): Check-in Lokasi Gathering (GPS) dengan
 *    requestForegroundPermissionsAsync(), pengecekan status granted/denied,
 *    getCurrentPositionAsync({}), state LocationObject | null, dan conditional rendering.
 * 5. Library Tambahan di Luar Modul 5 (`expo-haptics` + `expo-clipboard`):
 *    Umpan balik getaran taktil (Haptics) saat RSVP / Check-in / Favorit / Salin,
 *    serta menyalin detail undangan gathering (beserta koordinat GPS bila ada) ke clipboard.
 */
export default function DetailActivityScreen() {
  const params = useLocalSearchParams<'/detail/[id]'>() as DetailScreenParams;

  // State Modul 3: Status bergabung, jumlah anggota, favorit, dan loading join
  const [isJoined, setIsJoined] = useState<boolean>(params.isJoined === 'true');
  const [currentMembers, setCurrentMembers] = useState<number>(
    Number(params.members) || 0
  );
  const [isFav, setIsFav] = useState<boolean>(params.isFavorite === 'true');
  const [isJoining, setIsJoining] = useState<boolean>(false);

  // KRITERIA MODUL 5 - LIBRARY MODUL: State bertipe Location.LocationObject | null untuk menyimpan hasil GPS
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [isFetchingLocation, setIsFetchingLocation] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [checkedInAt, setCheckedInAt] = useState<string | null>(null);

  // KRITERIA MODUL 5 - LIBRARY TAMBAHAN: State untuk fitur salin undangan (expo-clipboard) & status feedback
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [lastCopiedText, setLastCopiedText] = useState<string | null>(null);
  const [clipboardError, setClipboardError] = useState<string | null>(null);

  const maxCapacity = Number(params.maxMembers) || 10;
  const remainingSlots = Math.max(0, maxCapacity - currentMembers);

  // Cek status favorit secara asynchronous saat halaman dibuka (Modul 3)
  useEffect(() => {
    if (params.id) {
      checkIsFavorite(params.id)
        .then((favorited) => setIsFav(favorited))
        .catch((err) => console.log('Gagal memeriksa status favorit:', err));
    }
  }, [params.id]);

  /**
   * KRITERIA MODUL 5 - LIBRARY MODUL: Fungsi Check-in Lokasi Gathering via GPS (expo-location)
   * Alur: Request Permission -> Cek status granted/denied -> Ambil koordinat GPS -> Simpan ke State
   */
  const handleCheckInLocation = async () => {
    // KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Umpan balik getaran ringan saat tombol check-in ditekan
    await triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);

    setIsFetchingLocation(true);
    setLocationError(null);

    try {
      // KRITERIA MODUL 5 - LIBRARY MODUL: Meminta izin akses lokasi foreground secara asinkron
      const { status } = await Location.requestForegroundPermissionsAsync();

      // KRITERIA MODUL 5 - LIBRARY MODUL: Pengecekan status izin (granted vs denied) tanpa crash
      if (status !== 'granted') {
        const deniedMsg =
          'Izin akses lokasi (GPS) ditolak. Aktifkan izin lokasi di pengaturan perangkat untuk melakukan check-in kehadiran.';
        setLocationError(deniedMsg);
        await triggerHapticNotification(Haptics.NotificationFeedbackType.Warning);
        Alert.alert('Izin Lokasi Ditolak ⚠️', deniedMsg);
        return;
      }

      // KRITERIA MODUL 5 - LIBRARY MODUL: Mengambil koordinat GPS terkini (latitude, longitude, accuracy)
      const currentLocation = await Location.getCurrentPositionAsync({});
      setLocation(currentLocation);

      const nowLabel = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setCheckedInAt(nowLabel);

      // KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Getaran notifikasi sukses saat koordinat berhasil diambil
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);

      Alert.alert(
        'Check-in Lokasi Berhasil! 📍',
        `Koordinat kehadiranmu untuk "${params.name ?? 'Gathering'}" berhasil direkam pada pukul ${nowLabel}.`
      );
    } catch (error: unknown) {
      const errMsg =
        error instanceof Error
          ? error.message
          : 'Gagal mengambil titik GPS. Pastikan layanan lokasi perangkat aktif.';
      setLocationError(errMsg);
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Gagal Mengambil Lokasi ❌', errMsg);
    } finally {
      setIsFetchingLocation(false);
    }
  };

  /**
   * KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Menyalin detail undangan gathering ke clipboard perangkat
   * menggunakan `expo-clipboard` dipadukan dengan getaran konfirmasi dari `expo-haptics`.
   */
  const handleCopyInvitation = async () => {
    setClipboardError(null);

    try {
      const invitationText = formatGatheringInvitation({
        title: params.name ?? 'Kegiatan GatherIn',
        category: params.category ?? 'Umum',
        time: params.time ?? 'Menyesuaikan',
        locationName: params.location ?? 'Area Kampus UMM',
        hostName: params.host ?? 'Mahasiswa Kampus',
        members: currentMembers,
        maxMembers: maxCapacity,
        gpsLocation: location,
      });

      // KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Salin teks undangan ke clipboard perangkat secara asinkron
      await Clipboard.setStringAsync(invitationText);

      // KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Berikan getaran taktil sukses (expo-haptics)
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);

      setIsCopied(true);
      setLastCopiedText(invitationText);

      Alert.alert(
        'Undangan Disalin! 📋',
        'Detail undangan gathering telah disalin ke clipboard. Tempel di WhatsApp/grup komunitasmu!'
      );
    } catch (error: unknown) {
      const errMsg =
        error instanceof Error
          ? error.message
          : 'Tidak dapat menyalin teks ke clipboard perangkat.';
      setClipboardError(errMsg);
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Gagal Menyalin Undangan ❌', errMsg);
    }
  };

  /**
   * Handler Gabung Kegiatan secara Asynchronous (Modul 3 + Haptics Modul 5)
   * Memenuhi kriteria penilaian Modul 3: "Menggunakan fungsi .then(), .resolve(), dan .reject()"
   */
  const handleToggleJoin = () => {
    if (isJoined) {
      void triggerHapticSelection();
      Alert.alert(
        'Sudah Terdaftar',
        'Kamu sudah terdaftar di kegiatan ini. Sampai jumpa di lokasi kumpul!'
      );
      return;
    }

    // KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Getaran taktil saat menekan tombol RSVP
    void triggerHapticImpact(Haptics.ImpactFeedbackStyle.Medium);
    setIsJoining(true);

    const currentActivity: HobbyData = {
      id: params.id,
      name: params.name ?? 'Kegiatan Kumpul',
      description: params.description ?? '',
      category: (params.category as HobbyCategory) || 'Olahraga',
      location: params.location ?? 'Kampus UMM',
      time: params.time ?? 'Hari ini',
      members: currentMembers,
      maxMembers: maxCapacity,
      host: params.host ?? 'Mahasiswa',
      isJoined: isJoined,
    };

    // Memanggil custom Promise function dengan resolve() dan reject()
    joinActivityWithPromise(currentActivity)
      .then((successMsg: string) => {
        setIsJoined(true);
        setCurrentMembers((prev) => prev + 1);
        void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
        Alert.alert('Berhasil Bergabung! 🎉', successMsg);
      })
      .catch((error: Error) => {
        void triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
        Alert.alert('Peringatan Kuota / Join ⚠️', error.message);
      })
      .finally(() => {
        setIsJoining(false);
      });
  };

  /**
   * Handler Toggle Favorit secara Asynchronous (Modul 3 + Haptics Modul 5)
   */
  const handleToggleFavorite = async () => {
    if (!params.id) return;
    try {
      await triggerHapticSelection();
      const newStatus = await toggleFavorite(params.id);
      setIsFav(newStatus);
      Alert.alert(
        newStatus ? 'Ditambahkan ke Favorit ❤️' : 'Dihapus dari Favorit 🤍',
        newStatus
          ? `Kegiatan "${params.name}" telah disimpan ke favorit.`
          : `Kegiatan "${params.name}" telah dihapus dari favorit.`
      );
    } catch {
      Alert.alert('Kesalahan', 'Gagal memperbarui status favorit.');
    }
  };

  const handleGoBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  if (!params.id) {
    return (
      <View style={styles.notFoundContainer}>
        <Text style={styles.notFoundText}>
          Kegiatan tidak ditemukan atau parameter kosong.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={handleGoBack}
          style={styles.backHomeButton}>
          <Text style={styles.backHomeButtonText}>Kembali ke Beranda</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        {/* Navigasi Bar Atas & Dynamic Route Badge */}
        <View style={styles.navHeader}>
          <Pressable
            accessibilityRole="button"
            onPress={handleGoBack}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.backButtonPressed,
            ]}>
            <Text style={styles.backButtonText}>← Kembali</Text>
          </Pressable>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Pressable
              accessibilityRole="button"
              onPress={handleToggleFavorite}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 12,
                backgroundColor: '#21262D',
                borderWidth: 1,
                borderColor: PALETTE.cardBorder,
              }}>
              <Text style={{ fontSize: 13 }}>{isFav ? '❤️ Favorit' : '🤍 Simpan'}</Text>
            </Pressable>

            <View style={styles.routeBadge}>
              <Text style={styles.routeBadgeText}>ID: #{params.id}</Text>
            </View>
          </View>
        </View>

        {/* Kartu Informasi Lengkap Kegiatan (Modul 2 & 3) */}
        <View style={styles.card}>
          <View style={styles.cardTopRow}>
            <Text style={styles.category}>{params.category ?? 'Umum'}</Text>
            <View style={styles.slotBadge}>
              <Text style={styles.slotBadgeText}>
                {remainingSlots > 0 ? `Sisa ${remainingSlots} Slot` : 'Penuh'}
              </Text>
            </View>
          </View>

          <Text style={styles.hobbyName}>{params.name ?? 'Nama Kegiatan'}</Text>
          <Text style={styles.description}>
            {params.description ?? 'Deskripsi tidak tersedia.'}
          </Text>

          {/* Grid Detail Informasi Kegiatan */}
          <View style={styles.infoGrid}>
            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>🕒 WAKTU PELAKSANAAN</Text>
              <Text style={styles.infoValue}>{params.time ?? 'Menyesuaikan'}</Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>📍 LOKASI KUMPUL</Text>
              <Text style={styles.infoValue}>{params.location ?? 'Area Kampus UMM'}</Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>👤 INITIATOR / HOST</Text>
              <Text style={styles.infoValue}>{params.host ?? 'Mahasiswa Kampus'}</Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoLabel}>👥 KUOTA PESERTA</Text>
              <Text style={styles.infoValue}>
                {currentMembers} dari {maxCapacity} orang bergabung
              </Text>
            </View>
          </View>

          {/* Status Keikutsertaan Real-time */}
          <View style={styles.statusCard}>
            <Text style={styles.statusLabel}>Status Keikutsertaan Kamu:</Text>
            <Text style={styles.statusHighlight}>
              {isJoined ? '✓ Tergabung (Joined)' : 'Belum Bergabung'}
            </Text>
          </View>

          {/* Tombol Interaktif Gabung Kegiatan (Promise Handling + Haptics) */}
          <Pressable
            accessibilityRole="button"
            onPress={handleToggleJoin}
            disabled={isJoined || remainingSlots <= 0 || isJoining}
            style={({ pressed }) => [
              styles.joinButton,
              isJoined && styles.joinButtonDisabled,
              remainingSlots <= 0 && !isJoined && styles.joinButtonFull,
              pressed && styles.joinButtonPressed,
            ]}>
            {isJoining ? (
              <ActivityIndicator color="#0D1117" size="small" />
            ) : (
              <Text
                style={[
                  styles.joinButtonText,
                  isJoined && styles.joinButtonTextDisabled,
                ]}>
                {isJoined
                  ? '✓ Sudah Tergabung (Joined)'
                  : remainingSlots <= 0
                  ? 'Slot Kuota Penuh'
                  : 'Gabung Kegiatan Sekarang (Promise) ↗'}
              </Text>
            )}
          </Pressable>
        </View>

        {/* ================================================================= */}
        {/* KARTU DEVICE ACCESS MODUL 5: GPS CHECK-IN + HAPTICS + CLIPBOARD   */}
        {/* ================================================================= */}
        <View style={styles.deviceAccessCard}>
          <View style={styles.deviceAccessHeader}>
            <Text style={styles.deviceAccessTitle}>Check-in & Bagikan Acara</Text>
            <View style={styles.deviceAccessBadge}>
              <Text style={styles.deviceAccessBadgeText}>MODUL 5 • NATIVE</Text>
            </View>
          </View>

          <Text style={styles.deviceAccessSubtitle}>
            Verifikasi kehadiranmu menggunakan GPS perangkat (`expo-location`) lalu bagikan
            undangan beserta titik lokasi via clipboard (`expo-clipboard` + `expo-haptics`).
          </Text>

          <View style={styles.deviceButtonGroup}>
            {/* KRITERIA MODUL 5 - LIBRARY MODUL: Tombol Check-in GPS (expo-location) */}
            <Pressable
              accessibilityRole="button"
              onPress={handleCheckInLocation}
              disabled={isFetchingLocation}
              style={({ pressed }) => [
                styles.locationButton,
                pressed && styles.locationButtonPressed,
              ]}>
              {isFetchingLocation ? (
                <>
                  <ActivityIndicator color={PALETTE.accentCyan} size="small" />
                  <Text style={styles.locationButtonText}>Mengambil Koordinat GPS...</Text>
                </>
              ) : (
                <Text style={styles.locationButtonText}>
                  {location ? '🔄 Perbarui Check-in GPS' : '📍 Check-in Lokasi Gathering (GPS)'}
                </Text>
              )}
            </Pressable>

            {/* KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Tombol Salin Undangan (expo-clipboard + expo-haptics) */}
            <Pressable
              accessibilityRole="button"
              onPress={handleCopyInvitation}
              style={({ pressed }) => [
                styles.clipboardButton,
                isCopied && styles.clipboardButtonSuccess,
                pressed && styles.locationButtonPressed,
              ]}>
              <Text
                style={[
                  styles.clipboardButtonText,
                  isCopied && styles.clipboardButtonTextSuccess,
                ]}>
                {isCopied
                  ? '✓ Undangan Tersalin ke Clipboard (Salin Ulang)'
                  : '📋 Salin Detail Undangan Gathering'}
              </Text>
            </Pressable>
          </View>

          {/* Conditional Rendering: Pesan Error Permission / GPS */}
          {locationError && (
            <View style={styles.locationErrorBox}>
              <Text style={styles.locationErrorText}>⚠️ {locationError}</Text>
            </View>
          )}

          {/* Conditional Rendering: Pesan Error Clipboard */}
          {clipboardError && (
            <View style={styles.locationErrorBox}>
              <Text style={styles.locationErrorText}>⚠️ {clipboardError}</Text>
            </View>
          )}

          {/* KRITERIA MODUL 5 - LIBRARY MODUL: Conditional Rendering aman dari nilai awal null */}
          {location && (
            <View style={styles.locationResultBox}>
              <View style={styles.locationResultHeader}>
                <Text style={styles.locationResultBadge}>✓ CHECK-IN GPS TERVERIFIKASI</Text>
                {checkedInAt && (
                  <Text style={styles.locationTimestamp}>Pukul {checkedInAt}</Text>
                )}
              </View>

              <View style={styles.locationGrid}>
                <View style={styles.locationCoordRow}>
                  <Text style={styles.locationCoordLabel}>Latitude</Text>
                  <Text style={styles.locationCoordValue}>
                    {location.coords.latitude.toFixed(6)}
                  </Text>
                </View>

                <View style={styles.locationCoordRow}>
                  <Text style={styles.locationCoordLabel}>Longitude</Text>
                  <Text style={styles.locationCoordValue}>
                    {location.coords.longitude.toFixed(6)}
                  </Text>
                </View>

                <View style={[styles.locationCoordRow, { borderBottomWidth: 0 }]}>
                  <Text style={styles.locationCoordLabel}>Akurasi (Accuracy)</Text>
                  <Text style={styles.locationCoordValue}>
                    {location.coords.accuracy !== null &&
                    location.coords.accuracy !== undefined
                      ? `${location.coords.accuracy.toFixed(1)} meter`
                      : 'Tidak diketahui'}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* KRITERIA MODUL 5 - LIBRARY TAMBAHAN: Conditional Rendering preview hasil salinan clipboard */}
          {lastCopiedText && (
            <View style={styles.clipboardPreviewBox}>
              <Text style={styles.clipboardPreviewLabel}>
                📋 TERAKHIR DISALIN KE CLIPBOARD (HAPTICS AKTIF)
              </Text>
              <Text style={styles.clipboardPreviewText}>{lastCopiedText}</Text>
            </View>
          )}
        </View>

        <Text style={styles.footerText}>GATHERIN • MODUL 1–5 PRAKTIKUM ✦</Text>
      </ScrollView>
    </View>
  );
}
