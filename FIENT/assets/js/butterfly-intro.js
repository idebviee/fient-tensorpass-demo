/* =====================================================================
   FIENT — assets/js/butterfly-intro.js
   Cinematic intro · BATCH 1  (Scene 01 → Scene 02 → Scene 03)
   -----------------------------------------------------------------------
   Loaded only on Home, after analytics.js and main.js; touches nothing in
   them. It runs the layered stage built in index.html / intro.css:

     Scene 01  THE THRESHOLD   stillness; "Fient" · "memories in a jar." ·
                               CLICK TO BEGIN (all HTML/CSS — see intro.css)
     Scene 02  THE AWAKENING   the butterfly resolves, completely still;
                               breath; antennae; a first tremor; wings
                               that slowly gather; a lift; the journey
     Scene 03  FIRST MEMORY    the camera, until now an observer, begins to
               TUNNEL          travel: the plates zoom about their own
                               vanishing points, the tunnel's near edge
                               rushes past faster than its far end
                               (parallax), light streams outward, and the
                               butterfly flies INTO the picture

   HOW IT MOVES
     · One Web Animations timeline, built once (in idle time, while the
       visitor is still on the threshold) and started by the click. Only
       transform and opacity are animated — compositor work, no per-frame
       script, no animation library.
     · Curves are composed, not tweened: monotone cubic (PCHIP) for zoom,
       scale and camera roll; a Hermite spline through waypoints for the
       butterfly's flight, with bank derived from its real lateral
       velocity, a slow two-frequency drift, and a wing-beat "score"
       (tremors → gathering beats → full flight) with seeded variation.
     · Everything is positioned from the REAL viewport (measure()): the
       plates are cropped with the same maths as CSS `cover`, so a phone
       is recomposed around each plate's vanishing point, not shrunk.

   MODES  static  — prefers-reduced-motion (or no Web Animations): a still
                    threshold with the same content; no film.
          lite    — weak devices (saveData / <=2GB / <=2 cores): the same
                    film, fewer and cheaper layers.
          full    — everything.

   PUBLIC SURFACE
     window.FientIntro { completed, state, scene, mode, scenes, begin(),
                         skip(), debug }
     DOM events: fient:introSceneChange {scene}
                 fient:butterflyAwakeningComplete   (at take-off)
                 fient:introComplete {reason}
     dataLayer (via pushDataLayerEvent, only if reached):
                 butterfly_journey_started · memory_tunnel_viewed
                 (enter_fient belongs to Scene 08 and is NOT fired here)

   BATCH 1 BOUNDARY
     completeBatch1() is the single place the film ends. Scene 04
     (Discover Our Scents) will replace that one call with the next
     scene's start; nothing after the tunnel exists yet.
   ===================================================================== */

(function () {
  'use strict';

  window.FientIntro = window.FientIntro || { completed: false };
  const intro = document.getElementById('fient-intro');
  if (!intro) { window.FientIntro.completed = true; return; }

  const $ = (id) => document.getElementById(id);
  const $q = (sel) => intro.querySelector(sel);


  /* ===================================================================
     1. CONFIGURATION — every number the film depends on
     =================================================================== */

  /* Scenes. FUTURE: Scene 04+ register here with their own plate + a
     timeline segment appended after the tunnel. */
  const SCENES = [
    { id: 'threshold', label: 'Scene 01 · The threshold' },
    { id: 'awakening', label: 'Scene 02 · The awakening' },
    { id: 'tunnel',    label: 'Scene 03 · First Memory Tunnel' }
  ];

  /* Time line, seconds after the click. */
  const T = {
    resolve: [0.5, 3.4],     // the butterfly arrives out of the light — completely still
    breath: 4.4,             // its body begins to breathe
    antenna: [4.7, 5.4],     // antennae wake
    quiver: 5.7,             // first tremor of the wings; the world's motes grow livelier
    lift: 10.8,              // it leaves the water
    journey: 11.4,           // the journey has begun
    bloomStart: 14.2,        // the light ahead begins to fill the frame
    cut: 17.2,               // peak of the white-out: scenes swap beneath it
    bloomEnd: 20.0,          // the tunnel has fully appeared
    observeEnd: 21.0,        // static observation ends — the camera starts to travel
    exitStart: 27.0,         // Batch-1 hand-over begins (temporary; Scene 04 replaces it)
    end: 29.4
  };

  const SEED = 11;
  const OVERSCAN = 0.04;     // must match .intro-plate { inset: -4% }
  const BLOOM_CORE = 90;     // px — the bloom's 15% stop at scale 1 (see .intro-bloom)
  const SREST = 1.6;         // the scale the bloom settles at once the tunnel is revealed

  /* Plates: native size + the image-fraction position of each one's vanishing-point light. */
  const PLATES = {
    opening: { w: 1536, h: 1024, vp: { x: 0.4837, y: 0.5566 } },
    tunnel:  { w: 1536, h: 1024, vp: { x: 0.5111, y: 0.5693 } }
  };
  const OPENING_URL = 'assets/images/intro-opening-environment.jpg';
  const TUNNEL_URL = 'assets/images/intro-memory-tunnel-01.jpg';
  const REST = { x: 0.495, y: 0.735 };           // where the butterfly settles on the opening plate (image fractions)
  const BUTTERFLY = { widthOfPlate: 0.175, maxWidthOfViewport: 0.58 };

  /* Zoom is exponential: scale = exp(ln-z). [seconds, ln-z] */
  const ZOOM_OPENING = [[0, 0], [10.8, 0.04], [11.6, 0.07], [13.4, 0.26], [15.4, 0.50], [17.0, 0.68], [17.6, 0.72]];
  const ZOOM_TUNNEL  = [[17.2, 0], [18.8, 0.02], [21, 0.05], [22.6, 0.22], [24.4, 0.50], [26.2, 0.78], [28, 0.96], [29.4, 1.02]];
  const RIM_EXPONENT = { mid: 1.4, outer: 1.9 };  // the rims zoom faster than the plate: parallax

  /* Slow camera roll, degrees. Kept tiny so the plates' overscan always covers the corners. */
  const ROLL = [[0, 0], [10.8, 0], [12.6, -0.5], [14.6, 0.4], [16.6, -0.3], [18.6, 0.25], [21, 0.15], [23, -0.35], [25.4, 0.45], [27.6, -0.2], [29.4, 0]];

  /* Wing-beat score for the awakening: [start s, duration s, amplitude deg].
     Tremors that gather, ending in the beat whose down-stroke lifts it off the water. */
  const BEATS_OPENING = [[5.7, 1.6, 5], [7.5, 1.7, 14], [9.0, 1.6, 30], [10.0, 1.15, 54]];

  /* Flight, opening: waypoints along the line from where it rests to the light at the end of the arch.
     [seconds, along (0..1 of that line), sideways (butterfly-widths), up/down (butterfly-widths, + is down), scale] */
  const FLIGHT_OPENING = [
    [11.5, 0.00,  0.02, -0.12, 1.03],
    [12.4, 0.06, -0.18, -0.20, 1.04],
    [13.4, 0.24, -0.58, -0.26, 0.90],
    [14.6, 0.44, -0.22, -0.28, 0.76],
    [15.8, 0.64,  0.38, -0.22, 0.60],
    [16.7, 0.84,  0.14, -0.12, 0.44],
    [17.2, 0.95,  0.00, -0.02, 0.35]
  ];
  /* Flight, tunnel: [seconds, sideways, up/down (butterfly-widths from the tunnel's light), scale].
     The first point is wherever the opening flight ended — one continuous path. */
  const FLIGHT_TUNNEL = [
    [18.6,  0.45, -0.10, 0.46],
    [20.2, -0.55, -0.34, 0.62],
    [21.6, -0.20,  0.10, 0.74],
    [22.8,  0.40,  0.42, 0.84],
    [24.4,  0.95,  0.00, 0.72],
    [26.0,  0.40, -0.40, 0.52],
    [27.6,  0.08, -0.38, 0.28],
    [29.4, -0.02, -0.12, 0.09]
  ];


  /* ===================================================================
     2. SMALL TOOLS
     =================================================================== */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const fix = (v, n) => +v.toFixed(n === undefined ? 3 : n);

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Monotone cubic (PCHIP) — smooth, and it never overshoots its points. */
  function pchip(pts) {
    const n = pts.length, x = pts.map((p) => p[0]), y = pts.map((p) => p[1]);
    const h = [], d = [], m = new Array(n);
    for (let i = 0; i < n - 1; i++) { h[i] = x[i + 1] - x[i]; d[i] = (y[i + 1] - y[i]) / h[i]; }
    m[0] = d[0]; m[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else {
        const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
        m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
    }
    return function (t) {
      if (t <= x[0]) return y[0];
      if (t >= x[n - 1]) return y[n - 1];
      let i = 0; while (t > x[i + 1]) i++;
      const s = (t - x[i]) / h[i], s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * y[i] + (s3 - 2 * s2 + s) * h[i] * m[i] + (-2 * s3 + 3 * s2) * y[i + 1] + (s3 - s2) * h[i] * m[i + 1];
    };
  }

  /* Hermite spline through (time, value) with Catmull-Rom tangents and zero end tangents:
     the flight starts and ends at rest, and its velocity is continuous everywhere between. */
  function spline(ts, vs) {
    const n = ts.length, m = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) m[i] = (vs[i + 1] - vs[i - 1]) / (ts[i + 1] - ts[i - 1]);
    return function (t) {
      if (t <= ts[0]) return vs[0];
      if (t >= ts[n - 1]) return vs[n - 1];
      let i = 0; while (t > ts[i + 1]) i++;
      const h = ts[i + 1] - ts[i], s = (t - ts[i]) / h, s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * vs[i] + (s3 - 2 * s2 + s) * h * m[i] + (-2 * s3 + 3 * s2) * vs[i + 1] + (s3 - s2) * h * m[i + 1];
    };
  }


  /* ===================================================================
     3. MODE + GEOMETRY
     =================================================================== */
  const reducedMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const canAnimate = typeof Element.prototype.animate === 'function';
  const conn = navigator.connection || {};
  const lowPower = conn.saveData === true ||
    (navigator.deviceMemory && navigator.deviceMemory <= 2) ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
  let mode = (reducedMotion.matches || !canAnimate) ? 'static' : (lowPower ? 'lite' : 'full');

  /* The real stage, in screen px. Each plate is a box OVERSCAN larger than the viewport on every
     side, drawn with `cover` — the same maths, so every position below lines up with what is painted. */
  function measure() {
    const r = intro.getBoundingClientRect();
    const W = r.width, H = r.height;
    const PW = W * (1 + 2 * OVERSCAN), PH = H * (1 + 2 * OVERSCAN);
    const plate = (p) => {
      const s = Math.max(PW / p.w, PH / p.h);
      const dw = p.w * s, dh = p.h * s;
      const ox = (PW - dw) / 2, oy = (PH - dh) / 2;
      const bx = ox + p.vp.x * dw, by = oy + p.vp.y * dh;       // vanishing point inside the plate box
      return { dw, dh, ox, oy, o: { x: bx, y: by }, vp: { x: bx - OVERSCAN * W, y: by - OVERSCAN * H } };
    };
    const o = plate(PLATES.opening), t = plate(PLATES.tunnel);
    const bfw = Math.min(BUTTERFLY.widthOfPlate * o.dw, BUTTERFLY.maxWidthOfViewport * W);
    const rest = { x: o.ox + REST.x * o.dw - OVERSCAN * W, y: o.oy + REST.y * o.dh - OVERSCAN * H };
    return { W, H, o, t, bfw, rest };
  }
  function applyVars(g) {
    const set = (k, v) => intro.style.setProperty(k, v.toFixed(2) + 'px');
    set('--vp-open-x', g.o.vp.x); set('--vp-open-y', g.o.vp.y);
    set('--o-open-x', g.o.o.x);   set('--o-open-y', g.o.o.y);
    set('--vp-tun-x', g.t.vp.x);  set('--vp-tun-y', g.t.vp.y);
    set('--o-tun-x', g.t.o.x);    set('--o-tun-y', g.t.o.y);
    set('--bf-w', g.bfw);
    set('--pool-x', g.rest.x);    set('--pool-y', g.rest.y + 0.2 * g.bfw);
  }
  /* distance from a point to the farthest corner of the stage */
  const farthest = (g, p) => Math.max(Math.hypot(p.x, p.y), Math.hypot(g.W - p.x, p.y), Math.hypot(p.x, g.H - p.y), Math.hypot(g.W - p.x, g.H - p.y));



  /* ===================================================================
     4. ASSETS
     =================================================================== */
  const abs = (url) => new URL(url, document.baseURI).href;

  function afterDecode(img) {
    return (img.decode ? img.decode() : Promise.resolve()).catch(() => {});
  }
  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => afterDecode(im).then(() => resolve(im));
      im.onerror = () => reject(new Error('Could not load ' + url));
      im.src = url;
    });
  }
  /* The five butterfly layers carry their file in data-src so nothing
     downloads until the script has taken over the overlay. */
  function loadSprite() {
    const parts = Array.prototype.slice.call(intro.querySelectorAll('.bf-part'));
    return Promise.all(parts.map((img) => new Promise((resolve, reject) => {
      const src = img.getAttribute('data-src');
      if (!src) { resolve(); return; }
      img.onload = () => afterDecode(img).then(resolve);
      img.onerror = () => reject(new Error('Could not load ' + src));
      img.src = src;
    })));
  }


  /* ===================================================================
     5. AMBIENT LIGHT — soft motes, and the streaks of travel
     =================================================================== */
  function buildMotes(rand, g) {
    const calm = $('intro-motes'), lively = $('intro-motes-lively');
    const small = g.W < 700;
    const counts = mode === 'lite' ? { calm: 7, lively: 0 } : small ? { calm: 9, lively: 7 } : { calm: 16, lively: 14 };
    const make = (host, n, yFrom) => {
      if (!host) return;
      host.textContent = '';
      for (let i = 0; i < n; i++) {
        const p = document.createElement('div');
        p.className = 'intro-particle';
        const size = 3 + rand() * 5.5;
        p.style.setProperty('--p-x', (12 + rand() * 76).toFixed(1) + '%');
        p.style.setProperty('--p-y', (yFrom + rand() * (88 - yFrom)).toFixed(1) + '%');
        p.style.setProperty('--p-size', size.toFixed(1) + 'px');
        p.style.setProperty('--p-opacity', (0.35 + rand() * 0.45).toFixed(2));
        p.style.setProperty('--p-duration', (9 + rand() * 8).toFixed(1) + 's');
        p.style.setProperty('--p-delay', (-rand() * 14).toFixed(1) + 's');          // negative: already mid-drift
        p.style.setProperty('--p-drift-x', ((rand() - 0.5) * 70).toFixed(0) + 'px');
        p.style.setProperty('--p-drift-y', (-30 - rand() * 70).toFixed(0) + 'px');
        host.appendChild(p);
      }
    };
    make(calm, counts.calm, 22);
    make(lively, counts.lively, 14);
  }

  /* Soft light streaks that stream outward from the tunnel's vanishing point
     once the camera starts to travel. Few, short and soft on purpose: long
     thin ones read as scratches, not light. */
  function buildStreaks(rand, g) {
    const host = $('intro-streaks');
    if (!host) return [];
    host.textContent = '';
    if (mode !== 'full') return [];
    const n = g.W < 700 ? 12 : 20, out = [];
    for (let i = 0; i < n; i++) {
      const el = document.createElement('div');
      el.className = 'intro-streak';
      host.appendChild(el);
      out.push({
        el,
        angle: (i / n) * 360 + (rand() - 0.5) * (360 / n) * 0.8,
        r0: 0.05 + rand() * 0.10,
        r1: 0.95 + rand() * 0.35,
        len: 1.6 + rand() * 2.4,
        dur: 1.1 + rand() * 1.1,
        delay: rand() * 2.4,
        peak: 0.14 + rand() * 0.22
      });
    }
    return out;
  }


  /* ===================================================================
     6. THE TIMELINE — everything that moves, built once, paused
     -------------------------------------------------------------------
     One Web Animations animation per moving thing, all sharing the film's
     clock (0 → T.end seconds after the click). They are created here, while
     the visitor is still on the threshold, and started together by begin().

     RULES THIS FILE KEEPS
       · only transform and opacity are animated;
       · keyframes always run 0 → 1, so nothing ever eases back toward the
         stylesheet's value, and the first keyframe equals what the
         stylesheet already paints (no jump when the film takes over);
       · things the stylesheet animates itself (the light breathing) are
         handed over with delay + fill:forwards, so they are untouched until
         their moment.
     =================================================================== */
  const EASE_BEAT = 'cubic-bezier(0.42, 0, 0.58, 1)';

  function buildTimeline(g, streaks) {
    const rand = mulberry32(SEED);
    const dur = T.end * 1000;
    const full = mode === 'full';
    const list = [];
    const O = (t) => fix(clamp(t / T.end, 0, 1), 5);              // film second → keyframe offset

    const el = {
      world: $q('.intro-world'),
      plateO: $q('.intro-plate--opening'), plateT: $q('.intro-plate--tunnel'),
      rimMid: $q('.intro-plate--rim-mid'), rimOut: $q('.intro-plate--rim-outer'),
      lightV: $q('.intro-light--vanishing'), lightP: $q('.intro-light--path'), pool: $q('.intro-light--pool'),
      bloom: $('intro-bloom'), veil: $('intro-veil'), streaks: $('intro-streaks'),
      bf: $('intro-butterfly'), path: $('bf-path'), depth: $('bf-depth'), bank: $('bf-bank'), bob: $('bf-bob'), glow: $('bf-glow'),
      wingL: $('bf-wing-left'), wingR: $('bf-wing-right'), body: $('bf-body'), antL: $('bf-antenna-left'), antR: $('bf-antenna-right')
    };

    /* --- small builders ------------------------------------------------ */
    function play(node, keys, extra) {
      if (!node || !keys.length) return null;
      const ks = keys.slice();
      if (ks[0].offset > 0) ks.unshift(Object.assign({}, ks[0], { offset: 0, easing: 'linear' }));
      const last = ks[ks.length - 1];
      if (last.offset < 1) ks.push(Object.assign({}, last, { offset: 1 }));
      const a = node.animate(ks, Object.assign({ duration: dur, fill: 'both', easing: 'linear' }, extra || {}));
      a.pause();
      list.push(a);
      return a;
    }
    /* an opacity hand-over that leaves the element to the stylesheet until t0 */
    function swap(node, from, to, t0, t1, easing) {
      if (!node) return null;
      const a = node.animate([{ opacity: from }, { opacity: to }],
        { delay: t0 * 1000, duration: Math.max(1, (t1 - t0) * 1000), fill: 'forwards', easing: easing || 'ease-in-out' });
      a.pause();
      list.push(a);
      return a;
    }
    function grid() {
      const s = new Set();
      Array.prototype.forEach.call(arguments, (r) => {
        const n = Math.max(1, Math.round((r[1] - r[0]) / r[2]));
        for (let i = 0; i <= n; i++) s.add(fix(r[0] + (r[1] - r[0]) * (i / n), 4));
      });
      return Array.from(s).sort((a, b) => a - b);
    }
    function sample(times, fn, make) {
      return times.map((t) => { const k = make(fn(t), t); k.offset = O(t); return k; });
    }
    const whole = (step) => grid([0, T.end, step]);

    /* --- camera: the plates travel toward their own vanishing points ----- */
    const zO = pchip(ZOOM_OPENING), zT = pchip(ZOOM_TUNNEL), rollAt = pchip(ROLL);
    const zoomKeys = (fn, t0, t1, step, k) => sample(grid([t0, t1, step]), fn, (z) => ({ transform: 'scale(' + fix(Math.exp(z * (k || 1)), 4) + ')' }));
    const zEnd = ZOOM_OPENING[ZOOM_OPENING.length - 1][0];

    play(el.plateO, zoomKeys(zO, 0, zEnd, 0.2));
    play(el.plateT, zoomKeys(zT, T.cut, T.end, 0.2));
    if (full) {
      play(el.rimMid, zoomKeys(zT, T.cut, T.end, 0.2, RIM_EXPONENT.mid));
      play(el.rimOut, zoomKeys(zT, T.cut, T.end, 0.2, RIM_EXPONENT.outer));
      /* the very slow camera roll, about the tunnel's vanishing point */
      play(el.world, sample(whole(0.25), rollAt, (r) => ({ transform: 'rotate(' + fix(r, 3) + 'deg)' })));
    }

    /* --- the scene swap: the veil is fully closed between these two moments */
    const swapA = T.cut - 0.005, swapB = T.cut + 0.075;
    swap(el.plateO, 1, 0, swapA, swapB, 'linear');
    swap(el.lightV, 0.55, 0, T.cut - 0.5, swapB, 'ease-in');
    /* the tunnel is warmed (drawn at an invisible opacity) well before it is needed,
       so its first visible frame never has to decode or rasterise anything */
    play(el.plateT, [
      { opacity: 0, offset: 0 }, { opacity: 0, offset: O(11.9) }, { opacity: 0.005, offset: O(12.0) },
      { opacity: 0.005, offset: O(swapA) }, { opacity: 1, offset: O(swapB) }, { opacity: 1, offset: 1 }
    ]);
    if (full) {
      const rim = (a, b) => [
        { opacity: 0, offset: 0 }, { opacity: 0, offset: O(19.5) }, { opacity: 0.005, offset: O(19.6) }, { opacity: 0.005, offset: O(T.observeEnd) },
        { opacity: a, offset: O(T.observeEnd + 1.8) }, { opacity: a, offset: O(T.exitStart) }, { opacity: b, offset: O(T.end) }
      ];
      play(el.rimMid, rim(0.9, 0.35));
      play(el.rimOut, rim(0.8, 0.3));
    }

    /* --- atmosphere: the light that belongs to the opening scene --------- */
    swap(el.lightP, 0.5, 0, 11.0, 15.0, 'ease-in-out');
    const poolAt = pchip([[0, 0], [2.0, 0], [3.6, 0.55], [10.0, 0.62], [10.9, 0.5], [12.4, 0]]);
    play(el.pool, sample(grid([0, 12.4, 0.2]), poolAt, (o) => ({ opacity: fix(o, 3) })));

    /* --- the bloom: the light the camera travels toward ------------------ */
    const Ft = farthest(g, g.t.vp);
    const aLn = Math.log(1.25 * Math.max(farthest(g, g.o.vp), Ft) / BLOOM_CORE);   // scale at which the bloom fills the whole stage
    const rLn = Math.log(SREST);
    const bloomLn = pchip([
      [T.bloomStart, Math.log(0.05)], [T.bloomStart + 1.1, Math.log(0.5)], [T.cut - 0.9, Math.log(3)], [T.cut - 0.2, aLn],
      [T.cut + 0.15, aLn], [T.cut + 1.4, aLn - 0.62 * (aLn - rLn)], [T.bloomEnd, rLn],
      [T.exitStart, rLn], [T.exitStart + 1.0, Math.log(4)], [T.end - 0.4, aLn], [T.end, aLn]
    ]);
    const bloomOp = pchip([
      [T.bloomStart, 0], [T.bloomStart + 0.8, 0.5], [T.bloomStart + 2.0, 0.9], [T.cut - 0.2, 1], [T.cut + 0.15, 1],
      [T.cut + 1.4, 0.82], [T.bloomEnd, 0.6], [T.exitStart, 0.6], [T.exitStart + 1.2, 0.9], [T.exitStart + 2.0, 1], [T.end, 1]
    ]);
    const dX = g.t.vp.x - g.o.vp.x, dY = g.t.vp.y - g.o.vp.y;     // the bloom re-centres on the tunnel's light under the veil
    const bloomTimes = grid([T.bloomStart, T.cut - 0.5, 0.2], [T.cut - 0.5, T.cut + 0.5, 0.05], [T.cut + 0.5, T.exitStart, 0.3], [T.exitStart, T.end, 0.1]);
    play(el.bloom, sample(bloomTimes, (t) => ({ s: Math.exp(bloomLn(t)), o: bloomOp(t), m: smooth(T.cut - 0.1, T.cut + 0.1, t) }),
      (v) => ({ transform: 'translate(' + fix(dX * v.m, 1) + 'px,' + fix(dY * v.m, 1) + 'px) scale(' + fix(v.s, 4) + ')', opacity: fix(v.o, 3) })));

    /* --- the veil: completes the white-out at the swap, and again at the hand-over */
    const veilAt = (t) => t < T.cut + 0.08 ? smooth(T.cut - 0.65, T.cut - 0.02, t)
      : t < T.exitStart + 1.2 ? 1 - smooth(T.cut + 0.08, T.cut + 0.95, t)
      : smooth(T.exitStart + 1.3, T.end - 0.1, t);
    const master = play(el.veil, sample(grid([0, T.cut - 0.9, 0.9], [T.cut - 0.9, T.cut + 1.2, 0.05], [T.cut + 1.2, T.exitStart + 1, 0.9], [T.exitStart + 1, T.end, 0.05]),
      veilAt, (o) => ({ opacity: fix(o, 3) })));

    /* --- the butterfly --------------------------------------------------- */
    const bfw = g.bfw, rest = g.rest;
    /* The unit for sideways movement. On a phone the butterfly is more than half the screen
       wide, so its swings are narrowed to what the screen has room for (up/down keeps bfw). */
    const ux = Math.min(bfw, 0.30 * g.W);

    /* Flight path: waypoints → one spline in screen px. The first leaves the
       water at T.lift; the opening's waypoints run along the line from where
       it rests to the light at the end of the arch, the tunnel's are placed
       around the tunnel's own light. FUTURE: Scene 04+ append their own. */
    const pts = [[T.lift, rest.x, rest.y, 1.0]];
    FLIGHT_OPENING.forEach((w) => pts.push([w[0],
      rest.x + w[1] * (g.o.vp.x - rest.x) + w[2] * ux,
      rest.y + w[1] * (g.o.vp.y - rest.y) + w[3] * bfw, w[4]]));
    FLIGHT_TUNNEL.forEach((w) => pts.push([w[0], g.t.vp.x + w[1] * ux, g.t.vp.y + w[2] * bfw, w[3]]));
    const tsP = pts.map((p) => p[0]);
    const fx = spline(tsP, pts.map((p) => p[1])), fy = spline(tsP, pts.map((p) => p[2]));
    const fs = pchip(pts.map((p) => [p[0], p[3]]));

    /* While it still sits on the water the world drifts toward it (the plate zooms
       about its vanishing point): it is carried with the ground, so it never seems
       to hover; once it has left, that attachment dissolves. */
    const ground = (t) => {
      const k = Math.exp(zO(Math.min(t, T.lift))) - 1;
      const w = t <= T.lift ? 1 : 1 - smooth(T.lift, T.lift + 1.6, t);
      return { x: k * (rest.x - g.o.vp.x) * w, y: k * (rest.y - g.o.vp.y) * w };
    };
    /* A slow, two-frequency drift: it is never quite on the line. Zero until it leaves. */
    const flying = (t) => smooth(T.lift + 0.2, T.lift + 2.0, t);
    const TAU = Math.PI * 2;
    const drift = (t) => {
      const f = flying(t);
      return {
        x: f * ux * (0.05 * Math.sin(TAU * 0.27 * t + 1.1) + 0.026 * Math.sin(TAU * 0.71 * t + 2.3)),
        y: f * bfw * (0.045 * Math.sin(TAU * 0.19 * t + 0.4) + 0.022 * Math.sin(TAU * 0.53 * t + 4.1))
      };
    };
    /* Whatever the waypoints say, its wings never leave the screen: a last safety on narrow stages. */
    const keepIn = (x, t) => { const half = 0.5 * bfw * fs(t) + 8; return clamp(x, half, g.W - half); };
    const posAt = (t) => { const p = ground(t), d = drift(t); return { x: keepIn(fx(t) + p.x + d.x, t), y: fy(t) + p.y + d.y }; };

    /* Banking comes from its real lateral velocity, low-passed so it leans into a turn a
       beat late and eases out of it, like something with weight. */
    const flightTimes = whole(0.1);
    const bankTrack = (() => {
      const out = [], tau = 0.32;
      let b = 0;
      flightTimes.forEach((t, i) => {
        const h = 0.12, a = posAt(t - h), c = posAt(t + h);
        const raw = clamp(((c.x - a.x) / (2 * h) / ux) * 13, -17, 17);
        const dt = i ? t - flightTimes[i - 1] : 0.1;
        b += (raw - b) * (1 - Math.exp(-dt / tau));
        out.push(b + flying(t) * 1.1 * Math.sin(TAU * 0.43 * t + 0.9));
      });
      return out;
    })();
    const bankIdx = new Map(flightTimes.map((t, i) => [t, i]));

    play(el.path, sample(flightTimes, posAt, (p) => ({ transform: 'translate3d(' + fix(p.x, 1) + 'px,' + fix(p.y, 1) + 'px,0)' })));
    play(el.depth, sample(flightTimes, fs, (s) => ({ transform: 'scale(' + fix(s, 4) + ')' })));
    play(el.bank, sample(flightTimes, (t) => bankTrack[bankIdx.get(t)], (b) => ({ transform: 'rotate(' + fix(b, 2) + 'deg)' })));

    /* It arrives out of the light — and is completely still. */
    play(el.bf, sample(grid([0, T.resolve[0], 0.5], [T.resolve[0], T.resolve[1] + 0.2, 0.15]),
      (t) => smooth(T.resolve[0], T.resolve[1], t), (o) => ({ opacity: fix(o, 3) })));
    const glowAt = pchip([[0, 0], [T.resolve[0], 0], [T.resolve[1], 0.36], [T.quiver, 0.46], [8.9, 0.6], [T.lift, 0.72], [12.4, 0.8], [T.cut, 0.66], [T.bloomEnd, 0.6], [T.end, 0.5]]);
    play(el.glow, sample(whole(0.2), glowAt, (o) => ({ opacity: fix(o, 3) })));

    /* Wing-beat score: a list of poses (second, degrees the wings are folded forward).
       Tremors → gathering beats → the beat that lifts it → a flight rhythm that settles
       over a few seconds, with seeded variation and now and then a lazy glide. */
    const poses = [{ t: 0, a: 0 }];
    BEATS_OPENING.forEach((b) => { poses.push({ t: b[0], a: 0 }); poses.push({ t: b[0] + b[1] * 0.46, a: b[2] }); });
    const lastBeat = BEATS_OPENING[BEATS_OPENING.length - 1];
    const flightFrom = lastBeat[0] + lastBeat[1];        // the lift beat has finished: free flight begins
    let tb = flightFrom;
    const OPEN = -3;                                     // wings a touch past flat on the down-stroke
    poses.push({ t: tb, a: OPEN });
    for (let beat = 0; tb < T.end - 0.45; beat++) {
      const settle = clamp((tb - flightFrom) / 6, 0, 1);
      let d = lerp(0.98, 0.66, settle) * (0.94 + rand() * 0.12);
      if (tb > T.observeEnd + 4.5) d *= lerp(1, 1.18, smooth(T.observeEnd + 4.5, T.end, tb));
      let A = lerp(56, 68, settle) * (0.92 + rand() * 0.16);
      if (beat > 2 && rand() < 0.15) { A = 26 + rand() * 8; d *= 1.25; }      // a lazy, shallow beat
      poses.push({ t: tb + d * 0.44, a: A });
      tb += d;
      poses.push({ t: tb, a: OPEN });
      if (beat > 2 && rand() < 0.12) { const hold = 0.5 + rand() * 0.5; tb += hold; poses.push({ t: tb, a: OPEN + 1.5 }); }   // a glide
    }

    const wingKeys = (shift, scale, sign) => poses.map((p, i) => ({
      transform: 'rotateY(' + fix(sign * p.a * (p.a > 0 ? scale(i) : 1), 2) + 'deg)',
      offset: O(Math.min(T.end, p.t + (i ? shift : 0))),
      easing: i === 0 ? 'linear' : EASE_BEAT
    }));
    play(el.wingL, wingKeys(0, () => 1, 1));
    play(el.wingR, wingKeys(0.018, (i) => 0.965 + 0.05 * ((i * 7) % 5) / 4, -1));

    /* The body lowers a little as the wings fold and rises as they open */
    play(el.bob, poses.map((p, i) => ({
      transform: 'translate3d(0,' + fix(bfw * 0.00055 * p.a, 2) + 'px,0)',
      offset: O(Math.min(T.end, p.t)), easing: i === 0 ? 'linear' : EASE_BEAT
    })));

    /* Antennae wake first (T.antenna), twitch now and then, sway once it flies */
    const bell = (t, t0, d, amp) => { const u = (t - t0) / d; return u > 0 && u < 1 ? amp * Math.pow(Math.sin(Math.PI * u), 2) : 0; };
    const antL = (t) => bell(t, 4.7, 0.9, -3.6) + bell(t, 5.15, 0.8, 1.6) + bell(t, 7.55, 0.9, -2.8) + bell(t, 9.7, 1.0, -3.2) + bell(t, 10.4, 0.8, 1.4)
      + flying(t) * (2.0 * Math.sin(TAU * 0.52 * t + 0.7) + 0.9 * Math.sin(TAU * 1.3 * t + 2.0));
    const antR = (t) => bell(t, 4.85, 0.9, 3.2) + bell(t, 5.3, 0.8, -1.4) + bell(t, 8.1, 0.9, 2.4) + bell(t, 9.95, 1.0, 3.0) + bell(t, 10.6, 0.8, -1.2)
      + flying(t) * (1.8 * Math.sin(TAU * 0.47 * t + 2.1) + 0.8 * Math.sin(TAU * 1.15 * t + 0.6));
    const antTimes = grid([0, T.antenna[0] - 0.1, 0.5], [T.antenna[0] - 0.1, T.end, 0.08]);
    play(el.antL, sample(antTimes, antL, (a) => ({ transform: 'rotate(' + fix(a, 2) + 'deg)' })));
    play(el.antR, sample(antTimes, antR, (a) => ({ transform: 'rotate(' + fix(a, 2) + 'deg)' })));

    /* Body: it breathes from T.breath on — slowly, then a little lighter once it flies */
    const breath = (t) => {
      const env = smooth(T.breath, T.breath + 2.2, t) * (t < T.lift ? 1 : lerp(1, 0.7, smooth(T.lift, T.lift + 1.5, t)));
      return env * (1 - Math.cos(TAU * (t - T.breath) / 2.8)) / 2;
    };
    play(el.body, sample(grid([0, T.breath, 0.5], [T.breath, T.end, 0.1]), breath,
      (b) => ({ transform: 'scale(' + fix(1 + 0.018 * b, 4) + ',' + fix(1 + 0.032 * b, 4) + ')' })));

    /* --- streaks: forward travel, once the camera moves ------------------- */
    if (streaks.length && el.streaks) {
      play(el.streaks, [{ opacity: 0, offset: 0 }, { opacity: 0, offset: O(T.observeEnd) }, { opacity: 1, offset: O(T.observeEnd + 3.2) }, { opacity: 1, offset: 1 }]);
      streaks.forEach((s) => {
        const a = 'rotate(' + s.angle.toFixed(1) + 'deg)';
        const r0 = s.r0 * Ft, r1 = s.r1 * Ft;
        const k = [
          { transform: a + ' translateX(' + r0.toFixed(0) + 'px) scaleX(0.15)', opacity: 0 },
          { transform: a + ' translateX(' + (r0 + (r1 - r0) * 0.2).toFixed(0) + 'px) scaleX(' + (s.len * 0.4).toFixed(2) + ')', opacity: s.peak, offset: 0.16 },
          { transform: a + ' translateX(' + r1.toFixed(0) + 'px) scaleX(' + s.len.toFixed(2) + ')', opacity: 0 }
        ];
        const an = s.el.animate(k, { delay: (T.observeEnd + s.delay) * 1000, duration: s.dur * 1000, iterations: Infinity, easing: 'cubic-bezier(0.5,0,0.9,0.5)' });
        an.pause();
        list.push(an);
      });
    }

    return { list, master, pos: posAt, scale: fs, poses };
  }


  /* ===================================================================
     7. RUNNING IT
     =================================================================== */
  const API = window.FientIntro;
  let prepared = false, preparing = null, assetsFailed = false;
  let built = null, streaks = [], geo = null, buildMs = 0;
  let timers = [], resizeTimer = 0, began = null;

  const sceneEl = $('intro-scene');
  const beginBtn = $('intro-begin-btn');
  const skipBtn = $('intro-skip-btn');
  /* Everything underneath the overlay. It stays in the page (crawlable, ready for
     the hand-over) but is inert — out of the tab order and the accessibility
     tree — while the overlay is up. */
  const inertTargets = [$('site-header'), $('main-content'), document.querySelector('.site-footer')].filter(Boolean);

  function emit(name, detail) {
    document.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
  }
  function push(eventName, data) {
    if (typeof pushDataLayerEvent === 'function') pushDataLayerEvent(eventName, data || {});
  }
  function setScene(id) {
    if (API.scene === id) return;
    API.scene = id;
    emit('fient:introSceneChange', { scene: id });
  }
  function later(fn, seconds) { timers.push(window.setTimeout(fn, seconds * 1000)); }
  function clearTimers() { timers.forEach((t) => window.clearTimeout(t)); timers = []; }
  function idle(fn) {
    if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 1500 });
    else window.setTimeout(fn, 80);
  }
  function focusOverlay() { try { intro.focus({ preventScroll: true }); } catch (e) { /* older browsers */ } }

  function lockPage() {
    inertTargets.forEach((el) => el.setAttribute('inert', ''));
    document.documentElement.classList.add('intro-active');
  }
  function unlockPage() {
    inertTargets.forEach((el) => el.removeAttribute('inert'));
    document.documentElement.classList.remove('intro-active');
  }

  /* --- build / unbuild ---------------------------------------------------- */
  function build() {
    const t0 = performance.now();
    unbuild();
    geo = measure();
    applyVars(geo);
    streaks = buildStreaks(mulberry32(SEED + 7), geo);
    built = buildTimeline(geo, streaks);
    buildMs = Math.round((performance.now() - t0) * 10) / 10;
  }
  function unbuild() {
    if (built) built.list.forEach((a) => { try { a.cancel(); } catch (e) { /* already gone */ } });
    built = null;
  }

  /* While the visitor is still reading the threshold: fetch the butterfly and the
     tunnel, then build the whole film paused, in idle time. The click then only has
     to start it. */
  function prepare() {
    if (preparing) return preparing;
    preparing = Promise.all([loadSprite(), loadImage(TUNNEL_URL)])
      .then(() => new Promise((resolve) => {
        if (API.state === 'starting') resolve(); else idle(resolve);   // someone already waiting is not made to wait for idle time
      }))
      .then(() => {
        if (API.completed || mode === 'static') return;
        intro.style.setProperty('--tunnel-src', 'url("' + abs(TUNNEL_URL) + '")');
        build();
        prepared = true;
      })
      .catch((err) => {
        assetsFailed = true;
        if (window.console && console.warn) console.warn('[Fient intro] artwork unavailable, handing over to Home —', err && err.message);
      });
    return preparing;
  }

  /* --- begin ---------------------------------------------------------------- */
  function begin() {
    if (API.completed) return;
    if (mode === 'static') { finishIntro('static'); return; }
    if (API.state !== 'threshold') return;
    API.state = 'starting';
    intro.classList.add('is-leaving');             // the type lets go; the world carries on
    focusOverlay();
    const go = () => {
      if (API.completed) return;
      if (assetsFailed || !prepared) { finishIntro('assets'); return; }
      start();
    };
    if (prepared || assetsFailed) go();
    else prepare().then(go, go);
  }

  function start() {
    API.state = 'running';
    const r = intro.getBoundingClientRect();
    began = { w: r.width, h: r.height };
    setScene('awakening');
    try {
      const t0 = (Number(document.timeline.currentTime) || performance.now()) + 80;   // a short lead, so every layer starts on the same frame
      built.list.forEach((a) => { a.startTime = t0; });
    } catch (err) {
      finishIntro('error');
      return;
    }
    const L = 0.08;
    later(() => { if (sceneEl) sceneEl.style.display = 'none'; }, 2.8);
    later(() => intro.classList.add('is-lively'), T.quiver + L);
    later(() => emit('fient:butterflyAwakeningComplete'), T.lift + L);
    later(() => push('butterfly_journey_started', { journey_stage: 'butterfly_awakening' }), T.journey + L);
    later(() => { setScene('tunnel'); push('memory_tunnel_viewed', { journey_stage: 'memory_tunnel' }); }, T.cut + L);
    if (built.master) built.master.finished.then(() => completeBatch1(), () => { /* cancelled */ });
    later(() => finishIntro('timeout'), T.end + 4);          // belt and braces: nothing may keep the site behind the overlay
  }

  /* BATCH 1 BOUNDARY — the one place the film ends.
     FUTURE: Scene 04 (Discover Our Scents) replaces this call with the start
     of its own timeline segment; nothing after the tunnel exists yet, so for
     now the white-out simply dissolves into the real Home page. */
  function completeBatch1() {
    finishIntro('batch1-complete');
  }

  function skip() { finishIntro('skipped'); }

  function finishIntro(reason) {
    if (API.completed) return;
    API.completed = true;
    API.state = 'complete';
    clearTimers();
    window.clearTimeout(resizeTimer);
    intro.classList.add('is-hidden');
    unlockPage();
    const main = $('main-content');
    if (main) {
      if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
      try { main.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
    }
    window.setTimeout(() => {                       // after the overlay's own fade-out
      unbuild();
      intro.style.display = 'none';
      intro.setAttribute('aria-hidden', 'true');
    }, 1400);
    emit('fient:introComplete', { reason: reason });
  }

  /* --- viewport + preference changes ------------------------------------------ */
  function onResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (API.completed || mode === 'static') return;
      if (API.state === 'running') {
        /* a path built in screen px can't follow a rotation or a big resize: hand over gracefully */
        const r = intro.getBoundingClientRect();
        const flipped = (r.width > r.height) !== (began.w > began.h);
        const big = Math.abs(r.width - began.w) / began.w > 0.25 || Math.abs(r.height - began.h) / began.h > 0.25;
        if (flipped || big) finishIntro('resized');
        return;
      }
      geo = measure();
      applyVars(geo);
      if (prepared && API.state === 'threshold') build();
    }, 220);
  }
  function onMotionPreference() {
    if (API.completed || !reducedMotion.matches) return;
    mode = 'static';
    API.mode = 'static';
    if (API.state === 'running' || API.state === 'starting') { finishIntro('reduced-motion'); return; }
    clearTimers();
    unbuild();
    prepared = false;
    intro.classList.remove('intro--lite');
    intro.classList.add('intro--static', 'is-ready');
    API.state = 'static';
  }

  /* --- the two ways in ------------------------------------------------------------ */
  function enterStatic() {
    /* The still threshold: same content, same way in, no film. */
    intro.classList.add('is-running', 'intro--static', 'is-ready');
    API.state = 'static';
    lockPage();
    focusOverlay();
  }
  function enterAnimated() {
    intro.classList.add('is-running');              // the script owns the overlay now: cancels the CSS fail-safe
    if (mode === 'lite') intro.classList.add('intro--lite');
    API.state = 'threshold';
    lockPage();
    focusOverlay();
    buildMotes(mulberry32(SEED + 1), geo);
    loadImage(OPENING_URL)
      .then(() => true, () => { assetsFailed = true; return false; })
      .then((ok) => {
        window.requestAnimationFrame(() => intro.classList.add('is-ready'));
        if (ok) return prepare();
      });
  }

  function init() {
    geo = measure();
    applyVars(geo);
    if (beginBtn) beginBtn.addEventListener('click', begin);
    if (skipBtn) {
      skipBtn.addEventListener('click', skip);
      window.setTimeout(() => skipBtn.classList.add('is-visible'), 1500);
    }
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !API.completed) skip(); });
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', onMotionPreference);
    else if (reducedMotion.addListener) reducedMotion.addListener(onMotionPreference);
    if (mode === 'static') enterStatic(); else enterAnimated();
  }


  /* ===================================================================
     8. PUBLIC SURFACE (+ a small debug handle for testing)
     =================================================================== */
  /* debug.seek(seconds) parks every layer at that moment of the film without
     playing it — for stills and tests; it is not used by the site itself. */
  function seek(sec) {
    if (!built) return false;
    clearTimers();
    built.list.forEach((a) => { try { a.pause(); a.currentTime = sec * 1000; } catch (e) { /* ignore */ } });
    intro.classList.add('is-leaving');
    if (sceneEl) sceneEl.style.display = 'none';
    intro.classList.toggle('is-lively', sec >= T.quiver);
    return true;
  }

  Object.assign(API, {
    completed: false,
    state: 'loading',
    scene: 'threshold',
    mode: mode,
    scenes: SCENES.map((s) => s.id),
    begin: begin,
    skip: skip,
    debug: {
      T: T,
      seek: seek,
      get prepared() { return prepared; },
      get buildMs() { return buildMs; },
      get animations() { return built ? built.list : []; },
      get built() { return built; }
    }
  });

  init();
})();
