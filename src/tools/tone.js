/* ==========================================================================
   tools/tone.js — Tone: a halftone screen that swells into solid.

   1. Screen: a square grid of round dots, Cells of them across the frame's
      short side, sitting on the grid's corners from the top-left corner (so
      the frame's edges cut dots in half). Away from the spots a dot is Dots
      wide (x the grid's pitch).
   2. Tone: soft round spots (Spots of them, reaching about Size, placed by
      the seed, some hanging off the frame) and a tide rising from the bottom
      edge (Tide) add up to a tone at every dot. A spot's tone falls from its
      middle like a bell, exp(-5 u^2) eased to nothing at its reach (u:
      distance over the reach); Core sets how much of it is solid. The tide's tone rises straight from its top to its
      solid edge. A dot's radius runs straight from its resting size to past
      the half-diagonal of its cell as the tone goes from 0 to 1, so the dots
      swell, touch, merge into solid with star-shaped holes between them, and
      the holes close up.
   3. Inks: the ground, then the dots'. With more colors each spot takes the
      next ink in turn (the screen and the tide keep the first); a dot takes
      the ink of whatever lifts it most.
   4. Glitch: patches of the grid (Glitch sets how many) where runs of dots,
      a band of rows at a time, are nudged off true by up to Shift (x the
      pitch), like a misprint (where patches overlap their nudges add up, to
      at most Shift). Dots stop moving as they merge into solid, so a nudge
      never cracks a solid area.
   5. Animation (Drift): the spots drift round slow circles through where
      they sit, and swell and fade, each in its own time; the tide rises once
      a loop and ebbs; the glitch patches slide out and back. Every movement
      is measured from the still picture, so frame 1 is the still picture at
      any Drift; seamless; Drift 0 holds still.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (e0, e1, x) => { const u = clamp01((x - e0) / (e1 - e0)); return u * u * (3 - 2 * u); };

  // The ground, then the dots' inks. The default look uses Newsprint (defaults.palette).
  const PALETTES = [
    { name: 'Blush', colors: ['#F9B1D6', '#EC360F'] },
    { name: 'Newsprint', colors: ['#F1ECE1', '#1B1B1B'] },
    { name: 'Cobalt', colors: ['#ECE9E1', '#2340C8'] },
    { name: 'Lemon', colors: ['#FFF06A', '#2B2BC4'] },
    { name: 'Mint', colors: ['#C9F2DC', '#0B6E4F'] },
    { name: 'Tangerine', colors: ['#FFE3CC', '#FF5A00'] },
    { name: 'Night', colors: ['#14112A', '#FF5FA2'] },
    { name: 'Riso', colors: ['#F7F2E7', '#FF48B0', '#0078BF'] },
    { name: 'Sunset', colors: ['#FFD7A6', '#E8401C', '#7A2A8C'] },
    { name: 'Pool', colors: ['#0B2E4A', '#5CE1E6', '#FFD447'] },
  ];

  /* ---- color roles ---------------------------------------------------------------- */
  const roles = (n) => ['Ground', 'Dots', ...Array.from({ length: n - 2 }, (_, i) => 'Ink ' + (i + 2))];
  const spec = (n) => ({ ramp: 1, accents: Math.max(1, n - 1) });
  const isLight = (hex) => PL.color.luminance(hex) > 0.35;

  function generate(n, rng) {
    const C = PL.color;
    const dark = rng.chance(0.2);
    const h1 = rng.float(0, 360), h2 = h1 + rng.float(140, 220);
    const out = [dark
      ? C.lch(rng.float(0.17, 0.24), rng.float(0.04, 0.08), h1)
      : C.lch(rng.float(0.84, 0.94), rng.float(0.04, 0.1), h1)];
    out.push(dark ? C.lch(rng.float(0.74, 0.84), rng.float(0.14, 0.19), h2) : C.lch(rng.float(0.5, 0.64), rng.float(0.17, 0.23), h2));
    for (let i = 2; i < n; i++) out.push(C.lch(dark ? rng.float(0.74, 0.86) : rng.float(0.45, 0.62), rng.float(0.15, 0.21), h2 + (i - 1) * 110 + rng.float(-15, 15)));
    return out;
  }

  function add(colors) {
    const C = PL.color;
    const c = colors.slice();
    const hues = c.slice(1).map((x) => C.hexToLch(x)[2]);
    let best = 0, bd = -1;
    for (let h = 0; h < 360; h += 10) {
      const d = hues.length ? Math.min(...hues.map((x) => Math.abs((((h - x) % 360) + 540) % 360 - 180))) : 180;
      if (d > bd) { bd = d; best = h; }
    }
    c.push(C.lch(isLight(c[0]) ? 0.56 : 0.78, 0.18, best));
    return c;
  }

  function fit(colors, n) {
    let c = (colors || []).map(PL.color.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(PL.color.mix(c[0], isLight(c[0]) ? '#000000' : '#FFFFFF', 0.75));
    if (c.length >= n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    S('Tone', 'spots', 'Spots', 0, 12, 3, { rand: [2, 5], hint: 'How many soft spots of tone (some hang off the frame)' }),
    S('Tone', 'size', 'Size', 15, 90, 43, { unit: '%', rand: [30, 60], hint: 'How far each spot reaches (share of the frame\'s short side); each one varies a little' }),
    S('Tone', 'core', 'Core', 0, 80, 49, { unit: '%', rand: [30, 65], hint: 'How much of each spot is solid (share of its reach)' }),
    S('Tone', 'tide', 'Tide', 0, 100, 0, { unit: '%', rand: [0, 25], hint: 'How high a tide of tone rises from the bottom edge (0: none)' }),
    S('Screen', 'cells', 'Cells', 8, 120, 27, { rand: [18, 48], hint: 'Dots across the frame\'s short side' }),
    S('Screen', 'dots', 'Dots', 0, 60, 20, { unit: '%', rand: [10, 32], hint: 'How wide the dots are away from the spots (x the spacing of the grid)' }),
    S('Glitch', 'glitch', 'Glitch', 0, 100, 50, { unit: '%', rand: [0, 70], hint: 'How many patches of the grid are nudged off true' }),
    S('Glitch', 'shift', 'Shift', 0, 30, 17, { unit: '%', rand: [10, 24], hint: 'How far the glitched dots move (x the spacing of the grid)' }),
  ];

  const K = {
    over: 0.12,            // spots sit up to this far outside the frame (x its width or height)
    tries: 8,              // each spot: the best of this many places (the furthest from the others)
    reachVar: [0.75, 1.25],// each spot reaches Size x this ...
    coreVar: [0.8, 1.15],  // ... and its core is Core x this (at most coreMax)
    coreMax: 0.85,
    bell: 5,               // a spot's tone: exp(-bell u^2), eased to nothing at u = 1
    full: 0.745,           // a dot at tone 1: this x the pitch in radius (past the cell's half-diagonal, 0.707, so solid has no pinholes)
    inkMin: 0.03,          // a dot takes a spot's ink once the spot lifts it this much
    minPx: 0.3,            // dots smaller than this (radius, output pixels) are left out
    tideRamp: 0.62,        // the tide's ramp from resting dots to solid: this x the frame's short side
    glitchMax: 6,          // Glitch 100 %: this many patches
    glitchHold: [0.35, 0.6], // ... whose dots move less as their tone rises through this, and not at all once they touch
    patchW: [0.4, 0.8],    // a patch: this share of the columns ...
    patchH: [3, 7],        // ... this many rows ...
    bandH: [1, 3],         // ... in bands of this many rows
    whole: 0.25,           // a band's chance to move as one run
    still: 0.22,           // a run's chance to stay put
    on: [0.35, 0.6],       // animation: a patch is out for this share of the loop ...
    ease: 0.05,            // ... sliding out and back over this share
    orbit: 0.11,           // ... the spots' circles: this x the frame's short side at Drift 1 (each 0.6 - 1.4 x)
    breathe: 0.5,          // ... their strength swings this much either way
    tide: 0.42,            // ... and the tide rises this far (x the frame's height) by mid-loop, then ebbs
  };

  /* ---- the spots: places, reach, strength, ink, and how they move ---------------------- */
  function spotsOf(seed, p, W, H, n) {
    const Sd = Math.min(W, H), count = Math.max(0, Math.min(12, Math.round(p.spots)));
    const reach = (Math.min(80, Math.max(15, p.size)) / 100) * Sd, core = Math.min(80, Math.max(0, p.core)) / 100;
    const out = [];
    for (let i = 0; i < count; i++) {
      // the best of a few places: the one furthest from the spots before it (in frames, so Size doesn't move them)
      let bx = 0, by = 0, bd = -1;
      for (let k = 0; k < K.tries; k++) {
        const x = lerp(-K.over, 1 + K.over, hash(seed, i, k, 0x70a1)) * W, y = lerp(-K.over, 1 + K.over, hash(seed, i, k, 0x70a2)) * H;
        let d = Infinity;
        for (const s of out) d = Math.min(d, Math.hypot(s.x - x, s.y - y) / Sd);
        if (d > bd) { bd = d; bx = x; by = y; }
      }
      const c = Math.min(K.coreMax, core * lerp(K.coreVar[0], K.coreVar[1], hash(seed, i, 0x70a3, 1))), eb = Math.exp(-K.bell);
      out.push({
        x: bx, y: by,
        R: reach * lerp(K.reachVar[0], K.reachVar[1], hash(seed, i, 0x70a4, 1)),
        A: (1 - eb) / (Math.exp(-K.bell * c * c) - eb), // the tone at its middle: 1 where u = c
        ink: n > 2 ? 1 + (i % (n - 1)) : 1,
        orbit: lerp(0.6, 1.4, hash(seed, i, 0x70a5, 1)), turn: hash(seed, i, 0x70a6, 1) < 0.5 ? -1 : 1,
        phi: TAU * hash(seed, i, 0x70a7, 1),
        psi: TAU * ((hash(seed, 0x70a8, 1, 1) + i * 0.618034) % 1), // each swells in its own time, spread round the loop
      });
    }
    return out;
  }

  /* ---- the glitch patches: runs of dots (in the frame's grid) and their nudges --------------- */
  function patchesOf(seed, p, cols, rows) {
    const count = Math.round((Math.min(100, Math.max(0, p.glitch)) / 100) * K.glitchMax);
    const shift = Math.min(30, Math.max(0, p.shift)) / 100, out = [];
    if (shift <= 0 || cols < 3 || rows < 2) return out;
    for (let i = 0; i < count; i++) {
      const h = (k) => hash(seed, i, k, 0x6c17);
      const w = Math.max(3, Math.min(cols, Math.round(lerp(K.patchW[0], K.patchW[1], h(1)) * cols)));
      const ht = Math.min(rows, K.patchH[0] + Math.floor(h(2) * (K.patchH[1] - K.patchH[0] + 1)));
      const c0 = Math.floor(h(3) * (cols - w + 1)), r0 = Math.floor(h(4) * (rows - ht + 1));
      const runs = [];
      for (let r = r0, b = 0; r < r0 + ht; b++) {
        const bh = Math.min(r0 + ht - r, K.bandH[0] + Math.floor(h(10 + b) * (K.bandH[1] - K.bandH[0] + 1)));
        const whole = h(30 + b) < K.whole;
        for (let c = c0, k = 0; c < c0 + w; k++) {
          const g = (j) => hash(seed, i, b * 64 + k, 0x6c40 + j);
          const len = whole ? w : Math.max(2, Math.round(lerp(0.12, 1, g(1) * g(1)) * w));
          let dx = 0, dy = 0;
          if (g(2) >= K.still) {
            if (g(3) < 0.55) dx = (g(4) < 0.5 ? -1 : 1) * lerp(0.5, 1, g(5)) * shift;
            if (g(6) < 0.6) dy = (g(7) < 0.5 ? -1 : 1) * lerp(0.5, 1, g(8)) * shift;
            if (!dx && !dy) dy = (g(7) < 0.5 ? -1 : 1) * 0.6 * shift;
          }
          runs.push({ c0: c, c1: Math.min(c0 + w, c + len) - 1, r0: r, r1: r + bh - 1, dx, dy });
          c += len;
        }
        r += bh;
      }
      // when it is out: the first two in the still picture; the rest anywhere round the loop
      const len = lerp(K.on[0], K.on[1], h(5));
      const start = i < 2 ? -len * lerp(0.3, 0.7, h(6)) : h(6);
      out.push({ c0, c1: c0 + w - 1, r0, r1: r0 + ht - 1, runs, start, len });
    }
    return out;
  }

  // how far out a patch is at loop time u (0 .. 1): it slides out, holds and slides back
  function outAt(P, u) {
    const ph = ((((u - P.start) % 1) + 1) % 1);
    if (ph >= P.len) return 0;
    return smooth(0, K.ease, ph) * (1 - smooth(P.len - K.ease, P.len, ph));
  }

  /* ---- build ------------------------------------------------------------------------ */
  function build({ W, H, seed, p, colors, t = 0, anim, region }) {
    const R = region || { x0: 0, y0: 0, x1: W, y1: H };
    const zs = region && region.z > 0 ? region.z : 1; // output pixels to a frame pixel
    const n = colors.length, scene = new PL.Scene(W, H, colors[0], 0);
    const Sd = Math.min(W, H), cells = Math.max(4, Math.round(p.cells)), pitch = Sd / cells;
    const cols = Math.floor(W / pitch + 1e-6) + 1, rows = Math.floor(H / pitch + 1e-6) + 1; // dots in the frame
    const am = Math.max(0, (anim && anim.amount) || 0), tt = ((t % 1) + 1) % 1, th = TAU * tt;
    const r0 = ((Math.min(60, Math.max(0, p.dots)) / 100) * pitch) / 2, rFull = K.full * pitch;

    // the spots, where they have drifted to and how strong they are now
    const spots = spotsOf(seed, p, W, H, n).map((s) => {
      const rho = am * K.orbit * Sd * s.orbit, a = s.turn * th + s.phi;
      return {
        x: s.x + rho * (Math.cos(a) - Math.cos(s.phi)), y: s.y + rho * (Math.sin(a) - Math.sin(s.phi)),
        R2: s.R * s.R, A: (s.A * Math.max(0, 1 + am * K.breathe * (Math.sin(th + s.psi) - Math.sin(s.psi)))) / (1 - Math.exp(-K.bell)), ink: s.ink,
      };
    });
    // the tide: its solid edge at yFull, its ramp above
    const tau = clamp01(Math.min(100, Math.max(0, p.tide)) / 100 + am * K.tide * (1 - Math.cos(th)) / 2);
    const Lr = K.tideRamp * Sd, yTop = H - tau * (H + Lr);
    // the glitch patches, and how far out each is now (from the still picture's)
    const gm = Math.min(1, am), patches = patchesOf(seed, p, cols, rows);
    for (const P of patches) { const e0 = outAt(P, 0); P.e = e0 + gm * (outAt(P, tt) - e0); }

    const eB = Math.exp(-K.bell), inkL = [null];
    for (let k = 1; k < n; k++) inkL.push(scene.layer(k === 1 ? 'dots' : 'ink-' + k, colors[k], k === 1 ? 'Dots' : 'Ink ' + k, k));
    const shift = Math.min(30, Math.max(0, p.shift)) / 100, reachOut = rFull + shift * pitch;
    const i0 = Math.floor((R.x0 - reachOut) / pitch), i1 = Math.ceil((R.x1 + reachOut) / pitch);
    const j0 = Math.floor((R.y0 - reachOut) / pitch), j1 = Math.ceil((R.y1 + reachOut) / pitch);
    for (let j = j0; j <= j1; j++) {
      const y = j * pitch, vt = tau > 0 ? (y - yTop) / Lr : 0;
      for (let i = i0; i <= i1; i++) {
        const x = i * pitch;
        let T = 0, best = K.inkMin, ink = 1;
        if (vt > 0) { T += vt; if (vt > best) best = vt; }
        for (const s of spots) {
          const dx = x - s.x, dy = y - s.y, d2 = (dx * dx + dy * dy) / s.R2;
          if (d2 >= 1) continue;
          const v = s.A * (Math.exp(-K.bell * d2) - eB);
          T += v;
          if (v > best) { best = v; ink = s.ink; }
        }
        const r = r0 + (rFull - r0) * clamp01(T);
        if (r * zs < K.minPx) continue;
        let ox = 0, oy = 0;
        const loose = 1 - smooth(K.glitchHold[0], K.glitchHold[1], T); // merged dots hold still
        if (loose > 0) {
          for (const P of patches) { // overlapping patches add up, at most Shift either way
            if (!P.e || i < P.c0 || i > P.c1 || j < P.r0 || j > P.r1) continue;
            const u = P.runs.find((v) => i >= v.c0 && i <= v.c1 && j >= v.r0 && j <= v.r1);
            if (u) { ox += u.dx * P.e; oy += u.dy * P.e; }
          }
          ox = Math.max(-shift, Math.min(shift, ox)) * loose * pitch; oy = Math.max(-shift, Math.min(shift, oy)) * loose * pitch;
        }
        const cx = x + ox, cy = y + oy;
        if (cx + r < R.x0 || cx - r > R.x1 || cy + r < R.y0 || cy - r > R.y1) continue; // wholly outside what is drawn
        PL.Scene.circle(inkL[ink], cx, cy, r);
      }
    }
    scene.layers = scene.layers.filter((L) => L.c.length);
    scene.status = `${cols} × ${rows} dots · ${spots.length} spot${spots.length === 1 ? '' : 's'}`;
    return scene;
  }

  PL.tools.register({
    id: 'tone',
    name: 'Tone',
    kind: 'Halftone',
    tagline: 'Halftone swell',
    about: 'A halftone screen of round dots that swell into solid: soft spots and a rising tide lift the tone, the dots merge with star-shaped holes between them, and a few patches of the grid are nudged off true like a misprint. In the animation the spots drift and breathe, the tide rises and ebbs, and the glitches slide out and back.',
    inks: {
      min: 2, max: 6, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the dots
      hint: 'The ground first, then the dots. With more colors each spot takes the next ink in turn; the screen and the tide keep the first.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Drift',
    animHint: 'How far the spots drift and how much they swell and fade, how high the tide rises, and how far the glitches slide (0: still)',
    defaults: {
      palette: 'Newsprint', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 192 }, // an 8 s loop
      fx: {},
    },
    build,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    _K: K,
    _spots: spotsOf,
    _patches: patchesOf,
  });
})();
