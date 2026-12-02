/* How a CNN sees: a 28-second vertical explainer (1080x1920) for TikTok and Instagram.
   Every frame is a pure function of the time t (seconds), so ../render.js can step through it
   frame by frame, and opening index.html in a browser simply plays it.
   URL parameters: ?t=12 shows a still, ?theme=midnight|ultraviolet|aurora|ember picks the colours. */
(() => {
'use strict';

const W = 1080, H = 1920, DURATION = 28, FPS = 30;
const query = new URLSearchParams(location.search);

/* ----------------------------------------------------------------- themes */
const THEMES = {
  ultraviolet: { bg: ['#2B1160', '#12072C', '#05030D'], far: [205, 95, 255], grid: [180, 142, 255], pos: [70, 235, 255], neg: [255, 72, 160], accent: [205, 255, 80], lit: [242, 232, 255], ink: [246, 241, 255], panel: [12, 6, 30] },
  midnight:    { bg: ['#161F45', '#0B1026', '#04060E'], far: [120, 120, 255], grid: [140, 168, 255], pos: [76, 201, 240], neg: [255, 122, 89], accent: [255, 209, 102], lit: [226, 233, 255], ink: [238, 241, 250], panel: [7, 10, 26] },
  aurora:      { bg: ['#0C3B40', '#06181F', '#020709'], far: [60, 220, 190], grid: [110, 220, 200], pos: [110, 255, 170], neg: [196, 134, 255], accent: [255, 196, 94], lit: [226, 255, 244], ink: [236, 250, 246], panel: [4, 16, 20] },
  ember:       { bg: ['#3C1B12', '#170A08', '#060303'], far: [255, 140, 80], grid: [255, 172, 128], pos: [255, 190, 70], neg: [60, 205, 190], accent: [255, 118, 92], lit: [255, 238, 222], ink: [252, 244, 236], panel: [20, 8, 6] },
};
const THEME = THEMES[query.get('theme')] ? query.get('theme') : 'ultraviolet';
const TH = THEMES[THEME];
const POS = TH.pos, NEG = TH.neg, ACC = TH.accent, INK = TH.ink, GRID = TH.grid, LIT = TH.lit;

const stage = document.getElementById('stage');
const ctx = document.getElementById('c').getContext('2d');
stage.style.setProperty('--ink', `rgb(${INK})`);
stage.style.setProperty('--accent', `rgb(${ACC})`);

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
function glowStroke(color, width, blur = 18) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------- the picture and its kernels */
const PICTURE = [
  '............',
  '..##...##...',
  '..##...##...',
  '..##...##...',
  '..##...##...',
  '..##...##...',
  '..########..',
  '..########..',
  '.......##...',
  '.......##...',
  '.......##...',
  '............',
].map(row => [...row].map(ch => (ch === '#' ? 1 : 0)));
const N = 12, M = 10;                          // picture is 12x12 pixels, each feature map 10x10
const LIFT = 7;                                // height of the feature map above the picture, in pixels
const KERNEL = {
  vertical:   [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]],
  horizontal: [[-1, -1, -1], [0, 0, 0], [1, 1, 1]],
  diagonal:   [[0, 1, 1], [-1, 0, 1], [-1, -1, 0]],
  other:      [[1, 1, 0], [1, 0, -1], [0, -1, -1]],
  outline:    [[0, -1, 0], [-1, 4, -1], [0, -1, 0]],
};
const convolve = k => Array.from({ length: M }, (_, r) => Array.from({ length: M }, (_, c) => {
  let sum = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) sum += PICTURE[r + i][c + j] * k[i][j];
  return sum;
}));
const MAP = Object.fromEntries(Object.entries(KERNEL).map(([name, k]) => [name, convolve(k)]));
const PEAK = Object.fromEntries(Object.entries(MAP).map(([name, m]) => [name, Math.max(...m.flat().map(Math.abs))]));
const EX = { r: 2, c: 1 };                     // the stop used for the worked example: pixels 0 1 1 on each row

/* ----------------------------------------------------------------- camera
   One unit is one pixel of the picture. Looking straight down (el = 90 degrees) the scene is flat. */
function camera(t) {
  const tilt = E(t, 14.3, 16.3), back = E(t, 23.0, 24.8);
  return { el: lerp(Math.PI / 2, rad(33), tilt), az: (rad(-27) + rad(12) * prog(t, 16.3, DURATION)) * tilt,
           S: lerp(lerp(56, 50, tilt), 42, back), cx: 540, cy: lerp(lerp(856, 1010, tilt), 1175, back),
           zt: lerp(0, LIFT / 2, tilt), dist: 40 };
}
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
function tile(c, x, y, z, color, alpha, glow) {       // a unit tile whose lower-left corner is (x, y)
  const g = 0.07, p = quad(c, x + g, y + g, x + 1 - g, y + 1 - g, z);
  ctx.save();
  if (glow > 0) { ctx.shadowColor = rgba(color, 0.85 * Math.min(1, alpha)); ctx.shadowBlur = glow * p[0][3]; }
  ctx.fillStyle = rgba(color, alpha); ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ floor
   The background is the pixel grid itself, running to every edge of the frame. */
function drawFloor(c) {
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
          ctx.lineWidth = clamp(q[3], 0.6, 1.4) * 1.1; ctx.strokeStyle = rgba(GRID, a); ctx.stroke();
        }
      }
      prev = { q, ok };
    }
  }
}

/* ---------------------------------------------------------------- picture */
function drawPicture(t, c) {
  quad(c, -6, -6, 6, 6, 0); ctx.fillStyle = rgba(TH.panel, 0.6); ctx.fill();
  for (let r = 0; r < N; r++) for (let col = 0; col < N; col++) {
    if (!PICTURE[r][col]) { tile(c, col - 6, 5 - r, 0, GRID, 0.085, 0); continue; }
    const wave = Math.exp(-Math.pow(((r + col) / 22 - lerp(-0.25, 1.25, prog(t, 0.25, 1.9))) / 0.11, 2));    // opening shimmer
    tile(c, col - 6, 5 - r, 0, LIT, 0.84 + 0.16 * wave, 18 + 30 * wave);
  }
  quad(c, -6, -6, 6, 6, 0); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(INK, 0.4); ctx.stroke();

  const fadeOut = 1 - prog(t, 13.9, 14.3);                   // the numbers each pixel stands for (flat view only)
  if (t > 2.8 && fadeOut > 0) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let r = 0; r < N; r++) for (let col = 0; col < N; col++) {
      const a = prog(t, 2.9 + (r + col) * 0.035, 3.2 + (r + col) * 0.035) * fadeOut;
      if (a <= 0) continue;
      const q = proj(c, col - 5.5, 5.5 - r, 0), on = PICTURE[r][col];
      ctx.font = `600 ${Math.round(25 * q[3])}px "JetBrains Mono"`;
      ctx.fillStyle = on ? rgba(TH.panel, 0.95 * a) : rgba(INK, 0.5 * a);
      ctx.fillText(on ? '1' : '0', q[0], q[1] + 1);
    }
  }
}

/* ----------------------------------------------------------------- kernel */
const scanTime = (pass, r, col) => (pass === 1 ? 16.3 + (r + col / 9) * 0.3 : 20.4 + (r + col / 9) * 0.12);
function kernelPos(t) {                        // [row, column] of the kernel's top-left pixel
  if (t < 16.0) return [E(t, 7.75, 8.2) + E(t, 8.3, 8.75), E(t, 7.2, 7.65)];             // steps to the worked example
  if (t < 16.3) { const k = E(t, 16.0, 16.3); return [lerp(EX.r, 0, k), lerp(EX.c, 0, k)]; }
  const sweep = (start, perRow) => { const u = (t - start) / perRow, r = Math.min(M - 1, Math.floor(u)); return [r, u >= M ? M - 1 : (u - r) * (M - 1)]; };
  if (t < 19.3) return sweep(16.3, 0.3);
  if (t < 20.4) { const k = E(t, 20.05, 20.4); return [lerp(9, 0, k), lerp(9, 0, k)]; }
  if (t < 21.6) return sweep(20.4, 0.12);
  return [9, 9];
}
function drawKernel(t, c, part) {
  const a = eo(prog(t, 6.4, 6.9)) * (1 - prog(t, 23.1, 23.8));
  if (a <= 0) return;
  const [r, col] = kernelPos(t), x0 = col - 6, y0 = 3 - r, beam = prog(t, 15.4, 16.1) * a;
  if (part === 'base') {
    const grow = 1 + 0.5 * (1 - eo(prog(t, 6.4, 6.95)));      // lands on the picture
    quad(c, x0 + 1.5 - 1.5 * grow, y0 + 1.5 - 1.5 * grow, x0 + 1.5 + 1.5 * grow, y0 + 1.5 + 1.5 * grow, 0.02);
    ctx.fillStyle = rgba(ACC, 0.13 * a); ctx.fill(); glowStroke(rgba(ACC, a), 5, 22);
    const step = Math.floor((t - 10.7) / 0.3);                // pixel being multiplied in the worked example
    if (step >= 0 && step < 9 && t < 13.5) {
      quad(c, x0 + (step % 3) + 0.05, y0 + 2 - Math.floor(step / 3) + 0.05, x0 + (step % 3) + 0.95, y0 + 3 - Math.floor(step / 3) - 0.05, 0.03);
      ctx.lineWidth = 4; ctx.strokeStyle = rgba(ACC, 1); ctx.stroke();
    }
    if (beam > 0) {                                           // links the 3x3 window to the one number it becomes
      const lo = [[x0, y0], [x0 + 3, y0], [x0 + 3, y0 + 3], [x0, y0 + 3]], hi = [[col - 5, 4 - r], [col - 4, 4 - r], [col - 4, 5 - r], [col - 5, 5 - r]];
      ctx.beginPath();
      lo.forEach((p, i) => { const u = proj(c, p[0], p[1], 0), v = proj(c, hi[i][0], hi[i][1], LIFT); ctx.moveTo(u[0], u[1]); ctx.lineTo(v[0], v[1]); });
      ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(ACC, 0.5 * beam); ctx.stroke();
    }
  } else if (beam > 0) {
    quad(c, col - 5, 4 - r, col - 4, 5 - r, LIFT + 0.02); glowStroke(rgba(ACC, beam), 4, 16);
  }
}

/* ----------------------------------------------------------- feature maps */
function drawMapPanel(c, z, a) {
  quad(c, -5, -5, 5, 5, z); ctx.fillStyle = rgba(TH.panel, 0.7 * a); ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(INK, 0.42 * a); ctx.stroke();
  for (let r = 0; r < M; r++) for (let col = 0; col < M; col++) tile(c, col - 5, 4 - r, z, GRID, 0.075 * a, 0);
}
function mapTile(c, z, r, col, name, a) {
  const v = MAP[name][r][col];
  if (v === 0 || a <= 0.01) return;
  const s = Math.abs(v) / PEAK[name];
  tile(c, col - 5, 4 - r, z, v > 0 ? POS : NEG, (0.3 + 0.7 * s) * a, 6 + 20 * s);
}
function drawFeatureMap(t, c) {
  const a = prog(t, 15.0, 15.9);
  if (a <= 0) return;
  drawMapPanel(c, LIFT, a);
  for (let r = 0; r < M; r++) for (let col = 0; col < M; col++) {
    const t1 = r === EX.r && col === EX.c ? 15.3 : scanTime(1, r, col);
    const swap = prog(t, scanTime(2, r, col), scanTime(2, r, col) + 0.18);
    mapTile(c, LIFT, r, col, 'vertical', a * eob(prog(t, t1, t1 + 0.24)) * (1 - swap));
    mapTile(c, LIFT, r, col, 'horizontal', a * swap);
  }
}
const STACK = ['diagonal', 'other', 'outline'];
function drawStack(t, c) {                     // more kernels, more maps
  STACK.forEach((name, k) => {
    const t0 = 23.3 + 0.4 * k, a = prog(t, t0, t0 + 0.5);
    if (a <= 0) return;
    const z = LIFT + (k + 1) * 1.9 * eo(prog(t, t0, t0 + 1.3));
    drawMapPanel(c, z, a);
    for (let r = 0; r < M; r++) for (let col = 0; col < M; col++) mapTile(c, z, r, col, name, a * prog(t, t0 + 0.2 + (r + col) * 0.02, t0 + 0.5 + (r + col) * 0.02));
  });
}

/* -------------------------------------------------------- number blocks */
const weightColor = v => (v > 0 ? POS : v < 0 ? NEG : INK);
function block(x0, y0, cell, gap, values, a, opts = {}) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  values.flat().forEach((v, i) => {
    const hot = opts.hot === i, pop = opts.pop ? opts.pop(i) : 1, s = cell * (hot ? 1.08 : 1) * pop;
    const x = x0 + (i % 3) * (cell + gap) + cell / 2, y = y0 + Math.floor(i / 3) * (cell + gap) + cell / 2;
    ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2, s, s, cell * 0.16);
    if (opts.pixels) { ctx.fillStyle = v ? rgba(LIT, 0.92 * a) : rgba(GRID, 0.12 * a); ctx.fill(); }
    else { ctx.fillStyle = rgba(TH.panel, 0.75 * a); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(ACC, 0.75 * a); ctx.stroke(); }
    if (hot) { ctx.lineWidth = 5; ctx.strokeStyle = rgba(ACC, a); ctx.stroke(); }
    ctx.font = `700 ${Math.round(cell * 0.44)}px "JetBrains Mono"`;
    ctx.fillStyle = opts.pixels ? (v ? rgba(TH.panel, 0.95 * a) : rgba(INK, 0.6 * a)) : rgba(weightColor(v), a);
    ctx.fillText(String(v).replace('-', '−'), x, y + 2);
  });
}
function label(text, x, y, a, align = 'left') {
  ctx.font = '500 22px "JetBrains Mono"'; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = '4px'; ctx.fillStyle = rgba(INK, 0.62 * a); ctx.fillText(text, x, y); ctx.letterSpacing = '0px';
}
function drawWorkedExample(t) {                // pixels x kernel = one number
  const ka = win(t, 5.9, 14.3, 0.4, 0.4), ea = win(t, 9.6, 14.3, 0.4, 0.4);
  if (ka <= 0) return;
  const cell = 72, gap = 6, size = 3 * cell + 2 * gap, y0 = 1262;
  const kx = lerp((W - size) / 2, 396, E(t, 9.5, 10.1));
  const step = clamp(Math.floor((t - 10.7) / 0.3), -1, 8), hot = t < 13.5 && step >= 0 ? step : -1;
  const rise = (1 - eo(prog(t, 5.9, 6.5))) * 30;
  label('KERNEL', kx, y0 - 22 + rise, ka);
  block(kx, y0 + rise, cell, gap, KERNEL.vertical, ka, { hot });
  if (ea <= 0) return;
  const patch = [0, 1, 2].map(i => [0, 1, 2].map(j => PICTURE[EX.r + i][EX.c + j]));
  label('PIXELS', 96, y0 - 22, ea);
  block(96, y0, cell, gap, patch, ea, { pixels: true, hot });
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '500 56px "JetBrains Mono"'; ctx.fillStyle = rgba(INK, 0.75 * ea);
  ctx.fillText('×', 360, y0 + size / 2); ctx.fillText('=', 668, y0 + size / 2);
  if (step >= 0) {
    let sum = 0;
    for (let i = 0; i <= step; i++) sum += patch.flat()[i] * KERNEL.vertical.flat()[i];
    const bump = 1 + 0.22 * (1 - eo(prog(t, 10.7 + step * 0.3, 10.95 + step * 0.3))) + 0.25 * Math.sin(Math.PI * prog(t, 13.45, 13.95));
    ctx.save(); ctx.translate(806, y0 + size / 2 + 6); ctx.scale(bump, bump);
    ctx.font = '700 168px "Inter Display"'; ctx.shadowColor = rgba(ACC, 0.7 * ea); ctx.shadowBlur = 30;
    ctx.fillStyle = rgba(ACC, ea); ctx.fillText(String(sum), 0, 0); ctx.restore();
  }
}
const HUD_SWAPS = [[19.8, 'horizontal'], [23.5, 'diagonal'], [23.95, 'other'], [24.4, 'outline'], [24.85, 'vertical'], [25.3, 'diagonal'], [25.75, 'horizontal'], [26.2, 'outline'], [26.65, 'other']];
function drawKernelHud(t) {                    // the kernel in use, shown beside the 3D view
  const a = prog(t, 15.8, 16.4);
  if (a <= 0) return;
  let now = 'vertical', before = 'vertical', since = 0;
  for (const [at, name] of HUD_SWAPS) if (t >= at) { before = now; now = name; since = at; }
  const values = KERNEL[now].flat().map((v, i) => (t >= since + i * 0.03 ? v : KERNEL[before].flat()[i]));
  label('KERNEL', 84, 566, a);
  block(84, 586, 50, 5, [values.slice(0, 3), values.slice(3, 6), values.slice(6)], a,
    { pop: i => 1 + 0.1 * (since ? 1 - eo(prog(t, since + i * 0.03, since + i * 0.03 + 0.28)) : 0) });
}

/* -------------------------------------------------------------- DOM layer */
function mk(cls, html) {
  const el = document.createElement('div');
  el.className = 't ' + cls; el.innerHTML = html; stage.appendChild(el); return el;
}
function show(el, a, dy = 0) { el.style.opacity = clamp(a).toFixed(3); el.style.transform = `translateY(${dy.toFixed(2)}px)`; }
const rise = (el, t, a, b) => show(el, win(t, a, b), (1 - eo(prog(t, a, a + 0.5))) * 18);

const HOOK = [0, 2.7, 'How does a CNN <b>see</b>?'];
const hook = mk('caption hook', HOOK[2]);
const CAPTIONS = [
  [2.7, 5.7, 'To a computer, a picture is just a <b>grid of numbers</b>.'],
  [5.7, 9.5, 'A CNN slides a tiny grid across it: a <b>kernel</b>.'],
  [9.5, 14.3, 'At every stop: <b>multiply, add</b>, keep one number.'],
  [14.3, 19.4, 'Do it everywhere and you get a map of where its <b>pattern</b> shows up.'],
  [19.4, 23.1, 'New numbers, <b>new pattern</b>.'],
  [23.1, 27.7, 'A CNN <b>learns</b> thousands of these kernels by itself.'],
].map(([a, b, html]) => ({ a, b, html, el: mk('caption', html) }));
const FINDS = [
  [16.7, 20.0, 'vertical edges'], [20.3, 23.2, 'horizontal edges'], [23.7, 27.7, 'thousands more'],
].map(([a, b, text]) => ({ a, b, text, el: mk('finds', `<small>${text === 'thousands more' ? 'AND' : 'FINDS'}</small><span>${text}</span>`) }));
const fadeEl = document.getElementById('fade');
fadeEl.style.zIndex = 10;

function updateDom(t) {
  show(hook, 1 - prog(t, 2.4, 2.7));           // on screen from the very first frame
  for (const cap of CAPTIONS) rise(cap.el, t, cap.a, cap.b);
  for (const f of FINDS) rise(f.el, t, f.a, f.b);
  fadeEl.style.opacity = prog(t, 27.6, 27.95).toFixed(3);
}

/* ---------------------------------------------------------- one frame */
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
const finish = (() => {                        // vignette, a scrim behind the captions, and film grain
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

function renderAt(time) {
  const t = clamp(time, 0, DURATION), c = camera(t);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.drawImage(backdrop, 0, 0);
  drawFloor(c);
  drawPicture(t, c);
  drawKernel(t, c, 'base');
  drawFeatureMap(t, c);
  drawKernel(t, c, 'top');
  drawStack(t, c);
  ctx.drawImage(finish.over, 0, 0);
  drawWorkedExample(t);
  drawKernelHud(t);
  const f = Math.floor(t * FPS / 2 + 1e-6), ox = (f * 523) % W, oy = (f * 811) % H;     // the grain shifts every other frame, like film
  for (const [x, y] of [[-ox, -oy], [W - ox, -oy], [-ox, H - oy], [W - ox, H - oy]]) ctx.drawImage(finish.grain, x, y, W, H);
  updateDom(t);
}

/* What ../publish.js stores alongside the file: the details of the video, and what is on screen when. */
const plain = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
window.META = { title: 'How a CNN sees', topic: 'Convolutional neural networks', theme: THEME };
window.TIMELINE = [
  { kind: 'caption', start: HOOK[0], end: HOOK[1], text: plain(HOOK[2]) },
  ...CAPTIONS.map(c => ({ kind: 'caption', start: c.a, end: c.b, text: plain(c.html) })),
  ...FINDS.map(f => ({ kind: 'label', start: f.a, end: f.b, text: f.text === 'thousands more' ? 'And thousands more' : 'Finds ' + f.text })),
];
window.DURATION = DURATION;
window.FPS = FPS;
window.SIZE = [W, H];
window.renderAt = renderAt;
if (query.has('render')) renderAt(0);
else {
  const fit = () => { stage.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`; };
  addEventListener('resize', fit); fit();
  if (query.has('t')) renderAt(Number(query.get('t')));
  else { const start = performance.now(); const loop = now => { renderAt(((now - start) / 1000) % DURATION); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
}
})();
