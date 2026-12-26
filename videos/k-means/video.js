/* K-means k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining k-means on the customers of a
   momo shop: drop k centres anywhere, send each point to the nearest, move each centre to the middle
   of its points, and repeat until nothing moves; k is chosen at the elbow, and the start matters.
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
   before ends. Muji is sure of himself and wrong twice, Bahun backs him and then wants a group for every
   customer, Sarki puts them right, loses it once and gets the blame, and Sere has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, momo pasal ka 60 jana grahak lai samuha ma kasari baadne? Malai ta thaha xa.', 'Hey Sere, how do I split my momo shop\'s 60 customers into groups? I know, of course.', 1],
  ['sere', 'K-means le baadxa. Tara paila tero idea sunau, Muji.', 'K-means does that. But let us hear your idea first, Muji.', 1],
  ['muji', 'Sajilo! Harek grahak lai aafai label lagaune: yo student, yo family, yo office.', 'Easy! Label every customer by hand: this one a student, this one a family, this one from the office.', 1],
  ['bahun', 'Ho ni! Label nai nadiye computer le kasari chinxa?', 'Exactly! If you give it no labels, how would the computer know them?', 1],
  ['sarki', 'Label chahidaina! Suru ma k ota center jaha pani rakhne. Harek point sabai bhanda najik ko center ma janxa.', 'It needs no labels! Start by putting k centres anywhere. Every point goes to its nearest centre.', 2],
  ['sarki', 'Ani center aafno samuha ko bich ma sarxa. Pheri baadne, pheri sarne, nahalline samma.', 'Then each centre moves to the middle of its group. Assign again, move again, until nothing moves.', 0],
  ['muji', 'Ek choti baadepaxi sakiyo ni! Sere, kina pheri pheri garne?', 'One round and it is done! Sere, why do it again and again?', 1],
  ['sere', 'Center sarepaxi najik ko center pani badlinxa. Tesaile kehi point le samuha ferxan.', 'When the centres move, the nearest centre changes too. So some points switch groups.', 1],
  ['bahun', 'Tyaso bhaye k 60 rakhne. Harek grahak aafnai center ma, ekdam milyo!', 'Then make k 60. Every customer sits on a centre of their own, a perfect fit!', 1],
  ['sarki', 'K milyo! 60 jana ko 60 samuha bhaye samuha nai kaha bhayo! k badhauda error ta ghatxa, tara elbow ma rokne!', 'Perfect, my foot! Sixty groups for sixty people is no grouping at all! A bigger k always lowers the error, so stop at the elbow!', 2],
  ['muji', 'Ma ta test lidai thiye. Label lagaune idea Sarki ko ho.', 'I was only testing you. The label idea was Sarki\'s.', 1],
  ['sarki', 'Mero? Paila dekhi label chahidaina bhanera karairaxu!', 'Mine? I have been shouting that it needs no labels from the start!', 1],
  ['sere', 'Interview tip: k-means unsupervised ho. Suru ko center le result badlinxa, tesaile dherai choti chalaune. Muji ta kunai samuha ma pardaina.', 'Interview tip: k-means is unsupervised. Where the centres start changes the result, so run it several times. As for Muji, he fits in no group at all.', 1],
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
   Eight scenes, each tied to the lines it is said over, so a change to the script moves the
   diagrams with it. Everything written in a diagram is in LABELS, which is also what is stored.
   The customers are made up, but the k-means is real: KM holds every round of it as computed below. */
const SCENES = {
  shop: [T0, at(4)],                           // sixty customers, not grouped yet
  labels: [at(4), at(6)],                      // Muji's idea: label each one by hand
  assign: [at(6), at(7)],                      // centres dropped anywhere, each point to the nearest
  repeat: [at(7), at(8)],                      // move, assign, move, until nothing moves
  again: [at(8), at(10)],                      // why one round is not enough: points switch groups
  sixty: [at(10), at(11)],                     // Bahun's k = 60
  elbow: [at(11), at(12)],                     // the error for each k, and where it bends
  blame: [at(12), at(14)],                     // Muji's "only testing", and what Sarki has said all along
  tip: [at(14), DURATION],                     // the interview tip: two starts, two results
};
/* sixty customers around three habits: across, how often they come; up, how much they spend */
const HABITS = [[300, 490], [560, 660], [800, 480]];
const POINTS = HABITS.flatMap(([x, y], g) => Array.from({ length: 20 }, (_, i) => {
  const n = g * 20 + i, r = Math.sqrt(-2 * Math.log(1 - 0.97 * hash(n * 3 + 1))), angle = TAU * hash(n * 5 + 2);
  return [clamp(x + 58 * r * Math.cos(angle), 175, 920), clamp(y + 40 * r * Math.sin(angle), 395, 745)];
}));
const sq = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
const nearest = (p, centres) => centres.reduce((b, c, i) => (sq(p, c) < sq(p, centres[b]) ? i : b), 0);
const middle = (points, otherwise) => (points.length ? [0, 1].map(d => points.reduce((s, p) => s + p[d], 0) / points.length) : otherwise);
function kmeans(start) {                       // every round: where the centres are, and which one each point goes to
  const rounds = [];
  for (let centres = start; ;) {
    const who = POINTS.map(p => nearest(p, centres));
    rounds.push({ centres, who });
    const next = centres.map((c, i) => middle(POINTS.filter((_, j) => who[j] === i), c));
    if (next.every((c, i) => sq(c, centres[i]) < 1e-6) || rounds.length > 50) return rounds;
    centres = next;
  }
}
const errorOf = ({ centres, who }) => POINTS.reduce((s, p, i) => s + sq(p, centres[who[i]]), 0);
const KM = kmeans([[857, 452], [816, 508], [310, 656]]);       // settles on the three habits
const BAD = kmeans([[871, 716], [488, 652], [681, 465]]);      // the same customers, another start: stuck in a worse answer
const ERRORS = Array.from({ length: 8 }, (_, k) => Math.min(...Array.from({ length: 60 }, (_, a) =>
  errorOf(kmeans(Array.from({ length: k + 1 }, (_, i) => POINTS[Math.floor(hash(a * 17 + i * 31 + k + 1) * 60)])).at(-1)))));     // the best of 60 starts for k = 1 to 8
const LABELS = {
  often: { a: T0 + 0.4, b: at(11), text: 'kati choti aauxa →', english: 'How often they come' },
  spend: { a: T0 + 0.4, b: at(11), text: 'kharcha ↑', english: 'How much they spend' },
  sixtyP: { a: T0 + 0.8, b: at(3) + 0.3, text: '60 grahak', english: '60 customers' },
  whichG: { a: at(3) + 0.6, b: at(4), text: 'kun kun samuha?', english: 'Which groups?' },
  byHand: { a: at(4) + 0.4, b: at(5), text: 'haat le label?', english: 'Labels by hand?' },
  needed: { a: at(5) + 0.4, b: at(6), text: 'label bina hunna?', english: 'Impossible without labels?' },
  k3: { a: at(6) + 1.8, b: at(7), text: 'k = 3 center', english: 'k = 3 centres' },
  nearestL: { a: at(6) + 4.4, b: at(7), text: 'najik ko center', english: 'The nearest centre' },
  moveL: { a: at(7) + 0.3, b: at(8), text: 'bich ma sarne → pheri baadne', english: 'Move to the middle, assign again' },
  still: { a: at(7) + 4.7, b: at(8), text: 'halliyena: sakiyo', english: 'Nothing moves: done' },
  once: { a: at(8) + 0.4, b: at(9), text: '1 round ma sakiyo?', english: 'Done after one round?' },
  switched: { a: at(9) + 0.4, b: at(10), text: 'samuha fereko point', english: 'Points that switched groups' },
  k60: { a: at(10) + 0.4, b: at(11), text: 'k = 60', english: 'k = 60' },
  perfect: { a: at(10) + 1.6, b: at(11), text: 'error 0, samuha pani 0', english: 'No error, and no groups either' },
  errorL: { a: at(11) + 0.4, b: at(12), text: 'error', english: 'Error' },
  kL: { a: at(11) + 0.4, b: at(12), text: 'k', english: 'k' },
  elbowL: { a: at(11) + 5.0, b: at(12), text: 'elbow: k = 3', english: 'The elbow: k = 3' },
  testing: { a: at(12) + 0.4, b: at(13), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(12) + 2.2, b: at(14), text: 'label idea: kasko?', english: 'The label idea: whose?' },
  mujiS: { a: at(13) + 1.4, b: at(14), text: 'Muji: "aafai label lagaune"', english: 'Muji: "label them by hand"' },
  sarkiS: { a: at(13) + 0.3, b: at(14), text: 'Sarki: "label chahidaina!"', english: 'Sarki: "it needs no labels!"' },
  tipTitle: { a: at(14) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  unsup: { a: at(14) + 1.2, b: at(14) + 3.4, text: 'unsupervised: label chahidaina', english: 'Unsupervised: no labels needed' },
  startA: { a: at(14) + 3.0, b: DURATION, text: 'start 1', english: 'Start 1' },
  startB: { a: at(14) + 3.6, b: DURATION, text: 'start 2', english: 'Start 2' },
  many: { a: at(14) + 5.4, b: DURATION, text: 'dherai choti chalau, ramro rakha', english: 'Run it many times, keep the best' },
  outlier: { a: at(14) + 8.0, b: DURATION, text: 'Muji: kunai samuha ma xaina', english: 'Muji: in no group at all' },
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

const HUES = [ACC, NEG, POS];
function axes(t, a) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.moveTo(130, 380); ctx.lineTo(130, 768); ctx.lineTo(950, 768); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.45 * a); ctx.stroke();
}
function dot([x, y], color, a, r = 10) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = rgba(color, a); ctx.fill();
}
function centre([x, y], color, a, s = 1) {      // a ringed cross
  if (a <= 0) return;
  ctx.beginPath(); ctx.arc(x, y, 24 * s, 0, TAU); ctx.fillStyle = rgba(PANEL, 0.9 * a); ctx.fill(); glowStroke(rgba(color, a), 5 * s, 16);
  ctx.beginPath(); ctx.moveTo(x - 11 * s, y); ctx.lineTo(x + 11 * s, y); ctx.moveTo(x, y - 11 * s); ctx.lineTo(x, y + 11 * s); ctx.lineWidth = 5 * s; ctx.strokeStyle = rgba(INK, a); ctx.stroke();
}
/* round r of a run, with the centres the share `slide` of the way to where the next round has them */
function round(run, r, slide = 0, { lines = 0.3, ring = null, at: put = p => p, s = 1, a = 1 } = {}) {
  const now = run[r], next = run[Math.min(r + 1, run.length - 1)];
  const cs = now.centres.map((c, i) => [lerp(c[0], next.centres[i][0], slide), lerp(c[1], next.centres[i][1], slide)]);
  POINTS.forEach((p, i) => {
    const c = HUES[now.who[i]], [x, y] = put(p), [u, v] = put(cs[now.who[i]]);
    if (lines > 0) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(u, v); ctx.lineWidth = 2; ctx.strokeStyle = rgba(c, lines * a); ctx.stroke(); }
    dot([x, y], c, 0.95 * a, 10 * s);
    if (ring && ring(i)) { ctx.beginPath(); ctx.arc(x, y, 19 * s, 0, TAU); glowStroke(rgba(INK, a), 4, 12); }
  });
  cs.forEach((c, i) => centre(put(c), HUES[i], a, s));
}
/* which round a run is showing at time t, when each takes `every` seconds and its centres slide in the last half */
function playing(run, t, t0, every, from = 0) {
  const k = Math.max(0, (t - t0) / every), r = Math.min(run.length - 1, from + Math.floor(k));
  return [r, r === run.length - 1 ? 0 : E(k % 1, 0.45, 0.95)];
}

function drawShop(t) {
  const a = shown(t, LABELS.often);
  axes(t, a);
  POINTS.forEach((p, i) => dot(p, LIT, a * pop(t, LABELS.sixtyP.a + 0.02 * ((i * 37) % 60))));
  write(LABELS.spend.text, 150, 372, INK, a * 0.85, 24, 'left');
  write(LABELS.often.text, 940, 744, INK, a * 0.85, 24, 'right');
  write(LABELS.sixtyP.text, 540, CAP_Y + 4, INK, shown(t, LABELS.sixtyP), 38);
  write(LABELS.whichG.text, 540, CAP_Y + 4, ACC, shown(t, LABELS.whichG), 38);
}

function drawLabels(t) {
  axes(t, 1);
  // one customer after another gets a tag; at this pace it takes all day
  const done = Math.floor((t - at(4) - 0.8) / 0.75), order = i => (i * 37) % 60;
  POINTS.forEach(p => dot(p, LIT, 0.8));
  for (let i = 0; i <= done && i < 60; i++) {
    const p = POINTS[order(i)], g = Math.floor(order(i) / 20), fresh = 1 - prog(t, at(4) + 0.8 + (i + 1.4) * 0.75, at(4) + 0.8 + (i + 2.2) * 0.75);
    dot(p, HUES[g], 1);
    if (fresh > 0) chip(['family', 'student', 'office'][g], p[0], p[1] - 40, HUES[g], fresh * pop(t, at(4) + 0.8 + i * 0.75, 0.25), 24);
  }
  write(`${clamp(done + 1, 0, 60)} / 60`, 540, 400, INK, 1, 36, 'center', HEAVY);
  write(LABELS.byHand.text, 540, CAP_Y, INK, shown(t, LABELS.byHand), 38);
  write(LABELS.needed.text, 540, CAP_Y, INK, shown(t, LABELS.needed), 38);
}

function drawAssign(t) {
  axes(t, 1);
  const n = shown(t, LABELS.nearestL), reach = E(t, LABELS.nearestL.a, LABELS.nearestL.a + 1.2);
  POINTS.forEach((p, i) => {                   // a line grows from each point to its nearest centre, and it takes the colour
    const g = KM[0].who[i], c = KM[0].centres[g];
    if (reach > 0) { ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(lerp(p[0], c[0], reach), lerp(p[1], c[1], reach)); ctx.lineWidth = 2; ctx.strokeStyle = rgba(HUES[g], 0.45); ctx.stroke(); }
    dot(p, reach > 0.6 ? HUES[g] : LIT, 0.95);
  });
  KM[0].centres.forEach((c, i) => { const k = eob(prog(t, LABELS.k3.a + i * 0.35, LABELS.k3.a + 0.5 + i * 0.35)); centre([c[0], c[1] - 60 * (1 - k)], HUES[i], Math.min(1, k)); });
  write(LABELS.k3.text, 540, CAP_Y, INK, shown(t, LABELS.k3) * (1 - n), 38);
  write(LABELS.nearestL.text, 540, CAP_Y, ACC, n, 38);
}

function drawRepeat(t) {
  axes(t, 1);
  const [r, slide] = playing(KM, t, at(7) + 0.4, 0.85), end = shown(t, LABELS.still);
  round(KM, r, slide);
  chip(`round ${r + 1}`, 540, 396, end > 0 ? POS : INK, 1, 30);
  write(LABELS.moveL.text, 540, CAP_Y, INK, shown(t, LABELS.moveL) * (1 - end), 36);
  write(LABELS.still.text, 540, CAP_Y, POS, end, 40);
}

function drawAgain(t) {
  axes(t, 1);
  const go = LABELS.switched.a + 0.2;
  const [r, slide] = t < go ? [0, 0] : playing(KM, t, go, 1.2);
  const moved = i => r > 0 && KM[r].who[i] !== KM[r - 1].who[i];
  const n = POINTS.filter((_, i) => moved(i)).length;
  round(KM, r, slide, { ring: moved });
  chip(`round ${r + 1}`, 540, 396, INK, 1, 30);
  write(LABELS.once.text, 540, CAP_Y, INK, shown(t, LABELS.once), 40);
  write(`${LABELS.switched.text}: ${n}`, 540, CAP_Y, r === KM.length - 1 ? POS : ACC, shown(t, LABELS.switched), 38);
}

function drawSixty(t) {
  axes(t, 1);
  POINTS.forEach((p, i) => { const k = pop(t, LABELS.k60.a + 0.02 * i); dot(p, LIT, 1 - k); centre(p, HUES[i % 3], Math.min(1, k), 0.62); });
  chip(LABELS.k60.text, 540, 396, NEG, shown(t, LABELS.k60), 34);
  write(LABELS.perfect.text, 540, CAP_Y, NEG, shown(t, LABELS.perfect), 38);
}

function drawElbow(t) {
  const a = shown(t, LABELS.errorL), k = E(t, LABELS.errorL.a + 0.4, LABELS.errorL.a + 3.4), e = shown(t, LABELS.elbowL);
  ctx.beginPath(); ctx.moveTo(190, 390); ctx.lineTo(190, 740); ctx.lineTo(930, 740); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.5 * a); ctx.stroke();
  const spot = i => [240 + i * 92, 730 - 310 * ERRORS[i] / ERRORS[0]];
  const upTo = k * 7;
  ctx.beginPath(); for (let i = 0; i <= Math.floor(upTo); i++) ctx.lineTo(...spot(i));
  const f = Math.floor(upTo); if (f < 7) ctx.lineTo(lerp(spot(f)[0], spot(f + 1)[0], upTo - f), lerp(spot(f)[1], spot(f + 1)[1], upTo - f));
  if (a > 0) glowStroke(rgba(ACC, a), 6, 14);
  ERRORS.forEach((_, i) => { dot(spot(i), i === 2 && e > 0 ? POS : ACC, i <= upTo ? a : 0, 12); write(String(i + 1), spot(i)[0], 774, i === 2 && e > 0 ? POS : INK, a, 30, 'center', HEAVY); });
  write(LABELS.errorL.text, 290, 404, INK, a, 30, 'left');
  write(LABELS.kL.text, 954, 774, INK, a, 32, 'center', HEAVY);
  if (e > 0) {
    ctx.beginPath(); ctx.arc(...spot(2), 30 + 4 * Math.sin(t * 5), 0, TAU); glowStroke(rgba(POS, e), 5, 16);
    arrow(620, 560, spot(2)[0] + 34, spot(2)[1] - 28, POS, e, E(t, LABELS.elbowL.a, LABELS.elbowL.a + 0.5), 5);
    chip(LABELS.elbowL.text, 690, 520, POS, e * pop(t, LABELS.elbowL.a), 38);
  }
}

function drawBlame(t) {
  chip(LABELS.testing.text, 540, 410, ACC, shown(t, LABELS.testing), 36);
  const w = shown(t, LABELS.whose), s = shown(t, LABELS.sarkiS), m = shown(t, LABELS.mujiS);
  write(LABELS.whose.text, 540, 530, INK, w, 46, 'center', HEAVY);
  chip(LABELS.sarkiS.text, 540, 640, POS, s * pop(t, LABELS.sarkiS.a), 34);
  tick(886, 640, 20, POS, s, 7);
  chip(LABELS.mujiS.text, 540, 750, NEG, m * pop(t, LABELS.mujiS.a), 34);
  cross(886, 750, 18, NEG, m, 7);
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  write(LABELS.unsup.text, 540, 560, INK, shown(t, LABELS.unsup), 38, 'center', HEAVY);
  [[LABELS.startA, KM, 300, POS], [LABELS.startB, BAD, 780, NEG]].forEach(([l, run, cx, c]) => {      // the same customers, two starts
    const a = shown(t, l), s = 0.52, put = ([x, y]) => [cx + (x - 548) * s, 580 + (y - 570) * s];
    if (a <= 0) return;
    ctx.beginPath(); ctx.roundRect(cx - 215, 470, 430, 220, 16); ctx.fillStyle = rgba(PANEL, 0.85 * a); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(c, 0.8 * a); ctx.stroke();
    const [r, slide] = playing(run, t, l.a + 0.4, 0.55);
    round(run, r, slide, { at: put, s: 0.62, a, lines: 0.25 });
    write(l.text, cx - 205, 446, INK, a, 28, 'left', HEAVY);
    if (r === run.length - 1) write(`error ${(errorOf(run[r]) / errorOf(KM.at(-1))).toFixed(1)}x`, cx + 205, 446, c, a, 28, 'right', HEAVY);
  });
  const o = shown(t, LABELS.outlier);
  write(LABELS.many.text, 540, 736, ACC, shown(t, LABELS.many), 34);
  if (o > 0) chip(LABELS.outlier.text, 540, 802, NEG, o * pop(t, LABELS.outlier.a), 34);
}

const DRAW = { shop: drawShop, labels: drawLabels, assign: drawAssign, repeat: drawRepeat, again: drawAgain, sixty: drawSixty, elbow: drawElbow, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>K-means</b> k ho?');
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
  meta: { title: 'K-means k ho?', topic: 'K-means clustering', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'K-means k ho?', data: { english: 'What is k-means?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
