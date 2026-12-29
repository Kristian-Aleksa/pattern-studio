/* ==========================================================================
   tools/artery.js — Artery: a soft mass of lobes with veins branching through
   it from a trunk across its middle (pixel texture: PNG, video).

   1. The mass: lobes (Lobes: how many) round a trunk bowed across the
      middle, each a teardrop (round at its tip, narrowing to a neck by the
      trunk), running into one another where they meet (Merge), their
      edges wandering a little (Wobble). Size: how big the mass is (100 %:
      it runs past the frame's edges); Spread: how far its lobes stand out
      from the trunk.
   2. Veins: the trunk (now and then with a strand bowing out beside it,
      a hole between) branches out into every lobe and on into a net of
      ever finer veins, fanning out from where the lobe stands on it: each
      vein as thick as the veins it gathers (Trunk: how thick the big veins
      and the trunk, its middle no thicker than at 40 %), the net's cells
      big by the trunk and small further out (Cells: how big), fine veins
      joining up into the net (Loops; 0: branches only). Reach: how far out
      into the lobes the veins run before they break up into specks and
      dust (Dust).
   3. Texture: the mass is printed in dots, dense at its rims and tips,
      thin in its middle where the ground shows through (Glow: how much
      denser toward the rims and tips), in grain and a halftone screen
      (Screen: how much of the screen); its edges dissolve into the grain
      (Grain: how far). Dot size: how big the dots, in px on a 2048 px
      export.
   4. Colors: the ground, the mass, then the veins (more inks: the veins
      change ink in bands from the trunk outward, the dust taking the last).
   5. Animation (Motion): Pulse: swells run out along the veins from the
      trunk, one after another. Sway: the lobes swing and swell, the veins
      going with them. Grow: the veins draw back toward the trunk and grow
      out again. Speed: how many times a loop. Seamless; each loop starts
      from the still frame.
   6. New variation picks one of the looks the style is made for (a big
      mass running past the frame, a cluster of more lobes, branches with a
      looser net, a fine net) and varies it.
   Lengths go with the frame's short side. The dots are counted on the
   export (on a smaller frame as many fewer, never finer than a pixel), so
   the grain is as fine zoomed in as out and holds still while the mass
   moves, like the screen it is printed through.
   ========================================================================== */
(() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);
  const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
  const sstep = (a, b, x) => smooth((x - a) / (b - a));
  // the smaller of two distances, the corner between them rounded off over k
  const smin = (a, b, k) => {
    const m = a < b ? a : b;
    if (k <= 0) return m;
    const h = k - (a > b ? a - b : b - a);
    return h > 0 ? m - (h * h) / (4 * k) : m;
  };
  // 32 random bits from three integers
  const ihash = (a, b, c) => {
    let h = Math.imul(a | 0, 0x8da6b343) ^ Math.imul(b | 0, 0xd8163841) ^ Math.imul((c | 0) + 0x9e3779b9, 0xcb1ab31f);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return (h ^ (h >>> 16)) >>> 0;
  };
  const LE = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 4;
  // 256 x 256 random words, looked up instead of hashing every pixel (the grain repeats only every 256 dots)
  const RT = new Uint32Array(65536);
  { let x = 0x2545f491; for (let i = 0; i < 65536; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; RT[i] = x >>> 0; } }
  const pack = (r, g, b, a = 255) => (LE ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0);
  /* ---- colors ------------------------------------------------------------------------ */
  // The ground, the mass, then the veins (more inks: bands from the trunk outward, the dust taking the last). The
  // first preset is the one the style opens on.
  const PALETTES = [
    { name: 'Lagoon', colors: ['#7FD2CE', '#F1FBF6', '#0B4D6B'] },
    { name: 'Blush', colors: ['#FFC4C9', '#FFF6EE', '#D3002C'] },
    { name: 'Sky', colors: ['#9FCDFF', '#F3F5DA', '#FF1701'] },
    { name: 'Night', colors: ['#121831', '#C3D2F0', '#FF5B1F'] },
    { name: 'Moss', colors: ['#CBE2B5', '#F7F4DF', '#2C6A2A'] },
    { name: 'Ink', colors: ['#EFEDE6', '#D6D2C6', '#161616'] },
    { name: 'Lilac', colors: ['#CDBDF2', '#F8F3FF', '#5A1ECF'] },
    { name: 'Citrus', colors: ['#FFE055', '#FFFBEA', '#FF5200'] },
    { name: 'Ember', colors: ['#F3E6D8', '#FFFDF8', '#B5001B', '#FF6A1A'] },
    { name: 'Flare', colors: ['#9FCDFF', '#F3F5DA', '#FF1701', '#FF8A00', '#FFD000'] },
  ];
  const DEF = PALETTES[0].colors;
  const roles = (n) => ['Ground', 'Mass', ...Array.from({ length: Math.max(1, n - 2) }, (_, i) => (n - 2 <= 1 ? 'Veins' : 'Veins ' + (i + 1)))].slice(0, n);
  const spec = (n) => ({ ramp: 2, accents: Math.max(1, n - 2) });

  // "New colors": a ground (mostly pale, now and then dark), a mass paler still (or pale on a dark ground), and
  // strong vein inks across the hue circle from the ground
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), dark = rng.chance(0.2), out = [];
    out.push(dark ? C.lch(rng.float(0.16, 0.24), rng.float(0.03, 0.07), h) : C.lch(rng.float(0.78, 0.88), rng.float(0.06, 0.12), h));
    out.push(dark ? C.lch(rng.float(0.82, 0.9), rng.float(0.02, 0.05), h + rng.float(-20, 20)) : C.lch(rng.float(0.95, 0.98), rng.float(0.02, 0.05), h + rng.float(60, 120)));
    const hv = h + 180 + rng.float(-50, 50);
    for (let i = 0; i < Math.max(1, n - 2); i++) out.push(C.lch(rng.float(0.5, 0.64) + 0.08 * i, rng.float(0.18, 0.24), hv + 34 * i));
    return out.slice(0, n);
  }
  // + adds a vein ink: the last one turned a little round the hue circle, lighter
  function add(colors) {
    const C = PL.color, c = fit(colors, Math.max(3, colors.length));
    const [L, Ch, h] = C.hexToLch(c[c.length - 1]);
    c.push(C.lch(clamp(L + 0.12, 0.35, 0.86), Math.max(0.12, Ch), h + 28));
    return c;
  }
  // n colors whatever came in: missing ones from the first preset (the ground, the mass, the veins), then added
  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    while (c.length < Math.min(n, 3)) c.push(DEF[c.length]);
    c = c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const PARAMS = [
    S('Mass', 'lobes', 'Lobes', 3, 10, 9, { hint: 'How many lobes the mass has round its trunk' }),
    S('Mass', 'size', 'Size', 40, 160, 90, { unit: '%', hint: 'How big the mass is (100 %: it runs past the frame\'s edges)' }),
    S('Mass', 'spread', 'Spread', 50, 150, 97, { unit: '%', hint: 'How far the lobes stand out from the trunk (low: one round mass; high: lobes on long necks)' }),
    S('Mass', 'merge', 'Merge', 0, 100, 20, { unit: '%', hint: 'How much the lobes run into one another where they meet' }),
    S('Mass', 'wobble', 'Wobble', 0, 100, 28, { unit: '%', hint: 'How much the mass\'s edges wander' }),
    S('Veins', 'reach', 'Reach', 20, 100, 59, { unit: '%', hint: 'How far out into the lobes the veins run before they break up into dust' }),
    S('Veins', 'cells', 'Cells', 40, 200, 99, { unit: '%', hint: 'How big the cells of the veins\' net are' }),
    S('Veins', 'trunk', 'Trunk', 0, 100, 63, { unit: '%', hint: 'How thick the big veins and the trunk are (the trunk\'s middle: no thicker than at 40 %)' }),
    S('Veins', 'loops', 'Loops', 0, 100, 90, { unit: '%', hint: 'How much the fine veins join up into a net (0: branches only)' }),
    S('Veins', 'dust', 'Dust', 0, 100, 75, { unit: '%', hint: 'How much red dust is scattered round the veins and out past them' }),
    S('Texture', 'glow', 'Glow', 0, 100, 60, { unit: '%', hint: 'How much denser the mass is toward its rims and tips (the ground shows through its middle)' }),
    S('Texture', 'screen', 'Screen', 0, 100, 50, { unit: '%', hint: 'How much of the mass is printed in a halftone screen (the rest in grain)' }),
    S('Texture', 'grain', 'Grain', 0, 100, 60, { unit: '%', hint: 'How far the mass\'s edges dissolve into grain' }),
    S('Texture', 'dot', 'Dot size', 1, 6, 1, { unit: 'px', hint: 'How big the dots are, in px on a 2048 px export' }),
    seg('Movement', 'motion', 'Mode', 'pulse', [['pulse', 'Pulse'], ['sway', 'Sway'], ['grow', 'Grow']], {
      hint: 'How it moves in the animation: swells run out along the veins from the trunk (Pulse), the lobes swing and swell (Sway), or the veins draw back toward the trunk and grow out again (Grow)' }),
    S('Movement', 'amount', 'Amount', 0, 200, 100, { unit: '%', hint: 'How much it moves' }),
    S('Movement', 'speed', 'Speed', 1, 6, 2, { hint: 'How many times a loop (1: slowest)' }),
  ];

  /* ---- constants (lengths in the frame's short side) ------------------------------------ */
  const K = {
    tilt: 1.0,        // the trunk: turned up to half this much (radians) from across ...
    spine: 0.22,      // ... this long each side of its middle (x Size) ...
    arch: 0.05,       // ... bowed this much (mostly up) ...
    off: 0.08,        // ... its middle up to half this far off the frame's
    body: 0.065,      // the mass round the trunk: its half thickness
    lobeJit: 0.6,     // lobes round the trunk: evenly, give or take this share of the step between them
    baseAt: 0.9,      // where along the trunk a lobe stands (its direction's share across)
    fan: 0.6,         // how much the lobes off the trunk's ends lean out along it (under 1: more)
    lobeA: 0.32,      // a lobe's half length (x Size) ...
    lobeVar: 0.22,    // ... give or take this share
    tip: [0.56, 0.8], // a lobe is a teardrop: round at its tip, this wide each way (x its half length) ...
    neck: [0.46, 0.3], // ... narrowing to its neck by the trunk, this wide (x its tip's)
    neckAt: 0.45,     // its neck reaching in at least this near where it stands (x its half length: high Spread, a long neck)
    bulge: 2.2,       // its sides bowing out, each an arc this many times as big round as the lobe is long (more: straighter)
    lobeOff: 1.2,     // its middle this far out from where it stands (x its half length, x Spread)
    strand: [0.11, 0.55, 0.5], // now and then a strand beside the trunk (a hole between): this far off it, this long (x the
                      // trunk's length), this thick (x the trunk's)
    merge: [0.015, 0.14], // where lobes meet: the corners rounded off this much (0 to 100 % Merge)
    wob: 0.024, wobF: 2.6, // Wobble: how far the edges wander, and how finely
    reachWob: 0.17, reachF: 4.2, // the veins' reach wanders this much (a share of it) round a lobe, this finely
    cellIn: 0.052, cellOut: 0.0062, // the net's cells: by the trunk, and at the far end of the veins (x Cells)
    margin: 0.024,    // the veins keep this far in from the mass's edge
    jag: 0.45,        // how much the veins wander from the shortest way to the trunk
    trunkW: 0.1,      // the trunk's thickness at 100 % Trunk (its middle: no thicker than at trunkTop) ...
    trunkTop: 0.4,
    branch: 0.034,    // ... and the biggest vein's
    thin: 0.0024,     // the finest veins (x Cells)
    gamma: 0.65,      // a vein's thickness: as the share of the mass it gathers, to this power
    loopW: 0.55,      // a vein joining two others: this share of the thinner one
    bend: 0.13,       // how much a vein bows (x its length)
    fillet: 0.45,     // where veins meet: the corner rounded off this much (x the thinner one's thickness)
    soft: 0.0011,     // the veins' edges: this soft
    web: 1.1,         // where a vein meets the trunk: the corner rounded off this much (x the vein's thickness)
    fringe: 0.011,    // the mass's grainy edge: this wide at 100 % Grain
    rim: 0.06,        // the mass is denser this far in from its edge ...
    inner: [0.5, 0.2], // ... and this dense (as a share of dots) by the trunk, and among the veins ...
    outer: [0.56, 0.82], // ... and at most this dense toward its tips (0 to 100 % Glow) ...
    rimTop: [0.8, 0.97], // ... and at its rim
    screenPx: 15,     // the halftone screen's pitch, in px on a 2048 px export
    speck: 0.26,      // red specks round the veins: this likely next to them ...
    speckW: 0.009,    // ... fading out over this distance
    dustPitch: 0.0125, dustR: 0.0013, dustP: 0.85, // dust: one dot at most in a cell this big (x Cells), this big, this likely
    fineDust: 0.1,    // fine red grain past the veins: this likely at most
    pulse: { amp: 1.1, thin: 1.3, thick: 0.16, half: 0.11 }, // Pulse: a vein swells by this much of (this many fine veins' thickness + this
                         // share of its own), the swell this long each way
    sway: { turn: 0.12, swell: 0.07 }, // Sway: lobes swing up to this much (radians) and swell this much
    grow: 0.62,       // Grow: the veins draw back this share of the way to the trunk
  };

  /* ---- the plan: the mass's lobes and the veins' net (cached) -------------------------- */
  const planCache = { key: '', P: null };
  function plan(seed, p) {
    const n = Math.round(clamp(num(p, 'lobes', 9), 3, 10));
    const sz = clamp(num(p, 'size', 90), 30, 200) / 100, spread = clamp(num(p, 'spread', 97), 40, 170) / 100;
    const merge = clamp01(num(p, 'merge', 20) / 100), wob = clamp01(num(p, 'wobble', 28) / 100);
    const reach = clamp(num(p, 'reach', 59), 10, 100) / 100, cells = clamp(num(p, 'cells', 99), 30, 250) / 100;
    const trunk = clamp01(num(p, 'trunk', 63) / 100), loops = clamp01(num(p, 'loops', 90) / 100);
    const key = [seed, n, sz, spread, merge, wob, reach, cells, trunk, loops].join('|');
    if (planCache.key === key) return planCache.P;
    const R = PL.rng.create((Math.imul(seed | 0, 0x9e3779b1) ^ 0x4d415353) >>> 0), rnd = R.next;

    // the trunk: a bow across the middle
    const ang = (rnd() - 0.5) * K.tilt, dx = Math.cos(ang), dy = Math.sin(ang), nx = dy, ny = -dx;
    const Ls = K.spine * sz * (0.85 + 0.3 * rnd()), arch = K.arch * sz * (0.5 + rnd()) * (rnd() < 0.8 ? 1 : -1);
    const c0x = (rnd() - 0.5) * K.off * sz, c0y = (rnd() - 0.5) * K.off * sz;
    const NS = 24, SP = new Float64Array(2 * (NS + 1)), SW = new Float64Array(NS + 1);
    const spX = (s) => c0x + dx * Ls * s + nx * arch * (1 - s * s), spY = (s) => c0y + dy * Ls * s + ny * arch * (1 - s * s);
    const wTrunk = K.trunkW * (0.3 + 0.7 * Math.min(trunk, K.trunkTop)) * sz, wBranch = K.branch * (0.3 + 0.7 * trunk) * sz, wThin = K.thin * cells * sz;
    for (let i = 0; i <= NS; i++) { const s = -1 + (2 * i) / NS; SP[2 * i] = spX(s); SP[2 * i + 1] = spY(s); SW[i] = Math.max(wBranch * 1.05, wTrunk * (1 - 0.7 * s * s)); }
    // (a strand beside the trunk, bowing out from it and back: a hole between)
    const ST = [];
    if (rnd() < 0.75) {
      const len = K.strand[1] * (0.8 + 0.4 * rnd()), s0 = -1 + (2 - len * 2) * rnd(), side = rnd() < 0.5 ? 1 : -1, off = K.strand[0] * sz * (0.8 + 0.5 * rnd());
      for (let i = 0; i <= 12; i++) {
        const f = i / 12, s = s0 + len * 2 * f, b = Math.sin(Math.PI * f), o = side * off * b;
        ST.push(spX(s) + nx * o, spY(s) + ny * o, Math.max(wThin * 2, SW[Math.round((s + 1) / 2 * NS)] * K.strand[2] * (0.75 + 0.25 * b)));
      }
    }
    // the lobes, evenly round the trunk give or take, each standing on it where its direction falls across it
    const th0 = rnd() * TAU, L = [];
    for (let i = 0; i < n; i++) {
      const th = th0 + (TAU * (i + K.lobeJit * (rnd() - 0.5))) / n, cx = Math.cos(th), cy = Math.sin(th);
      const s = clamp(cx * K.baseAt, -1, 1);
      let vx = cx * K.fan, vy = cy; const vl = Math.hypot(vx, vy) || 1; vx /= vl; vy /= vl;
      const a = K.lobeA * sz * (1 + K.lobeVar * (2 * rnd() - 1)), off = a * K.lobeOff * spread;
      // (along it from where it stands: its neck's circle, then its tip's, round the ends of a taper between them)
      const r2 = a * (K.tip[0] + (K.tip[1] - K.tip[0]) * rnd()), r1 = r2 * (K.neck[0] + (K.neck[1] - K.neck[0]) * rnd());
      const n0 = Math.min(off - a + r1, K.neckAt * a), h = Math.max(off + a - r2 - n0, (r2 - r1) * 1.1 + 1e-6);
      L.push({ bx: spX(s), by: spY(s), vx: dx * vx + nx * vy, vy: dy * vx + ny * vy, r1, r2, n0, h, end: off + a, ph: rnd() * TAU, ph2: rnd() * TAU });
    }
    let bx0 = 1e9, bx1 = -1e9, by0 = 1e9, by1 = -1e9;
    for (let i = 0; i <= NS; i++) { bx0 = Math.min(bx0, SP[2 * i]); bx1 = Math.max(bx1, SP[2 * i]); by0 = Math.min(by0, SP[2 * i + 1]); by1 = Math.max(by1, SP[2 * i + 1]); }
    const M = { reachWob: K.reachWob, reachF: K.reachF / sz, bx0, bx1, by0, by1, n, L, SP, NS, body: K.body * sz, k: (K.merge[0] + (K.merge[1] - K.merge[0]) * merge) * sz, wob: K.wob * wob * sz, wobF: K.wobF / sz,
      noise: PL.noise.get((seed ^ 0x2b7e1516) >>> 0), reach, sz };
    const rest = lobesAt(M, null), mo = [0, 0];

    // the net's points: in each lobe from where it stands out to Reach, spaced wide by the trunk and close further out
    const hIn = K.cellIn * cells * sz, hOut = K.cellOut * cells * sz, margin = K.margin * sz;
    const X = [], Y = [], Hh = [], LO = [], UU = [];
    const gs = hOut, G = new Map(), gk = (i, j) => i * 73856093 ^ j * 19349663;
    const near = (x, y, r) => {
      const i0 = Math.floor((x - r) / gs), i1 = Math.floor((x + r) / gs), j0 = Math.floor((y - r) / gs), j1 = Math.floor((y + r) / gs), r2 = r * r;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const c = G.get(gk(i, j));
        if (c) for (const q of c) { const ex = X[q] - x, ey = Y[q] - y; if (ex * ex + ey * ey < r2) return true; }
      }
      return false;
    };
    const put = (x, y, h, lo, u) => {
      const q = X.length; X.push(x); Y.push(y); Hh.push(h); LO.push(lo); UU.push(u);
      const c = gk(Math.floor(x / gs), Math.floor(y / gs)); let a = G.get(c); if (!a) G.set(c, (a = [])); a.push(q);
    };
    for (let li = 0; li < n; li++) {
      const lb = rest[li], x0 = lb.n0 - lb.r1, x1 = lb.n0 + lb.h + lb.r2, wmax = lb.wide;
      const area = (x1 - x0) * 2 * wmax, tries = Math.min(90000, Math.ceil((area / (hOut * hOut)) * 5));
      for (let q = 0; q < tries; q++) {
        const lx = x0 + (x1 - x0) * rnd(), ly = (2 * rnd() - 1) * wmax;
        const x = lb.bx + lb.vx * lx - lb.vy * ly, y = lb.by + lb.vy * lx + lb.vx * ly;
        if (tearAt(lb, x, y) > -margin) continue;
        massAt(M, rest, x, y, mo);
        if (mo[0] > -margin) continue;
        const u = Math.hypot(x - lb.bx, y - lb.by) * lb.iu * reachMod(M, x, y);
        if (u > reach) continue;
        const f = clamp01(u / reach), h = hOut + (hIn - hOut) * (1 - f) * (1 - f) * (1 - f);
        if (near(x, y, h * 0.86)) continue;
        put(x, y, h, li, u);
      }
    }
    // ... and round the trunk, spaced as wide as by the trunk in the lobes (they stay put when the lobes sway)
    {
      const tries = Math.ceil((4 * Ls * (M.body + M.k + hIn)) / (hIn * hIn) * 6), r0 = wTrunk * 0.5 + hIn * 0.3, r1 = M.body + M.k * 0.5 + hIn * 0.5;
      for (let q = 0; q < tries; q++) {
        const s = -1 + 2 * rnd(), k = Math.min(NS - 1, Math.floor((s + 1) / 2 * NS)), f = (s + 1) / 2 * NS - k;
        const ax = SP[2 * k], ay = SP[2 * k + 1], ex = SP[2 * k + 2] - ax, ey = SP[2 * k + 3] - ay, el = Math.hypot(ex, ey) || 1;
        const side = rnd() < 0.5 ? -1 : 1, dist = r0 + (r1 - r0) * rnd();
        const x = ax + ex * f - (ey / el) * side * dist, y = ay + ey * f + (ex / el) * side * dist;
        massAt(M, rest, x, y, mo);
        if (mo[0] > -margin) continue;
        const h = hIn * (0.8 + 0.3 * rnd());
        if (near(x, y, h * 0.86)) continue;
        put(x, y, h, -1, 0.04);
      }
    }
    const N = X.length;

    // their neighbours: the relative neighbourhood graph (two points join unless a third is nearer to both), the
    // joins kept inside the mass
    const nb = Array.from({ length: N }, () => []);
    const NR = 2.6;
    const cand = (i) => {
      const r = NR * Hh[i], out = [], x = X[i], y = Y[i];
      const i0 = Math.floor((x - r) / gs), i1 = Math.floor((x + r) / gs), j0 = Math.floor((y - r) / gs), j1 = Math.floor((y + r) / gs);
      for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) {
        const c = G.get(gk(a, b));
        if (c) for (const q of c) { if (q === i) continue; const d = Math.hypot(X[q] - x, Y[q] - y); if (d < r) out.push(q, d); }
      }
      return out;
    };
    const E = []; // i, j pairs
    for (let i = 0; i < N; i++) {
      const c = cand(i);
      for (let a = 0; a < c.length; a += 2) {
        const j = c[a], dij = c[a + 1];
        if (j < i) continue;
        let ok = true;
        for (let b = 0; b < c.length; b += 2) {
          const k = c[b]; if (k === j) continue;
          if (c[b + 1] < dij && Math.hypot(X[k] - X[j], Y[k] - Y[j]) < dij) { ok = false; break; }
        }
        if (!ok) continue;
        // (inside the mass all the way)
        let inside = true;
        for (const f of [0.25, 0.5, 0.75]) { massAt(M, rest, X[i] + (X[j] - X[i]) * f, Y[i] + (Y[j] - Y[i]) * f, mo); if (mo[0] > -margin * 0.4) { inside = false; break; } }
        if (!inside) continue;
        const e = E.length >> 1; E.push(i, j); nb[i].push(j, e); nb[j].push(i, e);
      }
    }
    // the trunk: where each point would join it, and which do (those close to it; every lobe's closest, at least)
    const sNear = new Float64Array(N), dNear = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      let best = 1e9, bs = 0;
      for (let k = 0; k < NS; k++) {
        const ax = SP[2 * k], ay = SP[2 * k + 1], ex = SP[2 * k + 2] - ax, ey = SP[2 * k + 3] - ay, l2 = ex * ex + ey * ey;
        let h = ((X[i] - ax) * ex + (Y[i] - ay) * ey) / l2; h = clamp01(h);
        const d = Math.hypot(X[i] - ax - ex * h, Y[i] - ay - ey * h);
        if (d < best) { best = d; bs = (k + h) / NS * 2 - 1; }
      }
      sNear[i] = bs; dNear[i] = best;
    }
    const closest = new Array(n).fill(-1);
    for (let i = 0; i < N; i++) { const l = LO[i]; if (l >= 0 && (closest[l] < 0 || dNear[i] < dNear[closest[l]])) closest[l] = i; }
    // the shortest ways in to the trunk (give or take: every join costs a little more or less than its length)
    const cost = new Float64Array(N).fill(Infinity), par = new Int32Array(N).fill(-2), plen = new Float64Array(N);
    const heap = [], hpush = (c, i) => { heap.push([c, i]); let k = heap.length - 1; while (k > 0) { const pk = (k - 1) >> 1; if (heap[pk][0] <= heap[k][0]) break; [heap[pk], heap[k]] = [heap[k], heap[pk]]; k = pk; } };
    const hpop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    const jag = (i, j) => 1 + K.jag * ((ihash(Math.min(i, j), Math.max(i, j), seed) / 4294967296) * 2 - 1);
    for (let i = 0; i < N; i++) {
      const sw = SW[Math.round((sNear[i] + 1) / 2 * NS)] / 2;
      if (dNear[i] < Math.max(Hh[i] * 1.25, sw + Hh[i] * 0.6) || (LO[i] >= 0 && closest[LO[i]] === i)) {
        const c = dNear[i] * jag(i, N + 7);
        if (c < cost[i]) { cost[i] = c; par[i] = -1; plen[i] = dNear[i]; hpush(c, i); }
      }
    }
    while (heap.length) {
      const [c, i] = hpop();
      if (c > cost[i]) continue;
      const a = nb[i];
      for (let q = 0; q < a.length; q += 2) {
        const j = a[q], d = Math.hypot(X[j] - X[i], Y[j] - Y[i]), cj = c + d * jag(i, j);
        if (cj < cost[j]) { cost[j] = cj; par[j] = i; plen[j] = plen[i] + d; hpush(cj, j); }
      }
    }
    // how much of the mass each vein gathers: its cell and all the cells beyond it
    const order = Array.from({ length: N }, (_, i) => i).filter((i) => par[i] !== -2).sort((a, b) => cost[b] - cost[a]);
    const flow = new Float64Array(N);
    for (const i of order) { flow[i] += Hh[i] * Hh[i]; if (par[i] >= 0) flow[par[i]] += flow[i]; }
    let fMax = 1e-12; for (const i of order) if (par[i] === -1) fMax = Math.max(fMax, flow[i]);
    const wid = new Float64Array(N);
    for (const i of order) wid[i] = wThin + (wBranch - wThin) * Math.pow(flow[i] / fMax, K.gamma);
    let Lmax = 1e-9; for (const i of order) Lmax = Math.max(Lmax, plen[i]);

    // the veins: every point's way in to the trunk, then (Loops) the other joins between points
    const V = []; // [i, j (-1: the trunk at s), s, w at i, w at j, len at i, len at j, bend, band u]
    const bendOf = (i, j) => K.bend * ((ihash(i, j, seed ^ 0x5bd1) / 4294967296) * 2 - 1);
    for (const i of order) {
      if (par[i] === -1) V.push([i, -1, sNear[i], wid[i], wid[i] * 1.15, plen[i], 0, bendOf(i, N), UU[i]]);
      else V.push([i, par[i], 0, wid[i], wid[par[i]], plen[i], plen[par[i]], bendOf(i, par[i]), UU[i]]);
    }
    for (let e = 0; e < E.length; e += 2) {
      const i = E[e], j = E[e + 1];
      if (par[i] === -2 || par[j] === -2 || par[i] === j || par[j] === i) continue;
      if (ihash(i, j, seed ^ 0x1007) / 4294967296 >= loops) continue;
      const w = Math.max(wThin * 0.8, K.loopW * Math.min(wid[i], wid[j]));
      V.push([i, j, 0, w, w, plen[i], plen[j], bendOf(i, j), Math.max(UU[i], UU[j])]);
    }
    const P = { M, rest, X, Y, LO, UU, N, V, SW, ST, sz, reach, Lmax, wThin, hOut, n };
    planCache.key = key; planCache.P = P;
    return P;
  }

  // the lobes at a moment (Sway: turned and swollen about where they stand), with their middles
  function lobesAt(M, sw) {
    return M.L.map((l, i) => {
      let c = 1, s = 0, g = 1;
      if (sw) { const d = sw.turn * (Math.sin(sw.ph + l.ph) - Math.sin(l.ph)); c = Math.cos(d); s = Math.sin(d); g = 1 + sw.swell * (Math.sin(sw.ph + l.ph2) - Math.sin(l.ph2)); }
      const vx = l.vx * c - l.vy * s, vy = l.vx * s + l.vy * c;
      // (each side an arc touching both ends' circles: its middle off to the other side, (-sx, sy) from the neck's)
      const r1 = l.r1 * g, r2 = l.r2 * g, h = l.h * g, rs = K.bulge * (h + r1 + r2) * 0.5, q1 = rs - r1, q2 = rs - r2;
      const sy = (q1 * q1 - q2 * q2 + h * h) / (2 * h), sx = Math.sqrt(Math.max(1e-12, q1 * q1 - sy * sy));
      return { bx: l.bx, by: l.by, vx, vy, r1, r2, n0: l.n0 * g, h, rs, sx, sy, wide: Math.max(r2, rs - sx), c, s, g, iu: 1 / (l.end * g) };
    });
  }
  // the mass's edge distance at (x, y) (inside: below 0) and how far out in its lobe the place is (from where the lobe
  // stands on the trunk: 0 there, 1 as far as its tip), into o
  // a lobe's own edge distance at (x, y): its teardrop (the round ends, and the sides bowing out between them)
  function tearAt(l, x, y) {
    const ex = x - l.bx, ey = y - l.by, al = ex * l.vx + ey * l.vy - l.n0, ac = Math.abs(ey * l.vx - ex * l.vy);
    const wx = ac + l.sx, wy = al - l.sy; // (from its side's arc's middle)
    if (l.sx * wy + l.sy * wx < 0) return Math.sqrt(ac * ac + al * al) - l.r1; // (past where the side meets the neck)
    if (wx * (l.h - l.sy) - wy * l.sx < 0) return Math.sqrt(ac * ac + (al - l.h) * (al - l.h)) - l.r2; // (past where it meets the tip)
    return Math.sqrt(wx * wx + wy * wy) - l.rs;
  }
  function massAt(M, lobes, x, y, o) {
    const SP = M.SP, NS = M.NS;
    let d = 1e9, d1 = 1e9, u1 = 0, d2 = 1e9, u2 = 0;
    for (let i = 0; i < lobes.length; i++) {
      const l = lobes[i], dl = tearAt(l, x, y);
      const u = clamp01(Math.sqrt((x - l.bx) * (x - l.bx) + (y - l.by) * (y - l.by)) * l.iu);
      if (dl < d1) { d2 = d1; u2 = u1; d1 = dl; u1 = u; } else if (dl < d2) { d2 = dl; u2 = u; }
      d = smin(d, dl, M.k);
    }
    // the body round the trunk (only near enough the trunk's box to count)
    const bx = x < M.bx0 ? M.bx0 - x : x > M.bx1 ? x - M.bx1 : 0, by = y < M.by0 ? M.by0 - y : y > M.by1 ? y - M.by1 : 0;
    if (Math.sqrt(bx * bx + by * by) - M.body < d + M.k) {
      let q2 = 1e9;
      for (let k = 0; k < NS; k++) {
        const ax = SP[2 * k], ay = SP[2 * k + 1], ex = SP[2 * k + 2] - ax, ey = SP[2 * k + 3] - ay, l2 = ex * ex + ey * ey;
        let h = ((x - ax) * ex + (y - ay) * ey) / l2; h = h < 0 ? 0 : h > 1 ? 1 : h;
        const qx = x - ax - ex * h, qy = y - ay - ey * h, q = qx * qx + qy * qy;
        if (q < q2) q2 = q;
      }
      const db = Math.sqrt(q2) - M.body;
      if (db < d1) { d2 = d1; u2 = u1; d1 = db; u1 = 0; } else if (db < d2) { d2 = db; u2 = 0; }
      d = smin(d, db, M.k);
    }
    if (M.wob > 0) d += M.wob * M.noise.noise4(x * M.wobF, y * M.wobF, 0.5, 0.5);
    const t = clamp01((d2 - d1) / 0.05);
    o[0] = d; o[1] = clamp01((u1 * (0.5 + 0.5 * t) + u2 * (0.5 - 0.5 * t)) * reachMod(M, x, y));
    return o;
  }
  // (how far out a place counts as, wandering a little round each lobe, so the veins' reach has an uneven edge)
  function reachMod(M, x, y) {
    return 1 + M.reachWob * M.noise.noise4(x * M.reachF + 17.3, y * M.reachF - 4.1, 1.7, 0.3);
  }

  /* ---- drawing it -------------------------------------------------------------------- */
  let pvImg = null, bufD = null, bufG = null, bufB = null;
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, preview = false, refL = 0, map, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const Sf = Math.min(W, H), iS = 1 / Sf, ox = W / 2, oy = H / 2, pxW = ms * iS; // (a canvas pixel, in the frame's short side)
    const cols = fit(colors, Math.max(3, colors.length)), RGB = cols.map((c) => PL.color.hexToRgb(c));
    const GROUND = transparent ? 0 : pack(RGB[0][0], RGB[0][1], RGB[0][2]), nV = RGB.length - 2;
    const P = plan(seed | 0, p), M = P.M, reach = P.reach;

    // the motion (each loop starts from the still frame)
    const tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0;
    const k = amount > 0 ? Math.max(1, Math.round(clamp(num(p, 'speed', 2), 1, 6) * amount)) : 0;
    const mode = p.motion === 'sway' ? 'sway' : p.motion === 'grow' ? 'grow' : 'pulse', amt = clamp(num(p, 'amount', 100), 0, 200) / 100;
    const ph = (k * tt) % 1, live = k > 0 && amt > 0;
    const lobes = live && mode === 'sway' ? lobesAt(M, { ph: TAU * ph, turn: K.sway.turn * amt, swell: K.sway.swell * amt }) : P.rest;
    const pulseOn = live && mode === 'pulse', pH = K.pulse.half * P.sz, pC = -pH + (P.Lmax + 2 * pH) * ph, pA = K.pulse.amp * amt;
    // (Pulse: a vein that far along from the trunk, that thick, as thick as the swell passing makes it)
    const swell = (len, w) => { if (!pulseOn) return w; const z = (len - pC) / pH; return z > -1 && z < 1 ? w + pA * (1 - z * z) * (1 - z * z) * (K.pulse.thin * P.wThin + K.pulse.thick * w) : w; };
    const front = live && mode === 'grow' ? P.Lmax * (1 - Math.min(0.95, K.grow * amt) * (1 - Math.cos(TAU * ph)) * 0.5) + 1e-9 : Infinity;
    const reachNow = front < Infinity ? reach * Math.max(0.05, front / P.Lmax) : reach;

    // the canvas: where a place in the frame (in its short side, from its middle) falls
    const toCx = (x) => (ox + x * Sf - mx) / ms - 0.5, toCy = (y) => (oy + y * Sf - my) / ms - 0.5;
    const scale = Sf / ms; // (canvas px per short side)

    // 1. the mass, every few pixels (smooth enough to read in between)
    const G = 4, gw = Math.ceil(cw / G) + 2, gh = Math.ceil(ch / G) + 2, GD = new Float32Array(gw * gh), GU = new Float32Array(gw * gh), mo = [0, 0];
    for (let j = 0; j < gh; j++) {
      const y = (my + (j * G + 0.5) * ms - oy) * iS;
      for (let i = 0; i < gw; i++) { massAt(M, lobes, (mx + (i * G + 0.5) * ms - ox) * iS, y, mo); GD[j * gw + i] = mo[0]; GU[j * gw + i] = mo[1]; }
    }

    // 2. the veins: how far each pixel is from the nearest (in canvas px; inside: below 0)
    const NP = cw * ch;
    if (!bufD || bufD.length < NP) { bufD = new Float32Array(NP); bufG = new Int32Array(NP); bufB = new Uint8Array(NP); }
    const D = bufD, GR = bufG, BD = bufB;
    D.fill(1e6, 0, NP); GR.fill(-1, 0, NP);
    const fr = Math.max(1.5, K.speckW * P.sz * scale); // (how far past the veins the specks reach)
    const ptX = (i) => { if (lobes === P.rest || P.LO[i] < 0) return P.X[i]; const l = lobes[P.LO[i]], r = P.rest[P.LO[i]], ex = P.X[i] - r.bx, ey = P.Y[i] - r.by; return l.bx + (ex * l.c - ey * l.s) * l.g; };
    const ptY = (i) => { if (lobes === P.rest || P.LO[i] < 0) return P.Y[i]; const l = lobes[P.LO[i]], r = P.rest[P.LO[i]], ex = P.X[i] - r.bx, ey = P.Y[i] - r.by; return l.by + (ex * l.s + ey * l.c) * l.g; };
    const seg = (ax, ay, bx, by, ra, rb, kk, grp, band) => {
      const rm = Math.max(ra, rb), R = rm + kk + Math.min(fr, 1 + 1.6 * rm) + 0.75;
      let x0 = Math.floor(Math.min(ax, bx) - R), x1 = Math.ceil(Math.max(ax, bx) + R), y0 = Math.floor(Math.min(ay, by) - R), y1 = Math.ceil(Math.max(ay, by) + R);
      if (x1 < 0 || y1 < 0 || x0 >= cw || y0 >= ch) return;
      if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 >= cw) x1 = cw - 1; if (y1 >= ch) y1 = ch - 1;
      const ex = bx - ax, ey = by - ay, l2 = ex * ex + ey * ey, il2 = l2 > 1e-12 ? 1 / l2 : 0, dr = rb - ra, lim = R;
      const steep = Math.abs(ey) > 1e-6, iey = steep ? 1 / ey : 0;
      for (let y = y0; y <= y1; y++) {
        const qy = y - ay, row = y * cw;
        let xa = x0, xb = x1;
        if (steep) { // (the centre line between R above and below the row, then R to either side)
          let t0 = (qy - R) * iey, t1 = (qy + R) * iey; if (t0 > t1) { const tm = t0; t0 = t1; t1 = tm; }
          t0 = t0 < 0 ? 0 : t0 > 1 ? 1 : t0; t1 = t1 < 0 ? 0 : t1 > 1 ? 1 : t1;
          const u0 = ax + ex * t0, u1 = ax + ex * t1;
          xa = Math.max(x0, Math.floor(Math.min(u0, u1) - R)); xb = Math.min(x1, Math.ceil(Math.max(u0, u1) + R));
        }
        for (let x = xa; x <= xb; x++) {
          const qx = x - ax;
          let h = (qx * ex + qy * ey) * il2; h = h < 0 ? 0 : h > 1 ? 1 : h;
          const vx = qx - ex * h, vy = qy - ey * h, q = vx * vx + vy * vy;
          if (q > lim * lim) continue;
          const d = Math.sqrt(q) - (ra + dr * h), o = row + x, a = D[o];
          if (d >= a + kk) continue;
          const nd = GR[o] === grp ? (d < a ? d : a) : smin(a, d, kk);
          if (nd < a) { D[o] = nd; if (d < a) { GR[o] = grp; BD[o] = band; } }
        }
      }
    };
    // a vein from point to point, bowed, its thickness running from one end's to the other's
    const vein = (ax, ay, bx, by, wa, wb, bend, grp, band, web) => {
      const lx = bx - ax, ly = by - ay, len = Math.hypot(lx, ly), kk = web * Math.min(wa, wb);
      const pieces = len > 3.5 * Math.max(wa, wb) && len > 10 ? 3 : 1;
      let px0 = ax, py0 = ay, w0 = wa;
      for (let q = 1; q <= pieces; q++) {
        const f = q / pieces, o = bend * len * Math.sin(Math.PI * f);
        const px1 = ax + lx * f - (ly / (len || 1)) * o, py1 = ay + ly * f + (lx / (len || 1)) * o, w1 = wa + (wb - wa) * f;
        seg(px0, py0, px1, py1, w0 * 0.5, w1 * 0.5, kk, grp, band);
        px0 = px1; py0 = py1; w0 = w1;
      }
    };
    // the trunk
    const SP = M.SP, NS = M.NS, swT = (w) => swell(0, w);
    for (let q = 0; q < NS; q++) seg(toCx(SP[2 * q]), toCy(SP[2 * q + 1]), toCx(SP[2 * q + 2]), toCy(SP[2 * q + 3]), swT(P.SW[q]) * 0.5 * scale, swT(P.SW[q + 1]) * 0.5 * scale, 0, 0, 0);
    const ST = P.ST, kS = K.fillet * (ST.length ? ST[2] : 0) * scale;
    for (let q = 0; q + 5 < ST.length; q += 3) seg(toCx(ST[q]), toCy(ST[q + 1]), toCx(ST[q + 3]), toCy(ST[q + 4]), swT(ST[q + 2]) * 0.5 * scale, swT(ST[q + 5]) * 0.5 * scale, kS, -2, 0);
    // the veins (Grow: cut off where the front has got to)
    let drawn = 0;
    for (let v = 0; v < P.V.length; v++) {
      const e = P.V[v], i = e[0], j = e[1];
      let ax = ptX(i), ay = ptY(i), bx, by;
      if (j < 0) { const s = (e[2] + 1) / 2 * NS, q = Math.min(NS - 1, Math.floor(s)), f = s - q; bx = SP[2 * q] + (SP[2 * q + 2] - SP[2 * q]) * f; by = SP[2 * q + 1] + (SP[2 * q + 3] - SP[2 * q + 1]) * f; }
      else { bx = ptX(j); by = ptY(j); }
      const web = j < 0 ? K.web : K.fillet; // (where a vein meets the trunk, a wide web)
      let wa = swell(e[5], e[3]), wb = swell(e[6], e[4]);
      const la = e[5], lb = e[6];
      if (front < Infinity) {
        // (the near end grows out toward the far one)
        const lo = Math.min(la, lb), hi = Math.max(la, lb);
        if (lo >= front) continue;
        if (hi > front) {
          const f = (front - lo) / Math.max(1e-9, hi - lo);
          if (la < lb) { bx = ax + (bx - ax) * f; by = ay + (by - ay) * f; wb = wa * 0.7; }
          else { ax = bx + (ax - bx) * f; ay = by + (ay - by) * f; wa = wb * 0.7; }
        }
      }
      const band = nV > 1 ? Math.min(nV - 1, Math.floor((e[8] / Math.max(0.05, reach)) * nV)) : 0;
      vein(toCx(ax), toCy(ay), toCx(bx), toCy(by), wa * scale, wb * scale, e[7], v + 1, band, web);
      drawn++;
    }

    // 3. every pixel: the ground, the mass printed in dots over it, the veins, the dust
    const grain = clamp01(num(p, 'grain', 60) / 100), screen = clamp01(num(p, 'screen', 50) / 100), glow = clamp01(num(p, 'glow', 60) / 100), dust = clamp01(num(p, 'dust', 75) / 100);
    const Lf = Math.max(W, H), dotN = clamp(num(p, 'dot', 1), 1, 8), dotAt = (len) => Math.max(1, Math.round((dotN * len) / 2048));
    // the dots: the export's, as many fewer on a smaller frame; where a pixel holds several of them it shows their mix
    // (each choice below softened that much), so the frame looks like the export seen from further off
    const dTrue = preview && refL > Lf ? (dotAt(refL) * Lf) / refL : dotAt(Lf), dp = Math.max(1, dTrue), idp = 1 / dp;
    // (a dot in pr's chance; a pixel holding several: their share in that chance, give or take what so few dots vary)
    const avg = dTrue < 1, AMP = new Float32Array(257);
    for (let q = 0; q <= 256; q++) AMP[q] = 3.464 * dTrue * Math.sqrt((q / 256) * (1 - q / 256));
    const pick = avg ? (pr, r) => { if (pr <= 0) return 0; if (pr >= 1) return 1; const c = pr + (r - 0.5) * AMP[(pr * 256) | 0]; return c < 0 ? 0 : c > 1 ? 1 : c; } : (pr, r) => (pr > r ? 1 : 0);
    const spx = Math.max(2.5, (K.screenPx * Lf) / 2048), kq = (TAU * Math.SQRT1_2) / spx;
    const COS = new Float32Array(cw + ch + 2); // (cos along the diagonals: COS[i] at px + py = i, and at px - py = i - ch)
    for (let i = 0; i < COS.length; i++) COS[i] = Math.cos(i * kq);
    const FW = Math.max(2 * pxW, K.fringe * (0.15 + grain) * P.sz), RIM = K.rim * P.sz, IN0 = K.inner[0], IN1 = K.inner[1], top = K.outer[0] + (K.outer[1] - K.outer[0]) * glow, rimT = K.rimTop[0] + (K.rimTop[1] - K.rimTop[0]) * glow;
    const sp = K.speck * (0.3 + 0.7 * grain), dPitch = K.dustPitch * P.hOut / K.cellOut, dR = K.dustR * P.sz, dPit = 1 / dPitch;
    const imgW = cw, soft = 1 / Math.max(1, K.soft * scale), gox = ihash(seed, 1, 7) & 255, goy = ihash(seed, 2, 7) & 255, dox = ihash(seed, 3, 7) & 255, doy = ihash(seed, 4, 7) & 255;
    const img = preview ? (pvImg && pvImg.width === cw && pvImg.height === ch ? pvImg : (pvImg = ctx.createImageData(cw, ch))) : ctx.createImageData(cw, ch);
    const OUT = new Uint32Array(img.data.buffer, img.data.byteOffset, cw * ch);
    const [g0, g1, g2] = RGB[0], [m0, m1, m2] = RGB[1], dC = RGB[RGB.length - 1], VR = RGB.slice(2), gA = transparent ? 0 : 255;
    // what goes with how far out in its lobe a place is, in tables (0 to 1 in 512 steps)
    const NU = 512, T_NEAR = new Float32Array(NU + 1), T_TIP = new Float32Array(NU + 1), T_FINE = new Float32Array(NU + 1), T_DUST = new Float32Array(NU + 1), T_KEEP = new Float32Array(NU + 1), T_SPK = new Float32Array(NU + 1);
    for (let q = 0; q <= NU; q++) {
      const u = q / NU;
      T_NEAR[q] = sstep(0.04, 0.3, u); T_TIP[q] = sstep(reachNow * 0.8, Math.min(1, reachNow + 0.32), u);
      T_FINE[q] = dust * K.fineDust * sstep(reachNow * 0.8, reachNow, u) * (1 - sstep(reachNow, reachNow + 0.1, u));
      T_DUST[q] = dust * K.dustP * (1 - sstep(reachNow * 0.9, Math.min(1.05, reachNow + 0.14), u));
      T_KEEP[q] = u < reachNow * 0.86 ? 1 : 1 - sstep(reachNow * 0.86, reachNow * 1.04, u);
      T_SPK[q] = sp * (1 - sstep(reachNow * 0.85, reachNow * 1.05, u));
    }
    const RD = new Float32Array(gw), RU = new Float32Array(gw); // (the mass's grid read down to this row)
    for (let py = 0; py < ch; py++) {
      const gy = (py + 0.5) / G - 0.125 / G, j0 = Math.min(gh - 2, Math.floor(gy)), fy = gy - j0, wy = (my + (py + 0.5) * ms - oy) * iS, row = py * imgW;
      const iy = Math.floor(py * idp), r0 = j0 * gw;
      for (let i = 0; i < gw; i++) { RD[i] = GD[r0 + i] + (GD[r0 + gw + i] - GD[r0 + i]) * fy; RU[i] = GU[r0 + i] + (GU[r0 + gw + i] - GU[r0 + i]) * fy; }
      for (let px = 0; px < cw; px++) {
        const gx = (px + 0.5) / G - 0.125 / G, i0 = Math.min(gw - 2, Math.floor(gx)), fx = gx - i0;
        const sd = RD[i0] + (RD[i0 + 1] - RD[i0]) * fx;
        const o = row + px, dv = D[o];
        if (sd > FW && dv > fr) { OUT[o] = GROUND; continue; } // (well outside the mass: the ground)
        const u = RU[i0] + (RU[i0 + 1] - RU[i0]) * fx, qu = (u * NU + 0.5) | 0;
        const ix = Math.floor(px * idp), hv = RT[(((iy + goy) & 255) << 8) | ((ix + gox) & 255)], r2 = ((hv >>> 16) & 0xff) / 256, r3 = (hv >>> 24) / 256;
        // (the mass's dots: scattered evenly, so a tone reads smooth from a little way off)
        const ig = 0.06711056 * (ix + gox) + 0.00583715 * (iy + goy), r1 = 0.6 * ((52.9829189 * (ig - Math.floor(ig))) % 1) + 0.4 * (hv & 0xffff) / 65536;
        let R = g0, Gc = g1, B = g2, A = gA, k;
        // the mass: denser at its rims and toward its tips, its edge fading out into the grain
        const e = clamp01(0.5 - sd / FW);
        if (e > 0) {
          const near = T_NEAR[qu], base = IN0 + (IN1 - IN0) * near, rim = sd > -RIM ? 1 - smooth(-sd / RIM) : 0, tip = T_TIP[qu];
          const dt = base + (top - base) * tip, dr = rimT * rim * (0.4 + 0.6 * tip), dens = e * (dt > dr ? dt : dr);
          const scr = 0.5 + 0.25 * (COS[px + py] + COS[px - py + ch]), sw = screen * (1 - 0.75 * near);
          // (a dot where its density beats its threshold, the grain's and the screen's mixed; a pixel of several: the share
          // of the grain's thresholds it beats, given the screen's)
          k = avg ? pick(sw < 1 ? clamp01((dens - sw * scr) / (1 - sw)) : dens > scr ? 1 : 0, r1) : dens > r1 + (scr - r1) * sw ? 1 : 0;
          if (k > 0) { R += (m0 - R) * k; Gc += (m1 - Gc) * k; B += (m2 - B) * k; A += (255 - A) * k; }
          // fine red grain past the veins, thinning out toward the tips
          if (sd < 0 && T_FINE[qu] > 0 && (k = pick(T_FINE[qu], r3)) > 0) { R += (dC[0] - R) * k; Gc += (dC[1] - Gc) * k; B += (dC[2] - B) * k; A += (255 - A) * k; }
          // dust: a dot at most in each cell of a grid laid over the frame
          if (sd < -0.5 * FW && T_DUST[qu] > 0) {
            const wx = (mx + (px + 0.5) * ms - ox) * iS, cx = Math.floor(wx * dPit), cy = Math.floor(wy * dPit), hd = RT[(((cy + dox) & 255) << 8) | ((cx + doy) & 255)] ^ 0x5bd1e995;
            if ((hd & 0xffff) / 65536 < T_DUST[qu]) {
              const qx = (cx + 0.22 + 0.56 * ((hd >>> 16) & 0xff) / 256) * dPitch - wx, qy = (cy + 0.22 + 0.56 * (hd >>> 24) / 256) * dPitch - wy;
              k = clamp01(0.5 - (Math.sqrt(qx * qx + qy * qy) - dR) / pxW);
              if (k > 0) { R += (dC[0] - R) * k; Gc += (dC[1] - Gc) * k; B += (dC[2] - B) * k; A += (255 - A) * k; }
            }
          }
        }
        // the veins: solid, breaking up into dots near the far end of their reach; specks just past them
        const V = VR[BD[o]];
        if (dv * soft < 0.5) {
          k = clamp01(0.5 - dv * soft) * (T_KEEP[qu] >= 1 ? 1 : pick(T_KEEP[qu], r2));
          if (k > 0) { R += (V[0] - R) * k; Gc += (V[1] - Gc) * k; B += (V[2] - B) * k; A += (255 - A) * k; }
        } else if (dv < fr && (k = pick(T_SPK[qu] * (1 - dv / fr) * (1 - dv / fr), r2)) > 0) {
          R += (V[0] - R) * k; Gc += (V[1] - Gc) * k; B += (V[2] - B) * k; A += (255 - A) * k;
        }
        OUT[o] = pack(R + 0.5 | 0, Gc + 0.5 | 0, B + 0.5 | 0, A + 0.5 | 0);
      }
    }
    ctx.putImageData(img, 0, 0);
    return { status: `${P.n} lobes, ${drawn.toLocaleString('en-US')} veins` };
  }

  // New variation: one of the looks the style is made for, varied (the colors and the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand(), ri = (a, b) => Math.floor(a + (b - a + 1) * rand());
    const looks = [['mass', 58], ['cluster', 12], ['branches', 15], ['fine', 15]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    const P = { lobes: ri(5, 7), size: r(96, 114), spread: r(92, 112), merge: r(18, 42), wobble: r(10, 30), reach: r(48, 64), cells: r(85, 115), trunk: r(65, 90), loops: r(85, 100), dust: r(55, 85) };
    if (look === 'cluster') Object.assign(P, { lobes: ri(7, 9), size: r(86, 100), spread: r(95, 115), cells: r(80, 100), trunk: r(55, 75), reach: r(50, 62) });
    else if (look === 'branches') Object.assign(P, { loops: r(30, 60), trunk: r(75, 95), reach: r(52, 66), cells: r(95, 125) });
    else if (look === 'fine') Object.assign(P, { cells: r(60, 80), reach: r(58, 70), trunk: r(60, 75), loops: r(92, 100) });
    return P;
  }

  PL.tools.register({
    id: 'artery',
    name: 'Artery',
    kind: 'Organic',
    tagline: 'Veins branching through a soft mass',
    about: 'A soft mass of lobes round a trunk, printed in grain and a halftone screen, dense at its rims and thin in its middle, with veins branching out from the trunk into every lobe and on into a net of ever finer veins that breaks up into dust toward the tips. In the animation swells run out along the veins, the lobes swing and swell, or the veins draw back and grow out again, in a seamless loop.',
    raster: true,
    inks: {
      min: 3, max: 6, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the mass
      rotateFrom: 2, // Rotate turns the vein inks round
      hint: 'The ground, the mass, then the veins (more inks: the veins change ink in bands from the trunk outward, the dust taking the last).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How much and how often it moves (0: still)',
    defaults: {
      palette: 'Lagoon', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      output: { ratio: '2:3' },
      fx: {},
    },
    paint,
    randomize,
    _K: K,
    _plan: plan,
  });
})();
