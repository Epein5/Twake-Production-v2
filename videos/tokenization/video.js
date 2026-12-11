/* Token k ho?: a two-minute vertical video in the character-duel format, split into two equal halves,
   each the full width. The top half is a diagram explaining tokens: text cut into pieces of words,
   each piece a number, why the model miscounts the r's in strawberry, and why tokens cost money.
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
   before ends. Muji is sure of himself and wrong twice, Sere answers him and hands him the rope, Bahun
   brings his own wrong idea, and Sarki puts each one right, loses it once, and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, ChatGPT le text kasari padhxa? Ma ta sab janxu.', 'Hey Sere, how does ChatGPT read text? I know all about it, of course.', 1],
  ['sere', 'Text lai token ma katxa. Muji ta sab janxa re, token k ho bhan ta Muji.', 'It cuts the text into tokens. But Muji knows it all, apparently: tell us what a token is, Muji.', 1],
  ['muji', 'Sajilo! Token vaneko letter ho, ek ek letter padhxa.', 'Easy! A token is a letter; it reads one letter at a time.', 1],
  ['sarki', 'Hoina! Letter haina, word ko tukra ho. Unhappiness lai un, happi, ness ma katxa.', 'No! Not letters: pieces of words. It cuts unhappiness into un, happi, ness.', 2],
  ['sarki', 'Har tukra ko number hunxa, model le number matra dekhxa.', 'Every piece has a number, and the model sees only the numbers.', 0],
  ['muji', 'Tyaso vaye pura word hola. Jati word, teti token.', 'Then it must be whole words. As many words, that many tokens.', 1],
  ['sarki', 'Hoina! Pura word rakhe list kahile sakidaina. Ek lakh jati tukra matra hunxa, naya word tukra jodera banxa.', 'No! Keep whole words and the list never ends. There are only about a lakh pieces, and a new word is made by joining pieces.', 1],
  ['muji', 'Sere, ani strawberry ma kati r xa bhanda ChatGPT kina bigarxa?', 'Sere, so why does ChatGPT get it wrong when you ask how many r\'s are in strawberry?', 1],
  ['sere', 'Model le straw ra berry duita token dekhxa, bhitra ko r dekhdaina.', 'The model sees two tokens, straw and berry; it does not see the r\'s inside them.', 1],
  ['bahun', 'Ho ni! Token free ho, jati lamo lekhe ni kei farak pardaina.', 'Right! Tokens are free; write as long as you like, it makes no difference.', 1],
  ['sarki', 'K bakwas! API le token ganera paisa linxa, context window ma ni token ganinxa. Nepali ma jhan dherai token lagxa!', 'What rubbish! The API charges by counting tokens, and the context window counts tokens too. Nepali takes even more tokens!', 2],
  ['sere', 'Muji ko A, B, C yaad xa? Letter padhne vaye ChatGPT ajhai class one mai hunthyo.', 'Remember Muji\'s A, B, C? If it read letter by letter, ChatGPT would still be in class one.', 1],
  ['muji', 'Ma ta test lidai thiye. Letter wala kura Sere le sikaeko.', 'I was only testing you. The letter thing was Sere\'s teaching.', 1],
  ['bahun', 'Afu A, B, C mai atkeko, dosh chai arkai lai!', 'Stuck at A, B, C himself, and the blame goes to someone else!', 1],
  ['sarki', 'Interview tip: strawberry ko r sodhe, bhan model le token herxa, letter haina. Muji, tero dimag ma ek token ni xaina.', 'Interview tip: if they ask about the r\'s in strawberry, say the model sees tokens, not letters. Muji, there is not a single token in your head.', 1],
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
   The token pieces and their numbers are examples of how a tokenizer cuts text, not one model's exact output. */
const SCENES = {
  cut: [T0, at(4)],                            // the question, then a sentence cut into tokens
  letters: [at(4), at(5)],                     // Muji's idea: one letter at a time
  pieces: [at(5), at(7)],                      // pieces of words, each with a number; the model sees numbers
  words: [at(7), at(9)],                       // whole words: the list never ends; a fixed vocabulary of pieces instead
  strawberry: [at(9), at(11)],                 // straw + berry: the r's are inside, out of sight
  cost: [at(11), at(13)],                      // tokens are not free: the bill, Nepali text, the context window
  blame: [at(13), at(16)],                     // Muji's A, B, C, his "only testing", and whose idea it was
  tip: [at(16), DURATION],                     // the interview tip, and Muji's head
};
const SENT = ['Chat', 'G', 'PT', ' le', ' kas', 'ari', ' pad', 'h', 'xa', '?'];
const WORD = 'unhappiness', PARTS = ['un', 'happi', 'ness'], IDS = ['403', '87623', '1108'];
const NEVER = ['Sere', 'Seree', 'Sere123', 'Ser Bahadur', 'selfie', 'lol', 'gpt5', 'Muji420', 'momo-wala', 'ok vayo'];
const NEW = ['M', 'uji', '420'], STRAW = ['straw', 'berry'], STRAW_IDS = ['496', '15717'];
const NEPALI = ['न', 'मस', '्', 'ते'];
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'token = ?', english: 'What is a token?' },
  sentence: { a: at(3) + 0.5, b: at(4), text: SENT.join(''), english: 'How does ChatGPT read it?' },
  cutIt: { a: at(3) + 3.2, b: at(4), text: 'text → token', english: 'Text is cut into tokens' },
  example: { a: at(3) + 3.2, b: at(4), text: '(udaharan)', english: '(an example)' },
  oneByOne: { a: at(4) + 0.5, b: at(5), text: 'ek ek letter?', english: 'One letter at a time?' },
  piece: { a: at(5) + 0.6, b: at(6), text: 'token = word ko tukra', english: 'A token is a piece of a word' },
  parts: { a: at(5) + 1.6, b: at(7), text: PARTS.join(' | '), english: 'un | happi | ness' },
  ids: { a: at(6) + 0.3, b: at(7), text: IDS.join(', '), english: 'Each piece has a number (token ID)' },
  idName: { a: at(6) + 0.6, b: at(7), text: 'token ID', english: 'Token ID' },
  sees: { a: at(6) + 1.2, b: at(7), text: 'model le number matra dekhxa', english: 'The model sees only the numbers' },
  whole: { a: at(7) + 0.4, b: at(8) + 0.2, text: 'pura word = 1 token?', english: 'One whole word = one token?' },
  list: { a: at(8) + 0.8, b: at(9), text: NEVER.join(', '), english: 'Names, typos, new words: the list never ends' },
  endless: { a: at(8) + 0.5, b: at(8) + 4.6, text: 'list kahile sakidaina', english: 'The list never ends' },
  vocab: { a: at(8) + 3.6, b: at(9), text: 'vocab ≈ 1,00,000 tukra', english: 'A vocabulary of about 1,00,000 pieces' },
  newWord: { a: at(8) + 4.6, b: at(9), text: 'naya word = tukra jodera', english: 'A new word is made by joining pieces' },
  howMany: { a: at(9) + 0.3, b: at(10) + 0.3, text: 'strawberry ma kati "r"?', english: 'How many r\'s in strawberry?' },
  straw: { a: at(10) + 0.3, b: at(11), text: STRAW.join(' + '), english: 'straw + berry: two tokens' },
  hidden: { a: at(10) + 1.6, b: at(11), text: 'bhitra ko r dekhdaina', english: 'It does not see the r\'s inside' },
  three: { a: at(10) + 3.0, b: at(11), text: 'sahi: 3 wata r', english: 'Right answer: three r\'s' },
  free: { a: at(11) + 0.3, b: at(12) + 0.3, text: 'token = free?', english: 'Tokens are free?' },
  bill: { a: at(12) + 0.6, b: at(13), text: 'API bill = token × rate', english: 'The API bill = tokens × the rate' },
  hello: { a: at(12) + 6.2, b: at(13), text: 'Hello', english: 'Hello: one token' },
  namaste: { a: at(12) + 6.6, b: at(13), text: 'नमस्ते', english: 'Namaste in Nepali script: several tokens' },
  window: { a: at(12) + 2.8, b: at(13), text: 'context window', english: 'The context window, counted in tokens' },
  full: { a: at(12) + 5.0, b: at(13), text: 'bharyo!', english: 'Full!' },
  moreNe: { a: at(12) + 6.2, b: at(13), text: 'Nepali ma jhan dherai token', english: 'Nepali takes even more tokens' },
  abc: { a: at(13) + 0.3, b: at(16), text: 'A  B  C', english: 'A, B, C' },
  classOne: { a: at(13) + 2.0, b: at(16), text: 'class one', english: 'Class one' },
  testing: { a: at(14) + 0.4, b: at(15), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(14) + 2.2, b: at(16), text: 'letter idea: Sere ko?', english: 'The letter idea: Sere\'s?' },
  muji: { a: at(15) + 0.6, b: at(16), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(16) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  tipText: { a: at(16) + 2.4, b: DURATION, text: 'model le token herxa, letter haina', english: 'The model sees tokens, not letters' },
  head: { a: at(16) + 6.0, b: DURATION, text: 'Muji ko dimag: 0 token', english: 'Muji\'s head: 0 tokens' },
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

/* A row of tokens, the way tokenizer viewers show them: each piece in its own tinted box, the colours
   taking turns. They pop in one after another from `start`. Returns each box's centre and width. */
const TINTS = [POS, ACC, NEG, LIT];
function tokens(parts, cx, y, size, a, start, t, { gap = 8, step = 0.18, font = MONO, tint = i => TINTS[i % TINTS.length] } = {}) {
  ctx.font = font.replace('%', size);
  const ws = parts.map(p => ctx.measureText(p.replace(/^ /, '·')).width + size * 0.7);
  const total = ws.reduce((s, w) => s + w, 0) + gap * (parts.length - 1);
  let x = cx - total / 2;
  return parts.map((p, i) => {
    const w = ws[i], c = x + w / 2, k = eob(prog(t, start + i * step, start + i * step + 0.3)), h = size * 1.7;
    x += w + gap;
    if (a > 0 && k > 0) {
      ctx.save(); ctx.globalAlpha *= a * Math.min(1, k); ctx.translate(c, y); ctx.scale(lerp(0.7, 1, k), lerp(0.7, 1, k));
      ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 10); ctx.fillStyle = rgba(tint(i), 0.2); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(tint(i), 0.9); ctx.stroke();
      write(p.replace(/^ /, '·'), 0, 2, INK, 1, size, 'center', font);
      ctx.restore();
    }
    return { x: c, w };
  });
}

function drawCut(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 64, 'center', HEAVY);
  const s = shown(t, LABELS.sentence);
  if (s <= 0) return;
  const drop = E(t, at(3) + 3.0, at(3) + 4.0);
  // the sentence as one line of text, then cut marks between its tokens, then the tokens drop to their own row
  ctx.font = MONO.replace('%', 40);
  const full = SENT.join(''), total = ctx.measureText(full).width;
  write(full, 540, 470, INK, s * (1 - 0.6 * drop), 40);
  let x = 540 - total / 2;
  SENT.forEach((p, i) => {
    x += ctx.measureText(p).width;
    if (i === SENT.length - 1) return;
    const k = prog(t, at(3) + 1.6 + i * 0.12, at(3) + 1.8 + i * 0.12);
    if (k <= 0) return;
    ctx.beginPath(); ctx.moveTo(x, 440); ctx.lineTo(x, 440 + 60 * k); ctx.setLineDash([6, 6]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(ACC, 0.9 * s); ctx.stroke(); ctx.setLineDash([]);
  });
  tokens(SENT, 540, 640, 34, s, at(3) + 3.0, t, { step: 0.12 });
  write(LABELS.example.text, 540, 716, INK, 0.6 * shown(t, LABELS.example), 24);
  write(LABELS.cutIt.text, 540, CAP_Y, ACC, shown(t, LABELS.cutIt), 40);
}

function letterRow(t, y, a, start, size = 44) {             // the word as one box per letter
  return tokens(WORD.split(''), 540, y, size, a, start, t, { gap: 6, step: 0.1, tint: () => LIT });
}
function drawLetters(t) {
  letterRow(t, 540, 1, at(4) + 0.3);
  write(LABELS.oneByOne.text, 540, CAP_Y, INK, shown(t, LABELS.oneByOne), 40);
  const reading = Math.floor(clamp((t - at(4) - 1.8) / 0.45, 0, WORD.length - 1));       // a finger running letter by letter
  if (t > at(4) + 1.8) {
    ctx.font = MONO.replace('%', 44);
    const w = ctx.measureText('n').width + 44 * 0.7, x = 540 - (WORD.length * (w + 6) - 6) / 2 + reading * (w + 6) + w / 2;
    arrow(x, 660, x, 600, ACC, 0.9, 1, 4);
  }
}

function drawPieces(t) {
  const merge = E(t, at(5) + 1.0, at(5) + 1.8);
  letterRow(t, 470, 1 - merge, -100);
  const no = eob(prog(t, at(5) + 0.2, at(5) + 0.6)) * (1 - merge);
  if (no > 0) cross(540, 470, 60 * no, NEG, Math.min(1, no), 10);
  const boxes = tokens(PARTS, 540, 470, 52, merge, at(5) + 1.4, t, { gap: 18, step: 0.25 });
  const id = shown(t, LABELS.ids);
  if (id > 0) boxes.forEach((b, i) => {
    const k = E(t, LABELS.ids.a + i * 0.25, LABELS.ids.a + 0.4 + i * 0.25);
    arrow(b.x, 520, b.x, 590, INK, 0.7 * id, k, 3);
    if (k > 0.6) chip(IDS[i], b.x, 640, ACC, id * prog(k, 0.6, 1), 32);
  });
  write(LABELS.idName.text, 540, 716, ACC, 0.8 * shown(t, LABELS.idName), 26);
  write(LABELS.piece.text, 540, CAP_Y, ACC, shown(t, LABELS.piece), 40);
  write(LABELS.sees.text, 540, CAP_Y, ACC, shown(t, LABELS.sees), 38);
}

function drawWords(t) {
  const wh = shown(t, LABELS.whole);
  if (wh > 0) {                                // a dictionary: one entry per whole word
    ctx.save(); ctx.globalAlpha *= wh;
    ctx.beginPath(); ctx.roundRect(400, 400, 280, 330, 14); ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(LIT, 0.8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(540, 400); ctx.lineTo(540, 730); ctx.strokeStyle = rgba(LIT, 0.5); ctx.stroke();
    write('DICTIONARY', 540, 380, LIT, 1, 26, 'center', HEAVY);
    for (let r = 0; r < 6; r++) for (const x of [420, 560]) { ctx.beginPath(); ctx.roundRect(x, 430 + r * 46, 100 - (r % 2) * 24, 10, 5); ctx.fillStyle = rgba(INK, 0.45); ctx.fill(); }
    ctx.restore();
    write(LABELS.whole.text, 540, CAP_Y, INK, wh, 40);
  }
  const no = eob(prog(t, at(8) + 0.2, at(8) + 0.6)) * (1 - prog(t, at(8) + 0.8, at(8) + 1.1));
  if (no > 0) cross(540, 565, 110 * no, NEG, Math.min(1, no), 12);
  const l = shown(t, LABELS.list);
  if (l > 0) {                                 // the words a whole-word list would need, with no end to them
    ctx.save(); ctx.globalAlpha *= l;
    ctx.beginPath(); ctx.roundRect(100, 400, 400, 330, 18); ctx.clip();
    const scroll = Math.max(0, t - LABELS.list.a) * 70;
    for (let i = 0; i < 24; i++) {
      const y = 440 + i * 46 - scroll % (46 * NEVER.length);
      write(NEVER[i % NEVER.length], 130, y, INK, 0.85, 30, 'left');
    }
    ctx.restore();
    const n = Math.round(10 ** (5 + 2.2 * prog(t, LABELS.list.a, LABELS.list.a + 3)));
    chip(t > LABELS.list.a + 3 ? '∞' : n.toLocaleString('en-IN'), 300, 384, NEG, l, 30);
  }
  write(LABELS.endless.text, 540, CAP_Y, NEG, shown(t, LABELS.endless), 40);
  const v = shown(t, LABELS.vocab);
  if (v > 0) {                                 // a fixed list of pieces, and a new word made from them
    ctx.save(); ctx.globalAlpha *= v;
    ctx.beginPath(); ctx.roundRect(560, 400, 420, 330, 18); ctx.fillStyle = rgba(PANEL, 0.85); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(ACC, 0.8); ctx.stroke();
    write(LABELS.vocab.text, 770, 440, ACC, 1, 28, 'center', HEAVY);
    ['un', 'ness', 'ing', 'M', 'uji', '420', 'straw', 'berry'].forEach((p, i) => write(p, 610 + (i % 4) * 92, 500 + Math.floor(i / 4) * 46, INK, 0.7, 26, 'left'));
    ctx.restore();
    const nw = shown(t, LABELS.newWord);
    write('Muji420 →', 770, 620, INK, nw, 30);
    tokens(NEW, 770, 680, 32, nw, LABELS.newWord.a + 0.3, t, { step: 0.25 });
  }
  write(LABELS.newWord.text, 540, CAP_Y, ACC, shown(t, LABELS.newWord), 40);
}

function drawStrawberry(t) {
  const split = E(t, at(10) + 0.2, at(10) + 1.0);
  ctx.font = MONO.replace('%', 60);
  const word = 'strawberry', w = ctx.measureText(word).width;
  let x = 540 - w / 2;
  [...word].forEach(c => {                     // the word, its r's lit up while the question is asked
    const cw = ctx.measureText(c).width, isR = c === 'r';
    write(c, x + cw / 2, 480, isR ? NEG : INK, (1 - split) * (isR ? 1 : 0.9), 60);
    x += cw;
  });
  write(LABELS.howMany.text, 540, CAP_Y, INK, shown(t, LABELS.howMany), 40);
  const boxes = tokens(STRAW, 540, 480, 60, split, at(10) + 0.2, t, { gap: 22, step: 0.3 });
  const hid = shown(t, LABELS.hidden);
  if (hid > 0) boxes.forEach((b, i) => {       // what the model gets: a number per piece; the r's are out of sight
    arrow(b.x, 540, b.x, 600, INK, 0.7 * hid, E(t, LABELS.hidden.a, LABELS.hidden.a + 0.4), 3);
    chip(STRAW_IDS[i], b.x, 650, ACC, hid, 32);
    write('r ?', b.x, 410, NEG, 0.9 * hid, 34, 'center', HEAVY);
  });
  write(LABELS.hidden.text, 540, CAP_Y, NEG, hid, 38);
  write(LABELS.three.text, 880, 720, POS, shown(t, LABELS.three), 28);
}

function drawCost(t) {
  const fr = shown(t, LABELS.free);
  chip(LABELS.free.text, 540, 560, NEG, fr, 44);
  const no = eob(prog(t, at(12) + 0.1, at(12) + 0.5)) * fr;
  if (no > 0) cross(540, 560, 70 * no, NEG, Math.min(1, no), 10);
  const b = shown(t, LABELS.bill);
  if (b > 0) {                                 // the bill: tokens counted, coins dropped
    chip(LABELS.bill.text, 540, 396, ACC, b, 32);
    const coins = Math.floor(clamp((t - LABELS.bill.a) / 0.35, 0, 8));
    for (let i = 0; i < coins; i++) { ctx.beginPath(); ctx.ellipse(880, 450 - i * 10, 34, 12, 0, 0, TAU); ctx.fillStyle = rgba(ACC, 0.9 * b); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(PANEL, b); ctx.stroke(); }
  }
  const win_ = shown(t, LABELS.window);
  if (win_ > 0) {                              // the context window: a box of fixed size filling with tokens
    const x0 = 140, w = 800, y = 520, h = 70, fill = E(t, LABELS.window.a + 0.3, LABELS.full.a);
    write(LABELS.window.text, x0, y - 26, INK, 0.9 * win_, 26, 'left');
    ctx.beginPath(); ctx.roundRect(x0, y, w, h, 12); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.6 * win_); ctx.stroke();
    const n = Math.floor(fill * 20);
    for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.roundRect(x0 + 8 + i * 39.2, y + 10, 32, h - 20, 6); ctx.fillStyle = rgba(TINTS[i % 4], 0.6 * win_); ctx.fill(); }
    write(LABELS.full.text, x0 + w, y - 26, NEG, shown(t, LABELS.full), 28, 'right');
  }
  const ne = shown(t, LABELS.moreNe);
  if (ne > 0) {                                // the same greeting: one token in English, several in Nepali script
    write(LABELS.hello.text, 260, 680, INK, ne, 34);
    tokens(['Hello'], 260, 740, 30, ne, LABELS.hello.a + 0.2, t);
    write('1 token', 260, 790, POS, ne, 24);
    write(LABELS.namaste.text, 740, 680, INK, ne, 38, 'center', '600 %px "FreeSerif", serif');
    tokens(NEPALI, 740, 740, 30, ne, LABELS.namaste.a + 0.2, t, { font: '600 %px "FreeSerif", serif', step: 0.2 });
    write('4 token', 740, 790, NEG, ne, 24);
  }
  write(LABELS.moreNe.text, 540, CAP_Y, NEG, shown(t, LABELS.moreNe), 36);
}

function drawBlame(t) {
  const a = shown(t, LABELS.abc);
  if (a > 0) {                                 // Muji's reading: a slate with A, B, C
    ctx.save(); ctx.globalAlpha *= a;
    ctx.beginPath(); ctx.roundRect(110, 400, 400, 300, 18); ctx.fillStyle = rgba(GRID, 0.08); ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = rgba(LIT, 0.6); ctx.stroke();
    ['A', 'B', 'C'].forEach((c, i) => write(c, 200 + i * 110, 540, INK, eob(prog(t, LABELS.abc.a + i * 0.3, LABELS.abc.a + 0.4 + i * 0.3)), 90, 'center', HEAVY));
    ctx.restore();
    chip(LABELS.classOne.text, 310, 650, NEG, shown(t, LABELS.classOne), 28);
  }
  chip(LABELS.testing.text, 770, 480, ACC, shown(t, LABELS.testing), 28);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Sere, and comes back to Muji
    write(LABELS.whose.text, 770, 600, INK, wh, 30);
    const back = E(t, at(15) + 0.2, at(15) + 1.2);
    arrow(770, 640, lerp(700, 840, back), 720, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Sere', 700, 752, INK, wh * (1 - back) * 0.9, 28);
    cross(700, 752, 30, NEG, wh * eob(prog(t, at(15) + 0.1, at(15) + 0.5)), 5);
    write(LABELS.muji.text, 840, 752, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, eob(prog(t, LABELS.tipTitle.a, LABELS.tipTitle.a + 0.4)), 36);
  const a = shown(t, { a: at(16) + 0.8, b: DURATION });
  write('strawberry →', 300, 500, INK, a, 34);
  tokens(STRAW, 650, 500, 40, a, at(16) + 1.2, t, { gap: 16, step: 0.3 });
  write(LABELS.tipText.text, 540, 590, ACC, shown(t, LABELS.tipText), 32);
  const h = shown(t, LABELS.head);
  if (h > 0) {                                 // Muji's head, holding no tokens at all
    ctx.beginPath(); ctx.roundRect(330, 650, 420, 110, 20); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * h); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.head.text, 540, 705, NEG, h, 32, 'center', HEAVY);
  }
}

const DRAW = { cut: drawCut, letters: drawLetters, pieces: drawPieces, words: drawWords, strawberry: drawStrawberry, cost: drawCost, blame: drawBlame, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Token</b> k ho?');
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
  meta: { title: 'Token k ho?', topic: 'Tokens in language models', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Token k ho?', data: { english: 'What is a token?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
