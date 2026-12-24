import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar as RNStatusBar,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccessDeniedView } from '../components/AccessDeniedView';
import {
  PrimaryGradientButton,
  SecondaryOutlineButton,
  SoftBlueBackdrop,
} from '../components/SoftBlueUI';
import { cardShadow, getAppPalette, UI } from '../constants/uiTokens';
import { useAppState } from '../contexts/AppStateContext';
import { useAuth } from '../contexts/AuthContext';
import { getRoleShortTitle } from '../services/rbacService';
import { showAppAlert } from '../utils/feedback';

/**
 * =========================================================================
 * HALAMAN PROFIL PENGGUNA (src/app/profile.tsx)
 * - Terhubung ke AppStateContext (Global State) & AsyncStorage
 * - Perubahan nama, email, dan bio otomatis tersinkronisasi ke Home & Settings
 * =========================================================================
 */
export default function ProfileScreen() {
  const { session } = useAuth();
  const {
    profile,
    preferences,
    lifecycle,
    isHydrated,
    updateProfile,
    resetProfileToDefault,
  } = useAppState();

  const palette = getAppPalette(preferences.theme);

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [emailDraft, setEmailDraft] = useState<string | null>(null);
  const [bioDraft, setBioDraft] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const resolvedName = nameDraft ?? profile.name;
  const resolvedEmail = emailDraft ?? profile.email;
  const resolvedBio = bioDraft ?? profile.bio;

  if (!session) {
    return (
      <SoftBlueBackdrop darkMode={palette.isDark}>
        <SafeAreaView style={styles.safeArea}>
          <AccessDeniedView
            title="Sesi Autentikasi Diperlukan"
            message="Silakan masuk terlebih dahulu untuk melihat dan mengubah profil Anda."
            actionLabel="Masuk ke Halaman Login"
            onAction={() => router.replace('/')}
          />
        </SafeAreaView>
      </SoftBlueBackdrop>
    );
  }

  const handleSaveProfile = async () => {
    const cleanName = resolvedName.trim();
    const cleanEmail = resolvedEmail.trim();
    const cleanBio = resolvedBio.trim();

    if (!cleanName) {
      showAppAlert('Validasi Profil', 'Nama lengkap tidak boleh kosong.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      showAppAlert('Validasi Profil', 'Masukkan alamat email yang valid.');
      return;
    }

    setIsSaving(true);
    try {
      await updateProfile({
        name: cleanName,
        email: cleanEmail,
        bio: cleanBio || profile.bio,
      });
      setNameDraft(null);
      setEmailDraft(null);
      setBioDraft(null);
      showAppAlert(
        'Profil Disimpan',
        'Perubahan data pengguna telah disimpan ke AsyncStorage dan tersinkronisasi otomatis ke Home & Settings.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetProfile = async () => {
    setIsSaving(true);
    try {
      await resetProfileToDefault();
      setNameDraft(null);
      setEmailDraft(null);
      setBioDraft(null);
      showAppAlert(
        'Profil Direset',
        'Data profil dikembalikan ke informasi bawaan akun Anda.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <SoftBlueBackdrop darkMode={palette.isDark}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        {/* Header Bar */}
        <View style={styles.headerBar}>
          <TouchableOpacity
            style={[
              styles.headerIconBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            activeOpacity={0.75}
            onPress={() => router.back()}
          >
            <Feather name="arrow-left" size={18} color={palette.text} />
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <Text style={[styles.headerTitle, { color: palette.text }]}>Profil Pengguna</Text>
            <Text style={[styles.headerSub, { color: palette.secondary }]}>
              Global State & AsyncStorage Sync
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.headerIconBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            activeOpacity={0.75}
            onPress={() => router.push('/settings' as any)}
          >
            <Feather name="settings" size={18} color={UI.colors.primary} />
          </TouchableOpacity>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Hero Profile Card */}
            <View
              style={[
                styles.heroCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>
                  {(profile.name || 'U').charAt(0).toUpperCase()}
                </Text>
              </View>

              <View style={styles.heroInfo}>
                <Text style={[styles.heroName, { color: palette.text }]} numberOfLines={1}>
                  {profile.name}
                </Text>
                <Text style={[styles.heroEmail, { color: palette.secondary }]} numberOfLines={1}>
                  {profile.email}
                </Text>
                <Text style={[styles.heroBio, { color: palette.textBody }]} numberOfLines={2}>
                  {profile.bio}
                </Text>

                <View style={styles.badgeRow}>
                  <View
                    style={[
                      styles.pillBadge,
                      { backgroundColor: palette.primarySoftBg, borderColor: palette.primarySoftBorder },
                    ]}
                  >
                    <Text style={styles.pillBadgeText}>
                      {getRoleShortTitle(session.user.role)}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.pillBadge,
                      {
                        backgroundColor: isHydrated ? UI.colors.successBg : UI.colors.warningBg,
                        borderColor: isHydrated ? UI.colors.successBorder : UI.colors.warningBorder,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillBadgeText,
                        { color: isHydrated ? UI.colors.success : UI.colors.warningDark },
                      ]}
                    >
                      {isHydrated ? 'Tersinkronisasi' : 'Memuat...'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Ringkasan Preferensi & Lifecycle dari Global State */}
            <View
              style={[
                styles.statusRowCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.statusItem}>
                <Text style={[styles.statusLabel, { color: palette.secondary }]}>Tema Aktif</Text>
                <Text style={[styles.statusValue, { color: palette.text }]}>
                  {preferences.theme === 'dark' ? 'Gelap' : 'Terang'}
                </Text>
              </View>
              <View style={[styles.statusDivider, { backgroundColor: palette.border }]} />
              <View style={styles.statusItem}>
                <Text style={[styles.statusLabel, { color: palette.secondary }]}>Notifikasi</Text>
                <Text style={[styles.statusValue, { color: palette.text }]}>
                  {preferences.notificationsEnabled ? 'Aktif' : 'Nonaktif'}
                </Text>
              </View>
              <View style={[styles.statusDivider, { backgroundColor: palette.border }]} />
              <View style={styles.statusItem}>
                <Text style={[styles.statusLabel, { color: palette.secondary }]}>AppState</Text>
                <Text style={[styles.statusValue, { color: UI.colors.success }]}>
                  {lifecycle.currentAppState.toUpperCase()}
                </Text>
              </View>
            </View>

            {/* Form Edit Profil */}
            <View
              style={[
                styles.formCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.formHeaderRow}>
                <View
                  style={[
                    styles.formIconBadge,
                    { backgroundColor: palette.primarySoftBg },
                  ]}
                >
                  <Feather name="edit-3" size={16} color={UI.colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.formTitle, { color: palette.text }]}>
                    Edit Data Pengguna
                  </Text>
                  <Text style={[styles.formSubtitle, { color: palette.secondary }]}>
                    Perubahan langsung tampil di Home & Settings serta tersimpan otomatis.
                  </Text>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: palette.textBody }]}>Nama Lengkap</Text>
                <TextInput
                  style={[
                    styles.inputField,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                  value={resolvedName}
                  onChangeText={setNameDraft}
                  placeholder="Masukkan nama lengkap"
                  placeholderTextColor={UI.colors.muted}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: palette.textBody }]}>Email</Text>
                <TextInput
                  style={[
                    styles.inputField,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                  value={resolvedEmail}
                  onChangeText={setEmailDraft}
                  placeholder="nama@edustock.com"
                  placeholderTextColor={UI.colors.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: palette.textBody }]}>
                  Bio / Deskripsi Peran
                </Text>
                <TextInput
                  style={[
                    styles.inputField,
                    styles.inputMultiline,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                  value={resolvedBio}
                  onChangeText={setBioDraft}
                  placeholder="Tuliskan bio atau peran Anda di gudang"
                  placeholderTextColor={UI.colors.muted}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </View>

              <View style={styles.formActions}>
                <PrimaryGradientButton
                  label={isSaving ? 'Menyimpan...' : 'Simpan Perubahan'}
                  iconLeft={<Feather name="save" size={16} color="#FFFFFF" />}
                  onPress={handleSaveProfile}
                  disabled={isSaving}
                />

                <SecondaryOutlineButton
                  label="Reset ke Default Akun"
                  iconLeft={<Feather name="rotate-ccw" size={15} color={UI.colors.primary} />}
                  onPress={handleResetProfile}
                  disabled={isSaving}
                />
              </View>
            </View>

            {/* Navigasi Cepat Demo Sinkronisasi */}
            <View style={styles.quickNavRow}>
              <TouchableOpacity
                style={[
                  styles.quickNavCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
                activeOpacity={0.8}
                onPress={() => router.replace('/dashboard')}
              >
                <Feather name="home" size={17} color={UI.colors.primary} />
                <Text style={[styles.quickNavText, { color: palette.text }]}>
                  Cek Sinkron di Home
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.quickNavCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
                activeOpacity={0.8}
                onPress={() => router.push('/settings' as any)}
              >
                <Feather name="sliders" size={17} color={UI.colors.primary} />
                <Text style={[styles.quickNavText, { color: palette.text }]}>
                  Buka Settings
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SoftBlueBackdrop>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight : 0,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    ...cardShadow,
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 28,
    gap: 14,
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: UI.radius.xl,
    borderWidth: 1,
    gap: 14,
    ...cardShadow,
  },
  avatarCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: UI.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
  },
  heroInfo: {
    flex: 1,
    gap: 3,
  },
  heroName: {
    fontSize: 17,
    fontWeight: '800',
  },
  heroEmail: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  heroBio: {
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  pillBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: UI.radius.pill,
    borderWidth: 1,
  },
  pillBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: UI.colors.primary,
  },
  statusRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: UI.radius.lg,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    ...cardShadow,
  },
  statusItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statusLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  statusValue: {
    fontSize: 13,
    fontWeight: '800',
  },
  statusDivider: {
    width: 1,
    height: 28,
  },
  formCard: {
    borderRadius: UI.radius.xl,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    ...cardShadow,
  },
  formHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  formIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  formSubtitle: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  inputField: {
    borderWidth: 1,
    borderRadius: UI.radius.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
  },
  inputMultiline: {
    minHeight: 78,
  },
  formActions: {
    gap: 10,
    marginTop: 4,
  },
  quickNavRow: {
    flexDirection: 'row',
    gap: 10,
  },
  quickNavCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: UI.radius.lg,
    borderWidth: 1,
    ...cardShadow,
  },
  quickNavText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
});
