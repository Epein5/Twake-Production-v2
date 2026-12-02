/* The Kernel Trick: a 120-second explainer.
   Every frame is a pure function of the time t (seconds), so ../render.js can step through it
   frame by frame, and opening index.html in a browser simply plays it (add ?t=48 for a still). */
(() => {
'use strict';

const W = 1920, H = 1080, DURATION = 120;
const D = window.DATA;
const NP = D.cls.length, LIM = D.lim, RCUT = D.rcut;
const HS = 0.48;                               // display scale of the lifted height, keeps the bowl in frame
const A = [255, 122, 89], B = [76, 201, 240], ACC = [255, 209, 102], INK = [238, 241, 250];
const CLS = [A, B];
const TAU = Math.PI * 2;
const stage = document.getElementById('stage');
const ctx = document.getElementById('c').getContext('2d');

/* ---------------------------------------------------------------- helpers */
const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
const lerp = (a, b, k) => a + (b - a) * k;
const prog = (t, a, b) => clamp((t - a) / (b - a));
const eio = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const eo = x => 1 - Math.pow(1 - x, 3);
const eob = x => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2));
const E = (t, a, b) => eio(prog(t, a, b));
const win = (t, a, b, fi = 0.4, fo = 0.4) => Math.min(prog(t, a, a + fi), 1 - prog(t, b - fo, b));
const rad = deg => deg * Math.PI / 180;
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a).toFixed(3)})`;
const mix3 = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)].map(Math.round);

function dot(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, TAU); ctx.fillStyle = fill; ctx.fill(); }
function glowStroke(color, width, blur = 18) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  ctx.restore();
}

/* ----------------------------------------------------------------- camera
   The plot is a 3D scene. Looking straight down (el = 90 degrees) it is an ordinary 2D chart. */
const CAM2D = { el: Math.PI / 2, az: 0, S: 118, cx: 960, cy: 452, zt: 0, dist: 14 };
const CAM_MINI = { ...CAM2D, S: 92, cx: 560 };

function camera(t) {
  const tilt = E(t, 40.5, 44) * (1 - E(t, 62, 66));
  const turn = E(t, 42, 46) * (1 - E(t, 62, 63.4));       // turn late and straighten early, so the ground stays clear of the captions
  const drift = lerp(rad(-34), rad(20), prog(t, 40.5, 62));
  return { el: lerp(Math.PI / 2, rad(26), tilt), az: drift * turn, S: lerp(118, 110, tilt),
           cx: 960, cy: lerp(452, 478, tilt), zt: lerp(0, 1.1, tilt), dist: 14 };
}
function proj(c, x, y, z) {
  const ca = Math.cos(c.az), sa = Math.sin(c.az);
  const x1 = x * ca - y * sa, y1 = x * sa + y * ca, z1 = z - c.zt;
  const tau = Math.PI / 2 - c.el, ct = Math.cos(tau), st = Math.sin(tau);
  const up = y1 * ct + z1 * st, depth = -y1 * st + z1 * ct, k = c.dist / (c.dist - depth);
  return [c.cx + c.S * x1 * k, c.cy - c.S * up * k, depth, k];
}
function path3(c, pts, close) {
  ctx.beginPath();
  pts.forEach((p, i) => { const q = proj(c, p[0], p[1], p[2]); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
  if (close) ctx.closePath();
}
const SQUARE = z => [[-LIM, -LIM, z], [LIM, -LIM, z], [LIM, LIM, z], [-LIM, LIM, z]];
const clipGround = c => { path3(c, SQUARE(0), true); ctx.clip(); };

function drawGround(c) {
  path3(c, SQUARE(0), true);
  ctx.fillStyle = rgba(INK, 0.022); ctx.fill();
  ctx.beginPath();
  for (let k = -LIM + 1; k < LIM; k++) {
    for (const [p, q] of [[[k, -LIM, 0], [k, LIM, 0]], [[-LIM, k, 0], [LIM, k, 0]]]) {
      const a = proj(c, ...p), b = proj(c, ...q); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    }
  }
  ctx.lineWidth = 1; ctx.strokeStyle = rgba(INK, 0.075); ctx.stroke();
  path3(c, SQUARE(0), true); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(INK, 0.22); ctx.stroke();
}

/* ----------------------------------------------------------------- points */
const ENTER = (() => {                       // left-to-right entrance order for the first scene
  const order = D.L0.map((p, i) => [p[0] + p[1] * 0.3, i]).sort((a, b) => a[0] - b[0]);
  const rank = new Array(NP); order.forEach(([, i], r) => { rank[i] = r; }); return rank;
})();
const IS_SV = D.cls.map((_, i) => D.lin.sv.includes(i));

function pointXY(i, t) {
  const lag = (i % 10) * 0.07, m = eio(prog(t, 26.2 + lag, 28.3 + lag));
  return [lerp(D.L0[i][0], D.L1[i][0], m), lerp(D.L0[i][1], D.L1[i][1], m)];
}
function drawPoints(c, pts, alphaOf, scaleOf) {
  const list = pts.map(p => ({ p, q: proj(c, p.x, p.y, p.z) })).sort((a, b) => a.q[2] - b.q[2]);
  for (const { p, q } of list) {
    const a = alphaOf ? alphaOf(p.i) : 1, s = scaleOf ? scaleOf(p.i) : 1;
    if (a <= 0 || s <= 0) continue;
    ctx.beginPath(); ctx.arc(q[0], q[1], 9.5 * q[3] * s, 0, TAU);
    ctx.fillStyle = rgba(CLS[D.cls[p.i]], a); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = `rgba(10,15,30,${(0.85 * a).toFixed(3)})`; ctx.stroke();
  }
}

/* ------------------------------------------------- scene 1: the widest gap */
const LIN = D.lin;
const lineEnds = (th, off, half = 9) => {
  const n = [Math.cos(th), Math.sin(th)], p = [n[0] * off, n[1] * off], d = [-n[1], n[0]];
  return [[p[0] - d[0] * half, p[1] - d[1] * half, 0], [p[0] + d[0] * half, p[1] + d[1] * half, 0]];
};
const GAP_AT = (() => {                       // where along the final line the "widest gap" arrow sits
  const n = [Math.cos(LIN.th), Math.sin(LIN.th)], d = [-n[1], n[0]];
  let best = 0;
  for (let s = -6; s <= 6; s += 0.02) {
    const x = n[0] * LIN.c + d[0] * s, y = n[1] * LIN.c + d[1] * s;
    if (Math.abs(x) < LIM - 0.75 && Math.abs(y) < LIM - 0.75 && y > n[1] * LIN.c + d[1] * best) best = s;
  }
  return best;
})();

function drawLinear(t, c) {
  const a = Math.min(prog(t, 6.9, 7.0), 1 - prog(t, 25.6, 26.2));
  if (a <= 0) return;
  const K = LIN.cands;
  const k1 = E(t, 12.9, 13.8), k2 = E(t, 14.3, 15.2), k3 = E(t, 15.8, 16.9);
  const th = lerp(lerp(lerp(K[0].th, K[1].th, k1), K[2].th, k2), LIN.th, k3);
  const off = lerp(lerp(lerp(K[0].c, K[1].c, k1), K[2].c, k2), LIN.c, k3);
  ctx.save(); clipGround(c);
  [[K[0], 12.9], [K[1], 14.3], [K[2], 15.8]].forEach(([cand, t0]) => {       // lines it could have picked
    const g = prog(t, t0, t0 + 0.5) * (1 - prog(t, 16.9, 17.6));
    if (g > 0) { path3(c, lineEnds(cand.th, cand.c)); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.24 * g * a); ctx.stroke(); }
  });
  const mp = eo(prog(t, 17.2, 18.8));
  if (mp > 0) {
    const e1 = lineEnds(th, off - LIN.m * mp), e2 = lineEnds(th, off + LIN.m * mp);
    path3(c, [e1[0], e1[1], e2[1], e2[0]], true); ctx.fillStyle = rgba(INK, 0.075 * a); ctx.fill();
    ctx.setLineDash([12, 10]); ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.6 * a);
    path3(c, e1); ctx.stroke(); path3(c, e2); ctx.stroke(); ctx.setLineDash([]);
  }
  path3(c, lineEnds(th, off, 9 * eo(prog(t, 6.9, 8.0)))); glowStroke(rgba(INK, a), 4.5);
  ctx.restore();

  const ga = prog(t, 18.8, 19.3) * a;
  if (ga > 0) {                                // double-headed arrow across the gap
    const n = [Math.cos(th), Math.sin(th)], d = [-n[1], n[0]];
    const mid = [n[0] * off + d[0] * GAP_AT, n[1] * off + d[1] * GAP_AT];
    const p = proj(c, mid[0] - n[0] * LIN.m, mid[1] - n[1] * LIN.m, 0), q = proj(c, mid[0] + n[0] * LIN.m, mid[1] + n[1] * LIN.m, 0);
    arrow(p, q, rgba(ACC, ga), true);
  }
}
function arrow(p, q, color, both) {
  const ang = Math.atan2(q[1] - p[1], q[0] - p[0]), h = 13;
  ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke();
  for (const [pt, dir] of both ? [[q, ang], [p, ang + Math.PI]] : [[q, ang]]) {
    ctx.beginPath(); ctx.moveTo(pt[0], pt[1]);
    ctx.lineTo(pt[0] - h * Math.cos(dir - 0.45), pt[1] - h * Math.sin(dir - 0.45));
    ctx.lineTo(pt[0] - h * Math.cos(dir + 0.45), pt[1] - h * Math.sin(dir + 0.45));
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawSupportVectors(t, c, pts) {
  const fade = 1 - prog(t, 25.6, 26.2);
  LIN.sv.forEach((i, j) => {
    const s = eob(prog(t, 18.8 + j * 0.12, 19.35 + j * 0.12));
    if (s <= 0 || fade <= 0) return;
    const q = proj(c, pts[i].x, pts[i].y, 0);
    ctx.beginPath(); ctx.arc(q[0], q[1], 20 * s, 0, TAU);
    ctx.lineWidth = 3.5; ctx.strokeStyle = rgba(ACC, fade); ctx.stroke();
  });
}

/* --------------------------------------------------- scene 2: the problem */
function sweepState(t, pts) {
  const p = eio(prog(t, 31.6, 37.0));
  const th = rad(20) + rad(205) * p, off = 0.95 * Math.sin(p * Math.PI * 2.5);
  const n = [Math.cos(th), Math.sin(th)];
  const side = pts.map(q => (n[0] * q.x + n[1] * q.y - off > 0 ? 1 : 0));
  const e1 = side.reduce((acc, s, i) => acc + (s !== D.cls[i] ? 1 : 0), 0);
  const flip = e1 > NP - e1;                  // score the line with whichever labelling suits it better
  return { th, off, n, flip, errs: flip ? NP - e1 : e1, tint: clamp(0.5 + (2 * e1 - NP) / 10),
           wrong: side.map((s, i) => (s !== D.cls[i]) !== flip) };
}
function drawSweep(t, c, sw, a) {
  const [e0, e1] = lineEnds(sw.th, sw.off), far = 12;
  ctx.save(); clipGround(c);
  [[1, mix3(B, A, sw.tint)], [-1, mix3(A, B, sw.tint)]].forEach(([sgn, col]) => {
    const o = [sw.n[0] * far * sgn, sw.n[1] * far * sgn];
    path3(c, [e0, e1, [e1[0] + o[0], e1[1] + o[1], 0], [e0[0] + o[0], e0[1] + o[1], 0]], true);
    ctx.fillStyle = rgba(col, 0.085 * a); ctx.fill();
  });
  path3(c, [e0, e1]); glowStroke(rgba(INK, a), 4.5);
  ctx.restore();
}
function drawWrongMarks(c, pts, sw, a) {
  ctx.save(); ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = rgba(INK, 0.95 * a);
  pts.forEach((p, i) => {
    if (!sw.wrong[i]) return;
    const q = proj(c, p.x, p.y, 0), r = 5.5;
    ctx.beginPath(); ctx.moveTo(q[0] - r, q[1] - r); ctx.lineTo(q[0] + r, q[1] + r);
    ctx.moveTo(q[0] + r, q[1] - r); ctx.lineTo(q[0] - r, q[1] + r); ctx.stroke();
  });
  ctx.restore();
}

/* ------------------------------------------------------ scene 3: the lift */
const MESH = (() => {
  const segs = [], RMAX = 2.75;
  for (let k = 1; k <= 5; k++) for (let j = 0; j < 72; j++) segs.push([RMAX * k / 5, j / 72 * TAU, RMAX * k / 5, (j + 1) / 72 * TAU]);
  for (let j = 0; j < 16; j++) for (let k = 0; k < 22; k++) segs.push([RMAX * k / 22, j / 16 * TAU, RMAX * (k + 1) / 22, j / 16 * TAU]);
  return segs;
})();
function drawBowl(c, zs, a, part, zc) {
  if (a <= 0) return;
  ctx.lineWidth = 1.25; ctx.lineCap = 'round';
  for (const [r1, t1, r2, t2] of MESH) {
    const z1 = zs * HS * r1 * r1, z2 = zs * HS * r2 * r2, zm = (z1 + z2) / 2;
    if ((part === 'below' && zm >= zc) || (part === 'above' && zm < zc)) continue;
    const p = proj(c, r1 * Math.cos(t1), r1 * Math.sin(t1), z1), q = proj(c, r2 * Math.cos(t2), r2 * Math.sin(t2), z2);
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    ctx.strokeStyle = rgba(INK, 0.24 * a * clamp(0.6 + p[2] / 8, 0.3, 1)); ctx.stroke();
  }
}
function drawShadows(c, pts, zs, stemA) {      // where each lifted point started, plus a stem up to it
  const a = clamp(zs * 4);
  if (a <= 0) return;
  for (const p of pts) {
    const g = proj(c, p.x, p.y, 0), q = proj(c, p.x, p.y, p.z);
    if (stemA > 0) { ctx.beginPath(); ctx.moveTo(g[0], g[1]); ctx.lineTo(q[0], q[1]); ctx.lineWidth = 1; ctx.strokeStyle = rgba(CLS[D.cls[p.i]], 0.26 * a * stemA); ctx.stroke(); }
    dot(g[0], g[1], 3.5 * g[3], rgba(CLS[D.cls[p.i]], 0.4 * a));
  }
}
function drawPlane(c, zc, xr, a) {
  path3(c, [[-LIM, -LIM, zc], [xr, -LIM, zc], [xr, LIM, zc], [-LIM, LIM, zc]], true);
  ctx.fillStyle = rgba(INK, 0.14 * a); ctx.fill();
  ctx.beginPath();
  for (let k = -LIM + 1; k < LIM; k++) {
    const p = proj(c, -LIM, k, zc), q = proj(c, xr, k, zc); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    if (k < xr) { const u = proj(c, k, -LIM, zc), v = proj(c, k, LIM, zc); ctx.moveTo(u[0], u[1]); ctx.lineTo(v[0], v[1]); }
  }
  ctx.lineWidth = 1; ctx.strokeStyle = rgba(INK, 0.1 * a); ctx.stroke();
  path3(c, [[-LIM, -LIM, zc], [xr, -LIM, zc], [xr, LIM, zc], [-LIM, LIM, zc]], true);
  ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(INK, 0.6 * a); ctx.stroke();
}
function drawRing(c, zc, xr) {                 // where the plane meets the bowl; on the ground it is the circle
  ctx.beginPath();
  let pen = false;
  for (let j = 0; j <= 180; j++) {
    const th = j / 180 * TAU, x = RCUT * Math.cos(th), y = RCUT * Math.sin(th);
    if (x > xr + 1e-6) { pen = false; continue; }
    const q = proj(c, x, y, zc); pen ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); pen = true;
  }
  glowStroke(rgba(INK, 1), 4.5);
}
function drawHeightAxis(c, zs, ui) {
  const a = clamp(zs * 3);
  if (a <= 0) return;
  const p = proj(c, -LIM, LIM, 0), q = proj(c, -LIM, LIM, 3.45 * zs);
  arrow(p, q, rgba(INK, 0.5 * a), false);
  ui.height = [q[0], q[1], a];
}
function drawCircleRegions(c, a) {
  if (a <= 0) return;
  ctx.save(); clipGround(c);
  ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(c.cx, c.cy, RCUT * c.S, 0, TAU);
  ctx.fillStyle = rgba(B, 0.085 * a); ctx.fill('evenodd');
  ctx.beginPath(); ctx.arc(c.cx, c.cy, RCUT * c.S, 0, TAU); ctx.fillStyle = rgba(A, 0.15 * a); ctx.fill();
  ctx.restore();
}

function drawMainPlot(t, ui) {
  const pa = 1 - prog(t, 72.0, 72.8);
  if (pa <= 0) return;
  const c = camera(t);
  const zs = E(t, 44.5, 49.5) * (1 - E(t, 62.3, 65.8));          // 0 = flat sheet, 1 = full bowl
  const pts = D.cls.map((_, i) => { const [x, y] = pointXY(i, t); return { i, x, y, z: zs * HS * (x * x + y * y) }; });
  const zc = zs * HS * RCUT * RCUT;
  const plane = E(t, 54.2, 57.4), planeA = 1 - E(t, 62.6, 64.4), xr = -LIM + 2 * LIM * plane;
  const split = plane > 0 && planeA > 0 && zs > 0.02;
  const sweepA = win(t, 31.4, 38.0, 0.5, 0.6), sw = sweepA > 0 ? sweepState(t, pts) : null;
  const dim = E(t, 20.4, 21.2) * (1 - E(t, 25.0, 25.9));
  const alphaOf = i => (IS_SV[i] ? 1 : lerp(1, 0.3, dim));
  const scaleOf = i => eob(prog(t, 5.6 + ENTER[i] * 0.014, 6.1 + ENTER[i] * 0.014));

  ctx.save(); ctx.globalAlpha = pa;
  drawGround(c);
  drawCircleRegions(c, E(t, 66.0, 67.4));
  if (sw) drawSweep(t, c, sw, sweepA);
  drawLinear(t, c);
  drawHeightAxis(c, zs, ui);
  drawBowl(c, zs, E(t, 44.2, 46.5) * (1 - E(t, 64.2, 66)), split ? 'below' : 'all', zc);
  drawShadows(c, pts, zs, 1 - prog(t, 53.4, 54.4));
  drawPoints(c, split ? pts.filter(p => p.z < zc) : pts, alphaOf, scaleOf);
  if (plane > 0) {
    if (planeA > 0) drawPlane(c, zc, xr, planeA);
    drawRing(c, zc, xr);
  }
  if (split) {
    drawBowl(c, zs, 1, 'above', zc);
    drawPoints(c, pts.filter(p => p.z >= zc), alphaOf, scaleOf);
  }
  drawSupportVectors(t, c, pts);
  if (sw) { drawWrongMarks(c, pts, sw, sweepA); ui.errs = [sw.errs, sweepA]; }
  ctx.restore();
}

/* -------------------------------------------------------------- the title */
const TITLE_DOTS = [[0, -8, 0], [-30, 18, 0], [26, 24, 0], [34, -22, 0], [-22, -32, 0], [4, 42, 0],
  [123, 86, 1], [58, 160, 1], [-50, 136, 1], [-143, 82, 1], [-136, -63, 1], [-59, -162, 1], [50, -137, 1], [135, -95, 1]];
function drawTitle(t) {
  const a = 1 - prog(t, 4.9, 5.5);
  if (a <= 0) return;
  const cx = 960, cy = 325, L = 600, R = L / TAU;
  const grow = E(t, 0.5, 1.5), bend = E(t, 2.5, 4.2);
  TITLE_DOTS.forEach((p, i) => dot(cx + p[0], cy + p[1], 10 * eob(prog(t, 0.15 + i * 0.045, 0.6 + i * 0.045)), rgba(CLS[p[2]], a)));
  if (grow <= 0) return;
  const k = Math.max(1e-4, bend) * TAU / L, y0 = cy + R * bend;       // a straight line that curls into a circle
  ctx.beginPath();
  for (let i = 0; i <= 160; i++) {
    const s = (i / 160 - 0.5) * L * grow, x = cx + Math.sin(k * s) / k, y = y0 - (1 - Math.cos(k * s)) / k;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  glowStroke(rgba(INK, a), 5);
}

/* ----------------------------------------------------- scene 4: the catch */
function drawCatch(t) {
  const a = win(t, 72.7, 79.3, 0.5, 0.4);
  if (a <= 0) return;
  const cols = 64, rows = 9, pitch = 22, size = 16, x0 = (W - cols * pitch + (pitch - size)) / 2, y0 = 548;
  const p = prog(t, 75.0, 77.7), n = p >= 1 ? cols * rows : Math.min(cols * rows, Math.round(3 * Math.pow(10, 4 * p * p)));
  const shrink = E(t, 74.4, 75.2);             // the three starting coordinates shrink into the grid
  for (let k = n - 1; k >= 0; k--) {
    let x = x0 + (k % cols) * pitch, y = y0 + Math.floor(k / cols) * pitch, s = size, col = rgba(INK, 0.5 * a);
    if (k < 3) {
      const big = 76; s = lerp(big, size, shrink);
      x = lerp(960 - 1.5 * big - 150 + k * (big + 150), x, shrink); y = lerp(596, y, shrink); col = rgba(ACC, a);
    } else if (p >= 1) col = rgba(INK, a * (0.42 + 0.2 * Math.sin(t * 5 - (k % cols + Math.floor(k / cols)) * 0.3)));
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, y, s, s, s * 0.22); ctx.fill();
  }
  const over = prog(t, 76.9, 77.7);            // rows spilling past the grid: it does not stop
  for (let r = 0; r < 3 && over > 0; r++) for (let k = 0; k < cols; k++) {
    ctx.fillStyle = rgba(INK, a * over * 0.3 * (1 - r / 3)); ctx.beginPath();
    ctx.roundRect(x0 + k * pitch, y0 + (rows + r) * pitch, size, size, 3.5); ctx.fill();
  }
}
const counterText = t => {
  const p = prog(t, 75.0, 77.7);
  return p >= 1 ? '∞' : Math.round(3 * Math.pow(10, 4 * p * p)).toLocaleString('en-US');
};

/* ----------------------------------------------------- scene 5: the trick */
const kernel = (a, b) => a[0] * b[0] + a[1] * b[1] + (a[0] * a[0] + a[1] * a[1]) * (b[0] * b[0] + b[1] * b[1]);
const PICK = D.pick, M = PICK.length;
const GRAM = PICK.map(i => PICK.map(j => kernel(D.L1[i], D.L1[j])));
const GMAX = Math.max(...GRAM.flat());
const CELLS = (() => {                         // a few pairs shown slowly, then the rest of the table
  const first = [[0, 7], [2, 5], [6, 9], [1, 3], [4, 8]], seen = new Set(first.map(([i, j]) => i * M + j)), all = first.slice();
  for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) if (!seen.has(i * M + j)) all.push([i, j]);
  return all.map(([i, j], k) => ({ i, j, t0: k < 5 ? 80.4 + 0.55 * k : 83.15 + (k - 5) * (2.9 / 95) }));
})();
function drawPairs(t) {
  const a = win(t, 79.4, 87.2, 0.5, 0.4);
  if (a <= 0) return;
  const c = CAM_MINI, pts = D.L1.map((p, i) => ({ i, x: p[0], y: p[1], z: 0 }));
  let cur = null;
  for (const cell of CELLS) if (cell.t0 <= t) cur = cell;
  ctx.save(); ctx.globalAlpha = a;
  drawGround(c);
  drawPoints(c, pts, i => (PICK.includes(i) ? 1 : 0.22), i => (PICK.includes(i) ? 1.15 : 0.9));
  if (cur) {
    const p = proj(c, ...D.L1[PICK[cur.i]], 0), q = proj(c, ...D.L1[PICK[cur.j]], 0);
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); glowStroke(rgba(INK, 1), 3.5, 14);
    for (const e of [p, q]) { ctx.beginPath(); ctx.arc(e[0], e[1], 19, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = rgba(ACC, 1); ctx.stroke(); }
  }
  const x0 = 1090, y0 = 232, pitch = 52, size = 46;
  PICK.forEach((idx, k) => {
    const col = rgba(CLS[D.cls[idx]], 1), on = cur && (cur.i === k || cur.j === k);
    dot(x0 + k * pitch + size / 2, y0 - 28, cur && cur.j === k ? 10 : 7.5, col);
    dot(x0 - 28, y0 + k * pitch + size / 2, cur && cur.i === k ? 10 : 7.5, col);
    void on;
  });
  ctx.font = '500 14px "JetBrains Mono"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const cell of CELLS) {
    const s = eob(prog(t, cell.t0, cell.t0 + 0.28));
    const x = x0 + cell.j * pitch + size / 2, y = y0 + cell.i * pitch + size / 2, v = GRAM[cell.i][cell.j];
    ctx.beginPath(); ctx.roundRect(x - size / 2, y - size / 2, size, size, 8); ctx.fillStyle = rgba(INK, 0.045); ctx.fill();
    if (s <= 0) continue;
    const heat = 0.14 + 0.86 * Math.sqrt(Math.max(0, v) / GMAX), h = size * s / 2;
    ctx.beginPath(); ctx.roundRect(x - h, y - h, 2 * h, 2 * h, 8); ctx.fillStyle = rgba(ACC, heat); ctx.fill();
    if (cell === cur) { ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 1); ctx.stroke(); }
    ctx.fillStyle = heat > 0.5 ? 'rgba(10,15,30,.9)' : rgba(INK, 0.9); ctx.fillText(v.toFixed(1), x, y + 1);
  }
  ctx.restore();
}

/* ---------------------------------------------------- scene 6: the payoff */
const RBF = (() => {
  const g = D.rbf.g, f = D.rbf.f, X = i => -LIM + i * 2 * LIM / (g - 1), segs = [];
  for (let r = 0; r < g - 1; r++) for (let col = 0; col < g - 1; col++) {       // marching squares, zero level
    const v = [f[r * g + col], f[r * g + col + 1], f[(r + 1) * g + col + 1], f[(r + 1) * g + col]];
    const corner = [[X(col), X(r)], [X(col + 1), X(r)], [X(col + 1), X(r + 1)], [X(col), X(r + 1)]], hits = [];
    for (let e = 0; e < 4; e++) {
      const a = v[e], b = v[(e + 1) % 4];
      if ((a > 0) !== (b > 0)) { const k = a / (a - b); hits.push([lerp(corner[e][0], corner[(e + 1) % 4][0], k), lerp(corner[e][1], corner[(e + 1) % 4][1], k)]); }
    }
    for (let h = 0; h + 1 < hits.length; h += 2) segs.push([hits[h], hits[h + 1]]);
  }
  const img = document.createElement('canvas'); img.width = img.height = g;
  const ictx = img.getContext('2d'), px = ictx.createImageData(g, g);
  for (let row = 0; row < g; row++) for (let col = 0; col < g; col++) {
    const v = f[(g - 1 - row) * g + col], c = v > 0 ? B : A, o = (row * g + col) * 4;
    px.data[o] = c[0]; px.data[o + 1] = c[1]; px.data[o + 2] = c[2]; px.data[o + 3] = 255 * (v > 0 ? 0.1 : 0.16);
  }
  ictx.putImageData(px, 0, 0);
  return { segs, img };
})();
function drawPayoff(t) {
  const a = prog(t, 106.3, 107.2);
  if (a <= 0) return;
  const c = CAM2D, left = c.cx - LIM * c.S, top = c.cy - LIM * c.S, size = 2 * LIM * c.S;
  const wipe = E(t, 109.0, 112.6);
  ctx.save(); ctx.globalAlpha = a;
  drawGround(c);
  if (wipe > 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(left, top, size * wipe, size); ctx.clip();
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(RBF.img, left, top, size, size);
    ctx.beginPath();
    for (const [p, q] of RBF.segs) { ctx.moveTo(c.cx + p[0] * c.S, c.cy - p[1] * c.S); ctx.lineTo(c.cx + q[0] * c.S, c.cy - q[1] * c.S); }
    glowStroke(rgba(INK, 1), 4.5);
    ctx.restore();
    if (wipe < 1) { ctx.beginPath(); ctx.moveTo(left + size * wipe, top); ctx.lineTo(left + size * wipe, top + size); ctx.lineWidth = 2; ctx.strokeStyle = rgba(ACC, 0.8); ctx.stroke(); }
  }
  const order = D.L2.map((p, i) => [p[0], i]).sort((u, v) => u[0] - v[0]).map(e => e[1]);
  const rank = []; order.forEach((i, r) => { rank[i] = r; });
  drawPoints(c, D.L2.map((p, i) => ({ i, x: p[0], y: p[1], z: 0 })), null, i => eob(prog(t, 106.5 + rank[i] * 0.012, 107.0 + rank[i] * 0.012)));
  ctx.restore();
}

/* -------------------------------------------------------------- DOM layer */
function mk(cls, html, css = '') {
  const el = document.createElement('div');
  el.className = 't ' + cls; el.innerHTML = html; el.style.cssText = css; stage.appendChild(el); return el;
}
function show(el, a, dy = 0, scale = 1) {
  el.style.opacity = clamp(a).toFixed(3);
  el.style.transform = `translate(0px, ${dy.toFixed(2)}px) scale(${scale.toFixed(4)})`;
}
const rise = (el, t, a, b, fi = 0.45, fo = 0.35) => show(el, win(t, a, b, fi, fo), (1 - eo(prog(t, a, a + 0.6))) * 16);

const CAPTIONS = [
  [6.4, 12.4, 'A <b>support vector machine</b> sorts data into two classes by drawing a line between them.'],
  [12.7, 18.7, 'Many lines would work. It picks the one with the <b>widest gap</b> on either side.'],
  [19.0, 25.7, 'The points touching the gap are the <b>support vectors</b>. They alone decide where the line goes.'],
  [26.4, 31.4, 'Real data is rarely this tidy. Here, one class surrounds the other.'],
  [31.8, 37.7, '<b>No straight line</b> can separate them.'],
  [38.2, 44.4, 'So give every point one more coordinate: a <b>height</b>.'],
  [45.0, 53.2, 'Points near the centre stay low. Points far from it rise high.'],
  [54.0, 61.7, 'Up here, a <b>flat plane</b> slides cleanly between the two classes.'],
  [62.4, 71.7, 'Seen from above, that flat cut is a circle. Straight up there, <b>curved down here</b>.'],
  [72.5, 79.0, 'The catch: useful lifts can need thousands of dimensions. Some need <b>infinitely many</b>.'],
  [79.5, 87.0, 'The trick: an SVM never uses the lifted points directly. It only needs <b>one number per pair</b> of points.'],
  [87.5, 95.2, 'The long way to get it: lift both points, then multiply matching coordinates and add.'],
  [95.6, 101.4, 'A <b>kernel</b> gets it in one step, straight from the original points.'],
  [101.8, 105.8, 'Same number. The lift never has to happen.'],
  [106.6, 113.0, 'The popular <b>RBF kernel</b> stands in for a lift into infinitely many dimensions.'],
  [113.4, 119.4, 'Straight lines, in a space you never have to visit.'],
].map(([a, b, html]) => ({ a, b, html, el: mk('caption', html) }));

const CHAPTERS = [[6, 26, '01', 'The widest gap'], [26, 38, '02', 'The problem'], [38, 72, '03', 'The lift'],
  [72, 79.2, '04', 'The catch'], [79.2, 106, '05', 'The trick'], [106, 119.4, '06', 'The payoff'],
].map(([a, b, n, name]) => ({ a, b, n, name, el: mk('chapter', `<span>${n}</span>${name}`) }));

const dom = {
  brand: mk('brand', 'SVM · THE KERNEL TRICK'),
  title: mk('title', 'The Kernel Trick'),
  subtitle: mk('subtitle', 'How a support vector machine separates what a straight line can’t'),
  gap: mk('note legend', '<i class="arrow">↔</i>widest gap', 'left:1376px; top:392px'),
  sv: mk('note legend', '<i class="ring"></i>support vectors', 'left:1376px; top:448px'),
  errs: mk('', '<div class="eyebrow">MISCLASSIFIED</div><div class="mono" id="errs" style="font-size:96px;font-weight:700;line-height:1.15">0</div><div class="sub">of 90 points</div>', 'left:1384px; top:300px'),
  heightChip: mk('pill', 'height = x² + y²', 'left:1404px; top:150px'),
  heightLabel: mk('note', 'height', 'color:var(--dim)'),
  dimsLabel: mk('eyebrow center', 'DIMENSIONS IN THE LIFTED SPACE', 'top:178px'),
  counter: mk('counter', '3'),
  coordLabels: ['x', 'y', 'height'].map((s, k) => mk('mono center', s, `width:226px; left:${960 - 339 + k * 226}px; top:690px; font-size:26px; color:var(--dim)`)),
  pairsTitle: mk('big', 'One number per pair', 'left:1090px; top:122px'),
  pairsSub: mk('sub', 'how alike two points are, measured in the lifted space', 'left:1090px; top:772px'),
  chips: mk('center', '<span class="pill" style="display:inline-block;margin:0 16px">a = (1, 2)</span><span class="pill" style="display:inline-block;margin:0 16px">b = (3, 1)</span>', 'top:112px'),
  cardL: mk('card', '', 'left:150px; top:236px'),
  cardR: mk('card', '', 'left:990px; top:236px'),
  lHead: mk('eyebrow', 'THE LONG WAY', 'left:198px; top:280px'),
  lSub: mk('sub', 'lift both points, then multiply and add', 'left:198px; top:316px'),
  l1: mk('row', 'lift(a) = (1, 2, <em>5</em>)<small>1² + 2²</small>', 'left:198px; top:392px'),
  l2: mk('row', 'lift(b) = (3, 1, <em>10</em>)<small>3² + 1²</small>', 'left:198px; top:464px'),
  l3: mk('row', '1·3 + 2·1 + 5·10<small>dot product</small>', 'left:198px; top:554px'),
  l4: mk('result', '<span>= </span>55', 'left:198px; top:630px'),
  rHead: mk('eyebrow', 'THE KERNEL', 'left:1038px; top:280px'),
  rSub: mk('sub', 'one formula on the original points', 'left:1038px; top:316px'),
  r1: mk('row', 'K(a, b) = a·b + |a|²|b|²', 'left:1038px; top:392px'),
  r2: mk('row', '= <em>5</em> + <em>5</em>·<em>10</em>', 'left:1038px; top:464px'),
  r4: mk('result', '<span>= </span>55', 'left:1038px; top:630px'),
  equals: mk('equals', '=', 'left:918px; top:652px'),
  rbfHead: mk('eyebrow', 'RBF KERNEL', 'left:1384px; top:238px'),
  rbfFormula: mk('formula', 'K(a, b) = e<sup>−γ‖a−b‖²</sup>', 'left:1384px; top:280px'),
  rbfSub: mk('sub', 'lifted space: ∞ dimensions', 'left:1384px; top:364px'),
};
const errsNumber = document.getElementById('errs');
const fadeEl = document.getElementById('fade');
fadeEl.style.zIndex = 10;

function updateDom(t, ui) {
  for (const cap of CAPTIONS) rise(cap.el, t, cap.a, cap.b);
  for (const ch of CHAPTERS) show(ch.el, win(t, ch.a + 0.3, ch.b, 0.5, 0.3));
  show(dom.brand, 0.9 * win(t, 6.3, 119.4, 0.6, 0.3));

  show(dom.title, win(t, 1.3, 5.3, 0.7, 0.5), (1 - eo(prog(t, 1.3, 2.2))) * 26);
  show(dom.subtitle, win(t, 1.9, 5.2, 0.7, 0.5), (1 - eo(prog(t, 1.9, 2.8))) * 20);

  show(dom.gap, prog(t, 18.8, 19.3) * (1 - prog(t, 25.6, 26.2)));
  show(dom.sv, prog(t, 19.3, 19.8) * (1 - prog(t, 25.6, 26.2)));

  if (ui.errs) errsNumber.textContent = String(ui.errs[0]);
  show(dom.errs, ui.errs ? ui.errs[1] : 0);

  rise(dom.heightChip, t, 39.6, 62.4);
  if (ui.height) { dom.heightLabel.style.left = (ui.height[0] - 42).toFixed(1) + 'px'; dom.heightLabel.style.top = (ui.height[1] - 46).toFixed(1) + 'px'; }
  show(dom.heightLabel, ui.height ? ui.height[2] : 0);

  rise(dom.dimsLabel, t, 72.8, 79.2);
  dom.counter.textContent = counterText(t);
  const pop = t >= 77.7 ? 1 + 0.18 * (1 - eo(prog(t, 77.7, 78.3))) : 1;
  show(dom.counter, win(t, 72.9, 79.2, 0.5, 0.4), 0, pop);
  dom.counter.style.color = t >= 77.7 ? 'var(--accent)' : 'var(--ink)';
  dom.coordLabels.forEach(el => show(el, win(t, 73.0, 74.6, 0.4, 0.3)));

  rise(dom.pairsTitle, t, 79.6, 87.1);
  rise(dom.pairsSub, t, 80.2, 87.1);

  const out = 105.9, C = (el, a) => rise(el, t, a, out, 0.4, 0.4);
  C(dom.chips, 87.4);
  C(dom.cardL, 87.7); C(dom.lHead, 87.9); C(dom.lSub, 88.0);
  C(dom.l1, 88.6); C(dom.l2, 89.8); C(dom.l3, 91.3);
  C(dom.cardR, 95.3); C(dom.rHead, 95.5); C(dom.rSub, 95.6);
  C(dom.r1, 96.2); C(dom.r2, 98.0);
  const pulse = 1 + 0.14 * Math.sin(Math.PI * prog(t, 101.7, 102.5));
  show(dom.l4, win(t, 93.0, out, 0.4, 0.4), (1 - eo(prog(t, 93.0, 93.6))) * 16, pulse);
  show(dom.r4, win(t, 99.6, out, 0.4, 0.4), (1 - eo(prog(t, 99.6, 100.2))) * 16, pulse);
  show(dom.equals, win(t, 101.6, out, 0.4, 0.4));

  rise(dom.rbfHead, t, 107.2, 119.4); rise(dom.rbfFormula, t, 107.4, 119.4); rise(dom.rbfSub, t, 108.0, 119.4);
  fadeEl.style.opacity = prog(t, 119.3, 119.9).toFixed(3);
}

/* ------------------------------------------------------------- one frame */
const backdrop = (() => {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), grad = g.createRadialGradient(960, 430, 0, 960, 430, 1150);
  grad.addColorStop(0, '#141C36'); grad.addColorStop(0.55, '#0C1224'); grad.addColorStop(1, '#070A14');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  return cv;
})();

function renderAt(time) {
  const t = clamp(time, 0, DURATION), ui = {};
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.drawImage(backdrop, 0, 0);
  if (t < 5.6) drawTitle(t);
  if (t >= 5.5 && t < 72.9) drawMainPlot(t, ui);
  if (t >= 72.6 && t < 79.4) drawCatch(t);
  if (t >= 79.3 && t < 87.3) drawPairs(t);
  if (t >= 106.2) drawPayoff(t);
  ctx.fillStyle = rgba(INK, 0.06); ctx.fillRect(0, H - 5, W, 5);
  ctx.fillStyle = rgba(ACC, 0.75); ctx.fillRect(0, H - 5, W * t / DURATION, 5);
  updateDom(t, ui);
}

/* What ../publish.js stores alongside the file: the details of the video, and what is on screen when. */
const plain = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
window.META = { title: 'The Kernel Trick', topic: 'Support vector machines' };
window.TIMELINE = [
  { kind: 'title', start: 1.3, end: 5.3, text: 'The Kernel Trick. How a support vector machine separates what a straight line can’t' },
  ...CHAPTERS.map(c => ({ kind: 'chapter', start: c.a, end: c.b, text: c.name, data: { number: Number(c.n) } })),
  ...CAPTIONS.map(c => ({ kind: 'caption', start: c.a, end: c.b, text: plain(c.html) })),
];
window.DURATION = DURATION;
window.SIZE = [W, H];
window.renderAt = renderAt;
const query = new URLSearchParams(location.search);
if (query.has('render')) renderAt(0);
else {
  const fit = () => { stage.style.transform = `scale(${Math.min(innerWidth / W, innerHeight / H)})`; };
  addEventListener('resize', fit); fit();
  if (query.has('t')) renderAt(Number(query.get('t')));
  else { const start = performance.now(); const loop = now => { renderAt(((now - start) / 1000) % DURATION); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }
}
})();
