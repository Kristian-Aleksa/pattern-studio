/* ==========================================================================
   tools/grid.js — Grid: a grid of colored cells (vector shapes).

   1. Cells: Columns sets how many columns fit across the frame's short
      side, Height how tall a cell is (in column widths). Round rounds the
      cells' corners (100 %: pills and dots), Gap opens ground between them,
      Taper widens the columns from one side to the other (from the middle
      out when mirrored).
   2. Rows: the rows come in bands of Band rows, each band a height of its
      own (Vary: how much the bands differ), and taller toward the grid's
      base or away from it (Grow).
   3. Edge: the grid rises from the bottom like a skyline, hangs from the
      top, or both. Level sets how far its lowest columns reach (of the
      frame, or of its half), Rise how many cells the other columns stand
      above them at most, Peak how much they rise toward one place rather
      than at random (Lean: the middle, or a side). Mirror reflects the grid
      across the frame's middle, the top grid onto the bottom one, or both.
   4. Frame: Inset leaves a margin of ground all round the grid, Offset a
      band of ground down one side.
   5. Colors: the ground, then the inks the cells take at random, no two
      cells side by side alike.
   6. Animation (Motion): Rise: the columns rise and fall in a slow wave
      that runs across them (Lift: how many cells; Wave length: how many
      columns a wave spans). Wave: the cells stay put and waves of color
      sweep through them toward Angle (Wave length apart), each a few
      ripples (Ripples), each ripple changing the color of the cells it
      passes. Shuffle: the cells stay put and change color at random, all
      over (Amount: how often). Each change of color is a quick fade, and no
      two cells side by side ever hold the same ink. Speed times a loop;
      seamless, and frame 1 is the still picture at any Motion.
   7. New variation picks one of the looks the style is made for (a
      skyline, a full grid of growing rows, both edges with ground between,
      bands of short and tall rows, pills in a frame) and varies it.
   Sizes go with the frame's short side, so another frame shape keeps the
   same cells.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);

  /* ---- colors ------------------------------------------------------------------------ */
  // The ground, then the cells' inks.
  const PALETTES = [
    { name: 'Lagoon', colors: ['#13808A', '#0E6670', '#55C6CC', '#A9E2E4', '#EAF8F8', '#0B2226'] },
    { name: 'Ocean', colors: ['#0E2340', '#1F6FD1', '#7FB2F0', '#B8D4F7', '#E1EDFB', '#F4F6F8'] },
    { name: 'Ultraviolet', colors: ['#261830', '#8A20DD', '#C266F8', '#C7A1F7', '#EADBF8', '#F5F5F5'] },
    { name: 'Autumn', colors: ['#A3301F', '#7A2418', '#DD7A2C', '#E9B44C', '#F4E6CF', '#2B1A12'] },
    { name: 'Moss', colors: ['#EFEEDF', '#4E6A23', '#93A84A', '#C6D08F', '#E2E6C3', '#1D2613'] },
    { name: 'Mint', colors: ['#F3F5F2', '#0E8A6A', '#7FD6B4', '#B9E8D3', '#E1F5EC', '#12382F'] },
    { name: 'Coral', colors: ['#F6F1EE', '#E8553F', '#F59C88', '#F8C3B6', '#FBE3DB', '#3A1E1A'] },
    { name: 'Citrus', colors: ['#F5F3EA', '#F2A900', '#F7CF5A', '#F9E3A0', '#FCF2D2', '#2B2414'] },
    { name: 'Magenta', colors: ['#D6246E', '#B8306E', '#F59FC2', '#FAD3E3', '#F6F4F4', '#25171D'] },
    { name: 'Mono', colors: ['#F2F2F0', '#151515', '#4A4A4A', '#8A8A8A', '#C4C4C4', '#E3E3E0'] },
  ];
  const roles = (n) => ['Ground', ...Array.from({ length: n - 1 }, (_, i) => (n === 2 ? 'Cells' : 'Cell ' + (i + 1)))];
  const spec = (n) => ({ ramp: Math.max(1, n - 1), accents: 1 });

  // "New colors": one hue, as the presets: a pale ground (now and then a dark or a bold one), then the cells in that
  // hue from deep to pale, and a near black or a near white to finish.
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), m = Math.max(1, n - 1), kind = rng.float(0, 1);
    const ground = kind < 0.5 ? C.lch(rng.float(0.95, 0.97), rng.float(0.003, 0.012), h) : kind < 0.8 ? C.lch(rng.float(0.17, 0.22), rng.float(0.02, 0.05), h) : C.lch(rng.float(0.45, 0.55), rng.float(0.17, 0.22), h);
    const out = [ground];
    for (let i = 0; i < m; i++) {
      if (m > 2 && i === m - 1) { out.push(kind < 0.5 ? C.lch(rng.float(0.16, 0.22), rng.float(0.02, 0.05), h) : C.lch(rng.float(0.95, 0.97), rng.float(0.003, 0.012), h)); break; }
      const f = m > 2 ? i / (m - 2) : i / Math.max(1, m - 1);
      out.push(C.lch(0.48 + 0.44 * f, 0.2 * (1 - 0.7 * f), h + rng.float(-6, 6)));
    }
    return out;
  }
  // + adds a cell ink: a step lighter (or deeper) than the last in its hue
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (c.length < 2) return fit(c, 2);
    const a = C.hexToLch(c[c.length - 1]);
    c.push(C.lch(a[0] > 0.6 ? Math.max(0.3, a[0] - 0.3) : Math.min(0.92, a[0] + 0.25), Math.max(0.06, a[1]), a[2] + 12));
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
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const moving = (m) => (p) => (p.motion || 'shuffle') === m;
  const PARAMS = [
    S('Cells', 'columns', 'Columns', 3, 80, 33, { hint: 'How many columns fit across the frame\'s short side' }),
    S('Cells', 'height', 'Height', 25, 600, 301, { unit: '%', hint: 'How tall a cell is (in column widths)' }),
    S('Cells', 'round', 'Round', 0, 100, 0, { unit: '%', hint: 'How round the cells\' corners are (100 %: pills and dots)' }),
    S('Cells', 'gap', 'Gap', 0, 50, 0, { unit: '%', hint: 'How much ground shows between the cells (of a column\'s width)' }),
    S('Cells', 'taper', 'Taper', -90, 90, 0, { unit: '%', hint: 'Widens the columns from one side to the other (from the middle out when mirrored; minus: the other way)' }),
    S('Rows', 'band', 'Band', 1, 12, 5, { hint: 'How many rows a band has: each band takes a height of its own' }),
    S('Rows', 'vary', 'Vary', 0, 100, 0, { unit: '%', hint: 'How much the bands\' heights differ' }),
    S('Rows', 'grow', 'Grow', -100, 100, 0, { unit: '%', hint: 'Rows taller toward the grid\'s base (minus: away from it)' }),
    seg('Edge', 'side', 'Side', 'bottom', [['bottom', 'Bottom'], ['top', 'Top'], ['both', 'Both']], { hint: 'Where the grid stands: on the bottom, hanging from the top, or both' }),
    S('Edge', 'level', 'Level', 0, 100, 37, { unit: '%', hint: 'How far the lowest columns reach (of the frame; with Both, of its half). 100 %: all of it' }),
    S('Edge', 'rise', 'Rise', 0, 30, 5, { hint: 'How many cells the other columns stand above the lowest at most' }),
    S('Edge', 'peak', 'Peak', 0, 100, 22, { unit: '%', hint: 'How much the columns rise toward one place (Lean) rather than at random' }),
    S('Edge', 'lean', 'Lean', -100, 100, -100, { unit: '%', hint: 'Where they rise most: the middle (0 %), or toward a side (minus: the left)' }),
    seg('Edge', 'mirror', 'Mirror', 'off', [['off', 'Off'], ['across', 'Across'], ['down', 'Down'], ['both', 'Both']], { hint: 'Mirrors the grid across the frame\'s middle, the top grid onto the bottom one (Side: Both), or both' }),
    S('Frame', 'inset', 'Inset', 0, 30, 0, { unit: '%', hint: 'A margin of ground all round the grid (of the frame\'s short side)' }),
    S('Frame', 'offset', 'Offset', -60, 60, 0, { unit: '%', hint: 'A band of ground down the left side (minus: the right)' }),
    seg('Movement', 'motion', 'Mode', 'shuffle', [['rise', 'Rise'], ['wave', 'Wave'], ['shuffle', 'Shuffle']], { hint: 'How the grid moves in the animation: the columns rise and fall, or the cells stay put and change colors, in waves or at random' }),
    S('Movement', 'lift', 'Lift', 0, 8, 1, { step: 0.5, when: moving('rise'), hint: 'How many cells the columns rise and fall' }),
    S('Movement', 'wave', 'Wave length', 2, 80, 24, { when: (p) => (p.motion || 'shuffle') !== 'shuffle', hint: 'How many columns a wave spans (Wave: from one wave of color to the next)' }),
    S('Movement', 'angle', 'Angle', 0, 359, 0, { unit: '°', when: moving('wave'), hint: 'Which way the waves of color run: 0° across to the right (from the middle out when mirrored), 90° away from the grid\'s base' }),
    S('Movement', 'ripples', 'Ripples', 2, 8, 3, { when: moving('wave'), hint: 'How many ripples a wave of color carries: each changes the color of the cells it passes' }),
    S('Movement', 'share', 'Amount', 5, 100, 69, { unit: '%', when: moving('shuffle'), hint: 'How often the cells change color (100 %: each about 3 times a loop)' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { hint: 'How many times a loop the waves run by, or the cells change (1: slowest)' }),
  ];

  /* ---- new variations -------------------------------------------------------------------- */
  // New variation: one of the looks the style is made for, its settings varied only as far as suits it (the rest
  // back to plain): a skyline of tall cells rising from the bottom (now and then hanging from the top); a full grid
  // of big cells whose rows grow toward the base, a strip of ground left at the far side; a grid hanging from the top
  // and one rising from the bottom with ground between (now and then mirrored); a full grid in bands of short and
  // tall rows (now and then a band of ground down one side); and pills in a frame, the columns widening across it.
  // The tallest columns stay clear of the far side (with Both, of the middle) in a square frame.
  function randomize(rand) {
    const R = (a, b) => a + rand() * (b - a), I = (a, b) => Math.round(R(a, b));
    const pick = (list) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))], sign = () => (rand() < 0.5 ? -1 : 1);
    // how many cells a column may rise above the level and stay below `top` (of the reach; a square frame)
    const riseFor = (want, level, height, columns, top, reach) => Math.max(2, Math.min(want, Math.floor(((top - level / 100) * reach) / (height / 100 / columns))));
    const plain = { columns: 18, height: 193, round: 0, gap: 0, taper: 0, band: 5, vary: 0, grow: 0, side: 'bottom', level: 35, rise: 6, peak: 65, lean: 100, mirror: 'off', inset: 0, offset: 0 };
    const looks = [
      [30, () => { // a skyline
        const columns = I(14, 34), height = I(150, 220) + Math.round((columns - 14) * R(3, 8)), level = I(30, 48), lean = pick([100, -100, 0, 0, 60, -60]);
        const ridge = rand() < 0.8;
        return { side: rand() < 0.85 ? 'bottom' : 'top', columns, height, level, rise: riseFor(I(5, 9), level, height, columns, 0.86, 1), peak: ridge ? I(40, 75) : I(0, 25), lean, mirror: ridge && lean === 0 && rand() < 0.3 ? 'across' : 'off' };
      }],
      [14, () => ({ columns: I(8, 13), height: I(130, 200), grow: I(55, 85), band: pick([4, 5, 5, 6]), level: I(84, 92), rise: 0, side: rand() < 0.8 ? 'bottom' : 'top' })], // growing rows
      [20, () => { // both edges
        const columns = I(26, 40), height = I(115, 170), level = I(22, 36);
        return { side: 'both', mirror: pick(['off', 'off', 'both', 'across']), columns, height, level, rise: riseFor(I(4, 8), level, height, columns, 0.8, 0.5), peak: I(30, 70), lean: 0 };
      }],
      [20, () => ({ columns: I(22, 36), height: I(70, 110), vary: I(85, 100), band: I(4, 6), level: 100, rise: 0, offset: rand() < 0.3 ? sign() * I(12, 18) : 0 })], // bands
      [16, () => ({ round: 100, taper: sign() * I(55, 80), inset: I(4, 8), columns: I(11, 16), height: I(150, 200), level: I(45, 58), rise: I(3, 5), peak: 0 })], // pills
    ];
    let w = rand() * looks.reduce((a, [x]) => a + x, 0), i = 0;
    while (i < looks.length - 1 && (w -= looks[i][0]) > 0) i++;
    return Object.assign({}, plain, looks[i][1]());
  }

  /* ---- constants ------------------------------------------------------------------------- */
  const K = {
    vary: 1.1,      // Vary 100 %: a band's rows up to e^this times taller or shorter than a cell
    grow: 0.45,     // Grow 100 %: each band e^this times shorter than the one before it, away from the base
    wander: 2.5,    // bands: the bands' heights wander this many bands from one turn to the next
    row: [0.04, 30], // a row's height at least and at most (in cell heights)
    fade: 0.3,      // s: a cell changing color fades from one to the other in this long (Wave, Shuffle)
    ripple: 3,      // Wave: columns from one ripple to the next (fewer when the waves come closer)
    shuffle: 3,     // Shuffle: how many times a loop each cell changes at Amount 100 % (Speed 1)
    fadeSteps: 8,   // the fade drawn in this many steps (an ink laid over the old one, ever less see-through)
    seam: 0.5,      // px: square cells that touch overlap a hair, so no seam shows between them
    maxRows: 3000,  // rows a grid lays out at most (each way)
  };

  /* ---- layout ---------------------------------------------------------------------------- */
  const sideOf = (p) => (p.side === 'top' || p.side === 'both' ? p.side : 'bottom');
  const mirrorOf = (p) => { const m = p.mirror || 'off'; return { across: m === 'across' || m === 'both', down: m === 'down' || m === 'both' }; };

  // The columns: the grid's area across (inside Inset; Offset leaves a band of ground on one side) holds a whole number
  // of columns about Columns to the short side wide (an odd number when mirrored, so one stands on the middle),
  // widening across it by Taper. A side with no margin runs on past the frame in columns as wide as its last.
  // Each column: its left edge, width, mirror index (a column and its mirror image share it) and place across the
  // area (-1..1).
  function columnsOf(W, H, p) {
    const Sh = Math.min(W, H), c = Sh / clamp(num(p, 'columns', 18), 1, 400);
    const ins = (clamp(num(p, 'inset', 0), 0, 45) / 100) * Sh, off = clamp(num(p, 'offset', 0), -90, 90) / 100;
    const a0 = Math.min(W - 1, ins + Math.max(0, off) * W), a1 = Math.max(a0 + 1, W - ins - Math.max(0, -off) * W), span = a1 - a0;
    const mir = mirrorOf(p).across;
    let n = Math.max(1, Math.round(span / c));
    if (mir && n % 2 === 0) n = span / c >= n ? n + 1 : Math.max(1, n - 1);
    const tau = clamp(num(p, 'taper', 0) / 100, -0.95, 0.95), mid = (n - 1) / 2;
    const v = Array.from({ length: n }, (_, i) => {
      if (n === 1 || !tau) return 1;
      const s = mir ? (2 * Math.abs(i - mid)) / mid - 1 : (2 * i) / (n - 1) - 1;
      return 1 + tau * s;
    });
    const sum = v.reduce((a, b) => a + b, 0), w = v.map((x) => (x / sum) * span), x = [a0];
    for (let i = 0; i < n; i++) x.push(x[i] + w[i]);
    const open0 = ins === 0 && off <= 0, open1 = ins === 0 && off >= 0;
    return {
      n, a0, a1, cw: span / n, open0, open1, mir,
      left: (i) => (i < 0 ? a0 + i * w[0] : i >= n ? a1 + (i - n) * w[n - 1] : x[i]),
      width: (i) => (i < 0 ? w[0] : i >= n ? w[n - 1] : w[i]),
      m: (i) => (mir ? Math.abs(i - mid) : i),
      X: (i) => ((i < 0 ? a0 + (i + 0.5) * w[0] : i >= n ? a1 + (i - n + 0.5) * w[n - 1] : x[i] + w[i] / 2) - (a0 + a1) / 2) / (span / 2),
      // the columns that reach into [x0, x1]
      range: (x0, x1) => [open0 ? Math.min(0, Math.floor((x0 - a0) / w[0])) : 0, open1 ? Math.max(n - 1, n + Math.floor((x1 - a1) / w[n - 1])) : n - 1],
    };
  }

  // The ink (1..) of the cell in row r of the column with mirror index m, of grid g: picked at random, but never the
  // same as a cell beside it, above or below. The cells lie in a checkerboard. Five inks or more: those on its light
  // squares take any ink, and those on its dark squares one their four neighbours don't have (there always is one).
  // Four: across each row two inks take turns and down each column the other two (each row and column shifted at
  // random, so no two cells side by side are alike), and then twice each cell in turn (the light squares, then the dark
  // ones) takes an ink at random among those its four neighbours don't have. Three: a height over the cells that steps
  // one up or down from each cell to the next, its inks going round with it: the light squares stand on a slowly
  // wandering level, the dark ones one above or below. Two: the checkerboard itself.
  function inkPicker(seed, K, mirAcross) {
    const memo = new Map();
    const parity = (m, r) => (((m + r) % 2) + 2) % 2;
    const nb = (m) => [mirAcross ? Math.abs(m - 1) : m - 1, m + 1];
    // five inks or more
    const raw = (m, r, g) => Math.floor(hash(seed, m, r, 0x6a11 + 7 * g) * K) % K;
    const many = (m, r, g) => {
      if (!parity(m, r)) return raw(m, r, g);
      const [l, rt] = nb(m), used = [raw(l, r, g), raw(rt, r, g), raw(m, r - 1, g), raw(m, r + 1, g)];
      const free = [];
      for (let i = 0; i < K; i++) if (!used.includes(i)) free.push(i);
      const h = hash(seed, m, r, 0x3b7 + 7 * g);
      return free.length ? free[Math.floor(h * free.length) % free.length] : Math.floor(h * K) % K;
    };
    // four: the ink after turn s (0: the start; the light squares take theirs in turns 1 and 3, the dark ones in 2 and 4)
    const four = (m, r, g, s) => {
      const par = parity(m, r);
      if (s % 2 !== (par ? 0 : 1)) s--; // its last turn
      if (s <= 0) return 2 * ((((m + (hash(seed, r, g, 0x4a1) < 0.5 ? 1 : 0)) % 2) + 2) % 2) + ((((r + (hash(seed, m, g, 0x4b2) < 0.5 ? 1 : 0)) % 2) + 2) % 2);
      const key = ((s * 2 + g) * 65536 + (r + 32768)) * 65536 + (m + 32768);
      let v = memo.get(key);
      if (v !== undefined) return v;
      const [l, rt] = nb(m), around = [four(l, r, g, s - 1), four(rt, r, g, s - 1), four(m, r - 1, g, s - 1), four(m, r + 1, g, s - 1)];
      const free = []; // never empty: its own ink is one
      for (let i = 0; i < 4; i++) if (!around.includes(i)) free.push(i);
      v = free.length ? free[Math.floor(hash(seed, m, r, 0x4c3 + 7 * g + 131 * s) * free.length) % free.length] : four(m, r, g, s - 2);
      memo.set(key, v);
      return v;
    };
    // three
    const perm = [0, 1, 2].sort((a, b) => hash(seed, a, 0x31, 5) - hash(seed, b, 0x31, 5));
    // the light squares' level: smooth noise (knots 7 cells apart, up to 2 high, so it climbs less than a level in two
    // cells): the four next to any cell are never more than one level apart
    const level = (m, r, g) => {
      const L = 7, x = m / L, y = r / L, x0 = Math.floor(x), y0 = Math.floor(y), ex = (1 - Math.cos(Math.PI * (x - x0))) / 2, ey = (1 - Math.cos(Math.PI * (y - y0))) / 2;
      const k = (a, b) => 2 * hash(seed, a, b, 0x5c3 + 7 * g);
      const top = k(x0, y0) + (k(x0 + 1, y0) - k(x0, y0)) * ex, bot = k(x0, y0 + 1) + (k(x0 + 1, y0 + 1) - k(x0, y0 + 1)) * ex;
      return Math.floor(top + (bot - top) * ey);
    };
    const three = (m, r, g) => {
      let h;
      if (!parity(m, r)) h = 2 * level(m, r, g);
      else {
        const [l, rt] = nb(m), lv = [level(l, r, g), level(rt, r, g), level(m, r - 1, g), level(m, r + 1, g)];
        const lo = Math.min(...lv), hi = Math.max(...lv);
        h = hi > lo ? 2 * lo + 1 : 2 * lo + (hash(seed, m, r, 0x77 + 7 * g) < 0.5 ? -1 : 1);
      }
      return perm[((h % 3) + 3) % 3];
    };
    const homes3 = new Map();
    const home = (m, r, g) => { // the cell's ink in the still picture (0: the first cell ink)
      if (K >= 5) return many(m, r, g);
      if (K === 4) return four(m, r, g, 4);
      if (K <= 1) return 0;
      if (K === 2) return (parity(m, r) + (hash(seed, g, 0x2c, 1) < 0.5 ? 0 : 1)) % 2;
      const key = (g * 65536 + (r + 32768)) * 65536 + (m + 32768);
      let v = homes3.get(key);
      if (v === undefined) homes3.set(key, (v = three(m, r, g)));
      return v;
    };
    return { home, nb, parity };
  }

  // How many cells column (mirror index m, place X) of grid g stands above the lowest: at random, and as Peak has it,
  // toward the place Lean names (a ridge there, falling away to nothing; at a side, a ramp up to it)
  function extraOf(seed, p, m, X, g, mirAcross) {
    const rise = Math.round(clamp(num(p, 'rise', 6), 0, 200)), peak = clamp01(num(p, 'peak', 65) / 100), lean = clamp(num(p, 'lean', 100) / 100, -1, 1);
    if (!rise) return 0;
    const u = hash(seed, m, g, 0x5e1), x = mirAcross ? -Math.abs(X) : X;
    const bump = clamp01(1 - Math.abs(x - lean) / (1 + Math.abs(lean)));
    return Math.round(rise * ((1 - peak) * u + peak * bump));
  }

  /* ---- motion ---------------------------------------------------------------------------- */
  // How far (in cells) the column with mirror index m has risen at time t: a slow wave running across the columns,
  // Speed times a loop (whole times: seamless), from rest at frame 1
  function lifted(seed, p, m, g, t, amount) {
    if ((p.motion || 'shuffle') !== 'rise' || amount <= 0) return 0;
    const L = clamp(num(p, 'lift', 1), 0, 40) * Math.min(2, amount);
    if (!L) return 0;
    const k = Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 12))), lam = Math.max(1, num(p, 'wave', 24));
    const ph = TAU * (m / lam + 0.18 * hash(seed, m, g, 0x1f7));
    return (L * (Math.sin(TAU * k * t - ph) + Math.sin(ph))) / 2;
  }
  // Wave and Shuffle: the cells stay put and change color, each change a quick fade from one ink to the next, no two
  // cells side by side ever holding the same ink, and all back to the still picture by the loop's end. In a Wave,
  // waves of color sweep across the grid toward Angle (Wave length columns apart, Speed of them a loop past each cell),
  // each a few ripples one after another (Ripples): a ripple changes each cell once, as it passes, so the changes run
  // in lines. In a Shuffle every cell changes now and then at random (Amount: how often). A light square of the
  // checkerboard takes any ink but the one it has (with four inks or fewer, only inks none of the dark squares beside
  // it has in the still picture), its last change taking it back to its own. A dark square takes, at its own times
  // (in a Wave, as each ripple passes it, unless it has just changed), an ink none of its four have, keeps it until one
  // of them takes that ink, and then takes another none of them have (with five inks or more there always is one;
  // when it can, not the ink that square left nor those the others take next); from its last time it goes back to
  // its own ink as soon as none of its four has it. With four inks or fewer the dark squares never change. Each part
  // returns [ink it was, ink it is, when it changed (-1: never)] at time t.
  function inkMotion(seed, K, P, mode, p, amount, fade, frames, phase, tune) {
    const k = Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 12)));
    // the changes fall in [lead, end]: none at the loop's very start, and all faded in by its last frame
    const lead = 0.003, end = 1 - fade - Math.max(Math.min(0.01, 0.05 / k), 1.2 / Math.max(2, frames));
    const step = Math.max(fade, 0.01); // how close changes of one cell may come (with the fade's length)
    // Wave: Speed waves a loop pass each cell, each with Ripples ripples `gap` (of the way from one wave to the next)
    // apart: at most K.ripple columns, and never so close that a cell's changes run into each other
    const lam = Math.max(1, num(p, 'wave', 24)), ripples = Math.round(clamp(num(p, 'ripples', 3), 2, 12));
    const gap = Math.min(0.9 / ripples, Math.max(tune.ripple / lam, 2.2 * step * k, 0.5 / lam));
    const share = mode === 'wave' ? clamp01(amount) : 1; // Wave: how many cells take part (Motion under 1: fewer)
    const rate = mode === 'shuffle' ? (clamp(num(p, 'share', 69), 0, 100) / 100) * tune.shuffle * k * Math.min(2, amount) : 0;
    const most = Math.max(0, Math.floor((end - lead) / (1.6 * step))); // changes a loop at most (Shuffle)
    const recent = mode === 'wave' ? Math.max((0.6 * gap) / k, 2 * step) : 0; // Wave: a ripple's changes, this close
    const pickOf = (list, h) => list[Math.min(list.length - 1, Math.floor(h * list.length))];
    const around = (m, r) => { // a cell's neighbours, each once
      const [l, rt] = P.nb(m), out = [[l, r], [m, r - 1], [m, r + 1]];
      if (rt !== l) out.push([rt, r]);
      return out;
    };
    // a cell's change times in the loop, in order
    const times = (m, r, g, salt) => {
      const out = [];
      if (hash(seed, m, r, salt + 7 * g) >= share) return out;
      if (mode === 'wave') {
        const q = phase(m, r, g);
        for (let n = -1; n < k; n++) for (let j = 0; j < ripples; j++) {
          const t = (n + q + j * gap) / k;
          if (t >= lead && t <= end) out.push(t);
        }
      } else {
        let n = Math.min(most, Math.floor(rate + hash(seed, m, r, salt + 1 + 7 * g)));
        if (n === 1) n = hash(seed, m, r, salt + 2 + 7 * g) < 0.5 ? 0 : 2;
        const span = (end - lead) / Math.max(1, n);
        for (let i = 0; i < n; i++) out.push(lead + span * (i + 0.15 + 0.7 * hash(seed, m, r, salt + 3 + 7 * g + 131 * i)));
      }
      return out;
    };
    const flipMemo = new Map();
    // a light square's changes, in time order: { t, ink (the one it takes) }
    const flips = (m, r, g) => {
      const key = (g * 65536 + (r + 32768)) * 65536 + (m + 32768);
      let out = flipMemo.get(key);
      if (out) return out;
      out = [];
      flipMemo.set(key, out);
      const home = P.home(m, r, g);
      let pool = null; // four inks or fewer: the inks it may take (none a dark square beside it has in the still picture)
      if (K <= 4) {
        const used = around(m, r).map(([a, b]) => P.home(a, b, g));
        pool = [];
        for (let i = 0; i < K; i++) if (!used.includes(i)) pool.push(i);
        if (pool.length < 2) return out;
      }
      const T = times(m, r, g, 0x3c1);
      let prev = home;
      for (let i = 0; i < T.length - 1; i++) {
        const c = [];
        for (let x = 0; x < K; x++) if (x !== prev && (!pool || pool.includes(x))) c.push(x);
        prev = pickOf(c, hash(seed, m, r, 0x3d3 + 7 * g + 131 * i));
        out.push({ t: T[i], ink: prev });
      }
      if (prev !== home) out.push({ t: T[T.length - 1], ink: home });
      return out;
    };
    const light = (m, r, g, t) => {
      let from = P.home(m, r, g), to = from, at = -1;
      for (const e of flips(m, r, g)) {
        if (e.t > t) break;
        from = to;
        to = e.ink;
        at = e.t;
      }
      return [from, to, at];
    };
    const F = [[], [], [], []], now = [0, 0, 0, 0], at0 = [0, 0, 0, 0]; // (reused from cell to cell)
    const dark = (m, r, g, t) => {
      const home = P.home(m, r, g);
      if (K <= 4) return [home, home, -1];
      const [l, rt] = P.nb(m), nbr = rt !== l ? [l, r, m, r - 1, m, r + 1, rt, r] : [l, r, m, r - 1, m, r + 1], n4 = nbr.length / 2;
      const own = times(m, r, g, 0x4a1); // its own times
      let first = own.length ? own[0] : Infinity;
      for (let i = 0; i < n4; i++) {
        F[i] = flips(nbr[2 * i], nbr[2 * i + 1], g);
        if (F[i].length && F[i][0].t < first) first = F[i][0].t;
      }
      if (first > t) return [home, home, -1]; // nothing has happened around it yet
      now.length = n4;
      for (let i = 0; i < n4; i++) { now[i] = P.home(nbr[2 * i], nbr[2 * i + 1], g); at0[i] = 0; }
      const free = (avoid) => {
        const c = [];
        for (let i = 0; i < K; i++) if (!now.includes(i) && !avoid.includes(i)) c.push(i);
        return c;
      };
      const soon = (skip) => { // the inks the light squares beside it take next
        const out = [];
        for (let i = 0; i < n4; i++) if (i !== skip && at0[i] < F[i].length) out.push(F[i][at0[i]].ink);
        return out;
      };
      let cur = home, from = home, at = -1, oi = 0;
      for (let x = 0; ; x++) {
        // the next change: one of its own (first, on a tie) or a light square's beside it
        let bi = -1, bt = Infinity;
        for (let i = 0; i < n4; i++) if (at0[i] < F[i].length && F[i][at0[i]].t < bt) { bt = F[i][at0[i]].t; bi = i; }
        const ot = oi < own.length ? own[oi] : Infinity, et = Math.min(bt, ot);
        if (et > t) break;
        let next = cur;
        if (ot <= bt) {
          oi++;
          if (oi < own.length) {
            if (!(at >= 0 && ot - at < recent)) { // (unless it changed with this ripple already)
              let c = free([cur, ...soon(-1)]);
              if (!c.length) c = free([cur]);
              if (c.length) next = pickOf(c, hash(seed, m, r, 0x4b1 + 7 * g + 131 * oi));
            }
          } else if (!now.includes(home)) next = home; // its last time: back to its own ink, if it can
        } else {
          const e = F[bi][at0[bi]], left = now[bi];
          at0[bi]++;
          now[bi] = e.ink;
          if (oi >= own.length && !now.includes(home)) next = home; // after its last time: back as soon as it can
          else if (cur === e.ink) {
            if (oi >= own.length - 1 && !now.includes(home)) next = home; // (its last time is next: home now)
            else {
              let c = free([left, ...soon(bi)]);
              if (!c.length) c = free([left]);
              if (!c.length) c = free([]);
              next = pickOf(c, hash(seed, m, r, 0x4c7 + 7 * g + 131 * x));
            }
          }
        }
        if (next !== cur) { from = cur; cur = next; at = et; }
      }
      return [from, cur, at];
    };
    return { light, dark };
  }

  /* ---- build ----------------------------------------------------------------------------- */
  function build({ W, H, seed, p, colors, t = 0, anim, region }) {
    const R = region || { x0: 0, y0: 0, x1: W, y1: H };
    const scene = new PL.Scene(W, H, colors[0], 0);
    const nInk = Math.max(1, colors.length - 1), names = roles(colors.length);
    const L = colors.map((col, i) => (i ? scene.layer('ink-' + i, col, names[i], i) : null));
    const amount = anim ? Math.max(0, +anim.amount || 0) : 0, tt = ((t % 1) + 1) % 1;
    const Sh = Math.min(W, H), C = columnsOf(W, H, p), mir = mirrorOf(p), side = sideOf(p);
    const ins = (clamp(num(p, 'inset', 0), 0, 45) / 100) * Sh, areaH = Math.max(1, H - 2 * ins);
    const hc = Math.max(0.5, (C.cw * clamp(num(p, 'height', 193), 1, 5000)) / 100); // a cell's height (px)
    const band = Math.max(1, Math.round(num(p, 'band', 5))), vary = clamp01(num(p, 'vary', 0) / 100), grow = clamp(num(p, 'grow', 0) / 100, -1, 1);
    const level = clamp01(num(p, 'level', 35) / 100);
    const rnd = Math.min(1, clamp01(num(p, 'round', 0) / 100)), gap = (clamp(num(p, 'gap', 0), 0, 90) / 100) * C.cw;
    const seam = !rnd && !gap ? K.seam : 0;
    const P = inkPicker(seed, nInk, C.mir);
    // a row's height at rest (px): the cell's, times its band's: the bands' heights wander between short and tall, a few
    // bands alike and then a change (smooth noise over the bands, with a little of each band's own, pushed toward its
    // ends), and grow away from the base
    const knot = (k, g) => 2 * hash(seed, k, g, 0x7b1) - 1;
    const rowH = (r, g) => {
      const b = Math.floor(r / band), q = b / K.wander, k0 = Math.floor(q), e = (1 - Math.cos(Math.PI * (q - k0))) / 2;
      const v = Math.tanh(2.2 * (0.8 * (knot(k0, g) + (knot(k0 + 1, g) - knot(k0, g)) * e) + 0.2 * (2 * hash(seed, b, g, 0x7b3) - 1)));
      const f = Math.exp(vary * K.vary * v - grow * K.grow * b);
      return hc * clamp(f, K.row[0], K.row[1]);
    };
    // where row r starts at rest, out from grid g's base (px)
    const restMemo = [new Map([[0, 0]]), new Map([[0, 0]])];
    const restY = (r, g) => {
      const M = restMemo[g];
      if (M.has(r)) return M.get(r);
      let q = r, y;
      if (r > 0) {
        while (!M.has(q)) q--;
        for (y = M.get(q); q < r; q++) { y += rowH(q, g); M.set(q + 1, y); }
      } else {
        while (!M.has(q)) q++;
        for (y = M.get(q); q > r; q--) { y -= rowH(q - 1, g); M.set(q - 1, y); }
      }
      return y;
    };
    // the colors' motion (Wave, Shuffle): a wave's phase at a cell (0-1): how far along Angle it lies, in Wave lengths
    const motion = (p.motion || 'shuffle') === 'rise' ? null : p.motion || 'shuffle';
    // a change's fade, of the loop: K.fade seconds, but at most a fifth of the time from one wave (or span) to the next
    const loopS = anim ? Math.max(0.1, (+anim.frames || 240) / (+anim.fps || 24)) : 10;
    const fade = Math.min(K.fade / loopS, 0.2 / Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 12))), 0.08);
    const ang = (clamp(num(p, 'angle', 0), -720, 720) * Math.PI) / 180, lam = Math.max(1, num(p, 'wave', 24));
    // (in columns along Angle; the ripples bend in a gentle curve and are barely ragged)
    const phase = (m, r, g) => {
      const x = m, y = (restY(r, g) + restY(r + 1, g)) / 2 / C.cw, ca = Math.cos(ang), sa = Math.sin(ang);
      const along = x * ca + y * sa, across = y * ca - x * sa;
      const v = (along + Math.min(1.2, 0.06 * lam) * Math.sin((TAU * across) / 16) + 0.25 * (hash(seed, m, r, 0x5a1 + 7 * g) - 0.5)) / lam;
      return v - Math.floor(v);
    };
    const MO = motion && amount > 0 && nInk >= 2 ? inkMotion(seed, nInk, P, motion, p, amount, fade, anim ? +anim.frames || 240 : 240, phase, K) : null;
    // a moving cell's ink now: [the one it had, the one it takes, how far it has faded in (0-1)]
    const inkNow = (m, r, g) => {
      const [a, b, at] = (P.parity(m, r) ? MO.dark : MO.light)(m, r, g, tt);
      return [1 + a, 1 + b, at < 0 || fade <= 0 ? 1 : clamp01((tt - at) / fade)];
    };
    // a fading-in ink: laid over the old one, see-through by steps
    const fadeL = new Map();
    const fading = (i, q) => {
      let Ly = fadeL.get(i * 64 + q);
      if (!Ly) { Ly = scene.layer('ink-' + i + '-fade-' + q, colors[i], names[i] + ' (fading in)', i, q / K.fadeSteps); fadeL.set(i * 64 + q, Ly); }
      return Ly;
    };
    // the grids: on the bottom (rising), the top (hanging), or both, each up to half the area; mirrored Down, the
    // top one is the bottom one reflected
    const grids = side === 'both' ? [{ g: 0, dir: -1 }, { g: 1, dir: 1 }] : [{ g: 0, dir: side === 'top' ? 1 : -1 }];
    let count = 0;
    for (const G of grids) {
      const gs = mir.down && side === 'both' ? 0 : G.g; // the grid whose cells, rows and columns' heights this one takes
      const base = G.dir < 0 ? H - ins : ins, reach = side === 'both' ? areaH / 2 : areaH; // from the base to the far side
      const openBase = ins === 0, openFar = ins === 0 && side !== 'both';
      // how far the region reaches from the base (px): past it (behind) and away from it (ahead)
      const behind = G.dir < 0 ? R.y1 - base : base - R.y0, ahead = G.dir < 0 ? base - R.y0 : R.y1 - base;
      // the rows at rest, from the base out: row 0 on the base, negative ones behind it
      const rest = new Map(), Y0 = new Map();
      Y0.set(0, 0);
      let rHi = 0, y = 0;
      while (rHi < K.maxRows && y < Math.max(ahead, reach) + 3 * hc * (1 + num(p, 'lift', 1))) { const h = rowH(rHi, gs); rest.set(rHi, h); y += h; rHi++; Y0.set(rHi, y); }
      let rLo = 0;
      y = 0;
      while (-rLo < K.maxRows && y < Math.max(0, behind) + 3 * hc * (1 + num(p, 'lift', 1))) { rLo--; const h = rowH(rLo, gs); rest.set(rLo, h); y += h; Y0.set(rLo, -y); }
      // the lowest columns: the row edge nearest Level (of the reach; at 100 % all of it); and no column runs past the
      // far side: at a margin it is cut off there (its last row crossing it), and at the middle (Both) it stops at its
      // last whole row, so the two grids never touch
      let n0 = 0, cover = 0, whole = 0;
      for (let r = 0; r <= rHi; r++) if (Math.abs(Y0.get(r) - level * reach) < Math.abs(Y0.get(n0) - level * reach)) n0 = r;
      while (cover < rHi && Y0.get(cover) < reach - 0.5) cover++;
      while (whole < rHi && Y0.get(whole + 1) <= reach + 0.5) whole++;
      const cap = openFar ? Infinity : side === 'both' ? whole : cover;
      if (level >= 0.999) n0 = side === 'both' ? whole : cover;
      // where a row coordinate lies from the base (px)
      const Yat = (q) => {
        const f = Math.floor(q);
        if (f >= rHi) return Y0.get(rHi) + (q - rHi) * hc;
        if (f < rLo) return Y0.get(rLo) - (rLo - q) * hc;
        return Y0.get(f) + (q - f) * rest.get(f);
      };
      // the part of the way out from the base a cell may show in (px): from the base (or behind it, when it has no
      // margin) to the far side (or on, when that has none)
      const lo = openBase ? -Infinity : 0, hi = openFar ? Infinity : reach;
      const [i0, i1] = C.range(R.x0, R.x1);
      for (let i = i0; i <= i1; i++) {
        const xl = C.left(i), w = C.width(i);
        if (xl > R.x1 || xl + w < R.x0) continue;
        const m = C.m(i), top = Math.min(cap, Math.max(0, n0 + extraOf(seed, p, m, C.X(i), gs, C.mir)));
        const s = lifted(seed, p, m, gs, tt, amount);
        const kLo = Math.floor(rLo - s), kHi = Math.min(top, Math.ceil(rHi - s)) - 1;
        for (let k = kLo; k <= kHi; k++) {
          // the cell's way out from the base (px), clipped to where it may show
          const q0 = Yat(k + s), q1 = Yat(k + 1 + s);
          const c0 = Math.max(q0, lo), c1 = Math.min(q1, hi);
          if (c1 - c0 < 0.01) continue;
          const ya = G.dir < 0 ? base - c1 : base + c0, yb = G.dir < 0 ? base - c0 : base + c1; // ya above yb on the frame
          if (yb < R.y0 - 2 || ya > R.y1 + 2) continue;
          const g2 = gap / 2, x0 = xl + g2, x1 = xl + w - g2;
          // a gap on a side the frame's margin has cut stays shut there
          const cutA = G.dir < 0 ? c1 < q1 : c0 > q0, cutB = G.dir < 0 ? c0 > q0 : c1 < q1;
          const y0 = ya + (cutA ? 0 : g2), y1 = yb - (cutB ? 0 : g2);
          if (x1 - x0 < 0.05 || y1 - y0 < 0.05) continue;
          const rad = rnd > 0 ? (rnd * Math.min(x1 - x0, y1 - y0 + (cutA || cutB ? q1 - q0 - (c1 - c0) : 0))) / 2 : 0;
          const put = (lay) => {
            if (rnd > 0) PL.Scene.rrect(lay, x0, y0, x1 - x0, y1 - y0, cutA ? 0 : rad, cutA ? 0 : rad, cutB ? 0 : rad, cutB ? 0 : rad);
            else PL.Scene.rect(lay, x0, y0, x1 - x0 + seam, y1 - y0 + seam);
          };
          if (!MO) put(L[1 + P.home(m, k, gs)]);
          else {
            // changing color: the old ink, and the new one laid over it, ever less see-through
            const [ia, ib, f] = inkNow(m, k, gs), q = ia === ib ? K.fadeSteps : Math.round(f * f * (3 - 2 * f) * K.fadeSteps);
            put(L[q >= K.fadeSteps ? ib : ia]);
            if (q > 0 && q < K.fadeSteps) put(fading(ib, q));
          }
          count++;
        }
      }
    }
    scene.layers = scene.layers.filter((Ly) => Ly.r.length || (Ly.rr && Ly.rr.length));
    scene.status = `${count.toLocaleString()} cells`;
    return scene;
  }

  PL.tools.register({
    id: 'grid',
    name: 'Grid',
    kind: 'Pop art',
    tagline: 'Skyline of colored cells',
    about: 'A grid of colored cells in tall columns that rise from the bottom like a skyline (or hang from the top, or both, mirrored), no two cells side by side alike, printed with a grain. The rows can come in bands of their own height, the columns can widen across the frame, and the cells can round into pills and dots. In the animation the columns rise and fall in a slow wave, or the cells stay put and change colors (in waves of ripples sweeping across, or all over at random), in a seamless loop.',
    inks: {
      min: 2, max: 10, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the first cell ink
      rotateFrom: 1, // Rotate turns the cells' inks round (the ground stays)
      hint: 'The ground, then the inks the cells take at random (no two cells side by side alike).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How far the columns rise and fall (Rise), how many cells change color (Wave), or how often (Shuffle) (0: still)',
    defaults: {
      palette: 'Lagoon', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 16, frames: 240 }, // a 15 s loop
      fx: { grainOn: true, grainBlend: 'add', grain: 30, grainSize: 1, grainSpecks: 20, vignette: 0 },
    },
    build,
    randomize, // New variation: one of its looks
    zoom: true, // draws any region of its world (General's Rotation and Size)
    stillGrain: true, // print grain sits in the paper: it holds still while the columns move
    _K: K,
    _columns: columnsOf,
  });
})();
