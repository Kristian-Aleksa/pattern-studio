/* ==========================================================================
   tools/merge.js — Merge: two (or more) circles flowing into one shape,
   printed on dark or pale stock (pixel texture: PNG, video).

   1. The shape: circles in a row (Circles) on an axis through the middle
      (Angle; X, Y move the middle), Size big (their radius, x the frame's
      size; Balance makes each next one bigger or smaller), their centres
      Spread apart (x their radius: under 200 % they overlap). Where two
      neighbours meet, the corner between them is filled with a curve of
      its own (Blend: the radius of that curve, x theirs), so they flow
      into each other at a waist; far enough apart, the waist pinches off
      and they stand alone. The frame's size is the square root of its
      area, so other frame shapes crop or extend the same picture.
   2. Its fill (Pattern): plain, in the shape's color; a checkerboard of
      big squares in the shape's color and the first ink, lined up on the
      shape's middle; or clusters of small marks (Marks: discs, dots,
      crosses, pluses, squares, rings) on one square grid riding with the
      circle that carries them (Cell: the grid, x the frame's size; discs
      on every other line of it), each cluster (Clusters: how many; Cluster
      size: how big, x the circle's radius) a block of whole cells in an
      ink of its own: a rounded box, a corner or two cut off on the slant,
      so its cells step along straight and slanted edges. The discs' is the
      biggest, in the middle; the others gather round it, laid over one
      another and cut off by the shape's edge. A label (Label) names the
      topmost cluster, with a line drawn out to it from its upper corner.
   3. Print: the shape and its marks are printed (Grain: a speckled,
      mottled grain over them, never over the ground), the marks a little
      off register over a pale underprint (Misprint: how far; the checker's
      squares then show thin pale seams where they don't quite meet).
   4. Colors: the ground, the paper (seams, underprint, label), the shape,
      then the inks of the marks (the checker's second color first).
   5. Animation (Merge): the circles drift apart, the waist narrowing
      until it pinches off, stand alone a moment, and flow back together
      (circles that stand apart at rest come together instead); each pair
      of neighbours in turn. They swell and shrink a little out of step
      and the axis rocks; the clusters ride along on their circle, their
      edges stepping in and out a cell at a time; the label rides with its
      cluster. Seamless; frame 1 is the still picture at any Merge.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d); // a setting, or its default

  // The ground, the paper, the shape, then the inks. The default look uses Sun (defaults.palette).
  const PALETTES = [
    { name: 'Night', colors: ['#14110C', '#F0E8D3', '#221F19', '#FC5124', '#F48ADB', '#55D6EC'] },
    { name: 'Cream', colors: ['#14110C', '#F0E8D3', '#F2EAD5', '#FC5124', '#14110C', '#55D6EC'] },
    { name: 'Check', colors: ['#14110C', '#F0E8D3', '#AAA087', '#FC5124', '#F48ADB'] },
    { name: 'Day', colors: ['#F0E8D3', '#14110C', '#14110C', '#FC5124', '#F48ADB', '#55D6EC'] },
    { name: 'Riso', colors: ['#1C1A33', '#F3EEE3', '#2C2948', '#FF5FA8', '#FFD23F', '#4CC7A8'] },
    { name: 'Blue', colors: ['#0B1A3A', '#EDE7D9', '#183268', '#FF6B3D', '#F2EAD5', '#7FC8F8'] },
    { name: 'Sun', colors: ['#2A0F08', '#F6E7CF', '#3B1810', '#FFB400', '#FF5A36', '#F6E7CF'] },
    { name: 'Lilac', colors: ['#151022', '#EFE6F7', '#2A2140', '#C9A2FF', '#FF7EB6', '#7DF0C8'] },
    { name: 'Moss', colors: ['#10140D', '#EAE6D2', '#20281B', '#C8F25A', '#F2EAD5', '#FF8A3D'] },
    { name: 'Mono', colors: ['#111111', '#EEEEEE', '#2A2A2A', '#EEEEEE', '#8A8A8A', '#FFFFFF'] },
  ];

  /* ---- color roles ---------------------------------------------------------------- */
  const roles = (n) => ['Ground', 'Paper', 'Shape', ...Array.from({ length: Math.max(0, n - 3) }, (_, i) => (n === 4 ? 'Ink' : 'Ink ' + (i + 1)))].slice(0, n);
  const spec = (n) => ({ ramp: 1, accents: Math.max(1, n - 1) });
  const isLight = (hex) => PL.color.luminance(hex) > 0.35;

  // "New colors": a dark ground (now and then a pale one), a paper in the other tone, a shape just off the ground
  // (or on the paper's side), and strong inks a good way round the hue circle from each other
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), pale = rng.chance(0.2);
    const ground = pale ? C.lch(rng.float(0.9, 0.95), rng.float(0.01, 0.03), h + 40) : C.lch(rng.float(0.1, 0.16), rng.float(0.01, 0.04), h);
    const paper = pale ? C.lch(rng.float(0.12, 0.18), rng.float(0.01, 0.03), h) : C.lch(rng.float(0.91, 0.95), rng.float(0.02, 0.05), 85);
    const shape = pale ? paper : rng.chance(0.3) ? C.lch(rng.float(0.88, 0.94), rng.float(0.02, 0.05), 85) : C.lch(rng.float(0.17, 0.24), rng.float(0.01, 0.04), h);
    const out = [ground, paper, shape];
    for (let i = 3; i < n; i++) out.push(C.lch(rng.float(0.62, 0.8), rng.float(0.14, 0.22), h + 35 + (i - 3) * 115 + rng.float(-20, 20)));
    return out.slice(0, n);
  }
  // + adds an ink: the hue furthest from the inks there are
  function add(colors) {
    const C = PL.color, c = colors.slice();
    while (c.length < 3) c.push(c.length === 1 ? C.mix(c[0], isLight(c[0]) ? '#000000' : '#FFFFFF', 0.85) : C.mix(c[0], c[1], 0.12));
    const hues = c.slice(3).map((x) => C.hexToLch(x)[2]);
    let best = 20, bd = -1;
    for (let hh = 0; hh < 360; hh += 10) {
      const d = hues.length ? Math.min(...hues.map((x) => Math.abs((((hh - x) % 360) + 540) % 360 - 180))) : 180;
      if (d > bd) { bd = d; best = hh; }
    }
    c.push(C.lch(0.72, 0.18, best));
    return c;
  }
  // Fewer colors: the last inks go; more: inks added
  function fit(colors, n) {
    let c = (colors || []).map(PL.color.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length >= n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ------------------------------------------------------------------------ */
  const MARKS = [
    { value: 'disc', label: '●', title: 'Discs' }, { value: 'dot', label: '•', title: 'Dots' }, { value: 'cross', label: '×', title: 'Crosses' },
    { value: 'plus', label: '+', title: 'Pluses' }, { value: 'square', label: '■', title: 'Squares' }, { value: 'ring', label: '○', title: 'Rings' },
  ];
  const SET = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    SET('Shape', 'circles', 'Circles', 1, 4, 2, { randChoices: [2, 2, 2, 3], hint: 'How many circles flow into one another, in a row' }),
    SET('Shape', 'size', 'Size', 8, 60, 30, { unit: '%', rand: [22, 40], hint: 'How big the circles are (their radius, x the frame\'s size)' }),
    SET('Shape', 'spread', 'Spread', 0, 300, 130, { unit: '%', rand: [130, 210], hint: 'How far apart the circles\' centres are (x their radius): under 200 % they overlap, well over it they stand alone' }),
    SET('Shape', 'blend', 'Blend', 0, 100, 31, { unit: '%', rand: [20, 70], hint: 'How smoothly the circles flow into each other: the radius of the curve that joins them at the waist (x theirs; 0: a sharp corner)' }),
    SET('Shape', 'angle', 'Angle', -180, 180, 138, { unit: '°', rand: [-180, 180], hint: 'Which way the row of circles runs (0°: left to right; 90°: top to bottom)' }),
    SET('Shape', 'balance', 'Balance', -60, 60, -29, { unit: '%', rand: [-30, 30], hint: 'How much bigger each next circle is than the one before (below 0: smaller)' }),
    SET('Shape', 'x', 'X', -50, 50, 5, { unit: '%', rand: [-12, 12], hint: 'Moves the shape across (x the frame\'s size)' }),
    SET('Shape', 'y', 'Y', -50, 50, -12, { unit: '%', rand: [-12, 12], hint: 'Moves the shape down (x the frame\'s size)' }),
    { section: 'Fill', key: 'pattern', label: 'Pattern', type: 'seg', def: 'clusters', rand: false, hint: 'What fills the shape: its color alone, a checkerboard, or clusters of marks (New variation keeps it)',
      options: [{ value: 'plain', label: 'Plain' }, { value: 'checker', label: 'Checker' }, { value: 'clusters', label: 'Clusters' }] },
    { section: 'Fill', key: 'marks', label: 'Marks', type: 'multi', def: ['disc', 'dot', 'cross', 'plus', 'square', 'ring'], rand: false, options: MARKS, hint: 'Which marks the clusters are made of' },
    SET('Fill', 'cell', 'Cell', 0.6, 6, 2.1, { unit: '%', step: 0.1, rand: [1.3, 2.6], hint: 'The grid the marks sit on (x the frame\'s size; discs on one twice as coarse, the checker\'s squares eight cells across)' }),
    SET('Fill', 'clusters', 'Clusters', 1, 8, 6, { rand: [2, 6], hint: 'How many clusters of marks there are' }),
    SET('Fill', 'csize', 'Cluster size', 15, 120, 50, { unit: '%', rand: [32, 64], hint: 'How big the clusters are (x the circle\'s radius)' }),
    { section: 'Fill', key: 'label', label: 'Label', type: 'seg', def: 'on', rand: true, hint: 'A word naming the topmost cluster, with a line drawn out to it',
      options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }] },
    SET('Print', 'grain', 'Grain', 0, 100, 77, { unit: '%', rand: [25, 85], hint: 'How much grain is printed over the shape and its marks (never over the ground)' }),
    SET('Print', 'misprint', 'Misprint', 0, 100, 55, { unit: '%', rand: [0, 80], hint: 'How far off register the marks are printed over their pale underprint (the checker\'s squares: thin pale seams)' }),
  ];
  const DEF = Object.fromEntries(PARAMS.map((d) => [d.key, d.def]));

  // Constants. Lengths as shares of the frame's size (the square root of its area) unless noted.
  const K = {
    past: 0.2,            // animation, at Merge 1: neighbouring circles drift this far past where their waist pinches off
    into: 0.6,            // ... (x their radius; or, standing apart at rest, this far into it) ...
    swell: 0.05,          // ... each swells and shrinks up to this much (x its radius) ...
    rock: 0.12,           // ... the axis rocks this many radians either way ...
    ride: 0.05,           // ... a cluster wanders round its place this far (x its circle's radius) ...
    boil: 0.12,           // ... and its edges swell and shrink this much (x its size)
    wobble: [0.1, 0.07, 0.05], // a cluster's edge goes in and out round it in waves of 2, 3 and 4 a turn, up to this much
    reach: 0.85,          // clusters gather within this far of their circle's centre (x its radius)
    disc: 0.465,          // the marks, in their cell: a disc's radius (on the coarse grid) ...
    dot: 0.4,             // ... a dot's ...
    arm: 0.34, bar: 0.066, // ... a plus: its arms' reach and half-width ...
    petal: [0.205, 0.16, 0.075], // ... a cross: its petals' place (out along the diagonals), their radius, the waist ...
    square: 0.36,         // ... a square's half-side ...
    ring: [0.32, 0.075],  // ... a ring's radius and half-thickness
    checker: 8,           // the checker's squares, in cells
    seam: 0.0018,         // Misprint 100 %: a checker's seams this wide ...
    seamDash: 0.45,       // ... broken into lengths this long (x a square), most of them showing
    offset: 0.003,        // ... and the marks this far off their underprint (down and to the left of it)
    grainAt: 1400,        // the grain: a cell a pixel wide on a canvas this long (on bigger ones, a whole number of pixels)
    noise: 34,            // Grain 100 %: the grain's spread (0..255 levels) ...
    mottle: 0.4,          // ... part of it in soft blotches a few cells across ...
    pale: 0.6,            // ... less of it (and of the specks) on pale colors, up to this share less on white ...
    specks: 0.06,         // ... and specks of the paper (on dark) or the ground (on pale) in this share of the cells, this strong
    speck: 0.42,
    font: 0.0068,         // the label: its capitals this tall (x the frame's size) ...
    leader: [0.045, 0.05], // ... its line out and up this far, then across this far ...
    line: 0.0009,         // ... this thick
  };
  const WORDS = ['SYNC', 'MERGE', 'LINK', 'JOIN', 'FUSE', 'BIND', 'PAIR', 'BOND', 'TIE', 'MELD'];

  /* ---- the shape -------------------------------------------------------------------- */
  // The circles at time t: centres in a row along the axis about the middle, each pair of neighbours Spread apart
  // (x their mean radius), and the bridge between each pair: where the corner between them is filled by a curve of
  // radius f. In the pair's own frame (x along the axis from the first centre, y off it, either side alike) the
  // filling curve's centre is Q = (a, hq), where a circle of radius f touches both from outside; it touches them at
  // T1 and T2, and between the lines from Q through T1 and T2 the shape's edge is that curve.
  function shapeOf(W, H, p, tt, am) {
    const U = Math.sqrt(W * H), n = clamp(Math.round(num(p.circles, DEF.circles)), 1, 4);
    const r0 = (clamp(num(p.size, DEF.size), 8, 60) / 100) * U, bal = 1 + clamp(num(p.balance, DEF.balance), -60, 60) / 100;
    const spread = clamp(num(p.spread, DEF.spread), 0, 300) / 100, fm = clamp(num(p.blend, DEF.blend), 0, 100) / 100;
    const th = (num(p.angle, DEF.angle) * Math.PI) / 180 + am * K.rock * Math.sin(TAU * tt);
    const ux = Math.cos(th), uy = Math.sin(th);
    const cx = W / 2 + (clamp(num(p.x, DEF.x), -50, 50) / 100) * U, cy = H / 2 + (clamp(num(p.y, DEF.y), -50, 50) / 100) * U;
    const C = [];
    for (let i = 0; i < n; i++) {
      const ps = 0.37 + i * 1.91; // (each circle's own time)
      C.push({ r: r0 * Math.pow(bal, i - (n - 1) / 2) * (1 + am * K.swell * (Math.sin(TAU * tt + ps) - Math.sin(ps))), s: 0 });
    }
    // each pair of neighbours drifts from its distance at rest across the one where their waist pinches off (and a
    // little past it): apart if they are joined at rest, together if they stand apart; the middle pair (or the only
    // one) once a loop, the others twice, so they pinch off in turn
    const pinch = (a0, b0, f) => Math.sqrt(a0 * (a0 + 2 * f)) + Math.sqrt(b0 * (b0 + 2 * f)); // (where the waist pinches off)
    for (let i = 1; i < n; i++) {
      const a0 = r0 * Math.pow(bal, i - 1 - (n - 1) / 2), b0 = r0 * Math.pow(bal, i - (n - 1) / 2), rm0 = (a0 + b0) / 2, dp = pinch(a0, b0, fm * rm0);
      const d0 = spread * rm0, to = d0 < dp ? dp + K.past * rm0 : dp - K.into * rm0, m = i === Math.ceil((n - 1) / 2) ? 1 : 2;
      C[i].s = C[i - 1].s + d0 * ((C[i - 1].r + C[i].r) / 2 / rm0) + am * (to - d0) * (1 - Math.cos(TAU * m * tt)) / 2;
    }
    const mid = (C[0].s + C[n - 1].s) / 2;
    for (const c of C) { c.x = cx + (c.s - mid) * ux; c.y = cy + (c.s - mid) * uy; }
    const B = [];
    for (let i = 1; i < n; i++) {
      const A = C[i - 1], Z = C[i], f = (fm * (A.r + Z.r)) / 2, d = Math.hypot(Z.x - A.x, Z.y - A.y);
      if (f <= 0 || d <= Math.abs(A.r - Z.r) + 1e-9 || d >= A.r + Z.r + 2 * f) continue;
      const R1 = A.r + f, R2 = Z.r + f, a = (R1 * R1 - R2 * R2 + d * d) / (2 * d), h2 = R1 * R1 - a * a;
      if (h2 <= 0) continue;
      const hq = Math.sqrt(h2), k1 = A.r / R1, k2 = Z.r / R2;
      const t1x = a * k1, t1y = hq * k1, t2x = d + (a - d) * k2, t2y = hq * k2;
      const e1x = t1x - a, e1y = t1y - hq, e2x = t2x - a, e2y = t2y - hq;
      const bux = (Z.x - A.x) / d, buy = (Z.y - A.y) / d, T = [[t1x, t1y], [t1x, -t1y], [t2x, t2y], [t2x, -t2y]].map(([lx, ly]) => [A.x + lx * bux - ly * buy, A.y + lx * buy + ly * bux]);
      // (all that the bridge adds lies within the four points where its curves touch the circles)
      B.push({ x: A.x, y: A.y, ux: bux, uy: buy, a, hq, f, e1x, e1y, e2x, e2y, s12: e1x * e2y - e1y * e2x,
        x0: Math.min(...T.map((q) => q[0])), x1: Math.max(...T.map((q) => q[0])), y0: Math.min(...T.map((q) => q[1])), y1: Math.max(...T.map((q) => q[1])) });
    }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of C) { x0 = Math.min(x0, c.x - c.r); y0 = Math.min(y0, c.y - c.r); x1 = Math.max(x1, c.x + c.r); y1 = Math.max(y1, c.y + c.r); }
    return { C, B, U, ux, uy, cx, cy, x0, y0, x1, y1, n };
  }
  // How far a point is outside the shape (below 0: inside), in the world's units: exact near its edge.
  function sdf(S, x, y) {
    let d = Infinity;
    for (let i = 0; i < S.C.length; i++) { const c = S.C[i], v = Math.sqrt((x - c.x) * (x - c.x) + (y - c.y) * (y - c.y)) - c.r; if (v < d) d = v; }
    for (let i = 0; i < S.B.length; i++) {
      const b = S.B[i];
      if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
      const px = x - b.x, py = y - b.y, lx = px * b.ux + py * b.uy, ly = Math.abs(px * -b.uy + py * b.ux), wx = lx - b.a, wy = ly - b.hq;
      // (between the lines from Q through T1 and T2: the side of each toward the other)
      const c1 = b.e1x * wy - b.e1y * wx, c2 = wx * b.e2y - wy * b.e2x;
      if (b.s12 > 0 ? c1 < 0 || c2 < 0 : c1 > 0 || c2 > 0) continue;
      const q1 = b.f - Math.sqrt(wx * wx + wy * wy), wy2 = ly + b.hq, q2 = b.f - Math.sqrt(wx * wx + wy2 * wy2);
      const v = q1 > q2 ? q1 : q2; // (inside either filling curve: outside the shape, the waist pinched)
      if (v < d) d = v;
    }
    return d;
  }

  /* ---- the marks ------------------------------------------------------------------------- */
  const box = (u, v, hx, hy) => { const qx = Math.abs(u) - hx, qy = Math.abs(v) - hy, ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0; return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(qx, qy), 0); };
  // How far a point is outside a mark (in cells), from its cell's middle
  const MARK = {
    disc: (u, v) => Math.sqrt(u * u + v * v) - K.disc,
    dot: (u, v) => Math.sqrt(u * u + v * v) - K.dot,
    plus: (u, v) => Math.min(box(u, v, K.arm, K.bar), box(u, v, K.bar, K.arm)),
    cross: (u, v) => { // four round petals out along the diagonals, a waist between them
      const au = Math.abs(u), av = Math.abs(v), [pp, pr, pw] = K.petal;
      const dp = Math.sqrt((au - pp) * (au - pp) + (av - pp) * (av - pp)) - pr;
      const t = clamp((au + av) / (2 * pp), 0, 1), wx = au - pp * t, wy = av - pp * t, dw = Math.sqrt(wx * wx + wy * wy) - pw;
      const k = 0.06, hh = clamp(0.5 + (0.5 * (dw - dp)) / k, 0, 1); return dw + (dp - dw) * hh - k * hh * (1 - hh);
    },
    square: (u, v) => box(u, v, K.square, K.square) - 0.02,
    ring: (u, v) => Math.abs(Math.sqrt(u * u + v * v) - K.ring[0]) - K.ring[1],
  };
  const RANK = { cross: 0, dot: 0, square: 0, disc: 1, ring: 2, plus: 2 }; // (laid down in this order: the open marks on top)
  const INKOF = { disc: 0, cross: 1, dot: 1, plus: 2, square: 0, ring: 2 };

  // The clusters at time t: each a block of whole cells of the grid (one grid for all, riding with the circle: discs
  // on every other line of it), its outline a rounded box a little longer one way than the other, a corner or two cut
  // off on the slant and its edge going in and out a little round it, so its cells step along straight edges and
  // slanted ones; riding on its circle, laid down in an order of their own. Each holds, cell by cell over the box
  // round it, whether the cell is in it.
  function clustersOf(seed, p, S, tt, am) {
    if ((p.pattern ?? DEF.pattern) !== 'clusters') return [];
    const marks = (Array.isArray(p.marks) ? p.marks : DEF.marks).filter((m) => MARK[m]);
    if (!marks.length) return [];
    const n = clamp(Math.round(num(p.clusters, DEF.clusters)), 1, 8), cell = (clamp(num(p.cell, DEF.cell), 0.6, 6) / 100) * S.U;
    const cs = clamp(num(p.csize, DEF.csize), 15, 120) / 100;
    const nC = S.C.length, host = S.C[nC <= 2 ? (hash(seed, 0x51, 1) < 0.5 ? nC - 1 : 0) : Math.floor(hash(seed, 0x51, 1) * nC)]; // (one circle carries them)
    // the marks dealt out: each kind in turn, from a shuffle of the seed's own (discs, if any, first: the biggest, in the middle)
    const order = marks.slice().sort((a, b) => (b === 'disc') - (a === 'disc') || hash(seed, 0x52, MARKS.findIndex((m) => m.value === a)) - hash(seed, 0x52, MARKS.findIndex((m) => m.value === b)));
    const out = [], a0 = hash(seed, 0x54, 1) * TAU, gx = host.x + hash(seed, 0x55, 1) * 2 * cell, gy = host.y + hash(seed, 0x55, 2) * 2 * cell;
    for (let k = 0; k < n; k++) {
      const h = (q) => hash(seed, 0x53 + k, q, 7), mark = order[k % order.length], pitch = mark === 'disc' ? 2 * cell : cell;
      // (the first near the circle's middle, the others round it, spaced about evenly, overlapping a little)
      const ang = k === 0 ? h(1) * TAU : a0 + ((k - 1) / Math.max(1, n - 1)) * TAU + (h(1) - 0.5) * (2.2 / Math.max(2, n - 1));
      const rad = (k === 0 ? 0.1 + 0.25 * h(2) : 0.55 + 0.45 * h(2)) * K.reach * host.r, R = cs * host.r * (k === 0 ? 1 + 0.15 * h(3) : 0.55 + 0.3 * h(3)); // (the first the biggest)
      const ra = h(4) * TAU, rw = am * K.ride * host.r;
      const x = host.x + Math.cos(ang) * rad + rw * (Math.cos(TAU * tt + ra) - Math.cos(ra)), y = host.y + Math.sin(ang) * rad + rw * (Math.sin(TAU * tt + ra) - Math.sin(ra));
      const sw = (q) => 1 + am * K.boil * (Math.sin(TAU * tt + h(q) * TAU) - Math.sin(h(q) * TAU)); // (its edge, swelling and shrinking)
      const ax = R * (0.75 + 0.5 * h(5)) * sw(50), ay = R * (0.75 + 0.5 * h(6)) * sw(51), pe = 2.6 + 2.4 * h(7), ia = 1 / ax, ib = 1 / ay;
      const cut = [0, 1, 2, 3].filter((q) => h(60 + q) < 0.45).map((q) => ({ sx: q & 1 ? 1 : -1, sy: q & 2 ? 1 : -1, c: (0.95 + 0.35 * h(70 + q)) * sw(52 + q) }));
      const wav = K.wobble.map((w, i) => ({ m: i + 2, a: w * (0.5 + h(10 + i)), ph: h(20 + i) * TAU }));
      const ext = 1.25 * Math.max(ax, ay), i0 = Math.floor((x - ext - gx) / pitch), j0 = Math.floor((y - ext - gy) / pitch);
      const ni = Math.max(1, Math.ceil((2 * ext) / pitch) + 2), nj = ni, cells = new Uint8Array(ni * nj);
      let count = 0;
      for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
        const qx = gx + (i0 + i + 0.5) * pitch - x, qy = gy + (j0 + j + 0.5) * pitch - y, u = qx * ia, v = qy * ib, th = Math.atan2(qy, qx);
        let e = 1;
        for (const w of wav) e += w.a * Math.sin(w.m * th + w.ph);
        if (Math.pow(Math.abs(u), pe) + Math.pow(Math.abs(v), pe) > e) continue;
        let inside = true;
        for (const q of cut) if (q.sx * u + q.sy * v > q.c) { inside = false; break; }
        if (inside) { cells[j * ni + i] = 1; count++; }
      }
      out.push({ k, mark, ink: INKOF[mark], pitch, x, y, R, ox: gx, oy: gy, i0, j0, ni, nj, cells, count, fn: MARK[mark], rank: RANK[mark] + h(40) * 0.5,
        bx0: gx + i0 * pitch, by0: gy + j0 * pitch, bx1: gx + (i0 + ni) * pitch, by1: gy + (j0 + nj) * pitch });
    }
    return out.sort((a, b) => a.rank - b.rank);
  }

  /* ---- the grain ------------------------------------------------------------------------- */
  // A tile of grain (-1..1): fine noise and soft blotches; and a tile of specks (0..1).
  const TB = 8, TS = 1 << TB, TM = TS - 1;
  let tiles = null;
  function grainTiles() {
    if (tiles) return tiles;
    const N = TS * TS, F = new Float32Array(N), Mo = new Float32Array(N), G = new Float32Array(N), P = new Float32Array(N);
    for (let i = 0; i < N; i++) { F[i] = hash(i, 0x9a1, 3, 1) * 2 - 1; Mo[i] = hash(i, 0x9a2, 5, 2) * 2 - 1; }
    // (the blotches: the noise smoothed over a few cells, wrapping round the tile)
    const tmp = new Float32Array(N), r = 3;
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? tmp : Mo, dst = pass ? Mo : tmp;
      for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
        let s = 0;
        for (let k = -r; k <= r; k++) s += pass ? src[(((y + k) & TM) << TB) | x] : src[(y << TB) | ((x + k) & TM)];
        dst[(y << TB) | x] = s / (2 * r + 1);
      }
    }
    let sd = 0; for (let i = 0; i < N; i++) sd += Mo[i] * Mo[i]; sd = Math.sqrt(sd / N) || 1;
    for (let i = 0; i < N; i++) {
      G[i] = (1 - K.mottle) * F[i] + K.mottle * clamp(Mo[i] / (2.2 * sd), -1, 1);
      const sp = hash(i, 0x9a3, 11, 3);
      P[i] = sp < K.specks ? 0.55 + 0.45 * hash(i, 0x9a4, 13, 4) : 0;
    }
    tiles = { G, P };
    return tiles;
  }

  /* ---- painting --------------------------------------------------------------------------- */
  let pvImg = null;
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, map, preview = false, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const am = anim ? Math.max(0, anim.amount || 0) : 0, tt = ((t % 1) + 1) % 1;
    const cols = fit(colors, Math.max(3, colors.length)), RGB = cols.map((c) => PL.color.hexToRgb(c));
    const GR = RGB[0], PA = RGB[1], SH = RGB[2], INKS = RGB.length > 3 ? RGB.slice(3) : [PA];
    const S = shapeOf(W, H, p, tt, am), U = S.U;
    const pattern = p.pattern ?? DEF.pattern, CL = clustersOf(seed | 0, p, S, tt, am);
    const cell = (clamp(num(p.cell, DEF.cell), 0.6, 6) / 100) * U, sq = K.checker * cell;
    const grain = clamp01(num(p.grain, DEF.grain) / 100), mis = clamp01(num(p.misprint, DEF.misprint) / 100);
    const off = K.offset * U * mis, seam = K.seam * U * mis, dashL = K.seamDash * sq;
    // the grain: cells a pixel wide on a canvas K.grainAt long (gs pixels each on bigger ones), from where the seed puts it
    // (on a smaller canvas, where a pixel holds several of its cells, as much weaker as their average is: the same grain
    // seen from further off)
    const cellPx = Math.max(cw, ch) / K.grainAt, T = grainTiles(), gs = Math.max(1, Math.round(cellPx)), fine = Math.min(1, cellPx);
    const gox = (hash(seed, 0x6b3, 1, 1) * TS) | 0, goy = (hash(seed, 0x6b3, 2, 1) * TS) | 0;
    const gAmp = K.noise * grain * fine, spk = K.speck * grain * fine;
    // (the paper or the ground, whichever stands out from the shape: the underprint, the label; specks: the lighter of
    // the two on dark, the darker on pale)
    const lum = (c) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], sL = lum(SH), LB = Math.abs(lum(PA) - sL) >= Math.abs(lum(GR) - sL) ? PA : GR;
    const LIGHT = lum(PA) >= lum(GR) ? PA : GR, DARK = LIGHT === PA ? GR : PA;
    // the checker: on the shape's middle at rest, the squares alternating the shape's color and the first ink
    const kx = S.cx, ky = S.cy, CK = [SH, INKS[0]];
    if (preview) { if (!pvImg || pvImg.width !== cw || pvImg.height !== ch) pvImg = ctx.createImageData(cw, ch); }
    const img = preview ? pvImg : ctx.createImageData(cw, ch), d8 = img.data;
    const inv = 1 / ms, nC = S.C.length, IN0 = new Float64Array(nC), IN1 = new Float64Array(nC), OUT0 = new Float64Array(nC + S.B.length), OUT1 = new Float64Array(nC + S.B.length);
    const CR = CL.map((c) => ({ c, ip: 1 / c.pitch, I: INKS[c.ink % INKS.length], kk: c.pitch * inv, ry0: c.by0 - off - ms, ry1: c.by1 + off + ms, rx0: c.bx0 - off - ms, rx1: c.bx1 + off + ms, jI: 0, vI: 0, okI: false, jU: 0, vU: 0, okU: false }));
    const act = [];
    for (let py = 0; py < ch; py++) {
      const wy = my + (py + 0.5) * ms, gRow = ((((py / gs) | 0) + goy) & TM) << TB;
      // the shape on this row: where it is surely inside (a circle's chord, a pixel in from its edge), and where its
      // edge or a bridge may be (the distance decides there)
      let nIn = 0, nOut = 0;
      for (let q = 0; q < nC; q++) {
        const c = S.C[q], dy = wy - c.y, dd = dy * dy, ro = c.r + ms;
        if (dd >= ro * ro) continue;
        const ho = Math.sqrt(ro * ro - dd); OUT0[nOut] = c.x - ho; OUT1[nOut++] = c.x + ho;
        const ri = c.r - ms;
        if (ri > 0 && dd < ri * ri) { const hi = Math.sqrt(ri * ri - dd); IN0[nIn] = c.x - hi; IN1[nIn++] = c.x + hi; }
      }
      for (let q = 0; q < S.B.length; q++) { const b = S.B[q]; if (wy >= b.y0 - ms && wy <= b.y1 + ms) { OUT0[nOut] = b.x0 - ms; OUT1[nOut++] = b.x1 + ms; } }
      // the clusters on this row: the row of cells each pixel's mark (and its underprint) is in
      let na = 0;
      for (const R of CR) {
        if (wy < R.ry0 || wy > R.ry1) continue;
        const c = R.c, fy = (wy - c.oy) * R.ip, fu = (wy + off - c.oy) * R.ip;
        R.jI = Math.floor(fy) - c.j0; R.vI = fy - (c.j0 + R.jI + 0.5); R.okI = R.jI >= 0 && R.jI < c.nj;
        R.jU = Math.floor(fu) - c.j0; R.vU = fu - (c.j0 + R.jU + 0.5); R.okU = off > 0 && R.jU >= 0 && R.jU < c.nj;
        if (R.okI || R.okU) act[na++] = R;
      }
      for (let px = 0; px < cw; px++) {
        const wx = mx + (px + 0.5) * ms, o = (py * cw + px) << 2;
        let r = GR[0], g = GR[1], b = GR[2], A = transparent ? 0 : 1, cov = 0;
        if (nOut) {
          for (let q = 0; q < nIn; q++) if (wx > IN0[q] && wx < IN1[q]) { cov = 1; break; }
          if (cov === 0) for (let q = 0; q < nOut; q++) if (wx > OUT0[q] && wx < OUT1[q]) { cov = clamp01(0.5 - sdf(S, wx, wy) * inv); break; }
        }
        if (cov > 0) {
          let cr = SH[0], cg = SH[1], cb = SH[2];
          if (pattern === 'checker') {
            const fx = (wx - kx) / sq, fy = (wy - ky) / sq, ix = Math.floor(fx), iy = Math.floor(fy), I = CK[(ix + iy) & 1];
            cr = I[0]; cg = I[1]; cb = I[2];
            if (seam > 0) { // (the seams: pale where neighbouring squares don't quite meet, in broken lengths)
              const ex = Math.min(fx - ix, ix + 1 - fx) * sq, ey = Math.min(fy - iy, iy + 1 - fy) * sq;
              let sv = 0;
              if (ex < seam + ms) { const e = Math.round(fx), q = Math.floor(wy / dashL); if (hash(seed, e, q, 0x5e1) < 0.72) sv = Math.max(sv, clamp01((seam - ex) * inv + 0.5)); }
              if (ey < seam + ms) { const e = Math.round(fy), q = Math.floor(wx / dashL); if (hash(seed, e, q, 0x5e2) < 0.72) sv = Math.max(sv, clamp01((seam - ey) * inv + 0.5)); }
              if (sv > 0) { cr += (PA[0] - cr) * sv; cg += (PA[1] - cg) * sv; cb += (PA[2] - cb) * sv; }
            }
          } else {
            for (let k = 0; k < na; k++) {
              const R = act[k];
              if (wx < R.rx0 || wx > R.rx1) continue;
              const c = R.c;
              // the underprint (paper), up and to the right of the mark: what shows of it is a pale sliver below left
              if (R.okU) {
                const fu = (wx - off - c.ox) * R.ip, i = Math.floor(fu) - c.i0;
                if (i >= 0 && i < c.ni && c.cells[R.jU * c.ni + i]) {
                  const m = 0.5 - c.fn(fu - (c.i0 + i + 0.5), R.vU) * R.kk;
                  if (m > 0) { const mm = m > 1 ? 1 : m; cr += (LB[0] - cr) * mm; cg += (LB[1] - cg) * mm; cb += (LB[2] - cb) * mm; }
                }
              }
              if (!R.okI) continue;
              const fx = (wx - c.ox) * R.ip, i = Math.floor(fx) - c.i0;
              if (i < 0 || i >= c.ni || !c.cells[R.jI * c.ni + i]) continue;
              const m = 0.5 - c.fn(fx - (c.i0 + i + 0.5), R.vI) * R.kk;
              if (m > 0) { const mm = m > 1 ? 1 : m, I = R.I; cr += (I[0] - cr) * mm; cg += (I[1] - cg) * mm; cb += (I[2] - cb) * mm; }
            }
          }
          // the print's grain: noise and blotches, and specks of the paper (or the ground, on a pale shape)
          if (grain > 0) { // (softer on pale colors: a fine paper grain there)
            const ti = gRow | ((((px / gs) | 0) + gox) & TM), lu = (0.3 * cr + 0.59 * cg + 0.11 * cb) * (1 / 255), sp = T.P[ti];
            const gv = T.G[ti] * gAmp * (1 - K.pale * lu);
            cr += gv; cg += gv; cb += gv;
            if (sp > 0) {
              const dark = lu < 0.5, Z = dark ? LIGHT : DARK, s = sp * spk * (dark ? 1 : 1 - K.pale);
              cr += (Z[0] - cr) * s; cg += (Z[1] - cg) * s; cb += (Z[2] - cb) * s;
            }
          }
          if (transparent) { r = cr; g = cg; b = cb; A = cov; }
          else { r += (cr - r) * cov; g += (cg - g) * cov; b += (cb - b) * cov; }
        }
        d8[o] = r < 0 ? 0 : r > 255 ? 255 : r; d8[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g; d8[o + 2] = b < 0 ? 0 : b > 255 ? 255 : b; d8[o + 3] = A * 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    // the label: the topmost cluster named, a line drawn out to it from its upper left, up and across. (It leaves the
    // cluster from the cell furthest up and to the left of it at rest, a cell of its grid: so over the loop it rides
    // with the cluster and never jumps.)
    if (CL.length && (p.label ?? DEF.label) === 'on') {
      const C0 = am > 0 && tt > 0 ? clustersOf(seed | 0, p, shapeOf(W, H, p, 0, 0), 0, 0) : CL, c0 = C0[C0.length - 1];
      const c = CL.find((q) => q.k === c0.k) || CL[CL.length - 1], word = WORDS[Math.floor(hash(seed, 0x7a1, 1) * WORDS.length)];
      let bi = -1, bj = -1, best = Infinity;
      for (let j = 0; j < c0.nj; j++) for (let i = 0; i < c0.ni; i++) if (c0.cells[j * c0.ni + i]) { const sc = i + 1.6 * j; if (sc < best) { best = sc; bi = i; bj = j; } }
      if (bi >= 0) {
        const I = c0.i0 + bi, J = c0.j0 + bj, L1 = K.leader[0] * U, L2 = K.leader[1] * U;
        const rx = c0.ox + (I + 0.5) * c0.pitch, sx = c.ox + (I + 0.5) * c.pitch, sy = c.oy + (J + 0.5) * c.pitch;
        const dir = rx + (L1 * 0.7 + L2 + 2 * K.font * U) > W ? -1 : 1; // (out to the right, or the left if that keeps it in the frame)
        const ax = sx + dir * L1 * 0.7, ay = sy - L1 * 0.7, bx = ax + dir * L2, xc = ax + dir * 0.6 * L2;
        const X = (v) => (v - mx) * inv, Y = (v) => (v - my) * inv, lw = Math.max(1, K.line * U * inv), fs = (K.font * U * inv) / 0.72, tick = 0.0055 * U * inv;
        const css = (q) => `rgb(${q[0] | 0},${q[1] | 0},${q[2] | 0})`;
        ctx.save();
        ctx.strokeStyle = css(LB); ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(X(sx), Y(sy)); ctx.lineTo(X(ax), Y(ay)); ctx.lineTo(X(bx), Y(ay)); ctx.stroke();
        ctx.fillStyle = css(INKS[c.ink % INKS.length]); ctx.fillRect(X(xc) - lw, Y(ay) - tick, 2 * lw, tick); // (a tick on the line, in the cluster's ink)
        ctx.fillStyle = css(LB); ctx.font = `700 ${fs.toFixed(2)}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
        ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
        ctx.translate(X(xc), Y(ay) - tick - 0.4 * fs); ctx.scale(0.86, 1); ctx.fillText(word, 0, 0);
        ctx.restore();
      }
    }
    const n = S.C.length, cl = CL.length;
    return { status: `${n} circle${n === 1 ? '' : 's'} · ${pattern === 'clusters' ? `${cl} cluster${cl === 1 ? '' : 's'}` : pattern}` };
  }

  PL.tools.register({
    id: 'merge',
    name: 'Merge',
    kind: 'Pop art',
    tagline: 'Merging circles',
    about: 'Two circles flowing into one shape at a soft waist, printed on dark or pale stock: plain, in a big checkerboard, or with clusters of dots, crosses and pluses gathered on it in bright inks, a little off register, under a grain, one cluster named by a small label. In the animation the circles drift apart until the waist pinches off, then flow back together.',
    raster: true,
    inks: {
      min: 3, max: 7, roles, fit, spec, add, generate,
      span: () => 3, // Invert swaps the ground and the shape (the paper stays)
      rotateFrom: 3, // Rotate turns the inks round (the ground, the paper and the shape stay)
      hint: 'The ground, the paper (the seams, the underprint and the label), the shape, then the inks of its marks (the checker\'s second color first).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Merge',
    animHint: 'How far the circles drift apart and back over the loop, pinching off and flowing together again (0: still)',
    defaults: {
      palette: 'Sun', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      fx: {},
    },
    paint,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _shape: shapeOf,
    _sdf: sdf,
    _clusters: clustersOf,
  });
})();
