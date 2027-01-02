/* Thread ra process k ho?: a vertical video in the character-duel format, split into two equal halves,
   each the full width. The top half is a diagram explaining threads and processes with a momo kitchen:
   only as many threads run at once as there are cores, threads share one kitchen and can lose each
   other's work, a process is a kitchen of its own, and a lock lets one thread in at a time.
   The bottom half is footage of the four characters from the Twake Production cartoon arguing about
   it: whoever is speaking fills it. A band centred on the join between the halves is left blank.
   What the characters say is never drawn: the lines below are stored as subtitles, with their timing
   and speaker, and the voiceover step adds captions and voices later. Every frame is a pure function
   of the time t (seconds); see ../lib/kit.js and ../render.js. */
(() => {
'use strict';

const { W, H, TH, ctx, TAU, clamp, lerp, prog, eio, eo, eob, E, win, rad, rgba, glowStroke, glowFill, mk } = window.Kit;
const POS = TH.pos, NEG = TH.neg, ACC = TH.accent, INK = TH.ink, LIT = TH.lit, GRID = TH.grid, PANEL = TH.panel;
const BAND = { top: 868, bottom: 1052 };       // the blank caption band, centred on the join between the halves (y = 960)
const FOOT = { y: BAND.bottom, h: H - BAND.bottom };      // where the footage shows: from under the band to the bottom
const SP = window.SPRITES;
const tenth = x => Math.round(x * 10) / 10;
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/* ----------------------------------------------------------------- script
   The beats of the talk: [who, words, the same in English, how many shots of footage the turn runs over].
   Beats said one after another by the same person are one turn: one stored line, under one or two
   shots of him, so the talk does not keep cutting between the characters. The diagrams are timed to
   the beats. The voiced copy adds a good many words to every line, so a beat that starts a turn gets
   the time of itself plus twelve words at 3.5 words a second (how fast the angry voices go), plus half a second, and at least 3.6 s;
   a beat that carries a turn on gets six extra words instead of twelve. Each starts when the one
   before ends. Muji wants a thousand threads, Bahun sees nothing wrong with sharing
   and then wants a thousand processes, Sere shows how a sale gets lost, and Sarki explains the rest,
   loses it once and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, mero program dhilo xa. Thread thapepaxi xito hunxa, hoina? Malai ta thaha xa.', 'Hey Sere, my program is slow. It gets faster if I add threads, right? I know, of course.', 1],
  ['sere', 'Hunxa ni, Muji! Kati ota thapxas ta? Tero laptop ma core kati xa, thaha xa?', 'Sure it does, Muji! So how many will you add? Do you know how many cores your laptop has?', 1],
  ['muji', '1000 ota thapxu! Jati dherai cook, uti xito momo!', 'I will add 1000! The more cooks, the faster the momo!', 1],
  ['sarki', 'Hoina! 4 core ma ek choti ma 4 ota thread matra chalxa. Baki 996 line ma basxan, palo ferda jhan time jaanxa.', 'No! On 4 cores only 4 threads run at a time. The other 996 wait in line, and swapping turns wastes even more time.', 2],
  ['sarki', 'Thread bhaneko eutai kitchen ka cook ho. Fridge, galla, memory, sabai share.', 'Threads are cooks in the same kitchen. The fridge, the cash box, the memory, all of it is shared.', 0],
  ['bahun', 'Share ta jhan ramro! Sabai le eutai galla ma hisab lekhxan, k bigrinxa?', 'Sharing is even better! Everyone writes the sales in the same cash box, what can go wrong?', 1],
  ['muji', 'Tei ta! Sere, dui thread le eutai counter badhaepaxi k hunxa ra?', 'Exactly! Sere, so what if two threads add to the same counter?', 1],
  ['sere', 'Dubai le 100 dekhxan, dubai le 101 lekhxan. Dui plate bikyo, hisab ma euta matra! Ek plate ko paisa kata gayo, Muji?', 'Both see 100, and both write 101. Two plates sold, only one in the books! Where did the money for one plate go, Muji?', 1],
  ['bahun', 'Tyaso bhaye 1000 ota process banau! Process le kehi share gardaina!', 'Then make 1000 processes! Processes do not share anything!', 1],
  ['sarki', 'Process bhaneko chuttai kitchen ho! Euta jale arko bachxa, tara harek lai aafnai memory chahinxa! Thread nai rakh, galla ma lock laga! Ek palta ma euta!', 'A process is a separate kitchen! If one burns, the other survives, but each needs memory of its own! Keep the threads and put a lock on the cash box! One at a time!', 2],
  ['muji', 'Ma ta test lidai thiye. 1000 ota thapne idea Bahun ko ho.', 'I was only testing you. Adding 1000 was Bahun\'s idea.', 1],
  ['bahun', 'Mero? Tero dimag ma euta matra thread xa, tyo pani sutirako xa!', 'Mine? There is only one thread in your head, and it is asleep!', 1],
  ['sarki', 'Interview tip: thread le memory share garxa, process le gardaina. Shared data ma lock, CPU ko kaam ma core jati nai thread. Muji lai lock garera sacho faldeu!', 'Interview tip: threads share memory, processes do not. Put a lock on shared data, and for CPU work use about as many threads as cores. As for Muji, lock him up and throw away the key!', 1],
];
let clock = OPEN;
const goesOn = i => i > 0 && SCRIPT[i - 1][0] === SCRIPT[i][0] && !SCRIPT[i - 1][4]?.fixed && !SCRIPT[i][4]?.fixed;    // the same person carries on
const LINES = SCRIPT.map(([who, text, english, shots, extra = {}], i) => {
  const t = clock;
  clock = tenth(t + (extra.seconds || pace(text, goesOn(i))) + (i === SCRIPT.length - 1 ? 0.6 : 0));      // the last line runs into the fade-out
  return { who, text, english, shots, t, end: clock, ...extra };
});
const TURNS = [];                              // beats in a row by the same person: one stored line, one stretch of footage
LINES.forEach((l, i) => {
  if (goesOn(i)) Object.assign(TURNS[TURNS.length - 1], { end: l.end, text: TURNS[TURNS.length - 1].text + ' ' + l.text,
    english: TURNS[TURNS.length - 1].english + ' ' + l.english });
  else TURNS.push({ ...l });
});
const DURATION = clock;
const at = n => LINES[n - 1].t;                // when line n starts, counting from 1
const T0 = at(2) + 1.0;                        // the opening runs until here; then the explainer starts

/* ----------------------------------------- bottom half: the character footage
   The shots, in the order sprites.js lists them. The first runs under the music-only start and the
   catchphrase; after that every turn has its own one or two, sharing its time in proportion to their
   length. A shot shorter than its time plays forwards and then backwards. One picture per frame of
   footage, loaded when it is needed. */
const SHOT_STARTS = [0];
TURNS.forEach(l => {
  const mine = SP.shots.slice(SHOT_STARTS.length, SHOT_STARTS.length + l.shots);
  const frames = mine.reduce((sum, s) => sum + s.frames, 0);
  let used = 0;
  mine.forEach(s => { SHOT_STARTS.push(l.t + (l.end - l.t) * used / frames); used += s.frames; });
});
if (SHOT_STARTS.length !== SP.shots.length) throw new Error(`the script uses ${SHOT_STARTS.length} shots, build_sprites.py made ${SP.shots.length}`);
const shotAt = t => { let k = 0; SHOT_STARTS.forEach((s, i) => { if (t >= s) k = i; }); return k; };
const loaded = new Map();
function footage(k, f) {
  const key = k * 1000 + f;
  if (!loaded.has(key)) {
    const img = new Image();
    img.src = `${SP.shots[k].dir}/${String(f + 1).padStart(3, '0')}.jpg`;
    loaded.set(key, img.decode().then(() => img));
    if (loaded.size > 24) loaded.delete(loaded.keys().next().value);
  }
  return loaded.get(key);
}
function footageFrame(t, k) {
  const n = SP.shots[k].frames, loop = Math.max(1, 2 * n - 2), i = Math.floor((t - SHOT_STARTS[k]) * SP.fps + 1e-6) % loop;
  return i < n ? i : loop - i;
}
function drawFootage(t, k, img) {
  const push = 1 + 0.045 * (1 - eo(prog(t, SHOT_STARTS[k], SHOT_STARTS[k] + 0.35))) * (k ? 1 : 0);     // a small push-in on every cut
  ctx.save(); ctx.beginPath(); ctx.rect(0, FOOT.y, W, FOOT.h); ctx.clip();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.translate(W / 2, FOOT.y + FOOT.h / 2); ctx.scale(push, push);
  ctx.drawImage(img, -W / 2, -FOOT.h / 2, W, FOOT.h);
  ctx.restore();
  const shade = ctx.createRadialGradient(W / 2, FOOT.y + 380, 420, W / 2, FOOT.y + 380, 900);   // darker toward the corners
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = shade; ctx.fillRect(0, FOOT.y, W, FOOT.h);
}
function drawBand() {                          // the blank band on the join: captions are added to it later, never here
  ctx.fillStyle = rgba(PANEL, 1); ctx.fillRect(0, BAND.top, W, BAND.bottom - BAND.top);
  for (const y of [BAND.top, BAND.bottom]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); glowStroke(rgba(GRID, 0.7), 2.5, 14); }
}

/* --------------------------------------------------- top half: the explainer
   The scenes, each tied to the lines it is said over, so a change to the script moves the
   diagrams with it. Everything written in a diagram is in LABELS, which is also what is stored. */
const SCENES = {
  slow: [T0, at(4)],                           // one slow program, and a laptop with some number of cores
  many: [at(4), at(5)],                        // Muji's thousand threads
  cores: [at(5), at(6)],                       // four run, the rest wait for their turn
  kitchen: [at(6), at(7)],                     // one process: the cooks share everything in it
  share: [at(7), at(8)],                       // everybody writes in one cash box
  race: [at(8), at(10)],                       // two threads read 100 and both write 101
  process: [at(10), at(11)],                   // a thousand separate kitchens, and the memory they eat
  lock: [at(11), at(12)],                      // one kitchen burns alone; then the lock on the cash box
  blame: [at(12), at(14)],                     // Muji's "only testing", and the thread in his head
  tip: [at(14), DURATION],                     // the interview tip
};
const LABELS = {
  prog: { a: T0 + 0.4, b: at(4), text: 'Muji ko program', english: 'Muji\'s program' },
  addT: { a: T0 + 2.4, b: at(3) + 2.6, text: '+ thread = xito?', english: 'More threads, faster?' },
  coreQ: { a: at(3) + 3.2, b: at(4), text: 'core kati xa?', english: 'How many cores?' },
  thousand: { a: at(4) + 0.6, b: at(5), text: '1000 thread', english: '1000 threads' },
  faster: { a: at(4) + 2.6, b: at(5), text: 'jhan xito?', english: 'Faster still?' },
  four: { a: at(5) + 0.8, b: at(5) + 4.6, text: 'ek choti ma 4 ota', english: 'Four at a time' },
  queue: { a: at(5) + 3.4, b: at(6), text: '996 line ma', english: '996 waiting in line' },
  swap: { a: at(5) + 5.6, b: at(6), text: 'palo ferda time jaanxa', english: 'Swapping turns takes time' },
  oneP: { a: at(6) + 0.3, b: at(7), text: '1 process = euta kitchen', english: 'One process is one kitchen' },
  fridge: { a: at(6) + 2.0, b: at(7), text: 'memory', english: 'Memory' },
  shared: { a: at(6) + 3.4, b: at(7), text: 'sabai share', english: 'Everything is shared' },
  galla: { a: at(7) + 0.4, b: at(8), text: 'galla', english: 'The cash box' },
  whatBad: { a: at(7) + 2.6, b: at(8), text: 'k bigrinxa?', english: 'What can go wrong?' },
  count: { a: at(8) + 0.3, b: at(10), text: 'galla: 100', english: 'Cash box: 100' },
  t1: { a: at(8) + 0.8, b: at(10), text: 'thread 1', english: 'Thread 1' },
  t2: { a: at(8) + 0.8, b: at(10), text: 'thread 2', english: 'Thread 2' },
  both: { a: at(9) + 0.3, b: at(9) + 4.6, text: 'dubai le 100 dekhyo', english: 'Both saw 100' },
  lost: { a: at(9) + 5.0, b: at(10), text: '102 hunu parne: race condition', english: 'It should be 102: a race condition' },
  procs: { a: at(10) + 0.3, b: at(11), text: '1000 process?', english: '1000 processes?' },
  ram: { a: at(10) + 2.2, b: at(11), text: 'RAM', english: 'Memory' },
  full: { a: at(10) + 4.2, b: at(11), text: 'memory sakiyo!', english: 'Out of memory!' },
  apart: { a: at(11) + 0.5, b: at(11) + 5.4, text: 'process = chuttai kitchen', english: 'A process is a separate kitchen' },
  lockL: { a: at(11) + 5.5, b: at(12), text: 'lock: ek palta ma euta', english: 'Lock: one at a time' },
  testing: { a: at(12) + 0.4, b: at(13), text: '"test lidai thiye"', english: '"I was only testing you"' },
  who: { a: at(12) + 2.4, b: at(13), text: '"1000 ota thapxu!" - Muji', english: '"I will add 1000!" - Muji' },
  head: { a: at(13) + 0.4, b: at(14), text: 'Muji ko dimag', english: 'Muji\'s brain' },
  asleep: { a: at(13) + 2.2, b: at(14), text: '1 thread: zzz', english: 'One thread: asleep' },
  tipTitle: { a: at(14) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  tShare: { a: at(14) + 1.2, b: DURATION, text: 'thread: memory share', english: 'Threads share memory' },
  pOwn: { a: at(14) + 2.8, b: DURATION, text: 'process: aafnai memory', english: 'Processes have their own' },
  useLock: { a: at(14) + 4.6, b: DURATION, text: 'shared data = lock', english: 'Shared data needs a lock' },
  asMany: { a: at(14) + 6.2, b: DURATION, text: 'CPU kaam: thread = core', english: 'CPU work: as many threads as cores' },
  jail: { a: at(14) + 8.6, b: DURATION, text: 'Muji: locked', english: 'Muji: locked' },
};
const shown = (t, l, fi = 0.3, fo = 0.25) => (l.b >= DURATION ? prog(t, l.a, l.a + fi) : win(t, l.a, l.b, fi, fo));
const CAP_Y = 824;                             // the line under each diagram where its caption sits

function write(text, x, y, color, a = 1, size = 30, align = 'center', font = '600 %px "JetBrains Mono"') {
  if (a <= 0) return;
  ctx.font = font.replace('%', size); ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = rgba(color, a); ctx.fillText(text, x, y);
}
const HEAVY = '700 %px "Inter Display", "Inter"';
const MONO = '600 %px "JetBrains Mono"';
function cross(x, y, r, color, a, width = 8) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r);
  glowStroke(rgba(color, a), width, 18);
}
function tick(x, y, r, color, a, width = 7) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x - r * 0.3, y + r * 0.7); ctx.lineTo(x + r, y - r * 0.7);
  glowStroke(rgba(color, a), width, 16);
}
function chip(text, x, y, color, a = 1, size = 40, ink = INK) {      // a word in a rounded box; returns the box's width
  ctx.font = HEAVY.replace('%', size);
  const w = ctx.measureText(text).width + size * 1.3, h = size * 1.8;
  if (a <= 0) return w;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2.8);
  ctx.fillStyle = rgba(PANEL, 0.9 * Math.min(1, a)); ctx.fill(); glowStroke(rgba(color, Math.min(1, a)), 3, 12);
  write(text, x, y + 2, ink, Math.min(1, a), size, 'center', HEAVY);
  return w;
}
function arrow(x0, y0, x1, y1, color, a, k = 1, width = 4) {         // drawn from its start up to the share k of its length
  if (a <= 0 || k <= 0) return;
  const x = lerp(x0, x1, k), y = lerp(y0, y1, k), ang = Math.atan2(y1 - y0, x1 - x0), s = 14;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y);
  ctx.moveTo(x - s * Math.cos(ang - 0.5), y - s * Math.sin(ang - 0.5)); ctx.lineTo(x, y); ctx.lineTo(x - s * Math.cos(ang + 0.5), y - s * Math.sin(ang + 0.5));
  glowStroke(rgba(color, a), width, 10);
}
function node(text, x, y, color, a, size = 26, w = 0) {              // a server or a program: a box with its name
  if (a <= 0) return;
  ctx.font = HEAVY.replace('%', size);
  const bw = Math.max(w, ctx.measureText(text).width + 36), bh = size * 2.2;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a);
  ctx.beginPath(); ctx.roundRect(x - bw / 2, y - bh / 2, bw, bh, 14); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(color, 0.95), 3, 12);
  write(text, x, y + 1, INK, 1, size, 'center', HEAVY);
  ctx.restore();
}
const pop = (t, a0, d = 0.4) => eob(prog(t, a0, a0 + d));
/* A message travelling along an arrow: a small glowing dot with its text riding above it. */
function packet(x0, y0, x1, y1, k, text, color, a = 1) {
  if (k <= 0 || k >= 1 || a <= 0) return;
  const x = lerp(x0, x1, eio(k)), y = lerp(y0, y1, eio(k));
  ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); glowFill(rgba(color, a), 14);
  if (text) write(text, x, y - 28, color, a, 22);
}

function panel(x, y, w, h, color, a, glow = 12) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 24); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill(); glowStroke(rgba(color, 0.85 * a), 4, glow);
}
/* a thread: a cook, drawn as a head under a chef's hat and shoulders */
function cook(x, y, s, color, a) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(-34, 50); ctx.bezierCurveTo(-34, 14, 34, 14, 34, 50); ctx.closePath(); ctx.fillStyle = rgba(color, 0.9); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fillStyle = rgba(color, 1); ctx.fill();
  ctx.beginPath(); ctx.arc(-14, -32, 12, 0, TAU); ctx.arc(0, -38, 14, 0, TAU); ctx.arc(14, -32, 12, 0, TAU); ctx.rect(-17, -34, 34, 20); ctx.fillStyle = rgba(INK, 0.95); ctx.fill();
  ctx.restore();
}
/* the cash box: the number two threads fight over */
function till(x, y, text, color, a, s = 1) {
  if (a <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  panel(-130, -62, 260, 124, color, a); ctx.fillStyle = rgba(color, 0.25 * a); ctx.fillRect(-104, 36, 208, 8);
  write(text, 0, -8, INK, a, 66, 'center', HEAVY); ctx.restore();
}
function padlock(x, y, s, color, a, open = 0) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a); ctx.translate(x, y); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(-17, -4 - open * 12); ctx.lineTo(-17, -20 - open * 12); ctx.arc(0, -20 - open * 12, 17, Math.PI, 0); ctx.lineTo(17, open ? -20 : -4); glowStroke(rgba(color, 1), 7, 10);
  ctx.beginPath(); ctx.roundRect(-28, -6, 56, 44, 8); ctx.fillStyle = rgba(color, 1); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 14, 6, 0, TAU); ctx.fillStyle = rgba(PANEL, 1); ctx.fill(); ctx.restore();
}
const coreBox = (i, a, hot) => { const x = 210 + i * 220; ctx.beginPath(); ctx.roundRect(x - 84, 372, 168, 156, 20); ctx.fillStyle = rgba(hot ? POS : PANEL, (hot ? 0.16 : 0.9) * a); ctx.fill(); glowStroke(rgba(POS, 0.9 * a), 4, 12); return x; };

function drawSlow(t) {
  const a = shown(t, LABELS.prog), c = shown(t, LABELS.coreQ), q = shown(t, LABELS.addT);
  panel(190, 370, 700, 190, LIT, a);
  write(LABELS.prog.text, 540, 424, INK, a, 42, 'center', HEAVY);
  const p = 0.08 + 0.3 * prog(t, T0, at(4));   // it crawls
  ctx.beginPath(); ctx.roundRect(240, 478, 600, 34, 17); ctx.fillStyle = rgba(INK, 0.14 * a); ctx.fill();
  ctx.beginPath(); ctx.roundRect(240, 478, 600 * p, 34, 17); ctx.fillStyle = rgba(NEG, 0.9 * a); ctx.fill();
  write(LABELS.addT.text, 540, 680, ACC, q, 54, 'center', HEAVY);
  for (let i = 0; i < 4; i++) { const k = c * prog(t, LABELS.coreQ.a + i * 0.12, LABELS.coreQ.a + 0.3 + i * 0.12), x = 300 + i * 160;
    ctx.beginPath(); ctx.roundRect(x - 56, 620, 112, 112, 16); ctx.fillStyle = rgba(PANEL, 0.9 * k); ctx.fill(); if (k > 0) glowStroke(rgba(POS, 0.9 * k), 4, 12); write('?', x, 678, POS, k, 56, 'center', HEAVY); }
  write(LABELS.coreQ.text, 540, CAP_Y, POS, c, 40);
}

function drawMany(t) {
  const k = E(t, at(4) + 0.4, at(5) - 1.4), n = Math.floor(lerp(1, 1000, k * k)), cols = 50;
  for (let i = 0; i < n; i++) { const x = 99 + (i % cols) * 18, y = 480 + Math.floor(i / cols) * 15; ctx.fillStyle = rgba(i % 7 ? NEG : LIT, 0.85); ctx.beginPath(); ctx.arc(x + 2 * Math.sin(t * 9 + i), y, 5, 0, TAU); ctx.fill(); }
  write(LABELS.thousand.text, 540, 410, INK, shown(t, LABELS.thousand), 64, 'center', HEAVY);
  write(LABELS.faster.text, 540, CAP_Y, NEG, shown(t, LABELS.faster), 40);
}

function drawCores(t) {
  const u = Math.max(0, t - at(5) - 1.4), step = Math.floor(u / 1.1), f = eio(clamp((u % 1.1) / 0.35)), q = shown(t, LABELS.queue), s = shown(t, LABELS.swap);
  for (let i = 0; i < 4; i++) {                // each core runs one thread, then the next in line
    const x = coreBox(i, 1, true);
    write(`core ${i + 1}`, x, 562, POS, 1, 28, 'center', HEAVY);
    cook(x, 452, 0.95 * (step ? f : prog(t, at(5) + 0.5 + i * 0.1, at(5) + 0.9 + i * 0.1)), [ACC, LIT, NEG, [255, 181, 46]][(i + step) % 4], 1);
  }
  for (let i = 0; i < 26; i++) {               // the line, moving up as turns change
    const row = Math.floor(i / 13), x = 118 + (i % 13) * 68 - (step ? (1 - f) * -30 : 0);
    cook(x, 636 + row * 76, 0.5, LIT, prog(t, at(5) + 1 + i * 0.05, at(5) + 1.3 + i * 0.05) * (0.75 - 0.35 * row));
  }
  write(LABELS.four.text, 540, CAP_Y, POS, shown(t, LABELS.four) * (1 - q), 40);
  write(LABELS.queue.text, 540, CAP_Y, INK, q * (1 - s), 40); write(LABELS.swap.text, 540, CAP_Y, NEG, s, 40);
}

function drawKitchen(t) {
  const a = shown(t, LABELS.oneP), m = shown(t, LABELS.fridge), s = shown(t, LABELS.shared);
  panel(130, 370, 820, 400, POS, a);
  write(LABELS.oneP.text, 540, 418, POS, a, 38, 'center', HEAVY);
  for (let i = 0; i < 3; i++) {
    const x = 290 + i * 250, k = prog(t, at(6) + 0.8 + i * 0.2, at(6) + 1.1 + i * 0.2);
    cook(x, 520, 0.95, [ACC, LIT, NEG][i], k);
    const l = m * prog(t, LABELS.fridge.a + 0.5 + i * 0.15, LABELS.fridge.a + 0.9 + i * 0.15);
    arrow(x, 580, lerp(x, 540, 0.45), 648, INK, 0.7 * l, 1, 4);
  }
  ctx.beginPath(); ctx.roundRect(330, 658, 420, 86, 16); ctx.fillStyle = rgba(ACC, 0.16 * m); ctx.fill(); if (m > 0) glowStroke(rgba(ACC, 0.9 * m), 4, 12);
  write(LABELS.fridge.text, 540, 702, INK, m, 42, 'center', HEAVY);
  write(LABELS.shared.text, 540, CAP_Y, ACC, s, 40);
}

function drawShare(t) {
  const a = shown(t, LABELS.galla), per = 0.55, u = Math.max(0, t - at(7) - 1), n = Math.floor(u / per);
  write(LABELS.galla.text, 540, 376, ACC, a, 42, 'center', HEAVY);
  till(540, 492, String(n + 80), ACC, a, 1.1 + 0.05 * (1 - clamp((u % per) / 0.2)));
  for (let i = 0; i < 4; i++) cook(210 + i * 220, 690, 0.9, [ACC, LIT, NEG, POS][i], a);
  if (u > 0) { const i = (n * 3) % 4; packet(210 + i * 220, 636, 540, 560, (u % per) / per, '+1', ACC, a); }
  write(LABELS.whatBad.text, 540, CAP_Y, INK, shown(t, LABELS.whatBad), 40);
}

function drawRace(t) {
  const a = shown(t, LABELS.count), th = shown(t, LABELS.t1), r = at(9) + 0.4, w = at(9) + 3.2, lost = shown(t, LABELS.lost);
  const done = t > w + 0.8;
  till(540, 470, done ? '101' : '100', lost > 0 ? NEG : ACC, a, 1.15);
  [[210, LABELS.t1, POS, 1], [870, LABELS.t2, LIT, -1]].forEach(([x, l, c, d]) => {
    cook(x, 470, 1.05, c, th); write(l.text, x, 560, c, th, 32, 'center', HEAVY);
    if (t < r) return packet(x + d * 50, 470, 540 - d * 200, 470, ((t - at(8) - 1.4) % 1.1) / 0.9, '+1', c, th * (t > at(8) + 1.4 ? 1 : 0));
    packet(540 - d * 200, 470, x + d * 50, 470, prog(t, r, r + 0.9), '100', INK);              // both read before either writes
    write('100 + 1 = 101', x + d * 30, 640, INK, prog(t, r + 1.1, r + 1.4), 38, 'center', HEAVY);
    packet(x + d * 50, 470, 540 - d * 200, 470, prog(t, w, w + 0.8), '101', c);
  });
  write('+1  +1  = +1 ?', 540, 740, NEG, lost * pop(t, LABELS.lost.a), 60, 'center', HEAVY);
  write(LABELS.both.text, 540, CAP_Y + 4, INK, shown(t, LABELS.both), 40); write(LABELS.lost.text, 540, CAP_Y + 4, NEG, lost, 38);
}

function drawProcess(t) {
  const a = shown(t, LABELS.procs), m = shown(t, LABELS.ram), k = E(t, at(10) + 0.6, at(11) - 1.4), n = Math.floor(lerp(1, 40, k)), full = shown(t, LABELS.full);
  write(LABELS.procs.text, 540, 396, INK, a, 48, 'center', HEAVY);
  for (let i = 0; i < n; i++) {                // every box is a whole kitchen of its own
    const x = 105 + (i % 10) * 88, y = 446 + Math.floor(i / 10) * 60;
    ctx.beginPath(); ctx.roundRect(x, y, 78, 50, 9); ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(LIT, 0.8); ctx.stroke();
    cook(x + 24, y + 28, 0.32, POS, 1); ctx.fillStyle = rgba(ACC, 0.8); ctx.fillRect(x + 46, y + 14, 22, 24);
  }
  write(LABELS.ram.text, 130, 740, INK, m, 38, 'left', HEAVY);
  ctx.beginPath(); ctx.roundRect(240, 716, 700, 48, 14); ctx.fillStyle = rgba(INK, 0.12 * m); ctx.fill();
  ctx.beginPath(); ctx.roundRect(240, 716, 700 * Math.max(0.05, k), 48, 14); ctx.fillStyle = rgba(full > 0 ? NEG : ACC, 0.9 * m); ctx.fill();
  write(LABELS.full.text, 540, CAP_Y, NEG, full, 40);
}

function drawLock(t) {
  const a = shown(t, LABELS.apart), l = shown(t, LABELS.lockL), burn = E(t, at(11) + 1.9, at(11) + 2.5);
  if (a > 0) [0, 1].forEach(i => {             // two kitchens: one burns, the other carries on
    const x = 300 + i * 480, bad = i === 0;
    panel(x - 190, 390, 380, 350, bad && burn > 0.5 ? NEG : POS, a);
    write(`process ${i + 1}`, x, 436, INK, a, 36, 'center', HEAVY);
    cook(x - 80, 540, 0.95, bad ? LIT : ACC, a * (bad ? 1 - 0.6 * burn : 1));
    ctx.beginPath(); ctx.roundRect(x - 4, 496, 160, 100, 14); ctx.fillStyle = rgba(ACC, 0.16 * a); ctx.fill(); glowStroke(rgba(ACC, 0.8 * a * (bad ? 1 - 0.6 * burn : 1)), 4, 8);
    write('memory', x + 76, 548, INK, a * (bad ? 1 - 0.5 * burn : 1), 30, 'center', HEAVY);
    if (bad) cross(x, 668, 32, NEG, a * burn, 10); else tick(x, 668, 32, POS, a * burn, 10);
  });
  write(LABELS.apart.text, 540, CAP_Y, POS, a, 38);
  if (l <= 0) return;
  const s = LABELS.lockL.a + 0.5, step = 1.5;  // thread 1 goes in and out, and only then thread 2
  const in1 = E(t, s, s + 0.5) * (1 - E(t, s + step - 0.5, s + step)), in2 = E(t, s + step, s + step + 0.5) * (1 - E(t, s + 2 * step - 0.5, s + 2 * step));
  const val = 100 + (t > s + 0.9) + (t > s + step + 0.9), ok = prog(t, s + 2 * step, s + 2 * step + 0.3);
  till(540, 480, String(val), ACC, l, 1.15); padlock(540, 620, 1.3, ok > 0 ? POS : ACC, l, Math.max(in1, in2) > 0.3 || ok > 0 ? 0 : 1);
  cook(lerp(190, 330, in1), 480, 1.05, POS, l); cook(lerp(890, 750, in2), 480, 1.05, LIT, l);
  write('thread 1', 190, 590, POS, l, 32, 'center', HEAVY); write('thread 2', 890, 590, LIT, l, 32, 'center', HEAVY);
  tick(540, 738, 30, POS, ok * l, 10);
  write(LABELS.lockL.text, 540, CAP_Y, ACC, l, 40);
}

function drawBlame(t) {
  chip(LABELS.testing.text, 540, 460, ACC, shown(t, LABELS.testing), 42);
  write(LABELS.who.text, 540, 640, NEG, shown(t, LABELS.who), 38, 'center', HEAVY);
  const h = shown(t, LABELS.head), z = shown(t, LABELS.asleep);
  panel(250, 380, 580, 330, LIT, h); write(LABELS.head.text, 540, 434, INK, h, 42, 'center', HEAVY);
  ctx.save(); ctx.translate(540, 580); ctx.rotate(0.35 * E(t, LABELS.asleep.a - 0.4, LABELS.asleep.a + 0.2)); cook(0, 0, 1.3, NEG, h); ctx.restore();
  for (let i = 0; i < 3; i++) { const u = ((t * 0.5 + i / 3) % 1); write('z', 620 + i * 34 + u * 14, 560 - i * 26 - u * 26, LIT, z * (1 - u * 0.6), 34 + i * 10, 'center', HEAVY); }
  write(LABELS.asleep.text, 540, 776, NEG, z, 46, 'center', HEAVY);
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [[LABELS.tShare, POS], [LABELS.pOwn, LIT], [LABELS.useLock, ACC], [LABELS.asMany, POS]].forEach(([l, c], i) => chip(l.text, 540, 470 + i * 82, c, shown(t, l) * pop(t, l.a), 36));
  const j = shown(t, LABELS.jail);
  padlock(360, 804, 0.95, NEG, j); write(LABELS.jail.text, 570, 810, NEG, j * Math.min(1, pop(t, LABELS.jail.a)), 52, 'center', HEAVY);
}

const DRAW = { slow: drawSlow, many: drawMany, cores: drawCores, kitchen: drawKitchen, share: drawShare, race: drawRace, process: drawProcess, lock: drawLock, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Thread ra process</b> k ho?');
const camera = t => ({ el: rad(34), az: rad(lerp(-6, 6, t / DURATION)), S: 46, cx: 540, cy: 720, zt: 0, dist: 40 });
let newest = 0;

function render(t) {
  const k = shotAt(t), f = footageFrame(t, k), turn = ++newest;
  footage(k, footageFrame(t + 1 / SP.fps, k));               // have the next picture on its way
  return footage(k, f).then(img => {
    if (turn !== newest) return;               // a later frame was asked for while this one was loading
    window.Kit.begin(camera(t));
    window.Kit.dress();
    drawExplainer(t);                          // during the opening the top half holds only the title
    drawFootage(t, k, img);
    drawBand();
    window.Kit.end(t);
    const big = 1 - E(t, T0 - 1.0, T0 - 0.2);  // the title starts large in the middle of the top half, then moves up
    title.style.opacity = '1';
    title.style.transform = `translateY(${(big * 232).toFixed(2)}px) scale(${(1 + big * 0.3).toFixed(4)})`;
  });
}

window.Kit.start({
  duration: DURATION,
  ready: footage(0, 0),
  music: { file: '../../assets/music/bahun-ko-khasi-bgm.m4a', start: 0, volume: 0.36 },
  ending: '../../assets/ending/twake-production.mp4',
  meta: { title: 'Thread ra process k ho?', topic: 'Threads and processes', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Thread ra process k ho?', data: { english: 'What are threads and processes?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
