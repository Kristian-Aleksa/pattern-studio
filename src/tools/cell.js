/* ==========================================================================
   tools/cell.js — Cell: cells drawn in dots on a dark ground, their walls
   packed tight with dots and fringed with hairs of dots that fray out into
   a loose scatter (pixel texture: PNG, video).

   1. The cells: ovals warped out of shape, each its own way (Cells: how
      many; Size: how big, about; Variety: how unlike in size; Stretch: how
      long and narrow; Bend: how far they curve, into beans; Warp: how far
      they are dented, made lopsided and fatter at one end; Faint: how many
      are faint, their walls thin or gone and their hairs thinned out, so
      only loose arcs of dots show where they are). They lie over the
      picture and on past its edges, never on top of one another, and
      nothing is drawn inside them; one, never faint, is always near the
      middle. The frame's size is the square root of its area, so other
      frame shapes crop or extend the same picture.
   2. The walls: rows of dots packed tight round each cell (Wall: how many
      rows), the first in the walls' own ink; round some cells a ring of
      the accent runs just outside it. Faint cells' walls are dim and loose.
   3. The hairs: chains of dots standing out from the wall (Hairs: how
      many dots long; Spacing: how far apart along it), all leaning one way
      round their cell (Slant), bending as they go (Curl), stepping from
      side to side (Zigzag), and breaking up and wandering towards their
      tips (Fray), where a few stray dots trail on. Round some of the cells
      that aren't faint a dotted halo runs beyond the hairs (Halo).
   4. Between the cells, a loose scatter of dots, thicker in places
      (Scatter). Dot sets the size of every dot, and with it every spacing
      made of dots. Where two cells' dots crowd each other, the dots nearer
      a wall win.
   5. Colors: the ground, then the dots: the walls', the hairs' two inks,
      two accents sprinkled through them, a dim ink and the halos'.
   6. Animation (Motion): waves of the fluid the cells lie in run across
      the picture, all one way (Current: which way; Waves: how long). The
      cells are soft: they rock a little in the swell and bend in it, shorter
      ripples of the fluid running along them and across them so they curve
      one way and the other, their walls and hairs carried with them; their
      hairs sway in the swell like weed besides, rooted at the wall and
      moving more the further out they are, their tips a little behind; the
      scattered dots out in the open drift less. How far a dot moves goes
      by where it is and how far it is from the nearest wall, whichever cell
      it belongs to, so neighbouring dots move alike and nothing runs
      through anything.
      Seamless; frame 1 is the still picture at any Motion, and Motion 0
      holds it.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d); // a setting, or its default

  // The ground, the walls, the hairs' two inks, two accents, the dim ink, the halos'.
  // The default look uses Ice (defaults.palette).
  const PALETTES = [
    { name: 'Ice', colors: ['#050A14', '#E8F4FF', '#3FA9F5', '#7ED3FF', '#FF5FA2', '#FFFFFF', '#4A6B8A', '#9BB8C9'] },
    { name: 'Ember', colors: ['#000000', '#F5AC1D', '#FE4B03', '#FE9510', '#06F4EF', '#FDCC2B', '#D18260', '#7AB09A'] },
    { name: 'Moss', colors: ['#0B0F0A', '#E6E27A', '#7BC043', '#3E8E41', '#F2A541', '#D9F2B4', '#5B6E4E', '#9DB39A'] },
    { name: 'Neon', colors: ['#08000F', '#FFF35C', '#FF2E88', '#FF8A00', '#00F0FF', '#B6FF3B', '#7A4C8F', '#6B8CFF'] },
    { name: 'Plankton', colors: ['#001B26', '#F6E27F', '#F28F3B', '#C8553D', '#58C4DD', '#FFF3B0', '#4F6D7A', '#8AB0AB'] },
    { name: 'Rose', colors: ['#1A0D12', '#FFD1DC', '#F25F8B', '#F7A1B5', '#7FE0D0', '#FFE08A', '#8C5A6A', '#B7A3C9'] },
    { name: 'Paper', colors: ['#F3EEE4', '#1B1B1B', '#E2451F', '#F28C28', '#1F7A8C', '#E0A81E', '#B9A89A', '#8A9A8C'] },
    { name: 'Mono', colors: ['#000000', '#FFFFFF', '#D9D9D9', '#A6A6A6', '#FFFFFF', '#8C8C8C', '#595959', '#737373'] },
  ];

  /* ---- color roles ---------------------------------------------------------------- */
  const ROLES = ['Ground', 'Walls', 'Hairs', 'Hairs 2', 'Accent', 'Accent 2', 'Dim', 'Halo'];
  const GROUND = 0, WALL = 1, HAIR = 2, ACC = 4, DIM = 6, HALO = 7;
  const roles = () => ROLES.slice();
  const spec = () => ({ ramp: 2, accents: 6 });

  // "New colors": a near-black ground (now and then a pale one), a bright warm wall ink, the hairs in one hue
  // and a neighbour of it, an accent across the hue circle and a pale one near the hairs', then a dim ink and a
  // grey-green halo
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), pale = rng.chance(0.15), acc = h + 180 + rng.float(-30, 30);
    return [
      pale ? C.lch(rng.float(0.93, 0.97), rng.float(0.01, 0.03), rng.float(60, 100)) : C.lch(rng.float(0.02, 0.07), rng.float(0, 0.03), rng.float(0, 360)),
      pale ? C.lch(rng.float(0.12, 0.2), rng.float(0.01, 0.04), h) : C.lch(rng.float(0.78, 0.86), rng.float(0.15, 0.2), h + rng.float(25, 45)),
      C.lch(rng.float(0.56, 0.66), rng.float(0.2, 0.26), h),
      C.lch(rng.float(0.68, 0.76), rng.float(0.17, 0.22), h + rng.float(15, 30)),
      C.lch(rng.float(0.78, 0.86), rng.float(0.12, 0.17), acc),
      C.lch(rng.float(0.84, 0.9), rng.float(0.14, 0.19), h + rng.float(50, 70)),
      C.lch(rng.float(0.6, 0.66), rng.float(0.06, 0.09), h + rng.float(-10, 10)),
      C.lch(rng.float(0.66, 0.72), rng.float(0.05, 0.08), acc - rng.float(20, 40)),
    ];
  }
  // eight colors whatever came in: the default look's fill any that are missing
  function fit(colors) {
    const c = (colors || []).map(PL.color.normHex).filter(Boolean);
    const out = [];
    for (let i = 0; i < ROLES.length; i++) out.push(c[i] || PALETTES[0].colors[i]);
    return out;
  }
  const add = (colors) => fit(colors);

  /* ---- settings ------------------------------------------------------------------------ */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    S('Cells', 'cells', 'Cells', 0, 100, 80, { unit: '%', rand: [55, 100], hint: 'How many cells there are' }),
    S('Cells', 'size', 'Size', 4, 40, 14, { unit: '%', rand: [9, 19], hint: 'How big the cells are, about (half their length, x the frame\'s size)' }),
    S('Cells', 'variety', 'Variety', 0, 100, 55, { unit: '%', rand: [25, 85], hint: 'How unlike in size the cells are' }),
    S('Cells', 'stretch', 'Stretch', 0, 100, 75, { unit: '%', rand: [25, 95], hint: 'How long and narrow the cells are' }),
    S('Cells', 'bend', 'Bend', 0, 100, 45, { unit: '%', rand: [10, 85], hint: 'How far the cells curve, into beans' }),
    S('Cells', 'warp', 'Warp', 0, 100, 50, { unit: '%', rand: [15, 90], hint: 'How far the cells are warped out of a plain oval: dented, lopsided, fatter at one end' }),
    S('Cells', 'faint', 'Faint', 0, 100, 30, { unit: '%', rand: [10, 50], hint: 'How many cells are faint: their walls thin or gone, their hairs thinned out' }),
    S('Hairs', 'wall', 'Wall', 0, 8, 1, { randChoices: [1, 1, 1, 2, 2, 3], hint: 'How many rows of dots pack tight round each cell' }),
    S('Hairs', 'hairs', 'Hairs', 0, 40, 14, { rand: [8, 22], hint: 'How long the hairs are, in dots' }),
    S('Hairs', 'spacing', 'Spacing', 1, 4, 1.4, { step: 0.05, unit: '×', rand: [1.2, 2.1], hint: 'How far apart the hairs stand along the wall (x a dot)' }),
    S('Hairs', 'slant', 'Slant', 0, 60, 30, { unit: '°', rand: [0, 50], hint: 'How far the hairs lean one way round their cell' }),
    S('Hairs', 'curl', 'Curl', 0, 100, 25, { unit: '%', rand: [0, 70], hint: 'How far the hairs bend as they go' }),
    S('Hairs', 'zigzag', 'Zigzag', 0, 100, 25, { unit: '%', rand: [0, 50], hint: 'How far the hairs\' dots step from side to side' }),
    S('Hairs', 'fray', 'Fray', 0, 100, 50, { unit: '%', rand: [25, 80], hint: 'How soon the hairs break up and wander towards their tips' }),
    S('Dots', 'dot', 'Dot', 40, 250, 100, { unit: '%', rand: [70, 150], hint: 'How big the dots are, and with them every spacing made of dots' }),
    S('Dots', 'scatter', 'Scatter', 0, 100, 40, { unit: '%', rand: [15, 70], hint: 'How many dots lie scattered between the cells' }),
    S('Dots', 'halo', 'Halo', 0, 100, 50, { unit: '%', rand: [0, 90], hint: 'How many cells have a dotted halo round them, beyond the hairs' }),
    S('Flow', 'current', 'Current', -180, 180, 20, { unit: '°', rand: [-180, 180], hint: 'Which way the waves of the fluid run across the picture, carrying everything with them (0°: to the right, 90°: down)' }),
    S('Flow', 'waves', 'Waves', 50, 600, 400, { unit: '%', rand: [200, 550], hint: 'How long the waves are, crest to crest (x the frame\'s size): long waves move the whole picture together, short ones in bands' }),
  ];
  const DEF = Object.fromEntries(PARAMS.map((d) => [d.key, d.def]));

  // Constants. "x U": the frame's size (the square root of its area); "x dot": a dot's width.
  const K = {
    dot: 0.0044,          // a dot's width at Dot 100 % (x U)
    grid: 2.3,            // cells: candidates on a grid this many sizes apart ...
    keep: 0.95,           // ... one in each square at Cells 100 % this often ...
    sizeVar: 0.6,         // ... their sizes spread this far at Variety 100 % (a log scale's standard deviation) ...
    sizeClamp: [0.3, 2], // ... within these (x Size) ...
    apart: 0.35,          // ... and kept apart by this share of their hairs' reach
    aspect: [0.9, 0.22],  // Stretch: cells as wide as this at 0 %, down to this at 100 % (width / length)
    bend: [0.6, 0.35],    // Bend 100 %: a curve this deep (x half-length), and an S this deep
    warp: [0.1, 0.07, 0.035, 0.018], // Warp 100 %: the outline pushed in and out by up to this much (x radius), in 2, 3, 4 and 5 lobes ...
    egg: 0.35,            // ... and one end up to this much fatter than the other
    rowGap: 0.95,         // walls: rows this far apart (x dot) ...
    wallGap: 1.08,        // ... their dots this far apart ...
    faint: [0.15, 0.55],  // ... faint cells' vigour: their walls and hairs this full (Faint: how many) ...
    ring: 0.7,            // ... and an accent ring round this share, at this dot of the hairs (or the second row of the wall)
    ringAt: 1,
    near: [0.55, 0.13],   // hairs: their first dot this often in the walls' or the second hair ink, this much less often each dot on ...
    step: 1,              // ... their dots this far apart along them at the wall (x dot) ...
    grow: 0.035,          // ... the gaps growing by this much each dot on ...
    lenVar: 0.35,         // ... their lengths going up and down along the wall by this much ...
    zig: 0.45,            // ... stepping this far from side to side at Zigzag 100 % (x dot) ...
    curl: 0.035,          // ... turning this far each dot at Curl 100 % (radians)
    fray: [0.35, 0.85, 2.5], // Fray: the share of a hair's dots lost by its tip, at 0 % and at 100 % (dropping off this steeply) ...
    jitter: 0.5,          // ... and how far they wander there at Fray 100 % (x dot) ...
    tail: 0.8,            // ... and stray dots trail on this much further (x hair length) ...
    tailKeep: 0.18,       // ... this share of them at first
    halo: [1.12, 3.2, 0.65], // halos: this far out (x hair length, beyond the wall), dots this far apart (x dot), this share kept
    minGap: 0.84,         // no two dots closer than this (x dot) ...
    looseGap: 2.2,        // ... nor a scattered dot this close to any other (so none in among the hairs)
    grid2: 4.2,           // the scatter: points this far apart (x dot) ...
    patch: 0.3,           // ... thicker in patches this big (x U)
    mix: [0.6, 0.08, 0.14, 0.11, 0.04, 0.03], // the hairs' dots: the hairs', hairs 2, accent, accent 2, dim, halo inks
    looseMix: [0.42, 0.06, 0.3, 0.12, 0.05, 0.05], // the scattered dots'
    sway: 0.6,            // Motion 1: the fluid moves the hairs' tips this far to and fro (x the hairs' reach) ...
    swayMax: 0.75,        // ... never further than this, however much Motion ...
    whip: 0.2,            // ... a little behind their roots (radians of a wave) ...
    cross: 0.3,           // ... in flattened rings, this share as far across the current as along it ...
    periods: 2,           // ... as this many waves pass a loop ...
    front: 0.1,           // ... their crests bowed by up to this share of a wave, in bends this long (x U) ...
    frontLen: 1,
    still: 0.15,          // ... the walls carried only this share as far, the hairs more the further out they are ...
    drift: 0.35,          // ... and the scattered dots out in the open this share, coming down to it from the hairs' tips ...
    blend: 1.5,           // ... over this far beyond them (x the hairs' reach)
    minReach: 0.03,       // (the hairs' reach at least this, x U, so the scattered dots drift even with no hairs)
    steep: 0.25,          // (and nothing moving further than this share of a wave's length over 2 pi: short waves)
    ripple: 0.022,        // Motion 1: the cells bend in shorter ripples of the fluid, which carry them this far (x U) ...
    rippleLen: 0.65,      // ... ripples this long (x U), one set running along the current and moving things across it, one
                          // running across it and moving things along it, so every cell bends whichever way it lies ...
    rippleBow: 0.15,      // ... their crests bowed by up to this share of a ripple ...
    rippleOpen: 0.3,      // ... the walls and hairs carried all the way, the scattered dots out in the open this share
  };

  /* ---- noise ------------------------------------------------------------------------- */
  function vn2(x, y, s) { // smooth 2-D value noise, 0..1
    const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = hash(s, i, j, 0x5c1), b = hash(s, i + 1, j, 0x5c1), c = hash(s, i, j + 1, 0x5c1), d = hash(s, i + 1, j + 1, 0x5c1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function vnp(u, n, s) { // smooth 1-D noise, 0..1, repeating every n
    const i = Math.floor(u), f = u - i, w = f * f * (3 - 2 * f), h0 = hash(s, ((i % n) + n) % n, 0x7e2, 1), h1 = hash(s, (((i + 1) % n) + n) % n, 0x7e2, 1);
    return h0 + (h1 - h0) * w;
  }
  const hash5 = (a, b, c, d, e) => hash((hash(a, b, c, e) * 4294967296) | 0, d, e, 0x5151); // (five numbers)
  const pick = (u, w) => { let k = 0; for (; k < w.length - 1; k++) { u -= w[k]; if (u < 0) break; } return k; };

  /* ---- the cells ------------------------------------------------------------------------ */
  // A cell: an ellipse (half-length a, half-width b) with its outline pushed in and out (harm), one end fatter than
  // the other (egg), curved along its length, turned and put down at (cx, cy). Its outline is traced at an even
  // step; inside(x, y) tells whether a point is in it.
  // (one of the four grid squares round the frame's middle always has a cell, never faint, that wins its place:
  // the one whose first number is lowest; so every look has at least one cell near the middle)
  const anchorOf = (seed) => { let best = '', bv = 2; for (const [i, j] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const v = hash(seed, i, j, 0xce11); if (v < bv) { bv = v; best = i + ',' + j; } } return best; };
  function cellAt(V, seed, p, i, j) {
    const { U, D } = V, G = V.G;
    const r = (k) => hash(seed, i, j, 0xce11 + k), anchor = i + ',' + j === anchorOf(seed);
    if (!anchor && r(0) >= clamp01(num(p.cells, DEF.cells) / 100) * K.keep) return null;
    const size = (clamp(num(p.size, DEF.size), 1, 100) / 100) * U;
    const vari = clamp01(num(p.variety, DEF.variety) / 100), stretch = clamp01(num(p.stretch, DEF.stretch) / 100);
    const nrm = Math.sqrt(-2 * Math.log(1 - r(1) * 0.999)) * Math.cos(TAU * r(2)); // (a normal deviate)
    const a = size * clamp(Math.exp(K.sizeVar * vari * nrm), K.sizeClamp[0], K.sizeClamp[1]);
    const b = a * lerp(K.aspect[0], lerp(K.aspect[0], K.aspect[1], stretch), Math.pow(r(4), 0.55));
    const bend = clamp01(num(p.bend, DEF.bend) / 100), warp = clamp01(num(p.warp, DEF.warp) / 100);
    const ang = TAU * r(5), cx = V.ox + (i + 0.15 + 0.7 * r(6)) * G, cy = V.oy + (j + 0.15 + 0.7 * r(7)) * G;
    const harm = [];
    let hs = 0;
    for (let k = 2; k <= 5; k++) { const A = warp * K.warp[k - 2] * (0.3 + 0.7 * r(10 + k)); harm.push([k, A, TAU * r(20 + k)]); hs += A; }
    const faint = !anchor && r(8) < clamp01(num(p.faint, DEF.faint) / 100), vig = faint ? lerp(K.faint[0], K.faint[1], r(38)) : 1;
    return {
      i, j, cx, cy, a, b, ca: Math.cos(ang), sa: Math.sin(ang), faint, vig, harm, hs, egg: warp * K.egg * (2 * r(3) - 1),
      kap: bend * K.bend[0] * (2 * r(9) - 1), sig: bend * K.bend[1] * (2 * r(30) - 1),
      prio: a * (0.5 + r(31)) * (anchor ? 4 : 1), lean: r(32) < 0.5 ? 1 : -1, ring: !faint && r(33) < K.ring, len: lerp(0.8, 1.2, r(34)),
      halo: !faint && r(35) < clamp01(num(p.halo, DEF.halo) / 100),
    };
  }
  const yc = (c, x) => c.a * (0.5 * c.kap * (x / c.a) * (x / c.a) + 0.5 * c.sig * Math.sin((Math.PI * x) / c.a)); // (the curve along its length)
  const mod = (c, th) => { let m = 1; for (const [k, A, ph] of c.harm) m += A * Math.sin(k * th + ph); return m; };
  function inside(c, x, y) {
    const dx = x - c.cx, dy = y - c.cy, lx = dx * c.ca + dy * c.sa, ly = (-dx * c.sa + dy * c.ca - yc(c, lx)) / (1 + c.egg * clamp(lx / c.a, -1.5, 1.5));
    const u = lx / c.a, v = ly / c.b;
    return Math.sqrt(u * u + v * v) < mod(c, Math.atan2(v, u));
  }
  // how far a point is outside the cell's wall (along the line from its middle; below 0 inside)
  function wallDist(c, x, y) {
    const dx = x - c.cx, dy = y - c.cy, lx = dx * c.ca + dy * c.sa, ly = (-dx * c.sa + dy * c.ca - yc(c, lx)) / (1 + c.egg * clamp(lx / c.a, -1.5, 1.5));
    const u = lx / c.a, v = ly / c.b, rho = Math.hypot(u, v) || 1e-9, m = mod(c, Math.atan2(v, u));
    return (rho / m - 1) * m * Math.hypot((c.a * u) / rho, (c.b * v) / rho);
  }
  // its outline: points at an even step along it, with the outward normal at each
  function outline(c, step) {
    const n = 1024, P = new Float64Array(2 * n + 2), Lc = new Float64Array(n + 1);
    for (let k = 0; k <= n; k++) {
      const th = (TAU * k) / n, m = mod(c, th), ex = c.a * Math.cos(th) * m, ey = c.b * Math.sin(th) * m * (1 + c.egg * Math.cos(th) * m) + yc(c, ex);
      P[2 * k] = c.cx + ex * c.ca - ey * c.sa;
      P[2 * k + 1] = c.cy + ex * c.sa + ey * c.ca;
      if (k) Lc[k] = Lc[k - 1] + Math.hypot(P[2 * k] - P[2 * k - 2], P[2 * k + 1] - P[2 * k - 1]);
    }
    let area = 0;
    for (let k = 0; k < n; k++) area += P[2 * k] * P[2 * k + 3] - P[2 * k + 2] * P[2 * k + 1];
    const sgn = area > 0 ? 1 : -1, L = Lc[n];
    return {
      L,
      at(u) { // the point a length u round the outline, and the outward normal there
        u = ((u % L) + L) % L;
        let lo = 0, hi = n;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (Lc[mid] <= u) lo = mid; else hi = mid; }
        const f = (u - Lc[lo]) / Math.max(1e-9, Lc[hi] - Lc[lo]);
        const x = lerp(P[2 * lo], P[2 * hi], f), y = lerp(P[2 * lo + 1], P[2 * hi + 1], f);
        const a0 = Math.max(0, lo - 1), b0 = Math.min(n, hi + 1);
        let tx = P[2 * b0] - P[2 * a0], ty = P[2 * b0 + 1] - P[2 * a0 + 1];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl; ty /= tl;
        return [x, y, ty * sgn, -tx * sgn];
      },
    };
  }

  /* ---- the plan ------------------------------------------------------------------------ */
  // Every dot in reach of the painted part R of the frame, with what it needs to move: the cells in reach, and
  // all their dots; the scatter round them. Cells come from a grid anchored to the frame's middle (each square
  // decided by the seed and where it is), so any part of the world comes out the same however much is painted.
  const memo = [];
  function planOf(W, H, seed, p, R) {
    const key = JSON.stringify([W, H, seed, p, R]);
    const hit = memo.find((m) => m.key === key);
    if (hit) return hit.plan;
    const plan = makePlan(W, H, seed | 0, p, R);
    memo.unshift({ key, plan });
    if (memo.length > 3) memo.pop();
    return plan;
  }
  function viewOf(W, H, p) {
    const U = Math.sqrt(W * H), D = (K.dot * U * clamp(num(p.dot, DEF.dot), 5, 1000)) / 100;
    const size = (clamp(num(p.size, DEF.size), 1, 100) / 100) * U;
    return { U, D, G: K.grid * size, size, ox: W / 2, oy: H / 2 };
  }

  function makePlan(W, H, seed, p, R) {
    const V = viewOf(W, H, p), { U, D, G } = V;
    const hairN = clamp(Math.round(num(p.hairs, DEF.hairs)), 0, 200), wallN = clamp(Math.round(num(p.wall, DEF.wall)), 0, 12);
    const hairLen = hairN * K.step * D * (1 + K.grow * hairN * 0.5), wallW = wallN * K.rowGap * D;
    const reach = wallW + hairLen * (1 + K.tail) + 4 * D; // (how far a cell's dots reach beyond its wall)
    // the hairs' reach from the wall (ell), and how far out a wall still matters to the motion (dCap): every cell
    // within it of the painted part is taken in
    const ell = Math.max((wallN + 0.5) * K.rowGap * D + hairLen, K.minReach * U), dCap = ell * (1 + K.blend), mg = Math.max(reach, dCap);
    // the cells in reach: candidates on the grid, each kept unless a stronger one nearby crowds it
    const aMax = V.size * K.sizeClamp[1] * (1 + K.bend[0] + K.warp.reduce((s, v) => s + v, 0) + K.egg);
    const nb = Math.ceil((2 * aMax + reach) / G) + 1;
    const cand = new Map();
    const candAt = (i, j) => { const k = i + ',' + j; if (!cand.has(k)) cand.set(k, cellAt(V, seed, p, i, j)); return cand.get(k); };
    const radiusTo = (c, x, y) => { // how far the cell reaches towards a point (an ellipse's radius that way, with its curve)
      const dx = x - c.cx, dy = y - c.cy, lx = dx * c.ca + dy * c.sa, ly = -dx * c.sa + dy * c.ca, l = Math.hypot(lx, ly) || 1;
      return ((c.a * c.b) / Math.hypot((c.b * lx) / l, (c.a * ly) / l)) * (1 + c.hs + 0.5 * Math.abs(c.egg)) + Math.abs(c.kap) * c.a * 0.5 + Math.abs(c.sig) * c.a * 0.5;
    };
    const crowded = (c) => {
      for (let dj = -nb; dj <= nb; dj++) for (let di = -nb; di <= nb; di++) {
        if (!di && !dj) continue;
        const o = candAt(c.i + di, c.j + dj);
        if (!o || o.prio < c.prio || (o.prio === c.prio && (o.i < c.i || (o.i === c.i && o.j < c.j)))) continue;
        const d = Math.hypot(o.cx - c.cx, o.cy - c.cy);
        if (d < radiusTo(c, o.cx, o.cy) + radiusTo(o, c.cx, c.cy) + K.apart * reach) return true;
      }
      return false;
    };
    const X0 = R.x0 - mg - aMax, X1 = R.x1 + mg + aMax, Y0 = R.y0 - mg - aMax, Y1 = R.y1 + mg + aMax;
    const cells = [];
    for (let j = Math.floor((Y0 - V.oy) / G) - 1; j <= Math.floor((Y1 - V.oy) / G); j++) {
      for (let i = Math.floor((X0 - V.ox) / G) - 1; i <= Math.floor((X1 - V.ox) / G); i++) {
        const c = candAt(i, j);
        if (!c) continue;
        const e = Math.max(c.a, c.b) * (1 + Math.abs(c.kap) + Math.abs(c.sig) + c.hs + Math.abs(c.egg)) + reach;
        if (c.cx + e < R.x0 - mg || c.cx - e > R.x1 + mg || c.cy + e < R.y0 - mg || c.cy - e > R.y1 + mg) continue;
        if (!crowded(c)) cells.push(c);
      }
    }
    // the flow: where each point is in the waves (their crests run along u, bowed a little)
    const cur = (clamp(num(p.current, DEF.current), -360, 360) * Math.PI) / 180, ux = Math.cos(cur), uy = Math.sin(cur);
    const lam = (clamp(num(p.waves, DEF.waves), 5, 1000) / 100) * U;
    const phaseAt = (x, y) => (TAU * ((x - V.ox) * ux + (y - V.oy) * uy)) / lam + K.front * TAU * (vn2((x - V.ox) / (K.frontLen * U), (y - V.oy) / (K.frontLen * U), seed + 991) - 0.5);
    // the candidates: every dot each cell would have, and the scatter; nearer a wall comes first
    const spacing = clamp(num(p.spacing, DEF.spacing), 0.5, 20), slant = (clamp(num(p.slant, DEF.slant), -90, 90) * Math.PI) / 180;
    const curl = clamp01(num(p.curl, DEF.curl) / 100) * K.curl, zig = clamp01(num(p.zigzag, DEF.zigzag) / 100) * K.zig;
    const fray = clamp01(num(p.fray, DEF.fray) / 100), lose = lerp(K.fray[0], K.fray[1], fray);
    const cand2 = []; // [x, y, ink, cell, rootX, rootY, phase, bend weight, order, loose]
    const os = []; // (points round every cell's outline, a dot apart)
    const pushDot = (x, y, ink, ci, rx, ry, ph, tw, order, loose) => cand2.push([x, y, ink, ci, rx, ry, ph, tw, order, loose]);
    cells.forEach((c, ci) => {
      const O = outline(c, D), L = O.L;
      c.L = L;
      const nS = Math.max(8, Math.ceil(L / D));
      for (let m = 0; m < nS; m++) { const [x, y] = O.at(((m + 0.5) * L) / nS); os.push(x, y); }
      const nw = c.faint ? Math.max(0, Math.round((wallN - 1) * c.vig)) : wallN, T = c.len * hairLen, wk = 0.35 + 0.5 * c.vig, hk = 0.3 + 0.7 * c.vig;
      c.T = Math.max(D, T);
      // the walls: rows packed tight, each set half a dot along from the last
      for (let k = 0; k < nw; k++) {
        const t = (k + 0.5) * K.rowGap * D, n = Math.max(3, Math.round(L / (K.wallGap * D)));
        for (let m = 0; m < n; m++) {
          const h = hash5(seed, c.i, c.j, m * 16 + k, 0x3a1);
          if (c.faint && h > wk) continue;
          const u = ((m + 0.5 * (k & 1) + 0.5) * L) / n, [x, y, nx, ny] = O.at(u);
          const h2 = hash5(seed, c.i, c.j, m * 16 + k, 0x3a2);
          let ink = k === 0 ? (c.faint ? DIM : WALL) : k === 1 && c.ring && h2 < 0.65 ? ACC : HAIR + pick(h2 < 0.65 ? h2 / 0.65 : (h2 - 0.65) / 0.35, K.mix);
          if (c.faint && k === 0 && h2 > 0.7) ink = HALO;
          pushDot(x + nx * t, y + ny * t, ink, ci, x, y, 0, t / c.T, k + h * 0.5, 0);
        }
      }
      // the hairs: from just outside the wall, leaning and bending, stepping from side to side, fraying out
      const t0 = (nw + 0.5) * K.rowGap * D, nh = Math.max(3, Math.round(L / (spacing * D)));
      if (hairN > 0) {
        for (let q = 0; q < nh; q++) {
          const hq = (k) => hash5(seed, c.i, c.j, q * 4096 + k, 0x4a1);
          const u = ((q + 0.5 + 0.1 * (hq(0) - 0.5)) * L) / nh, [x0, y0, nx, ny] = O.at(u);
          const nl = Math.max(3, Math.round(L / (14 * D))), len = c.T * (1 + K.lenVar * (2 * vnp((u / L) * nl, nl, (hash(seed, c.i, c.j, 0x1e5) * 4294967296) | 0) - 1));
          const a0 = c.lean * slant * (0.9 + 0.2 * hq(1));
          let dx = nx * Math.cos(a0) - ny * Math.sin(a0), dy = nx * Math.sin(a0) + ny * Math.cos(a0);
          let px = x0 + nx * t0, py = y0 + ny * t0, t = 0, step = K.step * D;
          const crl = c.lean * curl * (0.85 + 0.3 * hq(2)), end = len * (1 + K.tail);
          for (let k = 0; t <= end && k < 400; k++) {
            const r = t / len, h = hq(10 + k);
            const keep = hk * (r <= 1 ? 0.97 * (1 - lose * Math.pow(r, K.fray[2])) : K.tailKeep * (1 - (r - 1) / K.tail));
            if (h < keep) {
              const wan = K.jitter * D * (0.3 + fray) * Math.min(2.5, r * r);
              const sx = (k & 1 ? 1 : -1) * zig * D * Math.min(1, k);
              const jx = wan * (hq(500 + k) - 0.5) * 2, jy = wan * (hq(900 + k) - 0.5) * 2;
              const hc = hq(1300 + k), near = Math.max(0, K.near[0] - K.near[1] * k); // (near the wall, more of the walls' and the second hair ink)
              let ink = hc < near ? (hc < near * 0.55 ? WALL : HAIR + 1) : HAIR + pick((hc - near) / (1 - near), K.mix);
              if (c.ring && nw < 2 && k === K.ringAt && hq(2100) < 0.7) ink = ACC; // (the accent ring, in the hairs when the wall is thin)
              pushDot(px - dy * sx + jx, py + dx * sx + jy, ink, ci, x0, y0, 0, (t0 + t) / c.T, nw + k * 1.02 + 0.3 * hq(1700 + k), 0);
            }
            px += dx * step; py += dy * step; t += step;
            step = K.step * D * (1 + K.grow * k);
            const cr = crl * (1 + r), nx2 = dx * Math.cos(cr) - dy * Math.sin(cr);
            dy = dx * Math.sin(cr) + dy * Math.cos(cr);
            dx = nx2;
          }
        }
      }
      // the halo: a dotted ring beyond the hairs
      if (c.halo) {
        const th = t0 + K.halo[0] * c.T, n = Math.max(3, Math.round((L + TAU * th) / (K.halo[1] * D)));
        for (let m = 0; m < n; m++) {
          if (hash5(seed, c.i, c.j, m, 0x6a1) > K.halo[2]) continue;
          const u = ((m + 0.5) * L) / n, [x, y, nx, ny] = O.at(u);
          pushDot(x + nx * th, y + ny * th, HALO, ci, x, y, 0, th / c.T, nw + (th - t0) / (K.step * D), 0);
        }
      }
    });
    // the scatter: points on a jittered grid, kept more often in patches
    const sc = clamp01(num(p.scatter, DEF.scatter) / 100);
    if (sc > 0) {
      const g = K.grid2 * D, i0 = Math.floor((R.x0 - reach - V.ox) / g), i1 = Math.ceil((R.x1 + reach - V.ox) / g);
      const j0 = Math.floor((R.y0 - reach - V.oy) / g), j1 = Math.ceil((R.y1 + reach - V.oy) / g);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = V.ox + (i + 0.1 + 0.8 * hash(seed, i, j, 0x5ca)) * g, y = V.oy + (j + 0.1 + 0.8 * hash(seed, i, j, 0x5cb)) * g;
        const pt = vn2((x - V.ox) / (K.patch * U), (y - V.oy) / (K.patch * U), seed + 77), keep = sc * (0.15 + 0.85 * pt * pt * (3 - 2 * pt)) * 0.9;
        if (hash(seed, i, j, 0x5cc) >= keep) continue;
        pushDot(x, y, HAIR + pick(hash(seed, i, j, 0x5cd), K.looseMix), -1, x, y, 0, 0, 1e6 + hash(seed, i, j, 0x5cf), 1);
      }
    }
    // keep them nearest a wall first; none inside a cell, none crowding another
    cand2.sort((A, B) => A[8] - B[8]);
    const cs = K.minGap * D, gap2 = cs * cs, lg2 = (K.looseGap * D) ** 2, cellSz = K.looseGap * D;
    const grid = new Map(), keyOf = (gx, gy) => gx * 73856093 + gy * 19349663;
    // (the cells near each point, to test what is inside them)
    const cg = new Map(), cgs = Math.max(G, D * 40);
    cells.forEach((c, ci) => {
      const e = Math.max(c.a, c.b) * (1 + Math.abs(c.kap) + Math.abs(c.sig) + c.hs + Math.abs(c.egg));
      for (let gy = Math.floor((c.cy - e) / cgs); gy <= Math.floor((c.cy + e) / cgs); gy++) for (let gx = Math.floor((c.cx - e) / cgs); gx <= Math.floor((c.cx + e) / cgs); gx++) {
        const k = keyOf(gx, gy);
        if (!cg.has(k)) cg.set(k, []);
        cg.get(k).push(ci);
      }
    });
    const inAny = (x, y) => { const l = cg.get(keyOf(Math.floor(x / cgs), Math.floor(y / cgs))); if (l) for (const ci of l) if (inside(cells[ci], x, y)) return true; return false; };
    const out = [];
    for (const d of cand2) {
      const [x, y] = d, gx = Math.floor(x / cellSz), gy = Math.floor(y / cellSz), lim = d[9] ? lg2 : gap2;
      let ok = true;
      for (let oy = -1; oy <= 1 && ok; oy++) for (let ox = -1; ox <= 1 && ok; ox++) {
        const l = grid.get(keyOf(gx + ox, gy + oy));
        if (l) for (const e of l) { const ex = e[0] - x, ey = e[1] - y; if (ex * ex + ey * ey < lim) { ok = false; break; } }
      }
      if (!ok || inAny(x, y)) continue;
      const k = keyOf(gx, gy);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(d);
      out.push(d);
    }
    // as arrays, for drawing quickly; with each dot's place in the waves (ph) and in the two sets of ripples (q1, q2),
    // and how far it is from the nearest wall of any cell (dw, as far as it can matter: dCap), so the dots near one
    // another move alike
    const n = out.length, A = {
      n, x: new Float32Array(n), y: new Float32Array(n), ink: new Uint8Array(n), ci: new Int32Array(n), rx: new Float32Array(n), ry: new Float32Array(n),
      ph: new Float32Array(n), tw: new Float32Array(n), dw: new Float32Array(n), q1: new Float32Array(n), q2: new Float32Array(n),
    };
    const rl = K.rippleLen * U, rippleAt = (x, y, ax, ay, sd) => (TAU * ((x - V.ox) * ax + (y - V.oy) * ay)) / rl + K.rippleBow * TAU * (vn2((x - V.ox) / rl, (y - V.oy) / rl, sd) - 0.5);
    const gS = Math.max(4 * D, dCap / 4), rN = Math.ceil(dCap / gS), og = new Map();
    for (let q = 0; q < os.length; q += 2) {
      const k = keyOf(Math.floor(os[q] / gS), Math.floor(os[q + 1] / gS));
      if (!og.has(k)) og.set(k, []);
      og.get(k).push(q);
    }
    out.forEach((d, k) => {
      A.x[k] = d[0]; A.y[k] = d[1]; A.ink[k] = d[2]; A.ci[k] = d[3]; A.rx[k] = d[4]; A.ry[k] = d[5]; A.tw[k] = d[7];
      A.ph[k] = phaseAt(d[0], d[1]);
      A.q1[k] = rippleAt(d[0], d[1], ux, uy, seed + 1201);
      A.q2[k] = rippleAt(d[0], d[1], -uy, ux, seed + 1307);
      let dm = dCap * dCap;
      const gx = Math.floor(d[0] / gS), gy = Math.floor(d[1] / gS);
      for (let r = 0; r <= rN && !(r > 1 && ((r - 1) * gS) ** 2 >= dm); r++) { // (rings of squares outwards, till none can be nearer)
        for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
          if (Math.max(Math.abs(ox), Math.abs(oy)) !== r) continue;
          const l = og.get(keyOf(gx + ox, gy + oy));
          if (l) for (const q of l) { const ex = os[q] - d[0], ey = os[q + 1] - d[1], e2 = ex * ex + ey * ey; if (e2 < dm) dm = e2; }
        }
      }
      A.dw[k] = Math.sqrt(dm);
    });
    return { V, cells, dots: A, reach, ux, uy, lam, ell };
  }

  /* ---- the motion ------------------------------------------------------------------------- */
  // Every dot's place at a moment tt of the loop (into X, Y). The swell: the fluid's to and fro where the dot is in
  // the waves (ph: mostly along the current, a little across it; 0 at the loop's start), as far as the fluid moves
  // there: a little at a wall, more the further out (and a little later), to amp at the hairs' tips, and less again
  // out in the open. And the ripples that bend the cells: one set running along the current (q1) and moving things
  // across it, one running across it (q2) and moving things along it, each only shearing the fluid, never squeezing
  // it; the walls and hairs carried all the way, the scattered dots out in the open less. How far a dot moves goes
  // only by where it is and how far it is from the nearest wall, so neighbours move alike.
  function move(plan, p, tt, am, X, Y) {
    const { dots: A, V } = plan;
    X.set(A.x); Y.set(A.y);
    if (!(am > 0)) return;
    const Om = TAU * K.periods * tt, ux = plan.ux, uy = plan.uy, cr = K.cross, L = plan.ell, Lb = K.blend * L;
    const amp = Math.min(Math.min(K.sway * am, K.swayMax) * L, (K.steep * plan.lam) / TAU), rp = 0.5 * K.ripple * V.U * (amp / (K.sway * L));
    for (let k = 0; k < A.n; k++) {
      const d = A.dw[k], r = d < L ? d / L : 1, t = d <= L ? 0 : Math.min(1, (d - L) / Lb);
      const F = d <= L ? K.still + (1 - K.still) * r : lerp(1, K.drift, t), G = rp * lerp(1, K.rippleOpen, t);
      const ph = A.ph[k] + K.whip * r, a = Math.sin(Om - ph) + Math.sin(ph), b = Math.cos(Om - ph) - Math.cos(ph);
      const q1 = A.q1[k], q2 = A.q2[k], g1 = G * (Math.sin(Om - q1) + Math.sin(q1)), g2 = G * (Math.sin(Om - q2) + Math.sin(q2));
      const f = 0.5 * amp * F;
      X[k] += f * (ux * a - cr * uy * b) - g1 * uy + g2 * ux;
      Y[k] += f * (uy * a + cr * ux * b) + g1 * ux + g2 * uy;
    }
  }

  /* ---- painting --------------------------------------------------------------------------- */
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, map, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const am = anim ? Math.max(0, anim.amount || 0) : 0, tt = ((t % 1) + 1) % 1;
    const cols = fit(colors);
    const R = { x0: mx, y0: my, x1: mx + cw * ms, y1: my + ch * ms };
    const plan = planOf(W, H, seed, p, R), { V, cells, dots: A } = plan, D = V.D;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, cw, ch);
    if (!transparent) { ctx.fillStyle = cols[GROUND]; ctx.fillRect(0, 0, cw, ch); }
    ctx.setTransform(1 / ms, 0, 0, 1 / ms, -mx / ms, -my / ms); // (from here on, in the frame's units)
    const X = new Float32Array(A.n), Y = new Float32Array(A.n);
    move(plan, p, tt, am, X, Y);
    const paths = [];
    for (let k = 0; k < ROLES.length; k++) paths.push(new Path2D());
    const r = D / 2, x0 = R.x0 - D, x1 = R.x1 + D, y0 = R.y0 - D, y1 = R.y1 + D;
    let shown = 0;
    for (let k = 0; k < A.n; k++) {
      const x = X[k], y = Y[k];
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const P = paths[A.ink[k]];
      P.moveTo(x + r, y);
      P.arc(x, y, r, 0, TAU);
      shown++;
    }
    for (let k = 1; k < ROLES.length; k++) { ctx.fillStyle = cols[k]; ctx.fill(paths[k]); }
    ctx.restore();
    const seen = cells.filter((c) => c.cx + c.a > 0 && c.cx - c.a < W && c.cy + c.a > 0 && c.cy - c.a < H).length;
    return { status: `${seen} cell${seen === 1 ? '' : 's'} · ${shown} dots` };
  }

  PL.tools.register({
    id: 'cell',
    name: 'Cell',
    kind: 'Organic',
    tagline: 'Cells of dots',
    about: 'Cells drawn in dots on a dark ground: warped ovals with walls of dots packed tight round them, and hairs of dots standing out from them, leaning, bending and fraying out into a loose scatter. In the animation waves of fluid run across the picture, all the same way: the cells hardly move while their hairs sway in the swell and the scattered dots drift.',
    raster: true,
    inks: {
      min: 8, max: 8, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the walls
      rotateFrom: 2, // Rotate turns the dots' inks round (the ground and the walls stay)
      hint: 'The ground, then the dots: the walls\' first row, the hairs\' two inks, two accents sprinkled through them (the first also a row round some walls), a dim ink (faint cells\' walls) and the halos\'.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How far the hairs sway in the waves of the fluid, and the scattered dots drift, over the loop; the cells hardly move (0: still)',
    defaults: {
      palette: 'Ice', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      fx: {},
    },
    paint,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _plan: planOf,
    _view: viewOf,
    _inside: inside,
    _move: (plan, p, tt, am, X, Y) => move(plan, p, ((tt % 1) + 1) % 1, am, X, Y),
  });
})();
