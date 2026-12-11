require('dotenv').config();
const express = require('express');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { Readable } = require('stream');
const y2 = require('./y2mate');

const app = express();
const PORT = process.env.PORT || 3000;
const ROOT = path.join(__dirname, '..');
const PUB = path.join(ROOT, 'public');
const YT_HOST = /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\//i;

// Token terenkripsi: URL provider tidak pernah dikirim mentah ke browser.
let SECRET = process.env.TOKEN_SECRET;
if (!SECRET) {
  SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('[SnapYT] TOKEN_SECRET kosong — memakai kunci acak (wajib diisi untuk serverless/multi-instance).');
}
const KEY = crypto.createHash('sha256').update(SECRET).digest();
function seal(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const body = Buffer.concat([c.update(JSON.stringify({ ...obj, exp: Date.now() + 60 * 60 * 1000 })), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
function unseal(token) {
  try {
    const b = Buffer.from(String(token), 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    const o = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString());
    return o.exp > Date.now() ? o : null;
  } catch { return null; }
}

app.set('trust proxy', 1);
app.use(compression());
app.use(express.json({ limit: '10kb' }));
app.use((_req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  next();
});

const INDEX = fs.readFileSync(path.join(ROOT, 'views', 'index.html'), 'utf8');
app.get('/css/style.css', (_q, r) => r.sendFile(path.join(PUB, 'css', 'style.css')));
app.get('/js/app.js', (_q, r) => r.sendFile(path.join(PUB, 'js', 'app.js')));
app.use('/icons', express.static(path.join(PUB, 'icons'), { maxAge: '7d' }));
for (const f of ['favicon.ico', 'robots.txt', 'manifest.webmanifest', 'sw.js']) {
  app.get('/' + f, (_q, r) => { if (f === 'sw.js') r.set('Cache-Control', 'no-cache'); r.sendFile(path.join(PUB, f)); });
}

app.use('/api/', rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000,
  max: Number(process.env.RATE_LIMIT_MAX) || 60,
  standardHeaders: true, legacyHeaders: false,
  message: { success: false, message: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.' },
}));

const fail = (res, status, message) => res.status(status).json({ success: false, message });
function handleErr(res, err) {
  console.error('[SnapYT]', err.message);
  if (err instanceof y2.ProviderError) {
    return fail(res, err.status === 504 ? 504 : err.status === 422 ? 422 : 502,
      err.status === 504 ? 'Provider tidak merespons (timeout). Coba lagi.' : err.message);
  }
  return fail(res, 500, 'Terjadi kesalahan pada server.');
}
function parseUrl(url) {
  if (typeof url !== 'string' || !YT_HOST.test(url.trim())) return null;
  return y2.extractVideoId(url.trim());
}
const safeName = (s) => (s || 'SnapYT').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '').trim().slice(0, 120) || 'SnapYT';

app.get('/api/health', (_q, r) => r.json({ success: true, message: 'SnapYT API aktif' }));
// Diagnosa koneksi ke provider (tanpa API key).
app.get('/api/provider-status', async (_q, r) => r.json({ success: true, data: await y2.diagnose() }));

app.post('/api/info', async (req, res) => {
  const url = req.body && req.body.url;
  const id = parseUrl(url);
  if (!id) return fail(res, 400, 'Link YouTube tidak valid. Gunakan link video, Shorts, live, atau youtu.be.');
  try {
    const o = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`,
      { signal: AbortSignal.timeout(10000) });
    if (o.status === 401 || o.status === 403 || o.status === 404) return fail(res, 404, 'Video tidak ditemukan, privat, atau tidak bisa diakses.');
    if (!o.ok) throw new Error('oEmbed HTTP ' + o.status);
    const meta = await o.json();
    let limits = null;
    try { limits = (await y2.getSite()).limits; } catch (e) { console.warn('[SnapYT] limits:', e.message); }
    res.json({
      success: true,
      data: {
        id,
        title: meta.title,
        author: meta.author_name,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        isShort: /\/shorts\//i.test(url),
        formats: {
          mp4: { label: 'MP4', quality: limits && limits.mp4.quality, maxDuration: limits && limits.mp4.maxDuration },
          mp3: { label: 'MP3', quality: limits && limits.mp3.quality, maxDuration: limits && limits.mp3.maxDuration },
        },
      },
    });
  } catch (err) { handleErr(res, err); }
});

async function completedPayload(job) {
  const ok = await y2.fileAvailable(job.d);
  if (!ok) return null;
  return { status: 'completed', progress: 100, stage: 'completed', download: `/api/download?t=${seal(job)}` };
}

app.post('/api/convert', async (req, res) => {
  const { url, format } = req.body || {};
  const id = parseUrl(url);
  if (!id) return fail(res, 400, 'Link YouTube tidak valid.');
  if (!['mp3', 'mp4'].includes(format)) return fail(res, 400, 'Format harus MP3 atau MP4.');
  try {
    const r = await y2.startConversion(id, format);
    const job = { v: id, f: format, t: r.title, d: r.downloadURL, p: r.progressURL };
    if (r.done) {
      const done = await completedPayload(job);
      if (done) return res.json({ success: true, data: { ...done, title: r.title } });
      if (!r.progressURL) return fail(res, 502, 'Provider menyatakan selesai, tetapi file belum tersedia.');
    }
    if (!r.progressURL) return fail(res, 502, 'Respons provider tidak dikenali.');
    res.json({ success: true, data: { status: 'processing', progress: 0, stage: 'checking video', title: r.title, token: seal(job) } });
  } catch (err) { handleErr(res, err); }
});

app.get('/api/progress', async (req, res) => {
  const job = unseal(req.query.t);
  if (!job || !job.p) return fail(res, 400, 'Sesi konversi tidak valid atau kedaluwarsa.');
  try {
    const p = await y2.pollProgress(job.p);
    if (p.title && !job.t) job.t = p.title;
    if (p.progress >= 3) {
      const done = await completedPayload(job);
      if (done) return res.json({ success: true, data: { ...done, title: job.t } });
      return res.json({ success: true, data: { status: 'processing', progress: 95, stage: 'finalizing', title: job.t, token: seal(job) } });
    }
    res.json({ success: true, data: { status: 'processing', progress: Math.round((p.progress / 3) * 100), stage: p.stage, title: job.t, token: seal(job) } });
  } catch (err) { handleErr(res, err); }
});

// Unduhan diproksikan server agar URL provider tidak terekspos. DOWNLOAD_MODE=redirect untuk hemat bandwidth.
app.get('/api/download', async (req, res) => {
  const job = unseal(req.query.t);
  if (!job || !job.d) return fail(res, 400, 'Link unduhan tidak valid atau kedaluwarsa. Konversi ulang videonya.');
  if (process.env.DOWNLOAD_MODE === 'redirect') return res.redirect(302, job.d);
  try {
    const up = await fetch(job.d, { headers: y2.HEADERS, signal: AbortSignal.timeout(60_000) });
    if (!up.ok || !up.body) return fail(res, 502, 'File belum tersedia di provider. Coba konversi ulang.');
    const ext = job.f === 'mp3' ? 'mp3' : 'mp4';
    const name = `${safeName(job.t)}.${ext}`;
    res.set({
      'Content-Type': ext === 'mp3' ? 'audio/mpeg' : 'video/mp4',
      'Content-Disposition': `attachment; filename="SnapYT.${ext}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'no-store',
    });
    const len = up.headers.get('content-length');
    if (len) res.set('Content-Length', len);
    Readable.fromWeb(up.body).on('error', () => res.destroy()).pipe(res);
  } catch (err) { handleErr(res, err); }
});

app.use('/api', (_q, r) => fail(r, 404, 'Endpoint tidak ditemukan.'));
app.get('*', (_q, r) => r.type('html').send(INDEX));

if (require.main === module) app.listen(PORT, () => console.log(`✅ SnapYT berjalan di http://localhost:${PORT}`));
module.exports = app;
