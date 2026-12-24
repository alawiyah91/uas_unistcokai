# UniStock AI

**Sistem Prediksi Restock & Optimasi Rute Kunjungan Sales — Unilever Indonesia (General Trade)**

Proyek UAS AI dalam Bisnis (Opsi A: Sistem Informasi + AI). Fondasi aplikasi web ini memakai arsitektur all-in-one JavaScript: **Next.js App Router, Tailwind CSS, Prisma ORM, SQLite, Recharts, dan Leaflet.js**.

> **Status: Selaras PRD v2 — seluruh modul FR-01 s.d. FR-06 berjalan.**
> Sejak revisi terbaru, website telah disesuaikan dengan PRD *UniStock AI* (v2): **25 toko, 15 SKU Unilever, 12 minggu histori (4.500 baris), 3 akun (1 Admin + 2 Sales)**; model prediksi utama **Random Forest Regressor** dengan evaluasi **MAE, RMSE, MAPE** pada data uji 20% dan baseline **Linear Regression**; risiko OOS berbasis **days of supply** (Kritis/Sedang/Aman); rute **Weighted Nearest Neighbor + Haversine** dengan skor urgensi; halaman **Manajemen Data Master** (CRUD toko, produk, akun); pencatatan **stok fisik + jumlah terjual + status kunjungan**; dashboard KPI PRD, tren penjualan per kategori, tabel evaluasi model, dan ekspor CSV evaluasi. Rincian lengkap ada di **bagian 0** di bawah; bagian 6–8 mempertahankan catatan rilis awal sebagai referensi historis.

---

## 0. Pembaruan PRD v2 — keselarasan website dengan PRD terbaru

### 0.1 Data dummy & skema

| Aspek | Sebelumnya | Sesuai PRD v2 (sekarang) |
| --- | --- | --- |
| Pengguna | 2 (1 Admin, 1 Sales) | **3 akun**: `admin@unistock.id`, `sales@unistock.id`, `sales2@unistock.id` (kata sandi sama seperti bagian 3) |
| Toko | 10 | **25 toko** Denpasar Selatan dengan `owner_name`, `tier` (Platinum/Gold/Silver), dibagi ke 2 sales |
| Produk | 6 SKU | **15 SKU** Unilever dengan `brand` (Lifebuoy, Pepsodent, Sunsilk, Clear, Dove, Rinso, Sunlight, Molto, Bango, Royco, Sariwangi) |
| Histori penjualan | 480 baris (8 minggu) | **4.500 baris** = 25 toko × 15 produk × **12 minggu** (`qty_sold`, `current_stock`, `restock_ordered`) |
| Musiman | — | Simulasi & model memakai indikator **awal bulan, akhir bulan, dan pekan hari raya** (`src/lib/forecasting/features.ts`) |

Kolom/tabel baru (migrasi `20261224165548_prd2_alignment` & `20261224170000_route_urgency`):
`users.is_active`, `stores.owner_name/tier/is_active`, `products.brand/is_active`, `sales_history.restock_ordered`,
`restock_predictions.predicted_date/days_of_supply`, `prediction_runs.{model_name,rmse,mape,baseline_*,train_samples,test_samples}`,
`prediction_eval_samples` (sampel data uji 20%), `visit_route_stops.{status,urgency_score}`, `visit_stop_items.sold_quantity`.
Penghapusan data master bersifat **soft delete** (`is_active=false`) sehingga riwayat tidak hilang.

### 0.2 Fitur AI 1 — Random Forest Regressor (PRD 6.1)

Kode: `src/lib/forecasting/random-forest.ts` (implementasi murni TypeScript: pohon regresi CART + bagging + random subspace, PRNG ber-seed) dan `src/lib/forecasting/service.ts`.

- **Input**: 12 minggu terakhir per toko–produk; fitur = **lag 1–3 minggu**, rata-rata bergerak 3 minggu, tren, dan fitur kalender (gelombang minggu-ke-n dalam bulan, awal bulan ≤ tgl 10, akhir bulan ≥ tgl 23, pekan hari raya, musiman tahunan). Target = `qty_sold` minggu tersebut.
- **Split**: per kombinasi secara kronologis **80% latih / 20% uji** (9 sampel → 7 latih + 2 uji; total 2.625 latih : 750 uji).
- **Model utama**: `Random Forest Regressor` (20 pohon, kedalaman maks 5, min sampel daun 10, subset fitur 4). **Baseline**: `Linear Regression` per toko–SKU pada tren minggu.
- **Output per kombinasi**: `predicted_demand` (ŷ 7 hari ke depan), `predicted_date` (tanggal data terakhir + 7 hari), `recommended_restock = max(0, ŷ + safety_stock − stok)`, `days_of_supply = stok / (ŷ/7)`, dan `oos_risk_level`:
  - **Kritis (`tinggi`)** bila days of supply < 2 hari · **Sedang** 2–4 hari · **Aman (`rendah`)** ≥ 4 hari (`getPriorityLevel()` di `src/lib/constants.ts`).
- **Metrik evaluasi** pada data uji disimpan di `prediction_runs`: **MAE, RMSE, MAPE** (model & baseline) + `train_samples`/`test_samples`. Sampel uji (aktual vs prediksi, galat absolut/relatif, label *Tepat ≤ 15%* / *Meleset > 15%*) disimpan di `prediction_eval_samples` untuk tabel evaluasi.
- **Contoh hasil lokal (seed 25/15/12, data berakhir 20 Des 2026):** MAE **1,19 unit**, RMSE **1,63 unit**, MAPE **9,50%** (target PRD ≤ 15%) vs baseline Linear Regression MAE 1,29 · RMSE 1,71 · MAPE 10,36%; 591 dari 750 sampel uji berlabel *Tepat*; 375 kombinasi → 125 Kritis / 51 Sedang / 199 Aman; 25 toko memiliki ≥ 1 produk Kritis; tingkat OOS 18,93% (kondisi awal yang ingin ditekan ke ≤ 5%); estimasi lost sales dicegah **Rp 42.274.155**.
- **Riwayat**: setiap run tetap menjadi baris baru `prediction_runs` + 375 baris `restock_predictions` + 750 `prediction_eval_samples`; run lama tidak dihapus. Forecast otomatis setelah Sales mengubah stok/penjualan tetap berlaku (bagian 9.6).

### 0.3 Fitur AI 2 — Weighted Nearest Neighbor (PRD 6.2)

Kode: `src/lib/routing/nearest-neighbor.ts` (`weightedNearestNeighborOrder`) dan `src/lib/routing/service.ts`.

- **Skor urgensi OOS toko** = Σ bobot level risiko produknya (Kritis ×3, Sedang ×2, Aman ×1, bonus +2 bila stok habis) dari **run prediksi terbaru**; disimpan di `visit_route_stops.urgency_score`.
- **Weighted Nearest Neighbor**: setiap langkah memilih toko dengan `jarak Haversine − λ × (skor urgensi / skor maks) × 3 km` terkecil (λ = 1,5) → toko Kritis cenderung dikunjungi lebih awal tanpa mengorbankan efisiensi jarak.
- **Baseline rute statis** = urutan **alfabetis nama toko** (PRD bagian 8); penghematan = selisih jarak rute statis vs rute optimal.
- Contoh hasil lokal (2 sales): sales#2 **41,42 km → 19,11 km (hemat 53,86%, 13 stop)**; sales#3 **48,34 km → 22,36 km (hemat 53,74%, 12 stop)**. Rute sales#2 & #3 tidak berbagi toko.
- Setiap stop kini memiliki status **Belum Dikunjungi / Selesai / Tertunda**.

### 0.4 FR-02 Manajemen Data Master — `/admin/master`

- Halaman Admin dengan 3 tab: **Toko/Warung**, **Produk (SKU)**, **Akun Sales & Admin** — tabel, pencarian, modal tambah/ubah, aktivasi/nonaktifkan (soft delete). Setiap mutasi tercatat di `activity_logs` (`master.create`, `master.update`, `master.delete`) dan tampil di `/admin/riwayat`.
- API (khusus Admin: sesi Admin atau `x-api-key`; Sales → 403):

| Method | Path | Fungsi |
| --- | --- | --- |
| `GET` / `POST` | `/api/stores` | Daftar toko (termasuk nonaktif) / tambah toko (`storeCode`, `name`, `ownerName`, `address`, `latitude`, `longitude`, `tier`, `assignedSalesId`) |
| `PATCH` / `DELETE` | `/api/stores/[id]` | Ubah data toko / nonaktifkan (soft delete) |
| `GET` / `POST` | `/api/products` | Daftar produk / tambah produk (`skuCode`, `name`, `brand`, `category`, `unitPrice`, `safetyStock`) |
| `PATCH` / `DELETE` | `/api/products/[id]` | Ubah produk / nonaktifkan |
| `GET` / `POST` | `/api/users` | Daftar akun / tambah akun (`name`, `email`, `password` min. 8, `role`) |
| `PATCH` / `DELETE` | `/api/users/[id]` | Ubah akun (nama, email, peran, sandi opsional, status) / nonaktifkan |

- Validasi: tier hanya Platinum/Gold/Silver, kode toko/SKU unik (409 bila duplikat), koordinat valid, harga & safety stock bilangan bulat ≥ 0. Akun nonaktif ditolak saat login (`403 ACCOUNT_INACTIVE`); Admin tidak dapat menonaktifkan akunnya sendiri, dan sistem selalu menyisakan ≥ 1 Admin aktif.

### 0.5 FR-03 Pencatatan Penjualan & Stok di Sales

- `PATCH /api/routes/[id]/stops/[stopId]` menerima `items[{ productId, actualStock, soldQuantity?, orderQuantity }]`, `status ("pending"|"done"|"postponed")`, `notes`; `isVisited` tetap didukung sebagai alias lama.
- Modal kunjungan di `/sales`: input **Sisa stok fisik**, **Terjual sejak kunjungan lalu**, **Order restock** (default = rekomendasi AI), pilihan status kunjungan, catatan. Human-in-the-Loop tetap diutamakan.
- `sales_history.current_stock` **dan** `units_sold` catatan terbaru ikut diperbarui; forecast otomatis dipicu bila stok **atau** penjualan berubah; perubahan status/catatan/order saja tidak membuat run baru.

### 0.6 FR-06 Dashboard & Laporan

- **KPI dashboard** (`/admin`): **Toko Berisiko Kritis**, **Estimasi Lost Sales Dicegah** (nilai rupiah restock produk Kritis & Sedang), **Tingkat OOS** (target ≤ 5%), **Total Rekomendasi Restock**, **Akurasi Model (MAPE)**.
- **Tren Penjualan per Kategori** (line chart Recharts dari `sales_history`) dan **Evaluasi Akurasi Model AI** (MAE/RMSE/MAPE model vs baseline + tabel contoh prediksi **Tepat** vs **Meleset**).
- **Laporan** (`/admin/laporan`): ringkasan risiko Kritis/Sedang/Aman, sel lost sales dicegah, MAE/RMSE/MAPE, DoSS per kombinasi, status kunjungan per stop, tombol **CSV Evaluasi Model**; seluruh rincian prediksi/rute/kunjungan/aktivitas tetap dapat diunduh CSV & dicetak.
- **Ekspor**: `GET /api/reports/export?dataset=prediksi|rute|aktivitas|evaluasi` (+ `runId` untuk prediksi riwayat). CSV prediksi memuat Merek, Tanggal Prediksi, Risiko OOS, Days of Supply; CSV rute memuat Skor Urgensi, Status Kunjungan, Total Penjualan; CSV evaluasi memuat 750 sampel uji.
- **Riwayat** (`/admin/riwayat`): tab prediksi menampilkan MAE/RMSE, MAPE, baseline MAE, dan penanda **otomatis**; aktivitas menampilkan aksi data master.

### 0.8 Desain tampilan & tipografi (anti-teks-terpotong)

- **Tipografi baru** (`src/app/layout.tsx` + `src/app/globals.css`): **Manrope** untuk teks antarmuka (body, tabel, form), **Space Grotesk** untuk judul/angka KPI/wordmark (`.font-display`, `.text-figure`), dan **JetBrains Mono** untuk kode toko, SKU, serta angka tabular. Heading otomatis memakai Space Grotesk dengan `text-wrap: balance`; fokus keyboard memakai cincin biru seragam; latar halaman memakai gradien biru sangat lembut.
- **Kartu KPI**: angka utama memakai `text-figure` (tabular) dengan ukuran `clamp()` responsif dan boleh membungkus; nilai Rupiah panjang diringkas di kartu (mis. **Rp 42,27 jt**) dengan nilai lengkap di keterangan; grid KPI `2 → 3 → 5` kolom (sm → xl → 2xl) sehingga kartu tidak pernah sempit.
- **Tidak ada teks tertutup/terpotong**:
  - seluruh `truncate` pada teks informasi (nama toko/produk/depot, alamat, email, breadcrumb) diganti pembungkusan (`break-words`/`break-all`);
  - banner `/admin/master`: 3 kartu statistik memakai lebar tetap `xl:w-[30rem]` dan turun baris di bawah `xl` sehingga tidak lagi terpotong tepi banner;
  - grafik: label 15 produk di sumbu-X dimiringkan (35°) dengan tinggi area cukup; label minggu pada tren kategori tidak saling menimpa (`interval="preserveStartEnd"`); margin SVG diperlebar agar label terakhir tidak terpotong;
  - tabel evaluasi (contoh tepat vs meleset) ditumpuk vertikal dan kolom tanggal disembunyikan di HP sehingga tidak perlu geser horizontal;
  - sidebar desktop & menu mobile dapat digulir (tidak terpotong di layar pendek); topbar boleh membungkus;
  - di layar desktop ≥ 1280px tidak ada tabel yang memerlukan scroll horizontal (dashboard, data master, riwayat, laporan).
- **Responsif mengikuti ukuran perangkat**:
  - **HP kecil (≤ 479px)**: KPI 1 kolom; header ringkas + menu lipat; modal kunjungan & data master tampil sebagai *bottom sheet* (`max-h: 93dvh`, area isi bergulir, tombol aksi menempel di bawah dengan `safe-area-inset-bottom`); daftar perhentian Sales mengalir bersama halaman (tanpa kotak gulir ganda); grafik produk menampilkan label sumbu-X tiap 3 produk agar tidak berdesakan.
  - **Ponsel besar / tablet potret (480–1023px)**: KPI 2 kolom; grafik menampilkan semua label produk; tabel lebar bergulir horizontal dengan petunjuk "geser tabel".
  - **Tablet lanskap / laptop kecil (1024–1279px)**: sidebar 16rem + KPI 3 kolom; topbar/banner membungkus otomatis.
  - **Laptop & desktop (≥ 1280px)**: sidebar 18rem, KPI 5 kolom pada ≥ 1536px, konten melebar penuh mengikuti layar (termasuk 1920px+).
  - **Tata letak layar penuh (full-screen)**: halaman **login** mengisi tepat satu viewport penuh (`h-dvh w-full`) dan **seluruh teks & desainnya muat dalam satu layar tanpa scroll**: dua panel 50:50 di desktop; ukuran judul, jarak, input, baris akun demo (3 baris ringkas: ikon + peran/deskripsi di kiri, email & sandi di kanan), dan catatan keamanan memakai `clamp(...vh...)` sehingga menyesuaikan tinggi layar; blob dekoratif dibungkus `overflow-hidden` agar tidak menambah area gulir. Diuji pada 12 ukuran (1920×1080, 1440×900, 1366×768, 1280×720, 1024×768, 1440×620, 1366×650, 768×1024, 820×1180, 390×844, 360×740, 360×640) — semuanya menampilkan login penuh dalam satu layar. **Seluruh halaman ruang Admin & Sales** (dashboard, data master, laporan, riwayat, rute kunjungan) tidak lagi dibatasi `max-w-7xl` — root halaman `flex w-full flex-1 flex-col` memenuhi seluruh lebar & tinggi area konten (`main` dibuat `flex flex-col flex-1`), sehingga banner, kartu KPI, tabel, grafik, peta, dan daftar kunjungan melebar penuh sesuai ukuran layar.
  - Satuan tinggi dinamis `dvh` dipakai untuk kerangka aplikasi, halaman login, dan modal (tidak terpotong bilah URL browser mobile); sidebar & menu mobile dapat digulir; `viewport` sudah `device-width, initial-scale=1`.
- **Audit layar penuh** (`ui-fullscreen-check.mjs`): login `main` = tepat viewport (1024×768, 1280×720, 1440×900, 1440×620, 1920×1080) tanpa scroll halaman; root setiap halaman Admin/Sales sama dengan lebar area konten dan setinggi minimal area konten pada 1920×1080, 1440×900, 1024×768, 768×1024, dan 390×844 — semuanya lolos.
- **Audit otomatis** (`ui-clip-audit.mjs`, Chrome headless via CDP): 8 halaman utama × 14 lebar (320, 360, 390, 414, 480, 640, 768, 820, 1024, 1180, 1280, 1440, 1600, 1920) = **112/112 kombinasi bersih** — tidak ada teks terpotong leluhur ber-`overflow:hidden`, tidak ada teks keluar viewport, tidak ada overflow horizontal halaman, dan tidak ada tabel yang perlu digeser di desktop ≥ 1280px; modal kunjungan, modal data master, dan menu mobile juga bersih. Font terverifikasi termuat: `Manrope`, `Space Grotesk`, `JetBrains Mono`.

### 0.7 Verifikasi revisi PRD v2 (lokal)

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm test` — **66 unit test lulus** (termasuk `random-forest.test.ts`: fitur, RF, baseline LR, MAE/RMSE/MAPE).
- Uji E2E API+HTML `prd2-flow.mjs` — **70/70 lulus** (prediksi RF & evaluasi, rute berbobot, kunjungan + forecast otomatis, RBAC, CRUD master + validasi + soft delete + audit, halaman & CSV).
- Uji browser Chrome headless `prd2-ui.mjs` — dashboard (KPI, evaluasi, 2 grafik), halaman laporan, `/admin/master` (tambah toko lewat modal, pindah tab, ubah), dan modal kunjungan Sales (stok fisik, terjual, order, status) tampil tanpa error konsol.

---

## 1. Checklist pengembangan

- [x] Struktur folder Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- [x] Skema `prisma/schema.prisma`: 7 tabel inti + tabel pendukung (`visit_stop_items`, `visit_stop_logs`, `activity_logs`, `prediction_runs`, `prediction_eval_samples`), relasi, indeks, dan migrasi
- [x] Seeder modular (PRD v2): 3 pengguna (kata sandi bcrypt), 25 toko Denpasar Selatan (tier & pemilik), 15 SKU Unilever (merek), 4.500 baris histori penjualan (12 minggu, musiman + `restock_ordered`)
- [x] Akar situs `/` langsung diarahkan ke halaman login (situs publik/landing sudah dihapus) — halaman pertama yang tampil adalah `/login`
- [x] Health check `GET /api/health`
- [x] **FR-04 AI Prediksi Restock** — Random Forest Regressor (lag + musiman) + baseline Linear Regression, evaluasi MAE/RMSE/MAPE pada data uji 20%, rekomendasi restock, risiko OOS berbasis days of supply
- [x] **FR-05 AI Optimasi Rute Sales** — Weighted Nearest Neighbor + Haversine dengan skor urgensi, perbandingan rute statis alfabetis vs optimal & penghematan, peta Leaflet, status kunjungan Belum/Selesai/Tertunda
- [x] **FR-01 Autentikasi & RBAC** — halaman `/login`, logout, sesi cookie httpOnly bertanda tangan HMAC, redirect sesuai peran (`/admin` vs `/sales`) via Proxy + guard layout, akun nonaktif ditolak
- [x] **FR-02 Manajemen Data Master** — `/admin/master` + API `/api/stores`, `/api/products`, `/api/users` (CRUD, validasi, soft delete, audit)
- [x] **FR-02 Dashboard Analitik Admin** — KPI toko kritis, lost sales dicegah, tingkat OOS, rekomendasi restock, MAPE; grafik stok vs permintaan; tren penjualan per kategori; evaluasi model AI (MAE/RMSE/MAPE + contoh tepat vs meleset)
- [x] **FR-03 Pencatatan Penjualan & Stok** — form stok fisik + jumlah terjual + order restock + status kunjungan + catatan di ruang Sales
- [x] **FR-06 Laporan & Ekspor** — `/admin/laporan`, CSV prediksi/rute/aktivitas/evaluasi, mode cetak
- [x] **Persistensi & riwayat** — setiap pembaruan tersimpan sebagai riwayat baru (sesi prediksi `prediction_runs`, rute lama diarsipkan `replaced`, log kunjungan `visit_stop_logs`) + jejak audit `activity_logs`; halaman `/admin/riwayat` dengan 4 tab; riwayat tidak pernah dihapus/ditimpa
- [x] Lolos `npm run build`, `npm run lint`, `npm run typecheck`, dan `npm test`

---

## 2. Teknologi

| Lapisan | Pilihan | Keterangan |
| --- | --- | --- |
| Framework | Next.js 16.5 (App Router) + React 19 | Halaman, API route, dan server action dalam satu proyek |
| Bahasa | TypeScript 5 (strict) | Tipe ketat di seluruh kode aplikasi |
| Styling | Tailwind CSS 4 (`@tailwindcss/turbopack`) | Token warna & font di `src/app/globals.css` |
| Database | SQLite (`prisma/dev.db`) | File lokal, tanpa server database |
| ORM | Prisma 6.19.3 | Skema, migrasi berversi, Prisma Client |
| Autentikasi | bcryptjs + cookie sesi HMAC-SHA256 | Hash kata sandi (10 rounds); token sesi httpOnly 8 jam ditandatangani `AUTH_SECRET` |
| Grafik | Recharts 3 | Grafik batang stok vs permintaan & rekomendasi restock di dashboard Admin (F-02) |
| Peta | Leaflet 1.9 + react-leaflet 5 | Peta rute interaktif (marker bernomor, polyline) dengan tile OpenStreetMap, tanpa API key (F-05) |
| Ikon | lucide-react | Ikon antarmuka |

---

## 3. Menjalankan di lokal

### Prasyarat

- Node.js **20.9 atau lebih baru** (diuji pada Node 26.13.1 dengan npm 11.20.0)
- npm (sudah termasuk dalam Node.js)

### Langkah

```bash
# 1. Pasang dependensi (sekaligus generate Prisma Client lewat postinstall)
npm install

# 2. Terapkan migrasi + isi data dummy
npm run db:setup

# 3. Jalankan server pengembangan
npm run dev
```

Buka <http://localhost:3000>. Kesehatan aplikasi dapat dicek di <http://localhost:3000/api/health>.

File database SQLite dibuat otomatis di `prisma/dev.db` dan tidak di-commit (lihat `.gitignore`). File `.env` juga **di-ignore** karena memuat konfigurasi lokal/rahasia — di clone baru, salin dulu dari contohnya:

```bash
cp .env.example .env      # Windows PowerShell: Copy-Item .env.example .env
```

Isi `.env`:

```env
DATABASE_URL="file:./dev.db"
ADMIN_API_KEY="unistock-admin-local-key"                  # API key endpoint Admin (integrasi/curl)
AUTH_SECRET="unistock-dev-secret-ganti-di-produksi-..."   # kunci HMAC cookie sesi login (ganti di produksi!)
```

Setelah `db:setup`, tabel `restock_predictions`, `visit_routes`, `visit_route_stops`, dan `visit_stop_items` masih kosong. Urutan pemakaian:

1. Jalankan `npm run dev`, buka <http://localhost:3000/login>, lalu masuk sebagai **Admin** (`admin@unistock.id` / `Admin@12345`) — diarahkan ke `/admin`.
2. Di dashboard, klik **Jalankan Prediksi** lalu **Buat Rute Hari Ini** (atau panggil `POST /api/predictions/generate` dan `POST /api/routes/generate`; lihat [bagian 7](#7-fitur-ai-1--prediksi-kebutuhan-restock-f-04-backend) dan [bagian 8](#8-fitur-ai-2--optimasi-rute-kunjungan-sales-f-05-backend)).
3. Keluar, lalu masuk sebagai **Sales** (`sales@unistock.id` / `Sales@12345`) — diarahkan ke `/sales` untuk melihat peta rute dan mencatat kunjungan.
4. Kembali sebagai Admin dan buka **Laporan & Ekspor** (`/admin/laporan`) untuk mengunduh CSV atau mencetak laporan.

> **Catatan Windows PowerShell:** bila `npm` diblokir kebijakan eksekusi skrip (`npm.ps1 cannot be loaded`), gunakan `npm.cmd` (misalnya `npm.cmd run db:setup`) atau jalankan perintah dari Command Prompt.

### Akses dari perangkat lain (HP, tablet, PC lain)

Aplikasi sudah responsif untuk layar kecil dan server mendengarkan di semua antarmuka jaringan (`-H 0.0.0.0` pada `npm run dev` / `npm run start`). Ada dua cara membukanya dari perangkat lain:

**1. Jaringan yang sama (LAN / Wi-Fi) — gratis & cepat**

```powershell
# cari alamat IPv4 komputer ini (mis. 192.168.102.119), lalu buka dari HP/PC lain:
ipconfig
#   http://192.168.102.119:3000
```

- HP/tablet harus terhubung ke Wi-Fi yang sama dengan komputer server.
- Izinkan **Node.js** melewati Windows Firewall saat diminta (profil Private/Public). Jika Wi-Fi kampus/kantor memakai *client isolation* (perangkat tidak bisa saling terhubung), gunakan hotspot ponsel atau cara kedua.
- Jika ingin ganti port: `set PORT=4000` (cmd) sebelum `npm run start`, atau `npm run start -- -p 4000`.

**2. Dari internet — URL publik HTTPS sementara (tanpa akun)**

```powershell
npm run share
```

Perintah ini menjalankan `scripts/share-public.ps1`: memastikan server lokal hidup, mengunduh **cloudflared** sekali ke `%USERPROFILE%\.local\cloudflared`, lalu membuat *Cloudflare Quick Tunnel* dan menampilkan alamat publik `https://<acak>.trycloudflare.com`. Alamat itu bisa dibuka dari perangkat mana pun yang terhubung internet (HP, tablet, laptop) selama proses tunnel berjalan; tekan `Ctrl+C` untuk menutupnya. URL berubah setiap kali tunnel dijalankan ulang.

> **Keamanan:** alamat publik dapat dikunjungi siapa saja yang mengetahuinya. Semua halaman kecuali `/login` tetap terlindungi sesi (cookie otomatis bertanda `Secure` di HTTPS), tetapi akun demo di README ini bersifat publik — jangan gunakan untuk data sungguhan, dan hentikan tunnel setelah demo selesai.

### Deploy ke Vercel (produksi) + database Turso

Aplikasi produksi berjalan di **https://uas-unistcokai.vercel.app** (proyek Vercel `alawiyah91/uas-unistcokai`, terhubung ke repo GitHub ini).

Karena filesystem Vercel bersifat sementara, database SQLite lokal (`prisma/dev.db`) tidak dapat dipakai di produksi. Produksi memakai **Turso Cloud (serverless SQLite)** yang dipasang lewat Vercel Marketplace:

| Komponen | Keterangan |
| --- | --- |
| Runtime database | `src/lib/prisma-client.ts` → `createPrismaClient()` memakai `@prisma/adapter-libsql` (Turso) bila `TURSO_DATABASE_URL` tersedia; jika tidak, tetap SQLite lokal `file:./dev.db` |
| Env Vercel (otomatis dari integrasi Turso) | `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` (Production, Preview, Development) |
| Env Vercel (manual) | `AUTH_SECRET` (rahasia HMAC sesi), `ADMIN_API_KEY` (untuk endpoint Admin via curl/API) |
| Skema remote | `prisma/migrations/*/migration.sql` diterapkan lewat `npm run db:turso` (`scripts/setup-remote-db.ts`) secara inkremental — migrasi yang sudah jalan dicatat di tabel `_app_migrations` sehingga penambahan migrasi baru tidak menghapus data |
| Data demo | `npx tsx prisma/seed.ts` dengan env Turso (10 toko, 6 produk, 480 histori, 2 akun) lalu `POST /api/predictions/generate` + `POST /api/routes/generate` |

**Menyiapkan / mengisi ulang database produksi (Turso):**

```powershell
# 1. Ambil kredensial Turso dari Vercel ke .env.local (butuh login: npx vercel login)
npx vercel env pull .env.local

# 2. Muat TURSO_DATABASE_URL & TURSO_AUTH_TOKEN ke sesi PowerShell ini
Get-Content .env.local | ForEach-Object {
  if ($_ -match '^(TURSO_DATABASE_URL|TURSO_AUTH_TOKEN)=(.*)$') {
    [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim('"'), 'Process')
  }
}

# 3. Terapkan migrasi (sekali) lalu seed data demo (mengosongkan tabel produksi!)
npm run db:turso
npx tsx prisma/seed.ts

# 4. Hapus .env.local agar pengembangan lokal kembali memakai SQLite lokal (.env)
Remove-Item .env.local
```

Setelah seeding, jalankan prediksi & rute untuk data produksi (dari dashboard Admin atau via API):

```powershell
$h = @{ "x-api-key" = "unistock-admin-local-key" }
Invoke-RestMethod -Method Post -Uri https://uas-unistcokai.vercel.app/api/predictions/generate -Headers $h
Invoke-RestMethod -Method Post -Uri https://uas-unistcokai.vercel.app/api/routes/generate -Headers $h
```

**Deploy ulang:**

```powershell
npx vercel --prod --yes     # deploy langsung dari folder proyek (butuh npx vercel login)
# atau cukup: git push origin main  → deploy otomatis lewat integrasi Git Vercel
```

> **Penting:** `.env.local` hasil `vercel env pull` berisi `TURSO_*` yang menunjuk ke database **produksi**; bila dibiarkan, `npm run dev`/`npm run start` di komputer akan memakai database Turso, bukan SQLite lokal. Hapus `.env.local` setelah selesai mengelola database remote. `.env`, `.env.local`, dan `.vercel/` tidak di-commit.

### Akun demo

| Peran | Nama | Email | Kata sandi |
| --- | --- | --- | --- |
| Admin / Supervisor Distribusi | Ni Komang Ayu Lestari | `admin@unistock.id` | `Admin@12345` |
| Sales Lapangan | I Wayan Agus Pratama | `sales@unistock.id` | `Sales@12345` |

Kata sandi disimpan di kolom `users.password_hash` sebagai hash bcrypt (prefix `$2b$10$`), bukan teks biasa. Di halaman login tersedia kartu akun demo yang dapat diklik untuk mengisi formulir otomatis. Sesi berlaku 8 jam dan disimpan pada cookie `unistock_session` (`HttpOnly`, `SameSite=Lax`, `Secure` otomatis bila diakses via HTTPS).

### Perintah npm

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan Next.js |
| `npm run build` | Build produksi |
| `npm run start` | Menjalankan hasil build produksi di semua antarmuka (`0.0.0.0:3000`) |
| `npm run share` | Membuat URL publik HTTPS sementara via Cloudflare Quick Tunnel (butuh server lokal berjalan) |
| `npm run lint` | ESLint |
| `npm run typecheck` | Pemeriksaan tipe TypeScript (`tsc --noEmit`) |
| `npm test` | 54 unit test: model AI (WMA, MAE, Nearest Neighbor, Haversine), utilitas tanggal, pembentuk CSV laporan, dan tautan Google Maps |
| `npm run db:setup` | Generate client + terapkan migrasi + seed (untuk pertama kali / clone baru) |
| `npm run db:seed` | Isi ulang data dummy (mengosongkan semua tabel lebih dulu; memakai Turso bila `TURSO_DATABASE_URL` diset) |
| `npm run db:turso` | Terapkan file migrasi ke database Turso/libSQL remote (produksi Vercel) |
| `npm run db:migrate` | Buat migrasi baru saat skema berubah (`-- --name nama_migrasi`) |
| `npm run db:deploy` | Terapkan migrasi yang sudah ada tanpa membuat baru |
| `npm run db:reset` | Reset database, terapkan ulang semua migrasi, lalu seed otomatis |
| `npm run db:studio` | Buka Prisma Studio untuk melihat/mengedit data |

---

## 4. Struktur folder

```text
.
├─ prisma/
│  ├─ schema.prisma              # 7 tabel inti + visit_stop_items + relasi + indeks
│  ├─ seed.ts                    # Orkestrator seeder (reset → users → products → stores → sales_history)
│  ├─ seed/data/                 # users.ts, stores.ts (10 toko), products.ts (6 SKU + profil permintaan)
│  ├─ seed/lib/                  # random.ts (PRNG deterministik), sales-simulator.ts
│  └─ migrations/                # 20261221104248_init, 20261221110148_visit_stop_items
├─ src/
│  ├─ proxy.ts                   # Penjaga rute /admin, /sales, /login (redirect 307 sesuai peran)
│  ├─ app/
│  │  ├─ layout.tsx, page.tsx, globals.css, icon.svg   # Root layout + "/" (redirect ke /login)
│  │  ├─ login/page.tsx           # F-01: halaman login (panel merek + form + akun demo)
│  │  ├─ admin/
│  │  │  ├─ layout.tsx            # Guard sesi Admin + AppShell
│  │  │  ├─ page.tsx              # F-02: dashboard KPI, grafik Recharts, tabel prioritas, rute
│  │  │  ├─ laporan/page.tsx      # F-07: laporan, filter, tombol CSV & cetak, riwayat aktivitas
│  │  │  └─ riwayat/page.tsx      # Riwayat & Aktivitas: audit, sesi prediksi, rute (arsip), kunjungan
│  │  ├─ sales/
│  │  │  ├─ layout.tsx            # Guard sesi Sales + AppShell
│  │  │  └─ page.tsx              # F-05 & F-06: peta rute, urutan stop, navigasi tanggal
│  │  └─ api/
│  │     ├─ auth/login|logout|me/route.ts          # F-01: login, logout, sesi saat ini
│  │     ├─ predictions/route.ts                   # GET  /api/predictions
│  │     ├─ predictions/generate/route.ts          # POST /api/predictions/generate
│  │     ├─ routes/route.ts                        # GET  /api/routes
│  │     ├─ routes/generate/route.ts               # POST /api/routes/generate
│  │     ├─ routes/[id]/route.ts                   # GET  /api/routes/:id
│  │     ├─ routes/[id]/stops/[stopId]/route.ts    # PATCH kunjungan (F-06)
│  │     ├─ reports/export/route.ts                # GET  CSV prediksi / rute (F-07)
│  │     └─ health/route.ts                        # GET  /api/health
│  ├─ components/
│  │  ├─ auth/login-form.tsx      # Form login (client)
│  │  ├─ layout/                  # app-shell (sidebar admin/sales, topbar, logout)
│  │  ├─ admin/                   # kpi-card, stock-demand-chart (Recharts), priority-summary-card,
│  │  │                           # admin-actions (generate), print-button
│  │  ├─ sales/                   # route-workspace (peta + daftar stop + modal kunjungan),
│  │  │                           # route-map (dynamic ssr:false), route-map-canvas (react-leaflet)
│  │  ├─ brand/logo.tsx, ui/      # skeleton, status-badge (prioritas & status rute)
│  └─ lib/
│     ├─ auth/                    # password.ts, token.ts (HMAC sesi), session.ts (cookie), admin.ts (guard)
│     ├─ api/                     # response.ts (apiSuccess/apiError), request.ts (parser)
│     ├─ forecasting/             # wma.ts + wma.test.ts, service.ts, types.ts   (F-04)
│     ├─ routing/                 # geo.ts, nearest-neighbor.ts + routing.test.ts, service.ts,
│     │                           # visits.ts (F-06), types.ts                    (F-05)
│     ├─ activity/logger.ts       # logActivity: jejak audit append-only (activity_logs)
│     ├─ reporting/               # service.ts (dashboard/laporan), history.ts (riwayat), csv.ts + csv.test.ts
│     ├─ maps.ts + maps.test.ts   # buildGoogleMapsUrl: tautan navigasi/pencarian Google Maps
│     ├─ prisma.ts, prisma-client.ts  # singleton + factory SQLite lokal / Turso (Vercel)
│     ├─ constants.ts, dates.ts, math.ts, utils.ts
├─ scripts/share-public.ps1       # npm run share: Cloudflare Quick Tunnel untuk akses dari perangkat mana pun
├─ scripts/setup-remote-db.ts     # npm run db:turso: terapkan migrasi ke database Turso (produksi Vercel)
├─ .env.example                   # contoh DATABASE_URL, ADMIN_API_KEY, AUTH_SECRET (salin ke .env; .env di-ignore)
├─ next.config.ts                 # Cache Components + Partial Prefetching + Tailwind
└─ package.json
```

---

## 5. Skema database

Sumber kebenaran: [`prisma/schema.prisma`](prisma/schema.prisma). Tabel memakai nama snake_case sesuai PRD (`@@map`), sedangkan model Prisma memakai PascalCase.

```text
users 1 ────< stores                (stores.assigned_sales_id → users.id, ON DELETE SET NULL)
users 1 ────< visit_routes          (visit_routes.sales_id → users.id, ON DELETE CASCADE)
stores 1 ───< sales_history >─── 1 products
stores 1 ───< restock_predictions >─── 1 products
visit_routes 1 ───< visit_route_stops >─── 1 stores
visit_route_stops 1 ───< visit_stop_items >─── 1 products   (kondisi terkini, F-06)
visit_route_stops 1 ───< visit_stop_logs                           (riwayat pembaruan kunjungan)
prediction_runs 1 ───< restock_predictions >─── 1 stores / products (riwayat sesi prediksi)
users 1 ───< activity_logs                                         (jejak audit, append-only)
```

| Tabel | Kolom | Relasi & constraint |
| --- | --- | --- |
| `users` | `id` PK, `name`, `email` UNIQUE, `password_hash`, `role` (`admin` \| `sales`), `created_at` | Induk untuk `stores` dan `visit_routes` |
| `stores` | `id` PK, `store_code` UNIQUE, `name`, `address`, `latitude`, `longitude`, `assigned_sales_id` FK | `assigned_sales_id` → `users.id` (nullable, `SetNull`) |
| `products` | `id` PK, `sku_code` UNIQUE, `name`, `category`, `unit_price` (Rupiah, integer), `safety_stock` (unit) | Dirujuk `sales_history` dan `restock_predictions` |
| `sales_history` | `id` PK, `store_id` FK, `product_id` FK, `week_number` (ISO 1–53), `current_stock`, `units_sold`, `recorded_at` | UNIQUE `(store_id, product_id, recorded_at)`; cascade delete |
| `restock_predictions` | `id` PK, `store_id` FK, `product_id` FK, `predicted_demand`, `recommended_restock`, `priority_level` (`tinggi` \| `sedang` \| `rendah`), `actual_demand` (nullable), `mae_error` (nullable), `generated_at` | Cascade delete; indeks `priority_level` |
| `visit_routes` | `id` PK, `sales_id` FK, `route_date`, `initial_distance_km`, `optimized_distance_km`, `status` (`planned` \| `in_progress` \| `completed`) | `sales_id` → `users.id` (cascade); indeks `(sales_id, route_date)` |
| `visit_route_stops` | `id` PK, `route_id` FK, `store_id` FK, `visit_order`, `distance_from_prev_km`, `is_visited`, `notes` (nullable) | UNIQUE `(route_id, visit_order)` dan `(route_id, store_id)`; cascade delete |
| `visit_stop_items` *(pendukung F-06)* | `id` PK, `stop_id` FK, `product_id` FK, `actual_stock`, `order_quantity`, `recorded_at` | UNIQUE `(stop_id, product_id)`; cascade delete — kondisi TERKINI stok opname & order per produk saat kunjungan |
| `prediction_runs` *(riwayat F-04)* | `id` PK, `generated_at`, `triggered_by`, `triggered_by_name`, `trigger_source`, `mae`, `holdout_week_number`, `evaluation_samples`, `total_predictions`, `priority_tinggi/sedang/rendah`, `total_recommended_restock`, `total_predicted_demand`, `out_of_stock_count` | Satu baris per eksekusi prediksi; `restock_predictions.run_id` → `prediction_runs.id` (cascade). Prediksi lama tidak dihapus |
| `visit_stop_logs` *(riwayat F-06)* | `id` PK, `stop_id` FK, `route_id`, `store_id`, `user_id`, `user_name`, `is_visited`, `notes`, `items_json`, `stock_changes`, `created_at` | Append-only: setiap PATCH kunjungan menambah baris snapshot (item, catatan, status, stok sebelum → sesudah) |
| `activity_logs` *(jejak audit)* | `id` PK, `user_id` FK (SetNull), `user_name`, `user_role`, `action`, `entity_type`, `entity_id`, `summary`, `metadata` (JSON), `created_at` | Append-only: `prediction.generate`, `route.generate`, `route.archive`, `visit.update` |

**Catatan desain**

- **Enum disimpan sebagai `String`** karena SQLite tidak mendukung ENUM native. Nilai yang sah, label, dan ambang prioritas didefinisikan di `src/lib/constants.ts` (`ROLES`, `PRIORITY_LEVELS`, `ROUTE_STATUSES`, `getPriorityLevel()`).
- **Uang memakai integer Rupiah** (`products.unit_price`) agar tidak ada galat pembulatan.
- **Angka prediksi memakai `Float`** (`predicted_demand`, `recommended_restock`, `actual_demand`, `mae_error`) supaya hasil perhitungan model tersimpan apa adanya; pembulatan dilakukan saat ditampilkan.
- **`actual_demand` dan `mae_error` nullable** karena saat prediksi dibuat, realisasi penjualan minggu tersebut belum diketahui.
- **`week_number`** mengikuti nomor minggu ISO-8601 dari `recorded_at` (akhir minggu = hari Minggu pukul 00.00 UTC).
- **`visit_routes.status`** default `planned`; **`visit_route_stops.is_visited`** default `false`.
- Penghapusan toko/produk/rute otomatis menghapus baris turunannya (`onDelete: Cascade`), kecuali penghapusan akun sales: toko tetap ada dengan `assigned_sales_id = NULL`.

---

## 6. Data dummy (seeder)

> **Catatan rilis awal:** angka pada bagian 6.1–6.4 (10 toko, 6 SKU, 480 baris, 8 minggu, 2 akun) menggambarkan rilis sebelum penyesuaian PRD v2. Data dummy yang berlaku sekarang adalah **25 toko, 15 SKU, 4.500 baris (12 minggu), 3 akun** — lihat **bagian 0.1** dan `prisma/seed/data/`.

Jalankan `npm run db:seed`. Seeder **mengosongkan seluruh tabel lebih dulu** (termasuk prediksi dan rute), mereset autoincrement SQLite, lalu mengisi data baru. Data penjualan dibangkitkan dengan PRNG ber-seed tetap per kombinasi toko–produk, sehingga hasilnya **selalu sama** untuk tanggal eksekusi yang sama.

### 6.1 Pengguna (2)

| Email | Peran | Kata sandi (mentah, hanya untuk demo) |
| --- | --- | --- |
| `admin@unistock.id` | `admin` | `Admin@12345` |
| `sales@unistock.id` | `sales` | `Sales@12345` |

### 6.2 Toko (10) — Denpasar Selatan, Bali

Semua toko ditugaskan ke sales lapangan `sales@unistock.id`. Titik awal rute (depot): **Depot Distribusi Unilever Denpasar Selatan**, Jl. Raya Sesetan No. 88, Sesetan — `-8.6985, 115.2135`.

| Kode | Nama toko | Alamat | Latitude | Longitude | Jarak dari depot |
| --- | --- | --- | ---: | ---: | ---: |
| STR-001 | Warung Bu Made | Jl. Raya Sesetan No. 152, Sesetan | -8.6938 | 115.2142 | 0,53 km |
| STR-002 | Toko Sumber Rejeki | Jl. Raya Pemogan No. 45, Pemogan | -8.7052 | 115.2093 | 0,88 km |
| STR-003 | Warung Sari Wangi | Jl. Tukad Badung No. 27, Renon | -8.6812 | 115.2238 | 2,23 km |
| STR-004 | Toko Berkah Jaya | Jl. Tukad Balian No. 88, Renon | -8.6788 | 115.2295 | 2,81 km |
| STR-005 | Warung Ni Luh | Jl. Bypass Ngurah Rai No. 210, Sidakarya | -8.7128 | 115.2248 | 2,02 km |
| STR-006 | Toko Anugerah | Jl. Raya Sesetan No. 310, Sesetan | -8.7012 | 115.2168 | 0,47 km |
| STR-007 | Warung Merta Jaya | Jl. Raya Kediri No. 12, Panjer | -8.6884 | 115.2286 | 2,00 km |
| STR-008 | Toko Sinar Abadi | Jl. Raya Pemogan No. 190, Pedungan | -8.7086 | 115.2052 | 1,45 km |
| STR-009 | Warung Dewi Sri | Jl. Danau Tamblingan No. 76, Sanur | -8.6893 | 115.2568 | 4,87 km |
| STR-010 | Toko Harapan | Jl. Danau Poso No. 18, Sanur Kauh | -8.7015 | 115.2482 | 3,83 km |

Seluruh koordinat berada di wilayah Denpasar Selatan dan berjarak ± 0,5–5 km dari depot (dihitung dengan Haversine).

### 6.3 Produk (6 SKU Unilever)

| SKU | Nama produk | Kategori | Harga satuan | Safety stock | Permintaan dasar/minggu* |
| --- | --- | --- | ---: | ---: | ---: |
| UNV-LF-085 | Lifebuoy Sabun Mandi Batang 85g | Personal Care | Rp 4.500 | 8 | 22 |
| UNV-SL-750 | Sunlight Jeruk Nipis 750ml | Home Care | Rp 17.500 | 6 | 16 |
| UNV-RN-770 | Rinso Anti Noda 770g | Home Care | Rp 20.500 | 5 | 11 |
| UNV-PD-190 | Pepsodent Pencegah Gigi Berlubang 190g | Personal Care | Rp 14.500 | 6 | 15 |
| UNV-BG-520 | Bango Kecap Manis Pouch 520ml | Foods | Rp 22.000 | 5 | 12 |
| UNV-ML-800 | Molto Pewangi Pakaian Mawar 800ml | Home Care | Rp 19.000 | 4 | 8 |

\* Permintaan dasar adalah parameter simulator untuk warung ukuran sedang (`demandFactor = 1.0`); tiap toko memiliki faktor ukuran 0,80–1,35.

### 6.4 Histori penjualan mingguan (480 baris)

- **Cakupan:** 10 toko × 6 produk × 8 minggu = **480 baris** `sales_history`; setiap kombinasi toko–produk punya tepat 8 catatan mingguan.
- **Periode:** 8 minggu terakhir dihitung dari tanggal seeder dijalankan, berakhir pada hari Minggu terakhir. Contoh pada 21 Desember 2026: **1 November 2026 s.d. 20 Desember 2026** (minggu ISO 44–51). Bila dijalankan di tanggal lain, periode dan angkanya ikut bergeser.
- **Cara simulasi** (`prisma/seed/lib/sales-simulator.ts`):
  - permintaan = dasar × faktor toko × tren mingguan (−2% s.d. +2,5%/minggu) × musiman × noise ±9–12%;
  - `units_sold` tidak dapat melebihi stok tersedia (mencerminkan *lost sales* saat OOS);
  - `current_stock` adalah sisa stok akhir minggu;
  - restock terjadi di akhir minggu bila stok turun di bawah `safety_stock + 30%` kebutuhan mingguan, dengan target 1,45–2,05 minggu kebutuhan + safety stock (siklus ± 2 minggu);
  - separuh kombinasi dimulai dengan stok awal rendah agar fase siklus restock bervariasi, sehingga sebaran prioritas restock (tinggi/sedang/rendah) seimbang dan cocok untuk menguji F-04/F-05.
- **Contoh hasil seed (21 Desember 2026):** total **7.061 unit** terjual, estimasi nilai jual **Rp 104.487.000**, `units_sold` 6–30 unit/minggu, `current_stock` 0–34 unit. Jika model WMA dijalankan atas data ini, hasilnya 12 kombinasi prioritas tinggi, 15 sedang, dan 33 rendah (lihat bagian 7).

> Seeder tidak mengisi `restock_predictions`, `visit_routes`, dan `visit_route_stops` karena ketiganya adalah keluaran fitur AI yang harus dihitung nyata oleh backend, bukan data statis. Tabel `restock_predictions` diisi oleh `POST /api/predictions/generate`, lalu `visit_routes` + `visit_route_stops` diisi oleh `POST /api/routes/generate`.

---

## 7. Fitur AI 1 — Prediksi Kebutuhan Restock (F-04 backend)

> **Catatan rilis awal:** uraian Weighted Moving Average + backtest MAE di bagian 7.1–7.4 adalah implementasi generasi pertama. Model yang berlaku sekarang adalah **Random Forest Regressor** dengan evaluasi **MAE/RMSE/MAPE** pada data uji 20% dan baseline Linear Regression (risiko OOS berbasis days of supply) — lihat **bagian 0.2**. Modul WMA (`src/lib/forecasting/wma.ts`) tetap dipertahankan untuk fungsi bantu (`calculateRecommendedRestock`, `roundTo`) dan pengujiannya.

Implementasi PRD bagian 4.1. Seluruh perhitungan dilakukan di backend dari data `sales_history` (bukan angka acak atau simulasi statis). Kode: `src/lib/forecasting/`.

### 7.1 Algoritma

Untuk setiap kombinasi toko × produk yang memiliki minimal **4 minggu** histori (`FORECAST.MIN_HISTORY_WEEKS`):

1. **Prediksi permintaan (`predicted_demand`)** — Weighted Moving Average atas maksimal 8 minggu terakhir (`FORECAST.WMA_WINDOW`), dengan bobot menurun dari minggu terbaru ke terlama: `8, 7, 6, 5, 4, 3, 2, 1` (dinormalisasi dengan jumlah bobot yang terpakai).

   ```text
   predicted_demand = Σ (bobot_i × units_sold_i) / Σ bobot_i
   ```

2. **Stok saat ini** — `current_stock` dari catatan `sales_history` terakhir kombinasi tersebut.
3. **Rekomendasi restock** — `recommended_restock = max(0, (predicted_demand + safety_stock) − current_stock)`, dengan `safety_stock` dari tabel `products`.
4. **Prioritas** — rasio `current_stock / predicted_demand`: `≤ 20%` → **tinggi**, `> 20%` s.d. `≤ 50%` → **sedang**, `> 50%` → **rendah** (`getPriorityLevel()` di `src/lib/constants.ts`).
5. **Evaluasi MAE** — backtest satu langkah ke depan: prediksi WMA untuk **minggu terakhir** dihitung hanya dari minggu-minggu sebelumnya (7 minggu, bobot 8..2), lalu dibandingkan dengan penjualan aktual minggu terakhir.
   - `actual_demand` = `units_sold` aktual minggu holdout.
   - `mae_error` = `|prediksi_backtest − actual_demand|` untuk tiap kombinasi.
   - **MAE global** = rata-rata `mae_error` seluruh kombinasi pada minggu holdout.

Semua nilai disimpan dengan pembulatan 2 desimal. `actual_demand` dan `mae_error` diisi dari minggu holdout sehingga evaluasi selalu melekat pada snapshot prediksi.

### 7.2 Penyimpanan

- Tabel `restock_predictions` menyimpan **snapshot prediksi terbaru**: satu baris per kombinasi toko × produk (60 baris untuk data demo), semuanya dengan `generated_at` yang sama.
- Setiap kali generate dijalankan, snapshot lama dihapus dan diganti dalam satu transaksi (`DELETE` + `INSERT`). Prosesnya idempoten: menjalankan ulang tidak menggandakan baris dan nilainya sama selama data histori tidak berubah.
- `npm run db:seed` / `db:reset` mengosongkan tabel ini; jalankan generate lagi setelah seeding.

### 7.3 Endpoint API (khusus Admin)

Respons sukses memakai amplop `{ data, meta? }`; respons galat `{ error: { code, message, details? } }`.

**Autentikasi sementara:** sampai login F-01 tersedia, endpoint Admin dilindungi API key pada header `x-api-key` (atau `Authorization: Bearer <key>`) yang nilainya diatur lewat `ADMIN_API_KEY` di `.env` (default lokal: `unistock-admin-local-key`). Tanpa key atau key salah → `401 UNAUTHORIZED`. Guard ada di `src/lib/auth/admin.ts` (`requireAdmin`) dan nantinya diperluas untuk menerima sesi dengan `users.role = "admin"` tanpa mengubah route handler.

| Method | Path | Fungsi |
| --- | --- | --- |
| `POST` | `/api/predictions/generate` | Jalankan WMA + MAE dari `sales_history`, simpan snapshot ke `restock_predictions` → `201` |
| `GET` | `/api/predictions` | Ambil snapshot terbaru; mendukung filter `priority`, `storeId`, `productId` |

Contoh pemanggilan (bash / Command Prompt):

```bash
# 1. Jalankan prediksi (snapshot diperbarui)
curl -X POST http://localhost:3000/api/predictions/generate \
  -H "x-api-key: unistock-admin-local-key"

# 2. Ambil semua hasil prediksi
curl http://localhost:3000/api/predictions \
  -H "x-api-key: unistock-admin-local-key"

# 3. Filter prioritas tinggi untuk satu toko
curl "http://localhost:3000/api/predictions?priority=tinggi&storeId=1" \
  -H "x-api-key: unistock-admin-local-key"
```

PowerShell:

```powershell
$headers = @{ "x-api-key" = "unistock-admin-local-key" }
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/predictions/generate -Headers $headers
Invoke-RestMethod -Uri "http://localhost:3000/api/predictions?priority=tinggi" -Headers $headers
```

**Query parameter `GET /api/predictions`**

| Parameter | Nilai | Keterangan |
| --- | --- | --- |
| `priority` | `tinggi` \| `sedang` \| `rendah` | Menyaring daftar `predictions` |
| `storeId` | bilangan bulat positif | Menyaring berdasarkan toko |
| `productId` | bilangan bulat positif | Menyaring berdasarkan produk |

Nilai tidak valid → `400 BAD_REQUEST`. Parameter kosong dianggap tidak difilter. `summary` dan `evaluation` selalu dihitung atas **seluruh snapshot** (tidak terpengaruh filter), sedangkan `meta.total` = jumlah baris setelah filter.

**Bentuk respons** (contoh ringkas dari data demo):

```json
{
  "data": {
    "generatedAt": "2026-12-21T11:05:12.345Z",
    "model": {
      "name": "Weighted Moving Average (WMA)",
      "window": 8,
      "weights": [8, 7, 6, 5, 4, 3, 2, 1],
      "minHistoryWeeks": 4
    },
    "evaluation": {
      "method": "MAE",
      "holdoutWeekNumber": 51,
      "holdoutRecordedAt": "2026-12-20T00:00:00.000Z",
      "samples": 60,
      "mae": 0.89,
      "description": "Backtest satu langkah ke depan: ..."
    },
    "summary": {
      "totalPredictions": 60,
      "priorityCounts": { "tinggi": 12, "sedang": 15, "rendah": 33 },
      "totalRecommendedRestock": 604.89,
      "totalPredictedDemand": 881.02,
      "averagePredictedDemand": 14.68,
      "outOfStockCount": 7
    },
    "predictions": ["... 60 item ..."]
  },
  "meta": {
    "total": 60,
    "totalInSnapshot": 60,
    "filters": { "priority": null, "storeId": null, "productId": null }
  }
}
```

Setiap item `predictions` berisi: `id`, `storeId`, `storeCode`, `storeName`, `productId`, `skuCode`, `productName`, `category`, `unitPrice`, `safetyStock`, `currentStock`, `latestUnitsSold`, `historyWeeks`, `predictedDemand`, `recommendedRestock`, `priorityLevel`, `stockToPredictedRatio`, `actualDemand`, `maeError`, `generatedAt`. Urutan daftar: prioritas (tinggi → sedang → rendah), lalu `recommendedRestock` terbesar.

`POST /api/predictions/generate` mengembalikan `data` yang sama dengan `GET`, ditambah `meta.skipped` (kombinasi yang histori penjualannya < 4 minggu; kosong untuk data demo). Bila tidak ada satu pun kombinasi yang cukup histori → `422 INSUFFICIENT_HISTORY` dan snapshot lama tidak diubah. Sebelum prediksi pernah dijalankan, `GET /api/predictions` mengembalikan `200` dengan `generatedAt: null`, `predictions: []`, `evaluation: null`, dan ringkasan bernilai nol.

**Contoh hasil pada data demo (seed 21 Desember 2026)**

| Metrik | Nilai |
| --- | --- |
| Kombinasi diprediksi | 60 (10 toko × 6 produk) |
| Minggu holdout MAE | ISO 51 (20 Desember 2026), 60 sampel |
| MAE | 0,89 unit/minggu |
| Prioritas tinggi / sedang / rendah | 12 / 15 / 33 |
| Total rekomendasi restock | 604,89 unit |
| Total prediksi permintaan | 881,02 unit |
| Kombinasi stok habis (0 unit) | 7 |
| Contoh baris teratas | STR-001 · Lifebuoy Sabun Mandi Batang 85g — prediksi 23,83; safety stock 8; stok 1 → rekomendasi 30,83; prioritas tinggi |

> Angka dapat berbeda bila `npm run db:seed` dijalankan pada tanggal lain, karena periode 8 minggu mengikuti tanggal eksekusi.

### 7.4 Pengujian

- `npm test` — 17 unit test forecasting (`node:test` via `tsx`) untuk WMA, backtest MAE, rekomendasi restock, ambang prioritas, dan pembulatan (total 54 bersama unit test routing, tanggal, CSV, dan tautan Google Maps).
- Verifikasi end-to-end: 56 pemeriksaan API (guard Admin, validasi query, filter, idempotensi generate, konsistensi rumus) serta pengecekan independen 60 baris `restock_predictions` terhadap `sales_history` tanpa selisih.

---

## 8. Fitur AI 2 — Optimasi Rute Kunjungan Sales (F-05 backend)

> **Catatan rilis awal:** algoritma Nearest Neighbor murni di bagian 8.1–8.4 telah diganti **Weighted Nearest Neighbor** (bobot urgensi OOS + Haversine, baseline rute statis alfabetis) — lihat **bagian 0.3**.

Implementasi PRD bagian 4.2. Kode: `src/lib/routing/`.

### 8.1 Algoritma

1. **Input** — titik awal depot (`DEPOT`: Depot Distribusi Unilever Denpasar Selatan, `-8.6985, 115.2135`) dan daftar toko yang memiliki minimal satu produk dengan `priority_level` **tinggi** atau **sedang** pada snapshot `restock_predictions`. Toko dibatasi pada yang ditugaskan ke sales terpilih (`assigned_sales_id`) atau belum ditugaskan ke sales mana pun.
2. **Jarak** — rumus Haversine (km) untuk setiap pasangan titik dengan radius bumi 6.371 km (`ROUTE_OPTIMIZATION.EARTH_RADIUS_KM`):

   ```text
   a = sin²(Δφ/2) + cos φ1 · cos φ2 · sin²(Δλ/2)
   d = 2R · asin(√a)
   ```

3. **Rute awal (baseline)** — toko-toko tersebut dalam urutan default kode toko menaik (`STR-001 … STR-010`), dihitung jaraknya depot → … → depot. Inilah pembanding "rute awal" sebelum optimasi.
4. **Rute optimal** — **Nearest Neighbor Heuristic (TSP)**: mulai dari depot, selalu kunjungi toko belum dikunjungi yang paling dekat dengan posisi saat ini; jarak seri dipecah dengan id toko terkecil (deterministik); tutup kembali ke depot.
5. **Perbandingan** — `savingsKm = initial − optimized`; `savingsPercent = savingsKm / initial × 100` (2 desimal). Bila rute optimal ternyata lebih jauh, nilainya dilaporkan apa adanya (negatif).
6. **Estimasi durasi** — `optimized / 20 km/jam × 60 + jumlah toko × 15 menit` (`ROUTE_OPTIMIZATION.AVERAGE_SPEED_KMH`, `SERVICE_TIME_MINUTES`).

**Contoh hasil pada data demo (seed 21 Desember 2026, prediksi F-04 sudah dijalankan)**

| Metrik | Nilai |
| --- | --- |
| Toko prioritas tinggi/sedang | 10 toko (setiap toko punya minimal satu produk tinggi/sedang) |
| Jarak rute awal (urutan kode toko) | 27,96 km |
| Jarak rute optimal (Nearest Neighbor) | 18,60 km |
| Penghematan | 9,36 km (**33,48%**) |
| Leg toko terakhir → depot | 3,83 km |
| Estimasi durasi kunjungan | 206 menit (≈ 3 jam 26 menit) |

Urutan kunjungan optimal beserta jarak dari titik sebelumnya:

```text
Depot
  → STR-006 Toko Anugerah      (0,47 km)
  → STR-001 Warung Bu Made     (0,87 km)
  → STR-002 Toko Sumber Rejeki (1,38 km)
  → STR-008 Toko Sinar Abadi   (0,59 km)
  → STR-005 Warung Ni Luh      (2,20 km)
  → STR-007 Warung Merta Jaya  (2,75 km)
  → STR-003 Warung Sari Wangi  (0,96 km)
  → STR-004 Toko Berkah Jaya   (0,68 km)
  → STR-009 Warung Dewi Sri    (3,22 km)
  → STR-010 Toko Harapan       (1,65 km)
  → Depot                      (3,83 km)
```

> Angka dapat berbeda bila data histori/prediksi berubah, karena daftar toko kandidat dan snapshot prioritas mengikuti isi database saat rute dibuat.

### 8.2 Penyimpanan

- `visit_routes` — `sales_id`, `route_date` (disimpan sebagai pukul 00.00 UTC untuk tanggal `YYYY-MM-DD`), `initial_distance_km`, `optimized_distance_km`, `status = 'planned'`.
- `visit_route_stops` — satu baris per toko: `visit_order` 1..n, `distance_from_prev_km` (leg dari depot untuk urutan 1, atau dari toko sebelumnya), `is_visited = false`, `notes = null`.
- **Satu rute per (sales, tanggal).** Generate ulang untuk sales & tanggal yang sama akan mengganti rute berstatus `planned` (id baru; id lama dilaporkan di `meta.replacedRouteIds`). Bila rute sudah `in_progress` atau `completed`, pembuatan rute ditolak `409 ROUTE_LOCKED` dan rute lama tidak diubah.
- Seluruh penulisan (cek rute terkunci, hapus rute planned lama, buat rute + stop) berjalan dalam satu transaksi.

### 8.3 Endpoint API (khusus Admin)

Guard sama dengan F-04: header `x-api-key` (atau `Authorization: Bearer`) dengan nilai `ADMIN_API_KEY`.

| Method | Path | Fungsi |
| --- | --- | --- |
| `POST` | `/api/routes/generate` | Bentuk rute optimal (Nearest Neighbor + Haversine), simpan ke `visit_routes` & `visit_route_stops` → `201` |
| `GET` | `/api/routes` | Daftar rute tersimpan (terbaru lebih dulu); filter `salesId`, `status`, `routeDate` |
| `GET` | `/api/routes/[id]` | Detail satu rute: urutan kunjungan, jarak tiap leg, perbandingan & penghematan |

**Body `POST /api/routes/generate`** (JSON, opsional — body kosong diperbolehkan):

| Field | Tipe | Default | Keterangan |
| --- | --- | --- | --- |
| `salesId` | bilangan bulat positif | satu-satunya akun `sales` | Harus akun ber-role `sales`. Bila ada lebih dari satu akun sales dan field ini kosong → `400` |
| `routeDate` | `"YYYY-MM-DD"` | hari ini di zona `Asia/Makassar` (WITA) | Tanggal kunjungan; tanggal yang tidak ada di kalender (mis. `2026-02-30`) ditolak |

**Query `GET /api/routes`**: `salesId` (integer positif), `status` (`planned` | `in_progress` | `completed`), `routeDate` (`YYYY-MM-DD`). Nilai tidak valid → `400 BAD_REQUEST`; parameter kosong dianggap tidak difilter.

**Kode galat penting**

| HTTP | `error.code` | Kapan terjadi |
| --- | --- | --- |
| `400` | `BAD_REQUEST` | Body/query tidak valid; lebih dari satu akun sales tetapi `salesId` tidak diisi; id rute bukan bilangan bulat positif |
| `401` | `UNAUTHORIZED` | API key tidak ada atau salah |
| `404` | `SALES_NOT_FOUND` | `salesId` bukan akun sales / tidak ditemukan |
| `404` | `ROUTE_NOT_FOUND` | Id rute tidak ditemukan pada `GET /api/routes/[id]` |
| `409` | `ROUTE_LOCKED` | Rute sales pada tanggal tersebut sudah `in_progress`/`completed` |
| `422` | `PREDICTIONS_NOT_FOUND` | Belum ada snapshot `restock_predictions` → jalankan `POST /api/predictions/generate` dulu |
| `422` | `NO_PRIORITY_STORES` | Tidak ada produk/toko prioritas tinggi/sedang untuk sales tersebut (mis. semua prioritas rendah, atau toko tidak ditugaskan ke sales itu) |

**Contoh pemanggilan**

```bash
# 1. Pastikan prediksi restock sudah ada
curl -X POST http://localhost:3000/api/predictions/generate \
  -H "x-api-key: unistock-admin-local-key"

# 2. Bentuk rute optimal untuk hari ini (sales tunggal, tanggal default)
curl -X POST http://localhost:3000/api/routes/generate \
  -H "x-api-key: unistock-admin-local-key"

# 3. Rute untuk sales & tanggal tertentu
curl -X POST http://localhost:3000/api/routes/generate \
  -H "x-api-key: unistock-admin-local-key" \
  -H "Content-Type: application/json" \
  -d "{\"salesId\":2,\"routeDate\":\"2026-12-23\"}"

# 4. Lihat daftar & detail rute
curl http://localhost:3000/api/routes -H "x-api-key: unistock-admin-local-key"
curl "http://localhost:3000/api/routes?status=planned&routeDate=2026-12-21" \
  -H "x-api-key: unistock-admin-local-key"
curl http://localhost:3000/api/routes/1 -H "x-api-key: unistock-admin-local-key"
```

PowerShell:

```powershell
$h = @{ "x-api-key" = "unistock-admin-local-key" }
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/routes/generate -Headers $h
Invoke-RestMethod -Uri "http://localhost:3000/api/routes?status=planned" -Headers $h
```

**Bentuk respons `POST /api/routes/generate`** (ringkas, data demo):

```json
{
  "data": {
    "id": 6,
    "salesId": 2,
    "salesName": "I Wayan Agus Pratama",
    "salesEmail": "sales@unistock.id",
    "routeDate": "2026-12-21",
    "status": "planned",
    "initialDistanceKm": 27.96,
    "optimizedDistanceKm": 18.6,
    "savingsKm": 9.36,
    "savingsPercent": 33.48,
    "returnToDepotKm": 3.83,
    "estimatedDurationMinutes": 206,
    "totalStops": 10,
    "completedStops": 0,
    "depot": {
      "name": "Depot Distribusi Unilever Denpasar Selatan",
      "address": "Jl. Raya Sesetan No. 88, Sesetan, Denpasar Selatan, Bali 80223",
      "latitude": -8.6985,
      "longitude": 115.2135
    },
    "stops": [
      {
        "id": 51,
        "visitOrder": 1,
        "storeId": 6,
        "storeCode": "STR-006",
        "storeName": "Toko Anugerah",
        "address": "Jl. Raya Sesetan No. 310, Sesetan, Denpasar Selatan, Bali 80223",
        "latitude": -8.7012,
        "longitude": 115.2168,
        "distanceFromPrevKm": 0.47,
        "isVisited": false,
        "notes": null,
        "storePriority": "tinggi",
        "priorityCounts": { "tinggi": 1, "sedang": 2, "rendah": 3 }
      }
    ]
  },
  "meta": { "replacedRouteIds": [], "candidateStoreCount": 10 }
}
```

- Setiap stop memuat `storePriority` (prioritas tertinggi di antara produk toko pada snapshot prediksi) dan `priorityCounts` (jumlah produk tinggi/sedang/rendah).
- `GET /api/routes` → `{ data: { routes: VisitRouteItem[] }, meta: { total, filters } }`; `GET /api/routes/[id]` → `{ data: VisitRouteItem }`.
- `returnToDepotKm`, `savingsKm`, `savingsPercent`, dan `estimatedDurationMinutes` dihitung dari data tersimpan (tidak disimpan ulang di kolom terpisah).

### 8.4 Pengujian

- `npm test` — 21 unit test routing & tanggal (Haversine, Nearest Neighbor + tie-break, evaluasi leg/total, penghematan, estimasi durasi, parsing tanggal WITA) — total 54 bersama unit test forecasting, CSV laporan, dan tautan Google Maps.
- Setiap stop pada DTO rute kini juga memuat `items` (hasil stock opname & order restock dari `visit_stop_items`, kosong bila belum dicatat) — lihat bagian 9.3 untuk endpoint pencatatannya.
- Uji end-to-end: 70 pemeriksaan API rute (guard Admin, generate default & berparameter, verifikasi independen Haversine + Nearest Neighbor, atribut stop & prioritas, filter, validasi query/body, penggantian rute planned, `ROUTE_LOCKED`, `PREDICTIONS_NOT_FOUND`, `NO_PRIORITY_STORES`) dan 29 pemeriksaan lapisan database.

---

## 9. Antarmuka pengguna & modul aplikasi (F-01, F-02, F-05 UI, F-06, F-07)

Tema visual: biru korporat Unilever (`brand-600 #2249eb`, aksen kuning `accent-400 #ffd43b`) dengan font Plus Jakarta Sans, kartu putih bersih, dan tata letak responsif (sidebar di desktop, header + menu lipat di mobile). Semua halaman terautentikasi memakai komponen `AppShell` (`src/components/layout/app-shell.tsx`) dengan sidebar bergradien, topbar desktop (judul halaman + chip lokasi & status), kartu tips per peran, serta kartu pengguna dengan tombol keluar. Halaman utama memakai banner gradien biru (dashboard, rute Sales, laporan), kartu KPI dengan garis aksen & hover lift, animasi masuk halus (`animate-rise`, dimatikan saat cetak / `prefers-reduced-motion`), scrollbar tipis untuk daftar di dalam kartu, dan skeleton loading (`loading.tsx` untuk `/admin`, `/admin/laporan`, `/sales`).

### 9.1 Login & pembagian hak akses (F-01)

| Peran | Setelah login diarahkan ke | Dapat mengakses |
| --- | --- | --- |
| Admin / Supervisor Distribusi | `/admin` | Dashboard KPI, aksi generate prediksi/rute, `/admin/laporan` (CSV & cetak), seluruh API Admin |
| Sales Lapangan | `/sales` | Peta rute miliknya, form stok aktual/order restock/tandai selesai, `PATCH /api/routes/[id]/stops/[stopId]` |

- **Halaman `/login`**: panel merek di kiri (desktop) + form email/kata sandi dengan tombol tampilkan sandi, pesan galat, dan dua kartu akun demo yang bisa diklik untuk mengisi otomatis. Pengguna yang sudah login langsung dialihkan ke ruangnya.
- **Mekanisme sesi**: `POST /api/auth/login` memverifikasi email + kata sandi dengan bcrypt, lalu memasang cookie `unistock_session` berisi token `base64url(payload).HMAC-SHA256` (payload: id, nama, email, peran, `iat`, `exp` 8 jam). Tidak ada tabel sesi (stateless). `POST /api/auth/logout` mengosongkan cookie; `GET /api/auth/me` mengembalikan pengguna aktif atau `401`.
- **Logout cepat satu langkah**: tombol "Keluar" memakai `window.location.replace("/api/auth/logout")`. `GET /api/auth/logout` menghapus cookie sesi (`Max-Age=0`, `Cache-Control: no-store`) lalu langsung membalas **HTTP 303 ke `/login`** dengan host yang dipertahankan (`x-forwarded-host`/`Host`, sehingga tetap `localhost:3000` atau domain Vercel). Tidak ada lagi `fetch` + `router.replace` + `router.refresh` terpisah, sehingga halaman login terbuka dalam satu perjalanan (± 60–100 ms di lokal) dan tombol kembali browser tidak menampilkan halaman Admin dari cache. Form login juga hanya memakai satu `router.replace(redirectTo)` tanpa `router.refresh()` tambahan.
- **Proteksi rute**: `src/proxy.ts` (Proxy Next.js 16, pengganti middleware) melakukan redirect HTTP 307 asli sebelum halaman dirender — belum login → `/login`; Sales membuka `/admin/**` → `/sales`; Admin membuka `/sales/**` → `/admin`; pengguna yang sudah login membuka `/login` → ruangnya. Layout `/admin` dan `/sales` memeriksa ulang sesi sebagai lapisan pertahanan kedua.
- **API Admin** (`/api/predictions*`, `/api/routes*` non-kunjungan, `/api/reports/export`) menerima **sesi Admin** atau **API key** (`x-api-key` / Bearer). Sesi Sales ditolak `403 FORBIDDEN`; tanpa sesi & tanpa key → `401`.
- **API kunjungan** (`PATCH /api/routes/[id]/stops/[stopId]`) wajib sesi login; Sales hanya boleh mengubah rute miliknya (`403` untuk rute sales lain), Admin boleh semua.

### 9.2 Dashboard Analitik Admin — `/admin` (F-02)

- **KPI**: Jumlah Toko (10), Produk Kritis/OOS (kombinasi toko × produk dengan `currentStock = 0` → 7), Total Rekomendasi Restock (604,9 unit + estimasi nilai Rupiah), Akurasi Model MAE (0,89 unit/minggu, holdout ISO 51, 60 sampel).
- **Grafik Recharts** `StockDemandChart`: grafik batang berkelompok *Stok Saat Ini* vs *Prediksi Permintaan* vs *Rekomendasi Restock* dengan pengalih **Per Produk / Per Toko** dan tooltip rinci (total per produk atau per toko).
- **Sebaran prioritas** (tinggi/sedang/rendah + aturan ambang) dan kartu MAE gelap.
- **Tabel Rekomendasi Restock Prioritas** (prioritas tinggi/sedang teratas), daftar **Produk Kritis (OOS)**, serta ringkasan **Rute & Kunjungan** (jumlah rute per status, progres stop, jarak optimal, unit order).
- **Aksi cepat** `AdminActions` (client): tombol **Jalankan/Perbarui Prediksi** (`POST /api/predictions/generate`) dan **Buat/Perbarui Rute Hari Ini** (`POST /api/routes/generate`) memakai sesi login, menampilkan umpan balik, lalu `router.refresh()`. Tombol rute dinonaktifkan bila belum ada prediksi atau rute hari ini sudah berjalan/selesai (`ROUTE_LOCKED`).
- Bila belum ada snapshot prediksi, dashboard menampilkan ajakan menjalankan prediksi tanpa error.

### 9.3 Peta Rute Sales & pencatatan kunjungan — `/sales` (F-05 UI + F-06)

- **Navigasi tanggal** (`?tanggal=YYYY-MM-DD`, default hari ini WITA) dengan tombol hari sebelumnya/berikutnya, pemilih tanggal, dan chip "Rute Anda" untuk berpindah antar rute. Tanggal tanpa rute menampilkan empty state.
- **Ringkasan rute**: status (`Direncanakan` / `Sedang Berjalan` / `Selesai`), kemajuan kunjungan (`n/10 stop`), jarak optimal vs rute awal, penghematan km & persen, estimasi durasi.
- **Peta Leaflet** (`react-leaflet`, dimuat dinamis `ssr: false`): tile OpenStreetMap, marker depot "D" (awal & akhir), marker toko bernomor urut (biru = belum, hijau = selesai), polyline jalur utama + leg kembali ke depot putus-putus, popup detail toko, dan `fitBounds` otomatis.
- **Urutan kunjungan**: kartu tiap stop (jarak dari titik sebelumnya, prioritas toko, status kunjungan, ringkasan item stok/order, catatan) dan tombol utama **Perbarui Stok & Order** / **Ubah Data Kunjungan**.
- **Navigasi Google Maps** di setiap kartu toko: tombol sekunder outlined netral **Buka di Maps** (ikon navigasi) di sebelah kanan tombol utama pada layar ≥ `sm`, dan otomatis bertumpuk di bawahnya pada mobile. Tautan memakai `target="_blank" rel="noopener noreferrer"`; teks alamat toko juga dapat diklik ke tujuan yang sama. URL dibangun oleh `buildGoogleMapsUrl()` (`src/lib/maps.ts`): koordinat valid → `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>`; tanpa koordinat valid → `https://www.google.com/maps/search/?api=1&query=<encodeURIComponent(alamat)>`. Tombol tetap tampil saat rute sudah selesai.
- **Modal kunjungan** (F-06): untuk 6 produk ditampilkan stok aktual (prefill stok terakhir) dan order restock (prefill saran `ceil(rekomendasi)` untuk prioritas tinggi/sedang, 0 untuk rendah), badge prioritas & saran order, catatan kunjungan (maks. 500 karakter), serta dua tombol:
  - **Simpan Stok & Order** → menyimpan item & catatan tanpa menandai stop selesai (status rute menjadi `in_progress`);
  - **Simpan & Tandai Selesai** → menyimpan item & catatan sekaligus `isVisited = true`. Bila semua stop selesai, rute otomatis `completed` dan terkunci.

**Endpoint `PATCH /api/routes/[id]/stops/[stopId]`** (sesi Sales pemilik rute / Admin):

```json
{
  "items": [{ "productId": 1, "actualStock": 2, "orderQuantity": 25 }],
  "notes": "Pemilik minta dikirim pagi.",
  "isVisited": true
}
```

| Efek | Keterangan |
| --- | --- |
| `items` | Upsert ke `visit_stop_items` (stok aktual + order per produk) **dan** memperbarui `sales_history.current_stock` catatan terbaru toko-produk, sehingga prediksi berikutnya memakai stok aktual |
| `notes` | Catatan kunjungan (`null`/kosong menghapus catatan) |
| `isVisited` | Menandai perhentian selesai/belum; status rute dihitung ulang (`planned → in_progress → completed`) |
| Respons | `200 { data: VisitRouteItem }` — rute lengkap terbaru (termasuk `items` tiap stop) |

Galat: `400 BAD_REQUEST` (items kosong/bukan bilangan bulat, catatan > 500 karakter, tidak ada perubahan), `401 UNAUTHORIZED` (tanpa sesi), `403 FORBIDDEN` (rute sales lain), `404 ROUTE_NOT_FOUND`/`STOP_NOT_FOUND`, `409 ROUTE_COMPLETED` (rute sudah selesai).

### 9.4 Laporan, ekspor CSV & cetak — `/admin/laporan` (F-07)

- **Filter GET** (tanpa JavaScript): tanggal rute (`?tanggal=YYYY-MM-DD`) dan status rute (`?status=planned|in_progress|completed`); filter hanya memengaruhi bagian rute, prediksi selalu snapshot terbaru.
- **Isi laporan**: (1) ringkasan prediksi (total kombinasi, prioritas, total rekomendasi, estimasi nilai, MAE, holdout), (2) tabel 60 baris prediksi per toko & produk, (3) ringkasan rute + kartu tiap rute berisi stop, jarak, status kunjungan, catatan, dan rincian stok/order.
- **Ekspor CSV** `GET /api/reports/export` (sesi Admin / API key):

| `dataset` | Isi | Filter opsional |
| --- | --- | --- |
| `prediksi` | 1 header + 60 baris prediksi (toko, SKU, harga, stok, prediksi, safety, rekomendasi, prioritas, aktual, MAE, estimasi nilai, waktu) | — |
| `rute` | 1 header + 1 baris per perhentian (identitas rute, urutan, toko, jarak, prioritas, status kunjungan, catatan, total stok/order, rincian per produk, jarak awal/optimal, penghematan, durasi) | `routeDate`, `status`, `salesId` |

  File memakai UTF-8 **BOM**, pemisah koma, akhir baris CRLF, quoting RFC 4180, serta proteksi formula injection (nilai teks yang diawali `= + - @` diberi apostrof). Header `Content-Disposition: attachment; filename="unistock-prediksi-YYYY-MM-DD.csv"` / `unistock-rute-....csv`. `dataset` tidak dikenal / filter tidak valid → `400`; tanpa sesi → `401`; sesi Sales → `403`.
- **Cetak**: tombol **Cetak Laporan** memanggil `window.print()`; CSS `@media print` di `globals.css` menyembunyikan sidebar, tombol, filter, dan kop layar, lalu menampilkan kop cetak (judul, filter, waktu cetak) ukuran A4 dengan tabel yang rapi.

### 9.5 Persistensi & riwayat pembaruan — data tidak pernah hilang

Semua pembaruan di aplikasi disimpan sebagai **riwayat baru (append-only)**; data lama diarsipkan, bukan dihapus/ditimpa:

| Objek | Perilaku saat ada pembaruan | Cara melihat riwayat |
| --- | --- | --- |
| **Prediksi restock** | Setiap generate membuat baris baru `prediction_runs` + 60 baris `restock_predictions` dengan `run_id` barunya. Run lama tetap utuh. | `/admin/riwayat?tab=prediksi` (MAE, prioritas, pelaku, waktu); `GET /api/predictions?runId=<id>`; CSV `/api/reports/export?dataset=prediksi&runId=<id>` |
| **Rute kunjungan** | Regenerasi rute `planned` pada sales & tanggal yang sama → rute lama berubah status menjadi **`replaced` (Diganti/arsip)** beserta seluruh stop, item, dan lognya; rute baru dibuat dengan id baru. Daftar rute aktif menyembunyikan arsip. | `/admin/riwayat?tab=rute`; `GET /api/routes?status=replaced`; `GET /api/routes/<id-lama>` tetap bisa diakses |
| **Kunjungan Sales (F-06)** | Setiap PATCH menambah baris `visit_stop_logs` (snapshot item stok/order, catatan, status kunjungan, serta stok `sales_history` sebelum → sesudah) dan entri `activity_logs`. `visit_stop_items` menyimpan kondisi terkini. | `/admin/riwayat?tab=kunjungan`; kartu stop di `/sales` menampilkan jumlah pembaruan & waktu terakhir |
| **Jejak audit** | `activity_logs` mencatat `prediction.generate`, `route.generate`, `route.archive`, `visit.update` — pelaku (nama user sesi atau "API Admin (x-api-key)"), waktu, ringkasan, dan metadata JSON. | `/admin/riwayat?tab=aktivitas`; bagian "4. Riwayat Aktivitas Terbaru" di `/admin/laporan`; CSV `/api/reports/export?dataset=aktivitas` |

- Satu-satunya cara menghapus data adalah menjalankan seeder (`npm run db:seed` / `db:reset`) secara eksplisit; tidak ada aksi hapus di UI.
- Rute yang sudah `in_progress`/`completed` tetap terkunci dari regenerasi (`409 ROUTE_LOCKED`), sehingga riwayat kunjungan yang sedang berjalan aman.
- Batas tampilan: halaman riwayat menampilkan 100 aktivitas, 60 pembaruan kunjungan, 30 sesi prediksi terbaru; seluruh data tetap tersimpan di database dan dapat diunduh via CSV (aktivitas hingga 500 baris terbaru).

### 9.6 Forecast otomatis setelah pembaruan Sales (dashboard Admin selalu mengikuti)

- Saat Sales menyimpan kunjungan (`PATCH /api/routes/[id]/stops/[stopId]`) dan **stok aktual salah satu produk berubah**, server langsung menjalankan ulang model WMA + MAE untuk **seluruh kombinasi toko × produk** (60 kombinasi, termasuk toko-toko lain yang belum dikunjungi Sales) sebagai run prediksi baru dengan `trigger_source = "auto"` dan pelaku "<nama sales> (otomatis dari kunjungan)".
- Jika Sales hanya mengubah catatan atau menandai kunjungan selesai **tanpa** mengubah stok aktual, forecast tidak dijalankan ulang (tidak ada run baru).
- Respons PATCH menyertakan `meta.autoForecast` (`runId`, `generatedAt`, `mae`, `priorityCounts`, `totalRecommendedRestock`, `outOfStockCount`, `stockChangesCount`). Halaman Sales menampilkan pemberitahuan *"Forecast otomatis diperbarui (run #N) … Dashboard Admin langsung mengikuti"*.
- **Dashboard Admin/Supervisor otomatis mengikuti data terbaru**:
  - route handler memanggil `revalidatePath("/admin" | "/admin/laporan" | "/admin/riwayat" | "/sales")` setelah mutasi;
  - komponen `AutoRefresh` (`src/components/admin/auto-refresh.tsx`) memanggil `router.refresh()` setiap 15 detik (dashboard) / 20 detik (riwayat) selama tab aktif, dan langsung menyegarkan saat tab kembali aktif — indikator **"Live · sinkron otomatis"** tampil di banner;
  - KPI, grafik stok vs permintaan, sebaran prioritas, tabel rekomendasi, dan riwayat prediksi langsung memakai run terbaru.
- Toko yang belum dikunjungi tetap mendapat prediksi terbaru dari data terakhirnya, sedangkan toko yang baru diperbarui memakai stok aktual hasil stock opname Sales; rekomendasi restock & prioritasnya dihitung ulang otomatis.

### 9.7 Ringkasan halaman & endpoint

| Jenis | Path | Akses |
| --- | --- | --- |
| Halaman | `/` → redirect ke `/login`; `/login` | Semua |
| Halaman | `/admin`, `/admin/laporan`, `/admin/riwayat?tab=aktivitas\|prediksi\|rute\|kunjungan` | Sesi Admin |
| Halaman | `/sales` | Sesi Sales |
| API | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | Semua / sesi |
| API | `GET /api/predictions` (opsional `?runId=` untuk run riwayat), `POST /api/predictions/generate` | Sesi Admin / API key |
| API | `GET /api/routes`, `POST /api/routes/generate`, `GET /api/routes/[id]` | Sesi Admin / API key |
| API | `PATCH /api/routes/[id]/stops/[stopId]` | Sesi Sales pemilik rute / Admin |
| API | `GET /api/reports/export?dataset=prediksi|rute|aktivitas` (prediksi: opsional `&runId=`) | Sesi Admin / API key |
| API | `GET /api/health` | Publik |

---

## 10. Keputusan teknis

- **Next.js 16 dengan Cache Components + Partial Prefetching** (default `create-next-app`). Situs publik/landing sudah dihapus: akar situs `/` (`src/app/page.tsx`) hanya melakukan `redirect("/login")`, sehingga halaman pertama yang tampil adalah halaman login (pengguna yang sudah memiliki sesi diteruskan Proxy ke ruangnya). Seluruh route handler dinamis (memanggil `connection()`). Halaman (`/login`, `/admin`, `/admin/laporan`, `/sales`) membaca cookie sesi/`searchParams`/data live dan sengaja di-opt-out dari validasi static shell dengan `export const instant = false` (blocking route) — build Next 16.5 mensyaratkan ini bila data runtime diakses di luar `<Suspense>`.
- **Autentikasi dipisah tiga modul kecil:** `auth/token.ts` (murni: buat/verifikasi token HMAC, opsi cookie, path per peran — dipakai juga oleh `src/proxy.ts`), `auth/session.ts` (`getSessionUser()` via `next/headers`), dan `auth/admin.ts` (`requireAdmin()` async: sesi Admin atau API key). Logout bersifat stateless (cookie dihapus); token yang sudah terbit tetap valid sampai `exp` (8 jam) — trade-off umum sesi JWT/HMAC tanpa blocklist.
- **Proxy dipakai untuk redirect berbasis peran dengan status HTTP 307 asli** sebelum render, sehingga pengguna tanpa sesi tidak pernah menerima konten halaman terproteksi. Guard di layout tetap dipertahankan sebagai pertahanan berlapis.
- **Recharts hanya dirender di komponen client** (`stock-demand-chart.tsx`) yang menerima data agregat siap pakai dari server (`src/lib/reporting/service.ts`), sehingga halaman dashboard tetap Server Component. **Leaflet** dimuat lewat `next/dynamic(..., { ssr: false })` di dalam komponen client (`route-map.tsx` → `route-map-canvas.tsx`); marker memakai `L.divIcon` bernomor (tanpa aset gambar) dan tile OpenStreetMap. CSS Leaflet diisolasi (`isolation: isolate; z-index: 0`) agar kontrol peta tidak menimpa header atau modal.
- **Pencatatan kunjungan F-06 disimpan di tabel pendukung `visit_stop_items`** (di luar 7 entitas inti PRD) karena PRD tidak menyediakan kolom untuk stok opname & jumlah order per produk. `PATCH /api/routes/[id]/stops/[stopId]` menulis item, memperbarui `sales_history.current_stock` catatan terbaru, lalu menghitung ulang status rute (`planned → in_progress → completed`) dalam satu transaksi; rute `completed` terkunci (`409`).
- **Laporan F-07 berbagi satu lapisan data** (`getReportData`) antara halaman `/admin/laporan` dan endpoint CSV, dengan pembentuk CSV murni di `reporting/csv.ts` (BOM, RFC 4180, proteksi formula injection) yang diuji unit. Mode cetak mengandalkan `@media print` + utilitas `print:*` Tailwind.
- **Modul forecasting dipisah dua lapis:** `wma.ts` berisi fungsi murni tanpa dependensi database (mudah diuji dan dipakai ulang), sedangkan `service.ts` menangani query Prisma, transaksi snapshot, dan penyusunan DTO. Konstanta model tetap satu sumber di `src/lib/constants.ts` (`FORECAST`).
- **Prisma dipin ke 6.19.3.** Prisma 7/8 beralih ke driver adapter native dan `prisma.config.ts`; untuk SQLite lokal, Prisma 6 lebih sederhana dan stabil. Peringatan `package.json#prisma is deprecated` dari CLI bersifat informatif dan aman diabaikan selama memakai Prisma 6.
- **Tailwind CSS 4** diproses lewat loader `@tailwindcss/turbopack` (bawaan scaffold Next 16). Palet `brand-*`, `accent-*`, dan font didefinisikan di `src/app/globals.css`; font Plus Jakarta Sans & JetBrains Mono dimuat dengan `next/font`.
- **Tema UI** memakai token warna `brand-*` (biru korporat) dan `accent-*` (kuning) di `src/app/globals.css`; komponen bersama: `AppShell` (sidebar desktop + menu lipat mobile, tombol keluar), `status-badge` (prioritas & status rute), `kpi-card`, `skeleton`.
- **Logika domain terpusat di `src/lib/constants.ts`**: peran, tingkat prioritas + ambang batas (≤ 20% tinggi, 21–50% sedang, > 50% rendah), status rute, koordinat depot, parameter WMA (`FORECAST`), dan parameter Haversine (`ROUTE_OPTIMIZATION`).
- **Keamanan kata sandi** memakai `bcryptjs` dengan 10 salt rounds melalui `src/lib/auth/password.ts`.
- **Guard Admin** (`requireAdmin()` di `src/lib/auth/admin.ts`) menerima sesi login `role = "admin"` **atau** API key `ADMIN_API_KEY` (header `x-api-key` / Bearer, dibandingkan dengan `timingSafeEqual`) untuk integrasi/curl. Sesi Sales yang mencoba endpoint Admin mendapat `403 FORBIDDEN`. API key tetap dipertahankan agar skrip pengujian dan integrasi otomatis tidak bergantung pada cookie.
- **Modul routing juga dipisah dua lapis:** `geo.ts` + `nearest-neighbor.ts` berisi fungsi murni (Haversine, Nearest Neighbor, evaluasi leg, penghematan) yang deterministik dan teruji; `service.ts` menangani pemilihan toko prioritas dari `restock_predictions`, transaksi Prisma, dan DTO rute.
- **Baseline "rute awal" adalah urutan default kode toko** (bukan angka acak yang berubah tiap pemanggilan) agar perbandingan penghematan dapat direproduksi dan diaudit. Titik depot, ambang prioritas, serta parameter kecepatan/layanan tetap bersumber dari `src/lib/constants.ts` (`DEPOT`, `ROUTE_OPTIMIZATION`).
- **Tanggal rute disimpan sebagai 00.00 UTC** dan tanggal default mengikuti zona `Asia/Makassar` (WITA) melalui `src/lib/dates.ts`, sehingga `route_date` tidak bergeser oleh timezone server.
- **`roundTo` dipindah ke `src/lib/math.ts`** agar dipakai bersama forecasting dan routing; `wma.ts` mengekspor ulang untuk kompatibilitas.

---

---

## 11. Peta jalan tahap berikutnya

1. **F-03 Manajemen Data Master** — CRUD toko (termasuk koordinat lat/long), produk SKU Unilever, dan akun sales di ruang Admin, lengkap dengan validasi dan proteksi penghapusan data yang sudah memiliki histori.
2. **Penyempurnaan laporan** — filter prediksi per toko/prioritas, ekspor XLSX/PDF, serta ringkasan tren penjualan mingguan.
3. **Penguatan produksi** — rotasi `AUTH_SECRET`, rate limiting login, audit log perubahan data, dan opsi database PostgreSQL untuk deployment.
4. **Opsional** — pencatatan kunjungan offline-first, notifikasi rute baru untuk Sales, dan perbandingan model peramalan (Linear Regression) di dashboard.

---

## 12. Referensi

- Product Requirements Document (PRD) *UniStock AI — Sistem Prediksi Restock & Optimasi Rute Kunjungan Sales Unilever (Opsi A)*, v1.0.
- [Dokumentasi Next.js 16](https://nextjs.org/docs), [Prisma](https://www.prisma.io/docs), [Tailwind CSS](https://tailwindcss.com/docs), [Recharts](https://recharts.org), [Leaflet](https://leafletjs.com), [React Leaflet](https://react-leaflet.js.org).
