import * as Notifications from 'expo-notifications';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { AuthProvider, useAuth } from '@/context/AuthContext';
import {
  recordLastNotificationEvent,
  resolveNotificationDestination,
} from '@/services/notificationService';
import { PALETTE } from '@/styles';

/**
 * KRITERIA MODUL 4: Route Protection Guards (useSegments)
 * + KRITERIA MODUL 6 - LIFECYCLE & ROUTING: Notification Lifecycle Listeners & Deep Linking
 *
 * Koordinasi ketat antara AuthContext (Modul 4) dan Expo Notifications (Modul 6):
 * - Menampilkan loading spinner saat sesi didekripsi dari SecureStore (mencegah flicker)
 * - Mengarahkan tamu yang belum login ke /(auth)/login
 * - Menangani 3 siklus hidup notifikasi: Foreground, Background Tap, dan Cold-Start
 * - Menahan deep-link notifikasi dalam antrean sementara (pendingNotificationData) bila
 *   AuthContext masih loading atau user belum login, lalu mengeksekusinya setelah terautentikasi.
 */
function RouteGuard() {
  const { session, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  // KRITERIA MODUL 6 - LIFECYCLE & ROUTING: Referensi subscription listener & anti-duplikasi cold-start
  const notificationListener = useRef<Notifications.EventSubscription | null>(null);
  const responseListener = useRef<Notifications.EventSubscription | null>(null);
  const handledResponseIdsRef = useRef<Set<string>>(new Set());
  const pendingNotificationDataRef = useRef<Record<string, unknown> | null>(null);
  const sessionRef = useRef(session);
  const isLoadingRef = useRef(isLoading);

  useEffect(() => {
    sessionRef.current = session;
    isLoadingRef.current = isLoading;
  }, [session, isLoading]);

  /**
   * KRITERIA MODUL 6 - LIFECYCLE & ROUTING: Dispatcher perutean muatan notifikasi (In-App Routing)
   * Membaca `data?.screen`, memetakan ke rute Expo Router GatherIn yang valid (fallback ke `'/'`).
   */
  const routeToNotificationScreen = useCallback(
    (data: Record<string, unknown> | undefined) => {
      // Koordinasi Route Guard: Tahan perutean bila autentikasi belum siap atau user belum login
      if (isLoadingRef.current || !sessionRef.current) {
        pendingNotificationDataRef.current = data ?? {};
        return;
      }

      const target = resolveNotificationDestination(data);
      if (target.pathname === '/detail/[id]') {
        router.push({
          pathname: '/detail/[id]',
          params: target.params,
        } as any);
      } else {
        router.push(target.pathname as any);
      }
    },
    [router]
  );

  // Route Guard Modul 4: Proteksi halaman berdasarkan status session
  useEffect(() => {
    if (isLoading) return;

    const inAuthGroup = (segments[0] as string) === '(auth)';

    if (!session && !inAuthGroup) {
      router.replace('/(auth)/login' as any);
    } else if (session && inAuthGroup) {
      router.replace('/');
    }
  }, [session, isLoading, segments, router]);

  // Eksekusi pending notification route setelah Auth selesai loading & user terautentikasi
  useEffect(() => {
    if (isLoading || !session || !pendingNotificationDataRef.current) return;
    const inAuthGroup = (segments[0] as string) === '(auth)';
    if (inAuthGroup) return;

    const dataToRoute = pendingNotificationDataRef.current;
    pendingNotificationDataRef.current = null;

    const target = resolveNotificationDestination(dataToRoute);
    if (target.pathname === '/detail/[id]') {
      router.push({
        pathname: '/detail/[id]',
        params: target.params,
      } as any);
    } else {
      router.push(target.pathname as any);
    }
  }, [isLoading, session, segments, router]);

  // KRITERIA MODUL 6 - LIFECYCLE & ROUTING: Registrasi 3 Siklus Hidup Notifikasi + Cleanup Wajib
  useEffect(() => {
    if (Platform.OS === 'web') return;

    // 1. FOREGROUND LISTENER: Dipicu saat notifikasi tiba ketika aplikasi sedang terbuka di layar
    notificationListener.current = Notifications.addNotificationReceivedListener(
      (notification) => {
        console.log(
          '[Modul 6 - Foreground Notification]:',
          notification.request.content.title,
          notification.request.content.data
        );
        recordLastNotificationEvent('foreground', notification);
      }
    );

    // 2. BACKGROUND / TAPPED LISTENER: Dipicu saat pengguna mengetuk banner notifikasi dari system tray
    responseListener.current = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const identifier = response.notification.request.identifier;
        if (handledResponseIdsRef.current.has(identifier)) return;
        handledResponseIdsRef.current.add(identifier);

        const data = response.notification.request.content.data as
          | Record<string, unknown>
          | undefined;
        console.log('[Modul 6 - Notification Tapped Payload]:', data);
        recordLastNotificationEvent('background-tap', response.notification);
        routeToNotificationScreen(data);
      }
    );

    // 3. COLD-START (KILLED STATE): Cek apakah aplikasi diluncurkan dari ketukan notifikasi saat mati
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (!response) return;
        const identifier = response.notification.request.identifier;
        if (handledResponseIdsRef.current.has(identifier)) return;
        handledResponseIdsRef.current.add(identifier);

        const data = response.notification.request.content.data as
          | Record<string, unknown>
          | undefined;
        console.log('[Modul 6 - Cold-Start Notification Payload]:', data);
        recordLastNotificationEvent('cold-start', response.notification);
        routeToNotificationScreen(data);
      })
      .catch((err) => {
        console.warn('[Modul 6 - Cold-Start Check Warning]:', err);
      });

    // 4. CLEANUP WAJIB: Lepas kedua listener untuk mencegah memory leak dan zombie listener
    return () => {
      notificationListener.current?.remove();
      responseListener.current?.remove();
    };
  }, [routeToNotificationScreen]);

  // Perisai Pemuatan: Cegah flicker layar saat aplikasi baru pertama dibuka
  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: PALETTE.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        <ActivityIndicator size="large" color={PALETTE.accentLime} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: '#161B22',
          },
          headerTintColor: '#F0F6FC',
          headerTitleStyle: {
            fontWeight: '700',
            fontSize: 18,
          },
          headerShadowVisible: false,
          contentStyle: {
            backgroundColor: '#0D1117',
          },
        }}>
        {/* Rute Grup Otentikasi (Modul 4) */}
        <Stack.Screen
          name="(auth)"
          options={{
            headerShown: false,
          }}
        />

        {/* Halaman Utama (Home Screen) - Modul 1-6 */}
        <Stack.Screen
          name="index"
          options={{
            title: 'GatherIn',
            headerShown: true,
          }}
        />

        {/* Dynamic Route: Halaman Detail Kegiatan (Modul 2, 3, 5, 6) */}
        <Stack.Screen
          name="detail/[id]"
          options={{
            title: 'Detail Kegiatan',
            headerShown: true,
            headerBackTitle: 'Kembali',
          }}
        />

        {/* Halaman Favorit (Modul 3 Bab 3 item 15) */}
        <Stack.Screen
          name="favorites"
          options={{
            title: 'Kegiatan Favorit',
            headerShown: true,
            headerBackTitle: 'Beranda',
          }}
        />

        {/* Halaman Pencarian Kegiatan (Modul 3 Bab 3 item 13) */}
        <Stack.Screen
          name="search"
          options={{
            title: 'Pencarian Kegiatan',
            headerShown: true,
            headerBackTitle: 'Beranda',
          }}
        />

        {/* KRITERIA MODUL 6: Halaman Pusat Notifikasi & Token Push */}
        <Stack.Screen
          name="notifications"
          options={{
            title: 'Pusat Notifikasi',
            headerShown: true,
            headerBackTitle: 'Beranda',
          }}
        />
      </Stack>
    </>
  );
}

/**
 * Root Layout untuk Stack Navigator
 * Dibungkus dengan AuthProvider untuk ketersediaan sesi global
 */
export default function RootLayout() {
  return (
    <AuthProvider>
      <RouteGuard />
    </AuthProvider>
  );
}
