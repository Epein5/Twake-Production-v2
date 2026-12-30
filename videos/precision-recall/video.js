/* Precision ra recall k ho?: a two-minute vertical video in the character-duel format, split into two
   equal halves, each the full width. The top half is a diagram explaining precision and recall on a
   thousand orders, ten of them fake: a model that catches nothing is 99% accurate, and so is one that
   catches eight; recall counts the fakes that were caught, precision the accusations that were right.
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
   before ends. Muji is sure of himself and wrong twice, Bahun swings to the opposite mistake, Sere takes that
   one apart and shows a useful model, and Sarki explains, loses it once, and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, mero fake order samatne model 99 pratishat accurate xa. Kasto xa? Malai ta thaha xa.', 'Hey Sere, my model for catching fake orders is 99 percent accurate. How good is that? I know, of course.', 1],
  ['sere', 'Kya babal, Muji! 1000 order ma fake kati thiye, ani kati samatyo?', 'Brilliant, Muji! Out of 1000 orders, how many were fake, and how many did it catch?', 1],
  ['muji', 'Fake 10 ota thiye. Euta pani samatena, tara 99 pratishat ho ni!', 'There were 10 fakes. It caught none of them, but it is 99 percent!', 1],
  ['sarki', 'Tero model le sabai lai real matra bhanxa! 1000 ma 990 real bhaye 99 ta sittai aauxa!', 'Your model just calls everything real! With 990 real ones in 1000, you get 99 for free!', 2],
  ['sarki', 'Recall hera: 10 fake ma kati samatyo? Shunya! Recall zero pratishat.', 'Look at the recall: of the 10 fakes, how many did it catch? None! Recall: zero percent.', 0],
  ['bahun', 'Sajilo! Sabai order lai fake bhandine. 10 ota nai samatinxa, recall 100!', 'Easy! Call every order fake. All 10 get caught, recall 100!', 1],
  ['sere', 'Ani 990 sahi customer pani samatiye, Bahun. Fake bhaneko ma sachhikai fake kati? Tyo precision ho: 1 pratishat.', 'And 990 honest customers get caught too, Bahun. Of those called fake, how many really are? That is precision: 1 percent.', 1],
  ['muji', 'Sere, tyaso bhaye ramro model kasto hunxa ta?', 'So what does a good model look like, Sere?', 1],
  ['sere', 'Yo hera: 16 ota lai fake bhanyo, 8 ota sachhikai fake. Precision 50, recall 80 pratishat.', 'Look at this one: it called 16 fake, and 8 really were. Precision 50, recall 80 percent.', 1],
  ['muji', 'Ani accuracy? Tyo pani 99 nai! Mero jastai raixa ni!', 'And its accuracy? Also 99! So it is just like mine!', 1],
  ['sarki', 'Tei ta! Dubai 99, tara tesle 8 ota samatyo, tero le shunya! Accuracy le dhokha dinxa! Precision ra recall hera!', 'Exactly! Both are 99, but that one caught 8 and yours caught none! Accuracy fools you! Look at precision and recall!', 2],
  ['muji', 'Ma ta test lidai thiye. Accuracy matra herne idea Bahun ko ho.', 'I was only testing you. Looking only at accuracy was Bahun\'s idea.', 1],
  ['bahun', 'Mero? Tero kura ko precision nai 1 pratishat xa!', 'Mine? The precision of what you say is 1 percent!', 1],
  ['sarki', 'Interview tip: rog khojda recall, spam filter ma precision badhi chahinxa. Dubai eutai number ma chahe F1. Muji ko F1 ta zero!', 'Interview tip: to find a disease you want recall, for a spam filter you want precision. For both in one number, use F1. Muji\'s F1 is zero!', 1],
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
   A thousand orders, ten of them fake: every score shown is counted from the dots by score(). */
const SCENES = {
  claim: [T0, at(4)],                          // 99 percent, and one awkward question
  orders: [at(4), at(5)],                      // the thousand orders, and the ten that were fake
  lazy: [at(5), at(7)],                        // a model that says "real" to everything; its recall
  every: [at(7), at(9)],                       // Bahun's: call them all fake; its precision
  good: [at(9), at(11)],                       // a model that is some use
  compare: [at(11), at(13)],                   // the same accuracy, and nothing else the same
  blame: [at(13), at(15)],                     // Muji's "only testing", and the precision of his talk
  tip: [at(15), DURATION],                     // the interview tip
};
const N = 1000, COLS = 40;
const FAKES = [57, 143, 268, 331, 402, 519, 604, 747, 838, 961];
const CAUGHT = FAKES.filter(i => i !== 331 && i !== 838);                      // the useful model misses two...
const WRONGLY = [23, 196, 285, 457, 566, 689, 782, 915];                       // ...and accuses eight honest customers
const MODELS = { lazy: new Set(), every: new Set(Array.from({ length: N }, (_, i) => i)), good: new Set([...CAUGHT, ...WRONGLY]) };
function score(flagged) {
  const tp = FAKES.filter(i => flagged.has(i)).length, fp = flagged.size - tp, fn = FAKES.length - tp, tn = N - tp - fp - fn;
  const precision = flagged.size ? tp / flagged.size : NaN, recall = tp / FAKES.length;
  return { tp, fp, fn, tn, precision, recall, accuracy: (tp + tn) / N, f1: 2 * tp / (2 * tp + fp + fn) };
}
const LAZY = score(MODELS.lazy), EVERY = score(MODELS.every), GOOD = score(MODELS.good);
const pct = v => (Number.isNaN(v) ? '-' : `${Math.round(v * 100)}%`);
const LABELS = {
  accuracy: { a: T0 + 0.4, b: at(4), text: 'accuracy', english: 'Accuracy' },
  detector: { a: T0 + 0.8, b: at(3) + 0.3, text: 'fake order samatne model', english: 'A model that catches fake orders' },
  howMany: { a: at(3) + 1.4, b: at(4), text: 'fake kati samatyo?', english: 'How many fakes did it catch?' },
  thousand: { a: at(4) + 0.3, b: at(4) + 2.2, text: '1000 order', english: '1000 orders' },
  ten: { a: at(4) + 2.4, b: at(5), text: '10 ota fake', english: '10 fakes' },
  allReal: { a: at(5) + 0.8, b: at(6), text: 'model: sabai "real"', english: 'The model calls them all "real"' },
  free: { a: at(5) + 4.0, b: at(6), text: '990 / 1000 sahi = 99%', english: '990 of 1000 right: 99%' },
  recallL: { a: at(6) + 0.4, b: at(7), text: 'recall: fake ma kati samatyo?', english: 'Recall: how many of the fakes were caught?' },
  recallV: { a: at(6) + 3.4, b: at(7), text: '0 / 10 = 0%', english: '0 of 10: 0%' },
  allFake: { a: at(7) + 0.4, b: at(8), text: 'sabai "fake"', english: 'All called "fake"' },
  recall100: { a: at(7) + 3.0, b: at(8), text: 'recall 10 / 10 = 100%', english: 'Recall 10 of 10: 100%' },
  honest: { a: at(8) + 0.4, b: at(8) + 3.4, text: '990 sahi customer!', english: '990 honest customers!' },
  precisionL: { a: at(8) + 3.6, b: at(9), text: 'precision: 10 / 1000 = 1%', english: 'Precision: 10 of 1000, 1%' },
  goodQ: { a: at(9) + 0.4, b: at(10), text: 'ramro model?', english: 'A good model?' },
  sixteen: { a: at(10) + 0.4, b: at(11), text: '16 lai "fake" bhanyo', english: 'It called 16 "fake"' },
  goodP: { a: at(10) + 3.2, b: at(11), text: 'precision 8 / 16 = 50%', english: 'Precision 8 of 16: 50%' },
  goodR: { a: at(10) + 5.0, b: at(11), text: 'recall 8 / 10 = 80%', english: 'Recall 8 of 10: 80%' },
  mine: { a: at(11) + 0.4, b: at(13), text: 'Muji ko', english: 'Muji\'s' },
  other: { a: at(11) + 0.4, b: at(13), text: 'arko', english: 'The other' },
  rowA: { a: at(11) + 0.8, b: at(13), text: 'accuracy', english: 'Accuracy' },
  rowC: { a: at(12) + 1.4, b: at(13), text: 'samatyo', english: 'Caught' },
  rowP: { a: at(12) + 5.4, b: at(13), text: 'precision', english: 'Precision' },
  rowR: { a: at(12) + 6.0, b: at(13), text: 'recall', english: 'Recall' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  who: { a: at(13) + 2.4, b: at(14), text: '"99 pratishat ho ni!" - Muji', english: '"But it is 99 percent!" - Muji' },
  talk: { a: at(14) + 0.4, b: at(15), text: 'Muji le bhaneko 100 kura', english: 'A hundred things Muji said' },
  truth: { a: at(14) + 2.6, b: at(15), text: 'sahi: 1. precision 1%', english: 'True: 1. Precision 1%' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  disease: { a: at(15) + 1.2, b: DURATION, text: 'rog khojne', english: 'Finding a disease' },
  diseaseTo: { a: at(15) + 1.8, b: DURATION, text: 'recall', english: 'Recall' },
  spam: { a: at(15) + 2.8, b: DURATION, text: 'spam filter', english: 'A spam filter' },
  spamTo: { a: at(15) + 3.4, b: DURATION, text: 'precision', english: 'Precision' },
  f1: { a: at(15) + 5.4, b: DURATION, text: 'dubai: F1', english: 'Both: F1' },
  zero: { a: at(15) + 8.0, b: DURATION, text: 'Muji ko F1: 0', english: 'Muji\'s F1: 0' },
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

/* the thousand orders as dots, forty to a row. `look(i)` says how each one is drawn:
   { color, alpha, r, ring } where ring is the colour of a circle round it. The ringed ones go on top. */
const GX = i => 540 + (i % COLS - (COLS - 1) / 2) * 21, GY = (i, y0 = 398) => y0 + Math.floor(i / COLS) * 14.2;
function grid(a, look, y0) {
  if (a <= 0) return;
  const late = [];
  for (let i = 0; i < N; i++) {
    const o = look(i);
    if (o.ring || o.r > 5) { late.push([i, o]); continue; }
    ctx.beginPath(); ctx.arc(GX(i), GY(i, y0), o.r || 4.4, 0, TAU); ctx.fillStyle = rgba(o.color, (o.alpha ?? 1) * a); ctx.fill();
  }
  late.forEach(([i, o]) => {
    ctx.beginPath(); ctx.arc(GX(i), GY(i, y0), o.r || 4.4, 0, TAU); glowFill(rgba(o.color, (o.alpha ?? 1) * a), 10);
    if (o.ring) { ctx.beginPath(); ctx.arc(GX(i), GY(i, y0), (o.r || 4.4) + 8, 0, TAU); ctx.lineWidth = 4; ctx.strokeStyle = rgba(o.ring, a); ctx.stroke(); }
  });
}
const isFake = i => FAKES.includes(i);

function drawClaim(t) {
  const a = shown(t, LABELS.accuracy), k = E(t, LABELS.accuracy.a + 0.2, LABELS.accuracy.a + 1.8), q = shown(t, LABELS.howMany);
  const x = lerp(540, 330, E(t, LABELS.howMany.a - 0.5, LABELS.howMany.a + 0.2));
  ctx.beginPath(); ctx.arc(x, 580, 150, 0, TAU); ctx.lineWidth = 26; ctx.strokeStyle = rgba(INK, 0.15 * a); ctx.stroke();
  if (a > 0) { ctx.beginPath(); ctx.arc(x, 580, 150, -TAU / 4, -TAU / 4 + TAU * LAZY.accuracy * k); glowStroke(rgba(POS, a), 26, 18); }
  write(`${Math.round(99 * k)}%`, x, 572, INK, a, 92, 'center', HEAVY); write(LABELS.accuracy.text, x, 640, INK, a * 0.85, 30);
  write(LABELS.detector.text, 540, CAP_Y, INK, shown(t, LABELS.detector), 36);
  write('? / 10', 750, 570, NEG, q * pop(t, LABELS.howMany.a + 0.2), 110, 'center', HEAVY);
  write(LABELS.howMany.text, 540, CAP_Y, NEG, q, 40);
}

function drawOrders(t) {
  const f = E(t, LABELS.ten.a - 0.2, LABELS.ten.a + 0.6), come = (t - at(4) - 0.2) / 1.6;
  grid(1, i => (isFake(i) && f > 0 ? { color: NEG, r: 4.4 + 5 * f, ring: f > 0.6 ? NEG : null } : { color: LIT, alpha: (1 - 0.45 * f) * clamp((come * N - i) / 40, 0, 1) }));
  write(LABELS.thousand.text, 540, CAP_Y - 14, INK, shown(t, LABELS.thousand), 42, 'center', HEAVY);
  write(LABELS.ten.text, 540, CAP_Y - 14, NEG, shown(t, LABELS.ten), 42, 'center', HEAVY);
}

function drawLazy(t) {
  const g = 1 - prog(t, at(6) - 0.1, at(6) + 0.3), sweep = (t - LABELS.allReal.a) / 1.6 * 25;     // "real", row after row
  grid(g, i => { const done = Math.floor(i / COLS) < sweep; return isFake(i) ? { color: done ? POS : NEG, r: 8, ring: NEG } : { color: done ? POS : LIT, alpha: done ? 0.75 : 0.5 }; });
  write(LABELS.allReal.text, 540, CAP_Y - 14, POS, shown(t, LABELS.allReal) * (1 - shown(t, LABELS.free)), 40, 'center', HEAVY);
  write(LABELS.free.text, 540, CAP_Y - 14, INK, shown(t, LABELS.free), 42, 'center', HEAVY);
  // recall: only the ten fakes matter
  const r = shown(t, LABELS.recallL);
  FAKES.forEach((_, i) => {
    const x = 180 + i * 80, k = pop(t, at(6) + 0.5 + i * 0.08), m = prog(t, at(6) + 1.6 + i * 0.14, at(6) + 1.8 + i * 0.14);
    if (r <= 0 || k <= 0) return;
    ctx.beginPath(); ctx.arc(x, 500, 28 * k, 0, TAU); glowFill(rgba(NEG, 0.9 * r), 14);
    write('real', x, 566, POS, r * m, 26); cross(x, 500, 15, PANEL, r * m, 6);
  });
  write(LABELS.recallL.text, 540, 400, INK, r, 34, 'center', HEAVY);
  write(LABELS.recallV.text, 540, 690, NEG, shown(t, LABELS.recallV) * Math.min(1, pop(t, LABELS.recallV.a)), 80, 'center', HEAVY);
}

function drawEvery(t) {
  const sweep = (t - LABELS.allFake.a - 0.2) / 1.6 * 25, h = E(t, LABELS.honest.a, LABELS.honest.a + 0.5);
  grid(1, i => { const done = Math.floor(i / COLS) < sweep; return isFake(i) ? { color: done ? ACC : NEG, r: 8, ring: done ? ACC : NEG } : { color: done ? NEG : LIT, alpha: done ? 0.55 + 0.35 * h * (0.6 + 0.4 * Math.sin(t * 6)) : 0.5 }; });
  write(LABELS.allFake.text, 540, CAP_Y - 14, NEG, shown(t, LABELS.allFake) * (1 - shown(t, LABELS.recall100)), 42, 'center', HEAVY);
  write(LABELS.recall100.text, 540, CAP_Y - 14, ACC, shown(t, LABELS.recall100), 42, 'center', HEAVY);
  write(LABELS.honest.text, 540, CAP_Y - 14, NEG, shown(t, LABELS.honest), 42, 'center', HEAVY);
  write(LABELS.precisionL.text, 540, CAP_Y - 14, INK, shown(t, LABELS.precisionL), 42, 'center', HEAVY);
}

function drawGood(t) {
  const q = shown(t, LABELS.goodQ), on = E(t, LABELS.sixteen.a, LABELS.sixteen.a + 0.8);
  grid(1, i => {
    const f = isFake(i), m = MODELS.good.has(i) && on > 0;
    if (f) return { color: NEG, r: 8, ring: m ? ACC : null };
    return m ? { color: LIT, r: 7, ring: ACC } : { color: LIT, alpha: 0.32 };
  });
  write(LABELS.goodQ.text, 540, CAP_Y - 14, INK, q, 42, 'center', HEAVY);
  const p = shown(t, LABELS.goodP), r = shown(t, LABELS.goodR);
  write(LABELS.sixteen.text, 540, CAP_Y - 14, ACC, shown(t, LABELS.sixteen) * (1 - p), 40, 'center', HEAVY);
  write(LABELS.goodP.text, 540, CAP_Y - 40, ACC, p, 38, 'center', HEAVY); write(LABELS.goodR.text, 540, CAP_Y + 8, NEG, r, 38, 'center', HEAVY);
}

function drawCompare(t) {
  const a = shown(t, LABELS.mine);
  write(LABELS.mine.text, 540, 410, NEG, a, 42, 'center', HEAVY); write(LABELS.other.text, 830, 410, POS, a, 42, 'center', HEAVY);
  const row = (l, y, x1, x2, same) => {
    const s = shown(t, l), k = pop(t, l.a + 0.2);
    write(l.text, 350, y, INK, s, 38, 'right', HEAVY);
    chip(x1, 540, y, same ? LIT : NEG, s * k, 42); chip(x2, 830, y, same ? LIT : POS, s * k, 42);
  };
  row(LABELS.rowA, 500, `${(LAZY.accuracy * 100).toFixed(1)}%`, `${(GOOD.accuracy * 100).toFixed(1)}%`, true);
  write('=', 685, 500, ACC, shown(t, LABELS.rowA) * prog(t, at(11) + 2.2, at(11) + 2.6), 60, 'center', HEAVY);
  row(LABELS.rowC, 596, `${LAZY.tp} / 10`, `${GOOD.tp} / 10`); row(LABELS.rowP, 692, pct(LAZY.precision), pct(GOOD.precision)); row(LABELS.rowR, 788, pct(LAZY.recall), pct(GOOD.recall));
}

function drawBlame(t) {
  chip(LABELS.testing.text, 540, 460, ACC, shown(t, LABELS.testing), 42);
  write(LABELS.who.text, 540, 640, NEG, shown(t, LABELS.who), 42, 'center', HEAVY);
  const a = shown(t, LABELS.talk), r = shown(t, LABELS.truth);
  write(LABELS.talk.text, 540, 400, INK, a, 38, 'center', HEAVY);
  for (let i = 0; i < 100 && a > 0; i++) {      // a hundred claims, one of them true
    const x = 540 + (i % 20 - 9.5) * 40, y = 480 + Math.floor(i / 20) * 54, k = clamp((t - LABELS.talk.a - 0.3) * 80 - i, 0, 1), good = i === 67 && r > 0;
    ctx.beginPath(); ctx.arc(x, y, good ? 17 : 12, 0, TAU); ctx.fillStyle = rgba(good ? POS : NEG, a * k * (good ? 1 : r > 0 ? 0.4 : 0.8)); ctx.fill();
    if (good) tick(x, y, 9, PANEL, r, 4);
  }
  write(LABELS.truth.text, 540, CAP_Y - 10, POS, r, 42, 'center', HEAVY);
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [[LABELS.disease, LABELS.diseaseTo, NEG, 484], [LABELS.spam, LABELS.spamTo, POS, 580]].forEach(([from, to, c, y]) => {
    write(from.text, 440, y, INK, shown(t, from), 40, 'right', HEAVY);
    arrow(470, y, 590, y, INK, shown(t, to), E(t, to.a - 0.3, to.a + 0.2), 5);
    chip(to.text, 740, y, c, shown(t, to) * pop(t, to.a), 42);
  });
  const f = shown(t, LABELS.f1), z = shown(t, LABELS.zero);
  chip(LABELS.f1.text, 540, 680, ACC, f * pop(t, LABELS.f1.a), 42);
  write(LABELS.zero.text, 540, 784, NEG, z * Math.min(1, pop(t, LABELS.zero.a)), 56, 'center', HEAVY);
}

const DRAW = { claim: drawClaim, orders: drawOrders, lazy: drawLazy, every: drawEvery, good: drawGood, compare: drawCompare, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Precision ra recall</b> k ho?');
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
  meta: { title: 'Precision ra recall k ho?', topic: 'Precision and recall', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Precision ra recall k ho?', data: { english: 'What are precision and recall?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
