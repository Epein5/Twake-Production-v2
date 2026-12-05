/* RNN k ho?: a 38-second vertical video split into two equal halves, each the full width.
   The top half is a diagram explaining recurrent neural networks. The bottom half is footage of
   the four characters from the Twake Production cartoon arguing about it: whoever is speaking
   fills it. A band centred on the join between the halves is left blank. What the characters
   say is never drawn: the lines below are stored as subtitles, with their timing and speaker,
   and the voiceover step adds captions and voices later.
   Every frame is a pure function of the time t (seconds); see ../lib/kit.js and ../render.js. */
(() => {
'use strict';

const { W, H, TH, ctx, TAU, clamp, lerp, prog, eio, eo, eob, E, win, rad, rgba, glowStroke, glowFill, mk } = window.Kit;
const POS = TH.pos, NEG = TH.neg, ACC = TH.accent, INK = TH.ink, LIT = TH.lit, GRID = TH.grid;
const DURATION = 38;
const T0 = 8;                                  // the opening runs until here; then the explainer starts
const BAND = { top: 868, bottom: 1052 };       // the blank caption band, centred on the join between the halves (y = 960)
const FOOT = { y: BAND.bottom, h: H - BAND.bottom };      // where the footage shows: from under the band to the bottom
const SP = window.SPRITES;
const mix = (p, q, k) => [0, 1, 2].map(i => Math.round(lerp(p[i], q[i], k)));

/* ----------------------------------------------------------------- script
   The subtitles: [starts at, who, line, the same in English]. Each runs until the next starts. */
const NAMES = { muji: 'Muji', sere: 'Sere', sarki: 'Sarki', bahun: 'Bahun' };
const LINES = [
  [1.2, 'muji', 'Hoina ho Sere, aeee Ser Bahadur..', 'Isn\'t that so, Sere, hey Ser Bahadur',
    { fixed: true, say: '[laughing] होइन हो सेरे, एए शेर बहादुर..' }],   // the catchphrase that opens every video: never rewritten, and `say` is how a voice reads it
  [4.5, 'muji', 'Oi Sere, yo RNN vaneko k ho yar?', 'Hey Sere, what is this RNN, man?'],
  [8.0, 'bahun', 'RNN vaneko ni arko neural network jastai ta ho ni. Hoina ho Sere?', 'An RNN is just like any other neural network. Isn\'t it, Sere?'],
  [11.8, 'sere', 'Hoina! Normal network le sabai kura ekai choti herxa. RNN le chai ek ek word gardai padhxa.', 'No! A normal network looks at everything at once. An RNN reads one word at a time.'],
  [16.4, 'sarki', 'Ani agadi padheko kura samjhera rakhxa. Tyo samjhana lai nai hidden state vanxa.', 'And it keeps what it read before in mind. That memory is what is called the hidden state.'],
  [21.0, 'muji', 'Tyaso vaye harek word ko lagi xuttai network chahinxa hola ni?', 'So does every word need its own separate network?'],
  [24.6, 'sarki', 'Chahidaina. Network eutai ho, tehi network palai palo sabai word ma chalxa.', 'It does not. There is one network, and that same network runs on every word in turn.'],
  [28.8, 'bahun', 'Jati lamo sentence vaye ni sabai samjhinxa hola ni. Hoina ho Sere?', 'However long the sentence, it must remember all of it. Isn\'t that right, Sere?'],
  [32.6, 'sere', 'Samjhidaina. Sentence lamo vayo vane suru ko kura birsinxa. Tesaile ta LSTM baneko ho.', 'It does not. When the sentence gets long, it forgets the beginning. That is why the LSTM was made.'],
].map(([t, who, text, english, extra], i, all) => ({ t, end: i + 1 < all.length ? all[i + 1][0] : DURATION, who, text, english, ...extra }));

/* ----------------------------------------- bottom half: the character footage
   The shots, in the order sprites.js lists them. The first runs under the music-only start and
   the catchphrase; after that each shot is one line. One picture per frame of footage, loaded
   when it is needed and dropped again soon after. */
const SHOT_STARTS = [0, 4.5, 8.0, 11.8, 16.4, 21.0, 24.6, 28.8, 32.6];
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
const footageFrame = (t, k) => Math.min(SP.shots[k].frames - 1, Math.floor((t - SHOT_STARTS[k]) * SP.fps + 1e-6));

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
  ctx.fillStyle = rgba(TH.panel, 1); ctx.fillRect(0, BAND.top, W, BAND.bottom - BAND.top);
  for (const y of [BAND.top, BAND.bottom]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); glowStroke(rgba(GRID, 0.7), 2.5, 14); }
}

/* --------------------------------------------------- top half: the explainer
   Times in this section count from T0, when the explainer starts. A sentence goes into a network
   word by word. First one cell, then the same cell drawn once per word, then a longer sentence
   that pushes the first word out of its memory. */
const ED = DURATION - T0;                      // how long the explainer runs
const WORDS = ['Bahun', 'le', 'bakhra', 'bokxa', 'ani', 'ghar', 'tira', 'janxa'];
const HUES = [POS, NEG, ACC, LIT, [255, 170, 90], [170, 140, 255], [90, 230, 190], [255, 225, 110]];
const TOK_Y = 392, CELL_Y = 580, BAR = { x: 300, y: 744, w: 480, h: 38 }, PITCH = 250, X0 = 165;
const ONCE = [0.5, 2.2];                       // a normal network: all four words go in together
const READ = [4.9, 5.7, 6.5, 7.3];             // an RNN: one word at a time
const KEEP = [9.6, 10.4, 11.2, 12.0];          // the same again, now showing what it remembers
const MORE = [21.2, 22.0, 22.8, 23.6];         // four more words
const DECAY = 0.62;                            // how much of the old memory survives each new word
const LABELS = {
  normal: { a: 0, b: 4.2, text: 'NORMAL NETWORK', english: 'Normal network' },
  rnn: { a: 4.2, b: ED, text: 'RNN', english: 'RNN' },
  state: { a: 8.9, b: 25.0, text: 'HIDDEN STATE = samjhana', english: 'Hidden state = memory' },
  apart: { a: 14.2, b: 16.7, text: 'xuttai xuttai network?', english: 'A separate network for each?' },
  same: { a: 16.9, b: 24.4, text: 'eutai network, eutai weight', english: 'One network, one set of weights' },
  forgot: { a: 25.2, b: ED, text: 'suru ko ‘Bahun’ birsiyo', english: 'It forgot ‘Bahun’ from the start' },
  lstm: { a: 27.0, b: ED, text: 'LSTM: lamo kura samjhinxa', english: 'LSTM: keeps long memories' },
};
const shown = (t, l, fi = 0.3, fo = 0.25) => (l.b >= ED ? prog(t, l.a, l.a + fi) : win(t, l.a, l.b, fi, fo));

function pulse(x0, y0, x1, y1, k, color) {     // a dot of light travelling from one point to another
  for (let tail = 5; tail >= 0; tail--) {
    const u = clamp(eio(k) - tail * 0.05), x = lerp(x0, x1, u), y = lerp(y0, y1, u);
    ctx.beginPath(); ctx.arc(x, y, 11 - tail * 1.5, 0, TAU);
    if (tail === 0) glowFill(rgba(color, 1), 24); else { ctx.fillStyle = rgba(color, 0.3 - tail * 0.045); ctx.fill(); }
  }
}
function label(text, x, y, color, a, size = 30, align = 'center') {
  if (a <= 0) return;
  ctx.font = `600 ${size}px "JetBrains Mono"`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = rgba(color, a); ctx.fillText(text, x, y);
}

function drawExplainer(t) {
  const unroll = E(t, 13.0, 14.3), scroll = 1000 * E(t, 21.0, 24.0);
  const xOf = i => X0 + i * PITCH - scroll;
  const edge = x => clamp((x + 20) / 160) * clamp((W + 20 - x) / 160);                         // things fade out as they scroll off the frame
  const here = i => (i < 4 ? 1 : prog(t, 20.9 + (i - 4) * 0.2, 21.3 + (i - 4) * 0.2)) * edge(xOf(i));   // words 5 to 8 arrive late
  const cellX = i => lerp(540, xOf(i), unroll), cw = lerp(300, 178, unroll), ch = lerp(150, 112, unroll);
  const tinted = E(t, 13.6, 14.4) * (1 - E(t, 16.8, 17.6));                                   // "are these different networks?"
  const sweep = prog(t, 18.0, 20.2);                                                          // the memory handed along the chain

  const reading = WORDS.map((_, i) => {        // how far each word is into being read, or -1
    let k = -1;
    if (i < 4) for (const t0 of ONCE) if (t >= t0 && t <= t0 + 0.7) k = (t - t0) / 0.7;
    const t1 = i < 4 ? [READ[i], KEEP[i]] : [MORE[i - 4]];
    for (const t0 of t1) if (t >= t0 && t <= t0 + 0.55) k = (t - t0) / 0.55;
    return k;
  });

  // wires
  ctx.lineCap = 'round';
  WORDS.forEach((_, i) => {
    const a = here(i) * (i < 4 ? 1 : unroll);
    if (a <= 0) return;
    ctx.beginPath(); ctx.moveTo(xOf(i), TOK_Y + 38); ctx.lineTo(cellX(i) + lerp((i - 1.5) * 56, 0, unroll), CELL_Y - ch / 2);
    ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.3 * a); ctx.stroke();
  });
  if (unroll > 0) for (let i = 0; i < 7; i++) {            // the hidden state handed from one step to the next
    const a = unroll * here(i + 1);
    if (a <= 0) continue;
    const x0 = cellX(i) + cw / 2 + 6, x1 = cellX(i + 1) - cw / 2 - 6;
    ctx.beginPath(); ctx.moveTo(x0, CELL_Y); ctx.lineTo(x1, CELL_Y); ctx.lineWidth = 3; ctx.strokeStyle = rgba(ACC, 0.8 * a); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x1, CELL_Y); ctx.lineTo(x1 - 13, CELL_Y - 8); ctx.lineTo(x1 - 13, CELL_Y + 8); ctx.closePath(); ctx.fillStyle = rgba(ACC, a); ctx.fill();
  }
  const loop = E(t, 8.6, 9.2) * (1 - unroll);              // one cell feeding itself
  if (loop > 0) {
    ctx.beginPath(); ctx.moveTo(540 + 96, CELL_Y + 78); ctx.bezierCurveTo(540 + 96, CELL_Y + 152, 540 - 96, CELL_Y + 152, 540 - 96, CELL_Y + 84);
    glowStroke(rgba(ACC, loop), 4, 14);
    ctx.beginPath(); ctx.moveTo(540 - 96, CELL_Y + 76); ctx.lineTo(540 - 107, CELL_Y + 96); ctx.lineTo(540 - 85, CELL_Y + 96); ctx.closePath(); ctx.fillStyle = rgba(ACC, loop); ctx.fill();
  }

  // cells
  WORDS.forEach((_, i) => {
    const a = i === 0 ? 1 : unroll * here(i);
    if (a <= 0) return;
    const x = cellX(i), hot = Math.max(reading[i] >= 0 && (unroll > 0.5 || i < 4) ? Math.sin(Math.PI * clamp(reading[i])) : 0,
      sweep > 0 && sweep < 1 ? Math.max(0, 1 - Math.abs(sweep * 3 - i) * 1.6) : 0);
    const color = mix(LIT, HUES[i], tinted);
    ctx.beginPath(); ctx.roundRect(x - cw / 2, CELL_Y - ch / 2, cw, ch, 26);
    ctx.fillStyle = rgba(TH.panel, 0.9 * a); ctx.fill(); ctx.fillStyle = rgba(color, (0.12 + 0.3 * hot) * a); ctx.fill();
    glowStroke(rgba(color, a), 3.5, 14 + 22 * hot);
    label(LABELS.normal.text, x, CELL_Y, color, (1 - prog(t, 3.9, 4.2)) * a, 28);
    label(LABELS.rnn.text, x, CELL_Y, color, shown(t, LABELS.rnn) * a, lerp(46, 34, unroll));
  });

  // words
  WORDS.forEach((word, i) => {
    const a = here(i);
    if (a <= 0) return;
    const x = xOf(i), on = reading[i] >= 0, quiet = t >= 4.4 && !on ? 0.62 : 1;      // once it reads in turn, the waiting words dim
    ctx.font = '600 38px "Inter"';
    const w = Math.max(104, ctx.measureText(word).width + 52);
    ctx.beginPath(); ctx.roundRect(x - w / 2, TOK_Y - 36, w, 72, 36);
    ctx.fillStyle = rgba(TH.panel, 0.9 * a); ctx.fill(); ctx.fillStyle = rgba(HUES[i], (on ? 0.38 : 0.16) * a * quiet); ctx.fill();
    glowStroke(rgba(HUES[i], a * quiet), 3, on ? 26 : 10);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = rgba(INK, a * quiet); ctx.fillText(word, x, TOK_Y + 2);
    if (on && (i < 4 || unroll > 0.5)) pulse(x, TOK_Y + 38, cellX(i) + lerp((i - 1.5) * 56, 0, unroll), CELL_Y - ch / 2, clamp(reading[i]), HUES[i]);
  });
  if (sweep > 0 && sweep < 1) pulse(xOf(0), CELL_Y, xOf(3), CELL_Y, sweep, ACC);

  // labels under the cells
  label(LABELS.apart.text, 540, CELL_Y + 100, INK, shown(t, LABELS.apart));
  label(LABELS.same.text, 540, CELL_Y + 100, ACC, shown(t, LABELS.same));
  const lstm = eob(prog(t, LABELS.lstm.a, LABELS.lstm.a + 0.5));
  if (lstm > 0) {
    ctx.save(); ctx.translate(540, CELL_Y + 100); ctx.scale(lstm, lstm);
    ctx.beginPath(); ctx.roundRect(-262, -34, 138, 68, 18); glowFill(rgba(ACC, 1), 24);
    label('LSTM', -193, 1, TH.panel, 1, 36);
    label('lamo kura samjhinxa', -104, 1, ACC, 1, 30, 'left');
    ctx.restore();
  }

  // what the hidden state holds: a share of the bar for each word read so far, older words shrinking
  const barA = prog(t, 8.8, 9.3);
  if (barA > 0) {
    const read = [...KEEP, ...MORE].reduce((sum, t0) => sum + eo(prog(t, t0, t0 + 0.5)), 0);
    const weight = WORDS.map((_, i) => clamp(read - i) * Math.pow(DECAY, Math.max(0, read - 1 - i)));
    const total = weight.reduce((p, q) => p + q, 0);
    ctx.save(); ctx.beginPath(); ctx.roundRect(BAR.x, BAR.y, BAR.w, BAR.h, 12); ctx.fillStyle = rgba(TH.panel, 0.9 * barA); ctx.fill(); ctx.clip();
    let x = BAR.x;
    if (total > 0) weight.forEach((wt, i) => {
      const w = BAR.w * wt / total;
      ctx.fillStyle = rgba(HUES[i], 0.92 * barA); ctx.fillRect(x, BAR.y, Math.max(0, w - 2), BAR.h); x += w;
    });
    ctx.restore();
    ctx.beginPath(); ctx.roundRect(BAR.x, BAR.y, BAR.w, BAR.h, 12); ctx.lineWidth = 2.5; ctx.strokeStyle = rgba(INK, 0.6 * barA); ctx.stroke();
    label(LABELS.state.text, 540, BAR.y + 68, INK, 0.85 * shown(t, LABELS.state));
    const gone = shown(t, LABELS.forgot);
    if (gone > 0) {                            // point at the left end, where the first word used to be
      ctx.beginPath(); ctx.moveTo(BAR.x + 4, BAR.y + BAR.h + 8); ctx.lineTo(BAR.x - 8, BAR.y + BAR.h + 28); ctx.lineTo(BAR.x + 16, BAR.y + BAR.h + 28); ctx.closePath();
      ctx.fillStyle = rgba(NEG, gone); ctx.fill();
      label(LABELS.forgot.text, BAR.x + 30, BAR.y + 68, NEG, gone, 30, 'left');
    }
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>RNN</b> k ho?');
const camera = t => ({ el: rad(34), az: rad(lerp(-5, 5, t / DURATION)), S: 46, cx: 540, cy: 720, zt: 0, dist: 40 });
let newest = 0;

function render(t) {
  const k = shotAt(t), f = footageFrame(t, k), turn = ++newest;
  if (f + 1 < SP.shots[k].frames) footage(k, f + 1);         // have the next picture on its way
  return footage(k, f).then(img => {
    if (turn !== newest) return;               // a later frame was asked for while this one was loading
    window.Kit.begin(camera(t));
    window.Kit.dress();
    const diagram = E(t, T0 - 0.7, T0 + 0.1);  // during the opening the top half holds only the title
    if (diagram > 0) { ctx.save(); ctx.globalAlpha = diagram; drawExplainer(t - T0); ctx.restore(); }
    drawFootage(t, k, img);
    drawBand();
    window.Kit.end(t);
    const big = 1 - E(t, T0 - 1.0, T0 - 0.2);  // the title starts large in the middle of the top half, then moves up
    title.style.opacity = '1';
    title.style.transform = `translateY(${(big * 232).toFixed(2)}px) scale(${(1 + big * 0.85).toFixed(4)})`;
  });
}

window.Kit.start({
  duration: DURATION,
  ready: footage(0, 0),
  music: { file: '../../assets/music/bahun-ko-khasi-bgm.m4a', start: 0, volume: 0.36 },
  meta: { title: 'RNN k ho?', topic: 'Recurrent neural networks', language: 'Nepali in Roman script', format: 'character duel, split screen',
          cast: Object.values(NAMES), caption_band: [BAND.top, BAND.bottom] },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'RNN k ho?', data: { english: 'What is an RNN?' } },
    ...LINES.map(l => ({ kind: 'caption', start: l.t, end: l.end, text: l.text,
      data: { speaker: NAMES[l.who], english: l.english, clip: SP.shots[shotAt(l.t)].clip, ...(l.fixed ? { fixed: true, say: l.say } : {}) } })),
    { kind: 'label', start: T0, end: T0 + 20.8, text: WORDS.slice(0, 4).join(' '), data: { english: 'The Bahun carries the goat', role: 'example sentence' } },
    { kind: 'label', start: T0 + 20.8, end: DURATION, text: WORDS.join(' '), data: { english: 'The Bahun carries the goat and heads home', role: 'example sentence' } },
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: T0 + l.a, end: T0 + l.b, text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
