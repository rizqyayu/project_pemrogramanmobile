# Dokumentasi Monitoring Performa Aplikasi EduStock (Task 1)

Dokumen ini merangkum analisis performa awal, implementasi alat monitoring FPS/CPU/RAM, pencatatan data baseline sebelum optimasi, serta panduan pengukuran ulang setelah optimasi pada proyek **EduStockApp**.

---

## 1. Profil Teknologi & Struktur Proyek

Berdasarkan `package.json` dan `app.json`:
- **Framework**: React Native `0.88.1` dengan Expo SDK `58` (`expo ^58.0.22`)
- **Bahasa**: TypeScript `~6.0.3`
- **Navigasi**: Expo Router `~58.0.29` (Stack Navigator di `src/app/_layout.tsx`)
- **State & Storage**:
  - React Context API (`AuthContext`, `AppStateContext`, `PerformanceContext`)
  - Shared Store (`src/services/inventoryStore.ts`)
  - `expo-secure-store` (token & sesi) + `@react-native-async-storage/async-storage` (preferensi, profil, lifecycle, benchmark performa)
- **Backend & Fitur Perangkat**: Supabase (`@supabase/supabase-js`), NetInfo, `expo-camera`, `expo-location`, `expo-device`, `react-native-webview` (peta Leaflet/OSM), dan React Compiler (`"reactCompiler": true` di `app.json`).

---

## 2. Analisis Performa Aplikasi Saat Ini (Temuan Audit Kode)

Berikut titik-titik potensi bottleneck yang ditemukan secara langsung pada kode sumber saat ini (sebelum dilakukan optimasi):

1. **`src/app/dashboard.tsx` (~4.960 baris, komponen monolitik)**
   - Menyatukan seluruh tampilan dashboard dan 8 `Modal` inline (`stokModal`, `koreksiModal`, `usersModal`, `warehouseModal`, `approvalModal`, `mutasiModal`, `laporanModal`, `menuModal`) di dalam satu komponen `DashboardScreen`.
   - Perubahan state lokal (misalnya input catatan atau filter modal) menyebabkan re-evaluasi seluruh komponen dashboard.
   - Daftar `alertItems.map(...)`, `scopedTransaksiList.map(...)`, dan `presensiLogs.slice(0, 3).map(...)` dirender langsung dengan `.map()` di dalam `ScrollView` tanpa virtualisasi.
   - Penghitungan `countMutasiMasuk` dan `countMutasiKeluar` (`.filter()`) serta `koreksiList.filter(...)` berjalan pada setiap siklus render.

2. **`src/app/barang.tsx` (~1.849 baris)**
   - `FlatList` katalog barang belum menggunakan `React.memo` pada item card (`renderItem`), serta belum mengatur properti optimasi daftar seperti `initialNumToRender`, `maxToRenderPerBatch`, `windowSize`, atau `removeClippedSubviews`.
   - Thumbnail produk menggunakan komponen `<Image>` standar `react-native` dari URL eksternal alih-alih `expo-image` (yang sudah terpasang di `package.json`) sehingga caching gambar disk/memori belum optimal saat scrolling cepat.
   - Pencarian `searchQuery` memicu penyaringan array pada setiap ketukan huruf tanpa debounce, dan `countAman`, `countMenipis`, `countHabis` memanggil `.filter()` terpisah sebanyak 3 kali pada setiap render.

3. **`src/app/lokasi.tsx` (~1.425 baris)**
   - Memuat `WebView` untuk peta interaktif Leaflet/OSM bersamaan dengan pelacakan GPS (`watchPositionAsync` dengan interval default `2000ms`), yang berpotensi meningkatkan penggunaan CPU dan memori saat mode live tracking aktif.
   - Masih memanggil `getSavedSession()` via `useEffect` di halaman, sama seperti `src/app/scanner.tsx`, alih-alih membaca konteks `useAuth()` yang sudah terhidrasi.

---

## 3. Implementasi Monitoring Performa (FPS, CPU, RAM)

Monitoring dibangun secara non-intrusif di:
- `src/services/performanceMonitor.ts`
- `src/contexts/PerformanceContext.tsx`
- `src/components/PerformanceOverlay.tsx`
- `src/app/performance.tsx`
- Integrasi `React.Profiler` & `<PerformanceOverlay />` di `src/app/_layout.tsx`

### A. Metode Pengukuran per Metrik (Tanpa Data Palsu)

| Metrik | Metode Pengukuran di Proyek | Sumber / Keterangan |
|---|---|---|
| **FPS (Frames Per Second)** | **Langsung (Real-time)** | Loop `requestAnimationFrame` + `performance.now()` per jendela 1 detik menghasilkan **FPS**, **Avg Frame Time (ms)**, **Max Frame Time (ms)**, dan **Jank Frames** (`> 22ms`). |
| **JS Thread / CPU Load** | **Indikator JS Langsung + Profiler Eksternal** | Dalam runtime JS Expo (tanpa modul native khusus), persentase CPU OS tidak dapat dibaca langsung. Aplikasi mengukur **JS Event Loop Lag (ms)** (drift timer 500ms) dan **React Render Duration (ms)** via `React.Profiler`. Untuk **% CPU proses OS**, gunakan **Android Studio CPU Profiler**, **Xcode Instruments**, atau **React Native DevTools**. |
| **RAM / Memory** | **Runtime API (jika tersedia) + Profiler Eksternal** | Membaca `performance.memory` (`usedJSHeapSize`, `totalJSHeapSize`, `jsHeapSizeLimit`) pada Web/Chromium atau `HermesInternal.getRuntimeProperties()` jika terekspos. Jika runtime tidak mengekspos penggunaan heap secara langsung (misalnya Expo Go standar), UI menampilkan status **"Membutuhkan Profiler"** dan informasi kapasitas RAM fisik perangkat (`expo-device`), bukan angka simulasi. |

### B. Hemat Resource Saat Tidak Digunakan
Loop `requestAnimationFrame` dan timer `JS Event Loop Lag` **hanya aktif** ketika:
1. Pengguna membuka halaman **Monitor Performa** (`/performance`), **atau**
2. Pengguna mengaktifkan **Overlay FPS Mini**, **atau**
3. Sesi **Rekam Sampel Baseline / Pasca Optimasi** sedang berjalan (dan otomatis jeda saat aplikasi masuk `background`).

---

## 4. Data Baseline Sebelum Optimasi

> **Catatan Kejujuran Data:** File kode dan dokumentasi ini tidak menyertakan angka pengukuran palsu. Nilai baseline harus direkam langsung pada perangkat target menggunakan fitur **Rekam Sampel** di `/performance` serta tools profiler eksternal.

### A. Cara Mengisi Data Baseline Nyata
1. Jalankan aplikasi: `npx expo start`.
2. Login dan buka **Menu → Monitor Performa (FPS, CPU, RAM)** (atau **Settings → Monitor Performa**).
3. Aktifkan **Overlay FPS Mini** agar FPS terlihat di atas layar.
4. Pilih Fase: **`Baseline (Sebelum)`**, pilih Skenario Uji, lalu tekan **Mulai Rekam Baseline (10s)**.
5. Segera lakukan skenario uji (scroll/buka modal/navigasi) selama 10 detik. Hasil nyata tersimpan otomatis ke `AsyncStorage` dan dapat dilihat di bagian **Riwayat Pengukuran** atau tombol **Lihat Ringkasan Laporan Markdown**.
6. Catat juga angka **CPU (%)** dan **Total RAM Proses (MB)** dari Android Studio Profiler / Xcode Instruments / Chrome DevTools pada tabel di bawah ini.

### B. Tabel Pencatatan Baseline (Sebelum Optimasi)

| Skenario Uji | Avg FPS | Min FPS | Avg Frame Time (ms) | Jank (&gt;22ms) | Avg JS Lag (ms) | Max Render (ms) | CPU % *(Profiler)* | RAM Proses / JS Heap *(Profiler / Web)* | Perangkat & OS |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 1. Dashboard & Modal (Scroll + buka modal Mutasi/Laporan) | _diisi dari hasil rekam_ | _diisi_ | _diisi_ | _diisi_ | _diisi_ | _diisi_ | _diisi dari Profiler_ | _diisi dari Profiler_ | _otomatis tercatat di app_ |
| 2. Scroll Katalog Barang (Search + scroll daftar `barang.tsx`) | _diisi dari hasil rekam_ | _diisi_ | _diisi_ | _diisi_ | _diisi_ | _diisi_ | _diisi dari Profiler_ | _diisi dari Profiler_ | _otomatis tercatat di app_ |
| 3. Lokasi & Maps WebView (`lokasi.tsx` + Live Tracking) | _diisi dari hasil rekam_ | _diisi_ | _diisi_ | _diisi_ | _diisi_ | _diisi_ | _diisi dari Profiler_ | _diisi dari Profiler_ | _otomatis tercatat di app_ |
| 4. Transaksi & Navigasi (Bolak-balik antar route Stack) | _diisi dari hasil rekam_ | _diisi_ | _diisi_ | _diisi_ | _diisi_ | _diisi_ | _diisi dari Profiler_ | _diisi dari Profiler_ | _otomatis tercatat di app_ |

---

## 5. Panduan Pengukuran Ulang (Setelah Optimasi)

Gunakan protokol yang **sama persis** sebelum dan sesudah melakukan optimasi agar perbandingan adil (apple-to-apple):

1. **Samakan Perangkat & Kondisi Uji**
   - Gunakan perangkat fisik/emulator yang sama, mode build yang sama (Development vs Production/Preview), dan kondisi jaringan yang sama.
2. **Ulangi 4 Skenario dengan Fase `Sesudah Optimasi`**
   - Buka **Monitor Performa** (`/performance`).
   - Pilih Fase: **`Sesudah Optimasi`**.
   - Pilih Skenario yang sama (`Dashboard & Modal`, `Scroll Katalog Barang`, `Lokasi & Maps WebView`, `Transaksi & Navigasi`) dengan durasi yang sama (`10 Detik`).
   - Tekan **Mulai Rekam Pasca Optimasi (10s)** dan ulangi pola interaksi yang sama.
3. **Cek Perbandingan Otomatis di Aplikasi**
   - Setelah minimal 1 rekaman `Baseline` dan 1 rekaman `Sesudah Optimasi` tersimpan, kartu **Perbandingan Terbaru (Baseline vs Optimasi)** di `/performance` otomatis menghitung:
     - `Delta Avg FPS` (positif = lebih mulus)
     - `Delta Frame Time (ms)` (negatif = render frame lebih cepat)
     - `Delta Jank` (negatif = frame patah-patah berkurang)
   - Tekan **Lihat Ringkasan Laporan Markdown** untuk menyalin tabel hasil pengukuran lengkap.

---

## 6. Panduan Tools Profiling Eksternal (CPU & RAM Native)

Untuk metrik OS yang tidak dapat dibaca langsung oleh JS runtime (`CPU %` proses dan `RAM` native total):

1. **React Native DevTools (Direkomendasikan untuk Expo SDK 58)**
   - Jalankan `npx expo start`, lalu tekan tombol **`j`** pada terminal Metro untuk membuka React Native DevTools.
   - Buka tab **Performance** untuk merekam flamechart JS thread & React commit timing.
   - Buka tab **Memory** untuk mengambil *Heap Snapshot* dan memantau alokasi memori JS.
2. **Android Studio Profiler (Perangkat / Emulator Android)**
   - Jalankan build Android / Expo Go di perangkat dengan USB Debugging aktif.
   - Di Android Studio, buka **View → Tool Windows → Profiler** → pilih proses aplikasi (`host.exp.exponent` untuk Expo Go atau package name app).
   - Catat grafik **CPU (%)**, **Memory (MB: Java/Native/Graphics/Code)** saat menjalankan 4 skenario uji.
3. **Xcode Instruments (Perangkat / Simulator iOS)**
   - Buka **Xcode → Open Developer Tool → Instruments**.
   - Pilih template **Time Profiler** (untuk CPU %) dan **Allocations / Leaks** (untuk RAM / Memory).
4. **Chrome / Edge DevTools (Platform Web: `npx expo start --web`)**
   - Buka DevTools (`F12`) → tab **Performance** (centang *Memory*) dan **Performance Monitor** (`Ctrl+Shift+P` → *Show Performance Monitor*) untuk melihat CPU usage, JS heap size, dan FPS secara bersamaan.
