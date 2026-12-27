/* ==========================================================================
   tools/net.js — Net: a fine net of triangles pulled into folds and swells
   (vector lines).

   1. Net: a square grid, Cells to the frame's short side, each square split
      into two triangles by a diagonal: the same way everywhere but turning
      over across each crease (Diagonals: Folds), always the same way (One
      way), turning column by column (Zigzag), or none (None).
   2. Warp: the net is pulled out of true by folds (long creases where it
      bunches up on one side and stretches on the other, the lines crossing
      them bending sharply; most run along the net's threads, and about
      every other one is a soft roll) and swells (round places it shifts,
      bulges, pinches or twirls round), one after another. Relief sets how
      hard each one pulls (the net never folds over itself), Size how big
      they are, Sharpness how sharp the creases, Direction which way they
      pull the net, Spread how far each one's own way strays from it.
   3. Lines: thin lines of Width, with a soft Glow round them; with Glow the
      crossings shine brighter, as light lines do where they cross.
   4. Colors: the ground and the lines' ink; with three or four inks, the
      lines can take one each by direction (across, down, diagonal).
   5. Animation: wind waves run through the net from left to right, in
      gusts, their fronts leaning, curving and wobbling. The net holds its
      shape: its knots, held by the strands round them, only give way a
      little, circling as a wave passes (less where the net is dense), and
      its semi-stiff strands bow with the wave between them and spring
      back. Wind: how hard; Stiffness: how little the net gives; Gusts:
      how calm it is between gusts; Ripples: how many waves cross the
      frame; Speed (and Motion): how many pass in a loop; seamless, and
      moving from the first frame.
   6. New variation picks one of the looks the style is made for (a net
      pulled into folds and swells, deep creases, swirls, a fine net, a
      coarse one) and varies it.
   Sizes go with the frame's short side, so another frame shape keeps the
   same net.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);

  /* ---- colors ------------------------------------------------------------------------ */
  // The ground, then the lines' inks (across, down, diagonal when Colors is By direction).
  const PALETTES = [
    { name: 'Lime', colors: ['#96C004', '#DFF77E'] },
    { name: 'Midnight', colors: ['#0B1530', '#9ED0FF'] },
    { name: 'Coral', colors: ['#FF6A55', '#FFF0E6'] },
    { name: 'Violet', colors: ['#5A2BE8', '#ECE5FF'] },
    { name: 'Tangerine', colors: ['#FF8A1E', '#FFF4DC'] },
    { name: 'Mint', colors: ['#CFF3E2', '#1F6B52'] },
    { name: 'Paper', colors: ['#F2EEE4', '#2A2620'] },
    { name: 'Neon', colors: ['#0A0A12', '#5CF7E3', '#FF4FD8', '#FFE45C'] },
    { name: 'Riso', colors: ['#F5F0E6', '#FF4D6D', '#2A6FDB', '#F2A900'] },
    { name: 'Mono', colors: ['#111111', '#F2F2F2'] },
  ];
  const roles = (n) => (n <= 2 ? ['Ground', 'Lines'].slice(0, Math.max(1, n)) : ['Ground', 'Across', 'Down', 'Diagonal'].slice(0, n));
  const spec = (n) => ({ ramp: Math.max(1, n - 1), accents: 0 });

  // "New colors": a strong ground and pale lines of its hue, or a dark ground and bright lines, or a pale one and
  // dark lines; with more inks, more line colors round the wheel
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), kind = rng.pick(['bright', 'bright', 'dark', 'pale']);
    const ground = kind === 'bright' ? C.lch(rng.float(0.55, 0.7), rng.float(0.14, 0.22), h) : kind === 'dark' ? C.lch(rng.float(0.12, 0.2), rng.float(0.03, 0.08), h) : C.lch(rng.float(0.93, 0.97), rng.float(0.01, 0.04), h);
    const out = [ground];
    for (let i = 1; i < n; i++) {
      const hi = h + (i - 1) * rng.float(70, 140) * (i > 1 ? 1 : 0);
      out.push(kind === 'pale' ? C.lch(rng.float(0.3, 0.45), rng.float(0.08, 0.16), hi) : kind === 'dark' ? C.lch(rng.float(0.8, 0.9), rng.float(0.1, 0.18), hi) : C.lch(rng.float(0.95, 0.98), rng.float(0.03, 0.07), hi));
    }
    return out;
  }
  // + adds a line ink: the next step round the wheel from the last one, as light as it
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (c.length < 2) return fit(c, 2);
    const a = C.hexToLch(c[c.length - 1]);
    c.push(C.lch(a[0], Math.max(0.1, a[1]), a[2] + 120));
    return c;
  }
  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(C.mix(c[0], C.luminance(c[0]) > 0.35 ? '#000000' : '#FFFFFF', 0.85));
    if (c.length > n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const PARAMS = [
    S('Net', 'cells', 'Cells', 4, 60, 20, { hint: 'How many cells fit across the frame\'s short side' }),
    seg('Net', 'diag', 'Diagonals', 'fold', [['fold', 'Folds'], ['one', 'One way'], ['zigzag', 'Zigzag'], ['none', 'None']], {
      hint: 'How each cell is split in two: the same way, turning over across each crease (Folds), always the same way, turning column by column, or not at all (squares)' }),
    S('Warp', 'relief', 'Relief', 0, 100, 70, { unit: '%', hint: 'How hard each fold and swell pulls the net (it never folds over itself)' }),
    S('Warp', 'folds', 'Folds', 0, 8, 2, { hint: 'How many long creases run through the net' }),
    S('Warp', 'swells', 'Swells', 0, 12, 3, { hint: 'How many round places the net shifts, bulges, pinches or twirls round' }),
    S('Warp', 'twist', 'Twist', 0, 100, 37, { unit: '%', hint: 'How many of the swells twirl the net round (the rest shift it, bulge or pinch it)' }),
    S('Warp', 'size', 'Size', 10, 150, 68, { unit: '%', hint: 'How big the folds and swells are (of the frame\'s short side)' }),
    S('Warp', 'sharp', 'Sharpness', 0, 100, 74, { unit: '%', hint: 'How sharp the creases are, from soft rolls to sharp folds (about every other fold stays a soft roll)' }),
    S('Warp', 'angle', 'Direction', 0, 359, 152, { unit: '°', hint: 'Which way the folds and swells pull the net (0°: to the right, 90°: down)' }),
    S('Warp', 'spread', 'Spread', 0, 100, 54, { unit: '%', hint: 'How far each fold\'s and swell\'s own way strays from Direction (0 %: all the same way)' }),
    S('Lines', 'width', 'Width', 0.3, 10, 2.1, { step: 0.1, hint: 'How thick the lines are (in thousandths of the frame\'s short side)' }),
    S('Lines', 'glow', 'Glow', 0, 100, 46, { unit: '%', hint: 'How brightly the lines glow (and the crossings shine)' }),
    seg('Color', 'tint', 'Colors', 'one', [['one', 'One ink'], ['dir', 'By direction']], { hint: 'All the lines in the first line ink, or each direction its own (across, down, diagonal; with three or four inks)' }),
    S('Movement', 'wind', 'Wind', 0, 100, 50, { unit: '%', hint: 'How hard the wind blows through the net: how far its knots give and its strands bow (0 %: the net stays still)' }),
    S('Movement', 'stiff', 'Stiffness', 0, 100, 60, { unit: '%', hint: 'How stiff the strands are: from string that bows freely and lets the knots sway, to wire that hardly bends and holds them' }),
    S('Movement', 'gusts', 'Gusts', 0, 100, 90, { unit: '%', hint: 'How gusty the wind is: 0 %: steady waves all over the net; 100 %: the waves come in gusts, with the net still between them' }),
    S('Movement', 'ripples', 'Ripples', 0.5, 6, 2, { step: 0.5, hint: 'How many waves run across the frame at once' }),
    S('Movement', 'speed', 'Speed', 1, 6, 2, { hint: 'How many waves pass in a loop' }),
  ];

  /* ---- constants --------------------------------------------------------------------------- */
  const K = {
    squash: 0.7,     // at Relief 100 % a fold or a shift bunches the net up to 1 - this at the most (area)
    twirl: 1.1,      // at Relief 100 % a twirl turns its middle this far at the most (radians) ...
    bulge: [0.55, 0.4], // ... and a bulge grows its middle 1 + this times as wide at the most (a pinch shrinks it 1 - this)
    shear: 0.7,      // at Relief 100 % a fold bends the lines crossing it this steeply at the most (rise over run)
    eps: [0.03, 1.6], // a fold's rounding (in fold widths) at Sharpness 100 % and 0 %
    foldW: [0.6, 1.4], // a fold's width, and ...
    swellR: [0.5, 1.2], // ... a swell's radius, this many times Size (of the short side)
    knot: [1.7, 1, 0.75, 0.5], // with Glow at 100 %, each crossing has a glow this many line widths round, this much of the
                     // way to the lines' ink, and a knot this many line widths round, this much lighter than the lines
    straight: 0.65,  // this share of the creases run along the net's threads
    most: 1200000,   // the net never has more points than this (only far past the settings' sizes)
    samples: 16,     // how far the net moves is first measured on this many points across the frame's short side
    glow: [[1.7, 0.8], [2.8, 0.42], [4.6, 0.16]], // the glow at 100 %: lines this many times as wide, this much of the way to the line's ink
    // the wind: at Wind 100 % (and Stiffness 0 %) a knot sways this far (in cells, where the net is as dense as
    // it starts) and a strand bows this far (of its length); Stiffness 100 % takes this share off each. A wave
    // pushes along its way and, a quarter wave on, this much across (so the knots circle). The gusts come every
    // this many waves, each about a fifth of that wide (this the power of their rise and fall); the waves'
    // fronts lean (rise over run), bow (leaning up to this much more, or less, above and below the middle, over
    // about this far) and wobble (leaning up to this much more or less, in waves this long down the frame; in
    // short sides)
    wind: { sway: 0.4, bow: 0.22, stiffSway: 0.6, stiffBow: 0.8, across: 0.8, group: 3, rise: 6, tilt: 0.3, curve: 0.3, curveY: 0.5, wob: 0.25, wobY: 1.6 },
  };

  /* ---- the warp ------------------------------------------------------------------------- */
  // Folds (long creases: a ridge across the net that pulls it one way, sharply at its crest) and swells (round
  // places it shifts, bulges, pinches or twirls round), taken one after another, so the net is pulled by each
  // in turn. Each one alone is as strong as Relief lets it be while keeping the net whole: a fold or a shift
  // bunches it up to the same least size (and a fold bends the lines crossing it no steeper than K.shear lets),
  // a bulge grows or shrinks its middle by K.bulge at the most and a twirl turns it by K.twirl; and as none of
  // them folds the net over itself, nor does the whole. Moves are in short sides, from the frame's middle.
  function steepest(eps) { // a fold's steepest slope (of its ridge, per fold width) for its rounding eps
    let m = 0;
    for (let i = 1; i <= 400; i++) { const x = (i / 400) * 3, d = (Math.exp(eps - Math.sqrt(x * x + eps * eps)) - Math.exp(eps - Math.sqrt((x - 0.0075) ** 2 + eps * eps))) / 0.0075; m = Math.max(m, -d); }
    return m;
  }
  function features(seed, p) {
    const rng = PL.rng.create((Math.floor(hash(seed, 0x4e7, 3, 1) * 4294967296) >>> 0) || 1);
    const size = clamp(num(p, 'size', 68), 1, 400) / 100, mean = num(p, 'angle', 152) * DEG, spread = clamp01(num(p, 'spread', 54) / 100);
    const nf = clamp(Math.round(num(p, 'folds', 2)), 0, 20), ns = clamp(Math.round(num(p, 'swells', 3)), 0, 40), twist = clamp01(num(p, 'twist', 37) / 100);
    const relief = clamp01(num(p, 'relief', 70) / 100), cb = relief * K.squash; // the least size the net bunches up to: 1 - cb
    const sharp = clamp01(num(p, 'sharp', 74) / 100), eps0 = K.eps[0] + (1 - sharp) * (1 - sharp) * (K.eps[1] - K.eps[0]);
    const way = () => mean + spread * rng.float(-Math.PI, Math.PI);
    const cells = clamp(Math.round(num(p, 'cells', 20)), 1, 400), folds = [], list = [];
    for (let i = 0; i < nf; i++) {
      // about every other fold is a soft roll rather than as sharp as Sharpness; most creases run along the net's
      // threads, right down a row or column of it, as a net folds most easily
      const crease = i % 2 === 0 || rng.chance(0.3), eps = crease ? eps0 : Math.min(K.eps[1], eps0 * rng.float(3, 9)), rmax = steepest(eps);
      const straight = crease && rng.chance(K.straight), lin = straight ? (rng.chance(0.5) ? 0 : Math.PI / 2) : rng.float(0, Math.PI);
      const u = way(), nx = Math.cos(lin), ny = Math.sin(lin), ux = Math.cos(u), uy = Math.sin(u);
      const w = size * rng.float(K.foldW[0], K.foldW[1]), across = Math.abs(ux * nx + uy * ny), along = Math.abs(-ux * ny + uy * nx), k = rng.float(0.7, 1);
      const a = k * Math.min(cb * w / (rmax * across + 1e-9), relief * K.shear * w / (rmax * along + 1e-9)) * rng.sign();
      let o = rng.float(-0.42, 0.42);
      if (straight) o = Math.round(o * cells) / cells;
      rng.next(); rng.sign(); // (two draws kept, so every seed keeps its net)
      folds.push({ type: 'fold', nx, ny, o, w, a, eps, crease, ux, uy });
    }
    for (let i = 0; i < ns; i++) {
      const u = way(), r = size * rng.float(K.swellR[0], K.swellR[1]), k = rng.float(0.7, 1), q = rng.next();
      const type = q < twist ? 'twirl' : rng.chance(0.5) ? 'shift' : 'bulge';
      const sw = { type, cx: rng.float(-0.6, 0.6), cy: rng.float(-0.6, 0.6), r, ux: Math.cos(u), uy: Math.sin(u), a: 0 };
      rng.next(); rng.sign(); // (two draws kept, so every seed keeps its net)
      if (type === 'shift') sw.a = k * cb * r / 0.858; // a hill the net slides off: it bunches up 1 - 0.858 a / r at the most
      else if (type === 'bulge') sw.a = (rng.chance(0.55) ? K.bulge[0] : -K.bulge[1]) * k * relief * r; // its middle grows (or shrinks) 1 + a / r times as wide
      else sw.a = k * relief * K.twirl * rng.sign(); // a twirl turns its middle a radians, less and less further out (it never bunches the net)
      list.push(sw);
    }
    // the folds first (so they lie on the net as it is), then the swells, in any order
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng.next() * (i + 1)), x = list[i]; list[i] = list[j]; list[j] = x; }
    return folds.concat(list);
  }
  // The move at (x, y) (in short sides, from the frame's middle): [dx, dy] in short sides. With side (and at),
  // each crease's side of the point goes there: how far it is across the crease (in short sides; the sign tells
  // the side)
  function warpAt(F, x, y, out, side, at) {
    let px = x, py = y, n = 0;
    for (const f of F) {
      if (f.type === 'fold') {
        const d = px * f.nx + py * f.ny - f.o, s = d / f.w, g = f.a * Math.exp(f.eps - Math.sqrt(s * s + f.eps * f.eps));
        if (side && f.crease) side[at + n++] = d;
        px += g * f.ux; py += g * f.uy;
        continue;
      }
      const ex = (px - f.cx) / f.r, ey = (py - f.cy) / f.r, r2 = ex * ex + ey * ey;
      if (r2 > 16) continue;
      const e = Math.exp(-r2);
      if (f.type === 'shift') { const g = f.a * e; px += g * f.ux; py += g * f.uy; }
      else if (f.type === 'bulge') { const g = f.a * e; px += g * ex; py += g * ey; }
      else { const th = f.a * e, cs = Math.cos(th), sn = Math.sin(th), dx = px - f.cx, dy = py - f.cy; px = f.cx + dx * cs - dy * sn; py = f.cy + dx * sn + dy * cs; }
    }
    out[0] = px - x; out[1] = py - y;
    return out;
  }

  // The folds and swells for a seed and settings, and about how far they move the net at the most in (and round)
  // the frame: where to start the net's edge (build makes sure it is far enough out)
  let fieldMemo = null;
  function field(seed, p, W, H) {
    const Sh = Math.min(W, H);
    const key = [seed, num(p, 'cells', 20), num(p, 'size', 68), num(p, 'angle', 152), num(p, 'spread', 54), num(p, 'folds', 2), num(p, 'swells', 3), num(p, 'twist', 37), num(p, 'sharp', 74), num(p, 'relief', 70), W, H].join();
    if (fieldMemo && fieldMemo.key === key) return fieldMemo;
    const F = features(seed, p), A = [0, 0];
    const ax = W / Sh / 2 + 0.25, ay = H / Sh / 2 + 0.25, n = K.samples, nx = Math.ceil(2 * ax * n), ny = Math.ceil(2 * ay * n);
    let far = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      warpAt(F, -ax + (2 * ax * i) / nx, -ay + (2 * ay * j) / ny, A);
      far = Math.max(far, Math.hypot(A[0], A[1]));
    }
    fieldMemo = { key, F, far };
    return fieldMemo;
  }

  /* ---- build ------------------------------------------------------------------------------ */
  const smooth = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
  function build({ W, H, seed, p, colors, t = 0, anim, region, transparent = false }) {
    const R = region || { x0: 0, y0: 0, x1: W, y1: H };
    const C = PL.color, Sh = Math.min(W, H), cols = colors.length >= 2 ? colors : fit(colors, 2);
    const scene = new PL.Scene(W, H, cols[0], 0);
    const Fd = field(seed | 0, p, W, H), F = Fd.F;
    const cells = clamp(Math.round(num(p, 'cells', 20)), 1, 400), c = Sh / cells;
    // the wind: waves run through the net from left to right, a whole number of them a loop, in gusts, their
    // fronts leaning, curving and wobbling down the frame. push() is a wave's push at (x, y) (in short sides,
    // from the frame's middle): along its way, and a quarter wave on, across it, both scaled by the gust there
    const tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0;
    const k = amount > 0 ? Math.max(1, Math.round(clamp(num(p, 'speed', 2), 1, 6) * amount)) : 0, kh = k ? Math.max(1, Math.round(k / 2)) : 0;
    const WD = K.wind, hw = W / Sh / 2, wind = clamp01(num(p, 'wind', 50) / 100), stiff = clamp01(num(p, 'stiff', 60) / 100), gust = clamp01(num(p, 'gusts', 90) / 100);
    const kap = (TAU * clamp(num(p, 'ripples', 2), 0.25, 24)) / (2 * hw), run0 = TAU * k * tt, half0 = TAU * kh * tt;
    const sway = (wind * WD.sway * (1 - WD.stiffSway * stiff)) / cells, bow = wind * WD.bow * (1 - WD.stiffBow * stiff);
    const lncosh = (u) => Math.abs(u) + Math.log1p(Math.exp(-2 * Math.abs(u))) - Math.LN2;
    const front = (y) => WD.tilt * y + WD.curve * WD.curveY * lncosh(y / WD.curveY) + ((WD.wob * WD.wobY) / TAU) * Math.sin((TAU * y) / WD.wobY + half0);
    const push = (x, y, out) => {
      const f = x - front(y), ph = kap * f - run0, e = (1 - gust) + gust * (0.5 + 0.5 * Math.cos((kap / WD.group) * f - half0)) ** WD.rise;
      out[0] = e * Math.sin(ph); out[1] = e * WD.across * Math.cos(ph);
      return out;
    };
    // the grid: a vertex at the frame's middle, covering the region and as far round it as the pull reaches. Its
    // edge, once pulled, must lie wholly outside the region (then the net covers all of it, as the pull never
    // folds it over); where it does not, the grid grows and is pulled again
    const lw = (clamp(num(p, 'width', 2.1), 0.05, 50) * Sh) / 1000, glow = clamp01(num(p, 'glow', 46) / 100);
    const mx = W / 2, my = H / 2, mode = p.diag || 'fold', nC = mode === 'fold' ? F.filter((f) => f.crease).length : 0, A = [0, 0];
    const m = 2 * c + 6 * lw, ex0 = R.x0 - m, ex1 = R.x1 + m, ey0 = R.y0 - m, ey1 = R.y1 + m;
    let reach = Fd.far * Sh + 2 * c, i0, j0, nI, nJ, X, Y, side;
    for (let tries = 0; ; tries++) {
      const span = (r) => [Math.floor((R.x0 - r - mx) / c) - 1, Math.ceil((R.x1 + r - mx) / c) + 1, Math.floor((R.y0 - r - my) / c) - 1, Math.ceil((R.y1 + r - my) / c) + 1];
      let g = span(reach);
      while ((g[1] - g[0] + 1) * (g[3] - g[2] + 1) > K.most && reach > c) g = span((reach *= 0.8));
      [i0, , j0] = g; nI = g[1] - g[0] + 1; nJ = g[3] - g[2] + 1;
      X = new Float64Array(nI * nJ); Y = new Float64Array(nI * nJ); side = nC ? new Float32Array(nI * nJ * nC) : null;
      for (let j = 0; j < nJ; j++) for (let i = 0; i < nI; i++) {
        const gx = (i0 + i) / cells, gy = (j0 + j) / cells;
        warpAt(F, gx, gy, A, side, (j * nI + i) * nC);
        X[j * nI + i] = mx + (gx + A[0]) * Sh;
        Y[j * nI + i] = my + (gy + A[1]) * Sh;
      }
      // the knots give way to the wind: as far as the net round each is open (where it is dense, more strands
      // hold it)
      if (sway > 0) {
        const DX = new Float64Array(nI * nJ), DY = new Float64Array(nI * nJ), P = [0, 0];
        for (let j = 0; j < nJ; j++) for (let i = 0; i < nI; i++) {
          const v = j * nI + i;
          let len = 0, n = 0;
          for (const u of [i > 0 ? v - 1 : -1, i < nI - 1 ? v + 1 : -1, j > 0 ? v - nI : -1, j < nJ - 1 ? v + nI : -1]) if (u >= 0) { len += Math.hypot(X[u] - X[v], Y[u] - Y[v]); n++; }
          const give = clamp(len / (n || 1) / c, 0.35, 1.8) * sway * Sh;
          push((X[v] - mx) / Sh, (Y[v] - my) / Sh, P);
          DX[v] = give * P[0]; DY[v] = give * P[1];
        }
        for (let v = 0; v < nI * nJ; v++) { X[v] += DX[v]; Y[v] += DY[v]; }
      }
      let inside = false;
      const at = (v) => { if (X[v] > ex0 && X[v] < ex1 && Y[v] > ey0 && Y[v] < ey1) inside = true; };
      for (let i = 0; i < nI; i++) { at(i); at((nJ - 1) * nI + i); }
      for (let j = 0; j < nJ; j++) { at(j * nI); at(j * nI + nI - 1); }
      if (!inside || tries >= 5 || nI * nJ * 2.6 > K.most) break;
      reach = reach * 1.6 + 4 * c;
    }
    // the inks: the lines' (by direction, with three or four inks) and their glows
    const by = p.tint === 'dir' && cols.length > 2;
    const ink = [1, by ? 2 : 1, by ? Math.min(3, cols.length - 1) : 1]; // across, down, diagonal
    const halo = glow > 0 ? K.glow.map(([wm, f], g) => ({ wm, f: f * glow, g })) : [];
    const layers = new Map();
    const lay = (kind, ci, g) => {
      const key = kind + ci + '-' + (g == null ? '' : g);
      let L = layers.get(key);
      if (!L) {
        const name = ['Lines', 'Across', 'Down', 'Diagonal'][by ? [0, 1, 2, 3][ci] : 0] || 'Lines';
        if (kind === 'glow') {
          const f = halo[g].f;
          L = transparent ? scene.layer(key, cols[ci], name + ' glow ' + (g + 1), ci, f) : scene.layer(key, C.mix(cols[0], cols[ci], f), name + ' glow ' + (g + 1));
        } else L = scene.layer(key, cols[ci], name, ci);
        layers.set(key, L);
      }
      return L;
    };
    // glows first (the wider one at the back), the knots' glow, the lines, then the knots: with Glow, the net's
    // crossings shine brighter, as light lines do where they cross
    for (let g = halo.length - 1; g >= 0; g--) for (const ci of new Set(ink)) lay('glow', ci, g);
    const ki = ink[0], light = C.luminance(cols[ki]) >= C.luminance(cols[0]);
    const knotGlow = glow > 0 ? (transparent ? scene.layer('knot-glow', cols[ki], 'Knots glow', ki, Math.min(1, K.knot[1] * glow)) : scene.layer('knot-glow', C.mix(cols[0], cols[ki], Math.min(1, K.knot[1] * glow)), 'Knots glow')) : null;
    for (const ci of new Set(ink)) lay('line', ci);
    const knots = glow > 0 ? scene.layer('knots', C.mix(cols[ki], light ? '#FFFFFF' : '#000000', K.knot[3] * glow), 'Knots') : null;
    // the strands bow with the wind between the knots, semi-stiff: pushed across their length, as far as they are
    // long, in a curve between a string's (Stiffness 0 %) and a stiff wire's, which leaves each knot straight
    const Pb = [0, 0];
    const bend = (pts) => {
      const out = [pts[0], pts[1]];
      for (let q = 2; q < pts.length; q += 2) {
        const ax = pts[q - 2], ay = pts[q - 1], bx = pts[q], by2 = pts[q + 1], dx = bx - ax, dy = by2 - ay, L = Math.hypot(dx, dy);
        if (L > 0) {
          const nx = -dy / L, ny = dx / L;
          push(((ax + bx) / 2 - mx) / Sh, ((ay + by2) / 2 - my) / Sh, Pb);
          const b = bow * L * (Pb[0] * nx + Pb[1] * ny), m = Math.abs(b) < 0.3 ? 1 : Math.min(8, 2 + Math.floor(Math.abs(b) / 1.2));
          for (let r = 1; r < m; r++) {
            const u = r / m, f = (1 - stiff) * Math.sin(Math.PI * u) + stiff * 16 * u * u * (1 - u) * (1 - u);
            out.push(ax + dx * u + nx * b * f, ay + dy * u + ny * b * f);
          }
        }
        out.push(bx, by2);
      }
      return out;
    };
    // a line's ends well outside the region are left off (they would only weigh down the drawing and its SVG)
    const pad = 3 * c + lw * 6, x0 = R.x0 - pad, x1 = R.x1 + pad, y0 = R.y0 - pad, y1 = R.y1 + pad;
    const strokeAll = (ci, all, wm) => {
      let a = -1, b = -1;
      for (let k = 0; k < all.length; k += 2) { const x = all[k], y = all[k + 1]; if (x >= x0 && x <= x1 && y >= y0 && y <= y1) { if (a < 0) a = k; b = k; } }
      if (a < 0) return;
      let pts = all.slice(Math.max(0, a - 2), Math.min(all.length, b + 4));
      if (pts.length < 4) return;
      if (bow > 0) pts = bend(pts);
      for (let g = halo.length - 1; g >= 0; g--) PL.Scene.stroke(lay('glow', ci, g), pts, lw * wm * halo[g].wm);
      PL.Scene.stroke(lay('line', ci), pts, lw * wm);
    };
    // across and down: one line each
    for (let j = 0; j < nJ; j++) {
      const pts = [];
      for (let i = 0; i < nI; i++) pts.push(X[j * nI + i], Y[j * nI + i]);
      strokeAll(ink[0], pts, 1);
    }
    for (let i = 0; i < nI; i++) {
      const pts = [];
      for (let j = 0; j < nJ; j++) pts.push(X[j * nI + i], Y[j * nI + i]);
      strokeAll(ink[1], pts, 1);
    }
    // the diagonals (Folds: down-right, turning over across each crease the cell's middle is past), each run of
    // them one long line, as the across and down ones are
    if (mode !== 'none') {
      const nX = nI - 1, nY = nJ - 1, AC = new Uint8Array(nX * nY);
      for (let j = 0; j < nY; j++) for (let i = 0; i < nX; i++) {
        const a = j * nI + i, b = a + 1, d = a + nI, cc = d + 1;
        let ac = 1;
        if (mode === 'zigzag') ac = (i0 + i) & 1 ? 0 : 1;
        else for (let n = 0; n < nC; n++) if (side[a * nC + n] + side[b * nC + n] + side[d * nC + n] + side[cc * nC + n] > 0) ac ^= 1;
        AC[j * nX + i] = ac;
      }
      const run = [];
      const end = () => { if (run.length) { strokeAll(ink[2], run.slice(), 1); run.length = 0; } };
      const step = (on, sx, sy, tx, ty) => { if (!on) return end(); if (!run.length) run.push(sx, sy); run.push(tx, ty); };
      // down-right ones, (i, j) to (i + 1, j + 1), along each line i - j = e; then down-left ones, (i + 1, j) to
      // (i, j + 1), along each line i + j = e
      for (let e = 1 - nY; e < nX; e++) {
        for (let j = Math.max(0, -e); j < nY && j + e < nX; j++) { const a = j * nI + j + e; step(AC[j * nX + j + e] === 1, X[a], Y[a], X[a + nI + 1], Y[a + nI + 1]); }
        end();
      }
      for (let e = 0; e < nX + nY - 1; e++) {
        for (let j = Math.max(0, e - nX + 1); j < nY && e - j >= 0; j++) { const b = j * nI + e - j + 1; step(AC[j * nX + e - j] === 0, X[b], Y[b], X[b + nI - 1], Y[b + nI - 1]); }
        end();
      }
    }
    if (knots) {
      const rg = lw * K.knot[0], rc = lw * K.knot[2], m = rg + 1;
      for (let v = 0; v < nI * nJ; v++) {
        const x = X[v], y = Y[v];
        if (x < R.x0 - m || x > R.x1 + m || y < R.y0 - m || y > R.y1 + m) continue;
        PL.Scene.circle(knotGlow, x, y, rg); PL.Scene.circle(knots, x, y, rc);
      }
    }
    const across = Math.round(W / c), down = Math.round(H / c);
    scene.status = `${across} × ${down} cells`;
    return scene;
  }

  // New variation: one of the looks the style is made for, varied (the colors and the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand(), some = (q) => rand() < q, pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const looks = [['pulled', 46], ['creased', 18], ['swirled', 14], ['fine', 11], ['coarse', 11]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    const P = { diag: some(0.85) ? 'fold' : pick(['one', 'zigzag', 'none']), angle: r(0, 359), spread: r(40, 90), sharp: r(60, 98), width: r(1.7, 2.8), glow: r(40, 80), twist: r(20, 55) };
    if (look === 'pulled') Object.assign(P, { cells: r(14, 21), relief: r(65, 90), folds: r(1, 3), swells: r(2, 4), size: r(45, 70) });
    else if (look === 'creased') Object.assign(P, { cells: r(14, 22), relief: r(70, 95), folds: r(3, 5), swells: r(1, 2), size: r(40, 60), sharp: r(80, 100) });
    else if (look === 'swirled') Object.assign(P, { cells: r(13, 20), relief: r(60, 85), folds: r(0, 1), swells: r(3, 5), size: r(40, 65), twist: r(50, 80) });
    else if (look === 'fine') Object.assign(P, { cells: r(26, 40), relief: r(60, 85), folds: r(1, 3), swells: r(2, 4), size: r(45, 70), width: r(1.1, 1.8) });
    else Object.assign(P, { cells: r(8, 12), relief: r(55, 80), folds: r(1, 2), swells: r(2, 4), size: r(50, 75), width: r(2.6, 4) });
    return P;
  }

  PL.tools.register({
    id: 'net',
    name: 'Net',
    kind: 'Pop art',
    tagline: 'A net of triangles pulled into folds',
    about: 'A fine net of triangles pulled out of true: long creases where it bunches up on one side and stretches on the other, its triangles turning over across each, and round swells where it shifts, bulges, pinches or twirls, in thin glowing lines. In the animation wind waves pass through the net in gusts: its knots give a little and its semi-stiff strands bow and spring back, the net holding its shape, in a seamless loop.',
    inks: {
      min: 2, max: 4, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the lines
      rotateFrom: 1, // Rotate turns the lines' inks round (the ground stays)
      hint: 'The ground, then the lines\' ink (with three or four inks and Colors by direction: across, down and diagonal).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How fast the wind moves through the net (2: twice as many waves a loop; 0: still)',
    defaults: {
      palette: 'Lime', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 120 }, // a 5 s loop
      output: { ratio: '3:4' },
      fx: {},
    },
    build,
    randomize,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    recolorable: false, // the glows are mixed from the inks, so a recolor builds the scene again
    _K: K,
    _field: field,
  });
})();
