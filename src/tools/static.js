/* ==========================================================================
   tools/static.js — Static: patterned blocks on a strict grid.

   1. Grid: square cells (Cells across the frame; the rows follow its shape),
      paired into blocks of 2 x 2. Every block takes one texture.
   2. Fields: two smooth noise fields over the blocks (Scale: how big their
      blobs are) with static in them (Fray: every block nudged at random, most
      round the blobs, so the edges fray into stray blocks). The first one's
      peaks are the solid blobs (Blobs: their share), ringed by a fringe in
      the blobs' ink; the second one splits the rest into patches of bare
      ground (Ground: its share) and the other inks' textures.
   3. Textures: the inks before the last take dots (one in every cell) and
      diagonal stripes in turn; the last ink takes stripes, dots and big dots
      (one in every block, growing toward the blobs) round the blobs, and the
      blobs themselves. Dots and Stripes set their size; Round rounds the dots,
      the holes and the blobs' outer corners.
   4. Blobs: solid, punched with holes in the middle of their blocks, the
      holes growing toward the blob's middle (Holes); small marks (corner
      ticks, dashes, specks) gather near its edge (Marks). Dust: specks on
      the ground, in the color of the holes.
   5. Colors: the ground, the holes, then the inks: dots and stripes in turn,
      the blobs last.
   6. Animation (Swell): slow waves sweep across the frame (Spacing: how
      far apart their crests are; Direction: which way they go), their
      fronts bending a little. Under a crest the blobs swell, the bands
      rising through their textures, the bare ground fills in and the dots,
      big dots and holes grow; behind it all settles back, and between the
      crests the pattern rests. A whole number of crests pass every point a
      loop (each takes about 1.5 loops to cross the frame), so the loop is
      seamless; Swell 0 holds still (the picture at rest).
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;

  // Ground, holes, then the inks: dots and stripes in turn, the blobs last.
  // The default look uses Lime (defaults.palette).
  const PALETTES = [
    { name: 'Signal', colors: ['#000000', '#191919', '#8364CA', '#E9EB5C', '#FF5D26'] },
    { name: 'Ember', colors: ['#0B0A0A', '#1E1B1A', '#4FB3AE', '#F3D9AE', '#E8432E'] },
    { name: 'Lime', colors: ['#0C0E0B', '#1D211B', '#6A76F2', '#F3F0E6', '#B8EC2E'] },
    { name: 'Coral', colors: ['#141110', '#26211F', '#6CB4EA', '#FFD45E', '#FF6A5B'] },
    { name: 'Ocean', colors: ['#050E17', '#112130', '#EE7CB4', '#A3EBDD', '#2F80F7'] },
    { name: 'Terminal', colors: ['#030704', '#0E1B11', '#2A8C47', '#C9FFD3', '#38F56A'] },
    { name: 'Riso', colors: ['#F3EFE6', '#E2DCCF', '#3D5BD9', '#FF6FA4', '#1D1D1F'] },
    { name: 'Paper', colors: ['#EEE9DF', '#DAD3C6', '#E4572E', '#2E86AB', '#151515'] },
    { name: 'Candy', colors: ['#FFF4EC', '#F2E1D5', '#8C7CF0', '#2FC2A3', '#FF4F8B'] },
    { name: 'Mono', colors: ['#000000', '#1C1C1C', '#7C7C7C', '#CFCFCF', '#F5F5F5'] },
  ];

  /* ---- textures and color roles ------------------------------------------------------ */
  // The textures from the ground up, for n inks: { kind, ink }. The inks before the last take dots and
  // stripes in turn; the last ink takes stripes, dots, big dots and the solid blobs.
  function ladder(n) {
    const m = Math.max(1, n - 2), last = 1 + m, out = [{ kind: 'ground', ink: 0 }];
    for (let j = 0; j < m - 1; j++) out.push({ kind: j % 2 ? 'stripes' : 'dots', ink: 2 + j });
    out.push({ kind: 'stripes', ink: last }, { kind: 'dots', ink: last }, { kind: 'big', ink: last }, { kind: 'solid', ink: last });
    return out;
  }
  function roles(n) {
    const m = Math.max(1, n - 2), out = ['Ground', 'Holes'];
    const nd = Math.ceil((m - 1) / 2), ns = Math.floor((m - 1) / 2);
    let di = 0, si = 0;
    for (let j = 0; j < m - 1; j++) out.push(j % 2 ? (ns > 1 ? 'Stripes ' + ++si : 'Stripes') : (nd > 1 ? 'Dots ' + ++di : 'Dots'));
    out.push('Blobs');
    return out.slice(0, n);
  }
  const spec = (n) => ({ ramp: 2, accents: Math.max(1, n - 2) });

  // "New colors": a near-black ground (now and then a pale one), holes a step from it, inks in hues spread
  // round the circle, the blobs' the strongest.
  function generate(n, rng) {
    const C = PL.color, light = rng.chance(0.2), h0 = rng.float(0, 360), hb = rng.float(0, 360), m = Math.max(1, n - 2);
    const ground = light ? C.lch(rng.float(0.93, 0.97), rng.float(0.005, 0.02), h0) : C.lch(rng.float(0.04, 0.1), rng.float(0, 0.012), h0);
    const out = [ground, C.mix(ground, light ? '#000000' : '#FFFFFF', light ? 0.08 : 0.07)];
    for (let j = 0; j < m - 1; j++) {
      const h = hb + ((j + 1) * 360) / m + rng.float(-18, 18);
      out.push(light ? C.lch(rng.float(0.5, 0.68), rng.float(0.12, 0.19), h) : C.lch(rng.float(0.62, 0.92), rng.float(0.09, 0.19), h));
    }
    out.push(light ? C.lch(rng.float(0.2, 0.55), rng.float(0.1, 0.22), hb) : C.lch(rng.float(0.62, 0.74), rng.float(0.18, 0.24), hb));
    return out.slice(0, n);
  }
  // + adds an ink for a new texture, just before the blobs': the hue that stands furthest from every color there.
  function add(colors) {
    const C = PL.color, c = colors.slice(), labs = c.map((x) => C.hexToOklab(x));
    const light = C.luminance(c[0]) > 0.35;
    let best = null, top = -1;
    for (let k = 0; k < 24; k++) {
      const hx = C.lch(light ? 0.56 : 0.76, 0.16, k * 15), q = C.hexToOklab(hx);
      const sc = Math.min(...labs.map((r) => Math.hypot(q[0] - r[0], q[1] - r[1], q[2] - r[2])));
      if (sc > top + 1e-9) { top = sc; best = hx; }
    }
    c.splice(Math.max(2, c.length - 1), 0, best || C.mix(c[c.length - 1], '#808080', 0.4));
    return c;
  }
  // Fewer inks: the textures just before the blobs' go first (the ground, the holes and the blobs stay).
  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(C.mix(c[0], C.luminance(c[0]) > 0.35 ? '#000000' : '#FFFFFF', 0.08));
    while (c.length > Math.max(3, n)) c.splice(c.length - 2, 1);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ----------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    S('Field', 'scale', 'Scale', 0, 100, 50, { unit: '%', rand: [25, 80], hint: 'How big the blobs and bands are' }),
    S('Field', 'blobs', 'Blobs', 0, 90, 40, { unit: '%', rand: [20, 55], hint: 'Share of the frame the solid blobs take' }),
    S('Field', 'ground', 'Ground', 0, 60, 12, { unit: '%', rand: [5, 25], hint: 'Share of the frame left as bare ground' }),
    S('Field', 'static', 'Fray', 0, 100, 18, { unit: '%', rand: [8, 45], hint: 'How ragged the bands are: blocks nudged at random, so the edges fray into stray blocks' }),
    S('Grid', 'cells', 'Cells', 24, 200, 88, { step: 2, rand: [64, 120], hint: 'Cells across the frame (two cells make a block)' }),
    S('Grid', 'dots', 'Dots', 0, 100, 55, { unit: '%', rand: [40, 75], hint: 'Size of the dots in their cells' }),
    S('Grid', 'stripes', 'Stripes', 0, 100, 40, { unit: '%', rand: [30, 55], hint: 'Width of the diagonal stripes' }),
    S('Grid', 'round', 'Round', 0, 100, 58, { unit: '%', rand: [30, 80], hint: 'How round the dots, the holes and the outer corners of the blobs are' }),
    S('Blobs', 'holes', 'Holes', 0, 100, 85, { unit: '%', rand: [55, 100], hint: 'How big the holes in the blobs grow toward their middles' }),
    S('Blobs', 'marks', 'Marks', 0, 100, 50, { unit: '%', rand: [20, 80], hint: 'Small ticks, dashes and specks near the edges of the blobs' }),
    S('Blobs', 'dust', 'Dust', 0, 100, 50, { unit: '%', rand: [0, 60], hint: 'Specks on the bare ground, in the color of the holes' }),
    // the wave (in the Animate panel, kept by New variation)
    S('Animate', 'spacing', 'Spacing', 20, 100, 60, { unit: '%', rand: false, hint: 'How far apart the waves are, crest to crest (share of the frame along their way)' }),
    S('Animate', 'angle', 'Direction', -180, 180, 30, { unit: '°', rand: false, hint: 'Which way the waves sweep (0°: left to right; 90°: top to bottom)' }),
  ];

  // Constants. Field lengths in frame widths; sizes in cells unless noted.
  const K = {
    scaleF: [7, 1.4],     // the first field's noise frequency at Scale 0 -> 100 (log scale)
    oct: 3, gain: 0.5,    // ... fractal octaves and their fall-off
    dither: 1.1,          // Fray 100 %: blocks nudged up to this much (x the field's spread over the frame) ...
    ditherLow: 0.35,      // ... this share of it low in the first field (and in the second), all of it round the blobs
    coolF: 1.35,          // the second field (the cool zone's patches): this much finer than the first
    weight: { dots: 1.45, stripes: 1.1, lastStripes: 1, lastDots: 0.9, big: 0.45 }, // the textures' shares, by kind (the ground's and the blobs' are set)
    swell: 0.8,           // animation: at Swell 1 a wave's crest lifts the first field this far (x its spread over the frame) ...
    swellCool: 0.6,       // ... and the second one this far (x its spread), so the bare ground fills in ...
    grow: 0.45,           // ... and the dots, big dots and holes grow this much there (x their size)
    crest: 3,             // ... how narrow the crests are (higher: narrower; the rest of the way the pattern is at rest)
    cross: 1.5,           // ... each one crosses the frame in about this many loops
    bend: 0.22,           // ... the fronts bend this far either way (x the spacing) ...
    bendF: 1.6,           // ... in curves this broad (noise frequency, per frame width)
    dot: [0.25, 0.85],    // Dots 0 -> 100: a dot's side
    stripeP: 2 / 3,       // stripes: one every this many cells along a row
    duty: [0.15, 0.75],   // Stripes 0 -> 100: a stripe's share of its period
    round: 0.5,           // Round 100 %: dots and holes this round (x their side; 0.5: circles)
    roundBlob: 0.55,      // ... the blobs' outer corners: this radius at Round 100 %
    hole: [0.18, 0.5],    // holes: side (x a block) where they start and at full size, at Holes 100 %
    holeQ: [0, 0.2],      // ... from the blob's edge to this far in (share of the field's rise inside it)
    holeMax: 0.72,        // ... and, swelling in the animation, at most this big
    big: [0.24, 0.78],    // big dots: side (x a block) from the bottom of their band to its top
    markZone: 0.45,       // marks gather where the blob's field is within this share of its edge
    markP: 0.6,           // Marks 100 %: at most this chance at every spot there
    markLen: 0.42,        // marks: arm length ...
    markW: 0.13,          // ... and thickness
    dust: 0.34,           // Dust 100 %: specks this big
  };

  const lerp = (a, b, t) => a + (b - a) * t;
  const loglerp = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (e0, e1, x) => { const u = clamp01((x - e0) / (e1 - e0)); return u * u * (3 - 2 * u); };

  // A fractal sum whose finer octaves move through time no faster than the broad one (so the motion reads
  // as the blobs changing shape, not as their edges boiling)
  function fbm(NF, x, y, z, w) {
    let sum = 0, amp = 1, norm = 0, f = 1;
    for (let o = 0; o < K.oct; o++) {
      sum += amp * NF.noise4(x * f + o * 17.13, y * f - o * 9.71, z + o * 31.7, w - o * 23.3);
      norm += amp; amp *= K.gain; f *= 2;
    }
    return sum / norm;
  }

  // per seed: where the field sits in noise space
  let SETUP = null;
  function setup(seed) {
    if (SETUP && SETUP.seed === seed) return SETUP;
    const rng = PL.rng.create(((seed | 0) * 2654435761 + 0x51a7) >>> 0);
    SETUP = { seed, x: rng.float(-400, 400), y: rng.float(-400, 400), z: rng.float(-400, 400), w: rng.float(-400, 400), x2: rng.float(-400, 400), y2: rng.float(-400, 400), z2: rng.float(-400, 400), w2: rng.float(-400, 400) };
    return SETUP;
  }

  /* ---- the grid: a texture for every block ---------------------------------------------- */
  // Blocks are 2 x 2 cells; block (a, b) covers cells 2a, 2a + 1 across and 2b, 2b + 1 down. Values are kept
  // for the frame's blocks (the shares are measured there) and the region drawn, with a block to spare round it.
  function grid(W, H, seed, p, n, t, anim, aspect, R) {
    const cols = Math.max(16, 2 * Math.round(Math.max(16, +p.cells || 88) / 2));
    const rows = Math.max(2, aspect > 0 ? Math.floor(cols / aspect + 0.5 + 1e-6) : Math.round((cols * H) / W));
    const cw = W / cols, ch = H / rows;
    const c0 = R ? Math.floor(R.x0 / cw) : 0, c1 = R ? Math.ceil(R.x1 / cw) : cols;
    const r0 = R ? Math.floor(R.y0 / ch) : 0, r1 = R ? Math.ceil(R.y1 / ch) : rows;
    const fl2 = (v) => Math.floor(v / 2);
    const BA = Math.ceil(cols / 2), BB = Math.ceil(rows / 2);
    const A0 = Math.min(0, fl2(c0) - 1), A1 = Math.max(BA - 1, fl2(c1 - 1) + 1);
    const B0 = Math.min(0, fl2(r0) - 1), B1 = Math.max(BB - 1, fl2(r1 - 1) + 1);
    const na = A1 - A0 + 1, nb = B1 - B0 + 1, N = na * nb;

    const am = Math.max(0, (anim && anim.amount) || 0), tt = ((t % 1) + 1) % 1;
    const F = loglerp(K.scaleF[0], K.scaleF[1], clamp01(p.scale / 100));
    const NF = PL.noise.get((seed ^ 0x2c1b3c6d) >>> 0), O = setup(seed);
    const vs = new Float64Array(N), vd = new Float64Array(N), ws = new Float64Array(N), lev = new Int8Array(N);
    // two fields: the first sets the blobs and the fringe of the blobs' ink round them, the second splits the
    // rest (the cool zone) into the ground and the other inks' textures, in patches of their own
    for (let b = B0; b <= B1; b++) {
      const Y = ((2 * b + 1) * ch) / W;
      for (let a = A0; a <= A1; a++) {
        const X = (2 * a + 1) / cols, k = (b - B0) * na + (a - A0);
        vs[k] = fbm(NF, X * F + O.x, Y * F + O.y, O.z, O.w);
        ws[k] = fbm(NF, X * F * K.coolF + O.x2, Y * F * K.coolF + O.y2, O.z2, O.w2);
      }
    }
    // the fields over the frame's blocks: their spread (the static's scale) and the first one's top
    let sum = 0, sum2 = 0, cnt = 0, top = -Infinity, wsum2 = 0, wsum1 = 0;
    for (let b = 0; b < BB; b++) for (let a = 0; a < BA; a++) {
      const k = (b - B0) * na + (a - A0), v = vs[k];
      sum += v; sum2 += v * v; cnt++;
      wsum1 += ws[k]; wsum2 += ws[k] * ws[k];
      if (v > top) top = v;
    }
    const mean = sum / cnt, sd = Math.sqrt(Math.max(1e-9, sum2 / cnt - mean * mean)), sdw = Math.sqrt(Math.max(1e-9, wsum2 / cnt - (wsum1 / cnt) ** 2));
    // Fray: every block nudged (most round the blobs)
    const amp = clamp01(p.static / 100) * K.dither;
    const wd = new Float64Array(N);
    for (let b = B0; b <= B1; b++) for (let a = A0; a <= A1; a++) {
      const k = (b - B0) * na + (a - A0);
      const d = 2 * hash(seed, a, b, 0x5a17) - 1, e = 2 * hash(seed, a, b, 0x5a27) - 1;
      vd[k] = vs[k] + amp * sd * lerp(K.ditherLow, 1, smooth(mean - sd, mean + sd, vs[k])) * d;
      wd[k] = ws[k] + amp * sdw * K.ditherLow * e;
    }
    // shares: the ground's and the blobs' are set; the rest go to the textures by kind
    const lad = ladder(n), L = lad.length, last = lad[L - 1].ink;
    let g = clamp01(p.ground / 100), sb = clamp01(p.blobs / 100);
    if (g + sb > 1) { const k = 1 / (g + sb); g *= k; sb *= k; }
    const wt = lad.map((x, j) => (j === 0 || j === L - 1 ? 0 : x.kind === 'big' ? K.weight.big : x.ink === last ? (x.kind === 'dots' ? K.weight.lastDots : K.weight.lastStripes) : K.weight[x.kind]));
    const wsum = wt.reduce((s, x) => s + x, 0), share = wt.map((x) => ((1 - g - sb) * x) / wsum);
    share[0] = g; share[L - 1] = sb;
    const nCool = L - 4; // the ground and the other inks' textures (levels 0 .. nCool - 1)
    const coolShare = share.slice(0, nCool).reduce((s, x) => s + x, 0);
    // the first field: the cool zone below T[0], then the fringe's bands (levels nCool .. L - 2), the blobs from T[3]
    const sorted = (arr) => { const v = new Float64Array(cnt); let m = 0; for (let b = 0; b < BB; b++) for (let a = 0; a < BA; a++) v[m++] = arr[(b - B0) * na + (a - A0)]; return v.sort(); };
    const quant = (v, c) => (c <= 1e-9 ? -Infinity : c >= 1 - 1e-9 ? Infinity : v[Math.min(v.length - 1, Math.floor(c * v.length))]);
    const sv = sorted(vd), T = [];
    let acc = coolShare;
    for (let j = nCool; j < L; j++) { T.push(quant(sv, acc)); acc += share[j]; }
    // T[0]: the cool zone's top; T[1 ..]: the fringe's bands; the last: the blobs
    // the second field, measured over the cool zone's blocks only: the ground and the cool textures
    const coolVals = [];
    for (let b = 0; b < BB; b++) for (let a = 0; a < BA; a++) { const k = (b - B0) * na + (a - A0); if (vd[k] < T[0]) coolVals.push(wd[k]); }
    coolVals.sort((x, y) => x - y);
    const U = [];
    acc = 0;
    for (let j = 0; j < nCool - 1; j++) { acc += share[j]; U.push(quant(coolVals, coolShare > 0 ? acc / coolShare : 1)); }
    // the waves (the levels above stay those of the still picture): narrow crests sweeping across, lifting both
    // fields as they pass, the pattern at rest between them. A whole number of them pass a point every loop, so
    // the loop is seamless, as many as take each one across the frame in about K.cross loops; their fronts bend
    let wave = null;
    if (am > 0) {
      const ang = ((+p.angle || 0) * Math.PI) / 180, ca = Math.cos(ang), sa = Math.sin(ang);
      const Lf = Math.abs(ca) + Math.abs(sa) * (H / W); // the frame along the waves' way (frame widths)
      const sp = Math.min(100, Math.max(20, +p.spacing || 60)) / 100, len = sp * Lf;
      const nw = Math.max(1, Math.round(1 / (K.cross * sp))), ph = nw * tt, bend = new Float64Array(N);
      const lv = am * K.swell * sd, lw = am * K.swellCool * sdw, e2 = Math.exp(-2 * K.crest);
      // a crest's profile: 1 on its top, 0 halfway between two
      const prof = (u) => (Math.exp(K.crest * (Math.cos(TAU * (u / len - ph)) - 1)) - e2) / (1 - e2);
      for (let b = B0; b <= B1; b++) {
        const Y = ((2 * b + 1) * ch) / W;
        for (let a = A0; a <= A1; a++) {
          const X = (2 * a + 1) / cols, k = (b - B0) * na + (a - A0);
          bend[k] = K.bend * len * NF.noise4(X * K.bendF + O.x + 71.3, Y * K.bendF + O.y - 53.9, O.z + 19.7, O.w - 37.1);
          const m = prof(X * ca + Y * sa + bend[k]);
          vs[k] += lv * m; vd[k] += lv * m; wd[k] += lw * m;
        }
      }
      // the waves at a point (in frame widths) of block k: 1 on a crest, 0 at rest
      wave = (X, Y, k) => prof(X * ca + Y * sa + bend[k]);
    }
    for (let k = 0; k < N; k++) {
      const v = vd[k];
      if (v < T[0]) {
        let j = 0;
        while (j < nCool - 1 && wd[k] >= U[j]) j++;
        lev[k] = j;
      } else {
        let j = 0;
        while (j < T.length - 1 && v >= T[j + 1]) j++;
        lev[k] = nCool + j;
      }
    }
    const tS = T[T.length - 1], tB = T[T.length - 2];
    return { cols, rows, cw, ch, c0, c1, r0, r1, A0, A1, B0, B1, na, nb, vs, vd, lev, lad, T, tS, tB, top, tt, am, sd, wave };
  }

  /* ---- drawing ------------------------------------------------------------------------- */
  // A rect cut down to the band between the lines x - y = u1 and x - y = u2 (clockwise, like the rect).
  function clipBand(xa, ya, xb, yb, u1, u2) {
    let P = [xa, ya, xb, ya, xb, yb, xa, yb];
    for (const [s, u] of [[1, u1], [-1, u2]]) {
      const out = [], n = P.length;
      for (let i = 0; i < n; i += 2) {
        const x0 = P[i], y0 = P[i + 1], x1 = P[(i + 2) % n], y1 = P[(i + 3) % n];
        const f0 = s * (x0 - y0 - u), f1 = s * (x1 - y1 - u);
        if (f0 >= 0) out.push(x0, y0);
        if ((f0 >= 0) !== (f1 >= 0)) { const k = f0 / (f0 - f1); out.push(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k); }
      }
      P = out;
      if (P.length < 6) return P;
    }
    return P;
  }

  function build({ W, H, aspect, seed, p, colors, t = 0, anim, region }) {
    const n = Math.max(3, colors.length);
    const G = grid(W, H, seed, p, n, t, anim, aspect, region);
    const { cols, rows, cw, ch, c0, c1, r0, r1, A0, B0, na, lev, vs, vd, lad, tS, tB, top } = G;
    const scene = new PL.Scene(W, H, colors[0], 0);
    const names = roles(n);
    const inkL = [];
    for (let ci = 2; ci < n; ci++) inkL[ci] = scene.layer('ink-' + ci, colors[ci], names[ci], ci);
    const holeL = scene.layer('holes', colors[1], names[1], 1);
    // cells snap to the output's whole pixels: zs of them to a frame pixel (zoomed in by General's Size, more)
    const zs = region && region.z > 1 ? region.z : 1;
    const X = (c) => Math.round(c * cw * zs) / zs, Y = (r) => Math.round(r * ch * zs) / zs;
    const cell = Math.min(cw, ch), blk = 2 * cell;
    const rnd = clamp01(p.round / 100);
    const R = PL.Scene.rrect, rect = PL.Scene.rect, poly = PL.Scene.poly;
    const fl2 = (v) => Math.floor(v / 2);
    const bIdx = (a, b) => (b - B0) * na + (a - A0);
    const levAt = (c, r) => lev[bIdx(fl2(c), fl2(r))];
    const kindAt = (c, r) => lad[levAt(c, r)].kind;
    // how far into its blob a solid block is (0 at the edge, 1 at the frame's top)
    const depth = (k) => (vs[k] - tS) / Math.max(1e-6, top - tS);
    // in the animation: how much the dots, big dots and holes grow at a point (in cells), with the waves
    const wv = G.wave, gAmp = K.grow * G.am;
    const grow = (cx, cy) => (wv ? 1 + gAmp * wv(cx / cols, (cy * ch) / W, bIdx(fl2(cx), fl2(cy))) : 1);

    // the cells, row by row: dots, and runs of stripes and of solid
    const dotS = lerp(K.dot[0], K.dot[1], clamp01(p.dots / 100)) * cell, dotR = dotS * K.round * rnd;
    const Pu = K.stripeP * cw, duty = lerp(K.duty[0], K.duty[1], clamp01(p.stripes / 100));
    const rb = K.roundBlob * rnd * cell;
    const stripes = (L, xa, xb, ya, yb) => {
      const uMin = xa - yb, uMax = xb - ya;
      for (let k = Math.floor(uMin / Pu) - 1, k1 = Math.ceil(uMax / Pu); k <= k1; k++) {
        const u1 = Math.max(uMin, k * Pu), u2 = Math.min(uMax, (k + duty) * Pu);
        if (u2 - u1 < 1e-6) continue;
        const pts = clipBand(xa, ya, xb, yb, u1, u2);
        if (pts.length >= 6) poly(L, pts);
      }
    };
    const solidAt = (c, r) => kindAt(c, r) === 'solid';
    for (let r = r0; r < r1; r++) {
      const ya = Y(r), yb = Y(r + 1);
      let c = c0;
      while (c < c1) {
        const j = levAt(c, r), T = lad[j];
        let e = c + 1;
        if (T.kind === 'stripes' || T.kind === 'solid') while (e < c1 && levAt(e, r) === j) e++;
        if (T.kind === 'dots') {
          const cx = (X(c) + X(c + 1)) / 2, cy = (ya + yb) / 2;
          if (wv) {
            const s = Math.min(0.95 * cell, dotS * grow(c + 0.5, r + 0.5));
            R(inkL[T.ink], cx - s / 2, cy - s / 2, s, s, s * K.round * rnd);
          } else R(inkL[T.ink], cx - dotS / 2, cy - dotS / 2, dotS, dotS, dotR);
        } else if (T.kind === 'stripes') stripes(inkL[T.ink], X(c), X(e), ya, yb);
        else if (T.kind === 'solid') {
          // outer corners round: where neither the cell beside nor the one above / below is solid
          const l = !solidAt(c - 1, r), rr = !solidAt(e, r), up0 = !solidAt(c, r - 1), dn0 = !solidAt(c, r + 1), up1 = !solidAt(e - 1, r - 1), dn1 = !solidAt(e - 1, r + 1);
          R(inkL[T.ink], X(c), ya, X(e) - X(c), yb - ya, l && up0 ? rb : 0, rr && up1 ? rb : 0, rr && dn1 ? rb : 0, l && dn0 ? rb : 0);
        }
        c = e;
      }
    }

    // the blocks: big dots, holes and marks in the blobs, dust on the ground
    const holes = clamp01(p.holes / 100), marks = clamp01(p.marks / 100), dust = clamp01(p.dust / 100);
    const la = K.markLen * cell, lw = Math.max(0.6, K.markW * cell);
    const a0 = fl2(c0), a1 = fl2(c1 - 1), b0 = fl2(r0), b1 = fl2(r1 - 1);
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const k = bIdx(a, b), T = lad[lev[k]], cx = X(2 * a + 1), cy = Y(2 * b + 1);
      if (T.kind === 'big') {
        const s = Math.min(0.95 * blk, lerp(K.big[0], K.big[1], clamp01((vd[k] - tB) / Math.max(1e-6, tS - tB))) * blk * grow(2 * a + 1, 2 * b + 1));
        R(inkL[T.ink], cx - s / 2, cy - s / 2, s, s, s * K.round * rnd);
      } else if (T.kind === 'solid' && holes > 0) {
        const q = smooth(K.holeQ[0], K.holeQ[1], depth(k));
        if (q > 0) {
          const s = Math.min(K.holeMax * blk, lerp(K.hole[0], K.hole[1], q) * holes * blk * grow(2 * a + 1, 2 * b + 1));
          if (s > 0.6) R(holeL, cx - s / 2, cy - s / 2, s, s, s * K.round * rnd);
        }
      } else if (T.kind === 'ground' && dust > 0) {
        const s = K.dust * dust * cell;
        if (s > 0.3) R(holeL, cx - s / 2, cy - s / 2, s, s, s * K.round * rnd);
      }
    }
    // marks near the blobs' edges: at block corners (corner ticks, specks) and on block edges (dashes)
    if (marks > 0) {
      const solidB = (a, b) => lad[lev[bIdx(a, b)]].kind === 'solid';
      const edge = (q) => 1 - clamp01(q / K.markZone);
      const chance = (a, b, salt, e) => hash(seed, a, b, salt) < marks * K.markP * e;
      for (let b = b0; b <= b1 + 1; b++) for (let a = a0; a <= a1 + 1; a++) {
        // the corner shared by blocks (a - 1, b - 1) to (a, b)
        if (solidB(a - 1, b - 1) && solidB(a, b - 1) && solidB(a - 1, b) && solidB(a, b)) {
          const q = Math.min(depth(bIdx(a - 1, b - 1)), depth(bIdx(a, b - 1)), depth(bIdx(a - 1, b)), depth(bIdx(a, b)));
          const e = edge(q);
          if (e > 0 && chance(a, b, 0x6a11, e)) {
            const x = X(2 * a), y = Y(2 * b), kind = Math.floor(hash(seed, a, b, 0x6a12) * 6);
            if (kind < 4) {
              // a corner tick: two arms of a small square's corner
              const sx = kind === 1 || kind === 2 ? 1 : 0, sy = kind >= 2 ? 1 : 0;
              const x0 = x - la / 2, y0 = y - la / 2;
              rect(holeL, x0, y0 + sy * (la - lw), la, lw);
              rect(holeL, x0 + sx * (la - lw), y0, lw, la);
            } else {
              const s = 1.7 * lw;
              rect(holeL, x - s / 2, y - s / 2, s, s);
            }
          }
        }
        // dashes across the block edges, at the middles of the cells along them
        for (const side of [0, 1]) {
          for (const half of [0, 1]) {
            if (side === 0) {
              // a horizontal edge: between blocks (a, b - 1) and (a, b), at cell 2a + half
              if (!(solidB(a, b - 1) && solidB(a, b))) continue;
              const e = edge(Math.min(depth(bIdx(a, b - 1)), depth(bIdx(a, b))));
              if (!(e > 0 && chance(a, b, 0x6b20 + half, 0.55 * e))) continue;
              const x = (X(2 * a + half) + X(2 * a + half + 1)) / 2, y = Y(2 * b);
              if (hash(seed, a, b, 0x6b30 + half) < 0.5) rect(holeL, x - lw / 2, y - la / 2, lw, la);
              else rect(holeL, x - la / 2, y - lw / 2, la, lw);
            } else {
              // a vertical edge: between blocks (a - 1, b) and (a, b), at cell 2b + half
              if (!(solidB(a - 1, b) && solidB(a, b))) continue;
              const e = edge(Math.min(depth(bIdx(a - 1, b)), depth(bIdx(a, b))));
              if (!(e > 0 && chance(a, b, 0x6c20 + half, 0.55 * e))) continue;
              const x = X(2 * a), y = (Y(2 * b + half) + Y(2 * b + half + 1)) / 2;
              if (hash(seed, a, b, 0x6c30 + half) < 0.5) rect(holeL, x - lw / 2, y - la / 2, lw, la);
              else rect(holeL, x - la / 2, y - lw / 2, la, lw);
            }
          }
        }
      }
    }
    scene.layers = scene.layers.filter((L) => L.r.length || L.rr.length || L.p.length);
    scene.status = `${cols} × ${rows} cells · ${lad.length - 1} textures`;
    return scene;
  }

  PL.tools.register({
    id: 'static',
    name: 'Static',
    kind: 'Pixel & glyphs',
    tagline: 'Patterned static',
    about: 'A strict grid of blocks, each patterned by a noise field cut into bands: fine dots, diagonal stripes, big dots and solid blobs punched with holes, with small marks gathering near their edges, all on a dark ground. In the animation slow waves sweep across: under each crest the blobs swell, the ground fills in and the dots and holes grow, then all settles back.',
    inks: {
      min: 3, max: 8, roles, fit, spec, add, generate,
      span: (n) => n, // Invert reverses them all
      rotateFrom: 2, // Rotate keeps the ground and the holes
      hint: 'Ground and holes first, then the inks from the ground up: dots and stripes in turn, the blobs last (the blobs’ ink also has stripes, dots and big dots round the blobs). The holes’ color also specks the ground.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Swell',
    animHint: 'How high the waves rise as they sweep across: under each crest the blobs swell and the dots and holes grow (0: still)',
    defaults: {
      palette: 'Lime', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 120 }, // a 5 s loop; a crest takes about 8 s to cross the frame
      fx: {},
    },
    build,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    _K: K,
    _ladder: ladder,
    _grid: grid,
  });
})();
