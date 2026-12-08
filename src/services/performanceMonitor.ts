import * as Device from 'expo-device';
import { Platform } from 'react-native';
import {
  PerformanceBenchmarkRecord,
  RuntimeMemorySnapshot,
} from '../types';

export interface DeviceHardwareSummary {
  deviceModel: string;
  osLabel: string;
  deviceTotalRamGb: number | null;
  platform: string;
}

function roundToTwo(value: number): number {
  return Math.round(value * 100) / 100;
}

function bytesToMb(bytes: number): number {
  return roundToTwo(bytes / (1024 * 1024));
}

/**
 * Mengambil snapshot informasi hardware perangkat secara nyata melalui expo-device.
 * Mengembalikan null apabila runtime (misal web) tidak menyediakan informasi tersebut.
 */
export function getDeviceHardwareSummary(): DeviceHardwareSummary {
  const brandPart = Device.brand ? `${Device.brand} ` : '';
  const modelPart = Device.modelName || Device.productName || (Platform.OS === 'web' ? 'Web Browser' : 'Perangkat Mobile');
  const osName = Device.osName || Platform.OS;
  const osVersion = Device.osVersion ? ` ${Device.osVersion}` : '';
  const totalRamGb =
    typeof Device.totalMemory === 'number' && Device.totalMemory > 0
      ? roundToTwo(Device.totalMemory / (1024 * 1024 * 1024))
      : null;

  return {
    deviceModel: `${brandPart}${modelPart}`.trim(),
    osLabel: `${osName}${osVersion}`.trim(),
    deviceTotalRamGb: totalRamGb,
    platform: Platform.OS,
  };
}

/**
 * Membaca penggunaan RAM/Heap JS nyata dari runtime jika tersedia.
 * Tidak pernah menghasilkan angka simulasi/palsu jika runtime tidak mengeksposnya.
 */
export function readRuntimeMemory(): RuntimeMemorySnapshot {
  const g = globalThis as Record<string, any>;

  // 1. Browser / Chromium performance.memory (Web / Edge / Chrome)
  const perfMem = g?.performance?.memory;
  if (
    perfMem &&
    typeof perfMem.usedJSHeapSize === 'number' &&
    typeof perfMem.totalJSHeapSize === 'number'
  ) {
    return {
      source: 'js_performance_memory',
      usedMb: bytesToMb(perfMem.usedJSHeapSize),
      totalMb: bytesToMb(perfMem.totalJSHeapSize),
      limitMb:
        typeof perfMem.jsHeapSizeLimit === 'number'
          ? bytesToMb(perfMem.jsHeapSizeLimit)
          : null,
      note: 'Diukur langsung dari performance.memory (JS Heap runtime).',
    };
  }

  // 2. Hermes Runtime Properties (jika terekspos di React Native Android/iOS)
  try {
    const hermesProps = g?.HermesInternal?.getRuntimeProperties?.();
    if (hermesProps && typeof hermesProps === 'object') {
      const heapSizeBytes =
        typeof hermesProps['Heap Size'] === 'number'
          ? hermesProps['Heap Size']
          : typeof hermesProps['Allocated'] === 'number'
          ? hermesProps['Allocated']
          : null;
      const vaBytes =
        typeof hermesProps['VA'] === 'number' ? hermesProps['VA'] : null;

      if (heapSizeBytes !== null && heapSizeBytes > 0) {
        return {
          source: 'hermes_runtime',
          usedMb: bytesToMb(heapSizeBytes),
          totalMb: vaBytes !== null && vaBytes > 0 ? bytesToMb(vaBytes) : null,
          limitMb: null,
          note: 'Diukur langsung dari HermesInternal.getRuntimeProperties().',
        };
      }
    }
  } catch {
    // Abaikan jika HermesInternal tidak mengizinkan akses properti
  }

  return {
    source: 'unavailable',
    usedMb: null,
    totalMb: null,
    limitMb: null,
    note: 'Runtime JS ini tidak mengekspos pemakaian RAM secara langsung. Gunakan React Native DevTools (Memory), Android Studio Profiler, atau Xcode Instruments.',
  };
}

/**
 * Membentuk ringkasan laporan Markdown dari hasil pengukuran nyata yang tersimpan.
 */
export function formatBenchmarkMarkdown(records: PerformanceBenchmarkRecord[]): string {
  if (records.length === 0) {
    return 'Belum ada data pengukuran yang direkam. Jalankan "Rekam Sampel" di halaman Monitor Performa.';
  }

  const header = [
    '# Laporan Pengukuran Performa EduStock',
    '',
    '| Fase | Skenario | Waktu | Avg FPS | Min FPS | Frame Time (ms) | Jank | JS Lag (ms) | Max Render (ms) | JS Heap (MB) | Perangkat |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|',
  ];

  const rows = records.map((r) => {
    const memText = r.usedMemoryMb !== null ? `${r.usedMemoryMb} MB` : 'N/A (Profiler)';
    return `| ${r.label} | ${r.scenario} | ${r.recordedAt} | ${r.avgFps} | ${r.minFps} | ${r.avgFrameTimeMs} (max ${r.maxFrameTimeMs}) | ${r.totalJankFrames} | ${r.avgJsLagMs} (max ${r.maxJsLagMs}) | ${r.maxRenderMs} | ${memText} | ${r.deviceInfo} |`;
  });

  return [...header, ...rows].join('\n');
}
