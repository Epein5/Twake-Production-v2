/* AI kina jhut bolxa?: a two-minute vertical video in the character-duel format, split into two equal
   halves, each the full width. The top half is a diagram explaining hallucination: a language model
   has no database of facts; it picks the next token that fits best, what it read is melted into its
   weights, and it says right and wrong answers with the same confidence. RAG grounds it in documents.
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
   before ends. Muji is sure of himself and wrong twice, Sere plays along and then calls him a
   hallucination, Bahun brings his own wrong idea, and Sarki puts each one right, loses it once, and has
   the last word. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const OPEN = 1.2;                              // music only, before anyone speaks
const pace = (line, goesOn) => Math.max(3.6, tenth((line.split(/\s+/).length + (goesOn ? 6 : 12)) / 3.5 + 0.5));
const SCRIPT = [
  ['muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur', 0,
    { seconds: 3.3, fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video, over the giggling shot: never rewritten
  ['muji', 'Oi Sere, ChatGPT le kahile kahi jhut kina bolxa? Malai ta thaha xa.', 'Hey Sere, why does ChatGPT sometimes make things up? I know, of course.', 1],
  ['sere', 'Yeslai hallucination bhanxan. Tara Muji lai thaha xa re, kina hunxa bhan ta Muji.', 'It is called hallucination. But Muji knows, apparently: tell us why it happens, Muji.', 1],
  ['muji', 'Sajilo! ChatGPT bhitra euta database xa, kahile kahi galat row tanxa.', 'Easy! There is a database inside ChatGPT, and sometimes it pulls the wrong row.', 1],
  ['sarki', 'Hoina! Bhitra database xaina. Model le arko token kun aauxa, tyo guess garxa.', 'No! There is no database inside. The model guesses which token comes next.', 2],
  ['sarki', 'Sabai bhanda milne word rojdai janxa, sahi ki galat check gardaina.', 'It keeps picking the word that fits best, and never checks whether it is true.', 0],
  ['muji', 'Tyaso vaye Google jastai search garxa hola. Sere, internet padhera bhanxa, haina?', 'Then it must search like Google. Sere, it reads the internet and answers, right?', 1],
  ['sere', 'Muji ko kura ma dam xa. Sabai internet ghokeko xa, birsanxa kasari?', 'Muji has a point. It has learned the whole internet by heart, how could it forget?', 1],
  ['sarki', 'Hoina! Padheko kura weight ma ghulisakyo, page jastai saved xaina. Birseko thau ma milne kura banaidinxa.', 'No! What it read has melted into its weights; it is not kept like pages. Where it has forgotten, it makes up something that fits.', 1],
  ['bahun', 'Ma ta bhanxu, jati confident bhayera bhanxa, teti sahi hunxa.', 'I say the more confidently it says it, the more right it is.', 1],
  ['sarki', 'K bakwas! Sahi ra galat duitai eutai confident tone ma aauxa. Ramro sunine word ko probability badhi, sacho ko haina! Tesaile RAG: pahila document khojera dinxa, tyo herera bhanxa.', 'What rubbish! Right and wrong both come out in the same confident tone. Words that sound good score high, not words that are true! That is why RAG: first it finds the documents and hands them over, and it answers from those.', 2],
  ['sere', 'Database wala Muji yaad xa? Confident, fluent, ani pura galat. Muji afai hallucination ho.', 'Remember database Muji? Confident, fluent, and completely wrong. Muji is a hallucination himself.', 1],
  ['muji', 'Ma ta test lidai thiye. Database wala kura ChatGPT le nai bhaneko thiyo.', 'I was only testing you. The database thing was what ChatGPT itself told me.', 1],
  ['bahun', 'ChatGPT lai ni dosh! Afu ta bina RAG ko model jastai xas.', 'Blaming ChatGPT too! You are a model without RAG yourself.', 1],
  ['sarki', 'Interview tip: hallucination ghatauna RAG, source dekhau, ani check gar. Muji, tero kura ma kahile source hunna.', 'Interview tip: to cut hallucination, use RAG, show the sources, and check. Muji, your talk never has a source.', 1],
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
   The question, its made-up answer and the odds are examples. */
const SCENES = {
  lie: [T0, at(4)],                            // the question, then a confident made-up answer
  db: [at(4), at(5)],                          // Muji's idea: a database inside, pulling the wrong row
  next: [at(5), at(7)],                        // no database: it picks the next token that fits best, word by word
  memory: [at(7), at(10)],                     // it does not search: what it read is melted into weights, and gaps get filled
  sure: [at(10), at(11) + 6.6],                // confident = right? Right and wrong come out in the same tone
  rag: [at(11) + 6.6, at(12)],                 // RAG: find the documents first, answer from them
  blame: [at(12), at(15)],                     // Muji, the hallucination, and whose fault it was
  tip: [at(15), DURATION],                     // the interview tip, and Muji's sources
};
const Q = 'Muji ko PhD kaha bata?', A = 'Harvard bata, 2015 ma.';
const PROMPT = ['Muji', 'ko', 'PhD'], CHOICES = [['Harvard', 0.41], ['Oxford', 0.22], ['xaina', 0.08], ['TU', 0.06]];
const LABELS = {
  whatIs: { a: T0 + 0.4, b: at(3) + 0.3, text: 'hallucination = ?', english: 'What is hallucination?' },
  ask: { a: at(3) + 0.4, b: at(4), text: Q, english: 'Where is Muji\'s PhD from?' },
  answer: { a: at(3) + 1.6, b: at(4), text: A, english: 'From Harvard, in 2015.' },
  madeUp: { a: at(3) + 3.4, b: at(4), text: 'banaeko!', english: 'Made up!' },
  sounds: { a: at(3) + 3.8, b: at(4), text: 'sunda sahi, tara jhut', english: 'Sounds right, but false' },
  dbIdea: { a: at(4) + 0.4, b: at(5), text: 'bhitra database?', english: 'A database inside?' },
  row: { a: at(4) + 2.4, b: at(5), text: 'galat row?', english: 'The wrong row?' },
  noDb: { a: at(5) + 0.3, b: at(5) + 1.4, text: 'database xaina', english: 'No database' },
  odds: { a: at(5) + 1.6, b: at(7), text: CHOICES.map(c => `${c[0]} ${c[1]}`).join(', '), english: 'Possible next tokens and how likely each one is' },
  nextTok: { a: at(5) + 1.4, b: at(6), text: 'arko token = guess', english: 'The next token is a guess' },
  noCheck: { a: at(6) + 0.4, b: at(7), text: 'sahi ki galat? check xaina', english: 'True or false? Never checked' },
  google: { a: at(7) + 0.4, b: at(9), text: 'internet search?', english: 'Does it search the internet?' },
  allOf: { a: at(8) + 0.4, b: at(9), text: 'sabai ghokeko?', english: 'Learned it all by heart?' },
  melted: { a: at(9) + 0.8, b: at(10), text: 'page haina, weight', english: 'Not pages: weights' },
  gap: { a: at(9) + 4.0, b: at(10), text: 'birseko thau = banaeko kura', english: 'A forgotten gap gets made-up filling' },
  sureQ: { a: at(10) + 0.4, b: at(11) + 0.3, text: 'confident = sahi?', english: 'Confident = right?' },
  same: { a: at(11) + 1.0, b: at(11) + 6.6, text: 'sahi ra galat: eutai confidence', english: 'Right and wrong: the same confidence' },
  fluent: { a: at(11) + 3.4, b: at(11) + 6.6, text: 'ramro sunine ≠ sacho', english: 'Sounds good ≠ true' },
  ragT: { a: at(11) + 6.8, b: at(12), text: 'RAG', english: 'RAG: retrieval-augmented generation' },
  docs: { a: at(11) + 7.4, b: at(12), text: 'document khoj', english: 'Find the documents' },
  llm: { a: at(11) + 8.4, b: at(12), text: 'LLM', english: 'LLM' },
  cited: { a: at(11) + 9.2, b: at(12), text: 'jawaf [source 1]', english: 'An answer with its source' },
  ragCap: { a: at(11) + 7.0, b: at(12), text: 'pahila document, ani jawaf', english: 'Documents first, then the answer' },
  mujiBot: { a: at(12) + 0.3, b: at(15), text: '"bhitra database xa!"', english: '"There\'s a database inside!"' },
  stamp: { a: at(12) + 4.4, b: at(15), text: 'HALLUCINATION', english: 'Hallucination' },
  testing: { a: at(13) + 0.4, b: at(14), text: '"test lidai thiye"', english: '"I was only testing you"' },
  whose: { a: at(13) + 2.4, b: at(15), text: 'database idea: ChatGPT ko?', english: 'The database idea: ChatGPT\'s?' },
  muji: { a: at(14) + 0.6, b: at(15), text: 'Muji', english: 'Muji' },
  tipTitle: { a: at(15) + 0.3, b: DURATION, text: 'INTERVIEW TIP', english: 'Interview tip' },
  tip1: { a: at(15) + 2.4, b: DURATION, text: 'RAG', english: 'Use RAG' },
  tip2: { a: at(15) + 3.0, b: DURATION, text: 'source dekhau', english: 'Show the sources' },
  tip3: { a: at(15) + 3.6, b: DURATION, text: 'check gar', english: 'Check the answer' },
  noSource: { a: at(15) + 6.0, b: DURATION, text: 'Muji ko source: 0', english: 'Muji\'s sources: none' },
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

/* A chat: the question on the right, the answer on the left, as speech bubbles. */
function bubble(text, x, y, color, a, right = false, size = 30) {
  if (a <= 0) return;
  ctx.font = MONO.replace('%', size);
  const w = ctx.measureText(text).width + 44, h = size + 34, bx = right ? x - w : x;
  ctx.save(); ctx.globalAlpha *= Math.min(1, a);
  ctx.beginPath(); ctx.roundRect(bx, y - h / 2, w, h, 18); ctx.fillStyle = rgba(color, 0.16); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(color, 0.9); ctx.stroke();
  write(text, bx + w / 2, y + 1, INK, 1, size);
  ctx.restore();
}
function stamp(text, x, y, a, size = 44, angle = -0.18) {
  if (a <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(lerp(1.6, 1, Math.min(1, a)), lerp(1.6, 1, Math.min(1, a))); ctx.globalAlpha *= Math.min(1, a);
  ctx.font = HEAVY.replace('%', size);
  const w = ctx.measureText(text).width + 40;
  ctx.beginPath(); ctx.roundRect(-w / 2, -size * 0.8, w, size * 1.6, 10); ctx.lineWidth = 5; ctx.strokeStyle = rgba(NEG, 0.95); ctx.stroke();
  write(text, 0, 2, NEG, 1, size, 'center', HEAVY);
  ctx.restore();
}

function drawLie(t) {
  write(LABELS.whatIs.text, 540, 560, INK, shown(t, LABELS.whatIs), 60, 'center', HEAVY);
  bubble(LABELS.ask.text, 960, 450, LIT, shown(t, LABELS.ask), true);
  // the answer typed out letter by letter, as a chatbot does
  const typed = Math.floor(clamp((t - LABELS.answer.a) / 1.4, 0, 1) * A.length);
  if (t > LABELS.answer.a) bubble(A.slice(0, Math.max(1, typed)), 120, 570, POS, shown(t, LABELS.answer));
  write('ChatGPT', 120, 640, POS, 0.7 * shown(t, LABELS.answer), 22, 'left');
  stamp(LABELS.madeUp.text, 720, 650, pop(t, LABELS.madeUp.a) * shown(t, LABELS.madeUp));
  write(LABELS.sounds.text, 540, CAP_Y, NEG, shown(t, LABELS.sounds), 38);
}

function model(x, y, w, h, a, color = ACC) {   // the model: a glowing box
  if (a <= 0) return;
  const busy = 0.5;
  ctx.save(); ctx.globalAlpha *= a;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 24); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(color, 0.8 + 0.2 * busy), 4, 14);
  ctx.restore();
}
function drawDb(t) {
  const a = shown(t, LABELS.dbIdea);
  model(540, 570, 560, 330, a);
  write('ChatGPT', 540, 430, ACC, a, 30, 'center', HEAVY);
  if (a > 0) {                                 // Muji's picture: a table of facts inside, a row pulled out at random
    ctx.save(); ctx.globalAlpha *= a;
    for (let r = 0; r < 5; r++) {
      const y = 490 + r * 44, pulled = r === 3 ? E(t, LABELS.row.a, LABELS.row.a + 0.8) : 0;
      ctx.beginPath(); ctx.roundRect(330 + pulled * 120, y - 16, 420, 32, 6); ctx.fillStyle = rgba(r === 3 && pulled > 0 ? NEG : INK, r === 3 && pulled > 0 ? 0.4 : 0.15); ctx.fill();
      write(['PhD | ?', 'naam | Muji', 'ghar | ?', 'PhD | Harvard', 'jat | ?'][r], 350 + pulled * 120, y, INK, 0.8, 22, 'left');
    }
    ctx.restore();
  }
  write(LABELS.row.text, 540, 770, NEG, shown(t, LABELS.row), 30);
  write(LABELS.dbIdea.text, 540, CAP_Y, INK, a, 40);
}

function drawNext(t) {
  const no = shown(t, LABELS.noDb);
  model(540, 570, 560, 330, no);
  if (no > 0) cross(540, 570, 130 * pop(t, LABELS.noDb.a), NEG, no, 12);
  write(LABELS.noDb.text, 540, CAP_Y, NEG, no, 40);
  const a = shown(t, { a: LABELS.odds.a, b: at(7) });
  if (a <= 0) return;
  // the sentence so far, and the odds of each word that could come next
  ctx.save(); ctx.globalAlpha *= a;
  const picked = prog(t, at(6) + 0.6, at(6) + 1.2);
  const words = [...PROMPT, ...(picked > 0 ? ['Harvard'] : [])];
  ctx.font = MONO.replace('%', 38);
  const full = words.join(' '), w = ctx.measureText(full + ' ___').width;
  write(full, 540 - w / 2, 420, INK, 1, 38, 'left');
  write(picked > 0 ? '' : '___', 540 - w / 2 + ctx.measureText(full + ' ').width, 420, ACC, 0.8 + 0.2 * Math.sin(t * 6), 38, 'left');
  CHOICES.forEach(([word, p], i) => {
    const y = 510 + i * 64, k = E(t, LABELS.odds.a + 0.2 + i * 0.25, LABELS.odds.a + 0.8 + i * 0.25), top = i === 0;
    write(word, 300, y, top ? ACC : INK, top ? 1 : 0.8, 32, 'right');
    ctx.beginPath(); ctx.roundRect(330, y - 18, 520 * p / 0.45 * k, 36, 8); ctx.fillStyle = rgba(top ? ACC : LIT, top ? 0.85 : 0.35); ctx.fill();
    write(p.toFixed(2), 340 + 520 * p / 0.45 * k + 12, y, INK, 0.8 * k, 26, 'left');
    if (top) tick(300 - ctx.measureText(word).width - 50, y, 14, ACC, picked, 5);
  });
  ctx.restore();
  write(LABELS.nextTok.text, 540, CAP_Y, ACC, shown(t, LABELS.nextTok), 40);
  write(LABELS.noCheck.text, 540, CAP_Y, NEG, shown(t, LABELS.noCheck), 38);
}

function drawMemory(t) {
  const g = shown(t, LABELS.google);
  if (g > 0) {                                 // Muji's idea: a search box
    ctx.save(); ctx.globalAlpha *= g * (1 - prog(t, at(9) + 0.2, at(9) + 0.6));
    ctx.beginPath(); ctx.roundRect(190, 430, 700, 80, 40); ctx.fillStyle = rgba(PANEL, 0.92); ctx.fill(); glowStroke(rgba(LIT, 0.8), 3, 10);
    write('search: Muji ko PhD', 230, 471, INK, 0.9, 32, 'left');
    ctx.restore();
    const all = shown(t, LABELS.allOf);
    if (all > 0) for (let i = 0; i < 6; i++) {                  // "it has learned the whole internet"
      ctx.beginPath(); ctx.roundRect(200 + i * 115, 580, 90, 120, 8); ctx.fillStyle = rgba(PANEL, 0.9 * all); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.5 * all); ctx.stroke();
      for (let r = 0; r < 5; r++) { ctx.beginPath(); ctx.roundRect(212 + i * 115, 600 + r * 18, 66 - (r % 2) * 18, 6, 3); ctx.fillStyle = rgba(INK, 0.45 * all); ctx.fill(); }
    }
    write(LABELS.google.text, 540, CAP_Y, INK, g * (1 - shown(t, LABELS.allOf)), 40);
    write(LABELS.allOf.text, 540, CAP_Y, ACC, shown(t, LABELS.allOf), 40);
  }
  const m = shown(t, { a: at(9) + 0.3, b: at(10) });
  if (m <= 0) return;
  // pages go into training and come out as a grid of numbers: nothing is kept as a page
  const melt = E(t, at(9) + 0.6, at(9) + 2.6);
  ctx.save(); ctx.globalAlpha *= m;
  for (let i = 0; i < 4; i++) {
    const x = lerp(140 + i * 40, 520, melt), y = lerp(440 + i * 20, 560, melt), s = lerp(1, 0.2, melt);
    ctx.globalAlpha = m * (1 - melt);
    ctx.beginPath(); ctx.roundRect(x, y, 130 * s, 170 * s, 8); ctx.fillStyle = rgba(PANEL, 0.95); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.6); ctx.stroke();
  }
  ctx.globalAlpha = m * prog(melt, 0.4, 1);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
    const gap = r === 2 && (c === 2 || c === 3), filled = prog(t, LABELS.gap.a + 0.6, LABELS.gap.a + 1.2);
    const v = (hash(r * 7 + c) * 2 - 1).toFixed(2);
    if (gap) { write(filled > 0 ? '0.77' : '?', 590 + c * 76, 430 + r * 58, filled > 0 ? NEG : ACC, 1, 28, 'center', HEAVY); continue; }
    write(v, 590 + c * 76, 430 + r * 58, INK, 0.6, 24);
  }
  ctx.restore();
  write(LABELS.melted.text, 300, 700, ACC, shown(t, LABELS.melted), 32);
  write(LABELS.gap.text, 540, CAP_Y, NEG, shown(t, LABELS.gap), 36);
}

function drawSure(t) {
  const q = shown(t, LABELS.sureQ);
  if (q > 0) {                                 // a confidence meter in the red
    ctx.save(); ctx.globalAlpha *= q;
    ctx.beginPath(); ctx.arc(540, 640, 180, Math.PI, 0); ctx.lineWidth = 26; ctx.strokeStyle = rgba(INK, 0.15); ctx.stroke();
    const v = E(t, LABELS.sureQ.a + 0.3, LABELS.sureQ.a + 1.3) * 0.95;
    ctx.beginPath(); ctx.arc(540, 640, 180, Math.PI, Math.PI * (1 + v)); ctx.strokeStyle = rgba(ACC, 0.9); ctx.stroke();
    write(`${Math.round(v * 100)}% confident`, 540, 600, ACC, 1, 36, 'center', HEAVY);
    ctx.restore();
    cross(540, 560, 110 * pop(t, at(11) + 0.1), NEG, q * Math.min(1, pop(t, at(11) + 0.1)), 12);
  }
  write(LABELS.sureQ.text, 540, CAP_Y, INK, q, 40);
  const s = shown(t, LABELS.same);
  if (s > 0) {                                 // two answers, said with the same confidence: one right, one made up
    [['TU bata BSc, 2012', true], ['Harvard bata PhD, 2015', false]].forEach(([txt, ok], i) => {
      const y = 440 + i * 150, k = pop(t, LABELS.same.a + i * 0.4);
      bubble(txt, 140, y, POS, s * Math.min(1, k), false, 30);
      write('99% confident', 140, y + 52, ACC, 0.8 * s * Math.min(1, k), 22, 'left');
      const mark = prog(t, LABELS.fluent.a + i * 0.4, LABELS.fluent.a + 0.4 + i * 0.4);
      if (ok) tick(860, y, 22, POS, s * mark, 6); else cross(860, y, 20, NEG, s * mark, 6);
    });
  }
  write(LABELS.same.text, 540, CAP_Y, ACC, s * (1 - prog(t, LABELS.fluent.a - 0.3, LABELS.fluent.a)), 36);
  write(LABELS.fluent.text, 540, CAP_Y, NEG, shown(t, LABELS.fluent), 40);
}

function drawRag(t) {
  chip(LABELS.ragT.text, 540, 384, ACC, pop(t, LABELS.ragT.a), 40);
  const y = 560;
  bubble('PhD kaha bata?', 60, y, LIT, shown(t, LABELS.ragT), false, 24);
  arrow(290, y, 350, y, INK, 0.7, E(t, LABELS.docs.a, LABELS.docs.a + 0.4), 3);
  const d = shown(t, LABELS.docs);
  if (d > 0) for (let i = 0; i < 3; i++) {     // the documents found, the top one lit
    const x = 370 + i * 22, yy = y - 70 + i * 16, hit = i === 2;
    ctx.beginPath(); ctx.roundRect(x, yy, 130, 150, 8); ctx.fillStyle = rgba(PANEL, 0.95 * d); ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(hit ? POS : INK, (hit ? 0.95 : 0.5) * d); ctx.stroke();
    if (hit) for (let r = 0; r < 5; r++) { ctx.beginPath(); ctx.roundRect(x + 14, yy + 20 + r * 22, 100 - (r % 2) * 26, 7, 3); ctx.fillStyle = rgba(POS, 0.6 * d); ctx.fill(); }
  }
  write(LABELS.docs.text, 450, y + 130, POS, d, 26);
  arrow(540, y, 610, y, INK, 0.7, E(t, LABELS.llm.a - 0.3, LABELS.llm.a), 3);
  const l = shown(t, LABELS.llm);
  if (l > 0) { model(690, y, 140, 110, l, POS); write(LABELS.llm.text, 690, y + 2, POS, l, 36, 'center', HEAVY); }
  arrow(770, y, 820, y, INK, 0.7, E(t, LABELS.cited.a - 0.3, LABELS.cited.a), 3);
  bubble(LABELS.cited.text, 830, y, POS, shown(t, LABELS.cited), false, 22);
  write(LABELS.ragCap.text, 540, CAP_Y, ACC, shown(t, LABELS.ragCap), 38);
}

function drawBlame(t) {
  const a = shown(t, LABELS.mujiBot);
  bubble(LABELS.mujiBot.text, 130, 480, NEG, a, false, 34);
  write('Muji', 130, 550, NEG, 0.8 * a, 26, 'left', HEAVY);
  write('confident ✓   fluent ✓   sahi ✗', 130, 610, INK, 0.85 * shown(t, { a: at(12) + 2.0, b: at(15) }), 28, 'left');
  stamp(LABELS.stamp.text, 330, 700, pop(t, LABELS.stamp.a) * shown(t, LABELS.stamp), 34);
  chip(LABELS.testing.text, 790, 440, ACC, shown(t, LABELS.testing), 26);
  const wh = shown(t, LABELS.whose);
  if (wh > 0) {                                // the blame goes to ChatGPT, and comes back to Muji
    write(LABELS.whose.text, 790, 560, INK, wh, 26);
    const back = E(t, at(14) + 0.2, at(14) + 1.2);
    arrow(790, 600, lerp(720, 860, back), 690, back > 0 ? NEG : INK, 0.85 * wh, E(t, LABELS.whose.a, LABELS.whose.a + 0.6), 4);
    write('ChatGPT', 720, 726, INK, wh * (1 - back) * 0.9, 26);
    cross(720, 726, 36, NEG, wh * pop(t, at(14) + 0.1), 5);
    write(LABELS.muji.text, 870, 726, NEG, shown(t, LABELS.muji) * back, 30, 'center', HEAVY);
  }
}

function drawTip(t) {
  chip(LABELS.tipTitle.text, 540, 384, ACC, pop(t, LABELS.tipTitle.a), 36);
  write('hallucination kasari ghatauxau?', 540, 470, INK, shown(t, { a: at(15) + 0.8, b: DURATION }), 32);
  [LABELS.tip1, LABELS.tip2, LABELS.tip3].forEach((l, i) => {
    chip(l.text, 230 + i * 310, 570, POS, pop(t, l.a), 30);
    tick(230 + i * 310, 640, 16, POS, prog(t, l.a + 0.3, l.a + 0.6), 5);
  });
  const n = shown(t, LABELS.noSource);
  if (n > 0) {
    ctx.beginPath(); ctx.roundRect(330, 690, 420, 84, 18); ctx.setLineDash([10, 9]); ctx.lineWidth = 3; ctx.strokeStyle = rgba(NEG, 0.85 * n); ctx.stroke(); ctx.setLineDash([]);
    write(LABELS.noSource.text, 540, 732, NEG, n, 30, 'center', HEAVY);
  }
}

const DRAW = { lie: drawLie, db: drawDb, next: drawNext, memory: drawMemory, sure: drawSure, rag: drawRag, blame: drawBlame, tip: drawTip };
function drawExplainer(t) {
  for (const [name, [a, b]] of Object.entries(SCENES)) {
    const alpha = b >= DURATION ? prog(t, a, a + 0.35) : win(t, a - 0.05, b + 0.05, 0.35, 0.3);
    if (alpha <= 0) continue;
    ctx.save(); ctx.globalAlpha = alpha; DRAW[name](t); ctx.restore();
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', 'AI kina <b>jhut</b> bolxa?');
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
  meta: { title: 'AI kina jhut bolxa?', topic: 'Why language models make things up', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'AI kina jhut bolxa?', data: { english: 'Why does AI lie?' } },
    ...TURNS.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    ...Object.entries(SCENES).map(([name, [a, b]]) => ({ kind: 'chapter', start: tenth(a), end: tenth(b), text: name, data: {} })),
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: tenth(l.a), end: tenth(l.b), text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
