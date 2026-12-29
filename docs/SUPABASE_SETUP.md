# Panduan Setup Backend Supabase — KASARA (Phase 4)

Ikuti langkah berikut untuk menghubungkan frontend KASARA dari *Mode Pratinjau UI* ke backend **Supabase Live**:

---

## 1. Buat Project Supabase Baru
1. Buka [https://supabase.com/dashboard](https://supabase.com/dashboard) dan login.
2. Klik **New Project**.
3. Isi nama project (`kasara`), pilih password database yang kuat (simpan di password manager), dan pilih region terdekat ke Indonesia (disarankan **Singapore / `ap-southeast-1`**).
4. Tunggu hingga provisioning database selesai.

---

## 2. Jalankan Database Migration & RLS Policies
1. Buka menu **SQL Editor** di dashboard Supabase.
2. Jalankan isi file [001_initial_schema.sql](../supabase/migrations/001_initial_schema.sql) terlebih dahulu (tabel `profiles`, `incomes`, `expenses`, `receipt_scan_logs`, index, trigger `handle_new_user`, dan RLS).
3. Selanjutnya jalankan isi file [002_monthly_summary_rpc.sql](../supabase/migrations/002_monthly_summary_rpc.sql) (fungsi `get_monthly_summary` untuk verifikasi agregasi `BIGINT` bulanan).
4. *(Opsional QA)* Jalankan isi [verify_schema_and_rls.sql](../supabase/tests/verify_schema_and_rls.sql) di SQL Editor (aman karena diakhiri `ROLLBACK;`) dan pastikan User B melihat `0` baris milik User A.

---

## 3. Konfigurasi Supabase Auth
1. Buka **Authentication -> Providers -> Email**:
   - Pastikan **Enable Email provider** aktif.
   - Aktifkan **Confirm email** sesuai kebijakan environment (direkomendasikan aktif di produksi).
2. Buka **Authentication -> URL Configuration**:
   - **Site URL**: `http://localhost:5173` (saat development lokal) atau domain produksi HTTPS Anda.
   - **Redirect URLs**: tambahkan `http://localhost:5173/**` (mencakup `/reset-password`) serta domain produksi (`https://domain-anda.vercel.app/**`).

---

## 4. Hubungkan ke Frontend (`.env.local`)
1. Buka **Project Settings -> API** di Supabase Dashboard.
2. Salin **Project URL** dan **anon public key** (JANGAN salin `service_role` key ke frontend!).
3. Buat file `.env.local` di root [C:/KASARA](../.env.local) berdasarkan [.env.example](../.env.example):
   ```env
   VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```
4. Restart server `npm run dev`. Banner *Mode Pratinjau UI* otomatis hilang dan aplikasi langsung terhubung ke Supabase Auth + PostgreSQL RLS.
