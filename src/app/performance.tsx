import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Switch,
  Text,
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
import { usePerformance } from '../contexts/PerformanceContext';
import { formatBenchmarkMarkdown } from '../services/performanceMonitor';
import { PerformancePhase } from '../types';
import { showAppAlert, showAppConfirm } from '../utils/feedback';

const SCENARIO_OPTIONS = [
  'Dashboard & Modal',
  'Scroll Katalog Barang',
  'Lokasi & Maps WebView',
  'Transaksi & Navigasi',
] as const;

const DURATION_OPTIONS = [5, 10] as const;

/**
 * =========================================================================
 * HALAMAN MONITOR PERFORMA (src/app/performance.tsx)
 * - Mengukur FPS real-time (requestAnimationFrame)
 * - Mengukur beban JS Thread (JS Event Loop Lag & React Profiler Render Time)
 * - Membaca RAM JS Heap jika terekspos oleh runtime, atau mengarahkan ke Profiler
 * - Merekam sampel Baseline vs Pasca Optimasi secara nyata ke AsyncStorage
 * =========================================================================
 */
export default function PerformanceScreen() {
  const { session } = useAuth();
  const { preferences } = useAppState();
  const {
    metrics,
    overlayEnabled,
    setOverlayEnabled,
    setMonitorScreenActive,
    isRecording,
    recordingRemainingSec,
    startRecording,
    stopRecordingNow,
    records,
    deleteRecord,
    clearRecords,
  } = usePerformance();

  const palette = getAppPalette(preferences.theme);

  const [selectedPhase, setSelectedPhase] = useState<PerformancePhase>('baseline');
  const [selectedScenario, setSelectedScenario] = useState<string>(SCENARIO_OPTIONS[0]);
  const [selectedDuration, setSelectedDuration] = useState<number>(10);
  const [reportModalVisible, setReportModalVisible] = useState<boolean>(false);

  useEffect(() => {
    setMonitorScreenActive(true);
    return () => {
      setMonitorScreenActive(false);
    };
  }, [setMonitorScreenActive]);

  const latestBaseline = useMemo(
    () => records.find((r) => r.phase === 'baseline') ?? null,
    [records]
  );
  const latestOptimized = useMemo(
    () => records.find((r) => r.phase === 'optimized') ?? null,
    [records]
  );

  const markdownReport = useMemo(() => formatBenchmarkMarkdown(records), [records]);

  if (!session) {
    return (
      <SoftBlueBackdrop darkMode={palette.isDark}>
        <SafeAreaView style={styles.safeArea}>
          <AccessDeniedView
            title="Sesi Autentikasi Diperlukan"
            message="Silakan masuk terlebih dahulu untuk mengakses Monitor Performa."
            actionLabel="Masuk ke Halaman Login"
            onAction={() => router.replace('/')}
          />
        </SafeAreaView>
      </SoftBlueBackdrop>
    );
  }

  const fpsBadgeColor =
    metrics.fps >= 55
      ? UI.colors.success
      : metrics.fps >= 40
      ? UI.colors.warningDark
      : UI.colors.dangerDark;

  const fpsBadgeBg =
    metrics.fps >= 55
      ? UI.colors.successBg
      : metrics.fps >= 40
      ? UI.colors.warningBg
      : UI.colors.dangerBg;

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecordingNow();
      showAppAlert(
        'Pengukuran Selesai',
        'Sampel performa nyata telah disimpan ke riwayat pengukuran.'
      );
      return;
    }

    startRecording({
      phase: selectedPhase,
      scenario: selectedScenario,
      durationSec: selectedDuration,
    });
  };

  const handleClearAll = () => {
    if (records.length === 0) return;
    showAppConfirm(
      'Hapus Semua Sampel',
      'Yakin ingin menghapus seluruh riwayat pengukuran performa?',
      'Ya, Hapus',
      async () => {
        await clearRecords();
      },
      true
    );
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
            <Text style={[styles.headerTitle, { color: palette.text }]}>Monitor Performa</Text>
            <Text style={[styles.headerSub, { color: palette.secondary }]}>
              FPS • CPU / JS Thread • RAM • Baseline
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.headerIconBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
            activeOpacity={0.75}
            onPress={() => setReportModalVisible(true)}
          >
            <Feather name="file-text" size={18} color={UI.colors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Kartu Info Perangkat & Overlay Toggle */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  Overlay FPS Mini Lintas Layar
                </Text>
                <Text style={[styles.cardSub, { color: palette.secondary }]}>
                  Aktifkan agar FPS tetap terlihat saat berpindah ke Home, Barang, atau Lokasi.
                </Text>
              </View>
              <Switch
                value={overlayEnabled}
                onValueChange={setOverlayEnabled}
                trackColor={{ false: '#CBD5E1', true: UI.colors.primaryMid }}
                thumbColor={overlayEnabled ? '#FFFFFF' : '#F8FAFC'}
              />
            </View>

            <View
              style={[
                styles.deviceMetaBox,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <Feather name="smartphone" size={14} color={UI.colors.primary} />
              <Text style={[styles.deviceMetaText, { color: palette.textBody }]}>
                {metrics.deviceModel} ({metrics.osLabel})
                {metrics.deviceTotalRamGb !== null
                  ? ` • RAM Fisik ${metrics.deviceTotalRamGb} GB`
                  : ''}
              </Text>
            </View>
          </View>

          {/* Kartu 1: FPS & Frame Timing Real-Time */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <View style={styles.cardHeaderLeft}>
                <View style={[styles.iconBadge, { backgroundColor: palette.primarySoftBg }]}>
                  <Feather name="zap" size={16} color={UI.colors.primary} />
                </View>
                <View>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    FPS & Frame Timing (Live)
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.secondary }]}>
                    Diukur nyata via requestAnimationFrame (target 60 FPS / 16.67ms)
                  </Text>
                </View>
              </View>

              <View style={[styles.fpsPill, { backgroundColor: fpsBadgeBg }]}>
                <Text style={[styles.fpsPillText, { color: fpsBadgeColor }]}>
                  {metrics.fps} FPS
                </Text>
              </View>
            </View>

            <View style={styles.metricsGrid}>
              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                  Avg Frame Time
                </Text>
                <Text style={[styles.metricValue, { color: palette.text }]}>
                  {metrics.frameTimeMs} ms
                </Text>
              </View>

              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                  Max Frame Time
                </Text>
                <Text style={[styles.metricValue, { color: palette.text }]}>
                  {metrics.maxFrameTimeMs} ms
                </Text>
              </View>

              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                  Jank (&gt;22ms)
                </Text>
                <Text
                  style={[
                    styles.metricValue,
                    {
                      color:
                        metrics.jankFrames > 0
                          ? UI.colors.warningDark
                          : UI.colors.success,
                    },
                  ]}
                >
                  {metrics.jankFrames}
                </Text>
              </View>
            </View>
          </View>

          {/* Kartu 2: CPU & JS Thread Load */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeaderLeft}>
              <View style={[styles.iconBadge, { backgroundColor: palette.primarySoftBg }]}>
                <Feather name="cpu" size={16} color={UI.colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  Beban CPU & JS Thread
                </Text>
                <Text style={[styles.cardSub, { color: palette.secondary }]}>
                  Event Loop Lag & React Profiler Render Duration
                </Text>
              </View>
            </View>

            <View style={styles.metricsGrid}>
              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                  JS Event Loop Lag
                </Text>
                <Text style={[styles.metricValue, { color: UI.colors.primary }]}>
                  {metrics.jsEventLoopLagMs} ms
                </Text>
              </View>

              <View
                style={[
                  styles.metricBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                  Render Terakhir / Max
                </Text>
                <Text style={[styles.metricValue, { color: palette.text }]}>
                  {metrics.lastRenderDurationMs !== null
                    ? `${metrics.lastRenderDurationMs} / ${metrics.maxRenderDurationMs} ms`
                    : '-'}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.infoNoteBox,
                { backgroundColor: palette.primarySoftBg, borderColor: palette.primarySoftBorder },
              ]}
            >
              <Feather name="info" size={14} color={UI.colors.primary} style={{ marginTop: 1 }} />
              <Text style={[styles.infoNoteText, { color: palette.textBody }]}>
                Persentase CPU OS (%) tidak diekspos langsung ke JavaScript Expo tanpa modul
                native. Gunakan <Text style={styles.boldText}>React Native DevTools</Text> (Performance),{' '}
                <Text style={styles.boldText}>Android Studio CPU Profiler</Text>, atau{' '}
                <Text style={styles.boldText}>Xcode Instruments</Text> untuk membaca % CPU proses secara penuh.
              </Text>
            </View>
          </View>

          {/* Kartu 3: RAM / Memory Usage */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeaderLeft}>
              <View style={[styles.iconBadge, { backgroundColor: palette.primarySoftBg }]}>
                <Feather name="hard-drive" size={16} color={UI.colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  Penggunaan RAM / Memory
                </Text>
                <Text style={[styles.cardSub, { color: palette.secondary }]}>
                  Pembacaan runtime tanpa data simulasi
                </Text>
              </View>
            </View>

            {metrics.memory.source !== 'unavailable' ? (
              <View style={styles.metricsGrid}>
                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                    Used JS Heap
                  </Text>
                  <Text style={[styles.metricValue, { color: UI.colors.primary }]}>
                    {metrics.memory.usedMb ?? '-'} MB
                  </Text>
                </View>

                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                    Total Heap
                  </Text>
                  <Text style={[styles.metricValue, { color: palette.text }]}>
                    {metrics.memory.totalMb ?? '-'} MB
                  </Text>
                </View>

                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                    Heap Limit
                  </Text>
                  <Text style={[styles.metricValue, { color: palette.text }]}>
                    {metrics.memory.limitMb ?? '-'} MB
                  </Text>
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.infoNoteBox,
                  { backgroundColor: UI.colors.warningBg, borderColor: UI.colors.warningBorder },
                ]}
              >
                <Feather
                  name="alert-circle"
                  size={14}
                  color={UI.colors.warningDark}
                  style={{ marginTop: 1 }}
                />
                <Text style={[styles.infoNoteText, { color: UI.colors.warningDark }]}>
                  {metrics.memory.note}
                </Text>
              </View>
            )}
          </View>

          {/* Kartu 4: Perekam Sampel Baseline & Pengukuran Ulang */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeaderLeft}>
              <View style={[styles.iconBadge, { backgroundColor: palette.primarySoftBg }]}>
                <Feather name="target" size={16} color={UI.colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  Rekam Sampel Baseline & Pengukuran Ulang
                </Text>
                <Text style={[styles.cardSub, { color: palette.secondary }]}>
                  Pilih fase & skenario, lalu interaksi dengan halaman selama durasi rekam.
                </Text>
              </View>
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textBody }]}>Fase Pengukuran</Text>
            <View style={styles.chipRow}>
              {(
                [
                  { key: 'baseline', label: 'Baseline (Sebelum)' },
                  { key: 'optimized', label: 'Sesudah Optimasi' },
                ] as const
              ).map((item) => {
                const active = selectedPhase === item.key;
                return (
                  <TouchableOpacity
                    key={item.key}
                    disabled={isRecording}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: active
                          ? UI.colors.primary
                          : palette.surfaceMuted,
                        borderColor: active ? UI.colors.primary : palette.border,
                      },
                    ]}
                    onPress={() => setSelectedPhase(item.key)}
                  >
                    <Text
                      style={[
                        styles.chipBtnText,
                        { color: active ? '#FFFFFF' : palette.textBody },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textBody }]}>Skenario Uji</Text>
            <View style={styles.chipWrapRow}>
              {SCENARIO_OPTIONS.map((scenario) => {
                const active = selectedScenario === scenario;
                return (
                  <TouchableOpacity
                    key={scenario}
                    disabled={isRecording}
                    style={[
                      styles.chipBtnSmall,
                      {
                        backgroundColor: active
                          ? UI.colors.primary
                          : palette.surfaceMuted,
                        borderColor: active ? UI.colors.primary : palette.border,
                      },
                    ]}
                    onPress={() => setSelectedScenario(scenario)}
                  >
                    <Text
                      style={[
                        styles.chipBtnSmallText,
                        { color: active ? '#FFFFFF' : palette.textBody },
                      ]}
                    >
                      {scenario}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, { color: palette.textBody }]}>Durasi Sampel</Text>
            <View style={styles.chipRow}>
              {DURATION_OPTIONS.map((sec) => {
                const active = selectedDuration === sec;
                return (
                  <TouchableOpacity
                    key={sec}
                    disabled={isRecording}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: active
                          ? UI.colors.primary
                          : palette.surfaceMuted,
                        borderColor: active ? UI.colors.primary : palette.border,
                      },
                    ]}
                    onPress={() => setSelectedDuration(sec)}
                  >
                    <Text
                      style={[
                        styles.chipBtnText,
                        { color: active ? '#FFFFFF' : palette.textBody },
                      ]}
                    >
                      {sec} Detik
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <PrimaryGradientButton
              label={
                isRecording
                  ? `Merekam (${recordingRemainingSec}s) — Ketuk untuk Simpan`
                  : `Mulai Rekam ${selectedPhase === 'baseline' ? 'Baseline' : 'Pasca Optimasi'} (${selectedDuration}s)`
              }
              iconLeft={
                <Feather
                  name={isRecording ? 'square' : 'play-circle'}
                  size={16}
                  color="#FFFFFF"
                />
              }
              onPress={handleToggleRecording}
            />

            {isRecording && (
              <Text style={styles.recordingHint}>
                Tip: Aktifkan Overlay FPS Mini di atas lalu pindah dan scroll halaman Barang/Dashboard selama perekaman berlangsung.
              </Text>
            )}
          </View>

          {/* Perbandingan Baseline vs Sesudah Optimasi */}
          {latestBaseline && latestOptimized && (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Perbandingan Terbaru (Baseline vs Optimasi)
              </Text>
              <View style={styles.metricsGrid}>
                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                    Delta Avg FPS
                  </Text>
                  <Text
                    style={[
                      styles.metricValue,
                      {
                        color:
                          latestOptimized.avgFps >= latestBaseline.avgFps
                            ? UI.colors.success
                            : UI.colors.dangerDark,
                      },
                    ]}
                  >
                    {latestOptimized.avgFps - latestBaseline.avgFps >= 0 ? '+' : ''}
                    {Math.round((latestOptimized.avgFps - latestBaseline.avgFps) * 100) / 100} FPS
                  </Text>
                </View>

                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                    Delta Frame Time
                  </Text>
                  <Text style={[styles.metricValue, { color: palette.text }]}>
                    {Math.round(
                      (latestOptimized.avgFrameTimeMs - latestBaseline.avgFrameTimeMs) * 100
                    ) / 100}{' '}
                    ms
                  </Text>
                </View>

                <View
                  style={[
                    styles.metricBox,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.metricLabel, { color: palette.secondary }]}>
                    Delta Jank
                  </Text>
                  <Text style={[styles.metricValue, { color: palette.text }]}>
                    {latestOptimized.totalJankFrames - latestBaseline.totalJankFrames}
                  </Text>
                </View>
              </View>
            </View>
          )}

          {/* Kartu 5: Riwayat Rekaman Nyata */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Riwayat Pengukuran ({records.length})
              </Text>
              {records.length > 0 && (
                <TouchableOpacity onPress={handleClearAll}>
                  <Text style={styles.clearLink}>Hapus Semua</Text>
                </TouchableOpacity>
              )}
            </View>

            {records.length === 0 ? (
              <Text style={[styles.emptyText, { color: palette.secondary }]}>
                Belum ada sampel yang direkam. Gunakan tombol &quot;Mulai Rekam&quot; di atas untuk
                menyimpan data baseline nyata.
              </Text>
            ) : (
              <View style={{ gap: 10 }}>
                {records.map((rec) => (
                  <View
                    key={rec.id}
                    style={[
                      styles.recordItem,
                      { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                    ]}
                  >
                    <View style={styles.rowBetween}>
                      <View
                        style={[
                          styles.phaseBadge,
                          {
                            backgroundColor:
                              rec.phase === 'baseline'
                                ? UI.colors.warningBg
                                : UI.colors.successBg,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.phaseBadgeText,
                            {
                              color:
                                rec.phase === 'baseline'
                                  ? UI.colors.warningDark
                                  : UI.colors.success,
                            },
                          ]}
                        >
                          {rec.label}
                        </Text>
                      </View>
                      <TouchableOpacity onPress={() => void deleteRecord(rec.id)}>
                        <Feather name="trash-2" size={14} color={UI.colors.muted} />
                      </TouchableOpacity>
                    </View>

                    <Text style={[styles.recordScenario, { color: palette.text }]}>
                      {rec.scenario} • {rec.durationSec}s
                    </Text>
                    <Text style={[styles.recordMeta, { color: palette.secondary }]}>
                      {rec.recordedAt} • {rec.deviceInfo}
                    </Text>
                    <Text style={[styles.recordStats, { color: palette.textBody }]}>
                      Avg {rec.avgFps} FPS (Min {rec.minFps} / Max {rec.maxFps}) • Frame{' '}
                      {rec.avgFrameTimeMs}ms (Max {rec.maxFrameTimeMs}ms) • Jank{' '}
                      {rec.totalJankFrames} • JS Lag {rec.avgJsLagMs}ms • Render Max{' '}
                      {rec.maxRenderMs}ms • RAM{' '}
                      {rec.usedMemoryMb !== null ? `${rec.usedMemoryMb} MB` : 'Profiler'}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <SecondaryOutlineButton
              label="Lihat Ringkasan Laporan Markdown"
              iconLeft={<Feather name="file-text" size={14} color={UI.colors.primary} />}
              onPress={() => setReportModalVisible(true)}
            />
          </View>

          {/* Kartu 6: Ringkasan Audit Kode & Tools Profiling */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              Ringkasan Audit Bottleneck & Tools Profiling
            </Text>
            <Text style={[styles.auditLine, { color: palette.textBody }]}>
              • <Text style={styles.boldText}>dashboard.tsx (~4.9k baris):</Text> 8 modal inline
              berada dalam satu komponen dan daftar alert/mutasi dirender dengan .map() langsung
              dalam ScrollView.
            </Text>
            <Text style={[styles.auditLine, { color: palette.textBody }]}>
              • <Text style={styles.boldText}>barang.tsx:</Text> FlatList belum memakai React.memo
              / windowing props, memakai Image standar alih-alih expo-image, dan filter status
              dijalankan 3x tiap render.
            </Text>
            <Text style={[styles.auditLine, { color: palette.textBody }]}>
              • <Text style={styles.boldText}>lokasi.tsx:</Text> WebView peta Leaflet + GPS watch
              interval 2000ms dapat meningkatkan beban CPU saat live tracking.
            </Text>
            <Text style={[styles.auditLine, { color: palette.textBody }]}>
              • <Text style={styles.boldText}>Tools Eksternal (CPU & RAM Native):</Text> Jalankan{' '}
              <Text style={styles.boldText}>React Native DevTools</Text> (tekan j di terminal
              Expo), <Text style={styles.boldText}>Android Studio Profiler</Text>, atau{' '}
              <Text style={styles.boldText}>Xcode Instruments</Text>.
            </Text>
          </View>
        </ScrollView>

        {/* Modal Preview Markdown Laporan */}
        <Modal
          visible={reportModalVisible}
          transparent={true}
          animationType="slide"
          onRequestClose={() => setReportModalVisible(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalCard, { backgroundColor: palette.surface }]}>
              <View style={styles.rowBetween}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  Ringkasan Markdown Pengukuran
                </Text>
                <TouchableOpacity onPress={() => setReportModalVisible(false)}>
                  <Feather name="x" size={18} color={palette.secondary} />
                </TouchableOpacity>
              </View>
              <ScrollView
                style={[
                  styles.markdownBox,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text selectable style={[styles.markdownText, { color: palette.textBody }]}>
                  {markdownReport}
                </Text>
              </ScrollView>
              <PrimaryGradientButton
                label="Tutup"
                onPress={() => setReportModalVisible(false)}
              />
            </View>
          </View>
        </Modal>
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
  card: {
    borderRadius: UI.radius.xl,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    ...cardShadow,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  deviceMetaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: UI.radius.sm,
    borderWidth: 1,
  },
  deviceMetaText: {
    fontSize: 11.5,
    fontWeight: '600',
    flex: 1,
  },
  fpsPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: UI.radius.pill,
  },
  fpsPillText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  metricBox: {
    flex: 1,
    padding: 10,
    borderRadius: UI.radius.md,
    borderWidth: 1,
    gap: 3,
  },
  metricLabel: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  metricValue: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  infoNoteBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 11,
    borderRadius: UI.radius.md,
    borderWidth: 1,
  },
  infoNoteText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
  },
  boldText: {
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: -4,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chipWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: UI.radius.md,
    borderWidth: 1,
  },
  chipBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipBtnSmall: {
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: UI.radius.pill,
    borderWidth: 1,
  },
  chipBtnSmallText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  recordingHint: {
    fontSize: 11.5,
    color: UI.colors.primary,
    fontWeight: '600',
    lineHeight: 16,
  },
  clearLink: {
    fontSize: 12,
    fontWeight: '700',
    color: UI.colors.dangerDark,
  },
  emptyText: {
    fontSize: 12,
    lineHeight: 17,
  },
  recordItem: {
    padding: 12,
    borderRadius: UI.radius.md,
    borderWidth: 1,
    gap: 4,
  },
  phaseBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: UI.radius.pill,
  },
  phaseBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  recordScenario: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  recordMeta: {
    fontSize: 11,
  },
  recordStats: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: '600',
  },
  auditLine: {
    fontSize: 12,
    lineHeight: 17,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    borderRadius: UI.radius.xl,
    padding: 16,
    gap: 12,
    maxHeight: '80%',
  },
  markdownBox: {
    borderRadius: UI.radius.md,
    borderWidth: 1,
    padding: 12,
    maxHeight: 340,
  },
  markdownText: {
    fontSize: 11.5,
    fontFamily: UI.font.mono,
    lineHeight: 17,
  },
});
