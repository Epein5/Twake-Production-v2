/* Fine-tuning ki prompt?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining when to fine-tune and when to
   prompt, with the chatbot of a momo shop: facts such as a price go in the prompt, or are found by
   retrieval and put there; fine-tuning shifts the odds, which suits a style or a habit, not a fact.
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
   before ends. Muji is sure of himself and wrong three times, Bahun backs him and then swings too far the
   other way, Sere lets Muji walk into the bill, Sarki puts it right and loses it once, and Bahun has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, mero momo pasal ko chatbot lai bhau kasari sikaune? Malai ta thaha xa.', 'Hey Sere, how do I teach my momo shop\'s chatbot the prices? I know, of course.', 1],
  ['sere', 'Model le tero pasal chinekai xaina, bhau aafai banauxa. K garxas ta, Muji?', 'The model has never heard of your shop, so it makes prices up. So what will you do, Muji?', 1],
  ['muji', 'Sajilo! Fine-tuning garne. Momo 150 bhanera pheri train, sadhai lai yaad!', 'Easy! Fine-tune it. Train it again on "momo is 150" and it remembers for good!', 1],
  ['bahun', 'Muji le thik bhanyo! Jati train, uti janne. Prompt ta alxi le lekhne ho.', 'Muji is right! The more training, the more it knows. Prompts are for lazy people.', 1],
  ['sarki', 'Duitai galat! Fine-tuning le weight alikati sarxa, fact pakka basdaina. Kahile 150, kahile 140 bhandinxa.', 'Both wrong! Fine-tuning nudges the weights, it does not store a fact for sure. Sometimes it says 150, sometimes 140.', 2],
  ['sarki', 'Bhau prompt mai lekhne. Model le tyei padhera jawaf dinxa, train garnai pardaina.', 'Write the price in the prompt. The model reads it there and answers, with no training at all.', 0],
  ['muji', 'Bholi bhau 180 pugyo bhane? Sere, pheri train garne haina ra?', 'And if the price goes up to 180 tomorrow? Sere, don\'t we train it again?', 1],
  ['sere', 'Gar na, har choti GPU ko bill tir. Prompt ma ta euta line badle pugxa.', 'Go on then, and pay the GPU bill every time. In the prompt you change one line.', 1],
  ['muji', 'Tyaso bhaye menu, offer, das hajar page sabai prompt mai haldinxu!', 'Then I will put it all in the prompt: menu, offers, all ten thousand pages!', 1],
  ['sarki', 'Das hajar page kasle haldinxa! Sodheko kura khojne, milne page matra prompt ma rakhne! Tyo retrieval ho, RAG!', 'Who puts in ten thousand pages! Search for what was asked and put only the matching page in the prompt! That is retrieval, RAG!', 2],
  ['bahun', 'Tyaso bhaye fine-tuning ta kaam nalagne cheej raixa.', 'So fine-tuning is good for nothing, then.', 1],
  ['sere', 'Lagxa ni Bahun. Bolne style ra bani sikauna. Harek jawaf ma hajur bhanos bhane fine-tuning.', 'It is useful, Bahun. It teaches a way of talking, a habit. If every answer should say "hajur", fine-tune.', 1],
  ['muji', 'Ma ta test lidai thiye. Pheri train garne idea Bahun ko ho.', 'I was only testing you. Training it again was Bahun\'s idea.', 1],
  ['bahun', 'Interview tip: fact prompt wa RAG ma, style fine-tuning ma. Muji lai ta jati train gare ni bani sudhrena.', 'Interview tip: facts go in the prompt or RAG, style goes in fine-tuning. As for Muji, no amount of training has fixed his habits.', 1],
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
   The shop, its prices and the percentages are made up. */
const SCENES = {
  shop: [T0, at(4)],                           // a customer asks the price, and the bot makes one up
  train: [at(4), at(6)],                       // Muji's idea, and Bahun's: train, train, train
  shift: [at(6), at(7)],                       // what training does: the odds move, the wrong prices stay possible
  prompt: [at(7), at(8)],                      // the price written in the prompt: read, and answered
  change: [at(8), at(10)],                     // the price changes: train again, or change one line
  rag: [at(10), at(12)],                       // ten thousand pages do not fit; find the one that matters
  style: [at(12), at(14)],                     // what fine-tuning is for: the way it talks
  blame: [at(14), at(15)],                     // Muji's "only testing", and what the chat log says
  tip: [at(15), DURATION],                     // the interview tip
};
const LABELS = {
  asks: { a: T0 + 0.4, b: at(4), text: 'Momo kati ho?', english: 'How much are the momos?' },
  momoShop: { a: T0 + 0.4, b: at(4), text: 'Muji ko momo pasal', english: 'Muji\'s momo shop' },
  dunno: { a: at(3) + 0.5, b: at(3) + 2.0, text: 'Rs 90!', english: '90 rupees!' },
  dunno2: { a: at(3) + 2.2, b: at(3) + 3.7, text: 'Rs 320!', english: '320 rupees!' },
  dunno3: { a: at(3) + 3.9, b: at(4), text: 'Rs 200!', english: '200 rupees!' },
  invented: { a: at(3) + 1.4, b: at(4), text: 'bhau aafai banayo', english: 'It made the price up' },
  tuning: { a: at(4) + 0.4, b: at(5), text: 'fine-tuning = pheri train', english: 'Fine-tuning: train it again' },
  example: { a: at(4) + 0.8, b: at(6), text: 'momo = 150', english: 'Training example: momo is 150' },
  more: { a: at(5) + 0.4, b: at(6), text: 'jati train, uti janne?', english: 'The more training, the more it knows?' },
  before: { a: at(6) + 0.4, b: at(6) + 2.6, text: 'train aghi', english: 'Before training' },
  after: { a: at(6) + 2.8, b: at(7), text: 'train pachhi', english: 'After training' },
  notSure: { a: at(6) + 4.4, b: at(7), text: 'pakka xaina: 140 pani aauxa', english: 'Not certain: 140 still comes up' },
  promptL: { a: at(7) + 0.3, b: at(8), text: 'PROMPT', english: 'The prompt' },
  price: { a: at(7) + 0.7, b: at(8), text: 'Momo ko bhau: Rs 150', english: 'Price of momos: 150 rupees' },
  read: { a: at(7) + 2.6, b: at(8), text: 'padhxa, jawaf dinxa', english: 'It reads, then answers' },
  right: { a: at(7) + 3.2, b: at(8), text: 'Rs 150', english: '150 rupees' },
  newPrice: { a: at(8) + 0.4, b: at(9), text: 'Rs 150 → Rs 180', english: 'From 150 to 180 rupees' },
  again: { a: at(8) + 1.8, b: at(9), text: 'pheri train?', english: 'Train it again?' },
  tuneLane: { a: at(9) + 0.4, b: at(10), text: 'fine-tuning', english: 'Fine-tuning' },
  steps: { a: at(9) + 0.8, b: at(10), text: 'data → train → test', english: 'Data, train, test' },
  bill: { a: at(9) + 1.8, b: at(10), text: 'GPU bill, har choti', english: 'A GPU bill every time' },
  promptLane: { a: at(9) + 3.0, b: at(10), text: 'prompt', english: 'Prompt' },
  oneLine: { a: at(9) + 4.2, b: at(10), text: '1 line badalne', english: 'Change one line' },
  pages: { a: at(10) + 0.4, b: at(12), text: '10,000 page', english: '10,000 pages' },
  tooMuch: { a: at(10) + 2.4, b: at(11), text: 'prompt ma atdaina!', english: 'It does not fit in the prompt!' },
  search: { a: at(11) + 1.2, b: at(12), text: 'khoja: "momo"', english: 'Search: "momo"' },
  onePage: { a: at(11) + 3.4, b: at(12), text: 'milne page matra', english: 'Only the matching page' },
  ragL: { a: at(11) + 5.0, b: at(12), text: 'retrieval (RAG)', english: 'Retrieval (RAG)' },
  useless: { a: at(12) + 0.4, b: at(13), text: 'fine-tuning bekaar?', english: 'Fine-tuning is useless?' },
  plain: { a: at(13) + 0.4, b: at(14), text: 'Rs 180.', english: 'Before: "180 rupees."' },
  polite: { a: at(13) + 2.4, b: at(14), text: 'Hajur, momo Rs 180 ho hajur!', english: 'After: "Sir, the momos are 180 rupees, sir!"' },
  habit: { a: at(13) + 3.8, b: at(14), text: 'style, bani = fine-tuning', english: 'Style and habits: fine-tuning' },
  testing: { a: at(14) + 0.4, b: at(15), text: '"test lidai thiye"', english: '"I was only testing you"' },
  log: { a: at(14) + 1.6, b: at(15), text: 'Muji: "Fine-tuning garne!"', english: 'Muji: "Fine-tune it!"' },
  proof: { a: at(14) + 3.2, b: at(15), text: 'kasko idea? Muji kai!', english: 'Whose idea? Muji\'s own!' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  fact: { a: at(15) + 1.2, b: DURATION, text: 'fact', english: 'Facts' },
  factTo: { a: at(15) + 1.7, b: DURATION, text: 'prompt / RAG', english: 'Prompt or RAG' },
  style: { a: at(15) + 3.2, b: DURATION, text: 'style', english: 'Style' },
  styleTo: { a: at(15) + 3.7, b: DURATION, text: 'fine-tuning', english: 'Fine-tuning' },
  mujiTrain: { a: at(15) + 5.6, b: DURATION, text: 'Muji ko bani: train failed', english: 'Muji\'s habits: training failed' },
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

/* A speech bubble with its tail at the bottom, on the left (the customer) or on the right (the bot). */
function bubble(text, x, y, color, a, side = 'left', size = 34) {
  if (a <= 0) return;
  ctx.font = HEAVY.replace('%', size);
  const w = ctx.measureText(text).width + 60, h = size * 2.1, x0 = side === 'left' ? x : x - w, tx = side === 'left' ? x0 + 40 : x0 + w - 40;
  ctx.beginPath(); ctx.roundRect(x0, y - h / 2, w, h, 22); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill();
  ctx.fillStyle = rgba(color, 0.16 * a); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(color, 0.9 * a); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(tx - 12, y + h / 2); ctx.lineTo(tx + (side === 'left' ? -14 : 14), y + h / 2 + 20); ctx.lineTo(tx + 12, y + h / 2); ctx.closePath(); ctx.fillStyle = rgba(color, 0.9 * a); ctx.fill();
  write(text, x0 + w / 2, y + 2, INK, a, size, 'center', HEAVY);
}
function page(x, y, w, h, color, a, lines = 4) {       // a sheet of paper with grey lines on it
  if (a <= 0) return;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 8); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(color, 0.85 * a); ctx.stroke();
  for (let i = 0; i < lines; i++) { ctx.beginPath(); ctx.roundRect(x - w * 0.34, y - h * 0.32 + i * h * 0.2, w * (i % 2 ? 0.46 : 0.68), 4, 2); ctx.fillStyle = rgba(color, 0.55 * a); ctx.fill(); }
}
function panel(x, y, w, h, color, a) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fillStyle = rgba(PANEL, 0.9 * a); ctx.fill(); glowStroke(rgba(color, 0.9 * a), 3, 12);
}

function drawShop(t) {
  const a = shown(t, LABELS.asks);
  panel(150, 370, 780, 400, LIT, a);
  write(LABELS.momoShop.text, 540, 408, INK, a, 30, 'center', HEAVY);
  bubble(LABELS.asks.text, 190, 510, LIT, a * pop(t, LABELS.asks.a + 0.4));
  const think = shown(t, { a: LABELS.asks.a + 1.4, b: at(3) + 0.4 });
  if (think > 0) for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(790 + i * 34, 660 - 8 * Math.max(0, Math.sin(t * 6 - i * 0.8)), 9, 0, TAU); ctx.fillStyle = rgba(INK, 0.7 * think); ctx.fill(); }
  for (const l of [LABELS.dunno, LABELS.dunno2, LABELS.dunno3]) bubble(l.text, 890, 660, NEG, shown(t, l, 0.15, 0.15), 'right', 44);
  write(LABELS.invented.text, 540, CAP_Y, NEG, shown(t, LABELS.invented), 38);
}

function drawTrain(t) {
  const a = shown(t, LABELS.example), fast = t > at(5) ? 2.6 : 1.1;
  // the same example over and over, sliding into the model
  for (let i = 0; i < 6; i++) {
    const k = ((t - LABELS.example.a) * fast / 3 + i / 6) % 1;
    chip(LABELS.example.text, lerp(190, 640, k), 560 + (i % 3 - 1) * 78, LIT, a * win(k, 0, 1, 0.12, 0.15) * 0.9, 24);
  }
  const buzz = a * Math.sin(t * 40) * (t > at(5) ? 3 : 1);
  node('model', 780 + buzz, 560, ACC, 1, 44, 250);
  const n = t < at(5) ? Math.floor(prog(t, at(4) + 1, at(5)) * 10) : Math.floor(10 + prog(t, at(5), at(6)) * 990);
  write(`train x ${n}`, 780, 660, INK, a, 32, 'center', HEAVY);
  write(LABELS.tuning.text, 540, CAP_Y, INK, shown(t, LABELS.tuning), 38);
  write(LABELS.more.text, 540, CAP_Y, INK, shown(t, LABELS.more), 38);
}

const ODDS = [['100', 0.24, 0.04], ['120', 0.27, 0.13], ['140', 0.22, 0.31], ['150', 0.12, 0.46], ['200', 0.15, 0.06]];
function drawShift(t) {
  // how likely the model is to say each price, before and after training
  const a = shown(t, { a: at(6) + 0.2, b: at(7) }), k = E(t, LABELS.after.a, LABELS.after.a + 1.2);
  write(LABELS.before.text, 540, 390, INK, shown(t, LABELS.before), 36, 'center', HEAVY);
  write(LABELS.after.text, 540, 390, POS, shown(t, LABELS.after), 36, 'center', HEAVY);
  const warn = shown(t, LABELS.notSure);
  ODDS.forEach(([p, v0, v1], i) => {
    const x = 200 + i * 170, v = lerp(v0, v1, k), h = 500 * v, c = p === '150' ? POS : p === '140' && warn > 0 ? NEG : LIT;
    ctx.beginPath(); ctx.roundRect(x - 50, 720 - h, 100, h, 8); ctx.fillStyle = rgba(c, 0.85 * a); ctx.fill();
    write(`${Math.round(v * 100)}%`, x, 700 - h, INK, a, 28, 'center', HEAVY);
    write(`Rs ${p}`, x, 752, c === LIT ? INK : c, a, 28);
  });
  write(LABELS.notSure.text, 540, CAP_Y, NEG, warn, 36);
}

function drawPrompt(t) {
  const a = shown(t, LABELS.promptL), r = shown(t, LABELS.right);
  panel(110, 390, 520, 260, ACC, a);
  write(LABELS.promptL.text, 370, 430, ACC, a, 28, 'center', HEAVY);
  const p = shown(t, LABELS.price), typed = LABELS.price.text.slice(0, Math.ceil(prog(t, LABELS.price.a, LABELS.price.a + 1.3) * LABELS.price.text.length));
  const lit = shown(t, LABELS.read);
  if (lit > 0) { ctx.beginPath(); ctx.roundRect(140, 478, 460, 56, 10); ctx.fillStyle = rgba(ACC, 0.25 * lit); ctx.fill(); }
  write(typed, 160, 508, INK, p, 32, 'left', HEAVY);
  write('Q: Momo kati ho?', 160, 592, INK, a * prog(t, LABELS.price.a + 1.4, LABELS.price.a + 1.7) * 0.85, 28, 'left');
  arrow(645, 520, 720, 520, INK, a, E(t, LABELS.price.a + 1.7, LABELS.price.a + 2.1), 4);
  node('model', 850, 520, LIT, a, 40, 230);
  arrow(850, 570, 850, 650, POS, r, 1, 4);
  bubble(LABELS.right.text, 950, 712, POS, r * pop(t, LABELS.right.a), 'right', 44);
  write(LABELS.read.text, 440, CAP_Y, ACC, lit, 36);
}

function drawChange(t) {
  chip(LABELS.newPrice.text, 540, 540, ACC, shown(t, LABELS.newPrice), 60);
  write(LABELS.again.text, 540, CAP_Y, INK, shown(t, LABELS.again), 40);
  const a = shown(t, LABELS.tuneLane), b = shown(t, LABELS.promptLane);
  // one lane: the whole training run again
  panel(110, 370, 860, 190, NEG, a);
  write(LABELS.tuneLane.text, 150, 412, NEG, a, 32, 'left', HEAVY);
  ['data', 'train', 'test'].forEach((s, i) => {
    const x = 235 + i * 230, on = Math.floor((t - LABELS.steps.a) / 0.9) % 3 === i;
    chip(s, x, 486, on ? NEG : LIT, shown(t, LABELS.steps), 32);
    if (i < 2) arrow(x + 72, 486, x + 156, 486, INK, shown(t, LABELS.steps) * 0.8, 1, 4);
  });
  write(LABELS.bill.text, 940, 412, INK, shown(t, LABELS.bill), 26, 'right');
  const f = shown(t, LABELS.bill), pct = prog(t, LABELS.steps.a, at(10) + 6);
  write(`${Math.round(pct * 100)}%`, 890, 488, NEG, f, 44, 'center', HEAVY);
  // the other: one line in the prompt
  panel(110, 590, 860, 170, POS, b);
  write(LABELS.promptLane.text, 150, 632, POS, b, 32, 'left', HEAVY);
  const sw = LABELS.promptLane.a + 1.0, done = t > sw + 0.5;
  write('Momo ko bhau: Rs', 180, 706, INK, b, 34, 'left', HEAVY);
  write(done ? '180' : '150', 520, 706, done ? POS : INK, b, 40, 'center', HEAVY);
  if (!done) { const s = prog(t, sw, sw + 0.35); if (s > 0) { ctx.beginPath(); ctx.moveTo(478, 706); ctx.lineTo(478 + 84 * s, 706); glowStroke(rgba(NEG, b), 6, 10); } }
  tick(640, 704, 20, POS, b * prog(t, sw + 0.5, sw + 0.8), 7);
  write(LABELS.oneLine.text, 940, 632, INK, shown(t, LABELS.oneLine), 26, 'right');
}

function drawRag(t) {
  const a = shown(t, LABELS.pages), hunt = shown(t, LABELS.search), dim = 1 - 0.55 * hunt;
  // the pile, and the prompt box it is supposed to fit in
  const found = E(t, LABELS.onePage.a - 0.6, LABELS.onePage.a + 0.5), spill = shown(t, LABELS.tooMuch);
  write(LABELS.pages.text, 270, 410, INK, a, 34, 'center', HEAVY);
  for (let i = 0; i < 20; i++) {
    const x0 = 150 + (i % 5) * 60, y0 = 500 + Math.floor(i / 5) * 72, k = E(t, LABELS.pages.a + 0.6 + i * 0.07, LABELS.pages.a + 1.3 + i * 0.07) * (1 - E(t, at(11) + 0.3, at(11) + 1.0));
    if (i === 12) continue;
    page(lerp(x0, 660 + (i % 6) * 48, k), lerp(y0, 512 + Math.floor(i / 6) * 80 + 8 * Math.sin(i * 5), k), 46, 58, spill > 0.5 ? NEG : LIT, a * dim);
  }
  panel(670, 460, 260, 250, spill > 0.5 ? NEG : ACC, a * (spill > 0 ? 1 - 0.3 * spill : 1) * (1 - 0.3 * E(t, LABELS.pages.a + 0.6, LABELS.pages.a + 1.4) * (1 - E(t, at(11) + 0.3, at(11) + 1.0))));
  write('prompt', 800, 430, ACC, a, 30, 'center', HEAVY);
  const scan = Math.floor((t - LABELS.search.a) / 0.12) % 20;
  if (hunt > 0 && found <= 0) { const x = 150 + (scan % 5) * 60, y = 500 + Math.floor(scan / 5) * 72; ctx.beginPath(); ctx.arc(x, y, 34, 0, TAU); glowStroke(rgba(ACC, hunt), 5, 12); }
  page(lerp(270, 800, found), lerp(644, 585, found), lerp(46, 150, found), lerp(58, 180, found), hunt > 0 ? POS : LIT, a, 4);
  chip(LABELS.search.text, 540, 790, ACC, hunt * (1 - shown(t, LABELS.onePage)), 30);
  write(LABELS.tooMuch.text, 540, CAP_Y, NEG, spill, 38);
  write(LABELS.onePage.text, 540, CAP_Y - 4, POS, shown(t, LABELS.onePage), 36);
  chip(LABELS.ragL.text, 540, 366, POS, shown(t, LABELS.ragL) * pop(t, LABELS.ragL.a), 32);
}

function drawStyle(t) {
  const u = shown(t, LABELS.useless);
  node('fine-tuning', 540, 540, LIT, u, 54, 420);
  cross(540, 540, 80, NEG, u * pop(t, LABELS.useless.a + 0.8), 9);
  write(LABELS.useless.text, 540, CAP_Y, INK, u, 40);
  const a = shown(t, LABELS.plain), b = shown(t, LABELS.polite);
  write('Momo kati ho?', 540, 390, INK, a, 30);
  write('train aghi', 130, 490, INK, a * 0.75, 28, 'left');
  bubble(LABELS.plain.text, 950, 490, LIT, a * pop(t, LABELS.plain.a + 0.3), 'right', 38);
  arrow(540, 550, 540, 620, ACC, b, 1, 5);
  write('fine-tuning', 570, 586, ACC, b, 28, 'left');
  write('train pachhi', 130, 640, INK, b * 0.75, 28, 'left');
  bubble(LABELS.polite.text, 950, 710, POS, b * pop(t, LABELS.polite.a + 0.3), 'right', 38);
  write(LABELS.habit.text, 540, CAP_Y, ACC, shown(t, LABELS.habit), 38);
}

function drawBlame(t) {
  chip(LABELS.testing.text, 540, 420, ACC, shown(t, LABELS.testing), 36);
  // the chat log remembers who said it first
  const l = shown(t, LABELS.log), p = shown(t, LABELS.proof);
  panel(150, 500, 780, 240, p > 0 ? NEG : LIT, l);
  write('chat log', 190, 542, INK, l * 0.7, 26, 'left');
  if (p > 0) { ctx.beginPath(); ctx.roundRect(175, 572, 730, 62, 10); ctx.fillStyle = rgba(NEG, 0.3 * p); ctx.fill(); }
  write(LABELS.log.text, 200, 604, INK, l, 36, 'left', HEAVY);
  write('Bahun: "Muji le thik bhanyo!"', 200, 684, INK, l * 0.55, 32, 'left', HEAVY);
  write(LABELS.proof.text, 540, CAP_Y, NEG, p, 38);
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [[LABELS.fact, LABELS.factTo, POS, 500], [LABELS.style, LABELS.styleTo, LIT, 610]].forEach(([from, to, c, y]) => {
    chip(from.text, 270, y, c, shown(t, from) * pop(t, from.a), 44);
    arrow(380, y, 510, y, INK, shown(t, to), E(t, to.a - 0.3, to.a + 0.2), 5);
    chip(to.text, 730, y, c, shown(t, to) * pop(t, to.a), 44);
  });
  const z = shown(t, LABELS.mujiTrain);
  if (z > 0) {                                 // his loss, epoch after epoch: flat
    const k = prog(t, LABELS.mujiTrain.a, LABELS.mujiTrain.a + 2.2);
    ctx.beginPath(); for (let i = 0; i <= 60 * k; i++) ctx.lineTo(180 + i * 12, 730 + 5 * Math.sin(i * 1.3) + 3 * Math.sin(i * 2.9)); glowStroke(rgba(NEG, z), 4, 12);
    write(LABELS.mujiTrain.text, 540, CAP_Y - 20, NEG, z, 40, 'center', HEAVY);
  }
}

const DRAW = { shop: drawShop, train: drawTrain, shift: drawShift, prompt: drawPrompt, change: drawChange, rag: drawRag, style: drawStyle, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Fine-tuning</b> ki prompt?');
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
  meta: { title: 'Fine-tuning ki prompt?', topic: 'Fine-tuning versus prompting', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Fine-tuning ki prompt?', data: { english: 'Fine-tuning or a prompt?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
