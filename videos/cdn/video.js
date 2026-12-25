/* CDN k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining CDNs on a map of the world:
   a page whose server is far away is slow however fast light is, so copies are kept near the people
   who read it; a copy stays as it was until its time to live runs out or the cache is purged.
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
   before ends. Muji is sure of himself and wrong twice, Bahun moves the problem to America, Sere shows him
   up and explains the copies, Sarki puts the rest right and loses it once, and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, mero website kina yati dhilo khulxa? Malai ta thaha xa.', 'Hey Sere, why does my website open so slowly? I know, of course.', 1],
  ['sere', 'Tero server America ma xa, Muji. Harek photo uhi bata aauxa.', 'Your server is in America, Muji. Every photo comes from there.', 1],
  ['muji', 'Ani k bho ta! Internet ta light ko speed ma chalxa, server jaha bhaye pani eutai ho.', 'So what! The internet runs at the speed of light, so it makes no difference where the server is.', 1],
  ['sarki', 'Eutai haina! Kathmandu bata America 12 hajar kilometre. Euta request jane aaune 250 millisecond.', 'It does make a difference! From Kathmandu to America is twelve thousand kilometres. One request there and back takes 250 milliseconds.', 2],
  ['sarki', 'Euta page ma saya ota file hunxan. Sabai tyati tadha bata aauda page dhilo hunxa.', 'One page has a hundred files. When they all come from that far, the page is slow.', 0],
  ['bahun', 'Sajilo xa! Server nai Kathmandu ma sarne, sabai lai chito.', 'Easy! Move the server to Kathmandu, and it is fast for everyone.', 1],
  ['sere', 'Wah Bahun! Ani America ko manxe le chai 12 hajar kilometre kurne?', 'Brilliant, Bahun! And the people in America wait for the twelve thousand kilometres instead?', 1],
  ['muji', 'Sere, tyaso bhaye harek desh ma naya website banaune?', 'So do we build a new website in every country, Sere?', 1],
  ['sere', 'Website eutai, copy dherai. Mumbai, London, Tokyo ma copy rakhne, najik ko le dine. Tyei ho CDN.', 'One website, many copies. Keep copies in Mumbai, London and Tokyo, and the nearest one answers. That is a CDN.', 1],
  ['muji', 'Milyo! Aba maile photo fere sabai copy turuntai aafai ferinxa.', 'Got it! Now when I change a photo, every copy changes by itself, straight away.', 1],
  ['sarki', 'Kasari aafai ferinxa! Copy ko TTL hunxa! Time nasakine samma purano photo nai dekhinxa! Hatar bhaye cache purge gar!', 'By itself, how! A copy has a TTL! Until its time runs out, people still see the old photo! In a hurry? Purge the cache!', 2],
  ['muji', 'Ma ta test lidai thiye. America ma server rakhne idea Sere ko ho.', 'I was only testing you. Putting the server in America was Sere\'s idea.', 1],
  ['sere', 'Mero? Tero server bhanda tadha ta tero dimag xa!', 'Mine? Your brain is even further away than your server!', 1],
  ['sarki', 'Interview tip: CDN le latency ghatauxa, main server ko bhar pani. Tara TTL ra purge nabirsi. Muji ko dimag ma ta copy nai pugena.', 'Interview tip: a CDN cuts latency, and the load on the main server too. But do not forget TTL and purging. As for Muji\'s brain, no copy ever reached it.', 1],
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
   Kathmandu to Virginia, where many American servers stand, is about 12,400 km. The times are
   typical round trips, not measurements. */
const SCENES = {
  slow: [T0, at(4)],                           // the page loads strip by strip; its server is in America
  distance: [at(4), at(6)],                    // speed of light or not, there and back is a long way
  files: [at(6), at(7)],                       // and one page is a hundred files
  move: [at(7), at(9)],                        // Bahun's idea: now America is the slow one
  copies: [at(9), at(11)],                     // not a site in every country: one site, many copies
  stale: [at(11), at(13)],                     // the photo changes, the copies do not, until TTL or a purge
  blame: [at(13), at(15)],                     // Muji's "only testing", and how far his brain is
  tip: [at(15), DURATION],                     // the interview tip
};
const LABELS = {
  site: { a: T0 + 0.4, b: at(4), text: 'muji-momo.com', english: 'Muji\'s momo website' },
  loading: { a: T0 + 1.2, b: at(3) + 0.3, text: 'loading...', english: 'Loading...' },
  usa: { a: at(3) + 0.8, b: at(4), text: 'server: America', english: 'The server is in America' },
  light: { a: at(4) + 0.4, b: at(5), text: 'light ko speed = turuntai?', english: 'At the speed of light: instant?' },
  ktm: { a: at(4) + 0.4, b: at(6), text: 'Kathmandu', english: 'Kathmandu' },
  america: { a: at(4) + 0.4, b: at(6), text: 'America', english: 'America' },
  km: { a: at(5) + 1.2, b: at(6), text: '12,000 km', english: '12,000 kilometres' },
  rtt: { a: at(5) + 3.2, b: at(6), text: 'jane aaune: 250 ms', english: 'There and back: 250 ms' },
  hundred: { a: at(6) + 0.4, b: at(7), text: '1 page = 100 file', english: 'One page is 100 files' },
  each: { a: at(6) + 3.0, b: at(7), text: 'sabai America bata', english: 'All of them from America' },
  moved: { a: at(7) + 0.4, b: at(8), text: 'server Kathmandu ma sarne', english: 'Move the server to Kathmandu' },
  nepalFast: { a: at(7) + 2.6, b: at(9), text: 'Nepal: chito', english: 'Nepal: fast' },
  usSlow: { a: at(8) + 1.4, b: at(9), text: 'America: 250 ms', english: 'America: 250 ms' },
  everywhere: { a: at(9) + 0.4, b: at(10), text: 'harek desh ma naya website?', english: 'A new website in every country?' },
  origin: { a: at(10) + 0.4, b: at(11), text: 'website 1', english: 'One website' },
  copied: { a: at(10) + 1.2, b: at(10) + 5.0, text: 'copy dherai', english: 'Many copies' },
  mumbai: { a: at(10) + 1.6, b: at(11), text: 'Mumbai', english: 'Mumbai' },
  london: { a: at(10) + 2.0, b: at(11), text: 'London', english: 'London' },
  tokyo: { a: at(10) + 2.4, b: at(11), text: 'Tokyo', english: 'Tokyo' },
  faster: { a: at(10) + 5.4, b: at(11), text: 'CDN: 250 ms → 50 ms', english: 'With a CDN: from 250 ms to 50 ms' },
  main: { a: at(11) + 0.4, b: at(13), text: 'main server', english: 'The main server' },
  edge: { a: at(11) + 0.4, b: at(13), text: 'CDN copy', english: 'The CDN\'s copy' },
  auto: { a: at(11) + 2.6, b: at(12), text: 'aafai ferinxa?', english: 'It changes by itself?' },
  old: { a: at(12) + 0.8, b: at(12) + 5.4, text: 'purano nai!', english: 'Still the old one!' },
  ttl: { a: at(12) + 1.6, b: at(12) + 5.4, text: 'TTL', english: 'Time to live' },
  purge: { a: at(12) + 5.6, b: at(13), text: 'cache purge → naya copy', english: 'Purge the cache: a new copy' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  brain: { a: at(14) + 0.6, b: at(15), text: 'Muji ko dimag', english: 'Muji\'s brain' },
  far: { a: at(14) + 1.6, b: at(15), text: 'server bhanda tadha!', english: 'Further away than the server!' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  s1: { a: at(15) + 1.2, b: DURATION, text: 'latency ghatxa', english: 'Lower latency' },
  s2: { a: at(15) + 2.8, b: DURATION, text: 'main server ko bhar ghatxa', english: 'Less load on the main server' },
  s3: { a: at(15) + 4.4, b: DURATION, text: 'TTL ra purge nabirsi', english: 'Do not forget TTL and purging' },
  noCopy: { a: at(15) + 7.0, b: DURATION, text: 'Muji ko dimag: 404', english: 'Muji\'s brain: 404' },
};
/* The world as dots, 3.6 degrees apart: one row of 100 per line of latitude from 74 N down, from 168 W
   eastward, each row's land bits in hexadecimal. Sampled from Natural Earth's land outlines (public domain). */
const LAND = [
  '00060401ff80000201fc00000', '3c00edf0ff0003002ffffff00', 'c00000e303ffe010100000001', '3ffffd10700077ffffffffff8',
  '38fff830000071ffffffffc80', '003ffe3c000067fffffff8300', '000fffff0003fffffffffc000', '000ffff90001fffffffffc000',
  '0007fffc0001fef7fffff8000', '0007fff00007169bffffe0000', '0007ffc0000605fbffff20000', '0003ffc00007c07fffff80000',
  '0000ff80000ff7ffffff80000', '0001f080001fff7bffff80000', '0000b000001fffbe3fff00000', '00003200001fffbe1e7800000',
  '00000e00001fffdc0c7800000', '00000100001ffff0081c00000', '0000003c001ffff80c2800000', '0000003f000e7ff8001100000',
  '0000007f80003ff0002300000', '0000007fe0003fe0001380000', '0000007ff8003fc0000887000', '0000007ff8001fc0000082000',
  '0000003ff8001fc0000008000', '0000001ff0003fc800003b000', '0000000ff0001f8800007f000', '0000000fe0001f900001ff800',
  '0000001fc0001f000001ffc00', '0000001f80000f000001ffc00', '0000001f00000800000107800', '0000001e00000000000003800',
  '0000001800000000000001010', '0000003800000000000000020', '0000003800000000000000000',
].map(row => [...row].map(c => parseInt(c, 16).toString(2).padStart(4, '0')).join(''));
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

const MAP = { x: 64, y: 420, d: 9.6 };
const place = (lat, lon) => [MAP.x + (lon + 168) / 3.6 * MAP.d, MAP.y + (74 - lat) / 3.6 * MAP.d];
const KTM = place(27.7, 85.3), USA = place(39, -77.5), MUMBAI = place(19, 72.9), LONDON = place(51.5, 0), TOKYO = place(35.7, 139.7);
const SYDNEY = place(-33.9, 151.2), LAGOS = place(6.5, 3.4), RIO = place(-22.9, -43.2);
/* `at` moves every point, for a map that is zoomed in on one part of the world */
function world(a, at = p => p, r = 3) {
  if (a <= 0) return;
  ctx.fillStyle = rgba(LIT, 0.34 * a); ctx.beginPath();
  LAND.forEach((row, j) => { for (let i = 0; i < 100; i++) if (row[i] === '1') { const [x, y] = at([MAP.x + i * MAP.d, MAP.y + j * MAP.d]); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU); } });
  ctx.fill();
}
/* a place on the map: a ring that pulses, and its name beside it */
function spot(t, [x, y], text, color, a, dy = -34, dx = 0, size = 26) {
  if (a <= 0) return;
  const p = (t * 0.8) % 1;
  ctx.beginPath(); ctx.arc(x, y, 10 + 20 * p, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = rgba(color, 0.6 * (1 - p) * a); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 10, 0, TAU); glowFill(rgba(color, a), 16);
  if (text) write(text, x + dx, y + dy, INK, a, size, 'center', HEAVY);
}
/* a route bulging upwards by `lift`, drawn up to the share k; `ride` puts a packet on it, going out and coming back */
const route = (p, q, lift, u) => { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - lift * 2], v = 1 - u; return [v * v * p[0] + 2 * u * v * m[0] + u * u * q[0], v * v * p[1] + 2 * u * v * m[1] + u * u * q[1]]; };
function path(p, q, lift, color, a, k = 1, ride = -1, width = 4) {
  if (a <= 0 || k <= 0) return;
  ctx.beginPath(); for (let i = 0; i <= 40; i++) { const [x, y] = route(p, q, lift, k * i / 40); ctx.lineTo(x, y); }
  glowStroke(rgba(color, 0.8 * a), width, 10);
  if (ride >= 0) { const u = ride % 1, [x, y] = route(p, q, lift, u < 0.5 ? 2 * u : 2 - 2 * u); ctx.beginPath(); ctx.arc(x, y, 11, 0, TAU); glowFill(rgba(INK, a), 18); }
}
/* the site's photo, in one colour for the old one and another for the new one; k is how much of it has loaded */
function photo(x, y, w, h, isNew, a, k = 1) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 12); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill();
  ctx.save(); ctx.clip(); ctx.beginPath(); ctx.rect(x - w / 2, y - h / 2, w, h * k); ctx.clip();
  const c = isNew ? POS : ACC;
  ctx.fillStyle = rgba(c, 0.18); ctx.fillRect(x - w / 2, y - h / 2, w, h);
  ctx.beginPath(); ctx.arc(x + w * 0.24, y - h * 0.2, h * 0.12, 0, TAU); ctx.fillStyle = rgba(c, 0.95); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - w / 2, y + h / 2); ctx.lineTo(x - w * 0.2, y - h * 0.18); ctx.lineTo(x + w * 0.05, y + h * 0.18); ctx.lineTo(x + w * 0.2, y); ctx.lineTo(x + w / 2, y + h * 0.4); ctx.lineTo(x + w / 2, y + h / 2); ctx.closePath(); ctx.fillStyle = rgba(c, 0.6); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 12); ctx.lineWidth = 3; ctx.strokeStyle = rgba(c, 0.9); ctx.stroke();
  ctx.restore();
}

function drawSlow(t) {
  const a = shown(t, LABELS.site), k = prog(t, LABELS.site.a + 0.8, at(4) + 3);
  ctx.beginPath(); ctx.roundRect(170, 370, 740, 400, 20); ctx.fillStyle = rgba(PANEL, 0.92 * a); ctx.fill(); glowStroke(rgba(LIT, 0.8 * a), 3, 12);
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(205 + i * 28, 402, 8, 0, TAU); ctx.fillStyle = rgba([NEG, ACC, POS][i], 0.8 * a); ctx.fill(); }
  write(LABELS.site.text, 560, 403, INK, a, 26);
  ctx.beginPath(); ctx.moveTo(170, 434); ctx.lineTo(910, 434); ctx.lineWidth = 2; ctx.strokeStyle = rgba(LIT, 0.4 * a); ctx.stroke();
  const step = Math.floor(k * 14) / 14;        // the photo comes down one strip at a time
  photo(540, 590, 500, 270, false, a, step);
  const l = shown(t, LABELS.loading);
  for (let i = 0; i < 8; i++) { const an = i / 8 * TAU, on = (Math.floor(t * 9) % 8 === i); ctx.beginPath(); ctx.arc(850 + 22 * Math.cos(an), 720 + 22 * Math.sin(an), 5, 0, TAU); ctx.fillStyle = rgba(INK, (on ? 1 : 0.3) * a); ctx.fill(); }
  write(LABELS.loading.text, 540, CAP_Y, INK, l, 38);
  write(LABELS.usa.text, 540, CAP_Y, NEG, shown(t, LABELS.usa), 40);
}

function drawDistance(t) {
  const a = shown(t, LABELS.ktm);
  world(1);
  const slow = t > at(5), ride = slow ? (t - at(5)) / 2.6 : (t - at(4)) / 0.7;     // Muji's internet, then the real one
  path(KTM, USA, 90, slow ? NEG : ACC, a, E(t, LABELS.ktm.a + 0.3, LABELS.ktm.a + 1.1), t > LABELS.ktm.a + 1.1 ? ride : -1);
  spot(t, KTM, LABELS.ktm.text, POS, a, 38, 20);
  spot(t, USA, LABELS.america.text, NEG, a, 38);
  write(LABELS.light.text, 540, CAP_Y, INK, shown(t, LABELS.light), 38);
  chip(LABELS.km.text, 520, 384, NEG, shown(t, LABELS.km) * pop(t, LABELS.km.a), 40);
  write(LABELS.rtt.text, 540, CAP_Y, NEG, shown(t, LABELS.rtt), 42);
}

function drawFiles(t) {
  const a = shown(t, LABELS.hundred), done = Math.floor(prog(t, at(6) + 1.2, at(7) + 2.5) * 100);
  chip(LABELS.hundred.text, 540, 392, INK, a, 36);
  for (let i = 0; i < 100; i++) {              // a hundred files, arriving a few at a time
    const x = 270 + (i % 20) * 28.5, y = 480 + Math.floor(i / 20) * 50, in_ = i < done, soon = i < done + 6;
    ctx.beginPath(); ctx.roundRect(x - 11, y - 17, 22, 34, 4); ctx.fillStyle = rgba(in_ ? POS : PANEL, (in_ ? 0.75 : 0.9) * a); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = rgba(in_ ? POS : soon ? NEG : INK, (in_ || soon ? 0.9 : 0.35) * a); ctx.stroke();
  }
  write(`${done} / 100`, 540, 746, INK, a, 40, 'center', HEAVY);
  write(LABELS.each.text, 540, CAP_Y, NEG, shown(t, LABELS.each), 38);
}

function drawMove(t) {
  world(1);
  const a = shown(t, LABELS.moved), k = E(t, at(7) + 0.8, at(7) + 2.0), us = E(t, at(8) + 0.4, at(8) + 1.2);
  // the server slides across to Kathmandu; then somebody in America wants the page
  const [sx, sy] = route(USA, KTM, 90, k);
  path(USA, KTM, 90, NEG, us, us, t > at(8) + 1.2 ? (t - at(8) - 1.2) / 2.4 : -1);
  if (us > 0) spot(t, USA, '', NEG, us);
  spot(t, [sx, sy], '', POS, 1);
  node('server', sx + 10, sy + 54, POS, 1, 26);
  chip(LABELS.usSlow.text, USA[0], USA[1] + 58, NEG, shown(t, LABELS.usSlow), 26);
  chip(LABELS.nepalFast.text, 540, 384, POS, shown(t, LABELS.nepalFast), 32);
  write(LABELS.moved.text, 540, CAP_Y, INK, a, 38);
}

const EDGES = [[MUMBAI, 'mumbai', 40, -66], [LONDON, 'london', -36, 0], [TOKYO, 'tokyo', -36, 20]];
function drawCopies(t) {
  // when Kathmandu asks, the map closes in on it and Mumbai
  const near = E(t, LABELS.faster.a - 1.0, LABELS.faster.a + 0.1), z = lerp(1, 4.4, near);
  const zoom = ([x, y]) => [lerp(x, 540 + (x - (KTM[0] + MUMBAI[0]) / 2) * z, near), lerp(y, 590 + (y - (KTM[1] + MUMBAI[1]) / 2) * z, near)];
  ctx.save(); ctx.beginPath(); ctx.rect(40, 350, 1000, 440); ctx.clip();
  world(1, zoom, lerp(3, 7, near));
  const q = shown(t, LABELS.everywhere);
  if (q > 0) [KTM, USA, LONDON, TOKYO, SYDNEY, LAGOS, RIO].forEach((p, i) => chip(`site ${i + 1}`, p[0], p[1], NEG, q * pop(t, LABELS.everywhere.a + 0.3 + i * 0.35), 24));     // Muji's version: a separate site to run in every country
  const o = shown(t, LABELS.origin), far = o * (1 - near);
  EDGES.forEach(([p, key, dy, dx], i) => {     // one copy travels to each edge
    const l = LABELS[key], k = E(t, l.a, l.a + 0.8), stay = key === 'mumbai';
    path(USA, p, 60 + 20 * i, ACC, far, k, -1, 3);
    spot(t, zoom(p), l.text, ACC, (stay ? o : far) * prog(t, l.a + 0.6, l.a + 0.9), lerp(dy, 48, stay ? near : 0), lerp(dx, 0, stay ? near : 0), stay ? lerp(26, 36, near) : 26);
  });
  spot(t, USA, LABELS.origin.text, POS, far, 38);
  if (near > 0) {
    path(zoom(KTM), zoom(MUMBAI), 50, POS, o * near, near, t > LABELS.faster.a + 0.1 ? (t - LABELS.faster.a) / 0.7 : -1, 7);
    spot(t, zoom(KTM), 'Kathmandu', POS, o * near, -44, 0, 36);
  }
  ctx.restore();
  write(LABELS.everywhere.text, 540, CAP_Y, INK, q, 38);
  write(LABELS.copied.text, 540, CAP_Y, ACC, shown(t, LABELS.copied), 40);
  write(LABELS.faster.text, 540, CAP_Y, POS, shown(t, LABELS.faster), 42, 'center', HEAVY);
}

function drawStale(t) {
  const a = shown(t, LABELS.main), swap = t > LABELS.main.a + 1.6, fresh = E(t, LABELS.purge.a + 0.5, LABELS.purge.a + 1.4);
  write(LABELS.main.text, 280, 410, INK, a, 34, 'center', HEAVY);
  write(LABELS.edge.text, 800, 410, INK, a, 34, 'center', HEAVY);
  photo(280, 560, 330, 220, swap, a);
  photo(800, 560, 330, 220, fresh >= 1, a);
  if (fresh > 0 && fresh < 1) photo(lerp(280, 800, fresh), 560, 330, 220, true, a);
  write(swap ? 'naya photo' : 'purano photo', 280, 706, swap ? POS : ACC, a, 28);
  write(fresh >= 1 ? 'naya photo' : 'purano photo', 800, 706, fresh >= 1 ? POS : ACC, a, 28);
  const q = shown(t, LABELS.auto);
  arrow(460, 560, 620, 560, INK, q, 1, 5);
  write('?', 540, 520, INK, q, 54, 'center', HEAVY);
  const l = shown(t, LABELS.ttl);
  if (l > 0) {                                 // the copy's time to live, running down
    const left = 1 - prog(t, LABELS.ttl.a, LABELS.ttl.b + 3);
    ctx.beginPath(); ctx.arc(540, 560, 52, 0, TAU); ctx.lineWidth = 10; ctx.strokeStyle = rgba(INK, 0.2 * l); ctx.stroke();
    ctx.beginPath(); ctx.arc(540, 560, 52, -TAU / 4, -TAU / 4 + TAU * left); glowStroke(rgba(ACC, l), 10, 12);
    write(LABELS.ttl.text, 540, 562, INK, l, 32, 'center', HEAVY);
    write(`${Math.ceil(left * 60)} min`, 540, 640, INK, l, 28);
  }
  write(LABELS.auto.text, 540, CAP_Y, INK, q, 40);
  write(LABELS.old.text, 540, CAP_Y, NEG, shown(t, LABELS.old), 42);
  write(LABELS.purge.text, 540, CAP_Y, POS, shown(t, LABELS.purge), 38);
}

function drawBlame(t) {
  world(1);
  chip(LABELS.testing.text, 540, 388, ACC, shown(t, LABELS.testing), 34);
  path(KTM, USA, 90, NEG, 0.8, 1, -1, 3);
  spot(t, KTM, 'Muji', POS, 1, 38);
  spot(t, USA, 'server', NEG, 1, 38);
  const b = shown(t, LABELS.brain);
  if (b > 0) {                                 // off the map altogether
    const k = E(t, LABELS.brain.a, LABELS.brain.a + 1.2), end = [930, 392];
    path(KTM, end, 20, ACC, b, k);
    if (k >= 1) { spot(t, end, '', ACC, b); chip(LABELS.brain.text, 740, 392, ACC, b * prog(t, LABELS.brain.a + 1.1, LABELS.brain.a + 1.4), 30); }
    write(LABELS.far.text, 540, CAP_Y, ACC, shown(t, LABELS.far), 40);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  // each benefit with a bar that shrinks from what it was to what it is
  [[LABELS.s1, '250 ms', '50 ms', 0.2], [LABELS.s2, '100%', '10%', 0.1]].forEach(([l, from, to, v], i) => {
    const y = 486 + i * 110, a = shown(t, l), k = E(t, l.a + 0.5, l.a + 1.4);
    write(l.text, 150, y - 34, INK, a, 32, 'left', HEAVY);
    ctx.beginPath(); ctx.roundRect(150, y - 8, 780, 34, 8); ctx.fillStyle = rgba(PANEL, 0.9 * a); ctx.fill();
    ctx.beginPath(); ctx.roundRect(150, y - 8, 780 * lerp(1, v, k), 34, 8); ctx.fillStyle = rgba(k > 0.5 ? POS : NEG, 0.85 * a); ctx.fill();
    write(k > 0.5 ? to : from, 930, y - 34, k > 0.5 ? POS : NEG, a, 32, 'right', HEAVY);
  });
  chip(LABELS.s3.text, 540, 694, ACC, shown(t, LABELS.s3) * pop(t, LABELS.s3.a), 32);
  chip(LABELS.noCopy.text, 540, 792, NEG, shown(t, LABELS.noCopy) * pop(t, LABELS.noCopy.a), 38);
}

const DRAW = { slow: drawSlow, distance: drawDistance, files: drawFiles, move: drawMove, copies: drawCopies, stale: drawStale, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>CDN</b> k ho?');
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
  meta: { title: 'CDN k ho?', topic: 'CDNs', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'CDN k ho?', data: { english: 'What is a CDN?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
