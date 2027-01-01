/* Decision tree k ho?: a vertical video in the character-duel format, split into two equal halves, each
   the full width. The top half is a diagram explaining decision trees with ten mangoes, sweet and sour:
   the tree asks the question that splits them best first, and a tree that goes on until every mango has
   its own leaf has only memorised them, so its branches are cut.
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
   before ends. Muji wants to ask every question there is, Bahun wants a leaf
   for every mango, Sarki explains the split and loses it over the deep tree, and Sere has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, decision tree le kasari decide garxa? Malai ta thaha xa.', 'Hey Sere, how does a decision tree decide? I know, of course.', 1],
  ['sere', 'La bhan ta, Muji: aap guliyo xa ki amilo, kati ota question sodhepaxi thaha hunxa?', 'Go on then, Muji: is a mango sweet or sour, how many questions until you know?', 1],
  ['muji', 'Sabai question sodhnu parxa! Rang, size, pasal, pasale ko naam, sabai!', 'You have to ask every question! Colour, size, shop, the shopkeeper\'s name, all of them!', 1],
  ['sarki', 'Hoina! Tree le sabai bhanda ramro chutyaune question paila sodhxa. "Thulo xa?" sodhda guliyo ra amilo misiyekai xan, kaam lagena.', 'No! The tree first asks the question that separates best. Ask "Is it big?" and sweet and sour are still mixed, so that was no use.', 2],
  ['sarki', '"Naram xa?" sodhda 10 ma 8 ota sahi chuttiyo. Tei paila, ani baki ma arko question.', 'Ask "Is it soft?" and 8 out of 10 are sorted correctly. That one goes first, then another question for what is left.', 0],
  ['bahun', 'Ani kina rokine? Sodhdai jau, harek aap ko aafnai leaf! Training ma 100 pratishat!', 'And why stop? Keep asking until every mango has its own leaf! 100 percent in training!', 1],
  ['muji', 'Dekhis! Dherai question nai ramro! Sere, naya aap ma pani 100 aauxa ni?', 'See! More questions is better! Sere, it will get 100 on new mangoes too, right?', 1],
  ['sere', 'Aauxa ni! Mangalbar kineko, daag bhayeko, Ram ko pasal ko aap matra aayo bhane! Tyo rule le euta aap ghokeko ho.', 'Sure it will! As long as only spotted mangoes bought on a Tuesday from Ram\'s shop turn up! That rule just memorised one mango.', 1],
  ['bahun', '100 ta 100 nai ho! Mero tree sabai bhanda thulo xa!', '100 is 100! My tree is the biggest of all!', 1],
  ['sarki', 'Thulo hoina, overfit! Purano aap ma 100, naya ma 60! Haanga kaat! 3 question ma rok, ani naya aap ma 85 aauxa!', 'Not big, overfit! 100 on the old mangoes, 60 on new ones! Cut the branches! Stop at 3 questions, and you get 85 on new mangoes!', 2],
  ['muji', 'Ma ta test lidai thiye. Sabai question sodhne idea Sarki ko ho.', 'I was only testing you. Asking every question was Sarki\'s idea.', 1],
  ['sarki', 'Mero? Tero dimag ko tree ma euta matra leaf xa: "malai thaha xa"!', 'Mine? The tree in your head has only one leaf: "I know"!', 1],
  ['sere', 'Interview tip: split Gini wa information gain le chhanxa, max depth le overfit rokxa. Dherai tree ko vote chai random forest. Muji lai jun question sodhe ni uttar galat!', 'Interview tip: Gini or information gain picks the split, and max depth keeps overfitting down. Many trees voting is a random forest. As for Muji, whatever you ask him, the answer is wrong!', 1],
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
   The scenes, each tied to the lines it is said over, so a change to the script moves the
   diagrams with it. Everything written in a diagram is in LABELS, which is also what is stored.
   The ten mangoes are the same in both splits: 5 sweet and 5 sour, and the counts under each question
   are counted from MANGOES. The scores of the deep and the short tree are made-up examples. */
const SCENES = {
  ask: [T0, at(4)],                            // sweet or sour: how many questions?
  all: [at(4), at(5)],                         // Muji's list of every question there is
  size: [at(5), at(6)],                        // "is it big?" leaves both baskets mixed
  soft: [at(6), at(7)],                        // "is it soft?" sorts 8 of 10
  deep: [at(7), at(9)],                        // a leaf for every mango: 100% in training
  rule: [at(9), at(10)],                       // the rule that fits one mango only
  proud: [at(10), at(11)],                     // Bahun's giant tree
  prune: [at(11), at(12)],                     // cut it at 3 questions: worse on the old, better on the new
  blame: [at(12), at(14)],                     // Muji's "only testing", and the tree in his head
  tip: [at(14), DURATION],                     // the interview tip
};
const QUESTIONS = ['rang?', 'size?', 'pasal?', 'pasale ko naam?', 'kun bar?', 'kati ko?', 'jhola ko rang?', 'mausam?', 'kun gau?', 'bus ko number?', 'rukh ko umer?', 'pasale ko jutta?'];
const LABELS = {
  sweetQ: { a: T0 + 0.5, b: at(4), text: 'guliyo ki amilo?', english: 'Sweet or sour?' },
  howMany: { a: at(3) + 3.4, b: at(4), text: 'kati ota question?', english: 'How many questions?' },
  every: { a: at(4) + 0.4, b: at(5), text: 'sabai sodhne?', english: 'Ask them all?' },
  big: { a: at(5) + 0.8, b: at(6), text: 'thulo xa?', english: 'Is it big?' },
  mixed: { a: at(5) + 5.4, b: at(6), text: 'misiyekai xa', english: 'Still mixed' },
  softQ: { a: at(6) + 0.2, b: at(7), text: 'naram xa?', english: 'Is it soft?' },
  eight: { a: at(6) + 2.8, b: at(7), text: '10 ma 8 sahi: yo paila', english: '8 of 10 right: this one first' },
  sweet: { a: at(5) + 0.4, b: at(7), text: 'guliyo', english: 'Sweet' },
  sour: { a: at(5) + 0.4, b: at(7), text: 'amilo', english: 'Sour' },
  own: { a: at(7) + 1.4, b: at(8), text: 'harek aap ko aafnai leaf', english: 'A leaf of its own for every mango' },
  train: { a: at(7) + 3.2, b: at(9), text: 'training: 100%', english: 'Training: 100%' },
  fresh: { a: at(8) + 2.6, b: at(9), text: 'naya aap: ?', english: 'New mangoes: ?' },
  tue: { a: at(9) + 1.0, b: at(10), text: 'mangalbar?', english: 'Tuesday?' },
  spot: { a: at(9) + 1.9, b: at(10), text: 'daag xa?', english: 'Has a spot?' },
  shop: { a: at(9) + 2.8, b: at(10), text: 'Ram ko pasal?', english: 'Ram\'s shop?' },
  one: { a: at(9) + 5.6, b: at(10), text: 'euta aap ghokeko', english: 'One mango, memorised' },
  biggest: { a: at(10) + 0.5, b: at(11), text: 'sabai bhanda thulo!', english: 'The biggest of all!' },
  over: { a: at(11) + 0.4, b: at(11) + 4.4, text: 'overfit', english: 'Overfit' },
  old: { a: at(11) + 0.8, b: at(12), text: 'purano', english: 'Old mangoes' },
  neu: { a: at(11) + 0.8, b: at(12), text: 'naya', english: 'New mangoes' },
  three: { a: at(11) + 4.8, b: at(12), text: '3 question ma rok', english: 'Stop at 3 questions' },
  testing: { a: at(12) + 0.4, b: at(13), text: '"test lidai thiye"', english: '"I was only testing you"' },
  who: { a: at(12) + 2.4, b: at(13), text: '"sabai sodhnu parxa!" - Muji', english: '"You have to ask them all!" - Muji' },
  head: { a: at(13) + 0.4, b: at(14), text: 'Muji ko dimag', english: 'Muji\'s brain' },
  leaf: { a: at(13) + 2.2, b: at(14), text: '"malai thaha xa"', english: '"I know"' },
  tipTitle: { a: at(14) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  gini: { a: at(14) + 1.2, b: DURATION, text: 'split: Gini / information gain', english: 'The split: Gini or information gain' },
  depth: { a: at(14) + 3.4, b: DURATION, text: 'max depth: overfit rokxa', english: 'Max depth: stops overfitting' },
  forest: { a: at(14) + 5.6, b: DURATION, text: 'dherai tree = random forest', english: 'Many trees: a random forest' },
  wrong: { a: at(14) + 8.4, b: DURATION, text: 'Muji: galat', english: 'Muji: wrong' },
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

const SWEET = [255, 181, 46], SOUR = [88, 214, 141];
/* a mango: a leaning oval with a stalk and a leaf */
function mango(x, y, s, color, a, spot = 0) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-0.45);
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.bezierCurveTo(26, -32, 34, 2, 20, 24); ctx.bezierCurveTo(8, 40, -20, 34, -26, 10); ctx.bezierCurveTo(-30, -12, -18, -30, 0, -30); ctx.closePath();
  ctx.fillStyle = rgba(color, 0.92); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.55); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -30); ctx.lineTo(3, -41); ctx.lineWidth = 4; ctx.strokeStyle = rgba(INK, 0.8); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(16, -41, 14, 6, 0.25, 0, TAU); ctx.fillStyle = rgba(SOUR, 0.95); ctx.fill();
  if (spot > 0) for (const [u, v, r] of [[4, 6, 6], [-9, 14, 4], [10, -8, 3.5]]) { ctx.beginPath(); ctx.arc(u, v, r, 0, TAU); ctx.fillStyle = rgba(PANEL, 0.75 * spot); ctx.fill(); }
  ctx.restore();
}
/* the ten mangoes: the first five are sweet. big and soft are what the two questions ask about */
const MANGOES = [
  { sweet: 1, big: 1, soft: 1 }, { sweet: 1, big: 1, soft: 1 }, { sweet: 1, big: 1, soft: 1 }, { sweet: 1, big: 0, soft: 1 }, { sweet: 1, big: 0, soft: 0 },
  { sweet: 0, big: 1, soft: 1 }, { sweet: 0, big: 1, soft: 0 }, { sweet: 0, big: 0, soft: 0 }, { sweet: 0, big: 0, soft: 0 }, { sweet: 0, big: 0, soft: 0 },
];
const ROW = [0, 6, 3, 8, 1, 5, 9, 2, 7, 4];    // their order before anyone asks anything
function panel(x, y, w, h, color, a) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 24); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill(); glowStroke(rgba(color, 0.85 * a), 4, 12);
}

/* A tree drawn from its root, `grow` levels deep (it may be a fraction). cut: how far the levels under
   `keep` have fallen off. Each end is a leaf coloured sweet or sour. */
function tree(cx, top, width, stepY, grow, a, { keep = 9, cut = 0, leafR = 11 } = {}) {
  if (a <= 0) return;
  const pos = (d, i) => [cx - width / 2 + width * (i + 0.5) / 2 ** d, top + d * stepY];
  const last = Math.ceil(grow);
  for (let d = 1; d <= last; d++) {
    const k = clamp(grow - (d - 1), 0, 1), gone = d > keep ? cut : 0, al = a * (1 - gone), fall = gone * 90;
    if (k <= 0 || al <= 0) continue;
    ctx.beginPath();
    for (let i = 0; i < 2 ** d; i++) { const [x0, y0] = pos(d - 1, i >> 1), [x1, y1] = pos(d, i); ctx.moveTo(x0, y0 + fall); ctx.lineTo(lerp(x0, x1, k), lerp(y0, y1, k) + fall); }
    ctx.lineWidth = Math.max(2.5, 7 - d); ctx.strokeStyle = rgba(d > keep && cut > 0 ? NEG : LIT, 0.8 * al); ctx.stroke();
  }
  for (let d = 0; d <= last; d++) for (let i = 0; i < 2 ** d; i++) {
    const [x, y] = pos(d, i), k = d ? prog(grow, d - 0.25, d) : 1, gone = d > keep ? cut : 0;
    const isLeaf = Math.max(prog(grow, d + 0.3, d), d === keep ? cut : 0), al = a * k * (1 - gone);
    if (al <= 0) continue;
    const c = (hash(d * 40 + (i >> 1) + 3) > 0.5) === (i % 2 === 0) ? SWEET : SOUR;      // the two ends of a split never say the same
    ctx.beginPath(); ctx.arc(x, y + gone * 90, lerp(d < 3 ? 13 : 7, leafR, isLeaf), 0, TAU);
    ctx.fillStyle = rgba(isLeaf > 0.5 ? c : PANEL, al); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(isLeaf > 0.5 ? c : LIT, al); ctx.stroke();
  }
}

function drawAsk(t) {
  const a = shown(t, LABELS.sweetQ), h = shown(t, LABELS.howMany), bob = Math.sin(t * 2.2) * 6;
  mango(540, 520 + bob, 3.1 * Math.max(0.01, pop(t, T0 + 0.1)), Math.sin(t * 2.6) > 0 ? SWEET : SOUR, prog(t, T0 + 0.1, T0 + 0.4));
  write(LABELS.sweetQ.text, 540, 710, INK, a, 50, 'center', HEAVY);
  for (let i = 0; i < 6; i++) write('?', [190, 290, 230, 850, 790, 890][i], [430, 540, 660, 430, 540, 660][i] + Math.sin(t * 2 + i) * 6, ACC, h * prog(t, LABELS.howMany.a + i * 0.12, LABELS.howMany.a + 0.3 + i * 0.12), 70, 'center', HEAVY);
  write(LABELS.howMany.text, 540, CAP_Y, ACC, h, 40);
}

function drawAll(t) {
  const n = QUESTIONS.length, span = at(5) - at(4) - 1.2;
  QUESTIONS.forEach((q, i) => chip(q, [230, 540, 850][i % 3], 400 + Math.floor(i / 3) * 104, i % 2 ? LIT : NEG, clamp(pop(t, at(4) + 0.4 + i * span / n, 0.3), 0, 1), q.length > 13 ? 28 : 33));
  write(LABELS.every.text, 540, CAP_Y, NEG, shown(t, LABELS.every), 40);
}

/* the ten mangoes in a row, then in two baskets by the answer to one question */
function drawSplit(t, q, ask, go, fades = 1) {
  const a = shown(t, ask), k = i => E(t, go + i * 0.09, go + 0.8 + i * 0.09), open = prog(t, go - 0.4, go);
  chip(ask.text, 540, 392, ACC, Math.max(0, a * pop(t, ask.a)), 42);
  arrow(440, 440, 330, 540, INK, 0.7 * open, open, 5); arrow(640, 440, 750, 540, INK, 0.7 * open, open, 5);
  write('xa', 330, 470, INK, open, 34, 'center', HEAVY); write('xaina', 762, 470, INK, open, 34, 'center', HEAVY);
  panel(100, 556, 400, 180, LIT, open); panel(580, 556, 400, 180, LIT, open);
  const seat = [0, 0];
  MANGOES.forEach((m, i) => {
    const side = m[q] ? 0 : 1, n = seat[side]++, r = k(i), from = ROW.indexOf(i);
    const x1 = (side ? 580 : 100) + 60 + n * 70, y1 = 648;
    mango(lerp(126 + from * 92, x1, r), lerp(600, y1, r) - 50 * Math.sin(r * Math.PI), m.big ? 1.18 : 0.8, m.sweet ? SWEET : SOUR, fades * prog(t, go - 1.9 + from * 0.05, go - 1.6 + from * 0.05));
    if (q === 'soft') { const odd = side ? m.sweet : !m.sweet, w = shown(t, LABELS.eight);       // the two in the wrong basket
      if (odd && w > 0) { ctx.beginPath(); ctx.arc(x1, y1, 42, 0, TAU); glowStroke(rgba(NEG, w), 5, 12); } }
  });
  const g = fades;
  mango(330, 774, 0.5, SWEET, g); write(LABELS.sweet.text, 360, 776, INK, g, 30, 'left', HEAVY);
  mango(620, 774, 0.5, SOUR, g); write(LABELS.sour.text, 650, 776, INK, g, 30, 'left', HEAVY);
}
function drawSize(t) {
  drawSplit(t, 'big', LABELS.big, at(5) + 3.4, prog(t, at(5), at(5) + 0.4));
  write(LABELS.mixed.text, 540, CAP_Y + 6, NEG, shown(t, LABELS.mixed), 38);
}
function drawSoft(t) {
  drawSplit(t, 'soft', LABELS.softQ, at(6) + 1.5);
  write(LABELS.eight.text, 540, CAP_Y + 6, ACC, shown(t, LABELS.eight), 38);
}

function drawDeep(t) {
  tree(540, 372, 900, 62, lerp(1, 5, E(t, at(7) + 0.4, at(7) + 3.4)), 1);
  const f = shown(t, LABELS.fresh);
  write(LABELS.train.text, lerp(540, 320, E(t, LABELS.fresh.a - 0.2, LABELS.fresh.a + 0.3)), 760, POS, shown(t, LABELS.train), 44, 'center', HEAVY);
  write(LABELS.fresh.text, 780, 760, ACC, f, 44, 'center', HEAVY);
  write(LABELS.own.text, 540, CAP_Y + 4, INK, shown(t, LABELS.own), 38);
}

function drawRule(t) {
  const steps = [LABELS.tue, LABELS.spot, LABELS.shop], one = shown(t, LABELS.one);
  steps.forEach((l, i) => {
    const y = 400 + i * 112, a = shown(t, l);
    if (i) arrow(400, y - 74, 400, y - 40, INK, a, 1, 4);
    chip(l.text, 400, y, LIT, a * pop(t, l.a), 38);
    arrow(570, y, 680, y, INK, 0.45 * a, 1, 3); write('xaina', 750, y, INK, 0.55 * a, 30, 'center', HEAVY);
  });
  const m = prog(t, LABELS.shop.a + 0.7, LABELS.shop.a + 1.1);
  arrow(400, 664, 400, 696, INK, m, 1, 4); mango(400, 748, 1.1, SWEET, m, 1);
  if (one > 0) { ctx.beginPath(); ctx.arc(400, 746, 56, 0, TAU); glowStroke(rgba(NEG, one), 5, 14); }
  write('x 1', 510, 748, NEG, one, 48, 'center', HEAVY);
  write(LABELS.one.text, 540, CAP_Y + 10, NEG, one, 38);
}

function drawProud(t) {
  const s = 1 + 0.03 * Math.sin((t - at(10)) * 6);
  ctx.save(); ctx.translate(540, 560); ctx.scale(s, s); ctx.translate(-540, -560);
  tree(540, 372, 880, 62, 5, 1); ctx.restore();
  write('100%', 540, 758, POS, 1, 56, 'center', HEAVY);
  write(LABELS.biggest.text, 540, CAP_Y + 4, ACC, shown(t, LABELS.biggest), 40);
}

function drawPrune(t) {
  const cut = E(t, LABELS.three.a - 0.5, LABELS.three.a + 0.4), o = shown(t, LABELS.old), th = shown(t, LABELS.three);
  tree(350, 400, 520, 66, 5, 1, { keep: 3, cut, leafR: 8 });
  const line = prog(t, LABELS.three.a - 1.0, LABELS.three.a - 0.5);      // where the branches are cut
  if (line > 0) { ctx.beginPath(); ctx.moveTo(84, 628); ctx.lineTo(lerp(84, 616, line), 628); ctx.setLineDash([16, 12]); glowStroke(rgba(ACC, 1), 5, 12); ctx.setLineDash([]); }
  [[LABELS.old, 100, 90, LIT], [LABELS.neu, 60, 85, POS]].forEach(([l, v0, v1, c], i) => {
    const x = 740 + i * 170, v = lerp(v0, v1, cut), h = 300 * v / 100 * E(t, l.a, l.a + 0.7), col = i && cut < 0.5 ? NEG : c;
    ctx.beginPath(); ctx.roundRect(x - 50, 740 - h, 100, h, 10); ctx.fillStyle = rgba(col, 0.75 * o); ctx.fill();
    write(`${Math.round(v)}%`, x, 740 - h - 30, INK, o, 38, 'center', HEAVY); write(l.text, x, 772, INK, o, 32, 'center', HEAVY);
  });
  write(LABELS.over.text, 540, CAP_Y + 8, NEG, shown(t, LABELS.over), 42); write(LABELS.three.text, 540, CAP_Y + 8, ACC, th, 40);
}

function drawBlame(t) {
  chip(LABELS.testing.text, 540, 460, ACC, shown(t, LABELS.testing), 42);
  write(LABELS.who.text, 540, 640, NEG, shown(t, LABELS.who), 38, 'center', HEAVY);
  const h = shown(t, LABELS.head), l = shown(t, LABELS.leaf);
  chip(LABELS.head.text, 540, 410, LIT, h, 42); arrow(540, 460, 540, 610, INK, h, E(t, LABELS.head.a + 0.8, LABELS.leaf.a), 6);
  chip(LABELS.leaf.text, 540, 672, NEG, l * pop(t, LABELS.leaf.a), 52);
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  chip(LABELS.gini.text, 540, 474, POS, shown(t, LABELS.gini) * pop(t, LABELS.gini.a), 38);
  chip(LABELS.depth.text, 540, 562, LIT, shown(t, LABELS.depth) * pop(t, LABELS.depth.a), 38);
  const f = shown(t, LABELS.forest);
  chip(LABELS.forest.text, 540, 650, SWEET, f * pop(t, LABELS.forest.a), 38);
  for (let i = 0; i < 5; i++) tree(220 + i * 160, 710, 110, 21, 2, f * prog(t, LABELS.forest.a + 0.4 + i * 0.15, LABELS.forest.a + 0.7 + i * 0.15), { leafR: 8 });
  write(LABELS.wrong.text, 540, 810, NEG, shown(t, LABELS.wrong) * Math.min(1, pop(t, LABELS.wrong.a)), 52, 'center', HEAVY);
}

const DRAW = { ask: drawAsk, all: drawAll, size: drawSize, soft: drawSoft, deep: drawDeep, rule: drawRule, proud: drawProud, prune: drawPrune, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Decision tree</b> k ho?');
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
  meta: { title: 'Decision tree k ho?', topic: 'Decision trees', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Decision tree k ho?', data: { english: 'What is a decision tree?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
