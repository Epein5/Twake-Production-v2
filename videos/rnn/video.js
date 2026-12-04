/* RNN k ho?: a 30-second vertical video in three bands. On top, a diagram explains recurrent
   neural networks. At the bottom, the four characters from the Twake Production cartoon argue
   about it, each shown by a clip while they speak. Between the two runs the caption of what is
   being said, in Nepali written in Roman script.
   Every frame is a pure function of the time t (seconds); see ../lib/kit.js and ../render.js. */
(() => {
'use strict';

const { W, TH, ctx, TAU, clamp, lerp, prog, eio, eo, eob, E, win, rad, rgba, plain, glowStroke, glowFill, mk, show } = window.Kit;
const POS = TH.pos, NEG = TH.neg, ACC = TH.accent, INK = TH.ink, LIT = TH.lit, GRID = TH.grid;
const DURATION = 30;
const SP = window.SPRITES;
const mix = (p, q, k) => [0, 1, 2].map(i => Math.round(lerp(p[i], q[i], k)));

/* ------------------------------------------------------------------- cast */
const CAST = {
  muji: { name: 'Muji', color: POS },
  sere: { name: 'Sere', color: NEG },
  sarki: { name: 'Sarki', color: ACC },
  bahun: { name: 'Bahun', color: [255, 186, 108] },
};
const ROSTER = ['muji', 'sere', 'sarki', 'bahun'];           // the order of the face pictures in sprites.js

const LINES = [                                // [starts at, who, line, the same in English]; sprite sheets follow this order
  [0.0, 'bahun', 'RNN pani normal neural network jastai ho. <b>Haina ho Sere?</b>', 'An RNN is just like a normal neural network. Isn\'t it, Sere?'],
  [3.8, 'sere', '<b>Haina!</b> Tyo le sabai ekai choti herxa. RNN le ek ek gardai padhxa.', 'No! That one looks at everything at once. An RNN reads one piece at a time.'],
  [8.4, 'sarki', 'Ani aghi ko kura yaad rakhdai janxa. Tyo yaad nai <b>hidden state</b> ho.', 'And it keeps remembering what came before as it goes. That memory is the hidden state.'],
  [13.0, 'muji', 'Tyaso vaye harek word lai chuttai network chahinxa hola?', 'So does every word need its own separate network?'],
  [16.6, 'sarki', '<b>Chahidaina.</b> Eutai network ho, ghumi ghumi tyahi feri chalxa.', 'It does not. It is one network, and the same one runs again and again in a loop.'],
  [20.8, 'bahun', 'Lamo sentence ni sabai yaad hunxa hola. <b>Haina ho Sere?</b>', 'It must remember all of a long sentence too. Isn\'t that right, Sere?'],
  [24.6, 'sere', '<b>Hunna.</b> Lamo vayo vane suru ko kura birsinxa. Tyahi vayera <b>LSTM</b> banyo.', 'It does not. When it gets long, it forgets the beginning. That is why the LSTM was made.'],
].map(([t, who, html, english], i, all) => ({
  t, end: i + 1 < all.length ? all[i + 1][0] : DURATION, who, html, english,
  tag: mk('who', CAST[who].name.toUpperCase(), `--c:${CAST[who].color.join(',')}`),
  el: mk('line', html),
}));
const lineAt = t => { let k = 0; LINES.forEach((l, i) => { if (t >= l.t) k = i; }); return k; };

function load(src) {
  const img = new Image();
  img.ready = new Promise((ok, fail) => { img.onload = ok; img.onerror = () => fail(new Error('missing ' + src)); });
  img.src = src;
  return img;
}
const sheets = SP.lines.map(l => load(l.file)), faces = SP.cast.map(load);

/* ---------------------------------------------------- bottom: the characters */
const CLIP = { x: 60, y: 1112, w: 536, h: 390 };
function drawClip(t, k) {                      // the clip of whoever is speaking, with a screen-like finish over the tiny source
  const { x, y, w, h } = CLIP, line = LINES[k], img = sheets[k];
  const f = Math.min(SP.lines[k].frames - 1, Math.floor((t - line.t) * SP.fps));
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, 24); ctx.clip();
  ctx.fillStyle = rgba(TH.panel, 1); ctx.fillRect(x, y, w, h);
  if (img.complete && img.naturalWidth) {
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (f % SP.cols) * SP.fw + 0.5, Math.floor(f / SP.cols) * SP.fh + 0.5, SP.fw - 1, SP.fh - 1, x, y, w, h);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.17)';
  for (let yy = y; yy < y + h; yy += 4) ctx.fillRect(x, yy, w, 1.5);
  const shade = ctx.createRadialGradient(x + w / 2, y + h / 2, h * 0.4, x + w / 2, y + h / 2, w * 0.72);
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = shade; ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 24); glowStroke(rgba(CAST[line.who].color, 1), 4, 26);
}
function drawRoster(t, k) {                    // all four, with the speaker lit
  const speaker = LINES[k].who, since = t - LINES[k].t;
  ROSTER.forEach((id, row) => {
    const on = id === speaker, a = on ? 1 : 0.42, x = 632, y = 1112 + row * 100, c = CAST[id].color;
    ctx.save(); ctx.globalAlpha = a;
    ctx.beginPath(); ctx.roundRect(x, y, 124, 90, 14); ctx.save(); ctx.clip();
    if (faces[row].complete && faces[row].naturalWidth) ctx.drawImage(faces[row], x, y, 124, 90);
    ctx.restore();
    if (on) glowStroke(rgba(c, 1), 3.5, 18); else { ctx.lineWidth = 2; ctx.strokeStyle = rgba(INK, 0.5); ctx.stroke(); }
    ctx.font = '700 28px "JetBrains Mono"'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.letterSpacing = '3px';
    ctx.fillStyle = rgba(on ? c : INK, 1); ctx.fillText(CAST[id].name.toUpperCase(), x + 144, y + 34);
    ctx.letterSpacing = '0px';
    if (on) for (let b = 0; b < 4; b++) {      // a little level meter while they talk
      const hgt = 6 + 16 * Math.abs(Math.sin(since * 9 + b * 1.7));
      ctx.fillStyle = rgba(c, 0.95); ctx.fillRect(x + 146 + b * 11, y + 74 - hgt, 6, hgt);
    }
    ctx.restore();
  });
}

/* ------------------------------------------------------ top: the explainer
   A sentence goes into a network word by word. First one cell, then the same cell drawn once
   per word, then a longer sentence that pushes the first word out of its memory. */
const WORDS = ['Bahun', 'le', 'bakhra', 'bokxa', 'ani', 'ghar', 'tira', 'janxa'];
const HUES = [POS, NEG, ACC, LIT, [255, 170, 90], [170, 140, 255], [90, 230, 190], [255, 225, 110]];
const TOK_Y = 398, CELL_Y = 612, BAR = { x: 300, y: 792, w: 480, h: 38 }, PITCH = 250, X0 = 165;
const ONCE = [0.5, 2.2];                       // a normal network: all four words go in together
const READ = [4.9, 5.7, 6.5, 7.3];             // an RNN: one word at a time
const KEEP = [9.6, 10.4, 11.2, 12.0];          // the same again, now showing what it remembers
const MORE = [21.2, 22.0, 22.8, 23.6];         // four more words
const DECAY = 0.62;                            // how much of the old memory survives each new word
const LABELS = {
  normal: { a: 0, b: 4.2, text: 'NORMAL NETWORK', english: 'Normal network' },
  rnn: { a: 4.2, b: DURATION, text: 'RNN', english: 'RNN' },
  state: { a: 8.9, b: 25.0, text: 'HIDDEN STATE = yaad', english: 'Hidden state = memory' },
  apart: { a: 14.2, b: 16.7, text: 'chuttai chuttai network?', english: 'A separate network for each?' },
  same: { a: 16.9, b: 24.4, text: 'eutai network, eutai weight', english: 'One network, one set of weights' },
  forgot: { a: 25.2, b: DURATION, text: 'suru ko ‘Bahun’ birsiyo', english: 'It forgot ‘Bahun’ from the start' },
  lstm: { a: 27.0, b: DURATION, text: 'LSTM: lamo yaad rakhxa', english: 'LSTM: keeps long memories' },
};
const shown = (t, l, fi = 0.3, fo = 0.25) => (l.b >= DURATION ? prog(t, l.a, l.a + fi) : win(t, l.a, l.b, fi, fo));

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

  // which words are being read right now
  const reading = WORDS.map((_, i) => {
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
    ctx.beginPath(); ctx.moveTo(540 + 96, CELL_Y + 78); ctx.bezierCurveTo(540 + 96, CELL_Y + 160, 540 - 96, CELL_Y + 160, 540 - 96, CELL_Y + 84);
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
  label(LABELS.apart.text, 540, CELL_Y + 104, INK, shown(t, LABELS.apart));
  label(LABELS.same.text, 540, CELL_Y + 104, ACC, shown(t, LABELS.same));
  const lstm = eob(prog(t, LABELS.lstm.a, LABELS.lstm.a + 0.5));
  if (lstm > 0) {
    ctx.save(); ctx.translate(540, CELL_Y + 104); ctx.scale(lstm, lstm);
    ctx.beginPath(); ctx.roundRect(-262, -34, 138, 68, 18); glowFill(rgba(ACC, 1), 24);
    label('LSTM', -193, 1, TH.panel, 1, 36);
    label('lamo yaad rakhxa', -104, 1, ACC, 1, 30, 'left');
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
    label(LABELS.state.text, 540, BAR.y + 66, INK, 0.85 * shown(t, LABELS.state));
    const gone = shown(t, LABELS.forgot);
    if (gone > 0) {                            // point at the left end, where the first word used to be
      ctx.beginPath(); ctx.moveTo(BAR.x + 4, BAR.y + BAR.h + 8); ctx.lineTo(BAR.x - 8, BAR.y + BAR.h + 28); ctx.lineTo(BAR.x + 16, BAR.y + BAR.h + 28); ctx.closePath();
      ctx.fillStyle = rgba(NEG, gone); ctx.fill();
      label(LABELS.forgot.text, BAR.x + 30, BAR.y + 66, NEG, gone, 30, 'left');
    }
  }
}

/* ------------------------------------------------------------- one frame */
const title = mk('title', '<b>RNN</b> k ho?');
const camera = t => ({ el: rad(34), az: rad(lerp(-5, 5, t / DURATION)), S: 46, cx: 540, cy: 1250, zt: 0, dist: 40 });

function render(t) {
  const k = lineAt(t);
  window.Kit.begin(camera(t));
  window.Kit.dress();
  for (const y of [890, 1098]) {               // the lines that set the caption band apart
    ctx.beginPath(); ctx.moveTo(60, y); ctx.lineTo(960, y); ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(GRID, 0.42); ctx.stroke();
  }
  drawExplainer(t);
  drawClip(t, k);
  drawRoster(t, k);
  window.Kit.end(t);
  show(title, 1);
  LINES.forEach((line, i) => {
    const a = i === 0 ? 1 - prog(t, line.end - 0.1, line.end) : win(t, line.t, line.end, 0.12, 0.1);
    show(line.tag, a); show(line.el, a, (1 - eo(prog(t, line.t, line.t + 0.25))) * (i ? 10 : 0));
  });
}

window.Kit.start({
  duration: DURATION,
  ready: Promise.all([...sheets, ...faces].map(img => img.ready)),
  music: { file: '../../assets/music/krishna-theme-flute-cover.m4a', start: 11, volume: 0.6 },
  meta: { title: 'RNN k ho?', topic: 'Recurrent neural networks', language: 'Nepali in Roman script', format: 'character duel',
          cast: ROSTER.map(id => CAST[id].name), music: 'krishna-theme-flute-cover.m4a' },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'RNN k ho?', data: { english: 'What is an RNN?' } },
    ...LINES.map((l, i) => ({ kind: 'caption', start: l.t, end: l.end, text: plain(l.html),
      data: { speaker: CAST[l.who].name, english: l.english, clip: SP.lines[i].clip } })),
    { kind: 'label', start: 0, end: 20.8, text: WORDS.slice(0, 4).join(' '), data: { english: 'The Bahun carries the goat', role: 'example sentence' } },
    { kind: 'label', start: 20.8, end: DURATION, text: WORDS.join(' '), data: { english: 'The Bahun carries the goat and heads home', role: 'example sentence' } },
    ...Object.values(LABELS).map(l => ({ kind: 'label', start: l.a, end: l.b, text: l.text, data: { english: l.english } })),
  ],
  render,
});
})();
