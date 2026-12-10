/* Gradient Descent k ho?: a two-minute vertical video in the character-duel format, split into two
   equal halves, each the full width. The top half is a diagram explaining gradient descent: the error
   as a hill, the slope, steps the size of the learning rate, a step too big, a dip that is not the
   lowest, Muji's exam, and an interview tip. The bottom half is footage of the four characters from the
   Twake Production cartoon arguing about it: whoever is speaking fills it. A band centred on the join
   between the halves is left blank. What the characters say is never drawn: the lines below are
   stored as subtitles, with their timing and speaker, and the voiceover step adds captions and voices
   later. Every frame is a pure function of the time t (seconds); see ../lib/kit.js and ../render.js. */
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
   before ends. Muji is the one who is sure of himself and wrong, Sere answers him but eggs him on, Bahun
   backs the wrong side, and Sarki puts it right, loses it once, and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, gradient descent thaha xa? Malai ta thaha xa.', 'Hey Sere, do you know gradient descent? I know it, of course.', 1],
  ['sere', 'Error ghataune tarika ho. Error lai pahad socha, tala jharnu parxa.', 'It is how the error is brought down. Think of the error as a hill: you have to get down it.', 1],
  ['sere', 'Muji lai ta thaha xa re. Kasari jharxa, bhan ta Muji.', 'But Muji knows it, apparently. So how does it get down, tell us Muji.', 0],
  ['muji', 'Sajilo xa. Random number try garxa, milyo vane sakiyo.', 'Easy. It tries random numbers, and when one works it is done.', 1],
  ['sarki', 'Hoina! Karodau weight hunxa, random try le kahile sakidaina.', 'No! There are crores of weights; trying at random never finishes.', 2],
  ['sarki', 'Model le slope napxa, error ghatne tira paila chalxa, hajarau choti.', 'The model measures the slope and steps the way the error goes down, thousands of times.', 0],
  ['muji', 'Maile bhaneko jastai ho. Sere, paila jati thulo, teti chhito, haina?', 'That is what I said. Sere, the bigger the step, the faster, right?', 1],
  ['sere', 'Paila ko size learning rate ho. Weight bata learning rate guna slope ghatauxa.', 'The size of the step is the learning rate. It takes the learning rate times the slope off the weight.', 1],
  ['sere', 'Muji ko kura ma dam xa. Learning rate 100 rakha.', 'Muji has a point. Set the learning rate to 100.', 0],
  ['bahun', 'Ho ni, thulo paila chal! Lamo paila nai pahile pugxa.', 'Yes, take big steps! Long strides get there first.', 1],
  ['sarki', 'K bakwas timiharu! Thulo paila le khaldo nageri pari pugxa, yeta uta uchhlinxa, error jhan badhxa!', 'What rubbish, all of you! A big step jumps over the dip to the other side, bounces back and forth, and the error grows!', 2],
  ['muji', 'Sere, khaldo pugepaxi ta model perfect, haina?', 'Sere, once it reaches the dip the model is perfect, right?', 1],
  ['sere', 'Hoina, error kam vayo matra. Kahile sano khaldo ma atkinxa: local minimum.', 'No, it only means the error is low. Sometimes it gets stuck in a small dip: a local minimum.', 1],
  ['sarki', 'Muji ko random try yaad xa? Exam ma ni random answer lekhthyo.', 'Remember Muji\'s random tries? He wrote random answers in his exams too.', 1],
  ['muji', 'Ma ta test gardai thiye. Random idea Bahun ko ho.', 'I was only testing you. The random idea was Bahun\'s anyway.', 1],
  ['bahun', 'Maile kahile bhaneko? Afu fail hune, naam chai mero!', 'When did I ever say that? He fails, and my name gets the blame!', 1],
  ['sarki', 'Interview tip: learning rate sano bata suru gar, loss herdai mila. Muji, tero loss ghatdaina.', 'Interview tip: start with a small learning rate and tune it by watching the loss. Muji, your loss never comes down.', 1],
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
   diagrams with it. Everything written in a diagram is in LABELS, which is also what is stored. */
const SCENES = {
  hill: [T0, at(5)],                           // the question, then the error drawn as a hill with a lowest point
  random: [at(5), at(7)],                      // trying numbers at random: the wrong idea, and why it never ends
  slope: [at(7), at(8)],                       // measure the slope, step the way it goes down, again and again
  steps: [at(8), at(11)],                      // how big a step: the learning rate, the update rule, and "set it to 100"
  overshoot: [at(11), at(13)],                 // learning rate 100: over the dip, back and forth, and off the hill
  local: [at(13), at(15)],                     // the bottom of a dip is not perfect: a local minimum
  joke: [at(15), at(18)],                      // Muji's exam, his "only testing", and whose idea it was
  tip: [at(18), DURATION],                     // the interview tip, and Muji's loss
};
const TRIES = ['1 weight → 20 try', '2 weight → 400 try', '1 crore weight → 20^(1 crore) try'];
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'gradient descent = ?', english: 'What is gradient descent?' },
  weight: { a: at(3) + 0.8, b: at(5), text: 'weight', english: 'Weight' },
  error: { a: at(3) + 1.0, b: at(5), text: 'error', english: 'Error' },
  hill: { a: at(3) + 2.4, b: at(4), text: 'error = pahad', english: 'The error is a hill' },
  you: { a: at(3) + 3.0, b: at(5), text: 'model', english: 'The model' },
  low: { a: at(3) + 4.4, b: at(5), text: 'sabai vanda tala', english: 'The lowest point' },
  goal: { a: at(4) + 0.4, b: at(5), text: 'kasari jharne?', english: 'How does it get down?' },
  guess: { a: at(5) + 0.4, b: at(6), text: 'random number try garne?', english: 'Try random numbers?' },
  tries: { a: at(5) + 0.6, b: at(6) + 0.6, text: 'try #', english: 'Try number …' },
  rows: { a: at(6) + 1.0, b: at(7), text: TRIES.join(' / '), english: '1 weight: 20 tries; 2 weights: 400 tries; 1 crore weights: 20 to the power of 1 crore tries' },
  never: { a: at(6) + 3.6, b: at(7), text: 'random le kahile sakidaina', english: 'At random it never finishes' },
  slope: { a: at(7) + 0.5, b: at(8), text: 'slope', english: 'Slope' },
  down: { a: at(7) + 1.8, b: at(8), text: 'error ghatne tira', english: 'The way the error goes down' },
  measure: { a: at(7) + 0.3, b: at(7) + 3.4, text: 'slope napa → tala tira paila', english: 'Measure the slope → step downhill' },
  again: { a: at(7) + 3.4, b: at(8), text: '× hajarau choti', english: 'Thousands of times over' },
  howBig: { a: at(8) + 0.3, b: at(9), text: 'paila jati thulo, teti chhito?', english: 'The bigger the step, the faster?' },
  rule: { a: at(9) + 0.4, b: at(11), text: 'w ← w − lr × slope', english: 'New weight = weight minus learning rate times slope' },
  lr: { a: at(9) + 0.8, b: at(10), text: 'learning rate = paila ko size', english: 'Learning rate = the size of a step' },
  err: { a: at(9) + 2.0, b: at(10), text: 'error', english: 'Error' },
  big: { a: at(10) + 0.6, b: at(13), text: 'lr = 100', english: 'Learning rate = 100' },
  faster: { a: at(11) + 0.3, b: at(12), text: 'lamo paila = pahile pugxa?', english: 'Long strides get there first?' },
  over: { a: at(12) + 1.0, b: at(12) + 4.4, text: 'khaldo nageri pari', english: 'Jumps over the dip to the other side' },
  grows: { a: at(12) + 4.4, b: at(13), text: 'error jhan badhxa', english: 'The error grows' },
  perfect: { a: at(13) + 0.6, b: at(14) + 0.3, text: 'khaldo pugyo = perfect?', english: 'Reached a dip = perfect?' },
  localMin: { a: at(14) + 2.4, b: at(15), text: 'local minimum', english: 'Local minimum' },
  globalMin: { a: at(14) + 3.4, b: at(15), text: 'global minimum', english: 'Global minimum' },
  lowOnly: { a: at(14) + 0.6, b: at(15), text: 'tala pugyo = error kam, perfect haina', english: 'At the bottom = low error, not perfect' },
  exam: { a: at(15) + 0.3, b: at(18), text: 'Muji ko EXAM', english: 'Muji\'s exam' },
  randomAns: { a: at(15) + 1.0, b: at(16), text: 'random answer', english: 'Random answers' },
  testing: { a: at(16) + 0.4, b: at(17), text: '"test gardai thiye"', english: '"I was only testing you"' },
  whose: { a: at(16) + 2.6, b: at(18), text: 'random idea: Bahun ko?', english: 'The random idea: Bahun\'s?' },
  muji: { a: at(16) + 3.8, b: at(18), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(18) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  startSmall: { a: at(18) + 1.0, b: DURATION, text: 'lr sano bata suru', english: 'Start with a small learning rate' },
  watch: { a: at(18) + 2.4, b: DURATION, text: 'loss herdai mila', english: 'Tune it by watching the loss' },
  loss: { a: at(18) + 1.0, b: DURATION, text: 'loss', english: 'Loss' },
  mujiLoss: { a: at(18) + 4.6, b: DURATION, text: 'Muji ko loss', english: 'Muji\'s loss' },
  never2: { a: at(18) + 5.6, b: DURATION, text: 'kahile ghatdaina', english: 'Never comes down' },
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
function point(x, y, color, a, r = 13) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.arc(x, y, r * Math.min(1.15, a), 0, TAU); glowFill(rgba(color, Math.min(1, a)), 16);
}

/* The error hill. Positions inside a box run from 0 to 1 across (the weight) and up (the error).
   f is a plain valley with its lowest point in the middle; its slope is f'. */
const BOX = { x: 150, y: 420, w: 780, h: 320 };
const on = (b, u, v) => [b.x + u * b.w, b.y + b.h - v * b.h];
const MID = 0.5, f = u => 0.08 + 3.0 * (u - MID) ** 2, df = u => 6.0 * (u - MID);
const START = 0.06;
const walk = (factor, n, from = START) => Array.from({ length: n + 1 }, (_, i) => MID + (from - MID) * factor ** i);   // where each step lands
function axes(b, a, xName, yName) {           // two axes, with their names when given
  if (a <= 0) return;
  ctx.beginPath(); ctx.moveTo(b.x, b.y - 10); ctx.lineTo(b.x, b.y + b.h); ctx.lineTo(b.x + b.w + 10, b.y + b.h);
  ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(INK, 0.5 * a); ctx.stroke();
  if (xName) write(xName.text, b.x + b.w, b.y + b.h + 30, INK, 0.75 * a * Math.min(1, xName.a), 26, 'right');
  if (yName) { ctx.save(); ctx.translate(b.x - 30, b.y + 10); ctx.rotate(-Math.PI / 2); write(yName.text, 0, 0, INK, 0.75 * a * Math.min(1, yName.a), 26, 'right'); ctx.restore(); }
}
function valley(b, g, a, k = 1, color = POS, width = 5, lo = 0, hi = 1) {   // the curve, drawn from the left up to the share k
  if (a <= 0 || k <= 0) return;
  ctx.beginPath();
  for (let i = 0; i <= 120 * k; i++) { const u = lerp(lo, hi, i / 120), p = on(b, u, g(u)); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
  glowStroke(rgba(color, a), width, 16);
}
function ball(b, g, u, a, r = 17, lift = 0, color = ACC) {
  const p = on(b, u, g(u));
  point(p[0], p[1] - r - 2 - lift, color, a, r);
  return [p[0], p[1] - r - 2 - lift];
}
/* A ball hopping along the stops: each hop takes `dt` seconds from `start`, in an arc. */
function hopping(t, b, g, stops, start, dt, height = 60) {
  const s = clamp((t - start) / dt, 0, stops.length - 1), i = Math.min(stops.length - 2, Math.floor(s)), k = eio(s - i);
  const u = lerp(stops[i], stops[i + 1], k);
  return { u, lift: height * Math.sin(Math.PI * k) * Math.min(1, Math.abs(stops[i + 1] - stops[i]) * 4), i: Math.floor(s) };
}

function drawHill(t) {
  const b = BOX, a = shown(t, { a: at(3) + 0.2, b: at(5) });
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 52, 'center', HEAVY);
  axes(b, a, { text: LABELS.weight.text, a: prog(t, LABELS.weight.a, LABELS.weight.a + 0.3) }, { text: LABELS.error.text, a: prog(t, LABELS.error.a, LABELS.error.a + 0.3) });
  valley(b, f, a, E(t, at(3) + 0.3, at(3) + 1.8));
  write(LABELS.hill.text, 700, 470, POS, shown(t, LABELS.hill), 32);
  const p = ball(b, f, START, eob(prog(t, LABELS.you.a, LABELS.you.a + 0.4)));
  write(LABELS.you.text, p[0] + 40, p[1] - 30, ACC, 0.9 * shown(t, LABELS.you), 26, 'left');
  const m = on(b, MID, f(MID)), lo = eob(prog(t, LABELS.low.a, LABELS.low.a + 0.4));
  if (lo > 0) {                                // a flag at the lowest point
    ctx.beginPath(); ctx.moveTo(m[0], m[1]); ctx.lineTo(m[0], m[1] - 86 * Math.min(1, lo)); glowStroke(rgba(INK, 0.8 * Math.min(1, lo)), 4, 8);
    ctx.beginPath(); ctx.moveTo(m[0], m[1] - 86 * Math.min(1, lo)); ctx.lineTo(m[0] + 46, m[1] - 72 * Math.min(1, lo)); ctx.lineTo(m[0], m[1] - 58 * Math.min(1, lo)); ctx.closePath(); glowFill(rgba(ACC, Math.min(1, lo)), 12);
    write(LABELS.low.text, m[0], m[1] + 34, ACC, shown(t, LABELS.low), 28);
  }
  arrow(p[0] + 20, p[1] + 10, m[0] - 60, m[1] - 40, ACC, 0.6 * shown(t, LABELS.goal), E(t, LABELS.goal.a, LABELS.goal.a + 1.0), 3);
  write(LABELS.goal.text, 540, CAP_Y, INK, shown(t, LABELS.goal), 40);
}

/* Random tries: points dropped anywhere on the hill, then the count of tries a model would need. */
const GUESSES = Array.from({ length: 16 }, (_, i) => 0.04 + 0.92 * hash(i * 13 + 5));
function drawRandom(t) {
  const b = BOX, fade = 1 - 0.9 * prog(t, LABELS.rows.a - 0.5, LABELS.rows.a);
  ctx.save(); ctx.globalAlpha *= fade;
  axes(b, 1, LABELS.weight, LABELS.error);
  valley(b, f, 1);
  const s = LABELS.tries.a, n = Math.floor(clamp((t - s) / 0.32, 0, GUESSES.length));
  GUESSES.forEach((u, i) => {
    const k = prog(t, s + i * 0.32, s + i * 0.32 + 0.25);
    if (k <= 0) return;
    const p = on(b, u, f(u)), last = i === n - 1;
    point(p[0], p[1] - 12, last ? ACC : NEG, last ? 1 : 0.55, last ? 13 : 9);
  });
  const count = n ? Math.round(n ** 2.6) : 0;  // the counter runs away faster than the points can be shown
  chip(LABELS.tries.text + count.toLocaleString('en-IN'), 760, 384, NEG, shown(t, LABELS.tries), 32);
  const no = eob(prog(t, at(6) + 0.3, at(6) + 0.7));          // "Hoina!"
  if (no > 0) cross(540, 580, 130 * no, NEG, Math.min(1, no) * (1 - prog(t, LABELS.rows.a - 0.4, LABELS.rows.a)), 14);
  ctx.restore();
  write(LABELS.guess.text, 540, CAP_Y, INK, shown(t, LABELS.guess), 38);
  const rows = shown(t, LABELS.rows);
  if (rows > 0) {                              // every weight has, say, 20 values worth trying: the tries multiply
    ctx.save(); ctx.globalAlpha *= rows;
    ctx.beginPath(); ctx.roundRect(110, 430, 860, 300, 26); ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.6); ctx.stroke();
    TRIES.forEach((row, i) => {
      const k = eob(prog(t, LABELS.rows.a + i * 0.7, LABELS.rows.a + 0.4 + i * 0.7));
      write(row, 150, 500 + i * 84, i === 2 ? NEG : INK, Math.min(1, k), i === 2 ? 36 : 34, 'left', i === 2 ? HEAVY : undefined);
    });
    ctx.restore();
  }
  write(LABELS.never.text, 540, CAP_Y, NEG, shown(t, LABELS.never), 38);
}

/* The slope at the ball: a line touching the hill there, and an arrow the way it goes down. */
function tangent(b, u, a, len = 300, color = INK) {
  if (a <= 0) return;
  const p = on(b, u, f(u)), sy = -df(u) * b.h / b.w, n = Math.hypot(1, sy), dx = len / 2 / n, dy = sy * len / 2 / n;
  ctx.beginPath(); ctx.moveTo(p[0] - dx, p[1] - dy); ctx.lineTo(p[0] + dx, p[1] + dy);
  ctx.setLineDash([12, 9]); ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.strokeStyle = rgba(color, a); ctx.stroke(); ctx.setLineDash([]);
}
function drawSlope(t) {
  const b = BOX, u = 0.16;
  axes(b, 1, LABELS.weight, LABELS.error);
  valley(b, f, 1);
  const p = ball(b, f, u, 1);
  tangent(b, u, shown(t, LABELS.slope), 340 * E(t, LABELS.slope.a, LABELS.slope.a + 0.6));
  write(LABELS.slope.text, p[0] + 110, p[1] + 10, INK, shown(t, LABELS.slope), 30, 'left');
  const k = E(t, LABELS.down.a, LABELS.down.a + 0.9);           // an arrow along the hill, downhill
  if (k > 0) {
    ctx.beginPath();
    for (let i = 0; i <= 40 * k; i++) { const q = on(b, lerp(u + 0.04, 0.38, i / 40), f(lerp(u + 0.04, 0.38, i / 40))); i ? ctx.lineTo(q[0], q[1] - 34) : ctx.moveTo(q[0], q[1] - 34); }
    glowStroke(rgba(ACC, 0.9), 5, 12);
    const e = on(b, lerp(u + 0.04, 0.38, k), f(lerp(u + 0.04, 0.38, k))), e0 = on(b, lerp(u + 0.04, 0.38, k - 0.03), f(lerp(u + 0.04, 0.38, k - 0.03)));
    arrow(e0[0], e0[1] - 34, e[0], e[1] - 34, ACC, 0.9, 1, 5);
  }
  write(LABELS.down.text, 560, 470, ACC, shown(t, LABELS.down), 32);
  write(LABELS.measure.text, 540, CAP_Y, ACC, shown(t, LABELS.measure), 38);
  write(LABELS.again.text, 540, CAP_Y, ACC, shown(t, LABELS.again), 40);
}

/* Small steps: the ball goes down a step at a time, each one learning rate × slope. */
const SMALL = walk(0.64, 7);
function drawSteps(t) {
  const b = BOX, go = LABELS.err.a, h = hopping(t, b, f, SMALL, go, 0.62, 50);
  axes(b, 1, LABELS.weight, LABELS.error);
  valley(b, f, 1);
  SMALL.forEach((u, i) => { if (i <= h.i && i < SMALL.length - 1 && t > go) { const p = on(b, u, f(u)); point(p[0], p[1] - 10, ACC, 0.4, 6); } });
  ball(b, f, h.u, 1, 17, h.lift);
  const q = shown(t, LABELS.howBig) * (1 - prog(t, at(9), at(9) + 0.3));          // the question: a step of unknown size
  if (q > 0) {
    const p0 = on(b, START, f(START)), p1 = on(b, SMALL[1], f(SMALL[1]));
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1] - 60); ctx.quadraticCurveTo((p0[0] + p1[0]) / 2, p0[1] - 140, p1[0], p1[1] - 50);
    ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.8 * q); ctx.stroke(); ctx.setLineDash([]);
    write('?', (p0[0] + p1[0]) / 2, p0[1] - 140, INK, q, 52, 'center', HEAVY);
  }
  write(LABELS.howBig.text, 540, CAP_Y, INK, shown(t, LABELS.howBig), 40);
  chip(LABELS.rule.text, 540, 380, ACC, eob(prog(t, LABELS.rule.a, LABELS.rule.a + 0.4)) * (1 - prog(t, LABELS.big.a - 0.3, LABELS.big.a)), 36);
  const e = f(h.u), r = shown(t, LABELS.err);                   // the error as it falls
  write(`${LABELS.err.text} = ${e.toFixed(2)}`, b.x + 24, 716, POS, r, 30, 'left');
  write(LABELS.lr.text, 540, CAP_Y, ACC, shown(t, LABELS.lr), 38);
  const sug = eob(prog(t, LABELS.big.a, LABELS.big.a + 0.4));      // Sere: "set it to 100"
  if (sug > 0) chip(LABELS.big.text, 820, 560, NEG, sug, 34);
}

/* Learning rate 100: every step lands further up the other side, and then off the hill. */
const BIG = walk(-1.09, 3);
function drawOvershoot(t) {
  const b = BOX, go = at(12) + 0.6, dt = 0.9, h = hopping(t, b, f, BIG, go, dt, 150);
  axes(b, 1, LABELS.weight, LABELS.error);
  valley(b, f, 1, 1, POS, 5, -0.04, 1.06);
  const bw = chip(LABELS.big.text, 540, 380, NEG, eob(prog(t, LABELS.big.a, LABELS.big.a + 0.4)), 38);
  const no = eob(prog(t, at(12) + 0.2, at(12) + 0.6));          // "K bakwas!"
  if (no > 0) cross(540, 380, 44 * no, NEG, Math.min(1, no), 8);
  write(LABELS.faster.text, 540, CAP_Y, INK, shown(t, LABELS.faster), 38);
  BIG.forEach((u, i) => { if (i < h.i && t > go) { const p = on(b, u, f(u)); point(p[0], p[1] - 10, NEG, 0.45, 7); } });
  const out = prog(t, go + dt * 3, go + dt * 3 + 1.0);          // the last hop goes on up and off the hill
  if (out <= 0) ball(b, f, t > go ? h.u : START, 1, 17, t > go ? h.lift : 0, NEG);
  else {
    const p = on(b, BIG[3], f(BIG[3]));
    point(lerp(p[0], p[0] + 120, out), p[1] - 19 - 420 * eo(out), NEG, 1 - out, 17);
  }
  const e = f(t > go ? h.u : START);
  write(`${LABELS.err.text} = ${(out > 0 ? e + 0.6 * out : e).toFixed(2)}${t > go + dt ? ' ↑' : ''}`, b.x + 24, 716, NEG, shown(t, { a: go, b: at(13) }), 30, 'left');
  write(LABELS.over.text, 540, CAP_Y, NEG, shown(t, LABELS.over), 38);
  write(LABELS.grows.text, 540, CAP_Y, NEG, shown(t, LABELS.grows), 40);
}

/* A hill with two dips: the ball settles in the small one and stops, because the slope there is flat. */
const g = u => 0.80 - 0.30 * Math.exp(-(((u - 0.22) / 0.085) ** 2)) - 0.64 * Math.exp(-(((u - 0.70) / 0.12) ** 2));
const LOCAL = Array.from({ length: 7 }, (_, i) => 0.222 - 0.19 * 0.5 ** i);
function drawLocal(t) {
  const b = BOX, h = hopping(t, b, g, LOCAL, at(13) + 0.2, 0.35, 30);
  axes(b, 1, LABELS.weight, LABELS.error);
  valley(b, g, 1);
  const p = ball(b, g, h.u, 1, 17, h.lift, ACC);
  const q = shown(t, LABELS.perfect);
  write(LABELS.perfect.text, 540, CAP_Y, INK, q, 38);
  if (q > 0) chip('perfect?', p[0] + 20, p[1] - 70, ACC, q, 28);
  const no = eob(prog(t, at(14) + 0.2, at(14) + 0.6)) * (1 - prog(t, at(14) + 1.8, at(14) + 2.2));     // "Hoina!"
  if (no > 0) cross(p[0] + 20, p[1] - 70, 40 * no, NEG, Math.min(1, no), 7);
  write(LABELS.lowOnly.text, 540, CAP_Y, ACC, shown(t, LABELS.lowOnly), 34);
  const lm = on(b, 0.22, g(0.22)), gm = on(b, 0.70, g(0.70));
  write(LABELS.localMin.text, lm[0], lm[1] + 40, NEG, shown(t, LABELS.localMin), 28);
  const gl = shown(t, LABELS.globalMin);
  if (gl > 0) {
    ctx.beginPath(); ctx.arc(gm[0], gm[1] - 4, 34 + 4 * Math.sin(t * 4), 0, TAU); ctx.setLineDash([9, 8]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(POS, 0.8 * gl); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.globalMin.text, gm[0] + 54, gm[1] - 30, POS, gl, 26, 'left');
    ctx.beginPath(); ctx.moveTo(lm[0] + 40, lm[1] - 70); ctx.quadraticCurveTo((lm[0] + gm[0]) / 2, lm[1] - 210, gm[0] - 30, gm[1] - 50);
    ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(POS, 0.6 * gl * E(t, LABELS.globalMin.a, LABELS.globalMin.a + 0.8)); ctx.stroke(); ctx.setLineDash([]);
  }
}

/* Muji's exam, every answer picked at random, and nearly all of them wrong; then whose idea it was. */
const PICKS = [2, 0, 3, 3, 1], RIGHT = [1, 0, 2, 0, 3];
function drawJoke(t) {
  const ex = shown(t, LABELS.exam);
  if (ex > 0) {
    ctx.save(); ctx.globalAlpha *= ex;
    ctx.beginPath(); ctx.roundRect(110, 370, 400, 420, 18); ctx.fillStyle = rgba(LIT, 0.08); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.6); ctx.stroke();
    write(LABELS.exam.text, 310, 412, INK, 1, 32, 'center', HEAVY);
    PICKS.forEach((pick, i) => {
      const y = 476 + i * 62;
      write(`${i + 1}.`, 140, y, INK, 0.8, 26, 'left');
      ['A', 'B', 'C', 'D'].forEach((c, j) => {
        const x = 220 + j * 70, filled = j === pick && t > LABELS.randomAns.a + i * 0.35;
        ctx.beginPath(); ctx.arc(x, y, 22, 0, TAU); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.55); ctx.stroke();
        if (filled) { ctx.beginPath(); ctx.arc(x, y, 17, 0, TAU); ctx.fillStyle = rgba(INK, 0.9); ctx.fill(); }
        else write(c, x, y + 1, INK, 0.6, 20);
      });
      const marked = prog(t, LABELS.randomAns.a + 2.4 + i * 0.25, LABELS.randomAns.a + 2.7 + i * 0.25);
      if (PICKS[i] === RIGHT[i]) tick(482, y, 14, POS, marked, 5); else cross(482, y, 12, NEG, marked, 5);
    });
    ctx.restore();
  }
  write(LABELS.randomAns.text, 310, CAP_Y, INK, shown(t, LABELS.randomAns), 34);
  // "I was only testing you", and then the blame goes to Bahun, and comes back
  chip(LABELS.testing.text, 770, 480, ACC, shown(t, LABELS.testing), 30);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {
    write(LABELS.whose.text, 770, 600, INK, wh, 30);
    const back = E(t, at(17) + 0.4, at(17) + 1.4);            // Bahun: "when did I say that?" The arrow swings round to Muji
    const from = [770, 640], to = [lerp(700, 840, back), 720];
    arrow(from[0], from[1], to[0], to[1], back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Bahun', 700, 752, INK, wh * (1 - back) * 0.9, 28);
    cross(700, 752, 30, NEG, wh * eob(prog(t, at(17) + 0.2, at(17) + 0.6)), 5);
    write(LABELS.muji.text, 840, 752, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

/* The interview tip: a small learning rate, the loss falling as it is tuned; next to it, Muji's loss. */
function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, eob(prog(t, LABELS.tipTitle.a, LABELS.tipTitle.a + 0.4)), 36);
  const a = shown(t, LABELS.startSmall);
  if (a > 0) {
    ctx.save(); ctx.globalAlpha *= a;
    const b = { x: 120, y: 470, w: 380, h: 240 };
    axes(b, 1, { text: 'step', a: 1 }, { text: LABELS.loss.text, a: 1 });
    valley(b, x => 0.1 + 0.8 * Math.exp(-4 * x), 1, E(t, LABELS.startSmall.a + 0.3, LABELS.watch.a + 2.0), POS, 5);
    ctx.restore();
    write(LABELS.startSmall.text, 310, 452, POS, a, 30);
    write(LABELS.watch.text, 310, 796, POS, shown(t, LABELS.watch), 30);
  }
  const m = shown(t, LABELS.mujiLoss);
  if (m > 0) {
    ctx.save(); ctx.globalAlpha *= m;
    const b = { x: 600, y: 470, w: 360, h: 240 };
    axes(b, 1, { text: 'step', a: 1 }, { text: LABELS.loss.text, a: 1 });
    valley(b, x => 0.86 + 0.05 * Math.sin(x * 19), 1, E(t, LABELS.mujiLoss.a + 0.2, LABELS.mujiLoss.a + 1.4), NEG, 5);
    ctx.restore();
    write(LABELS.mujiLoss.text, 780, 452, NEG, m, 30);
    write(LABELS.never2.text, 780, 796, NEG, shown(t, LABELS.never2), 30);
  }
}

const DRAW = { hill: drawHill, random: drawRandom, slope: drawSlope, steps: drawSteps, overshoot: drawOvershoot, local: drawLocal, joke: drawJoke, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Gradient Descent</b> k ho?');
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
  meta: { title: 'Gradient Descent k ho?', topic: 'Gradient descent', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Gradient Descent k ho?', data: { english: 'What is gradient descent?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
