/* The shared look for vertical videos (1080x1920): colour themes, easing helpers, the grid floor
   that runs to every edge, glow, vignette and film grain. A video's index.html loads this file
   before its own video.js, which then calls Kit.start({ duration, meta, timeline, render }).
   URL parameters: ?t=12 shows a still, ?theme=ultraviolet|midnight|aurora|ember picks the colours. */
window.Kit = (() => {
'use strict';

const W = 1080, H = 1920, FPS = 30;
const query = new URLSearchParams(location.search);

const THEMES = {
  ultraviolet: { bg: ['#2B1160', '#12072C', '#05030D'], far: [205, 95, 255], grid: [180, 142, 255], pos: [70, 235, 255], neg: [255, 72, 160], accent: [205, 255, 80], lit: [242, 232, 255], ink: [246, 241, 255], panel: [12, 6, 30] },
  midnight:    { bg: ['#161F45', '#0B1026', '#04060E'], far: [120, 120, 255], grid: [140, 168, 255], pos: [76, 201, 240], neg: [255, 122, 89], accent: [255, 209, 102], lit: [226, 233, 255], ink: [238, 241, 250], panel: [7, 10, 26] },
  aurora:      { bg: ['#0C3B40', '#06181F', '#020709'], far: [60, 220, 190], grid: [110, 220, 200], pos: [110, 255, 170], neg: [196, 134, 255], accent: [255, 196, 94], lit: [226, 255, 244], ink: [236, 250, 246], panel: [4, 16, 20] },
  ember:       { bg: ['#3C1B12', '#170A08', '#060303'], far: [255, 140, 80], grid: [255, 172, 128], pos: [255, 190, 70], neg: [60, 205, 190], accent: [255, 118, 92], lit: [255, 238, 222], ink: [252, 244, 236], panel: [20, 8, 6] },
};
const THEME = THEMES[query.get('theme')] ? query.get('theme') : 'ultraviolet';
const TH = THEMES[THEME];

const stage = document.getElementById('stage');
const ctx = document.getElementById('c').getContext('2d');
for (const [name, key] of [['ink', 'ink'], ['accent', 'accent'], ['pos', 'pos'], ['neg', 'neg'], ['panel', 'panel']]) {
  stage.style.setProperty('--' + name, `rgb(${TH[key]})`);
  stage.style.setProperty('--' + name + '-rgb', TH[key].join(','));
}

/* ---------------------------------------------------------------- helpers */
const TAU = Math.PI * 2;
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const eio = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eo = x => 1 - Math.pow(1 - x, 3);
const eob = x => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2));
const E = (t, a, b) => eio(prog(t, a, b));
const win = (t, a, b, fi = 0.35, fo = 0.3) => Math.min(prog(t, a, a + fi), 1 - prog(t, b - fo, b));
const rad = deg => deg * Math.PI / 180;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a).toFixed(3)})`;
const plain = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
function glowStroke(color, width, blur = 18) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  ctx.restore();
}
function glowFill(color, blur = 18) {
  ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.fillStyle = color; ctx.fill(); ctx.restore();
}

/* ------------------------------------------------------------------ space
   A camera is { el, az, S, cx, cy, zt, dist }: elevation and azimuth in radians, pixels per unit,
   the screen point the target lands on, the target's height, and the distance to it in units. */
function proj(c, x, y, z) {
  const ca = Math.cos(c.az), sa = Math.sin(c.az);
  const x1 = x * ca - y * sa, y1 = x * sa + y * ca, z1 = z - c.zt;
  const tau = Math.PI / 2 - c.el, ct = Math.cos(tau), st = Math.sin(tau);
  const up = y1 * ct + z1 * st, depth = -y1 * st + z1 * ct, k = c.dist / (c.dist - depth);
  return [c.cx + c.S * x1 * k, c.cy - c.S * up * k, depth, k];
}
function quad(c, x0, y0, x1, y1, z) {
  const p = [proj(c, x0, y0, z), proj(c, x1, y0, z), proj(c, x1, y1, z), proj(c, x0, y1, z)];
  ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < 4; i++) ctx.lineTo(p[i][0], p[i][1]);
  ctx.closePath();
  return p;
}
function drawFloor(c) {                        // a grid on the ground, running to every edge of the frame
  const o = proj(c, 0, 0, 0), squash = Math.max(Math.sin(c.el), 0.42);
  ctx.save(); ctx.translate(o[0], o[1]); ctx.scale(1, squash);
  const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 12 * c.S);
  pool.addColorStop(0, rgba(TH.far, 0.2)); pool.addColorStop(1, rgba(TH.far, 0));
  ctx.fillStyle = pool; ctx.beginPath(); ctx.arc(0, 0, 12 * c.S, 0, TAU); ctx.fill(); ctx.restore();
  const EXT = 46;
  ctx.lineCap = 'butt';
  for (let pass = 0; pass < 2; pass++) for (let k = -EXT; k <= EXT; k++) {
    let prev = null;
    for (let u = -EXT; u <= EXT; u += 2) {
      const x = pass ? u : k, y = pass ? k : u, q = proj(c, x, y, 0), ok = q[2] < c.dist - 6;
      if (prev && ok && prev.ok) {
        const a = 0.2 * Math.exp(-Math.pow(Math.hypot(x, y) / 24, 2)) * clamp(Math.pow(q[3], 1.4), 0.1, 1.2);
        if (a > 0.004) {
          ctx.beginPath(); ctx.moveTo(prev.q[0], prev.q[1]); ctx.lineTo(q[0], q[1]);
          ctx.lineWidth = clamp(q[3], 0.6, 1.4) * 1.1; ctx.strokeStyle = rgba(TH.grid, a); ctx.stroke();
        }
      }
      prev = { q, ok };
    }
  }
}

/* -------------------------------------------------------- frame dressing */
const backdrop = (() => {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), grad = g.createRadialGradient(540, 820, 0, 540, 820, 1250);
  grad.addColorStop(0, TH.bg[0]); grad.addColorStop(0.5, TH.bg[1]); grad.addColorStop(1, TH.bg[2]);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const far = g.createRadialGradient(540, -220, 0, 540, -220, 1000);          // light from beyond the far edge of the floor
  far.addColorStop(0, rgba(TH.far, 0.4)); far.addColorStop(0.55, rgba(TH.far, 0.1)); far.addColorStop(1, rgba(TH.far, 0));
  g.fillStyle = far; g.fillRect(0, 0, W, H);
  return cv;
})();
const finish = (() => {                        // vignette, a scrim behind the text at the top, and film grain
  const over = document.createElement('canvas'); over.width = W; over.height = H;
  const o = over.getContext('2d');
  const vig = o.createRadialGradient(540, 900, 520, 540, 900, 1300);
  vig.addColorStop(0, 'rgba(2,2,6,0)'); vig.addColorStop(1, 'rgba(2,2,6,0.78)');
  o.fillStyle = vig; o.fillRect(0, 0, W, H);
  const scrim = o.createLinearGradient(0, 0, 0, 560);
  scrim.addColorStop(0, 'rgba(3,3,9,0.82)'); scrim.addColorStop(0.7, 'rgba(3,3,9,0.5)'); scrim.addColorStop(1, 'rgba(3,3,9,0)');
  o.fillStyle = scrim; o.fillRect(0, 0, W, 560);
  const grain = document.createElement('canvas'); grain.width = W / 2; grain.height = H / 2;       // half size, drawn at double: soft grain
  const g = grain.getContext('2d'), px = g.createImageData(W / 2, H / 2);
  let seed = 20261202;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  for (let i = 0; i < px.data.length; i += 4) {
    const n = rnd() + rnd() - 1, v = n > 0 ? 255 : 0;
    px.data[i] = px.data[i + 1] = px.data[i + 2] = v; px.data[i + 3] = Math.abs(n) * (n > 0 ? 20 : 30);
  }
  g.putImageData(px, 0, 0);
  return { over, grain };
})();
function begin(c) {                            // start a frame: backdrop and floor
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.drawImage(backdrop, 0, 0);
  drawFloor(c);
}
function dress() { ctx.drawImage(finish.over, 0, 0); }       // vignette and scrim: call after the 3D scene, before flat overlays
function end(t) {                              // finish a frame: grain that shifts every other frame, like film
  const f = Math.floor(t * FPS / 2 + 1e-6), ox = (f * 523) % W, oy = (f * 811) % H;
  for (const [x, y] of [[-ox, -oy], [W - ox, -oy], [-ox, H - oy], [W - ox, H - oy]]) ctx.drawImage(finish.grain, x, y, W, H);
}

/* -------------------------------------------------------------- DOM layer */
function mk(cls, html, css = '') {
  const el = document.createElement('div');
  el.className = 't ' + cls; el.innerHTML = html; el.style.cssText = css; stage.appendChild(el); return el;
}
function show(el, a, dy = 0) { el.style.opacity = clamp(a).toFixed(3); el.style.transform = `translateY(${dy.toFixed(2)}px)`; }

/* ------------------------------------------------------------------ start
   Hands the video to ../render.js and ../publish.js, and plays it when opened in a browser.
   `ready` is a promise for anything that must load first, such as images. `music` is
   { file, start, volume }: a track to lay under the video, from which second, and how loud (0 to 1).
   `ending` is a clip that render.js plays after the last frame with its own sound, such as
   '../../assets/ending/twake-production.mp4'; it is not part of `duration` or the timeline. */
function start({ duration, meta, timeline, render, ready, music, ending }) {
  const fadeEl = document.getElementById('fade');
  const renderAt = time => {
    const t = clamp(time, 0, duration);
    const drawn = render(t);                 // a promise when the frame has to wait for a picture to load
    if (fadeEl) { fadeEl.style.zIndex = 10; fadeEl.style.opacity = prog(t, duration - 0.4, duration - 0.05).toFixed(3); }
    return drawn;
  };
  window.META = { ...meta, theme: THEME,
    ...(music ? { music: { file: music.file.split('/').pop(), start: music.start, volume: music.volume } } : {}),
    ...(ending ? { ending: ending.split('/').pop() } : {}) };
  window.TIMELINE = timeline;
  window.DURATION = duration; window.FPS = FPS; window.SIZE = [W, H];
  window.renderAt = renderAt;
  window.READY = Promise.resolve(ready);
  if (music) window.MUSIC = music;
  if (ending) window.ENDING = ending;
  if (query.has('render')) return window.READY.then(() => renderAt(0));
  const fit = () => { stage.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`; };
  addEventListener('resize', fit); fit();
  if (query.has('t')) return window.READY.then(() => renderAt(Number(query.get('t'))));
  window.READY.then(() => {
    const t0 = performance.now(), loop = now => { renderAt(((now - t0) / 1000) % duration); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
}

return { W, H, FPS, TH, THEME, ctx, stage, TAU, clamp, lerp, prog, eio, eo, eob, E, win, rad, rgba, plain,
         glowStroke, glowFill, proj, quad, drawFloor, begin, dress, end, mk, show, start };
})();
