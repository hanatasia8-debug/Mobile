import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';
import { PALETTE } from '@/styles';
import { triggerHapticNotification, triggerHapticSelection } from '@/utils/deviceAccess';

/**
 * KRITERIA MODUL 4: Supabase Auth Flow + Mobile UX
 * Halaman Otentikasi Terpadu (Sign In & Sign Up) — Kondisi Sebelum Login (Guest Mode)
 * - Menerapkan sanitasi input (.trim())
 * - Menggunakan keyboardType, autoCapitalize, autoCorrect yang tepat
 * - Loading state, anti multiple-submission, dan penanganan error tanpa crash
 */
export default function LoginScreen() {
  const [isRegistering, setIsRegistering] = useState<boolean>(false);
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [fullName, setFullName] = useState<string>('');
  const [callsign, setCallsign] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleAuth = async () => {
    const cleanEmail = email.trim();
    const cleanFullName = fullName.trim();
    const cleanCallsign = callsign.trim();

    setErrorMessage(null);

    if (!cleanEmail || !password) {
      setErrorMessage('Harap isi email dan password.');
      return;
    }

    if (password.length < 6) {
      setErrorMessage('Password minimal terdiri dari 6 karakter.');
      return;
    }

    setIsLoading(true);

    try {
      if (isRegistering) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: password,
          options: {
            data: {
              full_name: cleanFullName || 'Mahasiswa UMM',
              callsign: cleanCallsign || cleanFullName || 'Gatherer',
            },
          },
        });

        if (error) {
          void triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
          setErrorMessage(error.message);
          return;
        }

        void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);

        if (data.session) {
          Alert.alert('Pendaftaran Berhasil! 🎉', 'Selamat datang di GatherIn!');
        } else {
          Alert.alert(
            'Pendaftaran Berhasil!',
            'Akun berhasil dibuat. Anda dapat langsung masuk sekarang.'
          );
          setIsRegistering(false);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: password,
        });

        if (error) {
          void triggerHapticNotification(Haptics.NotificationFeedbackType.Error);
          if (error.message.includes('Invalid login credentials')) {
            setErrorMessage('Email atau kata sandi tidak valid. Silakan periksa kembali.');
          } else {
            setErrorMessage(error.message);
          }
          return;
        }

        void triggerHapticNotification(Haptics.NotificationFeedbackType.Success);
        console.log('[Auth] Berhasil masuk dengan akun:', cleanEmail);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Terjadi kesalahan sistem.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          {/* Header Branding */}
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>G</Text>
            </View>
            <View style={{ marginLeft: 12 }}>
              <Text style={styles.brandTitle}>GatherIn</Text>
              <Text style={styles.brandCaption}>CAMPUS COMMUNITY HUB</Text>
            </View>
            <View style={styles.guestBadge}>
              <Text style={styles.guestBadgeText}>🔒 GUEST MODE</Text>
            </View>
          </View>

          <Text style={styles.heroTag}>● AUTENTIKASI TERLINDUNGI ROUTE GUARD & RLS</Text>
          <Text style={styles.title}>
            {isRegistering ? 'Gabung Komunitas GatherIn' : 'Masuk ke Markas GatherIn'}
          </Text>
          <Text style={styles.subtitle}>
            {isRegistering
              ? 'Buat akun untuk mulai membuat ajakan kumpul spontan dan terhubung dengan teman kampusmu.'
              : 'Sesi dilindungi enkripsi SecureStore. Masuk untuk membuka ajakan kumpul, Cloud RLS, Check-in GPS, dan Push Notification.'}
          </Text>

          {/* Ringkasan Fitur Sebelum Login */}
          <View style={styles.featureStrip}>
            <View style={styles.featureChip}>
              <Text style={styles.featureChipText}>☁️ Supabase RLS</Text>
            </View>
            <View style={styles.featureChip}>
              <Text style={styles.featureChipText}>📍 GPS Check-in</Text>
            </View>
            <View style={styles.featureChip}>
              <Text style={styles.featureChipText}>🔔 Push FCM v1</Text>
            </View>
          </View>

          {/* Kotak Pesan Error */}
          {errorMessage && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️ {errorMessage}</Text>
            </View>
          )}

          {/* Form Card */}
          <View style={styles.card}>
            {/* Tab Switcher Masuk / Daftar */}
            <View style={styles.modeSwitchRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void triggerHapticSelection();
                  setIsRegistering(false);
                  setErrorMessage(null);
                }}
                style={[styles.modeTab, !isRegistering && styles.modeTabActive]}>
                <Text style={[styles.modeTabText, !isRegistering && styles.modeTabTextActive]}>
                  Masuk (Sign In)
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void triggerHapticSelection();
                  setIsRegistering(true);
                  setErrorMessage(null);
                }}
                style={[styles.modeTab, isRegistering && styles.modeTabActive]}>
                <Text style={[styles.modeTabText, isRegistering && styles.modeTabTextActive]}>
                  Daftar (Sign Up)
                </Text>
              </Pressable>
            </View>

            {isRegistering && (
              <>
                <Text style={styles.inputLabel}>NAMA LENGKAP</Text>
                <TextInput
                  style={styles.input}
                  placeholder="cth: Arya Pratama"
                  placeholderTextColor="#6E7681"
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                  autoCorrect={false}
                />

                <Text style={styles.inputLabel}>NAMA PANGGILAN / CALLSIGN</Text>
                <TextInput
                  style={styles.input}
                  placeholder="cth: AryaPro"
                  placeholderTextColor="#6E7681"
                  value={callsign}
                  onChangeText={setCallsign}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </>
            )}

            <Text style={styles.inputLabel}>ALAMAT EMAIL</Text>
            <TextInput
              style={styles.input}
              placeholder="mahasiswa@webmail.umm.ac.id"
              placeholderTextColor="#6E7681"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.inputLabel}>KATA SANDI (MIN. 6 KARAKTER)</Text>
            <TextInput
              style={styles.input}
              placeholder="••••••••"
              placeholderTextColor="#6E7681"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />

            {/* Tombol Submit Utama */}
            <Pressable
              accessibilityRole="button"
              onPress={handleAuth}
              disabled={isLoading}
              style={({ pressed }) => [
                styles.primaryButton,
                isLoading && styles.buttonDisabled,
                pressed && styles.buttonPressed,
              ]}>
              {isLoading ? (
                <ActivityIndicator color="#0D1117" size="small" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {isRegistering ? 'Daftar Akun GatherIn 🚀' : 'Masuk ke Markas GatherIn ➔'}
                </Text>
              )}
            </Pressable>
          </View>

          <Text style={styles.footerInfo}>
            GatherIn • UAP Pemrograman Mobile • Laboratorium Informatika UMM
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: PALETTE.background,
  },
  container: {
    flex: 1,
    backgroundColor: PALETTE.background,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 36,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  brandMark: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: PALETTE.accentLime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkText: {
    color: '#0D1117',
    fontSize: 22,
    fontWeight: '900',
  },
  brandTitle: {
    color: PALETTE.textPrimary,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brandCaption: {
    color: PALETTE.textMuted,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  guestBadge: {
    marginLeft: 'auto',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
  },
  guestBadgeText: {
    color: PALETTE.accentCyan,
    fontSize: 10,
    fontWeight: '800',
  },
  heroTag: {
    fontSize: 10,
    color: PALETTE.accentCyan,
    fontWeight: '800',
    letterSpacing: 1.1,
    marginBottom: 8,
  },
  title: {
    color: PALETTE.textPrimary,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 6,
    color: PALETTE.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  featureStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  featureChip: {
    backgroundColor: '#161B22',
    borderWidth: 1,
    borderColor: '#30363D',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  featureChipText: {
    color: PALETTE.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  errorBox: {
    backgroundColor: '#381A1D',
    borderWidth: 1,
    borderColor: '#7A272B',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    color: '#FF7B72',
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  card: {
    backgroundColor: PALETTE.cardBg,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
  },
  modeSwitchRow: {
    flexDirection: 'row',
    backgroundColor: '#0D1117',
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  modeTabActive: {
    backgroundColor: '#21262D',
  },
  modeTabText: {
    color: PALETTE.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  modeTabTextActive: {
    color: PALETTE.accentLime,
  },
  inputLabel: {
    color: PALETTE.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    backgroundColor: '#0D1117',
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: PALETTE.textPrimary,
    fontSize: 14,
  },
  primaryButton: {
    backgroundColor: PALETTE.accentLime,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 22,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  primaryButtonText: {
    color: '#0D1117',
    fontSize: 14,
    fontWeight: '800',
  },
  footerInfo: {
    marginTop: 28,
    color: PALETTE.textMuted,
    fontSize: 11,
    textAlign: 'center',
  },
});
