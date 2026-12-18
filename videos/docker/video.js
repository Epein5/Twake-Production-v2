/* Docker k ho?: a two-minute vertical video in the character-duel format, split into two equal halves,
   each the full width. The top half is a diagram explaining Docker containers: not a whole virtual
   machine, but an app and its libraries sharing the host's kernel (so a Linux container needs a Linux
   kernel), one image that runs the same everywhere, and a volume to keep data the container would lose.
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
   before ends. Muji is sure of himself and wrong twice, Sere plays along with "it worked on my machine",
   Bahun brings his own wrong idea, Sarki puts each one right and loses it once, and Sere has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, sabai Docker Docker bhanxan. Yo k ho? Malai ta thaha xa.', 'Hey Sere, everyone keeps saying Docker. What is it? I know, of course.', 1],
  ['sere', 'App lai container ma pack garne tool. Muji lai thaha xa re, container k ho bhan ta.', 'A tool that packs an app into a container. Muji knows, apparently: tell us what a container is.', 1],
  ['muji', 'Sajilo! Container vaneko pura virtual machine ho, bhitra arkai computer chalxa.', 'Easy! A container is a full virtual machine, with another computer running inside.', 1],
  ['sarki', 'Hoina! VM ma pura OS ra afnai kernel chalxa, tesaile bhari ra dhilo hunxa.', 'No! A VM runs a whole OS with its own kernel, so it is heavy and slow.', 2],
  ['sarki', 'Container le host ko kernel share garxa, app ra library matra pack garxa. Second mai chalxa.', 'A container shares the host\'s kernel and packs only the app and its libraries. It starts in a second.', 0],
  ['muji', 'Tyaso vaye Linux ma Windows container ni chalxa hola. Sere, haina?', 'Then a Windows container must run on Linux too. Sere, right?', 1],
  ['sere', 'Ho ni, sabai chalxa. Muji ko app ni mero machine ma ta chalthyo bhanthyo.', 'Sure, everything runs. Muji\'s app also used to say "it worked on my machine".', 1],
  ['sarki', 'Hoina! Kernel share garxa, tesaile Linux container lai Linux kernel chainxa. Tara mero machine ma chalthyo ko upay Docker nai ho: jata ni eutai image.', 'No! It shares the kernel, so a Linux container needs a Linux kernel. But Docker is exactly the cure for "it worked on my machine": the same image everywhere.', 1],
  ['bahun', 'Ma ta database container bhitrai rakhxu, data sadhai basxa ni.', 'I keep my database right inside the container; the data stays forever.', 1],
  ['sarki', 'K bakwas! Container hataye bhitra ko data ni janxa! Data rakhna container bahira volume chainxa. Container ta kagaj ko gilas jastai, chalau ani phal!', 'What rubbish! Remove the container and the data inside goes with it! To keep data you need a volume outside the container. A container is like a paper cup: use it and throw it away!', 2],
  ['sere', 'Muji ko pura computer wala container yaad xa? Muji ko dimag VM jastai, boot huna das minute.', 'Remember Muji\'s whole-computer container? Muji\'s brain is like a VM: ten minutes to boot.', 1],
  ['muji', 'Ma ta test lidai thiye. VM wala kura Sere le sikaeko.', 'I was only testing you. The VM thing was Sere\'s teaching.', 1],
  ['bahun', 'Sere lai kina? Afu ta volume navako container, hijo ko kura aaja yaad xaina!', 'Why Sere? You are a container without a volume: you don\'t remember yesterday today!', 1],
  ['sere', 'Interview tip: image recipe ho, container pakaeko khana. Data volume ma rakh. Muji, tero dimag ko image nai corrupt xa.', 'Interview tip: the image is the recipe, the container is the cooked dish. Keep data in a volume. Muji, the image of your brain is corrupt.', 1],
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
   Sizes and start-up times are typical examples. */
const SCENES = {
  pack: [T0, at(4)],                           // the question, then an app and its libraries packed into a container
  vm: [at(4), at(5)],                          // Muji's idea: a whole computer inside
  stack: [at(5), at(7)],                       // VM against container: what each one carries, its size, how fast it starts
  kernel: [at(7), at(10)],                     // a Windows container on Linux? No: the same kernel. And the same image everywhere
  data: [at(10), at(12)],                      // data inside the container goes with it; a volume keeps it
  blame: [at(12), at(15)],                     // Muji's brain booting, his "only testing", and whose idea it was
  tip: [at(15), DURATION],                     // the interview tip: image and container, and the volume
};
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'Docker = ?', english: 'What is Docker?' },
  app: { a: at(3) + 0.5, b: at(4), text: 'app', english: 'The app' },
  libs: { a: at(3) + 1.0, b: at(4), text: 'library', english: 'Its libraries' },
  boxed: { a: at(3) + 2.4, b: at(4), text: 'CONTAINER', english: 'Packed into a container' },
  whatC: { a: at(3) + 4.4, b: at(4), text: 'container = ?', english: 'What is a container?' },
  fullPc: { a: at(4) + 0.4, b: at(5) + 0.3, text: 'container = pura computer?', english: 'A container = a whole computer?' },
  vmH: { a: at(5) + 0.6, b: at(7), text: 'VM', english: 'Virtual machine' },
  ctH: { a: at(6) + 0.2, b: at(7), text: 'CONTAINER', english: 'Container' },
  guestOS: { a: at(5) + 1.0, b: at(7), text: 'pura OS + kernel', english: 'A whole OS with its own kernel' },
  heavy: { a: at(5) + 3.0, b: at(7), text: 'GB, 1-2 minute', english: 'Gigabytes, one or two minutes to start' },
  shared: { a: at(6) + 0.8, b: at(7), text: 'host ko kernel share', english: 'Shares the host\'s kernel' },
  light: { a: at(6) + 3.4, b: at(7), text: 'MB, 1 second', english: 'Megabytes, a second to start' },
  winQ: { a: at(7) + 0.4, b: at(9) + 4.8, text: 'Linux ma Windows container?', english: 'A Windows container on Linux?' },
  myMachine: { a: at(8) + 0.6, b: at(9) + 3.0, text: '"mero machine ma ta chalthyo"', english: '"It worked on my machine"' },
  needLinux: { a: at(9) + 0.4, b: at(9) + 4.6, text: 'Linux container → Linux kernel', english: 'A Linux container needs a Linux kernel' },
  image: { a: at(9) + 4.8, b: at(10), text: 'IMAGE', english: 'One image' },
  everywhere: { a: at(9) + 5.4, b: at(10), text: 'jata ni eutai image', english: 'The same image everywhere' },
  dbIn: { a: at(10) + 0.4, b: at(11) + 0.3, text: 'data container bhitrai?', english: 'Data inside the container?' },
  removed: { a: at(11) + 0.4, b: at(12), text: 'container hatayo = data gayo', english: 'Container removed = data gone' },
  volume: { a: at(11) + 4.0, b: at(12), text: 'VOLUME', english: 'A volume outside the container' },
  cup: { a: at(11) + 7.0, b: at(12), text: 'kagaj ko gilas: chalau, phal', english: 'A paper cup: use it, throw it away' },
  booting: { a: at(12) + 0.4, b: at(15), text: 'Muji ko dimag: booting…', english: 'Muji\'s brain: booting…' },
  tenMin: { a: at(12) + 4.0, b: at(15), text: '10 minute', english: 'Ten minutes' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(13) + 2.2, b: at(15), text: 'VM idea: Sere ko?', english: 'The VM idea: Sere\'s?' },
  muji: { a: at(14) + 0.6, b: at(15), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  recipe: { a: at(15) + 1.4, b: DURATION, text: 'IMAGE = recipe', english: 'The image is the recipe' },
  dish: { a: at(15) + 2.6, b: DURATION, text: 'CONTAINER = pakaeko khana', english: 'The container is the cooked dish' },
  vol2: { a: at(15) + 4.0, b: DURATION, text: 'data → volume', english: 'Data goes in a volume' },
  corrupt: { a: at(15) + 7.0, b: DURATION, text: 'Muji ko image: corrupt', english: 'Muji\'s image: corrupt' },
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

/* A layer of a stack: a wide box with its name. */
function layer(x, y, w, text, color, a, h = 52, size = 24) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a);
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 10); ctx.fillStyle = rgba(color, 0.18); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(color, 0.9); ctx.stroke();
  write(text, x, y + 1, INK, 1, size, 'center', HEAVY);
  ctx.restore();
}
/* A shipping container: ribbed box with its label. */
function crate(x, y, w, h, a, color = ACC, label = '') {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a);
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 8); ctx.fillStyle = rgba(color, 0.12); ctx.fill(); glowStroke(rgba(color, 0.95), 3, 12);
  for (let i = 1; i < 8; i++) { const xx = x - w / 2 + i * w / 8; ctx.beginPath(); ctx.moveTo(xx, y - h / 2 + 6); ctx.lineTo(xx, y + h / 2 - 6); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(color, 0.3); ctx.stroke(); }
  if (label) write(label, x, y - h / 2 - 22, color, 1, 26, 'center', HEAVY);
  ctx.restore();
}
function monitor(x, y, a, color = LIT, w = 220, h = 150) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a);
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 12); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(color, 0.9), 3, 10);
  ctx.beginPath(); ctx.roundRect(x - 30, y + h / 2, 60, 16, 4); ctx.fillStyle = rgba(color, 0.6); ctx.fill();
  ctx.restore();
}

function drawPack(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 64, 'center', HEAVY);
  const a = shown(t, { a: at(3) + 0.3, b: at(4) });
  if (a <= 0) return;
  const into = E(t, LABELS.boxed.a - 0.6, LABELS.boxed.a + 0.4);
  chip(LABELS.app.text, lerp(260, 470, into), lerp(470, 560, into), POS, pop(t, LABELS.app.a), 30);
  chip(LABELS.libs.text, lerp(260, 640, into), lerp(600, 560, into), LIT, pop(t, LABELS.libs.a), 26);
  crate(560, 560, 420, 170, shown(t, LABELS.boxed) , ACC, LABELS.boxed.text);
  write(LABELS.whatC.text, 540, CAP_Y, INK, shown(t, LABELS.whatC), 40);
}

function drawVm(t) {
  const a = shown(t, LABELS.fullPc);
  crate(540, 580, 520, 300, a, ACC, 'CONTAINER?');
  monitor(540, 570, a * pop(t, LABELS.fullPc.a + 0.4), LIT, 260, 170);
  write('Windows / Linux', 540, 560, INK, a * pop(t, LABELS.fullPc.a + 0.8), 26, 'center', HEAVY);
  write(LABELS.fullPc.text, 540, CAP_Y, INK, a, 38);
}

function drawStack(t) {
  const no = pop(t, at(5) + 0.1) * (1 - prog(t, at(5) + 0.4, at(5) + 0.7));
  if (no > 0) cross(540, 560, 100 * no, NEG, no, 10);
  // left: a VM carries a whole OS of its own; right: containers share one kernel
  const v = shown(t, LABELS.vmH), c = shown(t, LABELS.ctH), L = 290, R = 790, base = 750;
  write(LABELS.vmH.text, L, 380, NEG, v, 32, 'center', HEAVY);
  layer(L, base, 380, 'hardware', INK, v); layer(L, base - 58, 380, 'host OS + hypervisor', INK, v);
  layer(L, base - 116, 380, LABELS.guestOS.text, NEG, v * pop(t, LABELS.guestOS.a), 52, 22);
  layer(L, base - 174, 380, 'library', LIT, v); layer(L, base - 232, 380, 'app', POS, v);
  write(LABELS.heavy.text, L, 460, NEG, shown(t, LABELS.heavy), 26, 'center', HEAVY);
  write(LABELS.ctH.text, R, 380, POS, c, 32, 'center', HEAVY);
  layer(R, base, 380, 'hardware', INK, c); layer(R, base - 58, 380, LABELS.shared.text, POS, c * pop(t, LABELS.shared.a), 52, 22);
  layer(R, base - 116, 380, 'Docker', ACC, c);
  [0, 1].forEach(i => { layer(R - 95 + i * 190, base - 174, 180, 'library', LIT, c, 52, 20); layer(R - 95 + i * 190, base - 232, 180, `app ${i + 1}`, POS, c, 52, 20); });
  write(LABELS.light.text, R, 460, POS, shown(t, LABELS.light), 26, 'center', HEAVY);
}

function drawKernel(t) {
  const q = shown(t, LABELS.winQ);
  if (q > 0) {                                 // a Windows container sitting on a Linux kernel
    layer(540, 700, 520, 'Linux kernel', POS, q);
    crate(540, 590, 300, 110, q, NEG, '');
    write('Windows container', 540, 590, INK, q, 26, 'center', HEAVY);
    const no = pop(t, at(9) + 0.2);
    if (no > 0) cross(540, 590, 70 * no, NEG, q * Math.min(1, no), 10);
    if (t > at(9) + 1.0) write('Linux kernel chainxa', 540, 450, POS, q * prog(t, at(9) + 1.0, at(9) + 1.4), 28, 'center', HEAVY);
  }
  const mm = shown(t, LABELS.myMachine);
  if (mm > 0) chip(LABELS.myMachine.text, 540, 400, LIT, mm, 26);
  write(LABELS.winQ.text, 540, CAP_Y, INK, q * (1 - shown(t, LABELS.needLinux)), 38);
  write(LABELS.needLinux.text, 540, CAP_Y, POS, shown(t, LABELS.needLinux), 36);
  const im = shown(t, LABELS.image);
  if (im > 0) {                                // one image, the same on a laptop, a server and the cloud
    crate(540, 470, 200, 80, im, ACC, '');
    write(LABELS.image.text, 540, 470, ACC, im, 30, 'center', HEAVY);
    ['laptop', 'server', 'cloud'].forEach((w, i) => {
      const x = 240 + i * 300, k = pop(t, LABELS.everywhere.a + i * 0.4);
      arrow(540, 512, x, 610, INK, 0.6 * im * Math.min(1, k), 1, 3);
      monitor(x, 670, im * Math.min(1, k), POS, 180, 100);
      write(w, x, 668, INK, im * Math.min(1, k), 24, 'center', HEAVY);
      tick(x + 70, 610, 14, POS, im * prog(t, LABELS.everywhere.a + 0.6 + i * 0.4, LABELS.everywhere.a + 1.0 + i * 0.4), 5);
    });
    write(LABELS.everywhere.text, 540, CAP_Y, ACC, shown(t, LABELS.everywhere), 38);
  }
}

function drawData(t) {
  const a = shown(t, { a: at(10) + 0.2, b: at(12) }), gone = prog(t, LABELS.removed.a, LABELS.removed.a + 1.4);
  // the container with the database inside it, then thrown away, data and all
  const x = lerp(400, 400, gone), y = lerp(560, 900, eio(gone)), fade = 1 - gone;
  crate(x, y, 360, 200, a * fade, ACC, gone > 0 ? '' : 'CONTAINER');
  if (fade > 0) {
    ctx.save(); ctx.globalAlpha *= a * fade;
    ctx.beginPath(); ctx.ellipse(x, y - 40, 60, 16, 0, 0, TAU); ctx.fillStyle = rgba(LIT, 0.4); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 60, y - 40); ctx.lineTo(x - 60, y + 40); ctx.ellipse(x, y + 40, 60, 16, 0, Math.PI, 0, true); ctx.lineTo(x + 60, y - 40); ctx.lineWidth = 3; ctx.strokeStyle = rgba(LIT, 0.9); ctx.stroke();
    write('data', x, y + 8, INK, 1, 26, 'center', HEAVY);
    ctx.restore();
  }
  write(LABELS.dbIn.text, 540, CAP_Y, INK, shown(t, LABELS.dbIn), 38);
  write(LABELS.removed.text, 540, CAP_Y, NEG, shown(t, LABELS.removed) * (1 - shown(t, LABELS.cup)), 36);
  const v = shown(t, LABELS.volume);
  if (v > 0) {                                 // a new container, with its data in a volume beside it
    crate(330, 560, 300, 160, v, ACC, 'CONTAINER');
    layer(780, 560, 240, LABELS.volume.text, POS, v, 120, 32);
    write('data', 780, 610, INK, 0.8 * v, 22);
    arrow(480, 560, 650, 560, POS, v, E(t, LABELS.volume.a + 0.4, LABELS.volume.a + 1.0), 4);
  }
  write(LABELS.cup.text, 540, CAP_Y, ACC, shown(t, LABELS.cup), 36);
}

function drawBlame(t) {
  const a = shown(t, LABELS.booting);
  if (a > 0) {                                 // Muji's brain, booting like a VM
    monitor(300, 520, a, NEG, 300, 200);
    write(LABELS.booting.text, 300, 500, INK, a, 24, 'center', HEAVY);
    const k = clamp((t - LABELS.booting.a) / 40, 0, 0.12);
    ctx.beginPath(); ctx.roundRect(180, 560, 240, 16, 6); ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.6 * a); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(182, 562, 236 * k, 12, 5); ctx.fillStyle = rgba(NEG, 0.9 * a); ctx.fill();
    write(LABELS.tenMin.text, 300, 690, NEG, shown(t, LABELS.tenMin), 28, 'center', HEAVY);
  }
  chip(LABELS.testing.text, 790, 440, ACC, shown(t, LABELS.testing), 26);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Sere, and comes back to Muji
    write(LABELS.whose.text, 790, 560, INK, wh, 26);
    const back = E(t, at(14) + 0.2, at(14) + 1.2);
    arrow(790, 600, lerp(720, 860, back), 690, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Sere', 720, 726, INK, wh * (1 - back) * 0.9, 28);
    cross(720, 726, 30, NEG, wh * pop(t, at(14) + 0.1), 5);
    write(LABELS.muji.text, 860, 726, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  chip(LABELS.recipe.text, 280, 490, LIT, pop(t, LABELS.recipe.a), 28);
  arrow(440, 490, 560, 490, INK, 0.7, E(t, LABELS.dish.a - 0.4, LABELS.dish.a), 3);
  chip(LABELS.dish.text, 780, 490, POS, pop(t, LABELS.dish.a), 26);
  chip(LABELS.vol2.text, 540, 590, ACC, pop(t, LABELS.vol2.a), 28);
  const c = shown(t, LABELS.corrupt);
  if (c > 0) {
    ctx.beginPath(); ctx.roundRect(290, 670, 500, 84, 18); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * c); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.corrupt.text, 540, 712, NEG, c, 30, 'center', HEAVY);
  }
}

const DRAW = { pack: drawPack, vm: drawVm, stack: drawStack, kernel: drawKernel, data: drawData, blame: drawBlame, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>Docker</b> k ho?');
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
  meta: { title: 'Docker k ho?', topic: 'Docker containers', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Docker k ho?', data: { english: 'What is Docker?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
