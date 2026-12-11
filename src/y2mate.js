// Provider y2mate — diadaptasi dari scrape-y2mate.js (Razeerh). Hanya berjalan di server.
const BASE_URL = (process.env.Y2MATE_BASE || 'https://y2mate.gs').replace(/\/$/, '');
const TIMEOUT = Number(process.env.PROVIDER_TIMEOUT_MS) || 20000;
const RETRIES = 3;
const SITE_TTL = 10 * 60 * 1000;
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 10; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  Accept: 'text/html,application/json,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  Origin: BASE_URL,
  Referer: BASE_URL + '/',
};
const DEFAULT_STAGES = ['checking video', 'extracting video', 'converting video', 'completed'];

class ProviderError extends Error {
  constructor(message, code = null, status = 502) { super(message); this.code = code; this.status = status; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const atob64 = (s) => Buffer.from(s, 'base64').toString('binary');

async function fetchRetry(url, { json = false, headers = {} } = {}) {
  let last = null;
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      const res = await fetch(url, { headers: { ...HEADERS, ...headers }, signal: AbortSignal.timeout(TIMEOUT) });
      if (res.ok) return json ? res.json() : res.text();
      last = new ProviderError(`HTTP ${res.status}`, null, res.status);
      if (res.status === 429 && attempt < RETRIES) { await sleep(Math.min(2000 * attempt, 10000)); continue; }
      if (res.status < 500 && res.status !== 429) break;
    } catch (e) {
      last = e.name === 'TimeoutError' ? new ProviderError('Provider timeout', null, 504) : e;
    }
    if (attempt < RETRIES) await sleep(1200 * attempt);
  }
  throw last instanceof ProviderError ? last : new ProviderError('Provider tidak dapat dihubungi');
}

let site = null;
const BLOCK_RE = /just a moment|cf-chl|challenge-platform|attention required|captcha|access denied/i;
const KEY_RES = [
  /(?:var|let|const)\s+apiKey\s*=\s*['"]([^'"]+)['"]/,
  /["']?api_?key["']?\s*[:=]\s*['"]([A-Za-z0-9._-]{8,})['"]/i,
];
const EP_RE = /endpoint\s*=\s*atob\(\s*["']([^"']+)["']\s*\)/;

async function fetchPage(url) {
  const res = await fetch(url, { headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT) });
  const text = await res.text();
  return { status: res.status, url: res.url || url, text };
}

// Diagnosa tanpa membocorkan API key (dipakai log & /api/provider-status).
async function diagnose() {
  const d = { base: BASE_URL, ok: false };
  try {
    const p = await fetchPage(BASE_URL + '/');
    d.status = p.status; d.finalUrl = p.url; d.htmlLength = p.text.length;
    d.title = ((p.text.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').trim().slice(0, 120);
    d.blocked = p.status === 403 || p.status === 503 || BLOCK_RE.test(p.text.slice(0, 5000));
    d.apiKeyFound = KEY_RES.some((r) => r.test(p.text));
    d.scripts = [...p.text.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map((m) => m[1]).slice(0, 15);
    d.envOverride = Boolean(process.env.Y2MATE_API_KEY && process.env.Y2MATE_API_HOST);
    d.ok = !d.blocked && d.apiKeyFound;
  } catch (e) { d.error = e.message; }
  return d;
}

async function findEndpoint(html, pageUrl) {
  const inline = html.match(EP_RE);
  if (inline) return { ep: inline[1], js: html };
  const srcs = [...html.matchAll(/<script[^>]+src=["']([^"']+)["']/gi)].map((m) => new URL(m[1], pageUrl).href)
    .filter((u) => new URL(u).hostname === new URL(pageUrl).hostname)
    .sort((a, b) => /y2mate/i.test(b) - /y2mate/i.test(a))
    .slice(0, 6);
  for (const u of srcs) {
    try { const js = await fetchRetry(u); const m = js.match(EP_RE); if (m) return { ep: m[1], js }; } catch {}
  }
  return null;
}

async function getSite(force = false) {
  if (!force && site && Date.now() - site.at < SITE_TTL) return site;
  const envKey = process.env.Y2MATE_API_KEY, envHost = process.env.Y2MATE_API_HOST;
  let page = null;
  try { page = await fetchPage(BASE_URL + '/'); } catch (e) {
    if (!(envKey && envHost)) throw new ProviderError('Situs provider tidak dapat dihubungi dari server', null, 504);
  }
  const html = page ? page.text : '';
  if (page && !(envKey && envHost)) {
    if (page.status === 403 || page.status === 503 || BLOCK_RE.test(html.slice(0, 5000))) {
      console.error('[SnapYT] provider memblokir server', { status: page.status, url: page.url });
      throw new ProviderError('Provider memblokir server SnapYT (anti-bot/Cloudflare). Coba hosting lain atau isi Y2MATE_API_KEY & Y2MATE_API_HOST.', null, 502);
    }
  }
  let apiKey = envKey || null;
  for (const r of KEY_RES) { if (apiKey) break; const m = html.match(r); if (m) apiKey = m[1]; }
  let host = envHost || null, js = '';
  if (!host && html) {
    const f = await findEndpoint(html, page.url);
    if (f) { host = 'eta.' + atob64(f.ep); js = f.js; }
  }
  if (!apiKey || !host) {
    console.error('[SnapYT] struktur provider tidak dikenali', {
      status: page && page.status, url: page && page.url, len: html.length,
      title: (html.match(/<title>([^<]*)<\/title>/i) || [])[1], apiKey: Boolean(apiKey), host: Boolean(host),
    });
    throw new ProviderError(`Konfigurasi provider berubah (${!apiKey ? 'API key' : 'endpoint'} tidak ditemukan). Cek /api/provider-status.`);
  }
  const st = js.match(/var o=\[("checking video"[^\]]+)\]/);
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const a = text.match(/MP3\s*([0-9]+kbps)\s*\/\s*up to\s*([0-9]+ minutes)/i);
  const v = text.match(/MP4\s*up to\s*([0-9]+p)\s*\/\s*up to\s*([0-9]+ minutes)/i);
  site = {
    apiKey, host,
    stages: st ? st[1].split(',').map((x) => x.trim().replace(/^"|"$/g, '')) : DEFAULT_STAGES,
    limits: {
      mp3: { quality: a ? a[1] : null, maxDuration: a ? a[2] : null },
      mp4: { quality: v ? v[1] : null, maxDuration: v ? v[2] : null },
    },
    at: Date.now(),
  };
  return site;
}

const errMsg = (code) => `Provider gagal mengonversi video (kode ${code}). Video mungkin terlalu panjang, privat, atau dibatasi.`;

async function startConversion(videoId, format) {
  const s = await getSite();
  const auth = await fetchRetry(`https://${s.host}/api/v1/auth?api_key=${encodeURIComponent(s.apiKey)}&_=${Date.now()}`, { json: true });
  if (!auth || auth.err > 0 || !auth.key) { site = null; throw new ProviderError('Autentikasi provider gagal', auth && auth.err); }
  const init = await fetchRetry(`https://${s.host}/api/v1/init?_=${Date.now()}`, { json: true, headers: { Authorization: 'Bearer ' + auth.key } });
  if (!init || init.error > 0 || !init.convertURL) throw new ProviderError('Inisialisasi konversi gagal', init && init.error);

  let convertUrl = init.convertURL, data = null;
  for (let i = 0; i < 4; i++) {
    data = await fetchRetry(`${convertUrl}&v=${videoId}&f=${format}&_=${Date.now()}`, { json: true });
    if (!data) break;
    if (data.error > 0) throw new ProviderError(errMsg(data.error), data.error, 422);
    if (data.redirect === 1 && data.redirectURL) { convertUrl = data.redirectURL.split('&v=')[0]; continue; }
    break;
  }
  if (!data) throw new ProviderError('Respons konversi kosong');
  return {
    title: data.title || null,
    downloadURL: data.downloadURL || null,
    progressURL: data.progressURL || null,
    done: data.status === 'download' || Boolean(data.downloadURL && !data.progressURL),
  };
}

async function pollProgress(progressURL) {
  const s = site || { stages: DEFAULT_STAGES };
  const p = await fetchRetry(`${progressURL}&_=${Date.now()}`, { json: true });
  if (!p) return { progress: 0, stage: s.stages[0] };
  if (p.error > 0) throw new ProviderError(errMsg(p.error), p.error, 422);
  const progress = Number(p.progress) || 0;
  return { progress, stage: s.stages[progress] || String(progress), title: p.title || null };
}

// File dianggap tersedia hanya jika server provider benar-benar melayaninya.
async function fileAvailable(url) {
  if (!url) return false;
  try {
    const res = await fetch(url, { headers: { ...HEADERS, Range: 'bytes=0-0' }, signal: AbortSignal.timeout(TIMEOUT) });
    if (res.body) res.body.cancel().catch(() => {});
    return res.status === 200 || res.status === 206;
  } catch { return false; }
}

function extractVideoId(input) {
  const m = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/|v\/)|[?&]v=)([a-zA-Z0-9_-]{11})/.exec(String(input || ''));
  return m ? m[1] : null;
}

module.exports = { diagnose, getSite, startConversion, pollProgress, fileAvailable, extractVideoId, ProviderError, HEADERS };
