/* Message queue k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining message queues with the orders of
   a momo shop: save the order, queue the slow work and answer at once; a message stays queued until
   its worker acknowledges it, so nothing is lost, but it can arrive twice, so check before doing it.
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
   before ends. Muji is sure of himself and wrong twice, Bahun is sure a dead worker loses the email, Sere puts
   that right, Sarki explains the queue and loses it once over the payment, and Sere has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, mero pasal ma order garepaxi customer 5 second kurxa. Kina? Malai ta thaha xa.', 'Hey Sere, customers wait 5 seconds after ordering from my shop. Why? I know, of course.', 1],
  ['sere', 'Order aauda tero app le k k garxa, Muji? Palaipalo sunau.', 'What does your app do when an order comes in, Muji? One by one, tell us.', 1],
  ['muji', 'Sajilo! Order save, email, bill, SMS, ani balla customer lai thank you!', 'Easy! Save the order, email, bill, SMS, and only then a thank you to the customer!', 1],
  ['sarki', 'Email ko lagi customer kina kurne? Order save gar, baki kaam queue ma hal, ani turuntai thank you bhan.', 'Why should the customer wait for an email? Save the order, put the rest on a queue, and say thank you straight away.', 2],
  ['sarki', 'Email, bill, SMS worker le pachhi garxa. Customer le 5 second hoina, 0.2 second matra kurxa.', 'A worker does the email, bill and SMS later. The customer waits 0.2 seconds, not 5.', 0],
  ['bahun', 'Ani worker bich mai maryo bhane? Email ta gayo ni!', 'And if the worker dies halfway? Then the email is gone!', 1],
  ['sere', 'Jadaina, Bahun. Worker le ack napathae samma message queue mai basxa. Arko worker le uthauxa.', 'It is not, Bahun. Until the worker sends an ack, the message stays in the queue. Another worker picks it up.', 1],
  ['muji', 'Sere, email pathaisakyo, tara ack agadi maryo bhane ni?', 'Sere, what if it has sent the email but dies before the ack?', 1],
  ['sere', 'Arko le pheri pathauxa, dui ota email. Tesaile order ko ID herne, pathaisakeko bhaye napathaune.', 'The next one sends it again: two emails. So check the order\'s ID, and if it was already sent, do not send it.', 1],
  ['muji', 'Kya babal! Aba payment pani queue ma halera thank you bhandinxu!', 'Brilliant! Now I will put the payment on the queue too, and just say thank you!', 1],
  ['sarki', 'Paisa nai naaai kasto thank you! Jawaf ahile nai chahine kaam queue ma haldainan! Pachhi garda hune kaam matra hal!', 'Thank you for what, with no money in! You do not queue work whose answer you need right now! Only queue what can wait!', 2],
  ['muji', 'Ma ta test lidai thiye. Customer lai kuraune idea Sarki ko ho.', 'I was only testing you. Making the customer wait was Sarki\'s idea.', 1],
  ['sarki', 'Mero? Tero dimag nai queue ho, sabai kura pachhi matra bujhxa!', 'Mine? Your brain is a queue, it only gets everything later!', 1],
  ['sere', 'Interview tip: message dui choti aauna sakxa, tesaile kaam idempotent banaune. Pheri pheri fail hune lai dead letter queue. Muji lai sidhai tyahi!', 'Interview tip: a message can arrive twice, so make the work idempotent. What keeps failing goes to the dead letter queue. Straight there with Muji!', 1],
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
   The times are examples; both timelines are drawn from the one list of jobs below. */
const SCENES = {
  wait: [T0, at(4)],                           // a customer, and a spinner that takes five seconds
  chain: [at(4), at(5)],                       // Muji's way: everything first, then the thank you
  queue: [at(5), at(7)],                       // the rest goes on a queue, and the customer is off in 0.2 s
  crash: [at(7), at(9)],                       // a worker dies: no ack, so the message is still there
  twice: [at(9), at(11)],                      // it dies after the email but before the ack: check the ID
  payment: [at(11), at(13)],                   // what must not go on a queue
  blame: [at(13), at(15)],                     // Muji's "only testing", and his own queue
  tip: [at(15), DURATION],                     // the interview tip
};
const JOBS = [['save', 0.2], ['email', 2.0], ['bill', 1.5], ['SMS', 1.3]];     // in seconds: 5 in all
const START = JOBS.map((_, i) => JOBS.slice(0, i).reduce((s, j) => s + j[1], 0));
const TOTAL = JOBS.reduce((s, j) => s + j[1], 0);
const LABELS = {
  ordered: { a: T0 + 0.4, b: at(4), text: 'order garyo', english: 'The customer has ordered' },
  waiting: { a: T0 + 1.2, b: at(3) + 0.3, text: 'kurdai...', english: 'Waiting...' },
  whatDoes: { a: at(3) + 0.6, b: at(4), text: 'app le k gardai xa?', english: 'What is the app doing?' },
  oneByOne: { a: at(4) + 0.4, b: at(5), text: 'palaipalo: 5.0 second', english: 'One after another: 5.0 seconds' },
  shop: { a: at(5) + 0.3, b: at(6), text: 'app', english: 'The app' },
  queueL: { a: at(5) + 1.6, b: at(6), text: 'queue', english: 'The queue' },
  thanks: { a: at(5) + 4.6, b: at(6), text: 'thank you!', english: 'Thank you!' },
  customer: { a: at(6) + 0.3, b: at(7), text: 'customer: 0.2 second', english: 'The customer waits 0.2 seconds' },
  later: { a: at(6) + 1.8, b: at(7), text: 'worker: pachhi', english: 'The worker: later' },
  dies: { a: at(7) + 1.6, b: at(8), text: 'worker maryo! email gayo?', english: 'The worker died! Is the email gone?' },
  still: { a: at(8) + 0.4, b: at(8) + 4.0, text: 'ack xaina = queue mai xa', english: 'No ack: still in the queue' },
  other: { a: at(8) + 4.2, b: at(9), text: 'arko worker + ack', english: 'Another worker, and the ack' },
  before: { a: at(9) + 1.4, b: at(10), text: 'email gayo, ack gayena', english: 'The email went, the ack did not' },
  two: { a: at(10) + 0.8, b: at(10) + 3.4, text: '2 ota email!', english: 'Two emails!' },
  byId: { a: at(10) + 3.6, b: at(11), text: 'order #57: pathaisakyo', english: 'Order 57: already sent' },
  payQ: { a: at(11) + 0.4, b: at(12), text: 'payment pani queue ma?', english: 'The payment on the queue too?' },
  noMoney: { a: at(12) + 0.4, b: at(12) + 2.8, text: 'card fail, momo gaisakyo!', english: 'The card failed, and the momos are gone!' },
  now: { a: at(12) + 3.0, b: at(13), text: 'ahile nai', english: 'Right now' },
  can: { a: at(12) + 4.4, b: at(13), text: 'pachhi hunxa', english: 'Can wait' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  who: { a: at(13) + 2.4, b: at(14), text: 'kuraune: Muji ko app', english: 'What made them wait: Muji\'s app' },
  brain: { a: at(14) + 0.4, b: at(15), text: 'Muji ko dimag', english: 'Muji\'s brain' },
  oldNews: { a: at(14) + 2.6, b: at(15), text: '2020 ko kura bujhdai...', english: 'Still working out something from 2020...' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  idem: { a: at(15) + 1.4, b: DURATION, text: '2 choti aaye ni 1 choti = idempotent', english: 'Arrives twice, done once: idempotent' },
  dlq: { a: at(15) + 4.4, b: DURATION, text: 'dead letter queue', english: 'The dead letter queue' },
  mujiD: { a: at(15) + 6.8, b: DURATION, text: 'Muji', english: 'Muji' },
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

const JOB_HUES = { save: LIT, email: ACC, bill: POS, SMS: NEG, payment: NEG, stock: LIT };
/* a message: an envelope with its job on it */
function letter(text, x, y, color, a, s = 1) {
  if (a <= 0) return;
  const w = 124 * s, h = 76 * s;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 9 * s); ctx.fillStyle = rgba(PANEL, 0.96 * a); ctx.fill(); ctx.fillStyle = rgba(color, 0.18 * a); ctx.fill();
  ctx.lineWidth = 3.5 * s; ctx.strokeStyle = rgba(color, 0.95 * a); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - w / 2 + 5 * s, y - h / 2 + 5 * s); ctx.lineTo(x, y - h * 0.1); ctx.lineTo(x + w / 2 - 5 * s, y - h / 2 + 5 * s); ctx.lineWidth = 2.5 * s; ctx.strokeStyle = rgba(color, 0.55 * a); ctx.stroke();
  write(text, x, y + 17 * s, INK, a, Math.round(24 * s), 'center', HEAVY);
}
/* the queue: a tube that messages wait in, the front of it on the right */
function tube(x0, x1, y, a, color = LIT, h = 112) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.roundRect(x0, y - h / 2, x1 - x0, h, 18); ctx.fillStyle = rgba(PANEL, 0.7 * a); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x0, y - h / 2); ctx.lineTo(x1, y - h / 2); ctx.moveTo(x0, y + h / 2); ctx.lineTo(x1, y + h / 2); glowStroke(rgba(color, 0.9 * a), 5, 12);
}
/* a worker: a round face in a cap that turns grey, with crossed eyes, when it dies */
function worker(t, x, y, a, dead = 0, name = 'worker') {
  if (a <= 0) return;
  const c = dead > 0.5 ? INK : POS, bob = dead > 0 ? 0 : 3 * Math.sin(t * 5 + x);
  ctx.save(); ctx.globalAlpha *= a * (1 - 0.35 * dead); ctx.translate(x, y + bob); ctx.rotate(dead * 1.35);
  ctx.beginPath(); ctx.arc(0, 0, 42, 0, TAU); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill(); glowStroke(rgba(c, 0.95), 5, 12);
  ctx.beginPath(); ctx.arc(0, -14, 40, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fillStyle = rgba(c, 0.85); ctx.fill();
  for (const d of [-15, 15]) { if (dead > 0.5) cross(d, 6, 7, NEG, 1, 4); else { ctx.beginPath(); ctx.arc(d, 6, 5, 0, TAU); ctx.fillStyle = rgba(INK, 1); ctx.fill(); } }
  ctx.restore();
  write(name, x, y + 74, INK, a * 0.85, 26);
}
function stopwatch(x, y, v, a, color, size = 64) { write(`${v.toFixed(1)} s`, x, y, color, a, size, 'center', HEAVY); }

function drawWait(t) {
  const a = shown(t, LABELS.ordered), v = Math.min(5, Math.max(0, (t - T0 - 0.8) % 7.2));
  ctx.beginPath(); ctx.roundRect(220, 372, 250, 410, 30); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill(); glowStroke(rgba(LIT, 0.9 * a), 5, 14);      // the customer's phone
  letter('order', 345, 456, ACC, a, 1.1);
  if (v < 5) for (let i = 0; i < 10; i++) { const an = i / 10 * TAU, on = (Math.floor(t * 10) % 10 - i + 10) % 10; ctx.beginPath(); ctx.arc(345 + 48 * Math.cos(an), 620 + 48 * Math.sin(an), 8, 0, TAU); ctx.fillStyle = rgba(INK, a * (1 - on / 11)); ctx.fill(); }
  else tick(345, 620, 40, POS, a, 10);
  write(LABELS.ordered.text, 345, 738, INK, a, 28);
  stopwatch(730, 550, v, a, v > 3 ? NEG : INK, 110);
  write(LABELS.waiting.text, 730, 670, INK, shown(t, LABELS.waiting), 40);
  write(LABELS.whatDoes.text, 540, CAP_Y + 4, ACC, shown(t, LABELS.whatDoes), 38);
}

/* jobs on a timeline of five seconds: row by row, up to `now` seconds in */
const TX = s => 250 + s * 140;
function jobBars(y0, gap, now, a, jobs = JOBS) {
  jobs.forEach(([name, d]) => {
    const i = JOBS.findIndex(j => j[0] === name), y = y0 + jobs.findIndex(j => j[0] === name) * gap, k = clamp((now - START[i]) / d, 0, 1);
    write(name, 226, y, INK, a * (k > 0 ? 1 : 0.45), 34, 'right', HEAVY);
    if (k <= 0) return;
    ctx.beginPath(); ctx.roundRect(TX(START[i]), y - 23, Math.max(10, d * 140 * k), 46, 9); ctx.fillStyle = rgba(JOB_HUES[name], 0.88 * a); ctx.fill();
    if (k >= 1 && d > 1) write(`${d.toFixed(1)}s`, TX(START[i] + d / 2), y + 1, PANEL, a, 28, 'center', HEAVY);
  });
}
function drawChain(t) {
  const now = clamp((t - at(4) - 0.6) * 1.15, 0, TOTAL), a = 1;
  jobBars(430, 74, now, a);
  // the customer waits the whole time
  write('customer', 226, 742, INK, a, 30, 'right', HEAVY);
  ctx.beginPath(); ctx.roundRect(TX(0), 719, Math.max(6, now * 140), 46, 9); ctx.setLineDash([12, 9]); ctx.lineWidth = 4; ctx.strokeStyle = rgba(NEG, 0.95); ctx.stroke(); ctx.setLineDash([]);
  write(now >= TOTAL ? 'thank you' : 'kurdai...', TX(now / 2), 743, now >= TOTAL ? POS : NEG, now > 1.2 ? 1 : 0, 28, 'center', HEAVY);
  write(LABELS.oneByOne.text, 540, CAP_Y + 8, NEG, shown(t, LABELS.oneByOne), 38);
}

function drawQueue(t) {
  const a = shown(t, LABELS.shop);
  if (a > 0) {                                 // three messages leave the app and line up
    const q = shown(t, LABELS.queueL);
    tube(310, 760, 520, q); write(LABELS.queueL.text, 535, 436, INK, q, 32, 'center', HEAVY);
    worker(t, 890, 520, q);
    ['email', 'bill', 'SMS'].forEach((n, i) => { const k = E(t, at(5) + 2.2 + i * 0.6, at(5) + 2.9 + i * 0.6); if (k > 0) letter(n, lerp(200, 688 - i * 144, k), 520, JOB_HUES[n], a * Math.min(1, k * 3)); });
    node(LABELS.shop.text, 170, 520, LIT, a, 40, 150);         // over the messages, so they come out of it
    const th = shown(t, LABELS.thanks);
    if (th > 0) { arrow(170, 580, 170, 660, POS, th, E(t, LABELS.thanks.a, LABELS.thanks.a + 0.4), 5); chip(LABELS.thanks.text, 200, 716, POS, th * pop(t, LABELS.thanks.a + 0.3), 38); write('0.2 s', 440, 718, POS, th * prog(t, LABELS.thanks.a + 0.7, LABELS.thanks.a + 1), 48, 'center', HEAVY); }
  }
  const c = shown(t, LABELS.customer);
  if (c > 0) {                                 // the same jobs on the same clock
    const now = clamp((t - at(6) - 1.0) * 1.0, 0, TOTAL), w = shown(t, LABELS.later);
    write('customer', 226, 440, INK, c, 30, 'right', HEAVY);
    ctx.beginPath(); ctx.roundRect(TX(0), 417, 28, 46, 7); ctx.fillStyle = rgba(POS, c); ctx.fill();
    chip('thank you, 0.2 s', TX(0) + 210, 440, POS, c * pop(t, at(6) + 1.0), 32);
    jobBars(560, 72, now, w, JOBS.slice(1));
    ctx.beginPath(); ctx.moveTo(120, 500); ctx.lineTo(960, 500); ctx.setLineDash([8, 10]); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.35 * c); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.customer.text, 540, CAP_Y - 40, POS, c, 36);
    write(LABELS.later.text, 540, CAP_Y + 10, ACC, w, 36);
  }
}

function drawCrash(t) {
  const dead = E(t, LABELS.dies.a - 0.5, LABELS.dies.a), back = t > at(8) + 0.3, o = shown(t, LABELS.other);
  tube(140, 590, 480, 1); write('queue', 365, 396, INK, 1, 32, 'center', HEAVY);
  letter('SMS', 230, 480, NEG, 1); letter('bill', 374, 480, POS, 1);
  // the front message: a copy is out with the worker, and it only leaves the queue on the ack
  const gone = E(t, LABELS.other.a + 1.5, LABELS.other.a + 2.0);
  letter('email', 518, 480, ACC, (back ? 1 : 0.3) * (1 - gone));
  if (!back) { ctx.beginPath(); ctx.roundRect(456, 442, 124, 76, 9); ctx.setLineDash([8, 7]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(ACC, 0.8); ctx.stroke(); ctx.setLineDash([]); }
  worker(t, 830, 480, 1, dead, 'worker 1');
  if (dead < 1) letter('email', lerp(520, 720, E(t, at(7) + 0.2, at(7) + 0.9)), 480, ACC, 1 - dead, 0.8);
  const w2 = prog(t, at(8) + 2.6, at(8) + 3.0);
  worker(t, 830, 660, w2, 0, 'worker 2');
  if (o > 0) {
    const k = E(t, LABELS.other.a - 0.2, LABELS.other.a + 0.5), ack = E(t, LABELS.other.a + 0.8, LABELS.other.a + 1.5);
    letter('email', lerp(520, 715, k), lerp(480, 660, k), ACC, o * (1 - gone), 0.8);
    if (ack > 0 && ack < 1) chip('ack', lerp(780, 520, ack), lerp(660, 540, ack), POS, 1, 30);
  }
  write(LABELS.dies.text, 540, CAP_Y, NEG, shown(t, LABELS.dies), 38);
  write(LABELS.still.text, 540, CAP_Y, ACC, shown(t, LABELS.still), 40);
  write(LABELS.other.text, 540, CAP_Y, POS, o, 40);
}

function drawTwice(t) {
  const second = t >= at(10), dead = E(t, at(9) + 1.4, at(9) + 1.9), id = shown(t, LABELS.byId);
  tube(120, 380, 470, 1); letter('email', 300, 470, ACC, 1); write('#57', 170, 470, INK, 1, 32, 'center', HEAVY);
  worker(t, 540, 470, 1, second ? 0 : dead, second ? 'worker 2' : 'worker 1');
  ctx.beginPath(); ctx.roundRect(720, 380, 250, 330, 24); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill(); glowStroke(rgba(LIT, 0.8), 4, 12);      // the customer's inbox
  write('inbox', 845, 416, INK, 0.8, 28);
  const one = E(t, at(9) + 0.5, at(9) + 1.2), two = E(t, at(10) + 0.2, at(10) + 0.9) * (1 - prog(t, LABELS.byId.a, LABELS.byId.a + 0.3));
  if (one > 0) letter('email', lerp(560, 845, one), lerp(470, 496, one), ACC, 1, 1.05);
  if (two > 0) letter('email', lerp(560, 845, two), lerp(470, 606, two), NEG, Math.min(1, two * 2), 1.05);
  if (!second && dead > 0) { arrow(500, 610, 340, 550, NEG, dead, 0.5, 5); cross(392, 569, 15, NEG, dead, 6); write('ack', 540, 622, NEG, dead, 32); }
  if (id > 0) {                                // the list of what has been sent
    chip('#57', 420, 660, ACC, id, 34); arrow(490, 660, 560, 660, INK, id, 1, 4); tick(610, 660, 22, POS, id * pop(t, LABELS.byId.a + 0.4), 8);
  }
  write(LABELS.before.text, 540, CAP_Y, NEG, shown(t, LABELS.before), 40);
  write(LABELS.two.text, 540, CAP_Y, NEG, shown(t, LABELS.two), 42);
  write(LABELS.byId.text, 540, CAP_Y, POS, id, 38);
}

function drawPayment(t) {
  const n = shown(t, LABELS.now), m = 1 - prog(t, LABELS.now.a - 0.3, LABELS.now.a);
  if (m > 0) {
    tube(150, 620, 470, m); letter('SMS', 240, 470, NEG, m); letter('email', 384, 470, ACC, m);
    letter('payment', lerp(120, 528, E(t, at(11) + 0.5, at(11) + 1.3)), 470, NEG, m * prog(t, at(11) + 0.5, at(11) + 0.8));
    chip('thank you!', 820, 470, POS, m * pop(t, at(11) + 1.8), 40);
    const f = shown(t, LABELS.noMoney);
    if (f > 0) { arrow(528, 530, 528, 610, NEG, f, 1, 5); chip('card: declined', 528, 666, NEG, f * pop(t, LABELS.noMoney.a + 0.3), 38); }
    write(LABELS.payQ.text, 540, CAP_Y, INK, shown(t, LABELS.payQ), 38);
    write(LABELS.noMoney.text, 540, CAP_Y, NEG, f, 38);
  }
  // sorted: what the customer must hear now, and what can wait
  const c = shown(t, LABELS.can);
  write(LABELS.now.text, 300, 410, NEG, n, 42, 'center', HEAVY); write(LABELS.can.text, 780, 410, POS, c, 42, 'center', HEAVY);
  ctx.beginPath(); ctx.moveTo(540, 390); ctx.lineTo(540, 770); ctx.setLineDash([8, 10]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.4 * n); ctx.stroke(); ctx.setLineDash([]);
  ['payment', 'stock'].forEach((x, i) => chip(x, 300, 506 + i * 96, NEG, n * pop(t, LABELS.now.a + 0.3 + i * 0.35), 42));
  ['email', 'bill', 'SMS'].forEach((x, i) => letter(x, 780, 506 + i * 100, JOB_HUES[x], c * pop(t, LABELS.can.a + 0.2 + i * 0.3), 1.1));
}

function drawBlame(t) {
  chip(LABELS.testing.text, 540, 450, ACC, shown(t, LABELS.testing), 42);
  const w = shown(t, LABELS.who);
  write(LABELS.who.text, 540, 590, NEG, w, 46, 'center', HEAVY); stopwatch(540, 710, 5, w, NEG, 80);
  const b = shown(t, LABELS.brain);
  if (b <= 0) return;
  write(LABELS.brain.text, 540, 410, NEG, b, 44, 'center', HEAVY);
  tube(140, 940, 580, b, NEG, 130);
  ['2024', '2023', '2022', '2021', '2020'].forEach((y, i) => letter(y, 220 + i * 154, 580, i === 4 ? ACC : LIT, b * pop(t, LABELS.brain.a + 0.4 + i * 0.25), 1.05));      // still working through old news
  write(LABELS.oldNews.text, 540, CAP_Y - 60, INK, shown(t, LABELS.oldNews), 36);
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  const i = shown(t, LABELS.idem), d = shown(t, LABELS.dlq), m = shown(t, LABELS.mujiD);
  letter('email', 250, 490, ACC, i, 0.95); letter('email', 390, 490, ACC, i * pop(t, LABELS.idem.a + 0.4), 0.95);
  arrow(480, 490, 640, 490, INK, i, E(t, LABELS.idem.a + 0.8, LABELS.idem.a + 1.3), 5);
  letter('email', 740, 490, POS, i * pop(t, LABELS.idem.a + 1.3), 0.95); tick(850, 490, 20, POS, i * pop(t, LABELS.idem.a + 1.6), 7);
  write(LABELS.idem.text, 540, 570, INK, i, 32);
  tube(260, 820, 700, d, NEG, 120); write(LABELS.dlq.text, 540, 796, NEG, d, 34, 'center', HEAVY);
  if (d > 0) letter('fail', 350, 700, INK, d * pop(t, LABELS.dlq.a + 0.4), 0.95);
  if (m > 0) { const k = E(t, LABELS.mujiD.a, LABELS.mujiD.a + 0.7); letter(LABELS.mujiD.text, lerp(980, 720, k), 700, NEG, m * Math.min(1, k * 3), 1.15); }
}

const DRAW = { wait: drawWait, chain: drawChain, queue: drawQueue, crash: drawCrash, twice: drawTwice, payment: drawPayment, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Message queue</b> k ho?');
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
  meta: { title: 'Message queue k ho?', topic: 'Message queues', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Message queue k ho?', data: { english: 'What is a message queue?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
