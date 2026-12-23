/* Hash table k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining hash tables: instead of walking
   down a list, a hash function turns the name into a number and the number into a slot, so a lookup
   goes straight there; names that collide share a slot, and a table that fills up grows.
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
   before ends. Muji is sure of himself and wrong three times, Sere eggs him on by agreeing with him,
   Bahun is sure a shared slot wipes a name out, Sarki puts each one right and loses it once, and Sere has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, hash table le naam kasari khojxa? Malai ta thaha xa.', 'Hey Sere, how does a hash table find a name? I know, of course.', 1],
  ['sere', 'Ekai choti ma bhetauxa re. Muji, tero tarika bhan ta.', 'In a single go, they say. So what is your way, Muji? Tell us.', 1],
  ['muji', 'Sajilo! List ko suru dekhi ek ek garera herne, mile pachhi rokne.', 'Easy! Start at the top of the list, check them one by one, and stop when the name matches.', 1],
  ['sere', 'Wah Muji! Das lakh naam bhaye pani? Sarki, thikai ho ni?', 'Wow Muji! Even with a million names? Sarki, that is right, isn\'t it?', 1],
  ['sarki', 'Kasto thik! Das lakh choti herxas? Hash function le naam lai number banauxa, tyo number le slot dinxa.', 'Right, my foot! You would look a million times? A hash function turns the name into a number, and that number gives the slot.', 2],
  ['sarki', 'Muji ko number 53, aath slot bhaye slot 5. Sidhai tyei kholne.', 'Muji comes to 53: with eight slots, that is slot 5. Open that one straight away.', 0],
  ['muji', 'Number ta random hola ni. Sere, bholi arkai slot aayo bhane kasari bhetne?', 'But the number must be random. Sere, if it gives another slot tomorrow, how do you find it?', 1],
  ['sere', 'Random haina. Eutai naam le sadhai eutai number dinxa. Muji jasto harek din pharak hoina.', 'Not random. The same name always gives the same number. It is not like Muji, different every day.', 1],
  ['bahun', 'Ani Anita ko pani slot 5 aayo bhane? Muji metiyo, Anita matra basxe!', 'And if Anita lands on slot 5 too? Muji is wiped out and only Anita stays!', 1],
  ['sarki', 'Metidaina! Tyo collision ho! Duita naam sangai basxan, slot 5 ma tyei duita matra herne! Das lakh hoina!', 'Nobody is wiped out! That is a collision! The two names sit together, and in slot 5 you check only those two! Not a million!', 2],
  ['muji', 'Tyaso bhaye sabai naam eutai slot ma rakhne ni.', 'Then just keep every name in one slot.', 1],
  ['sarki', 'Tyo ta pheri tero list bhayo! Slot bharidai gaye table thulo banauxa, ani naam pheri bandxa.', 'That is your list all over again! When the slots fill up, the table grows and the names are spread out again.', 1],
  ['muji', 'Ma ta test lidai thiye. List wala idea Bahun ko ho.', 'I was only testing you. The list idea was Bahun\'s.', 1],
  ['bahun', 'Malai kina jodxas? Tero dimag ma eutai slot xa, tyo pani khali!', 'Why bring me into it? Your brain has a single slot, and even that is empty!', 1],
  ['sere', 'Interview tip: hash table lookup average ma O(1), sabai eutai slot ma pare O(n). Muji ta sadhai O(n).', 'Interview tip: a hash table lookup is O(1) on average, and O(n) if everything lands in one slot. Muji is always O(n).', 1],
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
   The hash here is a real one, small enough to do by hand: add up the letters (a = 1 ... z = 26)
   and keep what is left after dividing by the number of slots. */
const SCENES = {
  ask: [T0, at(4)],                            // one name to find among thousands
  scan: [at(4), at(6)],                        // Muji's way: down the list one by one, and what a million costs
  hashing: [at(6), at(8)],                     // name, number, slot: straight to slot 5
  same: [at(8), at(10)],                       // random? No: the same name, the same slot, every day
  clash: [at(10), at(12)],                     // Anita lands on slot 5 too: a collision, and both stay
  one: [at(12), at(14)],                       // everything in one slot is the list again; a bigger table spreads it out
  blame: [at(14), at(16)],                     // Muji's "only testing", and the table in his head
  tip: [at(16), DURATION],                     // the interview tip
};
const letters = name => [...name.toLowerCase()].map(c => c.charCodeAt(0) - 96);
const total = name => letters(name).reduce((a, b) => a + b, 0);
const slotOf = (name, slots) => total(name) % slots;
const PEOPLE = ['Ram', 'Sita', 'Sarki', 'Hari', 'Muji', 'Bahun', 'Sere'];      // each in a slot of its own out of 8
const ALL = [...PEOPLE, 'Anita'];                                              // Anita shares Muji's
const LABELS = {
  find: { a: T0 + 0.4, b: at(3), text: 'Muji ko phone number?', english: 'Muji\'s phone number?' },
  many: { a: T0 + 1.6, b: at(3), text: 'hajar naam', english: 'Thousands of names' },
  oneGo: { a: at(3) + 0.5, b: at(4), text: '1 choti ma?', english: 'In one go?' },
  oneByOne: { a: at(4) + 0.4, b: at(5), text: 'ek ek garera herne', english: 'Check them one by one' },
  million: { a: at(5) + 1.4, b: at(6), text: '10,00,000 naam', english: 'A million names' },
  looked: { a: at(5) + 1.8, b: at(6), text: 'hereko', english: 'Names checked so far' },
  fn: { a: at(6) + 1.4, b: at(7), text: 'hash function', english: 'Hash function' },
  toSlot: { a: at(6) + 3.4, b: at(7), text: 'naam → number → slot', english: 'Name, number, slot' },
  sum: { a: at(7) + 0.3, b: at(8), text: 'M13 + U21 + J10 + I9 = 53', english: 'The letters of Muji add up to 53' },
  mod: { a: at(7) + 1.8, b: at(8), text: '53 ÷ 8, baki 5', english: '53 divided by 8 leaves 5' },
  direct: { a: at(7) + 3.6, b: at(8), text: 'sidhai slot 5', english: 'Straight to slot 5' },
  random: { a: at(8) + 0.4, b: at(9), text: 'random number?', english: 'A random number?' },
  always: { a: at(9) + 0.4, b: at(10), text: 'eutai naam = eutai slot', english: 'The same name, the same slot' },
  anita: { a: at(10) + 0.4, b: at(12), text: 'Anita = 45, baki 5', english: 'Anita adds up to 45, which also leaves 5' },
  wiped: { a: at(10) + 1.8, b: at(11), text: 'Muji metiyo?', english: 'Muji wiped out?' },
  collision: { a: at(11) + 1.0, b: at(12), text: 'collision: duitai basxan', english: 'A collision: both stay' },
  onlyTwo: { a: at(11) + 4.0, b: at(12), text: '2 ota matra herne', english: 'Only two to check' },
  allInOne: { a: at(12) + 0.4, b: at(13), text: 'sabai eutai slot ma?', english: 'Everything in one slot?' },
  listAgain: { a: at(13) + 0.4, b: at(13) + 3.0, text: 'pheri tei list!', english: 'The same list again!' },
  grow: { a: at(13) + 3.4, b: at(14), text: '8 slot → 16 slot', english: 'From 8 slots to 16' },
  testing: { a: at(14) + 0.4, b: at(15), text: '"test lidai thiye"', english: '"I was only testing you"' },
  head: { a: at(14) + 1.8, b: at(16), text: 'Muji ko dimag', english: 'Muji\'s brain' },
  empty: { a: at(15) + 1.8, b: at(16), text: '1 slot, khali', english: 'One slot, empty' },
  tipTitle: { a: at(16) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  avg: { a: at(16) + 1.4, b: DURATION, text: 'average: O(1)', english: 'On average: O(1)' },
  worst: { a: at(16) + 3.6, b: DURATION, text: 'sabai eutai slot: O(n)', english: 'All in one slot: O(n)' },
  mujiOn: { a: at(16) + 6.0, b: DURATION, text: 'Muji: sadhai O(n)', english: 'Muji: always O(n)' },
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

/* A box with a name in it: an entry in a list or in a slot. */
function entry(name, x, y, color, a, w = 104, h = 48, size = 24, fill = 0.14) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 10); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill();
  ctx.fillStyle = rgba(color, fill * a); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(color, 0.9 * a); ctx.stroke();
  write(name, x, y + 1, INK, a, size, 'center', HEAVY);
}
/* Eight slots in a row, numbered from 0. `hot` is the slot that is lit, `alpha(name)` how far each name is in. */
const SX = i => 540 + (i - 3.5) * 116;
function slots(a, y, { hot = -1, alpha = () => 0, dim = 1, names = PEOPLE, heat = 1 } = {}) {
  if (a <= 0) return;
  for (let i = 0; i < 8; i++) {
    const on = i === hot ? heat : 0;
    ctx.beginPath(); ctx.roundRect(SX(i) - 53, y - 34, 106, 68, 12); ctx.fillStyle = rgba(PANEL, 0.85 * a); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.35 * a); ctx.stroke();
    if (on > 0) { ctx.beginPath(); ctx.roundRect(SX(i) - 53, y - 34, 106, 68, 12); glowStroke(rgba(ACC, a * on), 5, 18); }
    write(String(i), SX(i), y - 56, on > 0.5 ? ACC : INK, a * (on > 0.5 ? 1 : 0.6), 24);
  }
  names.forEach(n => { const s = slotOf(n, 8); entry(n, SX(s), y, s === hot ? ACC : LIT, a * alpha(n) * (s === hot ? 1 : dim), 94, 46, 23); });
}
function magnifier(x, y, r, color, a) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.moveTo(x + r * 0.7, y + r * 0.7); ctx.lineTo(x + r * 1.6, y + r * 1.6); glowStroke(rgba(color, a), 6, 12);
}

const PHONEBOOK = ['Ram', 'Sita', 'Hari', 'Sere', 'Bahun', 'Muji'];
function drawAsk(t) {
  chip(LABELS.find.text, 540, 400, ACC, shown(t, LABELS.find), 34);
  const a = shown(t, LABELS.many);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {       // a wall of names, most of them blank cards
    const k = r * 6 + c, x = 540 + (c - 2.5) * 140, y = 500 + r * 66;
    entry(k % 5 === 1 ? ALL[k % 8] : '. . .', x, y, LIT, a * prog(t, LABELS.many.a + k * 0.03, LABELS.many.a + 0.3 + k * 0.03) * 0.8, 124, 48, 22, 0.06);
  }
  write(LABELS.many.text, 540, CAP_Y, INK, a, 38);
  const g = shown(t, LABELS.oneGo);
  write(LABELS.oneGo.text, 540, 560, INK, g, 76, 'center', HEAVY);
  magnifier(530, 700, 34, ACC, g);
}

function drawScan(t) {
  const a = shown(t, { a: at(4) + 0.1, b: at(5) + 1.2 }), t0 = LABELS.oneByOne.a + 0.4, step = 0.75;
  const k = Math.min(PHONEBOOK.length - 1, Math.max(-1, Math.floor((t - t0) / step)));
  PHONEBOOK.forEach((n, i) => {                // the list, and the search walking down it
    const y = 402 + i * 68, hit = i === 5 && k >= 5;
    entry(n, 540, y, hit ? ACC : i === k ? NEG : LIT, a * (i < k ? 0.45 : 1), 260, 54, 28);
    if (i < k) cross(720, y, 13, NEG, a * 0.8, 4);
    if (hit) tick(720, y, 16, ACC, a, 6);
  });
  if (k >= 0) magnifier(340, 398 + k * 68, 17, k === 5 ? ACC : NEG, a);
  write(LABELS.oneByOne.text, 540, CAP_Y, INK, shown(t, LABELS.oneByOne), 38);
  const m = shown(t, LABELS.million);
  if (m > 0) {                                 // the same walk over a million names: the bar has barely started
    chip(LABELS.million.text, 540, 420, NEG, m, 38);
    const n = Math.floor(prog(t, LABELS.looked.a, at(6)) * 4200);
    write(`${LABELS.looked.text}: ${n.toLocaleString('en-US')}`, 540, 560, INK, m, 46, 'center', HEAVY);
    ctx.beginPath(); ctx.roundRect(160, 640, 760, 40, 12); ctx.fillStyle = rgba(PANEL, 0.9 * m); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.5 * m); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(164, 644, 6 + 752 * n / 1e6, 32, 4); ctx.fillStyle = rgba(NEG, m); ctx.fill();
  }
}

function drawHashing(t) {
  // name, function, number
  const f = shown(t, { a: at(6) + 0.6, b: at(7) }), k = E(t, LABELS.fn.a + 0.3, LABELS.fn.a + 1.3);
  entry('Muji', 190, 470, ACC, f, 170, 72, 36);
  arrow(290, 470, 385, 470, INK, f, k, 4);
  node(LABELS.fn.text, 540, 470, POS, shown(t, LABELS.fn), 32, 280);
  const n = shown(t, { a: LABELS.fn.a + 1.4, b: at(7) });
  arrow(694, 470, 790, 470, INK, n, 1, 4);
  write('53', 870, 472, ACC, n, 72, 'center', HEAVY);
  write(LABELS.toSlot.text, 540, CAP_Y, ACC, shown(t, LABELS.toSlot), 38);
  // the sum, then straight to the slot
  write(LABELS.sum.text, 540, 400, INK, shown(t, LABELS.sum), 40, 'center', HEAVY);
  chip(LABELS.mod.text, 540, 484, ACC, shown(t, LABELS.mod), 34);
  const s = shown(t, { a: at(6) + 3.4, b: at(8) }), d = E(t, LABELS.direct.a, LABELS.direct.a + 0.5);
  slots(s, 690, { hot: 5, heat: d, alpha: () => prog(t, at(6) + 3.8, at(6) + 4.6), dim: 1 - 0.6 * d });
  arrow(540, 524, SX(5), 602, ACC, shown(t, LABELS.direct), d, 5);
  write(LABELS.direct.text, 540, CAP_Y, ACC, shown(t, LABELS.direct), 40);
}

function drawSame(t) {
  const r = shown(t, LABELS.random);
  if (r > 0) {                                 // Muji's worry: a different slot every time
    const s = Math.floor(hash(Math.floor(t / 0.35)) * 8);
    entry('Muji', 540, 440, NEG, r, 170, 72, 36);
    slots(r, 660, { hot: s });
    write('?', SX(s), 662, NEG, r, 44, 'center', HEAVY);
    arrow(540, 486, SX(s), 572, NEG, r, 1, 4);
    write(LABELS.random.text, 540, CAP_Y, NEG, r, 40);
  }
  const a = shown(t, LABELS.always);
  ['aaja', 'bholi', 'parsi'].forEach((day, i) => {      // three days, three times the same answer
    const y = 420 + i * 120, o = a * pop(t, LABELS.always.a + 0.3 + i * 0.9), k = E(t, LABELS.always.a + 0.5 + i * 0.9, LABELS.always.a + 1.0 + i * 0.9);
    write(day, 190, y, INK, o, 32);
    entry('Muji', 400, y, ACC, o, 150, 64, 32);
    arrow(490, y, 660, y, INK, o, k, 4);
    chip('slot 5', 800, y, ACC, o * k, 34);
  });
  write(LABELS.always.text, 540, CAP_Y, ACC, a, 38);
}

function drawClash(t) {
  const y = 590, w = shown(t, LABELS.wiped), c = E(t, LABELS.collision.a, LABELS.collision.a + 0.6);
  const drop = E(t, LABELS.anita.a + 1.0, LABELS.anita.a + 1.6);
  chip(LABELS.anita.text, 540, 410, POS, shown(t, LABELS.anita), 32);
  slots(1, y, { hot: 5, alpha: n => (n === 'Muji' ? 0 : 1), dim: 0.5 });
  // Anita drops into Muji's slot and knocks him out, or so Bahun thinks; then both sit in it, one under the other
  const out = drop * (1 - c);
  entry('Muji', SX(5), y + 84 * out, out > 0.5 ? NEG : ACC, 1 - 0.45 * out, 94, 46, 23);
  cross(SX(5), y + 84, 30, NEG, w * out, 6);
  entry('Anita', SX(5), lerp(lerp(470, y, drop), y + 84, c), POS, shown(t, LABELS.anita) * prog(t, LABELS.anita.a + 0.8, LABELS.anita.a + 1.1), 94, 46, 23);
  if (c > 0) { ctx.beginPath(); ctx.moveTo(SX(5), y + 34); ctx.lineTo(SX(5), y + 60); ctx.lineWidth = 4; ctx.strokeStyle = rgba(ACC, c); ctx.stroke(); }
  const two = shown(t, LABELS.onlyTwo);
  tick(SX(5) + 78, y + 84, 13, ACC, two, 5);
  write(LABELS.wiped.text, 540, CAP_Y, NEG, w, 40);
  write(LABELS.collision.text, 540, 770, ACC, shown(t, LABELS.collision), 34);
  write(LABELS.onlyTwo.text, 540, CAP_Y + 4, POS, two, 38);
}

function drawOne(t) {
  const grow = E(t, LABELS.grow.a, LABELS.grow.a + 1.2), b = 1 - prog(t, LABELS.grow.a - 0.3, LABELS.grow.a);
  // every name chained in one slot: a list again
  if (b > 0) {
    write('slot 0', 190, 420, ACC, b, 28);
    ctx.beginPath(); ctx.roundRect(110, 446, 860, 250, 18); ctx.fillStyle = rgba(PANEL, 0.8 * b); ctx.fill(); glowStroke(rgba(NEG, 0.8 * b), 4, 14);
    const walk = Math.floor((t - LABELS.listAgain.a) / 0.32);
    ALL.forEach((n, i) => {
      const x = 225 + (i % 4) * 210, y = 512 + Math.floor(i / 4) * 116, o = b * pop(t, LABELS.allInOne.a + 0.3 + i * 0.25);
      entry(n, x, y, i === walk ? ACC : NEG, o, 140, 60, 30, i === walk ? 0.5 : 0.14);
      if (i < 7 && i !== 3) arrow(x + 74, y, x + 132, y, INK, o * 0.8, 1, 3);
    });
  }
  write(LABELS.allInOne.text, 540, CAP_Y, INK, shown(t, LABELS.allInOne), 38);
  write(LABELS.listAgain.text, 540, CAP_Y, NEG, shown(t, LABELS.listAgain), 40);
  // twice the slots: every name lands on its own
  const g = shown(t, LABELS.grow);
  if (g > 0) {
    for (let i = 0; i < 16; i++) {
      const x = SX(i % 8), y = 500 + Math.floor(i / 8) * 150, o = g * (i < 8 ? 1 : grow);
      ctx.beginPath(); ctx.roundRect(x - 53, y - 34, 106, 68, 12); ctx.fillStyle = rgba(PANEL, 0.85 * o); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(i < 8 ? INK : POS, (i < 8 ? 0.35 : 0.7) * o); ctx.stroke();
      write(String(i), x, y - 54, INK, o * 0.6, 24);
    }
    ALL.forEach(n => {
      const from = slotOf(n, 8), to = slotOf(n, 16), k = E(t, LABELS.grow.a + 1.0, LABELS.grow.a + 2.0);
      const y0 = n === 'Anita' ? 560 : 500;
      entry(n, SX(from), lerp(y0, 500 + Math.floor(to / 8) * 150, k), to !== from ? POS : LIT, g, 94, 46, 23);
    });
    write(LABELS.grow.text, 540, CAP_Y, POS, g, 40);
  }
}

function drawBlame(t) {
  chip(LABELS.testing.text, 540, 410, ACC, shown(t, LABELS.testing), 34);
  const h = shown(t, LABELS.head), e = shown(t, LABELS.empty);
  if (h <= 0) return;
  // the table in Muji's head: seven slots that are not there, and one that is empty
  write(LABELS.head.text, 540, 510, NEG, h, 40, 'center', HEAVY);
  for (let i = 0; i < 8; i++) {
    const only = i === 0, gone = only ? 0 : E(t, at(15) + 0.4 + i * 0.12, at(15) + 0.8 + i * 0.12);
    const x = lerp(SX(i), 540, only ? E(t, at(15) + 1.2, at(15) + 1.8) : 0);
    ctx.beginPath(); ctx.roundRect(x - 53, 590, 106, 68, 12); ctx.fillStyle = rgba(PANEL, 0.85 * h * (1 - gone)); ctx.fill();
    ctx.setLineDash([9, 8]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(only ? NEG : INK, (only ? 0.95 : 0.4) * h * (1 - gone)); ctx.stroke(); ctx.setLineDash([]);
  }
  write(LABELS.empty.text, 540, 730, NEG, e, 40, 'center', HEAVY);
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  // left: names spread out, one look; right: all in one slot, look after look
  const a = shown(t, LABELS.avg), w = shown(t, LABELS.worst);
  for (let i = 0; i < 4; i++) entry(ALL[i + 1], 200 + (i % 2) * 130, 490 + Math.floor(i / 2) * 74, i === 3 ? ACC : POS, a, 112, 54, 25, i === 3 ? 0.5 : 0.12);
  write(LABELS.avg.text, 265, 650, POS, a, 36, 'center', HEAVY);
  const n = Math.floor((t - LABELS.worst.a) / 0.3) % 7;
  for (let i = 0; i < 6; i++) entry(ALL[i], 640 + (i % 3) * 130, 490 + Math.floor(i / 3) * 74, NEG, w, 112, 54, 25, i <= n ? 0.5 : 0.12);
  write(LABELS.worst.text, 770, 650, NEG, w, 36, 'center', HEAVY);
  const z = shown(t, LABELS.mujiOn);
  if (z > 0) chip(LABELS.mujiOn.text, 540, 760, NEG, z * pop(t, LABELS.mujiOn.a), 38);
}

const DRAW = { ask: drawAsk, scan: drawScan, hashing: drawHashing, same: drawSame, clash: drawClash, one: drawOne, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Hash table</b> k ho?');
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
  meta: { title: 'Hash table k ho?', topic: 'Hash tables', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Hash table k ho?', data: { english: 'What is a hash table?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
