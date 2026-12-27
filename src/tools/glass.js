/* ==========================================================================
   tools/glass.js — Glass: panes of glass catching a moving light (pixel
   texture: PNG, video).

   1. Panes: fanned out from a point like the blades of a fan (Fan), or set
      round it in rings (Rings). Origin puts the point at a corner of the
      frame, or anywhere with Across and Down (Custom: in the middle, or
      well outside the frame). Panes sets how many show in the frame, Spread
      how much of it they fill (the rest is plain glass), Variety how much
      they differ.
   2. Light: every pane is lit by soft waves of light running along it (Wave
      length), each pane's a little behind the last's (Stagger), so the light
      breaks at every edge. Contrast sets how far it swings between the
      darkest ink and the lightest, Brightness lifts or lowers it all.
   3. Edges: every edge shows as a line catching the light (Line): light
      where the light grows brighter going on along the panes, dark where it
      fades. The panes glow along their edges (Glow), and each can cast a
      soft shadow on the next (Shadow; Softness: how soft the lines are and
      how far the glows and shadows spread).
   4. Colors: a ramp from the deepest shadow to the brightest light; the
      light picks its color along it, smoothly.
   5. Animation (Motion): Flow: the light runs along the panes, in toward the
      point or out (Rings: round it). Sweep: each pane's light holds still
      while a broad light turns across the panes, lighting them up one after
      another (Rings: in or out across them). Speed: how many waves pass in a
      loop. Seamless, and moving from the first frame.
   6. New variation picks one of the looks the style is made for (a fan from
      a corner, a fan from an edge, a sunburst, arcs with deep shadows,
      ripples) and varies it.
   Sizes go with the frame's short side, so another frame shape keeps the
   same picture.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);

  /* ---- colors ------------------------------------------------------------------------ */
  // A ramp from the deepest shadow to the brightest light.
  const PALETTES = [
    { name: 'Rose', colors: ['#1A050F', '#5A1634', '#AC3A68', '#ED7A9E', '#FFC2D3', '#FFF1F5'] },
    { name: 'Cobalt', colors: ['#000C1B', '#023381', '#135BC8', '#2788F5', '#5AABF9', '#95CFFC', '#CDEBFF'] },
    { name: 'Crimson', colors: ['#250007', '#4F030F', '#8A0318', '#C7001F', '#E61F43', '#FF2A56'] },
    { name: 'Amber', colors: ['#140800', '#4A2200', '#8F4A00', '#D27F00', '#F6B13A', '#FFE3A8'] },
    { name: 'Emerald', colors: ['#00140D', '#003A27', '#00704A', '#13A872', '#6BDDAF', '#D5FBEA'] },
    { name: 'Violet', colors: ['#0C0418', '#2A0D5C', '#5523B2', '#8A5BEE', '#C0A4FF', '#EFE7FF'] },
    { name: 'Aqua', colors: ['#001312', '#003D43', '#007A84', '#17BAC2', '#86ECEC', '#E2FFFD'] },
    { name: 'Sunset', colors: ['#12041C', '#4A1150', '#A12857', '#EC623C', '#FFB24A', '#FFE9B4'] },
    { name: 'Smoke', colors: ['#060606', '#1F1F1F', '#4A4A4A', '#8C8C8C', '#CFCFCF', '#F8F8F8'] },
  ];
  const roles = (n) => (n <= 2 ? ['Shadow', 'Light'].slice(0, Math.max(1, n)) : ['Shadow', ...Array.from({ length: n - 2 }, (_, i) => 'Tone ' + (i + 1)), 'Light']);
  const spec = (n) => ({ ramp: n, accents: 0 });

  // "New colors": a ramp of one hue (now and then turning toward another) from a deep shadow through strong
  // middle tones to a pale light.
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), turn = rng.chance(0.3) ? rng.float(40, 90) * rng.sign() : rng.float(-15, 15);
    const peak = rng.float(0.13, 0.21), out = [];
    for (let i = 0; i < n; i++) {
      const f = n > 1 ? i / (n - 1) : 0;
      out.push(C.lch(0.08 + 0.88 * Math.pow(f, 0.85), 0.015 + peak * Math.pow(Math.sin(Math.PI * Math.min(1, f * 1.1)), 0.8), h + turn * f));
    }
    return out;
  }
  // + adds a tone halfway between the two neighbouring inks furthest apart
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (c.length < 2) return fit(c, 2);
    let at = 1, best = -1;
    for (let i = 1; i < c.length; i++) {
      const a = C.hexToOklab(c[i - 1]), b = C.hexToOklab(c[i]), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d > best) { best = d; at = i; }
    }
    c.splice(at, 0, C.mix(c[at - 1], c[at], 0.5));
    return c;
  }
  // n colors whatever came in: fewer read off the same ramp at n evenly spaced points, more filled in between
  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(C.mix(c[0], C.luminance(c[0]) > 0.35 ? '#000000' : '#FFFFFF', 0.85));
    if (c.length > n) return C.ramp(c, n);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const fanOf = (p) => p.shape !== 'rings';
  const custom = (p) => p.origin === 'custom';
  // where the point the panes go round is, as shares of the frame across and down: a corner, or Across and Down
  const CORNERS = { tl: [0, 0], tr: [1, 0], bl: [0, 1], br: [1, 1] };
  const origin = (p) => CORNERS[p.origin] || (p.origin === 'custom' ? [num(p, 'across', 0) / 100, num(p, 'down', 100) / 100] : CORNERS.bl);
  // the motion runs in toward the point or out (a fan's Flow, the rings' Sweep), or round it (the others)
  const radial = (p) => fanOf(p) === (p.motion !== 'sweep');
  const PARAMS = [
    seg('Panes', 'shape', 'Shape', 'fan', [['fan', 'Fan'], ['rings', 'Rings']], { hint: 'Panes fanned out from a point like a fan\'s blades, or set round it in rings' }),
    { section: 'Panes', key: 'origin', label: 'Origin', type: 'select', def: 'bl', hint: 'Where the fan or the rings start: a corner of the frame, or anywhere you like (Custom: Across and Down)',
      options: [{ value: 'tl', label: 'Top left' }, { value: 'tr', label: 'Top right' }, { value: 'bl', label: 'Bottom left' }, { value: 'br', label: 'Bottom right' }, { value: 'custom', label: 'Custom' }] },
    S('Panes', 'across', 'Across', -100, 200, 0, { unit: '%', when: custom, hint: 'Where the point the panes go round is, from the left (0 %: the left edge, 100 %: the right)' }),
    S('Panes', 'down', 'Down', -100, 200, 100, { unit: '%', when: custom, hint: 'Where the point is, from the top (0 %: the top edge, 100 %: the bottom)' }),
    S('Panes', 'bands', 'Panes', 2, 40, 6, { hint: 'How many panes show in the frame' }),
    S('Panes', 'spread', 'Spread', 10, 100, 100, { unit: '%', hint: 'How much of the frame the panes fill, in the middle (the rest is left plain, to the panes either side)' }),
    S('Panes', 'variety', 'Variety', 0, 100, 0, { unit: '%', hint: 'How much the panes differ: in width, in how far each one\'s light is behind the last\'s, and in how dark a shadow each takes' }),
    S('Light', 'wave', 'Wave length', 20, 1000, 123, { unit: '%', hint: 'How long a wave of light along a pane is (of the frame\'s short side)' }),
    S('Light', 'stagger', 'Stagger', 0, 100, 13, { unit: '%', hint: 'How far each pane\'s light is behind the last\'s (of a wave), so the light breaks at the edges. Round a point inside the frame it comes back round to the first pane' }),
    S('Light', 'contrast', 'Contrast', 0, 100, 94, { unit: '%', hint: 'How far the light swings between the darkest ink and the lightest' }),
    S('Light', 'level', 'Brightness', -50, 50, -6, { unit: '%', hint: 'Lifts or lowers all the light' }),
    S('Edges', 'line', 'Line', 0, 100, 73, { unit: '%', hint: 'How strongly each edge shows as a line catching the light: light where the light grows brighter going on along the panes, dark where it fades' }),
    S('Edges', 'glow', 'Glow', 0, 100, 13, { unit: '%', hint: 'How brightly the panes glow along their edges (the most where they are half lit)' }),
    S('Edges', 'shadow', 'Shadow', 0, 100, 0, { unit: '%', hint: 'How dark the shadow each pane casts on the next is' }),
    S('Edges', 'soft', 'Softness', 0, 100, 25, { unit: '%', hint: 'How soft the lines are, and how far the glows and shadows spread' }),
    seg('Movement', 'motion', 'Mode', 'flow', [['flow', 'Flow'], ['sweep', 'Sweep']], {
      hint: 'How the light moves in the animation: runs along the panes (Flow), or holds still in each pane while a broad light turns across them, lighting them up one after another (Sweep)' }),
    seg('Movement', 'dir', 'Direction', 'in', [['in', 'In'], ['out', 'Out']], { when: radial, hint: 'Which way the light runs: in toward the point or out from it' }),
    seg('Movement', 'spin', 'Direction', 'right', [['left', 'Left'], ['right', 'Right']], { when: (p) => !radial(p), hint: 'Which way the light turns round the point (left: anticlockwise)' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { hint: 'How many waves pass in a loop (1: slowest; a loop at 1 is one wave)' }),
  ];

  /* ---- constants --------------------------------------------------------------------------- */
  const K = {
    phase: 0.37,     // the light starts this far (in waves) along its waves, and a seed's own share of a wave on
    jitter: 0.12,    // at Variety 100 % each pane's light is also shifted by up to half this share of a wave, give or take
    widths: 0.8,     // and its width is up to this much wider or narrower than the average
    shadows: 0.7,    // and the shadow it takes up to this much fainter
    lineW: [0.002, 0.008],   // the line's width (of the short side) at Softness 0 % and 100 % ...
    lineMin: 0.7,    // ... and at least this many pixels
    // the light the line catches, by the light either side (from the darkest to the brightest, in tenths): drawn
    // toward the middle of the ramp (rim) and lighter where the light grows brighter going on (out, or round to the
    // right), darker where it grows darker, by up to lift
    rim: [0.27, 0.33, 0.41, 0.49, 0.555, 0.59, 0.615, 0.615, 0.6, 0.585, 0.575],
    lift: [0.18, 0.3, 0.35, 0.36, 0.35, 0.35, 0.36, 0.3, 0.22, 0.08, 0],
    steep: 0.3,      // the lift is most of the way there at this share of the light's steepest slope
    glowW: [0.003, 0.018],    // the glow's reach at Softness 0 % and 100 % (of the short side)
    shadowW: [0.02, 0.3],     // how far the shadow reaches, where it ends (fading out across it, nearly evenly)
    shadowFade: 1.3,          // ... as (1 - the way across) to this power
    weak: 0.6,       // a pane's glow along one of its edges is this much of the glow along the other (a fan's
                     // first edge, going round, rings' outer edge)
    sweep: 2,        // Sweep: the broad light's waves across the panes in the frame (a whole turn, round a point inside it)
    zoomOut: 10,     // rings are laid out to this many times the frame's far reach from the point (Size zoomed out)
    lut: 1024,       // the ramp's steps
    // the light's rise and fall along a wave, from its brightest (0) to its darkest (half a wave on), in tenths
    // of half a wave: a narrower light than a sine's, broader shade
    shape: [1, 0.954, 0.831, 0.658, 0.473, 0.305, 0.183, 0.097, 0.043, 0.012, 0],
  };

  /* ---- tables -------------------------------------------------------------------------------- */
  const WN = 4096, WAVE = new Float32Array(WN + 1);
  {
    const s = K.shape, n = s.length - 1, at = (i) => s[Math.abs(i) > n ? 2 * n - Math.abs(i) : Math.abs(i)];
    for (let i = 0; i <= WN; i++) {
      let u = (i / WN) * 2 * n; // 0 .. 2n tenths (a whole wave)
      if (u > n) u = 2 * n - u; // the wave's fall mirrors its rise
      const k = Math.min(n - 1, Math.floor(u)), f = u - k, p0 = at(k - 1), p1 = at(k), p2 = at(k + 1), p3 = at(k + 2);
      WAVE[i] = clamp01(p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0))));
    }
  }
  // the wave's slope (as a share of its steepest) and the line's light by the light either side
  const SLOPE = new Float32Array(WN + 1);
  {
    let top = 0;
    for (let i = 0; i <= WN; i++) { SLOPE[i] = WAVE[(i + 1) % WN] - WAVE[(i + WN - 1) % WN]; top = Math.max(top, Math.abs(SLOPE[i])); }
    for (let i = 0; i <= WN; i++) SLOPE[i] /= top;
  }
  const RN = 1024, RIM = new Float32Array(RN + 1), LIFT = new Float32Array(RN + 1);
  for (let i = 0; i <= RN; i++) {
    const f = (i / RN) * 10, k = Math.min(9, Math.floor(f)), u = f - k, e = u * u * (3 - 2 * u);
    RIM[i] = K.rim[k] + (K.rim[k + 1] - K.rim[k]) * e;
    LIFT[i] = K.lift[k] + (K.lift[k + 1] - K.lift[k]) * e;
  }
  const TN = 512, TK = TN / 3, TANH = new Float32Array(2 * TN + 1); // tanh over -3 .. 3
  for (let i = 0; i <= 2 * TN; i++) TANH[i] = Math.tanh((i - TN) / TK);
  const SN = 1024, SHADE = new Float32Array(SN + 1); // the shadow, from its edge (0) to where it ends (SN)
  for (let i = 0; i <= SN; i++) SHADE[i] = Math.pow(1 - i / SN, K.shadowFade);
  const EXPN = 2048, EXPX = 7, EXP = new Float32Array(EXPN + 1); // e^-x for x up to 7 (beyond: 0)
  const GLOWX = (EXPN * 5) / EXPX; // the glow goes as far as e^-5 (fainter is less than a step of the ramp)
  for (let i = 0; i <= EXPN; i++) EXP[i] = Math.exp((-EXPX * i) / EXPN);
  const DIT = new Float32Array(64 * 64); // a fine grain under the ramp's steps, so smooth light shows no bands
  for (let i = 0; i < 64 * 64; i++) DIT[i] = (hash(i & 63, i >> 6, 0xd17, 5) + hash(i >> 6, i & 63, 0xd17, 6)) * 0.5 - 0.5;
  // atan2 to about 1e-5 of a radian, faster
  function atan2(y, x) {
    const ax = Math.abs(x), ay = Math.abs(y);
    if (ax === 0 && ay === 0) return 0;
    const swap = ay > ax, z = swap ? ax / ay : ay / ax, z2 = z * z;
    let a = z * (0.99997726 + z2 * (-0.33262347 + z2 * (0.19354346 + z2 * (-0.11643287 + z2 * (0.05265332 + z2 * -0.0117212)))));
    if (swap) a = Math.PI / 2 - a;
    if (x < 0) a = Math.PI - a;
    return y < 0 ? -a : a;
  }
  // the ramp: lut + 1 colors (as 32-bit pixels) evenly along the inks, mixed in Oklab
  let lutMemo = null;
  const LE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  function ramp(colors) {
    const key = colors.join();
    if (lutMemo && lutMemo.key === key) return lutMemo.px;
    const C = PL.color, n = colors.length, px = new Uint32Array(K.lut + 1);
    for (let i = 0; i <= K.lut; i++) {
      const f = (i / K.lut) * (n - 1), k = Math.min(n - 2, Math.floor(f));
      const [r, g, bl] = C.hexToRgb(C.mix(colors[k], colors[k + 1], f - k));
      px[i] = LE ? ((255 << 24) | (bl << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (bl << 8) | 255) >>> 0;
    }
    lutMemo = { key, px };
    return px;
  }

  /* ---- layout ------------------------------------------------------------------------------- */
  // The panes: a fan's edges (angles round the point, counted from th0, the last a whole turn on) or the rings'
  // radii; each pane's light (how far behind, in waves); where it sits across the frame's share of panes (0 to 1,
  // for Sweep); a table from angle (fan) or radius (rings) to pane; and how many show.
  const LN = 8192;
  let memo = null;
  function layout(seed, p, W, H) {
    const fan = fanOf(p);
    const N = clamp(Math.round(num(p, 'bands', 6)), 1, 200), vr = clamp01(num(p, 'variety', 0) / 100);
    const [ox, oy] = origin(p), cx = ox * W, cy = oy * H, st = clamp01(num(p, 'stagger', 13) / 100);
    const sp = clamp(num(p, 'spread', 100) / 100, 0.05, 1);
    const key = [seed, fan, N, vr, cx, cy, st, sp, W, H].join();
    if (memo && memo.key === key) return memo;
    const rng = PL.rng.create((Math.floor(hash(seed, 0x61a55, 1, 2) * 4294967296) >>> 0) || 1);
    const width = () => Math.max(0.15, 1 + vr * K.widths * (2 * rng.next() - 1));
    const inside = cx > 0 && cx < W && cy > 0 && cy < H;
    const L = { key, fan, cx, cy, inside, aRef: Math.atan2(H / 2 - cy, W / 2 - cx) };
    const corners = [[0, 0], [W, 0], [W, H], [0, H]];
    let E, M, shown, pos, q = st;
    if (fan) {
      // the part of the turn the frame takes up, seen from the point (all of it from inside)
      let a0 = 0, span = TAU;
      if (!inside) {
        const ang = corners.filter(([x, y]) => Math.hypot(x - cx, y - cy) > 1e-6 * (W + H)).map(([x, y]) => Math.atan2(y - cy, x - cx));
        let best = Infinity;
        for (const s of ang) {
          let m = 0;
          for (const a of ang) m = Math.max(m, (((a - s) % TAU) + TAU) % TAU);
          if (m < best) { best = m; a0 = s; }
        }
        span = Math.max(0.02, best);
      }
      if (sp < 1) {
        // N panes over the middle of the frame's part (Spread), one plain pane over the rest of the turn
        const arc = sp * span, ws = Array.from({ length: N }, width), sum = ws.reduce((s, w) => s + w, 0);
        M = N + 1;
        E = new Float64Array(M + 1);
        for (let i = 0; i < N; i++) E[i + 1] = E[i] + (ws[i] / sum) * arc;
        E[M] = TAU;
        L.th0 = inside ? rng.next() * TAU : a0 + (span - arc) / 2;
        pos = Float64Array.from({ length: M }, (_, i) => (i < N ? ((E[i] + E[i + 1]) / 2 + (span - arc) / 2) / span : 0));
        shown = M;
      } else {
        // the panes round the whole turn, about N of them over the frame's part, the first edge a random share of a
        // pane from where the frame's part starts
        M = inside ? N : clamp(Math.round((N * TAU) / span), N, 2000);
        const ws = Array.from({ length: M }, width), sum = ws.reduce((s, w) => s + w, 0);
        E = new Float64Array(M + 1);
        for (let i = 0; i < M; i++) E[i + 1] = E[i] + (ws[i] / sum) * TAU;
        L.th0 = a0 - rng.next() * (TAU / M);
        // where each pane sits across the frame's part of the turn, and how many show
        const rel = (a) => (((a + L.th0 - a0) % TAU) + TAU) % TAU;
        pos = Float64Array.from({ length: M }, (_, i) => rel((E[i] + E[i + 1]) / 2) / span);
        shown = inside ? M : 0;
        // (a pane shows if a twentieth of it is in the frame)
        if (!inside) for (let i = 0; i < M; i++) {
          const s = rel(E[i]), w = E[i + 1] - E[i], e = s + w;
          if (Math.max(0, Math.min(e, span) - s) + Math.max(0, Math.min(e - TAU, span)) > 0.05 * w) shown++;
        }
        // round a point inside the frame the light comes back round to the first pane: a whole number of waves behind
        if (inside) q = Math.round(st * M) / M;
      }
    } else {
      // the frame's reach from the point, nearest and furthest; the rings about N to it, then on out (and in to it)
      const near = inside ? 0 : Math.hypot(cx - clamp(cx, 0, W), cy - clamp(cy, 0, H));
      const far = Math.max(...corners.map(([x, y]) => Math.hypot(x - cx, y - cy))), Rmax = far * K.zoomOut;
      let out;
      if (sp < 1) {
        // N rings over the middle of the frame's reach (Spread), a plain disc inside them and plain glass outside
        const r1 = near + ((1 - sp) / 2) * (far - near), ws = Array.from({ length: N }, width), sum = ws.reduce((s, w) => s + w, 0);
        out = [0, r1];
        for (let i = 0; i < N; i++) out.push(out[out.length - 1] + (ws[i] / sum) * sp * (far - near));
        out.push(Rmax);
      } else {
        const avg = (far - near) / N, inner = [];
        for (let r = near - rng.next() * avg; r > 0; r -= width() * avg) inner.push(r);
        out = [0, ...inner.reverse()];
        for (let r = out[out.length - 1]; r < Rmax;) { r += width() * avg; out.push(r); }
      }
      E = Float64Array.from(out); M = out.length - 1;
      pos = Float64Array.from({ length: M }, (_, i) => clamp01(((E[i] + Math.min(E[i + 1], far)) / 2 - near) / Math.max(1e-6, far - near)));
      shown = 0;
      for (let i = 0; i < M; i++) if (Math.min(E[i + 1], far) - Math.max(E[i], near) > 0.05 * (E[i + 1] - E[i])) shown++;
    }
    // each pane's light: a step of Stagger behind the last, give or take (Variety), from a place along the waves
    // that is each seed's own
    const at = K.phase + hash(seed, 0x11ac, 7, 1);
    L.PH = Float64Array.from({ length: M }, (_, i) => at - i * q + vr * K.jitter * (hash(seed, i, 0x5ad, 3) - 0.5));
    // the table from angle or radius to pane (the pane there, or the one just before)
    const IDX = new Int32Array(LN + 1), lk = LN / E[M];
    for (let i = 0, j = 0; i <= LN; i++) { const v = i / lk; while (j < M - 1 && E[j + 1] <= v) j++; IDX[i] = j; }
    // which panes take a shadow from the next one on (the plain glass outside the panes neither casts nor takes one)
    const plain = (i) => sp < 1 && (fan ? i === M - 1 : i === 0 || i === M - 1);
    const rec = Float32Array.from({ length: M }, (_, i) => (!plain(i) && !plain(i + 1 < M ? i + 1 : fan ? 0 : i) ? 1 - vr * K.shadows * hash(seed, i, 0x5d0, 4) : 0));
    Object.assign(L, { E, M, pos, shown, IDX, lk, rec, flat: Uint8Array.from({ length: M }, (_, i) => (plain(i) ? 1 : 0)) });
    memo = L;
    return L;
  }

  /* ---- geometry ----------------------------------------------------------------------------- */
  // Where each pixel sits among the panes: its pane, how far out (a fan: in short sides) or round (rings: the
  // angle), and its distance to the nearer of the pane's edges (negative: the edge it starts at, going round or
  // out). It doesn't change from frame to frame, so the preview keeps it while it plays.
  const GEO_KEEP = 2.7e6; // kept for frames of up to this many pixels; bigger ones are worked out a band at a time
  let geoMemo = null;
  function geometry(Lo, Sh, cw, mx, my, ms, y0, y1, J, P, D) {
    const fan = Lo.fan, M = Lo.M, E = Lo.E, IDX = Lo.IDX, lk = Lo.lk, cx = Lo.cx, cy = Lo.cy, th0 = Lo.th0 || 0, top = E[M], iSh = 1 / Sh, aRef = Lo.aRef;
    for (let py = y0, o = 0; py < y1; py++) {
      const dy = my + (py + 0.5) * ms - cy;
      for (let px = 0; px < cw; px++, o++) {
        const dx = mx + (px + 0.5) * ms - cx, r = Math.sqrt(dx * dx + dy * dy);
        let j, d0, d1;
        if (fan) {
          let a = atan2(dy, dx) - th0;
          a -= Math.floor(a / TAU) * TAU;
          j = IDX[(a * lk) | 0];
          while (j < M - 1 && a >= E[j + 1]) j++;
          d0 = (a - E[j]) * r; d1 = (E[j + 1] - a) * r;
          P[o] = r * iSh;
        } else {
          if (r >= top) { j = M - 1; d0 = r - E[j]; d1 = 1e9; }
          else {
            j = IDX[(r * lk) | 0];
            while (j < M - 1 && r >= E[j + 1]) j++;
            d0 = r - E[j]; d1 = E[j + 1] - r;
          }
          if (j === 0) d0 = 1e9; // the middle is no edge
          // the angle from the way to the frame's middle, so the waves start (and meet) on the far side
          let a = atan2(dy, dx) - aRef;
          if (a > Math.PI) a -= TAU; else if (a <= -Math.PI) a += TAU;
          P[o] = a;
        }
        J[o] = j;
        D[o] = d0 < d1 ? -d0 : d1;
      }
    }
  }

  /* ---- paint ----------------------------------------------------------------------------- */
  let pvImg = null;
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, preview = false, map }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const Sh = Math.min(W, H), Lo = layout(seed | 0, p, W, H), fan = Lo.fan;
    const PX = ramp(colors.length >= 2 ? colors : fit(colors, 2)), NL = K.lut;
    // the light: from lo (a wave's darkest) by contrast (to its brightest)
    const contrast = clamp01(num(p, 'contrast', 94) / 100), lo = 0.5 + clamp(num(p, 'level', -6), -50, 50) / 100 - contrast / 2;
    const il = 1 / Math.max(0.05, num(p, 'wave', 123) / 100);
    // the motion: how far the light has come this frame, in waves, a whole number of times a loop
    const tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0, mode = p.motion === 'sweep' ? 'sweep' : 'flow';
    const k = amount > 0 ? Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 6) * amount)) : 0;
    const sgn = radial(p) ? (p.dir === 'out' ? -1 : 1) : p.spin === 'left' ? -1 : 1;
    // Flow: in (a fan) or right (rings) as the waves come on; Sweep: right (a fan) or in (rings) as the broad light does
    const go = k * tt * sgn, flow = mode === 'flow' ? (fan ? go : -go) : 0, sweep = mode === 'sweep' && k > 0;
    const M = Lo.M, E = Lo.E, PH = new Float64Array(M), SW = new Float32Array(M), WV = new Float64Array(M), WD = new Float64Array(M), SS = new Float32Array(M);
    const turns = fan && Lo.inside ? Math.max(1, Math.round(K.sweep)) : K.sweep;
    for (let i = 0; i < M; i++) {
      // (the plain glass holds still)
      PH[i] = Lo.PH[i] + (Lo.flat[i] ? 0 : flow);
      SW[i] = sweep && !Lo.flat[i] ? 0.5 + 0.5 * Math.cos(TAU * (Lo.pos[i] * turns - (fan ? go : -go))) : 1;
      // the light's waves: a fan's along its panes (per short side out); rings' a whole number round each one, so
      // the light meets itself all the way round (round the outermost, as many as a little out from its inner edge).
      // The plain glass and the disc in the middle are lit all alike (the disc's waves would crowd into a point).
      WV[i] = Lo.flat[i] ? 0 : fan ? il : i === 0 ? 0 : Math.max(1, Math.round((TAU * Math.min((E[i] + E[i + 1]) / 2, E[i] + 0.1 * Sh) * il) / Sh)) / TAU;
      SS[i] = WV[i] ? SW[i] : 0; // how much the light's slope shows in the lines (none where it's lit all alike)
      // each pane's width (a fan's per short side out)
      WD[i] = fan ? (E[i + 1] - E[i]) * Sh : i === M - 1 ? 1e9 : E[i + 1] - E[i];
    }
    // the edges: the glow's and shadow's reach and the line's width, as table steps
    const soft = clamp01(num(p, 'soft', 25) / 100);
    const glow = clamp01(num(p, 'glow', 13) / 100), line = clamp01(num(p, 'line', 73) / 100), shadow = clamp01(num(p, 'shadow', 0) / 100);
    const ig = EXPN / EXPX / ((K.glowW[0] + (K.glowW[1] - K.glowW[0]) * soft) * Sh);
    const is = SN / ((K.shadowW[0] + (K.shadowW[1] - K.shadowW[0]) * soft) * Sh), REC = Lo.rec;
    const wl = Math.max((K.lineW[0] + (K.lineW[1] - K.lineW[0]) * soft) * Sh, K.lineMin * ms), il2 = EXPN / EXPX / (wl * wl);
    const reach = Math.max(ms, line > 0 ? Math.sqrt(EXPX) * wl : 0); // within this of an edge the pane beyond it matters
    const hs = (0.5 * contrast) / K.steep; // the light's slope, either side, for the line's lift
    const g0 = glow * (fan ? K.weak : 1), g1 = glow * (fan ? 1 : K.weak);
    const aa = ms; // across an edge, the two panes' light is mixed over a pixel's width
    // a pane's light at a point (ui: where along its wave, as a WAVE index), with its shadow and its glow (d0: to
    // its near edge, d1: to its far one; dm: to the nearer)
    const light = (j, ui, d0, d1, dm) => {
      let b = lo + contrast * SW[j] * WAVE[ui];
      if (shadow > 0 && REC[j] > 0) { const x = d1 * is; if (x < SN) b *= 1 - shadow * REC[j] * SHADE[x | 0]; }
      if (glow > 0 && dm * ig < GLOWX && b > 0 && b < 1) {
        const x0 = d0 * ig, x1 = d1 * ig, g = (x0 < EXPN ? g0 * EXP[x0 | 0] : 0) + (x1 < EXPN ? g1 * EXP[x1 | 0] : 0);
        b += 4 * g * b * (1 - b); // the most where the glass is half lit
      }
      return b;
    };
    if (preview && (!pvImg || pvImg.width !== cw || pvImg.height !== ch)) pvImg = ctx.createImageData(cw, ch);
    const img = preview ? pvImg : ctx.createImageData(cw, ch), OUT = new Uint32Array(img.data.buffer, img.data.byteOffset, cw * ch);
    // the geometry: kept (a frame of up to GEO_KEEP pixels) or worked out a band of rows at a time
    const gkey = [Lo.key, cw, ch, mx, my, ms].join(), keep = cw * ch <= GEO_KEEP;
    let G = keep && geoMemo && geoMemo.key === gkey ? geoMemo : null;
    if (keep && !G) {
      const n = cw * ch, J = new Uint16Array(n), P = new Float32Array(n), D = new Float32Array(n);
      geometry(Lo, Sh, cw, mx, my, ms, 0, ch, J, P, D);
      G = geoMemo = { key: gkey, J, P, D };
    }
    const band = G ? ch : Math.max(1, Math.floor(262144 / cw));
    const BJ = G ? G.J : new Uint16Array(band * cw), BP = G ? G.P : new Float32Array(band * cw), BD = G ? G.D : new Float32Array(band * cw);
    for (let y0 = 0; y0 < ch; y0 += band) {
      const y1 = Math.min(ch, y0 + band);
      if (!G) geometry(Lo, Sh, cw, mx, my, ms, y0, y1, BJ, BP, BD);
      for (let py = y0, q = 0, o = y0 * cw; py < y1; py++) {
        const drow = (py & 63) << 6;
        for (let px = 0; px < cw; px++, q++, o++) {
          const j = BJ[q], pv = BP[q], sd = BD[q];
          const wd = fan ? WD[j] * pv : WD[j], dm = sd < 0 ? -sd : sd;
          let d0, d1;
          if (sd < 0) { d0 = dm; d1 = wd - dm; } else { d1 = dm; d0 = j === 0 && !fan ? 1e9 : wd - dm; }
          let u = pv * WV[j] + PH[j];
          const ui = ((u - Math.floor(u)) * WN) | 0;
          let b = light(j, ui, d0, d1, dm);
          if (dm < reach) {
            // the pane beyond the nearer edge, its light here as if as far into it
            const before = sd < 0, jj = before ? (j > 0 ? j - 1 : fan ? M - 1 : -1) : j < M - 1 ? j + 1 : fan ? 0 : -1;
            if (jj >= 0 && jj !== j) {
              const wn = (fan ? WD[jj] * pv : WD[jj]) - dm, un = pv * WV[jj] + PH[jj], uj = ((un - Math.floor(un)) * WN) | 0;
              const bn = before ? light(jj, uj, wn > 0 ? wn : 0, dm, dm) : light(jj, uj, dm, wn > 0 ? wn : 0, dm);
              // the line along the edge catches the light of the two panes either side (lighter where it grows
              // brighter going on, darker where it grows darker)
              let rim = 0;
              if (line > 0) {
                const m = 0.5 * (b + bn), qi = (m < 0 ? 0 : m > 1 ? 1 : m) * RN | 0;
                const sl = hs * (SS[j] * SLOPE[ui] + SS[jj] * SLOPE[uj]), ti = (sl * TK + TN) | 0;
                rim = RIM[qi] + LIFT[qi] * TANH[ti < 0 ? 0 : ti > 2 * TN ? 2 * TN : ti];
              }
              // across the edge itself the two panes' light is mixed over a pixel, so it has no steps
              if (dm < aa) { const w = 0.5 + (0.5 * dm) / aa; b = w * b + (1 - w) * bn; }
              if (line > 0) { const x = dm * dm * il2; if (x < EXPN) b += line * EXP[x | 0] * (rim - b); }
            }
          }
          const f = (b < 0 ? 0 : b > 1 ? 1 : b) * NL + DIT[drow | (px & 63)];
          OUT[o] = PX[f < 0 ? 0 : f > NL ? NL : f | 0];
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return { status: `${Lo.shown} ${Lo.shown === 1 ? 'pane' : 'panes'}` };
  }

  // New variation: one of the looks the style is made for, varied (the colors and the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand(), pick = (arr) => arr[Math.floor(rand() * arr.length)], some = (p) => rand() < p;
    const looks = [['corner', 30], ['edge', 16], ['burst', 14], ['arcs', 26], ['ripples', 14]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    // the stagger either way round (100 % less it: the same steps the other way)
    const stag = (a, b) => (some(0.5) ? r(a, b) : 100 - r(a, b));
    const P = { shape: 'fan', origin: 'custom', spread: 100, variety: 0, level: 0, shadow: 0 };
    const corner = () => pick(['bl', 'bl', 'br', 'tl', 'tr']);
    if (look === 'corner') {
      // a fan from a corner, its blades lit by waves running in (the look it opens on)
      Object.assign(P, { origin: corner(), bands: r(5, 8), variety: some(0.6) ? 0 : r(5, 30), wave: r(100, 170), stagger: some(0.75) ? r(8, 18) : 100 - r(8, 18),
        contrast: r(85, 100), level: r(-12, 2), line: r(60, 85), glow: r(8, 20), shadow: some(0.85) ? 0 : r(20, 50), soft: r(18, 32) });
    } else if (look === 'edge') {
      const e = pick(['bottom', 'top', 'left', 'right']);
      Object.assign(P, { across: e === 'left' ? r(-12, 0) : e === 'right' ? r(100, 112) : r(30, 70), down: e === 'top' ? r(-12, 0) : e === 'bottom' ? r(100, 112) : r(30, 70),
        bands: r(8, 15), spread: some(0.7) ? 100 : r(50, 85), variety: some(0.4) ? 0 : r(10, 45), wave: r(90, 200), stagger: stag(4, 16), contrast: r(80, 100),
        line: r(55, 90), glow: r(5, 25), shadow: some(0.6) ? 0 : r(25, 70), soft: r(15, 40) });
    } else if (look === 'burst') {
      Object.assign(P, { across: r(35, 65), down: r(35, 65), bands: r(10, 22), spread: some(0.8) ? 100 : r(60, 90), variety: some(0.4) ? 0 : r(15, 55), wave: r(60, 140),
        stagger: stag(5, 14), contrast: r(80, 100), line: r(55, 90), glow: r(5, 25), shadow: some(0.5) ? 0 : r(25, 70), soft: r(15, 40) });
    } else if (look === 'arcs') {
      // rings round a point well off to one side, a few of them in the middle with deep soft shadows, plain glass
      // either side
      const right = some(0.65);
      Object.assign(P, { shape: 'rings', across: right ? r(140, 200) : r(-100, -40), down: r(30, 70), bands: r(5, 9), spread: r(45, 75), variety: some(0.4) ? 0 : r(10, 40),
        wave: r(400, 900), stagger: stag(2, 7), contrast: r(35, 60), level: r(15, 30), line: r(0, 15), glow: r(0, 10), shadow: r(75, 98), soft: r(30, 50) });
    } else {
      // ripples round a point in the frame, or out from a corner
      Object.assign(P, { shape: 'rings', origin: some(0.4) ? corner() : 'custom', across: r(-20, 120), down: r(-20, 120), bands: r(6, 14), spread: some(0.5) ? 100 : r(60, 90),
        variety: r(10, 40), wave: r(150, 400), stagger: stag(3, 12), contrast: r(50, 85), level: r(5, 20), line: r(20, 60), glow: r(5, 20), shadow: r(50, 90), soft: r(20, 45) });
    }
    return P;
  }

  PL.tools.register({
    id: 'glass',
    name: 'Glass',
    kind: 'Gradients',
    tagline: 'Panes catching a moving light',
    about: 'Panes of glass fanned out like a fan\'s blades, or set round in rings, from a corner of the frame or any point you like, each lit by soft waves of light a little behind its neighbour\'s, so the light breaks at every edge, where a thin line and a soft glow catch it and each pane can cast a soft shadow on the next. In the animation the light runs along the panes, in toward the point or out, or a broad light turns across them, lighting them up one after another, in a seamless loop.',
    raster: true,
    inks: {
      min: 2, max: 10, roles, fit, spec, add, generate,
      span: (n) => n, // Invert turns the ramp round: light for dark
      hint: 'A ramp from the deepest shadow to the brightest light: the light picks its color along it.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How fast the light moves (2: twice as many waves a loop; 0: still)',
    defaults: {
      palette: 'Rose', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 120 }, // a 5 s loop
      output: { ratio: '4:5' },
      fx: {},
    },
    paint,
    randomize,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _layout: layout,
  });
})();
