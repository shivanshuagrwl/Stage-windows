const root = document.getElementById('root'), cur = document.getElementById('cur');
const O = { cursor: true, fit: 'fill' };
let active = null, last = null, queue = Promise.resolve();
const slots = new Map(), pend = new Map();
const dpr = () => window.devicePixelRatio || 1;
const until = (f, ms) => new Promise(r => { const t = Date.now(); (function k() { f() || Date.now() - t > ms ? r() : setTimeout(k, 16); })(); });

function mkSlot(id) {
  const el = document.createElement('div'); el.className = 'slot';
  const bg = document.createElement('canvas'); bg.className = 'bg'; bg.width = 96; bg.height = 54;
  const fg = document.createElement('canvas');
  el.append(bg, fg); root.append(el);
  const s = { id, el, fg, fx: fg.getContext('2d'), bx: bg.getContext('2d'), rect: { x: 0, y: 0, w: 1, h: 1 }, rw: 1, rh: 1, shapes: new Map(), cur: null };
  size(s); slots.set(id, s); return s;
}
const size = s => { s.fg.width = Math.round(innerWidth * dpr()); s.fg.height = Math.round(innerHeight * dpr()); };
addEventListener('resize', () => slots.forEach(size));

// fit: contain = black bars | fill = whole app visible + blurred backdrop (nothing cut) | cover = crop | stretch
function paint(s, src, sw, sh, rw, rh) {
  if (!sw || !sh) return;
  const W = s.fg.width, H = s.fg.height, x = s.fx, fit = O.fit;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  let dx = 0, dy = 0, dw = W, dh = H;
  if (fit !== 'stretch') {
    const k = fit === 'cover' ? Math.max(W / sw, H / sh) : Math.min(W / sw, H / sh);
    dw = sw * k; dh = sh * k; dx = (W - dw) / 2; dy = (H - dh) / 2;
  }
  if (fit === 'fill') { const b = Math.max(96 / sw, 54 / sh); s.bx.drawImage(src, (96 - sw * b) / 2, (54 - sh * b) / 2, sw * b, sh * b); }
  x.drawImage(src, dx, dy, dw, dh);
  const r = dpr(); s.rect = { x: dx / r, y: dy / r, w: dw / r, h: dh / r };
  s.rw = rw || sw; s.rh = rh || sh; s.painted = true; s.last = [src, sw, sh, rw, rh];
  s.el.classList.toggle('amb', fit === 'fill');
  if (s === active) place(s);
}

// our own cursor: only drawn while the real mouse is over the captured app
function place(s) {
  const c = s.cur, sh = c && s.shapes.get(c.handle);
  if (s !== active || !O.cursor || !c || !c.over || !sh) { cur.style.display = 'none'; return; }
  const sx = s.rect.w / s.rw, sy = s.rect.h / s.rh;
  if (cur.dataset.h !== String(c.handle)) { cur.src = sh.url; cur.dataset.h = c.handle; }
  cur.style.width = sh.w * sx + 'px'; cur.style.height = sh.h * sy + 'px';
  cur.style.transform = `translate(${s.rect.x + (c.x - sh.hx) * sx}px,${s.rect.y + (c.y - sh.hy) * sy}px)`;
  cur.style.display = 'block';
}

const EZ = { io: 'cubic-bezier(.65,0,.35,1)', ios: 'cubic-bezier(.32,.72,0,1)', spring: 'cubic-bezier(.34,1.45,.5,1)' };
const T = 'none', cubeT = a => `translateZ(-50vw) rotateY(${a}deg) translateZ(50vw)`;
const shade = a => `0 0 90px rgba(0,0,0,${a})`;
// n = incoming app keyframes, p = outgoing app keyframes
const FX = {
  fade:  { n: [{ opacity: 0 }, { opacity: 1 }] },
  blur:  { n: [{ opacity: 0, filter: 'blur(28px)' }, { opacity: 1, filter: 'blur(0)' }] },
  zoom:  { n: [{ opacity: 0, transform: 'scale(1.25)' }, { opacity: 1, transform: T }] },
  slide: { n: [{ transform: 'translateX(100%)' }, { transform: T }] },
  push:  { n: [{ transform: 'translateX(100%)' }, { transform: T }], p: [{ transform: T }, { transform: 'translateX(-100%)' }] },
  wipe:  { n: [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0)' }] },
  flash: { p: [{ filter: 'brightness(1)' }, { filter: 'brightness(14)', offset: .5 }, { filter: 'brightness(14)' }],
           n: [{ opacity: 0, filter: 'brightness(14)' }, { opacity: 0, filter: 'brightness(14)', offset: .5 }, { opacity: 1, filter: 'brightness(1)' }] },
  morph: { ez: EZ.ios, n: [{ opacity: 0, transform: 'scale(1.08)', filter: 'blur(26px)' }, { opacity: 1, transform: T, filter: 'blur(0)' }],
           p: [{ opacity: 1, transform: T, filter: 'blur(0)' }, { opacity: 0, transform: 'scale(.93)', filter: 'blur(26px)' }] },
  dolly: { ez: EZ.io, n: [{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: T }],
           p: [{ opacity: 1, transform: T }, { opacity: 0, transform: 'scale(1.5)' }] },
  parallax: { ez: EZ.ios, n: [{ transform: 'translateX(100%)', boxShadow: shade(.65) }, { transform: T, boxShadow: shade(0) }],
              p: [{ transform: T, filter: 'brightness(1)' }, { transform: 'translateX(-28%)', filter: 'brightness(.55)' }] },
  sheet: { ez: EZ.ios, n: [{ transform: 'translateY(100%)', borderRadius: '30px', boxShadow: shade(.6) }, { transform: T, borderRadius: '0px', boxShadow: shade(0) }],
           p: [{ transform: T, borderRadius: '0px', filter: 'brightness(1)' }, { transform: 'scale(.92)', borderRadius: '28px', filter: 'brightness(.5)' }] },
  cube:  { ez: EZ.ios, n: [{ transform: cubeT(90) }, { transform: cubeT(0) }], p: [{ transform: cubeT(0) }, { transform: cubeT(-90) }] },
  flip:  { ez: EZ.io, p: [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-90deg)', offset: .5 }, { transform: 'rotateY(-90deg)' }],
           n: [{ transform: 'rotateY(90deg)' }, { transform: 'rotateY(90deg)', offset: .5 }, { transform: 'rotateY(0deg)' }] },
  carousel: { ez: EZ.ios, n: [{ opacity: 0, transform: 'translateX(60%) scale(.82)' }, { opacity: 1, transform: T }],
              p: [{ opacity: 1, transform: T }, { opacity: 0, transform: 'translateX(-60%) scale(.82)' }] },
  glide: { ez: EZ.spring, n: [{ opacity: 0, transform: 'translateY(6%) scale(.96)' }, { opacity: 1, transform: T }],
           p: [{ opacity: 1 }, { opacity: 0 }] },
  iris:  { ez: EZ.io, n: [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }] },
  split: { ez: EZ.ios, n: [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0)' }] },
  shutter: { ez: EZ.ios, n: [{ clipPath: 'inset(50% 0 50% 0)' }, { clipPath: 'inset(0)' }] }
};

async function transition(kind, p, n, ms) {
  p.style.opacity = 1; p.style.zIndex = 1; n.style.opacity = 1; n.style.zIndex = 2;
  let a = [];
  if (kind === 'dip') {
    const E = { fill: 'both' };
    a = [p.animate([{ opacity: 1 }, { opacity: 0 }], { ...E, duration: ms / 2, easing: 'ease-in' }),
         n.animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }], { ...E, duration: ms, easing: 'ease-out' })];
  } else if (FX[kind]) {
    const f = FX[kind], E = { duration: ms, easing: f.ez || EZ.io, fill: 'both' };
    a.push(n.animate(f.n, E)); if (f.p) a.push(p.animate(f.p, E));
  }
  await Promise.all(a.map(x => x.finished));
  p.style.opacity = 0; p.style.zIndex = 0; a.forEach(x => x.cancel());
}

function retire(s) {
  slots.delete(s.id); s.el.remove();
  if (s.stream) s.stream.getTracks().forEach(t => t.stop()); else stage.retire(s.id);
  s.shapes.forEach(v => URL.revokeObjectURL(v.url));
}

async function activate(s, o) {
  Object.assign(O, { cursor: o.cursor, fit: o.fit });
  await until(() => s.painted, 2000);
  const prev = active, changed = o.sourceId !== last;
  active = s; place(s);
  if (prev) await transition(changed ? o.transition : 'cut', prev.el, s.el, o.duration);
  else { s.el.style.opacity = 1; s.el.style.zIndex = 2; }
  last = o.sourceId;
  if (prev) retire(prev);
}

// ---- Precise engine: frames + cursor packets from the helper ----
stage.onSlot(({ slot, o }) => pend.set(slot, o));
stage.onPkt((id, type, d) => {
  const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  let s = slots.get(id);
  if (type === 1) {
    if (!s) {
      const o = pend.get(id); if (!o) return;
      pend.delete(id); s = mkSlot(id); queue = queue.then(() => activate(s, o));
    }
    if (s.busy) return; s.busy = true;
    const rw = dv.getInt32(8, true), rh = dv.getInt32(12, true);
    createImageBitmap(new Blob([d.subarray(16)], { type: 'image/jpeg' }))
      .then(b => { paint(s, b, b.width, b.height, rw, rh); b.close(); }).catch(() => {}).finally(() => s.busy = false);
  } else if (s && type === 2) {
    s.cur = { over: dv.getInt32(0, true) === 1, x: dv.getInt32(4, true), y: dv.getInt32(8, true), handle: dv.getInt32(12, true) };
    place(s);
  } else if (s && type === 3) {
    const h = dv.getInt32(0, true);
    s.shapes.set(h, { hx: dv.getInt32(4, true), hy: dv.getInt32(8, true), w: dv.getInt32(12, true), h: dv.getInt32(16, true),
      url: URL.createObjectURL(new Blob([d.subarray(20)], { type: 'image/png' })) });
  }
});

// ---- Native engine (Chromium capture; cursor behaviour is up to Chromium) ----
window.go = o => (queue = queue.then(async () => {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { cursor: o.cursor ? 'always' : 'never', frameRate: o.fps }, audio: false });
  const v = document.createElement('video'); v.muted = true; v.srcObject = stream; await v.play();
  const s = mkSlot('n' + Date.now()); s.stream = stream; s.v = v;
  const loop = () => { if (!slots.has(s.id)) return; paint(s, v, v.videoWidth, v.videoHeight); v.requestVideoFrameCallback(loop); };
  v.requestVideoFrameCallback(loop);
  stream.getVideoTracks()[0].onended = () => s === active && stage.stop();
  await activate(s, o);
}).catch(console.error));

stage.onLive(o => { Object.assign(O, o); if (active) { active.last ? paint(active, ...active.last) : 0; place(active); } });
