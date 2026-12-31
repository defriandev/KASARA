# Checklist Uji Staging & Urutan Deploy — KASARA V1.0

Dokumen ini merupakan panduan eksekusi **Tahap 3 — Verifikasi** pada environment staging/produksi nyata.

---

## 1. Urutan Deploy Wajib (Staging & Produksi)

Jalankan secara berurutan agar RPC dan tabel tersedia sebelum Edge Function menerima trafik:

1. **Migrasi Database 001** — Jalankan [001_initial_schema.sql](../supabase/migrations/001_initial_schema.sql) di Supabase SQL Editor (`profiles`, `incomes`, `expenses`, `receipt_scan_logs`, index, trigger, RLS).
2. **Migrasi Database 002** — Jalankan [002_monthly_summary_rpc.sql](../supabase/migrations/002_monthly_summary_rpc.sql) (`get_monthly_summary`).
3. **Migrasi Database 003** — Jalankan [003_claim_receipt_scan_rpc.sql](../supabase/migrations/003_claim_receipt_scan_rpc.sql) (`claim_receipt_scan` dengan advisory lock per user, limit 10 aktif & 20 percobaan total/hari, khusus `service_role`).
4. **Migrasi Database 004** — Jalankan [004_v1_1_features.sql](../supabase/migrations/004_v1_1_features.sql) (edit transaksi `UPDATE` RLS, `budgets`, `profiles.display_name`, dan PIN keamanan `private.user_security_pins` + RPC).
4. **Konfigurasi Secrets & Deploy Edge Function `scan-receipt`**:
   ```powershell
   npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
   npx supabase secrets set SCAN_DAILY_LIMIT=10
   npx supabase secrets set SCAN_DAILY_TOTAL_LIMIT=20
   npx supabase secrets set MAX_RECEIPT_SIZE_BYTES=5242880
   npx supabase secrets set ALLOWED_ORIGIN=https://<DOMAIN_STAGING_ATAU_PRODUKSI>
   npx supabase functions deploy scan-receipt
   ```
5. **Deploy Frontend HTTPS** (Vercel / Netlify / Cloudflare Pages) dengan env `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`, lalu sinkronkan Supabase Auth **Site URL** dan **Redirect URLs** (`https://<domain>/**` dan eksplisit `https://<domain>/reset-password`).

---

## 1B. Prasyarat Pengamanan Sebelum Uji Staging Terbuka
- [ ] **Custom SMTP untuk Email Auth**: Pengirim email bawaan Supabase sangat terbatas; pasang custom SMTP sebelum menguji dengan pengguna di luar tim.
- [ ] **Konfirmasi Email & Batas Belanja Claude Console**: Batas 20 percobaan scan berlaku per akun, sedangkan pengguna bisa membuat banyak akun. Pastikan konfirmasi email Supabase aktif dan pasang batas belanja (*spending limit*) di Anthropic/Claude Console.
- [ ] **Redirect URL Reset Password**: Daftarkan URL `/reset-password` di **Supabase Auth -> Redirect URLs**.

---

## 2. Checklist Uji Staging

### A. Uji Isolasi RLS dengan 2 Akun (Akun A vs Akun B)
- [ ] Daftar/konfirmasi email untuk **Akun A** (`user_a@...`) dan **Akun B** (`user_b@...`).
- [ ] Pada **Akun A**: tambah 1 pemasukan dan 1 pengeluaran, catat ID transaksi pengeluaran Akun A.
- [ ] Login sebagai **Akun B**: pastikan Dashboard & History hanya menampilkan data Akun B (`0` transaksi milik Akun A).
- [ ] Uji panggilan langsung ke REST API Supabase menggunakan token JWT **Akun B**:
  - `GET /rest/v1/incomes` -> hanya mengembalikan baris milik Akun B (`[]` jika kosong).
  - `DELETE /rest/v1/expenses?id=eq.<ID_AKUN_A>` -> `0` baris terhapus, data Akun A tetap ada.
- [ ] Uji panggilan RPC `POST /rest/v1/rpc/claim_receipt_scan` menggunakan JWT `authenticated` -> **wajib ditolak** (`permission denied`) karena hanya `service_role` yang berhak mengeksekusi.
- [ ] Uji isolasi `UPDATE` & `budgets` antar akun (Akun B gagal mengubah transaksi atau budget milik Akun A), serta uji brute-force PIN keamanan (`5x` salah -> terkunci 15 menit) dan pembuatan PIN tanpa re-autentikasi password wajib ditolak server.
- [ ] Uji ekspor CSV (`kasara-YYYY-MM.csv`) terbuka rapi di Excel/iOS Files dan nilai awalan `=`, `+`, `-`, `@` aman ternetralisasi.
- [ ] Jalankan [verify_schema_and_rls.sql](../supabase/tests/verify_schema_and_rls.sql) di SQL Editor dan pastikan hasil User B selalu `0`.

### B. Uji 40 Request Scan Paralel (Concurrency & Quota Lock)
Gunakan akun uji baru (`0` pemakaian hari ini) dan kirim 40 request `POST /functions/v1/scan-receipt` secara bersamaan (contoh via Node `Promise.all` dari terminal lokal ke endpoint staging):

```powershell
# Jalankan di PowerShell hanya saat menguji staging dengan token uji sementara
$env:TEST_SCAN_URL = "https://<PROJECT_REF>.supabase.co/functions/v1/scan-receipt"
$env:TEST_ANON_KEY = "<SUPABASE_ANON_KEY>"
$env:TEST_USER_JWT = "<JWT_AKUN_UJI>"
$env:TEST_RECEIPT_PATH = ".\path\to\sample-receipt.jpg"

node --input-type=module -e '
import fs from "node:fs";
const bytes = fs.readFileSync(process.env.TEST_RECEIPT_PATH);
const reqs = Array.from({ length: 40 }, async (_, idx) => {
  const fd = new FormData();
  fd.append("receipt", new Blob([bytes], { type: "image/jpeg" }), `r-${idx}.jpg`);
  const res = await fetch(process.env.TEST_SCAN_URL, {
    method: "POST",
    headers: {
      apikey: process.env.TEST_ANON_KEY,
      Authorization: `Bearer ${process.env.TEST_USER_JWT}`,
    },
    body: fd,
  });
  return res.status;
});
const statuses = await Promise.all(reqs);
console.log(statuses.reduce((acc, s) => ((acc[s] = (acc[s] || 0) + 1), acc), {}));
'
```

Kriteria lulus:
- [ ] Jumlah respons `200` (atau klaim `processing`/`success` di `receipt_scan_logs`) **<= 10** (`<= 10` untuk 10 batas aktif; sisa request langsung menerima HTTP `429`).
- [ ] Query di `receipt_scan_logs` untuk akun uji pada hari WIB berjalan menunjukkan `active_count <= 10` dan `total_count <= 20`.
- [ ] **Uji Batas Hari WIB (`00:00–07:00 WIB`)**: Pastikan RPC `claim_receipt_scan` menghitung awal hari dengan `date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta'` (bukan UTC), lalu uji pemindaian sekitar pukul `00:00–07:00 WIB` untuk memverifikasi kuota reset tepat pukul `00:00 WIB` (bukan `07:00 WIB`).
- [ ] Tidak ada error internal/stack trace atau API key pada body respons `429` maupun `5xx`.

### C. Uji 10 Struk Asli (Akurasi Ekstraksi & Review Form)
Siapkan 10 foto struk nyata yang jelas (minimarket, restoran/kafe, transportasi, apotek/tagihan):
- [ ] Unggah seluruh 10 struk lewat tab **Scan** (dapat memakai 2 akun uji bila kuota harian 10/akun tercapai).
- [ ] Minimal **8 dari 10** struk terbaca akurat pada kolom `Total Pembayaran`.
- [ ] Jika AI mengembalikan nominal ambigu atau tanggal mustahil, field tersebut kosong/fallback aman dan ditandai agar diperiksa pengguna.
- [ ] Struk dengan `confidence: "low"` atau `"medium"` menampilkan banner peringatan amber sebelum tombol **Setujui & Simpan**.
- [ ] Pastikan transaksi tersimpan hanya setelah pengguna menekan **Setujui & Simpan**, dan Supabase Storage tetap kosong (foto tidak disimpan permanen).

### D. Uji PWA di iPhone (Safari) & Android (Chrome)
- **iPhone Safari (`375px`, `390px`, `430px`)**:
  - [ ] Buka URL HTTPS staging -> ketuk **Share** -> **Add to Home Screen** -> buka dari ikon Home Screen.
  - [ ] Berjalan fullscreen (`Standalone Mode`) tanpa address bar Safari; tab **Settings** menampilkan status mode aplikasi.
  - [ ] Safe area atas & bawah rapi, bottom nav tidak tertutup Home Indicator, tanpa scroll horizontal, touch target >= `44px`.
  - [ ] Input `Nominal` memicu keypad angka tanpa auto-zoom Safari (`font-size: 16px`).
  - [ ] Uji alur **Lupa password** -> buka tautan email di iPhone -> berhasil mengatur password baru di `/reset-password`.
  - [ ] Aktifkan mode pesawat -> banner *"Koneksi terputus"* muncul jelas (tanpa penyimpanan transaksi offline).
- **Android Chrome**:
  - [ ] Buka URL HTTPS staging -> uji **Pasang Aplikasi KASARA** (`beforeinstallprompt`) atau menu browser **Install app**.
  - [ ] Ikon `maskable` 512x512 tampil rapi di launcher Android, aplikasi terbuka dalam mode standalone, dan seluruh form + modal bottom sheet berjalan mulus.
