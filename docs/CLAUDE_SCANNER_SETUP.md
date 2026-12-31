# Panduan Setup AI Receipt Scanner — KASARA (Phase 5)

Dokumen ini menjelaskan cara mengaktifkan Supabase Edge Function `scan-receipt` yang menghubungkan KASARA ke **Anthropic Claude API** (default PRD) atau **Google Gemini API** (alternatif yang disetujui pengguna melalui Google AI Studio) secara aman di sisi server.

---

## 1. Keamanan & Prinsip Kerja
- `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` **hanya** disimpan di Supabase Edge Function Secrets (tidak pernah masuk ke `.env.local` atau kode browser).
- Edge Function memvalidasi token JWT pengguna, memeriksa kuota harian di `receipt_scan_logs` (default `10x/hari` aktif & `20x/hari` total pada zona waktu `Asia/Jakarta`), memvalidasi *magic bytes* gambar (`JPEG`/`PNG`/`WEBP`, maks `5 MB`), lalu menghapus buffer sementara di blok `finally`.
- Hasil ekstraksi selalu masuk ke **Form Pemeriksaan** di browser agar pengguna bisa memeriksa/memperbaiki data sebelum disimpan ke tabel `expenses`.

---

## 2. Pemilihan Provider AI (`AI_PROVIDER`)
Edge Function `scan-receipt` mendukung dua provider AI:
- **Opsi A — Google Gemini API (`GEMINI_API_KEY`)**
  - Ambil API key dari **Google AI Studio** (`https://aistudio.google.com` → **Get API key**), biasanya diawali `AQ.` atau `AIza`. *(Catatan: langganan chat konsumen Google AI Pro / Gemini di `gemini.google.com` terpisah dari API key developer, meski di AI Studio tersedia Free Tier atau klaim kredit developer jika memenuhi syarat).*
  - Default model: `gemini-3.5-flash-lite` (latensi rendah untuk ekstraksi cepat, dapat diubah lewat `GEMINI_MODEL`).
  - **Catatan Privasi Free Tier:** Pada Google AI Studio **Free Tier**, Google dapat menggunakan data gambar/prompt untuk peningkatan produk mereka. Gunakan Paid Tier AI Studio atau Claude API jika membutuhkan jaminan data tidak dipakai untuk training.
- **Opsi B — Anthropic Claude API (`ANTHROPIC_API_KEY`)**
  - Ambil API key dari **Anthropic Console** (`https://console.anthropic.com`). Default model: `claude-sonnet-5-6` (`ANTHROPIC_MODEL`).

Secara otomatis, fungsi memilih **Gemini** bila hanya `GEMINI_API_KEY` yang terpasang, atau **Claude** bila `ANTHROPIC_API_KEY` terpasang (Anda juga bisa memaksa lewat `AI_PROVIDER=gemini` atau `AI_PROVIDER=anthropic`).

---

## 3. Deploy Edge Function via Supabase CLI
Pastikan seluruh migrasi database ([001_initial_schema.sql](../supabase/migrations/001_initial_schema.sql), [002_monthly_summary_rpc.sql](../supabase/migrations/002_monthly_summary_rpc.sql), dan [003_claim_receipt_scan_rpc.sql](../supabase/migrations/003_claim_receipt_scan_rpc.sql)) sudah dijalankan terlebih dahulu.

```powershell
# 1. Login & hubungkan ke project Supabase Anda
npx supabase login
npx supabase link --project-ref <PROJECT_REF_ANDA>

# 2A. Jika memakai Gemini API (Google AI Studio)
npx supabase secrets set GEMINI_API_KEY=AQ_atau_AIza_KEY_ANDA
npx supabase secrets set AI_PROVIDER=gemini
# Opsional: npx supabase secrets set GEMINI_MODEL=gemini-3.5-flash-lite

# 2B. Atau jika memakai Claude API (Anthropic Console)
# npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
# npx supabase secrets set AI_PROVIDER=anthropic

# 3. Batas kuota & ukuran file
npx supabase secrets set SCAN_DAILY_LIMIT=10
npx supabase secrets set SCAN_DAILY_TOTAL_LIMIT=20
npx supabase secrets set MAX_RECEIPT_SIZE_BYTES=5242880

# 4. WAJIB di produksi: batasi CORS ke origin frontend Anda agar tidak memakai '*'
npx supabase secrets set ALLOWED_ORIGIN=https://kasara-three.vercel.app

# 5. Deploy Edge Function scan-receipt (gunakan --use-api bila tidak memakai Docker lokal)
npx supabase functions deploy scan-receipt --use-api
```

### Catatan Keamanan CORS (`ALLOWED_ORIGIN`)
- Jika `ALLOWED_ORIGIN` tidak diset, Edge Function memakai fallback `*` khusus untuk memudahkan pengujian lokal dan mencatat peringatan pada log fungsi.
- Untuk lingkungan produksi/staging publik, **wajib** set `ALLOWED_ORIGIN` ke origin HTTPS tepat tempat frontend di-host (tanpa trailing slash, misalnya `https://kasara-three.vercel.app`) agar browser dari domain pihak ketiga ditolak oleh kebijakan CORS.

---

## 4. Verifikasi Cepat
1. Login ke aplikasi KASARA yang sudah terhubung ke Supabase.
2. Buka tab **Scan**, unggah foto struk belanja (`JPEG`/`PNG`/`WEBP`).
3. Pastikan hasil (`Nama Toko`, `Total Pembayaran`, `Tanggal`, `Kategori`) muncul di **Form Pemeriksaan**, edit bila perlu, lalu klik **Setujui & Simpan**.
4. Pastikan transaksi baru tampil di **Dashboard** dan **History**, serta foto tidak tersimpan di Supabase Storage.
