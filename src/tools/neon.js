/* ==========================================================================
   tools/neon.js — Neon: glowing islands of color on black, banded like a
   heat map, ringed by a dark halo, with data labels and grain (pixel
   texture: PNG, video).

   1. The islands: blobs of heat (Islands: how many; Lobes: how many blobs
      the biggest island is made of; Size: how big a blob is, x the frame's
      size; Spread: how far apart an island's blobs sit). Their heat adds
      up, so blobs that come near melt into one shape.
   2. The bands: the heat is printed in bands of color from each island's
      edge in (Bands: how many; Width: how wide the outer one is; Taper:
      how much wider each one inside it; Softness: how gently one gives
      way to the next). Each island takes its bands from the palette's
      colors in turn, starting a few colors on from the island before it
      (Shift; 0: all alike), and where islands meet, their colors blend.
      A light line glows where two bands meet (Rim: how bright; the
      lighter of the two colors lit up, or where the bands darken inward,
      the inner one), each blob's own rims glow on as seams through the
      shapes it melts into (Seams), each island's middle goes on the way
      its bands go, darker or lighter (Depth), and a dark halo rings every
      island (Glow: how wide).
   3. Labels: four-figure readouts in small cascades over the heat, some
      under a data point (Labels: how many; Dots: how many carry a point;
      Text: how big), brighter where the heat is, fading over the dark.
   4. Grain: a fine grain over the color (Grain: how strong), never on the
      black; it holds still while the heat moves, like print.
   5. Colors: Ground, Glow, Labels, then the bands' colors (2 to 12).
   6. Animation (Drift): the islands drift and their blobs sway and swell,
      melting together and parting, and the readouts count with the heat
      under them. Seamless; frame 1 is the same at any Drift; Drift 0
      holds still.
   ========================================================================== */
(() => {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;
  const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d); // a setting, or its default
  const { hash } = PL.rng;

  // Ground, Glow, Labels, then the bands' colors. The default look uses Neon (defaults.palette).
  const PALETTES = [
    { name: 'Neon', colors: ['#000000', '#0D3328', '#FFFFFF', '#4B22E5', '#2BA92E', '#037F9D', '#F2668F', '#FF7A21', '#F8EF36', '#F2A04A', '#E83C30', '#F4B8DE', '#C3EC46', '#2F63E8', '#123A8C'] },
    { name: 'Heat', colors: ['#000000', '#0A2B1D', '#FFFFFF', '#E6B65C', '#E8772C', '#EA3D33', '#EF96C8', '#1E72C3'] },
    { name: 'Acid', colors: ['#000000', '#1C1240', '#FFFFFF', '#FF2E93', '#C6FF3D', '#00E5FF', '#7A2CFF', '#FFE14D', '#FF6A00'] },
    { name: 'Ice', colors: ['#03070F', '#0B2236', '#E8F6FF', '#1B4FD8', '#2EC5FF', '#B8F3FF', '#5B3BE0', '#7FFFD4', '#FFFFFF'] },
    { name: 'Sunset', colors: ['#0B0410', '#2A0C26', '#FFF4E6', '#7A1FD1', '#F23C78', '#FF8A3D', '#FFD45C', '#FF5A36', '#FFB3C7'] },
    { name: 'Toxic', colors: ['#020A04', '#0E2A14', '#EFFFE8', '#1F8F3A', '#9BFF2E', '#F4FF7A', '#00C2A8', '#2E5BFF', '#B6FF00'] },
    { name: 'Vapor', colors: ['#07050F', '#1E1438', '#FFFFFF', '#FF71CE', '#01CDFE', '#B967FF', '#05FFA1', '#FFFB96', '#7A5CFF'] },
    { name: 'Ember', colors: ['#050302', '#2A1206', '#FFF1DC', '#B3200E', '#FF5A1F', '#FFB238', '#FFF0A8', '#7E1B6B', '#FF8F6B'] },
    { name: 'Paper', colors: ['#F3EFE6', '#D9D2C2', '#141414', '#3F2BD9', '#E8452C', '#F6C33B', '#1E9E6A', '#F08CC0', '#1D63C8'] },
    { name: 'Mono', colors: ['#000000', '#262626', '#FFFFFF', '#5C5C5C', '#9A9A9A', '#D4D4D4', '#FFFFFF', '#3A3A3A'] },
  ];

  /* ---- color roles ---------------------------------------------------------------- */
  const roles = (n) => ['Ground', 'Glow', 'Labels', ...Array.from({ length: Math.max(0, n - 3) }, (_, i) => 'Band ' + (i + 1))];
  const spec = (n) => ({ ramp: 2, accents: Math.max(2, n - 3) });
  const isLight = (hex) => PL.color.luminance(hex) > 0.35;

  // "New colors": a near-black ground, a dark glow, white labels and bright neon bands, hues spread round
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), out = [];
    out.push(C.lch(rng.float(0, 0.05), rng.float(0, 0.02), h));
    out.push(C.lch(rng.float(0.14, 0.24), rng.float(0.04, 0.09), h + rng.float(100, 180)));
    out.push(C.lch(rng.float(0.96, 1), 0, h));
    const step = rng.float(55, 95);
    for (let i = 3; i < n; i++) {
      const k = i - 3, L = [0.42, 0.66, 0.86][k % 3] + rng.float(-0.06, 0.06);
      out.push(C.lch(L, rng.float(0.16, 0.26), h + k * step + rng.float(-12, 12)));
    }
    return out;
  }

  // "+": a band in the hue furthest from the others
  function add(colors) {
    const C = PL.color;
    const c = colors.slice();
    const hues = c.slice(3).map((x) => C.hexToLch(x)[2]);
    let best = 0, bd = -1;
    for (let h = 0; h < 360; h += 10) {
      const d = hues.length ? Math.min(...hues.map((x) => Math.abs((((h - x) % 360) + 540) % 360 - 180))) : 180;
      if (d > bd) { bd = d; best = h; }
    }
    c.push(C.lch(isLight(c[0]) ? 0.45 : 0.7, 0.2, best));
    return c;
  }

  function fit(colors, n) {
    let c = (colors || []).map(PL.color.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(PL.color.mix(c[0], isLight(c[0]) ? '#000000' : '#FFFFFF', 0.2));
    if (c.length === 2) c.push(isLight(c[0]) ? '#141414' : '#FFFFFF');
    if (c.length >= n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    S('Islands', 'islands', 'Islands', 1, 8, 5, { rand: [2, 6], hint: 'How many islands of heat there are' }),
    S('Islands', 'lobes', 'Lobes', 1, 6, 5, { rand: [2, 5], hint: 'How many blobs the biggest island is made of (the others, up to as many)' }),
    S('Islands', 'size', 'Size', 4, 40, 19, { unit: '%', rand: [11, 24], hint: 'How big a blob is (its edge\'s radius, x the frame\'s size)' }),
    S('Islands', 'spread', 'Spread', 0, 200, 67, { unit: '%', rand: [55, 140], hint: 'How far apart an island\'s blobs sit: near, and they melt into one; far, and they part' }),
    S('Bands', 'bands', 'Bands', 1, 8, 3, { rand: [2, 5], hint: 'How many bands of color each island shows, from its edge in' }),
    S('Bands', 'width', 'Width', 5, 100, 17, { unit: '%', rand: [16, 42], hint: 'How wide the outer band is (x a blob\'s radius): narrow, and the islands show their inner bands sooner' }),
    S('Bands', 'taper', 'Taper', 0, 100, 71, { unit: '%', rand: [0, 90], hint: 'How much wider each band is than the one outside it' }),
    S('Bands', 'depth', 'Depth', 0, 100, 5, { unit: '%', rand: [0, 85], hint: 'How much further each island\'s middle goes the way its bands go: darker where they darken inward, lighter where they lighten' }),
    S('Bands', 'soft', 'Softness', 0, 100, 30, { unit: '%', rand: [12, 80], hint: 'How gently one band gives way to the next' }),
    S('Bands', 'rim', 'Rim', 0, 100, 91, { unit: '%', rand: [0, 100], hint: 'How bright the line where two bands meet glows' }),
    S('Bands', 'seams', 'Seams', 0, 100, 66, { unit: '%', rand: [0, 100], hint: 'How strongly each blob\'s own rims glow on through the shapes it melts into' }),
    S('Bands', 'glow', 'Glow', 0, 100, 17, { unit: '%', rand: [15, 70], hint: 'How wide the dark halo round each island is' }),
    S('Bands', 'shift', 'Shift', 0, 12, 4, { rand: [1, 4], hint: 'How many colors on each island\'s bands start from the island before it (0: every island alike)' }),
    S('Labels', 'labels', 'Labels', 0, 40, 20, { rand: [0, 24], hint: 'How many four-figure readouts lie over the heat (0: none)' }),
    S('Labels', 'dots', 'Dots', 0, 100, 56, { unit: '%', rand: [10, 60], hint: 'How many of the readouts sit under a data point' }),
    S('Labels', 'text', 'Text', 40, 300, 76, { unit: '%', rand: [70, 150], hint: 'How big the readouts are' }),
    S('Finish', 'grain', 'Grain', 0, 100, 61, { unit: '%', rand: [20, 70], hint: 'How strong the grain over the color is (never on the black)' }),
  ];
  const DEF = Object.fromEntries(PARAMS.map((d) => [d.key, d.def]));

  const K = {
    edge: 0.2,             // a blob's heat at its edge (its heat is 1 at its middle, falling off like a bell)
    reach: 3.4,            // a blob's heat reaches this far (x its bell's width), past the halo
    lobeR: [0.62, 1.15],   // the blobs: their sizes, x Size ...
    sep: 1.65,             // ... two side by side in an island: their middles this far apart at Spread 100 % (x their radius) ...
    grow: 12,              // ... each placed as the best of this many tries
    lead: 1.1,             // the first island, the biggest: its blobs this much bigger
    margin: 0.12,          // the islands' middles: up to this far past the frame's edges (x its size), so some are cut
    near: [0.04, 0.09],    // the first island's middle: this near the frame's middle (x its size), any way
    tries: 14,             // ... the others spread out: the farthest of this many tries from the rest
    glowMax: 0.5,          // Glow 100 %: the halo this wide (x a blob's radius) ...
    softMax: 0.3,          // Softness 100 %: a change of band this wide (x a blob's radius) ...
    softIn: 0.8,           // ... each one in this much narrower than the one outside it
    rimW: 0.07,            // a rim: this wide (x a blob's radius; x 0.6 to 1.4 as the bands go from crisp to soft) ...
    rimIn: 0.64,           // ... each one in this much narrower ...
    rimMax: 1,             // ... and this strong at Rim 100 %
    core: 0.2,             // the innermost band keeps this much of a blob's radius at least, however many bands
    seamMin: 1.2,          // a seam is never thinner than this many cells of the heat grid (it would break up)
    lut: 4096,             // the bands' color tables: this many steps of heat, up to fmax (any more: the core)
    fmax: 1.1,
    grid: 3,               // the heat is worked out every this many pixels (at 1080 px; the same share at any size) ...
    pvGrid: 3,             // ... in a preview every this many at least (a small one, a Home card, would otherwise work out
                           //     the heat at every pixel; the seams there are as wide as the grid needs)
    // the labels
    font: 0.0115,          // their size at Text 100 % (x the frame's size) ...
    track: 0.34,           // ... their letters this far apart (x the size)
    dot: 0.0042,           // a data point's radius (x the frame's size), over a reading; only where the reading before
    dotGap: 2.4,           // it is this far aside at least (x the text size)
    cascade: [1, 4],       // a cascade: this many readouts ...
    stepX: [1.4, 3.6],     // ... each this far on across (x the text size, either way) ...
    stepY: [1.45, 2.1],    // ... and down
    labelIn: 0.04,         // they lie this far in over the islands' edge, at least (x a blob's radius) ...
    fadeD: [-0.15, 0.1],   // ... their brightness: none this far outside the islands' edge, full this far in
    floorA: 0.35,          // ... though never dimmer than this
    count: 1000,           // the readouts count this much per unit of heat that comes and goes under them
    // the grain
    grainAmp: 22,          // Grain 100 %: the grain's spread (levels, either way)
    grainLum: 36,          // ... full over colors at least this bright, fading out to none on the black
    // the animation
    drift: 0.06,           // the islands drift on circles this big (x the frame's size) at Drift 1 ...
    sway: 0.55,            // ... their blobs swing round their middles up to this much (radians) ...
    swell: 0.22,           // ... reach out and back this much (x their distance) ...
    pulse: 0.12,           // ... and swell this much (x their size)
  };

  /* ---- the layout ---------------------------------------------------------------- */
  // the islands' middles and their blobs (in the frame's pixels), as they are at frame 1, with each one's motion
  function layoutOf(W, H, p, seed) {
    const U = Math.sqrt(W * H), size = (clamp(num(p.size, DEF.size), 4, 40) / 100) * U;
    const nI = clamp(Math.round(num(p.islands, DEF.islands)), 1, 8), nL = clamp(Math.round(num(p.lobes, DEF.lobes)), 1, 6);
    const spread = clamp(num(p.spread, DEF.spread), 0, 200) / 100;
    const h = (a, b, c) => hash(seed, a, b, c);
    const isl = [];
    // the first island near the middle; the others as far from the rest as a few tries find
    const a0 = TAU * h(1, 0, 1), r0 = lerp(K.near[0], K.near[1], h(1, 0, 2)) * U;
    isl.push({ x: W / 2 + Math.cos(a0) * r0, y: H / 2 + Math.sin(a0) * r0 });
    const mx = K.margin * U;
    for (let j = 1; j < nI; j++) {
      let best = null, bd = -1;
      for (let k = 0; k < K.tries; k++) {
        const x = -mx + (W + 2 * mx) * h(2, j, k * 2 + 1), y = -mx + (H + 2 * mx) * h(2, j, k * 2 + 2);
        let d = Infinity;
        for (const q of isl) d = Math.min(d, Math.hypot(x - q.x, y - q.y) / U);
        if (d > bd + 1e-9) { bd = d; best = { x, y }; } // (in shares of the frame, ties to the first: the same at any size)
      }
      isl.push(best);
    }
    const lobes = [];
    isl.forEach((c, j) => {
      const n = j === 0 ? nL : 1 + Math.floor(h(3, j, 1) * nL);
      const big = j === 0 ? K.lead : 1;
      c.n = n;
      c.drift = { ph: TAU * h(4, j, 1), dir: h(4, j, 2) < 0.5 ? -1 : 1 };
      // the island grows blob by blob: each one beside one of those before it, as far from it as Spread says (x their
      // radii), and no nearer to the rest; of a few tries, the one that keeps the island most compact
      const mine = [], apart = (a, b) => (K.sep * spread * (a.r + b.r)) / 2;
      for (let k = 0; k < n; k++) {
        const me = { x: 0, y: 0, r: size * big * lerp(K.lobeR[0], K.lobeR[1], h(5, j, k * 4 + 3)) };
        if (k > 0) {
          const ox = mine.reduce((t, q) => t + q.x, 0) / k, oy = mine.reduce((t, q) => t + q.y, 0) / k;
          let best = -Infinity;
          for (let t = 0; t < K.grow; t++) {
            const q = mine[Math.floor(h(7, j, k * 97 + t * 2 + 1) * k)], a = TAU * h(7, j, k * 97 + t * 2 + 2), dd = apart(me, q);
            const x = q.x + Math.cos(a) * dd, y = q.y + Math.sin(a) * dd;
            let slack = Infinity;
            for (const o of mine) slack = Math.min(slack, Math.hypot(x - o.x, y - o.y) - apart(me, o));
            const sc = Math.min(0, slack / size) * 1e3 - Math.hypot(x - ox, y - oy) / size;
            if (sc > best + 1e-9) { best = sc; me.x = x; me.y = y; } // (ties to the first try: the same at any size)
          }
        }
        mine.push(me);
      }
      const ox = mine.reduce((t, q) => t + q.x, 0) / n, oy = mine.reduce((t, q) => t + q.y, 0) / n;
      mine.forEach((q, k) => lobes.push({ j, ang: Math.atan2(q.y - oy, q.x - ox), dist: Math.hypot(q.x - ox, q.y - oy), r: q.r, ps: TAU * h(6, j, k * 3 + 1), pw: TAU * h(6, j, k * 3 + 2), pp: TAU * h(6, j, k * 3 + 3) }));
    });
    return { U, size, isl, lobes };
  }

  // the blobs at a moment of the loop (tt), Drift am: each one's middle and bell width
  function blobsAt(L, tt, am) {
    const sw = (ph, k) => Math.sin(TAU * k * tt + ph) - Math.sin(ph); // (0 at frame 1)
    const sig = 1 / Math.sqrt(2 * Math.log(1 / K.edge)); // a bell's width, x its edge's radius
    return L.lobes.map((b) => {
      const c = L.isl[b.j], dr = c.drift;
      const cx = c.x + am * K.drift * L.U * (Math.cos(dr.ph + dr.dir * TAU * tt) - Math.cos(dr.ph));
      const cy = c.y + am * K.drift * L.U * (Math.sin(dr.ph + dr.dir * TAU * tt) - Math.sin(dr.ph));
      const ang = b.ang + am * K.sway * sw(b.ps, 1), dist = b.dist * (1 + am * K.swell * sw(b.pw, 2) / 2);
      const r = b.r * (1 + am * K.pulse * sw(b.pp, 1) / 2);
      return { j: b.j, x: cx + Math.cos(ang) * dist, y: cy + Math.sin(ang) * dist, s: r * sig };
    });
  }

  /* ---- the bands' colors --------------------------------------------------------------- */
  const rgbOf = (hex) => PL.color.hexToRgb(hex);
  const lit = (c) => c.map((v) => 255 - ((255 - v) * (255 - v)) / 255); // a color lit up (screened over itself)
  const lumOf = (c) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114;
  // a rim's color, between an outer band a and the inner b: where the bands lighten inward, the lighter of the two lit
  // up; where they darken, the inner one lit up, like the lit edge of a hollow
  const light = (a, b) => (lumOf(b) < lumOf(a) ? lit(b) : lit(a.map((v, i) => Math.max(v, b[i]))));
  const smooth = (e0, e1, x) => { if (e1 <= e0) return x < e0 ? 0 : 1; const u = clamp01((x - e0) / (e1 - e0)); return u * u * (3 - 2 * u); };

  // where a heat lies: as a depth in from the islands' edge, a share of a blob's radius: 0 at the edge, 1 at the middle,
  // below 0 outside (a lone blob's heat f at a distance d from its middle is e^(-d^2 / 2 s^2), so d / s = sqrt(2 ln 1/f)).
  // The bands meet at depths D[1], D[2]...: the outer band wr deep, each one inside it g times as deep as the one before.
  const RHO_E = Math.sqrt(2 * Math.log(1 / K.edge));
  const depthOf = (f) => 1 - Math.sqrt(2 * Math.log(1 / Math.min(1, Math.max(1e-9, f)))) / RHO_E;
  const edgesOf = (B, wr, g) => {
    const D = [0];
    for (let b = 1; b < B; b++) D.push(D[b - 1] + wr * Math.pow(g, b - 1));
    const last = D[B - 1], room = 1 - K.core; // (every band shows: if they would run past the middle, all are narrowed to fit)
    return last > room ? D.map((d) => (d * room) / last) : D;
  };

  // an island's color table over the heat (NL steps from 0 to K.fmax): r, g, b, how much of the ground shows (for
  // Transparent) and how much rim is laid on. G, soft, rimW: the halo's width, a change of band's, a rim's (x a radius)
  function rampOf(cols, G, soft, rimA, rimW, D, dep, NL) {
    const out = new Float32Array(NL * 5), B = cols.length, g0 = cols.ground, gl = cols.glow;
    // the middle goes on the way the bands go: darker where they darken inward, lighter where they lighten
    const last = cols[B - 1], prev = B > 1 ? cols[B - 2] : gl;
    const deepC = lumOf(last) < lumOf(prev) ? last.map((x) => x * (1 - dep)) : last.map((x, i) => lerp(x, lit(last)[i], dep));
    const rimC = cols.map((c, b) => (b ? light(cols[b - 1], c) : c));
    for (let k = 0; k < NL; k++) {
      const dl = depthOf((K.fmax * k) / (NL - 1));
      // the ground gives way to the glow over the halo, the glow to the first band at the edge, and so on in
      const sg = G > 0 ? smooth(-G, 0, dl) : dl >= 0 ? 1 : 0;
      let c = [lerp(g0[0], gl[0], sg), lerp(g0[1], gl[1], sg), lerp(g0[2], gl[2], sg)];
      for (let b = 0; b < B; b++) {
        const h = (soft * Math.pow(K.softIn, b)) / 2, s = smooth(D[b] - h, D[b] + h, dl);
        if (s > 0) c = c.map((x, i) => lerp(x, cols[b][i], s));
      }
      const dp = D[B - 1] < 1 ? smooth(D[B - 1], 1, dl) : 0;
      if (dp > 0) c = c.map((x, i) => lerp(x, deepC[i], dp));
      // the rims, where two bands meet (each one in narrower than the one outside it)
      let rw = 0;
      if (rimA > 0) for (let b = 1; b < B; b++) {
        const z = (dl - D[b]) / (rimW * Math.pow(K.rimIn, b - 1));
        if (z > -4 && z < 4) { const w = rimA * Math.exp(-0.5 * z * z); c = c.map((x, i) => lerp(x, rimC[b][i], w)); rw = Math.max(rw, w); }
      }
      out[k * 5] = c[0]; out[k * 5 + 1] = c[1]; out[k * 5 + 2] = c[2]; out[k * 5 + 3] = 1 - sg; out[k * 5 + 4] = rw;
    }
    return out;
  }

  /* ---- the grain ------------------------------------------------------------------- */
  // a fixed field of noise, TS x TS, wrapped over the canvas (each seed starts it at its own place): -1 - 1, bell-shaped
  const TS = 512, TM = TS - 1;
  let tile = null;
  function grainTile() {
    if (tile) return tile;
    tile = new Float32Array(TS * TS);
    let s = 0x51f15e3d;
    const r = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    for (let i = 0; i < TS * TS; i++) tile[i] = r() + r() - 1;
    return tile;
  }
  // ... and at full strength ga, as levels added to r, g and b at once (one 32-bit word a pixel)
  let wordTile = null, wordGa = -1;
  function grainWords(ga) {
    if (wordGa === ga) return wordTile;
    const T = grainTile();
    wordTile = wordTile || new Int32Array(TS * TS); wordGa = ga;
    for (let i = 0; i < TS * TS; i++) wordTile[i] = Math.round(T[i] * ga) * 0x010101;
    return wordTile;
  }

  /* ---- the labels -------------------------------------------------------------------- */
  // their places and readings at frame 1: cascades of readouts over the heat (where the still picture shows color)
  function labelsOf(W, H, p, seed, L, heat) {
    const n = clamp(Math.round(num(p.labels, DEF.labels)), 0, 40);
    if (!n) return [];
    const fs = K.font * L.U * (clamp(num(p.text, DEF.text), 40, 300) / 100), dotP = clamp01(num(p.dots, DEF.dots) / 100);
    const h = (a, b, c) => hash(seed, 0x1ab, a * 64 + b, c);
    const out = [];
    let g = 0;
    while (out.length < n && g < 200) {
      // a cascade: its first readout where there is color, away from the frame's edges
      let x = 0, y = 0, ok = false;
      for (let k = 0; k < 30 && !ok; k++) {
        x = lerp(0.06, 0.88, h(g, k, 1)) * W; y = lerp(0.06, 0.94, h(g, k, 2)) * H;
        ok = heat(x, y) >= K.labelIn && out.every((q) => Math.hypot(q.x - x, q.y - y) > fs * 5);
      }
      g++;
      if (!ok) continue;
      const m = Math.round(lerp(K.cascade[0], K.cascade[1] + 0.999, h(g, 0, 3)) - 0.5), side = h(g, 0, 4) < 0.7 ? 1 : -1;
      let px = -Infinity;
      for (let i = 0; i < m && out.length < n; i++) {
        // a reading: four figures, now and then a run (1234, 6789); a point over it only where the reading before it
        // leaves room
        let d;
        if (h(g, i, 5) < 0.45) { const a = Math.floor(h(g, i, 6) * 10); d = [0, 1, 2, 3].map((k) => (a + k) % 10); }
        else d = [0, 1, 2, 3].map((k) => Math.floor(h(g, i, 7 + k) * 10));
        out.push({ x, y, v: d[0] * 1000 + d[1] * 100 + d[2] * 10 + d[3], dot: h(g, i, 11) < dotP && Math.abs(x - px) >= K.dotGap * fs, fs });
        px = x;
        x += side * fs * lerp(K.stepX[0], K.stepX[1], h(g, i, 12)) * (h(g, i, 13) < 0.2 ? -1 : 1);
        y += fs * lerp(K.stepY[0], K.stepY[1], h(g, i, 14));
      }
    }
    return out;
  }

  /* ---- painting --------------------------------------------------------------------- */
  let pvImg = null;
  const lutCache = new Map();
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, map, preview = false, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const am = anim ? Math.max(0, anim.amount) : 0, tt = ((t % 1) + 1) % 1;
    const L = layoutOf(W, H, p, seed | 0), nI = L.isl.length;
    const still = blobsAt(L, 0, 0), now = am > 0 ? blobsAt(L, tt, am) : still;
    // the colors: the bands', each island's run of them
    const cols = fit(colors, Math.max(4, colors.length));
    const GR = rgbOf(cols[0]), GL = rgbOf(cols[1]), LB = rgbOf(cols[2]), BC = cols.slice(3).map(rgbOf), nb = BC.length;
    const nB = clamp(Math.round(num(p.bands, DEF.bands)), 1, 8), shift = clamp(Math.round(num(p.shift, DEF.shift)), 0, 12);
    // (depths and widths as shares of a blob's radius)
    const wr = clamp(num(p.width, DEF.width), 5, 100) / 100, g = 1 + clamp(num(p.taper, DEF.taper), 0, 100) / 100, D = edgesOf(nB, wr, g);
    const G = (clamp(num(p.glow, DEF.glow), 0, 100) / 100) * K.glowMax;
    const s01 = clamp(num(p.soft, DEF.soft), 0, 100) / 100, soft = Math.max(0.004, s01 * K.softMax);
    const rimA = (clamp(num(p.rim, DEF.rim), 0, 100) / 100) * K.rimMax, rimW = K.rimW * (0.6 + 0.8 * s01);
    const dep = clamp(num(p.depth, DEF.depth), 0, 100) / 100, NL = K.lut;
    const ramps = [], seamCol = [];
    for (let j = 0; j < nI; j++) {
      const run = Array.from({ length: nB }, (_, b) => BC[(j * shift + b) % nb]);
      run.ground = GR; run.glow = GL;
      seamCol.push(run.map((c, b) => (b ? light(run[b - 1], c) : c)));
      const key = [run.map((c) => c.join(',')).join(';'), G, soft, rimA, rimW, D.join(','), dep, NL, K.edge, K.fmax, K.softIn, K.rimIn].join('|');
      let R = lutCache.get(key);
      if (!R) { R = rampOf(run, G, soft, rimA, rimW, D, dep, NL); if (lutCache.size > 64) lutCache.clear(); lutCache.set(key, R); }
      ramps.push(R);
    }
    // the heat, worked out on a grid (every gs pixels) and read between its points; and the seams: where a blob's own
    // rims run inside the merged shapes (how strong; a seam takes the colors of the shape's own rims at the depth where it
    // runs, in the islands' colors there, so it never brings in a color that is not there already)
    const gs = Math.max(preview ? K.pvGrid : 1, Math.round((K.grid * Math.max(W, H)) / 1080 / ms)) | 0;
    const gw = Math.ceil(cw / gs) + 2, gh = Math.ceil(ch / gs) + 2, NG = gw * gh;
    const F = new Float32Array(NG), Fi = new Float32Array(NG * nI);
    const seamA = (clamp(num(p.seams, DEF.seams), 0, 100) / 100) * rimA, doSeam = seamA > 0 && nB > 1;
    const Sx = doSeam ? new Float32Array(NG) : null, SC = doSeam ? new Float32Array(NG * 3) : null;
    const iRw = D.map((_, b) => 1 / (rimW * Math.pow(K.rimIn, Math.max(0, b - 1))));
    const ex = new Float32Array(gw); // (a bell is the product of one across and one down: worked out once a row, once a column)
    for (const b of now) {
      const R = K.reach * b.s, i2s = 1 / (2 * b.s * b.s), is = 1 / (b.s * RHO_E);
      // (its seams no thinner than the grid can carry: K.seamMin cells of it, as wide a share of the frame at any size)
      const wMin = K.seamMin * Math.max((K.grid * Math.max(W, H)) / 1080, preview ? gs * ms : 0) * is, iRb = iRw.map((v) => Math.min(v, 1 / wMin));
      const dIn = Math.max(0, 1 - (nB > 1 ? D[1] - 3 / iRb[1] : 1)) * RHO_E * b.s, d2In = dIn * dIn;
      const a0 = Math.max(0, Math.floor(((b.x - R - mx) / ms - 0.5) / gs)), a1 = Math.min(gw - 1, Math.ceil(((b.x + R - mx) / ms - 0.5) / gs));
      const c0 = Math.max(0, Math.floor(((b.y - R - my) / ms - 0.5) / gs)), c1 = Math.min(gh - 1, Math.ceil(((b.y + R - my) / ms - 0.5) / gs));
      for (let a = a0; a <= a1; a++) { const dx = mx + (a * gs + 0.5) * ms - b.x; ex[a] = Math.exp(-dx * dx * i2s); }
      for (let c = c0; c <= c1; c++) {
        const dy = my + (c * gs + 0.5) * ms - b.y, dy2 = dy * dy, ey = Math.exp(-dy2 * i2s), row = c * gw;
        for (let a = a0, u = (row + a0) * nI + b.j; a <= a1; a++, u += nI) Fi[u] += ey * ex[a]; // (the islands' heat; the sum after)
        if (doSeam && dy2 < d2In) { // inside its edge: this blob's own depth here, and how near it is to one of its rims
          const hw = Math.sqrt(d2In - dy2);
          const s0 = Math.max(a0, Math.ceil(((b.x - hw - mx) / ms - 0.5) / gs)), s1 = Math.min(a1, Math.floor(((b.x + hw - mx) / ms - 0.5) / gs));
          for (let a = s0; a <= s1; a++) {
            const dx = mx + (a * gs + 0.5) * ms - b.x, dl = 1 - Math.sqrt(dx * dx + dy2) * is, q = row + a;
            for (let kk = 1; kk < nB; kk++) {
              const z = (dl - D[kk]) * iRb[kk];
              if (z > -3 && z < 3) { const w = Math.exp(-0.5 * z * z); if (w > Sx[q]) Sx[q] = w; }
            }
          }
        }
      }
    }
    // each island's table as bytes, ready to print: r, g, b, a (opaque, or with the ground left out), how much grain it
    // takes (none on the black) and how much rim it already has (x 255)
    const tabs = ramps.map((R) => {
      const T = new Uint8ClampedArray(NL * 6);
      for (let k = 0; k < NL; k++) {
        let r = R[k * 5], g = R[k * 5 + 1], b = R[k * 5 + 2], A = 255;
        const lum = r * 0.299 + g * 0.587 + b * 0.114, m = lum >= K.grainLum ? 1 : lum / K.grainLum;
        if (transparent) {
          const al = R[k * 5 + 3], op = 1 - al;
          A = op * 255;
          if (op > 1e-4) { r = (r - al * GR[0]) / op; g = (g - al * GR[1]) / op; b = (b - al * GR[2]) / op; } else { r = GR[0]; g = GR[1]; b = GR[2]; }
        }
        T[k * 6] = r; T[k * 6 + 1] = g; T[k * 6 + 2] = b; T[k * 6 + 3] = A; T[k * 6 + 4] = m * 255; T[k * 6 + 5] = R[k * 5 + 4] * 255;
      }
      return T;
    });
    // below this heat every island's table still prints the bare ground, so it does not matter whose heat it is
    const kLow = tabs.reduce((lo, T) => { let k = 1; while (k < NL && T[k * 6] === T[0] && T[k * 6 + 1] === T[1] && T[k * 6 + 2] === T[2] && T[k * 6 + 3] === T[3]) k++; return Math.min(lo, k); }, NL);
    const fLow = (kLow - 0.5) / ((NL - 1) / K.fmax);
    // each grid point: the island that has (all but a trace of) its heat (-1: islands share it; -2: too little to show)
    // and which islands have any of it (a bit each); then each cell: the one island its four corners belong to (-1:
    // islands meet there, and which), and whether a seam shows in it over the rims the bands have anyway
    const own = new Int8Array(NG), bits = new Uint8Array(NG), pure = new Int8Array(NG), mask = new Uint8Array(NG), kA0 = (NL - 1) / K.fmax, R0 = ramps[0];
    for (let q = 0; q < NG; q++) {
      const q0 = q * nI;
      let f = 0;
      for (let j = 0; j < nI; j++) f += Fi[q0 + j];
      F[q] = f;
      let best = 0, bv = Fi[q0], bt = 0;
      for (let j = 0; j < nI; j++) { const v = Fi[q0 + j]; if (v > 1e-4 * f) bt |= 1 << j; if (v > bv) { bv = v; best = j; } }
      bits[q] = bt;
      own[q] = f < fLow ? -2 : bv >= 0.995 * f ? best : -1;
    }
    const meet = (w, o) => (o === -2 ? w : w === -2 ? o : w === o ? w : -1);
    const seamy = doSeam ? new Uint8Array(NG) : null, need = doSeam ? new Uint8Array(NG) : null;
    const exN = doSeam ? new Float32Array(NG) : null, twN = doSeam ? new Float32Array(NG) : null;
    if (doSeam) for (let q = 0; q < NG; q++) { exN[q] = seamA * Sx[q]; twN[q] = R0[Math.min(NL - 1, Math.max(0, (F[q] * kA0 + 0.5) | 0)) * 5 + 4]; }
    for (let c = 0; c < gh - 1; c++) for (let a = 0; a < gw - 1; a++) {
      const q = c * gw + a, who = meet(meet(meet(own[q], own[q + 1]), own[q + gw]), own[q + gw + 1]);
      pure[q] = who === -2 ? 0 : who;
      if (who === -1) mask[q] = bits[q] | bits[q + 1] | bits[q + gw] | bits[q + gw + 1];
      if (doSeam) { // (a seam shows in a cell unless it is too faint everywhere in it, or the bands' own rims are brighter)
        const ex = Math.max(exN[q], exN[q + 1], exN[q + gw], exN[q + gw + 1]), tw = Math.min(twN[q], twN[q + 1], twN[q + gw], twN[q + gw + 1]);
        if (ex > 0.003 && ex > tw + 0.002) { seamy[q] = 1; need[q] = need[q + 1] = need[q + gw] = need[q + gw + 1] = 1; }
      }
    }
    if (doSeam) { // the seam's color where one shows: the rims nearest the depth there, in the islands' colors there (x its strength)
      const gk = new Float32Array(nB), hw = D.map((d, b) => (b ? 0.5 * Math.max(1e-3, d - D[b - 1]) : 1));
      for (let q = 0; q < NG; q++) {
        if (!need[q] || Sx[q] <= 0 || F[q] <= 0) continue;
        const dl = depthOf(F[q]);
        let tot = 0;
        for (let kk = 1; kk < nB; kk++) { const z = (dl - D[kk]) / hw[kk]; gk[kk] = Math.exp(-0.5 * z * z) + 1e-9; tot += gk[kk]; }
        let r = 0, g = 0, bl = 0;
        for (let j = 0; j < nI; j++) {
          const lj = Fi[q * nI + j] / F[q];
          if (lj <= 1e-4) continue;
          for (let kk = 1; kk < nB; kk++) { const w = (lj * gk[kk]) / tot, cc = seamCol[j][kk]; r += w * cc[0]; g += w * cc[1]; bl += w * cc[2]; }
        }
        const q3 = q * 3, s_ = Sx[q];
        SC[q3] = r * s_; SC[q3 + 1] = g * s_; SC[q3 + 2] = bl * s_;
      }
    }
    if (preview) { if (!pvImg || pvImg.width !== cw || pvImg.height !== ch) pvImg = ctx.createImageData(cw, ch); }
    const img = preview ? pvImg : ctx.createImageData(cw, ch);
    const d8 = img.data;
    const ga = (clamp(num(p.grain, DEF.grain), 0, 100) / 100) * K.grainAmp, T8 = ga > 0 ? grainTile() : null;
    const gox = (hash(seed, 0x6b3, 1, 1) * TS) | 0, goy = (hash(seed, 0x6b3, 2, 1) * TS) | 0;
    const Fr = new Float32Array(gw), act = new Int8Array(nI), L0 = new Float32Array(nI), L1 = new Float32Array(nI);
    const kA = (NL - 1) / K.fmax, top = NL - 1, gk = ga / 255, i255 = 1 / 255;
    const P32 = new Uint32Array(d8.buffer, d8.byteOffset, d8.length >> 2);
    const packs = tabs.map((T) => { const P = new Uint32Array(NL); for (let k = 0; k < NL; k++) P[k] = (T[k * 6 + 3] << 24 | T[k * 6 + 2] << 16 | T[k * 6 + 1] << 8 | T[k * 6]) >>> 0; return P; });
    // where a color takes the full grain and no channel can run past 0 or 255, the grain is added to the whole word
    const NW = T8 ? grainWords(ga) : null, gm = Math.ceil(ga);
    const safe = tabs.map((T) => { const Sf = new Uint8Array(NL); for (let k = 0; k < NL; k++) { const i = k * 6; Sf[k] = T[i + 4] === 255 && Math.min(T[i], T[i + 1], T[i + 2]) >= gm && Math.max(T[i], T[i + 1], T[i + 2]) <= 255 - gm ? 1 : 0; } return Sf; });
    for (let py = 0; py < ch; py++) {
      const c = (py / gs) | 0, fy = (py - c * gs) / gs, grow = T8 ? ((py + goy) & TM) * TS : 0, r0 = c * gw, r1 = r0 + gw;
      for (let a = 0; a < gw; a++) Fr[a] = F[r0 + a] + (F[r1 + a] - F[r0 + a]) * fy; // the heat down this row's grid columns
      let px = 0, o = py * cw;
      for (let a = 0; px < cw; a++) {
        const q = r0 + a, who = pure[q], fA = Fr[a], dF = (Fr[a + 1] - fA) / gs, end = Math.min(cw, px + gs), sm = doSeam && seamy[q] === 1;
        let f = fA;
        if (who >= 0 && !sm) { // one island's colors, as they are
          const T = tabs[who], P = packs[who], Sf = safe[who];
          for (; px < end; px++, o++, f += dF) {
            let k = (f * kA + 0.5) | 0; if (k > top) k = top; else if (k < 0) k = 0;
            const i = k * 6, m = T[i + 4];
            if (T8 === null || m === 0) { P32[o] = P[k]; continue; }
            if (Sf[k] === 1) { P32[o] = P[k] + NW[grow + ((px + gox) & TM)]; continue; }
            const n = T8[grow + ((px + gox) & TM)] * gk * m, o4 = o << 2; // the grain: over the color, never on the black
            d8[o4] = T[i] + n; d8[o4 + 1] = T[i + 1] + n; d8[o4 + 2] = T[i + 2] + n; d8[o4 + 3] = T[i + 3];
          }
          continue;
        }
        // islands meet here, or a seam runs through: worked out pixel by pixel. Down this row of the cell: the heat of
        // each island that has any here, at its left and right side; the seam's strength and color likewise
        let na = 0;
        if (who < 0) for (let j = 0, mm = mask[q]; mm; j++, mm >>= 1) {
          if (!(mm & 1)) continue;
          const u = q * nI + j, v = (q + gw) * nI + j;
          act[na] = j; L0[na] = Fi[u] + (Fi[v] - Fi[u]) * fy; L1[na] = Fi[u + nI] + (Fi[v + nI] - Fi[u + nI]) * fy; na++;
        }
        let sv = 0, dS = 0, pR = 0, pG = 0, pB = 0, dR = 0, dG = 0, dB = 0;
        if (sm) {
          const q3 = q * 3, w3 = q3 + gw * 3, s0 = Sx[q] + (Sx[q + gw] - Sx[q]) * fy, s1 = Sx[q + 1] + (Sx[q + gw + 1] - Sx[q + 1]) * fy;
          sv = s0; dS = (s1 - s0) / gs;
          pR = SC[q3] + (SC[w3] - SC[q3]) * fy; pG = SC[q3 + 1] + (SC[w3 + 1] - SC[q3 + 1]) * fy; pB = SC[q3 + 2] + (SC[w3 + 2] - SC[q3 + 2]) * fy;
          dR = (SC[q3 + 3] + (SC[w3 + 3] - SC[q3 + 3]) * fy - pR) / gs; dG = (SC[q3 + 4] + (SC[w3 + 4] - SC[q3 + 4]) * fy - pG) / gs; dB = (SC[q3 + 5] + (SC[w3 + 5] - SC[q3 + 5]) * fy - pB) / gs;
        }
        for (; px < end; px++, o++, f += dF, sv += dS, pR += dR, pG += dG, pB += dB) {
          let k = (f * kA + 0.5) | 0; if (k > top) k = top; else if (k < 0) k = 0;
          const i = k * 6;
          let r, g, bl, A, m, rw;
          if (who >= 0) { const T = tabs[who]; r = T[i]; g = T[i + 1]; bl = T[i + 2]; A = T[i + 3]; m = T[i + 4]; rw = T[i + 5]; }
          else { // the islands' colors blend, each by its share of the heat
            const fx = (px - a * gs) / gs;
            let tot = 0;
            for (let t = 0; t < na; t++) tot += L0[t] + (L1[t] - L0[t]) * fx;
            r = 0; g = 0; bl = 0; A = 0; m = 0; rw = 0;
            if (tot > 1e-12) {
              const it = 1 / tot;
              for (let t = 0; t < na; t++) {
                const wj = (L0[t] + (L1[t] - L0[t]) * fx) * it, T = tabs[act[t]];
                r += wj * T[i]; g += wj * T[i + 1]; bl += wj * T[i + 2]; A += wj * T[i + 3]; m += wj * T[i + 4]; rw += wj * T[i + 5];
              }
            } else { const T = tabs[0]; r = T[i]; g = T[i + 1]; bl = T[i + 2]; A = T[i + 3]; m = T[i + 4]; rw = T[i + 5]; }
          }
          if (sv > 1e-6) { // a seam: the rims of the blobs, glowing through the merged shape (what the rims lay on already, less)
            const ex = seamA * sv, w0 = rw * i255;
            if (ex > w0) {
              const tt2 = (ex - w0) / (1 - w0 + 1e-6), iv = 1 / sv;
              r += (pR * iv - r) * tt2; g += (pG * iv - g) * tt2; bl += (pB * iv - bl) * tt2;
            }
          }
          if (T8 && m > 0) { const n = T8[grow + ((px + gox) & TM)] * gk * m; r += n; g += n; bl += n; }
          r = r <= 0 ? 0 : r >= 255 ? 255 : (r + 0.5) | 0; g = g <= 0 ? 0 : g >= 255 ? 255 : (g + 0.5) | 0; bl = bl <= 0 ? 0 : bl >= 255 ? 255 : (bl + 0.5) | 0;
          P32[o] = ((((A + 0.5) | 0) << 24) | (bl << 16) | (g << 8) | r) >>> 0;
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    // the labels: readouts, brighter over the heat, counting with it as it comes and goes
    const heatAt = (bl, x, y) => { let s = 0; for (const b of bl) { const dx = x - b.x, dy = y - b.y; s += Math.exp(-(dx * dx + dy * dy) / (2 * b.s * b.s)); } return s; };
    const labs = labelsOf(W, H, p, seed | 0, L, (x, y) => depthOf(heatAt(still, x, y)));
    if (labs.length) {
      ctx.save();
      ctx.setTransform(1 / ms, 0, 0, 1 / ms, -mx / ms, -my / ms);
      ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
      for (const lb of labs) {
        const f0 = heatAt(still, lb.x, lb.y), f1 = now === still ? f0 : heatAt(now, lb.x, lb.y);
        const val = (((lb.v + Math.round(K.count * (f1 - f0))) % 10000) + 10000) % 10000;
        const a = Math.max(K.floorA, smooth(K.fadeD[0], K.fadeD[1], depthOf(f1)));
        ctx.fillStyle = `rgba(${LB[0]},${LB[1]},${LB[2]},${a.toFixed(3)})`;
        ctx.font = `400 ${lb.fs.toFixed(2)}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
        const txt = String(val).padStart(4, '0'), tr = lb.fs * K.track;
        let wsum = 0; const ws = [];
        for (const ch_ of txt) { const w = ctx.measureText(ch_).width; ws.push(w); wsum += w; }
        wsum += tr * (txt.length - 1);
        let x = lb.x - wsum / 2;
        for (let i = 0; i < txt.length; i++) { ctx.fillText(txt[i], x, lb.y); x += ws[i] + tr; }
        if (lb.dot) {
          const r = K.dot * L.U * (lb.fs / (K.font * L.U));
          ctx.beginPath(); ctx.arc(lb.x, lb.y - lb.fs * 1.55, r, 0, TAU); ctx.fill();
        }
      }
      ctx.restore();
    }
    return { status: `${nI} island${nI === 1 ? '' : 's'} · ${L.lobes.length} blobs${labs.length ? ` · ${labs.length} labels` : ''}` };
  }

  PL.tools.register({
    id: 'neon',
    name: 'Neon',
    kind: 'Gradients',
    tagline: 'Glowing heat islands',
    about: 'Islands of heat glowing on black, printed in bands of neon color from their edges in, each island in its own colors, with light lines where the bands meet, a dark halo round them, four-figure readouts over the heat and a fine grain. In the animation the islands drift and melt together and apart while the readouts count.',
    raster: true,
    inks: {
      min: 5, max: 15, roles, fit, spec, add, generate,
      span: () => 3, // Invert swaps the ground and the labels
      hint: 'The ground, the halo and the labels, then the bands\' colors: each island takes a run of them in turn, from its edge in.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Drift',
    animHint: 'How far the islands drift and their blobs sway and swell, melting together and parting (0: still)',
    defaults: {
      palette: 'Heat', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 192 }, // an 8 s loop
      fx: {},
    },
    paint,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _layout: layoutOf,
    _blobs: blobsAt,
    _labels: labelsOf,
  });
})();
