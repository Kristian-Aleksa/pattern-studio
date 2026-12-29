/* ==========================================================================
   tools/chips.js — Chips: rolls of stacked chips, their edges painted with
   blocks, stripes and bars, side by side (vector shapes).

   1. Rolls: long rolls of round chips laid side by side, each partly behind
      its neighbor (Spacing: how far apart, x a chip's width; In front: which
      of two neighbors is the nearer). Size: a chip's width (x the frame's
      short side); Thickness: how thick (x its width); Gaps: how far the
      chips stand apart on average (x their thickness; many touch, so their
      faces show only here and there); Variety: how much they differ in
      thickness and width; Wobble: how unevenly they're stacked.
   2. View: Angle: which way the rolls run across the page (straight down,
      or up to 90° either way); Tilt: how far
      along them they're seen (0°: side on, the chips' edges straight bands;
      more: the edges curve and the faces show).
   3. Chips: most are in the main color (Accents: the share in the others),
      in runs of one color and one kind of marking (Runs: how many to a run,
      on average); some accent chips keep the main color for their edge band
      (Two-tone). Their edges carry markings repeated round them: blocks,
      stripes, windows (two bars round a square), dashes, halves, dots or
      rings (Markings; Busy: how many round a chip); Plain: the share with
      none.
   4. Light (Light: where it comes from): each chip's edge darkens as it
      turns away from the light (Shade), in steps, like a cut gem; its face
      is darker still (Faces), its top edge drawn in a dark line (Lines).
      The shades turn warm colors toward red and cool ones toward blue.
   5. Animation (Motion): Spin (the default): each run of chips turns on its
      roll, its own way, the markings sweeping round (each chip by whole
      repeats of its markings, so the loop is seamless at any Amount);
      Slide: the rolls slide back and forth along their length, each its own
      way. Amount: how much (how far the chips turn, how far the rolls
      slide); Speed: how many times a loop. Each loop starts from the still
      frame.
   6. New variation picks one of the looks the style is made for: stacks
      seen from below, rows lying on their side, close up or far off.
   Sizes go with the frame's short side.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);
  const lerp = (a, b, u) => a + (b - a) * u;

  /* ---- colors ------------------------------------------------------------------------ */
  // The ground (it shows only between the rolls), the main color most chips take, then the accents: the first ones
  // color whole chips now and then, all of them the markings. The first preset is the one the style opens on.
  const PALETTES = [
    { name: 'Lagoon', colors: ['#1F254A', '#F8F4DE', '#2E9D9A', '#6FC8E0', '#F7B079', '#835672', '#EA5427', '#4A8EEC', '#F2A9B6', '#B6E8DC', '#222A55', '#FAF6C0', '#2FA35A'] },
    { name: 'Candy', colors: ['#2E1E26', '#FCF8E2', '#FFED43', '#E29CBB', '#FF7A45', '#41B082', '#E7E5B4', '#925660', '#ACFFD4', '#F99049', '#75E8FC', '#DA7093', '#FCDDF0', '#311F27'] },
    { name: 'Casino', colors: ['#0E3B2A', '#F4F1E8', '#C8102E', '#1C1C1E', '#0B7A4B', '#1F4E9C', '#F2C230', '#7A2E8E', '#E86A10'] },
    { name: 'Sorbet', colors: ['#3A2E3F', '#FFF6EA', '#FFB5A7', '#9ED8C4', '#F9E79F', '#C3A6E6', '#95B8D1', '#F7A9C6', '#FFD3A5', '#7E6B8F'] },
    { name: 'Riso', colors: ['#2B2B2B', '#F4EFE4', '#FF48B0', '#0078BF', '#FFE800', '#00A95C', '#FF6C2F', '#765BA7', '#F2CDCF'] },
    { name: 'Night', colors: ['#07080F', '#22273D', '#F2E8CF', '#FF5C8A', '#3DDC97', '#FFC233', '#5B8CFF', '#B388FF', '#7FE7F2'] },
    { name: 'Terra', colors: ['#2A1B14', '#F3E7D3', '#C8553D', '#E9B44C', '#6B8F71', '#8C5A3C', '#D9A07B', '#3E4C59', '#F2D0A9', '#A63D40'] },
    { name: 'Pop', colors: ['#111111', '#FFFFFF', '#E63946', '#1D3557', '#FFD60A', '#2A9D8F', '#F77F00', '#6A4C93', '#A8DADC', '#111111'] },
    { name: 'Mint', colors: ['#12302A', '#F2FBF6', '#7FD8BE', '#2F8F7A', '#FFD6A5', '#F6A6A6', '#A0C4FF', '#FDFFB6', '#1E5C50'] },
    { name: 'Mono', colors: ['#111111', '#F4F4F2', '#1C1C1C', '#8A8A87', '#C9C9C6', '#505050', '#E2E2DF'] },
  ];
  const MAIN = 1;
  const roles = (n) => ['Ground', 'Main', ...Array.from({ length: Math.max(0, n - 2) }, (_, i) => 'Accent ' + (i + 1))].slice(0, Math.max(1, n));
  const spec = (n) => ({ ramp: 2, accents: Math.max(0, n - 2) });

  // "New colors": a deep ground, a pale main color (now and then a dark one), then accents round the wheel: mostly
  // bright, some soft, a few deep
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), dark = rng.chance(0.15), out = [];
    out.push(C.lch(rng.float(0.12, 0.22), rng.float(0.02, 0.06), h + 180));
    out.push(dark ? C.lch(rng.float(0.22, 0.3), rng.float(0.03, 0.07), h) : C.lch(rng.float(0.94, 0.98), rng.float(0.015, 0.04), rng.float(70, 100)));
    for (let i = 2; i < n; i++) {
      const hi = h + (i - 2) * 137.5 + rng.float(-15, 15), kind = rng.float(0, 1);
      out.push(kind < 0.55 ? C.lch(rng.float(0.62, 0.86), rng.float(0.12, 0.2), hi) : kind < 0.8 ? C.lch(rng.float(0.86, 0.95), rng.float(0.05, 0.1), hi) : C.lch(rng.float(0.3, 0.45), rng.float(0.06, 0.12), hi));
    }
    return out;
  }
  // + adds an accent round the wheel from the last one
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (!c.length) c.push(PALETTES[0].colors[0]);
    if (c.length < 2) { c.push(PALETTES[0].colors[1]); return c; }
    const a = C.hexToLch(c[c.length - 1]), base = c.length === 2 ? [0.78, 0.15, a[2] + 60] : a;
    c.push(C.lch(clamp(base[0] > 0.6 ? base[0] - 0.12 : base[0] + 0.2, 0.3, 0.9), Math.max(0.1, base[1]), base[2] + 137.5));
    return c;
  }
  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length > n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  // A color in shade: s = how dark (0: in full light, 1: an outline's darkness). Lighter colors darken more; pale
  // colors warm up a little; warm hues turn toward red and cool ones toward blue (grays stay gray).
  const shadeMemo = new Map();
  function shade(hex, s) {
    if (s <= 0.0005) return hex;
    const key = hex + (Math.round(s * 1000) / 1000);
    let v = shadeMemo.get(key);
    if (v) return v;
    const C = PL.color, [L, Ch, H0] = C.hexToLch(hex), grey = Ch < 0.012, H = grey ? 70 : H0;
    const dL = 0.27 + Math.max(0, L - 0.7) * 0.4;
    const L2 = Math.max(0.03, L - s * dL * (L < 0.35 ? L / 0.35 : 1));
    const C2 = grey ? Ch : Ch + s * 0.04 * Math.max(0, 1 - Ch / 0.12);
    const warm = H >= 290 || H < 150, d = ((((warm ? 30 : 250) - H) % 360) + 540) % 360 - 180;
    const H2 = grey ? H : H + Math.sign(d) * Math.min(Math.abs(d), s * (warm ? 62 : 16));
    v = C.lch(L2, C2, H2);
    if (shadeMemo.size > 6000) shadeMemo.clear();
    shadeMemo.set(key, v);
    return v;
  }
  // how far apart two inks look (OKLab)
  const labOf = new Map();
  function lab(hex) {
    let v = labOf.get(hex);
    if (!v) {
      const [L, Ch, H] = PL.color.hexToLch(hex);
      v = [L, Ch * Math.cos(H * DEG), Ch * Math.sin(H * DEG)];
      if (labOf.size > 2000) labOf.clear();
      labOf.set(hex, v);
    }
    return v;
  }
  const dist = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab0]) => ({ value, label: lab0 })), ...extra });
  const sel = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'select', def, options: options.map(([value, lab0]) => ({ value, label: lab0 })), ...extra });
  const FAMS = ['blocks', 'stripes', 'windows', 'dashes', 'halves', 'dots', 'rings'];
  const PARAMS = [
    S('Rolls', 'size', 'Size', 10, 150, 42, { unit: '%', hint: 'How wide the chips are, as a share of the frame\'s short side' }),
    S('Rolls', 'thick', 'Thickness', 3, 40, 9, { unit: '%', hint: 'How thick the chips are, as a share of their width' }),
    S('Rolls', 'gaps', 'Gaps', 0, 150, 39, { unit: '%', hint: 'How far apart the chips stand on average, as a share of their thickness (many touch; their faces show in the gaps)' }),
    S('Rolls', 'spacing', 'Spacing', 40, 200, 74, { unit: '%', hint: 'How far apart the rolls are, as a share of a chip\'s width (under 100 %: each partly behind its neighbor)' }),
    S('Rolls', 'variety', 'Variety', 0, 100, 16, { unit: '%', hint: 'How much the chips differ in thickness and width' }),
    S('Rolls', 'wobble', 'Wobble', 0, 100, 38, { unit: '%', hint: 'How unevenly the chips are stacked: each run a little off its roll\'s line' }),
    S('View', 'angle', 'Angle', -90, 90, 16, { unit: '°', hint: 'Which way the rolls run across the page (0°: straight down; 90° either way: straight across)' }),
    S('View', 'tilt', 'Tilt', 0, 75, 35, { unit: '°', hint: 'How far along the rolls they\'re seen: 0° side on (the chips\' edges straight bands); more and the edges curve and the faces show' }),
    seg('View', 'overlap', 'In front', 'right', [['left', 'Left'], ['right', 'Right']], { hint: 'Which of two neighboring rolls is the nearer, covering the other' }),
    S('Chips', 'accents', 'Accents', 0, 100, 56, { unit: '%', hint: 'The share of the chips in the accent colors (the rest in the main color)' }),
    S('Chips', 'runs', 'Runs', 1, 10, 3, { hint: 'How many chips in a row share a color and a kind of marking, on average' }),
    S('Chips', 'twotone', 'Two-tone', 0, 100, 9, { unit: '%', hint: 'The share of the accent chips whose edge band is in the main color' }),
    sel('Chips', 'marks', 'Markings', 'windows', [['mixed', 'Mixed'], ['blocks', 'Blocks'], ['stripes', 'Stripes'], ['windows', 'Windows'], ['dashes', 'Dashes'], ['halves', 'Halves'], ['dots', 'Dots'], ['rings', 'Rings']], {
      hint: 'What the chips\' edges carry: all kinds (Mixed), or only blocks, stripes, windows (two bars round a square), dashes, halves, dots or rings' }),
    S('Chips', 'busy', 'Busy', 0, 100, 43, { unit: '%', hint: 'How many markings go round each chip' }),
    S('Chips', 'plain', 'Plain', 0, 100, 26, { unit: '%', hint: 'The share of the chips with no markings' }),
    S('Light', 'light', 'Light', -90, 90, 27, { unit: '°', hint: 'Where the light comes from across the rolls: from behind the nearer neighbor (-) to the side that shows (+)' }),
    S('Light', 'shade', 'Shade', 0, 200, 128, { unit: '%', hint: 'How much the chips\' edges darken as they turn away from the light' }),
    S('Light', 'faces', 'Faces', 0, 100, 57, { unit: '%', hint: 'How dark the chips\' faces are where they show' }),
    S('Light', 'lines', 'Lines', 0, 300, 120, { unit: '%', hint: 'How thick the dark line along each chip\'s top edge is (0: none)' }),
    S('Light', 'rims', 'Rims', 0, 100, 80, { unit: '%', hint: 'How bright the thin rim along each chip\'s lower edge is, where its face begins (0: none)' }),
    seg('Movement', 'motion', 'Mode', 'spin', [['spin', 'Spin'], ['slide', 'Slide']], {
      hint: 'How it moves in the animation: each run of chips turns on its roll, its own way (Spin), or the rolls slide back and forth along their length, each its own way (Slide)' }),
    S('Movement', 'amount', 'Amount', 0, 300, 39, { unit: '%', hint: 'How much it moves: how far the chips turn, how far the rolls slide (0: still)' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { hint: 'How many times a loop it all goes round (1: slowest)' }),
  ];

  /* ---- constants (lengths in the frame's short side unless noted) ------------------------- */
  const K = {
    zero: 0.4,        // the share of the chips touching the next one; the others stand off by ...
    spread: [0.35, 1.65], // ... this much to this much x their share of the average gap
    vary: [0.25, 0.05], // at 100 % Variety the chips' thickness varies up to this share either way, their width this much
    wobble: [0.06, 0.012], // at 100 % Wobble a run sits up to this far off its roll's line (x a chip's width), each chip
                      // up to this much more
    margin: 0.11,     // most markings keep this far from the edge band's top and bottom (x its height)
    light: 1.5,       // at 100 % Shade an edge darkens by this x (1 - cos) of its angle from the light ...
    deepest: 1.2,     // ... never past this (1: an outline's darkness)
    step: 0.04,       // in steps of this much (the edges show their facets)
    face: 0.95,       // a face's darkness at 100 % Faces
    line: [0.0095, 1.05], // the top edge's line at 100 % Lines: this thick (x a chip's radius), this dark
    rim: [0.08, 0.5], // the lower edge's rim: this high (x the edge band's), at 100 % Rims this much of the way to white
    spin: 1,          // Spin at 100 % Amount: about this many turns a loop (x Speed; some runs turn twice as fast)
    slide: 1.6,       // Slide: the rolls slide up to this many chips either way
    contrast: 0.14,   // a marking's ink differs from its chip's by at least this (OKLab)
    fams: [['blocks', 30], ['stripes', 30], ['windows', 16], ['dashes', 8], ['halves', 5], ['dots', 4], ['rings', 7]],
  };

  /* ---- the layout (cached): the rolls, their chips' sizes and spacing ------------------------- */
  const memo = { key: '', P: null };
  function setup(seed, p) {
    const keys = ['size', 'thick', 'gaps', 'spacing', 'variety', 'wobble', 'tilt', 'accents', 'runs', 'twotone', 'busy', 'plain'];
    const key = [seed, p.marks, ...keys.map((k) => num(p, k, -1))].join('|');
    if (memo.key === key) return memo.P;
    const R0 = PL.rng.create((Math.imul(seed | 0, 0x9e3779b1) ^ 0x43484950) >>> 0);
    const R = clamp(num(p, 'size', 42), 10, 1000) / 200, t = (clamp(num(p, 'thick', 9), 3, 200) / 100) * 2 * R;
    const tilt = clamp(num(p, 'tilt', 35), 0, 75) * DEG, G = clamp(num(p, 'gaps', 39), 0, 1000) / 100, vary = clamp01(num(p, 'variety', 16) / 100);
    const wob = clamp01(num(p, 'wobble', 38) / 100);
    const P = {
      seed: seed | 0, salt: (seed * 7919 + 17) | 0, R, t, G, k: Math.sin(tilt), cosT: Math.cos(tilt),
      Sp: (clamp(num(p, 'spacing', 74), 40, 2000) / 100) * 2 * R, pitch: t * (1 + G),
      vt: vary * K.vary[0], vr: vary * K.vary[1], wr: wob * K.wobble[0] * 2 * R, wc: wob * K.wobble[1] * 2 * R,
      runLen: clamp(num(p, 'runs', 3), 1, 50), accents: clamp01(num(p, 'accents', 56) / 100), twotone: clamp01(num(p, 'twotone', 9) / 100),
      busy: clamp01(num(p, 'busy', 43) / 100), plain: clamp01(num(p, 'plain', 26) / 100), fam: FAMS.includes(p.marks) || p.marks === 'mixed' ? p.marks : 'windows',
      ox: R0.float(0, 1),
    };
    memo.key = key; memo.P = P;
    return P;
  }

  // the inks' roles for one palette (cached): which accents color whole chips, and how often; which inks can mark
  // a chip of each color
  const planMemo = { key: '', CP: null };
  function plan(cols) {
    const key = cols.join(',');
    if (planMemo.key === key) return planMemo.CP;
    const n = cols.length, acc = [];
    for (let i = 2; i < n; i++) acc.push(i);
    // whole chips: the first accents most often
    const wAcc = acc.map((_, k) => Math.pow(0.8, k)), sAcc = wAcc.reduce((s, w) => s + w, 0);
    const pickFrom = (list, w, u) => { let x = u * w.reduce((s, v) => s + v, 0); for (let k = 0; k < list.length; k++) { if ((x -= w[k]) < 0) return list[k]; } return list[list.length - 1]; };
    // markings: any ink that stands out from the chip's: on a pale chip mostly the colorful ones darker than it (deep
    // ones now and then; on the main color the later accents most), on a deeper chip the lighter ones, the main color
    // most of all
    const marks = [];
    for (let e = 0; e < n; e++) {
      let list = [], w = [];
      const Le = lab(cols[e])[0];
      for (let i = 1; i < n; i++) {
        if (i === e) continue;
        const d = dist(cols[i], cols[e]);
        if (d < K.contrast) continue;
        const [Li, ai, bi] = lab(cols[i]), Ci = Math.hypot(ai, bi);
        list.push(i);
        const late = e === MAIN && acc.length > 1 ? 0.5 + (i - 2) / (acc.length - 1) : 1;
        w.push(Le >= 0.8 ? (0.4 + 6 * Ci) * late * (Li <= Le - 0.05 ? 1 : 0.5) * (Li < 0.33 ? 0.25 : 1) * (Ci < 0.09 && Li < 0.6 ? 0.5 : 1) : Li >= Le + 0.15 ? (i === MAIN ? 2.5 : 1) : 0.2);
      }
      if (!list.length) {
        // nothing stands out enough: the one that stands out most
        let best = e === MAIN ? (n > 2 ? 2 : 0) : MAIN, bd = -1;
        for (let i = 0; i < n; i++) { if (i !== e) { const d = dist(cols[i], cols[e]); if (d > bd) { bd = d; best = i; } } }
        list = [best]; w = [1];
      }
      marks.push({ list, w });
    }
    const CP = {
      n, nAcc: acc.length,
      pickAcc: (u) => (acc.length ? pickFrom(acc, wAcc, u) : MAIN),
      pickMark: (e, u) => pickFrom(marks[e].list, marks[e].w, u),
      sAcc,
    };
    planMemo.key = key; planMemo.CP = CP;
    return CP;
  }

  // a run's look: its chips' colors (body: the faces, edge: the band round them, mark: the markings), the kind of
  // marking, how its chips turn (Spin) and how far off the roll's line it sits (Wobble)
  function theme(P, CP, j, r) {
    const h = (k) => hash(P.salt, j, r, 20 + k);
    let body = MAIN;
    if (CP.nAcc > 0 && h(0) < P.accents) body = CP.pickAcc(h(1));
    const edge = body !== MAIN && h(2) < P.twotone ? MAIN : body;
    const mark = edge !== body ? body : CP.pickMark(edge, h(3));
    let fam = P.fam;
    if (fam === 'mixed') {
      let x = h(4) * K.fams.reduce((s, f) => s + f[1], 0);
      fam = K.fams[K.fams.length - 1][0];
      for (const [name, w] of K.fams) { if ((x -= w) < 0) { fam = name; break; } }
    }
    const turn = (h(5) < 0.5 ? -1 : 1) * (h(6) < 0.25 ? 2 : 1);
    return { body, edge, mark, fam, u: [h(7), h(8), h(9), h(10)], turn, off: (2 * h(11) - 1) * P.wr };
  }

  // a chip's markings: [from, to] round it (radians, its own), [top, bottom] across its band (0-1), and their ink
  function marksOf(P, th, j, i) {
    const h = (k) => hash(P.salt, j, i, 40 + k), out = [];
    if (h(0) < P.plain) return out;
    let fam = th.fam;
    // now and then a chip of the run is marked a little differently
    if (P.fam === 'mixed' && h(1) < 0.3) fam = K.fams[Math.floor(h(2) * K.fams.length)][0];
    const u = th.u, m = K.margin, busy = 0.5 + P.busy, ci = th.mark;
    const cnt = (a, b) => Math.max(1, Math.round(lerp(a, b, u[0]) * busy));
    const put = (a, b, t0, t1) => out.push(a, b, t0, t1, ci);
    const ph = h(3) * TAU;
    let n = 1;
    switch (fam) {
      case 'blocks': n = cnt(4, 7); break;
      case 'stripes': n = cnt(5, 8); break;
      case 'windows': n = cnt(4, 7); break;
      case 'dashes': n = cnt(3, 6); break;
      case 'halves': n = u[0] < 0.6 ? 1 : 2; break;
      case 'dots': n = cnt(9, 16); break;
      default: n = 1;
    }
    const Pa = TAU / n;
    out.n = fam === 'rings' ? 1 : n; // (turning the chip by whole repeats leaves it as it was)
    for (let q = 0; q < n; q++) {
      const c = ph + (q + 0.5) * Pa;
      switch (fam) {
        case 'blocks': {
          // a block across the band, now and then with a narrow bar beside it, or a group of stripes between the
          // blocks
          const w = Pa * lerp(0.22, 0.42, u[1]);
          put(c - w / 2, c + w / 2, m, 1 - m);
          if (u[2] < 0.3) { const b = Pa * 0.06; put(c + w / 2 + b, c + w / 2 + 2 * b, m, 1 - m); }
          else if (u[2] < 0.7) {
            const k = 2 + Math.floor(u[3] * 2), b = Pa * 0.055, g = b * 1.1, tot = k * b + (k - 1) * g, c2 = c + Pa / 2;
            for (let e = 0; e < k; e++) { const a = c2 - tot / 2 + e * (b + g); put(a, a + b, m, 1 - m); }
          }
          break;
        }
        case 'stripes': {
          const k = 2 + Math.floor(u[1] * 3), b = Pa * lerp(0.05, 0.085, u[2]), g = b * lerp(0.9, 1.7, u[3]), tot = k * b + (k - 1) * g;
          for (let s = 0; s < k; s++) { const a = c - tot / 2 + s * (b + g); put(a, a + b, m, 1 - m); }
          break;
        }
        case 'windows': {
          const b = Pa * 0.065, e = Pa * lerp(0.13, 0.21, u[1]);
          put(c - e - b, c - e, m, 1 - m);
          put(c + e, c + e + b, m, 1 - m);
          put(c - b * 0.55, c + b * 0.55, 0.36, 0.64);
          break;
        }
        case 'dashes': {
          const w = Pa * lerp(0.28, 0.55, u[1]), y0 = lerp(0.34, 0.4, u[2]);
          put(c - w / 2, c + w / 2, y0, 1 - y0);
          break;
        }
        case 'halves': {
          const w = Pa * lerp(0.35, 0.6, u[1]);
          put(c - w / 2, c + w / 2, 0, 1);
          break;
        }
        case 'dots': {
          const w = Pa * lerp(0.3, 0.45, u[1]), y0 = lerp(0.28, 0.36, u[2]);
          put(c - w / 2, c + w / 2, y0, 1 - y0);
          break;
        }
        default: {
          // a ring round the chip (now and then two)
          const hh = lerp(0.07, 0.12, u[1]), yc = [0.3, 0.5, 0.7][Math.floor(u[2] * 3)];
          put(0, TAU, yc - hh, yc + hh);
          if (u[3] < 0.3) put(0, TAU, 1 - yc - hh * 0.7, 1 - yc + hh * 0.7);
        }
      }
    }
    return out;
  }

  // the chips of roll j from the one reaching s0 to the first past s1 (and three more: the nearer ones cover it),
  // s along the roll (the chips' own thickness); each [i, s, thickness, gap, radius, run]
  function chipsOf(P, j, s0, s1) {
    const tOf = (i) => P.t * (1 + P.vt * (2 * hash(P.salt, j, i, 1) - 1));
    const gOf = (i) => {
      const u = hash(P.salt, j, i, 2);
      return u < K.zero ? 0 : (P.t * P.G / (1 - K.zero)) * lerp(K.spread[0], K.spread[1], (u - K.zero) / (1 - K.zero));
    };
    let s = -hash(P.salt, j, 0, 3) * P.pitch, i = 0;
    if (s > s0) { while (s > s0) { i--; s -= tOf(i) + gOf(i); } } else { while (s + tOf(i) + gOf(i) < s0) { s += tOf(i) + gOf(i); i++; } }
    // the run the first chip belongs to
    const starts = (q) => hash(P.salt, j, q, 4) < 1 / P.runLen;
    let run = i;
    for (let q = 0; q < 48; q++) { run = i - q; if (starts(run)) break; }
    const out = [];
    for (let extra = 0; extra < 4; i++) {
      if (starts(i)) run = i;
      const ti = tOf(i), gi = gOf(i);
      out.push({ i, s, t: ti, g: gi, R: P.R * (1 + P.vr * (2 * hash(P.salt, j, i, 5) - 1)), run, dx: (2 * hash(P.salt, j, i, 6) - 1) * P.wc });
      s += ti + gi;
      if (s > s1) extra++;
    }
    return out;
  }

  /* ---- build ------------------------------------------------------------------------------ */
  const trig = new Map(); // facets round half a chip: their angles' cosines and sines
  function trigOf(N) {
    let T = trig.get(N);
    if (!T) {
      const c = new Float64Array(N + 1), s = new Float64Array(N + 1);
      for (let k = 0; k <= N; k++) { const a = (Math.PI * k) / N; c[k] = Math.cos(a); s[k] = Math.sin(a); }
      c[N] = -1; s[N] = 0; s[0] = 0;
      T = { c, s };
      trig.set(N, T);
    }
    return T;
  }

  function build({ W, H, seed, p, colors, t = 0, anim, region }) {
    const RG = region || { x0: 0, y0: 0, x1: W, y1: H }, z = RG.z || 1;
    const cols = colors.length >= 3 ? colors : fit(colors, 3), n = cols.length;
    const Sh = Math.min(W, H), cx = W / 2, cy = H / 2;
    const P = setup(seed | 0, p), CP = plan(cols), names = roles(n);
    const scene = new PL.Scene(W, H, cols[0], 0);
    const R = P.R, kk = P.k, cosT = P.cosT;

    // the view: the rolls run along y in their own frame, side by side along x; the frame turns it by Angle
    const ang = clamp(num(p, 'angle', 16), -90, 90) * DEG, ca = Math.cos(ang), sa = Math.sin(ang);
    const nearRight = p.overlap === 'right';
    let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
    for (const [px, py] of [[RG.x0, RG.y0], [RG.x1, RG.y0], [RG.x1, RG.y1], [RG.x0, RG.y1]]) {
      const X = (px - cx) / Sh, Y = (py - cy) / Sh, x = X * ca + Y * sa, y = -X * sa + Y * ca;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
    }

    // the motion (each loop starts from the still frame)
    const tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0;
    const speed = clamp(Math.round(num(p, 'speed', 1)), 1, 6), mode = p.motion === 'slide' ? 'slide' : 'spin';
    const amt = clamp(num(p, 'amount', 39), 0, 300) / 100, k = amount > 0 && amt > 0 ? Math.max(1, Math.round(speed * amount)) : 0;
    const spinA = mode === 'spin' && k ? K.spin * amt : 0; // (turns a loop, before Speed)
    const slideD = mode === 'slide' && k ? K.slide * P.pitch * amt : 0;
    const wave = TAU * k * tt;

    // the light: the edges' darkness, facet by facet (in steps); Light turns it toward the side of each roll that
    // shows (away from its nearer neighbor)
    const thL = Math.PI / 2 + (nearRight ? 1 : -1) * clamp(num(p, 'light', 27), -90, 90) * DEG;
    const shK = (K.light * clamp(num(p, 'shade', 128), 0, 400)) / 100;
    const qFace = Math.round((K.face * clamp01(num(p, 'faces', 57) / 100)) / K.step), qMax = Math.round(K.deepest / K.step);
    const lineW = (K.line[0] * clamp(num(p, 'lines', 120), 0, 1000)) / 100, rimA = K.rim[1] * clamp01(num(p, 'rims', 80) / 100);
    const lift = (hex) => (rimA > 0 ? PL.color.mix(hex, '#FFFFFF', rimA) : hex);
    const tones = new Map();
    const tonesOf = (N) => {
      let q = tones.get(N);
      if (!q) {
        q = new Int16Array(N);
        for (let f = 0; f < N; f++) { const a = (Math.PI * (f + 0.5)) / N; q[f] = Math.min(qMax, Math.round((shK * (1 - Math.cos(a - thL))) / K.step)); }
        tones.set(N, q);
      }
      return q;
    };
    const tiny = 0.12 / (Sh * z), onePx = 1 / (Sh * z); // (heights under a fraction of a pixel are left out)

    // the rolls in view, far ones first
    const reach = R * (1 + P.vr) + P.wr + P.wc, Sp = P.Sp;
    const j0 = Math.floor((bx0 - reach) / Sp - P.ox) - 1, j1 = Math.ceil((bx1 + reach) / Sp - P.ox) + 1;
    const sLo = (by0 - R * kk) / Math.max(1e-6, cosT) - P.t * (2 + 5 * P.G), sHi = (by1 + R * kk) / Math.max(1e-6, cosT) + P.t;
    let nRolls = 0, nChips = 0;
    // each roll's shapes by pass: the faces (from under the edge band, so no hairline shows between them), the edge
    // bands, the markings, the rims and lines
    const out = [[], [], [], []];
    const xs = new Float64Array(66), yT = new Float64Array(66), yB = new Float64Array(66), yC = new Float64Array(66);
    const yF = new Float64Array(66), y1 = new Float64Array(66), y2 = new Float64Array(66);
    const px = (x, y, arr) => { arr.push(cx + (x * ca - y * sa) * Sh, cy + (x * sa + y * ca) * Sh); };
    // (a band between two curves sampled at the same x's, from index a to b: along the top left to right, back along
    // the bottom: clockwise on screen)
    const band = (top, bot, a, b) => {
      const pts = [];
      for (let q = b; q >= a; q--) px(xs[q], top[q], pts);
      for (let q = a; q <= b; q++) px(xs[q], bot[q], pts);
      return pts;
    };
    // (how far a step of shade reaches into the next: under a pixel, at most a facet)
    const reachInto = (Rc, v, N) => Math.min(Math.PI / N, (0.8 * onePx) / (Rc * Math.max(0.02, Math.sin(v))));
    // (how far down the nearest of the next three chips covers, at x: they lie nearer, covering all below their top edges)
    const coverAt = (chips, ic, x) => {
      let cov = Infinity;
      for (let f = 1; f <= 3; f++) {
        const d = chips[ic + f], u = (x - d.x) / d.R;
        if (u > -1 && u < 1) { const y = d.Y - d.R * kk * Math.sqrt(1 - u * u); if (y < cov) cov = y; }
      }
      return cov;
    };
    // (a marking from a to b round the chip's front, from t0 to t1 across its band: one shape for each step of shade)
    const markPiece = (chips, ic, N, Q, a, b, t0, t1, ci) => {
      const c = chips[ic], Rc = c.R, dA = Math.PI / N, f0 = Math.min(N - 1, Math.floor(a / dA)), f1 = Math.min(N - 1, Math.max(f0, Math.ceil(b / dA) - 1));
      for (let f = f0; f <= f1;) {
        let g = f + 1;
        while (g <= f1 && Q[g] === Q[f]) g++;
        // this step's span: its own, its ends inside the marking reaching a little into the next step
        const lo0 = Math.max(a, f * dA), hi0 = Math.min(b, g * dA);
        const lo = lo0 > a ? Math.max(a, lo0 - reachInto(Rc, lo0, N)) : lo0, hi = hi0 < b ? Math.min(b, hi0 + reachInto(Rc, hi0, N)) : hi0;
        if (hi - lo > 1e-6) {
          // its points: the ends, and the facets' corners between them
          const angs = [lo];
          for (let q = f + 1; q < g; q++) { const v = q * dA; if (v > lo && v < hi) angs.push(v); }
          angs.push(hi);
          const m = angs.length, top = [], bot = [];
          let hm = 0;
          for (let q = 0; q < m; q++) {
            const v = angs[q], x = c.x + Rc * Math.cos(v), bulge = Rc * kk * Math.sin(v), cov = coverAt(chips, ic, x);
            const ya = Math.min(c.Y + t0 * c.h - bulge, cov), yb = Math.min(c.Y + t1 * c.h - bulge, cov);
            top.push(x, ya); bot.push(x, yb);
            if (yb - ya > hm) hm = yb - ya;
          }
          if (hm > tiny) {
            const pts = [];
            for (let q = m - 1; q >= 0; q--) px(top[2 * q], top[2 * q + 1], pts);
            for (let q = 0; q < m; q++) px(bot[2 * q], bot[2 * q + 1], pts);
            out[2].push(ci + '|' + Q[f], shade(cols[ci], Q[f] * K.step), names[ci] + ' markings ' + Q[f], pts);
          }
        }
        f = g;
      }
    };
    for (let s = 0; s < j1 - j0 + 1; s++) {
      const j = nearRight ? j0 + s : j1 - s;
      const xj = (j + P.ox) * Sp, phj = hash(P.salt, j, 0, 7) * TAU; // (Slide: each roll its own way)
      const ds = slideD ? slideD * (Math.sin(wave + phj) - Math.sin(phj)) : 0;
      const chips = chipsOf(P, j, sLo - ds - Math.abs(slideD) * 2, sHi - ds + Math.abs(slideD) * 2);
      // place them: across (the run's and their own wobble) and along (Slide)
      const runs = new Map();
      for (const c of chips) {
        let th = runs.get(c.run);
        if (!th) { th = theme(P, CP, j, c.run); runs.set(c.run, th); }
        c.th = th;
        c.Y = (c.s + ds) * cosT;
        c.h = c.t * cosT;
        c.x = xj + th.off + c.dx;
      }
      let drawn = 0, strip = null;
      // (an arc's points from angle lo to hi between its curves at yTop and yBot, cut where the chips in front cover;
      // null if it doesn't show)
      const arcPts = (ic, xc, Ra, N, lo, hi, yTop, yBot) => {
        const angs = [lo], dA = Math.PI / N;
        for (let q = Math.floor(lo / dA) + 1; q * dA < hi - 1e-12; q++) if (q * dA > lo + 1e-12) angs.push(q * dA);
        angs.push(hi);
        const pts = [], m = angs.length, xv = new Float64Array(m), tv = new Float64Array(m), bv = new Float64Array(m);
        let hm = 0;
        for (let q = 0; q < m; q++) {
          const v = angs[q], x = xc + Ra * Math.cos(v), bulge = Ra * kk * Math.sin(v), cov = coverAt(chips, ic, x);
          xv[q] = x; tv[q] = yTop - bulge; bv[q] = Math.max(tv[q], Math.min(yBot - bulge, cov));
          if (bv[q] - tv[q] > hm) hm = bv[q] - tv[q];
        }
        if (hm <= tiny) return null;
        for (let q = m - 1; q >= 0; q--) px(xv[q], tv[q], pts);
        for (let q = 0; q < m; q++) px(xv[q], bv[q], pts);
        return pts;
      };
      // (an edge band from yTop to yBot: facet by facet, its steps of shade merged, each reaching a little into the next)
      const bandSteps = (ic, xc, Ra, N, Q, yTop, yBot, edge) => {
        const dA = Math.PI / N;
        for (let a = 0; a < N;) {
          let b = a + 1;
          while (b < N && Q[b] === Q[a]) b++;
          const lo = a > 0 ? Math.max(0, a * dA - reachInto(Ra, a * dA, N)) : 0, hi = b < N ? Math.min(Math.PI, b * dA + reachInto(Ra, b * dA, N)) : Math.PI;
          const pts = arcPts(ic, xc, Ra, N, lo, hi, yTop, yBot);
          if (pts) out[1].push(edge + '|' + Q[a], shade(cols[edge], Q[a] * K.step), names[edge] + ' ' + Q[a], pts);
          a = b;
        }
      };
      // (chips under two pixels thick go in strips: a run of them in one color as one band with no markings, closing
      // the gaps between them that are under a pixel; shaded in fewer steps, or under a pixel thick, in the shade of
      // their front)
      const flush = () => {
        if (!strip) return;
        const S0 = strip;
        if (S0.sub) {
          const qf = tonesOf(S0.N)[S0.N >> 1], pts = arcPts(S0.ic, S0.x, S0.R, S0.N, 0, Math.PI, S0.y0, S0.y1);
          if (pts) out[1].push(S0.edge + '|' + qf, shade(cols[S0.edge], qf * K.step), names[S0.edge] + ' ' + qf, pts);
        } else bandSteps(S0.ic, S0.x, S0.R, S0.N, tonesOf(S0.N), S0.y0, S0.y1, S0.edge);
        strip = null;
      };
      for (let ic = 0; ic < chips.length - 3; ic++) {
        const c = chips[ic], Rc = c.R;
        if (c.Y - Rc * kk > by1 || c.Y + c.h + c.g * cosT + Rc * kk < by0 || c.x - Rc > bx1 || c.x + Rc < bx0) continue;
        const Rpx = Rc * Sh * z, hpx = c.h * Sh * z, N = clamp(Math.round(Math.sqrt(Math.max(1, Rpx)) * 2.1), 6, 60), T = trigOf(N), Q = tonesOf(N), th = c.th;
        const fine = hpx >= 2, showFace = kk > 0 && (fine || c.g * cosT * Sh * z >= 1);
        if (!fine) {
          const sub = hpx < 1, Ns = sub ? 6 : Math.min(N, 10);
          if (strip && strip.edge === th.edge && strip.run === c.run && strip.last === ic - 1 && strip.N === Ns) { strip.y1 = c.Y + c.h; strip.ic = ic; strip.last = ic; }
          else { flush(); strip = { edge: th.edge, run: c.run, last: ic, ic, x: c.x, R: Rc, N: Ns, sub, y0: c.Y, y1: c.Y + c.h }; }
          drawn++;
          if (!showFace) continue;
        } else flush();
        // the arcs along the chip's front: its top edge, its bottom edge, and how far down the chips in front cover
        let anyWall = false;
        for (let q = 0; q <= N; q++) {
          const x = c.x + Rc * T.c[q], bulge = Rc * kk * T.s[q], cov = coverAt(chips, ic, x);
          xs[q] = x; yT[q] = c.Y - bulge; yB[q] = c.Y + c.h - bulge; yC[q] = cov;
          if (Math.min(yB[q], cov) - yT[q] > tiny) anyWall = true;
        }
        // the face where it shows below the edge band: down to its far side or the chip in front (drawn from the band's
        // top and a pixel under the chip in front, both drawn over it, so no hairline shows)
        if (showFace) {
          let hmax = 0;
          for (let q = 0; q <= N; q++) {
            const lo = Math.max(yB[q], Math.min(yB[q] + 2 * Rc * kk * T.s[q], yC[q]));
            if (lo - yB[q] > hmax) hmax = lo - yB[q];
            yF[q] = lo + (yC[q] <= lo + 1e-9 ? onePx : 0);
          }
          if (hmax > tiny) out[0].push(th.body + '|f', shade(cols[th.body], qFace * K.step), names[th.body] + ' faces', band(yT, yF, 0, N));
        }
        if (!fine) { flush(); continue; } // (a face shows below it: its strip ends here)
        if (!anyWall) continue;
        bandSteps(ic, c.x, Rc, N, Q, c.Y, c.Y + c.h, th.edge);
        // the markings, turned with the chip (Spin), cut where they turn out of sight, shaded as the band
        // (each chip turns by a whole number of its markings' repeats a loop, as near Amount's turns as can be)
        const M = marksOf(P, th, j, c.i), reps = M.n || 1;
        const rot = spinA && M.length ? (TAU * Math.max(1, Math.round(spinA * Math.abs(th.turn) * reps)) * Math.sign(th.turn) * k * tt) / reps : 0;
        for (let m = 0; m < M.length; m += 5) {
          const span = Math.min(TAU, M[m + 1] - M[m]), a0 = span >= TAU - 1e-9 ? 0 : (((M[m] + rot) % TAU) + TAU) % TAU;
          for (const off of [0, -TAU]) {
            const a = Math.max(0, a0 + off), b = Math.min(Math.PI, a0 + off + span);
            if (b - a > 1e-6) markPiece(chips, ic, N, Q, a, b, M[m + 2], M[m + 3], M[m + 4]);
          }
        }
        // the light rim along the lower edge (where it shows: not under the chip in front), in the band's steps
        if (rimA > 0 && K.rim[0] * hpx >= 0.4) {
          for (let q = 0; q <= N; q++) { y1[q] = Math.min(yB[q] - K.rim[0] * c.h, yC[q]); y2[q] = Math.min(yB[q], yC[q]); }
          for (let a = 0; a < N;) {
            let b = a + 1;
            while (b < N && Q[b] === Q[a]) b++;
            let hm = 0;
            for (let q = a; q <= b; q++) hm = Math.max(hm, y2[q] - y1[q]);
            if (hm > tiny) out[3].push(th.edge + '|r' + Q[a], lift(shade(cols[th.edge], Q[a] * K.step)), names[th.edge] + ' rims ' + Q[a], band(y1, y2, a, b));
            a = b;
          }
        }
        // the dark line along the top edge
        if (lineW > 0 && lineW * Rpx >= 0.3) {
          const w = lineW * Rc;
          for (let q = 0; q <= N; q++) { y1[q] = yT[q] - 0.4 * w; y2[q] = Math.min(yT[q] + 0.6 * w, Math.max(yT[q], yC[q])); }
          out[3].push(th.body + '|l', shade(cols[th.body], K.line[1]), names[th.body] + ' lines', band(y1, y2, 0, N));
        }
        drawn++;
      }
      flush();
      // this roll's shapes, in its own layers (so the nearer rolls cover it)
      for (let pass = 0; pass < 4; pass++) {
        const list = out[pass];
        for (let q = 0; q < list.length; q += 4) PL.Scene.poly(scene.layer(j + '.' + pass + '.' + list[q], list[q + 1], list[q + 2]), list[q + 3]);
        list.length = 0;
      }
      if (drawn) { nRolls++; nChips += drawn; }
    }
    scene.status = `${nRolls} rolls, ${nChips.toLocaleString('en-US')} chips`;
    return scene;
  }

  // New variation: one of the looks the style is made for, varied (the colors and the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand(), some = (q) => rand() < q, pick = (a) => a[Math.floor(rand() * a.length)];
    const looks = [['stacks', 38], ['rows', 28], ['close', 11], ['far', 11], ['steep', 7], ['flat', 5]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    const P = {
      size: r(30, 44), thick: r(8, 12.5), gaps: r(12, 40), spacing: r(56, 74), variety: r(15, 45), wobble: r(10, 40),
      angle: r(-35, 35), tilt: r(28, 44), overlap: some(0.5) ? 'left' : 'right',
      accents: r(40, 70), runs: r(2, 5), twotone: r(5, 30), marks: some(0.78) ? 'mixed' : pick(FAMS), busy: r(35, 70), plain: r(15, 40),
      light: (some(0.5) ? 1 : -1) * r(10, 40), shade: r(80, 130), faces: r(35, 60), lines: r(70, 140),
    };
    if (look === 'rows') Object.assign(P, { size: r(24, 34), thick: r(5.5, 8), gaps: r(0, 8), spacing: r(56, 70), tilt: r(12, 24), angle: (some(0.5) ? 1 : -1) * r(58, 82), wobble: r(5, 25), runs: r(1.5, 3.5), busy: r(20, 45), plain: r(30, 50), shade: r(55, 90) });
    else if (look === 'close') Object.assign(P, { size: r(60, 95), thick: r(9, 13), gaps: r(15, 45), tilt: r(28, 48), spacing: r(60, 78) });
    else if (look === 'far') Object.assign(P, { size: r(16, 24), thick: r(7, 11), gaps: r(5, 30), tilt: r(22, 40), angle: r(-70, 70) });
    else if (look === 'steep') Object.assign(P, { tilt: r(52, 68), thick: r(9, 14), gaps: r(25, 70), size: r(28, 40) });
    else if (look === 'flat') Object.assign(P, { tilt: r(10, 16), thick: r(7, 11), gaps: r(0, 12), size: r(30, 44), angle: r(-80, 80) });
    return P;
  }

  PL.tools.register({
    id: 'chips',
    name: 'Chips',
    kind: 'Pop art',
    tagline: 'Stacks of painted chips',
    about: 'Long rolls of round chips stacked side by side, each partly behind its neighbor: their edges painted with blocks, stripes, windows and dashes, shaded in steps as they turn from the light, their faces showing wherever two stand apart. In the animation the chips spin on their rolls or the rolls slide past each other, in a seamless loop.',
    inks: {
      min: 3, max: 16, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the main color
      rotateFrom: 2, // Rotate turns the accents round (the ground and the main color stay)
      hint: 'The ground (it shows between the rolls), the main color most chips take, then the accents: the first ones color whole chips now and then, all of them the markings (the later ones most of all on the main color).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How much and how often it moves (0: still)',
    recolorable: false, // the shades are mixed from the inks, so a recolor builds the scene again
    defaults: {
      palette: 'Lagoon', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      output: { ratio: '1:1' },
      fx: {},
    },
    build,
    randomize,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    _K: K,
    _setup: setup,
    _shade: shade,
  });
})();
