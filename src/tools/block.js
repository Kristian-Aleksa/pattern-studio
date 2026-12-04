/* ==========================================================================
   tools/block.js — Block: an island of blocks seen from above at a slant,
   their tops tiled in bright inks, printed with a grain on tinted paper
   (pixel texture: PNG, video).

   1. The island: a plan of square cells (Size: a cell, x the frame's
      size) cut again and again in two, straight across, into blocks a
      few cells long (Blocks), each standing to a height of its own
      (Height; Towers: how many stand tall, most of them at the back). It
      is seen from above at a slant (Turn: which way it is turned, so how
      steeply its sides run off to the left and right; Tilt: how steeply
      it is looked down on), its edges standing upright. It lies in a
      band across the frame (Depth: how deep; Y moves it down), its back
      and front edges stepping in and out (Ragged), and runs on past the
      frame's sides. The frame's size is the square root of its area, so
      other frame shapes crop or extend the same picture.
   2. The tops: each tiled in two or three inks (Tops: which kinds: a
      checkerboard, steps, a patchwork, a grid of fine lines, stripes, or
      plain; Tiles: how many tiles fit across a cell; Mesh: how many
      lines of a grid), with flowers lying on some (Flowers). The tiles
      sit on the top as if laid on it: a light line along the edges they
      turn to the left, a shadow along the others. Every top is edged
      with a light line, and so is its front corner. Neighbouring blocks
      often share one tiling, so it runs on from block to block, stepping
      up and down with them. The sides: a left side in one ink and a
      right side in another, darker at their feet.
   3. On the tops: blobs of two or three balls run together at soft
      waists (Blobs), some with a pair of pins lying beside them (Pins: a
      few pairs lie on their own); upright figures (Figures); a few dots
      along an edge (Dots); and wires (Wires) that run across the tops
      from a dot, turning now and then, stepping down over edges, until
      they drop off the island's front or run out at a small square;
      squares mark them here and there.
   4. Print: a speckled grain over everything (Grain); the blobs and the
      flowers printed a little off a pale underprint that shows at their
      edges (Misprint); under the island a smudged shadow, tinted by the
      sides just above it, fading down the paper in streaks (Fade).
   5. Colors: the paper, the ink (wires, dots, figures), the light (the
      edges and the underprint), three tile inks for the tops (the first
      also on right sides, the third on left sides), the blobs' ink (also
      on left sides and the pins), then a left side and a right side.
   6. Animation (Motion): the blocks rise and sink in a slow wave across
      the island, carrying what stands on them; the blobs' balls drift
      apart, their waists pinching off, and run back together; a signal
      runs along each wire. Seamless; frame 1 is the still picture at any
      Motion, and Motion 0 holds it.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d); // a setting, or its default

  // The paper, the ink, the light, three tile inks, the blobs, the left side, the right side.
  // The default look uses Poppy (defaults.palette): bright pastel inks on orange paper, grey-blue right sides.
  const PALETTES = [
    { name: 'Poppy', colors: ['#FF6A3D', '#0E1620', '#EAF2F4', '#FFB4C2', '#E8F46B', '#8FB9FF', '#0E3FB6', '#1FA58A', '#7F96A5'] },
    { name: 'Riso', colors: ['#A09580', '#1B1A16', '#EEE5D3', '#EF97E2', '#DAF54B', '#878DF2', '#1A3BD7', '#45A76A', '#E9562C'] },
    { name: 'Pastel', colors: ['#E4DCCD', '#2B2622', '#FFFBF2', '#F4B6D8', '#F3EA9C', '#B7BEF4', '#5876E6', '#8DCBA2', '#F2906F'] },
    { name: 'Night', colors: ['#1C1D29', '#06070B', '#E3E6F0', '#FF70B8', '#E6FF5C', '#7D8BFF', '#2342FF', '#22C08A', '#FF4D2E'] },
    { name: 'Clay', colors: ['#B98F6E', '#24170F', '#F4E6D2', '#F2A28B', '#F6D35B', '#9DB8D9', '#25478F', '#4F8F5A', '#D8482F'] },
    { name: 'Mint', colors: ['#93AFA0', '#16201B', '#EEF2E6', '#F7A6C4', '#FFF07A', '#A3B3FF', '#2D3FD0', '#2E9B76', '#F06A3A'] },
    { name: 'Sunset', colors: ['#D8B8A0', '#2A1712', '#FFF3E3', '#FF85A9', '#FFC83D', '#C08BF7', '#3A2BD3', '#1F9E8B', '#FF4B2B'] },
    { name: 'Ocean', colors: ['#7F96A5', '#0E1620', '#EAF2F4', '#FFB4C2', '#E8F46B', '#8FB9FF', '#0E3FB6', '#1FA58A', '#FF6A3D'] },
    { name: 'Toy', colors: ['#E6DECD', '#1E1B18', '#FFFFFF', '#FF6F91', '#FFD23F', '#5DA9E9', '#1D3FD0', '#3BB273', '#F25C2A'] },
    { name: 'Mono', colors: ['#9C9A94', '#141414', '#F3F2EE', '#D9D8D3', '#F3F2EE', '#B3B2AD', '#2A2A2A', '#6F6E6A', '#8D8C87'] },
  ];

  const RISO = PALETTES.find((q) => q.name === 'Riso').colors; // (New colors turns its inks round)

  /* ---- color roles ---------------------------------------------------------------- */
  const ROLES = ['Paper', 'Ink', 'Light', 'Tile 1', 'Tile 2', 'Tile 3', 'Blobs', 'Left side', 'Right side'];
  const PAPER = 0, INK = 1, LIGHT = 2, T1 = 3, T2 = 4, T3 = 5, BLOB = 6, LEFT = 7, RIGHT = 8;
  const roles = () => ROLES.slice();
  const spec = () => ({ ramp: 3, accents: 6 });

  // "New colors": a muted paper (now and then a dark one), a near-black ink and a pale light; the bright inks are the
  // Riso set turned round the hue circle together (each a little off), so they keep their lightness and their
  // contrasts, the blobs' ink always somewhere from blue round to red, where a deep ink stays rich
  function generate(n, rng) {
    const C = PL.color, base = RISO.map((c) => C.hexToLch(c)), turn = rng.float(-65, 135), dark = rng.chance(0.18);
    const out = [
      dark ? C.lch(rng.float(0.16, 0.22), rng.float(0.01, 0.04), rng.float(0, 360)) : C.lch(rng.float(0.6, 0.74), rng.float(0.015, 0.05), rng.float(30, 120)),
      C.lch(rng.float(0.18, 0.24), rng.float(0.005, 0.02), rng.float(0, 360)),
      C.lch(rng.float(0.91, 0.95), rng.float(0.015, 0.04), rng.float(70, 100)),
    ];
    for (let i = 3; i < ROLES.length; i++) {
      const [L, Ch, h] = base[i];
      out.push(C.lch(clamp(L + rng.float(-0.04, 0.04), 0, 1), Ch * rng.float(0.85, 1.1), h + turn + rng.float(-12, 12)));
    }
    return out;
  }
  // nine colors whatever came in: the default look's colors fill any that are missing
  function fit(colors) {
    const c = (colors || []).map(PL.color.normHex).filter(Boolean);
    const out = [];
    for (let i = 0; i < ROLES.length; i++) out.push(c[i] || PALETTES[0].colors[i]);
    return out;
  }
  const add = (colors) => fit(colors);

  /* ---- settings ------------------------------------------------------------------------ */
  const TOPS = [
    { value: 'checker', label: '▚', title: 'Checkerboards' },
    { value: 'steps', label: '◢', title: 'Steps' },
    { value: 'patch', label: '▦', title: 'Patchworks' },
    { value: 'grid', label: '#', title: 'Grids' },
    { value: 'stripes', label: '≡', title: 'Stripes' },
    { value: 'plain', label: '□', title: 'Plain' },
  ];
  const TOPW = { checker: 0.28, steps: 0.13, patch: 0.16, grid: 0.13, stripes: 0.1, plain: 0.2 }; // how often each kind is picked
  const FLOWERW = { plain: 1, stripes: 0.6, checker: 0.35, steps: 0.25, patch: 0.25, grid: 0 }; // and how readily flowers lie on it
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    S('Island', 'size', 'Size', 2, 10, 3.8, { unit: '%', step: 0.1, rand: [3, 5.4], hint: 'How big a cell of the plan is (x the frame\'s size): the blocks are whole cells, their tiles a cell or less' }),
    S('Island', 'blocks', 'Blocks', 2, 10, 4, { rand: [3, 6], hint: 'How long the blocks are, about, in cells' }),
    S('Island', 'height', 'Height', 0, 200, 100, { unit: '%', rand: [60, 150], hint: 'How tall the blocks stand' }),
    S('Island', 'towers', 'Towers', 0, 60, 6, { unit: '%', rand: [3, 15], hint: 'How many of the blocks stand tall, most of them at the back' }),
    S('Island', 'depth', 'Depth', 10, 100, 50, { unit: '%', rand: [36, 64], hint: 'How deep the island runs into the picture (x the frame\'s size)' }),
    S('Island', 'ragged', 'Ragged', 0, 100, 45, { unit: '%', rand: [15, 85], hint: 'How far the island\'s back and front edges step in and out' }),
    S('Island', 'y', 'Y', -40, 40, 10, { unit: '%', rand: [0, 14], hint: 'Moves the island down (x the frame\'s size)' }),
    S('View', 'turn', 'Turn', 15, 75, 36, { unit: '°', rand: [26, 58], hint: 'Which way the island is turned: how steeply its sides run off to the left and to the right' }),
    S('View', 'tilt', 'Tilt', 15, 70, 32, { unit: '°', rand: [24, 46], hint: 'How steeply the island is looked down on' }),
    { section: 'Tops', key: 'tops', label: 'Tops', type: 'multi', def: TOPS.map((o) => o.value), rand: false, options: TOPS, hint: 'Which kinds of tiling the tops are given' },
    S('Tops', 'tiles', 'Tiles', 1, 4, 1, { randChoices: [1, 1, 1, 2, 2, 3], hint: 'How many tiles fit across a cell' }),
    S('Tops', 'mesh', 'Mesh', 2, 10, 6, { rand: [4, 8], hint: 'How many lines of a grid cross a cell' }),
    S('Tops', 'flowers', 'Flowers', 0, 100, 35, { unit: '%', rand: [15, 60], hint: 'How many flowers lie on the tops' }),
    S('Things', 'blobs', 'Blobs', 0, 100, 25, { unit: '%', rand: [12, 45], hint: 'How many blocks carry a blob of balls run together' }),
    S('Things', 'pins', 'Pins', 0, 100, 70, { unit: '%', rand: [30, 90], hint: 'How many of the blobs have a pair of pins lying beside them (a few pairs lie on their own too)' }),
    S('Things', 'figures', 'Figures', 0, 100, 3, { unit: '%', rand: [0, 8], hint: 'How many blocks have an upright figure standing on them' }),
    S('Things', 'dots', 'Dots', 0, 100, 10, { unit: '%', rand: [4, 25], hint: 'How many blocks have a few dots along an edge' }),
    S('Things', 'wires', 'Wires', 0, 100, 20, { unit: '%', rand: [8, 35], hint: 'How many wires run across the tops from a dot, stepping down over the edges' }),
    S('Print', 'grain', 'Grain', 0, 100, 70, { unit: '%', rand: [30, 90], hint: 'How much grain is printed over everything' }),
    S('Print', 'misprint', 'Misprint', 0, 100, 50, { unit: '%', rand: [20, 90], hint: 'How far the blobs and the flowers sit off their pale underprint' }),
    S('Print', 'fade', 'Fade', 0, 100, 70, { unit: '%', rand: [30, 90], hint: 'How dark the smudged shadow under the island is (0: none)' }),
  ];
  const DEF = Object.fromEntries(PARAMS.map((d) => [d.key, d.def]));
  const PRINT = new Set(['grain', 'misprint', 'fade']); // (settings the plan doesn't depend on)

  // Constants. Lengths in cells unless noted ("x U": the frame's size, the square root of its area).
  const K = {
    hLow: [0.6, 1.1],     // heights: most blocks are low slabs ...
    hMid: [1.3, 2],       // ... some stand higher (this share of the rest) ...
    midShare: 0.3,
    hTall: [2.8, 4.6],    // ... and towers (Towers: how many)
    hMin: 0.04,           // (Height 0: a flat island)
    district: 8,          // tops: blocks within districts this many cells across ...
    share: 0.7,           // ... take their district's tiling this often
    rag: [0.5, 0.3],      // Ragged 100 %: the island's edges go in and out this far (x its depth), in waves this long (x U)
    edge: 0.05,           // the light edges round the tops: this wide ...
    tileEdge: 0.05,       // ... and a tile's light edges and shadows, this wide
    foot: 0.07,           // a darker band at the foot of each side, this high ...
    footDark: 0.2,        // ... and this much darker
    wire: 0.05,           // wires: this thick ...
    wireLen: 22,          // ... running at most this far ...
    run: [4, 11],         // ... turning every few cells ...
    bend: 0.14,           // ... round bends this wide ...
    mark: 0.15,           // ... square marks on them this big ...
    termDot: 0.18,        // ... from a dot this big (radius)
    ball: [0.7, 1],       // blobs: their balls this big (radius) ...
    gap: [-0.25, 0.35],   // ... the gap between them (x the smaller radius; below 0 they overlap) ...
    fillet: 0.38,         // ... joined at a waist by a curve this round (x the smaller radius)
    pin: [1.4, 0.16, 0.52], // pins: this long, this thick (radius), this far apart (on screen) ...
    lone: 0.07,           // ... and on blocks with no blob, a pair on their own this often (x Pins)
    fig: [2.6, 3.4, 0.32],  // figures: this tall, and this thick (radius)
    dot: [0.15, 0.23],      // dots: this big (radius)
    flower: [1.15, 1.55],   // flowers: this big across
    rim: 0.08,            // Misprint 100 %: the underprint shows this far out
    rise: 0.3,            // animation at Motion 1: heights swing this much (on a log scale: x e^±) ...
    wave: 0.045,          // ... in a wave of this many turns a cell, across the island ...
    drift: 0.55,          // ... the blobs' balls drift apart this far (x their radius) ...
    sway: 0.12,           // ... the figures lean this far (radians)
    grainAt: 1400,        // the grain: a cell a pixel wide on a canvas this long (on bigger ones, a whole number of pixels)
    noise: 30,            // Grain 100 %: the grain's spread (0..255 levels) ...
    mottle: 0.45,         // ... part of it in soft blotches a few cells across ...
    pale: 0.55,           // ... less of it on pale colors, up to this share less on white ...
    specks: 0.05,         // ... and specks of the light (or, on pale colors, the ink) in this share of the cells, this strong
    speck: 0.5,
    paper: 1.5,           // the paper's own faint streaks: this many levels either way
    fadeLen: 0.16,        // Fade 100 %: the shadow under the island fades over this far (x U) ...
    fadeDark: 0.4,        // ... from this dark (towards the ink) ...
    tint: [0.025, 0.45],  // ... tinted by the side above it for this far (x U), this strongly ...
    streak: [0.02, 0.07], // ... in streaks this wide and wider (x U)
  };

  /* ---- noise ------------------------------------------------------------------------- */
  // smooth 1-D noise, 0..1
  function vn(u, a, b) {
    const i = Math.floor(u), f = u - i, w = f * f * (3 - 2 * f), h0 = hash(a, i, b, 0x7e1), h1 = hash(a, i + 1, b, 0x7e1);
    return h0 + (h1 - h0) * w;
  }

  /* ---- the view ------------------------------------------------------------------------ */
  // Plan x, y and height z, all in cells, to the frame: x runs off down to the right, y down to the left, z up.
  function viewOf(W, H, p) {
    const U = Math.sqrt(W * H), s = (clamp(num(p.size, DEF.size), 0.5, 30) / 100) * U;
    const az = (clamp(num(p.turn, DEF.turn), 5, 85) * Math.PI) / 180, el = (clamp(num(p.tilt, DEF.tilt), 5, 85) * Math.PI) / 180;
    return { U, s, ca: Math.cos(az), sa: Math.sin(az), ce: Math.cos(el), se: Math.sin(el), ox: W / 2, oy: H / 2 + (clamp(num(p.y, DEF.y), -100, 100) / 100) * U };
  }
  const PX = (V, x, y) => V.ox + V.s * (x * V.ca - y * V.sa);
  const PY = (V, x, y, z) => V.oy + V.s * ((x * V.sa + y * V.ca) * V.se - z * V.ce);
  const depthOf = (V, x, y, z) => (x * V.sa + y * V.ca) * V.ce + z * V.se; // (how near the eye: bigger is nearer)

  /* ---- the plan ------------------------------------------------------------------------ */
  // The blocks within reach of the painted part R of the frame (and the wires and things on them). The plan is
  // cut from one huge square, halving it again and again (each cut decided by the seed and where it is), so any
  // part of the world comes out the same however much of it is painted.
  const ROOT = 1 << 11;
  const memo = [];
  function planOf(W, H, seed, p, R) {
    const pk = {};
    for (const d of PARAMS) if (!PRINT.has(d.key)) pk[d.key] = p[d.key];
    const key = JSON.stringify([W, H, seed, pk, R]);
    const hit = memo.find((m) => m.key === key);
    if (hit) return hit.plan;
    const plan = makePlan(W, H, seed | 0, p, R);
    memo.unshift({ key, plan });
    if (memo.length > 3) memo.pop();
    return plan;
  }

  function makePlan(W, H, seed, p, R) {
    const V = viewOf(W, H, p), { U, s } = V;
    const B = clamp(num(p.blocks, DEF.blocks), 1, 40);
    const mn = Math.max(1, Math.round(B * 0.4)), mx = Math.max(2 * mn, Math.round(B * 1.6));
    const depth = (clamp(num(p.depth, DEF.depth), 1, 400) / 100) * U * 0.5, ramp = clamp01(num(p.ragged, DEF.ragged) / 100) * K.rag[0];
    const lam = K.rag[1] * U;
    const edgeN = (X, k) => 0.65 * vn(X / lam, seed, k) + 0.35 * vn((X * 2.3) / lam + 5.1, seed, k + 1);
    const backY = (X) => V.oy - depth * (1 + ramp * (2 * edgeN(X, 11) - 1));
    const frontY = (X) => V.oy + depth * (1 + ramp * (2 * edgeN(X, 21) - 1));
    const bandLo = V.oy - depth * (1 + ramp), bandHi = V.oy + depth * (1 + ramp);
    const hm = clamp(num(p.height, DEF.height), 0, 1000) / 100, towers = clamp01(num(p.towers, DEF.towers) / 100);
    const hmax = (K.hTall[1] * hm + K.fig[1] + 1) * s * V.ce; // the tallest anything stands, on screen
    // the part of the world to lay out: the painted part, widened for wires that run into it and shadows that fall in
    const reach = (K.wireLen + 3) * s;
    const gx0 = R.x0 - reach, gx1 = R.x1 + reach;
    const gy0 = R.y0 - Math.max(reach * V.se * Math.max(V.sa, V.ca) + hmax, 3 * K.fadeLen * U), gy1 = R.y1;

    // a node of the plan: cut in two (across x or y, where), or a leaf
    function splitOf(x0, y0, x1, y1) {
      const w = x1 - x0, d = y1 - y0;
      const ka = x0 * 73856093 + y0 * 19349663, kb = x1 * 83492791 + y1 * 50331653;
      if (w <= mx && d <= mx) {
        if (w < 2 * mn && d < 2 * mn) return null;
        if (hash(seed, ka, kb, 0xb10c) < clamp(1.2 - (w * d) / (mx * mx), 0.25, 0.9)) return null; // (small enough: a block, often)
      }
      let axis = w > d * 1.25 ? 0 : d > w * 1.25 ? 1 : hash(seed, ka, kb, 0xb10d) < 0.5 ? 0 : 1;
      if ((axis ? d : w) < 2 * mn) axis = 1 - axis;
      const L = axis ? d : w;
      if (L < 2 * mn) return null;
      return { axis, at: (axis ? y0 : x0) + mn + Math.floor(hash(seed, ka, kb, 0xb10e) * (L - 2 * mn + 1)) };
    }
    const leaves = new Map();
    function leafFor(x0, y0, x1, y1) {
      const k = x0 + ',' + y0 + ',' + x1 + ',' + y1;
      let L = leaves.get(k);
      if (!L) {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, X = PX(V, cx, cy), Y = PY(V, cx, cy, 0), bk = backY(X), fr = frontY(X);
        L = { x0, y0, x1, y1, cx, cy, island: Y >= bk && Y <= fr, front: clamp01((Y - bk) / Math.max(1e-9, fr - bk)), blk: null };
        leaves.set(k, L);
      }
      return L;
    }
    function leafAt(i, j) { // the leaf holding cell (i, j)
      let x0 = -ROOT, y0 = -ROOT, x1 = ROOT, y1 = ROOT;
      for (;;) {
        const sp = splitOf(x0, y0, x1, y1);
        if (!sp) return leafFor(x0, y0, x1, y1);
        if (sp.axis === 0) { if (i < sp.at) x1 = sp.at; else x0 = sp.at; }
        else if (j < sp.at) y1 = sp.at; else y0 = sp.at;
      }
    }
    // the leaves in reach that are in the island
    const found = [];
    (function walk(x0, y0, x1, y1) {
      const Xa = PX(V, x0, y1), Xb = PX(V, x1, y0), Ya = PY(V, x0, y0, 0), Yb = PY(V, x1, y1, 0);
      if (Xb < gx0 || Xa > gx1 || Yb < bandLo || Ya > bandHi || Yb < gy0 || Ya - hmax > gy1) return;
      const sp = splitOf(x0, y0, x1, y1);
      if (!sp) { const L = leafFor(x0, y0, x1, y1); if (L.island) found.push(L); return; }
      if (sp.axis === 0) { walk(x0, y0, sp.at, y1); walk(sp.at, y0, x1, y1); }
      else { walk(x0, y0, x1, sp.at); walk(x0, sp.at, x1, y1); }
    })(-ROOT, -ROOT, ROOT, ROOT);

    const kinds = (Array.isArray(p.tops) ? p.tops : DEF.tops).filter((k) => TOPW[k] != null);
    const flowersP = clamp01(num(p.flowers, DEF.flowers) / 100), blobsP = clamp01(num(p.blobs, DEF.blobs) / 100), pinsP = clamp01(num(p.pins, DEF.pins) / 100);
    const figP = clamp01(num(p.figures, DEF.figures) / 100), dotsP = clamp01(num(p.dots, DEF.dots) / 100), wiresP = clamp01(num(p.wires, DEF.wires) / 100);

    // a top: which kind of tiling, in which inks (r: its own random numbers)
    function topOf(r) {
      let kind = 'plain';
      if (kinds.length) {
        let tot = 0;
        for (const k of kinds) tot += TOPW[k];
        let v = r(3) * tot;
        kind = kinds[kinds.length - 1];
        for (const k of kinds) { v -= TOPW[k]; if (v < 0) { kind = k; break; } }
      }
      const ub = r(4), base = ub < 0.36 ? T1 : ub < 0.78 ? T2 : T3;
      const others = [T1, T2, T3].filter((c) => c !== base);
      if (r(5) < 0.5) others.reverse();
      const top = { kind, base, c2: others[0], c3: others[1] };
      if (kind === 'grid') { top.base = r(6) < 0.5 ? T3 : T2; top.c2 = T1; top.fine = r(7) < 0.55; }
      else if (kind === 'stripes') top.dir = r(6) < 0.5 ? 0 : 1;
      else if (kind === 'steps') { top.sgn = r(6) < 0.5 ? 1 : -1; top.w = 2 + Math.floor(r(7) * 2); top.three = r(8) < 0.5; }
      else if (kind === 'patch') top.salt = (r(6) * 1e9) | 0;
      return top;
    }
    // a block: its height, its top, its sides, and what stands on it (all from the seed and where it is)
    function blockOf(L) {
      if (L.blk) return L.blk;
      const { x0, y0, x1, y1, cx, cy } = L, w = x1 - x0, d = y1 - y0, area = w * d, sh = Math.min(w, d), lg = Math.max(w, d);
      const ka = x0 * 73856093 + y0 * 19349663, kb = x1 * 83492791 + y1 * 50331653;
      const r = (k) => hash(seed, ka, kb, k);
      // its height: a low slab, higher, or a tower (more of them towards the back)
      const tw = towers * clamp(1.7 - 1.4 * L.front, 0.25, 1.7), u = r(1);
      const hh = u < tw ? lerp(K.hTall[0], K.hTall[1], r(2)) : u < tw + K.midShare * (1 - tw) ? lerp(K.hMid[0], K.hMid[1], r(2)) : lerp(K.hLow[0], K.hLow[1], r(2));
      // its top: which kind, in which inks; often the same as the rest of its district's, so tilings run on from
      // block to block (stepping up and down with them)
      const di = Math.floor((cx + K.district * hash(seed, 0xd15, 1, 1)) / K.district), dj = Math.floor((cy + K.district * hash(seed, 0xd15, 2, 1)) / K.district);
      const top = r(12) < K.share ? topOf((k) => hash(seed, di * 7919 + 13, dj * 104729 + 17, 0x70 + k)) : topOf((k) => r(0x70 + k));
      // its sides
      const ul = r(9), tall = hh * hm > 1.2, lf = tall ? (ul < 0.6 ? LEFT : T3) : ul < 0.45 ? LEFT : ul < 0.8 ? BLOB : T3, ur = r(10), rt = ur < 0.65 ? RIGHT : T1;
      const blk = {
        x0, y0, x1, y1, cx, cy, w, d, h: Math.max(K.hMin, hh * hm), top, left: lf === top.base ? LEFT : lf, right: rt === top.base ? RIGHT : rt,
        psi: TAU * (K.wave * (cx * V.ca - cy * V.sa) + 0.3 * (r(11) - 0.5)), flowers: [], things: [],
      };
      L.blk = blk;
      const taken = []; // (the plan footprints of what stands on it, so flowers keep clear)
      const clear = (x, y, rr) => taken.every((t) => x + rr < t[0] || x - rr > t[2] || y + rr < t[1] || y - rr > t[3]);
      // a blob of balls along the block's length
      if (sh >= 2 && r(20) < blobsP * clamp(area / 16, 0.25, 1.2)) {
        const ax = w > d ? 0 : w < d ? 1 : r(21) < 0.5 ? 0 : 1, rcap = 0.5 * sh - 0.08;
        let r1 = Math.min(rcap, lerp(K.ball[0], K.ball[1], r(22))), r2 = Math.min(rcap, r1 * lerp(0.82, 1.18, r(23)));
        const three = lg >= 5 && r(25) < 0.25;
        let r3 = three ? Math.min(rcap, r2 * lerp(0.8, 1.1, r(26))) : 0;
        let gap = lerp(K.gap[0], K.gap[1], r(24)) * Math.min(r1, r2);
        let span = 2 * r1 + gap + 2 * r2 + (three ? gap + 2 * r3 : 0);
        const room = lg - 0.3;
        if (span > room) { const k = room / span; r1 *= k; r2 *= k; r3 *= k; gap *= k; span = room; }
        const a0 = (ax ? y0 : x0) + 0.15 + (room - span) * r(27) + r1, rm = Math.max(r1, r2, r3);
        const across = (ax ? cx : cy) + (sh - 2 * rm - 0.1) * (r(28) - 0.5) * 0.8;
        const balls = [{ a: a0, r: r1 }, { a: a0 + r1 + gap + r2, r: r2 }];
        if (three) balls.push({ a: balls[1].a + r2 + gap + r3, r: r3 });
        blk.things.push({ type: 'blob', blk, ax, across, balls, psi: TAU * r(29) });
        const e0 = a0 - r1, e1 = e0 + span;
        taken.push(ax ? [across - rm, e0, across + rm, e1] : [e0, across - rm, e1, across + rm]);
        // a pair of pins lying beside it, along it: after it, or else before it
        if (r(30) < pinsP) {
          const [pl, pr, pg] = K.pin, lo = (ax ? y0 : x0) + 0.15, hi = (ax ? y1 : x1) - 0.15;
          let p0 = null;
          if (hi - (e1 + 0.25) >= pl) p0 = e1 + 0.25;
          else if (e0 - 0.25 - lo >= pl) p0 = e0 - 0.25 - pl;
          if (p0 != null) {
            const toward = p0 > e0 ? -1 : 1; // (the rivets at the far ends)
            blk.things.push({ type: 'pins', blk, ax, across, a0: p0, a1: p0 + pl, rp: pr, sep: pg, rivet: toward < 0 ? 1 : 0 });
            taken.push(ax ? [across - pg, p0, across + pg, p0 + pl] : [p0, across - pg, p0 + pl, across + pg]);
          }
        }
      } else if (lg >= K.pin[0] + 0.6 && sh >= 1 && r(31) < pinsP * K.lone) {
        // or a pair of pins lying on their own, along the block
        const [pl, pr, pg] = K.pin, ax = w >= d ? 0 : 1, across = (ax ? cx : cy) + (sh - 1) * (r(32) - 0.5) * 0.6;
        const p0 = (ax ? y0 : x0) + 0.3 + (lg - 0.6 - pl) * r(33);
        blk.things.push({ type: 'pins', blk, ax, across, a0: p0, a1: p0 + pl, rp: pr, sep: pg, rivet: r(34) < 0.5 ? 1 : 0 });
        taken.push(ax ? [across - pg, p0, across + pg, p0 + pl] : [p0, across - pg, p0 + pl, across + pg]);
      }
      // an upright figure
      if (area >= 4 && r(40) < figP * clamp(area / 10, 0.4, 1.2)) {
        const fx = x0 + 0.6 + (w - 1.2) * r(41), fy = y0 + 0.6 + (d - 1.2) * r(42);
        if (clear(fx, fy, 0.5)) {
          blk.things.push({ type: 'fig', blk, x: fx, y: fy, H: lerp(K.fig[0], K.fig[1], r(43)), r: K.fig[2], side: r(44) < 0.5 ? -1 : 1, psi: TAU * r(45) });
          taken.push([fx - 0.4, fy - 0.4, fx + 0.4, fy + 0.4]);
        }
      }
      // a few dots along an edge
      if (r(50) < dotsP) {
        const n = 1 + Math.floor(r(51) * 3), rr = lerp(K.dot[0], K.dot[1], r(52)), e = Math.floor(r(53) * 4), gapD = 2.3 * rr;
        const along = e === 0 || e === 2 ? w : d, start = 0.2 + rr + (along - 0.4 - 2 * rr - (n - 1) * gapD) * r(54) * 0.6;
        const dots = [];
        for (let k = 0; k < n; k++) {
          const t = start + k * gapD;
          if (t + rr > along - 0.1) break;
          if (e === 0) dots.push({ x: x0 + t, y: y0 + rr * 0.6, r: rr });
          else if (e === 1) dots.push({ x: x0 + rr * 0.6, y: y0 + t, r: rr });
          else if (e === 2) dots.push({ x: x0 + t, y: y1 - rr, r: rr });
          else dots.push({ x: x1 - rr, y: y0 + t, r: rr });
        }
        if (dots.length) blk.things.push({ type: 'dots', blk, dots });
      }
      // flowers lying on the top: mostly on plain ones, never on a grid
      if (FLOWERW[top.kind] && flowersP > 0) {
        const want = (flowersP * FLOWERW[top.kind] * area) / 6, nf = Math.min(4, Math.floor(want) + (r(60) < want % 1 ? 1 : 0));
        for (let k = 0; k < nf; k++) {
          const rad = lerp(K.flower[0], K.flower[1], r(61 + 7 * k)) / 2;
          if (w < 2 * rad + 0.4 || d < 2 * rad + 0.4) continue;
          const fx = x0 + 0.2 + rad + (w - 0.4 - 2 * rad) * r(62 + 7 * k), fy = y0 + 0.2 + rad + (d - 0.4 - 2 * rad) * r(63 + 7 * k);
          if (!clear(fx, fy, rad)) continue;
          const pick = r(64 + 7 * k);
          blk.flowers.push({ x: fx, y: fy, R: rad, kind: r(65 + 7 * k) < 0.7 ? 0 : 1, ax: r(66 + 7 * k) < 0.5 ? 0 : 1, col: pick < 0.45 ? top.c2 : pick < 0.8 ? top.c3 : top.c2 === T3 ? T2 : T3 });
          taken.push([fx - rad, fy - rad, fx + rad, fy + rad]);
        }
      }
      // a wire setting off from here (from a dot)
      if (r(70) < wiresP * clamp(area / 12, 0.3, 1.2)) {
        blk.start = { blk, x: x0 + (Math.floor(r(71) * w * 4) + 0.5) / 4, y: y0 + (Math.floor(r(72) * d * 4) + 0.5) / 4, dir: r(73) < 0.5 ? 0 : 1, ka, kb };
      }
      return blk;
    }
    const blocks = found.map(blockOf);
    for (const b of blocks) b.inPlan = true;
    const starts = blocks.filter((b) => b.start).map((b) => b.start); // (blocks made later, for a wire's sake, start none)

    // the wires: from their dot, along x or y a few cells, turning, until they run off the island (then down its
    // side) or run out (then at a small square). They run off down the picture only, so they meet the sides they
    // step down over.
    const wires = [];
    for (const st of starts) {
      const rk = (k) => hash(seed, st.ka, st.kb, 0x3e0 + k);
      const pts = [[st.x, st.y]];
      let x = st.x, y = st.y, dir = st.dir, left = K.wireLen, k = 0, end = 'dot';
      while (left > 0) {
        const run = Math.min(left, K.run[0] + Math.floor(rk(k) * (K.run[1] - K.run[0] + 1)));
        let moved = 0, off = false;
        while (moved < run) {
          const cur = dir === 0 ? x : y, nb = Math.floor(cur) + 1, step = Math.min(nb - cur, run - moved);
          if (step === nb - cur) { // into the next cell: is it in the island?
            const L = leafAt(dir === 0 ? nb : Math.floor(x), dir === 0 ? Math.floor(y) : nb);
            if (!L.island) { if (dir === 0) x = nb; else y = nb; off = true; end = 'edge'; break; }
          }
          if (dir === 0) x += step; else y += step;
          moved += step;
        }
        pts.push([x, y]);
        left -= moved;
        if (off) break;
        dir = 1 - dir;
        k++;
      }
      if (pts.length < 2) continue;
      // the stretches of it over each block
      const spans = [];
      let len = 0;
      for (let q = 0; q + 1 < pts.length; q++) {
        let [ax, ay] = pts[q];
        const [bx, by] = pts[q + 1], dx = bx > ax ? 1 : 0, dy = by > ay ? 1 : 0;
        if (!dx && !dy) continue;
        for (let guard = 0; guard < 400; guard++) {
          const L = leafAt(Math.floor(ax + dx * 1e-7), Math.floor(ay + dy * 1e-7));
          const ex = dx ? Math.min(bx, L.x1) : ax, ey = dy ? Math.min(by, L.y1) : ay;
          spans.push({ blk: blockOf(L), a: [ax, ay], b: [ex, ey], l0: len, l1: len + (ex - ax) + (ey - ay) });
          len += ex - ax + (ey - ay);
          if (ex === bx && ey === by) break;
          ax = ex; ay = ey;
        }
      }
      if (!spans.length || len < 0.5) continue;
      const nm = Math.floor(rk(50) * 3), marks = [];
      for (let q = 0; q < nm; q++) marks.push({ u: lerp(0.15, 0.9, rk(51 + q)), blue: rk(55 + q) < 0.35 });
      wires.push({ spans, len, end, marks, sig: lerp(0.25, 0.75, rk(60)) });
    }
    return { V, blocks, wires, backY, frontY, leafAt, blockOf };
  }

  /* ---- shapes -------------------------------------------------------------------------- */
  // Two circles run together: each round its far side, joined on either side by a curve of radius rf touching
  // both (so a waist), or apart when they stand too far off for it (the waist pinched off).
  function bellPath(ctx, A, B, rf) {
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
    const circ = (c) => { ctx.moveTo(c.x + c.r, c.y); ctx.arc(c.x, c.y, c.r, 0, TAU); };
    if (d <= Math.abs(A.r - B.r) + 1e-9) { circ(A.r >= B.r ? A : B); return; }
    const a = A.r + rf, b = B.r + rf;
    if (d >= a + b - 1e-9) { circ(A); circ(B); return; }
    const xf = (a * a - b * b + d * d) / (2 * d), yf2 = a * a - xf * xf;
    if (yf2 <= rf * rf) { circ(A); circ(B); return; }
    const yf = Math.sqrt(yf2), ux = dx / d, uy = dy / d, nx = -uy, ny = ux;
    const Fp = { x: A.x + xf * ux + yf * nx, y: A.y + xf * uy + yf * ny }, Fm = { x: A.x + xf * ux - yf * nx, y: A.y + xf * uy - yf * ny };
    const th = Math.atan2(uy, ux), phA = Math.atan2(yf, xf), phB = Math.atan2(yf, d - xf);
    ctx.moveTo(A.x + A.r * Math.cos(th + phA), A.y + A.r * Math.sin(th + phA));
    ctx.arc(A.x, A.y, A.r, th + phA, th - phA + TAU, false);
    arcShort(ctx, Fm, rf, Math.atan2(A.y - Fm.y, A.x - Fm.x), Math.atan2(B.y - Fm.y, B.x - Fm.x));
    ctx.arc(B.x, B.y, B.r, th - Math.PI + phB, th + Math.PI - phB, false);
    arcShort(ctx, Fp, rf, Math.atan2(B.y - Fp.y, B.x - Fp.x), Math.atan2(A.y - Fp.y, A.x - Fp.x));
    ctx.closePath();
  }
  function arcShort(ctx, c, r, a1, a2) {
    let dl = a2 - a1;
    while (dl > Math.PI) dl -= TAU;
    while (dl < -Math.PI) dl += TAU;
    ctx.arc(c.x, c.y, r, a1, a1 + dl, dl < 0);
  }
  // a flower lying flat (in the plan): four round petals, or two lobes run together
  function flowerPath(ctx, f) {
    const { x, y, R } = f;
    if (f.kind === 0) {
      const pr = 0.36 * R, pd = 0.56 * R;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { ctx.moveTo(x + dx * pd + pr, y + dy * pd); ctx.arc(x + dx * pd, y + dy * pd, pr, 0, TAU); }
      ctx.moveTo(x + 0.42 * R, y);
      ctx.arc(x, y, 0.42 * R, 0, TAU);
    } else {
      const r = 0.42 * R, o = 0.5 * R;
      bellPath(ctx, { x: f.ax ? x : x - o, y: f.ax ? y - o : y, r }, { x: f.ax ? x : x + o, y: f.ax ? y + o : y, r }, 0.5 * r);
    }
  }

  /* ---- the grain ------------------------------------------------------------------------- */
  // A tile of grain (-1..1): fine noise and soft blotches; and a tile of specks (0..1).
  const TB = 8, TS = 1 << TB, TM = TS - 1;
  let tiles = null;
  function grainTiles() {
    if (tiles) return tiles;
    const N = TS * TS, F = new Float32Array(N), Mo = new Float32Array(N), G = new Float32Array(N), P = new Float32Array(N);
    for (let i = 0; i < N; i++) { F[i] = hash(i, 0xb1a, 3, 1) * 2 - 1; Mo[i] = hash(i, 0xb1b, 5, 2) * 2 - 1; }
    const tmp = new Float32Array(N), r = 3; // (the blotches: the noise smoothed over a few cells, wrapping round the tile)
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? tmp : Mo, dst = pass ? Mo : tmp;
      for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
        let sm = 0;
        for (let k = -r; k <= r; k++) sm += pass ? src[(((y + k) & TM) << TB) | x] : src[(y << TB) | ((x + k) & TM)];
        dst[(y << TB) | x] = sm / (2 * r + 1);
      }
    }
    let sd = 0;
    for (let i = 0; i < N; i++) sd += Mo[i] * Mo[i];
    sd = Math.sqrt(sd / N) || 1;
    for (let i = 0; i < N; i++) {
      G[i] = (1 - K.mottle) * F[i] + K.mottle * clamp(Mo[i] / (2.2 * sd), -1, 1);
      P[i] = hash(i, 0xb1c, 11, 3) < K.specks ? 0.55 + 0.45 * hash(i, 0xb1d, 13, 4) : 0;
    }
    tiles = { G, P };
    return tiles;
  }

  /* ---- drawing order ------------------------------------------------------------------- */
  // Blocks and the things on them, each a box in the world: drawn furthest first. Two that overlap on screen are
  // ordered by a plane between them (along x, y or height); if they are on both sides of each other's, they can't
  // overlap; if nothing parts them (a ball leaning over the next block), the nearer middle goes later.
  function order(items) {
    const n = items.length, adj = Array.from({ length: n }, () => []), indeg = new Int32Array(n), E = 1e-7;
    for (let i = 0; i < n; i++) {
      const A = items[i];
      for (let j = i + 1; j < n; j++) {
        const B = items[j];
        if (A.sx1 <= B.sx0 || B.sx1 <= A.sx0 || A.sy1 <= B.sy0 || B.sy1 <= A.sy0) continue;
        let v = 0, clash = false;
        const vote = (w) => { if (v === 0) v = w; else if (v !== w) clash = true; };
        if (A.x1 <= B.x0 + E) vote(1); else if (B.x1 <= A.x0 + E) vote(-1);
        if (A.y1 <= B.y0 + E) vote(1); else if (B.y1 <= A.y0 + E) vote(-1);
        if (A.z1 <= B.z0 + E) vote(1); else if (B.z1 <= A.z0 + E) vote(-1);
        if (clash) continue;
        if (v === 0) v = A.depth <= B.depth ? 1 : -1;
        if (v > 0) { adj[i].push(j); indeg[j]++; } else { adj[j].push(i); indeg[i]++; }
      }
    }
    const out = [], done = new Uint8Array(n);
    for (let k = 0; k < n; k++) {
      let best = -1;
      for (let i = 0; i < n; i++) if (!done[i] && indeg[i] === 0 && (best < 0 || items[i].depth < items[best].depth)) best = i;
      if (best < 0) for (let i = 0; i < n; i++) if (!done[i] && (best < 0 || items[i].depth < items[best].depth)) best = i; // (a loop: break it at its furthest)
      done[best] = 1;
      out.push(items[best]);
      for (const j of adj[best]) indeg[j]--;
    }
    return out;
  }

  /* ---- painting --------------------------------------------------------------------------- */
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, map, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const am = anim ? Math.max(0, anim.amount || 0) : 0, tt = ((t % 1) + 1) % 1;
    const cols = fit(colors), RGB = cols.map((c) => PL.color.hexToRgb(c));
    const css = (q) => `rgb(${Math.round(q[0])},${Math.round(q[1])},${Math.round(q[2])})`;
    const mixRGB = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    const C = cols, FOOT = RGB.map((c) => css(mixRGB(c, RGB[INK], K.footDark)));
    const lum = (c) => (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
    const SHADE = RGB.map((c) => css(lum(c) > 0.72 ? mixRGB(c, RGB[RIGHT], 0.38) : mixRGB(c, RGB[BLOB], 0.42))); // (a tile's shadow on each ink)
    const R = { x0: mx, y0: my, x1: mx + cw * ms, y1: my + ch * ms };
    const plan = planOf(W, H, seed, p, R), V = plan.V, s = V.s, U = V.U;
    const mis = clamp01(num(p.misprint, DEF.misprint) / 100), tilesPer = clamp(Math.round(num(p.tiles, DEF.tiles)), 1, 8), mesh = clamp(Math.round(num(p.mesh, DEF.mesh)), 1, 16);
    // the motion: a block's height, a blob's gaps, a figure's lean (0 at the loop's start and at Motion 0)
    const swing = (psi) => Math.sin(TAU * tt + psi) - Math.sin(psi);
    const hOf = (b) => b.h * Math.exp(K.rise * am * swing(b.psi));
    const laps = am > 0 ? Math.max(1, Math.round(am)) : 0;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    if (!transparent) { ctx.fillStyle = C[PAPER]; ctx.fillRect(0, 0, cw, ch); }
    ctx.setTransform(1 / ms, 0, 0, 1 / ms, -mx / ms, -my / ms); // (from here on, in the frame's units)
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // the items: the blocks and the things on them, as boxes, with what of them shows on screen
    const items = [];
    const box = (it, x0, y0, x1, y1, z0, z1, pad = 0) => {
      it.x0 = x0; it.y0 = y0; it.x1 = x1; it.y1 = y1; it.z0 = z0; it.z1 = z1;
      it.sx0 = PX(V, x0, y1) - pad; it.sx1 = PX(V, x1, y0) + pad; it.sy0 = PY(V, x0, y0, z1) - pad; it.sy1 = PY(V, x1, y1, z0) + pad;
      it.depth = depthOf(V, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      if (it.sx1 >= R.x0 && it.sx0 <= R.x1 && it.sy1 >= R.y0 && it.sy0 <= R.y1) items.push(it);
    };
    const rimPad = (K.rim * mis + 0.1) * s;
    for (const b of plan.blocks) {
      const h = (b.ht = hOf(b));
      box({ type: 'blk', b }, b.x0, b.y0, b.x1, b.y1, 0, h, K.edge * s);
      for (const th of b.things) {
        if (th.type === 'blob') {
          const balls = blobBalls(th, h);
          th.now = balls;
          let a0 = Infinity, a1 = -Infinity, rm = 0;
          for (const q of balls) { a0 = Math.min(a0, q.a - q.r); a1 = Math.max(a1, q.a + q.r); rm = Math.max(rm, q.r); }
          if (th.ax) box(th, th.across - rm, a0, th.across + rm, a1, h, h + 2 * rm, rimPad);
          else box(th, a0, th.across - rm, a1, th.across + rm, h, h + 2 * rm, rimPad);
        } else if (th.type === 'pins') {
          const e = th.sep / 2 + th.rp;
          if (th.ax) box(th, th.across - e, th.a0, th.across + e, th.a1, h, h + 2 * th.rp, rimPad);
          else box(th, th.a0, th.across - e, th.a1, th.across + e, h, h + 2 * th.rp, rimPad);
        } else if (th.type === 'fig') {
          const lean = K.sway * am * swing(th.psi), lx = Math.sin(lean) * th.H;
          th.lx = lx;
          box(th, th.x - th.r - Math.max(0, -lx), th.y - th.r, th.x + th.r + Math.max(0, lx), th.y + th.r, h, h + th.H, 1.6 * th.r * s);
        } else {
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, rm = 0;
          for (const q of th.dots) { x0 = Math.min(x0, q.x - q.r); y0 = Math.min(y0, q.y - q.r); x1 = Math.max(x1, q.x + q.r); y1 = Math.max(y1, q.y + q.r); rm = Math.max(rm, q.r); }
          box(th, x0, y0, x1, y1, h, h + 2 * rm, 0.05 * s);
        }
      }
    }
    // the wires, cut into the stretches over each block (each drawn with its block), with their marks and signals
    const onB = new Map(), onBlock = (b) => { let o = onB.get(b); if (!o) onB.set(b, (o = { pieces: [], dots: [], marks: [] })); return o; };
    const H3 = (b) => (b.inPlan ? b.ht : hOf(b));
    for (const wr of plan.wires) {
      let cur = null;
      for (const sp of wr.spans) {
        const h = H3(sp.blk);
        if (!cur || cur.blk !== sp.blk) {
          if (cur) cur.pts.push([sp.a[0], sp.a[1], h]); // (the step up or down to the next block, drawn with this one)
          cur = { blk: sp.blk, pts: [[sp.a[0], sp.a[1], h]] };
          onBlock(sp.blk).pieces.push(cur);
        }
        cur.pts.push([sp.b[0], sp.b[1], h]);
      }
      const last = wr.spans[wr.spans.length - 1], first = wr.spans[0];
      if (wr.end === 'edge') cur.pts.push([last.b[0], last.b[1], 0]);
      else onBlock(last.blk).marks.push({ x: last.b[0], y: last.b[1], blue: false, k: 1.25 }); // (a wire that runs out ends in a square)
      onBlock(first.blk).dots.push([first.a[0], first.a[1]]);
      const at = (u) => { // the point a share u along the wire's length, and the block it is on
        const l = u * wr.len;
        for (const sp of wr.spans) if (l <= sp.l1 || sp === last) { const k = sp.l1 > sp.l0 ? clamp01((l - sp.l0) / (sp.l1 - sp.l0)) : 0; return { blk: sp.blk, x: lerp(sp.a[0], sp.b[0], k), y: lerp(sp.a[1], sp.b[1], k) }; }
        return null;
      };
      for (const m of wr.marks) { const q = at(m.u); if (q) onBlock(q.blk).marks.push({ x: q.x, y: q.y, blue: m.blue, k: 1 }); }
      const u = (((wr.sig + laps * tt) % 1) + 1) % 1, q = at(u);
      if (q) onBlock(q.blk).marks.push({ x: q.x, y: q.y, blue: true, k: clamp01(Math.min(u, 1 - u) / 0.06) });
    }

    // draw them, furthest first
    let nBlocks = 0, nBlobs = 0;
    for (const it of order(items)) {
      if (it.type === 'blk') { drawBlock(it.b); nBlocks++; }
      else if (it.type === 'blob') { drawBlob(it); nBlobs++; }
      else if (it.type === 'pins') drawPins(it);
      else if (it.type === 'fig') drawFigure(it);
      else drawDots(it);
    }

    function P(x, y, z) { return [PX(V, x, y), PY(V, x, y, z)]; }
    function poly(pts, fill) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    function drawBlock(b) {
      const { x0, y0, x1, y1 } = b, h = b.ht, fz = Math.min(h, K.foot);
      // the sides (facing +y on the left, +x on the right), darker at their feet
      poly([P(x0, y1, 0), P(x1, y1, 0), P(x1, y1, h), P(x0, y1, h)], C[b.left]);
      poly([P(x1, y1, 0), P(x1, y0, 0), P(x1, y0, h), P(x1, y1, h)], C[b.right]);
      poly([P(x0, y1, 0), P(x1, y1, 0), P(x1, y1, fz), P(x0, y1, fz)], FOOT[b.left]);
      poly([P(x1, y1, 0), P(x1, y0, 0), P(x1, y0, fz), P(x1, y1, fz)], FOOT[b.right]);
      drawTop(b, h);
      // light edges round the top and up the front corner
      ctx.strokeStyle = C[LIGHT];
      ctx.lineWidth = K.edge * s;
      const q = [P(x0, y0, h), P(x1, y0, h), P(x1, y1, h), P(x0, y1, h)];
      ctx.beginPath();
      ctx.moveTo(q[0][0], q[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]);
      ctx.closePath();
      ctx.moveTo(q[2][0], q[2][1]);
      const f0 = P(x1, y1, 0);
      ctx.lineTo(f0[0], f0[1]);
      ctx.stroke();
      const wb = onB.get(b);
      if (wb) drawWires(wb, h);
    }
    function drawTop(b, h) {
      const { x0, y0, x1, y1 } = b, T = b.top;
      ctx.save();
      ctx.transform(s * V.ca, s * V.sa * V.se, -s * V.sa, s * V.ca * V.se, V.ox, V.oy - s * h * V.ce); // (the plan, at the top's height)
      ctx.fillStyle = C[T.base];
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      const q = 1 / tilesPer, te = K.tileEdge;
      // tiles on the cell grid: fn(i, j) gives a tile's ink (or -1: the top's own)
      const tiled = (fn) => {
        const i0 = Math.floor(x0 / q), i1 = Math.ceil(x1 / q), j0 = Math.floor(y0 / q), j1 = Math.ceil(y1 / q);
        const by = new Map();
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
          const c = fn(i, j);
          if (c < 0) continue;
          const ax = Math.max(x0, i * q), bx = Math.min(x1, (i + 1) * q), ay = Math.max(y0, j * q), byy = Math.min(y1, (j + 1) * q);
          if (bx <= ax || byy <= ay) continue;
          if (!by.has(c)) by.set(c, []);
          by.get(c).push([ax, ay, bx, byy]);
        }
        // (each tile as if laid on the top: its shadow along its right-facing edges, on what is round it, ...)
        ctx.beginPath();
        for (const rs of by.values()) for (const [ax, ay, bx, byy] of rs) {
          if (ay > y0 + 1e-9) ctx.rect(ax, ay - te, bx - ax, te);
          if (bx < x1 - 1e-9) ctx.rect(bx, ay, Math.min(te, x1 - bx), byy - ay);
        }
        ctx.fillStyle = SHADE[T.base];
        ctx.fill();
        for (const [c, rs] of by) {
          ctx.beginPath();
          for (const r of rs) ctx.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
          ctx.fillStyle = C[c];
          ctx.fill();
        }
        ctx.beginPath(); // (... and a light line along its left-facing ones)
        for (const rs of by.values()) for (const [ax, ay, bx, byy] of rs) {
          if (ax > x0 + 1e-9) ctx.rect(ax, ay, Math.min(te, bx - ax), byy - ay);
          if (byy < y1 - 1e-9) ctx.rect(ax, byy - Math.min(te, byy - ay), bx - ax, Math.min(te, byy - ay));
        }
        ctx.fillStyle = C[LIGHT];
        ctx.fill();
      };
      if (T.kind === 'checker') tiled((i, j) => ((i + j) & 1 ? T.c2 : -1));
      else if (T.kind === 'steps') tiled((i, j) => { const k = Math.floor((T.sgn * i + j) / T.w), m = T.three ? 3 : 2, c = ((k % m) + m) % m; return c === 0 ? -1 : c === 1 ? T.c2 : T.c3; });
      else if (T.kind === 'patch') tiled((i, j) => { const u = hash(T.salt, i, j, 0x9a7); return u < 0.45 ? -1 : u < 0.8 ? T.c2 : T.c3; });
      else if (T.kind === 'stripes') {
        ctx.beginPath();
        const per = q, sw = 0.45 * q; // (stripes a little under half a tile wide, one to a tile)
        if (T.dir === 0) for (let k = Math.floor(y0 / per); k * per < y1; k++) { const v = k * per + 0.3 * q, a = Math.max(y0, v), e = Math.min(y1, v + sw); if (e > a) ctx.rect(x0, a, x1 - x0, e - a); }
        else for (let k = Math.floor(x0 / per); k * per < x1; k++) { const v = k * per + 0.3 * q, a = Math.max(x0, v), e = Math.min(x1, v + sw); if (e > a) ctx.rect(a, y0, e - a, y1 - y0); }
        ctx.fillStyle = C[T.c2];
        ctx.fill();
      } else if (T.kind === 'grid') {
        // lines across the top both ways, each with a dark edge on one side and a light one on the other
        const g = 1 / (T.fine ? mesh : Math.max(1, Math.round(mesh / 2))), lw = g * (T.fine ? 0.16 : 0.07);
        const lines = (o0, o1, fill) => {
          ctx.beginPath();
          for (let k = Math.ceil(x0 / g - 1e-9); k * g < x1; k++) { const v = k * g, a = Math.max(x0, v + o0 * lw), e = Math.min(x1, v + o1 * lw); if (e > a) ctx.rect(a, y0, e - a, y1 - y0); }
          for (let k = Math.ceil(y0 / g - 1e-9); k * g < y1; k++) { const v = k * g, a = Math.max(y0, v + o0 * lw), e = Math.min(y1, v + o1 * lw); if (e > a) ctx.rect(x0, a, x1 - x0, e - a); }
          ctx.fillStyle = fill;
          ctx.fill();
        };
        lines(-1, -0.5, css(mixRGB(RGB[BLOB], RGB[T.base], 0.25)));
        lines(0.5, 0.9, C[LIGHT]);
        lines(-0.5, 0.5, C[T.c2]);
      }
      // flowers lying on it, a little off their pale underprint
      if (b.flowers.length) {
        const off = K.rim * mis;
        ctx.beginPath();
        for (const f of b.flowers) flowerPath(ctx, { ...f, x: f.x - off, y: f.y + off * 1.2, R: f.R * 1.04 });
        ctx.fillStyle = C[LIGHT];
        ctx.fill();
        for (const f of b.flowers) { ctx.beginPath(); flowerPath(ctx, f); ctx.fillStyle = C[f.col]; ctx.fill(); }
      }
      ctx.restore();
    }
    function roundLine(pts, rad) { // a polyline with round bends
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i], [cx, cy] = pts[i + 1];
        const r = Math.min(rad, 0.45 * Math.hypot(bx - ax, by - ay), 0.45 * Math.hypot(cx - bx, cy - by));
        if (r > 1e-6) ctx.arcTo(bx, by, cx, cy, r); else ctx.lineTo(bx, by);
      }
      const e = pts[pts.length - 1];
      ctx.lineTo(e[0], e[1]);
    }
    function drawWires(W3, h) {
      ctx.strokeStyle = C[INK];
      ctx.lineWidth = K.wire * s;
      ctx.beginPath();
      for (const pc of W3.pieces) {
        const pts = [];
        for (const [x, y, z] of pc.pts) { const q = P(x, y, z), l = pts[pts.length - 1]; if (!l || Math.abs(l[0] - q[0]) + Math.abs(l[1] - q[1]) > 1e-6) pts.push(q); }
        if (pts.length >= 2) roundLine(pts, K.bend * s);
      }
      ctx.stroke();
      ctx.fillStyle = C[INK];
      for (const [x, y] of W3.dots) { const c = P(x, y, h + K.termDot); ctx.beginPath(); ctx.arc(c[0], c[1], K.termDot * s, 0, TAU); ctx.fill(); }
      for (const m of W3.marks) {
        const c = P(m.x, m.y, h), e = K.mark * s * m.k * (m.blue ? 1.1 : 1);
        if (e <= 0) continue;
        ctx.fillStyle = m.blue ? C[BLOB] : C[INK];
        ctx.fillRect(c[0] - e / 2, c[1] - e / 2, e, e);
      }
    }
    // a blob's balls now: the gaps between them swing open and shut
    function blobBalls(th, h) {
      const out = [];
      let shift = 0;
      for (let k = 0; k < th.balls.length; k++) {
        const q = th.balls[k];
        if (k > 0) shift += K.drift * am * Math.min(q.r, th.balls[k - 1].r) * swing(th.psi + 1.7 * k);
        out.push({ a: q.a + shift, r: q.r, z: h + q.r });
      }
      const mid = (out[0].a - th.balls[0].a + shift) / 2; // (it drifts about its middle)
      for (const q of out) q.a -= mid;
      return out;
    }
    function blobPath(th, dx = 0, dy = 0, grow = 0) {
      const sc = th.now.map((q) => { const c = th.ax ? P(th.across, q.a, q.z) : P(q.a, th.across, q.z); return { x: c[0] + dx, y: c[1] + dy, r: q.r * s + grow }; });
      ctx.beginPath();
      for (let k = 0; k + 1 < sc.length; k++) bellPath(ctx, sc[k], sc[k + 1], K.fillet * Math.min(sc[k].r, sc[k + 1].r));
    }
    function drawBlob(th) {
      const o = K.rim * mis * s;
      if (o > 0) { blobPath(th, -0.75 * o, 0.55 * o, 0.45 * o); ctx.fillStyle = C[LIGHT]; ctx.fill(); }
      blobPath(th);
      ctx.fillStyle = C[BLOB];
      ctx.fill();
    }
    function drawPins(th) {
      const h = th.blk.ht, z = h + th.rp, w = 2 * th.rp * s;
      const A = th.ax ? P(th.across, th.a0, z) : P(th.a0, th.across, z), B = th.ax ? P(th.across, th.a1, z) : P(th.a1, th.across, z);
      const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, nx = (-(B[1] - A[1]) / L) * th.sep * s * 0.5, ny = ((B[0] - A[0]) / L) * th.sep * s * 0.5;
      const ends = [-1, 1].map((sg) => [[A[0] + sg * nx, A[1] + sg * ny], [B[0] + sg * nx, B[1] + sg * ny]]);
      const cap = (a, b, dx, dy, width, fill) => { ctx.beginPath(); ctx.moveTo(a[0] + dx, a[1] + dy); ctx.lineTo(b[0] + dx, b[1] + dy); ctx.lineWidth = width; ctx.strokeStyle = fill; ctx.stroke(); };
      const sh = css(mixRGB(RGB[INK], RGB[BLOB], 0.3));
      for (const [a, b] of ends) cap(a, b, -0.3 * w, 0.42 * w, w, sh);
      for (const [a, b] of ends) cap(a, b, 0, 0, w, C[BLOB]);
      for (const [a, b] of ends) { // a rivet near the far end
        const e = th.rivet ? b : a, f = th.rivet ? a : b, L = Math.hypot(f[0] - e[0], f[1] - e[1]) || 1, k = (0.55 * w) / L;
        const cx = e[0] + (f[0] - e[0]) * k, cy = e[1] + (f[1] - e[1]) * k;
        ctx.beginPath(); ctx.arc(cx, cy, 0.3 * w, 0, TAU); ctx.fillStyle = css(mixRGB(RGB[LIGHT], RGB[INK], 0.28)); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + 0.05 * w, cy - 0.05 * w, 0.24 * w, 0, TAU); ctx.fillStyle = C[LIGHT]; ctx.fill();
      }
    }
    function drawFigure(th) {
      const h = th.blk.ht, w = 2 * th.r * s, b = P(th.x, th.y, h + th.r * 0.8), tp = P(th.x + th.lx, th.y, h + th.H - th.r);
      const at = (k, dx) => [lerp(b[0], tp[0], k) + dx, lerp(b[1], tp[1], k)];
      ctx.strokeStyle = C[INK];
      // a roll leaning a little one way, and a shorter one over its upper part leaning the other
      const sx = th.side * 0.42 * w, p0 = at(0, 0.12 * sx), p1 = at(0.86, -0.18 * sx), q0 = at(0.34, sx * 1.05), q1 = at(1, sx * 0.55);
      ctx.lineWidth = w * 0.9;
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.stroke();
    }
    function drawDots(th) {
      const h = th.blk.ht;
      ctx.fillStyle = C[INK];
      for (const q of th.dots) { const c = P(q.x, q.y, h + q.r); ctx.beginPath(); ctx.arc(c[0], c[1], q.r * s, 0, TAU); ctx.fill(); }
    }
    ctx.restore();

    // the print: the paper's streaks and the smudged shadow under the island, then grain over everything
    const grain = clamp01(num(p.grain, DEF.grain) / 100), fade = clamp01(num(p.fade, DEF.fade) / 100);
    if (grain > 0 || fade > 0 || !transparent) {
      const img = ctx.getImageData(0, 0, cw, ch), d8 = img.data;
      // per column: the island's lowest edge there (in the frame), and the side it is the foot of
      const bot = new Float64Array(cw).fill(-Infinity), tint = new Int8Array(cw).fill(-1);
      for (const b of plan.blocks) {
        const Xa = PX(V, b.x0, b.y1), Xm = PX(V, b.x1, b.y1), Xb = PX(V, b.x1, b.y0), Ya = PY(V, b.x0, b.y1, 0), Ym = PY(V, b.x1, b.y1, 0), Yb = PY(V, b.x1, b.y0, 0);
        const p0 = Math.max(0, Math.ceil((Xa - mx) / ms - 0.5)), p1 = Math.min(cw - 1, Math.floor((Xb - mx) / ms - 0.5));
        for (let px = p0; px <= p1; px++) {
          const fx = mx + (px + 0.5) * ms, left = fx <= Xm;
          const y = left ? Ya + ((Ym - Ya) * (fx - Xa)) / Math.max(1e-9, Xm - Xa) : Ym + ((Yb - Ym) * (fx - Xm)) / Math.max(1e-9, Xb - Xm);
          if (y > bot[px]) { bot[px] = y; tint[px] = left ? b.left : b.right; }
        }
      }
      const sk = new Float32Array(cw), so = new Float32Array(cw), pst = new Float32Array(cw);
      for (let px = 0; px < cw; px++) {
        const fx = mx + (px + 0.5) * ms;
        const n = 0.55 * vn(fx / (K.streak[0] * U), seed, 91) + 0.45 * vn(fx / (K.streak[1] * U), seed, 92), e = clamp01((n - 0.3) / 0.5);
        sk[px] = 0.18 + 0.82 * e * e * (3 - 2 * e);
        so[px] = 6.3 * vn(fx / (0.012 * U), seed, 94);
        pst[px] = (vn(fx / (0.0025 * U), seed, 95) - 0.5) * 2 * K.paper + (vn(fx / (0.04 * U), seed, 96) - 0.5) * K.paper;
      }
      const PA = RGB[PAPER], SHADE = mixRGB(PA, RGB[INK], 0.62), Lfade = K.fadeLen * U, Ltint = K.tint[0] * U;
      const cellPx = Math.max(cw, ch) / K.grainAt, T = grainTiles(), gs = Math.max(1, Math.round(cellPx)), fine = Math.min(1, cellPx);
      const gox = (hash(seed, 0x6b4, 1, 1) * TS) | 0, goy = (hash(seed, 0x6b4, 2, 1) * TS) | 0;
      const gAmp = K.noise * grain * fine, spk = K.speck * grain * fine, LI = RGB[LIGHT], DK = mixRGB(RGB[INK], RGB[PAPER], 0.35);
      for (let py = 0; py < ch; py++) {
        const fy = my + (py + 0.5) * ms, gRow = ((((py / gs) | 0) + goy) & TM) << TB;
        for (let px = 0; px < cw; px++) {
          const o = (py * cw + px) << 2;
          let r = d8[o], g = d8[o + 1], bl = d8[o + 2], a = d8[o + 3];
          // on the paper (what shows of it): its streaks, and the shadow below the island
          const wp = transparent ? 1 - a / 255 : clamp01(1 - (Math.abs(r - PA[0]) + Math.abs(g - PA[1]) + Math.abs(bl - PA[2])) / 36);
          if (wp > 0) {
            if (!transparent) { const v = pst[px] * wp; r += v; g += v; bl += v; }
            const dd = fy - bot[px];
            if (fade > 0 && dd > 0) {
              const sh = fade * K.fadeDark * Math.exp(-dd / (Lfade * (0.5 + sk[px]))) * sk[px] * (0.6 + 0.8 * (vn(fy / (0.03 * U) + so[px], seed, 93) - 0.5)) * wp;
              const tn = tint[px] >= 0 ? fade * K.tint[1] * Math.exp(-dd / Ltint) * wp : 0;
              if (transparent) {
                const A = clamp01(sh + tn) * wp, TC = tint[px] >= 0 ? RGB[tint[px]] : SHADE, k = sh + tn > 0 ? tn / (sh + tn) : 0;
                if (A > 0) { r = SHADE[0] + (TC[0] - SHADE[0]) * k; g = SHADE[1] + (TC[1] - SHADE[1]) * k; bl = SHADE[2] + (TC[2] - SHADE[2]) * k; a = Math.max(a, A * 255); }
              } else {
                r += (SHADE[0] - r) * sh; g += (SHADE[1] - g) * sh; bl += (SHADE[2] - bl) * sh;
                if (tn > 0) { const TC = RGB[tint[px]]; r += (TC[0] - r) * tn; g += (TC[1] - g) * tn; bl += (TC[2] - bl) * tn; }
              }
            }
          }
          // the grain: noise and blotches, and specks of the light (or the ink, on pale colors)
          if (grain > 0 && a > 0) {
            const ti = gRow | ((((px / gs) | 0) + gox) & TM), lu = (0.3 * r + 0.59 * g + 0.11 * bl) * (1 / 255), sp = T.P[ti];
            const gv = T.G[ti] * gAmp * (1 - K.pale * lu);
            r += gv; g += gv; bl += gv;
            if (sp > 0) {
              const Z = lu < 0.78 ? LI : DK, k = sp * spk;
              r += (Z[0] - r) * k; g += (Z[1] - g) * k; bl += (Z[2] - bl) * k;
            }
          }
          d8[o] = r < 0 ? 0 : r > 255 ? 255 : r; d8[o + 1] = g < 0 ? 0 : g > 255 ? 255 : g; d8[o + 2] = bl < 0 ? 0 : bl > 255 ? 255 : bl; d8[o + 3] = a;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    return { status: `${nBlocks} block${nBlocks === 1 ? '' : 's'} · ${nBlobs} blob${nBlobs === 1 ? '' : 's'}` };
  }

  PL.tools.register({
    id: 'block',
    name: 'Block',
    kind: 'Pop art',
    tagline: 'Island of blocks',
    about: 'An island of blocks seen from above at a slant, their tops tiled in checkerboards, steps, grids and stripes of bright inks, with blobs, pins, figures and wires across them, printed with a grain on tinted paper. In the animation the blocks rise and sink in a wave, the blobs pull apart and run back together, and signals run along the wires.',
    raster: true,
    stillGrain: true, // print grain sits in the paper: it holds still while the blocks rise and sink
    inks: {
      min: 9, max: 9, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the paper and the ink
      rotateFrom: 3, // Rotate turns the bright inks round (the paper, the ink and the light stay)
      hint: 'The paper, the ink (wires, dots, figures), the light (edges and underprints), three tile inks for the tops (the first also on right sides, the third on left sides), the blobs (also pins and left sides), then the left and right sides.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How far the blocks rise and sink and the blobs drift apart over the loop; signals run along the wires (0: still)',
    defaults: {
      palette: 'Poppy', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      fx: {},
    },
    paint,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _plan: planOf,
    _view: viewOf,
  });
})();
