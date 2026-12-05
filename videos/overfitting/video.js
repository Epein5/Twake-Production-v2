/* Overfitting k ho?: a two-minute vertical video in the character-duel format, split into two
   equal halves, each the full width. The top half is a diagram explaining overfitting in neural
   networks. The bottom half is footage of the four characters from the Twake Production cartoon
   arguing about it: whoever is speaking fills it. A band centred on the join between the halves
   is left blank. What the characters say is never drawn: the lines below are stored as subtitles,
   with their timing and speaker, and the voiceover step adds captions and voices later.
   Every frame is a pure function of the time t (seconds); see ../lib/kit.js and ../render.js. */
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
   The subtitles: [who, line, the same in English, how many shots of footage it runs over].
   A line gets a second for every 2.2 words, plus half a second, and starts when the one before ends. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = line => Math.max(2.8, tenth(line.split(/\s+/).length / 2.2 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Mero model le training ma 99% lyayo, tara naya data ma fail vayo. Kina hola?', 'My model scored 99% in training, but it failed on new data. Why is that?', 2],
  ['bahun', 'Model alxi vayo hola, ajhai train gar na. Hoina ho Sere?', 'The model must have got lazy, just train it more. Isn\'t that so, Sere?', 1],
  ['sere', 'Hoina! Jati dherai train garyo, teti nai bigrinxa. Yeslai overfitting vanxa.', 'No! The more you train it, the worse it gets. This is called overfitting.', 1],
  ['muji', 'Yo overfitting vaneko k ho feri?', 'And what is this overfitting?', 1],
  ['sarki', 'Model le training data bujhdaina, ghokxa matra. Purano question ghokera exam dina gaye jastai.', 'The model does not understand the training data, it only memorises it. Like going to an exam after rote-learning the old questions.', 2],
  ['sere', 'Purano question aayo vane full marks. Naya aayo vane kei aaudaina.', 'If an old question comes up, full marks. If a new one comes up, it knows nothing.', 1],
  ['bahun', 'Tara training loss ta ghatdai xa ni. Model ramro vairaxa, hoina ho Sere?', 'But the training loss keeps going down. The model is getting better, isn\'t it, Sere?', 2],
  ['sere', 'Hoina! Validation loss her na. Suru ma ghatxa, pachi feri badhna thalxa.', 'No! Look at the validation loss. It falls at first, then it starts to rise again.', 1],
  ['sarki', 'Yi duita line xuttina thale paxi bujh, overfitting suru vayo.', 'Once these two lines start to split apart, you know overfitting has begun.', 1],
  ['muji', 'Kina yesto hunxa ta?', 'So why does this happen?', 1],
  ['sarki', 'Data thorai, model thulo. Ani model le noise samet ghokxa.', 'Too little data, too big a model. Then the model memorises even the noise.', 1],
  ['bahun', 'Tyaso vaye model lai ajhai thulo banaunu paryo. Hoina ho Sere?', 'Then we should make the model even bigger. Isn\'t that so, Sere?', 1],
  ['sere', 'Hoina! Thulo model le ta jhan badi ghokxa. Data badhau, ki model sano banau.', 'No! A bigger model memorises even more. Add more data, or make the model smaller.', 1],
  ['sarki', 'Dropout ni lagau. Training ma kehi neuron lai random banda gardinxa.', 'Use dropout too. It switches off a few neurons at random during training.', 2],
  ['muji', 'Neuron banda garda ta model jhan kamjor hunna ra?', 'Won\'t switching neurons off make the model even weaker?', 2],
  ['sere', 'Hunna. Eutai neuron ko bhar parna paudaina, tesaile ghokna xodera bujhna thalxa.', 'It won\'t. It cannot lean on any one neuron, so it stops memorising and starts understanding.', 1],
  ['sarki', 'Ani early stopping. Validation loss badhna thalne bittikai training rokdine.', 'And early stopping. The moment the validation loss starts to rise, you stop the training.', 1],
  ['bahun', 'Tyaso vaye ek epoch matra train gare pugihalyo ni. Hoina ho Sere?', 'Then training for just one epoch is enough. Isn\'t that so, Sere?', 2],
  ['sere', 'Hoina! Tyo ta underfitting ho. Model le kei sikeko nai hudaina.', 'No! That is underfitting. The model has not learned anything at all.', 1],
  ['sarki', 'Thorai padhe underfit, ghoke overfit. Bich ma basera bujhera padhnu parxa.', 'Study too little and you underfit, memorise and you overfit. You have to sit in the middle and study to understand.', 1],
  ['bahun', 'Maile ta SLC ma sabai ghokeko thiye. Pass vaihale ni, hoina ho Sere?', 'I rote-learned everything for my SLC. And I passed, didn\'t I, Sere?', 2],
  ['sere', 'Hoina! Tesaile ta tin choti fail vako ni.', 'No! That is exactly why you failed three times.', 1],
];
let clock = OPEN;
const LINES = SCRIPT.map(([who, text, english, shots, extra = {}], i) => {
  const t = clock;
  clock = tenth(t + (extra.seconds || pace(text)) + (i === SCRIPT.length - 1 ? 0.6 : 0));      // the last line runs into the fade-out
  return { who, text, english, shots, t, end: clock, ...extra };
});
const DURATION = clock;
const at = n => LINES[n - 1].t;                // when line n starts, counting from 1
const T0 = at(2) + 1.0;                        // the opening runs until here; then the explainer starts

/* ----------------------------------------- bottom half: the character footage
   The shots, in the order sprites.js lists them. The first runs under the music-only start and the
   catchphrase; after that every line has its own one or two. A shot shorter than its time plays
   forwards and then backwards. One picture per frame of footage, loaded when it is needed. */
const SHOT_STARTS = [0];
LINES.forEach(l => {
  const mine = SP.shots.slice(SHOT_STARTS.length, SHOT_STARTS.length + l.shots);
  const frames = mine.reduce((sum, s) => sum + s.frames, 0), fit = Math.min(1, (l.end - l.t) * SP.fps / frames);
  let used = 0;
  mine.forEach(s => { SHOT_STARTS.push(l.t + used / SP.fps * fit); used += s.frames; });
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
   Seven scenes, each tied to the lines it is said over, so a change to the script moves the
   diagrams with it. Everything written in a diagram is in LABELS, which is also what is stored. */
const SCENES = {
  score: [T0, at(5)],                          // 99% in training, failing on new data
  fit: [at(5), at(8)],                         // a curve that memorises every training point
  loss: [at(8), at(11)],                       // training loss falls, validation loss turns back up
  why: [at(11), at(14) + 2.8],                 // little data, a big model
  more: [at(14) + 2.8, at(15)],                // fix 1: more data
  drop: [at(15), at(18)],                      // fix 2: dropout
  stop: [at(18), at(20)],                      // fix 3: early stopping
  three: [at(20), at(22)],                     // underfit, right, overfit
  recap: [at(22), DURATION],
};
const LABELS = {
  train: { a: T0, b: at(5), text: 'TRAINING', english: 'Training' },
  fresh: { a: T0 + 1.6, b: at(5), text: 'NAYA DATA', english: 'New data' },
  epoch: { a: at(3) + 0.6, b: at(5), text: 'epoch', english: 'Epoch (counts up from 20 to 200)' },
  stamp: { a: at(4) + 3.2, b: at(5), text: 'OVERFITTING', english: 'Overfitting' },
  points: { a: at(5) + 0.3, b: at(8), text: 'training data', english: 'Training data' },
  rote: { a: at(6) + 3.6, b: at(7) + 2.4, text: 'ghokyo: training ma 100%', english: 'Memorised: 100% on training' },
  unseen: { a: at(7) + 0.4, b: at(8), text: 'naya data', english: 'New data' },
  miss: { a: at(7) + 2.6, b: at(8), text: 'naya data ma fail', english: 'Fails on new data' },
  axisX: { a: at(8), b: at(11), text: 'epoch', english: 'Epoch' },
  axisY: { a: at(8), b: at(11), text: 'loss', english: 'Loss' },
  lossT: { a: at(8) + 2.2, b: at(11), text: 'training loss', english: 'Training loss' },
  lossV: { a: at(9) + 3.0, b: at(11), text: 'validation loss', english: 'Validation loss' },
  split: { a: at(10) + 1.0, b: at(11), text: 'yaha bata overfitting', english: 'Overfitting starts here' },
  few: { a: at(12) + 0.2, b: at(14) + 2.8, text: 'DATA: thorai', english: 'Data: little' },
  big: { a: at(12) + 1.1, b: at(14) + 2.8, text: 'MODEL: thulo', english: 'Model: big' },
  noise: { a: at(12) + 2.6, b: at(13) + 1.2, text: 'noise samet ghokyo', english: 'Memorised even the noise' },
  bigger: { a: at(13) + 1.5, b: at(14) + 2.8, text: 'ajhai thulo model?', english: 'An even bigger model?' },
  fix1: { a: at(14) + 3.1, b: at(15), text: 'FIX 1: data badhau, ki model sano', english: 'Fix 1: more data, or a smaller model' },
  fix2: { a: at(15) + 0.3, b: at(17) + 0.9, text: 'FIX 2: dropout', english: 'Fix 2: dropout' },
  lean: { a: at(17) + 1.1, b: at(18), text: 'eutai neuron ko bhar pardaina', english: 'It does not lean on any one neuron' },
  fix3: { a: at(18) + 0.3, b: at(19) + 1.0, text: 'FIX 3: early stopping', english: 'Fix 3: early stopping' },
  halt: { a: at(18) + 3.0, b: at(19) + 1.0, text: 'yahi rok', english: 'Stop right here' },
  once: { a: at(19) + 1.2, b: at(20), text: 'ek epoch matra?', english: 'Just one epoch?' },
  under: { a: at(20) + 0.2, b: at(22), text: 'UNDERFIT', english: 'Underfit', sub: 'kei sikena', subEnglish: 'learned nothing' },
  right: { a: at(20) + 0.5, b: at(22), text: 'THIKKA', english: 'Just right', sub: 'bujhyo', subEnglish: 'understood' },
  over: { a: at(20) + 0.8, b: at(22), text: 'OVERFIT', english: 'Overfit', sub: 'ghokyo', subEnglish: 'memorised' },
  cure: { a: at(22) + 0.2, b: DURATION, text: 'overfitting hatauna', english: 'To get rid of overfitting' },
  cure1: { a: at(22) + 0.8, b: DURATION, text: 'data badhau', english: 'Add more data' },
  cure2: { a: at(22) + 1.8, b: DURATION, text: 'dropout lagau', english: 'Use dropout' },
  cure3: { a: at(22) + 2.8, b: DURATION, text: 'early stopping', english: 'Early stopping' },
  sheet: { a: at(23) + 0.8, b: DURATION, text: 'SLC: FAIL, FAIL, FAIL', english: 'SLC exam: fail, fail, fail' },
};
const shown = (t, l, fi = 0.3, fo = 0.25) => (l.b >= DURATION ? prog(t, l.a, l.a + fi) : win(t, l.a, l.b, fi, fo));
const CAP_Y = 824;                             // the line under each diagram where its caption sits

function write(text, x, y, color, a = 1, size = 30, align = 'center', font = '600 %px "JetBrains Mono"') {
  if (a <= 0) return;
  ctx.font = font.replace('%', size); ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = rgba(color, a); ctx.fillText(text, x, y);
}
const HEAVY = '700 %px "Inter Display", "Inter"';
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

/* A plot: positions inside it run from 0 to 1 across and up. */
const PLOT = { x: 130, y: 356, w: 820, h: 410 };
const across = (b, u) => b.x + u * b.w, up = (b, v) => b.y + b.h - clamp(v, -0.03, 1.05) * b.h;
function axes(b, a, width = 3) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.moveTo(b.x, b.y - 8); ctx.lineTo(b.x, b.y + b.h); ctx.lineTo(b.x + b.w + 8, b.y + b.h);
  ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(INK, 0.5 * a); ctx.stroke();
}
function curve(b, fn, u0, u1, color, width, a, blur = 16) {
  if (a <= 0 || u1 <= u0) return;
  ctx.beginPath();
  for (let i = 0; i <= 140; i++) { const u = lerp(u0, u1, i / 140); if (i) ctx.lineTo(across(b, u), up(b, fn(u))); else ctx.moveTo(across(b, u), up(b, fn(u))); }
  glowStroke(rgba(color, a), width, blur);
}
function dot(b, u, v, color, a, r = 13) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.arc(across(b, u), up(b, v), r * Math.min(1.15, a), 0, TAU); glowFill(rgba(color, Math.min(1, a)), 16);
}

/* The data: eight training points scattered around a gentle trend. The memorising curve goes
   through every one of them and swings wide in between; new points sit on the trend, between them. */
const N = 8, U0 = 0.07, DU = 0.123;
const US = Array.from({ length: N }, (_, i) => U0 + i * DU);
const OFF = [0.07, -0.08, 0.06, -0.05, 0.08, -0.07, 0.05, -0.06], SWING = [0.17, 0.12, 0.2, 0.11, 0.18, 0.13, 0.19];
const trend = u => 0.2 + 0.55 * u + 0.1 * Math.sin(u * 5.2);
const VS = US.map((u, i) => trend(u) + OFF[i]);
function stray(u) {                            // how far the memorising curve is from the trend at u
  const s = clamp((u - U0) / DU, -0.4, N - 0.6), i = clamp(Math.floor(s), 0, N - 2), k = clamp(s - i);
  return lerp(OFF[i], OFF[i + 1], (1 - Math.cos(Math.PI * k)) / 2) + SWING[i] * Math.sin(Math.PI * s);
}
const rote = u => trend(u) + stray(u);
const NEW_U = Array.from({ length: N - 1 }, (_, i) => U0 + (i + 0.5) * DU), NEW_V = NEW_U.map((u, i) => trend(u) + (hash(i + 5) - 0.5) * 0.04);
const flat = () => VS.reduce((p, q) => p + q, 0) / N;
const MANY = Array.from({ length: 34 }, (_, i) => { const u = 0.03 + 0.94 * hash(i * 3 + 1); return [u, trend(u) + (hash(i * 7 + 2) - 0.5) * 0.11]; });

function drawScore(t) {
  const rows = [
    { l: LABELS.train, y: 404, color: POS, v: lerp(99 * eo(prog(t, T0 + 0.3, T0 + 1.5)), 100, E(t, at(3) + 1, at(3) + 4)) },
    { l: LABELS.fresh, y: 552, color: NEG, v: lerp(54 * eo(prog(t, T0 + 1.9, T0 + 3.1)), 41, E(t, at(3) + 1, at(4))) },
  ];
  rows.forEach(({ l, y, color, v }) => {
    const a = shown(t, l);
    if (a <= 0) return;
    write(l.text, 112, y, INK, 0.9 * a, 38, 'left');
    write(`${Math.round(v)}%`, 968, y - 4, color, a, 62, 'right', HEAVY);
    ctx.beginPath(); ctx.roundRect(110, y + 36, 860, 44, 22); ctx.fillStyle = rgba(PANEL, 0.9 * a); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.35 * a); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(110, y + 36, Math.max(44, 860 * v / 100), 44, 22); glowFill(rgba(color, 0.92 * a), 18);
  });
  write(`${LABELS.epoch.text} ${Math.round(lerp(20, 200, E(t, at(3) + 1, at(4))))}`, 540, 690, INK, 0.8 * shown(t, LABELS.epoch), 40);
  const hit = prog(t, LABELS.stamp.a, LABELS.stamp.a + 0.4);
  if (hit > 0) {                               // stamped across the board
    const s = 1 + (1 - eob(hit)) * 0.9;
    ctx.save(); ctx.translate(540, 784); ctx.rotate(rad(-5)); ctx.scale(s, s);
    ctx.beginPath(); ctx.roundRect(-290, -52, 580, 104, 18); ctx.fillStyle = rgba(PANEL, 0.85 * hit); ctx.fill(); glowStroke(rgba(NEG, hit), 6, 22);
    write(LABELS.stamp.text, 0, 4, NEG, hit, 66, 'center', HEAVY);
    ctx.restore();
  }
}

function drawFit(t) {
  const b = PLOT, drawn = E(t, at(6) + 0.8, at(6) + 4.2);
  axes(b, 1);
  curve(b, rote, 0.02, lerp(0.02, 0.98, drawn), ACC, 6, 1, 18);
  NEW_U.forEach((u, i) => {                    // the new points, and how far the curve is from each
    const a = eob(prog(t, LABELS.unseen.a + i * 0.2, LABELS.unseen.a + 0.4 + i * 0.2)), gap = E(t, LABELS.miss.a + i * 0.08, LABELS.miss.a + 0.5 + i * 0.08);
    if (gap > 0) {
      ctx.beginPath(); ctx.moveTo(across(b, u), up(b, NEW_V[i])); ctx.lineTo(across(b, u), up(b, lerp(NEW_V[i], rote(u), gap)));
      ctx.setLineDash([8, 7]); ctx.lineWidth = 4; ctx.strokeStyle = rgba(NEG, 0.95); ctx.stroke(); ctx.setLineDash([]);
    }
    dot(b, u, NEW_V[i], NEG, a, 12);
  });
  US.forEach((u, i) => dot(b, u, VS[i], POS, eob(prog(t, LABELS.points.a + i * 0.22, LABELS.points.a + 0.4 + i * 0.22))));
  const key = (l, color, row) => {             // the key in the top left corner
    const a = shown(t, l);
    if (a <= 0) return;
    ctx.beginPath(); ctx.arc(b.x + 44, b.y + 14 + row * 50, 12, 0, TAU); ctx.fillStyle = rgba(color, a); ctx.fill();
    write(l.text, b.x + 70, b.y + 15 + row * 50, INK, 0.9 * a, 33, 'left');
  };
  key(LABELS.points, POS, 0); key(LABELS.unseen, NEG, 1);
  write(LABELS.rote.text, 540, CAP_Y, ACC, shown(t, LABELS.rote), 38);
  write(LABELS.miss.text, 540, CAP_Y, NEG, shown(t, LABELS.miss), 40);
}

/* Loss over the epochs: training loss keeps falling, validation loss turns back up after BEST. */
const lossT = e => 0.07 + 0.83 * Math.exp(-4.2 * e);
const lossV = e => 0.2 + 0.7 * Math.exp(-5.5 * e) + 0.75 * Math.pow(Math.max(0, e - 0.3), 1.7);
const BEST = 0.45;
function lossChart(t, b, upTo = 1, dimAfter = 1) {
  axes(b, 1);
  write(LABELS.axisX.text + ' →', b.x + 6, b.y + b.h + 34, INK, 0.7, 30, 'left');
  write(LABELS.axisY.text, b.x + 16, b.y + 2, INK, 0.7, 30, 'left');
  const part = (fn, color, to) => {
    curve(b, fn, 0, Math.min(to, dimAfter), color, 6, 1);
    curve(b, fn, dimAfter, to, color, 5, 0.22, 0);
  };
  return part;
}
function drawLoss(t) {
  const b = PLOT, part = lossChart(t, b);
  const split = E(t, LABELS.split.a - 0.4, LABELS.split.a + 0.8);
  if (split > 0) {                             // the growing gap between the two curves
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) { const e = lerp(BEST, 1, i / 60); ctx.lineTo(across(b, e), up(b, lossV(e))); }
    for (let i = 60; i >= 0; i--) { const e = lerp(BEST, 1, i / 60); ctx.lineTo(across(b, e), up(b, lossT(e))); }
    ctx.closePath(); ctx.fillStyle = rgba(NEG, 0.22 * split); ctx.fill();
    ctx.beginPath(); ctx.moveTo(across(b, BEST), b.y + 6); ctx.lineTo(across(b, BEST), b.y + b.h);
    ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.7 * split); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.split.text, across(b, BEST) + 18, b.y + 24, NEG, shown(t, LABELS.split), 34, 'left');
  }
  part(lossT, POS, E(t, at(8) + 0.5, at(8) + 4.5));
  part(lossV, NEG, E(t, at(9) + 1.2, at(9) + 5.0));
  write(LABELS.lossT.text, across(b, 0.99), up(b, lossT(1)) - 36, POS, shown(t, LABELS.lossT), 33, 'right');
  write(LABELS.lossV.text, across(b, 0.99), up(b, lossV(1)) - 40, NEG, shown(t, LABELS.lossV), 33, 'right');
}

/* A network: columns of nodes, every node joined to every node in the next column. */
function network(b, layers, gap, node, link) {
  const pos = layers.map((n, l) => Array.from({ length: n }, (_, i) => [b.x + b.w * l / (layers.length - 1), b.y + b.h / 2 + (i - (n - 1) / 2) * gap]));
  ctx.lineCap = 'round';
  for (let l = 0; l + 1 < layers.length; l++) pos[l].forEach((p, i) => pos[l + 1].forEach((q, j) => {
    const s = link(l, i, j);
    if (s.a <= 0.004) return;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.lineWidth = s.w || 1.6; ctx.strokeStyle = rgba(s.color || GRID, s.a); ctx.stroke();
  }));
  pos.forEach((col, l) => col.forEach((p, i) => {
    const s = node(l, i);
    if (s.a <= 0.004) return;
    ctx.beginPath(); ctx.arc(p[0], p[1], s.r, 0, TAU);
    ctx.fillStyle = rgba(PANEL, 0.95 * s.a); ctx.fill(); ctx.fillStyle = rgba(s.color, (s.fill || 0.16) * s.a); ctx.fill();
    glowStroke(rgba(s.color, s.a), s.w || 3, s.glow || 10);
  }));
  return pos;
}

function drawWhy(t) {
  // on the left, the little data there is: eight points, two of them noise
  const data = shown(t, { a: at(11) + 0.2, b: SCENES.why[1] }), spot = i => [150 + (i % 4) * 66, 520 + Math.floor(i / 4) * 80], isNoise = i => i === 2 || i === 5;
  ctx.beginPath(); ctx.roundRect(96, 450, 306, 220, 26); ctx.fillStyle = rgba(PANEL, 0.82 * data); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.4 * data); ctx.stroke();
  write(LABELS.few.text, 249, 744, INK, 0.9 * shown(t, LABELS.few), 34);
  // on the right, the model: far more room than the data needs
  const model = shown(t, { a: at(11) + 1.0, b: SCENES.why[1] }), grow = E(t, at(13) + 1.5, at(13) + 3.2), learn = E(t, at(12) + 2.8, at(12) + 4.4);
  const BASE = [4, 7, 7, 7, 4], GROWN = [6, 10, 10, 10, 6], box = { x: 520, y: 380, w: 440, h: 320 };
  const core = (l, i) => Math.abs(i - (GROWN[l] - 1) / 2) <= (BASE[l] - 1) / 2 + 0.01;
  const SEATS = [[1, 2], [2, 5], [3, 3], [1, 6], [2, 3], [3, 6], [1, 4], [2, 7]], seat = i => SEATS[i];      // where in the network each data point ends up
  const pos = network(box, GROWN, 31,
    (l, i) => {
      const k = Array.from({ length: 8 }, (_, d) => d).find(d => seat(d)[0] === l && seat(d)[1] === i);
      const held = k === undefined ? 0 : learn * prog(t, at(12) + 3.2 + k * 0.12, at(12) + 3.5 + k * 0.12);
      return { a: model * (core(l, i) ? 1 : grow), r: 11, color: held > 0 ? (isNoise(k) ? NEG : POS) : LIT, fill: 0.14 + 0.8 * held, glow: 8 + 14 * held };
    },
    (l, i, j) => ({ a: 0.2 * model * (core(l, i) ? 1 : grow) * (core(l + 1, j) ? 1 : grow) }));
  write(LABELS.big.text, 740, 744, INK, 0.9 * shown(t, LABELS.big), 34);
  for (let i = 0; i < 8; i++) {                // each point leaves its place and is swallowed whole
    const go = E(t, at(12) + 2.6 + i * 0.12, at(12) + 3.4 + i * 0.12), [x0, y0] = spot(i), [l, n] = seat(i), [x1, y1] = pos[l][n];
    const a = data * (1 - prog(go, 0.92, 1));
    if (a <= 0) continue;
    ctx.beginPath(); ctx.arc(lerp(x0, x1, go), lerp(y0, y1, go) - 60 * Math.sin(Math.PI * go), lerp(15, 9, go), 0, TAU); glowFill(rgba(isNoise(i) ? NEG : POS, a), 14);
  }
  write(LABELS.noise.text, 540, CAP_Y, NEG, shown(t, LABELS.noise), 38);
  write(LABELS.bigger.text, 540, CAP_Y, INK, shown(t, LABELS.bigger), 38);
  const no = eob(prog(t, at(14) + 0.3, at(14) + 0.7));       // "Hoina!": a bigger model is not the answer
  if (no > 0) cross(740, 540, 120 * no, NEG, Math.min(1, no), 16);
}

function drawMore(t) {
  const b = PLOT, a0 = SCENES.more[0], calm = E(t, a0 + 1.2, a0 + 3.2);
  axes(b, 1);
  MANY.forEach(([u, v], i) => dot(b, u, v, POS, 0.85 * eob(prog(t, a0 + 0.3 + i * 0.035, a0 + 0.6 + i * 0.035)), 8));
  US.forEach((u, i) => dot(b, u, VS[i], POS, 1));
  curve(b, u => trend(u) + (1 - calm) * stray(u), 0.02, 0.98, ACC, 6, 1, 18);
  write(LABELS.fix1.text, 540, CAP_Y, ACC, shown(t, LABELS.fix1), 36);
}

function drawDrop(t) {
  const LAYERS = [4, 6, 6, 3], box = { x: 200, y: 372, w: 680, h: 380 }, STEP = 0.75, d0 = at(15) + 1.8;
  const fav0 = at(17) + 0.9, fav1 = at(17) + 2.9, FAV = [1, 2];               // one neuron everything leans on, until it is switched off too
  const leaning = win(t, fav0, fav1, 0.3, 0.2), step = Math.floor((t - d0) / STEP), into = eo(prog((t - d0) / STEP - step, 0, 0.3));
  const offAt = (l, i, s) => (l === 1 || l === 2) && s >= 0 && (hash(s * 31 + l * 7 + i) < 0.34 || (t >= fav1 && l === FAV[0] && i === FAV[1]));
  const on = (l, i) => (t >= fav0 && t < fav1 ? 1 : 1 - lerp(offAt(l, i, step - 1) ? 1 : 0, offAt(l, i, step) ? 1 : 0, into));
  const isFav = (l, i) => l === FAV[0] && i === FAV[1];
  const pos = network(box, LAYERS, 62,
    (l, i) => {
      const k = on(l, i), f = isFav(l, i) ? leaning : 0;
      return { a: lerp(0.3, 1, k), r: 21 + 9 * f, color: f > 0.01 ? ACC : LIT, fill: 0.08 + 0.2 * k + 0.5 * f, glow: 6 + 10 * k + 16 * f, w: 3 + 2 * f };
    },
    (l, i, j) => {
      const f = (isFav(l, i) || isFav(l + 1, j)) ? leaning : 0;
      return { a: lerp(0.36, 0.09, leaning) * on(l, i) * on(l + 1, j) + 0.85 * f, color: f > 0.01 ? ACC : GRID, w: 1.8 + 3 * f };
    });
  pos.forEach((col, l) => col.forEach((p, i) => cross(p[0], p[1], 10, NEG, 0.9 * (1 - on(l, i)), 4)));
  if (step >= 0 && !(t >= fav0 && t < fav1)) {               // a signal still finds its way through whichever neurons are left on
    const pick = l => { const live = pos[l].map((_, i) => i).filter(i => !offAt(l, i, step)); return pos[l][live[Math.floor(hash(step * 13 + l) * live.length)] || 0]; };
    const path = [pick(0), pick(1), pick(2), pick(3)], k = clamp(((t - d0) / STEP - step - 0.3) / 0.6) * 3, seg = Math.min(2, Math.floor(k)), u = eio(k - seg);
    if (k > 0 && k < 3) { ctx.beginPath(); ctx.arc(lerp(path[seg][0], path[seg + 1][0], u), lerp(path[seg][1], path[seg + 1][1], u), 10, 0, TAU); glowFill(rgba(ACC, 1), 22); }
  }
  write(LABELS.fix2.text, 540, CAP_Y, ACC, shown(t, LABELS.fix2), 42);
  write(LABELS.lean.text, 540, CAP_Y, ACC, shown(t, LABELS.lean), 36);
}

function drawStop(t) {
  const b = PLOT, back = E(t, at(19) + 1.0, at(19) + 2.6), where = lerp(lerp(0, BEST, E(t, at(18) + 0.6, at(18) + 3.0)), 0.04, back);
  const halted = prog(t, at(18) + 3.0, at(18) + 3.4);
  const part = lossChart(t, b, 1, halted > 0 ? where : 1);
  part(lossT, POS, 1); part(lossV, NEG, 1);
  ctx.beginPath(); ctx.moveTo(across(b, where), b.y + 4); ctx.lineTo(across(b, where), b.y + b.h);
  glowStroke(rgba(ACC, 0.95), 5, 16);
  dot(b, where, lossT(where), POS, 1, 11); dot(b, where, lossV(where), NEG, 1, 11);
  write(LABELS.halt.text, across(b, where) + 20, b.y + 24, ACC, shown(t, LABELS.halt), 38, 'left');
  write(LABELS.once.text, across(b, where) + 22, b.y + 96, INK, shown(t, LABELS.once), 38, 'left');
  write(LABELS.fix3.text, 540, CAP_Y, ACC, shown(t, LABELS.fix3), 42);
}

function drawThree(t) {
  const kinds = [[LABELS.under, flat, 70], [LABELS.right, trend, 400], [LABELS.over, rote, 730]];
  const say = at(21), lit = t < say ? [1, 0, 0] : t < say + 1.5 ? [1, 0, 0] : t < say + 2.9 ? [0, 0, 1] : [0, 1, 0];      // which one is being talked about
  const focus = t < at(20) + 1.4 ? 0 : 1;
  kinds.forEach(([l, fn, x], i) => {
    const a = shown(t, l), b = { x, y: 446, w: 280, h: 250 }, k = lerp(1, lit[i] ? 1 : 0.34, focus), color = i === 1 ? ACC : i === 0 ? LIT : NEG;
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a * k;
    ctx.beginPath(); ctx.roundRect(b.x - 16, b.y - 66, b.w + 32, b.h + 150, 24); ctx.fillStyle = rgba(PANEL, 0.7); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(color, lit[i] && focus ? 0.95 : 0.4); ctx.stroke();
    write(l.text, b.x + b.w / 2, b.y - 32, color, 1, 34, 'center', HEAVY);
    axes(b, 1, 2.5);
    US.forEach((u, n) => dot(b, u, VS[n], POS, 1, 7));
    curve(b, fn, 0.02, 0.98, color, 4.5, 1, 12);
    write(l.sub, b.x + b.w / 2, b.y + b.h + 44, INK, 0.9, 31);
    ctx.restore();
  });
  tick(652, 412, 15, ACC, eob(prog(t, say + 2.9, say + 3.3)), 6);
}

function drawRecap(t) {
  const leave = E(t, at(23) + 0.5, at(23) + 1.0);
  ctx.save(); ctx.globalAlpha *= lerp(1, 0.22, leave);
  write(LABELS.cure.text, 540, 384, INK, 0.9 * shown(t, LABELS.cure), 36);
  [LABELS.cure1, LABELS.cure2, LABELS.cure3].forEach((l, i) => {
    const a = eob(prog(t, l.a, l.a + 0.4)), y = 482 + i * 112;
    if (a <= 0) return;
    ctx.save(); ctx.translate(540, y); ctx.scale(lerp(0.8, 1, a), lerp(0.8, 1, a)); ctx.globalAlpha *= Math.min(1, a);
    ctx.beginPath(); ctx.roundRect(-330, -44, 660, 88, 22); ctx.fillStyle = rgba(PANEL, 0.86); ctx.fill(); glowStroke(rgba(ACC, 0.9), 3, 12);
    write(String(i + 1), -280, 2, ACC, 1, 44, 'center', HEAVY);
    write(l.text, -228, 2, INK, 1, 38, 'left', HEAVY);
    tick(270, 0, 18, ACC, 1, 6);
    ctx.restore();
  });
  ctx.restore();
  const card = eob(prog(t, LABELS.sheet.a, LABELS.sheet.a + 0.45));       // Bahun's SLC result: failed three times
  if (card > 0) {
    ctx.save(); ctx.translate(540, 590); ctx.rotate(rad(-4)); ctx.scale(lerp(0.7, 1, card), lerp(0.7, 1, card)); ctx.globalAlpha *= Math.min(1, card);
    ctx.beginPath(); ctx.roundRect(-270, -200, 540, 400, 22); ctx.fillStyle = rgba(INK, 0.96); ctx.fill();
    write('SLC', 0, -138, PANEL, 1, 64, 'center', HEAVY);
    ctx.beginPath(); ctx.moveTo(-220, -92); ctx.lineTo(220, -92); ctx.lineWidth = 3; ctx.strokeStyle = rgba(PANEL, 0.5); ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const y = -34 + i * 82, hit = prog(t, LABELS.sheet.a + 0.7 + i * 0.45, LABELS.sheet.a + 0.95 + i * 0.45), s = 1 + (1 - eob(hit)) * 0.8;
      write(`${i + 1}`, -190, y, PANEL, 0.75, 40, 'center', HEAVY);
      if (hit <= 0) continue;
      ctx.save(); ctx.translate(40, y); ctx.rotate(rad(i % 2 ? 3 : -3)); ctx.scale(s, s);
      ctx.beginPath(); ctx.roundRect(-150, -32, 300, 64, 12); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(214,30,60,' + hit.toFixed(3) + ')'; ctx.stroke();
      ctx.font = HEAVY.replace('%', 46); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = 'rgba(214,30,60,' + hit.toFixed(3) + ')'; ctx.fillText('FAIL', 0, 3);
      ctx.restore();
    }
    ctx.restore();
  }
}

const DRAW = { score: drawScore, fit: drawFit, loss: drawLoss, why: drawWhy, more: drawMore, drop: drawDrop, stop: drawStop, three: drawThree, recap: drawRecap };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Overfitting</b> k ho?');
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
    title.style.transform = `translateY(${(big * 232).toFixed(2)}px) scale(${(1 + big * 0.35).toFixed(4)})`;
  });
}

window.Kit.start({
  duration: DURATION,
  ready: footage(0, 0),
  music: { file: '../../assets/music/bahun-ko-khasi-bgm.m4a', start: 0, volume: 0.36 },
  meta: { title: 'Overfitting k ho?', topic: 'Overfitting in neural networks', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Overfitting k ho?', data: { english: 'What is overfitting?' } },
    ...LINES.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).flatMap(l => [
      { kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } },
      ...(l.sub ? [{ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.sub, data: { english: l.subEnglish } }] : []),
    ]),
  ],
  render,
});
})();
