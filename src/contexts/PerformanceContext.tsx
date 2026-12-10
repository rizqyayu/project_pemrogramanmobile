import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import {
  getDeviceHardwareSummary,
  readRuntimeMemory,
} from '../services/performanceMonitor';
import {
  PerformanceBenchmarkRecord,
  PerformanceLiveMetrics,
  PerformancePhase,
} from '../types';

const STORAGE_KEY_BENCHMARKS = 'edustock_perf_benchmarks_v1';
const JANK_THRESHOLD_MS = 22; // > ~22ms per frame (dibawah ~45 FPS atau frame melambat dari target 16.67ms)
const LAG_SAMPLE_INTERVAL_MS = 500;

interface RecordingBuffer {
  phase: PerformancePhase;
  scenario: string;
  durationSec: number;
  startedAtMs: number;
  fpsSamples: number[];
  frameTimeSamples: number[];
  maxFrameTimeMs: number;
  totalJankFrames: number;
  jsLagSamples: number[];
  maxJsLagMs: number;
  maxRenderMs: number;
}

interface PerformanceContextValue {
  metrics: PerformanceLiveMetrics;
  overlayEnabled: boolean;
  setOverlayEnabled: (enabled: boolean) => void;
  setMonitorScreenActive: (active: boolean) => void;
  isRecording: boolean;
  recordingRemainingSec: number;
  recordingPhase: PerformancePhase;
  recordingScenario: string;
  startRecording: (params: {
    phase: PerformancePhase;
    scenario: string;
    durationSec?: number;
  }) => void;
  stopRecordingNow: () => void;
  records: PerformanceBenchmarkRecord[];
  deleteRecord: (id: string) => Promise<void>;
  clearRecords: () => Promise<void>;
  recordProfilerRender: (
    id: string,
    phase: 'mount' | 'update' | 'nested-update',
    actualDuration: number
  ) => void;
}

const PerformanceContext = createContext<PerformanceContextValue | undefined>(undefined);
const PerformanceRecorderContext = createContext<
  PerformanceContextValue['recordProfilerRender'] | undefined
>(undefined);

function nowHighRes(): number {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function roundTwo(val: number): number {
  return Math.round(val * 100) / 100;
}

function formatRecordTimestamp(): string {
  const now = new Date();
  const time = now.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const date = now.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  return `${time} • ${date}`;
}

export function PerformanceProvider({ children }: { children: React.ReactNode }) {
  const [hardware] = useState(() => getDeviceHardwareSummary());

  const [overlayEnabled, setOverlayEnabled] = useState<boolean>(false);
  const [monitorScreenActive, setMonitorScreenActive] = useState<boolean>(false);
  const [appIsActive, setAppIsActive] = useState<boolean>(
    () => (AppState.currentState || 'active') === 'active'
  );

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingRemainingSec, setRecordingRemainingSec] = useState<number>(0);
  const [recordingPhase, setRecordingPhase] = useState<PerformancePhase>('baseline');
  const [recordingScenario, setRecordingScenario] = useState<string>('Dashboard & Modal');
  const [records, setRecords] = useState<PerformanceBenchmarkRecord[]>([]);

  const [metrics, setMetrics] = useState<PerformanceLiveMetrics>(() => ({
    fps: 0,
    frameTimeMs: 0,
    maxFrameTimeMs: 0,
    jankFrames: 0,
    totalFrames: 0,
    jsEventLoopLagMs: 0,
    lastRenderDurationMs: null,
    maxRenderDurationMs: 0,
    renderCount: 0,
    memory: readRuntimeMemory(),
    deviceModel: hardware.deviceModel,
    osLabel: hardware.osLabel,
    deviceTotalRamGb: hardware.deviceTotalRamGb,
    isMonitorRunning: false,
  }));

  // Refs untuk pengumpulan metrik tanpa memicu re-render per frame
  const renderStatsRef = useRef<{
    count: number;
    lastDurationMs: number | null;
    maxDurationMs: number;
  }>({
    count: 0,
    lastDurationMs: null,
    maxDurationMs: 0,
  });

  const jsLagRef = useRef<number>(0);
  const recordingBufferRef = useRef<RecordingBuffer | null>(null);
  const recordsRef = useRef<PerformanceBenchmarkRecord[]>(records);

  useEffect(() => {
    recordsRef.current = records;
  }, [records]);

  // Muat riwayat benchmark nyata dari AsyncStorage
  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(STORAGE_KEY_BENCHMARKS)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          recordsRef.current = parsed;
          setRecords(parsed);
        }
      })
      .catch((err) => {
        console.warn('[EduStock Perf] Gagal memuat riwayat benchmark:', err);
      });

    return () => {
      mounted = false;
    };
  }, []);

  // Jeda loop RAF saat aplikasi pindah ke background agar hemat baterai
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppIsActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  const persistRecords = useCallback(async (nextRecords: PerformanceBenchmarkRecord[]) => {
    recordsRef.current = nextRecords;
    setRecords(nextRecords);
    try {
      await AsyncStorage.setItem(STORAGE_KEY_BENCHMARKS, JSON.stringify(nextRecords));
    } catch (err) {
      console.warn('[EduStock Perf] Gagal menyimpan riwayat benchmark:', err);
    }
  }, []);

  const finalizeRecording = useCallback(() => {
    const buf = recordingBufferRef.current;
    recordingBufferRef.current = null;
    setIsRecording(false);
    setRecordingRemainingSec(0);

    if (!buf || buf.fpsSamples.length === 0) {
      return;
    }

    const avgFps = roundTwo(
      buf.fpsSamples.reduce((acc, v) => acc + v, 0) / buf.fpsSamples.length
    );
    const minFps = roundTwo(Math.min(...buf.fpsSamples));
    const maxFps = roundTwo(Math.max(...buf.fpsSamples));
    const avgFrameTimeMs =
      buf.frameTimeSamples.length > 0
        ? roundTwo(
            buf.frameTimeSamples.reduce((acc, v) => acc + v, 0) /
              buf.frameTimeSamples.length
          )
        : 0;
    const avgJsLagMs =
      buf.jsLagSamples.length > 0
        ? roundTwo(
            buf.jsLagSamples.reduce((acc, v) => acc + v, 0) / buf.jsLagSamples.length
          )
        : 0;

    const memNow = readRuntimeMemory();
    const actualDurationSec = Math.max(
      1,
      Math.round((Date.now() - buf.startedAtMs) / 1000)
    );

    const newRecord: PerformanceBenchmarkRecord = {
      id: `perf-${Date.now()}`,
      label:
        buf.phase === 'baseline'
          ? 'Baseline (Sebelum Optimasi)'
          : 'Sesudah Optimasi',
      phase: buf.phase,
      scenario: buf.scenario,
      recordedAt: formatRecordTimestamp(),
      durationSec: actualDurationSec,
      avgFps,
      minFps,
      maxFps,
      avgFrameTimeMs,
      maxFrameTimeMs: roundTwo(buf.maxFrameTimeMs),
      totalJankFrames: buf.totalJankFrames,
      avgJsLagMs,
      maxJsLagMs: roundTwo(buf.maxJsLagMs),
      maxRenderMs: roundTwo(buf.maxRenderMs),
      usedMemoryMb: memNow.usedMb,
      memorySource: memNow.source,
      platform: hardware.platform,
      deviceInfo: `${hardware.deviceModel} (${hardware.osLabel})`,
    };

    const nextRecords = [newRecord, ...recordsRef.current].slice(0, 20);
    void persistRecords(nextRecords);
  }, [hardware, persistRecords]);

  const shouldMonitor = (overlayEnabled || monitorScreenActive || isRecording) && appIsActive;

  // Loop pengukuran FPS nyata (requestAnimationFrame) + JS Event Loop Lag
  useEffect(() => {
    if (!shouldMonitor) {
      return;
    }

    let rafId = 0;
    let lagTimerId: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    let windowStart = nowHighRes();
    let prevFrameTime = windowStart;
    let frameCount = 0;
    let totalFrames = 0;
    let jankFrames = 0;
    let windowFrameDeltas: number[] = [];
    let windowMaxFrameDelta = 0;

    let expectedLagTick = nowHighRes() + LAG_SAMPLE_INTERVAL_MS;
    const scheduleLagCheck = () => {
      lagTimerId = setTimeout(() => {
        if (cancelled) return;
        const now = nowHighRes();
        const drift = Math.max(0, now - expectedLagTick);
        jsLagRef.current = roundTwo(drift);
        expectedLagTick = now + LAG_SAMPLE_INTERVAL_MS;
        scheduleLagCheck();
      }, LAG_SAMPLE_INTERVAL_MS);
    };
    scheduleLagCheck();

    const tick = (now: number) => {
      if (cancelled) return;

      const frameDelta = now - prevFrameTime;
      prevFrameTime = now;

      // Abaikan delta pertama atau spike terlalu besar akibat jeda background
      if (frameDelta > 0 && frameDelta < 2000) {
        frameCount += 1;
        totalFrames += 1;
        windowFrameDeltas.push(frameDelta);
        if (frameDelta > windowMaxFrameDelta) {
          windowMaxFrameDelta = frameDelta;
        }
        if (frameDelta > JANK_THRESHOLD_MS) {
          jankFrames += 1;
        }
      }

      const elapsedMs = now - windowStart;
      if (elapsedMs >= 1000) {
        const measuredFps = Math.min(120, Math.round((frameCount * 1000) / elapsedMs));
        const avgFrameMs =
          windowFrameDeltas.length > 0
            ? roundTwo(
                windowFrameDeltas.reduce((acc, v) => acc + v, 0) /
                  windowFrameDeltas.length
              )
            : 0;
        const maxFrameMs = roundTwo(windowMaxFrameDelta);
        const currentLagMs = jsLagRef.current;
        const memSnapshot = readRuntimeMemory();
        const renderSnapshot = renderStatsRef.current;

        setMetrics({
          fps: measuredFps,
          frameTimeMs: avgFrameMs,
          maxFrameTimeMs: maxFrameMs,
          jankFrames,
          totalFrames,
          jsEventLoopLagMs: currentLagMs,
          lastRenderDurationMs: renderSnapshot.lastDurationMs,
          maxRenderDurationMs: renderSnapshot.maxDurationMs,
          renderCount: renderSnapshot.count,
          memory: memSnapshot,
          deviceModel: hardware.deviceModel,
          osLabel: hardware.osLabel,
          deviceTotalRamGb: hardware.deviceTotalRamGb,
          isMonitorRunning: true,
        });

        // Rekam ke buffer jika sesi baseline/pasca-optimasi sedang berjalan
        const buf = recordingBufferRef.current;
        if (buf) {
          buf.fpsSamples.push(measuredFps);
          if (avgFrameMs > 0) {
            buf.frameTimeSamples.push(avgFrameMs);
          }
          if (maxFrameMs > buf.maxFrameTimeMs) {
            buf.maxFrameTimeMs = maxFrameMs;
          }
          buf.totalJankFrames = jankFrames;
          buf.jsLagSamples.push(currentLagMs);
          if (currentLagMs > buf.maxJsLagMs) {
            buf.maxJsLagMs = currentLagMs;
          }
          if (renderSnapshot.maxDurationMs > buf.maxRenderMs) {
            buf.maxRenderMs = renderSnapshot.maxDurationMs;
          }

          const elapsedSec = Math.floor((Date.now() - buf.startedAtMs) / 1000);
          const remaining = Math.max(0, buf.durationSec - elapsedSec);
          setRecordingRemainingSec(remaining);

          if (elapsedSec >= buf.durationSec) {
            finalizeRecording();
          }
        }

        // Reset jendela 1 detik
        windowStart = now;
        frameCount = 0;
        windowFrameDeltas = [];
        windowMaxFrameDelta = 0;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (lagTimerId) {
        clearTimeout(lagTimerId);
        lagTimerId = null;
      }
    };
  }, [finalizeRecording, hardware, shouldMonitor]);

  // Bebaskan buffer sampel perekaman jika provider unmount
  useEffect(() => {
    return () => {
      recordingBufferRef.current = null;
    };
  }, []);

  const startRecording = useCallback(
    (params: { phase: PerformancePhase; scenario: string; durationSec?: number }) => {
      const durationSec = params.durationSec ?? 10;
      renderStatsRef.current.maxDurationMs = 0;
      recordingBufferRef.current = {
        phase: params.phase,
        scenario: params.scenario,
        durationSec,
        startedAtMs: Date.now(),
        fpsSamples: [],
        frameTimeSamples: [],
        maxFrameTimeMs: 0,
        totalJankFrames: 0,
        jsLagSamples: [],
        maxJsLagMs: 0,
        maxRenderMs: 0,
      };
      setRecordingPhase(params.phase);
      setRecordingScenario(params.scenario);
      setRecordingRemainingSec(durationSec);
      setIsRecording(true);
    },
    []
  );

  const stopRecordingNow = useCallback(() => {
    finalizeRecording();
  }, [finalizeRecording]);

  const deleteRecord = useCallback(
    async (id: string) => {
      const next = recordsRef.current.filter((r) => r.id !== id);
      await persistRecords(next);
    },
    [persistRecords]
  );

  const clearRecords = useCallback(async () => {
    await persistRecords([]);
  }, [persistRecords]);

  const recordProfilerRender = useCallback(
    (
      _id: string,
      _phase: 'mount' | 'update' | 'nested-update',
      actualDuration: number
    ) => {
      const rounded = roundTwo(actualDuration);
      renderStatsRef.current.count += 1;
      renderStatsRef.current.lastDurationMs = rounded;
      if (rounded > renderStatsRef.current.maxDurationMs) {
        renderStatsRef.current.maxDurationMs = rounded;
      }
    },
    []
  );

  const effectiveMetrics = useMemo<PerformanceLiveMetrics>(
    () => (shouldMonitor ? metrics : { ...metrics, isMonitorRunning: false }),
    [shouldMonitor, metrics]
  );

  const value = useMemo<PerformanceContextValue>(
    () => ({
      metrics: effectiveMetrics,
      overlayEnabled,
      setOverlayEnabled,
      setMonitorScreenActive,
      isRecording,
      recordingRemainingSec,
      recordingPhase,
      recordingScenario,
      startRecording,
      stopRecordingNow,
      records,
      deleteRecord,
      clearRecords,
      recordProfilerRender,
    }),
    [
      effectiveMetrics,
      overlayEnabled,
      isRecording,
      recordingRemainingSec,
      recordingPhase,
      recordingScenario,
      startRecording,
      stopRecordingNow,
      records,
      deleteRecord,
      clearRecords,
      recordProfilerRender,
    ]
  );

  return (
    <PerformanceRecorderContext.Provider value={recordProfilerRender}>
      <PerformanceContext.Provider value={value}>{children}</PerformanceContext.Provider>
    </PerformanceRecorderContext.Provider>
  );
}

export function usePerformanceRecorder(): PerformanceContextValue['recordProfilerRender'] {
  const fn = useContext(PerformanceRecorderContext);
  if (!fn) {
    throw new Error('usePerformanceRecorder harus dipanggil di dalam <PerformanceProvider>.');
  }
  return fn;
}

export function usePerformance(): PerformanceContextValue {
  const ctx = useContext(PerformanceContext);
  if (!ctx) {
    throw new Error('usePerformance harus dipanggil di dalam <PerformanceProvider>.');
  }
  return ctx;
}
