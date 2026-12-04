/* Redis cache k ho?: a 30-second vertical video. Three people talk it through in a group chat,
   in Nepali written in Roman script, while the diagram below acts out what they say.
   Every frame is a pure function of the time t (seconds); see ../lib/kit.js and ../render.js. */
(() => {
'use strict';

const { W, TH, ctx, TAU, clamp, lerp, prog, eio, eo, eob, E, win, rad, rgba, plain, glowStroke, glowFill, proj, quad, mk, show } = window.Kit;
const POS = TH.pos, NEG = TH.neg, ACC = TH.accent, INK = TH.ink, LIT = TH.lit;
const DURATION = 30;

/* ------------------------------------------------------------------- chat */
const PEOPLE = {
  bibek: { name: 'Bibek', color: ACC, me: true },
  sita: { name: 'Sita', color: POS },
  anish: { name: 'Anish', color: NEG },
};
const CHAT = [                                 // [starts at, who, message, the same in English]
  [0.0, 'bibek', 'Hamro app kina yati slow xa yaar?', 'Why is our app so slow, man?'],
  [3.0, 'sita', 'Harek request database samma pugxa. Tyo nai slow ho.', 'Every request goes all the way to the database. That is the slow part.'],
  [6.6, 'bibek', 'Ani k garne ta?', 'So what do we do?'],
  [8.8, 'sita', '<b>Redis cache</b> rakh na. Barambar chahine data memory mai rakhxa.', 'Add a Redis cache. It keeps the data you need again and again in memory.'],
  [13.0, 'anish', 'Pahilo choti database bata lyauxa, ani Redis ma save garxa.', 'The first time, it fetches from the database, then saves it in Redis.'],
  [17.2, 'sita', 'Arko choti sidhai Redis bata. Database samma janai pardaina.', 'Next time it comes straight from Redis. No need to go to the database at all.'],
  [21.2, 'bibek', '800 ms bata <b>2 ms</b>? Kya babbal!', 'From 800 ms to 2 ms? Awesome!'],
  [24.4, 'anish', 'Tara data purano huna sakxa hai. Expiry (<b>TTL</b>) rakhna nabirsa.', 'But the data can go stale. Do not forget to set an expiry (TTL).'],
].map(([t, who, html, english]) => {
  const p = PEOPLE[who];
  const el = mk('msg' + (p.me ? ' me' : ''),
    `${p.me ? '' : `<div class="avatar">${p.name[0]}</div>`}<div class="who">${p.name.toUpperCase()}</div><div class="bubble">${html}</div>`,
    `--c:${p.color.join(',')}`);
  return { t, who, html, english, el };
});
const CHAT_TOP = 400, CHAT_BOTTOM = 952, GAP = 20;

function layoutChat(t) {                       // newest message at the bottom; older ones slide up and fade out at the top
  let shift = 0;
  for (let i = CHAT.length - 1; i >= 0; i--) {
    const m = CHAT[i], h = m.el.offsetHeight;
    const arrived = i === 0 ? 1 : eo(prog(t, m.t, m.t + 0.4));
    const top = CHAT_BOTTOM - shift - h + (1 - arrived) * 40;
    const a = (i === 0 ? 1 : prog(t, m.t, m.t + 0.22)) * clamp((top - (CHAT_TOP - 30)) / 60);
    m.el.style.opacity = a.toFixed(3);
    m.el.style.transform = `translateY(${top.toFixed(2)}px)`;
    shift += (h + GAP) * arrived;
  }
}
function drawTyping(t) {                       // three bouncing dots just before someone's message lands
  for (let i = 1; i < CHAT.length; i++) {
    const m = CHAT[i], a = win(t, m.t - 0.85, m.t + 0.04, 0.15, 0.08);
    if (a <= 0) continue;
    const p = PEOPLE[m.who], x = p.me ? W - 60 - 96 : 140, y = CHAT_BOTTOM + 12;
    ctx.beginPath(); ctx.roundRect(x, y, 96, 48, 24);
    ctx.fillStyle = rgba(TH.panel, 0.82 * a); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rgba(p.color, 0.7 * a); ctx.stroke();
    for (let k = 0; k < 3; k++) {
      const hop = Math.max(0, Math.sin(t * 9 - k * 0.9)) * 7;
      ctx.beginPath(); ctx.arc(x + 26 + k * 22, y + 26 - hop, 6, 0, TAU); ctx.fillStyle = rgba(p.color, a); ctx.fill();
    }
  }
}

/* ---------------------------------------------------------------- diagram
   App, Redis and database stand in a row on the floor. A request is a dot of light going out,
   and the data is a dot coming back. One unit is 46 px at the middle of the scene. */
const AX = -7.2, RX = 0, BX = 7.2;             // where the app, Redis and the database stand
const ICON_UP = 86;                            // icons float this many px above their pad
const camera = t => ({ el: rad(36), az: rad(lerp(-4, 4, t / DURATION)), S: 46, cx: 540, cy: 1296, zt: 0, dist: 40 });

const REDIS_IN = 9.7;                          // Redis is added
const FIRST = 13.5, STORE = FIRST + 2.4, FAST = 18.2;       // first request, data saved in Redis, first fast answer back
const TTL_ON = 24.9, EXPIRE = 27.2, AGAIN = 27.5, RESTORE = AGAIN + 2.4 * 0.75;

const LEGS = [], DB_BUSY = [];                 // every leg of every request: { a, b, from, to, color }
function trip(t0, kind, pace = 1) {
  const T = x => t0 + x * pace, leg = (a, b, from, to, color) => LEGS.push({ a: T(a), b: T(b), from, to, color });
  if (kind === 'database') { leg(0, 0.8, AX, BX, ACC); DB_BUSY.push([T(0.8), T(1.2)]); leg(1.2, 2.0, BX, AX, POS); }
  if (kind === 'miss') {                       // ask Redis, go on to the database, save the answer in Redis on the way back
    leg(0, 0.4, AX, RX, ACC); leg(0.7, 1.3, RX, BX, ACC); DB_BUSY.push([T(1.3), T(1.8)]);
    leg(1.8, 2.4, BX, RX, POS); leg(2.4, 2.8, RX, AX, POS);
  }
  if (kind === 'hit') { leg(0, 0.22, AX, RX, ACC); leg(0.28, 0.5, RX, AX, NEG); }
}
[0.2, 2.5, 4.8, 7.0].forEach(t0 => trip(t0, 'database'));
trip(FIRST, 'miss');
[17.7, 18.5, 19.3, 20.1, 20.9, 21.7, 22.5, 23.3, 24.1, 24.9, 25.7, 26.5].forEach(t0 => trip(t0, 'hit'));
trip(AGAIN, 'miss', 0.75);

const cachedAt = t => (t >= RESTORE ? eob(prog(t, RESTORE, RESTORE + 0.35)) : t >= STORE ? eob(prog(t, STORE, STORE + 0.35)) * (1 - prog(t, EXPIRE, EXPIRE + 0.3)) : 0);
const at = (c, x) => { const q = proj(c, x, 0, 0); return [q[0], q[1] - ICON_UP, q[1]]; };       // icon centre x, y and pad centre y

function pad(c, x, color, a) {
  quad(c, x - 1.75, -1.75, x + 1.75, 1.75, 0);
  ctx.fillStyle = rgba(color, 0.15 * a); ctx.fill(); glowStroke(rgba(color, 0.75 * a), 2.5, 20);
}
function phone(x, y, a) {
  ctx.beginPath(); ctx.roundRect(x - 44, y - 72, 88, 144, 16);
  ctx.fillStyle = rgba(TH.panel, 0.88 * a); ctx.fill(); glowStroke(rgba(LIT, a), 3.5, 16);
  ctx.fillStyle = rgba(LIT, 0.78 * a);
  for (const [dy, w] of [[-46, 52], [-26, 36], [-6, 52]]) { ctx.beginPath(); ctx.roundRect(x - 26, y + dy, w, 9, 4); ctx.fill(); }
  ctx.beginPath(); ctx.arc(x, y + 50, 7, 0, TAU); ctx.fill();
}
function memory(x, y, a, s, held) {            // Redis: three slabs of memory; the top one lights up while it holds the data
  for (let k = 0; k < 3; k++) {
    const top = y + (26 - k * 42) * s, on = k === 2 ? held : 0;
    ctx.beginPath(); ctx.roundRect(x - 62 * s, top, 124 * s, 34 * s, 9 * s);
    ctx.fillStyle = rgba(TH.panel, 0.88 * a); ctx.fill();
    ctx.fillStyle = rgba(NEG, 0.2 * a); ctx.fill();
    if (on > 0) glowFill(rgba(ACC, on * a), 26);
    glowStroke(rgba(on > 0.5 ? ACC : NEG, a), 3.5, 16);
    if (on > 0.5) {
      ctx.font = `700 ${Math.round(21 * s)}px "JetBrains Mono"`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(TH.panel, on * a); ctx.fillText('data', x, top + 18 * s);
    }
  }
}
function cylinder(x, y, a, busy) {             // the database
  const rx = 56, ry = 17, h = 104, top = y - h / 2, bot = y + h / 2;
  ctx.beginPath(); ctx.moveTo(x - rx, top); ctx.lineTo(x - rx, bot); ctx.ellipse(x, bot, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(x + rx, top); ctx.ellipse(x, top, rx, ry, 0, 0, Math.PI, true); ctx.closePath();
  ctx.fillStyle = rgba(TH.panel, 0.88 * a); ctx.fill();
  ctx.fillStyle = rgba(POS, (0.16 + 0.34 * busy) * a); ctx.fill(); glowStroke(rgba(POS, a), 3.5, 16 + 22 * busy);
  ctx.beginPath(); ctx.ellipse(x, top, rx, ry, 0, 0, TAU);
  for (const yy of [top + h / 3, top + 2 * h / 3]) { ctx.moveTo(x + rx, yy); ctx.ellipse(x, yy, rx, ry, 0, 0, Math.PI); }
  ctx.lineWidth = 3; ctx.strokeStyle = rgba(POS, a); ctx.stroke();
}

function drawDiagram(t, c) {
  const A = at(c, AX), R = at(c, RX), B = at(c, BX);
  const redis = eob(prog(t, REDIS_IN, REDIS_IN + 0.6)), redisA = prog(t, REDIS_IN, REDIS_IN + 0.3);
  const resting = E(t, 17.6, 18.4) * (1 - E(t, EXPIRE + 0.1, EXPIRE + 0.6));      // the database has nothing to do while Redis answers
  const dbA = lerp(1, 0.4, resting);
  const busy = DB_BUSY.some(([a, b]) => t >= a && t <= b) ? 0.6 + 0.4 * Math.sin(t * 22) : 0;

  pad(c, AX, LIT, 1); pad(c, BX, POS, dbA);
  if (redisA > 0) pad(c, RX, NEG, redisA);

  ctx.beginPath(); ctx.moveTo(A[0] + 58, A[1]); ctx.lineTo(B[0] - 70, B[1]);                    // the wire requests travel along
  ctx.setLineDash([4, 12]); ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = rgba(INK, 0.32); ctx.stroke(); ctx.setLineDash([]);

  for (const leg of LEGS) {                    // dots of light, each with a short tail
    if (t < leg.a || t > leg.b) continue;
    const k = eio((t - leg.a) / (leg.b - leg.a));
    for (let tail = 6; tail >= 0; tail--) {
      const p = at(c, lerp(leg.from, leg.to, clamp(k - tail * 0.035)));
      ctx.beginPath(); ctx.arc(p[0], p[1], 12 - tail * 1.4, 0, TAU);
      if (tail === 0) glowFill(rgba(leg.color, 1), 26); else { ctx.fillStyle = rgba(leg.color, 0.34 - tail * 0.045); ctx.fill(); }
    }
  }

  phone(A[0], A[1], 1);
  cylinder(B[0], B[1], dbA, busy);
  if (redisA > 0) {
    memory(R[0], R[1], redisA, redis, cachedAt(t));
    const ring = prog(t, TTL_ON, TTL_ON + 0.4);                                                // the expiry timer runs down, then starts again
    if (ring > 0) {
      const left = t >= RESTORE ? eo(prog(t, RESTORE, RESTORE + 0.4)) : 1 - prog(t, TTL_ON + 0.1, EXPIRE);
      ctx.beginPath(); ctx.arc(R[0], R[1], 98, 0, TAU); ctx.lineWidth = 5; ctx.strokeStyle = rgba(INK, 0.16 * ring); ctx.stroke();
      if (left > 0.004) { ctx.beginPath(); ctx.arc(R[0], R[1], 98, -TAU / 4, -TAU / 4 + TAU * left); glowStroke(rgba(ACC, ring), 6, 18); }
      ctx.font = '700 23px "JetBrains Mono"'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = rgba(ACC, ring); ctx.fillText('TTL', R[0] + 80, R[1] - 88);
    }
  }
  return { A, R, B, redisA, dbA };
}

/* -------------------------------------------------------------- DOM layer */
const names = Object.values(PEOPLE).map(p => `<i style="color:rgb(${p.color})">${p.name}</i>`).join('·');
const dom = {
  title: mk('title', '<b>Redis</b> cache k ho?'),
  people: mk('people', names),
  app: mk('node', 'APP'),
  redis: mk('node', 'REDIS<small>memory</small>'),
  db: mk('node', 'DATABASE<small>disk</small>'),
  badge: mk('badge', '800 ms'),
};
const POPS = [                                 // what Redis says, above its icon
  [FIRST + 0.4, FIRST + 1.4, 'xaina!', INK, 'Not here!'], [STORE, STORE + 1.0, 'save bhayo', ACC, 'Saved'], [17.92, 18.9, 'xa!', ACC, 'Got it!'],
  [EXPIRE, EXPIRE + 1.2, 'expire bhayo', NEG, 'Expired'], [RESTORE, DURATION, 'feri save bhayo', ACC, 'Saved again'],
].map(([a, b, text, color, english]) => ({ a, b, text, english, el: mk('pop', text, `color:rgb(${color})`) }));

function place(el, x, y) { el.style.left = x.toFixed(1) + 'px'; el.style.top = y.toFixed(1) + 'px'; }
function updateDom(t, s) {
  show(dom.title, 1); show(dom.people, 0.9);
  place(dom.app, s.A[0], s.A[2] + 62); show(dom.app, 1);
  place(dom.db, s.B[0], s.B[2] + 62); show(dom.db, s.dbA);
  place(dom.redis, s.R[0], s.R[2] + 62); show(dom.redis, s.redisA);

  const fast = t >= FAST;                      // how long the app waited for its last answer
  dom.badge.textContent = fast ? '2 ms' : '800 ms';
  dom.badge.style.color = `rgb(${fast ? ACC : INK})`;
  const bump = 1 + 0.3 * (1 - eo(prog(t, FAST, FAST + 0.5))) * (fast ? 1 : 0) + 0.28 * Math.sin(Math.PI * prog(t, 21.3, 22.0));
  place(dom.badge, s.A[0], s.A[1] - 158);
  dom.badge.style.opacity = '1';
  dom.badge.style.transform = `scale(${bump.toFixed(4)})`;

  for (const p of POPS) { place(p.el, s.R[0], s.R[1] - 172); show(p.el, win(t, p.a, p.b, 0.15, 0.25), (1 - eo(prog(t, p.a, p.a + 0.3))) * 14); }
}

window.Kit.start({
  duration: DURATION,
  meta: { title: 'Redis cache k ho?', topic: 'Redis caching', language: 'Nepali in Roman script', format: 'group chat' },
  timeline: [
    { kind: 'title', start: 0, end: DURATION, text: 'Redis cache k ho?', data: { english: 'What is a Redis cache?' } },
    ...CHAT.map((m, i) => ({ kind: 'caption', start: m.t, end: i + 1 < CHAT.length ? CHAT[i + 1].t : DURATION, text: plain(m.html),
      data: { speaker: PEOPLE[m.who].name, english: m.english } })),
    ...POPS.map(p => ({ kind: 'label', start: p.a, end: p.b, text: p.text, data: { speaker: 'Redis', english: p.english } })),
  ],
  render(t) {
    const c = camera(t);
    window.Kit.begin(c);
    const state = drawDiagram(t, c);
    window.Kit.dress();
    drawTyping(t);
    window.Kit.end(t);
    layoutChat(t);
    updateDom(t, state);
  },
});
})();
