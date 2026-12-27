/* Rate limiting k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining rate limiting with a token bucket:
   a request takes a token, the bucket fills again at a steady rate, and an empty bucket answers 429;
   saved-up tokens allow a burst, and a client that is refused should back off, longer each time.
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
   before ends. Muji is sure of himself and blocks his own app, Sere lets him find out, Bahun would send the same
   request for ever, and Sarki puts them right, loses it once, and has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, euta client le mero app ma second ko 100 request pathauxa. K garne? Malai ta thaha xa.', 'Hey Sere, one client sends my app 100 requests a second. What to do? I know, of course.', 1],
  ['sere', 'Server dubna lageko xa, Muji. Tero upaya chito bhan.', 'The server is going under, Muji. Quick, tell us your fix.', 1],
  ['muji', 'Sajilo! Dherai request pathaune lai sadhai ko lagi block!', 'Easy! Whoever sends lots of requests gets blocked, forever!', 1],
  ['sere', 'Kya dami! Tyo client ta tero delivery app raixa. Aba order kaha bata aauxa?', 'Brilliant! That client turns out to be your own delivery app. So where will the orders come from now?', 1],
  ['sarki', 'Block hoina, rate limit! Harek client lai euta token bucket dine. Euta request le euta token khanxa.', 'Not a block, a rate limit! Give every client a token bucket. Each request uses up one token.', 2],
  ['sarki', 'Bucket ma 5 token, ani second ko 1 token thapinxa. Token sakiyo bhane 429, ali bera parkhine.', 'The bucket holds 5 tokens and gets 1 more every second. Out of tokens? You get a 429 and wait a little.', 0],
  ['muji', 'Ani ekai choti 5 ota pathauda ni hunxa? Sere, tyo ta thagi ho ni!', 'So sending 5 at once is allowed too? Sere, that is cheating!', 1],
  ['sere', 'Hunxa, tyo burst ho. Jammeko token ekai choti kharcha garna painxa, tyaspaxi second ko 1 matra.', 'It is allowed, that is a burst. You may spend saved-up tokens all at once, and after that only 1 a second.', 1],
  ['bahun', '429 aaye ma ta turuntai pheri pathairakhxu. Kunai bela ta paxla!', 'If I get a 429, I just keep sending again straight away. It has to work some time!', 1],
  ['sarki', 'K pathairakhne! Sabai le testai gare server jhan dubxa! Parkha, ani harek choti dobbar parkha! Tyei ho exponential backoff!', 'Keep sending, my foot! If everyone did that, the server would sink even faster! Wait, and wait twice as long each time! That is exponential backoff!', 2],
  ['muji', 'Ma ta test lidai thiye. Sadhai block garne idea Bahun ko ho.', 'I was only testing you. Blocking forever was Bahun\'s idea.', 1],
  ['bahun', 'Mero? Tero bakwas lai pani rate limit chahinxa, ghanta ko euta matra!', 'Mine? Your nonsense needs a rate limit too: one an hour!', 1],
  ['sarki', 'Interview tip: token bucket le burst dinxa, tara average rokxa. Limit client pichhe rakhne, 429 sanga Retry-After pathaune. Muji ko bucket ta sadhai khali.', 'Interview tip: a token bucket allows bursts but holds down the average. Set the limit per client, and send Retry-After with the 429. As for Muji, his bucket is always empty.', 1],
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
   Which requests get through is worked out by the token bucket below, not drawn by hand. */
const SCENES = {
  flood: [T0, at(4)],                          // one client drowns the server
  ban: [at(4), at(6)],                         // Muji's way: blocked for good, and who it was
  bucket: [at(6), at(8)],                      // a token for every request, and one more every second
  burst: [at(8), at(10)],                      // five at once, then one a second
  hammer: [at(10), at(11)],                    // Bahun: send again, and again, and again
  backoff: [at(11), at(12)],                   // wait, then wait twice as long
  blame: [at(12), at(14)],                     // Muji's "only testing", and a limit for his nonsense
  tip: [at(14), DURATION],                     // the interview tip
};
const SIZE = 5, RATE = 1;                      // the bucket: how many tokens it holds, and how many it gets a second
/* what a full bucket does with requests arriving at these times: [{ t, ok, left }], refilling from `from` on */
function tokenBucket(times, from = 0) {
  let tokens = SIZE, last = from;
  return times.map(t => {
    if (t > last) { tokens = Math.min(SIZE, tokens + (t - last) * RATE); last = t; }
    const ok = tokens >= 1 - 1e-9;
    if (ok) tokens -= 1;
    return { t, ok, left: tokens };
  });
}
/* the bucket scene: a few calm requests, then, once the refill is explained, a rush */
const CALLS = tokenBucket([at(6) + 4.6, at(6) + 5.8, at(6) + 7.0, ...Array.from({ length: 9 }, (_, i) => at(7) + 2.6 + i * 0.35), at(7) + 7.2], at(7) + 0.4);
const tokensAt = t => {                        // how full that bucket is at time t
  const past = CALLS.filter(c => c.t <= t).at(-1), from = Math.max(at(7) + 0.4, past ? past.t : 0);
  return Math.min(SIZE, (past ? past.left : SIZE) + Math.max(0, t - from) * RATE);
};
/* the burst chart: a client asking three times a second for eight seconds, after five at once */
const RUSH = tokenBucket([0, 0, 0, 0, 0, ...Array.from({ length: 21 }, (_, i) => 1 + i / 3)]);
const LABELS = {
  client: { a: T0 + 0.4, b: at(6), text: 'client', english: 'The client' },
  server: { a: T0 + 0.4, b: at(6), text: 'server', english: 'The server' },
  hundred: { a: T0 + 1.6, b: at(4), text: '100 request / second', english: '100 requests a second' },
  sinking: { a: at(3) + 0.6, b: at(4), text: 'server dubdai...', english: 'The server is going under...' },
  forever: { a: at(4) + 0.4, b: at(5), text: 'sadhai block?', english: 'Blocked forever?' },
  delivery: { a: at(5) + 0.8, b: at(6), text: 'aafnai delivery app!', english: 'His own delivery app!' },
  orders: { a: at(5) + 2.4, b: at(6), text: 'order: 0', english: 'Orders: 0' },
  bucketL: { a: at(6) + 1.8, b: at(8), text: 'token bucket', english: 'The token bucket' },
  oneEach: { a: at(6) + 4.4, b: at(7), text: '1 request = 1 token', english: 'One request, one token' },
  refill: { a: at(7) + 0.6, b: at(8), text: '+1 / second', english: 'One more every second' },
  tooMany: { a: at(7) + 4.2, b: at(8), text: 'token sakiyo = 429', english: 'Out of tokens: 429' },
  fiveOnce: { a: at(8) + 0.4, b: at(9), text: 'ekai choti 5 ota?', english: 'Five at once?' },
  burstL: { a: at(9) + 0.6, b: at(10), text: 'burst: 5', english: 'The burst: 5' },
  steady: { a: at(9) + 3.4, b: at(10), text: 'tyaspaxi second ko 1', english: 'After that, 1 a second' },
  seconds: { a: at(9) + 0.3, b: at(10), text: '1s 2s 3s 4s 5s 6s 7s 8s', english: 'Second by second' },
  again: { a: at(10) + 0.4, b: at(11), text: 'turuntai pheri, pheri, pheri...', english: 'Again, again, again, straight away...' },
  worse: { a: at(11) + 0.4, b: at(11) + 3.4, text: 'sabai le garda server dubxa', english: 'With everyone doing it, the server sinks' },
  backoffL: { a: at(11) + 4.0, b: at(12), text: 'exponential backoff', english: 'Exponential backoff' },
  testing: { a: at(12) + 0.4, b: at(13), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(12) + 2.4, b: at(13), text: '"sadhai block!"', english: '"Blocked forever!"' },
  said: { a: at(12) + 4.4, b: at(13), text: 'kasle bhaneko? Muji le!', english: 'Who said it? Muji did!' },
  nonsense: { a: at(13) + 0.4, b: at(14), text: 'Muji ko bakwas', english: 'Muji\'s nonsense' },
  hourly: { a: at(13) + 2.4, b: at(14), text: 'limit: 1 / ghanta', english: 'Limit: one an hour' },
  tipTitle: { a: at(14) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  s1: { a: at(14) + 1.2, b: DURATION, text: 'burst dinxa, average rokxa', english: 'Allows bursts, holds down the average' },
  s2: { a: at(14) + 3.6, b: DURATION, text: 'limit: client pichhe', english: 'The limit is per client' },
  s3: { a: at(14) + 5.4, b: DURATION, text: '429 + Retry-After', english: '429 with Retry-After' },
  empty: { a: at(14) + 8.0, b: DURATION, text: 'Muji ko bucket: khali', english: 'Muji\'s bucket: empty' },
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

/* a bucket whose floor is at y, holding n tokens (the part after the point is a token on its way in) */
function bucket(x, y, n, color, a, s = 1) {
  if (a <= 0) return;
  const top = 150 * s, low = 112 * s, h = 250 * s;
  ctx.beginPath(); ctx.moveTo(x - top, y - h); ctx.lineTo(x - low, y); ctx.lineTo(x + low, y); ctx.lineTo(x + top, y - h); ctx.closePath(); ctx.fillStyle = rgba(PANEL, 0.75 * a); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - top, y - h); ctx.lineTo(x - low, y); ctx.lineTo(x + low, y); ctx.lineTo(x + top, y - h); glowStroke(rgba(color, a), 6 * s, 14);
  for (let i = 0; i < Math.ceil(n - 1e-6); i++) {
    const part = Math.min(1, n - i), [dx, dy] = [[-62, -40], [0, -40], [62, -40], [-34, -104], [34, -104]][i % 5];
    coin(x + dx * s, y + dy * s - (1 - part) * 70 * s, 28 * s, a * (part >= 1 ? 1 : 0.15 + 0.4 * part));
  }
}
function coin(x, y, r, a) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = rgba(ACC, 0.9 * a); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r * 0.68, 0, TAU); ctx.lineWidth = 3; ctx.strokeStyle = rgba(PANEL, 0.7 * a); ctx.stroke();
}
function meter(x, y, w, v, a) {                // how loaded the server is
  if (a <= 0) return;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - 14, w, 28, 8); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.4 * a); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x - w / 2 + 4, y - 10, Math.max(4, (w - 8) * v), 20, 5); ctx.fillStyle = rgba(v > 0.75 ? NEG : v > 0.45 ? ACC : POS, 0.9 * a); ctx.fill();
}

function drawFlood(t) {
  const a = shown(t, LABELS.client), v = clamp((t - T0 - 0.8) / (at(3) + 3 - T0), 0.05, 1), bad = v > 0.9;
  for (let i = 0; i < 34; i++) {               // request after request
    const u = ((t * 0.9 + hash(i + 3)) % 1), y = 560 + (hash(i * 3 + 1) - 0.5) * 130;
    if (t > LABELS.client.a + 0.5) { ctx.beginPath(); ctx.arc(lerp(330, 725, u), lerp(y, 560, u * u), 8, 0, TAU); ctx.fillStyle = rgba(NEG, 0.9 * a * win(u, 0, 1, 0.1, 0.08)); ctx.fill(); }
  }
  node(LABELS.client.text, 220, 560, LIT, a, 36, 210);
  node(LABELS.server.text, 840 + (bad ? 5 * Math.sin(t * 42) : 0), 560 + 50 * prog(t, at(3) + 1, at(4) + 1), bad ? NEG : POS, a, 36, 220);
  meter(840, 700, 240, v, a);
  write(`${Math.round(v * 100)}%`, 840, 744, INK, a, 30, 'center', HEAVY);
  chip(LABELS.hundred.text, 540, 406, NEG, shown(t, LABELS.hundred), 34);
  write(LABELS.sinking.text, 540, CAP_Y, NEG, shown(t, LABELS.sinking), 40);
}

function drawBan(t) {
  const who = E(t, LABELS.delivery.a, LABELS.delivery.a + 0.6), drop = eob(prog(t, at(4) + 0.6, at(4) + 1.1));
  node(LABELS.client.text, 220, 540, NEG, 1 - who, 36, 210);
  node('delivery app', 220, 540, ACC, who, 34, 250);
  node(LABELS.server.text, 850, 540, POS, 1, 36, 220);
  for (let i = 0; i < 5; i++) { const u = (t * 0.5 + i / 5) % 1; ctx.beginPath(); ctx.arc(lerp(350, 500, u), 540, 8, 0, TAU); ctx.fillStyle = rgba(NEG, 0.85 * (1 - u)); ctx.fill(); }
  for (let r = 0; r < 6; r++) for (let c = 0; c < 2; c++) {     // a wall comes down between them
    const x = 540 + (c - 0.5) * 62 + (r % 2 ? 12 : -12), y = 418 + r * 48 - 300 * (1 - drop);
    if (drop > 0) { ctx.beginPath(); ctx.roundRect(x - 29, y - 21, 58, 42, 5); ctx.fillStyle = rgba(NEG, 0.8 * Math.min(1, drop)); ctx.fill(); }
  }
  meter(850, 660, 240, 0.05, 1);
  write(LABELS.forever.text, 540, CAP_Y, NEG, shown(t, LABELS.forever), 42);
  write(LABELS.delivery.text, 540, CAP_Y, ACC, shown(t, LABELS.delivery), 40);
  chip(LABELS.orders.text, 850, 736, NEG, shown(t, LABELS.orders) * pop(t, LABELS.orders.a), 36);
}

function drawBucket(t) {
  const a = shown(t, LABELS.bucketL), n = tokensAt(t);
  bucket(540, 730, n, n < 1 ? NEG : POS, a);
  write(`${Math.floor(n + 1e-6)} token`, 540, 768, n < 1 ? NEG : INK, a, 30, 'center', HEAVY);
  write(LABELS.bucketL.text, 540, 400, INK, a * (1 - shown(t, LABELS.refill)), 34, 'center', HEAVY);
  const rf = shown(t, LABELS.refill);          // the tap: a coin on its way in while there is room
  chip(LABELS.refill.text, 540, 400, ACC, rf, 30);
  // each request comes in on the left, takes a token to the server on the right, or bounces off with a 429
  node('client', 170, 600, LIT, a, 30, 170);
  node('server', 910, 600, POS, a, 30, 170);
  CALLS.forEach(c => {
    const come = prog(t, c.t - 0.45, c.t), go = prog(t, c.t, c.t + 0.6), stay = 1 - prog(t, c.t + 0.5, c.t + 1.1);
    if (come > 0 && go <= 0) { ctx.beginPath(); ctx.arc(lerp(262, 385, come), 600, 11, 0, TAU); glowFill(rgba(INK, a), 14); }
    if (go > 0 && c.ok && go < 1) coin(lerp(540, 820, go), 600 - 70 * Math.sin(go * Math.PI), 22, a);
    if (go > 0 && !c.ok && stay > 0) chip('429', lerp(385, 270, eo(go)), 600 - 90 * eo(go), NEG, a * stay, 30);
  });
  write(LABELS.oneEach.text, 540, CAP_Y + 4, INK, shown(t, LABELS.oneEach), 38);
  write(LABELS.tooMany.text, 540, CAP_Y + 4, NEG, shown(t, LABELS.tooMany), 40);
}

function drawBurst(t) {
  const q = shown(t, LABELS.fiveOnce);
  if (q > 0) {                                 // five coins leave together
    const k = E(t, LABELS.fiveOnce.a + 1.2, LABELS.fiveOnce.a + 2.2);
    bucket(330, 720, k > 0 ? 0 : 5, POS, q, 1);
    if (k > 0) for (let i = 0; i < 5; i++) coin(lerp(330 + (i - 2) * 50, 790, k), lerp(640, 440 + i * 62, k), 28, q);
    write(LABELS.fiveOnce.text, 540, CAP_Y, INK, q, 40);
  }
  const a = shown(t, LABELS.seconds);
  if (a <= 0) return;
  // second by second: what got through and what was refused
  const y0 = 730, sweep = (t - LABELS.seconds.a - 0.4) / 0.62;
  ctx.beginPath(); ctx.moveTo(120, y0 + 4); ctx.lineTo(960, y0 + 4); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.5 * a); ctx.stroke();
  for (let s = 0; s < 8; s++) {
    const x = 175 + s * 104, here = RUSH.filter(r => Math.floor(r.t + 1e-6) === s).sort((p, q2) => q2.ok - p.ok), k = clamp(sweep - s, 0, 1);
    write(`${s + 1}s`, x, y0 + 32, INK, a, 26);
    here.forEach((r, i) => {
      const y = y0 - 28 - i * 56;
      ctx.beginPath(); ctx.roundRect(x - 40, y - 23, 80, 46, 8); ctx.fillStyle = rgba(r.ok ? POS : NEG, (r.ok ? 0.9 : 0.25) * a * k); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(r.ok ? POS : NEG, 0.9 * a * k); ctx.stroke();
      write(r.ok ? 'OK' : '429', x, y + 1, r.ok ? PANEL : NEG, a * k, 26, 'center', HEAVY);
    });
  }
  chip(LABELS.burstL.text, 330, 420, POS, shown(t, LABELS.burstL) * pop(t, LABELS.burstL.a), 32);
  write(LABELS.steady.text, 540, CAP_Y, POS, shown(t, LABELS.steady), 40);
}

function drawHammer(t) {
  const t0 = LABELS.again.a + 0.5, n = Math.max(0, Math.floor((t - t0) / 0.22));
  node('Bahun', 210, 560, ACC, 1, 38, 190);
  node('server', 860, 560, NEG, 1, 36, 200);
  for (let i = Math.max(0, n - 4); i <= n; i++) {
    const k = (t - t0 - i * 0.22) / 0.8;
    if (k > 0 && k < 1) { const out = k < 0.5, u = out ? 2 * k : 2 - 2 * k; ctx.beginPath(); ctx.arc(lerp(320, 745, u), 560 + (out ? -26 : 26), 10, 0, TAU); glowFill(rgba(out ? INK : NEG, 1), 12); }
  }
  for (let i = 0; i < Math.min(n, 24); i++) write('429', 175 + (i % 12) * 66, 690 + Math.floor(i / 12) * 46, NEG, 0.85, 27, 'center', HEAVY);
  write(`${n} x`, 540, 440, NEG, n > 0 ? 1 : 0, 64, 'center', HEAVY);
  write(LABELS.again.text, 540, CAP_Y, INK, shown(t, LABELS.again), 36);
}

const WAITS = [1, 2, 4, 8];
function drawBackoff(t) {
  const w = shown(t, LABELS.worse);
  if (w > 0) {                                 // everybody hammering at once
    for (let i = 0; i < 14; i++) {
      const an = i / 14 * TAU, x = 540 + 380 * Math.cos(an), y = 570 + 165 * Math.sin(an), u = (t * 1.6 + hash(i)) % 1;
      ctx.beginPath(); ctx.arc(x, y, 14, 0, TAU); ctx.fillStyle = rgba(ACC, 0.9 * w); ctx.fill();
      ctx.beginPath(); ctx.arc(lerp(x, 540, u), lerp(y, 570, u), 7, 0, TAU); ctx.fillStyle = rgba(NEG, 0.9 * w); ctx.fill();
    }
    node('server', 540 + 5 * Math.sin(t * 45), 570, NEG, w, 38, 210);
    write(LABELS.worse.text, 540, CAP_Y, NEG, w, 36);
  }
  const b = shown(t, { a: at(11) + 3.4, b: at(12) });
  if (b <= 0) return;
  // tries along a line, each gap twice the last
  const y = 590, X = s => 130 + s * 54, run = (t - at(11) - 3.6) * 4.2;
  ctx.beginPath(); ctx.moveTo(110, y); ctx.lineTo(970, y); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.45 * b); ctx.stroke();
  let s = 0;
  [0, ...WAITS].forEach((gap, i) => {
    const from = s; s += gap;
    const done = clamp((run - from) / Math.max(gap, 0.01), 0, 1), last = i === WAITS.length;
    if (gap && done > 0) {
      ctx.beginPath(); ctx.moveTo(X(from), y); ctx.lineTo(lerp(X(from), X(s), done), y); glowStroke(rgba(ACC, 0.9 * b), 7, 10);
      write(`${gap}s`, (X(from) + X(s)) / 2, y + 52, ACC, b * done, 34, 'center', HEAVY);
    }
    if (run >= s) {
      const k = b * eob(clamp((run - s) / 1.2, 0, 1));
      ctx.beginPath(); ctx.arc(X(s), y, 17, 0, TAU); glowFill(rgba(last ? POS : NEG, Math.min(1, k)), 14);
      chip(last ? 'OK' : '429', X(s), y - 66 - (i === 1 ? 60 : 0), last ? POS : NEG, k, 28);
    }
  });
  write(LABELS.backoffL.text, 540, CAP_Y, POS, shown(t, LABELS.backoffL), 42);
}

function drawBlame(t) {
  chip(LABELS.testing.text, 540, 430, ACC, shown(t, LABELS.testing), 40);
  write(LABELS.whose.text, 540, 590, INK, shown(t, LABELS.whose), 62, 'center', HEAVY);
  write(LABELS.said.text, 540, 720, NEG, shown(t, LABELS.said), 42);
  const a = shown(t, LABELS.nonsense), h = shown(t, LABELS.hourly);
  if (a <= 0) return;
  write(LABELS.nonsense.text, 540, 410, INK, a, 42, 'center', HEAVY);
  ['blah', 'blah', 'blah', 'blah', 'blah'].forEach((b, i) => {      // one goes through, the rest bounce
    const y = 480 + i * 56, stop = i > 0 && h > 0;
    chip(b, 330, y, i === 0 ? POS : stop ? NEG : LIT, a * pop(t, LABELS.nonsense.a + 0.2 + i * 0.25), 26);
    if (h > 0) { if (i === 0) { arrow(400, y, 640, y, POS, h, 1, 4); chip('OK', 720, y, POS, h, 26); } else { arrow(400, y, 640, y, NEG, h * 0.5, 0.5, 4); chip('429', 720, y, NEG, h, 26); } }
  });
  write(LABELS.hourly.text, 540, CAP_Y, NEG, h, 42);
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [[LABELS.s1, POS], [LABELS.s2, LIT], [LABELS.s3, NEG]].forEach(([l, c], i) => chip(l.text, 540, 482 + i * 84, c, shown(t, l) * pop(t, l.a), 38));
  const z = shown(t, LABELS.empty);
  if (z > 0) {                                 // his own bucket, with nothing in it
    bucket(250, 800, 0, NEG, z, 0.36);
    write(LABELS.empty.text, 330, 764, NEG, z, 42, 'left', HEAVY);
  }
}

const DRAW = { flood: drawFlood, ban: drawBan, bucket: drawBucket, burst: drawBurst, hammer: drawHammer, backoff: drawBackoff, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Rate limiting</b> k ho?');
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
  meta: { title: 'Rate limiting k ho?', topic: 'Rate limiting', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Rate limiting k ho?', data: { english: 'What is rate limiting?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
