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
async function getSite(force = false) {
  if (!force && site && Date.now() - site.at < SITE_TTL) return site;
  const html = await fetchRetry(BASE_URL + '/');
  const apiKey = (html.match(/var\s+apiKey\s*=\s*['"]([^'"]+)['"]/) || [])[1];
  const src = (html.match(/<script[^>]+src=["']([^"']*y2mate\.js[^"']*)["']/i) || [])[1];
  if (!apiKey || !src) throw new ProviderError('Konfigurasi provider berubah (API key/script tidak ditemukan)');
  const js = await fetchRetry(new URL(src, BASE_URL + '/').href);
  const ep = (js.match(/endpoint\s*=\s*atob\(["']([^"']+)["']\)/) || [])[1];
  if (!ep) throw new ProviderError('Endpoint provider tidak ditemukan');
  const st = js.match(/var o=\[("checking video"[^\]]+)\]/);
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const a = text.match(/MP3\s*([0-9]+kbps)\s*\/\s*up to\s*([0-9]+ minutes)/i);
  const v = text.match(/MP4\s*up to\s*([0-9]+p)\s*\/\s*up to\s*([0-9]+ minutes)/i);
  site = {
    apiKey,
    host: 'eta.' + atob64(ep),
    stages: st ? st[1].split(',').map((s) => s.trim().replace(/^"|"$/g, '')) : DEFAULT_STAGES,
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

module.exports = { getSite, startConversion, pollProgress, fileAvailable, extractVideoId, ProviderError, HEADERS };
