/* Dropout k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining dropout: during training a random
   share of the neurons is switched off at every step, so none can lean on another and the model
   overfits less; at test time every neuron is back on, with the outputs scaled to match.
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
   before ends. Muji is sure of himself and wrong twice, Sere explains it with a benched star player,
   Bahun brings his own wrong idea, and Sarki puts each one right, loses it once, and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, dropout k ho? Model ma sunxu, malai ta thaha xa.', 'Hey Sere, what is dropout? I hear it a lot with models, and I know it, of course.', 1],
  ['sere', 'Training ma neuron random off garne trick ho. Muji lai thaha xa re, kina garxan bhan ta Muji.', 'It is the trick of switching neurons off at random during training. Muji knows why, apparently: tell us, Muji.', 1],
  ['muji', 'Sajilo! Neuron off garyo bhane network bigrinxa. Tyo ta bug ho, kasaile jaanaji gardaina.', 'Easy! Switch neurons off and the network breaks. That is a bug, nobody does it on purpose.', 1],
  ['sarki', 'Hoina! Dropout jaanaji garinxa. Har training step ma kehi neuron random off hunxan, jastai aadha.', 'No! Dropout is done on purpose. At every training step some neurons go off at random, say half of them.', 2],
  ['sarki', 'Tesaile kunai neuron arko ma bharpardaina. Sabai le afai sikxan, ani model naya data ma ramro chalxa.', 'So no neuron can lean on another. Each learns on its own, and the model does well on new data.', 0],
  ['muji', 'Off garda kasari ramro hunxa? Sere, yo ta ulto kura bhayena?', 'How does switching off make it better? Sere, isn\'t that backwards?', 1],
  ['sere', 'Cricket team jastai. Star player lai bench ma rakhyo bhane aru sabai le khelna sikxan.', 'Like a cricket team. Bench the star player and everyone else learns to play.', 1],
  ['sarki', 'Tei ho. Ekai neuron ma bharpardaina, tesaile ghokne kam ghatxa. Overfitting kam hunxa.', 'Exactly. Nothing leans on one neuron, so there is less cramming. Overfitting goes down.', 1],
  ['bahun', 'Tesobhaye test garda pani neuron off garnu paryo ni. Prediction ma pani random off garne.', 'Then switch neurons off at test time too. Switch them off at random in predictions as well.', 1],
  ['sarki', 'K bakwas! Test time ma sabai neuron on hunxan! Dropout training ma matra. Output milauna scale garinxa, natra prediction pharak aauxa!', 'What rubbish! At test time every neuron is on! Dropout is for training only. The outputs are scaled to match, or else the predictions would come out different!', 2],
  ['sere', 'Muji ko dropout bug ho wala kura yaad xa? Muji ko dimag ma ta sadhai sabai neuron off.', 'Remember Muji calling dropout a bug? In Muji\'s brain every neuron is always off.', 1],
  ['muji', 'Ma ta test lidai thiye. Bug wala idea ta Sere ko ho.', 'I was only testing you. The bug idea was Sere\'s.', 1],
  ['bahun', 'Sere lai kina? Afu ta dropout bina ko model, ghokera matra pass hunxas!', 'Why Sere? You are a model without dropout: you only pass by cramming!', 1],
  ['sarki', 'Interview tip: dropout training ma matra, test ma sabai on, overfitting ghatauxa. Muji, tero dropout ta sadhai sau pratishat.', 'Interview tip: dropout is for training only, all on at test time, and it cuts overfitting. Muji, your dropout is always one hundred percent.', 1],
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
   The numbers are examples. */
const SCENES = {
  net: [T0, at(4)],                            // the question, then a small network
  bug: [at(4), at(5)],                         // Muji's idea: switching neurons off breaks it
  drop: [at(5), at(6)],                        // each training step, a different random half goes off
  lean: [at(6), at(7)],                        // so no neuron leans on another, and new data goes well
  team: [at(7), at(9)],                        // how can that help? The star player on the bench
  overfit: [at(9), at(10)],                    // less cramming: training and new-data scores close together
  test: [at(10), at(12)],                      // off at test time too? No: all on, outputs scaled
  blame: [at(12), at(15)],                     // Muji's brain, his "only testing", and whose idea it was
  tip: [at(15), DURATION],                     // the interview tip
};
const LX = [210, 430, 650, 870], LN = [3, 4, 4, 2], NY = (l, i) => 570 + (i - (LN[l] - 1) / 2) * 92;
const HIDDEN = (l) => l === 1 || l === 2;
/* which hidden neurons are off at training step k: about half of them, a different half each step */
const offAt = (k, l, i) => HIDDEN(l) && hash(k * 31 + l * 7 + i * 3 + 1) < 0.5;
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'dropout?', english: 'Dropout?' },
  layers: { a: at(3) + 0.6, b: at(4), text: 'neural network: neuron haru', english: 'A neural network: its neurons' },
  randomOff: { a: at(3) + 3.0, b: at(4), text: 'training ma random off', english: 'Switched off at random in training' },
  broken: { a: at(4) + 0.4, b: at(5), text: 'off = network bigryo? bug?', english: 'Off means broken? A bug?' },
  onPurpose: { a: at(5) + 0.4, b: at(6), text: 'jaanaji: har step ma random aadha off', english: 'On purpose: a random half off at every step' },
  rate: { a: at(5) + 1.0, b: at(6), text: 'p = 0.5', english: 'Dropout rate 0.5' },
  leanOn: { a: at(6) + 0.4, b: at(7), text: 'B ko bharma A', english: 'A leans on B' },
  alone: { a: at(6) + 2.6, b: at(7), text: 'B off → A afai sikxa', english: 'B is off, so A learns on its own' },
  newData: { a: at(6) + 4.6, b: at(7), text: 'naya data ma ramro', english: 'Better on new data' },
  backwards: { a: at(7) + 0.4, b: at(8), text: 'off garda ramro?', english: 'Better by switching off?' },
  bench: { a: at(8) + 0.4, b: at(9), text: 'star player: bench ma', english: 'The star player on the bench' },
  rest: { a: at(8) + 1.6, b: at(9), text: 'aru sabai le khelna sikxan', english: 'Everyone else learns to play' },
  noDrop: { a: at(9) + 0.4, b: at(10), text: 'dropout bina', english: 'Without dropout' },
  withDrop: { a: at(9) + 1.6, b: at(10), text: 'dropout sanga', english: 'With dropout' },
  gap: { a: at(9) + 3.2, b: at(10), text: 'ghokne kam = overfitting kam', english: 'Less cramming, less overfitting' },
  testOff: { a: at(10) + 0.4, b: at(11) + 0.3, text: 'test ma pani off?', english: 'Off at test time too?' },
  flicker: { a: at(10) + 1.4, b: at(11) + 0.3, text: 'answer: 0.71, 0.38, 0.90 ...', english: 'A different answer every time' },
  allOn: { a: at(11) + 1.4, b: at(11) + 3.3, text: 'test: sabai neuron on', english: 'At test time every neuron is on' },
  scaled: { a: at(11) + 3.6, b: at(12), text: 'output scale garera milau', english: 'Outputs scaled to match' },
  same: { a: at(11) + 5.4, b: at(12), text: 'answer: 0.80, 0.80, 0.80', english: 'The same answer every time' },
  brain: { a: at(12) + 0.4, b: at(15), text: 'Muji ko dimag: sabai off', english: 'Muji\'s brain: every neuron off' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(13) + 2.0, b: at(15), text: 'bug idea: Sere ko?', english: 'The bug idea: Sere\'s?' },
  muji: { a: at(14) + 0.6, b: at(15), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  s1: { a: at(15) + 1.2, b: DURATION, text: 'training ma matra', english: 'Training only' },
  s2: { a: at(15) + 2.6, b: DURATION, text: 'test ma sabai on', english: 'All on at test time' },
  s3: { a: at(15) + 4.2, b: DURATION, text: 'overfitting ghatauxa', english: 'It cuts overfitting' },
  hundred: { a: at(15) + 6.2, b: DURATION, text: 'Muji ko dropout: 100%', english: 'Muji\'s dropout: 100 percent' },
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

/* The network: every neuron and every link. off(l, i) gives how far neuron i of layer l is switched
   off (0 on, 1 off); a link to or from a neuron that is off fades out with it. */
function dnet(t, a, { off = () => 0, color = () => LIT, linkColor = () => INK, glow = () => 0 } = {}) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  for (let l = 0; l < 3; l++) for (let i = 0; i < LN[l]; i++) for (let j = 0; j < LN[l + 1]; j++) {
    const k = 1 - Math.max(off(l, i), off(l + 1, j));
    ctx.beginPath(); ctx.moveTo(LX[l], NY(l, i)); ctx.lineTo(LX[l + 1], NY(l + 1, j));
    ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(linkColor(l, i, j), 0.08 + 0.32 * k); ctx.stroke();
  }
  for (let l = 0; l < 4; l++) for (let i = 0; i < LN[l]; i++) {
    const x = LX[l], y = NY(l, i), o = off(l, i), g = glow(l, i);
    ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill();
    if (g > 0) { ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); glowFill(rgba(color(l, i), 0.6 * g), 18); }
    ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = rgba(o > 0.5 ? INK : color(l, i), 0.9 - 0.65 * o); ctx.stroke();
    if (o > 0) cross(x, y, 15, NEG, o, 4);
  }
  ctx.restore();
}
/* the training step at time t, counting from t0 every `every` seconds */
const stepAt = (t, t0, every = 0.9) => Math.max(0, Math.floor((t - t0) / every));

function drawNet(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 80, 'center', HEAVY);
  const a = shown(t, LABELS.layers), r = shown(t, LABELS.randomOff);
  const k = stepAt(t, LABELS.randomOff.a);
  dnet(t, a, { off: (l, i) => (r > 0 && offAt(k, l, i) ? r : 0), glow: () => 0.3 });
  write(LABELS.layers.text, 540, 384, INK, a, 30, 'center', HEAVY);
  write(LABELS.randomOff.text, 540, CAP_Y, ACC, r, 38);
}

function drawBug(t) {
  const a = shown(t, LABELS.broken), k = E(t, LABELS.broken.a + 0.4, LABELS.broken.a + 1.4);
  // Muji's picture: neurons go off and the whole thing turns red and "breaks"
  dnet(t, 1, { off: (l, i) => (HIDDEN(l) && (i % 2 === 0) ? k : 0), color: () => (k > 0.5 ? NEG : LIT), linkColor: () => (k > 0.5 ? NEG : INK) });
  chip('ERROR?', 540, 384, NEG, a * pop(t, LABELS.broken.a + 1.4), 30);
  write(LABELS.broken.text, 540, CAP_Y, INK, a, 38);
}

function drawDrop(t) {
  const k = stepAt(t, at(5) + 1.0, 1.0);
  const on = t > at(5) + 1.0;
  dnet(t, 1, { off: (l, i) => (on && offAt(k + 5, l, i) ? 1 : 0), color: () => POS, glow: (l, i) => (on && !offAt(k + 5, l, i) ? 0.35 : 0) });
  if (on) chip(`training step ${k + 1}`, 330, 384, POS, 1, 26);
  chip(LABELS.rate.text, 780, 384, ACC, shown(t, LABELS.rate), 26);
  write(LABELS.onPurpose.text, 540, CAP_Y, POS, shown(t, LABELS.onPurpose), 32);
}

function drawLean(t) {
  // two neurons: A leans on B; then B is off and A learns for itself
  const a = shown(t, { a: at(6) + 0.1, b: at(7) }), bOff = E(t, LABELS.alone.a, LABELS.alone.a + 0.6);
  if (a > 0) {
    const ax = 360, bx = 720, y = 540;
    [[ax, 'A'], [bx, 'B']].forEach(([x, n], i) => {
      const o = i === 1 ? bOff : 0;
      ctx.beginPath(); ctx.arc(x, y, 56, 0, TAU); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill();
      if (i === 0 && bOff > 0) { ctx.beginPath(); ctx.arc(x, y, 56, 0, TAU); glowFill(rgba(POS, 0.55 * bOff * a), 24); }
      ctx.beginPath(); ctx.arc(x, y, 56, 0, TAU); ctx.lineWidth = 4; ctx.strokeStyle = rgba(i === 0 ? POS : LIT, (0.9 - 0.6 * o) * a); ctx.stroke();
      write(n, x, y + 2, INK, a * (1 - 0.6 * o), 40, 'center', HEAVY);
      if (o > 0) cross(x, y, 36, NEG, o * a, 6);
    });
    arrow(430, y, 650, y, ACC, shown(t, LABELS.leanOn) * (1 - bOff), 1, 4);
    write(LABELS.leanOn.text, 540, y - 50, ACC, shown(t, LABELS.leanOn) * (1 - bOff), 26);
    write(LABELS.alone.text, 540, y + 110, POS, shown(t, LABELS.alone), 28);
  }
  chip(LABELS.newData.text, 540, 384, POS, shown(t, LABELS.newData), 28);
  write('kohi kohi ma bharpardaina', 540, CAP_Y, INK, shown(t, { a: at(6) + 0.6, b: at(7) }), 34);
}

function drawTeam(t) {
  const q = shown(t, LABELS.backwards);
  dnet(t, q * 0.6, { off: (l, i) => (offAt(3, l, i) ? 1 : 0) });
  write(LABELS.backwards.text, 540, CAP_Y, INK, q, 40);
  const a = shown(t, LABELS.bench);
  if (a <= 0) return;
  // the star on the bench, and the rest of the team getting better
  chip('STAR', 200, 470, ACC, a, 28);
  write(LABELS.bench.text, 200, 540, ACC, a, 22);
  const k = E(t, LABELS.rest.a, LABELS.rest.a + 2.4);
  ['bowler', 'fielder', 'keeper', 'opener'].forEach((n, i) => {
    const y = 440 + i * 74, v = 0.25 + 0.45 * k * (0.7 + 0.3 * hash(i + 2));
    write(n, 470, y, INK, a, 26, 'right', HEAVY);
    ctx.beginPath(); ctx.roundRect(490, y - 18, 460 * v, 36, 8); ctx.fillStyle = rgba(POS, 0.85 * a); ctx.fill();
  });
  write(LABELS.rest.text, 540, CAP_Y, POS, shown(t, LABELS.rest), 36);
}

function drawOverfit(t) {
  // training and new-data scores, without dropout and with it
  const groups = [[LABELS.noDrop, 0.99, 0.62, 300], [LABELS.withDrop, 0.93, 0.88, 760]];
  groups.forEach(([l, tr, nw, x]) => {
    const a = shown(t, l), k = E(t, l.a + 0.2, l.a + 1.2);
    if (a <= 0) return;
    write(l.text, x, 400, INK, a, 30, 'center', HEAVY);
    [[tr, 'training', LIT], [nw, 'naya data', l === LABELS.noDrop ? NEG : POS]].forEach(([v, n, c], i) => {
      const bx = x - 80 + i * 160, h = 230 * v * k;
      ctx.beginPath(); ctx.roundRect(bx - 45, 720 - h, 90, h, 8); ctx.fillStyle = rgba(c, 0.85 * a); ctx.fill();
      write(`${Math.round(v * 100 * k)}%`, bx, 700 - h, INK, a, 24, 'center', HEAVY);
      write(n, bx, 750, INK, a, 20);
    });
  });
  write(LABELS.gap.text, 540, CAP_Y, ACC, shown(t, LABELS.gap), 36);
}

function drawTest(t) {
  const q = shown(t, LABELS.testOff), fl = shown(t, LABELS.flicker);
  const k = stepAt(t, LABELS.flicker.a, 0.5);
  const on = t >= LABELS.allOn.a ? prog(t, LABELS.allOn.a, LABELS.allOn.a + 0.3) : 0;
  dnet(t, 1, {
    off: (l, i) => (on > 0 ? 0 : (fl > 0 && offAt(k + 11, l, i) ? 1 : 0)),
    color: () => (on > 0 ? POS : LIT), glow: () => on * 0.4,
  });
  write(LABELS.testOff.text, 540, CAP_Y, INK, q, 40);
  chip(LABELS.flicker.text, 540, 384, NEG, fl, 24);
  write(LABELS.allOn.text, 540, CAP_Y, POS, shown(t, LABELS.allOn), 40);
  write(LABELS.scaled.text, 540, CAP_Y, ACC, shown(t, LABELS.scaled), 36);
  chip(LABELS.same.text, 540, 384, POS, shown(t, LABELS.same), 24);
}

function drawBlame(t) {
  const a = shown(t, LABELS.brain);
  if (a > 0) {                                 // Muji's brain: a network with every neuron off
    ctx.save(); ctx.translate(320, 560); ctx.scale(0.62, 0.62); ctx.translate(-540, -570);
    dnet(t, a, { off: () => 1 });
    ctx.restore();
    write(LABELS.brain.text, 320, 730, NEG, a, 24);
  }
  chip(LABELS.testing.text, 790, 440, ACC, shown(t, LABELS.testing), 26);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Sere, and comes back to Muji
    write(LABELS.whose.text, 790, 540, INK, wh, 24);
    const back = E(t, at(14) + 0.2, at(14) + 1.2);
    arrow(790, 580, lerp(720, 860, back), 670, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Sere', 720, 706, INK, wh * (1 - back * 0.5) * 0.9, 28);
    cross(720, 706, 34, NEG, wh * pop(t, at(14) + 0.1), 5);
    write(LABELS.muji.text, 860, 706, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [LABELS.s1, LABELS.s2, LABELS.s3].forEach((l, i) => {
    chip(`${i + 1}. ${l.text}`, 540, 480 + i * 74, i === 1 ? NEG : POS, pop(t, l.a), 28);
  });
  const z = shown(t, LABELS.hundred);
  if (z > 0) {
    ctx.beginPath(); ctx.roundRect(310, 716, 460, 64, 16); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * z); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.hundred.text, 540, 748, NEG, z, 28, 'center', HEAVY);
  }
}

const DRAW = { net: drawNet, bug: drawBug, drop: drawDrop, lean: drawLean, team: drawTeam, overfit: drawOverfit, test: drawTest, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Dropout</b> k ho?');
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
  meta: { title: 'Dropout k ho?', topic: 'Dropout', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Dropout k ho?', data: { english: 'What is dropout?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
