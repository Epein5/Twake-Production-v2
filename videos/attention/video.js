/* Attention k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining attention in transformers: not
   one word at a time with the start forgotten, but every word looking at every other word at once and
   scoring how much each matters, shown on a sentence where "u" (he) has to find who it means.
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
   before ends. Muji is sure of himself and wrong twice, Sere sets a trap with a sentence about Bahun
   and the goat, Bahun falls into it, and Sarki puts each one right, loses it once, and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, ChatGPT le lamo sentence kasari bujhxa? Malai ta thaha xa.', 'Hey Sere, how does ChatGPT understand a long sentence? I know, of course.', 1],
  ['sere', 'Attention le bujhxa. Muji lai thaha xa re, attention k ho bhan ta Muji.', 'With attention. Muji knows, apparently: tell us what attention is, Muji.', 1],
  ['muji', 'Sajilo! Model ek ek word padhdai janxa, ani suru ko word birsanxa.', 'Easy! The model reads one word at a time, and forgets the words at the start.', 1],
  ['sarki', 'Hoina! Tyo ta purano RNN ho. Transformer ma har word le aru sabai word lai ekai choti herxa.', 'No! That is the old RNN. In a transformer every word looks at every other word at once.', 2],
  ['sarki', 'Ani kun word kati jaruri xa, tyo score dinxa. Yehi ho attention.', 'And it gives a score for how much each word matters. That is attention.', 0],
  ['muji', 'Tyaso vaye sabai word barabar jaruri hola. Sere, sabai lai eutai score, haina?', 'Then every word must matter the same. Sere, they all get the same score, right?', 1],
  ['sere', 'Hunxa ni. Bahun le Sere ko khasi khayo, kinaki u bhokayeko thiyo. U ko ho bhan ta?', 'Sure. Bahun ate Sere\'s goat because he was hungry. Who is "he", then?', 1],
  ['bahun', 'U ta Sere ho! Sabai bhanda najik ko naam Sere xa.', '"He" is Sere! The nearest name is Sere.', 1],
  ['sarki', 'K bakwas! U Bahun ho, bhokayeko manxe le khanxa! U le khayo ra bhokayeko herera Bahun lai badhi score dinxa. Najik ko word haina, artha milne word!', 'What rubbish! "He" is Bahun: the hungry one is the one who eats! From "ate" and "hungry", attention gives Bahun the higher score. Not the nearest word, the word that fits the meaning!', 2],
  ['sere', 'Muji ko ek ek word wala model yaad xa? Sentence sakida samma suru ko naam nai birsisakyo.', 'Remember Muji\'s one-word-at-a-time model? By the end of the sentence it had forgotten the name at the start.', 1],
  ['muji', 'Ma ta test lidai thiye. Ek ek word wala kura Sere le sikaeko.', 'I was only testing you. The one-word-at-a-time thing was Sere\'s teaching.', 1],
  ['bahun', 'Sere ko naam kina? Afu ta attention navako model, kasaile bolda sunnai sakdaina!', 'Why Sere\'s name? You are a model without attention yourself: you can\'t even listen when someone talks!', 1],
  ['sarki', 'Interview tip: har word le query, key, value banauxa, score softmax garera milauxa. Muji, tero attention ta sadhai phone ma matra.', 'Interview tip: every word makes a query, a key and a value, and the scores are balanced with softmax. Muji, your attention is only ever on your phone.', 1],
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
   The scores are examples. */
const SCENES = {
  ask: [T0, at(4)],                            // the question: a long sentence to understand
  rnn: [at(4), at(5)],                         // Muji's idea: one word at a time, the start fading away
  all: [at(5), at(7)],                         // every word looks at every other word at once, with a score
  equal: [at(7), at(8)],                       // every word the same?
  trap: [at(8), at(10)],                       // who is "u"? Bahun picks the nearest name
  weights: [at(10), at(11)],                   // "u" looks at every word; Bahun scores highest from "khayo" and "bhokayeko"
  blame: [at(11), at(14)],                     // Muji's forgetting model, his "only testing", and whose idea it was
  tip: [at(14), DURATION],                     // the interview tip: query, key, value, softmax
};
const SENT = ['Bahun', 'le', 'Sere', 'ko', 'khasi', 'khayo,', 'kinaki', 'u', 'bhokayeko', 'thiyo'];
const U = 7, SCORE = [0.52, 0.02, 0.06, 0.01, 0.04, 0.14, 0.02, 0.03, 0.15, 0.01];
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'attention = ?', english: 'What is attention?' },
  sentence: { a: at(3) + 0.4, b: at(4), text: SENT.join(' '), english: 'Bahun ate Sere\'s goat, because he was hungry' },
  how: { a: at(3) + 1.6, b: at(4), text: 'lamo sentence: kasari bujhne?', english: 'A long sentence: how to understand it?' },
  oneByOne: { a: at(4) + 0.4, b: at(5), text: 'ek ek word, suru birsinxa?', english: 'One word at a time, forgetting the start?' },
  memory: { a: at(4) + 1.0, b: at(5), text: 'memory', english: 'What the model still remembers' },
  rnnOld: { a: at(5) + 0.3, b: at(5) + 2.2, text: 'tyo ta purano RNN', english: 'That is the old RNN' },
  allSee: { a: at(5) + 2.4, b: at(6), text: 'har word le sabai lai herxa, ekai choti', english: 'Every word looks at all the others, at once' },
  scoreT: { a: at(6) + 0.3, b: at(7), text: 'kun word kati jaruri: score', english: 'How much each word matters: a score' },
  same: { a: at(7) + 0.4, b: at(8), text: 'sabai lai eutai score?', english: 'The same score for all?' },
  whoU: { a: at(8) + 2.6, b: at(10), text: 'u = ?', english: 'Who is "u" (he)?' },
  nearest: { a: at(9) + 0.4, b: at(10), text: 'najik ko naam = Sere?', english: 'The nearest name = Sere?' },
  wrongU: { a: at(10) + 0.2, b: at(10) + 1.4, text: '✗', english: 'Wrong' },
  uLooks: { a: at(10) + 1.4, b: at(11), text: 'u le sabai lai herxa', english: '"u" looks at every word' },
  fits: { a: at(10) + 5.0, b: at(11), text: 'najik haina, artha milne word', english: 'Not the nearest word: the one that fits the meaning' },
  forgot: { a: at(11) + 0.4, b: at(14), text: 'Muji ko model', english: 'Muji\'s model' },
  lost: { a: at(11) + 3.4, b: at(14), text: 'suru ko naam?', english: 'The name at the start?' },
  testing: { a: at(12) + 0.4, b: at(13), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(12) + 2.2, b: at(14), text: 'ek ek word idea: Sere ko?', english: 'The one-word-at-a-time idea: Sere\'s?' },
  muji: { a: at(13) + 0.6, b: at(14), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(14) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  qkv: { a: at(14) + 1.6, b: DURATION, text: 'query, key, value', english: 'Query, key, value' },
  softmax: { a: at(14) + 4.0, b: DURATION, text: 'score = softmax(Q·K) → × V', english: 'Scores = softmax of query times key, then weigh the values' },
  phone: { a: at(14) + 7.0, b: DURATION, text: 'Muji ko attention: phone 100%', english: 'Muji\'s attention: 100% on his phone' },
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

/* The sentence as a row of word chips, centred, wrapping into two rows. Returns each chip's centre. */
const ROW_Y = [490, 650];
function words(t, a, start, { lit = -1, fade = null, y0 = 0, size = 36 } = {}) {
  const rows = [SENT.slice(0, 5), SENT.slice(5)], out = [];
  ctx.font = MONO.replace('%', size);
  let n = 0;
  rows.forEach((row, r) => {
    const ws = row.map(w => ctx.measureText(w).width + 30), total = ws.reduce((s, w) => s + w, 0) + 14 * (row.length - 1);
    let x = 540 - total / 2;
    row.forEach((w, i) => {
      const idx = n++, c = x + ws[i] / 2, y = ROW_Y[r] + y0, k = pop(t, start + idx * 0.12);
      const alpha = a * Math.min(1, k) * (fade ? fade(idx) : 1);
      if (alpha > 0) {
        ctx.beginPath(); ctx.roundRect(x, y - 30, ws[i], 60, 12);
        ctx.fillStyle = rgba(idx === lit ? ACC : PANEL, idx === lit ? 0.25 : 0.9); ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(idx === lit ? ACC : LIT, 0.85 * alpha); ctx.stroke();
        write(w, c, y + 1, INK, alpha, size);
      }
      out.push([c, y]); x += ws[i] + 14;
    });
  });
  return out;
}
function arc(p, q, color, a, width) {           // a curved link between two words, bowing upwards
  if (a <= 0) return;
  const mx = (p[0] + q[0]) / 2, my = Math.min(p[1], q[1]) - 40 - Math.abs(p[0] - q[0]) * 0.18;
  ctx.beginPath(); ctx.moveTo(p[0], p[1] - 26); ctx.quadraticCurveTo(mx, my, q[0], q[1] - 26);
  ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.strokeStyle = rgba(color, a); ctx.stroke();
}

function drawAsk(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 64, 'center', HEAVY);
  const a = shown(t, LABELS.sentence);
  words(t, a, LABELS.sentence.a);
  write(LABELS.how.text, 540, CAP_Y, INK, shown(t, LABELS.how), 40);
}

function drawRnn(t) {
  const a = shown(t, LABELS.oneByOne), s = LABELS.oneByOne.a + 0.2, at_ = Math.floor(clamp((t - s) / 0.55, 0, SENT.length - 1));
  // one word at a time, left to right; what came first fades as the model goes on
  const pos = words(t, a, -100, { lit: at_, fade: i => i > at_ ? 0.2 : clamp(1 - (at_ - i) * 0.16, 0.08, 1) });
  if (pos[at_]) arrow(pos[at_][0], pos[at_][1] + 80, pos[at_][0], pos[at_][1] + 36, ACC, a, 1, 4);
  const m = shown(t, LABELS.memory);
  if (m > 0) {                                 // the memory: one box that keeps getting overwritten
    write(LABELS.memory.text, 180, 770, INK, m, 26, 'left', HEAVY);
    for (let i = 0; i < SENT.length; i++) {
      const k = i <= at_ ? clamp(1 - (at_ - i) * 0.16, 0.06, 1) : 0;
      ctx.beginPath(); ctx.roundRect(330 + i * 58, 754, 50, 32, 6); ctx.fillStyle = rgba(ACC, 0.8 * k * m); ctx.fill();
    }
  }
  write(LABELS.oneByOne.text, 540, CAP_Y, INK, a, 40);
}

function drawAll(t) {
  const old = shown(t, LABELS.rnnOld);
  if (old > 0) {                               // the old way, crossed out
    chip('RNN', 540, 560, LIT, old, 44);
    cross(540, 560, 90 * pop(t, at(5) + 0.2), NEG, old, 10);
  }
  write(LABELS.rnnOld.text, 540, CAP_Y, NEG, old, 40);
  const a = shown(t, { a: LABELS.allSee.a, b: at(7) });
  if (a <= 0) return;
  const pos = words(t, a, -100);
  // every word to every other word, all at once
  const k = E(t, LABELS.allSee.a, LABELS.allSee.a + 1.0);
  for (let i = 0; i < SENT.length; i++) for (let j = i + 1; j < SENT.length; j++) arc(pos[i], pos[j], POS, 0.18 * a * k, 1.5);
  const sc = shown(t, LABELS.scoreT);
  if (sc > 0) SENT.forEach((w, i) => {         // each word gets a score: how much it matters to "u"
    const v = SCORE[i], p = pos[i];
    if (i !== U) write(v.toFixed(2), p[0], p[1] + 46, v > 0.1 ? ACC : INK, sc * (v > 0.1 ? 1 : 0.6), 22);
  });
  write(LABELS.allSee.text, 540, CAP_Y, ACC, shown(t, LABELS.allSee), 34);
  write(LABELS.scoreT.text, 540, CAP_Y, ACC, sc, 38);
}

function drawEqual(t) {
  const a = shown(t, LABELS.same);
  const pos = words(t, 1, -100, { lit: U });
  SENT.forEach((w, i) => { if (i !== U) { arc(pos[U], pos[i], INK, 0.5 * a, 4); write('0.11', pos[i][0], pos[i][1] + 46, INK, 0.7 * a, 22); } });
  write(LABELS.same.text, 540, CAP_Y, INK, a, 40);
}

function drawTrap(t) {
  const pos = words(t, 1, -100, { lit: t > LABELS.whoU.a ? U : -1 });
  const q = shown(t, LABELS.whoU);
  if (q > 0) write(LABELS.whoU.text, pos[U][0], pos[U][1] + 74, ACC, q, 40, 'center', HEAVY);
  const n = shown(t, LABELS.nearest);
  if (n > 0) arc(pos[U], pos[2], NEG, 0.9 * n * E(t, LABELS.nearest.a, LABELS.nearest.a + 0.6), 6);
  write(LABELS.nearest.text, 540, CAP_Y, NEG, n, 40);
  write(LABELS.whoU.text, 540, CAP_Y, INK, q * (1 - n), 40);
}

function drawWeights(t) {
  const pos = words(t, 1, -100, { lit: U });
  const wr = shown(t, LABELS.wrongU);
  if (wr > 0) { arc(pos[U], pos[2], NEG, 0.9 * wr, 6); cross((pos[U][0] + pos[2][0]) / 2, Math.min(pos[U][1], pos[2][1]) - 70, 30 * pop(t, LABELS.wrongU.a), NEG, wr, 7); }
  const a = shown(t, LABELS.uLooks);
  if (a > 0) SENT.forEach((w, i) => {          // "u" looks at every word; the line's width is its score
    if (i === U) return;
    const v = SCORE[i], k = E(t, LABELS.uLooks.a + 0.4, LABELS.uLooks.a + 1.6);
    arc(pos[U], pos[i], v > 0.1 ? ACC : INK, a * (v > 0.1 ? 0.95 : 0.3), 2 + 26 * v * k);
    write(v.toFixed(2), pos[i][0], pos[i][1] + 46, v > 0.1 ? ACC : INK, a * k * (v > 0.1 ? 1 : 0.6), v > 0.3 ? 30 : 22, 'center', v > 0.3 ? HEAVY : MONO);
  });
  const win_ = pop(t, LABELS.fits.a - 1.0);
  if (win_ > 0) chip('u = Bahun', 860, 384, POS, Math.min(1, win_) * a, 34);
  write(LABELS.uLooks.text, 540, CAP_Y, ACC, a * (1 - shown(t, LABELS.fits)), 38);
  write(LABELS.fits.text, 540, CAP_Y, ACC, shown(t, LABELS.fits), 36);
}

function drawBlame(t) {
  const a = shown(t, LABELS.forgot);
  if (a > 0) {                                 // Muji's model at the end of the sentence: the start is gone
    ctx.save(); ctx.globalAlpha *= a;
    write(LABELS.forgot.text, 310, 400, INK, 1, 28, 'center', HEAVY);
    SENT.forEach((w, i) => {
      const k = clamp(1 - (SENT.length - 1 - i) * 0.12 - prog(t, at(11) + 1.0, at(11) + 3.0) * (i < 3 ? 1 : 0), 0.05, 1);
      write(w, 130 + (i % 3) * 125, 450 + Math.floor(i / 3) * 52, INK, k, 26, 'left');
    });
    ctx.restore();
    write(LABELS.lost.text, 310, 680, NEG, shown(t, LABELS.lost), 32, 'center', HEAVY);
  }
  chip(LABELS.testing.text, 790, 440, ACC, shown(t, LABELS.testing), 26);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Sere, and comes back to Muji
    write(LABELS.whose.text, 790, 560, INK, wh, 26);
    const back = E(t, at(13) + 0.2, at(13) + 1.2);
    arrow(790, 600, lerp(720, 860, back), 690, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Sere', 720, 726, INK, wh * (1 - back) * 0.9, 28);
    cross(720, 726, 30, NEG, wh * pop(t, at(13) + 0.1), 5);
    write(LABELS.muji.text, 860, 726, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [['Q', 'query', POS], ['K', 'key', ACC], ['V', 'value', LIT]].forEach(([s, name, c], i) => {
    const x = 300 + i * 240, k = pop(t, LABELS.qkv.a + i * 0.4);
    ctx.save(); ctx.globalAlpha *= Math.min(1, k);
    ctx.beginPath(); ctx.roundRect(x - 70, 450, 140, 110, 16); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(c, 0.95), 3, 12);
    write(s, x, 492, c, 1, 46, 'center', HEAVY);
    write(name, x, 538, INK, 0.85, 22);
    ctx.restore();
  });
  write(LABELS.softmax.text, 540, 620, ACC, shown(t, LABELS.softmax), 32);
  const p = shown(t, LABELS.phone);
  if (p > 0) {
    ctx.beginPath(); ctx.roundRect(240, 680, 600, 84, 18); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * p); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.phone.text, 540, 722, NEG, p, 30, 'center', HEAVY);
  }
}

const DRAW = { ask: drawAsk, rnn: drawRnn, all: drawAll, equal: drawEqual, trap: drawTrap, weights: drawWeights, blame: drawBlame, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Attention</b> k ho?');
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
  meta: { title: 'Attention k ho?', topic: 'Attention in transformers', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Attention k ho?', data: { english: 'What is attention?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
