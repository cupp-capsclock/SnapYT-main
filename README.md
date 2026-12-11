<div align="center">

<img src="public/icons/icon-512.png" alt="Logo SnapYT" width="120" height="120" />

# SnapYT

**Unduh video & Shorts YouTube ke MP4 dan MP3 — cepat, gratis, tanpa akun.**

Konversi video (MP4) dan audio (MP3) langsung dari browser, dengan progres konversi nyata, tampilan modern, responsif, serta mode gelap/terang.

![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![CSS](https://img.shields.io/badge/CSS-Liquid_Glass-FF0033?logo=css3&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-ready-5A0FC8?logo=pwa&logoColor=white)
![YouTube](https://img.shields.io/badge/Platform-YouTube-FF0033?logo=youtube&logoColor=white)
![License](https://img.shields.io/badge/License-All_Rights_Reserved-red)

[Fitur](#-fitur) · [Cara Pakai](#-cara-menggunakan) · [Tech Stack](#-tech-stack) · [Menjalankan](#-menjalankan) · [Peringatan Fork](#%EF%B8%8F-peringatan-untuk-fork--clone) · [Keamanan](#-keamanan--etika) · [Lisensi](#-lisensi) · [Pembuat](#-pembuat)

</div>

---

> [!IMPORTANT]
> SnapYT **tidak berafiliasi dengan YouTube atau Google LLC.** Unduh hanya konten milikmu atau yang sudah mendapat izin dari pemiliknya.

## ✨ Fitur

<table>
<tr>
<td width="50%" valign="top">

### Unduhan
- **Video MP4** — dari video biasa maupun Shorts.
- **Audio MP3** — simpan suaranya saja.
- **Preview** — thumbnail, judul, dan channel sebelum mengunduh.
- **Progres nyata** — status konversi diambil langsung dari server.
- **Riwayat unduhan** — akses cepat ke link sebelumnya.

</td>
<td width="50%" valign="top">

### Pengalaman Pengguna
- **Tempel dari clipboard** dengan satu klik.
- **Validasi URL** YouTube (watch, Shorts, live, embed, youtu.be).
- **Mode gelap/terang** dengan tampilan Liquid Glass.
- **Responsif** untuk ponsel, tablet, dan desktop.
- **PWA** — dapat dipasang ke layar utama.

</td>
</tr>
</table>

**Stabil by design** — rate limiting bawaan, penanganan timeout, dan file baru dinyatakan siap setelah benar-benar tersedia.

## 📖 Cara Menggunakan

1. Buka video atau Shorts YouTube, lalu salin link-nya.
2. Tempel link di kolom yang tersedia (atau klik tombol tempel), lalu klik **Proses Link**.
3. Pilih **Download MP4** atau **Download MP3**, tunggu progres selesai, lalu klik **Simpan**.

Tanpa instalasi dan tanpa akun — langsung pakai lewat browser.

## 🧰 Tech Stack

| Bagian | Teknologi |
|---|---|
| Backend | Node.js, Express |
| Frontend | HTML, CSS (Liquid Glass), JavaScript vanilla |
| Hosting | Server Node.js (VPS, Railway, Render, dll.) |
| Font | Poppins (display) + Inter (body) |
| Konversi | Provider pihak ketiga (y2mate.gs) |
| Metadata | YouTube oEmbed |

## 🚀 Menjalankan

```bash
npm install
npm start   # http://localhost:3000
```

| Environment | Keterangan |
|---|---|
| `TOKEN_SECRET` | **Wajib di produksi.** String acak panjang untuk enkripsi token. |
| `DOWNLOAD_MODE` | `proxy` (default, URL provider tersembunyi) atau `redirect` (hemat bandwidth). |
| `PORT`, `Y2MATE_BASE`, `PROVIDER_TIMEOUT_MS`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX` | Opsional. |

## ⚠️ Peringatan untuk Fork / Clone

> [!WARNING]
> **Membuat fork, meng-clone, atau mengambil kode repositori ini TIDAK memberi hak untuk memakainya sebagai layanan publik atau produk sendiri.**

Jika kamu mengambil repositori ini untuk tujuan apa pun di luar evaluasi pribadi, kamu **wajib** memperhatikan hal berikut:

**1. Dapatkan izin tertulis terlebih dahulu**
Penggunaan, modifikasi, distribusi, maupun hosting ulang memerlukan izin tertulis dari pembuat. Hubungi [mkdircup di GitHub](https://github.com/mkdircup).

**2. Identitas merek HARUS diganti** (jika sudah mendapat izin)
- [ ] Nama **SnapYT** di seluruh berkas (HTML, `manifest.webmanifest`, meta tag, judul halaman).
- [ ] Logo dan seluruh ikon di `public/icons/`.
- [ ] Desain, tata letak, dan aset visual khas proyek ini.
- [ ] Domain, URL kanonik, dan tag Open Graph / Twitter Card.

**3. Atribusi TIDAK boleh dihapus**
Catatan hak cipta dan atribusi pembuat harus tetap dipertahankan sesuai berkas [LICENSE](LICENSE).

**4. Ganti seluruh konfigurasi milikmu sendiri**
- [ ] Environment variable, kunci, dan rahasia (jangan pernah memakai atau meng-commit milik orang lain).
- [ ] Server dan domain — gunakan akun serta deployment sendiri.
- [ ] Analytics, tracker, dan integrasi pihak ketiga.
- [ ] Batas rate limiting sesuai kapasitasmu.

**5. Tanggung jawab hukum ada pada kamu**
Pembuat tidak bertanggung jawab atas penyalahgunaan, pelanggaran hak cipta, pelanggaran ketentuan layanan YouTube atau provider, maupun kerugian apa pun akibat penggunaan salinan kode ini.

> [!CAUTION]
> Pelanggaran terhadap ketentuan di atas dapat berujung pada **laporan DMCA / takedown** dan tindakan hukum yang berlaku.

## 🔒 Keamanan & Etika

- Rate limiting aktif pada seluruh endpoint `/api/` untuk mencegah penyalahgunaan.
- Proses konversi berjalan di server; kunci dan URL provider tidak pernah dikirim ke browser.
- Layanan bergantung pada provider pihak ketiga tidak resmi, sehingga ketersediaannya dapat berubah sewaktu-waktu.
- Hormati hak cipta kreator; jangan unggah ulang konten orang lain tanpa izin.
- Seluruh merek dagang adalah milik pemiliknya masing-masing.

Menemukan celah keamanan? Laporkan secara privat lewat [GitHub](https://github.com/mkdircup), bukan di issue publik.

## 📜 Lisensi

**© 2026 mkdircup — All Rights Reserved.**

Kode sumber SnapYT dapat dilihat untuk keperluan pribadi dan evaluasi non-komersial. Tanpa izin tertulis dari pembuat, dilarang:

- menyalin, memodifikasi, atau membuat karya turunan;
- mengunggah ulang, mendistribusikan, menjual, atau meng-host ulang sebagai situs/aplikasi;
- memakai nama, logo, atau desain **SnapYT**;
- menghapus atau mengubah atribusi pembuat.

Detail lengkap ada di berkas [LICENSE](LICENSE). Untuk permintaan izin, hubungi pembuat lewat [GitHub](https://github.com/mkdircup).

## 👤 Pembuat

**SnapYT** dibuat oleh [**mkdircup**](https://github.com/mkdircup).

---

<div align="center">

Jika proyek ini membantu, beri ⭐ di GitHub

© 2026 SnapYT — Made with ❤️ by **mkdircup**

</div>
