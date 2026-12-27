import * as Location from 'expo-location';
import React from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { Loading } from '@/components/Loading';
import { chipStyles, PALETTE, styles } from '@/styles';
import { type GatheringCategory, type GatheringEvent } from '@/types/gathering';

const CLOUD_CATEGORY_OPTIONS: GatheringCategory[] = [
  'Olahraga',
  'Gaming',
  'Kuliner',
  'Seni',
  'Teknologi',
  'Umum',
];

interface CloudGatheringSectionProps {
  cloudGatherings: GatheringEvent[];
  isCloudLoading: boolean;
  showCreateForm: boolean;
  onToggleCreateForm: () => void;
  formTitle: string;
  onChangeFormTitle: (value: string) => void;
  formCategory: GatheringCategory;
  onChangeFormCategory: (value: GatheringCategory) => void;
  formLocation: string;
  onChangeFormLocation: (value: string) => void;
  formMaxMembers: string;
  onChangeFormMaxMembers: (value: string) => void;
  formTime: string;
  onChangeFormTime: (value: string) => void;
  formDesc: string;
  onChangeFormDesc: (value: string) => void;
  cloudFormLocation: Location.LocationObject | null;
  isFetchingCloudGps: boolean;
  isSubmittingCloud: boolean;
  onCaptureCloudGps: () => void;
  onSubmitCloudGathering: () => void;
  onCopyCloudInvitation: (item: GatheringEvent) => void;
  onToggleStatus: (item: GatheringEvent) => void;
  onDeleteCloudGathering: (id: string, title: string) => void;
}

/**
 * Komponen Modular Cloud Gathering (Modul 4 Supabase RLS + Modul 5 GPS)
 * Setiap pengguna terautentikasi dapat membuat, menyalin, memperbarui status,
 * dan menghapus ajakan kumpul miliknya sendiri dengan isolasi kepemilikan data
 * berbasis PostgreSQL Row Level Security (`auth.uid() = user_id`).
 */
export function CloudGatheringSection({
  cloudGatherings,
  isCloudLoading,
  showCreateForm,
  onToggleCreateForm,
  formTitle,
  onChangeFormTitle,
  formCategory,
  onChangeFormCategory,
  formLocation,
  onChangeFormLocation,
  formMaxMembers,
  onChangeFormMaxMembers,
  formTime,
  onChangeFormTime,
  formDesc,
  onChangeFormDesc,
  cloudFormLocation,
  isFetchingCloudGps,
  isSubmittingCloud,
  onCaptureCloudGps,
  onSubmitCloudGathering,
  onCopyCloudInvitation,
  onToggleStatus,
  onDeleteCloudGathering,
}: CloudGatheringSectionProps) {
  return (
    <View>
      <View style={styles.listHeader}>
        <View>
          <Text style={styles.sectionTitle}>Ajakan Kumpul Cloud (RLS)</Text>
          <Text style={styles.sectionSubtitle}>
            Tersimpan di PostgreSQL Supabase • Terisolasi per Pemilik Akun
          </Text>
        </View>
        <Text style={styles.todayLabel}>CLOUD POSTGRES</Text>
      </View>

      {/* Tombol Buat Ajakan Baru */}
      <Pressable
        accessibilityRole="button"
        onPress={onToggleCreateForm}
        style={({ pressed }) => [
          styles.createButton,
          pressed && styles.createButtonPressed,
          { marginBottom: 16 },
        ]}>
        <Text style={styles.createButtonText}>
          {showCreateForm ? '✕ Tutup Form' : '＋ Buat Ajakan Kumpul Cloud'}
        </Text>
      </Pressable>

      {/* Form Pembuatan Ajakan Baru (INSERT Cloud Data + Modul 5 GPS) */}
      {showCreateForm && (
        <View style={styles.cloudFormCard}>
          <Text style={styles.cloudFormTitle}>Buat Ajakan di Database Cloud</Text>
          <Text style={styles.cloudFormSubtitle}>
            Data akan disimpan langsung ke tabel `gatherings` dengan user_id Anda.
          </Text>

          <TextInput
            style={styles.cloudInput}
            placeholder="Judul Ajakan (cth: Futsal Santai Lapangan UMM)"
            placeholderTextColor="#6E7681"
            value={formTitle}
            onChangeText={onChangeFormTitle}
          />

          {/* KRITERIA MODUL 4: Category Selector */}
          <Text style={[styles.sectionLabel, { marginBottom: 6, marginTop: 4 }]}>
            PILIH KATEGORI AJAKAN
          </Text>
          <View style={[chipStyles.chipRow, { marginBottom: 12 }]}>
            {CLOUD_CATEGORY_OPTIONS.map((cat) => {
              const isSelected = formCategory === cat;
              return (
                <Pressable
                  key={cat}
                  accessibilityRole="button"
                  onPress={() => onChangeFormCategory(cat)}
                  style={[chipStyles.chip, isSelected && chipStyles.chipActive]}>
                  <Text
                    style={[
                      chipStyles.chipText,
                      isSelected && chipStyles.chipTextActive,
                    ]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.cloudInputRow}>
            <TextInput
              style={[styles.cloudInput, { flex: 1, marginBottom: 0 }]}
              placeholder="Lokasi (cth: GOR Kampus III)"
              placeholderTextColor="#6E7681"
              value={formLocation}
              onChangeText={onChangeFormLocation}
            />
            <TextInput
              style={[styles.cloudInput, { width: 90, marginBottom: 0 }]}
              placeholder="Maks (10)"
              placeholderTextColor="#6E7681"
              keyboardType="numeric"
              value={formMaxMembers}
              onChangeText={onChangeFormMaxMembers}
            />
          </View>

          {/* KRITERIA MODUL 5 - LIBRARY MODUL: Tombol isi koordinat GPS pada form Cloud */}
          <Pressable
            accessibilityRole="button"
            onPress={onCaptureCloudGps}
            disabled={isFetchingCloudGps}
            style={({ pressed }) => [
              styles.gpsFillButton,
              pressed && styles.buttonPressed,
            ]}>
            {isFetchingCloudGps ? (
              <ActivityIndicator color={PALETTE.accentCyan} size="small" />
            ) : (
              <Text style={styles.gpsFillButtonText}>
                📍 Ambil Titik Koordinat GPS Saat Ini (expo-location)
              </Text>
            )}
          </Pressable>

          {cloudFormLocation && (
            <View style={styles.gpsFormPreview}>
              <Text style={styles.gpsFormPreviewText}>
                🛰️ Lat: {cloudFormLocation.coords.latitude.toFixed(6)} • Lng:{' '}
                {cloudFormLocation.coords.longitude.toFixed(6)} • Akurasi:{' '}
                {cloudFormLocation.coords.accuracy !== null &&
                cloudFormLocation.coords.accuracy !== undefined
                  ? `${cloudFormLocation.coords.accuracy.toFixed(1)}m`
                  : '-'}
              </Text>
            </View>
          )}

          <TextInput
            style={styles.cloudInput}
            placeholder="Waktu (cth: Hari ini, 19:00 WIB)"
            placeholderTextColor="#6E7681"
            value={formTime}
            onChangeText={onChangeFormTime}
          />

          <TextInput
            style={[styles.cloudInput, { height: 60 }]}
            placeholder="Deskripsi singkat kegiatan..."
            placeholderTextColor="#6E7681"
            multiline
            value={formDesc}
            onChangeText={onChangeFormDesc}
          />

          <Pressable
            accessibilityRole="button"
            onPress={onSubmitCloudGathering}
            disabled={isSubmittingCloud}
            style={({ pressed }) => [
              styles.cloudSubmitBtn,
              isSubmittingCloud && styles.buttonDisabled,
              pressed && styles.buttonPressed,
            ]}>
            {isSubmittingCloud ? (
              <ActivityIndicator color="#0D1117" size="small" />
            ) : (
              <Text style={styles.cloudSubmitBtnText}>
                Simpan ke Cloud (Optimistic UI) ☁️
              </Text>
            )}
          </Pressable>
        </View>
      )}

      {/* Daftar Acara Cloud */}
      {isCloudLoading && cloudGatherings.length === 0 ? (
        <Loading message="Mengambil data dari tabel PostgreSQL Supabase..." />
      ) : cloudGatherings.length === 0 ? (
        <View style={chipStyles.emptyState}>
          <Text style={chipStyles.emptyText}>
            Belum ada ajakan kumpul di cloud untuk akun ini.{'\n'}
            Gunakan tombol di atas untuk membuat ajakan kumpul pertama Anda!
          </Text>
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          {cloudGatherings.map((item) => (
            <View key={item.id} style={styles.cloudCard}>
              <View style={styles.cloudCardHeader}>
                <Text style={styles.cloudCardBadge}>
                  ● {item.category.toUpperCase()} • RLS PROTECTED
                </Text>
                <Text
                  style={
                    item.status === 'active'
                      ? styles.cloudCardStatusActive
                      : styles.cloudCardStatusDone
                  }>
                  {item.status === 'active' ? '● AKTIF' : '✓ SELESAI'}
                </Text>
              </View>

              <Text style={styles.cloudCardTitle}>{item.title}</Text>
              {item.description ? (
                <Text style={styles.description}>{item.description}</Text>
              ) : null}

              <View style={styles.cloudCardMeta}>
                <Text style={styles.detailText}>🕒 {item.time}</Text>
                <Text style={styles.detailSeparator}>•</Text>
                <Text style={styles.detailText}>📍 {item.location}</Text>
                <Text style={styles.detailSeparator}>•</Text>
                <Text style={styles.detailText}>
                  👥 {item.members}/{item.max_members}
                </Text>
              </View>

              {/* Action buttons (COPY, UPDATE & DELETE milik pemilik akun) */}
              <View style={styles.cloudCardActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onCopyCloudInvitation(item)}
                  style={[styles.cloudActionBtn, { borderColor: '#B9F36A' }]}>
                  <Text style={[styles.cloudActionBtnText, { color: '#B9F36A' }]}>
                    📋 Salin
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => onToggleStatus(item)}
                  style={[
                    styles.cloudActionBtn,
                    {
                      borderColor: item.status === 'active' ? '#38BDF8' : '#B9F36A',
                    },
                  ]}>
                  <Text
                    style={[
                      styles.cloudActionBtnText,
                      {
                        color: item.status === 'active' ? '#38BDF8' : '#B9F36A',
                      },
                    ]}>
                    {item.status === 'active' ? 'Tandai Selesai' : 'Aktifkan Kembali'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={() => onDeleteCloudGathering(item.id, item.title)}
                  style={[styles.cloudActionBtn, { borderColor: '#F85149' }]}>
                  <Text style={[styles.cloudActionBtnText, { color: '#F85149' }]}>
                    Hapus 🗑️
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
