/* ==========================================================================
   tools/bands.js — Bands: a ball of rainbow ribbons (pixel texture: PNG,
   video).

   1. Ball: Loops rings wound round a ball (Size; Across and Down place it),
      each the whole ball across and seen at a slant, so its loop is an oval.
      The first is the lead (Angle, the way it lies); the others are fanned
      out from it (Wind: how much they lie its way). Some can sit off to one
      side (Spread), out of round (Wobble), or off the ball's middle and a
      little bigger or smaller (Loose). Turn and Tilt set which way the ball
      faces; the seed winds it a way of its own. Depth adds perspective.
   2. Ribbons: every loop is drawn once for each strand, one an ink, each a
      step further across the loop's short way, evenly apart (Spacing, in
      strand widths), the first ink in front. Width sets how thick the
      strands are. Every strand is one smooth line.
   3. Print: the loops lie one over another, the lead on top, each loop's
      strands from the back one to the front one: where loops cross, the one
      below shows through the gaps between the strands of the one above,
      with flecks of paper where both gaps meet. Paper gives everything the
      paper's tooth.
   4. Colors: the paper, then the strands from the front one back.
   5. Animation (Motion): the ball sways (its front tipping round a circle and
      back, Swing) or spins round its upright, Speed whole times a loop. As a
      loop turns to face you its strands draw together, and part again past
      it. Seamless; frame 1 is the still picture at any Motion.
   Sizes go with the frame's short side, so another frame shape keeps the
   same picture.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);

  /* ---- colors ------------------------------------------------------------------------ */
  // The paper, then the strands from the front one back.
  const PALETTES = [
    { name: 'Rainbow', colors: ['#F2F1EF', '#3440BE', '#7FAFE5', '#EF45C2', '#F2C21F', '#F1552E', '#43603F'] },
    { name: 'Sorbet', colors: ['#F7F2EC', '#8C7AE6', '#5FB7E5', '#9BDE7E', '#F9DC5C', '#F7A072', '#E86A92'] },
    { name: 'Primary', colors: ['#F3EFE6', '#1F3FBF', '#E8402F', '#F4C21B', '#1C1C1C'] },
    { name: 'Ocean', colors: ['#EEF3F4', '#0B3C5D', '#1D7FA6', '#3FB8C7', '#8FD8D2', '#E9C46A'] },
    { name: 'Sunset', colors: ['#F7EFE6', '#5B2A86', '#B83280', '#F2545B', '#F59E3A', '#F7D046'] },
    { name: 'Forest', colors: ['#F0EEE4', '#1F3B2D', '#3E6B48', '#7FA65A', '#D9B44A', '#C8553D'] },
    { name: 'Neon', colors: ['#141318', '#FF3EA5', '#FFD23F', '#3EE6FF', '#7CFF6B', '#B26BFF'] },
    { name: 'Candy', colors: ['#FFF5F8', '#6A4C93', '#2EC4B6', '#FF9F1C', '#FF5DA2'] },
    { name: 'Duo', colors: ['#F4EFE7', '#29335C', '#E4572E'] },
    { name: 'Mono', colors: ['#F2F2F0', '#111111', '#555555', '#8A8A8A', '#BDBDBD'] },
  ];
  const roles = (n) => ['Paper', ...Array.from({ length: n - 1 }, (_, i) => (n === 2 ? 'Strands' : 'Strand ' + (i + 1)))];
  const spec = (n) => ({ ramp: 1, accents: Math.max(1, n - 1) });

  // "New colors": a pale paper (now and then a dark one), then the strands in hues stepping round the wheel one
  // way from a start of their own, light and deep by turns, like a rainbow ribbon.
  function generate(n, rng) {
    const C = PL.color, dark = rng.chance(0.12), h0 = rng.float(0, 360), dir = rng.sign(), m = Math.max(1, n - 1);
    const step = rng.float(32, 360 / Math.max(2, m) + 10);
    const out = [dark ? C.lch(rng.float(0.15, 0.2), rng.float(0.005, 0.03), h0) : C.lch(rng.float(0.94, 0.97), rng.float(0.003, 0.015), h0)];
    for (let i = 0; i < m; i++) {
      const L = dark ? rng.float(0.66, 0.86) : i % 2 ? rng.float(0.66, 0.8) : rng.float(0.45, 0.62);
      out.push(C.lch(L, rng.float(0.14, 0.21), h0 + dir * i * step + rng.float(-8, 8)));
    }
    return out;
  }
  // + adds a strand: the next step round the wheel from the last two
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (c.length < 2) return fit(c, 2);
    const a = C.hexToLch(c[c.length - 1]), b = c.length > 2 ? C.hexToLch(c[c.length - 2]) : [a[0], a[1], a[2] - 45];
    let d = (((a[2] - b[2]) % 360) + 540) % 360 - 180;
    if (Math.abs(d) < 20) d = d < 0 ? -45 : 45;
    c.push(C.lch(a[0] > 0.6 ? 0.55 : 0.75, Math.max(0.12, a[1]), a[2] + d));
    return c;
  }
  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(C.mix(c[0], C.luminance(c[0]) > 0.35 ? '#000000' : '#FFFFFF', 0.8));
    if (c.length > n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const moving = (...ms) => (p) => ms.includes(p.motion === 'spin' ? 'spin' : 'sway');
  const PARAMS = [
    S('Ball', 'size', 'Size', 20, 300, 96, { unit: '%', rand: [84, 98], hint: 'How big the ball is across (in the frame\'s short side)' }),
    S('Ball', 'across', 'Across', -50, 150, 49, { unit: '%', rand: [45, 55], hint: 'Where the ball\'s middle is, from the left' }),
    S('Ball', 'down', 'Down', -50, 150, 48, { unit: '%', rand: [45, 55], hint: 'Where the ball\'s middle is, from the top' }),
    S('Ball', 'loops', 'Loops', 1, 30, 3, { rand: [3, 4], hint: 'How many ribbons are wound round the ball' }),
    S('Ball', 'angle', 'Angle', 0, 360, 53, { unit: '°', rand: [0, 360], hint: 'Which way the lead loop lies: its strands step across it, the front one this way; the others fan out from it' }),
    S('Ball', 'wind', 'Wind', 0, 100, 10, { unit: '%', rand: [0, 25], hint: 'How much the other loops lie the way the lead does (0 %: fanned out the most)' }),
    S('Ball', 'spread', 'Spread', 0, 100, 0, { unit: '%', rand: [0, 15], hint: 'How far some rings sit off to one side of the ball, smaller' }),
    S('Ball', 'wobble', 'Wobble', 0, 100, 0, { unit: '%', rand: [0, 15], hint: 'How far out of round the rings are' }),
    S('Ball', 'loose', 'Loose', 0, 100, 25, { unit: '%', rand: [0, 30], hint: 'How far the rings sit off the ball\'s middle, a little bigger or smaller, so loops stick out here and there' }),
    S('Ball', 'turn', 'Turn', -180, 180, 0, { unit: '°', rand: [-30, 30], hint: 'Turns the ball round its upright' }),
    S('Ball', 'tilt', 'Tilt', -90, 90, 0, { unit: '°', rand: [-25, 25], hint: 'Tips the ball toward you or away' }),
    S('Ball', 'depth', 'Depth', 0, 100, 0, { unit: '%', rand: [0, 25], hint: 'How much perspective: the front of the ball bigger than its back (0 %: flat)' }),
    S('Ribbons', 'width', 'Width', 4, 80, 38, { rand: [26, 46], hint: 'How thick the strands are (in thousandths of the frame\'s short side)' }),
    S('Ribbons', 'spacing', 'Spacing', 100, 400, 167, { unit: '%', rand: [150, 220], hint: 'How far apart the strands of a ribbon are, middle to middle (in strand widths): the white between them' }),
    S('Print', 'paper', 'Paper', 0, 100, 55, { unit: '%', rand: [25, 80], hint: 'How much the paper\'s tooth shows through the inks' }),
    { section: 'Movement', key: 'motion', label: 'Mode', type: 'seg', def: 'sway', hint: 'How the ball moves in the animation: sways (its front tipping round a circle and back) or spins round its upright',
      options: [{ value: 'sway', label: 'Sway' }, { value: 'spin', label: 'Spin' }] },
    S('Movement', 'swing', 'Swing', 0, 60, 12, { unit: '°', when: moving('sway'), hint: 'How far the ball tips as it sways' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { hint: 'How many times a loop the ball sways or turns (1: slowest)' }),
  ];

  /* ---- constants ------------------------------------------------------------------------- */
  const K = {
    spread: 0.75,   // Spread 100 %: a ring sits up to this far (radians) off the ball's middle
    wobble: 0.3,    // Wobble 100 %: a ring is up to this much longer one way than the other
    loose: 0.4,     // Loose 100 %: a ring's middle sits up to this far (in ball radii) off the ball's middle
    looseR: 0.1,    // Loose 100 %: a ring is up to this much bigger or smaller than the ball
    fan: 90,        // degrees: at Wind 0 % the loops' long ways fan out this far either side of the lead's
    clear: 14,      // degrees: and at least this far off it
    lead: [0.3, 0.4], // how open the lead loop is seen from the front, at least and at most (0: side on, 1: full face)
    open: [0.28, 0.46], // and the others
    size: [0.94, 1.02], // the others' size, at least and at most (the lead's: 1)
    lift: 0.5,      // at rest a ring whose axis shows at least this long on the page (0: it faces you) steps a whole step; nearer full face, less
    twist: -4.2,    // degrees: a ribbon's strands step this far round from its loop's short way (on the page)
    step: 3,        // px: the points along a loop at most this far apart (the line between them is smooth)
    paper: 0.175,   // the paper's tooth at Paper 100 % (how much it lightens and darkens)
  };

  /* ---- the paper ------------------------------------------------------------------------- */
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
  const PT = 256; // (the paper's tile)
  let PAPER = null;
  function paperTile() {
    if (PAPER) return PAPER;
    // fine grit, lit from the top left (a little relief), over a faint mottle
    const pg = noiseTile(PT, [48, 96, 192], [0.6, 1, 0.6], 0xbeef), mo = noiseTile(PT, [8, 16, 32], [1, 0.7, 0.5], 0xface);
    const P = new Float32Array(PT * PT);
    for (let y = 0; y < PT; y++) for (let x = 0; x < PT; x++) {
      const i = y * PT + x, up = ((y + PT - 1) % PT) * PT + ((x + PT - 1) % PT);
      P[i] = 0.6 * pg[i] + 0.4 * (pg[i] - pg[up]) + 0.12 * mo[i];
    }
    let v = 0;
    for (let i = 0; i < P.length; i++) v += P[i] * P[i];
    const k = 1 / Math.sqrt(v / P.length);
    for (let i = 0; i < P.length; i++) P[i] = clamp(P[i] * k, -3, 3) / 3;
    PAPER = P;
    return P;
  }
  // The paper's tooth over a canvas (fixed to the frame, in 1080ths of its long side): -1..1 a pixel, from two
  // readings of the paper tile at different scales (so it never shows a repeat), smoothly between its texels.
  // Kept for the last size or two.
  const papers = [];
  function paperFor(cw, ch) {
    for (const q of papers) if (q.cw === cw && q.ch === ch) return q.a;
    const P_ = paperTile(), TM = PT - 1, pu = 1 / Math.max(0.35, Math.max(cw, ch) / 1080), a = new Float32Array(cw * ch);
    const axis = (n, sc, off) => {
      const I0 = new Int32Array(n), I1 = new Int32Array(n), FR = new Float32Array(n);
      for (let i = 0; i < n; i++) { const t = i * sc + off, f = Math.floor(t); I0[i] = f & TM; I1[i] = (f + 1) & TM; FR[i] = t - f; }
      return [I0, I1, FR];
    };
    const [X0, X1, FX] = axis(cw, pu, 0), [Y0, Y1, FY] = axis(ch, pu, 0), [U0, U1, FU] = axis(cw, pu * 0.71, 97), [V0, V1, FV] = axis(ch, pu * 0.71, 31);
    for (let y = 0, o = 0; y < ch; y++) {
      const ra = Y0[y] * PT, rb = Y1[y] * PT, fy = FY[y], rc = V0[y] * PT, rd = V1[y] * PT, fv = FV[y];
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

  /* ---- the ball ------------------------------------------------------------------------- */
  const unit = (u, v) => { const z = 2 * u - 1, r = Math.sqrt(Math.max(0, 1 - z * z)), a = TAU * v; return [r * Math.cos(a), r * Math.sin(a), z]; };
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // rotation matrices (row-major 3 x 3)
  function axisAngle(a, th) {
    const [x, y, z] = norm(a), c = Math.cos(th), s = Math.sin(th), C = 1 - c;
    return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C];
  }
  function mul(A, B) {
    const o = new Array(9);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
    return o;
  }
  const transpose = (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
  // two axes across a ring's axis, turned round it by a way of its own
  function across(n, ps) {
    const a0 = norm(cross(n, Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), b0 = cross(n, a0);
    const a = [a0[0] * Math.cos(ps) + b0[0] * Math.sin(ps), a0[1] * Math.cos(ps) + b0[1] * Math.sin(ps), a0[2] * Math.cos(ps) + b0[2] * Math.sin(ps)];
    return [a, cross(n, a)];
  }

  // The rings, in the ball's own frame (radius 1; x right, y up, z toward you, as it faces before Turn and Tilt):
  // the axis each winds round, its two axes across (for Wobble), its middle (Loose) and size, how far off the ball's
  // middle it runs (latitude, radians) and how open it is seen from the front (0: side on, 1: full face). Every ring
  // is an oval on the page whose strands step across its short way. The first is the ball's lead, lying along Angle,
  // on top of all the others. The others' ways are spaced evenly round from its, up to K.fan degrees either side
  // (closer at more Wind, none at 100 %) and at least K.clear off its way, their front strands on one side or the
  // other, each over or under the others by a layer of its own. Every ring takes its values from draws of the
  // seed's (0..1), the same way for the ball the style opens with, whose draws are set (FIRST). Kept for the last
  // settings.
  // The composition the style opens with: per ring, its draws by number: 1 its place on the fan (0..1: -fan..fan),
  // 2 how open (straight), 3 latitude (0..1: -..+), 4 wobble, 5 its turn in its plane, 7 its face (< .5: away),
  // 9 its front strand's side (< .5: the other), 12 and 13 its middle's way and distance (0..1 of Loose's reach),
  // 15 its size (straight), 16 its layer (higher: nearer the top).
  const FIRST = {
    seed: 2380,
    rings: [
      { 2: 0.3529, 5: 0, 7: 0.75, 12: 0.7683, 13: 0.1811, 15: 1.0074 },
      { 1: 0.8539, 2: 0.3454, 3: 0.5, 4: 0.5, 5: 0, 7: 0.75, 9: 0.75, 12: 0.0149, 13: 0.2127, 15: 1.017, 16: 0.7 },
      { 1: 0.2327, 2: 0.3542, 3: 0.5, 4: 0.5, 5: 0, 7: 0.75, 9: 0.25, 12: 0.9834, 13: 0.6479, 15: 1.0037, 16: 0.3 },
    ],
  };
  let geoCache = { key: '', G: null };
  function geometry(seed, p) {
    const nL = Math.max(1, Math.round(clamp(num(p, 'loops', 3), 1, 60)));
    const wind = clamp01(num(p, 'wind', 10) / 100), spread = clamp01(num(p, 'spread', 0) / 100), wob = clamp01(num(p, 'wobble', 0) / 100);
    const loose = clamp01(num(p, 'loose', 25) / 100), al = num(p, 'angle', 53) * DEG;
    const turn = num(p, 'turn', 0) * DEG, tilt = num(p, 'tilt', 0) * DEG;
    const key = [seed, nL, wind, spread, wob, loose, al, turn, tilt].join();
    if (geoCache.key === key) return geoCache.G;
    const set = seed === FIRST.seed ? FIRST.rings : [];
    const rnd = (a, b) => hash(seed, a, b, 0xba4d);
    // the others' places on the fan: the loops' ways spaced evenly round a half turn from the lead's (a little off),
    // in an order of the seed's
    const m = nL - 1, slots = Array.from({ length: m }, (_, i) => i + 1);
    for (let i = m - 1; i > 0; i--) { const j = Math.floor(rnd(3, i) * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    const draw = (i, j) => {
      if (set[i] && set[i][j] != null) return set[i][j];
      if (j === 1) {
        if (!i) return 0.5;
        let th = ((slots[i - 1] + 0.4 * (rnd(10 + i, 1) - 0.5)) * 180) / nL;
        if (th > 90) th -= 180;
        return (th / 90 + 1) / 2;
      }
      if (j === 2) { const [o0, o1] = i ? K.open : K.lead; return o0 + (o1 - o0) * rnd(10 + i, 2); }
      if (j === 15) return i ? K.size[0] + (K.size[1] - K.size[0]) * rnd(10 + i, 15) : 1;
      return rnd(10 + i, j);
    };
    const fan = K.fan * (1 - wind) * DEG, clear = Math.min(K.clear * DEG, fan);
    const rings = [];
    for (let i = 0; i < nL; i++) {
      const lead = i === 0;
      // its short way on the page (y up), which its strands step across: the lead's along Angle, the others' turned
      // from it by their place on the fan (beyond K.clear either side), their front strands on one side or the other
      let f = 0;
      if (!lead) {
        f = (2 * draw(i, 1) - 1) * fan;
        if (Math.abs(f) < clear) f = (f < 0 || (f === 0 && draw(i, 6) < 0.5) ? -1 : 1) * clear;
      }
      const ph = -al + f + (!lead && draw(i, 9) < 0.5 ? Math.PI : 0);
      const op = clamp(draw(i, 2), 0.02, 0.98), sw = Math.sqrt(1 - op * op), fz = draw(i, 7) < 0.5 ? -1 : 1;
      const n = norm([Math.cos(ph) * sw, Math.sin(ph) * sw, fz * op]);
      const [a, b] = across(n, TAU * draw(i, 5));
      // its middle: off the ball's middle across the page (Loose; the lead barely)
      const oa = TAU * draw(i, 12), od = loose * K.loose * (lead && !set[i] ? 0.25 : 1) * (set[i] ? draw(i, 13) : Math.sqrt(draw(i, 13)));
      const off = [Math.cos(oa) * od, Math.sin(oa) * od, 0];
      const lat = lead ? 0 : (2 * draw(i, 3) - 1) * spread * K.spread;
      const sc = draw(i, 15) * (set[i] ? 1 : 1 + (2 * draw(i, 14) - 1) * loose * K.looseR * (lead ? 0.25 : 1));
      rings.push({ n, a, b, off, lat, sc, e: (2 * draw(i, 4) - 1) * wob * K.wobble, z: lead ? 2 : draw(i, 16) });
    }
    // the loops from the bottom one up: by their layers, the lead on top
    const order = rings.map((r, i) => i).sort((x, y) => rings[x].z - rings[y].z || x - y);
    // Turn round the upright, then Tilt toward you
    const R0 = mul(axisAngle([1, 0, 0], tilt), axisAngle([0, 1, 0], turn));
    const G = { rings, order, R0 };
    geoCache = { key, G };
    return G;
  }
  /* ---- motion ---------------------------------------------------------------------------- */
  // The ball's turn at time t (null: none). Sway tips the ball's front round a circle and back (from its place at
  // frame 1); Spin turns it round its upright. Seamless: whole times a loop.
  function motion(p, t, amount) {
    const k = Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 12)));
    if (amount <= 0) return null;
    if (p.motion === 'spin') {
      const n = Math.round(k * Math.min(2, amount));
      return n ? axisAngle([0, 1, 0], TAU * n * t) : null;
    }
    const A = (clamp(num(p, 'swing', 12), 0, 90) * Math.PI * Math.min(2, amount)) / 360; // (two half tips make the whole)
    if (!A) return null;
    const th = TAU * k * t;
    return mul(axisAngle([Math.cos(th), Math.sin(th), 0], A), transpose(axisAngle([1, 0, 0], A)));
  }

  /* ---- paint ----------------------------------------------------------------------------- */
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, map, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const Sh = Math.min(W, H), tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0;
    const G = geometry(seed | 0, p), M = motion(p, tt, amount), R = M ? mul(M, G.R0) : G.R0;
    const rad = (clamp(num(p, 'size', 96), 1, 3000) / 200) * Sh; // the ball's radius (px)
    const cx = (num(p, 'across', 49) / 100) * W, cy = (num(p, 'down', 48) / 100) * H;
    const depth = clamp01(num(p, 'depth', 0) / 100), dist = 1.6 + 14 * (1 - depth) * (1 - depth);
    const per = (z) => dist / Math.max(0.25, dist - z); // the perspective's scale at a depth (in ball radii; never behind the eye)
    const w = (clamp(num(p, 'width', 38), 1, 400) / 1000) * Sh, gap = (clamp(num(p, 'spacing', 167), 0, 4000) / 100) * w;
    const strands = Math.max(1, colors.length - 1), half = (strands - 1) / 2;
    // every ring, turned and seen: its loop on the canvas (px), a smooth closed line through points K.step apart;
    // and its step: across its short way on the page (its axis, seen), turned K.twist round. Its strands lie along its
    // axis, so as the ring turns to face you they draw together and part again on the other side (never swinging
    // round); at rest they are a whole step apart (closer for a ring that faces you within K.lift)
    const tw = K.twist * DEG, ct = Math.cos(tw), st = Math.sin(tw);
    const steps = G.rings.map((rg) => {
      const n = rg.n, R1 = G.R0, l0 = Math.hypot(R1[0] * n[0] + R1[1] * n[1] + R1[2] * n[2], R1[3] * n[0] + R1[4] * n[1] + R1[5] * n[2]);
      const g = 1 / Math.max(l0, K.lift), x = (R[0] * n[0] + R[1] * n[1] + R[2] * n[2]) * g, y = -(R[3] * n[0] + R[4] * n[1] + R[5] * n[2]) * g;
      return [x * ct - y * st, x * st + y * ct];
    });
    const loops = G.rings.map((rg) => {
      const rho = Math.cos(rg.lat) * rg.sc, h = Math.sin(rg.lat), ea = rho * (1 + rg.e), eb = rho * (1 - rg.e), { n, a, b, off } = rg;
      const N = Math.round(clamp((TAU * rad * rho * (1 + Math.abs(rg.e)) * 1.3) / ms / K.step, 48, 4000));
      const path = new Path2D();
      for (let j = 0; j < N; j++) {
        const th = (TAU * j) / N, ca = Math.cos(th) * ea, sa = Math.sin(th) * eb;
        const x = off[0] + n[0] * h + ca * a[0] + sa * b[0], y = off[1] + n[1] * h + ca * a[1] + sa * b[1], z = off[2] + n[2] * h + ca * a[2] + sa * b[2];
        const X = R[0] * x + R[1] * y + R[2] * z, Y = R[3] * x + R[4] * y + R[5] * z, f = per(R[6] * x + R[7] * y + R[8] * z);
        const px = (cx + rad * X * f - mx) / ms, py = (cy - rad * Y * f - my) / ms;
        if (j) path.lineTo(px, py);
        else path.moveTo(px, py);
      }
      path.closePath();
      return path;
    });
    // the paper; then the loops from the bottom one up, each loop's strands from the back one (the last ink) to the
    // front one (the first), each a step further across it
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (transparent) ctx.clearRect(0, 0, cw, ch);
    else { ctx.fillStyle = colors[0]; ctx.fillRect(0, 0, cw, ch); }
    ctx.lineWidth = w / ms;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const i of G.order) {
      for (let k = 0; k < strands; k++) {
        const o = ((k - half) * gap) / ms;
        ctx.strokeStyle = colors[strands - k] || colors[colors.length - 1];
        ctx.setTransform(1, 0, 0, 1, steps[i][0] * o, steps[i][1] * o);
        ctx.stroke(loops[i]);
      }
    }
    ctx.restore();
    // the paper's tooth, over everything
    const pk = K.paper * clamp01(num(p, 'paper', 55) / 100);
    if (pk > 0 && cw > 0 && ch > 0) {
      const img = ctx.getImageData(0, 0, cw, ch), d = img.data, PAP = paperFor(cw, ch);
      for (let o = 0, i = 0; o < PAP.length; o++, i += 4) {
        if (!d[i + 3]) continue;
        const k2 = 1 + pk * PAP[o];
        d[i] *= k2; d[i + 1] *= k2; d[i + 2] *= k2;
      }
      ctx.putImageData(img, 0, 0);
    }
    const nL = G.rings.length;
    return { status: `${nL} ${nL === 1 ? 'loop' : 'loops'} of ${strands} ${strands === 1 ? 'strand' : 'strands'}` };
  }

  PL.tools.register({
    id: 'bands',
    name: 'Bands',
    kind: 'Pop art',
    tagline: 'Ball of rainbow ribbons',
    about: 'A ball wound with ribbons, every loop drawn once for each of your inks, each strand a step further across it, evenly apart, printed on textured paper. The loops lie one over another, the lead on top: where they cross, the ribbon below shows through the gaps between the strands above, with flecks of paper where both gaps meet. In the animation the ball sways or spins, in a seamless loop.',
    raster: true,
    inks: {
      min: 2, max: 10, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the paper and the first strand
      rotateFrom: 1, // Rotate turns the strands' inks round (the paper stays)
      hint: 'The paper, then the strands of every ribbon from the front one back: one strand an ink.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How far the ball sways (Sway) or how many times it turns (Spin); 0: still',
    defaults: {
      palette: 'Forest', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      fx: {},
    },
    paint,
    zoom: true,
    stillGrain: true,
    _K: K,
    _geometry: geometry,
  });
})();
