/* ==========================================================================
   tools/wave.js — Wave: rows of pointed leaves flowing in waves, thick in some
   patches and thin in others (vector shapes).

   1. Rows: Rows (how many across the frame's short side), each a run of
      pointed leaves end to end with a small gap between them (Length, Gaps,
      Variety: how much the leaves differ from one to the next).
   2. Waves: the rows rise and fall together in a long wave (Height,
      Wavelength, Slant: which way its crests lean), with a second one
      crossing it (Cross).
   3. Patches: the leaves are thick in some patches of the page and thin in
      others (Thickness: the thickest, as a share of the row spacing;
      Thinnest: the thinnest, as a share of the thickest; Size of the
      patches; Contrast: how sharp their edges are; Balance: how much of the
      page is thick). A leaf crossing a patch's edge grows thick at one end,
      like a blade.
   4. Shape: Tips (round to needle-sharp), Skew (fuller toward one end), Lean
      (fuller above or below its row).
   5. Colors: the ground and the leaves' ink; with three or four inks the
      leaves take them by patch, by row or in patches of their own (Colors).
   6. Animation (Motion): Flow: the leaves glide along their rows, each into
      the place of the next, swelling and thinning as they pass through the
      patches, while the waves roll on. Swell: the waves roll through the
      rows, rising higher and settling again. Shift (the default): the thick
      and thin patches shift over the page as the leaves drift along.
      Amount: how much (how far they glide, roll and shift); Speed: how many
      times a loop. Seamless; each loop starts from the still frame.
   7. New variation picks one of the looks the style is made for and varies it.
   Sizes go with the frame's short side, so another frame shape keeps the
   same rows.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);
  const smooth = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

  /* ---- colors ------------------------------------------------------------------------ */
  // The ground, then the leaves' inks. The first preset is the one the style opens on.
  const PALETTES = [
    { name: 'Ocean', colors: ['#0F2B3D', '#86CBE6'] },
    { name: 'Taupe', colors: ['#B0A898', '#3B372E'] },
    { name: 'Sand', colors: ['#EADFCB', '#2E2922'] },
    { name: 'Paper', colors: ['#F3EFE6', '#1D1C1A'] },
    { name: 'Night', colors: ['#1B1D22', '#E6DFCF'] },
    { name: 'Sage', colors: ['#B8C1A6', '#2E3A2B'] },
    { name: 'Clay', colors: ['#D8A487', '#3B1F17'] },
    { name: 'Blush', colors: ['#F3D9DA', '#7B2D3B'] },
    { name: 'Mustard', colors: ['#E7B63F', '#2A2317'] },
    { name: 'Riso', colors: ['#F4EFE4', '#E5492F', '#2B64C9', '#F1A900'] },
  ];
  const roles = (n) => (n <= 2 ? ['Ground', 'Leaves'].slice(0, Math.max(1, n)) : ['Ground', ...Array.from({ length: n - 1 }, (_, i) => 'Ink ' + (i + 1))]);
  const spec = (n) => ({ ramp: Math.max(1, n - 1), accents: 0 });
  const isLight = (hex) => PL.color.luminance(hex) > 0.35;

  // "New colors": a soft, muted ground and a deep ink of its hue (now and then a dark ground and a pale ink, or a
  // bright ground); with more inks, more of them round the wheel
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), kind = rng.pick(['muted', 'muted', 'muted', 'dark', 'bright']);
    const ground = kind === 'dark' ? C.lch(rng.float(0.12, 0.2), rng.float(0.01, 0.05), h) : kind === 'bright' ? C.lch(rng.float(0.66, 0.8), rng.float(0.12, 0.2), h) : C.lch(rng.float(0.68, 0.9), rng.float(0.02, 0.07), h);
    const out = [ground];
    for (let i = 1; i < n; i++) {
      const hi = h + (i - 1) * rng.float(80, 140) + rng.float(-12, 12);
      out.push(kind === 'dark' ? C.lch(rng.float(0.84, 0.94), rng.float(0.02, 0.08), hi) : i === 1 ? C.lch(rng.float(0.16, 0.26), rng.float(0.02, 0.06), hi) : C.lch(rng.float(0.42, 0.56), rng.float(0.12, 0.2), hi));
    }
    return out;
  }
  // + adds an ink round the wheel from the last one
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (c.length < 2) return fit(c, 2);
    const a = C.hexToLch(c[c.length - 1]);
    c.push(isLight(c[0]) ? C.lch(0.5, Math.max(0.12, a[1]), a[2] + 110) : C.lch(0.82, Math.max(0.1, a[1]), a[2] + 110));
    return c;
  }
  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(C.mix(c[0], isLight(c[0]) ? '#000000' : '#FFFFFF', 0.8));
    if (c.length > n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const PARAMS = [
    S('Rows', 'rows', 'Rows', 8, 120, 48, { hint: 'How many rows of leaves fit across the frame\'s short side' }),
    S('Rows', 'length', 'Length', 20, 300, 100, { unit: '%', hint: 'How long the leaves are' }),
    S('Rows', 'gaps', 'Gaps', 0, 400, 100, { unit: '%', hint: 'How far apart the leaves are along their rows' }),
    S('Rows', 'variety', 'Variety', 0, 100, 35, { unit: '%', hint: 'How much the leaves differ in length (and a little in thickness) from one to the next' }),
    S('Waves', 'height', 'Height', 0, 500, 100, { unit: '%', hint: 'How high the waves rise (0: the rows run straight)' }),
    S('Waves', 'wavelength', 'Wavelength', 10, 200, 48, { unit: '%', hint: 'How long the waves are, as a share of the frame\'s short side' }),
    S('Waves', 'slant', 'Slant', -80, 80, 27, { unit: '°', hint: 'Which way the waves\' crests lean (0°: straight up the page)' }),
    S('Waves', 'cross', 'Cross', 0, 100, 0, { unit: '%', hint: 'How strong a second wave crossing the first is (0: none)' }),
    S('Patches', 'thick', 'Thickness', 5, 100, 78, { unit: '%', hint: 'How thick the thickest leaves are, as a share of the row spacing' }),
    S('Patches', 'thin', 'Thinnest', 0, 100, 13, { unit: '%', hint: 'How thick the thinnest leaves are, as a share of the thickest (100 %: all the same)' }),
    S('Patches', 'size', 'Size', 20, 300, 100, { unit: '%', hint: 'How big the thick and thin patches are' }),
    S('Patches', 'contrast', 'Contrast', 0, 100, 70, { unit: '%', hint: 'How sharp the patches\' edges are (0: the leaves thicken and thin out slowly)' }),
    S('Patches', 'balance', 'Balance', 0, 100, 50, { unit: '%', hint: 'How much of the page is thick (0: all thin, 100: all thick)' }),
    S('Shape', 'tips', 'Tips', 0, 100, 50, { unit: '%', hint: 'How sharp the leaves\' tips are, from round to needle-sharp' }),
    S('Shape', 'skew', 'Skew', 0, 100, 25, { unit: '%', hint: 'How lopsided the leaves are: fuller toward one end' }),
    S('Shape', 'lean', 'Lean', 0, 100, 20, { unit: '%', hint: 'How much fuller the leaves are on one side of their row than on the other' }),
    seg('Color', 'tint', 'Colors', 'one', [['one', 'One ink'], ['patches', 'Patches'], ['rows', 'Rows'], ['mixed', 'Mixed']], {
      hint: 'With three or four inks: all the leaves in the first ink, the thick and thin patches each their own, the rows taking the inks in turn, or patches of their own' }),
    seg('Movement', 'motion', 'Mode', 'shift', [['flow', 'Flow'], ['swell', 'Swell'], ['shift', 'Shift']], {
      hint: 'How it moves in the animation: the leaves glide along their rows as the waves roll on (Flow), the waves roll through the rows, rising higher and settling again (Swell), or the thick and thin patches shift over the page as the leaves drift along (Shift)' }),
    S('Movement', 'amount', 'Amount', 0, 300, 100, { unit: '%', hint: 'How much it moves: how far the leaves glide, how far and how high the waves roll, how far the patches shift (0: still)' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { hint: 'How many times a loop it all goes by (1: slowest)' }),
  ];

  /* ---- constants (lengths in the frame's short side unless noted) ------------------------- */
  const K = {
    leaf: 4.05,       // a leaf at 100 % Length: this many row spacings long (on average) ...
    gap: 0.48,        // ... and this far from the next one at 100 % Gaps (in row spacings)
    vary: [1.66, 0.34, 0.4], // at 100 % Variety the leaves' lengths vary up to this share either way (none shorter
                      // than a quarter), their gaps this much, and they are up to this much thinner
    amp: 0.0113,      // the wave's height at 100 % Height (of the short side) ...
    ripple: 0.25,     // ... and at most this many row spacings of squeeze between two rows (they never cross)
    cross: [0.65, 0.55, 1.6], // the crossing wave at 100 % Cross: this high (x the first), its wavelength this many
                      // to this many times the first's
    patch: 1.85,      // the patches' noise: this many units across the short side at 100 % Size ...
    oct: 0.32,        // ... with a finer octave this strong, cut (at 50 % Balance) a little above its middle
    cut: 0.03,
    soft: [0.03, 0.45], // their edges' softness (in noise units) at 100 % and 0 % Contrast
    lean: 0.32,       // at 100 % Lean a leaf's fuller side holds up to 0.5 + this of its thickness
    skew: 0.3,        // at 100 % Skew its fullest point lies up to this far from its middle (of its length)
    tips: [0.42, 1, 2.2], // the profile's power at 0, 50 and 100 % Tips (1: a parabola)
    flow: [3, 1],     // at 100 % Amount, Flow: the leaves glide this many places a loop, the waves roll this many
                      // wavelengths (x Speed)
    swell: [2, 0.8],  // ... Swell: the waves roll this many wavelengths a loop and rise up to this much higher mid-loop
    shift: [1.2, 2],  // ... Shift: the patches' noise travels round a circle this big (noise units), the leaves glide
                      // this many places a loop
    least: 0.0002,    // leaves thinner than this (of the short side) are left out
  };

  /* ---- the page's layout (cached): its waves and its patches --------------------------------- */
  const memo = { key: '', P: null };
  function setup(seed, p) {
    const key = [seed, ...['rows', 'length', 'gaps', 'variety', 'height', 'wavelength', 'slant', 'cross', 'size', 'contrast', 'balance'].map((k) => num(p, k, -1))].join('|');
    if (memo.key === key) return memo.P;
    const R = PL.rng.create((Math.imul(seed | 0, 0x9e3779b1) ^ 0x57415645) >>> 0), r = R.float;
    const rows = clamp(Math.round(num(p, 'rows', 48)), 2, 400), hs = 1 / rows;
    // the waves: the first along Slant, the crossing one at a good angle from it, a shorter or longer one
    const lam = clamp(num(p, 'wavelength', 48), 2, 1000) / 100, sl = clamp(num(p, 'slant', 27), -89, 89) * DEG;
    const k1 = TAU / lam, a2 = sl + (R.chance(0.5) ? 1 : -1) * r(55, 115) * DEG, l2 = lam * r(K.cross[1], K.cross[2]), k2 = TAU / l2;
    let A1 = K.amp * clamp(num(p, 'height', 100), 0, 2000) / 100, A2 = A1 * K.cross[0] * clamp01(num(p, 'cross', 0) / 100);
    // (the rows squeeze together where a wave rises up the page; they never get closer than a share of their spacing)
    const squeeze = A1 * k1 * Math.abs(Math.sin(sl)) + A2 * k2 * Math.abs(Math.sin(a2)), most = (1 - K.ripple) * 1;
    if (squeeze > most) { A1 *= most / squeeze; A2 *= most / squeeze; }
    const room = most / Math.max(1e-9, A1 * k1 * Math.abs(Math.sin(sl)) + A2 * k2 * Math.abs(Math.sin(a2))); // (Swell may lift them this many times)
    const W1 = { A: A1, kx: k1 * Math.cos(sl), ky: k1 * Math.sin(sl), ph: r(0, TAU) }, W2 = { A: A2, kx: k2 * Math.cos(a2), ky: k2 * Math.sin(a2), ph: r(0, TAU) };
    // the leaves along a row: Length and Gaps in row spacings, Variety how much they vary
    const len = (K.leaf * clamp(num(p, 'length', 100), 1, 1000)) / 100, gap = (K.gap * clamp(num(p, 'gaps', 100), 0, 2000)) / 100, vary = clamp01(num(p, 'variety', 35) / 100);
    // the patches: noise, cut at Balance, soft or sharp
    const f = K.patch / (clamp(num(p, 'size', 100), 5, 2000) / 100), noise = PL.noise.get((seed ^ 0x1f2e3d4c) >>> 0);
    const soft = K.soft[0] + (K.soft[1] - K.soft[0]) * (1 - clamp01(num(p, 'contrast', 70) / 100)), cut = K.cut - 0.62 * (clamp01(num(p, 'balance', 50) / 100) - 0.5) * 2;
    const P = { seed: seed | 0, rows, hs, W1, W2, room, len, gap, vary, f, noise, soft, cut, nz: r(0, 40), nw: r(0, 40), cz: r(0, 40), cw: r(0, 40), salt: (seed * 7919) | 0 };
    memo.key = key; memo.P = P;
    return P;
  }

  // the row's slots: [start, end] of each leaf from the k-th on, in short sides along the row (the row's own
  // first leaf starts a little before 0, each row by its own amount, and the rest follow on both ways)
  function slots(P, j, x0, x1) {
    const L = P.len * P.hs, G = P.gap * P.hs, v = P.vary;
    const lenOf = (k) => L * Math.max(0.25, 1 + v * K.vary[0] * (2 * hash(P.salt, j, k, 1) - 1));
    const gapOf = (k) => G * (1 + v * K.vary[1] * (2 * hash(P.salt, j, k, 2) - 1));
    let a = -hash(P.salt, j, 0, 3) * (L + G), k = 0;
    // walk to the first leaf reaching x0 (forward or back)
    if (a > x0) { while (a > x0) { k--; a -= gapOf(k) + lenOf(k); } } else { while (a + lenOf(k) + gapOf(k) < x0) { a += lenOf(k) + gapOf(k); k++; } }
    const out = [];
    for (; a < x1; k++) { const l = lenOf(k); out.push(k, a, a + l); a += l + gapOf(k); }
    out.push(k, a, a + lenOf(k)); // (one more: a gliding leaf takes the next one's place)
    return out;
  }

  /* ---- build ------------------------------------------------------------------------------ */
  function build({ W, H, seed, p, colors, t = 0, anim, region }) {
    const R = region || { x0: 0, y0: 0, x1: W, y1: H };
    const n = colors.length >= 2 ? colors.length : 2, cols = colors.length >= 2 ? colors : fit(colors, 2);
    const Sh = Math.min(W, H), cx = W / 2, cy = H / 2;
    const P = setup(seed | 0, p), hs = P.hs;
    const scene = new PL.Scene(W, H, cols[0], 0);
    const tint = n > 2 ? (p.tint === 'patches' || p.tint === 'rows' || p.tint === 'mixed' ? p.tint : 'one') : 'one';
    const layers = [];
    for (let i = 1; i < n; i++) layers.push(scene.layer('leaves' + i, cols[i], n > 2 ? 'Leaves ' + i : 'Leaves', i));

    // the motion (each loop starts from the still frame)
    const tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0;
    const speed = clamp(Math.round(num(p, 'speed', 1)), 1, 6), mode = p.motion === 'flow' || p.motion === 'swell' ? p.motion : 'shift';
    const amt = clamp(num(p, 'amount', 100), 0, 300) / 100, k = amount > 0 && amt > 0 ? Math.max(1, Math.round(speed * amount)) : 0;
    const whole = (v) => Math.max(1, Math.round(v * amt)) * k; // (whole places or wavelengths a loop, so it loops)
    // the leaves glide on into the next one's place (each between two places, gf of the way): in Flow and, slower, in
    // Shift
    const places = !k || mode === 'swell' ? 0 : whole(mode === 'flow' ? K.flow[0] : K.shift[1]), glide = places * tt, gf = glide - Math.floor(glide);
    // the waves roll on (Flow, Swell), Swell's rising higher mid-loop (never so high the rows touch); the patches travel
    // round a circle in the noise (Shift)
    const rolls = !k || mode === 'shift' ? 0 : whole(mode === 'flow' ? K.flow[1] : K.swell[0]), roll = TAU * rolls * tt;
    const lift = mode === 'swell' && k ? 1 + Math.min(K.swell[1] * amt, Math.max(0, P.room - 1)) * (1 - Math.cos(TAU * k * tt)) / 2 : 1;
    const sw = mode === 'shift' && k ? K.shift[0] * amt : 0, sa = TAU * k * tt;
    const W1 = P.W1, W2 = P.W2, A1 = W1.A * lift, A2 = W2.A * lift;
    const D = (x, y) => A1 * Math.sin(W1.kx * x + W1.ky * y + W1.ph - roll) + A2 * Math.sin(W2.kx * x + W2.ky * y + W2.ph + roll);
    const Dx = (x, y) => A1 * W1.kx * Math.cos(W1.kx * x + W1.ky * y + W1.ph - roll) + A2 * W2.kx * Math.cos(W2.kx * x + W2.ky * y + W2.ph + roll);
    const nz = P.nz + (sw ? sw * Math.cos(sa) - sw : 0), nw = P.nw + (sw ? sw * Math.sin(sa) : 0);
    const thick = (clamp(num(p, 'thick', 78), 0, 400) / 100) * hs, thin = clamp01(num(p, 'thin', 13) / 100);
    // how thick the page is here: 0 (a thin patch) to 1 (a thick one)
    const field = (x, y) => {
      const v = P.noise.noise4(x * P.f, y * P.f, nz, nw) + K.oct * P.noise.noise4(x * P.f * 2.3 + 17, y * P.f * 2.3 - 9, nz + 5, nw + 3);
      return smooth((v - P.cut + P.soft) / (2 * P.soft));
    };
    // the leaves' shape: the profile's power (Tips), lopsidedness (Skew), lean (Lean)
    const tp = clamp01(num(p, 'tips', 50) / 100), pw = tp < 0.5 ? K.tips[0] + (K.tips[1] - K.tips[0]) * (tp / 0.5) : K.tips[1] + (K.tips[2] - K.tips[1]) * ((tp - 0.5) / 0.5);
    const skew = clamp01(num(p, 'skew', 25) / 100) * K.skew, lean = clamp01(num(p, 'lean', 20) / 100) * K.lean, tv = P.vary * K.vary[2];
    // a slot's own make: where its fullest point is, which side is fuller, how much thicker or thinner it is
    const make = (j, kk) => [0.5 + skew * (2 * hash(P.salt, j, kk, 4) - 1), lean * (2 * hash(P.salt, j, kk, 5) - 1), 1 - tv * hash(P.salt, j, kk, 6)];

    // the region in short sides from the frame's middle, with room for the waves and the thickest leaves
    const X0 = (R.x0 - cx) / Sh, X1 = (R.x1 - cx) / Sh, Y0 = (R.y0 - cy) / Sh, Y1 = (R.y1 - cy) / Sh;
    const reach = Math.abs(A1) + Math.abs(A2) + thick, j0 = Math.floor((Y0 - reach) / hs) - 1, j1 = Math.ceil((Y1 + reach) / hs) + 1;
    const leastT = K.least, mx = 2 * thick + 0.01, nPts = clamp(Math.ceil(2.6 * Math.sqrt(thick * Sh)) + 4, 10, 40);
    let count = 0;
    const top = [], bot = [], XS = new Float64Array(nPts + 1), YC = new Float64Array(nPts + 1), MS = new Float64Array(nPts + 1);
    for (let j = j0; j <= j1; j++) {
      const y0 = (j + 0.5) * hs; // the row's line, before the waves
      const S2 = slots(P, j, X0 - mx - P.len * hs * 1.5, X1 + mx);
      for (let q = 0; q + 3 < S2.length; q += 3) {
        // the leaf between slot q and the next (Flow: gf of the way there)
        const kk = S2[q], ka = S2[q + 1], kb = S2[q + 2], na = S2[q + 4], nb = S2[q + 5];
        let a = ka, b = kb, m0 = make(j, kk);
        if (gf > 0) {
          a = ka + (na - ka) * gf; b = kb + (nb - kb) * gf;
          const m1 = make(j, kk + 1);
          m0 = [m0[0] + (m1[0] - m0[0]) * gf, m0[1] + (m1[1] - m0[1]) * gf, m0[2] + (m1[2] - m0[2]) * gf];
        }
        if (b < X0 - mx || a > X1 + mx) continue;
        // the leaf's points: denser toward its tips, as many as keep its edges smooth to a quarter pixel
        const N = nPts, up = m0[0], ls = m0[1], tk = m0[2];
        top.length = 0; bot.length = 0;
        // (how thick the page is along the leaf, smoothed a little along it: a big leaf crossing a sharp patch edge
        // swells smoothly instead of stepping)
        for (let q2 = 0; q2 <= N; q2++) {
          const u = (1 - Math.cos((Math.PI * q2) / N)) / 2, x = a + (b - a) * u, yc = y0 + D(x, y0);
          XS[q2] = x; YC[q2] = yc; MS[q2] = field(x, yc);
        }
        for (let pass = 0; pass < 2; pass++) {
          let prev = MS[0];
          for (let q2 = 1; q2 < N; q2++) { const cur = MS[q2]; MS[q2] = 0.25 * prev + 0.5 * cur + 0.25 * MS[q2 + 1]; prev = cur; }
        }
        let full = 0, ymin = Infinity, ymax = -Infinity;
        const mid = MS[N >> 1];
        for (let q2 = 0; q2 <= N; q2++) {
          const u = (1 - Math.cos((Math.PI * q2) / N)) / 2, x = XS[q2], yc = YC[q2];
          const sl = Dx(x, y0), nl = 1 / Math.sqrt(1 + sl * sl);
          const v = u < up ? (0.5 * u) / up : 0.5 + (0.5 * (u - up)) / (1 - up), prof = Math.pow(Math.max(0, 4 * v * (1 - v)), pw);
          const T = thick * tk * (thin + (1 - thin) * MS[q2]) * prof;
          if (T > full) full = T;
          const tt0 = T * (0.5 + ls), tb0 = T * (0.5 - ls);
          // (along the row's normal: above, then below)
          top.push(cx + (x + sl * nl * tt0) * Sh, cy + (yc - nl * tt0) * Sh);
          bot.push(cx + (x - sl * nl * tb0) * Sh, cy + (yc + nl * tb0) * Sh);
          if (yc - tt0 < ymin) ymin = yc - tt0;
          if (yc + tb0 > ymax) ymax = yc + tb0;
        }
        if (full < leastT || ymax < Y0 - 0.002 || ymin > Y1 + 0.002) continue;
        // the outline: along the top from the left tip, back along the bottom (clockwise on screen)
        const pts = top.slice();
        for (let s = N - 1; s >= 1; s--) pts.push(bot[2 * s], bot[2 * s + 1]);
        let ink = 0;
        if (tint === 'patches') ink = Math.min(n - 2, Math.floor((1 - mid) * (n - 1) * 0.999));
        else if (tint === 'rows') ink = ((j % (n - 1)) + (n - 1)) % (n - 1);
        else if (tint === 'mixed') {
          const xm = (a + b) / 2, v = 0.5 + 0.5 * P.noise.noise4(xm * 3.1 + 40, (y0 + D(xm, y0)) * 3.1 - 25, P.cz, P.cw);
          ink = Math.min(n - 2, Math.floor(clamp01((v - 0.2) / 0.6) * (n - 1)));
        }
        PL.Scene.poly(layers[ink], pts);
        count++;
      }
    }
    scene.status = `${P.rows} rows, ${count.toLocaleString('en-US')} leaves`;
    return scene;
  }

  // New variation: one of the looks the style is made for, varied (the colors and the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand(), some = (q) => rand() < q;
    const looks = [['flowing', 40], ['fine', 14], ['bold', 14], ['stormy', 12], ['needles', 10], ['pebbles', 10]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    const P = {
      rows: r(38, 60), length: r(75, 130), gaps: r(70, 140), variety: r(20, 50),
      height: r(60, 170), wavelength: r(32, 75), slant: r(-60, 60), cross: some(0.35) ? r(15, 60) : 0,
      thick: r(65, 90), thin: r(5, 20), size: r(70, 150), contrast: r(45, 90), balance: r(35, 65),
      tips: r(38, 65), skew: r(10, 45), lean: r(5, 40),
    };
    if (look === 'fine') Object.assign(P, { rows: r(70, 110), length: r(80, 140), thick: r(60, 85) });
    else if (look === 'bold') Object.assign(P, { rows: r(16, 30), length: r(70, 120), gaps: r(60, 110), thick: r(72, 92), height: r(40, 120) });
    else if (look === 'stormy') Object.assign(P, { height: r(230, 420), wavelength: r(26, 48), cross: r(30, 80), slant: r(-70, 70) });
    else if (look === 'needles') Object.assign(P, { tips: r(80, 100), thin: r(3, 10), length: r(120, 220), contrast: r(65, 95), skew: r(30, 70) });
    else if (look === 'pebbles') Object.assign(P, { tips: r(0, 22), length: r(28, 55), gaps: r(80, 180), thick: r(70, 92), lean: r(0, 20), skew: r(0, 25) });
    return P;
  }

  PL.tools.register({
    id: 'wave',
    name: 'Wave',
    kind: 'Pop art',
    tagline: 'Rows of leaves flowing in waves',
    about: 'Rows of pointed leaves, end to end, rising and falling together in long waves: thick and close in some patches of the page and drawn out into fine slivers in others, a leaf crossing from one to the other growing thick at one end like a blade. In the animation the leaves glide along their rows as the waves roll on, the waves swell through them, or the thick and thin patches shift over the page, in a seamless loop.',
    inks: {
      min: 2, max: 4, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the leaves
      rotateFrom: 1, // Rotate turns the leaves' inks round (the ground stays)
      hint: 'The ground, then the leaves\' ink (with three or four inks and Colors: Patches, Rows or Mixed, the leaves take them in turn).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How much and how often it moves (0: still)',
    defaults: {
      palette: 'Ocean', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      output: { ratio: '1:1' },
      fx: {},
    },
    build,
    randomize,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    _K: K,
    _setup: setup,
  });
})();
