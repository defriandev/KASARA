# Desain UI/UX & Spesifikasi Wireframe — KASARA V1.0

Dokumen ini adalah hasil **Phase 2 — Design** untuk KASARA. Seluruh komponen, palet warna, tipografi, dan tata letak mengikuti identitas visual di PRD dan dioptimalkan untuk **iPhone Safari (`375px–430px`)**.

---

## 1. Design System Tokens (`src/styles/tokens.css`)

```css
:root {
  /* Brand & Semantic Colors */
  --color-primary: #142D4E;
  --color-primary-hover: #0F233D;
  --color-secondary: #3975D7;
  --color-secondary-soft: #EEF4FD;
  --color-bg: #F6F8FB;
  --color-surface: #FFFFFF;
  --color-text-primary: #172638;
  --color-text-secondary: #8491A2;
  --color-success: #169B62;
  --color-success-soft: #E9F7F1;
  --color-danger: #DC5353;
  --color-danger-soft: #FCEEEE;
  --color-border: #E5EAF0;

  /* Typography */
  --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --fw-regular: 400;
  --fw-medium: 500;
  --fw-semibold: 600;
  --fw-bold: 700;

  /* Radii & Shadows */
  --radius-sm: 10px;
  --radius-md: 14px;
  --radius-lg: 18px;
  --radius-pill: 9999px;
  --shadow-card: 0 2px 10px rgba(20, 45, 78, 0.05);
  --shadow-nav: 0 -2px 12px rgba(20, 45, 78, 0.06);

  /* Layout & Touch Targets */
  --app-max-width: 430px;
  --touch-min: 44px;
  --space-xs: 4px;
  --space-sm: 8px;
  --space-md: 16px;
  --space-lg: 24px;
}
```

### Aturan Tipografi & Nominal
- **Heading**: `font-weight: 600` atau `700`, `color: var(--color-text-primary)`.
- **Body**: `font-weight: 400` atau `500`, ukuran `14px–16px`.
- **Input di iPhone Safari**: minimal `font-size: 16px` agar iOS Safari **tidak melakukan auto-zoom** ketika user mengetuk field input!
- **Semua angka nominal Rupiah & persentase**: wajib memakai `font-variant-numeric: tabular-nums;` agar kolom angka sejajar rapi.

---

## 2. Aturan Mobile Ergonomics (iPhone 375px–430px)

1. **Touch Target >= 44px**: Setiap tombol, tab bottom navigation, item filter, tombol tutup modal, dan baris transaksi yang bisa diklik minimal memiliki tinggi/area sentuh `44px x 44px`.
2. **Safe Area**:
   - Header memperhitungkan `env(safe-area-inset-top)` untuk mode PWA standalone di iPhone ber-notch / Dynamic Island.
   - Bottom Navigation memperhitungkan `env(safe-area-inset-bottom)` agar tidak bertabrakan dengan home indicator iOS.
3. **Virtual Keyboard**:
   - Halaman form (`Login`, `Register`, `Add Income`, `Add Expense`, `Review Scanner`) menyembunyikan Bottom Navigation atau memberi ruang scroll cukup agar tombol Submit tetap dapat dijangkau saat keyboard virtual muncul.
   - Field nominal memakai `inputMode="numeric"` agar iPhone langsung memunculkan keypad angka.

---

## 3. Struktur & Wireframe 8 Halaman V1

### Halaman 1 & 2: Authentication (`Login` & `Register`)
- **Tujuan**: Autentikasi cepat dengan email & password (minimal 6 karakter).
- **Hierarki Visual**:
  1. Logo & wordmark **KASARA** + tagline *"Kelola Keuangan, Kendalikan Masa Depan."*
  2. Card putih (`--color-surface`, border `--color-border`) berisi form:
     - Email (`type="email"`, `autoComplete="email"`)
     - Password (`type="password"`, min 6 karakter, toggle lihat/sembunyikan password dengan area sentuh `44px`)
     - Pada Register: Konfirmasi Password + info konfirmasi email sesuai konfigurasi Supabase.
  3. Tombol CTA utama penuh (`height: 48px`, background `--color-primary`).
  4. Tautan pindah antar halaman (`Belum punya akun? Daftar` / `Sudah punya akun? Masuk`).
  5. **Tidak ada** link *Lupa Password* (out of scope V1).
- **State Error**: Banner inline berlatar `--color-danger-soft` dengan pesan jelas (misal: *"Email atau password salah."*, *"Password minimal 6 karakter."*).

---

### Halaman 3: Dashboard (`Home`)
Mengikuti urutan hierarki Section 11 PRD:
1. **App Header**: Logo ringkas `KASARA` di kiri, badge status/akun ringkas di kanan.
2. **User Greeting**: Sapaan personal ringkas (misal: *"Halo, Defrian"* dari prefix email / profil) + subjudul periode aktif.
3. **Month Selector**: Pill pemilih bulan (`< Desember 2026 >`) dengan tombol prev/next `44px x 44px`.
4. **Balance Card** (Kartu Utama `#142D4E` dengan teks putih, atau aksen warning jelas saat negatif):
   - Label: `Sisa Uang Bulan Ini`
   - Nominal besar (`28px–32px`, `fw-bold`, `tabular-nums`), misal `Rp 4.250.000` atau `-Rp 250.000` (berwarna merah lembut/danger badge bila negatif).
   - Badge **Persentase Sisa Uang**: misal `65% tersisa` (atau `0% — Belum ada pemasukan` jika `Total Income === 0`, tanpa `NaN`/`Infinity`).
   - **Progress Bar Penggunaan Uang**:
     - Track putih transparan / `--color-border`, fill menunjukkan rasio pengeluaran terhadap pemasukan (`0%–100%` ter-clamp).
     - Warna bar: `--color-success` (< 75%), kuning/peringatan (`75%–99%`), `--color-danger` (>= 100% atau income 0 dengan pengeluaran > 0).
5. **Income & Expense Summary** (2 kartu sejajar grid 2 kolom):
   - **Total Pemasukan**: ikon panah masuk `--color-success`, nominal hijau/gelap `tabular-nums`.
   - **Total Pengeluaran**: ikon panah keluar `--color-danger`, nominal merah/gelap `tabular-nums`.
6. **Add Transaction Action** (2 tombol aksi cepat di atas/bawah summary):
   - `+ Pemasukan` (outline/soft success atau secondary)
   - `+ Pengeluaran` (primary/secondary)
   - Opsi cepat ke `Scan Struk` sudah selalu tersedia di Bottom Navigation (`Scan`).
7. **Recent Transactions**:
   - Header section: `Transaksi Terbaru` + link `Lihat Semua` -> `/history`.
   - Menampilkan maks 5 transaksi terbaru pada bulan terpilih (gabungan income & expense).
   - Setiap item: ikon kategori/tipe, deskripsi, tanggal (`29 Des 2026`), badge kategori (untuk expense), dan nominal `+Rp ...` (`--color-success`) atau `-Rp ...` (`--color-danger`).
   - **Empty State**: Ilustrasi ikon + pesan *"Belum ada transaksi di bulan ini"* + tombol ajakan catat transaksi pertama.
8. **Bottom Navigation**: `Home` (aktif) | `Scan` | `History` | `Settings`.

---

### Halaman 4: Add Income
- **Header**: Tombol kembali (`44px`) + judul `Tambah Pemasukan`.
- **Form Fields**:
  1. `Nominal (Rp)` — `inputMode="numeric"`, format preview ribuan saat mengetik, wajib `> 0` integer.
  2. `Keterangan` — teks singkat (misal `Gaji Bulanan`, `Freelance`, maks 200 karakter).
  3. `Tanggal Transaksi` — `type="date"`, nilai default otomatis tanggal hari ini zona waktu `Asia/Jakarta`.
- **CTA**: Tombol `Simpan Pemasukan` (`height: 48px`, loading spinner saat submit).

---

### Halaman 5: Add Expense
- **Header**: Tombol kembali (`44px`) + judul `Tambah Pengeluaran`.
- **Form Fields**:
  1. `Nominal (Rp)` — `inputMode="numeric"`, wajib `> 0` integer.
  2. `Keterangan` — nama item/toko (misal `Kopi Kenangan`, maks 200 karakter).
  3. `Kategori` — chip/pill atau select 7 kategori wajib:
     `Makanan`, `Transportasi`, `Belanja`, `Tagihan`, `Kesehatan`, `Hiburan`, `Lainnya`.
  4. `Tanggal Transaksi` — `type="date"`, default hari ini `Asia/Jakarta`.
- **CTA**: Tombol `Simpan Pengeluaran` (`height: 48px`).

---

### Halaman 6: AI Receipt Scanner (`Scan`)
Memiliki 3 state UI yang jelas:
1. **State 1 — Pilih / Ambil Foto**:
   - Info kuota harian (misal `Sisa kuota scan hari ini: 10/10`).
   - Area unggah besar & ramah jari: tombol `Ambil Foto Struk` / `Pilih dari Galeri` (`<input type="file" accept="image/*" />`).
   - Catatan privasi: *"Foto hanya diproses sementara untuk ekstraksi teks dan tidak disimpan permanen."*
2. **State 2 — Memproses AI**:
   - Thumbnail preview lokal sementara + indikator loading *"Membaca struk dengan AI..."* (tombol terkunci agar tidak double-submit).
3. **State 3 — Form Pemeriksaan Hasil AI (Wajib sebelum simpan)**:
   - Banner info: *"Periksa kembali hasil pembacaan AI sebelum menyimpan."*
   - Form yang dapat diedit penuh:
     - `Nama Toko / Keterangan`
     - `Total Pembayaran (Rp)`
     - `Tanggal Transaksi`
     - `Kategori` (7 pilihan enum V1)
   - Dua aksi: `Ulangi Foto` (sekunder) dan `Setujui & Simpan` (utama).

---

### Halaman 7: Transaction History (`History`)
- **Kontrol Atas**:
  - **Month Selector** (konsisten dengan Dashboard).
  - **Filter Tanggal**: Input tanggal (`Semua tanggal` atau pilih tanggal spesifik di bulan terpilih) + tombol `Reset Filter`.
- **Daftar Transaksi**:
  - Dikelompokkan atau diurutkan berdasarkan `transaction_date DESC, created_at DESC`.
  - Mengetuk baris transaksi membuka **Modal / Bottom Sheet Detail Transaksi**:
    - Tipe (`Pemasukan` / `Pengeluaran`), Nominal, Keterangan, Kategori (jika pengeluaran), Tanggal transaksi, Waktu dicatat.
    - Tombol **Hapus Transaksi** (`--color-danger`), tanpa tombol Edit (out of scope V1).
- **Konfirmasi Hapus**:
  - Menekan `Hapus` memunculkan dialog konfirmasi (*"Hapus transaksi ini? Tindakan ini tidak dapat dibatalkan."* + tombol `Batal` dan `Ya, Hapus`).

---

### Halaman 8: Settings (`Settings`)
- **Kartu Profil Akun**: Email pengguna aktif & info status sesi.
- **Informasi Kuota AI Scanner**: Info batas pemakaian harian.
- **Panduan Add to Home Screen (iPhone Safari)**:
  - Langkah singkat: Ketuk ikon `Share` di Safari -> Pilih `Add to Home Screen` -> Ketuk `Add`.
- **Tentang KASARA**: Nama produk, tagline, versi V1.0, zona waktu `Asia/Jakarta`, mata uang `IDR`.
- **Tombol Keluar (Logout)**: Dengan dialog konfirmasi sederhana sebelum memanggil `supabase.auth.signOut()`.

---

## 4. Preview Wireframe Interaktif

Untuk melihat visualisasi layout semua 8 halaman pada ukuran layar iPhone (`375px`, `390px`, `430px`), buka file statis:
- [docs/wireframes/index.html](wireframes/index.html)
