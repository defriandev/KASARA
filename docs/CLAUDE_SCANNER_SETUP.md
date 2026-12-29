# Panduan Setup AI Receipt Scanner — KASARA (Phase 5)

Dokumen ini menjelaskan cara mengaktifkan Supabase Edge Function `scan-receipt` yang menghubungkan KASARA ke **Anthropic Claude API** secara aman di sisi server.

---

## 1. Keamanan & Prinsip Kerja
- `ANTHROPIC_API_KEY` dan `SUPABASE_SERVICE_ROLE_KEY` **hanya** disimpan di Supabase Edge Function Secrets (tidak pernah masuk ke `.env.local` atau kode browser).
- Edge Function memvalidasi token JWT pengguna, memeriksa kuota harian di `receipt_scan_logs` (default `10x/hari` zona waktu `Asia/Jakarta`), memvalidasi *magic bytes* gambar (`JPEG`/`PNG`/`WEBP`, maks `5 MB`), lalu menghapus buffer sementara di blok `finally`.
- Hasil ekstraksi selalu masuk ke **Form Pemeriksaan** di browser agar pengguna bisa memeriksa/memperbaiki data sebelum disimpan ke tabel `expenses`.

---

## 2. Deploy Edge Function via Supabase CLI
Pastikan seluruh migrasi database ([001_initial_schema.sql](../supabase/migrations/001_initial_schema.sql), [002_monthly_summary_rpc.sql](../supabase/migrations/002_monthly_summary_rpc.sql), dan [003_claim_receipt_scan_rpc.sql](../supabase/migrations/003_claim_receipt_scan_rpc.sql)) sudah dijalankan terlebih dahulu.

```powershell
# 1. Login & hubungkan ke project Supabase Anda
npx supabase login
npx supabase link --project-ref <PROJECT_REF_ANDA>

# 2. Set secrets server-side (API key Claude hanya di server)
npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
npx supabase secrets set SCAN_DAILY_LIMIT=10
npx supabase secrets set SCAN_DAILY_TOTAL_LIMIT=20
npx supabase secrets set MAX_RECEIPT_SIZE_BYTES=5242880

# 3. WAJIB di produksi: batasi CORS ke origin frontend Anda agar tidak memakai '*'
npx supabase secrets set ALLOWED_ORIGIN=https://kasara-app.vercel.app

# Opsional: sesuaikan model Claude
# npx supabase secrets set ANTHROPIC_MODEL=claude-sonnet-5-6

# 4. Deploy Edge Function scan-receipt
npx supabase functions deploy scan-receipt
```

### Catatan Keamanan CORS (`ALLOWED_ORIGIN`)
- Jika `ALLOWED_ORIGIN` tidak diset, Edge Function memakai fallback `*` khusus untuk memudahkan pengujian lokal dan mencatat peringatan pada log fungsi.
- Untuk lingkungan produksi/staging publik, **wajib** set `ALLOWED_ORIGIN` ke origin HTTPS tepat tempat frontend di-host (tanpa trailing slash, misalnya `https://kasara-app.vercel.app`) agar browser dari domain pihak ketiga ditolak oleh kebijakan CORS.

---

## 3. Verifikasi Cepat
1. Login ke aplikasi KASARA melalui `.env.local` yang sudah terhubung ke Supabase.
2. Buka tab **Scan**, unggah foto struk belanja (`JPEG`/`PNG`/`WEBP`).
3. Pastikan hasil (`Nama Toko`, `Total Pembayaran`, `Tanggal`, `Kategori`) muncul di **Form Pemeriksaan**, edit bila perlu, lalu klik **Setujui & Simpan Pengeluaran**.
4. Pastikan transaksi baru tampil di **Dashboard** dan **History**, serta foto tidak tersimpan di Supabase Storage.
