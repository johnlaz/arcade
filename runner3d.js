/* Mega Arcade Kids — behind-the-view runner engine (v1.0)
   Three lanes, jump, collect, one power-up. Each game supplies a theme:
   art, colours, obstacles and words. Uses ArcadeShell for layout and controller. */
(function () {
'use strict';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (a, n) => ((a % n) + n) % n;

/* ── drawing helpers shared with the themes ─────────────── */
function sprite(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; }
function disc(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
function oval(g, x, y, rx, ry, col, rot) { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); g.fill(); }
function box(g, x, y, w, h, r, col) {
  g.fillStyle = col; g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.fill();
}
function poly(g, pts, col) { g.fillStyle = col; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
function starPath(g, x, y, r, col) {
  const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .48 : r; p.push(x + Math.cos(a) * q, y + Math.sin(a) * q); } poly(g, p, col);
}
function rng(seed) { let s = seed * 2654435761 >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const rgb = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
function mix(a, b, t) { if (!t) return a; const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(lerp(v, y[i], t)).toString(16).padStart(2, '0')).join(''); }
function mixAll(a, b, t) {
  if (typeof a === 'string') return mix(a, b, t);
  if (typeof a === 'number') return lerp(a, b, t);
  if (Array.isArray(a)) return a.map((v, i) => mixAll(v, b[i], t));
  const out = {}; for (const k in a) out[k] = mixAll(a[k], b[k], t); return out;
}
const art = { sprite, disc, oval, box, poly, starPath, rng, mix, TAU, clamp, lerp, mod };

/* ── world constants ────────────────────────────────────── */
const SEG = 200, ROAD = 2000, CAMH = 1000, PZ = 1700, DRAW = 110, NEAR = 260;
const LANE = .66;                       // lane centres, in half-road widths
const PLAYER_W = 1000;                  // world width of the 256-unit character art
const JUMP_T = .76, GRAV = 8 / (JUMP_T * JUMP_T), JUMP_V = GRAV * JUMP_T / 2;   // peak height = 1
const CLEAR = .34;                      // feet this high get over a low obstacle
const FLY_H = 1.25;
const RAMP = 100;                       // seconds to reach top speed
const LOCKOUT = 900;                    // ms before a finished run can be restarted
const DIFF = [
  { name: 'Easy',   icon: '🌱', lives: 5, speed: [3200, 4300], gap: [1.9, 1.5],  full: .13, two: .10, tall: .30, hint: true },
  { name: 'Medium', icon: '🔥', lives: 3, speed: [4200, 5800], gap: [1.45, 1.1], full: .16, two: .30, tall: .42 },
  { name: 'Hard',   icon: '⚡', lives: 3, speed: [5200, 7200], gap: [1.15, .92], full: .20, two: .48, tall: .46 }
];
const ARROW = {
  left: '<svg viewBox="0 0 24 24"><path d="M15.5 3 5 12l10.5 9z"/></svg>',
  right: '<svg viewBox="0 0 24 24"><path d="M8.5 3 19 12 8.5 21z"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 3 2.5 14H8v7h8v-7h5.5z"/></svg>'
};

function init(theme) {
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  document.body.classList.add('shell', 'full', 'rn');
  document.body.insertAdjacentHTML('afterbegin', `
<div class="sh">
  <a href="index.html" class="sh-home" aria-label="Home">🏠</a>
  <div class="sh-hud">
    <div class="pill wide"><div class="lbl">Hearts</div><div class="val" id="livesDisplay"></div></div>
    <div class="pill"><div class="lbl">⭐ Score</div><div class="val" id="score">0</div></div>
    <div class="pill"><div class="lbl">🏆 Best</div><div class="val" id="best">0</div></div>
  </div>
  <div class="sh-slot"><button type="button" class="sh-topbtn" id="pb" aria-label="Pause" hidden>⏸</button></div>
  <main class="sh-stage">
    <canvas id="canvas"></canvas>
    <div id="rnMsg" aria-live="polite"></div>
    <button type="button" class="rn-btn" id="rnLeft" aria-label="Move left">${ARROW.left}</button>
    <button type="button" class="rn-btn" id="rnRight" aria-label="Move right">${ARROW.right}</button>
    <button type="button" class="rn-btn" id="rnJump" aria-label="Jump">${ARROW.up}</button>
  </main>
</div>
<div id="overlay">
  <div class="sh-card">
    <div class="sh-em"><canvas id="rnHero" width="300" height="300"></canvas></div>
    <div class="sh-ti" id="ovTitle">${theme.title}</div>
    <div class="sh-sub"><div class="rn-how">${theme.how}</div><div class="pad-hint">🎮 Stick or D-pad changes path · A jumps</div></div>
    <div class="sh-scr" id="finalScore"></div>
    <div class="diff-row">${DIFF.map((d, i) => `<button type="button" class="diff-btn" id="d${i + 1}">${d.icon} ${d.name}</button>`).join('')}</div>
    <div class="rn-row"><button type="button" class="rn-sound" id="rnSound" aria-label="Sound"></button><button type="button" class="sh-go" id="goBtn">${theme.go}</button></div>
    <div class="rn-ver">${theme.title.replace(/[!]/g, '')} v${theme.version}</div>
  </div>
</div>`);

  const $ = id => document.getElementById(id);
  const canvas = $('canvas'), ctx = canvas.getContext('2d'), overlay = $('overlay');
  const stage = document.querySelector('.sh-stage');

  /* ── sound ─────────────────────────────── */
  const Sound = {
    ac: null, on: store.get('runner_sound', '1') === '1',
    wake() {
      if (!this.on) return;
      try {
        if (!this.ac) { const A = window.AudioContext || window.webkitAudioContext; if (A) this.ac = new A(); }
        if (this.ac && this.ac.state === 'suspended') this.ac.resume();
      } catch (e) {}
    },
    tone(f, dur, type, vol, slide, delay) {
      if (!this.on || !this.ac) return;
      const t = this.ac.currentTime + (delay || 0), o = this.ac.createOscillator(), g = this.ac.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || .14, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      o.connect(g); g.connect(this.ac.destination); o.start(t); o.stop(t + dur + .02);
    },
    jump() { this.tone(330, .2, 'triangle', .13, 720); },
    flutter() { this.tone(620, .22, 'sine', .12, 1240); },
    move() { this.tone(240, .07, 'triangle', .07, 330); },
    coin(n) { const f = 740 * Math.pow(2, (n % 8) / 12); this.tone(f, .1, 'triangle', .13); this.tone(f * 1.5, .12, 'triangle', .09, 0, .05); },
    hit() { this.tone(170, .3, 'square', .12, 55); },
    smash() { this.tone(120, .18, 'sawtooth', .12, 50); this.tone(520, .1, 'triangle', .08); },
    power() { [392, 523, 659, 784, 1047].forEach((f, i) => this.tone(f, .16, 'triangle', .14, 0, i * .07)); },
    over() { [523, 440, 349, 262].forEach((f, i) => this.tone(f, .24, 'triangle', .13, 0, i * .14)); },
    best() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, .2, 'triangle', .14, 0, i * .11)); }
  };

  /* ── state ─────────────────────────────── */
  let diff = clamp((+store.get(theme.key + '_diff', '1') | 0) - 1, 0, 2);
  let state = 'menu';                 // menu | run | over
  let paused = false;
  let hi = +store.get(theme.key + '_hi', 0) || 0;
  let P, objs, parts = [], clock = 0, time = 0, speed = 0, score = 0, bonus = 0, lives = 3;
  let nextRow = 0, powerAt = 0, overAt = 0, shake = 0, streak = 0, lastCoin = -9, bgX = 0, milestone = 0;
  let manual = false, random = Math.random;

  const newPlayer = () => ({ d: 0, x: 0, lane: 1, h: 0, vy: 0, phase: 0, lean: 0, inv: 0, slow: 0, power: 0, buffer: 0, fluttered: false, spin: 0 });

  /* ── road shape: one long gentle loop ──── */
  const segs = [];
  (function build() {
    let y = 0;
    theme.road.forEach(([n, curve, hill]) => {
      const y0 = y, y1 = y + hill * 90;
      for (let i = 0; i < n; i++) {
        const p = i / n, edge = Math.min(1, Math.min(i, n - 1 - i) / (n * .3) + .05);
        segs.push({ curve: curve * (.5 - Math.cos(edge * Math.PI) / 2), y: lerp(y0, y1, .5 - Math.cos(p * Math.PI) / 2), props: [] });
      }
      y = y1;
    });
    const tail = 70;
    for (let i = 0; i < tail; i++) segs[segs.length - tail + i].y -= y * (.5 - Math.cos((i + 1) / tail * Math.PI) / 2);
    const R = rng(theme.seed);
    for (let i = 2; i < segs.length; i += 4) {
      const side = R() < .5 ? -1 : 1;
      // wide scenery stands further out, so it never hides the lanes
      const place = (dir, spread) => { const p = theme.props[(R() * theme.props.length) | 0]; segs[i].props.push({ p, x: dir * (1.3 + p.w / 2 / ROAD + R() * spread) }); };
      place(side, 1.3);
      if (R() < .65) place(-side, 2.4);
    }
    if (theme.arch) for (let i = 60; i < segs.length - 20; i += 120) segs[i].props.push({ p: theme.arch, x: 0 });
  })();

  /* ── canvas size ───────────────────────── */
  let W = 320, H = 480, DPR = 1, HZ = 180, KX = 1, KY = 1, RW = 160, PW = 80, JH = 90;
  function onFit(w, h) {
    W = w; H = h;
    DPR = Math.min(window.devicePixelRatio || 1, 1.5, 1600 / Math.max(w, h, 1));
    canvas.width = Math.max(1, Math.round(w * DPR)); canvas.height = Math.max(1, Math.round(h * DPR));
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    const portrait = h > w;
    // short wide screens: higher horizon and a smaller runner, so the road ahead stays in sight
    HZ = h * (portrait ? .34 : .26);
    const ground = h * (portrait ? .77 : .91);
    RW = portrait ? Math.min(w * .54, h * .36) : Math.min(w * .34, h * .64);
    KX = RW * PZ / ROAD; KY = (ground - HZ) * PZ / CAMH;
    PW = RW * PLAYER_W / ROAD * (portrait ? 1 : .92);   // character width on screen
    JH = PW * 1.0;                        // one jump unit on screen
  }

  /* ── small effects ─────────────────────── */
  function say(text) { const m = $('rnMsg'); m.textContent = text; m.className = ''; void m.offsetWidth; m.className = 'show'; }
  function burst(x, y, cols, n, power, star) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = (.3 + Math.random()) * power;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * .5, r: PW * (.025 + Math.random() * .045), col: cols[(Math.random() * cols.length) | 0], t: 0, life: .5 + Math.random() * .4, g: PW * 6, star });
    }
  }
  function rumble(ms, k) {
    try {
      if (!document.body.classList.contains('pad-mode')) { if (navigator.vibrate) navigator.vibrate(Math.round(ms / 3)); return; }
      [...navigator.getGamepads()].filter(Boolean).forEach(g => { const v = g.vibrationActuator; if (v) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k }).catch(() => {}); });
    } catch (e) {}
  }
  const playerPoint = () => ({ x: W / 2 + (P.x - camShift()) * RW, y: HZ + CAMH * KY / PZ - P.h * JH - PW * .55 });
  const camShift = () => P.x * .38;

  /* ── the course ────────────────────────── */
  const progress = () => clamp(time / RAMP, 0, 1);
  function addObstacle(type, lane, d) {
    const list = theme.obstacles[type], o = list[(random() * list.length) | 0];
    objs.push({ kind: 'ob', type, o, d, x: type === 'full' ? 0 : (lane - 1) * LANE, lane });
  }
  function addPickup(d, lane, h, power) { objs.push({ kind: power ? 'power' : 'coin', d, x: (lane - 1) * LANE, h, lane }); }
  function pickType() { const D = DIFF[diff], r = random(); return r < D.full ? 'full' : r < D.full + D.two ? 'two' : 'one'; }
  let pending = 'one';
  function makeRow() {
    const D = DIFF[diff], type = pending, d = nextRow;
    // spacing uses the cruising speed, so a slow-down after a bump never bunches rows together
    const v = lerp(D.speed[0], D.speed[1], progress());
    let low = -1;
    if (type === 'full') addObstacle('full', 1, d);
    else {
      const free = (random() * 3) | 0;
      let lanes = [0, 1, 2].filter(l => l !== free);
      if (type === 'one') lanes = [lanes[(random() * 2) | 0]];
      lanes.forEach(l => { const t = random() < D.tall ? 'tall' : 'low'; addObstacle(t, l, d); if (t === 'low') low = l; });
    }
    // the first run-up is easy on purpose
    pending = time < 6 ? 'one' : pickType();
    let gap = lerp(D.gap[0], D.gap[1], progress()) * (.94 + random() * .34);
    // there must always be time to land before and after a jump-only barrier
    if (type === 'full' || pending === 'full') gap = Math.max(gap, JUMP_T + .5);
    const dist = gap * v;
    // treats: an arc over something low, otherwise a trail through the gap
    if (low >= 0 && random() < .6) [-.17, 0, .17].forEach((s, i) => addPickup(d + s * v, low, i === 1 ? .9 : .6));
    else if (type === 'full' && random() < .7) { const l = (random() * 3) | 0; [-.17, 0, .17].forEach((s, i) => addPickup(d + s * v, l, i === 1 ? .9 : .6)); }
    const mid = d + dist * .5, lane = (random() * 3) | 0;
    if (time >= powerAt && !P.power) { addPickup(mid, lane, 0, true); powerAt = time + 22; }
    else if (random() < .75) for (let i = -1; i <= 1; i++) addPickup(mid + i * dist * .11, lane, 0);
    nextRow = d + dist;
  }

  /* ── round control ─────────────────────── */
  function hud() {
    $('score').textContent = score;
    $('best').textContent = hi;
    const max = DIFF[diff].lives, n = Math.max(0, state === 'menu' ? max : lives);
    $('livesDisplay').textContent = '❤️'.repeat(n) + '🤍'.repeat(Math.max(0, max - n));
  }
  function setDiff(n) {
    diff = n - 1; store.set(theme.key + '_diff', n);
    [1, 2, 3].forEach(i => $('d' + i).classList.toggle('active', i === n));
    if (state === 'menu') hud();
  }
  function startGame() {
    P = newPlayer(); objs = []; parts = [];
    time = 0; score = 0; bonus = 0; streak = 0; milestone = 0; lives = DIFF[diff].lives;
    speed = DIFF[diff].speed[0]; pending = 'one';
    nextRow = speed * 2.6; powerAt = 11; shake = 0;
    state = 'run'; paused = false;
    overlay.style.display = 'none';
    document.body.classList.add('rn-live');
    $('pb').textContent = '⏸';
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    Sound.wake(); say('GO!'); hud();
  }
  function togglePause() {
    if (state !== 'run') return;
    paused = !paused;
    document.body.classList.toggle('rn-live', !paused);
    $('pb').textContent = paused ? '▶️' : '⏸';
  }
  function end() {
    state = 'over'; overAt = performance.now();
    document.body.classList.remove('rn-live');
    const record = score > hi;
    if (record) { hi = score; store.set(theme.key + '_hi', hi); }
    hud();
    record ? Sound.best() : Sound.over();
    setTimeout(() => {
      if (state !== 'over') return;
      const t = theme.titles.find(x => score >= x[0]);
      $('ovTitle').textContent = t[1];
      $('finalScore').textContent = (record ? '🎊 New best! ' : '') + `Score: ${score} | Best: ${hi}`;
      $('goBtn').textContent = theme.again;
      document.body.classList.add('rn-done');
      overlay.style.display = 'flex';
    }, 800);
  }
  const restartOk = () => state === 'menu' || performance.now() - overAt > LOCKOUT;

  /* ── player actions ────────────────────── */
  function jump() {
    if (state !== 'run') { if (restartOk()) startGame(); return; }
    if (paused) { togglePause(); return; }
    if (P.power && theme.power.kind === 'fly') return;
    if (P.h <= .001 && P.vy <= 0) { P.vy = JUMP_V; Sound.jump(); }
    else if (theme.flutter && !P.fluttered) {
      P.fluttered = true; P.vy = JUMP_V * .8; Sound.flutter();
      const q = playerPoint(); burst(q.x, q.y + PW * .4, theme.sparks, 14, PW * 1.6, true);
    } else P.buffer = .18;          // pressed a moment early: jump on landing
  }
  function move(dir) {
    if (state !== 'run') return;
    if (paused) { togglePause(); return; }
    const to = clamp(P.lane + dir, 0, 2);
    if (to !== P.lane) { P.lane = to; Sound.move(); }
  }

  /* ── update ────────────────────────────── */
  function collect(o) {
    o.gone = true;
    const q = playerPoint();
    if (o.kind === 'power') {
      P.power = theme.power.secs; P.inv = 0; Sound.power(); say(theme.power.shout); rumble(300, .6);
      burst(q.x, q.y, theme.sparks, 30, PW * 3, true);
      return;
    }
    streak = time - lastCoin < 1.6 ? streak + 1 : 0; lastCoin = time;
    bonus += 5; Sound.coin(streak);
    burst(q.x, q.y, theme.sparks, 7, PW * 1.3, true);
  }
  function strike(o) {
    o.gone = true;
    const q = playerPoint();
    if (P.power && theme.power.kind === 'giant') {
      bonus += 20; Sound.smash(); shake = Math.max(shake, .2); rumble(160, .5);
      burst(q.x, q.y, o.o.bits, 22, PW * 3.4);
      return;
    }
    lives--; P.inv = 1.7; P.slow = .9; P.spin = .6; shake = .4; Sound.hit(); rumble(350, 1);
    burst(q.x, q.y, o.o.bits, 16, PW * 2.4);
    if (lives > 0) say(theme.ouch[(Math.random() * theme.ouch.length) | 0]);
    if (lives <= 0) end(); else hud();
  }
  function update(dt) {
    clock += dt;
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.t > p.life) parts.splice(i, 1); }
    shake = Math.max(0, shake - dt);
    if (state === 'menu') { P.d += 2200 * dt; P.phase += dt * 10; bgX += dt * 6 * segAt(P.d).curve; return; }
    if (state === 'over') {
      P.spin = Math.max(0, P.spin - dt);
      if (P.h > 0) { P.vy -= GRAV * dt; P.h = Math.max(0, P.h + P.vy * dt); }
      return;
    }

    const D = DIFF[diff];
    time += dt;
    const flying = P.power > 0 && theme.power.kind === 'fly';
    const base = lerp(D.speed[0], D.speed[1], progress());
    speed = base * (P.slow > 0 ? .7 : 1) * (P.power > 0 ? 1.12 : 1);
    const old = P.d;
    P.d += speed * dt;
    bgX += dt * speed / 1000 * segAt(P.d).curve;
    P.phase += dt * (9 + speed / 900);

    const tx = (P.lane - 1) * LANE, step = LANE / .13 * dt, dx = tx - P.x;
    P.x += clamp(dx, -step, step);
    P.lean = lerp(P.lean, clamp(dx / LANE * 1.6, -1, 1), Math.min(1, dt * 16));

    if (flying) { P.h += (FLY_H - P.h) * Math.min(1, dt * 6); P.vy = 0; }
    else if (P.h > 0 || P.vy > 0) {
      P.h += P.vy * dt - .5 * GRAV * dt * dt; P.vy -= GRAV * dt;
      if (P.h <= 0) {
        P.h = 0; P.vy = 0; P.fluttered = false;
        const q = playerPoint(); burst(q.x, q.y + PW * .5, theme.dust, 6, PW * .9);
        if (P.buffer > 0) { P.buffer = 0; P.vy = JUMP_V; Sound.jump(); }
      }
    }
    ['inv', 'slow', 'buffer', 'spin'].forEach(k => P[k] = Math.max(0, P[k] - dt));
    if (P.power > 0) {
      P.power -= dt;
      if (P.power <= 0) { P.power = 0; P.inv = 1.6; powerAt = Math.max(powerAt, time + 14); }
    }

    while (nextRow < P.d + (DRAW - 14) * SEG) makeRow();

    for (const o of objs) {
      if (o.gone) continue;
      let rel = o.d - P.d;
      const was = o.d - old;
      if (flying && o.kind !== 'ob' && rel < 2600 && rel > -200) {     // magnet while flying
        o.x += (P.x - o.x) * Math.min(1, dt * 9); o.h += (P.h - o.h) * Math.min(1, dt * 9);
      }
      const depth = o.kind === 'ob' ? 110 : 190;
      if (rel > depth || was < -depth) continue;
      if (o.kind === 'ob') {
        if (o.type !== 'full' && Math.abs(P.x - o.x) > .40) continue;
        if (P.power > 0) { if (theme.power.kind === 'giant') strike(o); continue; }
        if (P.inv > 0) continue;
        if (o.type !== 'tall' && P.h > CLEAR) continue;
        strike(o);
        if (state !== 'run') break;
      } else if (Math.abs(P.x - o.x) < .40 && (flying || Math.abs(P.h - o.h) < .62)) collect(o);
    }
    objs = objs.filter(o => !o.gone && o.d - P.d > -PZ);
    if (state !== 'run') return;        // the score is final once the last heart goes

    score = Math.floor(P.d / 400) + bonus;
    const m = Math.floor(score / 250);
    if (m > milestone) { milestone = m; say(`${m * 250}! ${theme.cheer}`); }
    $('score').textContent = score;

    if (theme.trail && Math.random() < dt * (P.power ? 60 : 24)) {
      const q = playerPoint();
      parts.push({ x: q.x + (Math.random() - .5) * PW * .5, y: q.y + PW * .3, vx: (Math.random() - .5) * PW, vy: PW * (.6 + Math.random()), r: PW * (.03 + Math.random() * .05), col: theme.sparks[(Math.random() * theme.sparks.length) | 0], t: 0, life: .55, g: 0, star: true });
    }
  }

  /* ── drawing ───────────────────────────── */
  const proj = Array.from({ length: DRAW }, () => ({}));
  const segAt = d => segs[mod(Math.floor(d / SEG), segs.length)];
  function heightAt(d) { const i = mod(Math.floor(d / SEG), segs.length), f = mod(d, SEG) / SEG; return lerp(segs[i].y, segs[(i + 1) % segs.length].y, f); }
  function quad(x1, y1, w1, x2, y2, w2, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x1 - w1, y1); ctx.lineTo(x2 - w2, y2); ctx.lineTo(x2 + w2, y2); ctx.lineTo(x1 + w1, y1); ctx.fill(); }
  function palette() {
    const L = 30, n = theme.phases.length, t = state === 'menu' ? 0 : time;
    const i = Math.floor(t / L), into = t - i * L, k = i > 0 && into < 3 ? 1 - into / 3 : 0;
    const now = theme.phases[i % n];
    return k ? mixAll(now, theme.phases[(i - 1) % n], k) : now;
  }
  function put(img, x, baseY, w, clipY, alpha) {
    const h = w * img.height / img.width, top = baseY - h;
    if (w < 1.5 || x + w / 2 < 0 || x - w / 2 > W || top >= clipY) return;
    const vis = Math.min(1, (clipY - top) / h);
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    ctx.drawImage(img, 0, 0, img.width, img.height * vis, x - w / 2, top, w, h * vis);
    if (alpha !== undefined) ctx.globalAlpha = 1;
  }

  function drawPlayer(sx, groundY) {
    const giant = P.power > 0 && theme.power.kind === 'giant';
    const grow = giant ? 1 + .55 * Math.min(1, (theme.power.secs - P.power) * 5, P.power * 3) : 1;
    const y = groundY - P.h * JH;
    ctx.fillStyle = `rgba(0,0,0,${.28 - Math.min(.16, P.h * .12)})`;
    ctx.beginPath(); ctx.ellipse(sx, groundY, PW * .42 * grow * (1 - Math.min(.4, P.h * .25)), PW * .09 * grow, 0, 0, TAU); ctx.fill();
    if (P.inv > 0 && state === 'run' && Math.floor(clock * 12) % 2) return;
    ctx.save();
    ctx.translate(sx, y);
    const k = PW / 256 * grow;
    ctx.scale(k, k);
    if (state === 'over') { ctx.translate(0, -110); ctx.rotate(.35 * (1 - P.spin / .6)); ctx.translate(0, 110); }
    else { ctx.rotate(P.lean * .13 + (P.spin > 0 ? Math.sin(P.spin * 30) * .2 : 0)); }
    if (giant) { const g = ctx.createRadialGradient(0, -140, 40, 0, -140, 210); g.addColorStop(0, 'rgba(255,225,80,.75)'); g.addColorStop(1, 'rgba(255,225,80,0)'); ctx.fillStyle = g; ctx.fillRect(-220, -360, 440, 440); }
    theme.drawPlayer(ctx, { phase: P.phase, air: P.h > .03, power: P.power > 0, lean: P.lean, time: clock });
    ctx.restore();
  }

  function drawObject(o, p, n, frac, playerY) {
    const f = mod((o.d - (P.d - PZ)) / SEG + frac, 1);
    const w = lerp(p.w1, p.w2, f), sx = lerp(p.x1, p.x2, f) + w * o.x, sy = lerp(p.y1, p.y2, f), unit = w / ROAD;
    const rel = o.d - P.d, close = rel < -140 ? clamp(1 + (rel + 140) / 500, 0, 1) : undefined;
    if (o.kind === 'ob') {
      put(o.o.img, sx, sy + unit * 40, o.o.w * unit, p.clip, close);
      // Easy shows a bouncing arrow over things you can jump
      if (DIFF[diff].hint && state === 'run' && o.type !== 'tall' && rel > 300 && rel < speed * 1.2 && (o.type === 'full' || o.lane === P.lane) && !P.power) {
        const aw = Math.max(26, 560 * unit), ax = o.type === 'full' ? lerp(p.x1, p.x2, f) + w * P.x : sx;
        put(hintArt, ax, sy - o.o.w * unit * o.o.img.height / o.o.img.width - aw * (.15 + .2 * Math.abs(Math.sin(clock * 8))), aw, H);
      }
    } else {
      const power = o.kind === 'power', img = power ? theme.power.img : theme.coin.img;
      const bob = Math.sin(clock * 5 + o.d * .004) * .05;
      const wpx = (power ? 700 : 400) * unit, lift = (o.h + .12 + bob) * ROAD * .5 * unit;
      if (power) { ctx.globalAlpha = .45 + .25 * Math.sin(clock * 9); disc(ctx, sx, sy - lift - wpx * .5, wpx * .75, '#fff6a8'); ctx.globalAlpha = 1; }
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(sx, sy, wpx * .32, wpx * .08, 0, 0, TAU); ctx.fill();
      put(img, sx, sy - lift, wpx, p.clip, close);
    }
  }

  const hintArt = sprite(100, 110, g => { poly(g, [50, 4, 96, 56, 70, 56, 70, 104, 30, 104, 30, 56, 4, 56], '#3a2300'); poly(g, [50, 14, 83, 50, 62, 50, 62, 96, 38, 96, 38, 50, 17, 50], '#ffd60a'); });

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const pal = palette();
    if (shake > 0) ctx.translate((Math.random() - .5) * shake * 30, (Math.random() - .5) * shake * 30);
    theme.backdrop(ctx, { W, H, HZ, pal, bgX, time: clock, art });
    const camD = P.d - PZ;
    const base = mod(Math.floor(camD / SEG), segs.length), frac = mod(camD, SEG) / SEG;
    const camY = CAMH + heightAt(P.d), camX = camShift() * ROAD;
    let x = 0, dx = -segs[base].curve * frac, maxY = H + 40;
    for (let n = 0; n < DRAW; n++) {
      const i = (base + n) % segs.length, s = segs[i], s2 = segs[(i + 1) % segs.length], p = proj[n];
      let z1 = (n - frac) * SEG, x1 = x, x2 = x + dx, y1 = s.y; const z2 = z1 + SEG, y2 = s2.y;
      x += dx; dx += s.curve;
      p.i = i; p.ok = z2 > NEAR; p.clip = maxY;
      if (!p.ok) continue;
      if (z1 < NEAR) { const t = (NEAR - z1) / SEG; x1 = lerp(x1, x2, t); y1 = lerp(y1, y2, t); z1 = NEAR; }
      p.x1 = W / 2 + (x1 - camX) * KX / z1; p.y1 = HZ + (camY - y1) * KY / z1; p.w1 = ROAD * KX / z1; p.z1 = z1;
      p.x2 = W / 2 + (x2 - camX) * KX / z2; p.y2 = HZ + (camY - y2) * KY / z2; p.w2 = ROAD * KX / z2;
      if (p.y2 >= p.y1 || p.y2 >= maxY) continue;
      let bx = p.x1, by = p.y1, bw = p.w1;
      if (by > maxY) { const t = (by - maxY) / (by - p.y2); bx = lerp(bx, p.x2, t); bw = lerp(bw, p.w2, t); by = maxY; }
      theme.slice(ctx, { i, band: (i >> 1) % 2, x1: bx, y1: by + .7, w1: bw, x2: p.x2, y2: p.y2, w2: p.w2, W, pal, quad, time: clock });
      maxY = p.y2;
    }
    // things standing on the road, far to near
    const buckets = new Map();
    if (state !== 'menu') objs.forEach(o => {
      if (o.gone) return;
      const rel = o.d - camD; if (rel < NEAR + 80 || rel > (DRAW - 2) * SEG) return;
      const n = Math.floor(rel / SEG + frac);
      if (!buckets.has(n)) buckets.set(n, []);
      buckets.get(n).push(o);
    });
    const pSeg = Math.floor(frac + PZ / SEG);
    const flying = P.power > 0 && theme.power.kind === 'fly';
    let me = null;
    for (let n = DRAW - 1; n >= 0; n--) {
      const p = proj[n];
      if (!p.ok) continue;
      if (p.z1 > NEAR + 60) {
        const scale = KX / p.z1, fade = n > DRAW - 18 ? (DRAW - n) / 18 : undefined;
        segs[p.i].props.forEach(o => {
          // an arch over the road melts away before it can block the view
          const a = o.x === 0 ? Math.min(fade === undefined ? 1 : fade, clamp((p.z1 - 3200) / 3800, 0, 1)) : fade;
          if (a !== 0) put(o.p.img, p.x1 + p.w1 * o.x, p.y1, o.p.w * scale, p.clip, a);
        });
      }
      const list = buckets.get(n);
      if (list) list.sort((a, b) => b.d - a.d);
      if (n === pSeg) {
        const f = mod(frac + PZ / SEG, 1);
        me = { x: lerp(p.x1, p.x2, f) + lerp(p.w1, p.w2, f) * P.x, y: lerp(p.y1, p.y2, f) };
        if (list) list.filter(o => o.d >= P.d).forEach(o => drawObject(o, p, n, frac));
        if (!flying) drawPlayer(me.x, me.y);
        if (list) list.filter(o => o.d < P.d).forEach(o => drawObject(o, p, n, frac));
      } else if (list) list.forEach(o => drawObject(o, p, n, frac));
    }
    if (flying && me) drawPlayer(me.x, me.y);
    parts.forEach(p => { ctx.globalAlpha = clamp((p.life - p.t) * 2.5, 0, 1); p.star ? starPath(ctx, p.x, p.y, p.r * 1.5, p.col) : disc(ctx, p.x, p.y, p.r, p.col); });
    ctx.globalAlpha = 1;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (state === 'run' && P.power > 0) {
      const w = Math.min(260, W * .6), bx = (W - w) / 2, by = 10;
      box(ctx, bx - 3, by - 3, w + 6, 20, 10, 'rgba(20,8,50,.7)');
      box(ctx, bx, by, Math.max(14, w * P.power / theme.power.secs), 14, 7, P.power < 1.6 && Math.floor(clock * 8) % 2 ? '#fff' : '#ffd60a');
    }
    if (paused) {
      ctx.fillStyle = 'rgba(15,6,45,.6)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffd60a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `${Math.min(40, W * .08)}px "Fredoka One",system-ui,sans-serif`;
      ctx.fillText('Paused', W / 2, H / 2 - 18);
      ctx.fillStyle = '#fff'; ctx.font = `${Math.min(20, W * .045)}px "Fredoka One",system-ui,sans-serif`;
      ctx.fillText('Tap or press A to keep running', W / 2, H / 2 + 20);
    }
  }

  /* ── start card portrait ───────────────── */
  const hero = $('rnHero'), hg = hero.getContext('2d');
  function drawHero() {
    hg.clearRect(0, 0, 300, 300);
    oval(hg, 150, 282, 96, 14, 'rgba(0,0,0,.3)');
    hg.save(); hg.translate(150, 280); hg.scale(.82, .82);
    theme.drawPlayer(hg, { phase: clock * 7, air: false, power: false, lean: 0, time: clock });
    hg.restore();
  }

  /* ── input ─────────────────────────────── */
  const touches = new Map();
  stage.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    e.preventDefault(); Sound.wake();
    if (state === 'run' && paused) { togglePause(); return; }
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), used: false });
  });
  window.addEventListener('pointermove', e => {
    const t = touches.get(e.pointerId); if (!t || t.used) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    t.used = true;
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1);
    else if (dy < 0) jump();
  });
  window.addEventListener('pointerup', e => {
    const t = touches.get(e.pointerId); if (!t) return;
    touches.delete(e.pointerId);
    if (!t.used && state === 'run' && performance.now() - t.t < 700) jump();
  });
  window.addEventListener('pointercancel', e => touches.delete(e.pointerId));
  [['rnLeft', () => move(-1)], ['rnRight', () => move(1)], ['rnJump', jump]].forEach(([id, act]) => {
    const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); Sound.wake(); b.classList.add('on'); if (state === 'run') act(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => b.addEventListener(n, () => b.classList.remove('on')));
  });
  window.addEventListener('contextmenu', e => e.preventDefault());
  const KEYS = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 };
  document.addEventListener('keydown', e => {
    if (['p', 'P', 'Escape'].includes(e.key)) { togglePause(); return; }
    const isJump = e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'Enter';
    if (state === 'run') {
      if (KEYS[e.key]) { e.preventDefault(); if (!e.repeat) move(KEYS[e.key]); }
      else if (isJump) { e.preventDefault(); if (!e.repeat) jump(); }
    } else if (isJump) {
      // a focused button handles Enter/Space itself
      if (document.activeElement && document.activeElement.closest('button,a')) return;
      e.preventDefault(); if (!e.repeat && restartOk()) startGame();
    }
  });
  $('goBtn').addEventListener('click', () => { if (restartOk()) startGame(); });
  [1, 2, 3].forEach(n => $('d' + n).addEventListener('click', () => { Sound.wake(); setDiff(n); }));
  const soundIcon = () => $('rnSound').textContent = Sound.on ? '🔊' : '🔇';
  $('rnSound').addEventListener('click', () => { Sound.on = !Sound.on; store.set('runner_sound', Sound.on ? '1' : '0'); soundIcon(); Sound.wake(); Sound.coin(0); });
  $('pb').addEventListener('click', togglePause);

  /* ── loop ──────────────────────────────── */
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
    if (!paused && !manual) for (let left = dt; left > 1e-4; left -= 1 / 60) update(Math.min(left, 1 / 60));
    render();
    if (overlay.style.display !== 'none' && hero.offsetParent) drawHero();
  }

  P = newPlayer(); objs = [];
  setDiff(diff + 1); soundIcon(); hud();
  Object.assign(window, { startGame, jump, move, togglePause, setDiff });
  ArcadeShell.init({
    overlay: '#overlay', pauseBtn: '#pb', onFit, draw: render,
    running: () => state === 'run', paused: () => paused, pause: togglePause,
    pad: { a: ' ', up: 'ArrowUp', left: 'ArrowLeft', right: 'ArrowRight' }
  });
  requestAnimationFrame(frame);

  // peek and fast-forward for automated testing
  window.__run = {
    get state() { return state; }, get paused() { return paused; }, get player() { return P; }, get objects() { return objs; },
    get speed() { return speed; }, get time() { return time; }, get lives() { return lives; }, get score() { return score; },
    get layout() { return { W, H, HZ, PW, JH, RW }; },
    set manual(v) { manual = v; }, set random(f) { random = f; }, step: dt => update(dt), render,
    constants: { LANE, CLEAR, JUMP_T, DIFF }
  };
}

window.Runner = { init, art };
})();
