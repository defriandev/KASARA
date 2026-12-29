# Panduan QA & Deployment Produksi — KASARA V1.0 (Phase 7)

Dokumen ini menjadi panduan final untuk pengujian kualitas (*Functional, Security, Calculation, Responsive*) dan deployment KASARA ke produksi menggunakan **HTTPS**.

---

## 1. Automated Pre-Deployment Checks

Setiap sebelum deploy, jalankan ketiga perintah berikut dari root project:

```powershell
npm test
npm run build
npm run qa
```

Script [scripts/qa-audit.mjs](../scripts/qa-audit.mjs) memverifikasi secara otomatis:
- Kelengkapan file PWA & hosting di `dist/` (`sw.js`, `manifest.webmanifest`, `_redirects`, `_headers`, `icons/`).
- Tidak ada kebocoran `ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, atau prefix `sk-ant-` di `src/` maupun bundle `dist/`.
- Tidak ada penggunaan `localStorage` untuk penyimpanan transaksi offline.
- RLS aktif di seluruh tabel pada [001_initial_schema.sql](../supabase/migrations/001_initial_schema.sql) tanpa hak `UPDATE` di V1.
- Token brand (`#142D4E`, `#3975D7`, dll.), touch target `44px`, font input `16px`, dan `prefers-reduced-motion` tetap terjaga.

---

## 2. Deployment Hosting (Pilih Salah Satu)

Konfigurasi SPA fallback & header keamanan sudah disiapkan di repo:
- **Vercel**: [vercel.json](../vercel.json)
- **Netlify / Cloudflare Pages**: [public/_redirects](../public/_redirects) dan [public/_headers](../public/_headers)

### Pengaturan Migrasi & Edge Function Sebelum Deploy Frontend
Pastikan urutan deploy backend dijalankan tepat sebagai berikut:
1. `001_initial_schema.sql`
2. `002_monthly_summary_rpc.sql`
3. `003_claim_receipt_scan_rpc.sql`
4. Set secrets (`ANTHROPIC_API_KEY`, `ALLOWED_ORIGIN`, dll.) dan deploy Edge Function `scan-receipt`.

Detail lengkap pengujian **2 akun RLS**, **40 request scan paralel**, **10 struk asli**, serta **PWA iPhone & Android** tersedia di [STAGING_VERIFICATION_CHECKLIST.md](STAGING_VERIFICATION_CHECKLIST.md).

### Pengaturan Build & Environment (Semua Platform)
- **Framework Preset**: `Vite`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables** (Hanya public frontend keys):
  - `VITE_SUPABASE_URL` = URL Project Supabase Anda
  - `VITE_SUPABASE_ANON_KEY` = `anon public` key Supabase Anda

> **PENTING:** Jangan pernah memasukkan `ANTHROPIC_API_KEY` atau `SUPABASE_SERVICE_ROLE_KEY` ke Vercel/Netlify/Cloudflare environment variables. Keduanya hanya disimpan di **Supabase Edge Function Secrets** ([CLAUDE_SCANNER_SETUP.md](CLAUDE_SCANNER_SETUP.md)).

### Langkah Sinkronisasi Setelah Mendapat URL HTTPS Produksi
Misal domain produksi Anda adalah `https://kasara-app.vercel.app`:
1. **Supabase Auth -> URL Configuration**:
   - Ubah **Site URL** ke `https://kasara-app.vercel.app`
   - Tambahkan `https://kasara-app.vercel.app/**` (termasuk `/reset-password`) ke **Redirect URLs**
2. **Supabase Edge Function Secret (WAJIB agar CORS tidak `*`)**:
   ```powershell
   npx supabase secrets set ALLOWED_ORIGIN=https://kasara-app.vercel.app
   ```
   Pastikan tidak ada trailing slash (`/`) pada nilai `ALLOWED_ORIGIN`. Jika variabel ini dikosongkan, Edge Function fallback ke `*` yang hanya ditujukan untuk development lokal.

---

## 3. Matriks QA Manual & Acceptance Criteria V1

### A. Functional & Calculation QA (Target <= 3 Menit Onboarding)
- [ ] Daftar user baru dengan email valid + password >= 6 karakter, lalu konfirmasi email.
- [ ] Login berhasil masuk ke Dashboard dalam <= 3 menit sejak konfirmasi email.
- [ ] Tambah 2 pemasukan di bulan yang sama -> `Total Pemasukan` menjumlahkan keduanya.
- [ ] Tambah pengeluaran manual dengan memilih kategori -> `Remaining Balance = Total Income - Total Expense`.
- [ ] Uji bulan kosong (`Total Income = 0`) -> Persentase sisa `0%` tanpa `NaN` atau `Infinity`.
- [ ] Uji pengeluaran > pemasukan -> Saldo negatif tampil akurat (misal `-Rp 250.000`).
- [ ] Ganti bulan lewat `MonthSelector` -> transaksi bulan sebelumnya tidak bocor ke bulan terpilih.
- [ ] Buka **History**, filter berdasarkan tanggal spesifik, buka detail transaksi, lalu **Hapus** dengan konfirmasi.

### B. Security & RLS Isolation QA
- [ ] Uji menggunakan 2 akun berbeda (**User A** dan **User B**): User B melihat `0` transaksi milik User A.
- [ ] Jalankan [verify_schema_and_rls.sql](../supabase/tests/verify_schema_and_rls.sql) di Supabase SQL Editor.
- [ ] Periksa tab Network / DevTools di produksi: tidak ada `sk-ant-` maupun `service_role` di bundle atau request client.

### C. AI Receipt Scanner QA (Target >= 8 dari 10 Struk Jelas Akurat)
- [ ] Unggah 10 foto struk belanja yang jelas via tab **Scan**.
- [ ] Pastikan minimal 8/10 menghasilkan `total_amount` tepat pada **Form Pemeriksaan**.
- [ ] Koreksi satu kolom di Form Pemeriksaan lalu tekan **Setujui & Simpan**.
- [ ] Pastikan kuota harian berkurang dan tidak ada file gambar tersimpan di Supabase Storage.

### D. Responsive & iPhone Safari PWA QA
- [ ] Uji lebar `375px`, `390px`, dan `430px` (tanpa horizontal scroll, sentuh >= `44px`).
- [ ] Pasang lewat **Safari iPhone -> Share -> Add to Home Screen**.
- [ ] Buka dari ikon Home Screen -> tampil fullscreen (`Standalone Mode`) dengan safe-area rapi.
