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
      two cells side by side ever hold the same ink, and the colors are on
      the move from the first frame. Speed times a loop; seamless. Frame 1
      is the still picture (in Wave and Shuffle, give or take a few cells
      still fading back into it).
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
    late: 0.3,      // Shuffle (five inks): the dark squares' turns this much thicker toward the loop's end (see plan)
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
  // cells side by side ever holding the same ink, and the loop running on round its end into its start. In a Wave,
  // waves of color sweep across the grid toward Angle (Wave length columns apart, Speed of them a loop past each cell),
  // each a few ripples one after another (Ripples): a ripple changes each cell once, as it passes, so the changes run
  // in lines. In a Shuffle every cell changes now and then at random (Amount: how often), the cells in view taking turns
  // so that just as many change in any stretch of the loop as in any other (no quiet spells). A light square of the
  // checkerboard takes any ink but the one it has (with four inks or fewer, only inks none of the dark squares beside
  // it has in the still picture), its last change taking it back to its own. A dark square takes, at its own times
  // (in a Wave, as each ripple passes it, unless it has just changed), an ink none of its four have, keeps it until one
  // of them takes that ink, and then takes another none of them have (with five inks or more there always is one;
  // when it can, not the ink that square left nor those the others take next); from its last time it goes back to
  // its own ink as soon as none of its four has it. With four inks or fewer the dark squares never change. Each part
  // returns [ink it was, ink it is, when it changed (NEVER: not yet)] at time t; plan(cells, jump) sets the Shuffle's
  // turns of the cells in view ([m, r, g] each; jump(a, b): how far apart two inks look), before any part is asked.
  const NEVER = -10; // (a cell that has not changed)
  function inkMotion(seed, K, P, mode, p, amount, fade, frames, phase, tune) {
    const k = Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 12)));
    // the changes fall anywhere in the loop, evenly, and the loop runs on round its end into its start: a change late
    // in it finishes fading in at the start of the next, so the colors are on the move from the very first frame
    const step = Math.max(fade, 0.01); // how close changes of one cell may come (with the fade's length)
    // Wave: Speed waves a loop pass each cell, each with Ripples ripples `gap` (of the way from one wave to the next)
    // apart: at most K.ripple columns, and never so close that a cell's changes run into each other
    const lam = Math.max(1, num(p, 'wave', 24)), ripples = Math.round(clamp(num(p, 'ripples', 3), 2, 12));
    const gap = Math.min(0.9 / ripples, Math.max(tune.ripple / lam, 2.2 * step * k, 0.5 / lam));
    const share = mode === 'wave' ? clamp01(amount) : 1; // Wave: how many cells take part (Motion under 1: fewer)
    const rate = mode === 'shuffle' ? (clamp(num(p, 'share', 69), 0, 100) / 100) * tune.shuffle * k * Math.min(2, amount) : 0;
    const minGap = 1.6 * step, most = Math.max(0, Math.floor((1 - minGap) / minGap) + 1); // Shuffle: a cell's changes
    const recent = mode === 'wave' ? Math.max((0.6 * gap) / k, 2 * step) : 0; // Wave: a ripple's changes, this close
    const pickOf = (list, h) => list[Math.min(list.length - 1, Math.floor(h * list.length))];
    const around = (m, r) => { // a cell's neighbours, each once
      const [l, rt] = P.nb(m), out = [[l, r], [m, r - 1], [m, r + 1]];
      if (rt !== l) out.push([rt, r]);
      return out;
    };
    // Shuffle: how many times a cell changes in a loop (never just once: that would only take it back to its own ink)
    const shuffles = (m, r, g, salt) => {
      let n = Math.min(most, Math.floor(rate + hash(seed, m, r, salt + 1 + 7 * g)));
      if (n === 1) n = hash(seed, m, r, salt + 2 + 7 * g) < 0.5 ? 0 : 2;
      return n;
    };
    // (a cell's key: a small whole number when it can be, quick to look up; the far ones apart, below zero)
    const keyOf = (m, r, g) => (m > -8192 && m < 8192 && r > -4096 && r < 4096 ? (g * 8192 + r + 4096) * 16384 + m + 8192 : -1 - ((g * 65536 + (r + 32768)) * 65536 + (m + 32768)));
    // Shuffle: the cells in view take turns. Those that change n times a loop change every n-th of it, in an order at
    // random, one after another an even step apart (a little off it; the light squares and the dark ones each on their
    // own), so the changes fall as thickly in any stretch of the loop as in any other, its start included (independent
    // random times would leave quiet spells here and there). With five inks or more the dark squares' turns come a
    // little thicker toward the loop's end: a light square's first changes (early in the loop, as it starts from its
    // own ink) often take the ink of a dark square beside it, which then changes too, its last ones (late, back to its
    // own) hardly ever, and the dark squares' own turns make up for it.
    let planned = null;
    const plan = (cells, jump) => {
      if (mode !== 'shuffle') return;
      planned = new Map();
      const groups = new Map();
      for (const [m, r, g] of cells) {
        const key = keyOf(m, r, g);
        if (planned.has(key)) continue;
        const dk = P.parity(m, r), salt = dk ? 0x4a1 : 0x3c1, n = shuffles(m, r, g, salt);
        planned.set(key, []);
        if (n < 2) continue;
        const gk = 2 * n + dk; // (the light squares and the dark ones apart: a light square's every change shows)
        if (!groups.has(gk)) groups.set(gk, []);
        groups.get(gk).push({ key, m, r, g, order: hash(seed, m, r, salt + 4 + 7 * g), off: hash(seed, m, r, salt + 5 + 7 * g) });
      }
      // (a dark square's turn: its place in the loop, u, through a density rising evenly from 1 - bias at the start to
      // 1 + bias at the end; less with more inks, as fewer changes then make another)
      const bias = K <= 4 ? 0 : tune.late * Math.min(1, (4 / (K - 1)) ** 2);
      const warp = (u) => (bias ? (Math.sqrt((1 - bias) * (1 - bias) + 4 * bias * u) - (1 - bias)) / (2 * bias) : u);
      // (the light squares: their order is turned round so that the loop starts on the turns whose changes show the
      // most in the colors at hand, those just after the start and the last ones just before it, still fading in: so the
      // picture is on the move from its first frame. A change at frame e shows this much in the first S frames.)
      const Fr = Math.max(1e-6, fade * frames), S = Math.min(8, frames / 4);
      const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), shows = (e) => ease((S - e) / Fr) - ease(-e / Fr);
      for (const [gk, G] of groups) {
        const n = gk >> 1, N = G.length, slots = N * n;
        G.sort((a, b) => a.order - b.order);
        let turn = 0;
        if (!(gk & 1) && jump) {
          const cFirst = new Float64Array(N), cLast = new Float64Array(N);
          for (let i = 0; i < N; i++) {
            const { m, r, g } = G[i], home = P.home(m, r, g), q = inkSeq(m, r, g, n);
            if (q.length) cFirst[i] = jump(home, q[0]);
            if (q.length === n) cLast[i] = jump(n > 1 ? q[n - 2] : home, home);
          }
          const atStart = [], atEnd = []; // [place in the order, how much its change shows]: first changes, last ones
          for (let i = 0; i < N; i++) {
            const a = shows(((i + 0.5) / slots) * frames), z = shows(((i + 0.5) / slots + (n - 1) / n - 1) * frames);
            if (a > 1e-3) atStart.push(i, a);
            if (z > 1e-3) atEnd.push(i, z);
          }
          let best = -1; // (up to 512 turns tried, fewer when the cells are very many)
          const tries = Math.max(1, Math.min(N, 512, Math.floor(2e6 / Math.max(1, (atStart.length + atEnd.length) / 2))));
          for (let c = 0, step = Math.max(1, Math.ceil(N / tries)); c < N; c += step) {
            let v = 0;
            for (let j = 0; j < atStart.length; j += 2) v += atStart[j + 1] * cFirst[(atStart[j] + c) % N];
            for (let j = 0; j < atEnd.length; j += 2) v += atEnd[j + 1] * cLast[(atEnd[j] + c) % N];
            if (v > best + 1e-9) { best = v; turn = c; }
          }
        }
        for (let i = 0; i < N; i++) {
          const c = G[(i + turn) % N], first = (i + 0.5 + 0.8 * (c.off - 0.5)) / slots, out = planned.get(c.key);
          for (let q = 0; q < n; q++) out.push(gk & 1 ? warp(first + q / n) : first + q / n);
        }
      }
    };
    // a cell's change times in the loop, in order
    const times = (m, r, g, salt) => {
      if (planned) { const pl = planned.get(keyOf(m, r, g)); if (pl) return pl; }
      const out = [];
      if (hash(seed, m, r, salt + 7 * g) >= share) return out;
      if (mode === 'wave') {
        // every ripple that reaches the cell in the loop (a wave's middle ripple at it when its phase is 0)
        const q = (((phase(m, r, g) - ((ripples - 1) / 2) * gap) % 1) + 1) % 1;
        for (let n = -1; n < k; n++) for (let j = 0; j < ripples; j++) {
          const t = (n + q + j * gap) / k;
          if (t >= 0 && t < 1) out.push(t);
        }
        out.sort((a, b) => a - b);
      } else {
        // (a cell out of view, beside one in it) at random anywhere in the loop, never closer than minGap (round the
        // loop's end too)
        const n = shuffles(m, r, g, salt), u = [];
        for (let i = 0; i < n; i++) u.push(hash(seed, m, r, salt + 3 + 7 * g + 131 * i));
        u.sort((a, b) => a - b);
        const room = 1 - n * minGap, turn = hash(seed, m, r, salt + 4 + 7 * g); // (turned round the loop: no quiet spell)
        for (let i = 0; i < n; i++) out.push((room * u[i] + i * minGap + turn) % 1);
        out.sort((a, b) => a - b);
      }
      return out;
    };
    // the inks a light square takes as it changes n times: n - 1 at random (never the one it has; with four inks or
    // fewer only those none of the dark squares beside it has in the still picture), then its own again (unless the
    // last of them already was): its change i at its time i
    const inkSeq = (m, r, g, n) => {
      const home = P.home(m, r, g), out = [];
      let pool = null;
      if (K <= 4) {
        const used = around(m, r).map(([a, b]) => P.home(a, b, g));
        pool = [];
        for (let i = 0; i < K; i++) if (!used.includes(i)) pool.push(i);
        if (pool.length < 2) return out;
      }
      let prev = home;
      for (let i = 0; i < n - 1; i++) {
        const c = [];
        for (let x = 0; x < K; x++) if (x !== prev && (!pool || pool.includes(x))) c.push(x);
        prev = pickOf(c, hash(seed, m, r, 0x3d3 + 7 * g + 131 * i));
        out.push(prev);
      }
      if (prev !== home) out.push(home);
      return out;
    };
    const flipMemo = new Map();
    // a light square's changes, in time order: { t, ink (the one it takes) }
    const flips = (m, r, g) => {
      const key = keyOf(m, r, g);
      let out = flipMemo.get(key);
      if (out) return out;
      const T = times(m, r, g, 0x3c1);
      out = inkSeq(m, r, g, T.length).map((ink, i) => ({ t: T[i], ink }));
      flipMemo.set(key, out);
      return out;
    };
    const light = (m, r, g, t) => {
      const fl = flips(m, r, g), home = P.home(m, r, g);
      let from = home, to = home, at = NEVER;
      for (const e of fl) {
        if (e.t > t) break;
        from = to;
        to = e.ink;
        at = e.t;
      }
      // not changed yet this loop: still fading back in from the end of the last one?
      if (at === NEVER && fl.length && fl[fl.length - 1].t - 1 + fade > t) return [fl.length > 1 ? fl[fl.length - 2].ink : home, fl[fl.length - 1].ink, fl[fl.length - 1].t - 1];
      return [from, to, at];
    };
    const F = [[], [], [], []], now = [0, 0, 0, 0], at0 = [0, 0, 0, 0]; // (reused from cell to cell)
    const dark = (m, r, g, t) => {
      const s = darkAt(m, r, g, t);
      if (s[2] !== NEVER || t >= fade) return s;
      const e = darkAt(m, r, g, 1); // (still fading back in from the end of the last loop?)
      return e[2] !== NEVER && e[2] - 1 + fade > t ? [e[0], e[1], e[2] - 1] : s;
    };
    const darkAt = (m, r, g, t) => {
      const home = P.home(m, r, g);
      if (K <= 4) return [home, home, NEVER];
      const [l, rt] = P.nb(m), nbr = rt !== l ? [l, r, m, r - 1, m, r + 1, rt, r] : [l, r, m, r - 1, m, r + 1], n4 = nbr.length / 2;
      const own = times(m, r, g, 0x4a1); // its own times
      let first = own.length ? own[0] : Infinity;
      for (let i = 0; i < n4; i++) {
        F[i] = flips(nbr[2 * i], nbr[2 * i + 1], g);
        if (F[i].length && F[i][0].t < first) first = F[i][0].t;
      }
      if (first > t) return [home, home, NEVER]; // nothing has happened around it yet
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
      let cur = home, from = home, at = NEVER, oi = 0;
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
            if (!(at !== NEVER && ot - at < recent)) { // (unless it changed with this ripple already)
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
    return { light, dark, plan, wave: { k, ripples, gap, share } };
  }

  /* ---- build ----------------------------------------------------------------------------- */
  // The colors' motion of the last builds: worked out once (the Shuffle's turns, the light squares' changes) for all
  // the frames of a loop, as long as the cells, the colors and the settings stay the same.
  const motionKept = [];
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
    // (how far along Angle it lies, in Wave lengths, the ripples bending in a gentle curve and barely ragged; less
    // `shift`, set once the cells in view are known, below)
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const along = (m, r, g) => {
      const x = m, y = (restY(r, g) + restY(r + 1, g)) / 2 / C.cw, across = y * ca - x * sa;
      return (x * ca + y * sa + Math.min(1.2, 0.06 * lam) * Math.sin((TAU * across) / 16) + 0.25 * (hash(seed, m, r, 0x5a1 + 7 * g) - 0.5)) / lam;
    };
    let shift = 0;
    const phase = (m, r, g) => {
      const v = along(m, r, g) - shift;
      return v - Math.floor(v);
    };
    const loopN = anim ? Math.max(2, Math.round(+anim.frames || 240)) : 240; // frames a loop
    const moKey = motion && amount > 0 && nInk >= 2 ? JSON.stringify([seed, p, colors, W, H, R.x0, R.y0, R.x1, R.y1, loopN, +anim.fps || 24, amount]) : '';
    const kept = moKey ? motionKept.find((e) => e.key === moKey) : null;
    const MO = !moKey ? null : kept ? kept.MO : inkMotion(seed, nInk, P, motion, p, amount, fade, loopN, phase, K);
    // a moving cell's ink now: [the one it had, the one it takes, how far it has faded in (0-1)]
    const inkNow = (m, r, g) => {
      const [a, b, at] = (P.parity(m, r) ? MO.dark : MO.light)(m, r, g, tt);
      if (at === NEVER || fade <= 0) return [1 + a, 1 + b, 1];
      return [1 + a, 1 + b, clamp01((tt - at) / fade)];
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
    // a cell: its old ink, and the new one laid over it, ever less see-through, while it changes color
    const draw = (m, k, gs, x0, y0, x1, y1, rad, cutA, cutB) => {
      const put = (lay) => {
        if (rnd > 0) PL.Scene.rrect(lay, x0, y0, x1 - x0, y1 - y0, cutA ? 0 : rad, cutA ? 0 : rad, cutB ? 0 : rad, cutB ? 0 : rad);
        else PL.Scene.rect(lay, x0, y0, x1 - x0 + seam, y1 - y0 + seam);
      };
      if (!MO) return put(L[1 + P.home(m, k, gs)]);
      const [ia, ib, f] = inkNow(m, k, gs), q = ia === ib ? K.fadeSteps : Math.round(f * f * (3 - 2 * f) * K.fadeSteps);
      put(L[q >= K.fadeSteps ? ib : ia]);
      if (q > 0 && q < K.fadeSteps) put(fading(ib, q));
    };
    // the cells in view, [m, row, grid, x0, y0, x1, y1, corner radius, cut on top, cut below], when the motion has yet to
    // be worked out for them (otherwise each is drawn at once)
    const cells = MO && !kept ? [] : null;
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
          if (cells) cells.push([m, k, gs, x0, y0, x1, y1, rad, cutA, cutB]);
          else draw(m, k, gs, x0, y0, x1, y1, rad, cutA, cutB);
          count++;
        }
      }
    }
    // the colors' motion, now that the cells in view are known: the Shuffle's turns, or where a Wave stands as the loop
    // starts: where the most cells in view change in its first half second (with those still fading in from the end of
    // the loop before), its busiest stretch, so it is on the move from the very first frame
    if (cells) {
      motionKept.unshift({ key: moKey, MO });
      motionKept.length = Math.min(motionKept.length, 2);
    }
    if (cells && motion === 'shuffle') {
      const lab = colors.map((c) => PL.color.hexToOklab(c)); // (how far apart two inks look)
      MO.plan(cells, (a, b) => Math.hypot(lab[1 + a][0] - lab[1 + b][0], lab[1 + a][1] - lab[1 + b][1], lab[1 + a][2] - lab[1 + b][2]));
    } else if (cells && cells.length) {
      const { k, ripples, gap: rg, share } = MO.wave, B = 240, hits = new Float64Array(B + 1);
      const a = -fade, b = Math.min(0.45, 8 / loopN), len = Math.min(0.9, k * (b - a)), mid = ((ripples - 1) / 2) * rg;
      for (const [m, r, g] of cells) {
        const dk = P.parity(m, r);
        if ((dk && nInk <= 4) || hash(seed, m, r, (dk ? 0x4a1 : 0x3c1) + 7 * g) >= share) continue; // (cells that never change)
        const v = along(m, r, g) - mid;
        // ripple j changes it in that stretch for a shift in [v + j gap - k b, + len] (round the loop)
        for (let j = 0; j < ripples; j++) {
          let lo = (v + j * rg - k * b) % 1;
          if (lo < 0) lo += 1;
          const i0 = Math.floor(lo * B), i1 = Math.floor((lo + len) * B);
          if (i1 < B) { hits[i0]++; hits[i1 + 1]--; } else { hits[i0]++; hits[B]--; hits[0]++; hits[i1 - B + 1]--; }
        }
      }
      let best = -1, run = 0;
      for (let i = 0; i < B; i++) { run += hits[i]; if (run > best) { best = run; shift = (i + 0.5) / B; } }
    }
    if (cells) for (const c of cells) draw(...c);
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
    recolorable: false, // the Shuffle's turns depend on the colors (see plan), so a recolor builds the scene again
    stillGrain: true, // print grain sits in the paper: it holds still while the columns move
    _K: K,
    _columns: columnsOf,
  });
})();
