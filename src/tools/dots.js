/* ==========================================================================
   tools/dots.js — Dots: a grid of touching dots, the gaps between them
   filled in (pixel texture: PNG, video).

   1. Layout: Mosaic: every dot and every gap its own color, the inks laid
      over one another (where two overlap, the darker of each of their
      red, green and blue shows), dark paths of the first ink winding
      along the diagonals between them (Paths, Overlap). Ribbons: the dots
      joined into diagonal ribbons, each running from its own color into
      the color of the ribbon before it (Blend). Burst: ribbons running in
      from the edges to the middle, the same in each quarter, the gaps on
      the middle lines left open.
   2. The grid: Dots across the frame's short side, Size how much of the
      frame it covers, Mirror the left half mirrored onto the right (Both:
      the top half onto the bottom too), Gaps how many of the gaps are
      filled, Warp the dots drawn in toward the middle: small there, large
      and stretched toward the edges.
   3. Colors: inks (the first: the paths, a burst's middle ribbon), then
      the ground. Mosaic lays them over one another.
   4. Animation (Motion): Wave: a ripple runs out from the middle, the dots
      swelling as it passes. Flow: a soft band of color runs across, the
      colors in it one place along (a ribbon takes the next one's colors).
      Speed: how many times a loop. Seamless; each loop starts from the
      pattern at rest.
   5. New variation picks one of the looks the style is made for (a
      mirrored mosaic, ribbons, a burst) and varies it.
   The dots are counted across the frame's short side; a longer frame
   takes as many more along its long side as fit (and so its own
   arrangement of colors).
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);
  const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
  const LE = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 4;

  /* ---- colors ------------------------------------------------------------------------ */
  // The inks (the first: the paths, a burst's middle ribbon), then the ground. The first preset is the one the
  // style opens on.
  const PALETTES = [
    { name: 'Primary', colors: ['#1C1C1C', '#E2231A', '#F7C21A', '#1E5BBD', '#F2882A', '#2E9B4E', '#E9E3D6', '#F3EFE6'] },
    { name: 'Riso', colors: ['#99001F', '#0055D6', '#FF3E84', '#FF005E', '#00AABC', '#3DA089', '#FE843F', '#B196FE', '#DE7EAC', '#9A25CB', '#FEB152', '#DE96FE', '#FEB1F1', '#CCD93E', '#FED83D', '#E1D5CF'] },
    { name: 'Ribbon', colors: ['#FEBE01', '#0157D4', '#FF3501', '#018015', '#FE6418', '#FF000E', '#FE9DC6', '#014D26', '#B08BFE', '#AFBEBE', '#9A8030', '#018264', '#013909', '#E1D5CF'] },
    { name: 'Bloom', colors: ['#2654CE', '#230113', '#208440', '#F63134', '#F88B62', '#FAC246', '#FBB7F0', '#E4E3DF'] },
    { name: 'Sorbet', colors: ['#D6336C', '#FF9EB8', '#FFC994', '#FFE98A', '#A8E0B8', '#8FD0EC', '#B9A6F2', '#F79B85', '#7FB8A4', '#F8F1E7'] },
    { name: 'Forest', colors: ['#24331B', '#4E7A39', '#8EB35A', '#D8C26A', '#C4692F', '#7A3A1D', '#A8C6A0', '#5E8C8A', '#E9E2D0'] },
    { name: 'Night', colors: ['#FF2E88', '#00E0FF', '#FFE14D', '#8B5CFF', '#FF7A1A', '#38E07B', '#2A6BFF', '#F4F0FF', '#16131D'] },
    { name: 'Ocean', colors: ['#0B2545', '#1D7CA6', '#3FC1C9', '#9AD9DB', '#F2E2BA', '#E07A5F', '#13315C', '#7BB3D6', '#F4F1EA'] },
    { name: 'Ember', colors: ['#3A0A0A', '#8E1B10', '#D8401F', '#F28F3B', '#FFC857', '#F6E3B4', '#5B2333', '#C2858A', '#EFE6DC'] },
    { name: 'Mono', colors: ['#111111', '#3A3A3A', '#636363', '#8C8C8C', '#B5B5B5', '#D6D6D6', '#F6F4F0'] },
  ];
  const roles = (n) => [...Array.from({ length: Math.max(1, n - 1) }, (_, i) => 'Ink ' + (i + 1)), 'Ground'].slice(0, n);
  const spec = (n) => ({ ramp: 0, accents: Math.max(1, n - 1) });

  // "New colors": a deep first ink (for the paths), then strong and light inks spread round the hue circle, on a
  // pale warm ground (now and then a dark one)
  function generate(n, rng) {
    const C = PL.color, m = Math.max(1, n - 1), h0 = rng.float(0, 360), step = 137.5 + rng.float(-14, 14), dark = rng.chance(0.15);
    const out = [C.lch(rng.float(0.25, 0.36), rng.float(0.1, 0.16), h0)];
    const L = [0.64, 0.82, 0.54, 0.74, 0.9, 0.6];
    for (let i = 1; i < m; i++) {
      const l = L[i % L.length] + rng.float(-0.05, 0.05);
      out.push(C.lch(l, rng.float(0.11, 0.2) * (l > 0.86 ? 0.55 : 1), h0 + i * step + rng.float(-10, 10)));
    }
    out.push(dark ? C.lch(rng.float(0.13, 0.19), rng.float(0.01, 0.03), rng.float(0, 360)) : C.lch(rng.float(0.88, 0.93), rng.float(0.008, 0.02), rng.float(40, 80)));
    return out.slice(0, n);
  }
  // + adds an ink (before the ground): a new hue, as far round the circle from the last ink as the others are spread
  function add(colors) {
    const C = PL.color, c = colors.slice(0, -1), g = colors[colors.length - 1];
    if (!c.length) return fit(colors, colors.length + 1);
    const [L, Ch, h] = C.hexToLch(c[c.length - 1]);
    c.push(C.lch(clamp(L < 0.6 ? L + 0.22 : L - 0.18, 0.3, 0.9), Math.max(0.1, Ch), h + 137.5));
    return [...c, g];
  }
  // n colors whatever came in: the last is the ground; the inks before it kept in order, cut short or added to
  // (none at all: the first preset's; one: on the first preset's ground)
  function fit(colors, n) {
    const C = PL.color, first = PALETTES[0].colors;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = first.slice();
    if (c.length === 1) c = [c[0], first[first.length - 1]];
    const g = c[c.length - 1];
    let out = [...c.slice(0, -1).slice(0, Math.max(1, n - 1)), g];
    while (out.length < n) out = add(out);
    return out.slice(0, n);
  }

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const layoutOf = (p) => (p.layout === 'ribbons' || p.layout === 'burst' ? p.layout : 'mosaic');
  const mirrorOf = (p) => (p.mirror === 'off' || p.mirror === 'both' ? p.mirror : 'across');
  const PARAMS = [
    seg('Layout', 'layout', 'Layout', 'mosaic', [['mosaic', 'Mosaic'], ['ribbons', 'Ribbons'], ['burst', 'Burst']], {
      hint: 'How the dots are colored: each dot and gap its own color with dark paths winding through (Mosaic), joined into diagonal ribbons (Ribbons), or ribbons running in to the middle from every side (Burst)' }),
    S('Layout', 'dots', 'Dots', 4, 24, 11, { hint: 'How many dots across the frame\'s short side' }),
    S('Layout', 'size', 'Size', 50, 100, 93, { unit: '%', hint: 'How much of the frame the grid covers' }),
    seg('Layout', 'mirror', 'Mirror', 'across', [['off', 'Off'], ['across', 'Across'], ['both', 'Both']], {
      when: (p) => layoutOf(p) !== 'burst', hint: 'The left half mirrored onto the right (Across), and the top half onto the bottom too (Both)' }),
    S('Layout', 'warp', 'Warp', 0, 100, 0, { unit: '%', hint: 'Draws the dots in toward the middle: small there, large and stretched toward the edges' }),
    S('Pattern', 'paths', 'Paths', 0, 100, 43, { unit: '%', when: (p) => layoutOf(p) === 'mosaic', hint: 'How many dark paths of the first ink wind along the diagonals' }),
    S('Pattern', 'overlap', 'Overlap', 0, 100, 70, { unit: '%', when: (p) => layoutOf(p) === 'mosaic', hint: 'How often a dot is two inks laid over each other (the darker of each of their red, green and blue shows)' }),
    S('Pattern', 'blend', 'Blend', 0, 100, 100, { unit: '%', when: (p) => layoutOf(p) !== 'mosaic', hint: 'How far each ribbon runs from its own color into the next' }),
    S('Pattern', 'gaps', 'Gaps', 0, 100, 100, { unit: '%', hint: 'How many of the gaps between the dots are filled (the rest show the ground)' }),
    seg('Movement', 'motion', 'Mode', 'wave', [['wave', 'Wave'], ['flow', 'Flow']], {
      hint: 'How it moves in the animation: a ripple runs out from the middle, swelling the dots (Wave), or a soft band of color runs across, its colors one place along (Flow)' }),
    S('Movement', 'amount', 'Amount', 0, 200, 100, { unit: '%', hint: 'How strong the movement is' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { hint: 'How many times a loop it moves (1: slowest)' }),
  ];

  /* ---- constants --------------------------------------------------------------------------- */
  // (sizes in dots unless said)
  const K = {
    lut: 255,             // steps in a ribbon's color table
    pinch: 0.8,           // Warp 100 %: a dot at a fraction d of the way out from the middle lands at a d + (1 - a) d^3 of
                          // the way, a = 1 minus this (d measured round a rounded square: the grid's edges stay put)
    pathRate: 2.2,        // Paths 100 %: this many paths in half an 11 x 11 grid (more or fewer with more or fewer dots)
    pathTurn: 0.06,       // ... how often a path turns as it goes
    pathLen: 0.45,        // ... and how long it runs at most (in dots across the short side)
    overlap: 0.85,        // Overlap 100 %: the share of dots that are two inks over each other
    inkFall: 0.13,        // each ink along the palette shows this much less often than the one before (on a mosaic's
                          // dots, and down a row of ribbons; on a mosaic's gaps half as much)
    wave: { amp: 0.3, half: 2.4 }, // Wave at Amount 100 %: how far the ripple pushes the dots, and half its width
    flow: { half: 1.6, edge: 2.2 }, // Flow at Amount 100 %: half the band of shifted colors' width, and its soft edges
  };

  /* ---- the grid ------------------------------------------------------------------------------ */
  // Dots across the short side, as many down the long side as fit the same way; P: a dot's width in frame pixels.
  function gridOf(W, H, p) {
    const n = clamp(Math.round(num(p, 'dots', 11)), 2, 64), size = clamp(num(p, 'size', 93), 10, 100) / 100;
    const sh = Math.min(W, H), long = Math.max(1, Math.round((n * Math.max(W, H)) / sh));
    return { nx: W <= H ? n : long, ny: W <= H ? long : n, P: (size * sh) / n };
  }

  /* ---- the plan ----------------------------------------------------------------------------- */
  // Which inks every dot and gap takes (Mosaic: up to two laid over each other; -1: none), which ribbon it belongs
  // to (Ribbons, Burst), and which gaps are left open. Kept while the seed and the settings that shape it stay the
  // same.
  let planMemo = null;
  function plan(seed, p, nx, ny, m) {
    const layout = layoutOf(p), mirror = layout === 'burst' ? 'both' : mirrorOf(p);
    const paths = clamp01(num(p, 'paths', 43) / 100), overlap = clamp01(num(p, 'overlap', 70) / 100), gaps = clamp01(num(p, 'gaps', 100) / 100);
    const key = [seed, layout, mirror, paths, overlap, gaps, nx, ny, m].join();
    if (planMemo && planMemo.key === key) return planMemo;
    const r = PL.rng.create((Math.floor(hash(seed, 0x64, 0x6f, 0x74) * 4294967296) >>> 0) || 1);
    const ND = nx * ny, gx = Math.max(0, nx - 1), gy = Math.max(0, ny - 1), NG = gx * gy;
    const D = new Int16Array(ND * 2).fill(-1), G = new Int16Array(NG * 2).fill(-1), open = new Uint8Array(NG);
    const band = new Int16Array(ND + NG).fill(-1);
    const foldX = mirror !== 'off', foldY = mirror === 'both';
    const out = { key, layout, mirror, nx, ny, m, D, G, open, band };
    // the half (or quarter) worked out; the rest is its mirror image
    const hx = foldX ? Math.ceil(nx / 2) : nx, hy = foldY ? Math.ceil(ny / 2) : ny, ghx = foldX ? Math.ceil(gx / 2) : gx, ghy = foldY ? Math.ceil(gy / 2) : gy;
    const mirrorAll = () => {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const si = foldX && i >= hx ? nx - 1 - i : i, sj = foldY && j >= hy ? ny - 1 - j : j;
        if (si !== i || sj !== j) { const a = (j * nx + i) * 2, b = (sj * nx + si) * 2; D[a] = D[b]; D[a + 1] = D[b + 1]; band[j * nx + i] = band[sj * nx + si]; }
      }
      for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
        const si = foldX && i >= ghx ? gx - 1 - i : i, sj = foldY && j >= ghy ? gy - 1 - j : j;
        if (si !== i || sj !== j) { const a = j * gx + i, b = sj * gx + si; G[a * 2] = G[b * 2]; G[a * 2 + 1] = G[b * 2 + 1]; open[a] = open[b]; band[ND + a] = band[ND + b]; }
      }
    };

    // an ink (of those given), the ones earlier in the palette more often than the later ones
    const weighted = (inks, fall = K.inkFall) => {
      const wt = inks.map((_, i) => Math.exp(-fall * i)), sum = wt.reduce((a, b) => a + b, 0);
      return () => { let x = r.next() * sum, i = 0; while (i < inks.length - 1 && (x -= wt[i]) > 0) i++; return inks[i]; };
    };
    if (layout === 'mosaic') {
      // every dot one ink, or two laid over each other (never quite like the dot to its left or above it)
      const inks = m > 1 ? Array.from({ length: m - 1 }, (_, i) => i + 1) : [0], pick = weighted(inks);
      const same = (i, j, a, b) => i >= 0 && j >= 0 && ((D[(j * nx + i) * 2] === a && D[(j * nx + i) * 2 + 1] === b) || (D[(j * nx + i) * 2] === b && D[(j * nx + i) * 2 + 1] === a));
      for (let j = 0; j < hy; j++) for (let i = 0; i < hx; i++) {
        let a, b, k = 0;
        do { a = pick(); b = r.next() < K.overlap * overlap ? pick() : a; } while (++k < 5 && (same(i - 1, j, a, b) || same(i, j - 1, a, b)));
        D[(j * nx + i) * 2] = a; D[(j * nx + i) * 2 + 1] = b;
      }
      // paths of the first ink, from an edge along the diagonals, turning now and then (mirrored, they meet in Vs)
      const link = new Uint8Array(NG); // a gap two dots of a path meet across
      const np = Math.floor(paths * K.pathRate * (nx * ny) / 121 + r.next());
      const taken = new Uint8Array(ND); // path dots, and the dots beside them (another path keeps off them)
      const isFree = (i, j) => i >= 0 && i < hx && j >= 0 && j < hy && !taken[j * nx + i];
      for (let q = 0, tries = 0; q < np && tries < np * 12; tries++) {
        const side = r.next();
        let i = side < 0.4 ? 0 : r.int(0, hx - 1), j = side < 0.4 ? r.int(0, hy - 1) : side < 0.75 ? 0 : hy - 1;
        if (!isFree(i, j)) continue;
        q++;
        let di = i === 0 ? 1 : r.sign(), dj = j === 0 ? 1 : j === hy - 1 ? -1 : r.sign();
        const len = 2 + r.int(0, Math.max(1, Math.round(K.pathLen * Math.min(nx, ny)))), cells = [];
        for (let s = 0; s < len; s++) {
          cells.push(i, j);
          D[(j * nx + i) * 2] = 0; D[(j * nx + i) * 2 + 1] = 0;
          if (r.next() < K.pathTurn) di = -di;
          if (!isFree(i + di, j + dj)) di = -di;
          const ni = i + di, nj = j + dj;
          if (!isFree(ni, nj)) break;
          if (gx && gy) link[Math.min(j, nj) * gx + Math.min(i, ni)] = di === dj ? 1 : 2; // (1: along \, 2: along /)
          i = ni; j = nj;
        }
        for (let c = 0; c < cells.length; c += 2) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const x = cells[c] + a, y = cells[c + 1] + b;
          if (x >= 0 && x < nx && y >= 0 && y < ny) taken[y * nx + x] = 1;
        }
      }
      mirrorAll();
      // the gaps: where a path runs through, its ink over one of the other two dots; else two dots side by side
      // reaching in over each other (most often the two above it), or a dot reaching in, or inks of its own
      const one = (i, j) => { const o = (j * nx + i) * 2, a = D[o + (r.next() < 0.5 ? 0 : 1)]; return a === 0 && m > 1 ? (D[o + 1] > 0 ? D[o + 1] : pick()) : a; };
      const any = weighted(inks, K.inkFall / 2);
      for (let j = 0; j < ghy; j++) for (let i = 0; i < ghx; i++) {
        const e = j * gx + i;
        let a, b;
        if (link[e]) { a = 0; b = link[e] === 1 ? (r.next() < 0.5 ? one(i + 1, j) : one(i, j + 1)) : (r.next() < 0.5 ? one(i, j) : one(i + 1, j + 1)); }
        else if (r.next() >= gaps) { open[e] = 1; continue; }
        else {
          const x = r.next();
          if (x < 0.45) {
            const s = r.next();
            if (s < 0.6) { a = one(i, j); b = one(i + 1, j); } else if (s < 0.75) { a = one(i + 1, j); b = one(i + 1, j + 1); }
            else if (s < 0.9) { a = one(i, j); b = one(i, j + 1); } else { a = one(i, j + 1); b = one(i + 1, j + 1); }
          } else if (x < 0.5) { a = b = one(i + r.int(0, 1), j + r.int(0, 1)); }
          else { a = any(); b = r.next() < 0.5 ? any() : a; }
        }
        G[e * 2] = a; G[e * 2 + 1] = b;
      }
      mirrorAll();
    } else if (layout === 'ribbons') {
      // diagonal ribbons (mirrored: chevrons); a ribbon runs from the top end of its dots to the bottom end
      const cf = (c) => (foldX ? Math.min(c, nx - 1 - c) : c), rf = (q) => (foldY ? Math.min(q, ny - 1 - q) : q);
      let nb = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { band[j * nx + i] = rf(j) + cf(i); nb = Math.max(nb, band[j * nx + i] + 1); }
      // (mirrored both ways, the gap in the very middle is a ribbon of its own)
      for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
        const b = Math.round(rf(j + 0.5) + cf(i + 0.5));
        band[ND + j * gx + i] = b; nb = Math.max(nb, b + 1);
        if (r.next() >= gaps) open[j * gx + i] = 1;
      }
      // the colors, ribbon by ribbon: never the last one's, nor (with enough inks) the one before
      const seq = [], pick = weighted(Array.from({ length: m }, (_, i) => i));
      for (let k = 0; k <= nb; k++) {
        let c, t = 0;
        do { c = pick(); } while (++t < 16 && m > 1 && (c === seq[k - 1] || (m > 2 && c === seq[k - 2])));
        seq.push(c);
      }
      const v0 = new Float64Array(nb).fill(Infinity), v1 = new Float64Array(nb).fill(-Infinity);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const b = band[j * nx + i]; v0[b] = Math.min(v0[b], rf(j)); v1[b] = Math.max(v1[b], rf(j)); }
      Object.assign(out, { nb, seq, v0, v1, foldY });
    } else {
      // a burst: in each quarter the ribbons run along its diagonal to the middle; the gaps on the middle lines open
      const cx = (nx - 1) / 2, cy = (ny - 1) / 2, ex = nx % 2 ? 0 : 0.5, ey = ny % 2 ? 0 : 0.5, qy = Math.ceil(ny / 2);
      const iq = (c) => Math.abs(c - cx) - ex, jq = (q) => Math.abs(q - cy) - ey;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) band[j * nx + i] = Math.round(iq(i) - jq(j)) + qy - 1;
      for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
        const a = iq(i + 0.5), b = jq(j + 0.5), e = j * gx + i;
        if (a < 0 || b < 0) open[e] = 1; else { band[ND + e] = Math.round(a - b) + qy - 1; if (r.next() >= gaps) open[e] = 1; }
      }
      const nb = Math.ceil(nx / 2) + qy - 1, off = r.int(0, Math.max(0, m - 1));
      // each ribbon's ink: the middle one the first, then those above it in turn, then those below
      const ink = Array.from({ length: nb }, (_, b) => { const d = b - (qy - 1); return ((d <= 0 ? -d : qy - 1 + d) + off) % m; });
      const s0 = new Float64Array(nb).fill(Infinity), s1 = new Float64Array(nb).fill(-Infinity);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const b = band[j * nx + i], s = iq(i) + jq(j); s0[b] = Math.min(s0[b], s); s1[b] = Math.max(s1[b], s); }
      Object.assign(out, { nb, ink, s0, s1, cx, cy, ex, ey });
    }
    planMemo = out;
    return out;
  }

  /* ---- each dot's and gap's color ----------------------------------------------------------- */
  // kind 0: one color (and the color one place along, for Flow); 1: along a ribbon's table, at w = a u + b v + c
  // (u, v: the place in dots); 2: the ground.
  const pack = (r, g, b) => (LE ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0);
  let tabMemo = null;
  function tables(P, colors, blend) {
    const key = P.key + '|' + colors.join() + '|' + blend;
    if (tabMemo && tabMemo.key === key) return tabMemo;
    const C = PL.color, m = P.m, inks = colors.slice(0, m).map((h) => C.hexToRgb(h)), { nx, ny } = P;
    const ND = nx * ny, gx = Math.max(0, nx - 1), NE = ND + gx * Math.max(0, ny - 1);
    const kind = new Uint8Array(NE), colA = new Uint32Array(NE), colB = new Uint32Array(NE), rA = new Int32Array(NE), rB = new Int32Array(NE);
    const ea = new Float32Array(NE), eb = new Float32Array(NE), ec = new Float32Array(NE);
    const L = K.lut + 1;
    let ramp = new Uint32Array(L);
    // where two inks overlap: the darker of each channel
    const over = (a, b) => { const x = inks[a], y = inks[b < 0 ? a : b]; return pack(Math.min(x[0], y[0]), Math.min(x[1], y[1]), Math.min(x[2], y[2])); };
    const next = (i) => (i <= 0 || m <= 2 ? i : 1 + (i % (m - 1))); // (Flow: each ink but the paths' one place along)
    const mix = (x, y, t) => pack(Math.round(x[0] + (y[0] - x[0]) * t), Math.round(x[1] + (y[1] - x[1]) * t), Math.round(x[2] + (y[2] - x[2]) * t));
    if (P.layout === 'mosaic') {
      for (let e = 0; e < NE; e++) {
        const src = e < ND ? P.D : P.G, o = (e < ND ? e : e - ND) * 2;
        if (e >= ND && P.open[e - ND]) { kind[e] = 2; continue; }
        const a = src[o], b = src[o + 1];
        colA[e] = over(a, b); colB[e] = over(next(a), b < 0 ? -1 : next(b));
      }
    } else {
      // the tables: Ribbons, one for each ribbon (from its color into the one before's); Burst, one for each ink
      // (into the next ink)
      const nr = P.layout === 'ribbons' ? P.nb + 1 : m;
      ramp = new Uint32Array(nr * L);
      for (let k = 0; k < nr; k++) {
        const x = inks[P.layout === 'ribbons' ? P.seq[k] : k], y = inks[P.layout === 'ribbons' ? P.seq[Math.max(0, k - 1)] : (k + 1) % m];
        for (let i = 0; i < L; i++) ramp[k * L + i] = mix(x, y, (blend * i) / K.lut);
      }
      for (let e = 0; e < NE; e++) {
        if (e >= ND && P.open[e - ND]) { kind[e] = 2; continue; }
        const b = P.band[e];
        // the element's middle, in dots
        const ci = e < ND ? e % nx : ((e - ND) % gx) + 0.5, cj = e < ND ? Math.floor(e / nx) : Math.floor((e - ND) / gx) + 0.5;
        kind[e] = 1;
        if (P.layout === 'ribbons') {
          rA[e] = b * L; rB[e] = (b + 1) * L;
          const span = P.v1[b] - P.v0[b];
          if (span > 0) {
            const low = P.foldY && cj > (ny - 1) / 2; // (folded rows: the bottom half runs back up)
            eb[e] = (low ? -1 : 1) / span; ec[e] = ((low ? ny - 1 : 0) - P.v0[b]) / span;
          }
        } else {
          const c = P.ink[b];
          rA[e] = c * L; rB[e] = ((c + 1) % m) * L;
          const span = P.s1[b] - P.s0[b];
          if (span > 0) {
            // w = (s1 - s) / span with s = |u - cx| - ex + |v - cy| - ey: 0 at the outer end, 1 at the inner
            const sx = ci >= P.cx ? 1 : -1, sy = cj >= P.cy ? 1 : -1;
            ea[e] = -sx / span; eb[e] = -sy / span; ec[e] = (P.s1[b] + sx * P.cx + sy * P.cy + P.ex + P.ey) / span;
          }
        }
      }
    }
    tabMemo = { key, kind, colA, colB, rA, rB, ea, eb, ec, ramp };
    return tabMemo;
  }

  /* ---- paint --------------------------------------------------------------------------------- */
  const DIT = new Float32Array(64 * 64); // a fine grain under a table's steps, so smooth color shows no bands
  for (let i = 0; i < 64 * 64; i++) DIT[i] = (hash(i & 63, i >> 6, 0xd07, 5) + hash(i >> 6, i & 63, 0xd07, 6)) * 0.5 - 0.5;
  let pvImg = null;
  const CORNER = Math.pow(2, 0.25); // (a corner of the grid, measured round that rounded square)
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, preview = false, map, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const cols = colors.length >= 2 ? colors : fit(colors, 2);
    const g = gridOf(W, H, p), { nx, ny } = g, m = cols.length - 1;
    const P = plan(seed | 0, p, nx, ny, m), T = tables(P, cols, clamp01(num(p, 'blend', 100) / 100));
    const { kind, colA, colB, rA, rB, ea, eb, ec, ramp } = T;
    const [gr, gg, gb] = PL.color.hexToRgb(cols[cols.length - 1]), GROUND = transparent ? 0 : pack(gr, gg, gb);
    const ND = nx * ny, gx = nx - 1, NL = K.lut;

    // the motion (the loop's first frame is the pattern at rest)
    const tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0;
    const k = amount > 0 ? Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 6) * amount)) : 0;
    const mode = p.motion === 'flow' ? 'flow' : 'wave', amt = clamp(num(p, 'amount', 100), 0, 200) / 100;
    const ph = (k * tt) % 1, live = k > 0 && amt > 0;
    const iP = 1 / g.P, ox = (nx - 1) / 2, oy = (ny - 1) / 2, Rx = nx / 2, Ry = ny / 2;
    const reach = Math.hypot(W, H) * 0.5 * iP; // (the frame's corners, in dots from the middle)
    // Wave: a ring pushing the dots out, from just inside the middle to past the corners
    const wHalf = K.wave.half, wAmp = K.wave.amp * amt, wC = -wHalf + (reach + 2 * wHalf) * ph;
    const waveOn = live && mode === 'wave' && wC + wHalf > 0 && wC - wHalf < reach;
    // Warp: the middle drawn in, the grid's edge where it is
    const warp = clamp01(num(p, 'warp', 0) / 100), wa = 1 - K.pinch * warp;
    // Flow: a band of shifted colors crossing the grid once a loop (k times at Speed k)
    let flowOn = false, fC = 0, fH = 0, fE = K.flow.edge, fKind = 0, f0 = 0, f1 = 0;
    if (live && mode === 'flow') {
      fH = K.flow.half * amt;
      fKind = P.layout === 'burst' || P.mirror === 'both' ? 2 : P.mirror === 'across' ? 1 : P.layout === 'ribbons' ? 3 : 0;
      // (its path: 0 down the diagonal, 1 down the frame, 2 out from the middle, 3 down along the ribbons)
      if (fKind === 0) { f0 = -0.5; f1 = (nx + ny) / 2; } else if (fKind === 1) { f0 = -0.5; f1 = ny - 0.5; }
      else if (fKind === 2) { f0 = 0; f1 = Math.max(ox, oy) + 0.5; } else { f0 = 0; f1 = (nx + ny - 2) / 2; }
      const L = f1 - f0 + 2 * (fH + fE);
      fC = f0 - fH - fE + L * ph;
      flowOn = fH > 0;
    }
    const affine = !waveOn && warp === 0;

    // the wave's pushes and the warp, as tables along the distance from the middle (once a frame)
    const NT = 2048;
    let wvT = null, wv0 = 0, wvK = 0, wpT = null;
    if (waveOn) {
      wv0 = Math.max(0, wC - wHalf); wvK = NT / (wC + wHalf - wv0); wvT = new Float64Array(NT + 2);
      for (let i = 0; i <= NT + 1; i++) {
        const rr = wv0 + i / wvK, x = (rr - wC) / wHalf;
        if (rr < 1e-9 || x <= -1 || x >= 1) { wvT[i] = 1; continue; }
        const q = 1 - x * x;
        wvT[i] = (rr - wAmp * Math.sin(Math.PI * x) * q * q * smooth(rr / 1.2)) / rr;
      }
    }
    const wpK = NT / CORNER;
    if (warp > 0) {
      // (for each distance out in the frame, the distance out in the grid: a d + (1 - a) d^3 turned round; past the
      // rounded square, less and less warped toward the corners)
      wpT = new Float64Array(NT + 2);
      for (let i = 0; i <= NT + 1; i++) {
        const s = i / wpK;
        let d = s;
        for (let k = 0; k < 30; k++) { const f = wa * d + (1 - wa) * d * d * d - s, df = wa + 3 * (1 - wa) * d * d; d -= f / df; }
        wpT[i] = s <= 1 ? d : s - (s - d) * (1 - smooth((s - 1) / (CORNER - 1)));
      }
    }
    // frame pixels -> dots (u, v: the dot's column and row; whole numbers at the dots' middles)
    const mapTo = (fx, fy, out, o) => {
      let X = (fx - W / 2) * iP, Y = (fy - H / 2) * iP;
      if (waveOn) {
        const rr = Math.sqrt(X * X + Y * Y), f = (rr - wv0) * wvK;
        if (f >= 0 && f < NT) { const i = f | 0, k = wvT[i] + (wvT[i + 1] - wvT[i]) * (f - i); X *= k; Y *= k; }
      }
      if (warp > 0) {
        // (inside the rounded square through the edges' middles, by the power; toward the corners less and less, so
        // they stay where they are too)
        const a = X / Rx, b = Y / Ry, q = a * a * a * a + b * b * b * b;
        if (q < 2) {
          const rr = Math.sqrt(Math.sqrt(q)), f = rr * wpK, i = f | 0, k = rr > 1e-9 ? (wpT[i] + (wpT[i + 1] - wpT[i]) * (f - i)) / rr : 1 / wa;
          X *= k; Y *= k;
        }
      }
      out[o] = X + ox; out[o + 1] = Y + oy;
    };
    let rowA = new Float64Array(2 * (cw + 1)), rowB = new Float64Array(2 * (cw + 1));
    const fillRow = (row, py) => { const fy = my + (py + 0.5) * ms; for (let px = 0; px <= cw; px++) mapTo(mx + (px + 0.5) * ms, fy, row, 2 * px); };
    const ak = ms * iP, au = (mx + 0.5 * ms - W / 2) * iP + ox, av = (my + 0.5 * ms - H / 2) * iP + oy, iak = 1 / ak;
    const aIn = Math.max(0, 0.5 - 0.5 * ak), aIn2 = aIn * aIn, aOut2 = (0.5 + 0.5 * ak) * (0.5 + 0.5 * ak);
    if (!affine) fillRow(rowA, 0);

    if (preview && (!pvImg || pvImg.width !== cw || pvImg.height !== ch)) pvImg = ctx.createImageData(cw, ch);
    const img = preview ? pvImg : ctx.createImageData(cw, ch), OUT = new Uint32Array(img.data.buffer, img.data.byteOffset, cw * ch);
    let dith = 0, z = 0;
    // an element's color at (u, v), z of the way to its color one place along
    const colorOf = (e, u, v) => {
      const kd = kind[e];
      if (kd === 2) return GROUND;
      let a, b;
      if (kd === 0) { a = colA[e]; b = colB[e]; }
      else {
        const w = ea[e] * u + eb[e] * v + ec[e], f = w * NL + dith, i = f < 0 ? 0 : f > NL ? NL : f | 0;
        a = ramp[rA[e] + i]; b = ramp[rB[e] + i];
      }
      if (z <= 0) return a;
      if (z >= 1) return b;
      return blend2(a, b, z);
    };
    // the gap at the corner of dot (i0, j0) nearest (u, v)
    const gapOf = (i0, j0, fu, fv, u, v) => {
      const gi = fu >= 0 ? i0 : i0 - 1, gj = fv >= 0 ? j0 : j0 - 1;
      return gi >= 0 && gi < gx && gj >= 0 && gj < ny - 1 ? colorOf(ND + gj * gx + gi, u, v) : GROUND;
    };
    for (let py = 0; py < ch; py++) {
      if (!affine) fillRow(rowB, py + 1);
      const drow = (py & 63) << 6, orow = py * cw;
      for (let px = 0; px < cw; px++) {
        let u, v, dux, dvx, duy, dvy;
        if (affine) { u = au + px * ak; v = av + py * ak; dux = ak; dvx = 0; duy = 0; dvy = ak; }
        else { const o = 2 * px; u = rowA[o]; v = rowA[o + 1]; dux = rowA[o + 2] - u; dvx = rowA[o + 3] - v; duy = rowB[o] - u; dvy = rowB[o + 1] - v; }
        dith = DIT[drow | (px & 63)];
        if (flowOn) {
          const f = fKind === 0 ? (u + v) / 2 : fKind === 1 ? v : fKind === 2 ? Math.max(u < ox ? ox - u : u - ox, v < oy ? oy - v : v - oy) : (v - u + nx - 1) / 2;
          const d = fC - f;
          z = smooth((fH + fE - (d < 0 ? -d : d)) / fE);
        }
        // the nearest dot, and how much of the pixel it covers: its distance from the dot's edge over how fast that
        // distance changes across the frame (well inside or well outside it, no need to work that out)
        const i0 = Math.floor(u + 0.5), j0 = Math.floor(v + 0.5), fu = u - i0, fv = v - j0, rq = fu * fu + fv * fv;
        let c1 = 0;
        if (i0 >= 0 && i0 < nx && j0 >= 0 && j0 < ny) {
          let lo2 = aIn2, hi2 = aOut2;
          if (!affine) {
            const L1 = (dux < 0 ? -dux : dux) + (dvx < 0 ? -dvx : dvx) + (duy < 0 ? -duy : duy) + (dvy < 0 ? -dvy : dvy), lo = 0.5 - 0.5 * L1, hi = 0.5 + 0.5 * L1;
            lo2 = lo > 0 ? lo * lo : -1; hi2 = hi * hi;
          }
          if (rq <= lo2) { OUT[orow + px] = colorOf(j0 * nx + i0, u, v); continue; }
          if (rq >= hi2) { OUT[orow + px] = gapOf(i0, j0, fu, fv, u, v); continue; } // (the next dot is further still)
          const r0 = Math.sqrt(rq);
          if (affine) c1 = 0.5 - (r0 - 0.5) * iak;
          else {
            const nu = r0 > 1e-9 ? fu / r0 : 1, nv = r0 > 1e-9 ? fv / r0 : 0, sx = nu * dux + nv * dvx, sy = nu * duy + nv * dvy;
            c1 = 0.5 - (r0 - 0.5) / Math.sqrt(sx * sx + sy * sy + 1e-18);
          }
          c1 = c1 < 0 ? 0 : c1 > 1 ? 1 : c1;
          if (c1 >= 1) { OUT[orow + px] = colorOf(j0 * nx + i0, u, v); continue; }
        }
        // the dot it may touch next, and the gap
        let i2 = i0, j2 = j0;
        if ((fu < 0 ? -fu : fu) >= (fv < 0 ? -fv : fv)) i2 += fu >= 0 ? 1 : -1; else j2 += fv >= 0 ? 1 : -1;
        let c2 = 0;
        if (i2 >= 0 && i2 < nx && j2 >= 0 && j2 < ny) {
          const qu = u - i2, qv = v - j2, r2 = Math.sqrt(qu * qu + qv * qv);
          if (affine) c2 = 0.5 - (r2 - 0.5) * iak;
          else { const nu = qu / r2, nv = qv / r2, sx = nu * dux + nv * dvx, sy = nu * duy + nv * dvy; c2 = 0.5 - (r2 - 0.5) / Math.sqrt(sx * sx + sy * sy + 1e-18); }
          c2 = c2 < 0 ? 0 : c2 > 1 ? 1 : c2;
        }
        const gcol = gapOf(i0, j0, fu, fv, u, v);
        if (c1 <= 0 && c2 <= 0) { OUT[orow + px] = gcol; continue; }
        const s = c1 + c2 > 1 ? 1 / (c1 + c2) : 1, k1 = c1 * s, k2 = c2 * s;
        OUT[orow + px] = over3(gcol, k1 > 0 ? colorOf(j0 * nx + i0, u, v) : 0, k1, k2 > 0 ? colorOf(j2 * nx + i2, u, v) : 0, k2);
      }
      if (!affine) { const tmp = rowA; rowA = rowB; rowB = tmp; }
    }
    ctx.putImageData(img, 0, 0);
    const name = P.layout === 'ribbons' ? 'ribbons' : P.layout === 'burst' ? 'a burst' : 'a mosaic';
    return { status: `${nx} × ${ny} dots, ${name}` };
  }
  // two colors, t of the way from a to b
  function blend2(a, b, t) {
    const ra = a & 255, ga = (a >>> 8) & 255, ba = (a >>> 16) & 255, xa = a >>> 24, rb = b & 255, gb = (b >>> 8) & 255, bb = (b >>> 16) & 255, xb = b >>> 24;
    return ((((xa + (xb - xa) * t + 0.5) | 0) << 24) | (((ba + (bb - ba) * t + 0.5) | 0) << 16) | (((ga + (gb - ga) * t + 0.5) | 0) << 8) | ((ra + (rb - ra) * t + 0.5) | 0)) >>> 0;
  }
  // a pixel the edge of one dot or two crosses: the dots' colors over the gap's, by how much of it each covers (on a
  // see-through ground, the dots' own colors, as much there as they cover)
  const AS = LE ? 24 : 0; // (where the alpha sits in a pixel)
  function over3(g, a, ka, b, kb) {
    const kg = 1 - ka - kb;
    let out = 0;
    for (let sh = 0; sh < 32; sh += 8) {
      let v;
      if (g === 0) v = sh === AS ? 255 * (ka + kb) : (((a >>> sh) & 255) * ka + ((b >>> sh) & 255) * kb) / (ka + kb);
      else v = ((g >>> sh) & 255) * kg + ((a >>> sh) & 255) * ka + ((b >>> sh) & 255) * kb;
      out |= ((v + 0.5) | 0) << sh;
    }
    return out >>> 0;
  }

  // New variation: one of the looks the style is made for, varied (the colors and the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand(), pick = (arr) => arr[Math.floor(rand() * arr.length)];
    const looks = [['mosaic', 42], ['ribbons', 33], ['burst', 25]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    if (look === 'mosaic') {
      const mirror = pick(['across', 'across', 'across', 'across', 'both', 'off']);
      return { layout: 'mosaic', dots: pick([9, 11, 11, 11, 13, 13, 15]), size: r(88, 94), mirror, warp: rand() < 0.15 ? r(25, 55) : 0, paths: r(30, 80), overlap: r(40, 75), gaps: rand() < 0.85 ? 100 : r(70, 95) };
    }
    if (look === 'ribbons') {
      const mirror = pick(['off', 'off', 'off', 'across', 'across']);
      return { layout: 'ribbons', dots: pick([9, 11, 11, 11, 13, 15]), size: r(88, 94), mirror, warp: rand() < 0.15 ? r(25, 55) : 0, blend: rand() < 0.75 ? r(75, 100) : r(0, 40), gaps: 100 };
    }
    return { layout: 'burst', dots: pick([6, 8, 8, 8, 10, 10, 12]), size: r(90, 96), warp: r(72, 92), blend: rand() < 0.6 ? 0 : r(30, 100), gaps: 100 };
  }

  PL.tools.register({
    id: 'dots',
    name: 'Dots',
    kind: 'Pop art',
    tagline: 'A grid of dots, the gaps filled in',
    about: 'A grid of touching dots with the gaps between them filled in: a mirrored mosaic of inks laid over one another, dark paths winding through it, or the dots joined into diagonal ribbons that run from one color into the next, or ribbons bursting out from the middle, the dots drawn small there and large toward the edges. In the animation a ripple swells the dots or a soft band of color runs across, in a seamless loop.',
    raster: true,
    inks: {
      min: 2, max: 16, roles, fit, spec, add, generate,
      span: (n) => n, // Invert turns the colors round: the last ink takes the ground, the ground the first ink
      hint: 'The inks (the first: the paths, a burst\'s middle ribbon), then the ground.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How fast it moves (2: twice as fast; 0: still)',
    defaults: {
      palette: 'Primary', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 120 }, // a 5 s loop
      output: { ratio: '1:1' },
      fx: { grainOn: true, grainBlend: 'softlight', grain: 14, grainSize: 1, grainSpecks: 0, grainRough: 0, vignette: 0 }, // (a fine paper grain)
    },
    stillGrain: true, // print grain sits in the paper: it holds still while the dots move
    paint,
    randomize,
    _K: K,
    _plan: plan,
  });
})();
