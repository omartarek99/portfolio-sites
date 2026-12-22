// Part photos, shared by the compare page and the 3D builder. Classic script: its functions are globals.
// Uses esc, $ and fetchJSON from index.html at call time (not at load).
/* ---------------- part photos (live, Wikipedia API) ----------------
   No free API has a photo of every exact product, so each part gets a real photo of its
   family (its GPU series, CPU generation, RAM type, board size...). Titles are tried in order. */
function photoTitles(k, p) {
  const a = p.microarchitecture || '', c = p.chipset || '';
  return {
    cpu: () => [{'Arrow Lake': 'Arrow Lake (microprocessor)'}[a] || a.replace(' Refresh', ''), /AMD/.test(p.name) ? 'Ryzen' : 'Raptor Lake'],
    gpu: () => [/RTX (\d)0/.test(c) ? `GeForce RTX ${c.match(/RTX (\d)0/)[1]}0 series` : /GTX 16/.test(c) ? 'GeForce 16 series'
      : /RX (\d)\d{3}/.test(c) ? `Radeon RX ${c.match(/RX (\d)\d{3}/)[1]}000 series` : /Arc/.test(c) ? 'Intel Arc' : '', 'Graphics card'],
    ram: () => [`DDR${p.speed?.[0]} SDRAM`, 'DIMM'],
    ssd: () => [/M\.2/.test(p.form_factor || '') ? 'M.2' : '', 'Solid-state drive'],
    mobo: () => [{'Micro ATX': 'MicroATX', 'Mini ITX': 'Mini-ITX', ATX: 'ATX'}[p.form_factor] || '', 'ATX'],
    psu: () => ['Power supply unit (computer)'],
    case: () => ['Computer case'],
    cooler: () => [p.size ? 'Computer cooling' : 'Heat sink'],
  }[k]().filter(Boolean);
}
const photoReq = {};   // title -> Promise<url|null>
function fetchPhotos(titles) {
  const need = [...new Set(titles)].filter(t => !photoReq[t]);
  for (let i = 0; i < need.length; i += 50) {
    const chunk = need.slice(i, i + 50);
    const req = fetchJSON('https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=96&titles='
      + encodeURIComponent(chunk.join('|'))).then(j => {
      const alias = {}; [...(j.query?.normalized || []), ...(j.query?.redirects || [])].forEach(r => alias[r.from] = r.to);
      const pages = Object.values(j.query?.pages || {});
      return Object.fromEntries(chunk.map(t => { let r = t; for (let n = 0; alias[r] && n < 3; n++) r = alias[r]; const src = pages.find(p => p.title === r)?.thumbnail?.source;
        // logos and diagrams aren't pictures of the part: skip to the next title
        return [t, src && !/logo|wordmark|\.svg/i.test(src) ? src : null]; }));
    });
    chunk.forEach(t => photoReq[t] = req.then(m => m[t]).catch(() => { delete photoReq[t]; return null; }));
  }
  return Promise.all(titles.map(t => photoReq[t]));
}
// swap every [data-photo] placeholder under root for its first available photo
async function hydratePhotos(root) {
  const els = [...root.querySelectorAll('[data-photo]')];
  const titles = els.flatMap(e => e.dataset.photo.split('|'));
  const urls = await fetchPhotos(titles);
  const byTitle = Object.fromEntries(titles.map((t, i) => [t, urls[i]]));
  for (const e of els) {
    const ts = e.dataset.photo.split('|'), url = ts.map(t => byTitle[t]).find(Boolean);
    if (url && e.isConnected && !e.classList.contains('exact')) { e.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy">`; e.title = `Example photo: ${ts.find(t => byTitle[t])} (Wikipedia)`; e.classList.add('has-photo'); }
  }
  // then upgrade to the real product photo where Icecat has one
  els.filter(e => e.dataset.ice).forEach(e => seen.observe(e));
}
const seen = new IntersectionObserver(entries => entries.forEach(async en => {
  if (!en.isIntersecting) return;
  const e = en.target; seen.unobserve(e);
  const url = await exactPhoto(JSON.parse(e.dataset.ice));
  if (url && e.isConnected) { e.innerHTML = `<img src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer">`; e.title = 'Product photo'; e.classList.add('has-photo', 'exact'); }
}), {rootMargin: '120px'});
const photoAttr = (k, p) => esc(photoTitles(k, p).join('|')) + `" data-ice="${esc(JSON.stringify({k, name: p.name, chipset: p.chipset, memory: p.memory}))}`;

/* Exact product photos: Open Icecat (free, no key) covers some brands (MSI, ASUS, Gigabyte...) when
   looked up by brand + product code. We try the part's own model name as the code and only accept a
   result whose category matches and whose title contains every word of the model. */
const ICE_CAT = {mobo: /motherboard/i, psu: /power supply/i, gpu: /graphics card/i};
const PKEY = 'partscout-photos-v2';
let exactCache = {};
try { exactCache = JSON.parse(localStorage.getItem(PKEY)) || {}; } catch {}
const exactReq = {};
let iceSlots = 4; const iceWait = [];
const iceGate = async fn => { if (iceSlots <= 0) await new Promise(r => iceWait.push(r)); iceSlots--; try { return await fn(); } finally { iceSlots++; iceWait.shift()?.(); } };
// GPU names repeat across chips ("XFX Swift OC"), so the chip is part of the key (same key as tools/save-photos.mjs)
const pkey = d => d.k === 'gpu' ? `${d.name}|${d.chipset || ''}` : d.name;
// photos saved into the site by tools/save-photos.mjs: {key: 'photos/…jpg' | '' (searched, none found)}
let savedPhotos;
const loadSaved = () => savedPhotos ||= fetchJSON('photos/index.json').catch(() => ({}));
// cache values: url = found, '' = Icecat miss (Serper not tried yet), '-' = nothing found anywhere
async function exactPhoto(d) {
  const id = pkey(d), saved = await loadSaved();
  if (saved[id]) return saved[id];                     // stored in the site: no API call, survives API limits
  const c = exactCache[id], key = serperKey();
  if (c || c === '' && !key || saved[id] === '' && !key) return c === '-' ? '' : c || '';
  return exactReq[id + !!key] ||= iceGate(async () => {
    let url = c === undefined && ICE_CAT[d.k] ? await icecat(d) : '';
    if (!url && key) { url = await serper(d, key); if (url === null) { delete exactReq[id + !!key]; return ''; } }  // network/key error: retry later
    exactCache[id] = url || (key ? '-' : '');
    try { localStorage.setItem(PKEY, JSON.stringify(exactCache)); } catch {}
    return url;
  });
}
async function icecat(d) {
    const [brand, ...rest] = d.name.split(' '), model = rest.join(' ');
    const codes = [model]; if (d.k === 'gpu' && d.chipset) codes.push(`${d.chipset} ${d.memory}G ${model}`);
    const need = rest.map(w => w.toLowerCase()).concat(d.k === 'gpu' && d.chipset ? [d.chipset.match(/\d{3,4}/)?.[0]].filter(Boolean) : []);
    let url = '';
    for (const code of codes) {
      try {
        const j = await fetchJSON('https://live.icecat.biz/api?lang=en&shopname=openicecat-live&Brand=' + encodeURIComponent(brand) + '&ProductCode=' + encodeURIComponent(code));
        const gi = j.data?.GeneralInfo || {}, title = (gi.Title || '').toLowerCase(), pic = j.data?.Gallery?.[0];
        if (pic && ICE_CAT[d.k].test(gi.Category?.Name?.Value || '') && need.every(w => title.includes(w))) { url = pic.LowPic || pic.Pic500x500 || pic.Pic; break; }
      } catch {}   // not in the open catalogue: Icecat answers with an error
    }
    return url;
}

/* Serper.dev (Google Images) for every other part. The user's key lives only in this browser's localStorage. */
const SKEY = 'partscout-serper-key';
const serperKey = () => { try { return localStorage.getItem(SKEY) || ''; } catch { return ''; } };
const TYPE = {cpu: 'processor', gpu: 'graphics card', mobo: 'motherboard', ram: 'memory kit', ssd: 'SSD', psu: 'power supply', case: 'PC case', cooler: 'CPU cooler'};
let keyError = '';
// returns a photo url, '' when nothing trustworthy was found, null on a key/network error
async function serper(d, key) {
  try {
    const r = await fetch('https://google.serper.dev/images', {method: 'POST', headers: {'X-API-KEY': key, 'Content-Type': 'application/json'},
      body: JSON.stringify({q: `${d.name}${d.k === 'gpu' && d.chipset ? ' ' + d.chipset : ''} ${TYPE[d.k]}`, num: 10})});
    if (!r.ok) { keyError = [401, 403].includes(r.status) ? 'Serper rejected this key.' : [402, 429].includes(r.status) ? 'Serper credits or rate limit reached.' : `Serper error ${r.status}.`; return null; }
    const {images = []} = await r.json();
    // accept only an image whose title or page names this exact part: every model word, plus the GPU chip number
    const words = d.name.toLowerCase().split(/\s+/).filter(w => w.length >= 3 && !/^\d+(gb|tb|w|mm)?$/.test(w));
    if (d.k === 'gpu') words.push(d.chipset?.match(/\d{3,4}/)?.[0]);
    const hit = images.find(i => { const t = `${i.title} ${i.link}`.toLowerCase(); return words.filter(Boolean).every(w => t.includes(w)); });
    return hit?.thumbnailUrl || hit?.imageUrl || '';
  } catch { return null; }
}

/* key dialog */
function initPhotoKeyDialog() {
  document.querySelectorAll('[data-photos-btn]').forEach(b => b.onclick = () => {
  $('kinput').value = serperKey();
  $('kstatus').textContent = serperKey() ? 'A key is saved in this browser.' : 'No key saved yet: exact photos only come from Icecat.';
  $('keys').showModal();
  });
$('kclose').onclick = () => $('keys').close();
$('ksave').onclick = async () => {
  const key = $('kinput').value.trim(); if (!key) return;
  $('kstatus').textContent = 'Checking the key…'; keyError = '';
  if (await serper({k: 'cpu', name: 'AMD Ryzen 5 7600X'}, key) === null) { $('kstatus').textContent = keyError || "Couldn't reach Serper. Check your connection."; return; }
  try { localStorage.setItem(SKEY, key); } catch {}
  $('kstatus').textContent = 'Key works and is saved. Exact photos load as you scroll through parts.';
  dispatchEvent(new Event('photokey'));
};
$('kremove').onclick = () => { try { localStorage.removeItem(SKEY); } catch {} $('kinput').value = ''; $('kstatus').textContent = 'Key removed from this browser.'; };
}
