/* ==========================================================================
   tools/metropolis.js — Metropolis: an isometric city of blocks (vector shapes).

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
   3. Color: the buildings (and the ground between them), the outlines, then
      the accents. Color sets the share of buildings in the accents, Clusters
      how much they gather in blobs that pay no heed to the districts' edges
      (some districts keep to two or three accents of their own). Faces gives
      each face of a colored building an accent of its own (Mixed) or one
      accent to all of them (Solid); Accents sets how many of the accent inks
      the city uses; Shade darkens the buildings' sides with the outlines'
      ink.
   4. Outlines: round the buildings in one ink only (Plain: the colored
      buildings with faces of different accents meet edge to edge, as their
      faces show their shapes) or round every building (All); Width sets how
      thick they are.
   5. Animation (Motion): Wave: the buildings rise and sink in a slow wave
      that sweeps across the city toward Angle (Lift: how far, 100 %: up to
      twice their height and down to half; Wave length: how many cells a
      wave spans; Variance: how differently the buildings
      move, each rising further or less than its neighbours and a little
      ahead of them or behind, with a second wave crossing the first). Build: buildings sink into the ground
      and build up again, one after another all over the city (Amount: how
      often). Lights: buildings light up in other colors for a couple of
      seconds and go back, each change a quick fade (Amount: how often). The
      changes are spread evenly over the loop, so the city is on the move
      from the first frame. Speed times a loop; seamless. Frame 1 is the
      still picture (in Build and Lights, give or take the buildings caught
      mid-way as the loop comes round).
   6. New variation picks one of the looks the style is made for (a
      downtown of towers, a city of districts, a colorful one, low blocks in
      solid colors, two tones) and varies it.
   The buildings are drawn back to front: the lots come from cutting each
   piece of ground in two, again and again, so the half further back can
   always be drawn first; then the boxes that never overlap on screen are
   drawn together, a layer per ink, and what the boxes in front hide whole
   is left out. Lengths are in cells; the cells go with the frame's short
   side, so another frame shape keeps the same city.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2, SQ3 = Math.sqrt(3), C30 = SQ3 / 2, S30 = 0.5;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);
  const smooth = (x) => x * x * (3 - 2 * x);

  /* ---- colors ------------------------------------------------------------------------ */
  // The buildings (and the ground), the outlines, then the accents.
  const BASE = 0, LINES = 1, ACC = 2;
  const PALETTES = [
    { name: 'Terracotta', colors: ['#F0E4D3', '#36271F', '#C6533B', '#E3A14A', '#7A9D7E', '#2F4858', '#F1D29A', '#9A4838', '#5E8C9A'] },
    { name: 'Downtown', colors: ['#E5DFCE', '#1E1D20', '#EA653F', '#F8CC28', '#58C8EB', '#017661', '#F7C8B8', '#7A989C', '#745AA4', '#455B62', '#FD6456', '#F8B03E', '#9ACA9E', '#C6AB71'] },
    { name: 'Harbor', colors: ['#E8DCAE', '#0E1A22', '#652B32', '#152732', '#CC4A22', '#ECC365', '#78A2B8'] },
    { name: 'Pine', colors: ['#F1DBBC', '#2A251E', '#006647'] },
    { name: 'Sorbet', colors: ['#F8F2EA', '#3B3342', '#F49C98', '#FFD08A', '#9FD6C5', '#97BDF0', '#C6A3E6', '#F5E07A', '#EE89AE', '#B5D98F'] },
    { name: 'Riso', colors: ['#F4F0E7', '#1D2B5F', '#FF5E8E', '#2D4BC8', '#FFD43B', '#18A999', '#FF8C42'] },
    { name: 'Blueprint', colors: ['#1E4F8F', '#E9F1FB', '#163A6B', '#5C8FD6', '#A8C8F0', '#F2F7FD'] },
    { name: 'Night', colors: ['#26232F', '#9C97B5', '#FF4F8B', '#3EE6E0', '#FFD23F', '#8A5CFF', '#3DDC84', '#FF8A3D'] },
    { name: 'Mono', colors: ['#EDEDEA', '#1C1C1C', '#2B2B2B', '#5E5E5A', '#8F8F8A', '#BDBDB8'] },
  ];
  const DEF = PALETTES[0].colors; // the default look's
  const roles = (n) => ['Buildings', 'Lines', ...Array.from({ length: Math.max(0, n - ACC) }, (_, i) => (n - ACC === 1 ? 'Accent' : 'Accent ' + (i + 1)))];
  const spec = (n) => ({ ramp: 2, accents: Math.max(1, n - ACC) });

  // "New colors": pale buildings (now and then dark ones, outlined in a pale ink) and a dark ink for the
  // outlines, then accents spread round the hue circle: bold ones, pale ones and deep ones.
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), night = rng.chance(0.15);
    const base = night ? C.lch(rng.float(0.2, 0.27), rng.float(0.01, 0.04), h) : C.lch(rng.float(0.88, 0.94), rng.float(0.012, 0.045), h);
    const lines = night ? C.lch(rng.float(0.66, 0.78), rng.float(0.02, 0.05), h) : C.lch(rng.float(0.14, 0.24), rng.float(0.004, 0.03), h);
    const out = [base, lines], m = Math.max(1, n - ACC), h0 = rng.float(0, 360);
    for (let i = 0; i < m; i++) {
      const hue = h0 + i * 137.508 + rng.float(-14, 14), k = i % 4;
      const L = k === 3 ? rng.float(0.36, 0.5) : k === 2 ? rng.float(0.78, 0.88) : rng.float(0.6, 0.74);
      const ch = k === 3 ? rng.float(0.05, 0.11) : k === 2 ? rng.float(0.06, 0.12) : rng.float(0.13, 0.19);
      out.push(C.lch(L, ch, hue));
    }
    return out;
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
  const moving = (...ms) => (p) => ms.includes(p.motion || 'wave');
  const PARAMS = [
    S('City', 'cells', 'Cells', 6, 80, 19, { hint: 'How many cells fit across the frame\'s short side' }),
    S('City', 'height', 'Height', 2, 40, 5, { step: 0.5, hint: 'How tall the tallest towers get (in cells); the rest of the city scales with it' }),
    S('City', 'district', 'District size', 4, 40, 12, { hint: 'How big a district is (in cells): each is built its own way' }),
    S('City', 'towers', 'Towers', 0, 100, 5, { unit: '%', hint: 'How much of the city is downtown towers, tallest toward the peaks of its skyline' }),
    S('City', 'rows', 'Rows', 0, 100, 61, { unit: '%', hint: 'How much of the city is laid out in rows of one building repeated' }),
    S('City', 'density', 'Density', 40, 100, 99, { unit: '%', hint: 'How tightly the buildings fill their lots (100 %: wall to wall)' }),
    S('City', 'streets', 'Streets', 0, 3, 0, { step: 0.25, hint: 'How wide the streets between the districts are (in cells)' }),
    S('Buildings', 'setbacks', 'Setbacks', 0, 100, 12, { unit: '%', hint: 'Share of the tall buildings that step back near the top' }),
    S('Buildings', 'roofs', 'Roofs', 0, 100, 100, { unit: '%', hint: 'Share of the buildings with a small box or two on the roof' }),
    S('Color', 'color', 'Color', 0, 100, 88, { unit: '%', hint: 'Share of the buildings in the accents (the rest in the buildings\' ink)' }),
    S('Color', 'clusters', 'Clusters', 0, 100, 47, { unit: '%', hint: 'How much the colored buildings gather in blobs (0: scattered all over)' }),
    seg('Color', 'faces', 'Faces', 'solid', [['mixed', 'Mixed'], ['solid', 'Solid']], { hint: 'A colored building: an accent of its own on each face (Mixed), or one accent on all of them (Solid)' }),
    S('Color', 'accents', 'Accents', 1, 14, 14, { hint: 'How many of the accent inks the city uses (from the first)' }),
    S('Color', 'shade', 'Shade', 0, 60, 18, { unit: '%', hint: 'How much the buildings\' sides darken (with the outlines\' ink)' }),
    seg('Outlines', 'outlines', 'Buildings', 'all', [['plain', 'Plain'], ['all', 'All']], { hint: 'Outline the buildings in one ink only (a building with faces of different accents shows its shape without), or every building' }),
    S('Outlines', 'lines', 'Width', 0, 5, 1.7, { step: 0.1, hint: 'How thick the outlines are (px on a 1000 px frame; 0: none)' }),
    seg('Movement', 'motion', 'Mode', 'wave', [['wave', 'Wave'], ['build', 'Build'], ['lights', 'Lights'], ['still', 'Still']], {
      hint: 'How the city moves in the animation: rise and sink in a wave sweeping across it, sink and build up again one after another, light up in other colors for a while, or hold still' }),
    S('Movement', 'lift', 'Lift', 0, 200, 100, { unit: '%', when: moving('wave'), hint: 'How far the buildings rise and sink (100 %: up to twice their height and down to half, at Motion 1)' }),
    S('Movement', 'wave', 'Wave length', 4, 80, 22, { when: moving('wave'), hint: 'How many cells a wave spans' }),
    S('Movement', 'angle', 'Angle', 0, 359, 20, { unit: '°', when: moving('wave'), hint: 'Which way the wave sweeps (0°: left to right, 90°: top to bottom)' }),
    S('Movement', 'variance', 'Variance', 0, 100, 70, { unit: '%', when: moving('wave'), hint: 'How differently the buildings move: each rising further or less, a little ahead or behind, with a second wave crossing the first (0: all in step)' }),
    S('Movement', 'share', 'Amount', 0, 100, 50, { unit: '%', when: moving('build', 'lights'), hint: 'How often the buildings build up again (Build) or light up (Lights)' }),
    S('Movement', 'speed', 'Speed', 1, 6, 2, { when: moving('wave', 'build', 'lights'), hint: 'How many times a loop the wave sweeps across (Wave), or how much more often the buildings change (1: slowest)' }),
  ];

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
    cross: [75, 0.6, 0.45], // ... and the second wave: this many degrees round from Angle, this share as long, this much of the motion
    pulse: 1.9,       // Build: seconds a building takes to sink and build up again ...
    builds: 1.6,      // ... and how many times a loop it does, at Amount 100 % (on average)
    lights: 1,        // Lights: how many times a loop a building lights up, at Amount 100 % (on average) ...
    hold: 2.5,        // ... for about this many seconds ...
    fade: 0.4,        // ... each change of color taking this many seconds ...
    fadeSteps: 6,     // ... drawn in this many steps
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
  const oneInk = (c) => c[0] === c[1] && c[1] === c[2];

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
    const box = (a0, b0, a1, b1, z0, z1, c, body) => b.boxes.push({ x0: a0, y0: b0, x1: a1, y1: b1, z0, z1, c, body });
    let tx0 = x0, ty0 = y0, tx1 = x1, ty1 = y1, top = h;
    if (kind === 'tower' && h >= 2 && hv(0x81) < D.setbacks && Math.min(x1 - x0, y1 - y0) >= 0.7) {
      // stepping back near the top (Setbacks): one or two smaller boxes on the first; now and then the top in
      // an accent (a plain tower's colored crown)
      const tiers = h > 5 && hv(0x82) < 0.35 ? 3 : 2;
      const crown = isPlain(sch) && D.pool.length && D.color > 0 && hv(0x83) < 0.12 ? scheme(D.pool, D.solid, hv(0x84), hv(0x85), hv(0x86)) : null;
      let z = 0, cx0 = x0, cy0 = y0, cx1 = x1, cy1 = y1;
      for (let t = 0; t < tiers; t++) {
        const zt = t === tiers - 1 ? h : z + (h - z) * (t === 0 ? 0.45 + 0.3 * hv(0x87) : 0.55 + 0.2 * hv(0x88));
        box(cx0, cy0, cx1, cy1, z, zt, t === tiers - 1 && crown ? crown : sch, !(t === tiers - 1 && crown));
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
        box(x0, y0, x1, s, 0, h, sch, true);
        box(x0, s, x1, y1, 0, h * a.h, a.c, false);
        ty1 = s;
      } else {
        const s = x0 + (x1 - x0) * a.depth;
        box(x0, y0, s, y1, 0, h, sch, true);
        box(s, y0, x1, y1, 0, h * a.h, a.c, false);
        tx1 = s;
      }
    } else box(x0, y0, x1, y1, 0, h, sch, true);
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
          box(ax, ay, ax + w, ay + d, z, z + rh, own || (colored ? scheme(D.pool, D.solid, hv(0xcd + i), hv(0xcf + i), hv(0xd1 + i)) : PLAIN), false);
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
  // Angle, Speed times a loop; with Variance, a second, shorter wave crossing it a time more often, and each
  // building rising further or less than its neighbours, a little ahead of them or behind. The waves' sum s (about
  // -1 to 1) scales the height by (1 + Lift) to the power s: up to twice as tall at Lift 100 %, down to half, never
  // flat. Every part goes round a whole number of times a loop (seamless) and stands at 0 at the start, so frame 1
  // is the city at its own heights.
  const swing = (t, k, ph) => (Math.sin(TAU * k * t - ph) + Math.sin(ph)) / 2;
  const waveAt = (b, t, M) => {
    const V = M.V, ph = (TAU * (b.cx * M.ca + b.cy * M.sa)) / M.lam;
    if (!(V > 0)) return Math.pow(M.base, swing(t, M.k, ph));
    const r = (s) => hash(b.key, 0x77, s, 0x57), lag = V * K.lag * TAU;
    const w1 = swing(t, M.k, ph + lag * (r(1) - 0.5));
    const w2 = swing(t, M.k + 1, (TAU * (b.cx * M.ca2 + b.cy * M.sa2)) / (M.lam * K.cross[1]) + lag * (r(2) - 0.5));
    const mix = K.cross[2] * V, lift = 1 + V * K.spread * (2 * r(3) - 1);
    return Math.pow(M.base, (lift * ((1 - mix) * w1 + mix * w2)) / Math.hypot(1 - mix, mix)); // as much motion as one wave
  };
  // Build: down into the ground and up again, n times a loop at even steps from a time of its own (ph0: 0 to 1)
  function buildAt(t, n, d, ph0) {
    const ph = ph0 / n;
    const tau = (((((t - ph) * n) % 1) + 1) % 1) / n; // since its last start
    if (tau >= d) return 1;
    const s = Math.sin((Math.PI * tau) / d);
    return 1 - 0.96 * s * s;
  }
  // Lights: the inks a building shows at time t: from, to, and how far between (0 to 1). It lights up n times a
  // loop at even steps from a time of its own (ph0: 0 to 1), each time in other inks for a while (hold, give or
  // take), and back.
  function lightsAt(b, t, n, fade, hold, D, ph0) {
    const ph = ph0 / n, i = Math.floor((t - ph) * n), dt = t - (ph + i / n); // since it last lit up (i: -1, the loop before)
    const k = ((i % n) + n) % n, h = (s) => hash(b.key, k, s, 0x63), d = hold * (0.6 + 0.8 * h(5));
    if (dt >= d + fade || !D.pool.length) return null;
    const lit = isPlain(b.c) || h(1) < 0.7 ? scheme(D.pool, D.solid, h(2), h(3), h(4)) : PLAIN;
    if (dt < fade) return { from: b.c, to: lit, f: dt / fade };
    if (dt < d) return { from: lit, to: lit, f: 1 };
    return { from: lit, to: b.c, f: (dt - d) / fade };
  }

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

  /* ---- build ---------------------------------------------------------------------------------- */
  function build({ W, H, seed, p, colors, t = 0, anim, region }) {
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
    const amount = anim ? +anim.amount || 0 : 0, mode = amount > 0 ? p.motion || 'wave' : 'still', tt = ((t % 1) + 1) % 1;
    const loopS = anim ? Math.max(0.5, (+anim.frames || 240) / Math.max(1, +anim.fps || 16)) : 15;
    const speed = Math.max(1, Math.round(clamp(num(p, 'speed', 2), 1, 12)));
    const share = clamp01(num(p, 'share', 50) / 100) * Math.min(2, amount);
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
    const pulse = Math.min(0.3 / speed, K.pulse / loopS), fade = Math.min(0.1, K.fade / loopS), hold = Math.min(0.25 / speed, K.hold / loopS);
    // how many times a loop a building builds up again (Build) or lights up (Lights), at most as often as fits
    const times = (b, s, per, d) => Math.min(Math.floor(share * per * speed + hash(b.key, 0, 1, s)), Math.floor(0.9 / d));
    // the tallest a building gets: Height, raised as far as the waves can raise it
    const mixV = K.cross[2] * M.V, sMax = M.V > 0 ? (1 + M.V * K.spread) / Math.hypot(1 - mixV, mixV) : 1;
    const Zmax = D.H * (mode === 'wave' ? Math.pow(M.base, sMax) : 1) * 1.05 + 1;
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
        // the buildings that change (Build, Lights) take their turns at times spread evenly over the loop, tile by
        // tile, in the order they're built (golden-ratio steps), so the changes never bunch up or leave gaps
        let turn = hash(seed, tx, ty, 0x70) * 7;
        for (const b of tile(seed, D, ck, tx, ty)) {
          const m = mode === 'build' ? times(b, 0x51, K.builds, pulse) : mode === 'lights' ? times(b, 0x61, K.lights, hold * 1.4 + 2 * fade) : 0;
          const ph0 = m > 0 ? (turn = (turn + 0.6180339887) % 1) : 0;
          const bb = b.boxes[0];
          if (bb.x1 - bb.y0 < aLo || bb.x0 - bb.y1 > aHi || bb.x1 + bb.y1 < bLo || bb.x0 + bb.y0 > bHi) continue;
          // its height and inks now
          let f = 1, lt = null;
          if (mode === 'wave') f = waveAt(b, tt, M);
          else if (mode === 'build' && m > 0) f = buildAt(tt, m, pulse, ph0);
          else if (mode === 'lights' && m > 0) lt = lightsAt(b, tt, m, fade, hold, D, ph0);
          let seen = false;
          for (const q of b.boxes) {
            const z0 = q.z0 * f, z1 = q.z1 * f;
            const v0 = S30 * (q.x0 + q.y0) - z1, v1 = S30 * (q.x1 + q.y1) - z0;
            if (v1 < vLo || v0 > vHi) continue;
            seen = true;
            let c = q.c, c2 = null, o = 0;
            if (lt && q.body) {
              if (lt.f >= 1) c = lt.to;
              else { c = lt.from; o = Math.round(smooth(lt.f) * K.fadeSteps); if (o > 0) c2 = lt.to; if (o >= K.fadeSteps) { c = lt.to; c2 = null; } }
            }
            recs.push({ x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, z0, z1, c, c2, o, line: c2 && o * 2 >= K.fadeSteps ? c2 : c,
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
    const lw = Math.min(clamp(num(p, 'lines', 1.7), 0, 20) * (S0 / 1000), u * 0.14), allLines = (p.outlines || 'all') === 'all';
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
      const face = (c, g, o) => {
        const L = (ci) => (o ? scene.layer(`o${lv}.${ci}.${o}`, colors[ci], names[ci] + ' (fading in)', ci, o / K.fadeSteps) : scene.layer(`f${lv}.${ci}`, colors[ci], names[ci], ci));
        if (!g.hideTop) quad(L(c[0]), g.top);
        if (!g.hideL) quad(L(c[1]), g.left);
        if (!g.hideR) quad(L(c[2]), g.right);
      };
      for (const g of geo) face(g.B.c, g, 0);
      // changing inks (Lights): the new ones laid over the old, ever less see-through
      for (const g of geo) if (g.B.c2) face(g.B.c2, g, g.B.o);
      // shaded sides (Shade)
      if (shade > 0) {
        const Ls = scene.layer(`s${lv}`, colors[LINES], 'Shade', LINES, shade);
        for (const g of geo) { if (!g.hideL) quad(Ls, g.left); if (!g.hideR) quad(Ls, g.right); }
      }
      // outlines: each edge a thin band (filled bands draw far faster than stroked lines)
      if (lw > 0) {
        let Ll = null;
        for (const g of geo) {
          if (!allLines && !oneInk(g.B.line)) continue; // Plain: the buildings in one ink (their faces show where they meet)
          Ll = Ll || scene.layer(`l${lv}`, colors[LINES], names[LINES], LINES);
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

  // New variation: one of the looks the style is made for, varied (the colors and the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand(), pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const looks = [['downtown', 26], ['districts', 24], ['colorful', 18], ['blocks', 18], ['twotone', 14]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    const P = { cells: 26, height: 12, district: 9, towers: 45, rows: 25, density: 92, streets: 0, setbacks: 40, roofs: 25, color: 35, clusters: 85, faces: 'mixed', accents: 14, outlines: 'plain', lines: 1.3, shade: 0 };
    if (look === 'downtown') Object.assign(P, { cells: r(22, 30), height: r(12, 17), district: r(7, 11), towers: r(55, 80), rows: r(5, 20), density: r(88, 96), setbacks: r(25, 55), roofs: r(20, 40), color: r(25, 40), clusters: r(80, 95) });
    else if (look === 'districts') Object.assign(P, { cells: r(26, 36), height: r(11, 16), district: r(11, 16), towers: r(20, 35), rows: r(50, 75), density: r(90, 98), roofs: r(35, 60), color: r(30, 45), clusters: r(70, 90) });
    else if (look === 'colorful') Object.assign(P, { cells: r(16, 22), height: r(8, 12), district: r(6, 10), towers: r(35, 55), rows: r(10, 25), color: r(55, 75), clusters: r(30, 55), roofs: r(25, 45) });
    else if (look === 'blocks') Object.assign(P, { cells: r(14, 20), height: r(5, 7), district: r(8, 12), towers: r(0, 5), rows: r(50, 75), density: r(96, 100), setbacks: r(0, 15), roofs: r(5, 20), color: r(85, 100), clusters: r(30, 60), faces: 'solid', outlines: 'all', lines: r(1.2, 1.8), shade: r(12, 22) });
    else Object.assign(P, { cells: r(13, 18), height: r(6, 8), district: r(6, 10), towers: 0, rows: r(0, 15), density: r(95, 100), setbacks: r(0, 10), roofs: r(25, 45), color: r(35, 55), clusters: r(75, 92), faces: 'solid', accents: 1, outlines: 'all', lines: r(0.9, 1.4), shade: r(10, 20) });
    if (rand() < 0.12 && (look === 'downtown' || look === 'districts' || look === 'colorful')) P.streets = pick([0.5, 0.75, 1]);
    return P;
  }

  PL.tools.register({
    id: 'metropolis',
    name: 'Metropolis',
    kind: 'Pop art',
    tagline: 'Isometric city blocks',
    about: 'An endless city seen from above at the isometric angle: downtown towers stepping back near the top, low blocks, rows of one building repeated and clusters of small blocks, each district built its own way, outlined buildings in bold accents among plain ones, a color each or one per face. In the animation the buildings rise and sink in waves sweeping across the city, sink into the ground and build up again one after another, or light up in other colors for a while, in a seamless loop.',
    inks: {
      min: 3, max: 16, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the buildings and the outlines
      rotateFrom: ACC, // Rotate turns the accents round (the buildings and the outlines stay)
      hint: 'The buildings (and the ground between them), the outlines, then the accents the colored buildings take.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How far the buildings rise and sink (Wave), or how often they build up again (Build) or light up (Lights) (0: still)',
    defaults: {
      palette: 'Terracotta', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 16, frames: 240 }, // a 15 s loop
      fx: {},
    },
    build,
    randomize,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    _K: K,
  });
})();
