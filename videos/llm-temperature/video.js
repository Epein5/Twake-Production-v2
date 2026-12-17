/* Temperature k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining temperature in language models: the
   odds of each next word, flattened by a higher temperature so unlikely words come out (random, not
   smarter), and sharpened to one word at zero (the same answer every time, right or wrong).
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
   before ends. Muji is sure of himself and wrong twice, Sere plays along with a momo recipe, Bahun
   brings his own wrong idea, and Sarki puts each one right, loses it once, and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, ChatGPT ma temperature bhanne setting k ho? Malai ta thaha xa.', 'Hey Sere, what is this temperature setting in ChatGPT? I know, of course.', 1],
  ['sere', 'Arko word kasari rojne, tyo milauxa. Muji lai thaha xa re, bhan ta Muji.', 'It tunes how the next word is picked. Muji knows, apparently: tell us, Muji.', 1],
  ['muji', 'Sajilo! Temperature badhayo vane model tatera smart hunxa, jhan ramro jawaf dinxa.', 'Easy! Turn the temperature up and the model heats up and gets smart, and answers even better.', 1],
  ['sarki', 'Hoina! Model le har arko token ko probability nikalxa. Temperature le tyo odds milauxa.', 'No! The model works out a probability for every next token. Temperature reshapes those odds.', 2],
  ['sarki', 'Badhi temperature le odds samma banauxa, kam milne word pani aauna thalxa.', 'A higher temperature flattens the odds, so words that fit badly start coming out too.', 0],
  ['muji', 'Tyaso vaye temperature 2 ma creative hunxa ni. Sere, creative ta smart nai ho, haina?', 'Then at temperature 2 it gets creative. Sere, creative is smart, isn\'t it?', 1],
  ['sere', 'Ho ni, Muji jastai creative. Momo ko recipe sodhyo, momo ma chocolate ra gundruk hala bhanxa.', 'Sure, creative like Muji. Ask it for a momo recipe and it says put chocolate and gundruk in the momo.', 1],
  ['sarki', 'Hoina! Random vayo, sahi haina. Kam probability ko word aauna thalepaxi bakwas suru hunxa.', 'No! It got random, not right. Once low-probability words start coming out, the nonsense begins.', 1],
  ['bahun', 'Tyaso vaye temperature zero gare model kahile galat hudaina.', 'Then at temperature zero the model is never wrong.', 1],
  ['sarki', 'K bakwas! Zero ma sadhai sabai bhanda badhi probability ko word matra rojxa. Eutai jawaf feri feri aauxa, tara galat bhaye galat nai! Temperature le randomness milauxa, sahi haina!', 'What rubbish! At zero it always picks only the most likely word. The same answer comes back every time, but if it is wrong it stays wrong! Temperature tunes randomness, not correctness!', 2],
  ['sere', 'Muji ko tatera smart hune model yaad xa? Muji lai jwaro aauda ni yestai bakwas bolthyo.', 'Remember Muji\'s model that gets smart when it heats up? Muji talks the same nonsense when he has a fever.', 1],
  ['muji', 'Ma ta test lidai thiye. Tatera smart hune idea Bahun ko ho.', 'I was only testing you. The heating-up idea was Bahun\'s.', 1],
  ['bahun', 'Mero naam kina? Afu ta temperature 2 ma chaleko model, ek line ni sidha bolna sakdaina!', 'Why my name? You are a model running at temperature 2: you can\'t say one straight line!', 1],
  ['sarki', 'Interview tip: facts, code ra JSON lai kam temperature, idea ra kavita lai badhi. Muji, tero temperature sadhai 2 ma atkeko xa.', 'Interview tip: low temperature for facts, code and JSON; higher for ideas and poems. Muji, your temperature is stuck at 2.', 1],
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
   Nine scenes, each tied to the lines it is said over, so a change to the script moves the
   diagrams with it. Everything written in a diagram is in LABELS, which is also what is stored.
   The odds are examples; the bars are recomputed for each temperature (p to the power 1/T, normalised). */
const SCENES = {
  dial: [T0, at(4)],                           // the question: a sentence, its next-word odds, and a temperature dial
  hot: [at(4), at(5)],                         // Muji's idea: hotter means smarter
  odds: [at(5), at(7)],                        // the odds, and what a higher temperature does to them: flatter
  creative: [at(7), at(9)],                    // temperature 2: chocolate and gundruk in the momo
  random: [at(9), at(10)],                     // random, not right
  zero: [at(10), at(12)],                      // zero: the same answer every time, right or wrong
  blame: [at(12), at(15)],                     // Muji's fever, his "only testing", and whose idea it was
  tip: [at(15), DURATION],                     // the interview tip
};
const NEXT = [['achar', 0.55], ['masu', 0.25], ['chhyola', 0.12], ['chocolate', 0.02], ['gundruk', 0.02]];
const shape = T => { if (T < 0.05) return NEXT.map((_, i) => (i ? 0 : 1)); const q = NEXT.map(([, p]) => p ** (1 / T)), s = q.reduce((a, b) => a + b, 0); return q.map(v => v / s); };
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'temperature = ?', english: 'What is temperature?' },
  prompt: { a: at(3) + 0.4, b: at(9), text: 'Momo ma ___', english: 'Momo with ___ (the next word)' },
  pick: { a: at(3) + 1.4, b: at(4), text: 'arko word kasari rojne?', english: 'How to pick the next word?' },
  smart: { a: at(4) + 0.4, b: at(5), text: 'tatyo = smart?', english: 'Hotter = smarter?' },
  probs: { a: at(5) + 0.6, b: at(7), text: NEXT.map(([w, p]) => `${w} ${p}`).join(', '), english: 'The odds of each next word (an example)' },
  tLabel: { a: at(5) + 0.6, b: at(12), text: 'T', english: 'Temperature' },
  flat: { a: at(6) + 0.4, b: at(7), text: 'badhi T = odds samma', english: 'Higher T = flatter odds' },
  creativeQ: { a: at(7) + 0.4, b: at(8), text: 'creative = smart?', english: 'Creative = smart?' },
  out: { a: at(8) + 2.0, b: at(9), text: 'Momo ma chocolate ra gundruk', english: 'Momo with chocolate and gundruk' },
  randomL: { a: at(9) + 0.4, b: at(10), text: 'random ≠ sahi', english: 'Random is not right' },
  zeroQ: { a: at(10) + 0.4, b: at(11) + 0.3, text: 'T = 0 = kahile galat hudaina?', english: 'T = 0 = never wrong?' },
  same: { a: at(11) + 2.0, b: at(12), text: 'Q: 2 + 2 × 2 = ?   A: 8', english: 'The same wrong answer every time' },
  zeroCap: { a: at(11) + 6.0, b: at(12), text: 'temperature le randomness milauxa, sahi haina', english: 'Temperature tunes randomness, not correctness' },
  fever: { a: at(12) + 0.4, b: at(15), text: 'Muji: jwaro 104°', english: 'Muji: a fever of 104°' },
  nonsense: { a: at(12) + 3.4, b: at(15), text: 'bakwas mode', english: 'Nonsense mode' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(13) + 2.2, b: at(15), text: 'tatera smart idea: Bahun ko?', english: 'The heating-up idea: Bahun\'s?' },
  muji: { a: at(14) + 0.6, b: at(15), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  low: { a: at(15) + 1.4, b: DURATION, text: 'facts, code, JSON → kam T', english: 'Facts, code, JSON → low temperature' },
  high: { a: at(15) + 3.4, b: DURATION, text: 'idea, kavita → badhi T', english: 'Ideas, poems → higher temperature' },
  stuck: { a: at(15) + 6.4, b: DURATION, text: 'Muji ko T: 2 ma atkeko', english: 'Muji\'s temperature: stuck at 2' },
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

/* The next-word odds as bars, at a given temperature. Returns the bars' rows. */
const BAR = { x: 330, y: 430, w: 520, rh: 62 };
function bars(t, a, T, { lit = -1, pickA = 0 } = {}) {
  if (a <= 0) return;
  const p = shape(T);
  ctx.save(); ctx.globalAlpha *= a;
  NEXT.forEach(([w], i) => {
    const y = BAR.y + i * BAR.rh, hit = i === lit;
    write(w, BAR.x - 20, y, hit ? ACC : INK, hit ? 1 : 0.85, 30, 'right');
    ctx.beginPath(); ctx.roundRect(BAR.x, y - 18, Math.max(4, BAR.w * p[i]), 36, 8); ctx.fillStyle = rgba(hit ? ACC : i === 0 ? POS : LIT, hit ? 0.9 : i === 0 ? 0.8 : 0.45); ctx.fill();
    write(p[i].toFixed(2), BAR.x + Math.max(4, BAR.w * p[i]) + 14, y, INK, 0.8, 24, 'left');
    if (hit && pickA > 0) tick(BAR.x - 20 - ctx.measureText(w).width - 40, y, 14, ACC, pickA, 5);
  });
  ctx.restore();
}
/* The temperature dial: a slider from 0 to 2 at the top of the panel. */
function dial(T, a, color = ACC) {
  if (a <= 0) return;
  const x0 = 330, x1 = 850, y = 384, x = lerp(x0, x1, T / 2);
  ctx.save(); ctx.globalAlpha *= a;
  write('T', 290, y, INK, 0.9, 30, 'right', HEAVY);
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.strokeStyle = rgba(INK, 0.25); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x, y); ctx.strokeStyle = rgba(color, 0.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 14, 0, TAU); glowFill(rgba(color, 1), 14);
  write(T.toFixed(1), x1 + 30, y, color, 1, 28, 'left', HEAVY);
  ['0', '1', '2'].forEach((s, i) => write(s, lerp(x0, x1, i / 2), y + 30, INK, 0.5, 20));
  ctx.restore();
}

function drawDial(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 60, 'center', HEAVY);
  const a = shown(t, LABELS.prompt);
  if (a <= 0) return;
  dial(1.0, a);
  write(LABELS.prompt.text, 540, 760, INK, a, 30, 'center', HEAVY);
  bars(t, a * pop(t, at(3) + 1.0), 1.0);
  write(LABELS.pick.text, 540, CAP_Y, INK, shown(t, LABELS.pick), 40);
}

function drawHot(t) {
  const a = shown(t, LABELS.smart);
  const T = lerp(1, 2, E(t, at(4) + 0.4, at(4) + 2.4));
  dial(T, a, NEG);
  if (a > 0) {                                 // a thermometer rising, and a brain with a question mark
    ctx.save(); ctx.globalAlpha *= a;
    ctx.beginPath(); ctx.roundRect(330, 430, 40, 260, 20); ctx.lineWidth = 4; ctx.strokeStyle = rgba(INK, 0.7); ctx.stroke();
    const h = 240 * (T - 0.4) / 1.6;
    ctx.beginPath(); ctx.roundRect(338, 680 - h, 24, h, 12); ctx.fillStyle = rgba(NEG, 0.9); ctx.fill();
    ctx.beginPath(); ctx.arc(350, 700, 30, 0, TAU); ctx.fillStyle = rgba(NEG, 0.9); ctx.fill();
    write('🧠 ?', 680, 560, INK, 1, 80, 'center', HEAVY);
    ctx.restore();
  }
  write(LABELS.smart.text, 540, CAP_Y, INK, a, 40);
}

function drawOdds(t) {
  const a = shown(t, LABELS.probs);
  const T = lerp(1, 2, E(t, LABELS.flat.a, LABELS.flat.a + 2.0));
  dial(T, a);
  write(LABELS.prompt.text, 540, 760, INK, a, 30, 'center', HEAVY);
  bars(t, a, T);
  const no = pop(t, at(5) + 0.1) * (1 - prog(t, at(5) + 0.5, at(5) + 0.8));
  if (no > 0) cross(540, 560, 80 * no, NEG, no, 10);
  write(LABELS.flat.text, 540, CAP_Y, ACC, shown(t, LABELS.flat), 40);
}

function drawCreative(t) {
  const q = shown(t, LABELS.creativeQ), o = shown(t, LABELS.out);
  dial(2, 1, NEG);
  bars(t, 1 - 0.7 * o, 2, { lit: t > LABELS.out.a ? 3 : -1, pickA: prog(t, LABELS.out.a - 0.6, LABELS.out.a - 0.2) });
  write(LABELS.creativeQ.text, 540, CAP_Y, INK, q, 40);
  if (o > 0) chip(LABELS.out.text, 540, 560, NEG, o, 36);
}

function drawRandom(t) {
  const a = shown(t, LABELS.randomL);
  dial(2, 1, NEG);
  write(LABELS.prompt.text, 300, 520, INK, a, 30, 'center', HEAVY);
  // pick after pick at T = 2: a different word nearly every time
  const draws = ['masu', 'gundruk', 'achar', 'chocolate', 'chhyola', 'gundruk', 'achar', 'masu'];
  const k = Math.floor((t - LABELS.randomL.a) * 2.2);
  for (let i = 0; i < Math.min(4, Math.max(0, k + 1)); i++) {
    const w = draws[(k - i + draws.length * 4) % draws.length];
    chip(w, 720, 460 + i * 80, i ? LIT : NEG, a * (i ? 0.45 : 1), 30);
  }
  write(LABELS.randomL.text, 540, CAP_Y, NEG, a, 42);
}

function drawZero(t) {
  const q = shown(t, LABELS.zeroQ);
  const T = lerp(2, 0, E(t, at(10) + 0.4, at(10) + 2.0));
  dial(T, 1);
  bars(t, 1 - shown(t, LABELS.same), T);
  write(LABELS.zeroQ.text, 540, CAP_Y, INK, q, 38);
  const s = shown(t, LABELS.same);
  if (s > 0) for (let i = 0; i < 3; i++) {     // the same answer, three times over, and wrong each time
    const k = pop(t, LABELS.same.a + i * 0.6), y = 470 + i * 100;
    ctx.save(); ctx.globalAlpha *= s * Math.min(1, k);
    ctx.beginPath(); ctx.roundRect(200, y - 34, 680, 68, 16); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.5); ctx.stroke();
    write(LABELS.same.text, 230, y, INK, 1, 30, 'left');
    ctx.restore();
    cross(840, y, 16, NEG, s * prog(t, LABELS.same.a + 1.6 + i * 0.4, LABELS.same.a + 2.0 + i * 0.4), 5);
  }
  if (s > 0) write('(sahi: 6)', 880, 780, POS, shown(t, { a: LABELS.same.a + 3.2, b: at(12) }), 24, 'right');
  write(LABELS.zeroCap.text, 540, CAP_Y, ACC, shown(t, LABELS.zeroCap), 30);
}

function drawBlame(t) {
  const a = shown(t, LABELS.fever);
  if (a > 0) {                                 // Muji's thermometer, off the scale
    ctx.save(); ctx.globalAlpha *= a;
    ctx.beginPath(); ctx.roundRect(160, 420, 40, 260, 20); ctx.lineWidth = 4; ctx.strokeStyle = rgba(INK, 0.7); ctx.stroke();
    const h = 240 * E(t, LABELS.fever.a, LABELS.fever.a + 1.5);
    ctx.beginPath(); ctx.roundRect(168, 670 - h, 24, h, 12); ctx.fillStyle = rgba(NEG, 0.9); ctx.fill();
    ctx.beginPath(); ctx.arc(180, 690, 30, 0, TAU); ctx.fillStyle = rgba(NEG, 0.9); ctx.fill();
    ctx.restore();
    write(LABELS.fever.text, 240, 470, NEG, a, 30, 'left', HEAVY);
    chip(LABELS.nonsense.text, 380, 600, NEG, shown(t, LABELS.nonsense), 28);
  }
  chip(LABELS.testing.text, 790, 440, ACC, shown(t, LABELS.testing), 26);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Bahun, and comes back to Muji
    write(LABELS.whose.text, 790, 560, INK, wh, 24);
    const back = E(t, at(14) + 0.2, at(14) + 1.2);
    arrow(790, 600, lerp(720, 860, back), 690, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Bahun', 720, 726, INK, wh * (1 - back) * 0.9, 28);
    cross(720, 726, 34, NEG, wh * pop(t, at(14) + 0.1), 5);
    write(LABELS.muji.text, 860, 726, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  chip(LABELS.low.text, 540, 490, POS, pop(t, LABELS.low.a), 30);
  chip(LABELS.high.text, 540, 590, LIT, pop(t, LABELS.high.a), 30);
  const s = shown(t, LABELS.stuck);
  if (s > 0) {
    ctx.beginPath(); ctx.roundRect(260, 670, 560, 84, 18); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * s); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.stuck.text, 540, 712, NEG, s, 30, 'center', HEAVY);
  }
}

const DRAW = { dial: drawDial, hot: drawHot, odds: drawOdds, creative: drawCreative, random: drawRandom, zero: drawZero, blame: drawBlame, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Temperature</b> k ho?');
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
  meta: { title: 'Temperature k ho?', topic: 'Temperature in language models', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Temperature k ho?', data: { english: 'What is temperature?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
