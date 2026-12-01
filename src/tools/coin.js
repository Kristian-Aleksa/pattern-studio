/* ==========================================================================
   tools/coin.js — Coin: a roll of tilted coins in grainy light (pixel
   texture: PNG, video).

   1. The roll: coins strung along a gentle curve that runs from a far
      point toward the viewer, growing as they come near: they are all one
      size, so how big each looks grows with its distance from the far
      point. Size: a coin's radius at the middle of the frame (x the frame's
      size); Depth: how far the middle is from the far point (near: steep
      perspective); Spacing: how far apart the coins stand (x their radius);
      Direction: which way the roll runs through the middle; Bend: how much
      it curves; Offset: how far off the middle it runs, to one side. The
      frame's size is the square root of its area, so other frame shapes
      crop or extend the same picture.
   2. A coin: a disc with an edge (Edge: how thick, x its radius), seen at a
      slant (Tilt: how open its face is), its edge showing on its far side,
      turned a little to one side (Twist). Taper widens each coin toward one
      end, as if seen from close by; Lean turns every coin in the picture
      from square across the roll, so they can stand upright while the roll
      runs downhill. Its outline is its face swept along the edge, so once
      the face is squeezed back to a circle every point of the coin lies
      within 1 of a short segment. The near coins cover the far ones.
   3. Light (Angle: where it comes from): each face is lit across, bright
      toward the light and dark away from it (Light: how much of it is lit;
      Softness: how gently it falls off). The edges have a light of their own
      (Rim light: where it comes from; Rim: how bright), catching it where
      they face it and darkening a little toward the coin's back.
   4. Print: the light is printed with a film grain between the ground's
      color and the coin's (Grain: from a smooth blend, 0, to a pure
      two-color grain, 100). Each pixel's tone is drawn from a spread around
      the smooth tone whose average is that tone, so the grain never darkens
      or lightens the picture, it only roughens it; the edges are printed
      smoother than the faces. The grain is a fixed field of slightly
      clumped noise over the canvas, so it holds still while the coins move.
   5. Guides: dashed lines down and across the frame, like a layout's: how
      many each way (Down, Across), where they sit (X, Y: the middle of each
      set), how far apart (Spacing) and how unevenly (Scatter: each seed
      scatters them its own way), how thick, and how long their dashes and
      the gaps between them are (Gap 0: solid lines).
   6. Colors: the ground (also the coins' light), then the coins' inks,
      dealt out along the roll.
   7. Animation (Roll): the roll moves toward the viewer one coin a loop (as
      many coins as there are inks, so the colors come round), and a wave of
      tilt runs along it, each coin opening and closing a little after the
      one behind it. Seamless; frame 1 is the same at any Roll; Roll 0
      holds still.
   ========================================================================== */
(() => {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;
  const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d); // a setting, or its default
  const { hash } = PL.rng;

  // The ground (the coins' light), then the coins' inks. The default look uses Sky (defaults.palette).
  const PALETTES = [
    { name: 'Flame', colors: ['#FF511C', '#000000'] },
    { name: 'Mint', colors: ['#02EB9C', '#000000'] },
    { name: 'Paper', colors: ['#EFE8DA', '#161616'] },
    { name: 'Cobalt', colors: ['#3A5BFF', '#050714'] },
    { name: 'Lemon', colors: ['#F4EE3B', '#141414'] },
    { name: 'Lilac', colors: ['#C7A6FF', '#170A2E'] },
    { name: 'Coral', colors: ['#FF7B6B', '#240606'] },
    { name: 'Sky', colors: ['#9FDDFF', '#06233A'] },
    { name: 'Duo', colors: ['#FFB000', '#000000', '#3A2BD6'] },
    { name: 'Mono', colors: ['#FFFFFF', '#000000'] },
  ];

  /* ---- color roles ---------------------------------------------------------------- */
  const roles = (n) => ['Ground', ...(n === 2 ? ['Coins'] : Array.from({ length: n - 1 }, (_, i) => 'Coin ' + (i + 1)))];
  const spec = (n) => ({ ramp: 1, accents: Math.max(1, n - 1) });
  const isLight = (hex) => PL.color.luminance(hex) > 0.35;

  // "New colors": a bright, strong ground (the light) and near-black coins, now and then in deep colors
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360);
    const out = [C.lch(rng.float(0.66, 0.9), rng.float(0.14, 0.22), h)];
    out.push(C.lch(rng.float(0.08, 0.18), rng.float(0, 0.05), h + rng.float(150, 210)));
    for (let i = 2; i < n; i++) out.push(C.lch(rng.float(0.2, 0.38), rng.float(0.1, 0.18), h + 120 + (i - 2) * 100 + rng.float(-15, 15)));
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
    c.push(C.lch(isLight(c[0]) ? 0.3 : 0.75, 0.15, best));
    return c;
  }

  function fit(colors, n) {
    let c = (colors || []).map(PL.color.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(PL.color.mix(c[0], isLight(c[0]) ? '#000000' : '#FFFFFF', 0.85));
    if (c.length >= n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    S('Roll', 'size', 'Size', 10, 80, 36, { unit: '%', rand: [24, 48], hint: 'How big a coin is at the middle of the frame (its radius, x the frame\'s size)' }),
    S('Roll', 'depth', 'Depth', 20, 300, 186, { unit: '%', rand: [100, 260], hint: 'How far the roll\'s far end is from the middle (x the frame\'s size): near, and the coins grow fast toward you' }),
    S('Roll', 'spacing', 'Spacing', 10, 150, 50, { unit: '%', rand: [30, 70], hint: 'How far apart the coins stand (x their radius)' }),
    S('Roll', 'angle', 'Direction', -180, 180, 30, { unit: '°', rand: [-180, 180], hint: 'Which way the roll runs through the middle, toward you (0°: to the right; 90°: down)' }),
    S('Roll', 'bend', 'Bend', -100, 100, -39, { unit: '%', rand: [-60, 60], hint: 'How much the roll curves (below 0: the other way)' }),
    S('Roll', 'offset', 'Offset', -60, 60, 10, { unit: '%', rand: [-25, 25], hint: 'Slides the roll off the middle, to its right as it comes toward you (below 0: to its left; x the frame\'s size)' }),
    S('Coin', 'tilt', 'Tilt', 10, 95, 51, { unit: '%', rand: [35, 70], hint: 'How open each coin\'s face is (100: face on)' }),
    S('Coin', 'lean', 'Lean', -90, 90, 0, { unit: '°', rand: [-35, 35], hint: 'Turns every coin from square across the roll (above 0: clockwise), so they can stand upright while the roll runs downhill' }),
    S('Coin', 'taper', 'Taper', -60, 60, 0, { unit: '%', rand: [-10, 40], hint: 'How much wider each coin is at one end than the other, as if seen from close by (above 0: wider on the roll\'s left as it comes toward you)' }),
    S('Coin', 'edge', 'Edge', 0, 60, 7, { unit: '%', rand: [5, 16], hint: 'How thick each coin is (x its radius)' }),
    S('Coin', 'twist', 'Twist', -180, 180, 20, { unit: '°', rand: [-60, 60], hint: 'Which side of each coin its edge shows on (0°: straight back, away from you)' }),
    S('Light', 'light', 'Angle', -180, 180, 68, { unit: '°', rand: [-180, 180], hint: 'Where the light comes from (0°: above; 90°: the right)' }),
    S('Light', 'lit', 'Light', 0, 100, 54, { unit: '%', rand: [35, 70], hint: 'How much of each face is lit' }),
    S('Light', 'soft', 'Softness', 0, 100, 52, { unit: '%', rand: [30, 80], hint: 'How gently the light falls off across each face' }),
    S('Light', 'rim', 'Rim', 0, 100, 100, { unit: '%', rand: [50, 100], hint: 'How bright the coins\' edges are where they face their light' }),
    S('Light', 'rimAngle', 'Rim light', -180, 180, -120, { unit: '°', rand: [-180, 180], hint: 'Where the light on the coins\' edges comes from (0°: above)' }),
    S('Print', 'grain', 'Grain', 0, 100, 60, { unit: '%', rand: [35, 85], hint: 'How rough the print is: from a smooth blend (0) to a pure grain of the two colors (100)' }),
    S('Guides', 'down', 'Down', 0, 6, 1, { rand: [0, 3], hint: 'How many dashed lines run down the frame (0: none)' }),
    S('Guides', 'across', 'Across', 0, 6, 1, { rand: [0, 3], hint: 'How many dashed lines run across the frame (0: none)' }),
    S('Guides', 'gx', 'X', 0, 100, 78, { unit: '%', rand: [8, 92], hint: 'Where the lines down sit across the frame (the middle of the set, x its width)' }),
    S('Guides', 'gy', 'Y', 0, 100, 84, { unit: '%', rand: [8, 92], hint: 'Where the lines across sit down the frame (the middle of the set, x its height)' }),
    S('Guides', 'gspace', 'Spacing', 1, 50, 12, { unit: '%', rand: [4, 30], hint: 'How far apart the lines stand (x the frame\'s width, or its height for the lines across)' }),
    S('Guides', 'scatter', 'Scatter', 0, 100, 0, { unit: '%', rand: [0, 100], hint: 'How unevenly the lines are spaced (0: evenly; each seed scatters them its own way)' }),
    S('Guides', 'gweight', 'Thickness', 0.3, 10, 1.1, { step: 0.1, rand: [0.6, 4], hint: 'How thick the lines are (thousandths of the frame\'s long side)' }),
    S('Guides', 'dash', 'Dash', 1, 50, 6.3, { step: 0.1, rand: [2, 25], hint: 'How long each dash is (thousandths of the frame\'s long side)' }),
    S('Guides', 'gap', 'Gap', 0, 50, 6.5, { step: 0.1, rand: [2, 25], hint: 'How long the gaps between the dashes are (0: solid lines)' }),
  ];

  const DEF = Object.fromEntries(PARAMS.map((d) => [d.key, d.def])); // the settings' defaults

  const K = {
    bendMax: 1.6,          // Bend 100 %: the roll turns this much (radians) for every frame's size along it
    rMin: 0.0012,          // coins smaller than this (radius, x the frame's size) are left out at the far end ...
    rMax: 2,               // ... and the roll ends with coins this big, or sooner: at the first coin past the middle
                           //     that has left the frame (beyond it the roll would only curl back over it)
    maxCoins: 90,
    tiltMin: 0.04,         // a face never closes further than this
    soft: [0.04, 1.1],     // Softness 0 - 100: the light's fall-off across a face (in the face's radius)
    rimLo: -0.15,          // an edge is lit as it turns toward the light from here ...
    rimHi: 0.75,           // ... to here (the cosine between its normal and the light)
    rimFloor: 0.08,        // ... even facing it, Rim 0 leaves it this lit
    back: 0.25,            // ... and it darkens this much toward the coin's back
    edgeGrain: 2,          // the edges are printed smoother than the faces: their grain's spread is the faces' to this
                           //     power (so both are a pure two-color grain at Grain 100)
    grainAt: 2576,         // the grain: a cell a pixel wide on a canvas this long (on bigger canvases, a whole
                           //     number of pixels; on smaller ones, a pixel)
    clump: 0.7,            // ... clumped (blurred) noise from this cell size up; below it white noise, its spread
    fine: 0.5,             //     this much narrower (a clumped grain shrunk to a pixel or less shows that much), less
                           //     so toward Grain 100 (a pure two-color grain at any size)
    wobble: 0.2,           // animation: the tilt swings up to twice this either way at Roll 1 (x the tilt) ...
    lag: 0.85,             // ... each coin this far (radians) behind the one behind it
    spare: 2.5,            // painting: the pixels spared round each coin's traced outline (for its smoothing and
                           //     the tracing's error)
  };

  /* ---- the roll: every coin's place, size, tilt and ink, far to near ---------------- */
  function rollOf(W, H, p, n, tt, am) {
    const U = Math.sqrt(W * H);
    const rc = (clamp(num(p.size, DEF.size), 10, 80) / 100) * U, Lc = (clamp(num(p.depth, DEF.depth), 20, 300) / 100) * U;
    const kap = rc / Lc, sig = clamp(num(p.spacing, DEF.spacing), 10, 150) / 100, g = 1 + sig * kap, lg = Math.log(g);
    const th0 = (num(p.angle, DEF.angle) * Math.PI) / 180, k = ((clamp(num(p.bend, DEF.bend), -100, 100) / 100) * K.bendMax) / U;
    const off = (clamp(num(p.offset, DEF.offset), -60, 60) / 100) * U, ox = W / 2 - Math.sin(th0) * off, oy = H / 2 + Math.cos(th0) * off;
    // the place and the way of the roll at arc length L from the far point (the middle at Lc)
    const at = (L) => {
      const s = L - Lc, th = th0 + k * s;
      if (Math.abs(k * U) < 1e-6) return [ox + s * Math.cos(th0), oy + s * Math.sin(th0), th0];
      return [ox + (Math.sin(th) - Math.sin(th0)) / k, oy - (Math.cos(th) - Math.cos(th0)) / k, th];
    };
    const m = Math.max(1, n - 1), steps = am > 0 ? m : 0, ph = steps * tt;
    const tilt = clamp(num(p.tilt, DEF.tilt), 10, 95) / 100, edge = clamp(num(p.edge, DEF.edge), 0, 60) / 100, tw = (num(p.twist, DEF.twist) * Math.PI) / 180;
    const lean = (clamp(num(p.lean, DEF.lean), -90, 90) * Math.PI) / 180, tp = clamp(num(p.taper, DEF.taper), -60, 60) / 100;
    const j0 = Math.ceil(Math.log((K.rMin * U) / rc) / lg - ph), j1 = Math.floor(Math.log((K.rMax * U) / rc) / lg - ph);
    const out = [];
    for (let j = Math.max(j0, j1 - K.maxCoins + 1); j <= j1; j++) {
      const L = Lc * Math.exp((j + ph) * lg), r = kap * L, [cx, cy, th] = at(L);
      const psi = -j * K.lag;
      const tl = clamp(tilt * (1 + am * K.wobble * (Math.sin(TAU * tt + psi) - Math.sin(psi))), K.tiltMin, 1);
      out.push({ j, L, cx, cy, th, r, tl, edge, tw, lean, tp, ink: 1 + (((j % m) + m) % m) });
    }
    let seen = false;
    for (let i = 0; i < out.length; i++) {
      const c = out[i], e = c.r * (1 + Math.abs(tp) + edge); // (at most this far out, tapered or not)
      if (c.L < Lc) continue;
      const inside = c.cx + e > 0 && c.cx - e < W && c.cy + e > 0 && c.cy - e < H;
      if (inside) seen = true;
      else if (seen) { out.length = i; break; }
    }
    return { coins: out, U, g, rc, Lc, kap, at };
  }

  // a coin's outline, traced in the world: its face's circle swept along its edge (in the face's frame: the face's
  // half away from the edge, a side, the back's half, the other side), mapped out through Taper; NA points round
  // each half, NS along each side
  function outline(c, NA, NS) {
    const xs = [], ys = [];
    const put = (qx, qy) => {
      const den = 1 - c.tp * (qx < -1 ? -1 : qx > 1 ? 1 : qx), u = qx * c.a, v = qy * c.b * den;
      xs.push(c.cx + u * c.nx + v * c.tx); ys.push(c.cy + u * c.ny + v * c.ty);
    };
    const ph = c.dd > 1e-12 ? Math.atan2(c.dy, c.dx) : 0;
    for (let k = 0; k <= NA; k++) { const th = ph + Math.PI / 2 + (Math.PI * k) / NA; put(Math.cos(th), Math.sin(th)); }
    const ax = Math.cos(ph - Math.PI / 2), ay = Math.sin(ph - Math.PI / 2);
    for (let i = 1; i < NS; i++) put(ax + (i / NS) * c.dx, ay + (i / NS) * c.dy);
    for (let k = 0; k <= NA; k++) { const th = ph - Math.PI / 2 + (Math.PI * k) / NA; put(c.dx + Math.cos(th), c.dy + Math.sin(th)); }
    const bx = Math.cos(ph + Math.PI / 2), by = Math.sin(ph + Math.PI / 2);
    for (let i = 1; i < NS; i++) put(bx + (1 - i / NS) * c.dx, by + (1 - i / NS) * c.dy);
    return [xs, ys];
  }

  // a coin's numbers for painting: its frame (n: across the roll, t: along it toward the viewer, both turned by
  // Lean), its face's axes, its edge (d, in the face's circle), its light, and the box it fills
  function prep(c, lx, ly, rx, ry) {
    const tx = Math.cos(c.th + c.lean), ty = Math.sin(c.th + c.lean), nx = -ty, ny = tx;
    const a = c.r, b = c.r * c.tl;
    const dx = -c.edge * Math.sin(c.tw), dy = -(c.edge * Math.cos(c.tw)) / c.tl; // the edge runs back, away from the viewer
    const dd = dx * dx + dy * dy;
    const o = {
      cx: c.cx, cy: c.cy, nx, ny, tx, ty, ia: 1 / a, ib: 1 / b, dx, dy, dd, idd: dd > 1e-12 ? 1 / dd : 0,
      nL: nx * rx + ny * ry, tL: tx * rx + ty * ry, lu: nx * lx + ny * ly, lv: (tx * lx + ty * ly) * c.tl,
      a, b, tp: c.tp, ink: c.ink, r: c.r,
    };
    // its box: round its traced outline, with a little to spare for the tracing
    const [xs, ys] = outline(o, 24, 6), e = 0.01 * a * (1 + Math.abs(dx) + Math.abs(dy));
    o.x0 = Math.min(...xs) - e; o.x1 = Math.max(...xs) + e; o.y0 = Math.min(...ys) - e; o.y1 = Math.max(...ys) + e;
    return o;
  }

  /* ---- the grain ------------------------------------------------------------------------ */
  // two fixed fields of noise, TS x TS, wrapped over the canvas (each seed starts them at its own place): white,
  // and clumped (a little blurred); both spread evenly over 0 - 255
  const TS = 1024, TM = TS - 1, TB = 10;
  let tiles = null;
  function grainTiles() {
    if (tiles) return tiles;
    const n = TS * TS, w = new Float32Array(n), t = new Float32Array(n), b = new Float32Array(n);
    let s = 0x2c1b3c6d;
    for (let i = 0; i < n; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; w[i] = (s >>> 0) / 4294967296; }
    for (let y = 0; y < TS; y++) { // [1 4 6 4 1] across, then down
      const o = y * TS;
      for (let x = 0; x < TS; x++) t[o + x] = w[o + ((x - 2) & TM)] + 4 * w[o + ((x - 1) & TM)] + 6 * w[o + x] + 4 * w[o + ((x + 1) & TM)] + w[o + ((x + 2) & TM)];
    }
    for (let y = 0; y < TS; y++) {
      const o = y * TS, u2 = ((y - 2) & TM) * TS, u = ((y - 1) & TM) * TS, d = ((y + 1) & TM) * TS, d2 = ((y + 2) & TM) * TS;
      for (let x = 0; x < TS; x++) b[o + x] = (t[u2 + x] + 4 * t[u + x] + 6 * t[o + x] + 4 * t[d + x] + t[d2 + x]) / 256;
    }
    // ... then each blurred value replaced by the share of the field below it, so its values spread evenly too
    const NB = 4096, hist = new Uint32Array(NB), cdf = new Float32Array(NB);
    for (let i = 0; i < n; i++) hist[Math.min(NB - 1, (b[i] * NB) | 0)]++;
    for (let k = 0, acc = 0; k < NB; k++) { cdf[k] = (acc + hist[k] / 2) / n; acc += hist[k]; }
    const W8 = new Uint8Array(n), B8 = new Uint8Array(n);
    for (let i = 0; i < n; i++) { W8[i] = (w[i] * 256) | 0; B8[i] = Math.min(255, (cdf[Math.min(NB - 1, (b[i] * NB) | 0)] * 256) | 0); }
    return (tiles = { W8, B8 });
  }

  // the grain's spread: for each smooth tone (256 steps) and each noise value (256), the tone printed, so that
  // across the noise the printed tones average the smooth tone: a beta spread whose width, as a share of the
  // widest (a pure two-color grain, at 1), is rho. Below rho 0.02: none (the smooth tone itself, null).
  const NQ = 512, LX = new Float64Array(NQ), L1X = new Float64Array(NQ);
  for (let i = 0; i < NQ; i++) { const x = (i + 0.5) / NQ; LX[i] = Math.log(x); L1X[i] = Math.log(1 - x); }
  const luts = new Map(); // the last few spreads, by width
  function grainLut(rho) {
    if (rho < 0.02) return null;
    const key = Math.round(rho * 1000);
    if (luts.has(key)) return luts.get(key);
    const Q = new Uint8Array(256 * 256), f = new Float64Array(NQ), c = new Float64Array(NQ + 1); // (the tones x 255)
    const binary = rho > 0.995, kap = binary ? 0 : 1 / (rho * rho) - 1, h = 1 / NQ, lh = Math.log(h);
    for (let bi = 0; bi < 256; bi++) {
      const v0 = bi / 255, o = bi * 256;
      if (binary || bi === 0 || bi === 255) { for (let gi = 0; gi < 256; gi++) Q[o + gi] = (gi + 0.5) / 256 < v0 ? 255 : 0; continue; }
      const al = v0 * kap, be = (1 - v0) * kap;
      let M = -Infinity;
      for (let i = 0; i < NQ; i++) { const l = (al - 1) * LX[i] + (be - 1) * L1X[i]; f[i] = l; if (l > M) M = l; }
      for (let i = 0; i < NQ; i++) f[i] = Math.exp(f[i] - M) * h;
      // the end cells, where the spread runs to infinity, integrated
      if (al < 1) f[0] = Math.exp(al * lh - Math.log(al) + (be - 1) * Math.log(1 - h / 2) - M);
      if (be < 1) f[NQ - 1] = Math.exp(be * lh - Math.log(be) + (al - 1) * Math.log(1 - h / 2) - M);
      c[0] = 0; for (let i = 0; i < NQ; i++) c[i + 1] = c[i] + f[i];
      const tot = c[NQ];
      for (let gi = 0, i = 0; gi < 256; gi++) {
        const g = ((gi + 0.5) / 256) * tot;
        while (i < NQ - 1 && c[i + 1] < g) i++;
        Q[o + gi] = Math.round((i + (f[i] > 0 ? clamp01((g - c[i]) / f[i]) : 0.5)) * h * 255);
      }
    }
    if (luts.size >= 6) luts.delete(luts.keys().next().value);
    luts.set(key, Q);
    return Q;
  }

  // the rows of the canvas a coin can touch, and on each the stretch of pixels (with K.spare pixels to spare):
  // its traced outline mapped onto the canvas, and every row's first and last crossing kept
  function spansOf(c, mx, my, ms, cw, ch) {
    const [wx, wy] = outline(c, 64, 12), xs = wx.map((x) => (x - mx) / ms - 0.5), ys = wy.map((y) => (y - my) / ms - 0.5);
    let y0 = Infinity, y1 = -Infinity;
    for (const y of ys) { if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const sp = K.spare, r0 = Math.max(0, Math.floor(y0 - sp)), r1 = Math.min(ch - 1, Math.ceil(y1 + sp));
    if (r1 < r0) return null;
    const n = r1 - r0 + 1, lo = new Float32Array(n).fill(Infinity), hi = new Float32Array(n).fill(-Infinity);
    const mark = (r, x) => { if (r >= r0 && r <= r1) { const i = r - r0; if (x < lo[i]) lo[i] = x; if (x > hi[i]) hi[i] = x; } };
    for (let k = 0, m = xs.length; k < m; k++) {
      const xa = xs[k], ya = ys[k], xb = xs[(k + 1) % m], yb = ys[(k + 1) % m];
      mark(Math.round(ya), xa);
      const ra = Math.ceil(Math.min(ya, yb)), rb = Math.floor(Math.max(ya, yb));
      for (let r = Math.max(ra, r0); r <= Math.min(rb, r1); r++) mark(r, xa + ((xb - xa) * (r - ya)) / (yb - ya || 1));
    }
    // ... widened by the spare pixels each way, down and across
    const s0 = new Int32Array(n), s1 = new Int32Array(n), R = Math.ceil(sp);
    for (let i = 0; i < n; i++) {
      let a = Infinity, b = -Infinity;
      for (let j = Math.max(0, i - R); j <= Math.min(n - 1, i + R); j++) { if (lo[j] < a) a = lo[j]; if (hi[j] > b) b = hi[j]; }
      s0[i] = a === Infinity ? 1 : Math.max(0, Math.floor(a - sp)); s1[i] = b === -Infinity ? 0 : Math.min(cw - 1, Math.ceil(b + sp));
    }
    return { r0, r1, s0, s1 };
  }

  const INV255 = 1 / 255;
  let pvImg = null, acc = null;
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, map, preview = false, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const n = colors.length, am = anim ? Math.max(0, anim.amount) : 0, tt = ((t % 1) + 1) % 1;
    const R = rollOf(W, H, p, n, tt, am);
    const lam = (num(p.light, DEF.light) * Math.PI) / 180, lx = Math.sin(lam), ly = -Math.cos(lam); // toward the light
    const rl = (num(p.rimAngle, DEF.rimAngle) * Math.PI) / 180, rx = Math.sin(rl), ry = -Math.cos(rl); // toward the edges' light
    const C = R.coins.map((c) => prep(c, lx, ly, rx, ry)).reverse(); // near first
    // the frame's box, in the world: coins outside it are left out
    const fx0 = mx, fy0 = my, fx1 = mx + cw * ms, fy1 = my + ch * ms;
    const vis = C.filter((c) => c.x1 > fx0 && c.x0 < fx1 && c.y1 > fy0 && c.y0 < fy1);
    const GR = PL.color.hexToRgb(colors[0]), INK = [GR, ...colors.slice(1).map((h) => PL.color.hexToRgb(h))];
    const lit = clamp01(num(p.lit, DEF.lit) / 100), c0 = 1 - 2 * lit, w = lerp(K.soft[0], K.soft[1], clamp01(num(p.soft, DEF.soft) / 100));
    const fa = c0 - w, fk = 1 / (2 * w), ra = K.rimLo, rk = 1 / (K.rimHi - K.rimLo); // the light's ramps
    const rim = lerp(K.rimFloor, 1, clamp01(num(p.rim, DEF.rim) / 100)), ga = clamp01(num(p.grain, DEF.grain) / 100);
    // the grain: its spread (Grain, squared: null for none), and its field: cells a pixel wide on a canvas
    // K.grainAt long (gs pixels each on bigger ones), clumped from K.clump of that up and white below it
    const cell = Math.max(cw, ch) / K.grainAt, gs = Math.max(1, Math.round(cell)), clumped = cell >= K.clump;
    const rho = ga * ga * (clumped ? 1 : lerp(K.fine, 1, ga ** 4)), Q = grainLut(rho), QE = grainLut(rho ** K.edgeGrain);
    const T8 = Q ? (clumped ? grainTiles().B8 : grainTiles().W8) : null;
    const gox = (hash(seed, 0x6b3, 1, 1) * TS) | 0, goy = (hash(seed, 0x6b3, 2, 1) * TS) | 0;
    const gRow = new Uint8Array(cw);
    // the guides: Down lines down the frame and Across lines across it, each set Spacing apart about its middle
    // (X, Y), each line nudged by up to half the Spacing either way at Scatter 100 (the seed's own way), dashed
    // (Gap 0: solid); lengths in thousandths of the frame's long side
    const Lg = Math.max(W, H), nD = clamp(Math.round(num(p.down, DEF.down)), 0, 6), nA = clamp(Math.round(num(p.across, DEF.across)), 0, 6);
    const gsp = clamp(num(p.gspace, DEF.gspace), 1, 50) / 100, sct = clamp01(num(p.scatter, DEF.scatter) / 100), guides = nD + nA > 0;
    const at = (mid, i, n, axis) => mid + ((i - (n - 1) / 2) + sct * (hash(seed, 0x9d1, axis, i) - 0.5)) * gsp;
    const GX = Array.from({ length: nD }, (_, i) => at(clamp(num(p.gx, DEF.gx), 0, 100) / 100, i, nD, 1) * W);
    const GY = Array.from({ length: nA }, (_, i) => at(clamp(num(p.gy, DEF.gy), 0, 100) / 100, i, nA, 2) * H);
    const dash = (clamp(num(p.dash, DEF.dash), 1, 50) / 1000) * Lg, per = dash + (clamp(num(p.gap, DEF.gap), 0, 50) / 1000) * Lg;
    const half = Math.max((clamp(num(p.gweight, DEF.gweight), 0.3, 10) / 1000) * Lg, 0.6 * ms) / 2;
    const IG = INK[1];
    // ... how much of each column the lines down cover, and which columns the lines across have a dash in
    const colCov = new Float32Array(cw), hOn = new Uint8Array(cw);
    for (let px = 0; px < cw; px++) {
      const wx = mx + (px + 0.5) * ms;
      for (const gx of GX) { const d = Math.abs(wx - gx); if (d < half + ms) colCov[px] = Math.max(colCov[px], clamp01(0.5 + (half - d) / ms)); }
      hOn[px] = (((wx % per) + per) % per) < dash ? 1 : 0;
    }
    // every coin's half-width of smoothing at its outline, in the face's circle (a pixel, over its narrow axis),
    // and the rows and stretches it can touch
    const live = [];
    for (const c of vis) {
      const wn = ms / (c.b * (1 - Math.abs(c.tp))); // (at its narrowest)
      c.in2 = wn < 1 ? (1 - wn) * (1 - wn) : 0; c.out2 = (1 + wn) * (1 + wn);
      c.sp = spansOf(c, mx, my, ms, cw, ch);
      if (c.sp) live.push(c);
    }
    if (preview) { if (!pvImg || pvImg.width !== cw || pvImg.height !== ch) pvImg = ctx.createImageData(cw, ch); }
    const img = preview ? pvImg : ctx.createImageData(cw, ch);
    const d8 = img.data;
    if (!acc || acc.length < cw * 4) acc = new Float32Array(cw * 4); // the row's color so far, and how much is uncovered
    for (let py = 0; py < ch; py++) {
      const wy = my + (py + 0.5) * ms;
      for (let i = 0; i < cw * 4; i += 4) { acc[i] = 0; acc[i + 1] = 0; acc[i + 2] = 0; acc[i + 3] = 1; }
      if (Q) {
        const base = ((((py / gs) | 0) + goy) & TM) << TB;
        if (gs === 1) for (let px = 0; px < cw; px++) gRow[px] = T8[base | ((px + gox) & TM)];
        else for (let px = 0; px < cw; px++) gRow[px] = T8[base | ((((px / gs) | 0) + gox) & TM)];
      }
      for (let q = 0; q < live.length; q++) { // near first
        const c = live[q], sp = c.sp;
        if (py < sp.r0 || py > sp.r1) continue;
        const x0 = sp.s0[py - sp.r0], x1 = sp.s1[py - sp.r0];
        if (x1 < x0) continue;
        const ddy = wy - c.cy;
        const qxA = c.nx * c.ia * ms, qxB = (ddy * c.ny + (mx + 0.5 * ms - c.cx) * c.nx) * c.ia; // qx = qxB + qxA px
        const qyA = c.tx * ms, qyB = ddy * c.ty + (mx + 0.5 * ms - c.cx) * c.tx; // (qy, before Taper and x 1/b)
        const I = INK[c.ink], I0 = I[0], I1 = I[1], I2 = I[2], D0 = GR[0] - I0, D1 = GR[1] - I1, D2 = GR[2] - I2;
        for (let px = x0; px <= x1; px++) {
          const o = px << 2, rem = acc[o + 3];
          if (rem < 0.003) continue;
          const qx = qxB + qxA * px, den = 1 - c.tp * (qx < -1 ? -1 : qx > 1 ? 1 : qx), ib = c.ib / den;
          const qy = (qyB + qyA * px) * ib; // (Taper: the face widens toward one end of its long axis)
          let s = (qx * c.dx + qy * c.dy) * c.idd; s = s < 0 ? 0 : s > 1 ? 1 : s;
          const ux = qx - s * c.dx, uy = qy - s * c.dy, F2 = ux * ux + uy * uy;
          if (F2 >= c.out2) continue;
          let al = 1;
          if (F2 > c.in2) { // near the outline: how much of the pixel it covers
            const F = Math.sqrt(F2), gx = ux * c.ia, gy = uy * ib, gd = Math.sqrt(gx * gx + gy * gy) / F;
            al = 0.5 - (F - 1) / gd / ms; if (al <= 0) continue; if (al > 1) al = 1;
          }
          // the face (near the viewer) or the edge
          const Q2 = qx * qx + qy * qy;
          let be = 1; // how much of the pixel is face
          if (Q2 >= c.out2) be = 0;
          else if (Q2 > c.in2) { const Qr = Math.sqrt(Q2), gx = qx * c.ia, gy = qy * ib, gd = Math.sqrt(gx * gx + gy * gy) / Qr; be = 0.5 - (Qr - 1) / gd / ms; be = be < 0 ? 0 : be > 1 ? 1 : be; }
          let v = 0;
          if (be > 0) { // the face: lit across, toward the light
            let f = (qx * c.lu + qy * c.lv - fa) * fk; f = f <= 0 ? 0 : f >= 1 ? 1 : f * f * (3 - 2 * f);
            v += be * (Q ? Q[(((f * 255 + 0.5) | 0) << 8) | gRow[px]] * INV255 : f);
          }
          if (be < 1) { // the edge: lit where it faces the light, a little darker toward the back
            let s1 = 0;
            if (c.dd > 1e-12) {
              const qd = qx * c.dx + qy * c.dy, disc = qd * qd - c.dd * (Q2 - 1);
              s1 = (qd - Math.sqrt(disc > 0 ? disc : 0)) * c.idd; s1 = s1 < 0 ? 0 : s1 > 1 ? 1 : s1;
            }
            const ex = qx - s1 * c.dx, ey = qy - s1 * c.dy, nxs = ex * c.ia, nys = ey * ib, nl = Math.sqrt(nxs * nxs + nys * nys) || 1;
            let e = ((nxs * c.nL + nys * c.tL) / nl - ra) * rk; e = e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e);
            const bb = rim * e * (1 - K.back * s1);
            v += (1 - be) * (QE ? QE[(((bb * 255 + 0.5) | 0) << 8) | gRow[px]] * INV255 : bb);
          }
          const k = rem * al;
          acc[o] += k * (I0 + D0 * v); acc[o + 1] += k * (I1 + D1 * v); acc[o + 2] += k * (I2 + D2 * v);
          acc[o + 3] = rem - k;
        }
      }
      // the lines across on this row (how much of it each covers), and whether the lines down have a dash here
      let covA = 0;
      for (const gy of GY) { const d = Math.abs(wy - gy); if (d < half + ms) covA = Math.max(covA, clamp01(0.5 + (half - d) / ms)); }
      const dashD = (((wy % per) + per) % per) < dash, py4 = py * cw * 4;
      for (let px = 0; px < cw; px++) {
        const o = px << 2, rem = acc[o + 3] < 0.003 ? 0 : acc[o + 3];
        let Rr = acc[o], Gg = acc[o + 1], Bb = acc[o + 2], A = 1;
        if (rem > 0) {
          if (transparent) { A = 1 - rem; if (A > 0) { Rr /= A; Gg /= A; Bb /= A; } }
          else { Rr += rem * GR[0]; Gg += rem * GR[1]; Bb += rem * GR[2]; }
        } else if (acc[o + 3] > 0) { const sc = 1 / (1 - acc[o + 3]); Rr *= sc; Gg *= sc; Bb *= sc; } // (a sliver left: the coins' color fills it)
        // the guides, over everything
        if (guides) {
          let cov = dashD ? colCov[px] : 0;
          if (covA > cov && hOn[px]) cov = covA;
          if (cov > 0) {
            Rr += (IG[0] - Rr) * cov; Gg += (IG[1] - Gg) * cov; Bb += (IG[2] - Bb) * cov;
            if (transparent) A = A + (1 - A) * cov;
          }
        }
        const d = py4 + o;
        d8[d] = Rr; d8[d + 1] = Gg; d8[d + 2] = Bb; d8[d + 3] = A * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const shown = vis.filter((c) => c.r > 0.004 * R.U).length;
    return { status: `${shown} coin${shown === 1 ? '' : 's'}` };
  }

  PL.tools.register({
    id: 'coin',
    name: 'Coin',
    kind: 'Pop art',
    tagline: 'Rolling coins',
    about: 'A roll of tilted coins sweeping toward you in perspective, each face lit across and printed with a film grain, its edge catching the light, with dashed guides over the top like a layout. In the animation the roll moves toward you while a wave of tilt runs along it.',
    raster: true,
    inks: {
      min: 2, max: 6, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the (first) coins' ink
      hint: 'The ground first (it is also the light on the coins), then the coins\' inks, dealt out along the roll.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Roll',
    animHint: 'How much the coins rock as the roll moves toward you, a coin a loop (0: still)',
    defaults: {
      palette: 'Sky', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 144 }, // a 6 s loop: the roll moves one coin
      fx: {},
    },
    paint,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _roll: rollOf,
  });
})();
