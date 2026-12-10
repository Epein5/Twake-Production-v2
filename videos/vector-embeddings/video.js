/* Vector Embedding k ho?: a two-minute vertical video in the character-duel format, split into two
   equal halves, each the full width. The top half is a diagram explaining vector embeddings. The
   bottom half is footage of the four characters from the Twake Production cartoon arguing about
   it: whoever is speaking fills it. A band centred on the join between the halves is left blank.
   What the characters say is never drawn: the lines below are stored as subtitles, with their
   timing and speaker, and the voiceover step adds captions and voices later.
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
   The beats of the talk: [who, words, the same in English, how many shots of footage the turn runs over].
   Beats said one after another by the same person are one turn: one stored line, under one or two
   shots of him, so the talk does not keep cutting between the characters. The diagrams are timed to
   the beats. The voiced copy adds a good many words to every line, so a beat that starts a turn gets
   the time of itself plus twelve words at 3.5 words a second (how fast the angry voices go), plus half a second, and at least 3.6 s;
   a beat that carries a turn on gets six extra words instead of twelve. Each starts when the one
   before ends. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, yo vector embedding vaneko k ho? Sabai le yehi bhanxan.', 'Hey Sere, what is this vector embedding thing? Everybody keeps saying it.', 1],
  ['sere', 'Sajilo xa. Text lai number ko list ma badalne ho.', 'It is simple. It turns text into a list of numbers.', 1],
  ['sere', 'Yo list lai vector bhanxa.', 'That list is called a vector.', 0],
  ['bahun', 'Word ko roll number jastai ho ni. Ekdam simple xa.', 'It is like a roll number for a word. Dead simple.', 1],
  ['sere', 'Hoina! Roll number le artha bhandaina. Tyo list chai naksa ma euta thau ho.', 'No! A roll number says nothing about meaning. That list is a place on a map.', 2],
  ['sere', 'Artha milne kura najik basxa. Biralo ra bagh sangai, momo chai tadha.', 'Things with similar meaning sit close together. Cat and tiger side by side, momo far away.', 0],
  ['bahun', 'Tyaso vaye spelling milne word najik hola. Ho ki haina?', 'Then words that are spelled alike must be close. Am I right or not?', 1],
  ['sere', 'Hoina! Artha herxa. Car ra cat ko spelling milxa, tara tadha basxa.', 'No! It looks at meaning. Car and cat are spelled alike, but they sit far apart.', 1],
  ['muji', 'Oi Sere, yo number kasle rakhxa ta?', 'Hey Sere, so who sets these numbers?', 1],
  ['sere', 'Kasaile rakhdaina. Model le dherai text padhera afai sikxa.', 'Nobody sets them. A model learns them itself by reading a lot of text.', 1],
  ['sarki', 'Ani yo search ma kaam lagxa.', 'And it is used in search.', 2],
  ['sarki', 'Question ko ni embedding banau, ani najik ko text khoja.', 'Make an embedding of the question too, then look for the text nearest to it.', 0],
  ['bahun', 'Tyo ta keyword search nai vayo ni. Sajilo ta raixa.', 'That is just keyword search then. Easy, then.', 1],
  ['sarki', 'Hoina! Keyword le word khojxa. Yesle artha khojxa, word namile ni vetxa.', 'No! Keyword search looks for the word. This looks for the meaning, and finds it even when the words do not match.', 2],
  ['sarki', 'RAG ma ni yehi ho. Vector database bata najik ko chunk LLM lai dinxa.', 'RAG is the same thing. It gives the nearest chunks from the vector database to the LLM.', 0],
  ['bahun', 'Tyaso vaye \'buddhiman\' khojda mero naam aauxa hola. Ma ta genius!', 'Then if you search for \'intelligent\', my name must come up. I am a genius, after all!', 1],
  ['sere', 'Hoina! Tero embedding ta murkha ko najikai xa.', 'No! Your embedding sits right next to \'fool\'.', 1],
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
const M0 = at(6) + 2.2;                        // Sere has said "Hoina!" to the roll number: the map comes in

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
  list: [T0, at(5)],                           // the question, then a word turned into a list of numbers
  roll: [at(5), M0],                           // a word and its "roll number": the wrong idea
  map: [M0, at(10)],                           // the list is a place on a map; meaning decides who is near
  learn: [at(10), at(12)],                      // nobody sets the numbers: a model learns them from text
  search: [at(12), at(14)],                    // embed the question, find the nearest text
  keyword: [at(14), at(16)],                   // keyword search against embedding search
  rag: [at(16), at(17)],                       // question, vector database, nearest chunks, LLM
  joke: [at(17), DURATION],                    // searching for "intelligent"
};
const WORDS = ['biralo', 'bagh', 'momo'], ROLLS = ['17', '18', '19'];
const VEC = [0.21, -0.63, 0.88, 0.05, -0.47], num = v => (v < 0 ? '-' : '') + Math.abs(v).toFixed(2);
const ROWS = ['car ko price', 'gadi ko tel', 'cat ko khana'];
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.4, text: 'vector embedding = ?', english: 'What is a vector embedding?' },
  word: { a: T0 + 0.2, b: at(5), text: 'biralo', english: 'cat' },
  emb: { a: at(3) + 0.6, b: at(5), text: 'EMBEDDING', english: 'Embedding' },
  vec: { a: at(3) + 1.0, b: at(5), text: VEC.map(num).join('  ') + ' …', english: 'The numbers of the embedding' },
  isVec: { a: at(4) + 0.2, b: at(5), text: 'number ko list = vector', english: 'A list of numbers = a vector' },
  text: { a: at(5) + 0.1, b: M0, text: 'TEXT', english: 'Text' },
  words: { a: at(5) + 0.2, b: M0, text: WORDS.join(', '), english: 'cat, tiger, momo' },
  what: { a: at(5) + 0.6, b: at(5) + 2.6, text: '?', english: 'What does each one become?' },
  roll: { a: at(5) + 0.6, b: M0, text: 'roll number?', english: 'A roll number?' },
  rolls: { a: at(5) + 1.0, b: M0, text: ROLLS.join(', '), english: '17, 18, 19' },
  notId: { a: at(6) + 0.5, b: M0, text: 'ID matra haina', english: 'It is not just an ID' },
  bagh: { a: M0 + 0.4, b: at(10), text: 'bagh', english: 'tiger' },
  place: { a: M0 + 0.9, b: M0 + 3.3, text: '[0.21, -0.63, …]', english: 'Its list of numbers is its place on the map' },
  biralo: { a: M0 + 3.5, b: at(10), text: 'biralo', english: 'cat' },
  momo: { a: M0 + 3.9, b: at(10), text: 'momo', english: 'momo (dumplings)' },
  gadi: { a: M0 + 4.3, b: at(10), text: 'gadi', english: 'vehicle, car' },
  close: { a: at(7) + 0.2, b: at(8), text: 'artha milne kura najik basxa', english: 'Things with similar meaning sit close together' },
  near: { a: at(7) + 2.0, b: at(8), text: 'najik', english: 'Near' },
  far: { a: at(7) + 3.4, b: at(8), text: 'tadha', english: 'Far' },
  car: { a: at(8) + 0.6, b: at(10), text: 'car', english: 'car' },
  cat: { a: at(8) + 0.9, b: at(10), text: 'cat', english: 'cat' },
  spell: { a: at(8) + 2.4, b: at(9) + 1.2, text: 'spelling milxa, tesaile najik?', english: 'The spelling is alike, so are they close?' },
  mean: { a: at(9) + 3.4, b: at(10), text: 'spelling haina, artha herxa', english: 'It looks at meaning, not spelling' },
  apart: { a: at(9) + 4.6, b: at(10), text: 'tadha', english: 'Far' },
  word2: { a: at(10) + 0.2, b: at(11) + 0.9, text: 'biralo', english: 'cat' },
  blank: { a: at(10) + 0.5, b: at(11) + 0.9, text: '?  ?  ?  ?  ?', english: 'Numbers nobody has filled in' },
  who: { a: at(10) + 0.8, b: at(11) + 0.9, text: 'yo number kasle rakhxa?', english: 'Who sets these numbers?' },
  docs: { a: at(11) + 1.2, b: at(12), text: 'dherai text', english: 'A lot of text' },
  model: { a: at(11) + 1.5, b: at(12), text: 'MODEL', english: 'Model' },
  out: { a: at(11) + 2.4, b: at(12), text: 'embedding', english: 'Embeddings' },
  self: { a: at(11) + 3.4, b: at(12), text: 'model le padhera afai sikxa', english: 'The model learns them itself by reading' },
  query: { a: at(12) + 0.8, b: at(14), text: 'Q: bhok lagyo', english: 'Question: I am hungry' },
  doc1: { a: at(12) + 0.4, b: at(14), text: 'momo pasal', english: 'a momo shop' },
  doc2: { a: at(12) + 0.6, b: at(14), text: 'khaja ghar', english: 'a snack house' },
  doc3: { a: at(12) + 0.8, b: at(14), text: 'gadi ko tel', english: 'fuel for a vehicle' },
  doc4: { a: at(12) + 1.0, b: at(14), text: 'bike service', english: 'bike servicing' },
  doc5: { a: at(12) + 1.2, b: at(14), text: 'cricket score', english: 'a cricket score' },
  same: { a: at(13) + 0.5, b: at(13) + 3.0, text: 'question ko ni embedding, eutai model le', english: 'Embed the question too, with the same model' },
  cos: { a: at(13) + 3.1, b: at(14), text: 'najik napne: cosine similarity', english: 'Closeness is measured with cosine similarity' },
  find: { a: at(14) + 0.2, b: at(16), text: 'khoj: car', english: 'Search: car' },
  kw: { a: at(14) + 0.5, b: at(16), text: 'KEYWORD', english: 'Keyword search' },
  rows: { a: at(14) + 0.9, b: at(16), text: ROWS.join(' / '), english: 'the price of a car / fuel for a vehicle / cat food' },
  em: { a: at(14) + 4.6, b: at(16), text: 'EMBEDDING', english: 'Embedding search' },
  alike: { a: at(14) + 5.0, b: at(15) + 0.7, text: 'keyword search jastai?', english: 'The same as keyword search?' },
  sense: { a: at(15) + 4.2, b: at(16), text: 'word namile ni artha le vetxa', english: 'It finds by meaning even when the words do not match' },
  rag: { a: at(16) + 0.2, b: at(17), text: 'RAG', english: 'RAG: retrieval-augmented generation' },
  ask: { a: at(16) + 0.4, b: at(17), text: 'question', english: 'Question' },
  store: { a: at(16) + 1.2, b: at(17), text: 'vector database', english: 'Vector database' },
  chunks: { a: at(16) + 2.9, b: at(17), text: 'najik ko chunk', english: 'The nearest chunks' },
  llm: { a: at(16) + 4.2, b: at(17), text: 'LLM', english: 'LLM' },
  flow: { a: at(16) + 4.6, b: at(17), text: 'najik ko chunk → LLM → jawaf', english: 'Nearest chunks → LLM → answer' },
  find2: { a: at(17) + 0.3, b: DURATION, text: 'khoj: buddhiman', english: 'Search: intelligent' },
  smart: { a: at(17) + 0.9, b: DURATION, text: 'buddhiman', english: 'intelligent' },
  fool: { a: at(17) + 1.4, b: DURATION, text: 'murkha', english: 'fool' },
  me: { a: at(17) + 2.6, b: DURATION, text: 'ma', english: 'me' },
  hope: { a: at(17) + 4.4, b: at(18) + 0.5, text: 'mero naam aauxa?', english: 'Will my name come up?' },
  near2: { a: at(18) + 1.7, b: DURATION, text: 'najik', english: 'Near' },
  far2: { a: at(18) + 2.5, b: DURATION, text: 'tadha', english: 'Far' },
  verdict: { a: at(18) + 3.0, b: DURATION, text: 'murkha ko najikai', english: 'Right next to the fool' },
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
function tag(text, x, y, side, color, a, size = 32) {                // the name beside a point: to its left, right, above or below
  const dx = side === 'l' ? -22 : side === 'r' ? 22 : 0, dy = side === 'u' ? -36 : side === 'd' ? 38 : 0;
  write(text, x + dx, y + dy, color, a, size, side === 'l' ? 'right' : side === 'r' ? 'left' : 'center');
}
function card(text, x, y, side, color, a, size = 28) {               // a text on a small dark card beside its point, so a line behind it never runs through the words
  if (a <= 0) return;
  ctx.font = '600 %px "JetBrains Mono"'.replace('%', size);
  const w = ctx.measureText(text).width + 28, h = size + 18;
  const cx = side === 'l' ? x - 34 - w / 2 : side === 'r' ? x + 34 + w / 2 : x, cy = y + (side === 'u' ? -44 : side === 'd' ? 46 : 0);
  ctx.beginPath(); ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 12); ctx.fillStyle = rgba(PANEL, 0.92 * Math.min(1, a)); ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = rgba(color, 0.4 * Math.min(1, a)); ctx.stroke();
  write(text, cx, cy + 1, color, a, size);
}
function link(p, q, color, a, dashed = false, k = 1, width = 4) {    // a line between two points, drawn up to the share k
  if (a <= 0 || k <= 0) return;
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(lerp(p[0], q[0], k), lerp(p[1], q[1], k));
  if (dashed) { ctx.setLineDash([12, 10]); ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.strokeStyle = rgba(color, a); ctx.stroke(); ctx.setLineDash([]); }
  else glowStroke(rgba(color, a), width, 12);
}

/* A map: positions inside it run from 0 to 1 across and up. */
const MAP = { x: 120, y: 352, w: 840, h: 420 }, LOW = { x: 120, y: 450, w: 840, h: 320 };
const on = (b, p) => [b.x + p[0] * b.w, b.y + b.h - p[1] * b.h];
function sheet(b, a) {                         // the map's frame: two axes and a faint grid
  if (a <= 0) return;
  ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(GRID, 0.16 * a);
  for (let i = 1; i < 6; i++) { const x = b.x + b.w * i / 6; ctx.beginPath(); ctx.moveTo(x, b.y); ctx.lineTo(x, b.y + b.h); ctx.stroke(); }
  for (let i = 1; i < 4; i++) { const y = b.y + b.h * i / 4; ctx.beginPath(); ctx.moveTo(b.x, y); ctx.lineTo(b.x + b.w, y); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(b.x, b.y - 8); ctx.lineTo(b.x, b.y + b.h); ctx.lineTo(b.x + b.w + 8, b.y + b.h);
  ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = rgba(INK, 0.5 * a); ctx.stroke();
}

/* The row of numbers a word becomes: five cells and a sign that it goes on. */
const CELL = { x: 396, w: 100, gap: 8, h: 84 };
function cells(t, y, a, start, text, bars) {
  VEC.forEach((v, i) => {
    const k = eob(prog(t, start + i * 0.45, start + 0.35 + i * 0.45)), x = CELL.x + i * (CELL.w + CELL.gap);
    if (k <= 0 || a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a * Math.min(1, k); ctx.translate(x + CELL.w / 2, y); ctx.scale(lerp(0.7, 1, k), lerp(0.7, 1, k));
    ctx.beginPath(); ctx.roundRect(-CELL.w / 2, -CELL.h / 2, CELL.w, CELL.h, 16); ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); glowStroke(rgba(ACC, 0.9), 2.5, 10);
    write(text(v, i), 0, 2, INK, 1, 28);
    ctx.restore();
    if (bars) {                                // under each number, how big it is and which way it points
      const h = 78 * Math.abs(v) * E(t, start + 0.3 + i * 0.45, start + 0.9 + i * 0.45), base = y + 150;
      ctx.beginPath(); ctx.roundRect(x + CELL.w / 2 - 17, v > 0 ? base - h : base, 34, Math.max(2, h), 6); glowFill(rgba(v > 0 ? POS : NEG, 0.9 * a), 12);
    }
  });
  const more = prog(t, start + VEC.length * 0.45, start + VEC.length * 0.45 + 0.3);
  write('…', CELL.x + VEC.length * (CELL.w + CELL.gap) + 22, y, INK, 0.8 * a * more, 40);
  if (bars && a > 0) { ctx.beginPath(); ctx.moveTo(CELL.x - 6, y + 150); ctx.lineTo(CELL.x + VEC.length * (CELL.w + CELL.gap), y + 150); ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.35 * a * more); ctx.stroke(); }
}

function drawRoll(t) {
  write(LABELS.text.text, 330, 372, INK, 0.75 * shown(t, LABELS.text), 32);
  write(LABELS.roll.text, 730, 372, INK, 0.9 * shown(t, LABELS.roll), 32);
  WORDS.forEach((w, i) => {
    const y = 458 + i * 112, a = eob(prog(t, LABELS.words.a + i * 0.3, LABELS.words.a + 0.4 + i * 0.3));
    chip(w, 330, y, POS, a, 42);
    arrow(452, y, 612, y, INK, 0.6 * Math.min(1, a), E(t, LABELS.words.a + 0.6 + i * 0.3, LABELS.words.a + 1.2 + i * 0.3));
    const got = eob(prog(t, LABELS.rolls.a + i * 0.5, LABELS.rolls.a + 0.35 + i * 0.5));
    write(LABELS.what.text, 730, y, INK, 0.8 * shown(t, LABELS.what) * (1 - Math.min(1, got)), 52, 'center', HEAVY);
    if (got > 0) {
      ctx.save(); ctx.translate(730, y); ctx.scale(lerp(0.6, 1, got), lerp(0.6, 1, got)); ctx.globalAlpha *= Math.min(1, got);
      ctx.beginPath(); ctx.roundRect(-74, -40, 148, 80, 14); ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); glowStroke(rgba(LIT, 0.9), 3, 10);
      write(ROLLS[i], 0, 3, INK, 1, 46, 'center', HEAVY);
      ctx.restore();
    }
  });
  const no = eob(prog(t, at(6) + 0.3, at(6) + 0.7));          // "Hoina!": it is not a roll number
  if (no > 0) cross(730, 570, 150 * no, NEG, Math.min(1, no), 16);
  write(LABELS.notId.text, 540, CAP_Y, NEG, shown(t, LABELS.notId), 40);
}

function drawList(t) {
  write(LABELS.text.text, 216, 432, INK, 0.75 * shown(t, LABELS.word), 32);
  chip(LABELS.word.text, 216, 520, POS, eob(prog(t, LABELS.word.a, LABELS.word.a + 0.4)), 44);
  arrow(312, 520, 376, 520, INK, 0.7, E(t, LABELS.word.a + 0.4, LABELS.word.a + 0.9));
  write(LABELS.emb.text, CELL.x + 2.5 * CELL.w + 2 * CELL.gap, 432, ACC, 0.9 * shown(t, LABELS.emb), 32);
  write(LABELS.what.text, CELL.x + 2.5 * CELL.w + 2 * CELL.gap, 520, INK, 0.8 * shown(t, LABELS.whatIs) * (1 - prog(t, LABELS.vec.a - 0.3, LABELS.vec.a)), 64, 'center', HEAVY);
  cells(t, 520, 1, LABELS.vec.a, v => num(v), true);
  write(LABELS.whatIs.text, 540, CAP_Y, INK, shown(t, LABELS.whatIs), 40);
  write(LABELS.isVec.text, 540, CAP_Y, ACC, shown(t, LABELS.isVec), 40);
}

/* Where the words sit on the map. The unnamed points are their neighbours. */
const AT = { bagh: [0.17, 0.70], biralo: [0.30, 0.56], momo: [0.82, 0.24], gadi: [0.74, 0.88] };
const MORE = [[0.10, 0.52, POS], [0.24, 0.86, POS], [0.68, 0.14, NEG], [0.93, 0.34, NEG], [0.90, 0.93, LIT], [0.60, 0.94, LIT]];
const CAR = { from: [0.44, 0.46], to: [0.86, 0.76] }, CAT = { from: [0.57, 0.46], to: [0.42, 0.62] };
function drawMap(t) {
  const b = MAP, K = on(b, AT.bagh), B = on(b, AT.biralo), M = on(b, AT.momo), G = on(b, AT.gadi);
  sheet(b, 1);
  MORE.forEach(([u, v, color], i) => { const p = on(b, [u, v]); point(p[0], p[1], color, 0.45 * prog(t, M0 + 4.0 + i * 0.12, M0 + 4.4 + i * 0.12), 8); });
  // which pairs are near and which are far
  link(K, B, POS, shown(t, LABELS.near), false, E(t, LABELS.near.a - 0.2, LABELS.near.a + 0.5));
  write(LABELS.near.text, 346, 474, POS, shown(t, LABELS.near), 30, 'left');
  link(K, M, NEG, 0.9 * shown(t, LABELS.far), true, E(t, LABELS.far.a - 0.2, LABELS.far.a + 0.9));
  write(LABELS.far.text, (K[0] + M[0]) / 2 + 70, (K[1] + M[1]) / 2 - 30, NEG, shown(t, LABELS.far), 30);
  // the four named words
  const drop = eob(prog(t, LABELS.bagh.a, LABELS.bagh.a + 0.5));
  point(K[0], K[1] - 90 * (1 - Math.min(1, drop)), POS, drop);
  tag(LABELS.bagh.text, K[0], K[1], 'l', INK, shown(t, LABELS.bagh));
  tag(LABELS.place.text, K[0], K[1], 'r', ACC, shown(t, LABELS.place), 28);
  point(B[0], B[1], POS, eob(prog(t, LABELS.biralo.a, LABELS.biralo.a + 0.4))); tag(LABELS.biralo.text, B[0], B[1], 'd', INK, shown(t, LABELS.biralo));
  point(M[0], M[1], NEG, eob(prog(t, LABELS.momo.a, LABELS.momo.a + 0.4))); tag(LABELS.momo.text, M[0], M[1], 'r', INK, shown(t, LABELS.momo));
  point(G[0], G[1], LIT, eob(prog(t, LABELS.gadi.a, LABELS.gadi.a + 0.4))); tag(LABELS.gadi.text, G[0], G[1], 'l', INK, shown(t, LABELS.gadi));
  // car and cat: spelled alike, so first drawn side by side; then each goes to where its meaning is
  const go = E(t, at(9) + 1.4, at(9) + 3.2), c = on(b, [lerp(CAR.from[0], CAR.to[0], go), lerp(CAR.from[1], CAR.to[1], go)]);
  const k = on(b, [lerp(CAT.from[0], CAT.to[0], go), lerp(CAT.from[1], CAT.to[1], go)]);
  const pair = shown(t, LABELS.car) * (1 - prog(t, at(9) + 1.2, at(9) + 1.6));
  link(c, k, ACC, 0.9 * pair);
  const no = eob(prog(t, at(9) + 0.3, at(9) + 0.7)) * (1 - prog(t, at(9) + 1.2, at(9) + 1.6));     // "Hoina!"
  if (no > 0) cross((c[0] + k[0]) / 2, c[1], 22 * no, NEG, Math.min(1, no), 8);
  const far = shown(t, LABELS.apart);
  link(k, c, NEG, 0.9 * far, true, E(t, LABELS.apart.a - 0.3, LABELS.apart.a + 0.7));
  write(LABELS.apart.text, (c[0] + k[0]) / 2 - 40, (c[1] + k[1]) / 2 - 38, NEG, far, 30);
  link(k, B, POS, prog(t, at(9) + 3.2, at(9) + 3.6)); link(c, G, POS, prog(t, at(9) + 3.2, at(9) + 3.6));
  point(c[0], c[1], ACC, eob(prog(t, LABELS.car.a, LABELS.car.a + 0.4))); tag(LABELS.car.text, c[0], c[1], go < 0.5 ? 'u' : 'r', INK, shown(t, LABELS.car));
  point(k[0], k[1], ACC, eob(prog(t, LABELS.cat.a, LABELS.cat.a + 0.4))); tag(LABELS.cat.text, k[0], k[1], go < 0.5 ? 'u' : 'd', INK, shown(t, LABELS.cat));
  write(LABELS.close.text, 540, CAP_Y, ACC, shown(t, LABELS.close), 38);
  write(LABELS.spell.text, 540, CAP_Y, INK, shown(t, LABELS.spell), 38);
  write(LABELS.mean.text, 540, CAP_Y, ACC, shown(t, LABELS.mean), 38);
}

/* Twelve points of three kinds: where a model that has read nothing puts them, and where they end up. */
const KINDS = [POS, NEG, LIT], HOME = [[0.24, 0.74], [0.76, 0.66], [0.48, 0.22]];
const LEARNT = Array.from({ length: 12 }, (_, i) => {
  const kind = i % 3, h = HOME[kind];
  return { kind, from: [0.1 + 0.8 * hash(i * 5 + 1), 0.1 + 0.8 * hash(i * 9 + 4)], to: [h[0] + (hash(i * 3 + 2) - 0.5) * 0.24, h[1] + (hash(i * 7 + 6) - 0.5) * 0.24] };
});
function drawLearn(t) {
  // first the question: a word, and numbers nobody has filled in
  const ask = shown(t, LABELS.blank);
  if (ask > 0) {
    ctx.save(); ctx.globalAlpha *= ask;
    chip(LABELS.word2.text, 216, 540, POS, shown(t, LABELS.word2), 44);
    arrow(312, 540, 376, 540, INK, 0.7);
    cells(t, 540, 1, LABELS.blank.a, (v, i) => '?', false);
    ctx.restore();
  }
  write(LABELS.who.text, 540, CAP_Y, INK, shown(t, LABELS.who), 40);
  // then the answer: a lot of text goes into a model, and the places come out by themselves
  const a = shown(t, { a: at(11) + 1.0, b: SCENES.learn[1] });
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  for (let i = 2; i >= 0; i--) {               // three pages of text
    const x = 112 + i * 16, y = 448 - i * 14;
    ctx.beginPath(); ctx.roundRect(x, y, 150, 200, 12); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.55); ctx.stroke();
    if (i === 0) for (let r = 0; r < 7; r++) { ctx.beginPath(); ctx.roundRect(x + 18, y + 24 + r * 24, 114 - (r % 3) * 26, 8, 4); ctx.fillStyle = rgba(INK, 0.5); ctx.fill(); }
  }
  for (let i = 0; i < 9; i++) {                // its words streaming into the model
    const u = (t * 0.55 + i / 9) % 1, y = 500 + (i % 3) * 44;
    ctx.beginPath(); ctx.roundRect(lerp(290, 400, u), y, 22, 8, 4); ctx.fillStyle = rgba(INK, 0.7 * Math.sin(Math.PI * u)); ctx.fill();
  }
  const busy = 0.5 + 0.5 * Math.sin(t * 5);
  ctx.beginPath(); ctx.roundRect(410, 460, 250, 180, 26); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(ACC, 0.75 + 0.25 * busy), 4, 14 + 12 * busy);
  write(LABELS.model.text, 535, 552, ACC, shown(t, LABELS.model), 50, 'center', HEAVY);
  arrow(672, 550, 726, 550, INK, 0.7, E(t, at(11) + 2.0, at(11) + 2.5));
  const box = { x: 742, y: 428, w: 240, h: 240 }, k = E(t, at(11) + 2.6, at(11) + 5.6), seen = prog(t, at(11) + 2.2, at(11) + 2.6);
  ctx.save(); ctx.globalAlpha *= seen;
  ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, 20); ctx.fillStyle = rgba(PANEL, 0.7); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.45); ctx.stroke();
  LEARNT.forEach(p => { const q = on(box, [lerp(p.from[0], p.to[0], k), lerp(p.from[1], p.to[1], k)]); point(q[0], q[1], KINDS[p.kind], 1, 9); });
  ctx.restore();
  write(LABELS.docs.text, 200, 716, INK, 0.9 * shown(t, LABELS.docs), 30);
  write(LABELS.out.text, 862, 716, INK, 0.9 * shown(t, LABELS.out), 30);
  ctx.restore();
  write(LABELS.self.text, 540, CAP_Y, ACC, shown(t, LABELS.self), 38);
}

/* The texts a search goes through, as places on the map, and where the question lands. */
const DOCS = [[LABELS.doc1, [0.72, 0.26], 'd', NEG], [LABELS.doc2, [0.88, 0.70], 'u', NEG], [LABELS.doc3, [0.14, 0.78], 'r', LIT], [LABELS.doc4, [0.22, 0.42], 'r', LIT], [LABELS.doc5, [0.10, 0.14], 'r', POS]];
const ASKED = [0.74, 0.50];
function drawSearch(t) {
  const b = LOW, q = on(b, ASKED), fly = E(t, at(13) + 0.8, at(13) + 1.8), found = prog(t, at(13) + 2.6, at(13) + 3.0);
  sheet(b, 1);
  const ring = E(t, at(13) + 2.0, at(13) + 2.8);
  if (ring > 0) { ctx.beginPath(); ctx.arc(q[0], q[1], 152 * ring, 0, TAU); ctx.fillStyle = rgba(ACC, 0.08 * ring); ctx.fill(); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(ACC, 0.8 * ring); ctx.stroke(); ctx.setLineDash([]); }
  DOCS.forEach(([l, p, side, color], i) => {
    const d = on(b, p), a = shown(t, l), hit = i < 2;
    if (hit) link(q, d, ACC, found, false, E(t, at(13) + 2.6 + i * 0.3, at(13) + 3.0 + i * 0.3));
    point(d[0], d[1], color, eob(prog(t, l.a, l.a + 0.4)) * (hit ? 1 : lerp(1, 0.35, found)), 11);
    card(l.text, d[0], d[1], side, hit && found > 0 ? ACC : INK, a * (hit ? 1 : lerp(1, 0.35, found)), 28);
  });
  chip(LABELS.query.text, 540, 384, ACC, eob(prog(t, LABELS.query.a, LABELS.query.a + 0.4)), 38);
  if (fly > 0) {                               // the question becomes a point and lands where its meaning is
    const x = lerp(540, q[0], fly), y = lerp(424, q[1], fly) - 40 * Math.sin(Math.PI * fly);
    point(x, y, ACC, 1, 15);
    tag('Q', q[0], q[1], 'l', ACC, prog(fly, 0.9, 1), 34);
  }
  write(LABELS.same.text, 540, CAP_Y, INK, shown(t, LABELS.same), 34);
  write(LABELS.cos.text, 540, CAP_Y, ACC, shown(t, LABELS.cos), 38);
}

function drawKeyword(t) {
  chip(LABELS.find.text, 540, 384, ACC, eob(prog(t, LABELS.find.a, LABELS.find.a + 0.4)), 38);
  const sides = [
    { l: LABELS.kw, x: 100, color: LIT, marks: [1, 0, 0], when: i => at(14) + 2.2 + i * 0.7 },
    { l: LABELS.em, x: 560, color: ACC, marks: [1, 1, 0], when: i => at(15) + 1.4 + i * 1.5 },
  ];
  sides.forEach(({ l, x, color, marks, when }) => {
    const a = shown(t, l);
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= a;
    ctx.beginPath(); ctx.roundRect(x, 444, 420, 336, 24); ctx.fillStyle = rgba(PANEL, 0.72); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(color, 0.7); ctx.stroke();
    write(l.text, x + 210, 490, color, 1, 36, 'center', HEAVY);
    ROWS.forEach((row, i) => {
      const y = 568 + i * 76, m = eob(prog(t, when(i), when(i) + 0.35)), yes = marks[i];
      write(row, x + 28, y, m > 0 ? (yes ? color : INK) : INK, m > 0 && !yes ? 0.4 : 0.95, 30, 'left');
      if (yes) tick(x + 368, y, 16, color, m, 6); else cross(x + 368, y, 13 * Math.min(1, m), NEG, Math.min(1, m), 5);
    });
    ctx.restore();
  });
  write(LABELS.alike.text, 540, CAP_Y, INK, shown(t, LABELS.alike), 38);
  write(LABELS.sense.text, 540, CAP_Y, ACC, shown(t, LABELS.sense), 38);
}

function drawRag(t) {
  const s = at(16), y = 560;
  chip(LABELS.rag.text, 540, 384, ACC, eob(prog(t, LABELS.rag.a, LABELS.rag.a + 0.4)), 40);
  chip(LABELS.ask.text, 170, y, ACC, eob(prog(t, LABELS.ask.a, LABELS.ask.a + 0.4)), 30);
  arrow(262, y, 340, y, INK, 0.7, E(t, s + 0.8, s + 1.2));
  // the vector database: a drum full of points, two of them near the question
  const db = shown(t, LABELS.store), near = prog(t, s + 2.1, s + 2.6);
  if (db > 0) {
    ctx.save(); ctx.globalAlpha *= db;
    const x = 430, w = 150, top = y - 84, h = 168;
    ctx.beginPath(); ctx.moveTo(x - w / 2, top); ctx.lineTo(x - w / 2, top + h); ctx.ellipse(x, top + h, w / 2, 20, 0, Math.PI, 0, true); ctx.lineTo(x + w / 2, top);
    ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); glowStroke(rgba(LIT, 0.85), 3, 10);
    ctx.beginPath(); ctx.ellipse(x, top, w / 2, 20, 0, 0, TAU); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill(); glowStroke(rgba(LIT, 0.85), 3, 10);
    for (let i = 0; i < 11; i++) {
      const px = x - 52 + 104 * hash(i * 3 + 1), py = top + 40 + 112 * hash(i * 5 + 2), hit = i === 3 || i === 7;
      point(px, py, hit ? ACC : INK, hit ? lerp(0.55, 1, near) : lerp(0.55, 0.3, near), hit ? lerp(6, 9, near) : 6);
    }
    ctx.restore();
  }
  arrow(516, y, 594, y, INK, 0.7, E(t, s + 2.6, s + 3.0));
  [0, 1, 2].forEach(i => {                     // the chunks that come out: the two nearest, and one that was not near enough
    const a = eob(prog(t, s + 2.9 + i * 0.25, s + 3.2 + i * 0.25)), cy = y - 62 + i * 62, hit = i < 2;
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha *= Math.min(1, a) * (hit ? 1 : 0.35);
    ctx.beginPath(); ctx.roundRect(612, cy - 23, 156, 46, 10); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(hit ? ACC : INK, 0.9), 2.5, hit ? 12 : 0);
    for (let r = 0; r < 2; r++) { ctx.beginPath(); ctx.roundRect(626, cy - 11 + r * 14, 128 - r * 40, 6, 3); ctx.fillStyle = rgba(INK, 0.6); ctx.fill(); }
    ctx.restore();
  });
  arrow(784, y, 836, y, INK, 0.7, E(t, s + 3.8, s + 4.2));
  const llm = eob(prog(t, LABELS.llm.a, LABELS.llm.a + 0.4)), think = 0.5 + 0.5 * Math.sin(t * 6);
  if (llm > 0) {
    ctx.save(); ctx.globalAlpha *= Math.min(1, llm);
    ctx.beginPath(); ctx.roundRect(846, y - 62, 136, 124, 22); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(POS, 0.8 + 0.2 * think), 4, 12 + 10 * think);
    write(LABELS.llm.text, 914, y + 3, POS, 1, 44, 'center', HEAVY);
    ctx.restore();
  }
  write(LABELS.store.text, 430, 704, INK, 0.9 * shown(t, LABELS.store), 26);
  write(LABELS.chunks.text, 690, 704, ACC, 0.95 * shown(t, LABELS.chunks), 26);
  write(LABELS.flow.text, 540, CAP_Y, ACC, shown(t, LABELS.flow), 36);
}

/* The last search: for "intelligent". He hopes to be near it; he is next to "fool". */
const SMART = [0.80, 0.66], FOOL = [0.16, 0.24], HOPING = [[0.50, 0.50], [0.64, 0.58]], LANDED = [0.32, 0.30];
function drawJoke(t) {
  const b = LOW, S = on(b, SMART), D = on(b, FOOL);
  chip(LABELS.find2.text, 540, 384, ACC, eob(prog(t, LABELS.find2.a, LABELS.find2.a + 0.4)), 38);
  sheet(b, 1);
  [[0.92, 0.40], [0.62, 0.92], [0.07, 0.48], [0.50, 0.10], [0.44, 0.84]].forEach(([u, v], i) => { const p = on(b, [u, v]); point(p[0], p[1], INK, 0.3 * prog(t, at(17) + 0.6 + i * 0.1, at(17) + 1.0 + i * 0.1), 7); });
  const pulse = 0.5 + 0.5 * Math.sin(t * 4), look = shown(t, LABELS.smart);
  if (look > 0) { ctx.beginPath(); ctx.arc(S[0], S[1], 40 + 5 * pulse, 0, TAU); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(ACC, 0.7 * look); ctx.stroke(); ctx.setLineDash([]); }
  const drift = E(t, at(17) + 3.0, at(18)), fall = eob(prog(t, at(18) + 0.6, at(18) + 1.4));
  const hoped = [lerp(HOPING[0][0], HOPING[1][0], drift), lerp(HOPING[0][1], HOPING[1][1], drift)];
  const me = on(b, [lerp(hoped[0], LANDED[0], fall), lerp(hoped[1], LANDED[1], fall)]);
  link(me, D, NEG, shown(t, LABELS.near2), false, E(t, LABELS.near2.a - 0.3, LABELS.near2.a + 0.3));
  write(LABELS.near2.text, (me[0] + D[0]) / 2 - 6, (me[1] + D[1]) / 2 - 40, NEG, shown(t, LABELS.near2), 30);
  link(me, S, INK, 0.7 * shown(t, LABELS.far2), true, E(t, LABELS.far2.a - 0.3, LABELS.far2.a + 0.7), 3);
  write(LABELS.far2.text, (me[0] + S[0]) / 2 - 24, (me[1] + S[1]) / 2 - 42, INK, 0.9 * shown(t, LABELS.far2), 30);
  point(S[0], S[1], ACC, eob(prog(t, LABELS.smart.a, LABELS.smart.a + 0.4)), 14); write(LABELS.smart.text, S[0], S[1] - 72, ACC, look, 32);
  point(D[0], D[1], NEG, eob(prog(t, LABELS.fool.a, LABELS.fool.a + 0.4)), 14); tag(LABELS.fool.text, D[0], D[1], 'd', NEG, shown(t, LABELS.fool));
  point(me[0], me[1], POS, eob(prog(t, LABELS.me.a, LABELS.me.a + 0.4)), 14); tag(LABELS.me.text, me[0], me[1], 'd', INK, shown(t, LABELS.me), 34);
  write(LABELS.hope.text, 540, CAP_Y, INK, shown(t, LABELS.hope), 38);
  write(LABELS.verdict.text, 540, CAP_Y, NEG, shown(t, LABELS.verdict), 42);
}

const DRAW = { roll: drawRoll, list: drawList, map: drawMap, learn: drawLearn, search: drawSearch, keyword: drawKeyword, rag: drawRag, joke: drawJoke };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Vector Embedding</b> k ho?');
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
  meta: { title: 'Vector Embedding k ho?', topic: 'Vector embeddings', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Vector Embedding k ho?', data: { english: 'What is a vector embedding?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
