# Final PRD — KASARA V1.0

**Produk:** KASARA  
**Tagline:** Kelola Keuangan, Kendalikan Masa Depan.  
**Versi Dokumen:** 1.0 (Phase 1 Finalization)  
**Target Platform:** Mobile-First Progressive Web App (PWA), dioptimalkan untuk iPhone Safari (`375px–430px`).

---

## 1. Visi & Prinsip Produk

KASARA membantu mahasiswa, pekerja, dan individu berpenghasilan bulanan mengetahui **sisa uang bulan berjalan secara cepat dan akurat** tanpa hitungan manual.

Prinsip utama:
1. **Simple**: Pencatatan pemasukan/pengeluaran singkat dan jelas.
2. **Accurate**: Perhitungan integer Rupiah (`BIGINT`), bebas galat floating-point, periode konsisten `Asia/Jakarta`.
3. **Accessible**: Nyaman di layar mobile dengan target sentuh minimal `44px`.
4. **Secure**: Isolasi data ketat per pengguna via Row Level Security (RLS), tanpa kebocoran API key.
5. **Efficient**: Mendukung input manual cepat maupun pemindaian struk AI dengan konfirmasi pengguna.

---

## 2. Ruang Lingkup Fitur V1 (In-Scope)

### 2.1 Authentication
- Register menggunakan `email` dan `password` (minimal 6 karakter).
- Login menggunakan `email` dan `password`.
- Lupa password & reset password melalui tautan pemulihan email Supabase Auth (`/forgot-password` & `/reset-password`).
- Logout dari akun.
- Sesi dikelola oleh Supabase Auth; email confirmation mengikuti konfigurasi project Supabase.
- Isolasi data penuh: pengguna hanya dapat mengakses data miliknya sendiri.

### 2.2 Monthly Income
- Pengguna dapat menambahkan pemasukan lebih dari satu kali per bulan.
- Field: `id`, `user_id`, `amount` (`BIGINT > 0`), `description`, `transaction_date` (`DATE`), `created_at`.
- Seluruh pemasukan pada bulan terpilih dijumlahkan menjadi `Total Income`.

### 2.3 Expense Management
- Pencatatan pengeluaran manual dengan field: `id`, `user_id`, `description`, `amount` (`BIGINT > 0`), `category`, `transaction_date` (`DATE`), `created_at`.
- Kategori wajib tepat 7 opsi berikut:
  1. `Makanan`
  2. `Transportasi`
  3. `Belanja`
  4. `Tagihan`
  5. `Kesehatan`
  6. `Hiburan`
  7. `Lainnya`

### 2.4 Financial Dashboard
Menampilkan informasi untuk **bulan terpilih** (default: bulan berjalan zona waktu `Asia/Jakarta`):
- Pemilih bulan (Month Selector).
- Sisa uang bulan terpilih (`Remaining Balance`).
- Total pemasukan (`Total Income`).
- Total pengeluaran (`Total Expense`).
- Persentase sisa uang (`Remaining Percentage`).
- Progress bar penggunaan uang (`Expense Ratio`).
- Transaksi terbaru (gabungan pemasukan & pengeluaran bulan terpilih, diurutkan terbaru).
- Akses cepat tambah transaksi (`+ Pemasukan`, `+ Pengeluaran`, `Scan Struk`).

### 2.5 Transaction History
- Melihat riwayat transaksi (pemasukan dan pengeluaran) berdasarkan bulan terpilih.
- Filter berdasarkan tanggal spesifik (`transaction_date`) dalam bulan terpilih.
- Melihat detail transaksi (nominal, tipe, kategori jika pengeluaran, keterangan, tanggal).
- Menghapus transaksi **wajib melalui dialog konfirmasi pengguna**.

### 2.6 AI Receipt Scanner
- Unggah foto struk dari galeri atau ambil foto langsung dari kamera HP.
- Foto dikirim ke **Supabase Edge Function** (`scan-receipt`), tidak pernah memanggil Claude API langsung dari browser.
- Edge Function memanggil **Claude API** untuk mengekstrak:
  - `Nama toko` (dipetakan ke `description`)
  - `Total pembayaran` (integer Rupiah `amount`)
  - `Tanggal transaksi` (`YYYY-MM-DD`)
  - `Kategori pengeluaran` (wajib salah satu dari 7 kategori V1)
- Hasil ekstraksi ditampilkan di **form pemeriksaan** sebelum disimpan.
- Pengguna dapat mengubah seluruh field hasil AI sebelum menekan simpan.
- Data baru disimpan ke tabel `expenses` hanya setelah persetujuan eksplisit pengguna.
- Foto tidak disimpan permanen di database/storage; buffer sementara di Edge Function harus dibersihkan baik saat sukses maupun error (`try / finally`).
- Validasi ukuran file (maksimal 5 MB), tipe file gambar valid (`image/jpeg`, `image/png`, `image/webp`), dan kuota/rate limiting scan per pengguna di sisi server.

### 2.7 Progressive Web App (PWA)
- Web App Manifest lengkap (`name`, `short_name`, `start_url`, `display: standalone`, `theme_color: #142D4E`, `background_color: #F6F8FB`, ikon `192x192`, `512x512`, dan `apple-touch-icon` `180x180`).
- HTTPS wajib pada environment produksi.
- Dukungan Add to Home Screen pada iPhone Safari dan tampilan standalone tanpa address bar Safari.

---

## 3. Aturan Perhitungan Keuangan

1. **Basis Periode**: Semua angka dashboard dihitung khusus untuk bulan terpilih (`YYYY-MM`).
2. **Rentang Query Bulanan**: Menggunakan batas inklusif-eksklusif pada kolom `DATE`:
   - `transaction_date >= YYYY-MM-01`
   - `transaction_date < nextMonthFirstDay`
   Transaksi bulan lain tidak boleh masuk ke perhitungan bulan terpilih.
3. **Zona Waktu `Asia/Jakarta`**:
   - Penentuan "hari ini" dan "bulan berjalan" harus menggunakan zona waktu `Asia/Jakarta` (`UTC+7`), bukan UTC browser.
4. **Presisi Nominal (Non-Float)**:
   - Nominal Rupiah selalu berupa bilangan bulat (`BIGINT` di PostgreSQL, integer aman di JS).
   - Validasi input menolak nilai `<= 0`, pecahan desimal, atau bukan angka.
   - Format tampilan menggunakan `Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 })` (atau format konsisten `Rp 1.500.000` / `-Rp 250.000`).
5. **Rumus Dashboard**:
   - `Total Income = SUM(incomes.amount)` dalam bulan terpilih.
   - `Total Expense = SUM(expenses.amount)` dalam bulan terpilih.
   - `Remaining Balance = Total Income - Total Expense`.
   - `Remaining Percentage`:
     - Jika `Total Income === 0`: bernilai `0` (tidak boleh menghasilkan `NaN` atau `Infinity`).
     - Jika `Total Income > 0`: `(Remaining Balance / Total Income) * 100` (dibulatkan 1 angka desimal atau bilangan bulat secara konsisten untuk tampilan).
   - `Progress Bar Penggunaan Uang`:
     - Jika `Total Income === 0` dan `Total Expense === 0`: lebar bar `0%`.
     - Jika `Total Income === 0` dan `Total Expense > 0`: lebar bar `100%` (status Danger).
     - Jika `Total Income > 0`: `Math.min(100, Math.max(0, (Total Expense / Total Income) * 100))`% untuk lebar visual bar, sementara teks saldo tetap menampilkan nilai negatif aktual jika pengeluaran melebihi pemasukan.

---

## 4. Fitur Out of Scope Awal V1 & Penambahan V1.1 yang Disetujui Pengguna

### Tetap Out of Scope
- Aplikasi native Android / native iOS.
- Grafik analitik rumit multi-bulan / library chart berat.
- Offline transaction storage / sync queue.
- Multi-currency.
- Integrasi rekening bank atau dompet digital / payment gateway.

### Fitur V1.1 Pra-Rilis Publik (Disetujui Pengguna)
1. **Edit Transaksi:** Pengguna dapat mengubah nominal, keterangan, kategori (pengeluaran), dan tanggal transaksi yang sudah tersimpan (`RLS FOR UPDATE` dengan `USING` & `WITH CHECK` serta pembatasan kolom).
2. **Ringkasan Pengeluaran per Kategori:** Breakdown total & persentase per kategori pada bulan terpilih.
3. **Cari & Filter Riwayat:** Pencarian teks keterangan/kategori, filter tipe transaksi (`Semua`/`Pemasukan`/`Pengeluaran`), dan filter kategori.
4. **Target / Batas Budget Bulanan:** Batas total bulanan (`ALL`) dan opsional per kategori pada tabel `budgets` terisolasi RLS.
5. **Ekspor Laporan CSV:** Unduhan file `.csv` UTF-8 BOM kompatibel Excel/Sheets/Numbers dengan proteksi *CSV formula injection*.
6. **Profil & Keamanan Akun:** Pengaturan nama panggilan (`profiles.display_name`) serta PIN keamanan 6 digit (di-hash bcrypt di skema terisolasi `private`, butuh konfirmasi password saat pembuatan/reset PIN, batas 5 percobaan salah / 15 menit lockout) sebelum mengubah password di menu Pengaturan.

---

## 5. Acceptance Criteria V1

1. Pengguna dapat mendaftar dan login via email & password.
2. Pengguna dapat menambahkan lebih dari satu pemasukan di bulan yang sama.
3. Pengguna dapat menambahkan pengeluaran manual dengan memilih salah satu dari 7 kategori.
4. Dashboard menghitung saldo, persentase, dan progress bar secara akurat (termasuk kasus income = 0 dan saldo negatif).
5. Pengguna dapat mengganti bulan pada Dashboard dan History.
6. Pengguna dapat memfilter riwayat transaksi berdasarkan tanggal.
7. Pengguna dapat melihat detail transaksi dan menghapus transaksi setelah konfirmasi.
8. Pengguna dapat memindai/mengunggah foto struk dan menerima hasil ekstraksi AI.
9. Pengguna dapat mengoreksi dan menyetujui hasil AI sebelum tersimpan ke database.
10. Kebijakan RLS menjamin pengguna A tidak bisa melihat, menambah, atau menghapus data pengguna B.
11. Aplikasi responsif dan nyaman digunakan di iPhone Safari (`375px–430px`).
12. Aplikasi dapat di-install ke Home Screen iPhone dan berjalan dalam mode `standalone`.

---

## 6. Success Metrics Pengujian Awal

- Pengguna dapat mencatat transaksi pertama dalam waktu <= 3 menit setelah konfirmasi email.
- Minimal 8 dari 10 foto struk yang jelas menghasilkan `total_amount` yang akurat.
- 100% perhitungan saldo dashboard cocok dengan penjumlahan manual transaksi bulan terpilih.
- 0 kasus kebocoran atau akses silang data antar-pengguna.
