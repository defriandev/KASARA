# KASARA

> **Kelola Keuangan, Kendalikan Masa Depan.**

Aplikasi **Personal Finance Management** berbasis **Progressive Web App (PWA)** untuk mencatat, memantau, dan mengelola pemasukan serta pengeluaran pribadi dalam mata uang Rupiah (IDR), dioptimalkan untuk penggunaan mobile (khususnya iPhone Safari + Add to Home Screen).

---

## Status Pengembangan

| Phase | Nama Phase | Status | Artefak |
|---|---|---|---|
| **Phase 1** | Product Foundation | Selesai (Dokumen & Skema Awal) | [PRD_FINAL.md](docs/PRD_FINAL.md), [ARCHITECTURE.md](docs/ARCHITECTURE.md), [001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) |
| **Phase 2** | Design & Wireframes | Selesai (Spesifikasi & Wireframe Statis) | [UI_UX_DESIGN.md](docs/UI_UX_DESIGN.md), [kasara-wireframe.html](docs/wireframes/index.html) |
| **Phase 3** | Frontend (React + PWA) | Selesai (UI, Routing, Kalkulasi & Unit Test; Mode Pratinjau UI) | [src/](src/), [tests/finance.test.js](tests/finance.test.js) |
| **Phase 4** | Backend (Supabase & RLS) | Kode, Migrasi, RPC & Unit Test siap (menunggu koneksi Supabase live) | [001_initial_schema.sql](supabase/migrations/001_initial_schema.sql), [002_monthly_summary_rpc.sql](supabase/migrations/002_monthly_summary_rpc.sql), [SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) |
| **Phase 5** | AI Receipt Scanner | Edge Function `scan-receipt`, Form Review & Unit Test siap (menunggu Supabase & Claude key) | [scan-receipt/index.ts](supabase/functions/scan-receipt/index.ts), [CLAUDE_SCANNER_SETUP.md](docs/CLAUDE_SCANNER_SETUP.md) |
| **Phase 6** | PWA & iPhone Safari QA | Manifest, Ikon, Service Worker & Unit Test siap (verifikasi Safari iPhone fisik saat HTTPS/Phase 7) | [manifest.webmanifest](public/manifest.webmanifest), [sw.js](public/sw.js), [PWA_IPHONE_TESTING.md](docs/PWA_IPHONE_TESTING.md) |
| **Phase 7** | QA & Deployment | Hosting Config, Security/Bundle Audit (`npm run qa`) & Checklist Staging siap (menunggu deploy live) | [vercel.json](vercel.json), [qa-audit.mjs](scripts/qa-audit.mjs), [STAGING_VERIFICATION_CHECKLIST.md](docs/STAGING_VERIFICATION_CHECKLIST.md) |

---

## Stack Teknologi (Disepakati)

- **Frontend**: Vite + React (JavaScript) + Pure CSS (CSS Variables) + PWA
- **Ikon & Font**: Lucide React (`lucide-react`), Inter (`tabular-nums`)
- **Backend & Auth**: Supabase (PostgreSQL + Row Level Security + Supabase Auth)
- **Server-side AI**: Supabase Edge Functions + Anthropic Claude API
- **Zona Waktu & Mata Uang**: `Asia/Jakarta` (WIB) dan Rupiah (`IDR`, disimpan sebagai `BIGINT`)

---

## Struktur Direktori Saat Ini

```text
KASARA/
├── .env.example
├── .gitignore
├── README.md
├── docs/
│   ├── PRD_FINAL.md
│   ├── ARCHITECTURE.md
│   ├── UI_UX_DESIGN.md
│   └── wireframes/
│       └── index.html
└── supabase/
    ├── migrations/
    │   └── 001_initial_schema.sql
    └── tests/
        └── verify_schema_and_rls.sql
```

---

## Dokumen Utama

1. [Final PRD V1](docs/PRD_FINAL.md) — Ruang lingkup V1, aturan perhitungan, batasan out-of-scope, dan acceptance criteria.
2. [Arsitektur Aplikasi](docs/ARCHITECTURE.md) — Rancangan teknis frontend, backend, Supabase RLS, Edge Function AI Receipt Scanner, dan strategi PWA iOS.
3. [Desain UI/UX & Wireframe](docs/UI_UX_DESIGN.md) — Design tokens, spesifikasi komponen, dan wireframe 8 halaman target viewport iPhone (`375px–430px`).
4. [Preview Wireframe Interaktif](docs/wireframes/index.html) — Prototipe HTML/CSS statis untuk meninjau alur 8 halaman sebelum implementasi React.
5. [Skema Database Awal](supabase/migrations/001_initial_schema.sql) — Definisi tabel, constraint, trigger profil, index, dan kebijakan Row Level Security (RLS).
