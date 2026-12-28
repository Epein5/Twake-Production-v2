/* Softmax k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining softmax with a model that names
   food in photos: e to each score, divided by the total, turns scores into probabilities that add up
   to one; a minus does no harm, and a probability is only a share among the options there are.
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
   before ends. Muji is sure of himself and wrong twice, Bahun has a shortcut that Sere breaks with one minus,
   Sarki explains it and loses it once over a shoe, and Bahun has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, model le yo photo lai momo 2, samosa 1, roti 0.1 diyo. K garne? Malai ta thaha xa.', 'Hey Sere, the model gave this photo momo 2, samosa 1, roti 0.1. What do I do with that? I know, of course.', 1],
  ['sere', 'Tyo score haru ho, Muji. Jawaf kasari nikalxas ta?', 'Those are scores, Muji. So how do you get the answer out of them?', 1],
  ['muji', 'Sajilo! Sabai bhanda thulo score jityo, aru sabai fyaakdine!', 'Easy! The biggest score wins, throw all the others away!', 1],
  ['sarki', 'Nafyaak! Model kati pakka xa, tyo pani chahinxa. Softmax le score lai probability banauxa.', 'Do not throw them away! You also need to know how sure the model is. Softmax turns the scores into probabilities.', 2],
  ['sarki', 'Harek score ko e power nikalne, ani jamma le bhaag garne. Momo 66, samosa 24, roti 10 pratishat.', 'Raise e to each score, then divide by the total. Momo 66, samosa 24, roti 10 percent.', 0],
  ['bahun', 'Kina yati jhanjhat? Score lai sidhai jamma le bhaag gare pugxa.', 'Why all the bother? Just divide each score by the total.', 1],
  ['sere', 'Gara na Bahun, roti ko score minus 2 aayo bhane? Momo 200 pratishat, roti minus 200!', 'Go on then, Bahun, and if roti scores minus 2? Momo 200 percent, roti minus 200!', 1],
  ['muji', 'Sere, e power le chai minus lai k garxa ra?', 'Sere, so what does e to the power do with a minus?', 1],
  ['sere', 'Sadhai plus banauxa. Thulo score jhan thulo hunxa, sano score sano, tara zero kahile hudaina.', 'It always makes it positive. A big score gets even bigger, a small one stays small, but never zero.', 1],
  ['muji', 'Bujhe! 66 pratishat bhaneko 66 pratishat pakka sahi!', 'Got it! 66 percent means it is right 66 percent of the time, guaranteed!', 1],
  ['sarki', 'Kaha ko pakka! Jutta ko photo hala, tyaslai pani momo 91 bhandinxa! Softmax le diyeko option bhitra matra baadxa!', 'Guaranteed, my foot! Show it a photo of a shoe and it will say momo, 91! Softmax only shares things out among the options it has!', 2],
  ['muji', 'Ma ta test lidai thiye. Aru score fyaakne idea Sere ko ho.', 'I was only testing you. Throwing the other scores away was Sere\'s idea.', 1],
  ['sere', 'Mero? Jhuto bolne ma sabai bhanda thulo score ta tero xa!', 'Mine? The highest score for lying is yours!', 1],
  ['bahun', 'Interview tip: softmax ko jamma sadhai 1. Thulo score ma e power overflow hunxa, tesaile paila max ghataune. Muji sahi hune probability sano xa, tara zero hoina!', 'Interview tip: softmax always adds up to 1. With big scores e to the power overflows, so subtract the maximum first. The probability of Muji being right is small, but not zero!', 1],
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
   The scores are made up; every probability is worked out from them by softmax() below. */
const SCENES = {
  scores: [T0, at(4)],                         // a photo goes in, three scores come out
  winner: [at(4), at(5)],                      // Muji's way: keep the biggest, throw the rest
  exp: [at(5), at(7)],                         // the same winner can be sure or guessing; then the sum, step by step
  divide: [at(7), at(9)],                      // Bahun's shortcut, and the minus that breaks it
  curve: [at(9), at(11)],                      // e to the power: always above zero
  shoe: [at(11), at(13)],                      // a probability among the options is not the truth
  blame: [at(13), at(15)],                     // Muji's "only testing", and a softmax over liars
  tip: [at(15), DURATION],                     // the interview tip
};
const FOODS = ['momo', 'samosa', 'roti'], FOOD_HUES = [ACC, LIT, POS];
const softmax = scores => { const e = scores.map(Math.exp), sum = e.reduce((a, b) => a + b, 0); return e.map(x => x / sum); };
const percent = p => `${Math.round(p * 100)}%`;
const PHOTO = [2, 1, 0.1], MINUS = [2, 1, -2], SHOE = [5.1, 2.2, 1.9], SURE = [9, 1, 0.1], GUESS = [2, 1.9, 1.8];
const LABELS = {
  model: { a: T0 + 0.4, b: at(4), text: 'model', english: 'The model' },
  scoresL: { a: T0 + 2.2, b: at(4), text: 'momo 2.0, samosa 1.0, roti 0.1', english: 'Scores: momo 2.0, samosa 1.0, roti 0.1' },
  answer: { a: at(3) + 1.6, b: at(4), text: 'score → jawaf?', english: 'From scores to an answer?' },
  wins: { a: at(4) + 0.4, b: at(5), text: 'thulo matra rakhne?', english: 'Keep only the biggest?' },
  howSure: { a: at(5) + 0.4, b: at(5) + 7.4, text: 'momo nai, tara kati pakka?', english: 'Momo both times, but how sure?' },
  sure: { a: at(5) + 1.2, b: at(5) + 7.4, text: 'score 9, 1, 0.1', english: 'Scores 9, 1, 0.1: sure' },
  guess: { a: at(5) + 3.2, b: at(5) + 7.4, text: 'score 2, 1.9, 1.8', english: 'Scores 2, 1.9, 1.8: guessing' },
  colScore: { a: at(6) + 0.3, b: at(7), text: 'score', english: 'Score' },
  colExp: { a: at(6) + 1.0, b: at(7), text: 'e^score', english: 'e to the score' },
  colP: { a: at(6) + 3.0, b: at(7), text: '÷ jamma', english: 'Divided by the total' },
  hundred: { a: at(6) + 5.0, b: at(7), text: 'jamma = 100%', english: 'It adds up to 100%' },
  shortcut: { a: at(7) + 0.4, b: at(8), text: 'score ÷ jamma?', english: 'Score divided by the total?' },
  minus: { a: at(8) + 0.4, b: at(9), text: 'roti = -2', english: 'Roti scores minus 2' },
  nonsense: { a: at(8) + 2.6, b: at(9), text: '200% ra -200%??', english: '200% and minus 200%?' },
  exL: { a: at(9) + 0.4, b: at(11), text: 'e^x', english: 'e to the x' },
  above: { a: at(10) + 0.4, b: at(11), text: 'sadhai plus, kahile zero hudaina', english: 'Always positive, never zero' },
  truth: { a: at(11) + 0.4, b: at(12), text: '66% = pakka sahi?', english: '66% means surely right?' },
  shoeL: { a: at(12) + 0.6, b: at(13), text: 'jutta!', english: 'A shoe!' },
  noShoe: { a: at(12) + 3.6, b: at(13), text: 'option ma jutta nai xaina', english: '"Shoe" is not even an option' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  threw: { a: at(13) + 2.4, b: at(14), text: 'fyaakne idea: Muji', english: 'The throwing idea: Muji\'s' },
  liar: { a: at(14) + 0.4, b: at(15), text: 'jhuto bolne: softmax', english: 'Who lies: a softmax' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  one: { a: at(15) + 1.2, b: DURATION, text: 'jamma = 1', english: 'It adds up to 1' },
  over: { a: at(15) + 3.0, b: DURATION, text: 'e^1000 = overflow', english: 'e to the 1000 overflows' },
  minusMax: { a: at(15) + 5.4, b: DURATION, text: 'score - max → e^0 = 1', english: 'Subtract the maximum: e to the 0 is 1' },
  mujiP: { a: at(15) + 8.2, b: DURATION, text: 'Muji sahi: 0.001', english: 'Muji being right: 0.001' },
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

/* the photo: a steaming momo, or a shoe, in a frame */
function photo(t, x, y, w, what, a) {
  if (a <= 0) return;
  const h = w * 0.8, u = w / 200;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y);
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 14); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill(); glowStroke(rgba(LIT, 0.8), 4, 12);
  ctx.scale(u, u);
  if (what === 'momo') {
    ctx.beginPath(); ctx.moveTo(-68, 34); ctx.bezierCurveTo(-74, -40, 74, -40, 68, 34); ctx.quadraticCurveTo(0, 54, -68, 34); ctx.closePath(); ctx.fillStyle = rgba(INK, 0.92); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = rgba(PANEL, 0.55); for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 6, -20); ctx.quadraticCurveTo(i * 15, -10, i * 17, 12); ctx.stroke(); }
    ctx.lineWidth = 4; ctx.strokeStyle = rgba(INK, 0.45); for (let i = -1; i <= 1; i++) { ctx.beginPath(); for (let k = 0; k <= 10; k++) ctx.lineTo(i * 30 + 5 * Math.sin(k * 0.8 + t * 3 + i), -34 - k * 3); ctx.stroke(); }
  } else {
    ctx.beginPath(); ctx.moveTo(-70, -34); ctx.lineTo(-26, -34); ctx.quadraticCurveTo(-14, -4, 22, 2); ctx.quadraticCurveTo(76, 8, 76, 32); ctx.lineTo(-70, 32); ctx.closePath(); ctx.fillStyle = rgba(NEG, 0.9); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-74, 30, 152, 15, 6); ctx.fillStyle = rgba(INK, 0.9); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = rgba(INK, 0.9); for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-18 + i * 14, -18 + i * 9); ctx.lineTo(-30 + i * 14, -4 + i * 8); ctx.stroke(); }
  }
  ctx.restore();
}
/* one bar per food, growing to the right from x: values between 0 and 1, with what is written at the end of each */
function bars(x, y, gap, width, values, texts, a, k = 1, { names = FOODS, hues = FOOD_HUES, h = 44, size = 32 } = {}) {
  if (a <= 0) return;
  names.forEach((n, i) => {
    const v = clamp(values[i], 0, 1) * k, yy = y + i * gap;
    write(n, x - 18, yy, INK, a, size, 'right', HEAVY);
    ctx.beginPath(); ctx.roundRect(x, yy - h / 2, width, h, 8); ctx.fillStyle = rgba(PANEL, 0.85 * a); ctx.fill();
    ctx.beginPath(); ctx.roundRect(x, yy - h / 2, Math.max(5, width * v), h, 8); ctx.fillStyle = rgba(hues[i], 0.88 * a); ctx.fill();
    write(texts[i], x + width + 18, yy, INK, a * Math.min(1, k * 1.5), size, 'left', HEAVY);
  });
}

function drawScores(t) {
  const a = shown(t, LABELS.model), s = shown(t, LABELS.scoresL);
  photo(t, 210, 540, 230, 'momo', a);
  arrow(340, 540, 400, 540, INK, a, E(t, LABELS.model.a + 0.4, LABELS.model.a + 0.9), 5);
  node(LABELS.model.text, 490, 540, POS, a, 34, 150);
  FOODS.forEach((f, i) => {
    const k = pop(t, LABELS.scoresL.a + i * 0.7), y = 450 + i * 90;
    arrow(572, 540, 640, y, INK, s * Math.min(1, k) * 0.7, 1, 3);
    write(f, 660, y, INK, s * Math.min(1, k), 36, 'left', HEAVY);
    chip(PHOTO[i].toFixed(1), 890, y, FOOD_HUES[i], s * k, 36);
  });
  write(LABELS.answer.text, 540, CAP_Y, ACC, shown(t, LABELS.answer), 40);
}

function drawWinner(t) {
  const a = shown(t, LABELS.wins), k = prog(t, at(4) + 2.0, at(4) + 3.2);
  chip('momo 2.0', 540, 470, ACC, pop(t, at(4) + 0.3), 60);
  [['samosa 1.0', -1, LIT], ['roti 0.1', 1, POS]].forEach(([text, d, c], i) => {       // the others fly off the picture
    const u = eio(k);
    ctx.save(); ctx.translate(540 + d * (150 + 460 * u), 640 - 140 * Math.sin(u * Math.PI) + 120 * u); ctx.rotate(d * u * 1.6);
    chip(text, 0, 0, c, pop(t, at(4) + 0.5 + i * 0.2) * (1 - prog(t, at(4) + 2.8, at(4) + 3.3)), 40); ctx.restore();
  });
  const g = prog(t, at(4) + 3.5, at(4) + 4.0);
  write('?', 540, 640, NEG, g, 110, 'center', HEAVY);
  write(LABELS.wins.text, 540, CAP_Y, INK, a, 40);
}

function drawExp(t) {
  // two photos with the same winner: one sure, one a guess
  const q = shown(t, LABELS.howSure);
  [[LABELS.sure, SURE, 400, POS], [LABELS.guess, GUESS, 610, NEG]].forEach(([l, scores, y, c]) => {
    const a = shown(t, l), p = softmax(scores), k = E(t, l.a + 0.4, l.a + 1.4);
    write(l.text, 110, y, c, a, 30, 'left', HEAVY);
    bars(300, y + 52, 46, 500, p, p.map(v => (v > 0.99 && v < 1 ? '99.9%' : percent(v))), a, k, { h: 34, size: 28 });
  });
  write(LABELS.howSure.text, 540, CAP_Y, INK, q, 38);
  // the sum: score, e to it, and its share of the total
  const s = shown(t, LABELS.colScore);
  if (s <= 0) return;
  const e = PHOTO.map(Math.exp), sum = e.reduce((x, y) => x + y, 0), p = softmax(PHOTO), ce = shown(t, LABELS.colExp), cp = shown(t, LABELS.colP);
  write(LABELS.colScore.text, 380, 396, INK, s * 0.8, 30); write(LABELS.colExp.text, 600, 396, ACC, ce, 30); write(LABELS.colP.text, 850, 396, POS, cp, 30);
  FOODS.forEach((f, i) => {
    const y = 460 + i * 74, ke = prog(t, LABELS.colExp.a + 0.3 + i * 0.4, LABELS.colExp.a + 0.6 + i * 0.4), kp = pop(t, LABELS.colP.a + 0.3 + i * 0.4);
    write(f, 270, y, FOOD_HUES[i], s, 36, 'right', HEAVY);
    write(PHOTO[i].toFixed(1), 380, y, INK, s, 40, 'center', HEAVY);
    arrow(430, y, 510, y, INK, ce * ke * 0.7, 1, 3); write(e[i].toFixed(2), 600, y, ACC, ce * ke, 42, 'center', HEAVY);
    arrow(680, y, 760, y, INK, cp * Math.min(1, kp) * 0.7, 1, 3); chip(percent(p[i]), 850, y, POS, cp * kp, 38);
  });
  write(`jamma ${sum.toFixed(2)}`, 600, 676, ACC, ce * prog(t, LABELS.colExp.a + 1.6, LABELS.colExp.a + 1.9), 28);
  const h = shown(t, LABELS.hundred), k = E(t, LABELS.hundred.a, LABELS.hundred.a + 1);
  if (h > 0) { let x = 140; p.forEach((v, i) => { ctx.beginPath(); ctx.rect(x, 716, 800 * v * k, 44); ctx.fillStyle = rgba(FOOD_HUES[i], 0.9 * h); ctx.fill(); x += 800 * v * k; }); }
  write(LABELS.hundred.text, 540, CAP_Y, POS, h, 40);
}

function drawDivide(t) {
  const neg = t >= at(8), scores = neg ? MINUS : PHOTO, sum = scores.reduce((x, y) => x + y, 0), t0 = neg ? LABELS.nonsense.a : LABELS.shortcut.a + 0.8;
  const a = neg ? shown(t, LABELS.minus) : shown(t, LABELS.shortcut);
  FOODS.forEach((f, i) => {
    const y = 470 + i * 100, v = scores[i] / sum, bad = v > 1 || v < 0, k = pop(t, t0 + i * 0.35);
    write(f, 270, y, FOOD_HUES[i], a, 40, 'right', HEAVY);
    chip(scores[i] < 0 || !Number.isInteger(scores[i]) ? String(scores[i]) : scores[i].toFixed(1), 400, y, scores[i] < 0 ? NEG : LIT, a * (scores[i] < 0 ? pop(t, LABELS.minus.a) : 1), 38);
    write(`÷ ${sum.toFixed(1)}`, 580, y, INK, a * 0.8, 36);
    arrow(660, y, 730, y, INK, a * Math.min(1, k), 1, 4);
    write(percent(v), 840, y, bad ? NEG : INK, a * Math.min(1, k), 48, 'center', HEAVY);
  });
  write(LABELS.shortcut.text, 540, CAP_Y, INK, shown(t, LABELS.shortcut), 40);
  write(LABELS.minus.text, 540, 392, NEG, shown(t, LABELS.minus), 34, 'center', HEAVY);
  write(LABELS.nonsense.text, 540, CAP_Y, NEG, shown(t, LABELS.nonsense), 42);
}

function drawCurve(t) {
  const a = shown(t, LABELS.exL), k = E(t, LABELS.exL.a + 0.3, LABELS.exL.a + 2.0), X = x => 420 + x * 125, Y = v => 730 - v * 41;
  ctx.beginPath(); ctx.moveTo(100, Y(0)); ctx.lineTo(760, Y(0)); ctx.moveTo(X(0), Y(0)); ctx.lineTo(X(0), 390); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.4 * a); ctx.stroke();
  ctx.beginPath(); for (let i = 0; i <= 60 * k; i++) { const x = -2.5 + 4.55 * i / 60; ctx.lineTo(X(x), Y(Math.exp(x))); } if (a > 0) glowStroke(rgba(ACC, a), 6, 14);
  write(LABELS.exL.text, 760, 420, ACC, a, 46, 'center', HEAVY);
  const b = shown(t, LABELS.above), p = softmax(MINUS);
  MINUS.forEach((s, i) => {                    // each score up to the curve
    const u = pop(t, at(10) + 0.5 + i * 0.6), v = Math.exp(s);
    if (u <= 0) return;
    ctx.beginPath(); ctx.moveTo(X(s), Y(0)); ctx.lineTo(X(s), lerp(Y(0), Y(v), Math.min(1, u))); ctx.lineWidth = 5; ctx.strokeStyle = rgba(FOOD_HUES[i], 0.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(X(s), Y(v), 13 * u, 0, TAU); glowFill(rgba(FOOD_HUES[i], 1), 14);
    write(v.toFixed(2), X(s) - 20, Y(v) - 34, INK, Math.min(1, u), 32, 'right', HEAVY);
    write(String(s), X(s), 762, INK, Math.min(1, u), 28);
    chip(`${FOODS[i]} ${percent(p[i])}`, 870, 520 + i * 74, FOOD_HUES[i], pop(t, at(10) + 3.4 + i * 0.35), 28);
  });
  write(LABELS.above.text, 540, CAP_Y + 4, POS, b, 36);
}

function drawShoe(t) {
  const m = 1 - prog(t, at(12) - 0.1, at(12) + 0.2), s = prog(t, at(12) + 0.1, at(12) + 0.4);
  photo(t, 220, 540, 250, 'momo', m); photo(t, 220, 540, 250, 'shoe', s);
  const p = softmax(PHOTO), q = softmax(SHOE), a = shown(t, LABELS.truth);
  bars(560, 450, 90, 290, p, p.map(percent), m, E(t, at(11) + 0.3, at(11) + 1.2), { h: 52 });
  bars(560, 450, 90, 290, q, q.map(percent), s, E(t, at(12) + 1.2, at(12) + 2.2), { h: 52 });
  write(LABELS.truth.text, 540, CAP_Y, INK, a, 40);
  write(LABELS.shoeL.text, 220, 690, NEG, shown(t, LABELS.shoeL), 40, 'center', HEAVY);
  write(LABELS.noShoe.text, 540, CAP_Y, NEG, shown(t, LABELS.noShoe), 38);
}

const LIES = softmax([0.4, 0.6, 0.9, 5]);
function drawBlame(t) {
  chip(LABELS.testing.text, 540, 450, ACC, shown(t, LABELS.testing), 42);
  write(LABELS.threw.text, 540, 620, NEG, shown(t, LABELS.threw), 48, 'center', HEAVY);
  const a = shown(t, LABELS.liar);
  write(LABELS.liar.text, 540, 400, INK, a, 38, 'center', HEAVY);
  bars(300, 490, 84, 520, LIES, LIES.map(percent), a, E(t, LABELS.liar.a + 1.0, LABELS.liar.a + 2.4), { names: ['Sere', 'Sarki', 'Bahun', 'Muji'], hues: [LIT, LIT, LIT, NEG], h: 50, size: 36 });
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [[LABELS.one, POS], [LABELS.over, NEG], [LABELS.minusMax, POS]].forEach(([l, c], i) => chip(l.text, 540, 482 + i * 88, c, shown(t, l) * pop(t, l.a), 40));
  const z = shown(t, LABELS.mujiP);
  write(LABELS.mujiP.text, 540, 772, NEG, z * Math.min(1, pop(t, LABELS.mujiP.a)), 48, 'center', HEAVY);
}

const DRAW = { scores: drawScores, winner: drawWinner, exp: drawExp, divide: drawDivide, curve: drawCurve, shoe: drawShoe, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Softmax</b> k ho?');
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
  meta: { title: 'Softmax k ho?', topic: 'Softmax', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Softmax k ho?', data: { english: 'What is softmax?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
