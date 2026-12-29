# Panduan Setup AI Receipt Scanner — KASARA (Phase 5)

Dokumen ini menjelaskan cara mengaktifkan Supabase Edge Function `scan-receipt` yang menghubungkan KASARA ke **Anthropic Claude API** secara aman di sisi server.

---

## 1. Keamanan & Prinsip Kerja
- `ANTHROPIC_API_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` **hanya** disimpan di Supabase Edge Function Secrets (tidak pernah masuk ke `.env.local` atau kode browser).
- Edge Function memvalidasi token JWT pengguna, memeriksa kuota harian di `receipt_scan_logs` (default `10x/hari` zona waktu `Asia/Jakarta`), memvalidasi *magic bytes* gambar (`JPEG`/`PNG`/`WEBP`, maks `5 MB`), lalu menghapus buffer sementara di blok `finally`.
- Hasil ekstraksi selalu masuk ke **Form Pemeriksaan** di browser agar pengguna bisa memeriksa/memperbaiki data sebelum disimpan ke tabel `expenses`.

---

## 2. Deploy Edge Function via Supabase CLI
Pastikan `Phase 4` (tabel & RLS pada [001_initial_schema.sql](../supabase/migrations/001_initial_schema.sql)) sudah dijalankan terlebih dahulu.

```powershell
# 1. Login & hubungkan ke project Supabase Anda
npx supabase login
npx supabase link --project-ref <PROJECT_REF_ANDA>

# 2. Set secrets server-side (API key Claude hanya di server)
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
npx supabase secrets set SCAN_DAILY_LIMIT=10
npx supabase secrets set MAX_RECEIPT_SIZE_BYTES=5242880
# Opsional: sesuaikan model atau origin domain produksi
# npx supabase secrets set ANTHROPIC_MODEL=claude-sonnet-5-6
# npx supabase secrets set ALLOWED_ORIGIN=https://kasara.vercel.app

# 3. Deploy Edge Function scan-receipt
npx supabase functions deploy scan-receipt
```

---

## 3. Verifikasi Cepat
1. Login ke aplikasi KASARA melalui `.env.local` yang sudah terhubung ke Supabase.
2. Buka tab **Scan**, unggah foto struk belanja (`JPEG`/`PNG`/`WEBP`).
3. Pastikan hasil (`Nama Toko`, `Total Pembayaran`, `Tanggal`, `Kategori`) muncul di **Form Pemeriksaan**, edit bila perlu, lalu klik **Setujui & Simpan Pengeluaran**.
4. Pastikan transaksi baru tampil di **Dashboard** dan **History**, serta foto tidak tersimpan di Supabase Storage.
