/* Load Balancer k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining load balancers: not one huge server
   that fills up and takes everything down with it, but many small servers behind a balancer that shares
   out the requests (in turn, or to the least busy) and skips a dead one after its health check fails.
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
   before ends. Muji is sure of himself and wrong twice, Sere answers him with a sneer, Bahun brings
   his own wrong idea, Sarki puts each one right and loses it once, and Sere has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, Daraz ko sale ma site kina down hunxa? Malai ta thaha xa.', 'Hey Sere, why does the Daraz site go down in a sale? I know, of course.', 1],
  ['sere', 'Ekai choti lakhau request aauxa. Muji sanga solution xa re, bhan ta Muji.', 'Lakhs of requests come in at once. Muji has a solution, apparently: tell us, Muji.', 1],
  ['muji', 'Sajilo! Euta ekdam thulo server kin, sabai traffic tesai ma.', 'Easy! Buy one huge server and put all the traffic on it.', 1],
  ['sarki', 'Hoina! Jati thulo server kine ni ek din bharinxa, ani tyo maryo vane sabai banda.', 'No! However big a server you buy, one day it fills up, and if it dies everything stops.', 2],
  ['sarki', 'Tesaile dherai sana server rakhxa, aghi load balancer basxa. Usle request bandxa.', 'That is why you keep many small servers with a load balancer in front. It shares out the requests.', 0],
  ['muji', 'Bandna ta sajilo, sabai request pahilo server lai di. Sere, thik xa ni?', 'Sharing is easy: give every request to the first server. Sere, that\'s right, isn\'t it?', 1],
  ['sere', 'Ekdam thik. Pahilo server lai sabai kaam, aru server chai chiya khanxan.', 'Perfect. All the work for the first server, and the others sit drinking tea.', 1],
  ['sarki', 'Hoina! Round robin ma palo palo dinxa: ek, dui, tin, feri ek. Kam busy server lai dine tarika ni xa.', 'No! Round robin gives them out in turn: one, two, three, then one again. There is also a way that gives each request to the least busy server.', 1],
  ['bahun', 'Ani euta server maryo vane balancer le tesai lai pathairakhxa, site down.', 'And if one server dies, the balancer keeps sending to it, and the site goes down.', 1],
  ['sarki', 'K bakwas! Balancer le har server ko health check garxa. Jawaf nadine server lai chhodera arulai pathauxa! Euta marda ni site chalirakhxa!', 'What rubbish! The balancer health-checks every server. It skips the one that does not answer and sends to the others! One dies and the site keeps running!', 2],
  ['sere', 'Muji ko euta thulo server yaad xa? Muji jastai: euta matra dimag, tyo ni down.', 'Remember Muji\'s one huge server? Just like Muji: only one brain, and that one is down too.', 1],
  ['muji', 'Ma ta test lidai thiye. Thulo server wala idea Sarki ko ho.', 'I was only testing you. The huge-server idea was Sarki\'s.', 1],
  ['bahun', 'Sarki lai kina? Afu ta health check fail vako server, kasaile request nai pathaudaina!', 'Why Sarki? You are a server that failed its health check: nobody sends you any requests!', 1],
  ['sere', 'Interview tip: horizontal scaling, load balancer, health check, ani single point of failure hatau. Muji, tero dimag nai single point of failure ho.', 'Interview tip: scale horizontally, use a load balancer and health checks, and remove single points of failure. Muji, your head is a single point of failure.', 1],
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
   The counts are examples. */
const SCENES = {
  rush: [T0, at(4)],                           // a sale: lakhs of requests at once, and the site goes down
  big: [at(4), at(5)],                         // Muji's idea: one huge server
  fill: [at(5), at(6)],                        // however big, it fills up; if it dies, everything stops
  lb: [at(6), at(7)],                          // many small servers with a load balancer in front
  first: [at(7), at(9)],                       // everything to the first server, the rest drinking tea
  rr: [at(9), at(10)],                         // round robin: in turn; or to the least busy
  dead: [at(10), at(12)],                      // a server dies: health checks, and the balancer skips it
  blame: [at(12), at(15)],                     // Muji's one brain, his "only testing", and whose idea it was
  tip: [at(15), DURATION],                     // the interview tip
};
const N = 4, SX = i => 240 + i * 200, SY = 640, LBP = [540, 470];
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'sale ma site kina down?', english: 'Why does the site go down in a sale?' },
  sale: { a: at(3) + 0.3, b: at(4), text: 'SALE!', english: 'Sale!' },
  lakhs: { a: at(3) + 1.0, b: at(4), text: 'lakhau request', english: 'Lakhs of requests' },
  down: { a: at(3) + 4.4, b: at(4), text: 'DOWN', english: 'Down' },
  huge: { a: at(4) + 0.4, b: at(5) + 0.3, text: 'euta thulo server?', english: 'One huge server?' },
  bigS: { a: at(4) + 0.4, b: at(6), text: 'SERVER', english: 'The huge server' },
  full: { a: at(5) + 1.0, b: at(6), text: 'CPU 100%', english: 'CPU at 100%' },
  dies: { a: at(5) + 4.4, b: at(6), text: 'tyo maryo = sabai banda', english: 'If it dies, everything stops' },
  lbL: { a: at(6) + 0.4, b: at(12), text: 'LOAD BALANCER', english: 'Load balancer' },
  many: { a: at(6) + 0.6, b: at(7), text: 'dherai sana server', english: 'Many small servers' },
  shares: { a: at(6) + 2.4, b: at(7), text: 'balancer le request bandxa', english: 'The balancer shares out the requests' },
  allFirst: { a: at(7) + 0.4, b: at(9), text: 'sabai request pahilo lai?', english: 'Every request to the first one?' },
  tea: { a: at(8) + 1.6, b: at(9), text: 'chiya', english: 'Tea break' },
  rrL: { a: at(9) + 0.4, b: at(10), text: 'round robin: palo palo', english: 'Round robin: in turn' },
  least: { a: at(9) + 5.6, b: at(10), text: 'kam busy lai: least connections', english: 'To the least busy one: least connections' },
  died: { a: at(10) + 0.6, b: at(12), text: 'server 3 maryo', english: 'Server 3 died' },
  stillQ: { a: at(10) + 1.6, b: at(11) + 0.3, text: 'mareko lai pathairakhxa?', english: 'Keeps sending to the dead one?' },
  health: { a: at(11) + 1.0, b: at(12), text: 'health check', english: 'Health check' },
  skip: { a: at(11) + 3.2, b: at(12), text: 'jawaf nadine lai chhod', english: 'Skip the one that does not answer' },
  up: { a: at(11) + 6.0, b: at(12), text: 'site chalirakhxa', english: 'The site keeps running' },
  brain: { a: at(12) + 0.4, b: at(15), text: 'Muji ko dimag', english: 'Muji\'s brain' },
  oneDown: { a: at(12) + 3.2, b: at(15), text: 'euta matra, tyo ni down', english: 'Only one, and it is down' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(13) + 2.2, b: at(15), text: 'thulo server idea: Sarki ko?', english: 'The huge-server idea: Sarki\'s?' },
  muji: { a: at(14) + 0.6, b: at(15), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  t1: { a: at(15) + 1.4, b: DURATION, text: 'horizontal scaling', english: 'Horizontal scaling' },
  t2: { a: at(15) + 2.2, b: DURATION, text: 'load balancer', english: 'Load balancer' },
  t3: { a: at(15) + 3.0, b: DURATION, text: 'health check', english: 'Health check' },
  t4: { a: at(15) + 3.8, b: DURATION, text: 'no single point of failure', english: 'No single point of failure' },
  spof: { a: at(15) + 7.2, b: DURATION, text: 'Muji ko dimag = single point of failure', english: 'Muji\'s head = a single point of failure' },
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

/* A server: a box with three slots and a light; red when overloaded or dead, grey when skipped. */
function server(x, y, a, { w = 140, h = 110, label = '', state = 'ok', load = 0 } = {}) {
  if (a <= 0) return;
  const c = state === 'dead' ? NEG : state === 'hot' ? NEG : state === 'idle' ? LIT : POS;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a) * (state === 'dead' ? 0.6 : 1);
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 12); ctx.fillStyle = rgba(PANEL, 0.94); ctx.fill(); glowStroke(rgba(c, 0.9), 3, 10);
  for (let r = 0; r < 3; r++) { ctx.beginPath(); ctx.roundRect(x - w / 2 + 14, y - h / 2 + 16 + r * (h - 32) / 3, w - 44, (h - 32) / 3 - 8, 4); ctx.fillStyle = rgba(INK, 0.25); ctx.fill(); }
  ctx.beginPath(); ctx.arc(x + w / 2 - 16, y - h / 2 + 18, 6, 0, TAU); ctx.fillStyle = rgba(c, 0.95); ctx.fill();
  if (load > 0) { ctx.beginPath(); ctx.roundRect(x - w / 2 + 10, y + h / 2 - 14, (w - 20) * Math.min(1, load), 6, 3); ctx.fillStyle = rgba(load > 0.85 ? NEG : ACC, 0.9); ctx.fill(); }
  if (label) write(label, x, y + h / 2 + 24, INK, 0.85, 22);
  ctx.restore();
}
/* Requests: dots flowing from the top of the panel to a target, one every `gap` seconds, in a lane. */
function flow(t, from, to, a, color = ACC, gap = 0.12, travel = 0.9, phase = 0) {
  if (a <= 0) return;
  for (let k = 0; k < Math.ceil(travel / gap); k++) {
    const u = ((t + phase) / travel + k * gap / travel) % 1;
    const x = lerp(from[0], to[0], u), y = lerp(from[1], to[1], u);
    ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fillStyle = rgba(color, a * Math.sin(Math.PI * u)); ctx.fill();
  }
}
function lbBox(a) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  ctx.beginPath(); ctx.roundRect(LBP[0] - 150, LBP[1] - 34, 300, 68, 16); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill(); glowStroke(rgba(ACC, 0.95), 3, 14);
  write(LABELS.lbL.text, LBP[0], LBP[1] + 2, ACC, 1, 26, 'center', HEAVY);
  ctx.restore();
}

function drawRush(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 52, 'center', HEAVY);
  const a = shown(t, LABELS.sale);
  if (a <= 0) return;
  chip(LABELS.sale.text, 540, 384, NEG, pop(t, LABELS.sale.a), 40);
  const down = prog(t, LABELS.down.a, LABELS.down.a + 0.4);
  for (let i = 0; i < 9; i++) flow(t, [140 + i * 100, 430], [540, 600], a * shown(t, LABELS.lakhs), ACC, 0.18, 1.1, i * 0.37);
  server(540, 640, a, { w: 220, h: 130, label: 'daraz.com', state: down > 0 ? 'hot' : 'ok', load: E(t, LABELS.lakhs.a, LABELS.down.a) });
  write(LABELS.lakhs.text, 820, 470, ACC, shown(t, LABELS.lakhs), 30, 'center', HEAVY);
  if (down > 0) chip(LABELS.down.text, 540, 640, NEG, eob(down), 40);
}

function drawBig(t) {
  const a = shown(t, LABELS.bigS);
  const full = E(t, LABELS.full.a, LABELS.full.a + 2.5), dead = prog(t, LABELS.dies.a, LABELS.dies.a + 0.5);
  for (let i = 0; i < 9; i++) flow(t, [140 + i * 100, 400], [540, 600], a * (1 - dead), ACC, 0.16, 1.0, i * 0.29);
  server(540, 620, a, { w: 340 * lerp(0.7, 1, pop(t, LABELS.bigS.a)), h: 220, state: dead > 0 ? 'dead' : full > 0.8 ? 'hot' : 'ok', load: full });
  write(LABELS.bigS.text, 540, 760, INK, 0.9 * a, 26, 'center', HEAVY);
}
function drawFill(t) {
  drawBig(t);
  write(LABELS.full.text, 820, 520, NEG, shown(t, LABELS.full), 32, 'center', HEAVY);
  const dead = pop(t, LABELS.dies.a);
  if (dead > 0) cross(540, 620, 120 * dead, NEG, Math.min(1, dead), 12);
  write(LABELS.dies.text, 540, CAP_Y, NEG, shown(t, LABELS.dies), 38);
}
function drawBigScene(t) {
  drawBig(t);
  write(LABELS.huge.text, 540, CAP_Y, INK, shown(t, LABELS.huge), 40);
}

function drawLb(t) {
  const a = shown(t, LABELS.many);
  lbBox(shown(t, LABELS.lbL));
  flow(t, [540, 380], [540, 436], a, ACC, 0.1, 0.5);
  for (let i = 0; i < N; i++) {
    const k = pop(t, LABELS.many.a + i * 0.2);
    server(SX(i), SY, a * Math.min(1, k), { label: `server ${i + 1}`, load: 0.4 + 0.1 * Math.sin(t * 2 + i) });
    ctx.beginPath(); ctx.moveTo(LBP[0], LBP[1] + 34); ctx.lineTo(SX(i), SY - 55); ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.3 * a); ctx.stroke();
    flow(t, [LBP[0], LBP[1] + 34], [SX(i), SY - 55], a * shown(t, LABELS.shares), ACC, 0.4, 0.8, i * 0.2);
  }
  write(LABELS.many.text, 540, CAP_Y, INK, a * (1 - shown(t, LABELS.shares)), 40);
  write(LABELS.shares.text, 540, CAP_Y, ACC, shown(t, LABELS.shares), 38);
}

function drawFirst(t) {
  const a = shown(t, LABELS.allFirst);
  lbBox(1);
  flow(t, [540, 380], [540, 436], 1, ACC, 0.06, 0.5);
  const hot = E(t, LABELS.allFirst.a, LABELS.allFirst.a + 3);
  for (let i = 0; i < N; i++) {
    ctx.beginPath(); ctx.moveTo(LBP[0], LBP[1] + 34); ctx.lineTo(SX(i), SY - 55); ctx.lineWidth = i ? 2 : 4; ctx.strokeStyle = rgba(i ? INK : NEG, i ? 0.2 : 0.7); ctx.stroke();
    server(SX(i), SY, 1, { label: `server ${i + 1}`, state: i === 0 ? (hot > 0.7 ? 'hot' : 'ok') : 'idle', load: i === 0 ? hot : 0.02 });
    if (i && shown(t, LABELS.tea) > 0) write('☕ ' + LABELS.tea.text, SX(i), SY - 80, LIT, shown(t, LABELS.tea), 22);
  }
  flow(t, [LBP[0], LBP[1] + 34], [SX(0), SY - 55], a, NEG, 0.05, 0.6);
  write(LABELS.allFirst.text, 540, CAP_Y, INK, a, 38);
}

function drawRr(t) {
  const a = shown(t, LABELS.rrL);
  lbBox(1);
  const s = LABELS.rrL.a, n = Math.floor(clamp((t - s) / 0.5, 0, 40));
  for (let i = 0; i < N; i++) {
    ctx.beginPath(); ctx.moveTo(LBP[0], LBP[1] + 34); ctx.lineTo(SX(i), SY - 55); ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.3); ctx.stroke();
    const leastMode = t > LABELS.least.a, load = leastMode ? [0.7, 0.3, 0.8, 0.5][i] : 0.45;
    server(SX(i), SY, 1, { label: `server ${i + 1}`, load, state: leastMode && i === 1 ? 'ok' : 'ok' });
  }
  // request number k goes to server (k mod N): the next one in turn
  const u = ((t - s) % 0.5) / 0.5, k = n, target = t > LABELS.least.a ? 1 : k % N;
  if (a > 0 && t > s) {
    const x = lerp(LBP[0], SX(target), eio(u)), y = lerp(LBP[1] + 34, SY - 55, eio(u));
    ctx.beginPath(); ctx.arc(x, y, 16, 0, TAU); glowFill(rgba(ACC, a), 14);
    write(String(k + 1), x, y + 1, PANEL, a, 18, 'center', HEAVY);
  }
  if (t > LABELS.least.a) write('kam busy', SX(1), SY - 86, POS, shown(t, LABELS.least), 22, 'center', HEAVY);
  write(LABELS.rrL.text, 540, CAP_Y, ACC, a * (1 - shown(t, LABELS.least)), 38);
  write(LABELS.least.text, 540, CAP_Y, POS, shown(t, LABELS.least), 34);
}

function drawDead(t) {
  lbBox(1);
  const died = prog(t, LABELS.died.a, LABELS.died.a + 0.4), checked = t > LABELS.skip.a;
  for (let i = 0; i < N; i++) {
    const dead = i === 2 && died > 0;
    ctx.beginPath(); ctx.moveTo(LBP[0], LBP[1] + 34); ctx.lineTo(SX(i), SY - 55); ctx.lineWidth = 2;
    if (dead && checked) ctx.setLineDash([8, 8]);
    ctx.strokeStyle = rgba(dead ? NEG : INK, dead ? 0.6 : 0.3); ctx.stroke(); ctx.setLineDash([]);
    server(SX(i), SY, 1, { label: `server ${i + 1}`, state: dead ? 'dead' : 'ok', load: dead ? 0 : 0.5 });
    if (dead) cross(SX(i), SY, 40 * died, NEG, died, 8);
    const sendHere = !(dead && checked);
    flow(t, [LBP[0], LBP[1] + 34], [SX(i), SY - 55], sendHere ? 1 : 0, dead && !checked ? NEG : ACC, 0.35, 0.8, i * 0.2);
  }
  const h = shown(t, LABELS.health);
  if (h > 0) for (let i = 0; i < N; i++) {     // a ping to each server, and its answer
    const ok = i !== 2, beat = ((t - LABELS.health.a) * 1.2 + i * 0.15) % 1;
    write(ok ? '♥ ok' : '♥ ?', SX(i) + 50, SY - 86, ok ? POS : NEG, h * (0.5 + 0.5 * Math.sin(Math.PI * beat)), 22, 'center', HEAVY);
  }
  write(LABELS.health.text, 900, 400, POS, h, 26, 'center', HEAVY);
  chip(LABELS.up.text, 180, 400, POS, shown(t, LABELS.up), 24);
  write(LABELS.stillQ.text, 540, CAP_Y, NEG, shown(t, LABELS.stillQ), 38);
  write(LABELS.skip.text, 540, CAP_Y, ACC, shown(t, LABELS.skip), 38);
}

function drawBlame(t) {
  const a = shown(t, LABELS.brain);
  if (a > 0) {                                 // one server, called Muji's brain, down
    server(300, 560, a, { w: 260, h: 180, state: t > LABELS.oneDown.a ? 'dead' : 'ok' });
    write(LABELS.brain.text, 300, 420, INK, a, 28, 'center', HEAVY);
    if (t > LABELS.oneDown.a) cross(300, 560, 70 * pop(t, LABELS.oneDown.a), NEG, a, 10);
    write(LABELS.oneDown.text, 300, 700, NEG, shown(t, LABELS.oneDown), 26);
  }
  chip(LABELS.testing.text, 790, 440, ACC, shown(t, LABELS.testing), 26);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Sarki, and comes back to Muji
    write(LABELS.whose.text, 790, 560, INK, wh, 24);
    const back = E(t, at(14) + 0.2, at(14) + 1.2);
    arrow(790, 600, lerp(720, 860, back), 690, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Sarki', 720, 726, INK, wh * (1 - back) * 0.9, 28);
    cross(720, 726, 34, NEG, wh * pop(t, at(14) + 0.1), 5);
    write(LABELS.muji.text, 860, 726, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [LABELS.t1, LABELS.t2, LABELS.t3, LABELS.t4].forEach((l, i) => {
    const x = i % 2 ? 760 : 320, y = 480 + Math.floor(i / 2) * 90;
    chip(l.text, x, y, i === 3 ? ACC : POS, pop(t, l.a), 26);
  });
  const s = shown(t, LABELS.spof);
  if (s > 0) {
    ctx.beginPath(); ctx.roundRect(170, 670, 740, 84, 18); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * s); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.spof.text, 540, 712, NEG, s, 28, 'center', HEAVY);
  }
}

const DRAW = { rush: drawRush, big: drawBigScene, fill: drawFill, lb: drawLb, first: drawFirst, rr: drawRr, dead: drawDead, blame: drawBlame, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Load Balancer</b> k ho?');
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
  meta: { title: 'Load Balancer k ho?', topic: 'Load balancers', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Load Balancer k ho?', data: { english: 'What is a load balancer?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
