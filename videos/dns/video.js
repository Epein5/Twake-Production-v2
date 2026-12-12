/* DNS k ho?: a two-minute vertical video in the character-duel format, split into two equal halves,
   each the full width. The top half is a diagram explaining DNS: a name has to become an address,
   the browser asks a chain of servers for it (resolver, root, .com, the site's own), the work is
   shared out so no one server holds it all, and the answer is cached until its TTL runs out.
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
   before ends. Muji is sure of himself and wrong twice, Sere plays along to wind him up, Bahun brings
   his own wrong idea, Sarki puts each one right and loses it once, and Sere has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, google.com halda page kasari aauxa? Malai ta thaha xa.', 'Hey Sere, how does the page come up when you type google.com? I know, of course.', 1],
  ['sere', 'Computer le naam haina, IP address chinxa. Muji lai thaha xa re, address kaha bata aauxa bhan ta Muji.', 'Computers know IP addresses, not names. Muji knows, apparently: tell us where the address comes from, Muji.', 1],
  ['muji', 'Sajilo! Browser lai sabai website ko address thaha hunxa, Chrome bhitrai list xa.', 'Easy! The browser knows every website\'s address; there is a list inside Chrome.', 1],
  ['sarki', 'Hoina! Karodau website xan, address ferinxan pani. Browser le DNS lai sodhxa.', 'No! There are crores of websites, and their addresses change too. The browser asks DNS.', 2],
  ['sarki', 'Resolver le root lai sodhxa, root le .com dekhauxa, .com le site ko afnai server.', 'The resolver asks the root, the root points to .com, and .com points to the site\'s own server.', 0],
  ['muji', 'Yo ta lamo bhayo. Sere, euta thulo server ma sabai address rakhe hunna?', 'That is long. Sere, can\'t we just keep every address on one big server?', 1],
  ['sere', 'Muji ko kura ma dam xa. Euta computer ma pura internet, k bigrinxa ra?', 'Muji has a point. The whole internet on one computer, what could go wrong?', 1],
  ['sarki', 'Hoina! Tyo euta bigryo vane pura internet banda. Tesaile kaam bandieko xa, kasaile sabai thamdaina.', 'No! If that one breaks, the whole internet stops. That is why the work is shared out, and nobody holds all of it.', 1],
  ['bahun', 'Ani har click ma feri tyo pura bato hidxa. Tesaile internet slow xa.', 'And every click walks that whole way again. That is why the internet is slow.', 1],
  ['sarki', 'K bakwas! Ek choti answer aayepaxi cache ma rakhxa. Browser, OS, resolver sabai le yaad garxa, TTL nasakunjel feri sodhdaina!', 'What rubbish! Once the answer comes, it is kept in a cache. The browser, the OS and the resolver all remember it, and nobody asks again until the TTL runs out!', 2],
  ['sere', 'Muji ko Chrome bhitra ko list yaad xa? Muji ko phone contact jastai, aadha number galat.', 'Remember Muji\'s list inside Chrome? Like Muji\'s phone contacts: half the numbers wrong.', 1],
  ['muji', 'Ma ta test lidai thiye. Browser wala kura Sarki le bhaneko.', 'I was only testing you. The browser thing was what Sarki said.', 1],
  ['bahun', 'Afu le bhanyo, dosh Sarki lai! Muji ko dimag ko DNS nai bigreko xa.', 'He said it himself, and blames Sarki! The DNS in Muji\'s head is broken.', 1],
  ['sere', 'Interview ma URL halda k hunxa sodhxa. DNS bata suru gar: cache, resolver, root, TLD, server. Muji, tero dimag kahile resolve hudaina.', 'In interviews they ask what happens when you type a URL. Start with DNS: cache, resolver, root, TLD, server. Muji, your head never resolves.', 1],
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
   The addresses and timings are examples. */
const SCENES = {
  name: [T0, at(4)],                           // the question: a name in, a number needed
  list: [at(4), at(5)],                        // Muji's idea: a list of every address inside the browser
  chain: [at(5), at(7)],                       // the browser asks DNS: resolver, root, .com, the site's own server
  one: [at(7), at(9) + 3.2],                   // one big server for everything, and what happens when it breaks
  tree: [at(9) + 3.2, at(10)],                 // the work shared out: root, then .com, .org, .np, then each site
  cache: [at(10), at(12)],                     // every click the whole way? No: the answer is cached until its TTL runs out
  blame: [at(12), at(15)],                     // Muji's list, his "only testing", and whose idea it was
  tip: [at(15), DURATION],                     // the interview tip, and Muji's head
};
const IP = '142.250.194.78';
const SITES = [['google.com', IP], ['facebook.com', '157.240.1.35'], ['youtube.com', '142.250.67.46'], ['daraz.com.np', '?'], ['…', '…']];
const CHAIN = [['browser', ACC], ['resolver', POS], ['root', LIT], ['.com', LIT], ['google.com', POS]];
const ASKS = ['google.com?', 'google.com?', '.com lai sodh', 'google ko server lai sodh', IP];
const TLDS = ['.com', '.org', '.np'], LEAVES = [['google.com', 'daraz.com'], ['wikipedia.org'], ['gov.np', 'edu.np']];
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'google.com → ?', english: 'google.com → ?' },
  typed: { a: at(3) + 0.4, b: at(4), text: 'google.com', english: 'google.com, the name you type' },
  number: { a: at(3) + 2.0, b: at(4), text: IP, english: 'Its IP address (an example)' },
  knows: { a: at(3) + 1.0, b: at(4), text: 'computer le number chinxa, naam haina', english: 'Computers know numbers, not names' },
  from: { a: at(3) + 4.6, b: at(4), text: 'yo number kaha bata?', english: 'Where does this number come from?' },
  chrome: { a: at(4) + 0.3, b: at(5) + 0.3, text: 'Chrome', english: 'Chrome' },
  inside: { a: at(4) + 1.0, b: at(5), text: 'browser bhitrai sabai address?', english: 'Every address inside the browser?' },
  crores: { a: at(5) + 0.6, b: at(5) + 3.6, text: 'karodau website, IP ferinxan', english: 'Crores of websites, and addresses change' },
  asks: { a: at(5) + 3.6, b: at(7), text: 'browser le DNS lai sodhxa', english: 'The browser asks DNS' },
  hops: { a: at(6) + 0.2, b: at(7), text: CHAIN.map(c => c[0]).join(' → '), english: 'browser → resolver → root → .com → the site\'s own server' },
  answer: { a: at(6) + 4.2, b: at(7), text: IP, english: 'The answer comes back to the browser' },
  big: { a: at(7) + 0.4, b: at(9) + 3.2, text: 'SABAI ADDRESS', english: 'One server with every address' },
  oneQ: { a: at(7) + 0.8, b: at(8), text: 'euta server ma sabai?', english: 'Everything on one server?' },
  wrong: { a: at(8) + 0.4, b: at(9), text: 'k bigrinxa ra?', english: 'What could go wrong?' },
  down: { a: at(9) + 0.8, b: at(9) + 3.2, text: 'euta bigryo = pura internet banda', english: 'One breaks = the whole internet stops' },
  rootL: { a: at(9) + 3.4, b: at(10), text: 'root', english: 'Root servers' },
  shared: { a: at(9) + 4.4, b: at(10), text: 'kaam bandieko xa, kasaile sabai thamdaina', english: 'The work is shared; nobody holds it all' },
  every: { a: at(10) + 0.4, b: at(11) + 0.3, text: 'har click ma pura bato?', english: 'The whole way on every click?' },
  cached: { a: at(11) + 1.2, b: at(12), text: 'cache: google.com → ' + IP, english: 'Cached: google.com → its address' },
  ttl: { a: at(11) + 5.4, b: at(12), text: 'TTL', english: 'TTL: how long the answer is kept' },
  first: { a: at(11) + 3.0, b: at(12), text: 'pahilo choti: 120 ms', english: 'First time: 120 ms' },
  again: { a: at(11) + 3.8, b: at(12), text: 'feri: 0 ms', english: 'Again: 0 ms' },
  noAsk: { a: at(11) + 0.6, b: at(12), text: 'TTL nasakunjel feri sodhdaina', english: 'No asking again until the TTL runs out' },
  contacts: { a: at(12) + 0.4, b: at(15), text: 'Muji ko list', english: 'Muji\'s list' },
  halfWrong: { a: at(12) + 3.6, b: at(15), text: 'aadha galat', english: 'Half of it wrong' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(13) + 2.2, b: at(15), text: 'browser idea: Sarki ko?', english: 'The browser idea: Sarki\'s?' },
  muji: { a: at(14) + 0.6, b: at(15), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  url: { a: at(15) + 0.6, b: DURATION, text: 'URL halda k hunxa?', english: 'What happens when you type a URL?' },
  steps: { a: at(15) + 3.0, b: DURATION, text: 'cache → resolver → root → TLD → server', english: 'cache → resolver → root → TLD → server' },
  head: { a: at(15) + 7.0, b: DURATION, text: 'Muji ko dimag: NXDOMAIN', english: 'Muji\'s head: no such domain' },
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

function drawName(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 64, 'center', HEAVY);
  const a = shown(t, { a: at(3) + 0.3, b: at(4) });
  if (a <= 0) return;
  chip(LABELS.typed.text, 300, 470, ACC, pop(t, LABELS.typed.a), 40);
  arrow(470, 470, 600, 470, INK, 0.7 * a, E(t, LABELS.typed.a + 0.4, LABELS.typed.a + 1.0));
  const n = pop(t, LABELS.number.a);
  write(n > 0 ? IP : '?', 800, 470, n > 0 ? POS : INK, n > 0 ? Math.min(1, n) : 0.8 * a, n > 0 ? 40 : 64, 'center', HEAVY);
  // a computer that understands only the number
  ctx.save(); ctx.globalAlpha *= shown(t, LABELS.knows);
  ctx.beginPath(); ctx.roundRect(420, 560, 240, 150, 14); ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); glowStroke(rgba(LIT, 0.8), 3, 10);
  ctx.beginPath(); ctx.roundRect(500, 710, 80, 20, 6); ctx.fillStyle = rgba(LIT, 0.6); ctx.fill();
  write('0101', 540, 635, POS, 0.9, 40, 'center', HEAVY);
  ctx.restore();
  write(LABELS.knows.text, 540, CAP_Y, ACC, shown(t, LABELS.knows) * (1 - prog(t, LABELS.from.a - 0.3, LABELS.from.a)), 36);
  write(LABELS.from.text, 540, CAP_Y, INK, shown(t, LABELS.from), 40);
}

function drawList(t) {
  const a = shown(t, LABELS.chrome);
  if (a > 0) {                                 // a browser window with a long list of addresses inside it
    ctx.save(); ctx.globalAlpha *= a;
    ctx.beginPath(); ctx.roundRect(170, 380, 740, 380, 18); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(LIT, 0.8), 3, 10);
    ctx.beginPath(); ctx.moveTo(170, 430); ctx.lineTo(910, 430); ctx.lineWidth = 2; ctx.strokeStyle = rgba(LIT, 0.5); ctx.stroke();
    [NEG, ACC, POS].forEach((c, i) => { ctx.beginPath(); ctx.arc(205 + i * 30, 405, 9, 0, TAU); ctx.fillStyle = rgba(c, 0.9); ctx.fill(); });
    write(LABELS.chrome.text, 540, 405, INK, 0.9, 26, 'center', HEAVY);
    SITES.forEach(([s, ip], i) => {
      const k = pop(t, LABELS.inside.a + i * 0.35);
      write(s, 220, 480 + i * 56, INK, Math.min(1, k), 30, 'left');
      write('→ ' + ip, 880, 480 + i * 56, POS, Math.min(1, k), 30, 'right');
    });
    ctx.restore();
  }
  write(LABELS.inside.text, 540, CAP_Y, INK, shown(t, LABELS.inside), 40);
}

const CX = [130, 335, 540, 745, 950], CY = 600;
function drawChain(t) {
  const c = shown(t, LABELS.crores);
  if (c > 0) {                                 // the list was wrong: too many sites, and their addresses move
    ctx.save(); ctx.globalAlpha *= c;
    chip('karodau website', 540, 470, NEG, 1, 36);
    write('daraz.com.np  →  1.2.3.4  →  5.6.7.8 ?', 540, 590, INK, 0.85, 32);
    ctx.restore();
  }
  write(LABELS.crores.text, 540, CAP_Y, NEG, c, 36);
  const h = shown(t, { a: LABELS.asks.a, b: at(7) });
  if (h <= 0) return;
  // the chain: each one asks the next, and the answer comes back to the browser
  CHAIN.forEach(([name, color], i) => node(name, CX[i], CY, color, h * pop(t, LABELS.asks.a + i * 0.3), 24, i ? 150 : 140));
  const s = at(6) + 0.2, step = 1.0;
  for (let i = 0; i < 4; i++) {
    const k = prog(t, s + i * step, s + i * step + 0.8);
    arrow(CX[i] + 70, CY - 12, CX[i + 1] - 70, CY - 12, INK, 0.6 * h * Math.min(1, k * 3), 1, 3);
    packet(CX[i] + 70, CY - 12, CX[i + 1] - 70, CY - 12, k, null, ACC, h);
  }
  ['google.com?', '.com lai sodh', 'google ko server', IP].forEach((txt, i) => write(txt, (CX[i] + CX[i + 1]) / 2, CY - (i % 2 ? 100 : 62), i === 3 ? POS : INK, 0.9 * h * prog(t, s + i * step, s + i * step + 0.3), 23));
  const back = prog(t, LABELS.answer.a, LABELS.answer.a + 1.2);   // the address comes back along the bottom
  if (back > 0) {
    ctx.beginPath(); ctx.moveTo(CX[4], CY + 50); ctx.lineTo(CX[4], CY + 110); ctx.lineTo(lerp(CX[4], CX[0], eio(back)), CY + 110);
    ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(POS, 0.8 * h); ctx.stroke(); ctx.setLineDash([]);
    if (back >= 1) { arrow(CX[0] + 20, CY + 110, CX[0], CY + 50, POS, 0.8 * h, 1, 3); }
    write(IP, lerp(CX[4], CX[0], eio(back)) + 10, CY + 145, POS, h, 26, back < 0.5 ? 'right' : 'left');
  }
  write(LABELS.asks.text, 540, CAP_Y, ACC, shown(t, LABELS.asks), 38);
}

function drawOne(t) {
  const a = shown(t, LABELS.big);
  const broke = prog(t, at(9) + 0.3, at(9) + 0.9);
  // one huge server in the middle, every browser in the world wired to it
  for (let i = 0; i < 10; i++) {
    const ang = Math.PI * (0.08 + 0.84 * i / 9), x = 540 + 420 * Math.cos(ang), y = 760 - 330 * Math.sin(ang) * 0.95;
    const k = pop(t, LABELS.big.a + 0.3 + i * 0.08);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(540, 600); ctx.lineWidth = 2; ctx.strokeStyle = rgba(broke > 0 ? NEG : INK, (broke > 0 ? 0.6 : 0.3) * a * Math.min(1, k)); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(x - 26, y - 18, 52, 36, 6); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(broke > 0 ? NEG : LIT, 0.8 * a * Math.min(1, k)); ctx.stroke();
    if (broke > 0) cross(x, y, 8, NEG, a * broke, 3);
  }
  const shake = broke > 0 && broke < 1 ? 6 * Math.sin(t * 60) : 0;
  ctx.save(); ctx.translate(shake, 0); ctx.globalAlpha *= a * pop(t, LABELS.big.a);
  ctx.beginPath(); ctx.roundRect(430, 520, 220, 160, 16); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill(); glowStroke(rgba(broke > 0 ? NEG : ACC, 1), 4, 16);
  for (let r = 0; r < 3; r++) { ctx.beginPath(); ctx.roundRect(450, 600 + r * 22, 180, 12, 4); ctx.fillStyle = rgba(INK, 0.35); ctx.fill(); }
  write(LABELS.big.text, 540, 560, broke > 0 ? NEG : ACC, 1, 24, 'center', HEAVY);
  ctx.restore();
  if (broke > 0) cross(540, 600, 90 * eob(broke), NEG, Math.min(1, broke), 12);
  write(LABELS.oneQ.text, 540, CAP_Y, INK, shown(t, LABELS.oneQ), 40);
  write(LABELS.wrong.text, 540, CAP_Y, ACC, shown(t, LABELS.wrong), 40);
  write(LABELS.down.text, 540, CAP_Y, NEG, shown(t, LABELS.down), 36);
}

function drawTree(t) {
  const a = shown(t, LABELS.rootL);
  node(LABELS.rootL.text, 540, 400, LIT, a * pop(t, LABELS.rootL.a), 28, 160);
  TLDS.forEach((tld, i) => {
    const x = 220 + i * 320, k = pop(t, LABELS.rootL.a + 0.5 + i * 0.2);
    arrow(540, 430, x, 500, INK, 0.5 * a * Math.min(1, k), 1, 3);
    node(tld, x, 530, POS, a * k, 26, 120);
    LEAVES[i].forEach((leaf, j) => {
      const n = LEAVES[i].length, lx = x + (j - (n - 1) / 2) * 160, kk = pop(t, LABELS.rootL.a + 1.2 + i * 0.25 + j * 0.15);
      arrow(x, 560, lx, 640, INK, 0.4 * a * Math.min(1, kk), 1, 2);
      node(leaf, lx, 670, ACC, a * kk, 20, 130);
    });
  });
  write(LABELS.shared.text, 540, CAP_Y, ACC, shown(t, LABELS.shared), 32);
}

function drawCache(t) {
  const q = shown(t, LABELS.every);
  if (q > 0) {                                 // Bahun's idea: the whole chain, again and again
    ctx.save(); ctx.globalAlpha *= q;
    CHAIN.forEach(([name, color], i) => node(name, CX[i], 520, color, 1, 22, 140));
    const loop = ((t - LABELS.every.a) * 1.4) % 4;
    for (let i = 0; i < 4; i++) packet(CX[i] + 70, 488, CX[i + 1] - 70, 488, clamp(loop - i, 0, 1), null, NEG);
    write('click 1, click 2, click 3 …', 540, 640, NEG, 0.8, 28);
    ctx.restore();
    cross(540, 560, 120 * pop(t, at(11) + 0.1), NEG, q * Math.min(1, pop(t, at(11) + 0.1)), 12);
  }
  write(LABELS.every.text, 540, CAP_Y, INK, q, 40);
  const c = shown(t, { a: LABELS.cached.a, b: at(12) });
  if (c <= 0) return;
  // three caches, each remembering the answer
  ['browser cache', 'OS cache', 'resolver cache'].forEach((name, i) => {
    const x = 200 + i * 340, k = pop(t, LABELS.cached.a + i * 0.3);
    ctx.save(); ctx.globalAlpha *= c * Math.min(1, k);
    ctx.beginPath(); ctx.roundRect(x - 150, 390, 300, 130, 16); ctx.fillStyle = rgba(PANEL, 0.9); ctx.fill(); glowStroke(rgba(POS, 0.9), 3, 10);
    write(name, x, 420, POS, 1, 24, 'center', HEAVY);
    write('google.com →', x, 460, INK, 0.9, 22);
    write(IP, x, 490, POS, 0.9, 22);
    ctx.restore();
  });
  // the first request walks the whole way; the next one is answered at once
  write(LABELS.first.text, 300, 580, INK, shown(t, LABELS.first), 30);
  write(LABELS.again.text, 780, 580, POS, shown(t, LABELS.again), 34, 'center', HEAVY);
  const tt = shown(t, LABELS.ttl);
  if (tt > 0) {                                // the TTL running down: when it is gone, the answer is asked for again
    const left = clamp(1 - (t - LABELS.ttl.a) / 4, 0.15, 1);
    write(LABELS.ttl.text, 170, 680, ACC, tt, 30, 'left', HEAVY);
    ctx.beginPath(); ctx.roundRect(260, 664, 650, 32, 10); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.6 * tt); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(264, 668, 642 * left, 24, 8); ctx.fillStyle = rgba(ACC, 0.8 * tt); ctx.fill();
    write(`${Math.round(300 * left)} s`, 900, 720, ACC, tt, 24, 'right');
  }
  write(LABELS.noAsk.text, 540, CAP_Y, ACC, shown(t, LABELS.noAsk), 36);
}

function drawBlame(t) {
  const a = shown(t, LABELS.contacts);
  if (a > 0) {                                 // Muji's address list, like his phone contacts: half the numbers wrong
    ctx.save(); ctx.globalAlpha *= a;
    ctx.beginPath(); ctx.roundRect(110, 380, 400, 380, 22); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(LIT, 0.7), 3, 10);
    write(LABELS.contacts.text, 310, 412, INK, 1, 28, 'center', HEAVY);
    SITES.slice(0, 4).forEach(([s], i) => {
      const y = 470 + i * 66, bad = i % 2 === 1;
      write(s, 140, y, INK, 0.9, 24, 'left');
      write(bad ? '9.9.9.9' : 'ok', 490, y, bad ? NEG : POS, 0.9, 22, 'right');
      const k = Math.min(1, pop(t, LABELS.halfWrong.a + i * 0.2));
      if (bad && k > 0) { ctx.beginPath(); ctx.moveTo(134, y); ctx.lineTo(lerp(134, 494, k), y); glowStroke(rgba(NEG, 0.9), 3, 8); }
    });
    ctx.restore();
    write(LABELS.halfWrong.text, 310, 730, NEG, shown(t, LABELS.halfWrong), 26);
  }
  chip(LABELS.testing.text, 770, 480, ACC, shown(t, LABELS.testing), 28);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Sarki, and comes back to Muji
    write(LABELS.whose.text, 770, 600, INK, wh, 28);
    const back = E(t, at(14) + 0.2, at(14) + 1.2);
    arrow(770, 640, lerp(700, 840, back), 720, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Sarki', 700, 752, INK, wh * (1 - back) * 0.9, 28);
    cross(700, 752, 30, NEG, wh * pop(t, at(14) + 0.1), 5);
    write(LABELS.muji.text, 840, 752, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  write(LABELS.url.text, 540, 470, INK, shown(t, LABELS.url), 38, 'center', HEAVY);
  const parts = ['cache', 'resolver', 'root', 'TLD', 'server'];
  parts.forEach((p, i) => {                    // the steps light up one after another
    const x = 140 + i * 200, k = pop(t, LABELS.steps.a + i * 0.45);
    node(p, x, 580, i === 4 ? POS : ACC, Math.min(1, k), 22, 150);
    if (i < 4) arrow(x + 78, 580, x + 122, 580, INK, 0.7 * Math.min(1, pop(t, LABELS.steps.a + i * 0.45 + 0.3)), 1, 3);
  });
  const h = shown(t, LABELS.head);
  if (h > 0) {
    ctx.beginPath(); ctx.roundRect(290, 670, 500, 90, 18); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * h); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.head.text, 540, 715, NEG, h, 30, 'center', HEAVY);
  }
}

const DRAW = { name: drawName, list: drawList, chain: drawChain, one: drawOne, tree: drawTree, cache: drawCache, blame: drawBlame, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>DNS</b> k ho?');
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
  meta: { title: 'DNS k ho?', topic: 'How DNS works', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'DNS k ho?', data: { english: 'What is DNS?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
