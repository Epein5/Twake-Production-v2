/* Backpropagation k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining backpropagation: nobody hands the
   network its weights; it guesses, measures the error, and sends the error backwards layer by layer
   (the chain rule), so each weight changes by its share of the blame, like a lost cricket match.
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
   before ends. Muji is sure of himself and wrong twice, Sere explains blame with a lost cricket match,
   Bahun brings his own wrong idea, and Sarki puts each one right, loses it once, and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, neural network le kasari sikxa? Malai ta thaha xa.', 'Hey Sere, how does a neural network learn? I know, of course.', 1],
  ['sere', 'Backpropagation le sikxa. Muji lai thaha xa re, kasari bhan ta Muji.', 'It learns by backpropagation. Muji knows how, apparently: tell us, Muji.', 1],
  ['muji', 'Sajilo! Teacher le sahi weight bhandinxa, network le copy garxa.', 'Easy! A teacher tells it the right weights and the network copies them.', 1],
  ['sarki', 'Hoina! Kasaile sahi weight thaha paudaina. Network le guess garxa, ani output ra sahi answer ko farak error ho.', 'No! Nobody knows the right weights. The network guesses, and the gap between its output and the right answer is the error.', 2],
  ['sarki', 'Tyo error layer layer garera pachhadi pathauxa. Har weight lai jati dosh, teti milauxa.', 'That error is sent backwards, layer by layer. Each weight is adjusted by how much of the blame is its.', 0],
  ['muji', 'Dosh? Sere, weight ko ni dosh hunxa ra?', 'Blame? Sere, can a weight be to blame?', 1],
  ['sere', 'Hunxa ni. Cricket haryo bhane bowler, fielder, captain sabai ko alik alik dosh. Muji ko sabai bhanda badhi.', 'Sure. Lose a cricket match and the bowler, the fielders and the captain all share a bit of the blame. Muji the most.', 1],
  ['sarki', 'Tei ho. Jun weight le error badhi banayo, tyo badhi milxa. Kam dosh vako alikati matra.', 'Exactly. The weight that made more of the error gets changed more. The one with less blame, only a little.', 1],
  ['bahun', 'Dosh ta antim layer ko matra ho. Aghi ko layer lai kina chalaune?', 'The blame is the last layer\'s alone. Why touch the layers before it?', 1],
  ['sarki', 'K bakwas! Antim layer lai input aghi ko layer le dinxa! Chain rule le error lai layer layer pachhadi lagxa, sabai weight samma. Tesaile ta naam backpropagation!', 'What rubbish! The last layer\'s input comes from the layer before it! The chain rule carries the error back layer by layer, all the way to every weight. That is why it is called backpropagation!', 2],
  ['sere', 'Muji ko teacher le weight bhandinxa wala kura yaad xa? Muji lai ta teacher le nai chhodisakyo.', 'Remember Muji\'s teacher who tells the weights? Muji\'s own teacher gave up on him long ago.', 1],
  ['muji', 'Ma ta test lidai thiye. Teacher wala idea Sarki ko ho.', 'I was only testing you. The teacher idea was Sarki\'s.', 1],
  ['bahun', 'Sarki lai kina? Afu ta error pachhadi napathaune network, galti bata kahile sikdaina!', 'Why Sarki? You are a network that never sends its error back: you never learn from your mistakes!', 1],
  ['sarki', 'Interview tip: forward pass, loss, backward pass ma chain rule le gradient, ani weight update. Muji, tero gradient ta sadhai zero.', 'Interview tip: forward pass, loss, then a backward pass where the chain rule gives the gradients, then update the weights. Muji, your gradient is always zero.', 1],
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
  net: [T0, at(4)],                            // the question, then a small network and its weights
  teacher: [at(4), at(5)],                     // Muji's idea: a teacher hands over the right weights
  forward: [at(5), at(6)],                     // nobody knows them: guess, compare with the answer, the gap is the error
  backward: [at(6), at(7)],                    // the error goes back layer by layer; each weight changes by its blame
  cricket: [at(7), at(9)],                     // can a weight be to blame? The lost cricket match
  share: [at(9), at(10)],                      // more blame, bigger change
  chain: [at(10), at(12)],                     // only the last layer? No: the chain rule carries it all the way back
  blame: [at(12), at(15)],                     // Muji's teacher, his "only testing", and whose idea it was
  tip: [at(15), DURATION],                     // the interview tip
};
const LX = [210, 430, 650, 870], LN = [2, 3, 3, 1], NY = (l, i) => 570 + (i - (LN[l] - 1) / 2) * 110;
const EDGES = [];
for (let l = 0; l < 3; l++) for (let i = 0; i < LN[l]; i++) for (let j = 0; j < LN[l + 1]; j++) EDGES.push({ l, i, j, w: hash(EDGES.length * 7 + 3), blame: hash(EDGES.length * 11 + 5) });
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'network kasari sikxa?', english: 'How does a network learn?' },
  layers: { a: at(3) + 0.6, b: at(5), text: 'input → hidden → output', english: 'Input, hidden layers, output' },
  weights: { a: at(3) + 2.4, b: at(4), text: 'har link ma weight', english: 'A weight on every link' },
  teach: { a: at(4) + 0.4, b: at(5) + 0.3, text: 'teacher le sahi weight dinxa?', english: 'A teacher gives the right weights?' },
  guess: { a: at(5) + 0.8, b: at(6), text: 'guess: 0.30', english: 'The network\'s guess: 0.30' },
  truth: { a: at(5) + 2.4, b: at(6), text: 'sahi: 1.00', english: 'The right answer: 1.00' },
  err: { a: at(5) + 4.0, b: at(7), text: 'error = 0.70', english: 'The error: 0.70' },
  backL: { a: at(6) + 0.4, b: at(6) + 2.3, text: 'error pachhadi, layer layer', english: 'The error goes back, layer by layer' },
  byBlame: { a: at(6) + 2.6, b: at(7), text: 'jati dosh, teti milau', english: 'Change each weight by its share of the blame' },
  weightBlame: { a: at(7) + 0.4, b: at(8), text: 'weight ko dosh?', english: 'Can a weight be to blame?' },
  lost: { a: at(8) + 0.4, b: at(9), text: 'Twake XI haryo', english: 'Twake XI lost' },
  players: { a: at(8) + 1.2, b: at(9), text: 'bowler, fielder, captain, Muji', english: 'Each player\'s share of the blame' },
  bigChange: { a: at(9) + 0.8, b: at(10), text: 'badhi dosh: 0.80 → 0.52', english: 'More blame: a big change' },
  smallChange: { a: at(9) + 2.4, b: at(10), text: 'kam dosh: 0.10 → 0.09', english: 'Less blame: a small change' },
  lastOnly: { a: at(10) + 0.4, b: at(11) + 0.3, text: 'antim layer matra?', english: 'Only the last layer?' },
  chainL: { a: at(11) + 1.2, b: at(12), text: 'chain rule', english: 'The chain rule' },
  formula: { a: at(11) + 2.6, b: at(11) + 4.7, text: 'yo weight ko dosh = pachhadi ko dosh × yo link', english: 'A weight\'s blame = the blame behind it × this link' },
  allWay: { a: at(11) + 5.0, b: at(12), text: 'sabai weight samma: BACKpropagation', english: 'All the way back to every weight: backpropagation' },
  gaveUp: { a: at(12) + 0.4, b: at(15), text: 'teacher le Muji lai chhodyo', english: 'The teacher gave up on Muji' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(13) + 2.2, b: at(15), text: 'teacher idea: Sarki ko?', english: 'The teacher idea: Sarki\'s?' },
  muji: { a: at(14) + 0.6, b: at(15), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  s1: { a: at(15) + 1.2, b: DURATION, text: 'forward pass', english: 'Forward pass' },
  s2: { a: at(15) + 1.8, b: DURATION, text: 'loss', english: 'Loss' },
  s3: { a: at(15) + 2.4, b: DURATION, text: 'backward: chain rule', english: 'Backward pass: the chain rule' },
  s4: { a: at(15) + 3.0, b: DURATION, text: 'weight update', english: 'Weight update' },
  zero: { a: at(15) + 6.4, b: DURATION, text: 'Muji ko gradient: 0', english: 'Muji\'s gradient: zero' },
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

/* The network: nodes in four layers, a link for every pair. `edgeColor(e)` and `edgeWidth(e)` style each link;
   `pulse(l)` lights layer l's nodes. */
function network(t, a, { edgeColor = () => INK, edgeAlpha = () => 0.35, edgeWidth = () => 2.5, nodeColor = () => LIT, lit = () => 0 } = {}) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  EDGES.forEach(e => {
    ctx.beginPath(); ctx.moveTo(LX[e.l], NY(e.l, e.i)); ctx.lineTo(LX[e.l + 1], NY(e.l + 1, e.j));
    ctx.lineWidth = edgeWidth(e); ctx.strokeStyle = rgba(edgeColor(e), edgeAlpha(e)); ctx.stroke();
  });
  for (let l = 0; l < 4; l++) for (let i = 0; i < LN[l]; i++) {
    const g = lit(l);
    ctx.beginPath(); ctx.arc(LX[l], NY(l, i), 26, 0, TAU); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill();
    if (g > 0) { ctx.beginPath(); ctx.arc(LX[l], NY(l, i), 26, 0, TAU); glowFill(rgba(nodeColor(l), 0.6 * g), 18); }
    ctx.beginPath(); ctx.arc(LX[l], NY(l, i), 26, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = rgba(nodeColor(l), 0.9); ctx.stroke();
  }
  ctx.restore();
}

function drawNet(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 54, 'center', HEAVY);
  const a = shown(t, LABELS.layers);
  network(t, a, { edgeAlpha: e => 0.35 * prog(t, LABELS.layers.a + 0.5 + e.l * 0.3, LABELS.layers.a + 1.0 + e.l * 0.3) });
  write(LABELS.layers.text, 540, 384, INK, a, 30, 'center', HEAVY);
  const w = shown(t, LABELS.weights);
  if (w > 0) EDGES.filter((_, k) => k % 4 === 0).forEach(e => {
    const x = (LX[e.l] + LX[e.l + 1]) / 2, y = (NY(e.l, e.i) + NY(e.l + 1, e.j)) / 2;
    write('w?', x, y - 14, ACC, w, 22, 'center', HEAVY);
  });
  write(LABELS.weights.text, 540, CAP_Y, ACC, w, 38);
}

function drawTeacher(t) {
  const a = shown(t, LABELS.teach);
  network(t, 1);
  if (a > 0) {                                 // a teacher handing out the "right" weights
    chip('teacher', 540, 384, LIT, a, 30);
    EDGES.filter((_, k) => k % 5 === 1).forEach((e, n) => {
      const k = E(t, LABELS.teach.a + 0.6 + n * 0.3, LABELS.teach.a + 1.2 + n * 0.3);
      const x = lerp(540, (LX[e.l] + LX[e.l + 1]) / 2, k), y = lerp(420, (NY(e.l, e.i) + NY(e.l + 1, e.j)) / 2, k);
      if (k > 0) chip(`w=${e.w.toFixed(2)}`, x, y, LIT, a * Math.min(1, k * 2), 16);
    });
  }
  write(LABELS.teach.text, 540, CAP_Y, INK, a, 38);
}

function drawForward(t) {
  const no = pop(t, at(5) + 0.1) * (1 - prog(t, at(5) + 0.5, at(5) + 0.8));
  // a forward pass: the input lights up, then each layer in turn, out to a guess
  const k = (t - at(5) - 0.2) / 0.5;
  network(t, 1, { lit: l => clamp(k - l, 0, 1) * (1 - clamp(k - l - 2, 0, 1) * 0.6), nodeColor: () => POS });
  if (no > 0) { chip('teacher', 540, 384, LIT, no, 30); cross(540, 384, 50 * no, NEG, no, 8); }
  write(LABELS.guess.text, 960, 520, POS, shown(t, LABELS.guess), 28, 'center', HEAVY);
  write(LABELS.truth.text, 960, 620, ACC, shown(t, LABELS.truth), 28, 'center', HEAVY);
  const e = shown(t, LABELS.err);
  if (e > 0) chip(LABELS.err.text, 540, 384, NEG, e, 30);
  write('kasaile sahi weight thaha paudaina', 540, CAP_Y, INK, shown(t, { a: at(5) + 0.4, b: at(6) }), 34);
}

function drawBackward(t) {
  chip(LABELS.err.text, 540, 384, NEG, shown(t, LABELS.err), 30);
  // a red wave running from the output back to the input; each link it passes glows by its blame
  const wave = (t - LABELS.backL.a) / 0.8;
  network(t, 1, {
    edgeColor: e => (wave > 3 - e.l ? NEG : INK),
    edgeAlpha: e => (wave > 3 - e.l ? 0.25 + 0.7 * e.blame : 0.3),
    edgeWidth: e => (t > LABELS.byBlame.a && wave > 3 - e.l ? 1.5 + 9 * e.blame : 2.5),
    lit: l => clamp(wave - (3 - l), 0, 1) * (1 - clamp(wave - (3 - l) - 1, 0, 1) * 0.7), nodeColor: () => NEG,
  });
  write(LABELS.backL.text, 540, CAP_Y, NEG, shown(t, LABELS.backL), 38);
  write(LABELS.byBlame.text, 540, CAP_Y, ACC, shown(t, LABELS.byBlame), 40);
}

function drawCricket(t) {
  const q = shown(t, LABELS.weightBlame);
  network(t, q * (1 - shown(t, LABELS.lost)));
  write(LABELS.weightBlame.text, 540, CAP_Y, INK, q * (1 - shown(t, LABELS.lost)), 40);
  const a = shown(t, LABELS.lost);
  if (a <= 0) return;
  // the scoreboard after a lost match, and each player's share of the blame
  chip(LABELS.lost.text, 540, 384, NEG, a, 32);
  [['bowler', 0.22], ['fielder', 0.15], ['captain', 0.18], ['Muji', 0.45]].forEach(([n, v], i) => {
    const y = 470 + i * 80, k = E(t, LABELS.players.a + i * 0.4, LABELS.players.a + 0.9 + i * 0.4);
    write(n, 330, y, n === 'Muji' ? NEG : INK, a, 32, 'right', HEAVY);
    ctx.beginPath(); ctx.roundRect(360, y - 20, 1000 * v * k, 40, 8); ctx.fillStyle = rgba(n === 'Muji' ? NEG : ACC, 0.85 * a); ctx.fill();
    write(`${Math.round(v * 100 * k)}%`, 370 + 1000 * v * k, y, INK, a * k, 26, 'left');
  });
  write('dosh sabai ma bandinxa', 540, CAP_Y, ACC, shown(t, { a: LABELS.players.a + 1.0, b: at(9) }), 38);
}

function drawShare(t) {
  network(t, 1, { edgeColor: e => (e === EDGES[4] ? NEG : e === EDGES[9] ? POS : INK), edgeAlpha: e => (e === EDGES[4] || e === EDGES[9] ? 0.95 : 0.25), edgeWidth: e => (e === EDGES[4] ? 9 : e === EDGES[9] ? 3 : 2) });
  const hi = (e, l, color, y) => {             // a label next to one link, showing its old and new weight
    const x = (LX[e.l] + LX[e.l + 1]) / 2;
    chip(l.text, x, y, color, shown(t, l), 24);
  };
  hi(EDGES[4], LABELS.bigChange, NEG, 400);
  hi(EDGES[9], LABELS.smallChange, POS, 760);
  write('badhi dosh, badhi change', 540, CAP_Y, ACC, shown(t, { a: at(9) + 0.4, b: at(10) }), 38);
}

function drawChain(t) {
  const q = shown(t, LABELS.lastOnly);
  const back = (t - LABELS.chainL.a) / 0.9;
  network(t, 1, {
    edgeColor: e => (e.l === 2 || (t > LABELS.chainL.a && back > 2 - e.l) ? NEG : INK),
    edgeAlpha: e => (e.l === 2 ? 0.9 : t > LABELS.chainL.a && back > 2 - e.l ? 0.8 : 0.2),
    edgeWidth: e => (e.l === 2 || (t > LABELS.chainL.a && back > 2 - e.l) ? 4 : 2),
  });
  write(LABELS.lastOnly.text, 540, CAP_Y, INK, q, 40);
  const no = pop(t, at(11) + 0.1) * (1 - prog(t, at(11) + 0.8, at(11) + 1.1));
  if (no > 0) cross(LX[2] + 110, 570, 50 * no, NEG, no, 8);
  chip(LABELS.chainL.text, 540, 384, NEG, shown(t, LABELS.chainL), 30);
  write(LABELS.formula.text, 540, CAP_Y, ACC, shown(t, LABELS.formula), 28);
  write(LABELS.allWay.text, 540, CAP_Y, NEG, shown(t, LABELS.allWay), 32);
}

function drawBlame(t) {
  const a = shown(t, LABELS.gaveUp);
  if (a > 0) {                                 // the teacher walking off
    const off = E(t, LABELS.gaveUp.a + 0.6, LABELS.gaveUp.a + 2.6);
    chip('teacher', lerp(320, 80, off), 470, LIT, a * (1 - off * 0.8), 30);
    chip('Muji', 320, 600, NEG, a, 30);
    write(LABELS.gaveUp.text, 320, 700, NEG, a, 26);
  }
  chip(LABELS.testing.text, 790, 440, ACC, shown(t, LABELS.testing), 26);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Sarki, and comes back to Muji
    write(LABELS.whose.text, 790, 560, INK, wh, 26);
    const back = E(t, at(14) + 0.2, at(14) + 1.2);
    arrow(790, 600, lerp(720, 860, back), 690, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Sarki', 720, 726, INK, wh * (1 - back * 0.5) * 0.9, 28);
    cross(720, 726, 34, NEG, wh * pop(t, at(14) + 0.1), 5);
    write(LABELS.muji.text, 860, 726, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [LABELS.s1, LABELS.s2, LABELS.s3, LABELS.s4].forEach((l, i) => {
    const y = 470 + i * 70;
    chip(`${i + 1}. ${l.text}`, 540, y, i === 2 ? NEG : POS, pop(t, l.a), 26);
  });
  const z = shown(t, LABELS.zero);
  if (z > 0) {
    ctx.beginPath(); ctx.roundRect(330, 726, 420, 64, 16); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * z); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.zero.text, 540, 758, NEG, z, 28, 'center', HEAVY);
  }
}

const DRAW = { net: drawNet, teacher: drawTeacher, forward: drawForward, backward: drawBackward, cricket: drawCricket, share: drawShare, chain: drawChain, blame: drawBlame, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Backpropagation</b> k ho?');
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
  meta: { title: 'Backpropagation k ho?', topic: 'Backpropagation', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Backpropagation k ho?', data: { english: 'What is backpropagation?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
