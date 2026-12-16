/* ==========================================================================
   tools/jenga.js — Jenga: columns of stacked blocks (vector shapes).

   1. Repeat: the picture is one repeat of columns, laid side by side and on
      top of each other over the whole frame. Columns sets how many fit across
      the frame's short side, Repeat how many columns a repeat has and Height
      how tall it is (in column widths). With Mirror, the columns right of the
      repeat's middle come back mirrored on its left, moved down by Drop
      (100 %: half a repeat), so the repeat folds round a ladder column.
   2. Columns: a ladder (one ink, crossed by Rungs rungs a repeat), then
      pillars and stacks by turns. A pillar holds pairs of tall bars (Bar
      length), a dark one and a light one with a gap between them, narrower
      than the column (Inset): beside a bar the neighbouring column shows
      through, and over part of that strip the bar casts a shade (Shades: how
      many bars do). Between the pairs come a few short blocks. A stack is a
      tower of blocks in groups of one to three inks, short, middling and
      long, with white between the groups (Whites: how much; Blocks: how long
      the blocks run).
   3. Colors: the ground (also the white blocks and the gaps), the dark bars,
      a pale ink for long quiet blocks, the ladders and their rungs, the light
      bars, the shades of the light and the dark bars (the first also prints
      blocks of its own), then four inks for the stacks.
   4. Animation (Motion): by default the columns rise and fall a little in a
      slow wave that runs across them, Speed times a loop (Lift: how far;
      Wave length: how many columns a wave spans). Or they slide up or down past
      each other (Flow: neighbours opposite ways, the repeat's two halves
      opposite ways, or all one way), steadily (Slide) or in eased steps
      (Steps), Speed whole repeats a loop. Seamless; frame 1 is the still
      picture at any Motion.
   Lengths are in column widths; the columns go with the frame's short side,
   so another frame shape keeps the same picture.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);

  /* ---- colors ------------------------------------------------------------------------ */
  const ROLES = ['Ground', 'Dark bar', 'Pale', 'Ladder', 'Rungs', 'Light bar', 'Shade', 'Dark shade', 'Block 1', 'Block 2', 'Block 3', 'Block 4'];
  const GROUND = 0, DARK = 1, PALE = 2, LADDER = 3, RUNG = 4, LIGHT = 5, SHADE = 6, DSHADE = 7, B1 = 8, B2 = 9, B3 = 10, B4 = 11;
  const PALETTES = [
    { name: 'Butterscotch', colors: ['#F3F4EF', '#8B5B36', '#F4F3E3', '#EDD07A', '#EAAB42', '#F2C07D', '#D3862B', '#DFA13E', '#EA9406', '#F3F358', '#BF966A', '#EBD39C'] },
    { name: 'Avocado', colors: ['#F2F1E6', '#4E5B2A', '#EFEBD6', '#D9D27A', '#B9AE3C', '#C7D08C', '#8E8A2E', '#A7A13E', '#D98A1F', '#F2E35A', '#9C9A6A', '#E2DDAA'] },
    { name: 'Lagoon', colors: ['#F1F4F3', '#1F4E6B', '#E8F0EF', '#A9D6D2', '#4FA8B4', '#9CC6E0', '#2E7F95', '#3F95A3', '#E8673C', '#F6E26B', '#6C8FA0', '#CFE3E0'] },
    { name: 'Rose', colors: ['#F7F1EE', '#6B2E45', '#F6E9E4', '#F2C2C4', '#E58A97', '#F4B6A6', '#C2566E', '#D46F82', '#E8455E', '#FFD86B', '#B88A92', '#F3D6CF'] },
    { name: 'Cola', colors: ['#F4EFE6', '#4A2617', '#EFE6D8', '#D9B48A', '#B9824F', '#E2A983', '#8E4A2A', '#A0603A', '#C8341E', '#F2C14E', '#8C6A55', '#E6CDB2'] },
    { name: 'Riso', colors: ['#F4F1EA', '#2D4BC8', '#EFEADF', '#F7C6D9', '#F0609E', '#9FB2F0', '#C93C7E', '#E2508F', '#FF6B3D', '#FFE14A', '#7A86C7', '#F5D9C8'] },
    { name: 'Mint', colors: ['#F1F6F2', '#1F5C4A', '#E7F1EA', '#BFE3CC', '#6FC09A', '#A7D9C4', '#3B8E70', '#55A986', '#F28B3B', '#F7EB6A', '#7FA796', '#D5EBDD'] },
    { name: 'Night', colors: ['#1B1A1F', '#F2EEE4', '#26242B', '#3E4A5C', '#6E86A3', '#D9A15B', '#9A5B2A', '#B9A27E', '#E8782E', '#F4D35E', '#5C5470', '#4A4E5E'] },
    { name: 'Mono', colors: ['#F2F2EF', '#2A2A2A', '#E9E9E5', '#CFCFCA', '#A3A39E', '#BDBDB7', '#6E6E6A', '#8A8A86', '#4A4A48', '#E0E0DA', '#7D7D79', '#D8D8D2'] },
  ];
  const BASE = PALETTES[0].colors;
  const roles = () => ROLES.slice();
  const spec = () => ({ ramp: 4, accents: 8 });

  // "New colors": the default inks turned round the hue circle together (each a little off), so they keep
  // their lightness and their contrasts; the ground and the pale ink only take a hint of the new hue.
  function generate(n, rng) {
    const C = PL.color, turn = rng.float(0, 360);
    return BASE.map((hex, i) => {
      const [L, Ch, h] = C.hexToLch(hex);
      if (i === GROUND || i === PALE) return C.lch(clamp(L + rng.float(-0.01, 0.01), 0, 1), Ch * rng.float(0.8, 1.4), h + turn);
      return C.lch(clamp(L + rng.float(-0.035, 0.035), 0, 1), Ch * rng.float(0.85, 1.12), h + turn + rng.float(-14, 14));
    });
  }
  // twelve colors whatever came in: the default look's colors fill any that are missing
  function fit(colors) {
    const c = (colors || []).map(PL.color.normHex).filter(Boolean);
    return ROLES.map((_, i) => c[i] || BASE[i]);
  }
  const add = (colors) => fit(colors);

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const moving = (...ms) => (p) => ms.includes(p.motion || 'wave');
  const PARAMS = [
    S('Repeat', 'cols', 'Columns', 8, 80, 30, { rand: [16, 40], hint: 'How many columns fit across the frame\'s short side' }),
    S('Repeat', 'repeat', 'Repeat', 3, 15, 5, { step: 2, randChoices: [3, 5, 5, 5, 7, 7, 9], hint: 'How many columns a repeat has' }),
    S('Repeat', 'height', 'Height', 4, 30, 11.5, { step: 0.5, rand: [8, 16], hint: 'How tall a repeat is (in column widths)' }),
    { section: 'Repeat', key: 'mirror', label: 'Mirror', type: 'toggle', def: true, hint: 'The columns right of the repeat\'s middle come back mirrored on its left' },
    S('Repeat', 'drop', 'Drop', 0, 100, 100, { unit: '%', when: (p) => p.mirror !== false, hint: 'How far down the mirrored columns are moved (100 %: half a repeat)' }),
    S('Blocks', 'bars', 'Bar length', 1, 8, 3.6, { step: 0.1, rand: [2.4, 4.8], hint: 'How long the pillars\' tall bars are (in column widths)' }),
    S('Blocks', 'inset', 'Inset', 0, 50, 20, { unit: '%', rand: [10, 32], hint: 'How much narrower the bars are than their column: the strip beside them shows the next column' }),
    S('Blocks', 'shades', 'Shades', 0, 100, 100, { unit: '%', rand: [50, 100], hint: 'Share of the bars that cast a shade on the strip beside them' }),
    S('Blocks', 'rungs', 'Rungs', 0, 12, 4, { randChoices: [2, 4, 4, 4, 6], hint: 'How many rungs cross a ladder in a repeat' }),
    S('Blocks', 'whites', 'Whites', 0, 80, 35, { unit: '%', rand: [20, 50], hint: 'How much of a stack is left white between its groups of blocks' }),
    S('Blocks', 'blocks', 'Blocks', 50, 200, 100, { unit: '%', rand: [75, 140], hint: 'How long the stacks\' blocks run: more short ones or fewer long ones' }),
    { section: 'Movement', key: 'motion', label: 'Mode', type: 'seg', def: 'wave', hint: 'How the columns move in the animation: rise and fall a little in a slow wave, slide past each other steadily or in eased steps, or hold still',
      options: [{ value: 'wave', label: 'Wave' }, { value: 'slide', label: 'Slide' }, { value: 'steps', label: 'Steps' }, { value: 'still', label: 'Still' }] },
    S('Movement', 'lift', 'Lift', 0, 100, 25, { unit: '%', when: moving('wave'), hint: 'How far the columns rise and fall (in column widths, at Motion 1)' }),
    S('Movement', 'wavelength', 'Wave length', 2, 60, 20, { when: moving('wave'), hint: 'How many columns one wave spans: the longer, the more neighbours move together' }),
    S('Movement', 'pace', 'Speed', 1, 6, 2, { when: moving('wave'), hint: 'How many times a loop the wave runs across (1: slowest)' }),
    { section: 'Movement', key: 'flow', label: 'Flow', type: 'seg', def: 'weave', when: moving('slide', 'steps'), hint: 'Which way the columns go: neighbours opposite ways, the repeat\'s two halves opposite ways, or all up',
      options: [{ value: 'weave', label: 'Weave' }, { value: 'halves', label: 'Halves' }, { value: 'up', label: 'Up' }] },
    S('Movement', 'speed', 'Speed', 1, 4, 1, { when: moving('slide', 'steps'), hint: 'How many repeats the columns slide a loop (at Motion 1)' }),
    S('Movement', 'steps', 'Steps', 2, 12, 4, { when: moving('steps'), hint: 'How many eased steps a loop takes' }),
  ];

  /* ---- constants (lengths in column widths) --------------------------------------------- */
  const K = {
    rung: 0.82,          // a rung's thickness
    runs: [2, 1],        // the ladder's runs between the rungs, long and short by turns, about this much
    gap: 0.29,           // the gap between a pillar's two bars
    rest: 3.9,           // the short blocks between the pairs of bars: about this long in all
    restMin: 1,          // ... and at least this long (the bars give way)
    restBlocks: [0.56, 0.85, 0.55], // ... their lengths: a rung, a block, a stub
    short: 0.8, mid: 1.38, long: 2.25, // a stack's block lengths
    jitter: 0.1,         // every length a little off (this share either way)
    seam: 0.5,           // px: neighbouring blocks overlap a hair, so no seam shows between them
  };

  /* ---- one repeat ------------------------------------------------------------------------ */
  // A seeded random stream for every part of the repeat (changing one part never reshuffles another).
  const stream = (seed, a, b) => PL.rng.create(Math.floor(hash(seed, a, b, 0x6e6a) * 4294967296) >>> 0);
  const jit = (rng, v) => v * (1 + rng.float(-K.jitter, K.jitter));

  // Blocks from lengths: [{ y, h, ink, bar }], running from 0 down to the sum of their lengths.
  function lay(list) {
    let y = 0;
    return list.map(([h, ink, bar]) => { const b = { y, h, ink, bar: !!bar }; y += h; return b; });
  }

  // A ladder: runs of its ink between rungs. half: built for half the height and laid twice (so it
  // matches itself once dropped by half a repeat).
  function ladder(rng, H, rungs, half) {
    if (rungs <= 0) return lay([[H, LADDER]]);
    const L = half ? H / 2 : H, m = half ? rungs / 2 : rungs;
    const th = Array.from({ length: m }, () => jit(rng, K.rung));
    const ts = th.reduce((a, b) => a + b, 0), k = ts > 0.6 * L ? (0.6 * L) / ts : 1;
    const w = Array.from({ length: m }, (_, i) => K.runs[i % 2] * (1 + rng.float(-0.15, 0.15)));
    const ws = w.reduce((a, b) => a + b, 0), runs = L - ts * k;
    const list = [];
    for (let i = 0; i < m; i++) list.push([th[i] * k, RUNG], [(runs * w[i]) / ws, LADDER]);
    if (half) list.push(...list.map((x) => x.slice()));
    return lay(list);
  }

  // The short blocks between two pairs of bars (length R): one of a few orders, the white taking what's left.
  const RESTS = [
    [RUNG, B4, GROUND, LADDER],
    [B4, GROUND, RUNG],
    [RUNG, GROUND, B4, LADDER],
    [PALE, RUNG, GROUND],
    [GROUND, B4, RUNG, LADDER],
  ];
  function rest(rng, R) {
    const t = rng.pick(RESTS).slice();
    const ls = t.map((ink) => (ink === GROUND ? 0 : jit(rng, ink === RUNG ? K.restBlocks[0] : ink === LADDER ? K.restBlocks[2] : K.restBlocks[1])));
    const total = () => ls.reduce((a, b) => a + b, 0);
    // too short for them all: leave blocks out (from the end) until the white keeps at least a little
    while (total() > R - 0.3) {
      let j = -1;
      for (let i = t.length - 1; i >= 0; i--) if (t[i] !== GROUND) { j = i; break; }
      if (j < 0) break;
      t.splice(j, 1); ls.splice(j, 1);
    }
    const used = total(), g = t.indexOf(GROUND);
    if (g < 0) { t.push(GROUND); ls.push(Math.max(0, R - used)); } else ls[g] = Math.max(0, R - used);
    return t.map((ink, i) => [ls[i], ink]).filter((x) => x[0] > 1e-6);
  }

  // A pillar: pairs of tall bars, a dark one and a light one with a gap between them, then short blocks.
  function pillar(rng, H, p) {
    let Lb = clamp(num(p, 'bars', 3.6), 0.5, 20);
    const m = Math.max(1, Math.round(H / (2 * Lb + K.gap + K.rest)));
    const each = H / m;
    if (2 * Lb + K.gap + K.restMin > each) Lb = Math.max(0.3, (each - K.gap - K.restMin) / 2);
    const darkFirst = rng.chance(0.5), list = [];
    for (let i = 0; i < m; i++) {
      const a = darkFirst ? DARK : LIGHT, b = darkFirst ? LIGHT : DARK;
      list.push([Lb, a, true], [K.gap, GROUND, true], [Lb, b, true], ...rest(rng, each - 2 * Lb - K.gap));
    }
    return lay(list);
  }

  // A stack: groups of one to three blocks with white between them, Whites of it white.
  const GROUPS = {
    3: [[SHADE, B1, B2], [B1, B2, B4], [RUNG, B1, SHADE], [B4, SHADE, B1]],
    2: [[B1, B2], [SHADE, B1], [B4, RUNG], [B3, B4], [B2, B1]],
    1: [B3, PALE, B3, PALE, B1, B4, RUNG],
  };
  function stack(rng, H, p) {
    const whites = clamp(num(p, 'whites', 35) / 100, 0, 0.9), sc = clamp(num(p, 'blocks', 100) / 100, 0.3, 3);
    const target = (1 - whites) * H, groups = [];
    let sum = 0;
    for (let guard = 0; guard < 64; guard++) {
      const r = rng.next(), size = r < 0.5 ? 1 : r < 0.7 ? 2 : 3;
      let g;
      if (size === 3) { const c = rng.pick(GROUPS[3]); g = [[K.short, c[0]], [K.mid, c[1]], [K.short, c[2]]]; }
      else if (size === 2) { const c = rng.pick(GROUPS[2]); g = rng.chance(0.5) ? [[K.mid, c[0]], [K.short, c[1]]] : [[K.short, c[0]], [K.mid, c[1]]]; }
      else g = [[rng.chance(0.75) ? K.long : K.mid, rng.pick(GROUPS[1])]];
      g = g.map(([l, ink]) => [jit(rng, l * sc), ink]);
      const gl = g.reduce((a, x) => a + x[0], 0);
      if (groups.length && sum + gl > target * 1.08) break;
      groups.push(g); sum += gl;
      if (sum >= target * 0.92) break;
    }
    const k = sum > 0 ? target / sum : 1;
    const gaps = groups.map(() => 1 + rng.float(-0.2, 0.2)), gs = gaps.reduce((a, b) => a + b, 0);
    const list = [];
    groups.forEach((g, i) => {
      for (const [l, ink] of g) list.push([l * k, ink]);
      if (whites > 0) list.push([(whites * H * gaps[i]) / gs, GROUND]);
    });
    return lay(list);
  }

  // The repeat: slot 0 a ladder (narrower by the inset), then pillars and stacks by turns; with Mirror the
  // right-hand half again, mirrored and dropped, on the left of the next ladder.
  let tileCache = { key: '', T: null };
  function tile(seed, p) {
    const N = Math.max(3, 2 * Math.floor((Math.round(num(p, 'repeat', 5)) - 1) / 2) + 1);
    const H = clamp(num(p, 'height', 11.5), 2, 60), s = clamp(num(p, 'inset', 20) / 100, 0, 0.5);
    const mirror = p.mirror !== false, drop = clamp(num(p, 'drop', 100) / 100, 0, 1);
    const rungs = Math.max(0, Math.round(num(p, 'rungs', 4)));
    const key = [seed, N, H, s, mirror, drop, rungs, p.bars, p.shades, p.whites, p.blocks].join();
    if (tileCache.key === key) return tileCache.T;
    const slots = [];
    const half = mirror && drop === 1 && rungs % 2 === 0;
    slots.push({ role: 'ladder', w: 1 - s, side: 0, blocks: ladder(stream(seed, 0, 1), H, rungs, half), phase: hash(seed, 0, 0x9a5e, 4) * H });
    const make = (j) => {
      const role = j % 2 ? 'pillar' : 'stack', rng = stream(seed, j, 2);
      return { role, w: 1, side: -1, blocks: role === 'pillar' ? pillar(rng, H, p) : stack(rng, H, p), phase: hash(seed, j, 0x9a5e, 4) * H };
    };
    if (mirror) {
      const k = (N - 1) / 2, right = [];
      for (let j = 1; j <= k; j++) right.push(make(j));
      slots.push(...right);
      for (let j = k; j >= 1; j--) { const o = right[j - 1]; slots.push({ role: o.role, w: 1, side: 1, blocks: o.blocks, phase: (o.phase + (drop * H) / 2) % H }); }
    } else for (let j = 1; j < N; j++) slots.push(make(j));
    let x = 0;
    for (const sl of slots) { sl.x = x; x += sl.w; }
    // Shades: a bar shades the strip beside it where it meets the neighbouring block it overlaps most
    // (worked out at rest, so the shade travels with its bar)
    const shades = clamp01(num(p, 'shades', 100) / 100);
    slots.forEach((sl, j) => {
      sl.nb = sl.side < 0 ? j - 1 : sl.side > 0 ? (j + 1) % slots.length : -1;
      sl.shade = sl.blocks.map(() => null);
      if (sl.side === 0) return;
      const nb = slots[sl.nb];
      sl.blocks.forEach((b, i) => {
        if (!b.bar || b.ink === GROUND || hash(seed, j, i, 0x5ade) >= shades) return;
        const b0 = sl.phase + b.y, b1 = b0 + b.h;
        let best = 0, w0 = 0, w1 = 0;
        for (const q of nb.blocks) for (let m = -2; m <= 2; m++) {
          const q0 = nb.phase + q.y + m * H, a = Math.max(b0, q0), c = Math.min(b1, q0 + q.h);
          if (c - a > best) { best = c - a; w0 = a - b0; w1 = c - b0; }
        }
        if (best > 0) sl.shade[i] = [w0, w1];
      });
    });
    const T = { N, H, s, slots, TW: x };
    tileCache = { key, T };
    return T;
  }

  /* ---- motion ---------------------------------------------------------------------------- */
  const ease = (x) => (1 - Math.cos(Math.PI * x)) / 2;
  const stair = (x) => { const f = Math.floor(x); return f + ease(x - f); };
  // How far a column with its middle X column widths along the pattern has risen at time t (in column widths):
  // a slow wave running across the columns, Speed times round a loop (whole times: seamless), starting from rest
  function lifted(p, X, t, amount) {
    if ((p.motion || 'wave') !== 'wave') return 0;
    const A = (clamp(num(p, 'lift', 25), 0, 200) / 100) * Math.max(0, amount), lam = Math.max(1, num(p, 'wavelength', 20));
    if (!A) return 0;
    const k = Math.max(1, Math.round(clamp(num(p, 'pace', 2), 1, 12))), ph = (TAU * X) / lam;
    return A * (Math.sin(TAU * k * t - ph) + Math.sin(ph));
  }
  // How far slot j has slid at time t (in repeats; seamless: whole repeats a loop)
  function slid(T, j, p, t, amount) {
    const mode = p.motion || 'wave';
    const n = Math.round(clamp(num(p, 'speed', 1), 0, 8) * Math.max(0, amount));
    if (mode === 'wave' || mode === 'still' || n === 0) return 0;
    const flow = p.flow || 'weave', k = (T.N - 1) / 2;
    const dir = flow === 'up' ? -1 : flow === 'halves' ? (j === 0 ? 0 : j <= k ? 1 : -1) : j % 2 ? -1 : 1;
    if (!dir) return 0;
    if (mode === 'steps') {
      const m = Math.max(1, Math.round(num(p, 'steps', 4))), o = (j / T.N) * 0.999; // each column a little behind the last
      return (dir * n * (stair(t * m + o) - stair(o))) / m;
    }
    return dir * n * t;
  }

  /* ---- build ----------------------------------------------------------------------------- */
  function build({ W, H, seed, p, colors, t = 0, anim, region }) {
    const T = tile(seed, p);
    const cols = clamp(num(p, 'cols', 30), 2, 400), c = Math.min(W, H) / cols; // px a column width
    const R = region || { x0: 0, y0: 0, x1: W, y1: H };
    const scene = new PL.Scene(W, H, colors[0], 0);
    const names = roles(), L = colors.map((col, i) => (i === GROUND ? null : scene.layer('ink-' + i, col, names[i], i)));
    const Hp = T.H * c, TWp = T.TW * c, sp = T.s * c, seam = K.seam;
    const X0 = W / 2 - hash(seed, 0x0f, 1, 7) * TWp, Y0 = H / 2 - hash(seed, 0x0f, 2, 7) * Hp; // where a repeat starts
    const amount = anim ? +anim.amount || 0 : 0, tt = ((t % 1) + 1) % 1;
    const slide = T.slots.map((sl, j) => slid(T, j, p, tt, amount) * T.H);
    // where the blocks of column j of repeat rx start (px)
    const offOf = (rx, j) => { const sl = T.slots[j]; return Y0 + (sl.phase + slide[j] + lifted(p, rx * T.TW + sl.x + sl.w / 2, tt, amount)) * c; };
    let count = 0;
    const put = (ink, x, y, w, h) => {
      if (ink === GROUND || w <= 0 || h <= 0) return;
      const y0 = Math.max(y, R.y0 - 1), y1 = Math.min(y + h, R.y1 + 1);
      if (y1 <= y0) return;
      PL.Scene.rect(L[ink], x, y0, w + seam, y1 - y0 + seam);
      count++;
    };
    // the blocks of slot j (starting at o) between ya and yb: fn(block, top)
    const each = (j, o, ya, yb, fn) => {
      const sl = T.slots[j];
      for (let r = Math.floor((ya - o) / Hp) - 1; o + r * Hp < yb; r++) {
        const base = o + r * Hp;
        for (let i = 0; i < sl.blocks.length; i++) {
          const b = sl.blocks[i], y = base + b.y * c, h = b.h * c;
          if (y >= yb || y + h <= ya) continue;
          fn(b, y, i);
        }
      }
    };
    const r0 = Math.floor((R.x0 - X0) / TWp) - 1, r1 = Math.ceil((R.x1 - X0) / TWp);
    for (let rx = r0; rx <= r1; rx++) {
      T.slots.forEach((sl, j) => {
        const x = X0 + rx * TWp + sl.x * c, w = sl.w * c;
        if (x > R.x1 + 1 || x + w < R.x0 - 1) return;
        // its neighbour on the side of its bars' strips (the first column of the next repeat, past the last)
        const nrx = sl.side > 0 && sl.nb === 0 ? rx + 1 : rx, no = sl.side ? offOf(nrx, sl.nb) : 0;
        each(j, offOf(rx, j), R.y0 - 1, R.y1 + 1, (b, y, i) => {
          const h = b.h * c;
          if (!b.bar || sp <= 0) { put(b.ink, x, y, w, h); return; }
          // a bar: narrower than its column, its strip on the side toward its neighbour
          const xs = sl.side < 0 ? x : x + w - sp;
          put(b.ink, sl.side < 0 ? x + sp : x, y, w - sp, h);
          const sh = T.slots[j].shade[i], s0 = sh ? y + sh[0] * c : 0, s1 = sh ? y + sh[1] * c : 0;
          if (sh) put(b.ink === DARK ? DSHADE : SHADE, xs, s0, sp, s1 - s0);
          // the rest of the strip: the neighbouring column, showing through
          each(sl.nb, no, y, y + h, (q, qy) => {
            const a = Math.max(y, qy), e = Math.min(y + h, qy + q.h * c);
            if (!sh) { put(q.ink, xs, a, sp, e - a); return; }
            if (a < s0) put(q.ink, xs, a, sp, Math.min(e, s0) - a);
            if (e > s1) put(q.ink, xs, Math.max(a, s1), sp, e - Math.max(a, s1));
          });
        });
      });
    }
    scene.layers = scene.layers.filter((Ly) => Ly.r.length);
    scene.status = `${count.toLocaleString()} blocks`;
    return scene;
  }

  PL.tools.register({
    id: 'jenga',
    name: 'Jenga',
    kind: 'Pop art',
    tagline: 'Stacked block columns',
    about: 'Columns of stacked blocks on white, repeated like a wallpaper: a ladder crossed by rungs, pillars of tall dark and light bars that cast a shade on the strip beside them, and stacks of short and long blocks, the repeat mirrored round its middle and dropped by half. In the animation the columns rise and fall a little in a slow wave that runs across them (or slide past each other), in a seamless loop.',
    inks: {
      min: 12, max: 12, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the dark bars
      rotateFrom: 2, // Rotate turns the other inks round (the ground and the dark bars stay)
      hint: 'The ground (also the white blocks and the gaps), the dark bars, a pale ink for long quiet blocks, the ladders and their rungs, the light bars, the shades of the light and the dark bars (the first also prints blocks of its own), then four inks for the stacks.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How far the columns move (0: still)',
    defaults: {
      palette: 'Avocado', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      fx: {},
    },
    build,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    _K: K,
    _tile: tile,
  });
})();
