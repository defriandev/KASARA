# Panduan Pengujian PWA & iPhone Safari — KASARA (Phase 6)

Dokumen ini memandu verifikasi installability PWA dan pengalaman penggunaan pada **iPhone Safari (`375px–430px`)** serta **Standalone Mode**.

---

## 1. Komponen PWA yang Tersedia
- **Manifest**: [public/manifest.webmanifest](../public/manifest.webmanifest) (`display: standalone`, `theme_color: #142D4E`, `background_color: #F6F8FB`).
- **Ikon**: `192x192`, `512x512` (`any` & `maskable`), `apple-touch-icon.png` (`180x180`), serta `favicon.svg` / `favicon.ico`.
- **Service Worker**: [public/sw.js](../public/sw.js) hanya meng-cache app shell & aset statis di build produksi (`import.meta.env.PROD`). Permintaan ke Supabase (Auth, REST, Edge Function) selalu melewati jaringan langsung (*network-only*) sesuai batasan V1 (*offline transaction storage* di luar cakupan V1).

---

## 2. Menguji Build Produksi Lokal (Sebelum Deploy HTTPS)
Service Worker diaktifkan hanya pada build produksi (`npm run build` + `npm run preview`):

```powershell
npm run build
npm run preview
```

Buka `http://localhost:4173` di Chrome/Edge DevTools:
1. Buka tab **Application -> Manifest**: pastikan manifest terbaca tanpa error dan semua ikon (`192x192`, `512x512`) muncul.
2. Buka tab **Application -> Service Workers**: pastikan `sw.js` berstatus `activated and is running`.
3. Simulasikan **Offline** di tab Network: banner *"Koneksi terputus"* wajib tampil jelas.

---

## 3. Checklist Pengujian di iPhone Safari (Wajib via HTTPS)
iPhone Safari memerlukan koneksi **HTTPS** untuk menguji fitur Add to Home Screen & Service Worker (misalnya setelah deploy ke Vercel/Netlify/Cloudflare Pages di Phase 7, atau via tunnel HTTPS sementara saat dev):

- [ ] Buka URL HTTPS KASARA di **Safari iPhone**.
- [ ] Ketuk ikon **Share** -> **Add to Home Screen** -> **Add**.
- [ ] Pastikan ikon KASARA di Home Screen tampil rapi (`180x180`, tanpa tepi transparan hitam/putih aneh).
- [ ] Buka aplikasi dari ikon Home Screen dan pastikan terbuka **fullscreen tanpa address bar Safari** (`Standalone Mode`).
- [ ] Buka tab **Settings**: pastikan tampil status hijau *"KASARA sedang berjalan dalam mode aplikasi (Standalone)"*.
- [ ] Uji viewport `375px–430px`: tidak ada scroll horizontal, tombol >= `44px`, bottom nav tidak tertutup Home Indicator iPhone.
- [ ] Uji form **Tambah Pemasukan / Pengeluaran**:
  - Mengetuk field **Nominal** memunculkan keypad angka (`inputmode="numeric"`).
  - Layar Safari tidak melakukan auto-zoom saat field input fokus (`font-size >= 16px`).
- [ ] Uji tombol `Back` / navigasi bawah: aktif terasa responsif (`:active` press scale) tanpa efek hover menempel.
