/* Database Index k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining database indexes: a sorted lookup
   like the index at the back of a book, a few jumps instead of reading every row, the price of an index
   on every column (slow writes, a full disk), and which columns are worth one.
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
   before ends. Muji is sure of himself and wrong twice, Sere drags Bahun's shop into it, Bahun boasts
   of his fifty indexes, Sarki puts each one right and loses it once, and Sere has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, mero query slow xa. Index lagau re, malai ta thaha xa.', 'Hey Sere, my query is slow. They say add an index; I know all about it, of course.', 1],
  ['sere', 'Index le khojna chhito garxa. Muji lai thaha xa re, index k ho bhan ta Muji.', 'An index makes finding things fast. Muji knows, apparently: tell us what an index is, Muji.', 1],
  ['muji', 'Sajilo! Index vaneko table ko pahilo column ho, id wala.', 'Easy! The index is the table\'s first column, the id one.', 1],
  ['sarki', 'Hoina! Index kitab ko pachadi ko index jastai ho. Value sort garera kun row ma xa lekhxa.', 'No! An index is like the index at the back of a book. It sorts the values and writes down which row each one is in.', 2],
  ['sarki', 'Index navaye ek ek row padhxa, index xa vane sidhai pugxa.', 'Without an index it reads row after row; with one it goes straight there.', 0],
  ['muji', 'La, tyaso vaye sabai column ma index lagaidim. Sabai kura fast!', 'Right, then let\'s put an index on every column. Everything fast!', 1],
  ['sere', 'Bahun, timro dokan ma ni sabai column ma index xa, haina?', 'Bahun, your shop has an index on every column too, doesn\'t it?', 1],
  ['bahun', 'Ho! Pachas wata index halya xu, mero software ekdam fast.', 'Yes! I have put in fifty indexes; my software is super fast.', 1],
  ['sarki', 'K bakwas! Naya row halda sabai index update hunxa, insert dhilo. Pachas index le disk ni bharxa! Padhna chhito, lekhna dhilo!', 'What rubbish! Adding a row updates every index, so inserts get slow. Fifty indexes fill the disk too! Fast to read, slow to write!', 2],
  ['muji', 'Sere, ani index kun column ma rakhne ta?', 'Sere, so which columns should get an index?', 1],
  ['sere', 'Jun column ma dherai khojxau, WHERE ra JOIN ma, tesma. Nakhojne column ma index bekar.', 'The columns you search a lot, in WHERE and JOIN. An index on a column nobody searches is useless.', 1],
  ['sarki', 'Muji ko id wala index yaad xa? Kitab ko pahilo page lai index bhane jastai.', 'Remember Muji\'s id-column index? Like calling a book\'s first page its index.', 1],
  ['muji', 'Ma ta test lidai thiye. Sabai column wala idea Bahun ko ho.', 'I was only testing you. The every-column idea was Bahun\'s.', 1],
  ['bahun', 'Mero naam kina? Afu ta index navako table jastai, sabai thau khojxas!', 'Why my name? You are a table without an index yourself, searching everywhere!', 1],
  ['sere', 'Interview tip: index le read chhito, write dhilo, ani thau khanxa. EXPLAIN le query her. Muji, tero dimag ma full table scan matrai.', 'Interview tip: an index makes reads fast, writes slow, and takes space. Check the query with EXPLAIN. Muji, your head only does full table scans.', 1],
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
   The table, timings and counts are examples. */
const SCENES = {
  slow: [T0, at(4)],                           // the question, then a query that takes its time
  idcol: [at(4), at(5)],                       // Muji's idea: the index is the id column
  book: [at(5), at(6)],                        // a book's index: sorted values, each with where to find it
  scan: [at(6), at(7)],                        // without an index: every row; with one: a few jumps
  every: [at(7), at(10)],                      // an index on every column; Bahun's fifty
  write: [at(10), at(11)],                     // every insert updates every index, and the disk fills
  which: [at(11), at(13)],                     // which columns: the ones in WHERE and JOIN
  blame: [at(13), at(16)],                     // Muji's index, his "only testing", and whose idea it was
  tip: [at(16), DURATION],                     // the interview tip, and Muji's head
};
const COLS = ['id', 'naam', 'phone', 'thau', 'notes'];
const ROWS = [[1, 'Muji', '98..12', 'Ktm', '…'], [2, 'Bahun', '98..55', 'Pkr', '…'], [3, 'Sarki', '98..31', 'Ktm', '…'], [4, 'Sere', '98..07', 'Btl', '…'], [5, 'Kanchha', '98..90', 'Ktm', '…']];
const BOOK = [['Bahun', '5'], ['Kanchha', '2'], ['Muji', '1'], ['Sarki', '3'], ['Sere', '4']];
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'index = ?', english: 'What is an index?' },
  query: { a: at(3) + 0.4, b: at(4), text: "SELECT * FROM users WHERE naam = 'Sere'", english: 'Find the user called Sere' },
  slowT: { a: at(3) + 2.0, b: at(4), text: 'query: 3.2 s', english: 'The query takes 3.2 seconds' },
  fast: { a: at(3) + 3.6, b: at(4), text: 'index le khojna chhito', english: 'An index makes finding fast' },
  idIdea: { a: at(4) + 0.4, b: at(5), text: 'index = id column?', english: 'The index is the id column?' },
  bookT: { a: at(5) + 0.8, b: at(6), text: 'INDEX', english: 'A book\'s index' },
  sorted: { a: at(5) + 1.6, b: at(6), text: 'value sort, ani kun row', english: 'Values sorted, and which row each is in' },
  noIdx: { a: at(6) + 0.3, b: at(7), text: 'index bina: ek ek row', english: 'Without an index: row by row' },
  withIdx: { a: at(6) + 0.6, b: at(7), text: 'index sanga: sidhai', english: 'With an index: straight there' },
  rowsN: { a: at(6) + 0.6, b: at(7), text: '1,00,000 row', english: '1,00,000 rows read' },
  steps: { a: at(6) + 2.6, b: at(7), text: '17 step', english: 'About 17 steps' },
  allIdx: { a: at(7) + 0.6, b: at(8), text: 'sabai column ma index?', english: 'An index on every column?' },
  shop: { a: at(8) + 0.4, b: at(10), text: 'Bahun ko dokan', english: 'Bahun\'s shop' },
  fifty: { a: at(9) + 0.4, b: at(10), text: '50 index = fast?', english: 'Fifty indexes = fast?' },
  insert: { a: at(10) + 0.4, b: at(11), text: "INSERT … 'Kale'", english: 'Inserting a new row' },
  each: { a: at(10) + 1.2, b: at(11), text: 'har index update', english: 'Every index updated' },
  insT: { a: at(10) + 3.2, b: at(11), text: 'insert: 2 ms → 40 ms', english: 'An insert goes from 2 ms to 40 ms' },
  disk: { a: at(10) + 4.6, b: at(11), text: 'disk', english: 'Disk space taken by indexes' },
  rw: { a: at(10) + 6.4, b: at(11), text: 'padhna chhito, lekhna dhilo', english: 'Fast to read, slow to write' },
  whichQ: { a: at(11) + 0.3, b: at(12), text: 'kun column ma?', english: 'Which columns?' },
  sql: { a: at(12) + 0.3, b: at(13), text: 'WHERE naam = … JOIN orders ON id', english: 'The columns in WHERE and JOIN' },
  yes: { a: at(12) + 2.0, b: at(13), text: 'naam ✓  id ✓', english: 'naam and id: worth an index' },
  noNotes: { a: at(12) + 3.6, b: at(13), text: 'notes ✗ (kasaile khojdaina)', english: 'notes: nobody searches it' },
  whichCap: { a: at(12) + 0.6, b: at(13), text: 'dherai khojne column ma matra', english: 'Only on columns that are searched a lot' },
  firstPage: { a: at(13) + 0.4, b: at(16), text: 'Muji ko index: page 1', english: 'Muji\'s index: page 1' },
  testing: { a: at(14) + 0.4, b: at(15), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(14) + 2.2, b: at(16), text: 'sabai column idea: Bahun ko?', english: 'The every-column idea: Bahun\'s?' },
  muji: { a: at(15) + 0.6, b: at(16), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(16) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  tRead: { a: at(16) + 1.6, b: DURATION, text: 'read ↑', english: 'Reads faster' },
  tWrite: { a: at(16) + 2.2, b: DURATION, text: 'write ↓', english: 'Writes slower' },
  tSpace: { a: at(16) + 2.8, b: DURATION, text: 'thau ↑', english: 'More space' },
  explain: { a: at(16) + 4.2, b: DURATION, text: 'EXPLAIN SELECT …', english: 'Check the query plan with EXPLAIN' },
  scanHead: { a: at(16) + 6.6, b: DURATION, text: 'Muji ko dimag: FULL TABLE SCAN', english: 'Muji\'s head: full table scan' },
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

/* The table: a header and rows, with a column lit when it matters. */
const TB = { x: 150, y: 420, cw: [70, 170, 150, 110, 120], rh: 50 };
function table(t, a, opts = {}) {
  if (a <= 0) return;
  const { lit = -1, scanRow = -1, hitRow = -1, tags = null, rows = ROWS, y0 = TB.y } = opts;
  let x = TB.x;
  ctx.save(); ctx.globalAlpha *= a;
  const w = TB.cw.reduce((s, c) => s + c, 0);
  ctx.beginPath(); ctx.roundRect(TB.x - 10, y0 - 34, w + 20, TB.rh * (rows.length + 1) + 20, 14); ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.4); ctx.stroke();
  COLS.forEach((c, j) => {
    if (j === lit) { ctx.beginPath(); ctx.roundRect(x - 4, y0 - 28, TB.cw[j], TB.rh * (rows.length + 1), 8); ctx.fillStyle = rgba(ACC, 0.18); ctx.fill(); }
    write(c, x + 8, y0, j === lit ? ACC : INK, 0.95, 24, 'left', HEAVY);
    if (tags && tags[j] > 0) chip('INDEX', x + TB.cw[j] / 2 - 4, y0 - 58, ACC, tags[j], 16);
    x += TB.cw[j];
  });
  rows.forEach((r, i) => {
    const y = y0 + TB.rh * (i + 1);
    if (i === scanRow || i === hitRow) { ctx.beginPath(); ctx.roundRect(TB.x - 4, y - 20, w, 40, 8); ctx.fillStyle = rgba(i === hitRow ? POS : NEG, 0.25); ctx.fill(); }
    let xx = TB.x;
    r.forEach((v, j) => { write(String(v), xx + 8, y, INK, 0.75, 22, 'left'); xx += TB.cw[j]; });
  });
  ctx.restore();
}

function drawSlow(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 64, 'center', HEAVY);
  const a = shown(t, LABELS.query);
  if (a <= 0) return;
  write(LABELS.query.text, 540, 344, ACC, a, 24);
  table(t, a, { scanRow: Math.floor((t * 4) % ROWS.length) });
  const s = shown(t, LABELS.slowT);                // a clock that keeps going
  if (s > 0) {
    ctx.save(); ctx.globalAlpha *= s;
    ctx.beginPath(); ctx.arc(910, 560, 60, 0, TAU); ctx.lineWidth = 5; ctx.strokeStyle = rgba(NEG, 0.9); ctx.stroke();
    const ang = t * 3; ctx.beginPath(); ctx.moveTo(910, 560); ctx.lineTo(910 + 44 * Math.cos(ang), 560 + 44 * Math.sin(ang)); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
    write(LABELS.slowT.text, 910, 660, NEG, s, 28);
  }
  write(LABELS.fast.text, 540, CAP_Y, ACC, shown(t, LABELS.fast), 38);
}

function drawIdcol(t) {
  const a = shown(t, LABELS.idIdea);
  table(t, a, { lit: 0 });
  write(LABELS.idIdea.text, 540, CAP_Y, INK, a, 40);
}

function drawBook(t) {
  const no = 1 - prog(t, at(5) + 0.6, at(5) + 1.0);
  table(t, no, { lit: 0 });
  cross(330, 560, 120 * pop(t, at(5) + 0.1), NEG, no * Math.min(1, pop(t, at(5) + 0.1)), 12);
  const b = shown(t, LABELS.bookT);
  if (b <= 0) return;
  // the back of a book: names in order, each with where to find it, pointing into the table
  ctx.save(); ctx.globalAlpha *= b;
  ctx.beginPath(); ctx.roundRect(110, 390, 330, 380, 12); ctx.fillStyle = rgba(LIT, 0.1); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = rgba(LIT, 0.7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(130, 390); ctx.lineTo(130, 770); ctx.lineWidth = 2; ctx.stroke();
  write(LABELS.bookT.text, 275, 430, LIT, 1, 30, 'center', HEAVY);
  BOOK.forEach(([n, r], i) => {
    const y = 490 + i * 54, k = pop(t, LABELS.sorted.a + i * 0.2);
    write(n, 160, y, INK, Math.min(1, k), 26, 'left');
    write('row ' + r, 420, y, ACC, Math.min(1, k), 24, 'right');
  });
  ctx.restore();
  // the rows, in the order they were added, on the right
  const rows = ROWS.map(r => [r[0], r[1]]);
  ctx.save(); ctx.globalAlpha *= b;
  ctx.beginPath(); ctx.roundRect(620, 390, 300, 380, 12); ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.4); ctx.stroke();
  write('table', 770, 430, INK, 0.9, 26, 'center', HEAVY);
  rows.forEach(([id, n], i) => { const y = 490 + i * 54; write(`${id}  ${n}`, 650, y, INK, 0.8, 24, 'left'); });
  ctx.restore();
  const k = E(t, LABELS.sorted.a + 1.4, LABELS.sorted.a + 2.2);     // "Sere → row 4"
  arrow(430, 490 + 4 * 54, 640, 490 + 3 * 54, POS, 0.9 * b, k, 4);
  write(LABELS.sorted.text, 540, CAP_Y, ACC, shown(t, LABELS.sorted), 38);
}

function drawScan(t) {
  const a = shown(t, LABELS.noIdx);
  if (a <= 0) return;
  // left: every row read in turn; right: a few jumps through a sorted list
  const n = 14, s0 = LABELS.noIdx.a + 0.4;
  ctx.save(); ctx.globalAlpha *= a;
  write(LABELS.noIdx.text, 300, 400, NEG, 1, 30, 'center', HEAVY);
  const cur = Math.floor(((t - s0) * 6) % n);
  for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.roundRect(150, 430 + i * 22, 300, 16, 4); ctx.fillStyle = rgba(i === cur ? NEG : INK, i === cur ? 0.9 : 0.18); ctx.fill(); }
  const count = Math.min(100000, Math.round(1000 * 1.9 ** Math.max(0, t - s0)));
  write(count.toLocaleString('en-IN') + ' row', 300, 760, NEG, 1, 28);
  write(LABELS.withIdx.text, 780, 400, POS, shown(t, LABELS.withIdx), 30, 'center', HEAVY);
  for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.roundRect(630, 430 + i * 22, 300, 16, 4); ctx.fillStyle = rgba(INK, 0.18); ctx.fill(); }
  const jumps = [7, 3, 5, 4], j = Math.floor(clamp((t - s0 - 0.4) / 0.5, 0, jumps.length - 1));
  jumps.slice(0, j + 1).forEach((r, i) => { ctx.beginPath(); ctx.roundRect(630, 430 + r * 22, 300, 16, 4); ctx.fillStyle = rgba(i === j ? POS : ACC, i === j ? 0.95 : 0.4); ctx.fill(); });
  write(LABELS.steps.text, 780, 760, POS, shown(t, LABELS.steps), 30, 'center', HEAVY);
  ctx.restore();
}

function drawEvery(t) {
  const a = shown(t, { a: at(7) + 0.2, b: at(10) });
  const tags = COLS.map((c, j) => pop(t, LABELS.allIdx.a + j * 0.25));
  table(t, a, { tags, y0: 470 });
  write(LABELS.allIdx.text, 540, CAP_Y, INK, shown(t, LABELS.allIdx), 40);
  const s = shown(t, LABELS.shop);
  if (s > 0) {
    chip(LABELS.shop.text, 540, 340, LIT, s, 28);
    if (t > LABELS.fifty.a) {                  // fifty INDEX tags piling up
      const n = Math.floor(clamp((t - LABELS.fifty.a) / 0.06, 0, 50));
      for (let i = 0; i < n; i++) { ctx.beginPath(); ctx.roundRect(820 + (i % 3) * 50, 770 - Math.floor(i / 3) * 14, 44, 10, 3); ctx.fillStyle = rgba(ACC, 0.7 * s); ctx.fill(); }
      write('50', 895, 500, ACC, s, 34, 'center', HEAVY);
    }
  }
  write(LABELS.fifty.text, 540, CAP_Y, INK, shown(t, LABELS.fifty), 40);
}

function drawWrite(t) {
  chip(LABELS.insert.text, 540, 400, POS, pop(t, LABELS.insert.a), 28);
  const a = shown(t, LABELS.each);
  for (let i = 0; i < 5; i++) {                // five indexes, each one has to take the new row
    const x = 160 + i * 190, k = pop(t, LABELS.each.a + i * 0.25), busy = prog(t, LABELS.each.a + 0.3 + i * 0.25, LABELS.each.a + 1.3 + i * 0.25);
    arrow(540, 440, x, 500, INK, 0.5 * a * Math.min(1, k), 1, 2);
    ctx.save(); ctx.globalAlpha *= a * Math.min(1, k);
    ctx.beginPath(); ctx.roundRect(x - 75, 510, 150, 90, 12); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(busy > 0 && busy < 1 ? NEG : ACC, 0.9), 3, 10);
    write(`index ${i + 1}`, x, 540, INK, 0.9, 20, 'center', HEAVY);
    write(busy >= 1 ? 'updated' : busy > 0 ? '…' : '', x, 574, busy >= 1 ? POS : NEG, 0.9, 18);
    ctx.restore();
  }
  write(LABELS.insT.text, 300, 650, NEG, shown(t, LABELS.insT), 28);
  const d = shown(t, LABELS.disk);
  if (d > 0) {                                 // the disk filling up
    const fill = E(t, LABELS.disk.a, LABELS.disk.a + 1.6) * 0.85;
    write(LABELS.disk.text, 620, 650, INK, d, 26, 'left', HEAVY);
    ctx.beginPath(); ctx.roundRect(700, 634, 240, 32, 8); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.6 * d); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(704, 638, 232 * fill, 24, 6); ctx.fillStyle = rgba(NEG, 0.8 * d); ctx.fill();
    write(`${Math.round(fill * 100)}%`, 940, 690, NEG, d, 22, 'right');
  }
  write(LABELS.each.text, 540, CAP_Y, INK, a * (1 - prog(t, LABELS.rw.a - 0.3, LABELS.rw.a)), 38);
  write(LABELS.rw.text, 540, CAP_Y, NEG, shown(t, LABELS.rw), 40);
}

function drawWhich(t) {
  write(LABELS.whichQ.text, 540, 560, INK, shown(t, LABELS.whichQ), 60, 'center', HEAVY);
  const a = shown(t, LABELS.sql);
  if (a <= 0) return;
  write(LABELS.sql.text, 540, 344, ACC, a, 26);
  const tags = [pop(t, LABELS.yes.a + 0.3), pop(t, LABELS.yes.a), 0, 0, 0];
  table(t, a, { tags, y0: 480 });
  const ok = prog(t, LABELS.yes.a, LABELS.yes.a + 0.4);
  tick(TB.x + 35, 760, 16, POS, a * ok, 5); tick(TB.x + 70 + 85, 760, 16, POS, a * ok, 5);
  const notes = TB.x + TB.cw.slice(0, 4).reduce((s, c) => s + c, 0) + 55;
  cross(notes, 760, 14, NEG, a * prog(t, LABELS.noNotes.a, LABELS.noNotes.a + 0.4), 5);
  write(LABELS.noNotes.text, 960, 432, NEG, shown(t, LABELS.noNotes), 22, 'right');
  write(LABELS.whichCap.text, 540, CAP_Y, ACC, shown(t, LABELS.whichCap), 38);
}

function drawBlame(t) {
  const a = shown(t, LABELS.firstPage);
  if (a > 0) {                                 // Muji's "index": the first page of the book
    ctx.save(); ctx.globalAlpha *= a;
    ctx.beginPath(); ctx.roundRect(110, 390, 330, 360, 12); ctx.fillStyle = rgba(LIT, 0.1); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = rgba(LIT, 0.7); ctx.stroke();
    write('page 1', 275, 440, INK, 1, 30, 'center', HEAVY);
    write('"INDEX"', 275, 560, NEG, 1, 40, 'center', HEAVY);
    ctx.restore();
    write(LABELS.firstPage.text, 275, 790, NEG, a, 24);
  }
  chip(LABELS.testing.text, 770, 440, ACC, shown(t, LABELS.testing), 26);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Bahun, and comes back to Muji
    write(LABELS.whose.text, 770, 560, INK, wh, 26);
    const back = E(t, at(15) + 0.2, at(15) + 1.2);
    arrow(770, 600, lerp(700, 840, back), 690, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Bahun', 700, 726, INK, wh * (1 - back) * 0.9, 28);
    cross(700, 726, 34, NEG, wh * pop(t, at(15) + 0.1), 5);
    write(LABELS.muji.text, 840, 726, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [[LABELS.tRead, POS], [LABELS.tWrite, NEG], [LABELS.tSpace, NEG]].forEach(([l, c], i) => chip(l.text, 260 + i * 280, 490, c, pop(t, l.a), 32));
  write(LABELS.explain.text, 540, 590, ACC, shown(t, LABELS.explain), 32);
  const h = shown(t, LABELS.scanHead);
  if (h > 0) {
    ctx.beginPath(); ctx.roundRect(220, 660, 640, 90, 18); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * h); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.scanHead.text, 540, 705, NEG, h, 30, 'center', HEAVY);
  }
}

const DRAW = { slow: drawSlow, idcol: drawIdcol, book: drawBook, scan: drawScan, every: drawEvery, write: drawWrite, which: drawWhich, blame: drawBlame, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Database Index</b> k ho?');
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
  meta: { title: 'Database Index k ho?', topic: 'Database indexes', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Database Index k ho?', data: { english: 'What is a database index?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
