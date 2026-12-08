import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UI } from '../constants/uiTokens';
import { usePerformance } from '../contexts/PerformanceContext';

/**
 * Overlay FPS Mini opsional (mati secara default).
 * Muncul di sudut atas layar hanya saat user mengaktifkannya untuk demo scroll/profiling.
 */
export const PerformanceOverlay = React.memo(function PerformanceOverlay() {
  const insets = useSafeAreaInsets();
  const { overlayEnabled, metrics, isRecording, recordingRemainingSec } = usePerformance();

  if (!overlayEnabled && !isRecording) {
    return null;
  }

  const fpsColor =
    metrics.fps >= 55
      ? '#4ADE80'
      : metrics.fps >= 40
      ? '#FBBF24'
      : '#F87171';

  const memLabel =
    metrics.memory.usedMb !== null ? `${metrics.memory.usedMb}MB` : 'Profiler';

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlayWrapper, { top: Math.max(insets.top + 6, 12) }]}
    >
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.pill}
        onPress={() => router.push('/performance' as any)}
      >
        <View style={[styles.fpsDot, { backgroundColor: fpsColor }]} />
        <Text style={styles.pillText}>
          <Text style={[styles.fpsStrong, { color: fpsColor }]}>{metrics.fps}</Text> FPS
          {' • '}Lag {metrics.jsEventLoopLagMs}ms
          {' • '}RAM {memLabel}
        </Text>
        {isRecording && (
          <View style={styles.recBadge}>
            <Text style={styles.recText}>REC {recordingRemainingSec}s</Text>
          </View>
        )}
        <Feather name="activity" size={12} color="#93C5FD" />
      </TouchableOpacity>
    </View>
  );
});

const styles = StyleSheet.create({
  overlayWrapper: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 9999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.55)',
    borderRadius: UI.radius.pill,
    paddingHorizontal: 11,
    paddingVertical: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
  fpsDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  pillText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '600',
  },
  fpsStrong: {
    fontWeight: '800',
  },
  recBadge: {
    backgroundColor: '#DC2626',
    borderRadius: UI.radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  recText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
});
