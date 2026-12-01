/* ==========================================================================
   tools/terrain.js — Terrain: a block of mountains on folded rock, cut by a
   glass section plane (pixel texture: PNG, video).

   1. The land: a mesh of facets over the block's top (Mesh: how many cells
      along the block), raised by ridged noise into mountains (Relief: how
      high, x the block's length; Scale: how big the mountains are;
      Ruggedness: how much fine detail rides on them), sinking toward the
      block's front into low, rugged land. Each facet is lit by the sun (Sun:
      where it shines from; Shade: how strongly the facets turn light and
      dark) and colored by its height: the land's color, the peaks' on its
      highest part (Snow: how much of the land) and the summit's on the very
      highest (Summit). A fine wire runs along the mesh (Wire: how strongly
      its lines show). A facet turned away from you is never seen, so it is
      left out; the rest are drawn diagonal by diagonal from the far corner,
      far to near.
   2. The rock: the block's sides show the soil under the land, then layers
      of rock down to the block's foot (Layers: how many; Depth: how deep the
      rock goes), folded together with the land on top of them (Fold), with
      seams between them and marker bands in the seams', the peaks', the
      glass's and the summit's colors.
   3. The cut: a glass plane slices across the block (Slice: where, along
      it). The block beyond the plane has slipped down along it (Throw),
      baring the cut face behind the glass (Glass: how strongly it tints what
      lies behind it).
   4. The view: from above one corner, without perspective (Turn: around the
      block; Tilt: how far down you look). The block is as long as fits the
      frame, whatever its shape (a share of its height, or of its width if
      that is less), and its picture, from the glass's top to its foot, sits
      in the middle of it.
   5. Colors: Ground, Land, Rock, Seams, Peaks, Glass, Summit.
   6. Animation (Flow): the land and its layers flow through the block, a
      block's length a loop (the mesh moves with them, so the mountains keep
      their shape as they go), while the relief swells and sinks once (Flow:
      how much). Seamless; frame 1 is the same at any Flow; Flow 0 holds
      still.
   ========================================================================== */
(() => {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const TAU = Math.PI * 2;
  const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d); // a setting, or its default
  const { hash } = PL.rng;

  // Ground, Land, Rock, Seams, Peaks, Glass, Summit. The default look uses Desert (defaults.palette).
  const PALETTES = [
    { name: 'Lime', colors: ['#CDF24C', '#1D6B3C', '#163F26', '#0DB05E', '#D3F35E', '#9DD2F2', '#EB4B2F'] },
    { name: 'Glacier', colors: ['#DCEEF6', '#2D5D78', '#163246', '#4FB0DA', '#FFFFFF', '#A9DDF7', '#FF6A3D'] },
    { name: 'Desert', colors: ['#F3D9A9', '#A8592A', '#4E2414', '#E39A45', '#FFF1D2', '#8DC3D8', '#C9302A'] },
    { name: 'Dusk', colors: ['#CDB9F4', '#3B2E6E', '#1D1739', '#8D79F2', '#F7E7A6', '#9CE5DF', '#F26A3E'] },
    { name: 'Night', colors: ['#0E1B2B', '#1F5562', '#0A2530', '#3CD2B4', '#E6F7A0', '#86B2F7', '#FF5A5F'] },
    { name: 'Paper', colors: ['#EFE9DC', '#556352', '#2A2B27', '#99A486', '#FBF8F0', '#B5C8D6', '#C8442E'] },
    { name: 'Coral', colors: ['#FFB7A6', '#2B5F5C', '#163533', '#38B3A4', '#FFE8B6', '#BEE3F0', '#E2394C'] },
    { name: 'Volcano', colors: ['#24191A', '#6B4A3B', '#1C1311', '#E2672B', '#F3C14C', '#9DB6C6', '#FF3B1F'] },
    { name: 'Moss', colors: ['#E6E2C9', '#3E5A2A', '#1F2A17', '#86A63A', '#F4F0CF', '#A7C4C2', '#D9862A'] },
    { name: 'Mono', colors: ['#F1F1EE', '#4A4A48', '#1C1C1B', '#8F8F8B', '#FFFFFF', '#CACAC6', '#111111'] },
  ];

  /* ---- color roles ---------------------------------------------------------------- */
  const ROLES = ['Ground', 'Land', 'Rock', 'Seams', 'Peaks', 'Glass', 'Summit'];
  const roles = () => ROLES.slice();
  const spec = () => ({ ramp: 3, accents: 4 });

  // "New colors": a light ground, the land and its rock dark in one hue, bright seams near it, pale peaks,
  // a cool glass and a hot summit
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), g = h + rng.float(150, 210);
    return [
      C.lch(rng.float(0.86, 0.95), rng.float(0.05, 0.16), g),
      C.lch(rng.float(0.32, 0.44), rng.float(0.06, 0.12), h),
      C.lch(rng.float(0.16, 0.24), rng.float(0.03, 0.07), h + rng.float(-15, 15)),
      C.lch(rng.float(0.6, 0.72), rng.float(0.12, 0.18), h + rng.float(-20, 20)),
      C.lch(rng.float(0.9, 0.96), rng.float(0.04, 0.12), h + rng.float(40, 80)),
      C.lch(rng.float(0.8, 0.88), rng.float(0.05, 0.1), rng.float(200, 250)),
      C.lch(rng.float(0.58, 0.66), rng.float(0.17, 0.22), rng.float(20, 45)),
    ];
  }

  // seven colors whatever came in: the presets' Lime fills any that are missing
  function fit(colors) {
    const c = (colors || []).map(PL.color.normHex).filter(Boolean);
    const out = [];
    for (let i = 0; i < 7; i++) out.push(c[i] || PALETTES[0].colors[i]);
    return out;
  }
  const add = (colors) => fit(colors);

  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    S('Land', 'relief', 'Relief', 5, 60, 18, { unit: '%', rand: [14, 30], hint: 'How high the mountains rise (x the block\'s length)' }),
    S('Land', 'scale', 'Scale', 1, 10, 5, { rand: [2, 5], hint: 'How many big mountains fit along the block' }),
    S('Land', 'rugged', 'Ruggedness', 0, 100, 84, { unit: '%', rand: [55, 95], hint: 'How much fine detail rides on the mountains' }),
    S('Land', 'snow', 'Snow', 0, 40, 8, { unit: '%', rand: [5, 16], hint: 'How much of the land the peaks\' color covers: its highest part (0: none)' }),
    S('Land', 'summit', 'Summit', 0, 20, 4.5, { unit: '%', step: 0.5, rand: [1, 5], hint: 'How much of the land the summit\'s color covers: its very highest part (0: none)' }),
    S('Land', 'mesh', 'Mesh', 20, 140, 74, { rand: [60, 110], hint: 'How many cells run along the block' }),
    S('Land', 'wire', 'Wire', 0, 100, 33, { unit: '%', rand: [20, 70], hint: 'How strongly the mesh\'s lines show' }),
    S('Rock', 'layers', 'Layers', 4, 40, 17, { rand: [12, 28], hint: 'How many layers of rock the sides show' }),
    S('Rock', 'depth', 'Depth', 10, 80, 37, { unit: '%', rand: [28, 50], hint: 'How deep the rock goes under the land (x the block\'s length)' }),
    S('Rock', 'fold', 'Fold', 0, 100, 54, { unit: '%', rand: [20, 75], hint: 'How much the layers bend' }),
    S('Cut', 'slice', 'Slice', 5, 95, 40, { unit: '%', rand: [40, 75], hint: 'Where the glass plane cuts across the block (x its length)' }),
    S('Cut', 'throw', 'Throw', 0, 30, 5, { unit: '%', rand: [3, 12], hint: 'How far the block beyond the glass has slipped down (x the block\'s length)' }),
    S('Cut', 'glass', 'Glass', 0, 100, 20, { unit: '%', rand: [20, 60], hint: 'How strongly the glass tints what lies behind it (0: lines only)' }),
    S('View', 'turn', 'Turn', 15, 75, 49, { unit: '°', rand: [32, 58], hint: 'Which way you look at the block: round from its left face (15°) to its right (75°)' }),
    S('View', 'tilt', 'Tilt', 12, 50, 26, { unit: '°', rand: [14, 28], hint: 'How far down you look at the block' }),
    S('Light', 'sun', 'Sun', -180, 180, 54, { unit: '°', rand: [-150, 150], hint: 'Where the sun shines from, seen on the picture (0°: from behind; 90°: from the right)' }),
    S('Light', 'shade', 'Shade', 0, 100, 56, { unit: '%', rand: [45, 90], hint: 'How strongly the facets turn light and dark' }),
  ];
  const DEF = Object.fromEntries(PARAMS.map((d) => [d.key, d.def]));

  const K = {
    fit: [0.72, 0.9],      // the block: this long (x the frame's height, or x its width if that is less, so that it
                           //     fills any frame; every length below is x the block's length) ...
    ly: 0.755,             // ... this wide ...
    at: [-0.06, 0.004],    // ... its picture (from the glass's top to the rock's foot) centered this far off the
                           //     frame's middle, across and down
    soil: 0.032,           // the soil under the land, then the rock
    foldMax: 0.143,        // Fold 100 %: the layers (and the land on them) rise and fall this much
    sunUp: 0.7,            // the sun's height (radians), its light wrapping this far round the facets (soft light) ...
    wrap: 0.45,
    dark: 0.45,            // ... a facet turned from it darkens to (1 - dark x Shade) x its color, one facing it
                           //     brightens to (1 + bright x Shade) x
    bright: 0.12,
    oct: 7,                // the land: octaves of ridges and rolling hills, mixed (1: all ridges) ...
    ridge: 0.5,
    gain: 1.7,             // ... ridges on ridges: how much a crest lifts the next octave's ...
    floor: 0.45,           // ... though even the valleys keep this much of it ...
    detail: 0.2,           // ... and the detail never falls under this x its highest; riding on broad massifs (this
    massif: 1.4,           //     x Scale along the block), from noise of these weights ...
    mass: [0.45, 0.22],
    massP: 1.6,            // ... raised to this power, the land where they are lowest this high (x their highest) ...
    base: 0.1,
    front: [0.5, 0.14],    // ... and sinking toward the block's front, over this share of its width, to this x its
    low: 0.13,             //     height, into low rugged land this high
    swell: 0.12,           // animation: the relief swells this much either way at Flow 1
    marks: [0.1, 0.27, 0.41, 0.58], // the marker bands' places down the layers (seams', peaks', glass's, summit's) ...
    markW: [0.5, 1.3, 1.3, 1.3], // ... the seams' thin, the others a little thicker than the rest
    seam: 0.0028,          // lines: the seams ...
    grid: 0.0008,          // ... the sides' grid ...
    wire: 0.00085,         // ... the mesh ...
    pane: 0.0012,          // ... and the glass's
    paneStep: 1 / 34,      // the glass's lines: this far apart (x the block's width)
    paneOut: [0.05, 0.12], // the glass reaches this far past the block's back and front (x its width) ...
    paneUp: 0.11,          // ... this far over the highest peak and below the rock
    tintMax: 0.4,          // Glass 100 %: the glass's tint
    lineGlass: 0.65,       // its lines' strength
    wireMax: 0.8,          // Wire 100 %: the mesh lines' strength; their color, from the land's (0) to the peaks' (1)
    wireMix: 0.42,
    gridA: 0.22,           // the sides' grid lines' strength
  };

  /* ---- noise: gradient noise, periodic across x (px lattice cells a period) ------------ */
  function gnoise(x, y, px, sd) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = ((xi % px) + px) % px, x1 = x0 + 1 >= px ? 0 : x0 + 1;
    const gr = (ix, iy, dx, dy) => { const a = hash(sd, ix, iy, 0x51) * TAU; return Math.cos(a) * dx + Math.sin(a) * dy; };
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const a = gr(x0, yi, xf, yf), b = gr(x1, yi, xf - 1, yf), c = gr(x0, yi + 1, xf, yf - 1), d = gr(x1, yi + 1, xf - 1, yf - 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.4142;
  }

  // the land's height (0 - about 1.3) at a point of the land (u along the block, in block lengths, wrapping at 1;
  // v across it, in block lengths): ridges and rolling hills riding on broad massifs, rugged everywhere
  function landAt(u, v, L) {
    const fm = Math.max(1, Math.round(L.scale * K.massif));
    const m = clamp01(0.5 + K.mass[0] * gnoise(u * fm, v * fm, fm, L.sd + 101) + K.mass[1] * gnoise(u * fm * 2, v * fm * 2, fm * 2, L.sd + 102));
    let sum = 0, roll = 0, amp = 1, w = 1, norm = 0, f = Math.max(1, Math.round(L.scale * 2));
    for (let o = 0; o < K.oct; o++) {
      const g = gnoise(u * f, v * f + o * 3.7, f, L.sd + o);
      let r = 1 - Math.abs(g);
      r = r * r * w; w = K.floor + (1 - K.floor) * clamp01(r * K.gain);
      sum += r * amp; roll += (0.5 + 0.5 * g) * amp; norm += amp; amp *= L.rough; f *= 2;
    }
    const front = clamp01((1 - v / L.wide) / K.front[0]), fr = K.front[1] + (1 - K.front[1]) * front * front * (3 - 2 * front);
    const D = K.detail + (1 - K.detail) * lerp(roll, sum, K.ridge) / norm; // (toward the front, low rugged land)
    return (fr * (K.base + (1 - K.base) * Math.pow(m, K.massP)) + (1 - fr) * K.low) * D * 1.6;
  }

  // the fold of the layers (about -1 - 1) at a point of the land
  const foldAt = (u, v, sd) => 0.75 * gnoise(u * 2, v * 2 + 0.37, 2, sd + 201) + 0.4 * gnoise(u, v * 1.3 + 0.11, 1, sd + 202);

  // the land's heights (x the relief) and its fold (-1 - 1) at the mesh's corners, for one whole period of the land
  // (N columns of M + 1 corners), and the heights sorted; the same at every frame, so the last few are kept
  const gridCache = new Map();
  function grids(seed, N, M, scale, rough, wide) {
    const key = [seed, N, M, scale, rough, wide, K.oct, K.ridge, K.gain, K.floor, K.detail, K.massif, K.mass, K.massP, K.base, K.front, K.low].join(',');
    let g = gridCache.get(key);
    if (g) return g;
    const L = { sd: seed * 7 + 3, scale, rough, wide }, M1 = M + 1, land = new Float32Array(N * M1), fold = new Float32Array(N * M1);
    for (let r = 0; r < N; r++) {
      const u = r / N;
      for (let j = 0; j <= M; j++) { const v = ((j / M) * wide); land[r * M1 + j] = landAt(u, v, L); fold[r * M1 + j] = foldAt(u, v, seed); }
    }
    g = { land, fold, sorted: Float32Array.from(land).sort() };
    if (gridCache.size >= 4) gridCache.delete(gridCache.keys().next().value);
    gridCache.set(key, g);
    return g;
  }

  /* ---- the picture's geometry ------------------------------------------------------- */
  function geometry(W, H, p, seed, tt, am) {
    const U = Math.sqrt(W * H), B = Math.min(K.fit[0] * H, K.fit[1] * W), Lx = B, Ly = K.ly * B;
    const N = clamp(Math.round(num(p.mesh, DEF.mesh)), 20, 140), c = Lx / N, M = Math.max(4, Math.round(Ly / c)), cy = Ly / M;
    const al = (clamp(num(p.turn, DEF.turn), 15, 75) * Math.PI) / 180, be = (clamp(num(p.tilt, DEF.tilt), 12, 50) * Math.PI) / 180;
    const ca = Math.cos(al), sa = Math.sin(al), sb = Math.sin(be), cb = Math.cos(be);
    // the picture of a point (X along the block, Y across it, Z up), once the block is placed (ox, oy: below)
    let ox = 0, oy = 0;
    const P = (X, Y, Z) => [ox + X * ca - Y * sa, oy + (X * sa + Y * ca) * sb - Z * cb];
    const depthOf = (X, Y) => X * sa + Y * ca; // nearer: more
    // the sun, toward it: Sun is read on the picture (0: from behind, 90: from the right)
    const sun = (num(p.sun, DEF.sun) * Math.PI) / 180, sh = Math.cos(K.sunUp);
    const Lv = [sh * Math.sin(sun - al) * 1, -sh * Math.cos(sun - al), Math.sin(K.sunUp)];
    // the land: its heights at the mesh's corners, which ride with it (the land at block point X is the land's
    // point X - off)
    const off = am > 0 ? tt * Lx : 0;
    const rel = (clamp(num(p.relief, DEF.relief), 5, 60) / 100) * B, swell = 1 + am * K.swell * Math.sin(TAU * tt);
    const G0 = grids(seed | 0, N, M, clamp(num(p.scale, DEF.scale), 1, 10), lerp(0.3, 0.7, clamp01(num(p.rugged, DEF.rugged) / 100)), Ly / Lx), M1 = M + 1;
    const hmax = rel * G0.sorted[G0.sorted.length - 1];
    // the heights above which the snow and the summit cover their shares of the land (one whole period of it)
    const above = (share) => (share <= 0 ? Infinity : rel * G0.sorted[clamp(Math.round((1 - share) * (G0.sorted.length - 1)), 0, G0.sorted.length - 1)]);
    const snowAt = above(clamp(num(p.snow, DEF.snow), 0, 40) / 100), summitAt = above(clamp(num(p.summit, DEF.summit), 0, 20) / 100);
    const i0 = Math.floor(-off / c) - 1, i1 = Math.ceil((Lx - off) / c) + 1;
    const Xof = (i) => i * c + off; // where corner column i stands on the block
    // the land's height (still) and its fold at block point (X, row j), between the mesh's columns
    const at = (A, X, j, k) => {
      const f = (X - off) / c, i = Math.floor(f), w = f - i, r = ((i % N) + N) % N, r1 = r + 1 === N ? 0 : r + 1;
      const a = A[r * M1 + j], b = A[r1 * M1 + j];
      return k * (a + (b - a) * w);
    };
    const hAt = (X, j) => at(G0.land, X, j, rel);
    // the rock: its layers' tops below the land's foot (soil first), folded together
    const nl = clamp(Math.round(num(p.layers, DEF.layers)), 4, 40), dep = (clamp(num(p.depth, DEF.depth), 10, 80) / 100) * B, soil = K.soil * B;
    const fold = (clamp(num(p.fold, DEF.fold), 0, 100) / 100) * K.foldMax * B;
    const tops = [soil], th = [];
    let tot = 0;
    const mark = new Int8Array(nl).fill(-1); // the marker bands: 0 seams, 1 peaks, 2 glass, 3 summit
    K.marks.forEach((f, m) => { const k = clamp(Math.round(f * nl + (hash(seed, 0x3b2, m, 1) - 0.5) * 1.2), 1, nl - 1); if (mark[k] < 0) mark[k] = m; });
    for (let k = 0; k < nl; k++) { const v = (0.7 + 0.6 * hash(seed, 0x3b1, k, 1)) * (mark[k] >= 0 ? K.markW[mark[k]] : 1); th.push(v); tot += v; }
    for (let k = 0; k < nl; k++) tops.push(tops[k] + (th[k] / tot) * dep);
    const fAt = (X, j) => at(G0.fold, X, j, fold); // (the fold at the mesh's corners rides with the land)
    // ... and anywhere (the sides' points sit on the mesh's rows or columns; the fold is smooth)
    const foldY = (X, Y) => fold * foldAt((X - off) / Lx, Y / Lx, seed | 0);
    // the cut
    const xs = (clamp(num(p.slice, DEF.slice), 5, 95) / 100) * Lx, drop = (clamp(num(p.throw, DEF.throw), 0, 30) / 100) * B;
    // the glass: across the block at the cut, past its back and front, from below the rock to over the peaks
    const ya = -K.paneOut[0] * Ly, yb = Ly * (1 + K.paneOut[1]);
    const zt = hmax + 1.2 * fold + K.paneUp * B, zb = -(tops[nl] + 1.2 * fold) - drop - K.paneUp * B * 0.6;
    // the block's place: its picture, from the glass's top to the rock's foot at the near corner (or the glass's
    // foot), centered on the frame, a little off its middle
    const yTop = (xs * sa + ya * ca) * sb - zt * cb;
    const yBot = Math.max((Lx * sa + Ly * ca) * sb + (tops[nl] + 1.2 * fold + drop) * cb, (xs * sa + yb * ca) * sb - zb * cb);
    ox = W / 2 + K.at[0] * B - (Lx * ca - Ly * sa) / 2;
    oy = H / 2 + K.at[1] * B - (yTop + yBot) / 2;
    return { U, B, Lx, Ly, N, M, c, cy, al, ca, sa, sb, cb, P, depthOf, Lv, off, rel, swell, hmax, snowAt, summitAt, i0, i1, Xof, hAt, fAt, nl, tops, mark, foldY, xs, drop, dep, soil, fold, ya, yb, zt, zb };
  }

  /* ---- painting ------------------------------------------------------------------------ */
  const rgbStr = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
  const rgbaStr = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const SHADES = 20; // the facets' tones from shaded to lit, for each of land, peaks and summit

  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, map, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, ms = map ? map.s : 1, mx = map ? map.x0 : 0, my = map ? map.y0 : 0;
    const am = anim ? Math.max(0, anim.amount) : 0, tt = ((t % 1) + 1) % 1;
    const G = geometry(W, H, p, seed | 0, tt, am), U = G.U;
    const C = fit(colors).map((hx) => PL.color.hexToRgb(hx));
    const [, LAND, ROCK, SEAM, PEAK, GLASS, SUMMIT] = C;
    // the facets' colors: each of land, peaks and summit in SHADES steps from shaded to lit
    const shade = clamp01(num(p.shade, DEF.shade) / 100);
    const ramp = (c) => Array.from({ length: SHADES }, (_, k) => {
      const f = lerp(1 - K.dark * shade, 1 + K.bright * shade, k / (SHADES - 1));
      return rgbStr(Math.min(255, c[0] * f), Math.min(255, c[1] * f), Math.min(255, c[2] * f));
    });
    const COLS = [...ramp(LAND), ...ramp(PEAK), ...ramp(SUMMIT)];
    const snow = G.snowAt, top = G.summitAt;
    const SOIL = ROCK.map((v) => v * 0.55 + 8);
    const MARK = [SEAM, PEAK, GLASS, SUMMIT];
    const tone = (k) => { const f = 0.86 + 0.28 * hash(seed | 0, 0x3b3, k, 1); return ROCK.map((v) => Math.min(255, v * f)); };

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, cw, ch);
    if (!transparent) { ctx.fillStyle = rgbStr(...C[0]); ctx.fillRect(0, 0, cw, ch); }
    ctx.setTransform(1 / ms, 0, 0, 1 / ms, -mx / ms, -my / ms);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const vx0 = mx - 3 * ms, vy0 = my - 3 * ms, vx1 = mx + (cw + 3) * ms, vy1 = my + (ch + 3) * ms; // what the canvas shows
    const wireA = clamp01(num(p.wire, DEF.wire) / 100) * K.wireMax, WIRE = rgbaStr(LAND.map((v, i) => Math.round(lerp(v, PEAK[i], K.wireMix))), wireA);
    const { P, M, cy } = G;

    // one piece of the block: its land from far to near, then its two sides that face you. The land goes diagonal by
    // diagonal (cells with the same i + j): two cells on one diagonal never overlap on the picture, and a cell can
    // only hide cells on lower diagonals (seen from beyond the block's near corner, at any Turn), so far to near
    // by diagonal is a true order, and within a diagonal its facets can go color by color, one path each
    const BK = Array.from({ length: 3 * SHADES }, () => []), used = [];
    function piece(xa, xb, dz) {
      if (xb - xa < 1e-6) return;
      const ni = G.i1 - G.i0, nd = ni + M;
      const wire = [];
      ctx.lineWidth = K.wire * G.B; ctx.strokeStyle = WIRE;
      for (let d = 0; d < nd; d++) {
        for (let j = Math.max(0, d - (ni - 1)); j <= Math.min(M - 1, d); j++) {
          const i = G.i0 + d - j, X0 = G.Xof(i), a = Math.max(X0, xa), b = Math.min(X0 + G.c, xb);
          if (b - a < 1e-9) continue;
          const Y0 = j * cy, Y1 = Y0 + cy;
          const h00 = G.hAt(a, j), h10 = G.hAt(b, j), h01 = G.hAt(a, j + 1), h11 = G.hAt(b, j + 1);
          const f00 = G.fAt(a, j), f10 = G.fAt(b, j), f01 = G.fAt(a, j + 1), f11 = G.fAt(b, j + 1);
          const p00 = P(a, Y0, h00 * G.swell + f00 - dz), p10 = P(b, Y0, h10 * G.swell + f10 - dz), p01 = P(a, Y1, h01 * G.swell + f01 - dz), p11 = P(b, Y1, h11 * G.swell + f11 - dz);
          const x0 = Math.min(p00[0], p10[0], p01[0], p11[0]), x1 = Math.max(p00[0], p10[0], p01[0], p11[0]);
          const y0 = Math.min(p00[1], p10[1], p01[1], p11[1]), y1 = Math.max(p00[1], p10[1], p01[1], p11[1]);
          if (x1 < vx0 || x0 > vx1 || y1 < vy0 || y0 > vy1) continue;
          // two facets, split along the diagonal from (a, Y0) to (b, Y1), each lit by its slope (the land's own, with
          // its fold) and colored by its height (the land's own). A facet turned away from you is never seen (in front
          // of it there is always one facing you, or a side of the block), so it is left out; then no two facets left
          // on a diagonal overlap, and the color batches keep the picture true
          const tri = (A, B, Cc, xa_, ya, za, xb_, yb, zb, xc, yc, zc, hm) => {
            if ((B[0] - A[0]) * (Cc[1] - A[1]) - (B[1] - A[1]) * (Cc[0] - A[0]) <= 0) return false; // (turned away)
            const ux = xb_ - xa_, uy = yb - ya, uz = zb - za, vx = xc - xa_, vy = yc - ya, vz = zc - za;
            const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            const lit = clamp01(((nx * G.Lv[0] + ny * G.Lv[1] + nz * G.Lv[2]) / (Math.hypot(nx, ny, nz) || 1) + K.wrap) / (1 + K.wrap));
            const band = hm >= top ? 2 : hm >= snow ? 1 : 0, ci = band * SHADES + Math.min(SHADES - 1, (lit * SHADES) | 0);
            const q = BK[ci]; if (!q.length) used.push(ci);
            q.push(A[0], A[1], B[0], B[1], Cc[0], Cc[1]);
            return true;
          };
          const z00 = h00 * G.swell + f00, z10 = h10 * G.swell + f10, z01 = h01 * G.swell + f01, z11 = h11 * G.swell + f11;
          const t1 = tri(p00, p10, p11, a, Y0, z00, b, Y0, z10, b, Y1, z11, ((h00 + h10 + h11) / 3) * G.swell);
          const t2 = tri(p00, p11, p01, a, Y0, z00, b, Y1, z11, a, Y1, z01, ((h00 + h11 + h01) / 3) * G.swell);
          // the wire: the cell's outline, along the facets that are seen
          if (wireA > 0) { if (t1) wire.push(p00[0], p00[1], p10[0], p10[1], p11[0], p11[1]); if (t2) wire.push(p11[0], p11[1], p01[0], p01[1], p00[0], p00[1]); }
        }
        for (const ci of used) {
          const q = BK[ci];
          ctx.fillStyle = COLS[ci]; ctx.beginPath();
          for (let k = 0; k < q.length; k += 6) { ctx.moveTo(q[k], q[k + 1]); ctx.lineTo(q[k + 2], q[k + 3]); ctx.lineTo(q[k + 4], q[k + 5]); ctx.closePath(); }
          ctx.fill(); q.length = 0;
        }
        used.length = 0;
        if (wire.length) {
          ctx.beginPath();
          for (let k = 0; k < wire.length; k += 6) { ctx.moveTo(wire[k], wire[k + 1]); ctx.lineTo(wire[k + 2], wire[k + 3]); ctx.lineTo(wire[k + 4], wire[k + 5]); }
          ctx.stroke(); wire.length = 0;
        }
      }
      // its sides: along the block's near long side (Y = Ly), then across its near end (X = xb)
      const alongX = [xa];
      for (let i = G.i0; i <= G.i1; i++) { const X = G.Xof(i); if (X > xa + 1e-9 && X < xb - 1e-9) alongX.push(X); }
      alongX.push(xb);
      side(alongX.map((X) => [X, G.Ly, G.hAt(X, M)]), dz);
      side(Array.from({ length: M + 1 }, (_, j) => [xb, G.Ly - j * cy, G.hAt(xb, M - j)]), dz);
    }

    // a side of the block, along its foot's points [X, Y, land's height]: soil, the layers, their seams and a grid
    function side(pts, dz) {
      const n = pts.length;
      const tops = pts.map(([X, Y, hh]) => P(X, Y, hh * G.swell + G.foldY(X, Y) - dz));
      const lay = G.tops.map((d) => pts.map(([X, Y]) => P(X, Y, -d + G.foldY(X, Y) - dz)));
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const q of tops.concat(lay[lay.length - 1])) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      if (x1 < vx0 || x0 > vx1 || y1 < vy0 || y0 > vy1) return;
      const band = (A, B, fill) => {
        ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(A[0][0], A[0][1]);
        for (let k = 1; k < n; k++) ctx.lineTo(A[k][0], A[k][1]);
        for (let k = n - 1; k >= 0; k--) ctx.lineTo(B[k][0], B[k][1]);
        ctx.closePath(); ctx.fill();
      };
      band(tops, lay[lay.length - 1], rgbStr(...SOIL));
      ctx.save(); // (the layers and their lines stop at the land)
      ctx.beginPath(); ctx.moveTo(tops[0][0], tops[0][1]);
      for (let k = 1; k < n; k++) ctx.lineTo(tops[k][0], tops[k][1]);
      for (let k = n - 1; k >= 0; k--) ctx.lineTo(lay[G.nl][k][0], lay[G.nl][k][1] + K.seam * G.B);
      ctx.closePath(); ctx.clip();
      for (let k = 0; k < G.nl; k++) band(lay[k], lay[k + 1], rgbStr(...(G.mark[k] >= 0 ? MARK[G.mark[k]] : tone(k))));
      // the grid down the rock
      ctx.strokeStyle = rgbaStr(SEAM, K.gridA); ctx.lineWidth = K.grid * G.B; ctx.beginPath();
      for (let k = 1; k < n - 1; k++) { ctx.moveTo(lay[0][k][0], lay[0][k][1]); ctx.lineTo(lay[G.nl][k][0], lay[G.nl][k][1]); }
      ctx.stroke();
      // the seams
      ctx.strokeStyle = rgbStr(...SEAM); ctx.lineWidth = K.seam * G.B; ctx.beginPath();
      for (const A of lay) { ctx.moveTo(A[0][0], A[0][1]); for (let k = 1; k < n; k++) ctx.lineTo(A[k][0], A[k][1]); }
      ctx.stroke();
      ctx.restore();
    }

    // the glass: across the block at the cut, past its back and front, from below the rock to over the peaks
    function glass() {
      const { ya, yb, zt, zb } = G;
      const c1 = P(G.xs, ya, zb), c2 = P(G.xs, yb, zb), c3 = P(G.xs, yb, zt), c4 = P(G.xs, ya, zt);
      const tint = clamp01(num(p.glass, DEF.glass) / 100) * K.tintMax;
      ctx.beginPath(); ctx.moveTo(c1[0], c1[1]); ctx.lineTo(c2[0], c2[1]); ctx.lineTo(c3[0], c3[1]); ctx.lineTo(c4[0], c4[1]); ctx.closePath();
      if (tint > 0) { ctx.fillStyle = rgbaStr(GLASS, tint); ctx.fill(); }
      ctx.strokeStyle = rgbaStr(GLASS, K.lineGlass); ctx.lineWidth = K.pane * G.B; ctx.stroke();
      ctx.beginPath();
      const step = K.paneStep * G.Ly, n = Math.floor((yb - ya) / step);
      for (let k = 1; k <= n; k++) { const Y = ya + k * step, A = P(G.xs, Y, zb), B = P(G.xs, Y, zt); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); }
      ctx.stroke();
    }

    piece(0, G.xs, 0);
    glass();
    piece(G.xs, G.Lx, G.drop);
    ctx.restore();
    return { status: `${G.N} × ${G.M} mesh · ${G.nl} layers` };
  }

  PL.tools.register({
    id: 'terrain',
    name: 'Terrain',
    kind: 'Organic',
    tagline: 'Faulted land block',
    about: 'A block of faceted mountains cut from the land, its sides showing folded layers of rock in bands of color, with a glass plane slicing through it where the land beyond has slipped down. In the animation the land and its layers flow through the block while the mountains swell and sink.',
    raster: true,
    inks: {
      min: 7, max: 7, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the land
      hint: 'The ground, the land, the rock and its seams, then the peaks, the glass and the summit; the rock\'s marker bands take the seams\', the peaks\', the glass\'s and the summit\'s colors.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Flow',
    animHint: 'How much the mountains swell and sink as the land flows through the block, a block\'s length a loop (0: still)',
    defaults: {
      palette: 'Desert', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop: the land flows one block length
      fx: {},
    },
    paint,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _geometry: geometry,
    _grids: grids,
  });
})();
