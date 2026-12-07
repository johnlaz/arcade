/* Mega Arcade Kids — shared fit-to-screen and game-controller layer (v1.3)
   ArcadeShell.init({
     overlay:  '#overlay',            start / game-over screen (visible = menu)
     running:  () => bool,            a round is in progress
     paused:   () => bool,
     pause:    () => {},              toggle pause (omit if the game has none)
     canvas, size:[w,h], draw,        fixed-size board, scaled to fit and drawn sharp
     onFit:    (w,h) => {},           or handle the stage size yourself
     pad:      {up,down,left,right,a,b,y,lb,rb}   key name to send, or a function
     stick:    false,                 stop the left stick sending direction keys
     analog:   (x,y,frames) => {},    smooth stick movement while playing
     targets:  () => [elements]       tap games: the pad moves a highlight between these
     size:     (w,h) => [lw,lh]       instead of a fixed size: choose one to suit the stage
     onSize:   (lw,lh) => {},         told the board size after each fit
     box:      '#box', maxScale,      scale a fixed HTML layout to fit the stage
     pausable: true, onPause(on)      the shell owns the pause button, "Paused" cover and P / Esc
   })  → { fit(), screenPos(x,y), point(event), loop(tick,draw), toggle(), paused, manual, step(n) } */
(function () {
  'use strict';
  const $ = s => typeof s === 'string' ? document.querySelector(s) : s;
  const BTN = { a: 0, b: 1, y: 3, lb: 4, rb: 5, start: 9, up: 12, down: 13, left: 14, right: 15 };
  const DIRS = ['up', 'down', 'left', 'right'];

  /* Some Android installs report 100dvh taller than the visible screen, which pushes the bottom
     controls out of sight. Size the page from the smallest height the browser reports. */
  function appHeight() {
    const d = document.documentElement, vv = window.visualViewport;
    let probe = document.getElementById('sh-svh');
    if (!probe && document.body) {
      probe = document.createElement('div'); probe.id = 'sh-svh'; probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:100svh;visibility:hidden;pointer-events:none';
      document.body.appendChild(probe);
    }
    const list = [window.innerHeight, d.clientHeight, vv && vv.height * vv.scale, probe && probe.offsetHeight].filter(n => n > 0);
    if (list.length) d.style.setProperty('--app-h', Math.floor(Math.min.apply(null, list) + 0.01) + 'px');
  }
  function watchHeight(then) {
    const run = () => { appHeight(); if (then) then(); };
    const soon = () => { run(); setTimeout(run, 120); setTimeout(run, 600); };   // phones report new sizes late
    ['resize', 'orientationchange', 'pageshow'].forEach(t => window.addEventListener(t, soon));
    document.addEventListener('fullscreenchange', soon);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', soon);
    soon();
  }

  function init(cfg) {
    const body = document.body;
    const stage = $('.sh-stage');
    const overlay = $(cfg.overlay);
    const home = $('.sh-home');
    const pauseBtn = cfg.pauseBtn ? $(cfg.pauseBtn) : null;
    body.classList.add('shell');

    /* ── fit the board to the space available ── */
    function fit() {
      const w = stage.clientWidth, h = stage.clientHeight;
      if (!w || !h) return;
      if (cfg.canvas && cfg.size) {
        const c = cfg.canvas, sz = typeof cfg.size === 'function' ? cfg.size(w, h) : cfg.size;
        const lw = api.lw = sz[0], lh = api.lh = sz[1];
        const edge = c.offsetWidth - c.clientWidth || (typeof cfg.size === 'function' ? 0 : 6);
        const s = Math.max(0.1, Math.min((w - edge - 2) / lw, (h - edge - 2) / lh));
        const cw = Math.floor(lw * s), ch = Math.floor(lh * s);
        c.style.width = cw + 'px'; c.style.height = ch + 'px';
        const dpr = Math.min(window.devicePixelRatio || 1, 3);
        const bw = Math.round(cw * dpr), bh = Math.round(ch * dpr);
        if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
        c.getContext('2d').setTransform(bw / lw, 0, 0, bh / lh, 0, 0);
        api.scale = bw / lw;
        if (cfg.onSize) cfg.onSize(lw, lh);
      }
      const box = cfg.box && $(cfg.box);
      if (box && box.offsetWidth && box.offsetHeight) {
        const s = Math.min((w - 4) / box.offsetWidth, (h - 4) / box.offsetHeight, cfg.maxScale || 1.7);
        box.style.transform = 'scale(' + s + ')';
        api.scale = s;
      }
      if (cfg.onFit) cfg.onFit(w, h);
      if (cfg.draw) cfg.draw();
    }
    const api = {
      fit, scale: 1,
      screenPos(x, y) {
        const c = cfg.canvas, r = c.getBoundingClientRect();
        return { x: r.left + c.clientLeft + x * c.clientWidth / api.lw,
                 y: r.top + c.clientTop + y * c.clientHeight / api.lh };
      },
      /* where a mouse or touch landed, in board coordinates */
      point(e) {
        const c = cfg.canvas, r = c.getBoundingClientRect(), k = r.width / c.offsetWidth || 1;
        return { x: (e.clientX - r.left - c.clientLeft * k) * api.lw / (c.clientWidth * k),
                 y: (e.clientY - r.top - c.clientTop * k) * api.lh / (c.clientHeight * k) };
      },
      /* run tick() 60 times a second on any screen (60, 90 or 120 Hz), draw() every frame */
      manual: false,
      loop(tick, draw) {
        const STEP = 1000 / 60;
        let acc = 0, was = performance.now();
        api.step = n => { for (let i = 0; i < (n || 1); i++) if (!isPaused()) tick(); if (draw) draw(); };
        (function frame(now) {
          requestAnimationFrame(frame);
          const d = Math.max(0, Math.min(100, (now || was) - was)); was = now || was;
          if (api.manual || isPaused()) acc = 0;
          else for (acc += d; acc > STEP - 1.5; acc -= STEP) tick();
          if (draw && !api.manual) draw();
        })(was);
      },
      get paused() { return isPaused(); },
      toggle() { if (cfg.pause) cfg.pause(); }
    };

    /* ── top-right slot: pause while playing, full screen on menus ── */
    const slot = $('.sh-slot');
    const fsBtn = document.createElement('button');
    fsBtn.type = 'button'; fsBtn.className = 'sh-topbtn sh-fs'; fsBtn.textContent = '⛶';
    fsBtn.setAttribute('aria-label', 'Full screen');
    const canFs = !!(document.fullscreenEnabled && document.documentElement.requestFullscreen);
    fsBtn.addEventListener('click', () => {
      try {
        const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
    });
    slot.appendChild(fsBtn);

    /* ── built-in pause ── */
    let ownPause = false, veil = null, ownBtn = pauseBtn;
    if (cfg.pausable) {
      if (!ownBtn) {
        ownBtn = document.createElement('button'); ownBtn.type = 'button'; ownBtn.className = 'sh-topbtn';
        ownBtn.hidden = true; ownBtn.setAttribute('aria-label', 'Pause'); slot.appendChild(ownBtn);
      }
      ownBtn.textContent = '⏸';
      veil = document.createElement('button'); veil.type = 'button'; veil.className = 'sh-veil'; veil.hidden = true;
      veil.innerHTML = '<b>Paused</b><span>Tap to keep playing</span>';
      stage.appendChild(veil);
      const setPause = on => {
        on = !!on && !!(cfg.running && cfg.running());
        if (on === ownPause) return;
        ownPause = on; veil.hidden = !on; ownBtn.textContent = on ? '▶️' : '⏸';
        if (cfg.onPause) cfg.onPause(on);
      };
      cfg.paused = () => ownPause;
      cfg.pause = () => setPause(!ownPause);
      api.unpause = () => setPause(false);
      ownBtn.addEventListener('click', () => { ownBtn.blur(); cfg.pause(); });
      veil.addEventListener('click', () => setPause(false));
      document.addEventListener('keydown', e => { if (!e.repeat && (e.key === 'p' || e.key === 'P' || e.key === 'Escape')) cfg.pause(); });
    }

    const menuOpen = () => !!overlay && getComputedStyle(overlay).display !== 'none';
    const isPaused = () => !!(cfg.paused && cfg.paused());
    const isRunning = () => !!(cfg.running && cfg.running());
    function state() {
      if (menuOpen()) return 'menu';
      if (isRunning() && isPaused()) return 'paused';
      if (!isRunning()) return 'idle';
      return cfg.targets ? 'ui' : 'play';
    }
    function syncSlot(st) {
      if (cfg.pausable && ownPause && !isRunning()) { ownPause = false; veil.hidden = true; ownBtn.textContent = '⏸'; }
      const showPause = !!ownBtn && st !== 'menu' && isRunning();
      if (ownBtn && ownBtn.hidden === showPause) ownBtn.hidden = !showPause;
      const showFs = canFs && !showPause;
      if (fsBtn.hidden === showFs) fsBtn.hidden = !showFs;
    }

    /* ── controller mode ── */
    let padMode = false, focusEl = null, wake = null;
    async function keepAwake() {
      try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } }
      catch (e) { wake = null; }
    }
    function setFocus(el) {
      if (focusEl) focusEl.classList.remove('sh-focus');
      focusEl = el || null;
      if (focusEl) {
        focusEl.classList.add('sh-focus');
        if (focusEl.scrollIntoView) focusEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    function setPadMode(on) {
      if (padMode === on) return;
      padMode = on;
      body.classList.toggle('pad-mode', on);
      if (on) { keepAwake(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); }
      else setFocus(null);
      requestAnimationFrame(fit);
    }
    window.addEventListener('pointerdown', e => { if (e.isTrusted) setPadMode(false); }, true);

    const visible = el => el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    function candidates(st) {
      let list;
      if (st === 'menu') list = [...overlay.querySelectorAll('button,input,a[href]'), home];
      else if (st === 'paused') list = [ownBtn, home];
      else list = [...cfg.targets(), home];
      return list.filter(visible);
    }
    function primary(st, list) {
      if (st === 'menu') return list.find(e => e.classList.contains('sh-go')) || list[0];
      if (st === 'paused') return ownBtn;
      return list[0];
    }
    const centre = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
    function navigate(dir, list) {
      if (!focusEl || !list.includes(focusEl)) { setFocus(list[0]); return; }
      if (focusEl.type === 'range' && (dir === 'left' || dir === 'right')) {
        dir === 'left' ? focusEl.stepDown() : focusEl.stepUp();
        focusEl.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      const from = centre(focusEl);
      let best = null, bestCost = Infinity;
      list.forEach(el => {
        if (el === focusEl) return;
        const p = centre(el), dx = p.x - from.x, dy = p.y - from.y;
        const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
        const side = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
        if (along <= 4) return;
        const cost = along + side * 2;
        if (cost < bestCost) { best = el; bestCost = cost; }
      });
      if (best) setFocus(best);
    }

    /* ── key events the games already understand ── */
    const held = {};
    function send(type, key) {
      const code = key === ' ' ? 'Space' : key.length === 1 ? 'Key' + key.toUpperCase() : key;
      document.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles: true, cancelable: true }));
    }
    function release(name) { if (held[name]) { send('keyup', held[name]); delete held[name]; } }
    function releaseAll() { Object.keys(held).forEach(release); }

    let prev = {}, stickDir = null, lastState = null, lock = 0, rep = { dir: null, t: 0 }, last = performance.now();
    function pause() { if (cfg.pause) cfg.pause(); }

    function poll(now) {
      requestAnimationFrame(poll);
      const ms = Math.min(now - last, 100); last = now;
      let st = state();
      syncSlot(st);
      if (st !== 'menu' && overlay && overlay.contains(document.activeElement)) document.activeElement.blur();
      if (st !== lastState) {
        releaseAll();
        // a short guard so mashing A does not skip the results screen
        if (st === 'menu' && lastState !== null) lock = 600;
        setFocus(null);
        lastState = st;
      }
      if (lock > 0) lock -= ms;

      const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
      if (!pads.length) { prev = {}; return; }
      const down = {};
      let x = 0, y = 0;
      pads.forEach(p => {
        for (const n in BTN) { const b = p.buttons[BTN[n]]; if (b && (b.pressed || b.value > 0.5)) down[n] = true; }
        const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
        if (Math.abs(ax) > Math.abs(x)) x = ax;
        if (Math.abs(ay) > Math.abs(y)) y = ay;
      });
      // one direction at a time from the stick, with a little stickiness
      const mag = d => d === 'left' ? -x : d === 'right' ? x : d === 'up' ? -y : y;
      if (stickDir && mag(stickDir) < 0.35) stickDir = null;
      const lead = Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
      if (mag(lead) > 0.55 && (!stickDir || mag(lead) > mag(stickDir) + 0.15)) stickDir = lead;
      if (stickDir && (st !== 'play' || cfg.stick !== false)) down[stickDir] = true;

      if (Object.keys(down).length || Math.abs(x) > 0.5 || Math.abs(y) > 0.5) setPadMode(true);
      const hit = n => down[n] && !prev[n];

      if (st === 'play') {
        const map = cfg.pad || {};
        for (const n in map) {
          const act = map[n];
          if (hit(n)) { if (typeof act === 'function') act(); else { held[n] = act; send('keydown', act); } }
          else if (!down[n]) release(n);
        }
        if (cfg.analog && (Math.abs(x) > 0.18 || Math.abs(y) > 0.18)) {
          setPadMode(true);
          cfg.analog(Math.abs(x) > 0.18 ? x : 0, Math.abs(y) > 0.18 ? y : 0, ms / (1000 / 60));
        }
        if (hit('start')) pause();
      } else if (padMode && st !== 'idle') {
        const list = candidates(st);
        const dir = DIRS.find(d => down[d]) || null;
        if (!focusEl || !list.includes(focusEl)) {
          // no highlight yet (or its card was matched): show one before moving it
          const gone = st === 'ui' && focusEl && focusEl.isConnected ? centre(focusEl) : null;
          const near = el => { const p = centre(el); return Math.hypot(p.x - gone.x, p.y - gone.y); };
          setFocus(gone ? list.filter(el => el !== home).sort((a, b) => near(a) - near(b))[0] : primary(st, list));
          if (dir) rep = { dir, t: 420 };
        }
        if (dir && (dir !== rep.dir)) { navigate(dir, list); rep = { dir, t: 420 }; }
        else if (dir) { rep.t -= ms; if (rep.t <= 0) { navigate(dir, list); rep.t = 180; } }
        else rep.dir = null;
        if (lock <= 0) {
          if (hit('a') && focusEl) focusEl.click();
          else if (hit('start')) {
            if (st === 'paused') pause();
            else if (st === 'menu') { const go = primary(st, list); if (go) go.click(); }
            else pause();
          } else if (st === 'ui') {
            ['y', 'lb', 'rb', 'b'].forEach(n => { const f = cfg.pad && cfg.pad[n]; if (f && hit(n)) f(); });
          }
        }
      }
      prev = down;
    }

    let toastEl = null, toastTimer = null;
    function toast(text) {
      if (toastEl) toastEl.remove();
      clearTimeout(toastTimer);
      toastEl = document.createElement('div'); toastEl.className = 'sh-toast'; toastEl.textContent = text;
      body.appendChild(toastEl);
      toastTimer = setTimeout(() => { toastEl.remove(); toastEl = null; }, 2600);
    }
    window.addEventListener('gamepadconnected', () => toast('🎮 Controller ready'));
    window.addEventListener('gamepaddisconnected', () => {
      const left = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean).length : 0;
      if (left) return;
      releaseAll(); setPadMode(false);
      if (isRunning() && !isPaused()) pause();
      toast('🎮 Controller disconnected');
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { releaseAll(); if (isRunning() && !isPaused()) pause(); }
      else if (padMode) keepAwake();
    });

    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => requestAnimationFrame(fit));
      ro.observe(stage);
      if (cfg.box) ro.observe($(cfg.box));
    }
    watchHeight(() => requestAnimationFrame(fit));
    appHeight();
    fit();
    syncSlot(state());
    requestAnimationFrame(poll);
    return api;
  }

  window.ArcadeShell = { init };
})();
