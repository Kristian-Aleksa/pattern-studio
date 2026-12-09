/* ==========================================================================
   tools/saturn.js — Saturn: a screen-printed sweep of bands (pixel texture:
   PNG, video).

   1. Sweep: nested, curved bands that wrap round one corner of the frame and
      sweep away across it. The outer band bends tightest at Bend (across,
      down); from there the bands open out toward a middle far off the frame,
      Size away at Angle. Squash sets how tightly they bend (0: round arcs);
      Depth how far in the bands reach; Corner which corner they wrap round
      (the picture mirrored).
   2. Bands, from the outside in: a rough outer band, then the main group (a
      band of the first ink, a rough band of the second or a fine line, each
      with a gap of its own; Weight sets how much of it is ink), then the
      inner zone (Inner zone of the Depth): a few rough bands far apart, and a
      band of the first ink at the inner edge. Outlines prints the rough ink
      a little wider under most bands of the first ink, so a thin outline
      runs along their edges (both or one), and here and there their ink
      wears through to it in specks. Some fine lines break here and there.
      The seed deals out the widths, gaps and kinds.
   3. Print: two inks screen-printed on paper. The rough ink breaks up along
      its edges into holes, bites and loose specks (Roughness); the first ink
      prints crisp, a little ragged (Edges), over it. The scatter comes from a
      texture laid flat on the paper (the same grain anywhere in the frame,
      however tight the bend), drawn out a little along the bands. Paper
      gives everything the paper's tooth (fixed to the frame).
   4. Colors: the Ground, the Bands' ink, the Rough ink, then a second ink of
      each that some bands take. Transparent leaves the Ground see-through.
   5. Animation (Motion): the bands flow along their curves, each at a pace of
      its own and the inner ones faster, so neighbours slip past each other,
      their specks and breaks sliding with them; ripples run across the bands
      (Ripple, Waves a loop), crowding and spreading them; and the curve
      flexes, bending tighter and easing off (Flex). The specks and breaks
      hand over from one loop to the next as they slide, so the loop is
      seamless; frame 1 is the still picture at any Motion.
   Sizes go with the frame's short side, so another frame shape keeps the
   same picture.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const CORNERS = ['tl', 'tr', 'bl', 'br'];

  // The Ground, the Bands' ink, the Rough ink (then a second ink of each).
  const PALETTES = [
    { name: 'Riso', colors: ['#1B5BEB', '#EB5FCE', '#C8C3C9'] },
    { name: 'Sand', colors: ['#141A33', '#E8C07E', '#B9875C'] },
    { name: 'Paper', colors: ['#F1EBDD', '#F0463C', '#2F5CD2'] },
    { name: 'Ember', colors: ['#2B0C10', '#F15A33', '#F4C9A4'] },
    { name: 'Mint', colors: ['#BDE9D6', '#0E6A55', '#F8F5EB'] },
    { name: 'Candy', colors: ['#FF8DB6', '#D3233C', '#FFF0D4'] },
    { name: 'Lime', colors: ['#D6EF5C', '#1D40A8', '#F8F7EE'] },
    { name: 'Violet', colors: ['#3A1E8E', '#FF8A3D', '#E3D8F5'] },
    { name: 'Sunset', colors: ['#1F2A6B', '#FF6B4A', '#F2E6D8', '#FFC24B'] },
    { name: 'Night', colors: ['#0E0E13', '#F2EEE6', '#8C8894'] },
    { name: 'Mono', colors: ['#EEECE7', '#1B1B1B', '#9A9893'] },
  ];

  /* ---- color roles ---------------------------------------------------------------- */
  const ROLES = ['Ground', 'Bands', 'Rough', 'Bands 2', 'Rough 2'];
  const roles = (n) => ROLES.slice(0, n);
  const spec = (n) => ({ ramp: 1, accents: Math.max(1, n - 1) });

  // "New colors": a strong ground (now and then paper or night) under a bright ink in another hue for the bands
  // and a pale, nearly grey one for the rough bands; then second inks near the first ones.
  function generate(n, rng) {
    const C = PL.color, h0 = rng.float(0, 360), m = rng.next();
    let out;
    if (m < 0.55) {
      const h1 = h0 + rng.sign() * rng.float(70, 150);
      out = [C.lch(rng.float(0.45, 0.58), rng.float(0.14, 0.21), h0), C.lch(rng.float(0.66, 0.78), rng.float(0.15, 0.22), h1), C.lch(rng.float(0.82, 0.9), rng.float(0.004, 0.025), h1 + rng.float(-40, 40))];
    } else if (m < 0.8) {
      const h1 = h0 + rng.float(-30, 30) + (rng.chance(0.5) ? 180 : 0);
      out = [C.lch(rng.float(0.92, 0.96), rng.float(0.01, 0.035), h0), C.lch(rng.float(0.56, 0.66), rng.float(0.16, 0.22), h1), C.lch(rng.float(0.45, 0.6), rng.float(0.1, 0.17), h1 + rng.sign() * rng.float(100, 160))];
    } else {
      out = [C.lch(rng.float(0.13, 0.2), rng.float(0.02, 0.06), h0), C.lch(rng.float(0.8, 0.9), rng.float(0.08, 0.16), h0 + rng.float(-60, 60)), C.lch(rng.float(0.55, 0.68), rng.float(0.02, 0.06), h0)];
    }
    while (out.length < n) out = add(out);
    return out.slice(0, n);
  }

  // + adds the next ink: a second one for the bands (a turn round the wheel from the first), then a second one
  // for the rough bands (a shade toward the ground).
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (c.length < 3) return fit(c, 3);
    if (c.length === 3) { const [L, Ch, h] = C.hexToLch(c[1]); c.push(C.lch(L, Ch, h + 55)); }
    else if (c.length === 4) c.push(C.mix(c[2], c[0], 0.3));
    return c;
  }

  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(C.mix(c[0], C.luminance(c[0]) > 0.35 ? '#000000' : '#FFFFFF', 0.75));
    if (c.length === 2) c.push(C.mix(c[1], c[0], 0.45));
    if (c.length > n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ----------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    { section: 'Sweep', key: 'corner', label: 'Corner', type: 'select', def: 'bl', rand: true, hint: 'Which corner of the frame the bands wrap round',
      options: [{ value: 'tl', label: 'Top left' }, { value: 'tr', label: 'Top right' }, { value: 'bl', label: 'Bottom left' }, { value: 'br', label: 'Bottom right' }] },
    S('Sweep', 'bx', 'Bend across', -50, 100, 6, { unit: '%', rand: [-15, 22], hint: 'Where the outer band bends tightest, in from the side of that corner' }),
    S('Sweep', 'by', 'Bend down', -50, 100, 45, { unit: '%', rand: [10, 48], hint: 'Where the outer band bends tightest, in from the top or bottom of that corner' }),
    S('Sweep', 'size', 'Size', 50, 1200, 687, { unit: '%', rand: [320, 820], hint: 'How big the curves are: bigger, longer and flatter sweeps (in the frame\'s short side)' }),
    S('Sweep', 'squash', 'Squash', 0, 90, 75, { unit: '%', rand: [40, 82], hint: 'How tightly the bands bend round: 0 % round arcs, tighter toward 90 %' }),
    S('Sweep', 'angle', 'Angle', -180, 180, 44, { unit: '°', rand: [16, 62], hint: 'Which way the bands open out from the bend' }),
    S('Sweep', 'depth', 'Depth', 10, 400, 111, { unit: '%', rand: [90, 175], hint: 'How far in from the outer band the bands reach (in the frame\'s short side)' }),
    S('Bands', 'bands', 'Bands', 4, 80, 19, { rand: [11, 34], hint: 'How many bands there are in the main group (the inner zone has its own)' }),
    S('Bands', 'weight', 'Weight', 10, 95, 74, { unit: '%', rand: [42, 82], hint: 'How much of the main group is ink; the rest is gaps' }),
    S('Bands', 'grit', 'Rough bands', 0, 100, 56, { unit: '%', rand: [10, 60], hint: 'Share of the bands printed in the rough ink' }),
    S('Bands', 'rims', 'Outlines', 0, 100, 92, { unit: '%', rand: [30, 100], hint: 'Share of the first ink\'s bands with a thin outline of the rough ink along their edges' }),
    S('Bands', 'lines', 'Lines', 0, 100, 47, { unit: '%', rand: [0, 50], hint: 'Share of fine lines among the bands (some break here and there)' }),
    S('Bands', 'inner', 'Inner zone', 0, 80, 23, { unit: '%', rand: [15, 60], hint: 'How much of the Depth is the inner zone, where a few rough bands lie far apart' }),
    S('Bands', 'sparse', 'Inner bands', 0, 14, 5, { rand: [2, 9], hint: 'How many bands lie in the inner zone' }),
    S('Print', 'erode', 'Roughness', 0, 100, 45, { unit: '%', rand: [25, 90], hint: 'How rough the rough ink prints: its edges break up into holes, bites and loose specks' }),
    S('Print', 'edges', 'Edges', 0, 100, 28, { unit: '%', rand: [8, 60], hint: 'How ragged the edges of the first ink are' }),
    S('Print', 'paper', 'Paper', 0, 100, 34, { unit: '%', rand: [30, 80], hint: 'How much the paper\'s tooth shows through the inks' }),
    { section: 'Movement', key: 'flow', label: 'Flow', type: 'seg', def: 'left', hint: 'Which way the bands flow along their curves in the animation: Left turns them anticlockwise, Right clockwise',
      options: [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }] },
    S('Movement', 'ripple', 'Ripple', 0, 100, 27, { unit: '%', rand: [0, 80], hint: 'How strongly ripples run across the bands in the animation, crowding and spreading them' }),
    S('Movement', 'waves', 'Waves', 1, 6, 4, { rand: [1, 4], hint: 'How many ripples run across the bands in a loop' }),
    S('Movement', 'flex', 'Flex', 0, 100, 12, { unit: '%', rand: [0, 70], hint: 'How far the curve flexes in the animation, bending tighter and easing off' }),
  ];
  const DEF = Object.fromEntries(PARAMS.map((d) => [d.key, d.def]));
  const num = (p, k) => { const v = +p[k]; return Number.isFinite(v) ? v : DEF[k]; };

  /* ---- constants ------------------------------------------------------------------------ */
  const K = {
    tile: 256,             // the texture tiles' side (texels; a power of 2)
    texAmps: [0.08, 0.15, 0.45, 0.7, 0.75, 0.55], // its lattices' weights, broad swells (4 cells across) to grit (128)
    texR: 0.0008,          // a texel of the bands' texture across them, in the frame's short side ...
    stretch: 1.6,          // ... and this many times longer along them
    rough: 0.0068,         // the scatter of the rough ink's edges at Roughness 100 %, in the short side
    crisp: 0.0022,         // ... and of the first ink's edges at Edges 100 %
    worn: [0.7, 1.3],      // the scatter of a rough band's worn edge, in the rough ink's ...
    clean: [0.12, 0.4],    // ... and of its cleaner edge
    rimRough: 0.12,        // an outline's scatter, in the rough ink's
    rimBoth: 0.7,          // share of the outlines that run along both edges of their band
    wear: 0.5,             // share of the outlined bands whose ink wears through along an edge ...
    heavy: 0.45,           // ... of which this share wear through all across, here and there ...
    heavyR: [0.9, 1.4],    // ... with this scatter, in the rough ink's
    outer: [0.022, 0.042], // the outer band's width, in the Depth
    outerGap: [0.005, 0.014], // ... and the gap inside it
    rim: [0.0018, 0.0032], // an outline's width, in the short side
    hair: 0.0024,          // the finest line, in the short side
    narrow: 0.9,           // bands in a Depth narrower than this (in the short side) print finer ...
    narrowMin: 0.4,        // ... down to this share of the scatter
    sparseW: [0.006, 0.03],// an inner zone band's width, in the Depth
    sparseRough: 1.5,      // ... and its scatter, in the rough ink's (the most worn)
    edgeBand: [0.025, 0.05], // the band at the inner edge, in the Depth
    brokenChance: 0.35,    // share of fine lines that break here and there
    brokenLen: 0.022,      // the length along which such a line has room for one break, about, in the short side
    gapVar: 0.55,          // how much the breaks' lengths vary with the texture (in that length)
    slit: [0.0025, 0.012], // a slit between two bands of the first ink, narrowest and widest, in the short side ...
    slitChance: 0.75,      // ... the share of them where the bands meet across it here and there ...
    slitLen: 0.25,         // ... about this far apart, in the short side ...
    slitOpen: [0.6, 0.9],  // ... the slit open for this share of the way, give or take
    trend: [0.45, 1.55],   // the rough bands and the wear, from the outside of the main group to its inside (a share)
    tail: 3,               // the texture's reach past its average (standard deviations); beyond it, no scatter
    flow: 0.3,             // how far the outer band flows in a loop at Motion 1, in the short side ...
    shear: 1.5,            // ... the inner edge this much faster again ...
    slip: 0.14,            // ... and each band a little faster or slower than its neighbours (a share)
    ripple: 0.011,         // a ripple's height at Ripple 100 %, in the short side
    rippleL: 0.42,         // a ripple's length, in the short side
    flex: 0.14,            // how far the curve flexes at Flex 100 %: its squash swings this much each way (a share)
    paper: 0.2,            // the paper's tooth at Paper 100 % (how much it lightens and darkens)
  };

  /* ---- textures ------------------------------------------------------------------------- */
  // A seamless tile of smooth gradient noise: lattices of `periods` cells across the tile, weighted by `amps`,
  // scaled to an average of 0 and a standard deviation of 1.
  function noiseTile(n, periods, amps, salt) {
    const T = new Float32Array(n * n);
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    periods.forEach((P, o) => {
      const GX = new Float32Array(P * P), GY = new Float32Array(P * P), cs = n / P, a = amps[o];
      for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) { const g = hash(i, j, o, salt) * TAU; GX[j * P + i] = Math.cos(g); GY[j * P + i] = Math.sin(g); }
      const IX = new Int32Array(n), IX1 = new Int32Array(n), FX = new Float32Array(n), TX = new Float32Array(n);
      for (let x = 0; x < n; x++) { const f = (x + 0.5) / cs, i = Math.floor(f); IX[x] = i % P; IX1[x] = (i + 1) % P; FX[x] = f - i; TX[x] = fade(f - i); }
      for (let y = 0; y < n; y++) {
        const j0 = IX[y] * P, j1 = IX1[y] * P, fy = FX[y], ty = TX[y];
        for (let x = 0; x < n; x++) {
          const i0 = IX[x], i1 = IX1[x], fx = FX[x], tx = TX[x];
          const n00 = GX[j0 + i0] * fx + GY[j0 + i0] * fy, n10 = GX[j0 + i1] * (fx - 1) + GY[j0 + i1] * fy;
          const n01 = GX[j1 + i0] * fx + GY[j1 + i0] * (fy - 1), n11 = GX[j1 + i1] * (fx - 1) + GY[j1 + i1] * (fy - 1);
          const top = n00 + (n10 - n00) * tx, bot = n01 + (n11 - n01) * tx;
          T[y * n + x] += a * (top + (bot - top) * ty);
        }
      }
    });
    let m = 0, v = 0;
    for (let i = 0; i < T.length; i++) m += T[i];
    m /= T.length;
    for (let i = 0; i < T.length; i++) { T[i] -= m; v += T[i] * T[i]; }
    const k = 1 / Math.sqrt(v / T.length);
    for (let i = 0; i < T.length; i++) T[i] *= k;
    return T;
  }
  let TEX = null, ACF = null, PAPER = null, texKey = '';
  function textures() {
    const key = K.texAmps.join();
    if (TEX && texKey === key) return;
    texKey = key;
    const n = K.tile;
    // the inks' scatter: broad swells down to fine grit
    TEX = noiseTile(n, [4, 8, 16, 32, 64, 128], K.texAmps, 0x5a7);
    // how alike it is with itself this many texels further along (0 to half a tile), for blending two readings
    // of it so the blend scatters as much as one reading
    ACF = new Float32Array(n / 2 + 1);
    for (let d = 0; d <= n / 2; d++) {
      let s = 0;
      for (let y = 0; y < n; y += 2) for (let x = 0; x < n; x++) s += TEX[y * n + x] * TEX[y * n + ((x + d) & (n - 1))];
      ACF[d] = s / ((n / 2) * n);
    }
    // the paper: fine grit, lit from the top left (a little relief), over a faint mottle
    const g = noiseTile(n, [64, 128, 256], [0.55, 1, 0.8], 0xbeef), mo = noiseTile(n, [8, 16, 32], [1, 0.7, 0.5], 0xface);
    PAPER = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, up = ((y + n - 1) % n) * n + ((x + n - 1) % n);
      PAPER[i] = 0.6 * g[i] + 0.4 * (g[i] - g[up]) + 0.35 * mo[i];
    }
    let v = 0;
    for (let i = 0; i < PAPER.length; i++) v += PAPER[i] * PAPER[i];
    const k = 1 / Math.sqrt(v / PAPER.length);
    for (let i = 0; i < PAPER.length; i++) PAPER[i] = clamp(PAPER[i] * k, -3, 3) / 3;
  }

  /* ---- the sweep and its bands ------------------------------------------------------------ */
  // Everything in the frame's units (W x H, as if the bands wrapped round the top left corner; other corners are
  // that picture mirrored). The bands are nested squashed circles round a middle far off the frame: r is how far
  // out a point is from the middle once the squash is undone.
  function layout(seed, p, W, H, ncol) {
    const Sh = Math.min(W, H);
    const R = Math.max(4, (num(p, 'size') / 100) * Sh);
    const q = Math.max(0.05, 1 - clamp(num(p, 'squash'), 0, 95) / 100), angle = (num(p, 'angle') * Math.PI) / 180;
    // the outer band bends tightest at (Bend across, Bend down); the middle is Size further on, at Angle
    const cx = (num(p, 'bx') / 100) * W + R * Math.cos(angle), cy = (num(p, 'by') / 100) * H + R * Math.sin(angle);
    const depth = Math.min(0.97 * R, Math.max(4, (num(p, 'depth') / 100) * Sh)), rIn = R - depth;
    const N = Math.round(clamp(num(p, 'bands'), 1, 120));
    const weight = clamp(num(p, 'weight'), 5, 98) / 100, gritP = clamp01(num(p, 'grit') / 100), rimP = clamp01(num(p, 'rims') / 100);
    const lineP = clamp01(num(p, 'lines') / 100), innerP = clamp(num(p, 'inner'), 0, 95) / 100, nSparse = Math.round(clamp(num(p, 'sparse'), 0, 40));
    const erode = clamp01(num(p, 'erode') / 100), edges = clamp01(num(p, 'edges') / 100);
    const rng = PL.rng.create((hash(seed | 0, 0x5a7, N, 0) * 4294967296) >>> 0);
    const fine = clamp(depth / (K.narrow * Sh), K.narrowMin, 1); // (bands in a narrow depth print finer)
    const hair = K.hair * Sh * Math.sqrt(fine), roughR = K.rough * erode * Sh * fine, crispR = K.crisp * edges * Sh * fine;
    const ink2 = ncol >= 4, rough2 = ncol >= 5;
    const bands = [];
    // a band [r0, r1] of plate 0 (the first ink, on top) or 1 (the rough ink, under it), with its edges' scatter
    // (kind: outer, band, rough, line, outline, join, inner or edge)
    const band = (r0, r1, plate, rin, rout, extra = {}) => {
      if (!(r1 - r0 > 1e-6)) return null;
      const w = r1 - r0, cap = 0.6 * w;
      const b = { r0, r1, plate, rin: Math.min(rin, cap), rout: Math.min(rout, cap), ink: plate ? 2 : 1, gap: null, spd: rng.float(1 - K.slip, 1 + K.slip), ...extra };
      const alt = rng.next() < 0.35; // (drawn either way, so adding an ink never moves the bands)
      if (alt && !plate && ink2) b.ink = 3;
      if (alt && plate && rough2) b.ink = 4;
      bands.push(b);
      return b;
    };
    // a rough band's edges: one worn (breaking up), the other cleaner, either way round
    const worn = (k) => roughR * k * rng.float(K.worn[0], K.worn[1]), clean = (k) => roughR * k * rng.float(K.clean[0], K.clean[1]);
    const roughEdges = (k = 1) => { const a = worn(k), b = clean(k); return rng.next() < 0.5 ? [a, b] : [b, a]; };
    // the outer band (worn along its inner edge), and the gap inside it
    let at = R;
    const wo = depth * rng.float(K.outer[0], K.outer[1]);
    band(at - wo, at, gritP > 0 ? 1 : 0, gritP > 0 ? worn(1) : crispR, gritP > 0 ? clean(1) : crispR, { kind: 'outer' });
    at -= wo + depth * rng.float(K.outerGap[0], K.outerGap[1]);
    // the main group: N bands, each with a gap of its own, in a spread of widths
    const bottom = Math.min(at, rIn + innerP * depth);
    if (N > 0 && at > bottom) {
      const pitch = Array.from({ length: N }, () => Math.exp(0.55 * gauss(rng)));
      const run = []; // (the main group's bands of the first ink, from the outside in; null between them breaks a run)
      const k = (at - bottom) / pitch.reduce((a, b) => a + b, 0);
      for (let i = 0; i < N; i++) {
        // (the rough bands and the wear grow more common toward the inside of the group)
        const P = pitch[i] * k, u = rng.next(), pos = N > 1 ? i / (N - 1) : 0.5, trend = K.trend[0] + (K.trend[1] - K.trend[0]) * pos;
        if (u < lineP) { // a fine line, now and then broken here and there
          const broken = rng.next() < K.brokenChance;
          const w = Math.min(P * 0.7, Math.max(hair * (broken ? 1.8 : 1), P * rng.float(0.08, 0.2))), g1 = (P - w) * rng.float(0.2, 0.8);
          const plate = rng.chance(0.7) ? 1 : 0, r = broken ? crispR * 0.4 : plate ? Math.min(roughR * 0.5, w * 0.35) : crispR * 0.5;
          const b = band(at - g1 - w, at - g1, plate, r, r, { kind: 'line' });
          if (b && broken) { b.gap = rng.float(-0.8, 0.3); b.unit = K.brokenLen; } // (how often it breaks: rarely to mostly)
          run.push(null);
        } else if (u < lineP + (1 - lineP) * clamp01(gritP * trend)) { // a rough band
          const w = Math.min(P * 0.98, Math.max(hair * 2, P * weight * rng.float(0.6, 1.3))), g1 = (P - w) * rng.float(0.15, 0.85);
          const [ri, ro] = roughEdges();
          band(at - g1 - w, at - g1, 1, ri, ro, { kind: 'rough' });
          run.push(null);
        } else { // a band of the first ink, mostly outlined in the rough ink
          const w = Math.min(P * 0.98, Math.max(hair * 2, P * weight * rng.float(0.75, 1.25))), g1 = (P - w) * rng.float(0.2, 0.8);
          const r0 = at - g1 - w, r1 = at - g1;
          const main = band(r0, r1, 0, crispR * rng.float(0.6, 1.3), crispR * rng.float(0.6, 1.3), { kind: 'band' });
          run.push(main);
          if (rng.next() < rimP) {
            // the rough ink printed under it a little wider, along both edges or one; here and there the ink over it
            // wears through along an edge, so the rough ink shows in specks there, and now and then all across it
            const side = rng.next(), wk = rng.next(), wearP = K.wear * trend, heavy = wk < wearP * K.heavy;
            const lo = heavy || side < (1 + K.rimBoth) / 2, hi = heavy || side > (1 - K.rimBoth) / 2;
            const rw = () => Math.max(hair * 0.6, Sh * rng.float(K.rim[0], K.rim[1])), rr = roughR * K.rimRough;
            main.rimLo = lo ? rw() : 0; main.rimHi = hi ? rw() : 0;
            band(lo ? r0 - main.rimLo : r0 + w * 0.3, hi ? r1 + main.rimHi : r1 - w * 0.3, 1, rr, rr, { kind: 'outline', rim: true, owner: main });
            if (heavy) {
              const wr = Math.min(0.6 * w, roughR * rng.float(K.heavyR[0], K.heavyR[1]));
              main.rin = Math.max(main.rin, wr); main.rout = Math.max(main.rout, wr);
            } else if (wk < wearP) {
              const wr = Math.min(0.3 * w, roughR * rng.float(0.35, 0.7)), e = rng.next();
              if (lo && (e < 0.5 || !hi)) main.rin = Math.max(main.rin, wr);
              if (hi && (e >= 0.5 || !lo)) main.rout = Math.max(main.rout, wr);
            }
          }
        }
        at -= P;
      }
      // Two neighbouring bands of the first ink with only a slit between them: now and then they meet across it
      // here and there, so the slit runs a while, ends, and starts again further on.
      for (let i = 1; i < run.length; i++) {
        const A = run[i - 1], B = run[i];
        if (!A || !B) continue;
        const gap = A.r0 - B.r1, joined = rng.next() < K.slitChance;
        if (!joined || gap < K.slit[0] * Sh || gap > K.slit[1] * Sh) continue;
        B.ink = A.ink; // (the two print in the same ink, whatever the inks)
        const ov = Math.min(0.3 * Math.min(A.r1 - A.r0, B.r1 - B.r0), K.slit[0] * Sh), open = rng.float(K.slitOpen[0], K.slitOpen[1]);
        const j = band(B.r1 - ov, A.r0 + ov, 0, crispR * 0.5, crispR * 0.5, { kind: 'join', owner: A, gap: open, unit: K.slitLen, slit: gap / 2 });
        if (!j) continue;
        j.ink = A.ink;
        // where both bands are outlined along the slit, the outline runs round its ends too
        const sk = Math.min(A.rimLo || 0, B.rimHi || 0), rr = roughR * K.rimRough;
        if (sk > 0) band(B.r1 - ov, A.r0 + ov, 1, rr, rr, { kind: 'outline', owner: A, gap: open, unit: K.slitLen, slit: gap / 2, shrink: sk, twin: j, rim: true });
      }
    }
    // the inner zone: a few rough bands far apart, then a band of the first ink at the inner edge
    const hb = depth * rng.float(K.edgeBand[0], K.edgeBand[1]);
    const top = Math.min(at, bottom) - depth * 0.012, low = rIn + hb + depth * 0.03;
    if (nSparse > 0 && top > low) {
      const step = (top - low) / nSparse;
      for (let i = 0; i < nSparse; i++) {
        const w = Math.min(step * 0.7, depth * rng.float(K.sparseW[0], K.sparseW[1]));
        const c = top - step * (i + 0.5) + step * rng.float(-0.25, 0.25);
        const [ri, ro] = roughEdges(K.sparseRough);
        band(c - w / 2, c + w / 2, gritP > 0 || rng.chance(0.5) ? 1 : 0, ri, ro, { kind: 'inner' });
      }
    }
    band(rIn, rIn + hb, 0, crispR, crispR, { kind: 'edge' });
    const corner = CORNERS.includes(p.corner) ? p.corner : 'tl';
    return {
      cx, cy, R, rIn, q, angle, bands, Sh, W, H, salt: seed | 0, rough: roughR, crisp: crispR,
      flipX: corner === 'tr' || corner === 'br', flipY: corner === 'bl' || corner === 'br',
    };
  }
  function gauss(rng) { // (Box-Muller)
    const u = Math.max(1e-9, rng.next()), v = rng.next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
  }

  // How far round a curve squashed to q (its short axis over its long one) is on the screen, in a round one's.
  function perimeter(q) {
    let a = 0;
    for (let j = 0; j < 256; j++) { const th = ((j + 0.5) / 256) * TAU, s_ = Math.sin(th), c = Math.cos(th); a += Math.sqrt(s_ * s_ + q * q * c * c); }
    return a / 256;
  }
  // ... and, for each place round it (in turns, from the far end of its long axis), how far round it is on the
  // screen (0 to 1), for laying the texture and the beads evenly along the squashed bands
  const NARC = 1024, ARC = new Float32Array(NARC + 1);
  let arcQ = -1;
  function arcTable(q) {
    if (q === arcQ) return;
    arcQ = q;
    let a = 0;
    ARC[0] = 0;
    for (let j = 0; j < NARC; j++) {
      const th = ((j + 0.5) / NARC - 0.5) * TAU, s_ = Math.sin(th), c = Math.cos(th);
      a += Math.sqrt(s_ * s_ + q * q * c * c);
      ARC[j + 1] = a;
    }
    for (let j = 1; j <= NARC; j++) ARC[j] /= a;
  }

  // Per plate, along r (a step apart): how far inside the nearest band it is (minus: outside), which band and
  // the scatter of that edge. Per band: its texture's place, how far round it is and where it may break.
  function tables(L, step) {
    const nb = L.bands.length;
    let rmax = 0, smax = 0;
    for (const b of L.bands) { rmax = Math.max(rmax, b.r1); smax = Math.max(smax, b.rin, b.rout); }
    const margin = K.tail * smax + 4 * step + 2, n = Math.ceil((rmax + margin) / step) + 2;
    const SD = [new Float32Array(n).fill(-1e9), new Float32Array(n).fill(-1e9)];
    const RG = [new Float32Array(n), new Float32Array(n)], BI = [new Int16Array(n).fill(-1), new Int16Array(n).fill(-1)];
    L.bands.forEach((b, k) => {
      const sd = SD[b.plate], rg = RG[b.plate], bi = BI[b.plate], mg = K.tail * Math.max(b.rin, b.rout) + 4 * step + 1;
      const i0 = Math.max(0, Math.floor((b.r0 - mg) / step)), i1 = Math.min(n - 1, Math.ceil((b.r1 + mg) / step)), mid = (b.r0 + b.r1) / 2;
      for (let i = i0; i <= i1; i++) {
        const r = i * step, d = r < mid ? r - b.r0 : b.r1 - r;
        if (d > sd[i]) { sd[i] = d; bi[i] = k; rg[i] = r < mid ? b.rin : b.rout; }
      }
    });
    // The texture lies flat on the paper: along each band it goes by the distance round on the screen, in whole
    // tiles so it closes up, from a place of its own; a broken line has so many lengths round it, each with room
    // for a break, and reads how long the breaks are off a row of the texture (about two texels a length).
    const texR = K.texR * L.Sh, texS = texR * K.stretch, PF = perimeter(L.q);
    const MT = new Float32Array(nb), OA = new Float32Array(nb), OB = new Float32Array(nb), R0 = new Float32Array(nb), MD = new Float32Array(nb), HW = new Float32Array(nb);
    const RM = new Float32Array(nb), ND = new Float32Array(nb), DD = new Float32Array(nb), DL = new Float32Array(nb), DT = new Float32Array(nb);
    const SW = new Float32Array(nb), SK = new Float32Array(nb);
    L.bands.forEach((b, k) => {
      const rm = Math.max(1, (b.r0 + b.r1) / 2);
      RM[k] = TAU * rm * PF; // (how far round it is on the screen)
      MT[k] = Math.max(1, Math.round(RM[k] / (K.tile * texS))) * K.tile;
      OA[k] = hash(k, 17, L.salt, 3) * K.tile * 64;
      OB[k] = hash(k, 29, L.salt, 5) * K.tile;
      R0[k] = b.r0;
      MD[k] = (b.r0 + b.r1) / 2;
      HW[k] = (b.r1 - b.r0) / 2;
      if (b.gap !== null) {
        ND[k] = Math.max(3, Math.round(RM[k] / (b.unit * L.Sh))); DD[k] = b.gap; DL[k] = RM[k] / ND[k];
        DT[k] = Math.max(1, Math.round((ND[k] * 2) / K.tile)) * K.tile;
        SW[k] = b.slit || 0; SK[k] = b.shrink || 0;
      }
    });
    // a slit's outline reads the texture where its slit does, so their breaks match
    L.bands.forEach((b, k) => { if (b.twin) { const j = L.bands.indexOf(b.twin); OA[k] = OA[j]; OB[k] = OB[j]; } });
    return { n, step, SD, RG, BI, MT, OA, OB, R0, MD, HW, RM, ND, DD, DL, DT, SW, SK, itex: 1 / texR, nb };
  }

  // the parts that only change with the settings, kept between frames
  let cache = { key: '', L: null, tkey: '', T: null };
  function prepare(seed, p, W, H, ncol, step) {
    const key = JSON.stringify([seed, p, W, H, ncol]);
    if (cache.key !== key) cache = { key, L: layout(seed, p, W, H, ncol), tkey: '', T: null };
    const tkey = key + '|' + step;
    if (cache.tkey !== tkey) { cache.tkey = tkey; cache.T = tables(cache.L, step); }
    return cache;
  }

  // How far along each band flows in a loop (a share of the way round it): the outer band K.flow of the short
  // side at Motion 1, the inner ones faster by the shear, each at a pace of its own; a broken line by whole lengths.
  function flows(L, T, amount) {
    const out = new Float64Array(L.bands.length), depth = Math.max(1, L.R - L.rIn);
    const pace = (b) => (b.owner ? pace(b.owner) : b.spd); // (an outline, or a join across a slit, flows with its band)
    L.bands.forEach((b, k) => {
      const rm = ((b.owner || b).r0 + (b.owner || b).r1) / 2;
      let f = (amount * K.flow * L.Sh * (1 + K.shear * clamp01((L.R - rm) / depth)) * pace(b)) / T.RM[k];
      if (T.ND[k] > 0) f = Math.round(f * T.ND[k]) / T.ND[k];
      out[k] = f;
    });
    return out;
  }

  /* ---- paint ------------------------------------------------------------------------------- */
  // One plate's cover at a pixel near a band's edge: its scatter read off the texture (twice, a loop apart,
  // blended, when it moves), its breaks, and a pixel's worth of smoothing. P: each band's numbers (BP of them);
  // s: how far inside the band the pixel is, along r; r: that edge's scatter; rpi: r in texels; arc: where the
  // pixel lies round the band on the screen (0..1); igr: 1 / how fast r changes across the frame here; w0, w1:
  // how the two readings weigh (w1 0: read once).
  const BP = 16; // texels round, texture start along, inner edge (texels), texture start across, flow now, flow a
  // loop back, lengths round, half width, breaks' base length, a length, blend scale, middle, the breaks' texels
  // round, their blend scale, a slit's half width, its outline
  // the texture along one row at x texels (read again dx further on, and blended, while it moves)
  function rowAt(row, x, dx, w0, w1, scale) {
    const TM = K.tile - 1, TX = TEX;
    let xi = Math.floor(x), fx = x - xi, i0 = row + (xi & TM);
    let v = TX[i0] + (TX[row + ((xi + 1) & TM)] - TX[i0]) * fx;
    if (w1 > 0) {
      x += dx; xi = Math.floor(x); fx = x - xi; i0 = row + (xi & TM);
      v = (v * w0 + (TX[i0] + (TX[row + ((xi + 1) & TM)] - TX[i0]) * fx) * w1) * scale;
    }
    return v;
  }
  function detail(P, k, s, r, rpi, arc, igr, w0, w1, ims) {
    const TM = K.tile - 1, TS = K.tile, tail = K.tail, TX = TEX, o = k * BP;
    let ft = 0; // (the scatter here, on the screen)
    if (r > 0) {
      const b = (rpi - P[o + 2]) * igr + P[o + 3], ib = Math.floor(b), fb = b - ib, j0 = (ib & TM) * TS, j1 = ((ib + 1) & TM) * TS, mt = P[o], oa = P[o + 1];
      let a = (arc + P[o + 4]) * mt + oa, ia = Math.floor(a), fa = a - ia;
      let i0 = ia & TM, i1 = (ia + 1) & TM;
      let top = TX[j0 + i0] + (TX[j0 + i1] - TX[j0 + i0]) * fa, bot = TX[j1 + i0] + (TX[j1 + i1] - TX[j1 + i0]) * fa;
      let n0 = top + (bot - top) * fb;
      if (w1 > 0) {
        a = (arc + P[o + 5]) * mt + oa; ia = Math.floor(a); fa = a - ia;
        i0 = ia & TM; i1 = (ia + 1) & TM;
        top = TX[j0 + i0] + (TX[j0 + i1] - TX[j0 + i0]) * fa; bot = TX[j1 + i0] + (TX[j1 + i1] - TX[j1 + i0]) * fa;
        n0 = (n0 * w0 + (top + (bot - top) * fb) * w1) * P[o + 10];
      }
      ft = r * igr * (n0 > tail ? tail : n0 < -tail ? -tail : n0);
    }
    let f = s * igr + ft; // (how far inside the band, on the screen)
    const nd = P[o + 6];
    if (nd > 0) {
      // Breaks: so many lengths round the band, each with room for one break, as long as a reading of the texture
      // says (none where it says less than nothing) and placed in its length by a second one. The readings are one
      // a length, moving with it (and blended with the ones a loop back while it moves).
      const q = (arc + P[o + 4]) * nd + P[o + 1], qi = Math.floor(q), ph = q - qi, dt = P[o + 12], row = (Math.floor(P[o + 3]) & TM) * TS;
      const x = ((qi + 0.5 - P[o + 1]) / nd) * dt + P[o + 3] * 37, dx = (P[o + 5] - P[o + 4]) * dt;
      const hw = P[o + 7] * igr, dl = P[o + 9], sw = P[o + 14];
      const room = sw > 0 ? 0.96 * dl : 0.96 * dl - 2 * hw; // (a break never reaches the next length)
      let g = dl * (P[o + 8] + K.gapVar * rowAt(row, x, dx, w0, w1, P[o + 13]));
      if (g > room) g = room;
      if (g > (sw > 0 ? 0 : -2 * hw)) {
        const nc = 0.6 * rowAt(row, x + 101, dx, w0, w1, P[o + 13]);
        const along = (ph - 0.5) * dl - 0.5 * (room - (g > 0 ? g : 0)) * (nc > 1 ? 1 : nc < -1 ? -1 : nc);
        if (sw > 0) {
          // a slit where two bands meet across it elsewhere: a hole with round ends (an outline under it: the hole
          // less the outline, so the outline runs round the slit's ends too)
          const sh = P[o + 15] * igr, hs = sw * igr - sh, gl = g - 2 * sh;
          if (hs > 0 && gl > 0) {
            const rr = hs < 0.5 * gl ? hs : 0.5 * gl, a = Math.abs(along) - (0.5 * gl - rr), dc = Math.abs(hw - s * igr);
            const sd = rr - (a > 0 ? Math.sqrt(a * a + dc * dc) : dc);
            if (ft - sd < f) f = ft - sd;
          }
        } else {
          // a broken line: its ends at a break are round
          const da = 0.5 * g + hw - Math.abs(along); // (how far the pixel is into the round end, along)
          if (da > 0) { const dr = hw - f, e = hw - Math.sqrt(da * da + dr * dr); if (e < f) f = e; }
        }
      }
    }
    const c = 0.5 + f * ims;
    return c <= 0 ? 0 : c >= 1 ? 1 : c;
  }

  // The pixels, row by row (everything it needs read into locals first, so the loop runs fast).
  function rows(F, D32) {
    const { cw, ch, mx, my, ms, cf, sf, iq, n, istep, RIP, SDA, SDB, RGA, RGB_, BIA, BIB, ND, BR, BG, BB, GR, PB, itex, w0, w1 } = F;
    const { pk, PAP, transparent, aaMax, ims, lcx, lcy, flipX, flipY, W, H } = F;
    const tail = K.tail, sx = flipX ? -1 : 1, du = sx * ms * cf, dv = -sx * ms * sf * iq, iq2 = iq * iq;
    const G0 = GR[0], G1 = GR[1], G2 = GR[2];
    let o = 0;
    for (let y = 0; y < ch; y++) {
      const wy0 = my + (y + 0.5) * ms, wx0 = mx + 0.5 * ms, wy = flipY ? H - wy0 : wy0, wx = flipX ? W - wx0 : wx0;
      const dy = wy - lcy, dx0 = wx - lcx;
      let u = dx0 * cf + dy * sf, v = (-dx0 * sf + dy * cf) * iq;
      for (let x = 0; x < cw; x++, u += du, v += dv, o++) {
        let r = G0, g = G1, bl = G2, al = 0;
        // the bands: the rough ink, then the first ink over it
        const rho = Math.sqrt(u * u + v * v), qf = rho * istep;
        if (qf < n - 1) {
          const rp = rho + RIP[qf | 0];
          let li = (rp * istep + 0.5) | 0;
          li = li < 0 ? 0 : li >= n ? n - 1 : li;
          const sB = SDB[li], sA = SDA[li];
          let cB = 0, cA = 0, kb = -1, ka = -1;
          if (sB > -1e8) { kb = BIB[li]; const lim = tail * RGB_[li] + aaMax; cB = sB <= -lim ? 0 : sB >= lim && ND[kb] === 0 ? 1 : -1; }
          if (sA > -1e8) { ka = BIA[li]; const lim = tail * RGA[li] + aaMax; cA = sA <= -lim ? 0 : sA >= lim && ND[ka] === 0 ? 1 : -1; }
          if (cB < 0 || cA < 0) { // near an edge: where it lies round the band, and how fast r changes here
            const ax = u < 0 ? -u : u, ay = v < 0 ? -v : v, mn = ax < ay ? ax : ay, mxx = ax < ay ? ay : ax, aa = mn / (mxx + 1e-30), ss = aa * aa;
            let at = ((-0.0464964749 * ss + 0.15931422) * ss - 0.327622764) * ss * aa + aa;
            if (ay > ax) at = 1.57079637 - at;
            if (u < 0) at = 3.14159274 - at;
            const th = (v < 0 ? -at : at) * (1 / TAU) + 0.5, aq = th * NARC, ai = aq < NARC ? aq | 0 : NARC - 1, arc = ARC[ai] + (ARC[ai + 1] - ARC[ai]) * (aq - ai);
            const igr = rho / (Math.sqrt(u * u + v * v * iq2) + 1e-9), rpi = rp * itex;
            if (cB < 0) { const ob = kb * BP; cB = detail(PB, kb, PB[ob + 7] - Math.abs(rp - PB[ob + 11]), RGB_[li], rpi, arc, igr, w0, w1, ims); }
            if (cA < 0) { const oa = ka * BP; cA = detail(PB, ka, PB[oa + 7] - Math.abs(rp - PB[oa + 11]), RGA[li], rpi, arc, igr, w0, w1, ims); }
          }
          if (cB > 0) { r += (BR[kb] - r) * cB; g += (BG[kb] - g) * cB; bl += (BB[kb] - bl) * cB; al += (1 - al) * cB; }
          if (cA > 0) { r += (BR[ka] - r) * cA; g += (BG[ka] - g) * cA; bl += (BB[ka] - bl) * cA; al += (1 - al) * cA; }
        }
        // the paper's tooth
        if (pk > 0) { const q = 1 + pk * PAP[o]; r *= q; g *= q; bl *= q; }
        const R8 = r <= 0 ? 0 : r >= 255 ? 255 : (r + 0.5) | 0, G8 = g <= 0 ? 0 : g >= 255 ? 255 : (g + 0.5) | 0, B8 = bl <= 0 ? 0 : bl >= 255 ? 255 : (bl + 0.5) | 0;
        const A8 = transparent ? ((al * 255 + 0.5) | 0) : 255;
        D32[o] = (A8 << 24) | (B8 << 16) | (G8 << 8) | R8;
      }
    }
  }

  // The paper's tooth over a canvas (fixed to the frame, in 1080ths of its long side): -1..1 a pixel, from two
  // readings of the paper tile at different scales (so it never shows a repeat), smoothly between its texels.
  // Kept for the last size or two.
  const papers = [];
  function paperFor(cw, ch) {
    for (const q of papers) if (q.cw === cw && q.ch === ch) return q.a;
    const TM = K.tile - 1, TS = K.tile, pu = 1 / Math.max(0.35, Math.max(cw, ch) / 1080), a = new Float32Array(cw * ch);
    // per column and row: the two texels each reading falls between, and how far between
    const axis = (n, sc, off) => {
      const I0 = new Int32Array(n), I1 = new Int32Array(n), FR = new Float32Array(n);
      for (let i = 0; i < n; i++) { const t = i * sc + off, f = Math.floor(t); I0[i] = f & TM; I1[i] = (f + 1) & TM; FR[i] = t - f; }
      return [I0, I1, FR];
    };
    const [X0, X1, FX] = axis(cw, pu, 0), [Y0, Y1, FY] = axis(ch, pu, 0), [U0, U1, FU] = axis(cw, pu * 0.71, 97), [V0, V1, FV] = axis(ch, pu * 0.71, 31);
    const P_ = PAPER;
    for (let y = 0, o = 0; y < ch; y++) {
      const ra = Y0[y] * TS, rb = Y1[y] * TS, fy = FY[y], rc = V0[y] * TS, rd = V1[y] * TS, fv = FV[y];
      for (let x = 0; x < cw; x++, o++) {
        const x0 = X0[x], x1 = X1[x], fx = FX[x], u0 = U0[x], u1 = U1[x], fu = FU[x];
        const t1 = P_[ra + x0] + (P_[ra + x1] - P_[ra + x0]) * fx, b1 = P_[rb + x0] + (P_[rb + x1] - P_[rb + x0]) * fx;
        const t2 = P_[rc + u0] + (P_[rc + u1] - P_[rc + u0]) * fu, b2 = P_[rd + u0] + (P_[rd + u1] - P_[rd + u0]) * fu;
        a[o] = (t1 + (b1 - t1) * fy) * 0.75 + (t2 + (b2 - t2) * fv) * 0.45;
      }
    }
    if (cw * ch <= 4.5e6) { papers.unshift({ cw, ch, a }); if (papers.length > 2) papers.pop(); }
    return a;
  }

  let pvImg = null;
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, preview = false, map, transparent = false }) {
    textures();
    const amount = anim ? Math.max(0, anim.amount) : 0;
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const ncol = colors.length, step = 0.25 * ms;
    const { L, T } = prepare(seed | 0, p, W, H, ncol, step);
    const { SD, RG, BI, MT, OA, OB, R0, MD, HW, ND, DD, DL, DT, SW, SK, itex, nb } = T, n = T.n;
    const Sh = L.Sh, tt = ((t % 1) + 1) % 1, live = amount > 0 && tt > 0;
    // the flex: the squash swings and comes back (frame 1: the still)
    const q = Math.min(1, L.q * Math.exp(live ? K.flex * clamp01(num(p, 'flex') / 100) * Math.sin(TAU * tt) : 0));
    const cf = Math.cos(L.angle), sf = Math.sin(L.angle), iq = 1 / q;
    // the ripples: each point of the bands is moved out and in by a wave that runs across them (frame 1: none)
    const RIP = new Float32Array(n);
    const amp = live ? clamp01(num(p, 'ripple') / 100) * K.ripple * Sh : 0;
    if (amp > 0) {
      const kw = TAU / (K.rippleL * Sh), w = TAU * Math.max(1, Math.round(num(p, 'waves'))) * tt, cw_ = Math.cos(w) - 1, sw = Math.sin(w);
      for (let i = 0; i < n; i++) { const a = kw * i * step; RIP[i] = -amp * (Math.sin(a) * cw_ - Math.cos(a) * sw); }
    }
    arcTable(Math.round(q * 1e4) / 1e4);
    // the flow: how far round each band has come this frame and where it was a loop further back (shares of the
    // way round; Left anticlockwise on the screen at any corner), and how much the two readings of the texture
    // blend, scaled so the blend scatters as much as one reading
    const dir = (p.flow === 'right' ? -1 : 1) * (L.flipX !== L.flipY ? -1 : 1), LOOP = flows(L, T, amount);
    const w0 = live ? 1 - tt : 1, w1 = live ? tt : 0, TL = K.tile, HT = TL / 2;
    const blend = (texels) => { // (two readings this many texels apart along the texture: how alike they are)
      const d0 = texels % TL, d = Math.min(d0, TL - d0), di = Math.min(HT - 1, d | 0), rc = ACF[di] + (ACF[di + 1] - ACF[di]) * (d - di);
      return 1 / Math.sqrt(Math.max(1e-6, w0 * w0 + w1 * w1 + 2 * w0 * w1 * rc));
    };
    const PB = new Float64Array(nb * BP);
    for (let k = 0; k < nb; k++) {
      const o = k * BP, lp = Math.abs(LOOP[k]);
      PB[o] = MT[k]; PB[o + 1] = OA[k]; PB[o + 2] = R0[k] * itex; PB[o + 3] = OB[k]; PB[o + 4] = dir * LOOP[k] * tt; PB[o + 5] = dir * LOOP[k] * (tt - 1);
      PB[o + 6] = ND[k]; PB[o + 7] = HW[k]; PB[o + 8] = DD[k]; PB[o + 9] = DL[k];
      PB[o + 10] = blend(lp * MT[k]); PB[o + 11] = MD[k]; PB[o + 12] = DT[k]; PB[o + 13] = ND[k] > 0 ? blend(lp * DT[k]) : 1;
      PB[o + 14] = SW[k]; PB[o + 15] = SK[k];
    }
    // the inks
    const rgb = colors.map((c) => PL.color.hexToRgb(c));
    const ICOL = [null, rgb[1], rgb[2], rgb[ncol >= 4 ? 3 : 1], rgb[ncol >= 5 ? 4 : 2]];
    const BR = new Float32Array(nb), BG = new Float32Array(nb), BB = new Float32Array(nb);
    L.bands.forEach((b, k) => { const c = ICOL[b.ink] || ICOL[b.plate ? 2 : 1]; BR[k] = c[0]; BG[k] = c[1]; BB[k] = c[2]; });
    const pk = K.paper * clamp01(num(p, 'paper') / 100), PAP = pk > 0 ? paperFor(cw, ch) : null;
    if (preview) { if (!pvImg || pvImg.width !== cw || pvImg.height !== ch) pvImg = ctx.createImageData(cw, ch); }
    const img = preview ? pvImg : ctx.createImageData(cw, ch);
    const F = {
      cw, ch, mx, my, ms, cf, sf, iq, n, istep: 1 / step, RIP, SDA: SD[0], SDB: SD[1], RGA: RG[0], RGB_: RG[1], BIA: BI[0], BIB: BI[1],
      ND, PB, itex, w0, w1, ims: 1 / ms, aaMax: (0.5 * iq + 0.15) * ms + 1e-3, BR, BG, BB, GR: rgb[0], pk, PAP,
      transparent, lcx: L.cx, lcy: L.cy, flipX: L.flipX, flipY: L.flipY, W, H,
    };
    rows(F, new Int32Array(img.data.buffer, img.data.byteOffset, cw * ch));
    ctx.putImageData(img, 0, 0);
    const nr = L.bands.filter((b) => !b.rim).length;
    return { status: `${nr} bands` };
  }

  PL.tools.register({
    id: 'saturn',
    name: 'Saturn',
    kind: 'Pop art',
    tagline: 'Printed band sweep',
    about: 'Nested bands that wrap round a corner of the frame and sweep across it, screen-printed in two inks on paper: crisp bands of one ink over rough bands of the other that break up into holes and loose specks, with thin outlines and broken lines, crowded at the outside and far apart toward the inside. In the animation the bands flow along their curves, each at its own pace, while ripples run across them and the curve flexes, in a seamless loop.',
    raster: true,
    inks: {
      min: 3, max: 5, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the Ground and the Bands' ink
      rotateFrom: 1, // Rotate turns the inks round (the Ground stays)
      hint: 'The Ground, the Bands\' ink (crisp, on top) and the Rough ink (under it: the rough bands and the outlines), then a second ink of each that some bands take.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How fast the bands flow along their curves (the inner ones faster), with the ripples and the flex (0: still)',
    defaults: {
      palette: 'Sunset', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      fx: {},
    },
    paint,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _layout: layout,
    _tables: tables,
    _flows: (seed, p, W, H, ncol, amount) => {
      const L = layout(seed, p, W, H, ncol), T = tables(L, 1);
      return { bands: L.bands.map((b) => [b.r0, b.r1, b.plate, !!b.rim, b.gap]), loop: Array.from(flows(L, T, amount)), round: Array.from(T.RM), R: L.R, rIn: L.rIn };
    },
  });
})();
