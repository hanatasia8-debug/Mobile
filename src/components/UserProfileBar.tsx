import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PALETTE } from '@/styles';

interface UserProfileBarProps {
  displayName: string;
  email: string;
  onSignOut: () => void;
}

/**
 * Komponen Modular Header Profil Pengguna Terautentikasi (Modul 4 + UAP)
 * Menampilkan identitas akun yang sedang login, status sesi aktif, dan tombol Sign Out.
 */
export function UserProfileBar({
  displayName,
  email,
  onSignOut,
}: UserProfileBarProps) {
  const initial = (email?.[0] || displayName?.[0] || 'U').toUpperCase();

  return (
    <View style={localStyles.container}>
      <View style={localStyles.leftGroup}>
        <View style={localStyles.avatarCircle}>
          <Text style={localStyles.avatarInitial}>{initial}</Text>
        </View>

        <View style={{ flex: 1 }}>
          <View style={localStyles.nameRow}>
            <Text style={localStyles.nameText} numberOfLines={1}>
              {displayName}
            </Text>
            <View style={localStyles.verifiedBadge}>
              <Text style={localStyles.verifiedBadgeText}>● AKTIF</Text>
            </View>
          </View>
          <Text style={localStyles.emailText} numberOfLines={1}>
            {email}
          </Text>
        </View>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Keluar Akun"
        onPress={onSignOut}
        style={({ pressed }) => [
          localStyles.signOutButton,
          pressed && { opacity: 0.75 },
        ]}>
        <Text style={localStyles.signOutText}>Sign Out ⎋</Text>
      </Pressable>
    </View>
  );
}

const localStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: PALETTE.cardBg,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: PALETTE.cardBorder,
    marginBottom: 16,
    gap: 10,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1B2A1E',
    borderWidth: 1,
    borderColor: PALETTE.accentLime,
  },
  avatarInitial: {
    color: PALETTE.accentLime,
    fontSize: 15,
    fontWeight: '800',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  nameText: {
    color: PALETTE.textPrimary,
    fontSize: 13,
    fontWeight: '800',
    flexShrink: 1,
  },
  verifiedBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#1B2A1E',
    borderWidth: 1,
    borderColor: '#238636',
  },
  verifiedBadgeText: {
    color: PALETTE.accentLime,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  emailText: {
    marginTop: 2,
    color: PALETTE.textSecondary,
    fontSize: 11,
  },
  signOutButton: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: '#2A1215',
    borderWidth: 1,
    borderColor: PALETTE.danger,
  },
  signOutText: {
    color: '#FCA5A5',
    fontSize: 11,
    fontWeight: '800',
  },
});
