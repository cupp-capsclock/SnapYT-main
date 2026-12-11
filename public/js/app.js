(() => {
  const $ = (id) => document.getElementById(id);
  const YT_RE = /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/|v\/)|youtu\.be\/)[\w-]{11}/i;
  const STAGES = { 'checking video': 'Memeriksa video…', 'extracting video': 'Mengekstrak video…', 'converting video': 'Mengonversi…', finalizing: 'Menyiapkan file…', completed: 'Selesai' };
  const POLL_MS = 3000, MAX_POLLS = 40, HKEY = 'snapyt-history';
  let info = null, busy = false;

  // ---------- Toast ----------
  function toast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const ic = { ok: 'fa-circle-check', err: 'fa-circle-exclamation', info: 'fa-circle-info' }[type];
    el.innerHTML = `<i class="fa-solid ${ic}"></i><span></span>`;
    el.querySelector('span').textContent = msg;
    $('toasts').appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 4000);
  }

  // ---------- Theme / menu / FAQ / reveal ----------
  $('themeBtn').onclick = () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('snapyt-theme', t); } catch {}
  };
  $('menuBtn').onclick = () => {
    const m = $('mobileMenu'); m.hidden = !m.hidden;
    $('menuBtn').setAttribute('aria-expanded', String(!m.hidden));
  };
  document.querySelectorAll('#mobileMenu a').forEach((a) => a.addEventListener('click', () => { $('mobileMenu').hidden = true; }));
  document.querySelectorAll('.faq-q').forEach((b) => b.addEventListener('click', () => {
    const f = b.parentElement, open = !f.classList.contains('open');
    document.querySelectorAll('.faq.open').forEach((o) => { o.classList.remove('open'); o.querySelector('.faq-q').setAttribute('aria-expanded', 'false'); });
    if (open) { f.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
  }));
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: 0.12 }) : null;
  document.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.transitionDelay = `${(i % 4) * 70}ms`;
    io ? io.observe(el) : el.classList.add('in');
  });
  $('year').textContent = new Date().getFullYear();

  // ---------- API ----------
  async function api(path, opts = {}) {
    let res, json;
    try {
      res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
      json = await res.json();
    } catch { throw new Error('Tidak dapat terhubung ke server. Periksa koneksimu.'); }
    if (!res.ok || !json.success) throw new Error(json && json.message ? json.message : `Server error ${res.status}`);
    return json.data;
  }

  // ---------- Preview states ----------
  function pv(state, text) {
    $('pvIdle').hidden = state !== 'idle';
    $('pvLoad').hidden = state !== 'load';
    $('pvRes').hidden = state !== 'res';
    if (text) $('pvLoadTxt').textContent = text;
  }
  function setHint(msg, err) { $('hint').textContent = msg || ''; $('hint').classList.toggle('err', !!err); $('ytUrl').classList.toggle('bad', !!err); }
  function setDlEnabled(on) { $('mp4Btn').disabled = $('mp3Btn').disabled = !on; }
  function setProgress(pct, stage) {
    $('jobBar').style.width = $('pvBar').style.width = `${pct}%`;
    $('jobPct').textContent = `${pct}%`;
    $('jobStage').textContent = STAGES[stage] || stage || '';
  }

  // ---------- Input ----------
  const input = $('ytUrl');
  input.addEventListener('input', () => {
    const v = input.value.trim();
    if (!v) return setHint('');
    YT_RE.test(v) ? setHint(/\/shorts\//i.test(v) ? 'Link Shorts terdeteksi' : 'Link YouTube terdeteksi') : setHint('Format link belum sesuai', true);
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') process(); });
  $('pasteBtn').onclick = async () => {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (!t) return toast('Clipboard kosong', 'info');
      input.value = t; input.dispatchEvent(new Event('input'));
      if (YT_RE.test(t)) process();
    } catch { toast('Izin clipboard ditolak. Tempel manual dengan Ctrl/⌘+V.', 'err'); }
  };

  async function process() {
    if (busy) return;
    const url = input.value.trim();
    if (!YT_RE.test(url)) { setHint('Masukkan link YouTube yang valid (watch, shorts, live, atau youtu.be).', true); toast('Link YouTube tidak valid', 'err'); return; }
    busy = true; info = null; setDlEnabled(false); $('job').hidden = true;
    $('processBtn').classList.add('busy');
    $('frame').classList.toggle('wide', !/\/shorts\//i.test(url));
    pv('load', 'Mengambil data video…'); $('pvBar').style.width = '30%';
    try {
      info = await api('/api/info', { method: 'POST', body: JSON.stringify({ url }) });
      info.url = url;
      $('frame').classList.toggle('wide', !info.isShort);
      $('pvThumb').src = info.thumbnail;
      $('pvTitle').textContent = info.title;
      $('pvAuthor').textContent = info.author || '';
      $('pvBadge').innerHTML = '<i class="fa-solid fa-check"></i> Siap dikonversi';
      const q = (f) => [f.quality, f.maxDuration && `maks ${f.maxDuration}`].filter(Boolean).join(', ');
      $('q-mp4').textContent = q(info.formats.mp4) ? `(${q(info.formats.mp4)})` : '';
      $('q-mp3').textContent = q(info.formats.mp3) ? `(${q(info.formats.mp3)})` : '';
      pv('res'); setDlEnabled(true); setHint('Pilih format untuk mulai konversi');
    } catch (e) {
      pv('idle'); $('frame').classList.remove('wide'); setHint(e.message, true); toast(e.message, 'err');
    } finally { busy = false; $('processBtn').classList.remove('busy'); }
  }
  $('processBtn').onclick = process;

  // ---------- Convert + poll ----------
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function convert(format) {
    if (busy || !info) return;
    busy = true; setDlEnabled(false);
    const btn = format === 'mp4' ? $('mp4Btn') : $('mp3Btn');
    btn.classList.add('busy');
    $('job').hidden = false; $('saveBtn').hidden = true;
    setProgress(0, 'checking video'); pv('load', `Mengonversi ke ${format.toUpperCase()}…`);
    try {
      let d = await api('/api/convert', { method: 'POST', body: JSON.stringify({ url: info.url, format }) });
      let n = 0;
      while (d.status !== 'completed') {
        if (++n > MAX_POLLS) throw new Error('Konversi terlalu lama (timeout). Coba lagi nanti.');
        setProgress(Math.max(d.progress || 0, 3), d.stage);
        await sleep(POLL_MS);
        d = await api(`/api/progress?t=${encodeURIComponent(d.token)}`);
      }
      setProgress(100, 'completed');
      const save = $('saveBtn');
      save.href = d.download; save.hidden = false;
      save.innerHTML = `<i class="fa-solid fa-download"></i> Simpan ${format.toUpperCase()}`;
      pv('res'); $('pvBadge').innerHTML = '<i class="fa-solid fa-check"></i> File siap';
      toast(`${format.toUpperCase()} siap diunduh`, 'ok');
      addHistory({ id: info.id, url: info.url, title: d.title || info.title, thumb: info.thumbnail, format, at: Date.now() });
    } catch (e) {
      $('job').hidden = true; pv('res'); toast(e.message, 'err'); setHint(e.message, true);
    } finally { busy = false; btn.classList.remove('busy'); setDlEnabled(true); }
  }
  $('mp4Btn').onclick = () => convert('mp4');
  $('mp3Btn').onclick = () => convert('mp3');

  // ---------- History ----------
  const loadH = () => { try { return JSON.parse(localStorage.getItem(HKEY)) || []; } catch { return []; } };
  const saveH = (h) => { try { localStorage.setItem(HKEY, JSON.stringify(h.slice(0, 12))); } catch {} };
  function addHistory(item) { saveH([item, ...loadH().filter((h) => !(h.id === item.id && h.format === item.format))]); renderH(); }
  function renderH() {
    const list = $('histList'), h = loadH();
    list.innerHTML = '';
    if (!h.length) { list.innerHTML = '<p class="hist-empty">Belum ada riwayat download. Unduh video pertamamu di atas.</p>'; return; }
    h.forEach((it) => {
      const b = document.createElement('button');
      b.className = 'glass hist-item'; b.title = 'Muat ulang link ini';
      b.innerHTML = '<img alt="" loading="lazy"/><div><p></p><small><span class="tag"></span><span class="d"></span></small></div>';
      b.querySelector('img').src = it.thumb;
      b.querySelector('p').textContent = it.title;
      b.querySelector('.tag').textContent = it.format.toUpperCase();
      b.querySelector('.d').textContent = new Date(it.at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
      b.onclick = () => { input.value = it.url; input.dispatchEvent(new Event('input')); window.scrollTo({ top: 0, behavior: 'smooth' }); process(); };
      list.appendChild(b);
    });
  }
  $('clearHist').onclick = () => { saveH([]); renderH(); toast('Riwayat dihapus', 'info'); };
  renderH();

  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
})();
