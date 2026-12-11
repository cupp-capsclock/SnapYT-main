# SnapYT

Konverter video & Shorts YouTube ke MP4/MP3. Proyek mandiri (Node.js + Express), tidak terhubung dengan SnapTikTok.

## Jalankan
```bash
npm install
npm start              # http://localhost:3000
```

## Deploy
Jalankan di server/hosting Node.js mana pun (VPS, Railway, Render, dll.) dengan `npm start` dan env `TOKEN_SECRET` terisi. Untuk file besar, `DOWNLOAD_MODE=redirect` menghemat bandwidth server.

## Environment
- `TOKEN_SECRET` (wajib di produksi): string acak panjang
- `DOWNLOAD_MODE`: `proxy` (default) atau `redirect`
- `PORT`, `Y2MATE_BASE`, `PROVIDER_TIMEOUT_MS`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX` (opsional)

## Alur
1. `POST /api/info` — validasi URL, ID video, judul (YouTube oEmbed), thumbnail, batas kualitas dari provider.
2. `POST /api/convert` — auth → init → convert ke provider (server-side). Token terenkripsi AES-GCM dikirim ke browser.
3. `GET /api/progress?t=` — polling progres nyata provider (tiap 3 dtk). Status `completed` hanya setelah file terverifikasi bisa diakses.
4. `GET /api/download?t=` — unduh file (proxy/redirect).

API key provider diambil dan dipakai hanya di server, tidak pernah dikirim ke browser.

## Penting
- Provider (y2mate.gs) tidak menyediakan API publik resmi; integrasi ini bergantung pada struktur situsnya dan bisa berhenti bekerja sewaktu-waktu. Pastikan kamu punya izin dari provider sebelum produksi.
- Mengunduh dari YouTube dapat melanggar Ketentuan Layanan YouTube. Gunakan hanya untuk konten milikmu atau yang sudah berizin.

## Lisensi
SnapYT Proprietary License — All Rights Reserved. Lihat [LICENSE](LICENSE).
