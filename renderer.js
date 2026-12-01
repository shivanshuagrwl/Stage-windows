const $ = s => document.querySelector(s);
const st = { src: null, display: null, cursor: true, fit: 'fill', fps: 30, engine: 'precise', transition: 'fade', duration: 800, live: false };
const cards = new Map();
let hz = 60;

const opts = () => ({ sourceId: st.src, displayId: st.display, cursor: st.cursor, fit: st.fit, fps: st.fps === 'sys' ? hz : st.fps, engine: st.engine, transition: st.transition, duration: st.duration });
const full = () => st.live && stage.update(opts());                                   // new source / fps / engine
const light = () => st.live && stage.live({ cursor: st.cursor, fit: st.fit });         // instant, no restart

function renderGo() {
  mark();
  const go = $('#go');
  go.disabled = !st.src || st.display == null;
  go.classList.toggle('live', st.live);
  $('#goText').textContent = st.live ? 'Stop output' : st.display == null ? 'No second screen' : st.src ? 'Go live' : 'Select a window';
  const p = $('#pill'); p.textContent = st.live ? 'On air' : 'Standby'; p.classList.toggle('live', st.live);
}

async function loadSources() {
  const list = await stage.sources();
  const ids = new Set(list.map(s => s.id));
  for (const [id, c] of cards) if (!ids.has(id)) { c.remove(); cards.delete(id); }
  list.forEach((s, i) => {
    let c = cards.get(s.id);
    if (!c) {
      c = document.createElement('button'); c.className = 'card'; c.style.setProperty('--i', i);
      c.innerHTML = '<div class="thumb"><img class="t" alt=""></div><div class="meta"><img class="ico" alt=""><span></span></div>';
      c.querySelector('span').textContent = s.name; c.title = s.name;
      c.onclick = () => { st.src = s.id; renderGo(); full(); };
      $('#grid').append(c); cards.set(s.id, c);
    }
    c.querySelector('.t').src = s.thumb;
    const ico = c.querySelector('.ico'); s.icon ? (ico.src = s.icon) : ico.remove();
  });
  $('#empty').hidden = list.length > 0;
  mark();
}
const mark = () => cards.forEach((c, id) => { c.classList.toggle('sel', id === st.src); c.classList.toggle('air', st.live && id === st.src); });

let sig = '';
async function loadDisplays() {
  const ds = await stage.displays();
  const ext = ds.filter(d => !d.host);
  if (!ext.some(d => d.id === st.display)) st.display = ext.length ? ext[0].id : null; // never default to your PC screen
  $('#note').hidden = ext.length > 0;
  const cd = ds.find(d => d.id === st.display), nh = cd ? cd.hz : 60;
  $('#hz').textContent = '· output ' + nh + ' Hz';
  if (nh !== hz) { hz = nh; if (st.fps === 'sys') full(); }
  const s = JSON.stringify(ds) + st.display;
  if (s !== sig) { sig = s; drawMap(ds); }
  renderGo();
}
function drawMap(ds) {
  const x0 = Math.min(...ds.map(d => d.bounds.x)), y0 = Math.min(...ds.map(d => d.bounds.y));
  const x1 = Math.max(...ds.map(d => d.bounds.x + d.bounds.width)), y1 = Math.max(...ds.map(d => d.bounds.y + d.bounds.height));
  const k = 300 / (x1 - x0), map = $('#map');
  map.style.height = Math.max(110, (y1 - y0) * k) + 'px'; map.innerHTML = '';
  ds.forEach(d => {
    const b = document.createElement('button'); b.className = 'mon';
    Object.assign(b.style, { left: (d.bounds.x - x0) * k + 'px', top: (d.bounds.y - y0) * k + 'px', width: d.bounds.width * k - 6 + 'px', height: d.bounds.height * k - 6 + 'px' });
    b.innerHTML = `<strong>${d.n}</strong><small>${d.w}×${d.h}</small><em>${d.host ? 'Your PC · untouched' : 'Output'}</em>`;
    b.classList.toggle('sel', d.id === st.display); b.classList.toggle('host', d.host);
    b.onclick = () => { if (d.host) return; st.display = d.id; loadDisplays(); };
    map.append(b);
  });
}

function setSeg(sel, v) { document.querySelectorAll(sel + ' button').forEach(x => x.classList.toggle('on', x.dataset.v === v)); }

$('#cursor').onclick = e => {
  st.cursor = !st.cursor; const b = e.currentTarget;
  b.classList.toggle('on', st.cursor); b.setAttribute('aria-checked', st.cursor);
  st.engine === 'native' ? full() : light();
};
document.querySelectorAll('.seg').forEach(seg => seg.onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = seg.dataset.k; st[k] = ['fps', 'duration'].includes(k) && b.dataset.v !== 'sys' ? +b.dataset.v : b.dataset.v;
  setSeg(`.seg[data-k="${k}"]`, b.dataset.v);
  if (k === 'fit') light(); else if (k === 'fps' || k === 'engine') full();
});
$('#trans').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  document.querySelectorAll('#trans button').forEach(x => x.classList.toggle('on', x === b)); st.transition = b.dataset.v;
};

const ids = () => [...cards.keys()];
function pick(i) { const a = ids(); if (!a.length) return; st.src = a[(i + a.length) % a.length]; renderGo(); full(); }
stage.onCycle(d => pick(ids().indexOf(st.src) + d));
addEventListener('keydown', e => /^[1-9]$/.test(e.key) && ids()[+e.key - 1] && pick(+e.key - 1));

$('#go').onclick = async () => {
  if (st.live) return stage.stop();
  const r = await stage.start(opts()); const e = $('#err');
  if (r && r.error) { e.textContent = r.error; e.hidden = false; return; }
  e.hidden = true; st.live = true; renderGo();
};
$('#rescan').onclick = loadDisplays;
stage.onDisplays(loadDisplays);
stage.onStopped(() => { st.live = false; renderGo(); });
stage.engine().then(e => { if (!e.helper) { st.engine = 'native'; setSeg('.seg[data-k="engine"]', 'native'); $('#engNote').hidden = false; } });

loadDisplays(); loadSources(); renderGo();
setInterval(loadSources, 3000); setInterval(loadDisplays, 2000);
