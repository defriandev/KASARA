# Arsitektur Aplikasi — KASARA V1.0

Dokumen ini merupakan rancangan teknis final untuk Phase 1 — Product Foundation sebelum masuk ke implementasi Frontend (Phase 3), Backend (Phase 4), AI Scanner (Phase 5), dan PWA (Phase 6).

---

## 1. Keputusan Stack & Dependensi Minimal

Sesuai PRD (Section 8) dan keputusan pengembangan:

| Lapisan | Pilihan Teknologi | Alasan Teknis |
|---|---|---|
| **Build Tool** | Vite (JavaScript) | Ringan, fast HMR, integrasi PWA standar, tanpa overhead TypeScript/SSR yang tidak diminta. |
| **UI Library** | React 18/19 (JavaScript) | Sesuai PRD, ekosistem stabil, mudah dirawat oleh developer pemula–menengah. |
| **Styling** | Pure CSS + CSS Variables | Zero CSS framework bloat, kontrol penuh terhadap token warna `#142D4E`, `tabular-nums`, dan iOS safe-area. |
| **Routing** | `react-router-dom` | Routing SPA standar untuk 8 halaman V1 + ProtectedRoute. |
| **Icons** | `lucide-react` | Ikon outline konsisten sesuai Section 5 Design System. |
| **BaaS Client** | `@supabase/supabase-js` | Auth session management, RLS-secured PostgreSQL queries, Edge Function invocation. |
| **PWA** | `vite-plugin-pwa` (atau manifest + minimal SW) | Menghasilkan `manifest.webmanifest`, ikon, dan konfigurasi installable tanpa offline transaction cache (sesuai out-of-scope V1). |
| **Server-Side AI** | Supabase Edge Function (Deno) + Anthropic Claude API | Memastikan `ANTHROPIC_API_KEY` tetap berada di server dan file gambar tidak disimpan permanen. |

> **Catatan dependensi**: Tidak menambahkan library UI (MUI, Chakra, AntD), state manager eksternal (Redux/Zustand), atau charting library di V1 karena tidak dibutuhkan oleh PRD.

---

## 2. Rencana Struktur Direktori Target (Phase 3–6)

```text
KASARA/
├── .env.example
├── .gitignore
├── index.html                        # Meta viewport-fit=cover, Apple PWA tags, font Inter
├── package.json
├── vite.config.js                    # Vite + PWA manifest configuration
├── public/
│   ├── icons/
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   └── apple-touch-icon.png      # 180x180 wajib untuk iPhone Home Screen
│   └── favicon.svg
├── docs/
│   ├── PRD_FINAL.md
│   ├── ARCHITECTURE.md
│   ├── UI_UX_DESIGN.md
│   └── wireframes/
│       └── index.html
├── supabase/
│   ├── migrations/
│   │   └── 001_initial_schema.sql
│   ├── tests/
│   │   └── verify_schema_and_rls.sql
│   └── functions/
│       └── scan-receipt/
│           └── index.ts              # Edge Function Deno untuk Claude Receipt Scanner
└── src/
    ├── main.jsx
    ├── App.jsx                       # Router + AuthProvider
    ├── styles/
    │   ├── tokens.css                # Brand palette, spacing, radius, shadows, typography
    │   ├── global.css                # Reset, tabular-nums, safe-area, touch targets >= 44px
    │   └── components.css            # Reusable cards, buttons, inputs, modal, bottom nav
    ├── lib/
    │   ├── supabase.js               # Inisialisasi createClient(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)
    │   ├── finance.js                # Kalkulasi saldo, persentase, progress bar (anti-NaN/Infinity)
    │   ├── date.js                   # Helper Asia/Jakarta (todayJakarta, getMonthRange)
    │   ├── currency.js               # Format & parser IDR integer (Intl.NumberFormat id-ID)
    │   └── constants.js              # Daftar 7 kategori pengeluaran, batas ukuran gambar
    ├── context/
    │   └── AuthContext.jsx           # Session listener, login, register, logout
    ├── hooks/
    │   ├── useMonthlyTransactions.js # Fetch incomes + expenses berdasarkan bulan Asia/Jakarta
    │   └── useReceiptScanner.js      # Kompresi client-side ringan & invoke Edge Function
    ├── components/
    │   ├── layout/
    │   │   ├── AppShell.jsx          # Header + content container + BottomNav
    │   │   └── BottomNav.jsx         # Home, Scan, History, Settings
    │   ├── ui/
    │   │   ├── Button.jsx
    │   │   ├── Card.jsx
    │   │   ├── Input.jsx
    │   │   ├── ConfirmDialog.jsx     # Konfirmasi hapus transaksi & logout
    │   │   ├── MonthSelector.jsx
    │   │   └── EmptyState.jsx
    │   └── transactions/
    │       ├── BalanceCard.jsx
    │       ├── TransactionItem.jsx
    │       └── TransactionDetailModal.jsx
    └── pages/
        ├── LoginPage.jsx
        ├── RegisterPage.jsx
        ├── DashboardPage.jsx
        ├── AddIncomePage.jsx
        ├── AddExpensePage.jsx
        ├── ReceiptScannerPage.jsx
        ├── HistoryPage.jsx
        └── SettingsPage.jsx
```

---

## 3. Arsitektur Data & Keamanan (Supabase + RLS)

### 3.1 Model Data
1. **`public.profiles`**:
   - Terhubung `1:1` dengan `auth.users(id)` (`ON DELETE CASCADE`).
   - Diisi otomatis oleh database trigger `on_auth_user_created` saat user mendaftar agar frontend tidak perlu mengelola pembuatan profile manual.
2. **`public.incomes`**:
   - Menyimpan pemasukan (`amount BIGINT CHECK (amount > 0)`, `description`, `transaction_date DATE`).
3. **`public.expenses`**:
   - Menyimpan pengeluaran (`amount BIGINT CHECK (amount > 0)`, `description`, `category` terbatas 7 nilai valid via `CHECK`, `transaction_date DATE`).
4. **`public.receipt_scan_logs`**:
   - Tabel pendukung keamanan/kuota untuk memenuhi **PRD Section 6.6 & 13** (*batas penggunaan API dan rate limiting/kuota scan*).
   - Hanya dapat dibaca (`SELECT`) oleh pemilik `user_id = auth.uid()`, sedangkan `INSERT` dan `UPDATE` dilakukan eksklusif oleh Edge Function menggunakan `service_role` agar kuota tidak dapat dimanipulasi dari browser.

### 3.2 Prinsip Least-Privilege RLS
- `RLS` aktif pada seluruh tabel publik (`profiles`, `incomes`, `expenses`, `receipt_scan_logs`).
- Role `anon` dicabut aksesnya (`REVOKE ALL`) pada tabel pengguna.
- Role `authenticated` **hanya** mendapat hak:
  - `profiles`: `SELECT` milik sendiri.
  - `incomes`: `SELECT`, `INSERT`, `DELETE` milik sendiri (`UPDATE` tidak diizinkan karena edit transaksi out of scope V1).
  - `expenses`: `SELECT`, `INSERT`, `DELETE` milik sendiri (`UPDATE` tidak diizinkan di V1).
  - `receipt_scan_logs`: `SELECT` milik sendiri (untuk info kuota scan di halaman Scanner/Settings bila diperlukan).

---

## 4. Strategi Zona Waktu (`Asia/Jakarta`) & Presisi Rupiah

### 4.1 Zona Waktu `Asia/Jakarta`
Kesalahan klasik web app adalah memakai `new Date().toISOString().slice(0, 10)`, yang menghasilkan tanggal UTC. Antara pukul `00:00–06:59 WIB`, tanggal UTC masih kemarin!

Aturan di `src/lib/date.js`:
- **Tanggal hari ini**: selalu gunakan `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())` yang menghasilkan format `YYYY-MM-DD` akurat untuk WIB.
- **Bulan berjalan**: diambil dari `YYYY-MM` hasil formatter `Asia/Jakarta` di atas.
- **Rentang query bulanan**:
  - Jika bulan terpilih adalah `YYYY-MM`, maka batas awal = `YYYY-MM-01` (`gte`) dan batas akhir eksklusif = tanggal 1 bulan berikutnya (`lt`), misal `2026-12-01` s.d. `< 2027-01-01`.
  - Karena `transaction_date` bertipe PostgreSQL `DATE` (tanpa komponen jam/timezone), filter `>= startDate AND < nextMonthStartDate` 100% deterministik dan tidak bocor ke bulan sebelum/sesudahnya.

### 4.2 Presisi Nominal Rupiah (Non-Float)
- Database menyimpan nominal dalam `BIGINT` (satuan penuh Rupiah, tanpa sen).
- Di JavaScript, nilai Rupiah hingga `9.007.199.254.740.991` (~9 kuadriliun Rupiah) aman menggunakan `Number.isSafeInteger()`.
- Input user wajib dibersihkan dari pemisah ribuan (titik/koma/spasi), divalidasi sebagai integer positif `> 0`, dan ditolak jika mengandung angka pecahan desimal.
- Semua penjumlahan pada `src/lib/finance.js` menggunakan integer arithmetic murni, lalu diformat saat render menggunakan `Intl.NumberFormat('id-ID')`.

---

## 5. Alur Arsitektur AI Receipt Scanner (Phase 5)

```text
[iPhone Safari / Browser]
   │ 1. User pilih / foto struk (<input accept="image/*">)
   │ 2. Client validasi tipe (JPEG/PNG/WEBP) & resize/kompres jika > 1.5 MB (batas keras 5 MB)
   │ 3. POST ke Supabase Edge Function `/functions/v1/scan-receipt` + Bearer JWT
   ▼
[Supabase Edge Function: scan-receipt]
   │ 4. Verifikasi JWT user via `supabase.auth.getUser(token)` -> tolak 401 jika tidak valid
   │ 5. Cek kuota scan harian user di `receipt_scan_logs` (misal maks 10 scan sukses/hari) -> tolak 429 jika melewati batas
   │ 6. Validasi ukuran byte & magic bytes gambar (JPEG/PNG/WEBP) -> tolak 400 jika tidak valid
   │ 7. Catat log status `processing` via `service_role`
   │ 8. `try {`
   │       Konversi buffer memory -> base64, panggil Claude Messages API (ANTHROPIC_API_KEY dari Deno.env)
   │       Parse & sanitasi JSON: { merchant_name, total_amount (int > 0), transaction_date (YYYY-MM-DD), category (7 enum) }
   │       Update log status `success` (atau `failed`)
   │    `} finally {`
   │       Kosongkan/hapus referensi buffer sementara / file temp jika ada
   │    `}`
   ▼
[Browser — Halaman Review AI]
   │ 9. Tampilkan hasil ekstraksi di form yang dapat diedit pengguna
   │ 10. User memeriksa, memperbaiki jika ada salah baca, lalu klik "Simpan Pengeluaran"
   ▼
[PostgreSQL `public.expenses` via RLS]
```

**Keamanan kunci**:
- `ANTHROPIC_API_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` hanya disimpan di Supabase Edge Function Secrets, tidak pernah ada di `.env.local` frontend dengan awalan `VITE_`.
- Gambar **tidak pernah** diunggah ke Supabase Storage bucket permanen.

---

## 6. Arsitektur Progressive Web App (iPhone Safari)

Agar KASARA terasa seperti aplikasi mobile asli di iPhone:
1. **Manifest & Meta Apple**:
   - `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />`
   - `<meta name="apple-mobile-web-app-capable" content="yes" />`
   - `<meta name="apple-mobile-web-app-status-bar-style" content="default" />`
   - `<meta name="theme-color" content="#142D4E" />`
   - `<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />` (180x180 PNG tanpa transparansi agar ikon rapi di iOS).
2. **Safe Area & Keyboard**:
   - Gunakan `min-height: 100dvh` agar tinggi layar tidak terpotong oleh address bar Safari atau virtual keyboard.
   - Bottom Navigation memakai `padding-bottom: max(12px, env(safe-area-inset-bottom))` agar tidak tertutup home indicator iPhone.
   - Header memakai `padding-top: max(16px, env(safe-area-inset-top))` saat berjalan di mode standalone.
3. **Tanpa Offline Storage (V1)**:
   - Service Worker hanya meng-cache shell statis agar installable dan cepat dibuka, sementara operasi baca/tulis data keuangan tetap online ke Supabase dengan status koneksi/error yang jelas.
