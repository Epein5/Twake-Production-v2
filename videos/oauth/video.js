/* OAuth k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining "Log in with Google": the password
   goes to Google only, and the app gets a token, like a hotel key card, that opens just what its scope
   says, runs out after a while, and can be cancelled without touching the password.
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
   before ends. Muji is sure of himself and wrong twice, Bahun thinks a token opens everything, Sere explains the
   scope and the torch app, Sarki explains the token and loses it once, and Bahun has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, Log in with Google thichda bhitra k hunxa? Malai ta thaha xa.', 'Hey Sere, what happens inside when you press "Log in with Google"? I know, of course.', 1],
  ['sere', 'Hijo naya momo app ma thichis ni, Muji? Tero password kasle payo ta?', 'You pressed it in that new momo app yesterday, didn\'t you, Muji? So who got your password?', 1],
  ['muji', 'Sajilo! App le mero Google password payo, ani aafai login garxa.', 'Easy! The app got my Google password, and it logs in by itself.', 1],
  ['sarki', 'Hoina! Password Google ko page ma matra halxas, app le dekhdaina. Google le app lai token matra dinxa.', 'No! You type the password on Google\'s own page only, the app never sees it. Google just hands the app a token.', 2],
  ['sarki', 'Token hotel ko card jasto ho. Aafno kotha matra kholxa, ani time sakiyepaxi kaam gardaina.', 'A token is like a hotel key card. It opens only its own room, and stops working when its time is up.', 0],
  ['bahun', 'Eutai kura ho! Token paepaxi app le mero Gmail sabai padhxa.', 'It is the same thing! Once it has the token, the app reads all my Gmail.', 1],
  ['sere', 'Padhdaina, Bahun. Token ma scope hunxa: naam ra email matra. Allow garnu aghi tyahi lekheko hunxa.', 'It does not, Bahun. A token has a scope: only the name and email address. It says so right there before you allow it.', 1],
  ['muji', 'Ma ta naheri Allow thichxu. Sere, padhnu parxa ra?', 'I press Allow without looking. Sere, am I supposed to read it?', 1],
  ['sere', 'Parxa ni! Torch app le Gmail ra contact magyo bhane, batti balna Gmail kina chahiyo?', 'Of course! If a torch app asks for your Gmail and contacts, why would it need Gmail to turn on a light?', 1],
  ['muji', 'Oho! Tyaso bhaye aba Google ko password nai ferxu!', 'Oh! In that case I will change my whole Google password!', 1],
  ['sarki', 'Password kina ferne! Google account ma gaera tyo app ko access hatau! Euta card radda, aru sabai jastako tastai!', 'Why change the password! Go to your Google account and remove that app\'s access! One card cancelled, everything else stays as it was!', 2],
  ['muji', 'Ma ta test lidai thiye. App lai password dine kura Sere ko ho.', 'I was only testing you. Giving the app the password was Sere\'s idea.', 1],
  ['sere', 'Mero? Tero password ta tole bhari lai thaha xa: muji123!', 'Mine? The whole neighbourhood knows your password: muji123!', 1],
  ['bahun', 'Interview tip: OAuth access dine kura ho, login chai OpenID Connect le thapxa. App le paila code pauxa, ani token. Muji lai kunai scope nadinu!', 'Interview tip: OAuth is about giving access; OpenID Connect adds the login. The app first gets a code, then the token. As for Muji, give him no scope at all!', 1],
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
   The apps are made up, and the pages are diagrams, not copies of anybody's real screens. */
const SCENES = {
  button: [T0, at(4)],                         // the button, and the question: who got the password?
  wrong: [at(4), at(5)],                       // Muji's picture: the app holds his password
  flow: [at(5), at(6)],                        // the password goes to Google only; the app gets a token
  card: [at(6), at(7)],                        // the token as a hotel card: its own door, for a while
  scope: [at(7), at(9)],                       // not the whole Gmail: just what the scope says
  torch: [at(9), at(11)],                      // Allow without reading, and a torch that wants Gmail
  revoke: [at(11), at(13)],                    // cancel one card, not the password
  blame: [at(13), at(15)],                     // Muji's "only testing", and his famous password
  tip: [at(15), DURATION],                     // the interview tip
};
const DOORS = ['naam', 'email', 'Gmail', 'Photos', 'Drive'];
const LABELS = {
  app: { a: T0 + 0.4, b: at(4), text: 'Momo app', english: 'The momo app' },
  login: { a: T0 + 0.9, b: at(4), text: 'Log in with Google', english: 'Log in with Google' },
  whoGot: { a: at(3) + 2.6, b: at(4), text: 'password kasle payo?', english: 'Who got the password?' },
  gave: { a: at(4) + 0.4, b: at(5), text: 'password app lai?', english: 'The password to the app?' },
  you: { a: at(5) + 0.2, b: at(6), text: 'Muji', english: 'You (Muji)' },
  google: { a: at(5) + 0.2, b: at(6), text: 'Google', english: 'Google' },
  theApp: { a: at(5) + 0.2, b: at(6), text: 'Momo app', english: 'The app' },
  onlyG: { a: at(5) + 1.2, b: at(5) + 4.4, text: 'password: Google lai matra', english: 'The password: to Google only' },
  tokenTo: { a: at(5) + 4.6, b: at(6), text: 'app lai: token', english: 'To the app: a token' },
  cardL: { a: at(6) + 0.3, b: at(7), text: 'token = hotel ko card', english: 'A token is a hotel key card' },
  expires: { a: at(6) + 4.0, b: at(7), text: 'time sakiyo', english: 'Time is up' },
  allOpen: { a: at(7) + 0.4, b: at(8), text: 'sabai khulyo?', english: 'Everything open?' },
  scopeL: { a: at(8) + 0.4, b: at(9), text: 'scope: naam, email', english: 'Scope: name, email address' },
  rest: { a: at(8) + 3.4, b: at(9), text: 'aru sabai banda', english: 'Everything else stays shut' },
  torchApp: { a: at(9) + 0.3, b: at(11), text: 'Torch app', english: 'A torch app' },
  allow: { a: at(9) + 0.8, b: at(11), text: 'Allow', english: 'Allow' },
  noLook: { a: at(9) + 2.6, b: at(10), text: 'naheri Allow!', english: 'Allow, without looking!' },
  why: { a: at(10) + 2.4, b: at(11), text: 'batti balna Gmail?', english: 'Gmail, to turn on a light?' },
  change: { a: at(11) + 0.4, b: at(12), text: 'password nai ferne?', english: 'Change the whole password?' },
  remove: { a: at(12) + 1.0, b: at(13), text: 'access hatau', english: 'Remove access' },
  others: { a: at(12) + 4.4, b: at(13), text: 'aru jastako tastai', english: 'The rest stay as they were' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  who: { a: at(13) + 2.4, b: at(14), text: '"app le password payo" - Muji', english: '"The app got my password" - Muji' },
  secret: { a: at(14) + 0.6, b: at(15), text: 'muji123', english: 'muji123' },
  known: { a: at(14) + 2.4, b: at(15), text: 'tole bhari lai thaha', english: 'The whole neighbourhood knows' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  access: { a: at(15) + 1.2, b: DURATION, text: 'OAuth = access', english: 'OAuth is access' },
  oidc: { a: at(15) + 3.2, b: DURATION, text: 'OpenID Connect = login', english: 'OpenID Connect is login' },
  code: { a: at(15) + 5.4, b: DURATION, text: 'code', english: 'A code' },
  token: { a: at(15) + 6.4, b: DURATION, text: 'token', english: 'Then the token' },
  noScope: { a: at(15) + 8.4, b: DURATION, text: 'Muji ko scope: 0', english: 'Muji\'s scope: none' },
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

/* the password: a key */
function key(x, y, s, color, a, turn = 0) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(s, s);
  ctx.beginPath(); ctx.arc(-26, 0, 17, 0, TAU); ctx.moveTo(-9, 0); ctx.lineTo(42, 0); ctx.moveTo(26, 0); ctx.lineTo(26, 15); ctx.moveTo(39, 0); ctx.lineTo(39, 15);
  glowStroke(rgba(color, 1), 9, 14); ctx.restore();
}
/* a token: a hotel card with a stripe. dead: greyed and struck through */
function card(x, y, s, color, a, text = 'token', dead = 0) {
  if (a <= 0) return;
  const c = dead > 0.5 ? INK : color;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a) * (1 - 0.45 * dead); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(-0.06);
  ctx.beginPath(); ctx.roundRect(-66, -42, 132, 84, 12); ctx.fillStyle = rgba(PANEL, 0.97); ctx.fill(); ctx.fillStyle = rgba(c, 0.2); ctx.fill(); glowStroke(rgba(c, 0.95), 4, 12);
  ctx.fillStyle = rgba(c, 0.75); ctx.fillRect(-66, -26, 132, 15); write(text, 0, 16, INK, 1, 28, 'center', HEAVY);
  ctx.restore();
  if (dead > 0) cross(x, y, 34 * s, NEG, dead * Math.min(1, a), 8 * s);
}
/* a door, `open` from 0 to 1: what is behind it lights up as it swings */
function door(x, y, text, open, a, color = POS) {
  if (a <= 0) return;
  const w = 120, h = 210;
  ctx.beginPath(); ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fillStyle = rgba(open > 0 ? color : PANEL, open > 0 ? 0.55 * open * a : 0.9 * a); ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = rgba(open > 0.3 ? color : INK, (open > 0.3 ? 0.95 : 0.5) * a); ctx.stroke();
  const p = w * (1 - 0.72 * open), sk = 20 * open;
  ctx.beginPath(); ctx.moveTo(x - w / 2, y - h / 2); ctx.lineTo(x - w / 2 + p, y - h / 2 + sk); ctx.lineTo(x - w / 2 + p, y + h / 2 + sk * 0.6); ctx.lineTo(x - w / 2, y + h / 2); ctx.closePath();
  ctx.fillStyle = rgba(PANEL, 0.97 * a); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(open > 0.3 ? color : INK, 0.6 * a); ctx.stroke();
  ctx.beginPath(); ctx.arc(x - w / 2 + p - 15, y + 12, 6, 0, TAU); ctx.fillStyle = rgba(open > 0.3 ? color : INK, 0.9 * a); ctx.fill();
  write(text, x, y + h / 2 + 34, open > 0.3 ? color : INK, a * (open > 0.3 ? 1 : 0.7), 30, 'center', HEAVY);
}
const DX = i => 180 + i * 180;
function panel(x, y, w, h, color, a) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 24); ctx.fillStyle = rgba(PANEL, 0.95 * a); ctx.fill(); glowStroke(rgba(color, 0.85 * a), 4, 12);
}
function tap(x, y, k, a) {                     // a finger pressing: a ring that opens
  if (k <= 0 || k >= 1 || a <= 0) return;
  ctx.beginPath(); ctx.arc(x, y, 14 + 56 * k, 0, TAU); ctx.lineWidth = 6; ctx.strokeStyle = rgba(INK, a * (1 - k)); ctx.stroke();
}

function drawButton(t) {
  const a = shown(t, LABELS.app), b = shown(t, LABELS.login), q = shown(t, LABELS.whoGot);
  panel(300, 370, 480, 380, LIT, a);
  write(LABELS.app.text, 540, 430, INK, a, 42, 'center', HEAVY);
  const cyc = ((t - LABELS.login.a - 1) % 2.6) / 0.7, press = t > LABELS.login.a + 1 && cyc < 0.3 ? 0.96 : 1;
  ctx.save(); ctx.translate(540, 570); ctx.scale(press, press); chip(LABELS.login.text, 0, 0, POS, b * pop(t, LABELS.login.a), 38); ctx.restore();
  if (t > LABELS.login.a + 1) tap(540, 570, cyc, b);
  key(500, 684, 0.9, ACC, q * pop(t, LABELS.whoGot.a)); write('?', 580, 684, ACC, q, 60, 'center', HEAVY);
  write(LABELS.whoGot.text, 540, CAP_Y, ACC, q, 40);
}

function drawWrong(t) {
  const k = E(t, at(4) + 0.6, at(4) + 1.8), g = E(t, at(4) + 2.8, at(4) + 4.0);
  node('Muji', 180, 540, LIT, 1, 38, 170); node('Momo app', 540, 540, NEG, 1, 38, 250); node('Google', 900, 540, POS, 1, 38, 170);
  key(lerp(lerp(180, 540, k), 900, g), 640 - 60 * Math.sin((g > 0 ? g : k) * Math.PI), 1.2, ACC, prog(t, at(4) + 0.4, at(4) + 0.7));
  write(LABELS.gave.text, 540, CAP_Y, NEG, shown(t, LABELS.gave), 40);
}

function drawFlow(t) {
  const a = shown(t, LABELS.you), k = E(t, LABELS.onlyG.a + 0.3, LABELS.onlyG.a + 1.4), c = E(t, LABELS.tokenTo.a + 0.2, LABELS.tokenTo.a + 1.3);
  // Google above, Muji and the app below: the password only ever travels on the left side
  arrow(262, 640, 440, 470, INK, 0.45 * a, 1, 4); arrow(640, 470, 800, 640, INK, 0.45 * a * prog(t, LABELS.tokenTo.a - 0.2, LABELS.tokenTo.a + 0.2), 1, 4);
  ctx.beginPath(); ctx.moveTo(300, 690); ctx.lineTo(720, 690); ctx.setLineDash([10, 12]); ctx.lineWidth = 4; ctx.strokeStyle = rgba(NEG, 0.7 * a); ctx.stroke(); ctx.setLineDash([]);
  key(480, 726, 0.7, INK, a * 0.6); cross(510, 690, 24, NEG, a * pop(t, LABELS.onlyG.a + 1.6), 8);
  node(LABELS.google.text, 540, 430, POS, a, 42, 230); node(LABELS.you.text, 190, 690, LIT, a, 38, 180); node(LABELS.theApp.text, 860, 690, ACC, a, 36, 240);
  key(lerp(240, 390, k), lerp(600, 490, k), 1, ACC, shown(t, { a: LABELS.onlyG.a, b: LABELS.onlyG.a + 1.9 }));
  if (c > 0) card(lerp(600, 860, c), lerp(470, 590, c), 1, ACC, Math.min(1, c * 3));
  write(LABELS.onlyG.text, 540, CAP_Y + 4, POS, shown(t, LABELS.onlyG), 38); write(LABELS.tokenTo.text, 540, CAP_Y + 4, ACC, shown(t, LABELS.tokenTo), 40);
}

function drawCard(t) {
  const a = shown(t, LABELS.cardL), go = E(t, at(6) + 1.0, at(6) + 1.7), dead = E(t, LABELS.expires.a - 0.2, LABELS.expires.a + 0.3), open = E(t, at(6) + 1.8, at(6) + 2.3) * (1 - dead);
  ['101', '102', '103', '104', '105'].forEach((n, i) => door(DX(i), 484, n, i === 1 ? open : 0, a));
  card(lerp(540, DX(1), go), lerp(760, 716, go), 1, ACC, a * prog(t, at(6) + 0.4, at(6) + 0.8), '102', dead);
  // its time running out
  const left = 1 - prog(t, at(6) + 0.6, LABELS.expires.a);
  ctx.beginPath(); ctx.arc(860, 722, 40, 0, TAU); ctx.lineWidth = 9; ctx.strokeStyle = rgba(INK, 0.2 * a); ctx.stroke();
  if (left > 0) { ctx.beginPath(); ctx.arc(860, 722, 40, -TAU / 4, -TAU / 4 + TAU * left); glowStroke(rgba(ACC, a), 9, 10); }
  write(`${Math.ceil(left * 60)} min`, 740, 722, dead > 0 ? NEG : INK, a, 36, 'center', HEAVY);
  write(LABELS.cardL.text, 540, CAP_Y + 8, ACC, a * (1 - shown(t, LABELS.expires)), 38); write(LABELS.expires.text, 540, CAP_Y + 8, NEG, shown(t, LABELS.expires), 40);
}

function drawScope(t) {
  const all = E(t, at(7) + 0.8, at(7) + 1.8) * (1 - E(t, at(8) + 0.1, at(8) + 0.7)), s = E(t, at(8) + 1.0, at(8) + 1.6);
  DOORS.forEach((d, i) => door(DX(i), 500, d, Math.max(all, i < 2 ? s : 0), 1, all > 0.05 ? NEG : POS));
  const r = shown(t, LABELS.rest);
  for (let i = 2; i < 5; i++) cross(DX(i), 500, 30, NEG, r * pop(t, LABELS.rest.a + (i - 2) * 0.25), 8);
  card(540, 726, 1, ACC, 1);
  write(LABELS.allOpen.text, 540, CAP_Y + 4, NEG, shown(t, LABELS.allOpen), 40);
  write(LABELS.scopeL.text, 540, CAP_Y + 4, POS, shown(t, LABELS.scopeL) * (1 - r), 40); write(LABELS.rest.text, 540, CAP_Y + 4, INK, r, 40);
}

function drawTorch(t) {
  const a = shown(t, LABELS.torchApp), w = shown(t, LABELS.why), late = t > at(10);
  panel(270, 364, 540, 420, late ? NEG : LIT, a);
  write(LABELS.torchApp.text, 540, 412, INK, a, 40, 'center', HEAVY);
  ['batti', 'Gmail', 'contact', 'photo'].forEach((x, i) => {      // what it asks for: the last three make no sense
    const y = 480 + i * 56, odd = i > 0, k = pop(t, at(9) + 0.7 + i * 0.15), warn = odd ? prog(t, at(10) + 0.5 + i * 0.35, at(10) + 0.8 + i * 0.35) : 0;
    write(x, 380, y, warn > 0 ? NEG : INK, a * Math.min(1, k), 34, 'left', HEAVY);
    if (warn > 0) write('kina?', 650, y, NEG, a * warn, 32); else if (!odd && late) tick(690, y, 14, POS, a, 6);
  });
  const cyc = ((t - at(9) - 1.6) % 0.9) / 0.6;
  ctx.save(); ctx.translate(540, 726); if (!late && cyc > 0 && cyc < 0.35) ctx.scale(0.94, 0.94); chip(LABELS.allow.text, 0, 0, late ? INK : POS, shown(t, LABELS.allow), 36); ctx.restore();
  if (!late && t > at(9) + 1.6) tap(540, 726, cyc, a);
  write(LABELS.noLook.text, 540, CAP_Y + 8, INK, shown(t, LABELS.noLook), 40); write(LABELS.why.text, 540, CAP_Y + 8, NEG, w, 40);
}

function drawRevoke(t) {
  const c = shown(t, LABELS.change), r = shown(t, LABELS.remove), dead = E(t, LABELS.remove.a + 1.0, LABELS.remove.a + 1.5), o = shown(t, LABELS.others);
  if (c > 0) {                                 // a new key, for one bad card
    const k = E(t, LABELS.change.a + 1.0, LABELS.change.a + 1.8);
    key(330, 560, 2.2, ACC, c * (1 - 0.6 * k)); arrow(470, 560, 610, 560, INK, c, k, 6); key(760, 560, 2.2, POS, c * k); write('?', 540, 470, INK, c, 70, 'center', HEAVY);
    write(LABELS.change.text, 540, CAP_Y, INK, c, 40);
  }
  const m = prog(t, at(12) + 0.1, at(12) + 0.4);
  [['Momo app', POS], ['Torch app', NEG], ['Ludo', LIT]].forEach(([n, col], i) => {
    const y = 430 + i * 130, bad = i === 1;
    if (m <= 0) return;
    ctx.beginPath(); ctx.roundRect(150, y - 52, 780, 104, 18); ctx.fillStyle = rgba(PANEL, 0.9 * m); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = rgba(bad ? NEG : INK, (bad ? 0.9 : 0.35) * m); ctx.stroke();
    card(250, y, 0.78, col, m, 'token', bad ? dead : 0); write(n, 350, y, INK, m * (bad ? 1 - 0.5 * dead : 1), 38, 'left', HEAVY);
    if (bad) { chip(LABELS.remove.text, 780, y, NEG, r * (1 - 0.5 * dead), 28); tap(780, y, prog(t, LABELS.remove.a + 0.7, LABELS.remove.a + 1.3), r); }
    else tick(850, y, 22, POS, o * pop(t, LABELS.others.a + i * 0.15), 8);
  });
  write(LABELS.others.text, 540, CAP_Y, POS, o, 40);
}

function drawBlame(t) {
  chip(LABELS.testing.text, 540, 460, ACC, shown(t, LABELS.testing), 42);
  write(LABELS.who.text, 540, 640, NEG, shown(t, LABELS.who), 38, 'center', HEAVY);
  const s = shown(t, LABELS.secret), n = shown(t, LABELS.known);
  ctx.beginPath(); ctx.roundRect(290, 480, 500, 120, 20); ctx.fillStyle = rgba(PANEL, 0.95 * s); ctx.fill(); if (s > 0) glowStroke(rgba(NEG, 0.9 * s), 5, 14);
  const hide = prog(t, LABELS.secret.a + 0.7, LABELS.secret.a + 1.0);
  write(hide < 1 ? '* * * * * * *' : LABELS.secret.text, 540, 542, NEG, s, 62, 'center', HEAVY);
  ['Sere', 'Sarki', 'Bahun', 'pasale', 'bus ko khalasi'].forEach((x, i) => write(x, [230, 420, 620, 850, 540][i], i < 4 ? 680 : 740, INK, n * prog(t, LABELS.known.a + i * 0.25, LABELS.known.a + 0.3 + i * 0.25), 34, 'center', HEAVY));
  write(LABELS.known.text, 540, CAP_Y + 6, NEG, n, 38);
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  chip(LABELS.access.text, 540, 476, POS, shown(t, LABELS.access) * pop(t, LABELS.access.a), 40);
  chip(LABELS.oidc.text, 540, 566, LIT, shown(t, LABELS.oidc) * pop(t, LABELS.oidc.a), 40);
  const c = shown(t, LABELS.code), k = shown(t, LABELS.token);
  chip(LABELS.code.text, 390, 668, INK, c * pop(t, LABELS.code.a), 40); arrow(470, 668, 590, 668, INK, k, E(t, LABELS.token.a - 0.4, LABELS.token.a), 5);
  card(690, 668, 0.85, ACC, k * pop(t, LABELS.token.a));
  const z = shown(t, LABELS.noScope);
  write(LABELS.noScope.text, 540, 784, NEG, z * Math.min(1, pop(t, LABELS.noScope.a)), 54, 'center', HEAVY);
}

const DRAW = { button: drawButton, wrong: drawWrong, flow: drawFlow, card: drawCard, scope: drawScope, torch: drawTorch, revoke: drawRevoke, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>OAuth</b> k ho?');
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
  meta: { title: 'OAuth k ho?', topic: 'OAuth login', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'OAuth k ho?', data: { english: 'What is OAuth?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
