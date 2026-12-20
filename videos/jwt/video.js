/* JWT k ho?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining JSON Web Tokens: the token is
   only base64, so anyone can read it; its signature, made with the server's secret key, proves
   nobody changed it, so a forged "admin" or an "alg: none" token is rejected.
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
   before ends. Muji is sure of himself and wrong twice, Sere catches Muji's forged "admin",
   Bahun brings his own wrong idea, Sarki puts each one right and loses it once, and Sere has the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, JWT k ho? Login garda aauxa, malai ta thaha xa.', 'Hey Sere, what is a JWT? It shows up when you log in, and I know all about it.', 1],
  ['sere', 'Login pachhi server le dine token ho. Muji lai thaha xa re, bhitra k hunxa bhan ta Muji.', 'It is the token the server gives you after login. Muji knows, apparently: tell us what is inside, Muji.', 1],
  ['muji', 'Sajilo! JWT encrypted hunxa, kasaile padhna sakdaina. Tesaile password pani bhitrai rakhxu.', 'Easy! A JWT is encrypted, nobody can read it. So I keep the password inside it too.', 1],
  ['sarki', 'Hoina! JWT encrypted hudaina, base64 matra ho. Jasle paye ni decode garera padhna sakxa.', 'No! A JWT is not encrypted, it is only base64. Whoever gets it can decode it and read it.', 2],
  ['sarki', 'Tin bhag hunxa: header, payload ra signature. Payload ma password rakhis bhane sabai le dekhxa.', 'It has three parts: header, payload and signature. Put the password in the payload and everyone sees it.', 0],
  ['muji', 'Padhna sakxa bhane? Sere, ta tyo signature chai k ko lagi?', 'Anyone can read it? Sere, then what is that signature for?', 1],
  ['sere', 'Signature le token kasaile badleko xaina bhanera praman garxa. Muji le admin true lekhyo bhane samatinxa.', 'The signature proves nobody has changed the token. Even if Muji writes admin: true, he gets caught.', 1],
  ['sarki', 'Tei ho. Server ko secret key le sign garxa. Payload ma ek akshar badlyo bhane signature mildaina, token reject.', 'Exactly. The server signs it with its secret key. Change one letter of the payload and the signature no longer matches: token rejected.', 1],
  ['bahun', 'Tyo ta sajilo. Signature nai hataidiye bhayo ni, alg none lekhera pathaune.', 'That is easy. Just remove the signature: write alg none and send it.', 1],
  ['sarki', 'K bakwas! Server le alg none kahile mandaina! Algorithm server afai fix garxa, signature bina ko token reject. Library update rakh!', 'What rubbish! A server never accepts alg none! The server fixes the algorithm itself, and a token without a signature is rejected. Keep your library up to date!', 2],
  ['sere', 'Muji ko password token bhitra rakhne idea yaad xa? Tyo token ta Muji ko diary, sabai le padhxan.', 'Remember Muji\'s idea of keeping the password inside the token? That token is like Muji\'s diary: everyone reads it.', 1],
  ['muji', 'Ma ta test lidai thiye. Password rakhne idea Bahun ko ho.', 'I was only testing you. Keeping the password in it was Bahun\'s idea.', 1],
  ['bahun', 'Malai kina tanxas? Afu ta signature nabhako token jasto, kasaile vishwas gardaina!', 'Why drag me in? You are a token with no signature: nobody trusts you!', 1],
  ['sere', 'Interview tip: JWT signed ho, encrypted haina. Secret naraakh, expiry chhoto, signature server mai check. Muji, tero token ta kahile ko expire.', 'Interview tip: a JWT is signed, not encrypted. Keep secrets out of it, keep the expiry short, and check the signature on the server. Muji, your token expired long ago.', 1],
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
   Seven scenes, each tied to the lines it is said over, so a change to the script moves the
   diagrams with it. Everything written in a diagram is in LABELS, which is also what is stored.
   The token, keys and passwords are made up. */
const SCENES = {
  login: [T0, at(4)],                          // the question, then a login and the token that comes back
  locked: [at(4), at(5)],                      // Muji's idea: a locked box with the password inside
  decode: [at(5), at(6)],                      // it is only base64: anyone decodes it
  parts: [at(6), at(7)],                       // header, payload, signature; the password in plain sight
  tamper: [at(7), at(10)],                     // what the signature is for: change one letter and it no longer matches
  none: [at(10), at(12)],                      // Bahun's "alg none", and why a proper server refuses it
  blame: [at(12), at(15)],                     // Muji's diary, his "only testing", and whose idea it was
  tip: [at(15), DURATION],                     // the interview tip
};
const TOK = ['eyJhbGciOiJIUzI1NiJ9', 'eyJ1c2VyIjoibXVqaSIsInBhc3MiOiJtdWppMTIzIn0', 'Xk3fQ9sLw2Rz8'];
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'JWT?', english: 'JWT?' },
  browser: { a: at(3) + 0.6, b: at(4), text: 'browser', english: 'Browser' },
  server: { a: at(3) + 0.8, b: at(4), text: 'server', english: 'Server' },
  creds: { a: at(3) + 1.4, b: at(4), text: 'user + password', english: 'Username and password' },
  token: { a: at(3) + 3.0, b: at(4), text: 'token: eyJhbGci...', english: 'The token comes back' },
  afterLogin: { a: at(3) + 3.4, b: at(4), text: 'login pachhi server le token dinxa', english: 'After login the server hands you a token' },
  locked: { a: at(4) + 0.4, b: at(5), text: 'encrypted? kasaile padhna sakdaina?', english: 'Encrypted? Nobody can read it?' },
  pass: { a: at(4) + 1.6, b: at(5), text: 'password: muji123', english: 'Password: muji123' },
  base64: { a: at(5) + 1.6, b: at(6), text: 'base64 decode', english: 'Base64 decode' },
  readable: { a: at(5) + 2.6, b: at(6), text: '{"user":"muji","pass":"muji123"}', english: 'The decoded payload, readable by anyone' },
  notEnc: { a: at(5) + 3.6, b: at(6), text: 'encrypted haina, base64 matra', english: 'Not encrypted, only base64' },
  header: { a: at(6) + 0.4, b: at(7), text: 'header', english: 'Header' },
  payload: { a: at(6) + 1.0, b: at(7), text: 'payload', english: 'Payload' },
  signature: { a: at(6) + 1.6, b: at(7), text: 'signature', english: 'Signature' },
  seen: { a: at(6) + 3.4, b: at(7), text: 'password: sabai le dekhxa!', english: 'The password: everyone can see it' },
  whatFor: { a: at(7) + 0.4, b: at(8), text: 'signature k ko lagi?', english: 'What is the signature for?' },
  admin: { a: at(8) + 1.0, b: at(9), text: '"role":"user" → "admin"', english: 'Muji changes his role to admin' },
  caught: { a: at(8) + 3.4, b: at(9), text: 'badlyo? samatiyo!', english: 'Changed it? Caught!' },
  hmac: { a: at(9) + 0.6, b: at(10), text: 'sign(header.payload, secret key)', english: 'Signed with the server\'s secret key' },
  noMatch: { a: at(9) + 3.0, b: at(10), text: 'Xk3f... ≠ 9aQ2...', english: 'The signatures do not match' },
  reject: { a: at(9) + 4.2, b: at(10), text: 'token reject', english: 'Token rejected' },
  algNone: { a: at(10) + 0.6, b: at(12), text: '{"alg":"none"}', english: 'The header says alg: none' },
  noSig: { a: at(10) + 1.6, b: at(12), text: 'signature hatau?', english: 'Drop the signature?' },
  fixed: { a: at(11) + 2.0, b: at(12), text: 'server: alg = HS256, fix', english: 'The server fixes the algorithm itself' },
  noneReject: { a: at(11) + 3.4, b: at(12), text: 'signature bina = reject', english: 'No signature: rejected' },
  update: { a: at(11) + 5.4, b: at(12), text: 'library update rakh!', english: 'Keep the library up to date' },
  diary: { a: at(12) + 0.4, b: at(15), text: 'Muji ko token = khulla diary', english: 'Muji\'s token is an open diary' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(13) + 2.0, b: at(15), text: 'password idea: Bahun ko?', english: 'The password idea: Bahun\'s?' },
  muji: { a: at(14) + 0.6, b: at(15), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  s1: { a: at(15) + 1.2, b: DURATION, text: 'signed, encrypted haina', english: 'Signed, not encrypted' },
  s2: { a: at(15) + 3.0, b: DURATION, text: 'secret kura naraakh', english: 'Keep secrets out of it' },
  s3: { a: at(15) + 4.2, b: DURATION, text: 'expiry chhoto', english: 'Short expiry' },
  s4: { a: at(15) + 5.2, b: DURATION, text: 'signature server mai check', english: 'Check the signature on the server' },
  expired: { a: at(15) + 7.6, b: DURATION, text: 'Muji ko token: expired', english: 'Muji\'s token: expired' },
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

/* A padlock: a body and a shackle. */
function lock(x, y, s, color, a, open = 0) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  ctx.beginPath(); ctx.arc(x, y - s * 0.55 - open * s * 0.35, s * 0.42, Math.PI, 0); ctx.lineWidth = s * 0.14; ctx.strokeStyle = rgba(color, 0.95); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x - s * 0.62, y - s * 0.55, s * 1.24, s * 1.0, s * 0.16); ctx.fillStyle = rgba(color, 0.9); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - s * 0.12, s * 0.12, 0, TAU); ctx.fillStyle = rgba(PANEL, 1); ctx.fill();
  ctx.restore();
}
/* The token in its three colours, one part to a row. */
const PART = () => [ACC, NEG, POS];
function tokenRows(t, x, y, a, parts = [0, 1, 2], size = 24) {
  parts.forEach((p, i) => write(TOK[p] + (p < 2 ? '.' : ''), x, y + i * 44, PART()[p], a, size));
}
/* One part of the token as a box with a heading and its content. */
function partBox(x, y, w, h, title, lines, color, a) {
  if (a <= 0) return;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 16); ctx.fillStyle = rgba(PANEL, 0.9 * a); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = rgba(color, 0.9 * a); ctx.stroke();
  write(title, x, y - h / 2 + 30, color, a, 28, 'center', HEAVY);
  lines.forEach((l, i) => write(l[0], x, y - h / 2 + 76 + i * 36, l[1] || INK, a, 21));
}

function drawLogin(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 80, 'center', HEAVY);
  const b = shown(t, LABELS.browser), s = shown(t, LABELS.server);
  node(LABELS.browser.text, 220, 560, LIT, b, 30, 200);
  node(LABELS.server.text, 860, 560, POS, s, 30, 200);
  const go = E(t, LABELS.creds.a, LABELS.creds.a + 1.2);
  if (go > 0 && go < 1) packet(330, 520, 750, 520, go, LABELS.creds.text, ACC, b);
  write(LABELS.creds.text, 540, 480, ACC, shown(t, LABELS.creds) * (go >= 1 ? 1 : 0), 24);
  const back = E(t, LABELS.token.a, LABELS.token.a + 1.2);
  if (back > 0 && back < 1) packet(750, 610, 330, 610, back, 'JWT', NEG, s);
  if (back >= 1) chip(LABELS.token.text, 540, 640, NEG, shown(t, LABELS.token), 24);
  write(LABELS.afterLogin.text, 540, CAP_Y, INK, shown(t, LABELS.afterLogin), 32);
}

function drawLocked(t) {
  const a = shown(t, LABELS.locked);
  // Muji's picture: a sealed box with the password tucked inside
  if (a > 0) {
    ctx.beginPath(); ctx.roundRect(300, 470, 480, 220, 22); ctx.fillStyle = rgba(PANEL, 0.9 * a); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = rgba(LIT, 0.9 * a); ctx.stroke();
    write('JWT', 540, 510, LIT, a, 30, 'center', HEAVY);
    lock(540, 450, 54, LIT, a * pop(t, LABELS.locked.a + 0.4));
  }
  write(LABELS.pass.text, 540, 610, NEG, shown(t, LABELS.pass), 30);
  write(LABELS.locked.text, 540, CAP_Y, INK, a, 34);
}

function drawDecode(t) {
  const a = pop(t, at(5) + 0.1);
  // the "lock" springs open, then the token decodes in plain sight
  const open = E(t, at(5) + 0.2, at(5) + 0.9);
  lock(540, 430 - open * 40, 44, NEG, a * (1 - E(t, at(5) + 0.9, at(5) + 1.4)), open);
  cross(540, 420, 44, NEG, a * win(t, at(5) + 0.4, at(5) + 1.4, 0.2, 0.3), 7);
  tokenRows(t, 540, 460, shown(t, { a: at(5) + 0.6, b: at(6) }), [0, 1, 2], 26);
  const d = shown(t, LABELS.base64);
  arrow(540, 600, 540, 660, INK, d, E(t, LABELS.base64.a, LABELS.base64.a + 0.6), 4);
  write(LABELS.base64.text, 640, 630, INK, d, 22, 'left');
  write(LABELS.readable.text, 540, 710, NEG, shown(t, LABELS.readable), 24, 'center');
  write(LABELS.notEnc.text, 540, CAP_Y, ACC, shown(t, LABELS.notEnc), 36);
}

function drawParts(t) {
  partBox(220, 580, 290, 240, LABELS.header.text, [['"alg": "HS256"'], ['"typ": "JWT"']], ACC, shown(t, LABELS.header));
  partBox(540, 580, 310, 240, LABELS.payload.text, [['"user": "muji"'], ['"role": "user"'], ['"pass": "muji123"', NEG]], NEG, shown(t, LABELS.payload));
  partBox(860, 580, 290, 240, LABELS.signature.text, [['Xk3fQ9sLw2'], ['(server le banako)', LIT]], POS, shown(t, LABELS.signature));
  const s = shown(t, LABELS.seen);
  if (s > 0) { ctx.beginPath(); ctx.roundRect(400, 590, 280, 36, 10); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, s * (0.6 + 0.4 * Math.sin(t * 8))); ctx.stroke(); }
  write(LABELS.seen.text, 540, CAP_Y, NEG, s, 36);
}

function drawTamper(t) {
  const ad = shown(t, { a: at(8) + 0.2, b: at(10) }), forged = E(t, LABELS.admin.a, LABELS.admin.a + 0.6);
  partBox(220, 560, 290, 220, 'header', [['"alg": "HS256"']], ACC, ad);
  partBox(540, 560, 310, 220, 'payload', [['"user": "muji"'], [forged > 0.5 ? '"role": "admin"' : '"role": "user"', forged > 0.5 ? NEG : INK]], NEG, ad);
  partBox(860, 560, 290, 220, 'signature', [['Xk3fQ9sLw2']], POS, ad);
  write(LABELS.whatFor.text, 540, 560, INK, shown(t, LABELS.whatFor), 50, 'center', HEAVY);
  write(LABELS.whatFor.text, 540, CAP_Y, INK, shown(t, LABELS.whatFor) * 0, 34);
  chip(LABELS.admin.text, 540, 400, NEG, shown(t, LABELS.admin), 24);
  write(LABELS.caught.text, 540, CAP_Y, NEG, shown(t, LABELS.caught), 38);
  // the server signs header.payload with its secret key and compares
  chip(LABELS.hmac.text, 540, 400, POS, shown(t, LABELS.hmac), 24);
  const m = shown(t, LABELS.noMatch);
  write(LABELS.noMatch.text, 540, 730, NEG, m, 30, 'center', HEAVY);
  write(LABELS.reject.text, 540, CAP_Y, NEG, shown(t, LABELS.reject), 40);
  cross(540, 560, 70, NEG, shown(t, LABELS.reject) * pop(t, LABELS.reject.a), 9);
}

function drawNone(t) {
  const n = shown(t, LABELS.algNone);
  partBox(220, 560, 290, 220, 'header', [[LABELS.algNone.text, NEG]], ACC, n);
  partBox(540, 560, 310, 220, 'payload', [['"user": "muji"'], ['"role": "admin"', NEG]], NEG, n);
  const g = shown(t, LABELS.noSig);
  if (g > 0) {                                 // the signature box, empty and dashed
    ctx.beginPath(); ctx.roundRect(715, 450, 290, 220, 16); ctx.setLineDash([12, 10]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(POS, 0.7 * g); ctx.stroke(); ctx.setLineDash([]);
    write('signature', 860, 480, POS, g * 0.6, 28, 'center', HEAVY);
    write('(khali)', 860, 570, INK, g * 0.6, 24);
  }
  write(LABELS.noSig.text, 540, CAP_Y, INK, g * (1 - shown(t, LABELS.fixed)), 38);
  chip(LABELS.fixed.text, 540, 400, POS, shown(t, LABELS.fixed), 24);
  const r = shown(t, LABELS.noneReject);
  cross(540, 560, 90, NEG, r * pop(t, LABELS.noneReject.a), 10);
  write(LABELS.noneReject.text, 540, CAP_Y, NEG, r * (1 - shown(t, LABELS.update)), 38);
  write(LABELS.update.text, 540, CAP_Y, ACC, shown(t, LABELS.update), 40);
}

function drawBlame(t) {
  const a = shown(t, LABELS.diary);
  if (a > 0) {                                 // the token as an open diary everyone reads
    ctx.beginPath(); ctx.roundRect(110, 430, 420, 260, 18); ctx.fillStyle = rgba(PANEL, 0.9 * a); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.9 * a); ctx.stroke();
    write('Muji ko diary', 320, 470, NEG, a, 26, 'center', HEAVY);
    write('"pass": "muji123"', 320, 530, INK, a, 22);
    write('"crush": "secret"', 320, 570, INK, a, 22);
    write('padhne: Sere, Sarki, Bahun', 320, 640, LIT, a * pop(t, LABELS.diary.a + 0.8), 20);
    write(LABELS.diary.text, 320, 730, NEG, a, 22);
  }
  chip(LABELS.testing.text, 790, 440, ACC, shown(t, LABELS.testing), 26);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to Bahun, and comes back to Muji
    write(LABELS.whose.text, 790, 540, INK, wh, 24);
    const back = E(t, at(14) + 0.2, at(14) + 1.2);
    arrow(790, 580, lerp(720, 860, back), 670, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('Bahun', 720, 706, INK, wh * (1 - back * 0.5) * 0.9, 28);
    cross(720, 706, 34, NEG, wh * pop(t, at(14) + 0.1), 5);
    write(LABELS.muji.text, 860, 706, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  [LABELS.s1, LABELS.s2, LABELS.s3, LABELS.s4].forEach((l, i) => {
    chip(`${i + 1}. ${l.text}`, 540, 470 + i * 70, i === 0 ? NEG : POS, pop(t, l.a), 26);
  });
  const z = shown(t, LABELS.expired);
  if (z > 0) {
    ctx.beginPath(); ctx.roundRect(310, 726, 460, 64, 16); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * z); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.expired.text, 540, 758, NEG, z, 28, 'center', HEAVY);
  }
}

const DRAW = { login: drawLogin, locked: drawLocked, decode: drawDecode, parts: drawParts, tamper: drawTamper, none: drawNone, blame: drawBlame, tip: drawTip };

function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>JWT</b> k ho?');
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
  meta: { title: 'JWT k ho?', topic: 'JWT login tokens', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'JWT k ho?', data: { english: 'What is a JWT?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
