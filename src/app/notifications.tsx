import { isRunningInExpoGo } from 'expo';
import * as Clipboard from 'expo-clipboard';
import * as Device from 'expo-device';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';

import {
  cancelSpecificReminder,
  clearAllReminders,
  getLastNotificationEvent,
  registerForPushNotificationsAsync,
  scheduleDailyGatheringReminder,
  scheduleDelayedGatheringReminder,
  scheduleInstantGatheringNotification,
  subscribeLastNotificationEvent,
  type NotificationMonitorRecord,
} from '@/services/notificationService';
import { PALETTE, notificationStyles as styles } from '@/styles';
import { triggerHapticImpact, triggerHapticNotification } from '@/utils/deviceAccess';

const SAMPLE_REMOTE_PAYLOAD_NOTIF = JSON.stringify(
  {
    screen: '/notifications',
    source: 'expo-push-tool',
    announcement: 'Gathering Baru!',
  },
  null,
  2
);

const SAMPLE_REMOTE_PAYLOAD_DETAIL = JSON.stringify(
  {
    screen: '/detail/1',
    eventId: '1',
    title: 'Futsal Santai UMM',
    source: 'expo-push-tool',
  },
  null,
  2
);

/**
 * Halaman Pusat Notifikasi (Modul 6): src/app/notifications.tsx
 *
 * Mencakup seluruh kontrol demo Modul 6:
 * - Seksi 1: Pendaftaran & Uji Remote Push (ExponentPushToken, status perangkat & izin, salin token & JSON payload)
 * - Seksi 2: Kontrol Notifikasi Lokal & Terjadwal (Instan, 5 Detik, Harian DAILY, Batalkan Spesifik, Bersihkan Semua)
 * - Seksi 3: Monitor Payload Notifikasi Terakhir (Foreground / Background Tap / Cold-Start)
 */
export default function NotificationsScreen() {
  // KRITERIA MODUL 6 - TOKEN PUSH: State pendaftaran token & status perangkat
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<string>('belum dicek');
  const [isRegisteringToken, setIsRegisteringToken] = useState<boolean>(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [isPhysicalDevice, setIsPhysicalDevice] = useState<boolean>(Device.isDevice);

  // KRITERIA MODUL 6 - LOKAL & TERJADWAL: State kontrol notifikasi lokal & ID terakhir
  const [lastNotificationId, setLastNotificationId] = useState<string | null>(null);
  const [lastScheduleLabel, setLastScheduleLabel] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [localStatusMsg, setLocalStatusMsg] = useState<string | null>(null);
  const [isProcessingLocal, setIsProcessingLocal] = useState<boolean>(false);

  // KRITERIA MODUL 6 - LIFECYCLE & ROUTING: State monitor payload notifikasi terakhir
  const [lastMonitorRecord, setLastMonitorRecord] = useState<NotificationMonitorRecord | null>(
    () => getLastNotificationEvent()
  );

  // Subscribe ke event notifikasi yang masuk dari root layout listener
  useEffect(() => {
    const unsubscribe = subscribeLastNotificationEvent((record) => {
      setLastMonitorRecord(record);
    });
    return unsubscribe;
  }, []);

  /**
   * KRITERIA MODUL 6 - TOKEN PUSH: Orkestrasi pendaftaran 4 tahap
   */
  const handleRegisterPushToken = async () => {
    await triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsRegisteringToken(true);
    setTokenError(null);

    try {
      const result = await registerForPushNotificationsAsync();
      setIsPhysicalDevice(result.isPhysicalDevice);
      setPermissionStatus(result.permissionStatus);

      if (result.token) {
        setExpoPushToken(result.token);
        await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
        Alert.alert(
          'Token Push Berhasil Diperoleh! 🔑',
          'Salin token dan uji pengiriman remote push di https://expo.dev/notifications.'
        );
      } else {
        setExpoPushToken(null);
        setTokenError(result.error ?? 'Token push belum dapat diperoleh.');
        await triggerHapticNotification(Haptics.NotificationFeedbackType.Warning);
      }
    } catch (error: unknown) {
      const msg =
        error instanceof Error ? error.message : 'Terjadi kesalahan saat mendaftarkan token push.';
      setTokenError(msg);
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsRegisteringToken(false);
    }
  };

  /**
   * Menyalin ExponentPushToken ke clipboard perangkat (expo-clipboard + expo-haptics)
   */
  const handleCopyToken = async () => {
    if (!expoPushToken) return;
    try {
      await Clipboard.setStringAsync(expoPushToken);
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Token Disalin! 📋',
        'Tempelkan token ini di https://expo.dev/notifications untuk menguji Remote Push.'
      );
    } catch {
      Alert.alert('Gagal Menyalin', 'Tidak dapat menyalin token ke clipboard.');
    }
  };

  /**
   * Menyalin contoh payload JSON untuk mempercepat demo pengujian di Expo Push Tool
   */
  const handleCopySamplePayload = async (jsonText: string, label: string) => {
    try {
      await Clipboard.setStringAsync(jsonText);
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'JSON Payload Disalin! 📋',
        `Contoh payload "${label}" siap ditempel pada kolom Data (JSON) di https://expo.dev/notifications.`
      );
    } catch {
      Alert.alert('Gagal Menyalin', 'Tidak dapat menyalin JSON payload ke clipboard.');
    }
  };

  /**
   * KRITERIA MODUL 6 - LOKAL & TERJADWAL: Pemicu Notifikasi Instan (trigger: null)
   */
  const handleInstantNotification = async () => {
    await triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsProcessingLocal(true);
    setLocalError(null);
    setLocalStatusMsg(null);
    try {
      const id = await scheduleInstantGatheringNotification({
        title: 'GatherIn • Info Komunitas ⚡',
        body: 'Ada ajakan kumpul baru di area Kampus UMM! Ketuk untuk membuka Pusat Notifikasi.',
        data: {
          screen: '/notifications',
          source: 'local-instant',
          announcement: 'Notifikasi Instan Modul 6',
        },
      });
      setLastNotificationId(id);
      setLastScheduleLabel('Notifikasi Instan (Channel MAX / Trigger Null)');
      setLocalStatusMsg('✓ Notifikasi instan berhasil dikirim ke sistem OS!');
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal mengirim notifikasi instan.';
      setLocalError(msg);
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Notifikasi Gagal ⚠️', msg);
    } finally {
      setIsProcessingLocal(false);
    }
  };

  /**
   * KRITERIA MODUL 6 - LOKAL & TERJADWAL: Jadwalkan Pengingat 5 Detik (TIME_INTERVAL)
   */
  const handleDelayedNotification = async () => {
    await triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsProcessingLocal(true);
    setLocalError(null);
    setLocalStatusMsg(null);
    try {
      const id = await scheduleDelayedGatheringReminder(
        {
          title: 'Pengingat Gathering (5 Detik) ⏰',
          body: 'Acara komunitasmu segera dimulai! Ketuk notifikasi ini untuk membuka Detail Kegiatan.',
          data: {
            screen: '/detail/1',
            eventId: '1',
            source: 'local-delayed-5s',
          },
        },
        5
      );
      setLastNotificationId(id);
      setLastScheduleLabel('Pengingat Tertunda 5 Detik (TIME_INTERVAL)');
      setLocalStatusMsg('✓ Pengingat 5 detik aktif! Tunggu 5 detik atau batalkan sebelum berbunyi.');
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Pengingat 5 Detik Dijadwalkan! ⏱️',
        `Notification ID:\n${id}\n\nTunggu 5 detik atau tekan "Batalkan Pengingat Terakhir" sebelum waktu habis.`
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menjadwalkan pengingat 5 detik.';
      setLocalError(msg);
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Gagal Menjadwalkan ⚠️', msg);
    } finally {
      setIsProcessingLocal(false);
    }
  };

  /**
   * KRITERIA MODUL 6 - LOKAL & TERJADWAL: Jadwalkan Pengingat Harian (DAILY)
   */
  const handleDailyNotification = async () => {
    await triggerHapticImpact(Haptics.ImpactFeedbackStyle.Light);
    setIsProcessingLocal(true);
    setLocalError(null);
    setLocalStatusMsg(null);
    try {
      const id = await scheduleDailyGatheringReminder(8, 0);
      setLastNotificationId(id);
      setLastScheduleLabel('Pengingat Harian 08:00 WIB (DAILY Trigger)');
      setLocalStatusMsg('✓ Pengingat harian 08:00 WIB berhasil dijadwalkan.');
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Pengingat Harian Aktif! 📅',
        `Alarm harian komunitas GatherIn dijadwalkan setiap pukul 08:00 WIB.\n\nID: ${id}`
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal menjadwalkan pengingat harian.';
      setLocalError(msg);
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
      Alert.alert('Gagal Menjadwalkan ⚠️', msg);
    } finally {
      setIsProcessingLocal(false);
    }
  };

  /**
   * KRITERIA MODUL 6 - LOKAL & TERJADWAL: Batalkan Pengingat Spesifik Berdasarkan ID
   */
  const handleCancelLastReminder = async () => {
    if (!lastNotificationId) return;
    await triggerHapticImpact(Haptics.ImpactFeedbackStyle.Medium);
    setLocalError(null);
    try {
      const canceledId = lastNotificationId;
      await cancelSpecificReminder(canceledId);
      setLastNotificationId(null);
      setLastScheduleLabel(null);
      setLocalStatusMsg(`✓ Pengingat ID ${canceledId} berhasil dibatalkan secara spesifik.`);
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Pengingat Dibatalkan 🔕',
        `Hanya notifikasi dengan ID:\n${canceledId}\nyang berhasil dibatalkan tanpa menghapus antrean lain.`
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal membatalkan pengingat.';
      setLocalError(msg);
      Alert.alert('Gagal Membatalkan ❌', msg);
    }
  };

  /**
   * KRITERIA MODUL 6 - LOKAL & TERJADWAL: Bersihkan Semua Jadwal & Tray Notifikasi
   */
  const handleClearAllReminders = async () => {
    await triggerHapticImpact(Haptics.ImpactFeedbackStyle.Medium);
    setLocalError(null);
    try {
      await clearAllReminders();
      setLastNotificationId(null);
      setLastScheduleLabel(null);
      setLocalStatusMsg('✓ Seluruh jadwal notifikasi dan tray telah dibersihkan.');
      await triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
      Alert.alert(
        'Semua Jadwal & Tray Dibersihkan 🧹',
        'Seluruh notifikasi terjadwal telah dibatalkan dan baki notifikasi dikosongkan.'
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Gagal membersihkan notifikasi.';
      setLocalError(msg);
      Alert.alert('Gagal Membersihkan ❌', msg);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header Bar */}
        <View style={styles.headerRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={styles.backBtn}>
            <Text style={styles.backBtnText}>← Beranda</Text>
          </Pressable>
          <View style={styles.moduleBadge}>
            <Text style={styles.moduleBadgeText}>MODUL 6 • PUSH NOTIFICATION</Text>
          </View>
        </View>

        <Text style={styles.pageTitle}>Pusat Notifikasi GatherIn</Text>
        <Text style={styles.pageSubtitle}>
          Kelola pendaftaran Expo Push Token, uji notifikasi lokal & terjadwal, serta pantau
          payload deep-linking secara real-time.
        </Text>

        {/* ================================================================ */}
        {/* SEKSI 1: PENDAFTARAN & UJI REMOTE PUSH (BOBOT 5% + 10%)          */}
        {/* ================================================================ */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>1. Token Push & Uji Remote</Text>
            <Text style={styles.sectionTag}>4 TAHAP NATIVE</Text>
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaPill}>
              <Text style={styles.metaLabel}>PERANGKAT & RUNTIME</Text>
              <Text
                style={[
                  styles.metaValue,
                  { color: isPhysicalDevice ? PALETTE.accentLime : '#F59E0B' },
                ]}>
                {isPhysicalDevice ? '● Physical' : '● Emulator/Web'} • {Platform.OS.toUpperCase()} (
                {isRunningInExpoGo() ? 'Expo Go' : 'Build'})
              </Text>
            </View>
            <View style={styles.metaPill}>
              <Text style={styles.metaLabel}>STATUS IZIN OS</Text>
              <Text
                style={[
                  styles.metaValue,
                  {
                    color:
                      permissionStatus === 'granted'
                        ? PALETTE.accentLime
                        : PALETTE.accentCyan,
                  },
                ]}>
                {permissionStatus.toUpperCase()}
              </Text>
            </View>
          </View>

          {/* KRITERIA MODUL 6 - TOKEN PUSH: Tombol registrasi 4 tahap */}
          <Pressable
            accessibilityRole="button"
            onPress={handleRegisterPushToken}
            disabled={isRegisteringToken}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.pressedBtn,
              isRegisteringToken && styles.disabledBtn,
            ]}>
            {isRegisteringToken ? (
              <>
                <ActivityIndicator color="#0D1117" size="small" />
                <Text style={styles.primaryBtnText}>Mendaftarkan Perangkat...</Text>
              </>
            ) : (
              <Text style={styles.primaryBtnText}>🔑 Daftarkan & Ambil Expo Push Token</Text>
            )}
          </Pressable>

          {/* Kotak Token jika berhasil */}
          {expoPushToken && (
            <View style={styles.tokenBox}>
              <Text style={styles.tokenLabel}>EXPONENT PUSH TOKEN AKTIF</Text>
              <Text selectable style={styles.tokenValue}>
                {expoPushToken}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={handleCopyToken}
                style={({ pressed }) => [styles.cyanBtn, pressed && styles.pressedBtn]}>
                <Text style={styles.cyanBtnText}>📋 Salin Token ke Clipboard</Text>
              </Pressable>
            </View>
          )}

          {/* Kotak Error / Info Graceful Handling tanpa crash */}
          {tokenError && (
            <View style={styles.errorBox}>
              <Text style={styles.errorTitle}>⚠️ Info Pendaftaran Push Token</Text>
              <Text style={styles.errorText}>{tokenError}</Text>
            </View>
          )}

          {/* Tombol Salin Contoh JSON Payload untuk Expo Push Tool */}
          <Text style={styles.helperHeading}>
            UJI REMOTE PUSH VIA HTTPS://EXPO.DEV/NOTIFICATIONS
          </Text>
          <View style={styles.inlineBtnRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                handleCopySamplePayload(SAMPLE_REMOTE_PAYLOAD_NOTIF, 'Pusat Notifikasi')
              }
              style={({ pressed }) => [
                styles.secondaryBtn,
                { flex: 1 },
                pressed && styles.pressedBtn,
              ]}>
              <Text style={styles.secondaryBtnText}>📋 Salin JSON Payload</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() =>
                handleCopySamplePayload(SAMPLE_REMOTE_PAYLOAD_DETAIL, 'Detail Kegiatan #1')
              }
              style={({ pressed }) => [
                styles.secondaryBtn,
                { flex: 1 },
                pressed && styles.pressedBtn,
              ]}>
              <Text style={styles.secondaryBtnText}>📋 JSON Detail #1</Text>
            </Pressable>
          </View>
        </View>

        {/* ================================================================ */}
        {/* SEKSI 2: KONTROL NOTIFIKASI LOKAL & TERJADWAL (BOBOT 5%)         */}
        {/* ================================================================ */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>2. Notifikasi Lokal & Terjadwal</Text>
            <Text style={styles.sectionTag}>OFFLINE READY</Text>
          </View>

          <View style={styles.buttonStack}>
            {/* KRITERIA MODUL 6 - LOKAL & TERJADWAL: Instan */}
            <Pressable
              accessibilityRole="button"
              onPress={handleInstantNotification}
              disabled={isProcessingLocal}
              style={({ pressed }) => [styles.cyanBtn, pressed && styles.pressedBtn]}>
              <Text style={styles.cyanBtnText}>⚡ Notifikasi Instan (Trigger Null)</Text>
            </Pressable>

            {/* KRITERIA MODUL 6 - LOKAL & TERJADWAL: 5 Detik */}
            <Pressable
              accessibilityRole="button"
              onPress={handleDelayedNotification}
              disabled={isProcessingLocal}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressedBtn]}>
              <Text style={styles.secondaryBtnText}>
                ⏱️ Jadwalkan Pengingat 5 Detik (TIME_INTERVAL)
              </Text>
            </Pressable>

            {/* KRITERIA MODUL 6 - LOKAL & TERJADWAL: Harian DAILY */}
            <Pressable
              accessibilityRole="button"
              onPress={handleDailyNotification}
              disabled={isProcessingLocal}
              style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressedBtn]}>
              <Text style={styles.secondaryBtnText}>
                📅 Jadwalkan Pengingat Harian (08:00 WIB • DAILY)
              </Text>
            </Pressable>

            {/* Info Status Lokal (Inline agar selalu terlihat termasuk di web/Android) */}
            {localStatusMsg && (
              <View style={styles.tokenBox}>
                <Text style={styles.tokenLabel}>STATUS NOTIFIKASI LOKAL</Text>
                <Text style={styles.tokenValue}>{localStatusMsg}</Text>
              </View>
            )}

            {localError && (
              <View style={styles.errorBox}>
                <Text style={styles.errorTitle}>⚠️ Gagal Memicu Notifikasi Lokal</Text>
                <Text style={styles.errorText}>{localError}</Text>
              </View>
            )}

            {/* Info ID Notifikasi Terakhir */}
            {lastNotificationId && (
              <View style={styles.idInfoBox}>
                <Text style={styles.idInfoLabel}>LAST SCHEDULED NOTIFICATION ID</Text>
                <Text selectable style={styles.idInfoValue}>
                  {lastNotificationId}
                </Text>
                {lastScheduleLabel && (
                  <Text style={styles.idInfoSubtext}>{lastScheduleLabel}</Text>
                )}
              </View>
            )}

            {/* KRITERIA MODUL 6 - LOKAL & TERJADWAL: Pembatalan Spesifik */}
            <Pressable
              accessibilityRole="button"
              onPress={handleCancelLastReminder}
              disabled={!lastNotificationId}
              style={({ pressed }) => [
                styles.warningBtn,
                !lastNotificationId && styles.disabledBtn,
                pressed && styles.pressedBtn,
              ]}>
              <Text style={styles.warningBtnText}>
                🔕 Batalkan Pengingat Terakhir (cancelSpecificReminder)
              </Text>
            </Pressable>

            {/* KRITERIA MODUL 6 - LOKAL & TERJADWAL: Bersihkan Semua */}
            <Pressable
              accessibilityRole="button"
              onPress={handleClearAllReminders}
              style={({ pressed }) => [styles.dangerBtn, pressed && styles.pressedBtn]}>
              <Text style={styles.dangerBtnText}>🧹 Bersihkan Semua Jadwal & Tray</Text>
            </Pressable>
          </View>
        </View>

        {/* ================================================================ */}
        {/* SEKSI 3: MONITOR PAYLOAD NOTIFIKASI TERAKHIR (LIFECYCLE DEMO)    */}
        {/* ================================================================ */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>3. Monitor Payload Terakhir</Text>
            <Text style={styles.sectionTag}>LIVE LISTENER</Text>
          </View>

          {lastMonitorRecord ? (
            <View style={styles.monitorBox}>
              <View style={styles.monitorTopRow}>
                <Text style={styles.monitorSourceBadge}>
                  ● {lastMonitorRecord.source.toUpperCase()}
                </Text>
                <Text style={styles.monitorTime}>Pukul {lastMonitorRecord.receivedAt}</Text>
              </View>
              <Text style={styles.monitorTitle}>
                {lastMonitorRecord.title ?? '(Tanpa Judul)'}
              </Text>
              {lastMonitorRecord.body ? (
                <Text style={styles.monitorBody}>{lastMonitorRecord.body}</Text>
              ) : null}
              <Text style={styles.monitorJsonLabel}>DATA PAYLOAD (JSON):</Text>
              <Text selectable style={styles.monitorJsonText}>
                {JSON.stringify(lastMonitorRecord.data, null, 2)}
              </Text>
            </View>
          ) : (
            <View style={styles.emptyMonitorBox}>
              <Text style={styles.emptyMonitorText}>
                Belum ada notifikasi yang diterima pada sesi ini.{'\n'}
                Tekan &quot;Notifikasi Instan&quot; atau kirim remote push untuk melihat payload
                masuk secara real-time di sini.
              </Text>
            </View>
          )}
        </View>

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>4. Hello World</Text>
            <Text style={styles.sectionTag}>REAL</Text>
          </View>
          {lastMonitorRecord ? (
            <View style={styles.monitorBox}>
              <View style={styles.monitorTopRow}>
                <Text style={styles.monitorSourceBadge}>
                  ● {lastMonitorRecord.source.toUpperCase()}
                </Text>
                <Text style={styles.monitorTime}>Pukul {lastMonitorRecord.receivedAt}</Text>
              </View>
              <Text style={styles.monitorTitle}>
                {lastMonitorRecord.title ?? '(Tanpa Judul)'}
              </Text>
              {lastMonitorRecord.body ? (
                <Text style={styles.monitorBody}>{lastMonitorRecord.body}</Text>
              ) : null}
              <Text style={styles.monitorJsonLabel}>DATA PAYLOAD (JSON):</Text>
              <Text selectable style={styles.monitorJsonText}>
                {JSON.stringify(lastMonitorRecord.data, null, 2)}
              </Text>
            </View>
          ) : (
            <View style={styles.emptyMonitorBox}>
              <Text style={styles.emptyMonitorText}>
                Belum ada notifikasi yang diterima pada sesi ini.{'\n'}
                Tekan &quot;Notifikasi Instan&quot; atau kirim remote push untuk melihat payload
                masuk secara real-time di sini.
              </Text>
            </View>
          )}
        </View>

        <Text style={styles.footerText}>GATHERIN • MODUL 6 PUSH NOTIFICATION ✦</Text>
      </ScrollView>
    </View>

  );
}
