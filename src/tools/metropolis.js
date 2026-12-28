/* ==========================================================================
   tools/metropolis.js — Metropolis: an endless city of boxes seen from above, two ways (vector shapes).

   View: Perspective, the city seen steeply from above with its boxes in the
   paper and the ink, or Isometric, the city at the isometric angle with its
   buildings in bold accents. Each view has settings of its own; the colors
   are the same for both: the paper, the ink, then the accents.

   Perspective
   1. City: an endless city on a grid of cells, cut into blocks and the
      blocks into lots, gathered in districts: towers (Towers: how much of
      the city), rows of thin columns (Columns), and low blocks (the rest).
      A tower stands over a big part of its lot with low boxes round it,
      now and then with a column of boxes up one side; columns stand a cell
      deep, most of them tall, some short with a box on top; low blocks are
      cubes about as tall as wide, one to a cell (now and then with a slab
      or a smaller cube on top), or stacks of boxes piled on one another.
      Stacks: how many boxes pile up and stick out from the buildings'
      sides. Height: how tall the tallest towers get, as a share of how high
      the city is seen from; Gaps: how far apart the boxes stand (and how
      far in a box sits on the one below).
   2. View: from above in perspective. Tilt: from looking straight down
      toward the horizon; Turn: the city's grid about the upright; Roll: the
      frame about the way you look; Lens: how wide the view is. Cells: about
      how many cells span the frame's short side on the ground in its middle
      (so how high you look down from).
   3. Color: each box in the paper or the ink (Ink: about the share in the
      ink; some districts lean one way or the other, the tall columns toward
      the paper), or now and then in an accent (Accents, with three inks or
      more); a box in the paper is drawn round in the ink, the others in the
      paper. Color by: each box its own ink, or each building one.
   4. Lines: round every box, and along the edges between its faces (Inner
      lines: how much of those is drawn, out from the corner nearest you).
      Width: how thick.
   5. Animation (Motion): Pulse: towers here and there rise (or now and
      then sink) and settle back, each at its own time, gliding up and down
      over a few seconds, the low ones further for their size, the tall
      ones less. Rise: a swell sweeps slowly across the city into the
      distance, the buildings rising as it passes, then the city rests a
      moment before the next one. The view holds still.
      Speed: how many times a loop each tower moves, or the swell sweeps
      across. Seamless; each loop starts from the still frame.
   The boxes are drawn back to front: of any two that overlap on screen, the
   one a plane between them shows to be further from the eye goes first;
   then the boxes that never overlap draw together, a layer per ink, level
   after level.

   Isometric
   1. City: an endless city seen from above at the isometric angle (the
      ground's two axes 30° either side of the horizontal, heights straight
      up), on a grid of cells. Cells sets how many cells fit across the
      frame's short side. The ground is cut into zones; some are laid out
      in rows of one building repeated (Rows: how many), the rest cut into
      districts (District size), each built its own way: downtown towers,
      tallest toward the peaks of the city's skyline (Towers: how much of
      the city), low blocks, clusters of small blocks, now and then a plaza.
      Streets opens ground between the districts. A district is cut again
      into lots, one building on each, set back from the lot's edges now and
      then (Density: how tightly they fill their lots).
   2. Buildings: boxes, the tall ones often stepping back once or twice near
      the top (Setbacks), some with a small box or two on the roof (Roofs).
      Height sets how tall the tallest towers get (in cells); the rest of the
      city scales with it.
   3. Color: the buildings in the paper (and the ground between them), the
      outlines in the ink, then the accents. Color sets the share of
      buildings in the accents, Clusters how much they gather in blobs that
      pay no heed to the districts' edges (some districts keep to two or
      three accents of their own). Faces gives each face of a colored
      building an accent of its own (Mixed) or one accent to all of them
      (Solid); Accents sets how many of the accent inks the city uses; Shade
      darkens the buildings' sides with the ink.
   4. Lines: outlines round every building; Width sets how thick they are.
   5. Animation (Motion): the buildings rise and sink in a slow wave that
      sweeps across the city toward Angle (Lift: how far, 100 %: up to
      twice their height and down to half; Wave length: how many cells a
      wave spans; Variance: how differently the buildings move, each rising
      further or less than its neighbours and a little ahead of them or
      behind, with a second wave crossing the first). Speed: how many times
      a loop the wave sweeps across (1: each building rises and sinks once
      a loop); seamless. Frame 1 is the still frame.
   The buildings are drawn back to front: the lots come from cutting each
   piece of ground in two, again and again, so the half further back can
   always be drawn first; then the boxes that never overlap on screen are
   drawn together, a layer per ink, and what the boxes in front hide whole
   is left out.

   New variation picks one of the looks the style is made for, in either
   view (a city of towers, columns and cubes, giant towers seen close, low
   blocks; a downtown of towers, a city of districts, a colorful one, low
   blocks in solid colors, two tones) and varies it. Lengths are in cells;
   the cells go with the frame's short side, so another frame shape keeps
   the same city.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2, DEG = Math.PI / 180, SQ3 = Math.sqrt(3), C30 = SQ3 / 2, S30 = 0.5;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);
  const smooth = (x) => x * x * (3 - 2 * x);

  /* ---- colors ------------------------------------------------------------------------ */
  // The paper (the light boxes and plain buildings, and the ground), the ink (the dark boxes and the outlines), then
  // the accents. The first preset is the one the style opens on.
  const BASE = 0, LINES = 1, ACC = 2, PAPER = BASE, INK = LINES;
  const PALETTES = [
    { name: 'Riso', colors: ['#F1EBDD', '#2A2931', '#E5432F'] },
    { name: 'Sepia', colors: ['#EBE4D4', '#453428'] },
    { name: 'Terracotta', colors: ['#F0E4D3', '#36271F', '#C6533B', '#E3A14A', '#7A9D7E', '#2F4858', '#F1D29A', '#9A4838', '#5E8C9A'] },
    { name: 'Downtown', colors: ['#E5DFCE', '#1E1D20', '#EA653F', '#F8CC28', '#58C8EB', '#017661', '#F7C8B8', '#7A989C', '#745AA4', '#455B62', '#FD6456', '#F8B03E', '#9ACA9E', '#C6AB71'] },
    { name: 'Harbor', colors: ['#E8DCAE', '#0E1A22', '#652B32', '#152732', '#CC4A22', '#ECC365', '#78A2B8'] },
    { name: 'Pine', colors: ['#F1DBBC', '#2A251E', '#006647'] },
    { name: 'Sorbet', colors: ['#F8F2EA', '#3B3342', '#F49C98', '#FFD08A', '#9FD6C5', '#97BDF0', '#C6A3E6', '#F5E07A', '#EE89AE', '#B5D98F'] },
    { name: 'Pop', colors: ['#F3EFE6', '#1C1C1C', '#E2231A', '#1E5BBD', '#F7C21A'] },
    { name: 'Riso Pop', colors: ['#F4F0E7', '#1D2B5F', '#FF5E8E', '#2D4BC8', '#FFD43B', '#18A999', '#FF8C42'] },
    { name: 'Graphite', colors: ['#ECEBE7', '#262626'] },
    { name: 'Navy', colors: ['#E3E9F0', '#1D3557'] },
    { name: 'Moss', colors: ['#E8E6D3', '#33472E'] },
    { name: 'Plum', colors: ['#F1E5EB', '#4A2141'] },
    { name: 'Mint', colors: ['#DCF1E6', '#1D584A'] },
    { name: 'Blueprint', colors: ['#1E4F8F', '#E9F1FB', '#163A6B', '#5C8FD6', '#A8C8F0', '#F2F7FD'] },
    { name: 'Night', colors: ['#26232F', '#9C97B5', '#FF4F8B', '#3EE6E0', '#FFD23F', '#8A5CFF', '#3DDC84', '#FF8A3D'] },
    { name: 'Mono', colors: ['#EDEDEA', '#1C1C1C', '#2B2B2B', '#5E5E5A', '#8F8F8A', '#BDBDB8'] },
  ];
  const DEF = PALETTES[0].colors; // the default look's
  const roles = (n) => ['Paper', 'Ink', ...Array.from({ length: Math.max(0, n - ACC) }, (_, i) => (n - ACC === 1 ? 'Accent' : 'Accent ' + (i + 1)))].slice(0, Math.max(1, n));
  const spec = (n) => ({ ramp: 2, accents: Math.max(0, n - ACC) });

  // "New colors": a pale paper (now and then a dark one, with a pale ink) and a dark ink, then accents spread round
  // the hue circle: bold ones, pale ones and deep ones.
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), night = rng.chance(0.15);
    const base = night ? C.lch(rng.float(0.2, 0.27), rng.float(0.01, 0.04), h) : C.lch(rng.float(0.88, 0.94), rng.float(0.012, 0.045), h);
    const lines = night ? C.lch(rng.float(0.66, 0.78), rng.float(0.02, 0.05), h) : C.lch(rng.float(0.14, 0.24), rng.float(0.004, 0.03), h);
    const out = [base, lines], m = Math.max(0, n - ACC), h0 = rng.float(0, 360);
    for (let i = 0; i < m; i++) {
      const hue = h0 + i * 137.508 + rng.float(-14, 14), k = i % 4;
      const L = k === 3 ? rng.float(0.36, 0.5) : k === 2 ? rng.float(0.78, 0.88) : rng.float(0.6, 0.74);
      const ch = k === 3 ? rng.float(0.05, 0.11) : k === 2 ? rng.float(0.06, 0.12) : rng.float(0.13, 0.19);
      out.push(C.lch(L, ch, hue));
    }
    return out.slice(0, Math.max(1, n));
  }
  // + adds an accent that fits the ones there: in the widest gap round the hue circle between them, about as
  // light and as strong as they are on average; when they keep to one hue (or to greys), one more of it, in the
  // widest gap between their lightnesses
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (c.length <= ACC) return fit(c, ACC + 1);
    const acc = c.slice(ACC).map((x) => C.hexToLch(x)), mean = (k) => acc.reduce((s, a) => s + a[k], 0) / acc.length;
    const gap = (vals, wrap) => { // the middle of the widest gap between the values (round the circle when wrap)
      const v = vals.slice().sort((x, y) => x - y);
      let best = -1, at = v[0];
      for (let i = 0; i < v.length; i++) {
        const a = v[i], b = i + 1 < v.length ? v[i + 1] : wrap ? v[0] + wrap : Infinity;
        if (b !== Infinity && b - a > best) { best = b - a; at = a + (b - a) / 2; }
      }
      return wrap ? at % wrap : at;
    };
    const col = acc.filter((a) => a[1] > 0.03), rad = Math.PI / 180;
    const sx = col.reduce((s, a) => s + Math.cos(a[2] * rad), 0), sy = col.reduce((s, a) => s + Math.sin(a[2] * rad), 0);
    if (!col.length || Math.hypot(sx, sy) > 0.9 * col.length) {
      // one hue (or greys): its mean, at a new lightness
      const L = gap(acc.map((a) => a[0]).concat([0.2, 0.92]), 0);
      const hue = col.length ? Math.atan2(sy, sx) / rad : acc[0][2], ch = col.length ? col.reduce((s, a) => s + a[1], 0) / col.length : mean(1);
      c.push(C.lch(L, ch, hue));
    } else {
      const hue = gap(col.map((a) => a[2]), 360);
      c.push(C.lch(clamp(mean(0) + (c.length % 2 ? 0.07 : -0.07), 0.3, 0.9), Math.max(0.06, mean(1)), hue));
    }
    return c;
  }
  // n colors whatever came in: the default look's colors fill any roles that are missing
  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (c.length > n) return c.slice(0, n);
    while (c.length < Math.min(n, DEF.length)) c.push(DEF[c.length]);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const isIso = (p) => p.view === 'isometric', persp = (p) => !isIso(p), iso = isIso;
  const PARAMS = [
    seg('City', 'view', 'View', 'perspective', [['perspective', 'Perspective'], ['isometric', 'Isometric']], {
      hint: 'How the city is seen: steeply from above in perspective, its boxes in the paper or the ink (Perspective), or from above at the isometric angle, its buildings in bold accents (Isometric). Each has settings of its own' }),
    // Perspective
    S('City', 'pcells', 'Cells', 6, 32, 16, { when: persp, hint: 'About how many cells span the frame\'s short side on the ground in its middle (so how high you look down from)' }),
    S('City', 'pheight', 'Height', 10, 95, 43, { unit: '%', when: persp, hint: 'How tall the tallest towers get, as a share of how high you look down from' }),
    S('City', 'ptowers', 'Towers', 0, 100, 26, { unit: '%', when: persp, hint: 'How much of the city is towers (gathered in districts)' }),
    S('City', 'columns', 'Columns', 0, 100, 42, { unit: '%', when: persp, hint: 'How much of the city is rows of thin columns (the rest: stacks of boxes and low cubes)' }),
    S('City', 'stacks', 'Stacks', 0, 100, 48, { unit: '%', when: persp, hint: 'How many boxes pile up on one another and climb the towers\' sides' }),
    S('City', 'gaps', 'Gaps', 0, 100, 34, { unit: '%', when: persp, hint: 'How far apart the boxes stand, and how far in a box sits on the one below' }),
    // Isometric
    S('City', 'cells', 'Cells', 6, 80, 19, { when: iso, hint: 'How many cells fit across the frame\'s short side' }),
    S('City', 'height', 'Height', 2, 40, 5, { step: 0.5, when: iso, hint: 'How tall the tallest towers get (in cells); the rest of the city scales with it' }),
    S('City', 'district', 'District size', 4, 40, 12, { when: iso, hint: 'How big a district is (in cells): each is built its own way' }),
    S('City', 'towers', 'Towers', 0, 100, 5, { unit: '%', when: iso, hint: 'How much of the city is downtown towers, tallest toward the peaks of its skyline' }),
    S('City', 'rows', 'Rows', 0, 100, 61, { unit: '%', when: iso, hint: 'How much of the city is laid out in rows of one building repeated' }),
    S('City', 'density', 'Density', 40, 100, 99, { unit: '%', when: iso, hint: 'How tightly the buildings fill their lots (100 %: wall to wall)' }),
    S('City', 'streets', 'Streets', 0, 3, 0, { step: 0.25, when: iso, hint: 'How wide the streets between the districts are (in cells)' }),
    S('View', 'tilt', 'Tilt', 0, 70, 34, { unit: '°', when: persp, hint: 'How far the view tilts from looking straight down toward the horizon' }),
    S('View', 'turn', 'Turn', -45, 45, 35, { unit: '°', when: persp, hint: 'How far the city\'s grid is turned about the upright' }),
    S('View', 'roll', 'Roll', -45, 45, 19, { unit: '°', when: persp, hint: 'How far the frame is turned about the way you look' }),
    S('View', 'lens', 'Lens', 15, 90, 38, { unit: '°', when: persp, hint: 'How wide the view is across the frame\'s short side (wide: the boxes lean out more)' }),
    S('Buildings', 'setbacks', 'Setbacks', 0, 100, 12, { unit: '%', when: iso, hint: 'Share of the tall buildings that step back near the top' }),
    S('Buildings', 'roofs', 'Roofs', 0, 100, 100, { unit: '%', when: iso, hint: 'Share of the buildings with a small box or two on the roof' }),
    S('Color', 'ink', 'Ink', 0, 100, 48, { unit: '%', when: persp, hint: 'How many of the boxes are in the ink (the rest in the paper)' }),
    S('Color', 'paccents', 'Accents', 0, 100, 30, { unit: '%', when: persp, hint: 'How many of the boxes take an accent ink (with three inks or more)' }),
    seg('Color', 'by', 'Color by', 'box', [['box', 'Box'], ['building', 'Building']], { when: persp, hint: 'Each box its own ink, or each building one' }),
    S('Color', 'color', 'Color', 0, 100, 88, { unit: '%', when: iso, hint: 'Share of the buildings in the accents (the rest in the paper)' }),
    S('Color', 'clusters', 'Clusters', 0, 100, 47, { unit: '%', when: iso, hint: 'How much the colored buildings gather in blobs (0: scattered all over)' }),
    seg('Color', 'faces', 'Faces', 'solid', [['mixed', 'Mixed'], ['solid', 'Solid']], { when: iso, hint: 'A colored building: an accent of its own on each face (Mixed), or one accent on all of them (Solid)' }),
    S('Color', 'accents', 'Accents', 1, 14, 14, { when: iso, hint: 'How many of the accent inks the city uses (from the first)' }),
    S('Color', 'shade', 'Shade', 0, 60, 18, { unit: '%', when: iso, hint: 'How much the buildings\' sides darken (with the ink)' }),
    S('Lines', 'width', 'Width', 0, 8, 3, { step: 0.1, when: persp, hint: 'How thick the lines are (in thousandths of the frame\'s short side)' }),
    S('Lines', 'inner', 'Inner lines', 0, 100, 65, { unit: '%', when: persp, hint: 'How much of the edges between a box\'s faces is drawn, out from the corner nearest you' }),
    S('Lines', 'lines', 'Width', 0, 5, 1.7, { step: 0.1, when: iso, hint: 'How thick the outlines round every building are (px on a 1000 px frame; 0: none)' }),
    seg('Movement', 'pmotion', 'Mode', 'pulse', [['pulse', 'Pulse'], ['rise', 'Rise']], { when: persp,
      hint: 'How the city moves in the animation: towers here and there rise (or sink) and settle back, each at its own time (Pulse), or a swell sweeps slowly across the city into the distance, the buildings rising as it passes (Rise); the view holds still' }),
    S('Movement', 'pamount', 'Amount', 0, 200, 100, { unit: '%', when: persp, hint: 'How far the towers rise' }),
    S('Movement', 'pspeed', 'Speed', 1, 6, 1, { when: persp, hint: 'How many times a loop each tower moves (Pulse), or the swell sweeps across (Rise); 1: slowest' }),
    S('Movement', 'lift', 'Lift', 0, 200, 100, { unit: '%', when: iso, hint: 'How far the buildings rise and sink as the wave sweeps across the city (100 %: up to twice their height and down to half, at Motion 1)' }),
    S('Movement', 'wave', 'Wave length', 4, 80, 22, { when: iso, hint: 'How many cells a wave spans' }),
    S('Movement', 'angle', 'Angle', 0, 359, 20, { unit: '°', when: iso, hint: 'Which way the wave sweeps (0°: left to right, 90°: top to bottom)' }),
    S('Movement', 'variance', 'Variance', 0, 100, 70, { unit: '%', when: iso, hint: 'How differently the buildings move: each rising further or less, a little ahead or behind, with a second wave crossing the first (0: all in step)' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { when: iso, hint: 'How many times a loop the wave sweeps across (1: slowest)' }),
  ];

  /* ==== Isometric ========================================================================== */
  /* ---- constants (lengths in cells) ------------------------------------------------------- */
  const K = {
    tile: 3,          // a tile (the city's top-level piece of ground) is about this many districts across ...
    tileMin: 16, tileMax: 96, // ... and this many cells, at least and at most
    sky: 3.4,         // the skyline: its peaks about this many districts apart
    tint: 2,          // the colors' blobs: about this many districts apart ...
    edge: 0.07,       // ... and this soft at their edges (in the field's units)
    low: 12,          // Height: the low buildings' heights are in Height / this
    setback: [0.12, 0.3], // a building stands back from its lot's edge (now and then) by this much
    roof: [0.25, 0.42], roofH: [0.2, 0.55], // a colored roof box: this much of the roof across, this tall (at Height 12) ...
    penthouse: [0.4, 0.7], penthouseH: [0.25, 0.7], // ... a plain one
    zone: [1.2, 2],   // a zone: about this many districts across
    rows: 0.8,        // Rows 100 %: this share of the zones
    lag: 0.5,         // Wave, Variance 100 %: a building ahead or behind its neighbours by up to half this share of a wave ...
    spread: 0.7,      // ... rising this much further or less (a share of Lift) ...
    cross: [75, 0.6, 0.45, 0], // ... and the second wave: this many degrees round from Angle, this share as long, this much of
                      // the motion, going round this many times a loop more than the first
    grid: 40000,      // the drawing order: at most this many squares to sort the boxes into
    cull: true,       // leave out what's hidden, found on a mask ...
    mask: 128,        // ... this many cells across the view ...
    cut: 8,           // ... and cut off sides taller than this (px) at the bottom where they go out of sight
    tiles: 400,       // tiles kept built
    budget: 26000,    // at most this much ground in view (in cells²): zoomed out further, the cells grow
  };

  /* ---- the city ---------------------------------------------------------------------------- */
  // A seeded random stream for one piece of ground (changing one piece never reshuffles another).
  const stream = (seed, a, b, s) => PL.rng.create(Math.floor(hash(seed, a, b, s) * 4294967296) >>> 0);
  const key4 = (v) => Math.round(v * 4); // a coordinate as a whole number (lots sit on quarter cells)
  const PLAIN = [BASE, BASE, BASE];
  const isPlain = (c) => c[0] === BASE && c[1] === BASE && c[2] === BASE;

  // The settings that shape the city (how it's drawn aside)
  function shape(p, n) {
    const dz = clamp(Math.round(num(p, 'district', 12)), 3, 60);
    const avail = Math.max(1, n - ACC), used = Math.min(avail, clamp(Math.round(num(p, 'accents', 14)), 1, 16));
    return {
      dz, T: clamp(Math.round(dz * K.tile), K.tileMin, K.tileMax),
      H: clamp(num(p, 'height', 5), 0.5, 80),
      towers: clamp01(num(p, 'towers', 5) / 100), rows: clamp01(num(p, 'rows', 61) / 100),
      density: clamp01(num(p, 'density', 99) / 100), streets: clamp(num(p, 'streets', 0), 0, 6),
      setbacks: clamp01(num(p, 'setbacks', 12) / 100), roofs: clamp01(num(p, 'roofs', 100) / 100),
      color: clamp01(num(p, 'color', 88) / 100), clusters: clamp01(num(p, 'clusters', 47) / 100),
      solid: (p.faces || 'solid') === 'solid',
      pool: n > ACC ? Array.from({ length: used }, (_, i) => ACC + i) : [],
    };
  }

  // Smooth hills of value noise (0 to 1), hills about span cells apart
  function hills(seed, s, x, y, span) {
    const fx = x / span, fy = y / span, ix = Math.floor(fx), iy = Math.floor(fy), tx = smooth(fx - ix), ty = smooth(fy - iy);
    const a = hash(seed, ix, iy, s), b = hash(seed, ix + 1, iy, s), c = hash(seed, ix, iy + 1, s), d = hash(seed, ix + 1, iy + 1, s);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  }
  // The skyline (0 to 1): its peaks are where the towers stand tallest
  const skyline = (seed, x, y, span) => smooth(clamp01((hills(seed, 0x5c1e, x, y, span) - 0.2) / 0.62));
  // The colors' field (0 to 1): the colored buildings gather where it's high, in blobs that don't keep to the
  // districts' edges; Q holds its spread (its value at each share of the ground, from a sample)
  const tint = (seed, x, y, span) => 0.65 * hills(seed, 0x7a11, x, y, span) + 0.35 * hills(seed, 0x7a12, x, y, span / 2.7);
  let Q = null;
  function above(share) {
    if (!Q) {
      const r = PL.rng.create(20240601);
      Q = Float64Array.from({ length: 4096 }, () => tint(r.int(1, 1e9), r.float(0, 1000), r.float(0, 1000), 7)).sort();
    }
    return Q[clamp(Math.round((1 - share) * (Q.length - 1)), 0, Q.length - 1)];
  }

  // Cut a rectangle in two, again and again, into pieces no bigger than about lim (between lo and hi) cells a
  // side; the cuts fall on whole cells from the rectangle's corner. The pieces come out back to front: the half
  // with the smaller x (or y) first, as it always lies behind the other or beside it.
  function cut(rng, x0, y0, x1, y1, lo, hi, out, minSide = 1) {
    const w = x1 - x0, h = y1 - y0, lim = lo + (hi - lo) * rng.next();
    if ((w <= lim + 1e-6 && h <= lim + 1e-6) || (w < 2 * minSide && h < 2 * minSide)) { out.push([x0, y0, x1, y1]); return; }
    let alongX = w > h + 1e-6 ? true : h > w + 1e-6 ? false : rng.chance(0.5);
    if ((alongX ? w : h) < 2 * minSide) alongX = !alongX;
    const L = alongX ? w : h;
    const k = clamp(Math.round(L * rng.float(0.3, 0.7)), minSide, Math.floor(L - minSide + 1e-6));
    if (alongX) { cut(rng, x0, y0, x0 + k, y1, lo, hi, out, minSide); cut(rng, x0 + k, y0, x1, y1, lo, hi, out, minSide); }
    else { cut(rng, x0, y0, x1, y0 + k, lo, hi, out, minSide); cut(rng, x0, y0 + k, x1, y1, lo, hi, out, minSide); }
  }

  // A colored building's inks: [top, left side, right side]. Mixed: each face an accent of its own (now and
  // then the top and the right side alike); Solid: one accent on all of them.
  function scheme(pool, solid, h1, h2, h3) {
    const n = pool.length, i = Math.floor(h1 * n) % n;
    if (solid || n === 1) return [pool[i], pool[i], pool[i]];
    const j = (i + 1 + Math.floor(h2 * (n - 1))) % n;
    if (n === 2 || h3 < 0.15) return [pool[i], pool[j], pool[i]];
    let k = (i + 1 + Math.floor(h3 * (n - 1))) % n;
    if (k === j) k = (k + 1) % n === i ? (k + 2) % n : (k + 1) % n;
    return [pool[i], pool[j], pool[k]];
  }

  // A building on a lot: its boxes back to front (the first on the ground, the others on the ones before).
  // h: its height; sch: its inks; kind: 'tower' (may step back near the top), 'block', 'flat'.
  function building(seed, D, lot, h, sch, kind, out, opts = {}) {
    let [x0, y0, x1, y1] = lot;
    const lx = key4(x0), ly = key4(y0), hv = (s) => hash(seed, lx, ly, s);
    // set back from the lot's edges now and then (Density)
    if (!opts.wall) {
      const apart = Math.min(0.5, (1 - D.density) * (kind === 'tower' ? 4 : 1)); // towers stand apart more often
      const g = (i) => (hv(0x61 + i) < apart ? K.setback[0] + (K.setback[1] - K.setback[0]) * hv(0x71 + i) : 0);
      const w = x1 - x0, d = y1 - y0;
      x0 += Math.min(g(0), w * 0.3); x1 -= Math.min(g(2), w * 0.3);
      y0 += Math.min(g(1), d * 0.3); y1 -= Math.min(g(3), d * 0.3);
    }
    if (x1 - x0 < 0.15 || y1 - y0 < 0.15 || !(h > 0)) return;
    const b = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, key: Math.floor(hv(0x99) * 4294967296) | 0, c: sch, boxes: [] };
    const box = (a0, b0, a1, b1, z0, z1, c) => b.boxes.push({ x0: a0, y0: b0, x1: a1, y1: b1, z0, z1, c });
    let tx0 = x0, ty0 = y0, tx1 = x1, ty1 = y1, top = h;
    if (kind === 'tower' && h >= 2 && hv(0x81) < D.setbacks && Math.min(x1 - x0, y1 - y0) >= 0.7) {
      // stepping back near the top (Setbacks): one or two smaller boxes on the first; now and then the top in
      // an accent (a plain tower's colored crown)
      const tiers = h > 5 && hv(0x82) < 0.35 ? 3 : 2;
      const crown = isPlain(sch) && D.pool.length && D.color > 0 && hv(0x83) < 0.12 ? scheme(D.pool, D.solid, hv(0x84), hv(0x85), hv(0x86)) : null;
      let z = 0, cx0 = x0, cy0 = y0, cx1 = x1, cy1 = y1;
      for (let t = 0; t < tiers; t++) {
        const zt = t === tiers - 1 ? h : z + (h - z) * (t === 0 ? 0.45 + 0.3 * hv(0x87) : 0.55 + 0.2 * hv(0x88));
        box(cx0, cy0, cx1, cy1, z, zt, t === tiers - 1 && crown ? crown : sch);
        if (t === tiers - 1) break;
        // the next tier: in from some of the sides (one at least)
        const w = cx1 - cx0, d = cy1 - cy0;
        const ins = [0, 1, 2, 3].map((i) => (hv(0x90 + 8 * t + i) < 0.6 ? (i % 2 ? d : w) * (0.12 + 0.14 * hv(0xa0 + 8 * t + i)) : 0));
        if (!ins.some((v) => v > 0)) { const i = Math.floor(hv(0xb0 + t) * 4); ins[i] = (0.18 + 0.1 * hv(0xb4 + t)) * (i % 2 ? d : w); }
        const nx0 = cx0 + ins[0], ny0 = cy0 + ins[1], nx1 = cx1 - ins[2], ny1 = cy1 - ins[3];
        if (nx1 - nx0 < 0.25 || ny1 - ny0 < 0.25) { b.boxes[b.boxes.length - 1].z1 = h; break; }
        cx0 = nx0; cy0 = ny0; cx1 = nx1; cy1 = ny1; z = zt;
      }
      const last = b.boxes[b.boxes.length - 1];
      tx0 = last.x0; ty0 = last.y0; tx1 = last.x1; ty1 = last.y1; top = last.z1;
    } else if (opts.wing) {
      // a lower wing across the front of the lot (rows of blocks)
      const a = opts.wing;
      if (a.alongY) {
        const s = y0 + (y1 - y0) * a.depth;
        box(x0, y0, x1, s, 0, h, sch);
        box(x0, s, x1, y1, 0, h * a.h, a.c);
        ty1 = s;
      } else {
        const s = x0 + (x1 - x0) * a.depth;
        box(x0, y0, s, y1, 0, h, sch);
        box(s, y0, x1, y1, 0, h * a.h, a.c);
        tx1 = s;
      }
    } else box(x0, y0, x1, y1, 0, h, sch);
    // on the roof (Roofs): a small colored box at a corner (now and then a smaller one on it), or on a plain
    // building now and then a plain penthouse; in Solid, a penthouse, mostly in the building's own ink
    if (!opts.bare && kind !== 'flat' && hv(0xc1) < D.roofs) {
      const rw = tx1 - tx0, rd = ty1 - ty0, m = Math.min(rw, rd), corner = Math.floor(hv(0xc5) * 4), sc = clamp(D.H / 12, 0.4, 1.4);
      const colored = !D.solid && D.pool.length > 0 && D.color > 0 && (!isPlain(sch) || hv(0xcb) < 0.65); // colored buildings: colored ones
      const own = D.solid ? (D.pool.length && D.color > 0 && hv(0xcb) < (isPlain(sch) ? 0.4 : 0.3) ? scheme(D.pool, true, hv(0xcd), 0, 0) : sch) : null;
      let w, d, e, z = top;
      if (colored) { w = d = Math.max(0.14, m * (K.roof[0] + (K.roof[1] - K.roof[0]) * hv(0xc3))); e = w * 0.15; }
      else { w = rw * (K.penthouse[0] + (K.penthouse[1] - K.penthouse[0]) * hv(0xc3)); d = rd * (K.penthouse[0] + (K.penthouse[1] - K.penthouse[0]) * hv(0xc4)); e = 0; }
      if (w + 2 * e <= rw && d + 2 * e <= rd && w > 0.1 && d > 0.1) {
        const k = colored && hv(0xc2) < 0.3 ? 2 : 1;
        for (let i = 0; i < k; i++) {
          const ax = corner % 2 ? tx1 - e - w : tx0 + e, ay = corner < 2 ? ty0 + e : ty1 - e - d;
          const [lo, hi] = colored ? K.roofH : K.penthouseH, rh = Math.min(top * 0.5, (lo + (hi - lo) * hv(0xc9 + i)) * sc);
          box(ax, ay, ax + w, ay + d, z, z + rh, own || (colored ? scheme(D.pool, D.solid, hv(0xcd + i), hv(0xcf + i), hv(0xd1 + i)) : PLAIN));
          z += rh; e += w * 0.2; w *= 0.6; d *= 0.6;
        }
      }
    }
    if (b.boxes.length) out.push(b);
  }

  // A district: its kind, its colors, its lots and their buildings (back to front).
  function district(seed, D, x0, y0, x1, y1, out, rows) {
    const st = D.streets / 2;
    const X0 = x0 + st, Y0 = y0 + st, X1 = x1 - st, Y1 = y1 - st;
    if (X1 - X0 < 0.5 || Y1 - Y0 < 0.5) return;
    const dx = key4(x0), dy = key4(y0), hv = (s) => hash(seed, dx, dy, s);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, span = D.dz * K.sky, sky = skyline(seed, cx, cy, span);
    // its kind: rows (a zone of them), else towers (Towers, more toward the skyline's peaks), low blocks, a
    // cluster, a plaza
    let kind;
    if (rows) kind = 'rows';
    else if (hv(0xd2) < clamp(D.towers * (0.2 + 1.6 * sky), 0, 0.97)) kind = 'towers';
    else { const r = hv(0xd3); kind = r < 0.6 ? 'low' : r < 0.95 ? 'cluster' : 'plaza'; }
    // its colors: the colored buildings gather in blobs of the colors' field (Clusters: how much), the colored
    // clusters most of all; some districts in a blob keep to two or three accents of their own
    const pool0 = D.pool, on = pool0.length > 0 && D.color > 0, tspan = D.dz * K.tint, thr = on ? above(D.color) : 1;
    const pc = (x, y) => (on ? D.clusters * smooth(clamp01((tint(seed, x, y, tspan) - thr) / K.edge + 0.5)) + (1 - D.clusters) * D.color : 0);
    const inBlob = on && tint(seed, cx, cy, tspan) > thr;
    let pool = pool0;
    if (pool0.length > 3 && inBlob && hv(0xc2) < 0.4) {
      const m = hv(0xc3) < 0.5 ? 2 : 3, pick = [];
      for (let i = 0; pick.length < m && i < 16; i++) { const c = pool0[Math.floor(hv(0xc4 + i) * pool0.length)]; if (!pick.includes(c)) pick.push(c); }
      pool = pick;
    }
    const DD = pool === pool0 ? D : { ...D, pool };
    const boost = kind === 'cluster' && inBlob ? 0.9 : 0;
    const colorOf = (lx, ly, p) => {
      const h = (s) => hash(seed, key4(lx), key4(ly), s);
      if (p === undefined) p = Math.max(boost, pc(lx + 0.5, ly + 0.5));
      return on && h(0xe1) < p ? scheme(pool, D.solid, h(0xe2), h(0xe3), h(0xe4)) : PLAIN;
    };
    const rng = stream(seed, dx, dy, 0x1075), HS = D.H / K.low, lots = [];
    if (kind === 'towers') {
      cut(rng, X0, Y0, X1, Y1, 1, 2, lots);
      const diag = Math.hypot(X1 - X0, Y1 - Y0) / 2 || 1;
      for (const L of lots) {
        const mx = (L[0] + L[2]) / 2, my = (L[1] + L[3]) / 2, r = hash(seed, key4(L[0]), key4(L[1]), 0xf1);
        const s = skyline(seed, mx, my, span), peak = 1 - Math.min(1, Math.hypot(mx - cx, my - cy) / diag);
        const h = D.H * (0.25 + 0.75 * s) * (0.55 + 0.45 * r) * (0.8 + 0.2 * peak);
        building(seed, DD, L, Math.max(1.2 * HS, h), colorOf(L[0], L[1]), 'tower', out);
      }
    } else if (kind === 'low' || kind === 'cluster') {
      if (kind === 'low') cut(rng, X0, Y0, X1, Y1, 1.5, 4, lots); else cut(rng, X0, Y0, X1, Y1, 1, 2.5, lots);
      for (const L of lots) {
        const r = hash(seed, key4(L[0]), key4(L[1]), 0xf2);
        const h = kind === 'low' ? HS * (0.5 + 1.1 * r) : HS * (0.4 + 2.8 * r * r);
        building(seed, DD, L, Math.min(h, 0.6 * D.H), colorOf(L[0], L[1]), h > 2 * HS ? 'tower' : 'block', out);
      }
    } else if (kind === 'plaza') {
      cut(rng, X0, Y0, X1, Y1, 3, 8, lots, 2);
      for (const L of lots) {
        const r = hash(seed, key4(L[0]), key4(L[1]), 0xf3);
        building(seed, DD, L, HS * (0.1 + 0.25 * r), colorOf(L[0], L[1]), 'flat', out, { bare: true });
      }
    } else {
      // rows: one building repeated in a regular grid, all alike (its inks and its height, give or take)
      // slabs: thin and tall, standing in rows like dominoes; blocks: square ones in a grid; wings: blocks with a
      // lower wing in front; bars: long and low, side by side
      const type = rng.pick(['slab', 'slab', 'block', 'wing', 'bar', 'bar']), alongY = rng.chance(0.5);
      const slab = type === 'slab', bar = type === 'bar';
      const thin = slab ? rng.pick([0.5, 0.6, 0.75, 1]) : bar ? rng.pick([1, 1, 1.5]) : rng.pick([1, 1, 1.5, 2]);
      const wide = slab ? rng.pick([1.5, 2, 2, 2.5, 3]) : bar ? rng.pick([2, 2.5, 3, 4]) : type === 'block' ? thin : rng.pick([1.5, 2, 3]);
      const gapT = slab ? rng.pick([0.5, 0.75, 1, 1]) : bar ? rng.pick([0.25, 0.5, 0.75]) : rng.pick([0.5, 0.75, 1]);
      const gapW = slab ? rng.pick([0, 0.5, 1]) : bar ? rng.pick([0.25, 0.5]) : rng.pick([0.5, 0.75, 1]);
      const tall = slab && rng.next() < Math.min(0.75, 1.6 * D.towers); // tall slabs count as towers
      const h0 = tall ? D.H * (0.35 + 0.4 * rng.next()) : slab ? HS * (1.5 + 2 * rng.next()) : bar ? HS * (0.5 + rng.next()) : HS * (0.6 + 1.4 * rng.next());
      // the rows' inks: all alike, or two or three taking turns row by row; their heights: alike, or a little
      // different row by row
      const pRow = on ? Math.min(1, pc(cx, cy) + 0.45) : 0;
      const nS = rng.chance(0.5) ? 1 : rng.pick([2, 2, 3]), turns = rng.pick([[0, 1], [0, 0, 1, 1], [0, 1, 2], [0, 1, 0, 2]]);
      const inks = Array.from({ length: nS }, (_, i) => colorOf(X0 + 0.37 + i, Y0 + 0.61 + 2 * i, pRow));
      const wing = type === 'wing' ? { alongY: !alongY, depth: rng.pick([0.5, 0.6, 0.7]), h: rng.pick([0.4, 0.5, 0.65]), c: colorOf(X0 + 0.71, Y0 + 0.23, pRow) } : null;
      const vary = rng.chance(0.5) ? 0.35 : 0.1;
      // the buildings: thin across the rows, wide along them (rows along x when alongY: each one thin in x)
      const pT = thin + gapT, pW = wide + gapW, eT = alongY ? X1 - X0 : Y1 - Y0, eW = alongY ? Y1 - Y0 : X1 - X0;
      const nT = Math.max(1, Math.floor((eT + gapT + 1e-6) / pT)), nW = Math.max(1, Math.floor((eW + gapW + 1e-6) / pW));
      const tT = Math.min(thin, eT), tW = Math.min(wide, eW);
      const oT = Math.max(0, (eT - (nT * pT - gapT)) / 2), oW = Math.max(0, (eW - (nW * pW - gapW)) / 2);
      const cells = [];
      for (let i = 0; i < nT; i++) for (let j = 0; j < nW; j++) {
        const a = oT + i * pT, c = oW + j * pW;
        cells.push(alongY ? [X0 + a, Y0 + c, X0 + a + tT, Y0 + c + tW, j] : [X0 + c, Y0 + a, X0 + c + tW, Y0 + a + tT, j]);
      }
      cells.sort((A, B) => A[1] - B[1] || A[0] - B[0]); // back to front: by y, then x
      for (const L of cells) {
        const j = L[4], hr = 1 - vary / 2 + vary * hash(seed, dx, dy, 0x400 + j), jit = hash(seed, key4(L[0]), key4(L[1]), 0xf4);
        building(seed, DD, L, Math.max(0.1, h0 * hr * (0.96 + 0.08 * jit)), inks[turns[j % turns.length] % nS], slab ? 'tower' : 'block', out,
          { wall: true, bare: slab, wing: wing && Math.min(L[2] - L[0], L[3] - L[1]) >= 0.9 ? wing : null });
      }
    }
  }

  // A tile: the city's top-level piece of ground (T cells a side), cut into zones and districts. The rows of tiles
  // run along x, each row shifted along by an amount of its own, so the tiles' edges never line up down the city.
  const shift = (ty, T) => Math.round(((((ty * 0.6180339887) % 1) + 1) % 1) * T);
  const caches = new Map(); // the city's tiles built so far, for the last few cities
  function tile(seed, D, ck, tx, ty) {
    let tiles = caches.get(ck);
    if (!tiles) {
      tiles = new Map();
      caches.set(ck, tiles);
      if (caches.size > 3) caches.delete(caches.keys().next().value);
    }
    const k = tx + ',' + ty;
    let bs = tiles.get(k);
    if (bs) { tiles.delete(k); tiles.set(k, bs); return bs; }
    // cut into zones (a district or two across); a zone is laid out in rows of one building (Rows), or cut again
    // into districts
    const T = D.T, x0 = tx * T + shift(ty, T), y0 = ty * T, zones = [], rng = stream(seed, tx, ty, 0x7111);
    cut(rng, x0, y0, x0 + T, y0 + T, D.dz * K.zone[0], D.dz * K.zone[1], zones, 3);
    bs = [];
    for (const z of zones) {
      if (hash(seed, key4(z[0]), key4(z[1]), 0xd0) < K.rows * D.rows) { district(seed, D, z[0], z[1], z[2], z[3], bs, true); continue; }
      const ds = [];
      cut(rng, z[0], z[1], z[2], z[3], D.dz * 0.75, D.dz * 1.35, ds, 3);
      for (const d of ds) district(seed, D, d[0], d[1], d[2], d[3], bs);
    }
    tiles.set(k, bs);
    if (tiles.size > K.tiles) tiles.delete(tiles.keys().next().value);
    return bs;
  }

  /* ---- motion ------------------------------------------------------------------------------- */
  // Wave: how tall a building stands at time t (a share of its height): a wave sweeping across the city toward
  // Angle, Speed times a loop; with Variance, a second, shorter wave crossing it, and each building rising further
  // or less than its neighbours, a little ahead of them or behind. The waves' sum s (about
  // -1 to 1) scales the height by (1 + Lift) to the power s: up to twice as tall at Lift 100 %, down to half, never
  // flat. Every part goes round a whole number of times a loop (seamless) and stands at 0 at the start, so frame 1
  // is the city at its own heights.
  const swing = (t, k, ph) => (Math.sin(TAU * k * t - ph) + Math.sin(ph)) / 2;
  const waveAt = (b, t, M) => {
    const V = M.V, ph = (TAU * (b.cx * M.ca + b.cy * M.sa)) / M.lam;
    if (!(V > 0)) return Math.pow(M.base, swing(t, M.k, ph));
    const r = (s) => hash(b.key, 0x77, s, 0x57), lag = V * K.lag * TAU;
    const w1 = swing(t, M.k, ph + lag * (r(1) - 0.5));
    const w2 = swing(t, M.k + K.cross[3], (TAU * (b.cx * M.ca2 + b.cy * M.sa2)) / (M.lam * K.cross[1]) + lag * (r(2) - 0.5));
    const mix = K.cross[2] * V, lift = 1 + V * K.spread * (2 * r(3) - 1);
    return Math.pow(M.base, (lift * ((1 - mix) * w1 + mix * w2)) / Math.hypot(1 - mix, mix)); // as much motion as one wave
  };

  /* ---- what's hidden ------------------------------------------------------------------------- */
  // A coarse mask of the view, of what the faces drawn so far (front to back) cover. A face is left out only when
  // every cell it touches (an antialiased edge's reach e around it) is wholly covered by opaque faces in front of
  // it, so leaving it out changes no pixel; cells beyond the view count as covered.
  function makeMask(x0, y0, x1, y1, cs) {
    const gw = Math.max(1, Math.ceil((x1 - x0) / cs)), gh = Math.max(1, Math.ceil((y1 - y0) / cs)), m = new Uint8Array(gw * gh);
    const A = [0, 0], B = [0, 0];
    const yspan = (P) => { let lo = Infinity, hi = -Infinity; for (let k = 1; k < P.length; k += 2) { if (P[k] < lo) lo = P[k]; if (P[k] > hi) hi = P[k]; } return [lo, hi]; };
    // where the polygon (convex) crosses the line at height y: from o[0] to o[1] (none: o[0] > o[1])
    const at = (P, y, o) => {
      let lo = Infinity, hi = -Infinity;
      for (let k = 0, n = P.length; k < n; k += 2) {
        const ax = P[k], ay = P[k + 1], bx = P[(k + 2) % n], by = P[(k + 3) % n];
        if ((ay <= y && y <= by) || (by <= y && y <= ay)) {
          if (ay === by) { lo = Math.min(lo, ax, bx); hi = Math.max(hi, ax, bx); }
          else { const x = ax + ((bx - ax) * (y - ay)) / (by - ay); if (x < lo) lo = x; if (x > hi) hi = x; }
        }
      }
      o[0] = lo; o[1] = hi;
    };
    return {
      // mark the cells the polygon covers whole (a convex polygon's span over a strip is narrowest at its edges)
      mark(P) {
        const [ya, yb] = yspan(P);
        const r1 = Math.min(gh, Math.floor((yb - y0) / cs));
        for (let r = Math.max(0, Math.ceil((ya - y0) / cs)); r < r1; r++) {
          at(P, y0 + r * cs, A); at(P, y0 + (r + 1) * cs, B);
          const c1 = Math.min(gw, Math.floor((Math.min(A[1], B[1]) - x0) / cs));
          for (let c = Math.max(0, Math.ceil((Math.max(A[0], B[0]) - x0) / cs)), i = r * gw + c; c < c1; c++, i++) m[i] = 1;
        }
      },
      // whether every cell the polygon reaches (within e) is covered
      covered(P, e) {
        const [ya, yb] = yspan(P);
        const r1 = Math.min(gh - 1, Math.floor((yb + e - y0) / cs));
        for (let r = Math.max(0, Math.floor((ya - e - y0) / cs)); r <= r1; r++) {
          const sa = y0 + r * cs - e, sb = sa + cs + 2 * e;
          let lo = Infinity, hi = -Infinity;
          for (let k = 0, n = P.length; k < n; k += 2) {
            const ax = P[k], ay = P[k + 1], bx = P[(k + 2) % n], by = P[(k + 3) % n];
            if (ay >= sa && ay <= sb) { if (ax < lo) lo = ax; if (ax > hi) hi = ax; }
            if (ay !== by) {
              if ((ay < sa && sa < by) || (by < sa && sa < ay)) { const x = ax + ((bx - ax) * (sa - ay)) / (by - ay); if (x < lo) lo = x; if (x > hi) hi = x; }
              if ((ay < sb && sb < by) || (by < sb && sb < ay)) { const x = ax + ((bx - ax) * (sb - ay)) / (by - ay); if (x < lo) lo = x; if (x > hi) hi = x; }
            }
          }
          if (lo > hi) continue;
          const c1 = Math.min(gw - 1, Math.floor((hi + e - x0) / cs));
          for (let c = Math.max(0, Math.floor((lo - e - x0) / cs)), i = r * gw + c; c <= c1; c++, i++) if (!m[i]) return false;
        }
        return true;
      },
    };
  }

  /* ---- drawing it ----------------------------------------------------------------------------- */
  function buildIso({ W, H, seed, p, colors, t = 0, anim, region }) {
    const R = region || { x0: 0, y0: 0, x1: W, y1: H };
    const n = colors.length, D = shape(p, n);
    const ck = [seed, D.dz, D.H, D.towers, D.rows, D.density, D.streets, D.setbacks, D.roofs, D.color, D.clusters, D.solid, D.pool.length].join();
    // the cells' size: Cells across the frame's short side, unless the view (zoomed out) holds more ground than
    // the budget: then they stay as small as that allows
    const cells = clamp(num(p, 'cells', 19), 2, 400), S0 = Math.min(W, H);
    let u = S0 / (SQ3 * cells);
    const ground = ((R.x1 - R.x0) * (R.y1 - R.y0)) / (C30 * u * u), big = ground > K.budget;
    if (big) u *= Math.sqrt(ground / K.budget);
    // the spot of the city at the frame's middle
    const wx = Math.round((hash(seed, 0x3e, 1, 7) - 0.5) * 4096), wy = Math.round((hash(seed, 0x3e, 2, 7) - 0.5) * 4096);
    const X = (x, y) => W / 2 + (x - y - (wx - wy)) * C30 * u;
    const Y = (x, y, z) => H / 2 + ((x + y - (wx + wy)) * S30 - z) * u;
    // motion
    const amount = anim ? +anim.amount || 0 : 0, wave = amount > 0, tt = ((t % 1) + 1) % 1;
    const speed = Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 12)));
    const th = (clamp(num(p, 'angle', 20), -720, 720) * Math.PI) / 180;
    const th2 = th + (K.cross[0] * Math.PI) / 180;
    const M = {
      A: (clamp(num(p, 'lift', 100), 0, 400) / 100) * amount, lam: Math.max(1, num(p, 'wave', 22)), k: speed,
      V: clamp01(num(p, 'variance', 70) / 100),
      get base() { return 1 + this.A; },
      // the directions on the ground that run toward Angle on screen, and toward the second wave's
      ca: C30 * Math.cos(th) + S30 * Math.sin(th), sa: S30 * Math.sin(th) - C30 * Math.cos(th),
      ca2: C30 * Math.cos(th2) + S30 * Math.sin(th2), sa2: S30 * Math.sin(th2) - C30 * Math.cos(th2),
    };
    // the tallest a building gets: Height, raised as far as the waves can raise it
    const mixV = K.cross[2] * M.V, sMax = M.V > 0 ? (1 + M.V * K.spread) / Math.hypot(1 - mixV, mixV) : 1;
    const Zmax = D.H * (wave ? Math.pow(M.base, sMax) : 1) * 1.05 + 1;
    // the part of the ground in view: a = x - y across the frame, v = (x + y) / 2 - z down it
    const aOff = wx - wy, vOff = S30 * (wx + wy);
    const aLo = (R.x0 - W / 2) / (C30 * u) + aOff - 1, aHi = (R.x1 - W / 2) / (C30 * u) + aOff + 1;
    const vLo = (R.y0 - H / 2) / u + vOff - 0.5, vHi = (R.y1 - H / 2) / u + vOff + 0.5;
    const bLo = vLo / S30, bHi = (vHi + Zmax) / S30; // footprints (x + y) that can reach the view
    const xLo = (aLo + bLo) / 2, xHi = (aHi + bHi) / 2, yLo = (bLo - aHi) / 2, yHi = (bHi - aLo) / 2;
    const T = D.T, recs = [];
    let count = 0;
    for (let ty = Math.floor(yLo / T); ty <= Math.floor(yHi / T); ty++) {
      const sx = shift(ty, T);
      for (let tx = Math.floor((xLo - sx) / T); tx <= Math.floor((xHi - sx) / T); tx++) {
        const x0 = tx * T + sx, y0 = ty * T, x1 = x0 + T, y1 = y0 + T;
        if (x1 - y0 < aLo || x0 - y1 > aHi || x1 + y1 < bLo || x0 + y0 > bHi) continue;
        for (const b of tile(seed, D, ck, tx, ty)) {
          const bb = b.boxes[0];
          if (bb.x1 - bb.y0 < aLo || bb.x0 - bb.y1 > aHi || bb.x1 + bb.y1 < bLo || bb.x0 + bb.y0 > bHi) continue;
          // its height now
          const f = wave ? waveAt(b, tt, M) : 1;
          let seen = false;
          for (const q of b.boxes) {
            const z0 = q.z0 * f, z1 = q.z1 * f;
            const v0 = S30 * (q.x0 + q.y0) - z1, v1 = S30 * (q.x1 + q.y1) - z0;
            if (v1 < vLo || v0 > vHi) continue;
            seen = true;
            recs.push({ x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, z0, z1, c: q.c,
              a0: q.x0 - q.y1, a1: q.x1 - q.y0, p0: q.y0 - z1, p1: q.y1 - z0, q0: q.x0 - z1, q1: q.x1 - z0, v0, v1 });
          }
          if (seen) count++;
        }
      }
    }
    // the drawing order: a box comes a level above every box drawn before it that it overlaps on screen (their
    // outlines, hexagons with sides along the three axes, overlap along all three), so the boxes of a level
    // never overlap and draw together, a layer per ink, level after level
    const N = recs.length, lev = new Int32Array(N);
    let levels = 0;
    if (N) {
      let A0 = Infinity, A1 = -Infinity, V0 = Infinity, V1 = -Infinity;
      for (const B of recs) { if (B.a0 < A0) A0 = B.a0; if (B.a1 > A1) A1 = B.a1; if (B.v0 < V0) V0 = B.v0; if (B.v1 > V1) V1 = B.v1; }
      const g = Math.max(2, Math.sqrt(((A1 - A0 + 2) * (V1 - V0 + 2)) / K.grid)), E = 1e-6;
      const gw = Math.floor((A1 - A0) / g) + 1, gh = Math.floor((V1 - V0) / g) + 1;
      const head = new Int32Array(gw * gh).fill(-1), stamp = new Int32Array(N).fill(-1);
      let cap = N * 8 + 64, ent = new Int32Array(cap), nxt = new Int32Array(cap), ne = 0;
      for (let i = 0; i < N; i++) {
        const B = recs[i];
        const c0 = Math.floor((B.a0 - A0) / g), c1 = Math.floor((B.a1 - A0) / g), r0 = Math.floor((B.v0 - V0) / g), r1 = Math.floor((B.v1 - V0) / g);
        let m = 0;
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          for (let e = head[r * gw + c]; e >= 0; e = nxt[e]) {
            const j = ent[e];
            if (stamp[j] === i) continue;
            stamp[j] = i;
            if (lev[j] <= m) continue;
            const Q = recs[j];
            if (Q.a0 < B.a1 - E && B.a0 < Q.a1 - E && Q.p0 < B.p1 - E && B.p0 < Q.p1 - E && Q.q0 < B.q1 - E && B.q0 < Q.q1 - E) m = lev[j];
          }
        }
        lev[i] = m + 1;
        if (m + 1 > levels) levels = m + 1;
        const need = ne + (r1 - r0 + 1) * (c1 - c0 + 1);
        if (need > cap) {
          cap = Math.max(need, cap * 2);
          const e2 = new Int32Array(cap), n2 = new Int32Array(cap);
          e2.set(ent); n2.set(nxt); ent = e2; nxt = n2;
        }
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const k = r * gw + c; ent[ne] = i; nxt[ne] = head[k]; head[k] = ne++; }
      }
    }
    const start = new Int32Array(levels + 2), order = new Int32Array(N);
    for (let i = 0; i < N; i++) start[lev[i] + 1]++;
    for (let l = 1; l <= levels + 1; l++) start[l] += start[l - 1];
    const fill = start.slice();
    for (let i = 0; i < N; i++) order[fill[lev[i]]++] = i;
    // draw
    const scene = new PL.Scene(W, H, colors[BASE], BASE), names = roles(n);
    const lw = Math.min(clamp(num(p, 'lines', 1.7), 0, 20) * (S0 / 1000), u * 0.14);
    const shade = clamp01(num(p, 'shade', 18) / 100);
    const quad = (Ly, P) => PL.Scene.quad(Ly, P[0], P[1], P[2], P[3], P[4], P[5], P[6], P[7]);
    // a line from (ax, ay) to (bx, by), hw either side and hw past its ends (so the corners close), as a quad
    // (all the same way round, so where they cross they add up rather than cancel)
    const hw = lw / 2;
    const band = (Ly, ax, ay, bx, by, h) => {
      const L = Math.hypot(bx - ax, by - ay);
      if (L < 1e-9) return;
      const dx = ((bx - ax) / L) * h, dy = ((by - ay) / L) * h;
      PL.Scene.quad(Ly, ax - dx - dy, ay - dy + dx, bx + dx - dy, by + dy + dx, bx + dx + dy, by + dy - dx, ax - dx + dy, ay - dy - dx);
    };
    // the boxes' corners on screen
    const G = new Array(N);
    for (let i = 0; i < N; i++) {
      const B = recs[i], { x0, y0, x1, y1, z0, z1 } = B;
      const t00x = X(x0, y0), t10x = X(x1, y0), t11x = X(x1, y1), t01x = X(x0, y1);
      const t00 = Y(x0, y0, z1), t10 = Y(x1, y0, z1), t11 = Y(x1, y1, z1), t01 = Y(x0, y1, z1);
      const b10 = Y(x1, y0, z0), b11 = Y(x1, y1, z0), b01 = Y(x0, y1, z0), tall = (z1 - z0) * u > 0.05;
      G[i] = {
        B, tall, hideTop: false, hideL: !tall, hideR: !tall, zL: z0, zR: z0, // zL, zR: how low the sides show
        top: [t00x, t00, t10x, t10, t11x, t11, t01x, t01],
        right: [t10x, t10, t10x, b10, t11x, b11, t11x, t11],
        left: [t11x, t11, t11x, b11, t01x, b01, t01x, t01],
      };
    }
    // what's hidden: level by level from the front, the faces that the faces in front of them cover whole are left
    // out (they'd only be painted over), and the sides are cut off where they go out of sight at the bottom
    if (N && K.cull) {
      const rw = R.x1 - R.x0, rh = R.y1 - R.y0, mask = makeMask(R.x0, R.y0, R.x1, R.y1, Math.max(rw, rh) / K.mask);
      const e = 1.5 * Math.max(1, rw / W, rh / H) + lw / 2; // how far an outline and an antialiased edge reach
      // how high up a side (P, of box B) is out of sight from its bottom: a few halvings of the part from its
      // bottom up to a height
      const strip = [0, 0, 0, 0, 0, 0, 0, 0];
      const sight = (P, B) => {
        let lo = B.z0, hi = B.z1;
        if ((hi - lo) * u < K.cut) return lo;
        strip[0] = P[0]; strip[2] = P[2]; strip[4] = P[4]; strip[6] = P[6]; strip[3] = P[3]; strip[5] = P[5];
        for (let k = 0; k < 6; k++) {
          const m = (lo + hi) / 2, dz = (m - B.z0) * u;
          strip[1] = P[3] - dz; strip[7] = P[5] - dz;
          if (mask.covered(strip, e)) lo = m; else hi = m;
        }
        return (lo - B.z0) * u > K.cut / 2 ? lo : B.z0;
      };
      for (let lv = levels; lv >= 1; lv--) {
        for (let s = start[lv]; s < start[lv + 1]; s++) {
          const g = G[order[s]], B = g.B;
          g.hideTop = mask.covered(g.top, e);
          if (!g.tall) continue;
          g.hideL = mask.covered(g.left, e);
          g.hideR = mask.covered(g.right, e);
          if (!g.hideR && (g.zR = sight(g.right, B)) > B.z0) { const P = g.right, dz = (g.zR - B.z0) * u; P[3] -= dz; P[5] -= dz; }
          if (!g.hideL && (g.zL = sight(g.left, B)) > B.z0) { const P = g.left, dz = (g.zL - B.z0) * u; P[3] -= dz; P[5] -= dz; }
        }
        for (let s = start[lv]; s < start[lv + 1]; s++) {
          const g = G[order[s]];
          if (!g.hideTop) mask.mark(g.top);
          if (!g.hideL) mask.mark(g.left);
          if (!g.hideR) mask.mark(g.right);
        }
      }
    }
    for (let lv = 1; lv <= levels; lv++) {
      const geo = [];
      for (let s = start[lv]; s < start[lv + 1]; s++) { const g = G[order[s]]; if (!(g.hideTop && g.hideL && g.hideR)) geo.push(g); }
      // the faces, in their inks
      const L = (ci) => scene.layer(`f${lv}.${ci}`, colors[ci], names[ci], ci);
      for (const g of geo) {
        const c = g.B.c;
        if (!g.hideTop) quad(L(c[0]), g.top);
        if (!g.hideL) quad(L(c[1]), g.left);
        if (!g.hideR) quad(L(c[2]), g.right);
      }
      // shaded sides (Shade)
      if (shade > 0) {
        const Ls = scene.layer(`s${lv}`, colors[LINES], 'Shade', LINES, shade);
        for (const g of geo) { if (!g.hideL) quad(Ls, g.left); if (!g.hideR) quad(Ls, g.right); }
      }
      // outlines round every building: each edge a thin band (filled bands draw far faster than stroked lines)
      if (lw > 0 && geo.length) {
        const Ll = scene.layer(`l${lv}`, colors[LINES], names[LINES], LINES);
        for (const g of geo) {
          // the top's edges, the sides' upright edges down as far as they show, the bottom edges where they show
          const T = g.top, B = g.B, ln = (ax, ay, bx, by) => band(Ll, ax, ay, bx, by, hw);
          if (!g.hideTop) { ln(T[0], T[1], T[2], T[3]); ln(T[6], T[7], T[0], T[1]); }
          if (!g.hideTop || !g.hideR) ln(T[2], T[3], T[4], T[5]);
          if (!g.hideTop || !g.hideL) ln(T[4], T[5], T[6], T[7]);
          if (!g.tall) continue;
          const zR = g.hideR ? B.z1 : g.zR, zL = g.hideL ? B.z1 : g.zL;
          if (!g.hideR) ln(T[2], T[3], T[2], Y(B.x1, B.y0, zR));
          if (!g.hideL) ln(T[6], T[7], T[6], Y(B.x0, B.y1, zL));
          if (!g.hideR || !g.hideL) ln(T[4], T[5], T[4], Y(B.x1, B.y1, Math.min(zR, zL)));
          if (!g.hideR && zR <= B.z0) ln(T[2], g.right[3], T[4], g.right[5]);
          if (!g.hideL && zL <= B.z0) ln(T[4], g.left[3], T[6], g.left[5]);
        }
      }
    }
    scene.status = `${count.toLocaleString()} buildings` + (big ? ' (as small as they go)' : '');
    return scene;
  }

  // the Perspective settings under the names its drawing knows them by
  const PKEYS = [['cells', 'pcells'], ['height', 'pheight'], ['towers', 'ptowers'], ['accents', 'paccents'], ['motion', 'pmotion'], ['amount', 'pamount'], ['speed', 'pspeed']];
  const perspOf = (p) => { const q = Object.assign({}, p); for (const [k, m] of PKEYS) q[k] = p[m]; return q; };

  /* ==== Perspective ======================================================================== */
  /* ---- constants (lengths in cells) ------------------------------------------------------- */
  const KP = {
    block: 8,            // a block is this many cells square (cut into lots)
    shift: 0.29,         // the point the view looks straight at is this far (of the short side) below the frame's middle
    district: 11,        // districts (towers, columns, low blocks) are about this many cells across
    soft: 0.06,          // how softly one district gives way to the next (in the fields' values)
    lean: [0.5, 0.3],    // a district's boxes lean up to half this toward the paper or the ink; columns this much toward the paper
    gap: [0.012, 0.14],  // Gaps 0 and 100 %: how far in from its lot's edges a building stands (cells)
    tower: [0.4, 1],     // a tower is this share of the tallest height at the least and most ...
    column: [0.55, 0.95], // ... a row of columns ...
    cube: [0.12, 0.22],  // ... a cube ...
    stack: [0.06, 0.32], // ... and a stack's bottom box
    addOn: 1,            // boxes added on to a lot's buildings at Stacks 100 %: this many times a few for each cell of it
    near: 0.04,          // boxes closer than this (of the height you look down from) to the eye are left out
    far: 9,              // and the pCity reaches this far (of that height) at the most
    most: 12000,         // boxes in a frame at the most (only when zoomed far out)
    down: 0.3,           // the ray through the frame's middle is taken to fall at least this steeply (its cosine from straight down)
    innerW: 0.62,        // inner lines are this much as thick as the outlines
    pulse: { share: 0.5, dur: [0.16, 0.4], margin: 0.02, ease: 0.5, up: [0.2, 0.7], ref: 0.3, gain: [0.4, 1.5], sink: 0.22, down: 0.6, deep: 0.5 },
                         // Pulse at Amount 100 %: this share of the towers move each time round, each for this share of
                         // it (kept this far from its ends), rising over this share of that and settling back over as
                         // much (half: no pause at the top, so they glide up and down); rising this much taller (1 +
                         // this), times this share of the tallest height over its own (kept between these: low towers
                         // rise further for their size, tall ones less; ref at most gain[0], so none outgrows the
                         // tallest), or now and then (this share) sinking this much as far, to half their height at the most
    rise: { lift: 0.55, half: 0.2, ease: [0.18, 0.12], span: 0.87 }, // Rise at Amount 100 %: the buildings grow up to 1 +
                         // this taller, the swell half this wide (of how far it is from the eye), growing over this
                         // share of its crossing as it comes in and dying down over this share as it goes; it
                         // crosses in this share of the loop, and the city rests for the rest of it
  };

  /* ---- the view ---------------------------------------------------------------------- */
  // The camera's axes (R: across the frame, D: down it, F: the way it looks), its lens (f, px) and the point it
  // looks straight at (cx, cy); hc: how high it is, so that Cells cells span the frame's short side on the ground
  // in the middle; fh, rh: forward and right along the ground.
  function viewOf(W, H, p) {
    const S0 = Math.min(W, H);
    const tilt = clamp(num(p, 'tilt', 34), 0, 75) * DEG, roll = clamp(num(p, 'roll', 19), -90, 90) * DEG;
    const turn = clamp(num(p, 'turn', 35), -180, 180) * DEG, fov = clamp(num(p, 'lens', 38), 5, 150) * DEG;
    const f = S0 / 2 / Math.tan(fov / 2), cx = W / 2, cy = H / 2 + KP.shift * S0;
    const ct = Math.cos(tilt), st = Math.sin(tilt), cr = Math.cos(roll), sr = Math.sin(roll), cu = Math.cos(turn), su = Math.sin(turn);
    // straight down (+y up the frame), tilted toward +y, rolled about the way it looks, turned about the upright
    const F0 = [0, st, -ct], R0 = [1, 0, 0], D0 = [0, -ct, -st];
    const R1 = [R0[0] * cr + D0[0] * sr, R0[1] * cr + D0[1] * sr, R0[2] * cr + D0[2] * sr];
    const D1 = [D0[0] * cr - R0[0] * sr, D0[1] * cr - R0[1] * sr, D0[2] * cr - R0[2] * sr];
    const rz = (a) => [a[0] * cu - a[1] * su, a[0] * su + a[1] * cu, a[2]];
    const F = rz(F0), R = rz(R1), D = rz(D1);
    const mx = W / 2 - cx, my = H / 2 - cy;
    const d = [R[0] * mx + D[0] * my + F[0] * f, R[1] * mx + D[1] * my + F[1] * f, R[2] * mx + D[2] * my + F[2] * f];
    const dl = Math.hypot(d[0], d[1], d[2]), down = Math.max(KP.down, -d[2] / dl); // (a view near the horizon: as from a fair height still)
    const cells = clamp(num(p, 'cells', 16), 1, 400);
    const hc = ((cells * f) / S0) * down;
    const fl = Math.hypot(F[0], F[1]) || 1, fh = Math.hypot(F[0], F[1]) > 1e-6 ? [F[0] / fl, F[1] / fl] : [-D[0] / Math.hypot(D[0], D[1]), -D[1] / Math.hypot(D[0], D[1])];
    return { F, R, D, f, cx, cy, hc, fh, rh: [fh[1], -fh[0]] };
  }

  /* ---- the pCity ---------------------------------------------------------------------- */
  // smooth noise over the pCity, 0 .. 1 (value noise on a grid of sc cells)
  function vnoise(seed, x, y, sc, k) {
    const gx = x / sc, gy = y / sc, ix = Math.floor(gx), iy = Math.floor(gy), fx = smooth(gx - ix), fy = smooth(gy - iy);
    const a = hash(seed, ix, iy, k), b = hash(seed, ix + 1, iy, k), c = hash(seed, ix, iy + 1, k), d = hash(seed, ix + 1, iy + 1, k);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  // a block's lots: cut in two across its longer side, again and again
  function pSplit(r, x0, y0, x1, y1, out) {
    const w = x1 - x0, h = y1 - y0;
    if (w * h <= 1 || (w <= 3 && h <= 3 && r.next() < (w * h <= 2 ? 0.7 : 0.38))) { out.push([x0, y0, x1, y1]); return; }
    if (w > h || (w === h && r.next() < 0.5)) { const c = x0 + r.int(1, w - 1); pSplit(r, x0, y0, c, y1, out); pSplit(r, c, y0, x1, y1, out); }
    else { const c = y0 + r.int(1, h - 1); pSplit(r, x0, y0, x1, c, out); pSplit(r, x0, c, x1, y1, out); }
  }
  // A block's boxes, twelve numbers each: x0, y0, z0, x1, y1, z1 (cells), two random numbers of the box's own, its
  // building's number, a random number of the building's, its tower's number in the lot and how tall that tower is.
  const STRIDE = 12;
  function pBlock(seed, bx, by, P) {
    const B = KP.block, r = PL.rng.create((Math.floor(hash(seed, bx, by, 0x6375) * 4294967296) >>> 0) || 1);
    const lots = [], out = [];
    pSplit(r, bx * B, by * B, bx * B + B, by * B + B, lots);
    lots.forEach((L, i) => pBuilding(seed, r, L, out, P, (bx * 92821 + by * 68917) * 64 + i));
    return out;
  }
  function pBuilding(seed, r, L, out, P, bid) {
    const [x0, y0, x1, y1] = L, w = x1 - x0, h = y1 - y0, g = P.gap, Hm = P.hmax;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const nT = vnoise(seed, mx, my, KP.district, 1), nC = vnoise(seed, mx, my, KP.district * 0.8, 2);
    const ub = r.next(), lot = [x0 + g, y0 + g, x1 - g, y1 - g];
    const boxes = []; // this lot's boxes so far: [x0, y0, z0, x1, y1, z1, u]
    const free = (b) => {
      for (const q of boxes) if (b[0] < q[3] - 1e-6 && q[0] < b[3] - 1e-6 && b[1] < q[4] - 1e-6 && q[1] < b[4] - 1e-6 && b[2] < q[5] - 1e-6 && q[2] < b[5] - 1e-6) return false;
      return true;
    };
    const put = (b, u = r.next()) => {
      if (b[3] - b[0] > 0.06 && b[4] - b[1] > 0.06 && b[5] - b[2] > 0.02 && free(b)) { b[6] = u; boxes.push(b); return true; }
      return false;
    };
    // the district: towers where the first field runs high, columns where the second does, low blocks elsewhere
    const edge = (x, a) => smooth(clamp01((x - (1 - a) + KP.soft) / (2 * KP.soft)));
    const dT = P.towers > 0 ? edge(nT, P.towers) : 0, dC = P.columns > 0 ? edge(nC, P.columns) * (1 - dT) : 0;
    const big = Math.min(w, h) >= 2 || w * h >= 3, pick = r.next();
    let kind = 'cubes';
    if (pick < dT * 0.92 && big) kind = 'tower';
    else if (pick < dT * 0.92) kind = 'stack';
    else if (pick < dT * 0.92 + dC * 0.92 && Math.max(w, h) >= 2) kind = 'columns';
    else if (pick < dT * 0.92 + dC * 0.92) kind = 'stack';
    else if (r.next() < 0.2 + 0.5 * P.stacks) kind = big && r.next() < 0.3 ? 'tower' : 'stack';
    if (kind === 'stack' && w * h > 4) kind = big && r.next() < 0.4 ? 'tower' : 'cubes'; // (no broad flat stacks)
    const lift = kind === 'tower' ? 0.7 + 0.3 * dT : 1;
    if (kind === 'tower') {
      // a tower over a big part of the lot (all of it now and then), the rest of the lot built low round it
      const lw0 = lot[2] - lot[0], lh0 = lot[3] - lot[1], whole = r.next() < 0.3;
      const cw = whole ? lw0 : lw0 * r.float(0.5, 0.85), ch = whole ? lh0 : lh0 * r.float(0.5, 0.85);
      const ox = lot[0] + (lw0 - cw) * Math.round(r.next() * 2) / 2, oy = lot[1] + (lh0 - ch) * Math.round(r.next() * 2) / 2;
      const ht = Hm * lift * (KP.tower[0] + (KP.tower[1] - KP.tower[0]) * Math.pow(r.next(), 1.4));
      let tx0 = ox, ty0 = oy, tx1 = ox + cw, ty1 = oy + ch;
      if (ht > Hm * 0.45 && r.next() < 0.15 + 0.5 * P.stacks) {
        // a column of boxes up one side, from the ground most of the way up
        const side = r.int(0, 3), m = Math.min(r.float(0.25, 0.5), (side < 2 ? cw : ch) * 0.35);
        let sx0 = tx0, sy0 = ty0, sx1 = tx1, sy1 = ty1;
        if (side === 0) { sx1 = tx0 + m; tx0 = sx1 + 2 * g; } else if (side === 1) { sx0 = tx1 - m; tx1 = sx0 - 2 * g; }
        else if (side === 2) { sy1 = ty0 + m; ty0 = sy1 + 2 * g; } else { sy0 = ty1 - m; ty1 = sy0 - 2 * g; }
        const top = ht * r.float(0.5, 0.97), alongX = side >= 2;
        let z = 0;
        while (z < top - 0.15) {
          const z1 = Math.min(top, z + Hm * r.float(0.04, 0.2));
          const a0 = alongX ? sx0 : sy0, a1 = alongX ? sx1 : sy1, parts = r.next() < 0.65 ? 1 : 2;
          for (let k = 0; k < parts; k++) {
            const c0 = a0 + ((a1 - a0) * k) / parts + (k ? g : 0), c1 = a0 + ((a1 - a0) * (k + 1)) / parts - (k < parts - 1 ? g : 0);
            put(alongX ? [c0, sy0, z, c1, sy1, z1] : [sx0, c0, z, sx1, c1, z1]);
          }
          z = z1 + (r.next() < 0.4 ? 2 * g : 0);
        }
      }
      put([tx0, ty0, 0, tx1, ty1, ht]);
      if (!whole) {
        const low = Hm * r.float(0.06, 0.2), q = 2 * g;
        // the strips beside it (each cut in one to three)
        const strips = [[lot[0], lot[1], ox - q, lot[3]], [ox + cw + q, lot[1], lot[2], lot[3]], [ox, lot[1], ox + cw, oy - q], [ox, oy + ch + q, ox + cw, lot[3]]];
        for (const [s0, t0, s1, t1] of strips) {
          if (s1 - s0 < 0.15 || t1 - t0 < 0.15) continue;
          const alongX = s1 - s0 >= t1 - t0, len = alongX ? s1 - s0 : t1 - t0, parts = Math.max(1, Math.min(3, Math.round(len / r.float(0.6, 1.4))));
          for (let k = 0; k < parts; k++) {
            const c0 = (alongX ? s0 : t0) + (len * k) / parts + (k ? g : 0), c1 = (alongX ? s0 : t0) + (len * (k + 1)) / parts - (k < parts - 1 ? g : 0);
            const hz = low * r.float(0.6, 1.4);
            put(alongX ? [c0, t0, 0, c1, t1, hz] : [s0, c0, 0, s1, c1, hz]);
          }
        }
      }
    } else if (kind === 'columns') {
      // rows of thin columns, a cell deep: most standing tall, some short with a box on top
      const alongX = w >= h, len = alongX ? w : h, dep = alongX ? h : w;
      const base = Hm * (KP.column[0] + (KP.column[1] - KP.column[0]) * r.next());
      for (let q = 0; q < dep; q++) {
        const d0 = (alongX ? y0 : x0) + q + g, d1 = (alongX ? y0 : x0) + q + 1 - g;
        const a1 = (alongX ? x0 : y0) + len - g;
        let a = (alongX ? x0 : y0) + g;
        while (a < a1 - 0.12) {
          let e = Math.min(a1, a + r.float(0.22, 0.48));
          if (a1 - e < 0.2) e = a1;
          const tall = r.next() < 0.62, hh = base * (tall ? r.float(0.82, 1.18) : r.float(0.25, 0.6));
          put(alongX ? [a, d0, 0, e, d1, hh] : [d0, a, 0, d1, e, hh]);
          if (!tall && r.next() < 0.65) {
            const s0 = Math.min(0.04, (e - a) * 0.15), hz = Hm * r.float(0.025, 0.07);
            put(alongX ? [a + s0, d0 + s0, hh, e - s0, d1 - s0, hh + hz] : [d0 + s0, a + s0, hh, d1 - s0, e - s0, hh + hz]);
          }
          a = e + 2 * g;
        }
      }
    } else if (kind === 'stack') {
      // a stack: a box with others piled on it, now and then slab on slab
      let ax0 = lot[0], ay0 = lot[1], ax1 = lot[2], ay1 = lot[3], z = 0;
      const n = 2 + r.int(0, 1 + Math.round(2 * P.stacks)), slabs = r.next() < 0.4;
      let u = r.next();
      for (let s = 0; s < n; s++) {
        const hz = slabs && s > 0 ? Hm * r.float(0.02, 0.06) : Hm * (s === 0 ? KP.stack[0] + (KP.stack[1] - KP.stack[0]) * r.next() : r.float(0.03, 0.12));
        put([ax0, ay0, z, ax1, ay1, z + hz], slabs ? (u = s ? 1 - u : u) : r.next());
        z += hz;
        const iw = ax1 - ax0, ih = ay1 - ay0;
        if (iw < 0.4 || ih < 0.4 || z > Hm * 0.92) break;
        const k = slabs ? r.float(0.7, 0.95) : r.float(0.4, 0.85);
        const nw = Math.max(0.2, iw * (slabs ? k : r.float(0.4, 0.85))), nh = Math.max(0.2, ih * k);
        const ox = ax0 + g + Math.max(0, iw - nw - 2 * g) * r.next(), oy = ay0 + g + Math.max(0, ih - nh - 2 * g) * r.next();
        ax0 = ox; ay0 = oy; ax1 = Math.min(ox + nw, ax1 - g); ay1 = Math.min(oy + nh, ay1 - g);
      }
    } else {
      // cubes, one to a cell, about as tall as wide, now and then with a slab or a smaller cube on top
      const hc0 = Hm * (KP.cube[0] + (KP.cube[1] - KP.cube[0]) * r.next());
      for (let i = x0; i < x1; i++) for (let j = y0; j < y1; j++) {
        const hz = hc0 * r.float(0.75, 1.25);
        put([i + g, j + g, 0, i + 1 - g, j + 1 - g, hz]);
        const top = r.next();
        if (top < 0.18 + 0.3 * P.stacks) {
          const s = r.float(0.05, 0.16);
          put([i + g + s, j + g + s, hz, i + 1 - g - s, j + 1 - g - s, hz + Hm * r.float(0.012, 0.03)]);
        } else if (top < 0.25 + 0.4 * P.stacks) {
          const s = r.float(0.15, 0.3);
          put([i + g + s, j + g + s, hz, i + 1 - g - s, j + 1 - g - s, hz + hc0 * r.float(0.3, 0.7)]);
        }
      }
    }
    if (!boxes.length) return;
    // boxes added on: on top of a box, or out from its side at some height (touching it or a hair off), in the lot
    const base = boxes.length, tries = Math.round((kind === 'tower' ? 4 : kind === 'stack' ? 2 : kind === 'columns' ? 1.5 : 0) * P.stacks * (0.5 + r.next()) * Math.sqrt(w * h) * KP.addOn);
    for (let a = 0; a < tries * 5 && boxes.length - base < tries; a++) {
      const q = boxes[r.int(0, boxes.length - 1)], qw = q[3] - q[0], qh = q[4] - q[1], qz = q[5] - q[2];
      let b;
      if (r.next() < 0.25) {
        const sw = Math.max(0.2, qw * r.float(0.35, 0.9)), sh = Math.max(0.2, qh * r.float(0.35, 0.9));
        const sx = q[0] + (qw - sw) * r.next(), sy = q[1] + (qh - sh) * r.next();
        b = [sx, sy, q[5], sx + sw, sy + sh, q[5] + Math.min(Hm * r.float(0.02, 0.1), Hm - q[5])];
      } else {
        const side = r.int(0, 3), off = r.next() < 0.6 ? 0 : 2 * g, dep = r.float(0.25, 0.9);
        const z0 = kind === 'columns' && r.next() < 0.6 ? 0 : q[2] + qz * r.next() * 0.85, z1 = Math.min(Hm, z0 + Hm * r.float(0.03, 0.12));
        const ext = side < 2 ? qh : qw, l = Math.max(0.3, ext * r.float(0.5, 1.4)), c0 = (side < 2 ? q[1] : q[0]) + (ext - l) * r.next();
        if (side === 0) b = [q[0] - off - dep, c0, z0, q[0] - off, c0 + l, z1];
        else if (side === 1) b = [q[3] + off, c0, z0, q[3] + off + dep, c0 + l, z1];
        else if (side === 2) b = [c0, q[1] - off - dep, z0, c0 + l, q[1] - off, z1];
        else b = [c0, q[4] + off, z0, c0 + l, q[4] + off + dep, z1];
      }
      b[0] = Math.max(b[0], lot[0]); b[1] = Math.max(b[1], lot[1]); b[3] = Math.min(b[3], lot[2]); b[4] = Math.min(b[4], lot[3]);
      if (b[3] - b[0] < 0.18 || b[4] - b[1] < 0.18) continue;
      put(b);
    }
    // the lot's towers: the boxes whose footprints overlap rise and sink together (so they never run into each other)
    const unit = boxes.map((_, i) => i), root = (i) => { while (unit[i] !== i) i = unit[i] = unit[unit[i]]; return i; };
    for (let i = 1; i < boxes.length; i++) for (let j = 0; j < i; j++) {
      const a = boxes[i], b = boxes[j];
      if (a[0] < b[3] - 1e-6 && b[0] < a[3] - 1e-6 && a[1] < b[4] - 1e-6 && b[1] < a[4] - 1e-6) unit[root(i)] = root(j);
    }
    // the inks lean one way or the other by district (and thin columns toward the paper)
    const lean = (vnoise(seed, mx, my, KP.district * 1.3, 3) - 0.5) * KP.lean[0] + (kind === 'columns' ? KP.lean[1] : 0);
    const top = new Map();
    boxes.forEach((q, i) => top.set(root(i), Math.max(top.get(root(i)) || 0, q[5])));
    boxes.forEach((q, i) => {
      const tall = kind === 'columns' && q[2] === 0 ? lean : lean - (kind === 'columns' ? KP.lean[1] : 0);
      out.push(q[0], q[1], q[2], q[3], q[4], q[5], clamp01(q[6] + tall), r.next(), bid, clamp01(ub + lean), root(i), top.get(root(i)));
    });
  }
  // the blocks already built (for the settings they were built with)
  const pCity = { key: '', blocks: new Map() };
  function pBlockAt(seed, bx, by, P) {
    const k = bx + ',' + by;
    let b = pCity.blocks.get(k);
    if (!b) {
      if (pCity.blocks.size > 6000) pCity.blocks.clear();
      b = pBlock(seed, bx, by, P);
      pCity.blocks.set(k, b);
    }
    return b;
  }

  /* ---- drawing order ---------------------------------------------------------------- */
  // the convex hull of n points (xy pairs in P), clockwise on screen
  function hull(P, n) {
    const idx = [];
    for (let i = 0; i < n; i++) idx.push(i);
    idx.sort((a, b) => P[2 * a] - P[2 * b] || P[2 * a + 1] - P[2 * b + 1]);
    const cross = (o, a, b) => (P[2 * a] - P[2 * o]) * (P[2 * b + 1] - P[2 * o + 1]) - (P[2 * a + 1] - P[2 * o + 1]) * (P[2 * b] - P[2 * o]);
    const lo = [], up = [];
    for (const i of idx) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], i) <= 0) lo.pop(); lo.push(i); }
    for (let k = idx.length - 1; k >= 0; k--) { const i = idx[k]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], i) <= 0) up.pop(); up.push(i); }
    lo.pop(); up.pop();
    const h = lo.concat(up), out = [];
    for (const i of h) out.push(P[2 * i], P[2 * i + 1]);
    let a = 0;
    for (let i = 0, m = out.length; i < m; i += 2) a += out[i] * out[(i + 3) % m] - out[(i + 2) % m] * out[i + 1];
    if (a < 0) { const rev = []; for (let i = out.length - 2; i >= 0; i -= 2) rev.push(out[i], out[i + 1]); return rev; }
    return out;
  }
  // whether two convex polygons come within e of each other
  function near(A, B, e) {
    const axes = (P, Q) => {
      for (let i = 0, n = P.length; i < n; i += 2) {
        const ex = P[(i + 2) % n] - P[i], ey = P[(i + 3) % n] - P[i + 1], l = Math.hypot(ex, ey);
        if (l < 1e-9) continue;
        const nx = -ey / l, ny = ex / l;
        let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
        for (let k = 0; k < n; k += 2) { const v = P[k] * nx + P[k + 1] * ny; if (v < a0) a0 = v; if (v > a1) a1 = v; }
        for (let k = 0, m = Q.length; k < m; k += 2) { const v = Q[k] * nx + Q[k + 1] * ny; if (v < b0) b0 = v; if (v > b1) b1 = v; }
        if (b0 > a1 + e || a0 > b1 + e) return false;
      }
      return true;
    };
    return axes(A, B) && axes(B, A);
  }

  /* ---- drawing it -------------------------------------------------------------------- */
  function buildPersp({ W, H, seed, p: settings, colors, t = 0, anim, region }) {
    const p = perspOf(settings);
    const n = colors.length, R0 = region || { x0: 0, y0: 0, x1: W, y1: H };
    const S0 = Math.min(W, H), v = viewOf(W, H, p), hc = v.hc;
    const P = {
      towers: clamp01(num(p, 'towers', 26) / 100), columns: clamp01(num(p, 'columns', 42) / 100), stacks: clamp01(num(p, 'stacks', 48) / 100),
      gap: KP.gap[0] + (KP.gap[1] - KP.gap[0]) * clamp01(num(p, 'gaps', 34) / 100),
      hmax: (clamp(num(p, 'height', 43), 1, 97) / 100) * hc,
    };
    const ckey = [seed, P.towers, P.columns, P.stacks, P.gap, P.hmax.toFixed(6)].join();
    if (ckey !== pCity.key) { pCity.key = ckey; pCity.blocks.clear(); }

    // the motion (the loop's first frame is the pCity at rest)
    const tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0;
    const k = amount > 0 ? Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 6) * amount)) : 0;
    const mode = p.motion === 'rise' ? 'rise' : 'pulse', amt = clamp(num(p, 'amount', 100), 0, 200) / 100;
    const ph = (k * tt) % 1, live = k > 0 && amt > 0;
    const C = [0, 0, hc], { F, R, D, f, cx, cy } = v;
    // Pulse: each tower now and then rises (or sinks) and settles back, once in each k-th of the loop, at a time and
    // for a while of its own (the same every loop)
    const KQ = KP.pulse, pulseAt = (bid, uid, top) => {
      const u = tt * k, j = Math.min(k - 1, Math.floor(u)), w0 = u - j, h = (s) => hash(bid | 0, uid, j, s);
      if (h(0x31) >= KQ.share) return 1;
      const d = KQ.dur[0] + (KQ.dur[1] - KQ.dur[0]) * h(0x32), s0 = KQ.margin + (1 - 2 * KQ.margin - d) * h(0x33), w = (w0 - s0) / d;
      if (w <= 0 || w >= 1) return 1;
      const e = smooth(Math.min(1, w / KQ.ease)) * smooth(Math.min(1, (1 - w) / KQ.ease));
      const a = (KQ.up[0] + (KQ.up[1] - KQ.up[0]) * h(0x34)) * amt, gain = clamp((KQ.ref * P.hmax) / Math.max(1e-6, top), KQ.gain[0], KQ.gain[1]);
      return h(0x35) < KQ.sink ? 1 - Math.min(KQ.deep, a * KQ.down) * e : 1 + a * gain * e;
    };
    // the ground the frame can see, and above it up to the tallest towers (sn, sf: how far ahead of the eye the
    // nearest and the furthest of it lie)
    const lift = live ? (mode === 'rise' ? KP.rise.lift : KP.pulse.up[1] * KP.pulse.gain[0]) * amt : 0; // (the tallest towers rise least)
    const zTop = P.hmax * (1 + lift) * 1.05;
    let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity, sn = Infinity, sf = -Infinity;
    const lim = KP.far * hc, pad = Math.max(R0.x1 - R0.x0, R0.y1 - R0.y0) * 0.02;
    for (const [u, w] of [[R0.x0 - pad, R0.y0 - pad], [R0.x1 + pad, R0.y0 - pad], [R0.x1 + pad, R0.y1 + pad], [R0.x0 - pad, R0.y1 + pad]]) {
      const dx = R[0] * (u - cx) + D[0] * (w - cy) + F[0] * f, dy = R[1] * (u - cx) + D[1] * (w - cy) + F[1] * f, dz = R[2] * (u - cx) + D[2] * (w - cy) + F[2] * f;
      for (const z of [0, zTop]) {
        let s = dz < -1e-9 ? (z - C[2]) / dz : Infinity, hx = dx * s, hy = dy * s, hl = Math.hypot(hx, hy);
        if (!(hl <= lim)) { const dl = Math.hypot(dx, dy) || 1; hx = (dx / dl) * lim; hy = (dy / dl) * lim; }
        gx0 = Math.min(gx0, C[0] + hx); gx1 = Math.max(gx1, C[0] + hx); gy0 = Math.min(gy0, C[1] + hy); gy1 = Math.max(gy1, C[1] + hy);
        const along = hx * v.fh[0] + hy * v.fh[1];
        if (z === 0) { sn = Math.min(sn, along); sf = Math.max(sf, along); }
      }
    }
    // Rise: a swell crossing the pCity from the ground nearest in view to past the furthest, as wide as it looks the
    // same size all the way, moving evenly up the frame; it grows as it comes in and dies down as it goes, so the
    // loop starts and ends with the pCity at rest
    let swell = null;
    const q = ph / KP.rise.span; // how far across the swell is (1 and over: gone, the city at rest)
    if (lift > 0 && mode === 'rise' && q < 1) {
      const half = (c) => KP.rise.half * Math.hypot(hc, c), tilt = Math.acos(clamp(-F[2], -1, 1));
      const c0 = sn - half(sn) * 0.5, c1 = sf + half(sf) * 0.2, up = (c) => Math.tan(clamp(Math.atan2(c, hc) - tilt, -1.45, 1.45));
      const y0 = up(c0), y1 = up(c1), c = hc * Math.tan(tilt + Math.atan(y0 + (y1 - y0) * q));
      const env = smooth(clamp01(q / KP.rise.ease[0])) * smooth(clamp01((1 - q) / KP.rise.ease[1]));
      swell = { c, half: half(c), lift: lift * env };
    }
    const B = KP.block, bx0 = Math.floor(gx0 / B), bx1 = Math.floor(gx1 / B), by0 = Math.floor(gy0 / B), by1 = Math.floor(gy1 / B);
    // the blocks, nearest first
    const blocks = [];
    for (let by = by0; by <= by1; by++) for (let bx = bx0; bx <= bx1; bx++) {
      const ddx = clamp(C[0], bx * B, bx * B + B) - C[0], ddy = clamp(C[1], by * B, by * B + B) - C[1];
      if (Math.hypot(ddx, ddy) <= lim) blocks.push([Math.hypot(ddx, ddy), bx, by]);
    }
    blocks.sort((a, b) => a[0] - b[0]);

    // the boxes in sight: their corners on screen, what shows of them
    const lw = (clamp(num(p, 'width', 3), 0, 40) * S0) / 1000, hw = lw / 2;
    const inner = clamp01(num(p, 'inner', 65) / 100);
    const nearZ = KP.near * hc, X0 = R0.x0 - lw, Y0 = R0.y0 - lw, X1 = R0.x1 + lw, Y1 = R0.y1 + lw;
    const vis = [], pt = new Float64Array(16);
    let total = 0;
    const proj = (x, y, z, o) => {
      const dx = x - C[0], dy = y - C[1], dz = z - C[2];
      const zc = dx * F[0] + dy * F[1] + dz * F[2];
      pt[o] = cx + (f * (dx * R[0] + dy * R[1] + dz * R[2])) / zc;
      pt[o + 1] = cy + (f * (dx * D[0] + dy * D[1] + dz * D[2])) / zc;
      return zc;
    };
    for (const [, bx, by] of blocks) {
      if (total > KP.most) break;
      // a whole block out of sight is passed over
      let ok = true, u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
      for (let c = 0; c < 8 && ok; c++) {
        const zc = proj(bx * B + (c & 1 ? B : 0), by * B + (c & 2 ? B : 0), c & 4 ? zTop : 0, 0);
        if (zc < nearZ) ok = false;
        else { u0 = Math.min(u0, pt[0]); u1 = Math.max(u1, pt[0]); v0 = Math.min(v0, pt[1]); v1 = Math.max(v1, pt[1]); }
      }
      if (ok && (u1 < X0 || u0 > X1 || v1 < Y0 || v0 > Y1)) continue;
      const A = pBlockAt(seed, bx, by, P);
      for (let i = 0; i < A.length; i += STRIDE) {
        let z0 = A[i + 2], z1 = A[i + 5];
        if (swell) {
          // the building rises with the swell (all its boxes, in proportion)
          const s = ((A[i] + A[i + 3]) / 2 - C[0]) * v.fh[0] + ((A[i + 1] + A[i + 4]) / 2 - C[1]) * v.fh[1];
          const d = Math.abs(s - swell.c) / swell.half;
          if (d < 1) { const m = 1 + swell.lift * smooth(1 - d); z0 *= m; z1 *= m; }
        } else if (lift > 0 && mode === 'pulse') { const m = pulseAt(A[i + 8], A[i + 10], A[i + 11]); z0 *= m; z1 *= m; }
        if (z1 > hc * 0.97) { const m = (hc * 0.97) / z1; z0 *= m; z1 *= m; }
        const x0 = A[i], y0 = A[i + 1], x1 = A[i + 3], y1 = A[i + 4];
        let bad = false, a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
        for (let c = 0; c < 8; c++) {
          if (proj(c & 1 ? x1 : x0, c & 2 ? y1 : y0, c & 4 ? z1 : z0, 2 * c) < nearZ) { bad = true; break; }
          const u = pt[2 * c], w = pt[2 * c + 1];
          if (u < a0) a0 = u; if (u > a1) a1 = u; if (w < b0) b0 = w; if (w > b1) b1 = w;
        }
        if (bad || a1 < X0 || a0 > X1 || b1 < Y0 || b0 > Y1) continue;
        total++;
        const sx = C[0] < x0 ? -1 : C[0] > x1 ? 1 : 0, sy = C[1] < y0 ? -1 : C[1] > y1 ? 1 : 0;
        vis.push({ x0, y0, z0, x1, y1, z1, u: A[i + 6], w: A[i + 7], bid: A[i + 8], ub: A[i + 9], sx, sy, P: Float64Array.from(pt), hull: hull(pt, 8), bb: [a0, b0, a1, b1] });
      }
    }

    // which pairs overlap on screen, and which of each pair is further from the eye
    const N = vis.length, E = lw + 1;
    const nb = Array.from({ length: N }, () => []); // [j, rel]: rel 1: j goes first, -1: this one goes first, 0: either
    if (N) {
      const rw = R0.x1 - R0.x0 + 2 * lw, rh = R0.y1 - R0.y0 + 2 * lw;
      const gs = Math.max(4, Math.sqrt((rw * rh) / N) * 1.5), gw = Math.ceil(rw / gs) + 1, gh = Math.ceil(rh / gs) + 1;
      const cellsOf = (b) => [clamp(Math.floor((b.bb[0] - E - X0) / gs), 0, gw - 1), clamp(Math.floor((b.bb[2] + E - X0) / gs), 0, gw - 1), clamp(Math.floor((b.bb[1] - E - Y0) / gs), 0, gh - 1), clamp(Math.floor((b.bb[3] + E - Y0) / gs), 0, gh - 1)];
      const grid = new Map(), stamp = new Int32Array(N).fill(-1);
      for (let i = 0; i < N; i++) {
        const A = vis[i], [c0, c1, r0, r1] = cellsOf(A);
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
          const key = r * gw + c, L = grid.get(key);
          if (L) {
            for (const j of L) {
              if (stamp[j] === i) continue;
              stamp[j] = i;
              const Bx = vis[j];
              if (Bx.bb[0] > A.bb[2] + E || A.bb[0] > Bx.bb[2] + E || Bx.bb[1] > A.bb[3] + E || A.bb[1] > Bx.bb[3] + E) continue;
              if (!near(A.hull, Bx.hull, E)) continue;
              // can A hide B, can B hide A? A plane between them with the eye on one's side: that one can't be hidden
              let ab = true, ba = true;
              const lo = [A.x0, A.y0, A.z0], hi = [A.x1, A.y1, A.z1], lo2 = [Bx.x0, Bx.y0, Bx.z0], hi2 = [Bx.x1, Bx.y1, Bx.z1];
              for (let q = 0; q < 3; q++) {
                if (hi[q] <= lo2[q] + 1e-9) { if (C[q] >= lo2[q]) ab = false; if (C[q] <= hi[q]) ba = false; }
                else if (hi2[q] <= lo[q] + 1e-9) { if (C[q] >= lo[q]) ba = false; if (C[q] <= hi2[q]) ab = false; }
              }
              const rel = ab && !ba ? 1 : ba && !ab ? -1 : 0; // 1: A may hide B, so B goes first
              nb[i].push(j, rel); nb[j].push(i, -rel);
            }
            L.push(i);
          } else grid.set(key, [i]);
        }
      }
    }
    // the order: the furthest first, as far as the pairs allow (a ring that allows none is broken at its furthest box)
    const dist = new Float64Array(N);
    for (let i = 0; i < N; i++) { const b = vis[i]; dist[i] = Math.hypot((b.x0 + b.x1) / 2 - C[0], (b.y0 + b.y1) / 2 - C[1], (b.z0 + b.z1) / 2 - C[2]); }
    const indeg = new Int32Array(N);
    for (let i = 0; i < N; i++) { const L = nb[i]; for (let q = 0; q < L.length; q += 2) if (L[q + 1] === 1) indeg[i]++; }
    // (a heap of the boxes nothing is waiting on, furthest on top)
    const heap = [];
    const hpush = (i) => { heap.push(i); let c = heap.length - 1; while (c > 0) { const pa = (c - 1) >> 1; if (dist[heap[pa]] >= dist[heap[c]]) break; [heap[pa], heap[c]] = [heap[c], heap[pa]]; c = pa; } };
    const hpop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && dist[heap[l]] > dist[heap[m]]) m = l; if (r < heap.length && dist[heap[r]] > dist[heap[m]]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    for (let i = 0; i < N; i++) if (!indeg[i]) hpush(i);
    const order = [], done = new Uint8Array(N);
    let rest = null;
    while (order.length < N) {
      let i;
      if (heap.length) i = hpop();
      else {
        if (!rest) { rest = Array.from({ length: N }, (_, q) => q).sort((a, b) => dist[b] - dist[a]); }
        i = rest.find((q) => !done[q]);
      }
      if (done[i]) continue;
      done[i] = 1; order.push(i);
      const L = nb[i];
      for (let q = 0; q < L.length; q += 2) if (L[q + 1] === -1) { const j = L[q]; if (!done[j] && --indeg[j] === 0) hpush(j); }
    }
    // the levels: each box a level above every box drawn before it that it overlaps
    const lev = new Int32Array(N);
    let levels = 0;
    for (const i of order) {
      let m = 0;
      const L = nb[i];
      for (let q = 0; q < L.length; q += 2) { const j = L[q]; if (lev[j] > m) m = lev[j]; }
      lev[i] = m + 1;
      if (m + 1 > levels) levels = m + 1;
    }

    // the inks: the share in the ink, now and then an accent; the lines in the paper or the ink, whichever shows more
    const inkShare = clamp01(num(p, 'ink', 48) / 100), accShare = n > 2 ? clamp01(num(p, 'accents', 30) / 100) : 0, byB = p.by === 'building';
    const lum = colors.map((c) => PL.color.luminance(c)), lineOf = colors.map((c, i) => (i === PAPER ? INK : i === INK ? PAPER : Math.abs(lum[i] - lum[PAPER]) > Math.abs(lum[i] - lum[INK]) ? PAPER : INK));
    const inkOf = (b) => {
      const u = byB ? b.ub : b.u, w = byB ? hash(b.bid, 7, 0, 3) : b.w;
      if (w < accShare) return ACC + Math.min(n - 3, Math.floor(hash(byB ? b.bid : Math.floor(b.u * 1e9), 11, 0, 5) * (n - 2)));
      return u < inkShare ? INK : PAPER;
    };

    // draw
    const scene = new PL.Scene(W, H, colors[PAPER], PAPER), names = roles(n);
    const band = (Ly, ax, ay, bx, by, h) => {
      const L = Math.hypot(bx - ax, by - ay);
      if (L < 1e-9) return;
      const dx = ((bx - ax) / L) * h, dy = ((by - ay) / L) * h;
      PL.Scene.quad(Ly, ax - dx - dy, ay - dy + dx, bx + dx - dy, by + dy + dx, bx + dx + dy, by + dy - dx, ax - dx + dy, ay - dy - dx);
    };
    const start = new Int32Array(levels + 2);
    for (let i = 0; i < N; i++) start[lev[i] + 1]++;
    for (let l = 1; l <= levels + 1; l++) start[l] += start[l - 1];
    const fillAt = start.slice(), byLev = new Int32Array(N);
    for (let i = 0; i < N; i++) byLev[fillAt[lev[i]]++] = i;
    const hi = hw * KP.innerW;
    for (let lv = 1; lv <= levels; lv++) {
      for (let s = start[lv]; s < start[lv + 1]; s++) {
        const b = vis[byLev[s]], ci = inkOf(b);
        b.ci = ci;
        PL.Scene.poly(scene.layer(`f${lv}.${ci}`, colors[ci], names[ci], ci), b.hull);
      }
      if (lw <= 0) continue;
      for (let s = start[lv]; s < start[lv + 1]; s++) {
        const b = vis[byLev[s]], li = lineOf[b.ci], Ly = scene.layer(`l${lv}.${li}`, colors[li], names[li] + ' lines', li), Hh = b.hull;
        for (let q = 0, m = Hh.length; q < m; q += 2) band(Ly, Hh[q], Hh[q + 1], Hh[(q + 2) % m], Hh[(q + 3) % m], hw);
        if (inner <= 0) continue;
        // the edges between its faces, out from the corner nearest the eye (each drawn so far, the same every frame)
        const Pc = b.P, c = (ix, iy, iz) => 2 * (ix | (iy << 1) | (iz << 2));
        const seg = (ja, jb, e) => {
          const hh = hash(Math.floor(b.u * 1e9), e, 0, 9), h2 = hash(Math.floor(b.u * 1e9), e, 1, 9);
          if (hh < 0.12) return;
          const a = hh < 0.4 ? 0.15 + 0.3 * h2 : 0, z = Math.min(1, inner * (0.55 + 0.45 * hash(Math.floor(b.u * 1e9), e, 2, 9)) * (a > 0 ? 0.8 : 1) + a * 0.5);
          if (z <= a + 0.05) return;
          const ax = Pc[ja], ay = Pc[ja + 1], ex = Pc[jb] - ax, ey = Pc[jb + 1] - ay;
          band(Ly, ax + ex * a, ay + ey * a, ax + ex * z, ay + ey * z, hi);
        };
        const ix = b.sx > 0 ? 1 : 0, iy = b.sy > 0 ? 1 : 0;
        if (b.sx && b.sy) {
          const J = c(ix, iy, 1);
          seg(J, c(1 - ix, iy, 1), 0); seg(J, c(ix, 1 - iy, 1), 1); seg(J, c(ix, iy, 0), 2);
        } else if (b.sx) seg(c(ix, 0, 1), c(ix, 1, 1), 3);
        else if (b.sy) seg(c(0, iy, 1), c(1, iy, 1), 4);
      }
    }
    scene.status = `${total.toLocaleString()} boxes`;
    return scene;
  }


  /* ==== Both ============================================================================= */
  function build(args) { return isIso(args.p) ? buildIso(args) : buildPersp(args); }

  // New variation: one of the looks the style is made for, in either view, varied (the colors and the animation
  // stay as they are)
  function randomizePersp(rand) {
    const r = (a, b) => a + (b - a) * rand();
    const looks = [['city', 50], ['giants', 30], ['blocks', 20]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    const P = { view: 'perspective', pcells: 16, pheight: 43, ptowers: 26, columns: 42, stacks: 48, gaps: 34, ink: 48, inner: 65 };
    if (look === 'city') Object.assign(P, { pcells: r(14, 18), pheight: r(42, 56), ptowers: r(20, 40), columns: r(35, 55), stacks: r(45, 70), gaps: r(22, 40), ink: r(40, 52) });
    else if (look === 'giants') Object.assign(P, { pcells: r(12, 16), pheight: r(74, 86), ptowers: r(45, 65), columns: r(15, 30), stacks: r(50, 75), gaps: r(22, 40), ink: r(52, 62) });
    else Object.assign(P, { pcells: r(12, 18), pheight: r(30, 42), ptowers: r(5, 15), columns: r(10, 25), stacks: r(40, 65), gaps: r(25, 40), ink: r(45, 55) });
    const side = rand() < 0.5 ? 1 : -1;
    Object.assign(P, { tilt: r(32, 40), turn: r(30, 42) * side, roll: r(11, 20) * side, lens: r(32, 40), inner: r(55, 85) });
    return P;
  }
  function randomizeIso(rand) {
    const r = (a, b) => a + (b - a) * rand(), pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const looks = [['downtown', 26], ['districts', 24], ['colorful', 18], ['blocks', 18], ['twotone', 14]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    const P = { cells: 26, height: 12, district: 9, towers: 45, rows: 25, density: 92, streets: 0, setbacks: 40, roofs: 25, color: 35, clusters: 85, faces: 'mixed', accents: 14, lines: 1.3, shade: 0 };
    if (look === 'downtown') Object.assign(P, { cells: r(22, 30), height: r(12, 17), district: r(7, 11), towers: r(55, 80), rows: r(5, 20), density: r(88, 96), setbacks: r(25, 55), roofs: r(20, 40), color: r(25, 40), clusters: r(80, 95) });
    else if (look === 'districts') Object.assign(P, { cells: r(26, 36), height: r(11, 16), district: r(11, 16), towers: r(20, 35), rows: r(50, 75), density: r(90, 98), roofs: r(35, 60), color: r(30, 45), clusters: r(70, 90) });
    else if (look === 'colorful') Object.assign(P, { cells: r(16, 22), height: r(8, 12), district: r(6, 10), towers: r(35, 55), rows: r(10, 25), color: r(55, 75), clusters: r(30, 55), roofs: r(25, 45) });
    else if (look === 'blocks') Object.assign(P, { cells: r(14, 20), height: r(5, 7), district: r(8, 12), towers: r(0, 5), rows: r(50, 75), density: r(96, 100), setbacks: r(0, 15), roofs: r(5, 20), color: r(85, 100), clusters: r(30, 60), faces: 'solid', lines: r(1.2, 1.8), shade: r(12, 22) });
    else Object.assign(P, { cells: r(13, 18), height: r(6, 8), district: r(6, 10), towers: 0, rows: r(0, 15), density: r(95, 100), setbacks: r(0, 10), roofs: r(25, 45), color: r(35, 55), clusters: r(75, 92), faces: 'solid', accents: 1, lines: r(0.9, 1.4), shade: r(10, 20) });
    if (rand() < 0.12 && (look === 'downtown' || look === 'districts' || look === 'colorful')) P.streets = pick([0.5, 0.75, 1]);
    return P;
  }

  function randomize(rand) {
    return rand() < 0.5 ? randomizePersp(rand) : Object.assign(randomizeIso(rand), { view: 'isometric' });
  }

  PL.tools.register({
    id: 'metropolis',
    name: 'Metropolis',
    kind: 'Pop art',
    tagline: 'City blocks seen from above',
    about: 'An endless city of boxes seen from above, two ways. In perspective, steeply from above: towers with boxes climbing their sides, rows of thin columns and low cubes, each box in the paper or the ink and drawn round in the other. At the isometric angle: towers stepping back near the top, low blocks and rows of one building repeated, outlined, in bold accents among plain ones. In the animation towers rise and settle back, each at its own time, or a slow swell sweeps into the distance (perspective), or the buildings rise and sink in a slow wave (isometric), in a seamless loop.',
    inks: {
      min: 2, max: 16, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the paper and the ink
      rotateFrom: ACC, // Rotate turns the accents round (the paper and the ink stay)
      hint: 'The paper (the light boxes and plain buildings, and the ground), the ink (the dark boxes and the outlines), then the accents some boxes and buildings take.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How far and how often the city moves (0: still)',
    defaults: {
      palette: 'Riso', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 360 }, // a 15 s loop
      output: { ratio: '3:4' },
      fx: {},
    },
    build,
    randomize,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    recolorable: false, // in Perspective, each accent's lines take the paper or the ink by the colors, so a recolor builds the scene again
    _K: K,
    _KP: KP,
    _view: (W, H, p) => viewOf(W, H, perspOf(p)),
  });
})();
