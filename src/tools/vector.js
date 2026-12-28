/* ==========================================================================
   tools/vector.js
   Vector: a busy technical plan of hubs and the lines that run between
   them, drawn in thin vector strokes.
   1. Hubs: round places, one maybe at each site of a jittered lattice
      (Spacing apart; Hubs: how many sites hold one, the site nearest the
      middle more often; Hub size). Each is a
      pale disc with a fine cross-hatch, ringed by a thick broken yellow
      ring, with a thin light circle, a dashed circle and a green circle
      inside, and at its middle a pale core half filled with upright
      stripes, with barcode bars (or thin bars) at its sides, a magenta
      bar and a small square; red pixel blobs (Blobs) cling to the ring.
   2. Lines: flowing blue curves (the level lines of a gently waving
      field; Curves: how many), fans of blue and green curves from a hub
      out to a neighbour (Fans), with a dashed line between them, chains
      of green nodes joined by dotted magenta links (Links), a burst of
      dashed magenta curves from a point in each hub, a blue spoke through
      it, axis lines with arrows (Axes) and long dashed diagonals
      (Dashes). Width scales every line.
   3. Marks: fields of blue crosses in a big circle, or of purple pluses
      in a small one (Crosses), chains of purple pixel squares with dashed
      lines running back to the hub (Pixels), red concentric targets on a
      column of nodes (Targets) and margins of ticks and scribbled notes
      (Notes).
   4. Colors: nine inks: the ground, the ink (dashes, bars), blue, yellow,
      lime, green, red, magenta and purple; the pale fills, the hatching
      and the other tints are mixed from them.
   5. Animation (Motion): Flow: the plan runs: dashes and dots march along
      their lines, pulses run down the fans, the rings swing, the curves
      sway, the nodes pulse, the targets ripple out, a swell runs through
      the crosses and the blobs seethe. Build: a wipe sweeps across the
      whole plan, then it draws itself again, line by line, sweeping
      across. Speed times a loop; seamless, and moving from the first
      frame.
   6. New variation picks one of the looks the style is made for (the
      full plan, a crowded one, a sparse one with big hubs, a field of
      curves and marks) and varies it.
   Sizes go with the frame's short side, so another frame shape keeps the
   same plan.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);
  const frac = (x) => x - Math.floor(x);
  const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };

  /* ---- colors ------------------------------------------------------------------------ */
  // The ground, the ink (dashes and bars), then blue (curves, crosses), yellow (rings), lime (axes, cores),
  // green (nodes), red (blobs), magenta (links, bars) and purple (pixels, pluses, notes)
  const ROLES = ['Ground', 'Ink', 'Blue', 'Yellow', 'Lime', 'Green', 'Red', 'Magenta', 'Purple'];
  const GROUND = 0, INK = 1, BLUE = 2, YEL = 3, LIME = 4, GREEN = 5, RED = 6, MAG = 7, PUR = 8;
  const PALETTES = [
    { name: 'Paper', colors: ['#F2EBDD', '#2B2620', '#3D5A80', '#E0B829', '#9DBA3A', '#4F8F5A', '#C2452D', '#A8336B', '#4B2E5A'] },
    { name: 'Plan', colors: ['#F3EDEF', '#2E2A28', '#2F73E0', '#F0DC10', '#B8E62A', '#2E9F48', '#D41B22', '#C2198A', '#3B1360'] },
    { name: 'Night', colors: ['#10142A', '#E9E6F2', '#4C9BFF', '#FFD60A', '#C6FF3D', '#2FD67B', '#FF3B3B', '#FF4FC0', '#B49BFF'] },
    { name: 'Blueprint', colors: ['#1D3F91', '#EAF1FF', '#8FC3FF', '#FFE45C', '#D9FF7A', '#6FF0B0', '#FF7B6B', '#FF9AD9', '#D4C6FF'] },
    { name: 'Riso', colors: ['#F5F0E6', '#1E1B18', '#2A6FDB', '#FFC20E', '#A8E10C', '#00A95C', '#FF4D6D', '#E436A5', '#5B3FA8'] },
    { name: 'Pastel', colors: ['#FBF6F1', '#4A4340', '#7FA8E8', '#F5E37A', '#CBEA8A', '#86C79A', '#EE8C8C', '#E59AC6', '#9C8FD1'] },
    { name: 'Neon', colors: ['#0A0A0F', '#F2F2F2', '#00E5FF', '#FFF200', '#B6FF00', '#00FF85', '#FF2E4D', '#FF2EE0', '#9C6BFF'] },
    { name: 'Sunset', colors: ['#FFF1E6', '#3B1F2B', '#E8505B', '#F9A826', '#F6D743', '#14A098', '#C0392B', '#B83B5E', '#6A2C70'] },
    { name: 'Forest', colors: ['#EEF1E6', '#1F2A22', '#2D6A4F', '#D4A017', '#95D5B2', '#40916C', '#B5452B', '#8E3B5E', '#3A2F52'] },
    { name: 'Mono', colors: ['#F2F2F0', '#151515', '#3A3A3A', '#BDBDBD', '#8A8A8A', '#5A5A5A', '#2A2A2A', '#6E6E6E', '#1F1F1F'] },
  ];
  const preset = (name) => PALETTES.find((q) => q.name === name).colors;
  const PAPER = preset('Paper'), PLAN = preset('Plan');
  const roles = () => ROLES.slice();
  const spec = () => ({ ramp: 2, accents: 7 });

  // "New colors": a pale ground (now and then a dark one) and an ink to match; the seven bright inks are the Plan's
  // turned round the hue circle together (each a little off), so they keep their lightness and their contrasts
  // (lifted on a dark ground)
  function generate(n, rng) {
    const C = PL.color, dark = rng.chance(0.18), turn = rng.float(-70, 140);
    const out = dark
      ? [C.lch(rng.float(0.1, 0.17), rng.float(0.02, 0.06), rng.float(0, 360)), C.lch(rng.float(0.9, 0.95), rng.float(0.01, 0.03), rng.float(0, 360))]
      : [C.lch(rng.float(0.93, 0.97), rng.float(0.008, 0.03), rng.float(0, 360)), C.lch(rng.float(0.18, 0.26), rng.float(0.005, 0.03), rng.float(0, 360))];
    for (let i = 2; i < ROLES.length; i++) {
      const [L, Ch, h] = C.hexToLch(PLAN[i]);
      out.push(C.lch(clamp((dark ? Math.max(L, 0.62) + 0.08 : L) + rng.float(-0.04, 0.04), 0, 1), Ch * rng.float(0.85, 1.1), h + turn + rng.float(-12, 12)));
    }
    return out;
  }
  // nine colors whatever came in: the default preset's (Paper) fill any that are missing
  function fit(colors) {
    const c = (colors || []).map(PL.color.normHex).filter(Boolean);
    const out = [];
    for (let i = 0; i < ROLES.length; i++) out.push(c[i] || PAPER[i]);
    return out;
  }
  const add = (colors) => fit(colors);

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const PARAMS = [
    S('Layout', 'spacing', 'Spacing', 50, 160, 100, { unit: '%', hint: 'How far apart the hubs sit (100 %: three quarters of the frame\'s short side)' }),
    S('Layout', 'hubs', 'Hubs', 0, 100, 70, { unit: '%', hint: 'How many of the places a hub could sit hold one' }),
    S('Layout', 'hubSize', 'Hub size', 50, 130, 100, { unit: '%', hint: 'How big the hubs are (they never touch)' }),
    S('Lines', 'curves', 'Curves', 0, 24, 7, { hint: 'How many flowing blue curves run across the plan' }),
    S('Lines', 'fans', 'Fans', 0, 100, 70, { unit: '%', hint: 'How many hubs send a fan of curves out to a neighbour' }),
    S('Lines', 'links', 'Links', 0, 4, 2, { hint: 'How many chains of nodes leave each hub' }),
    S('Lines', 'axes', 'Axes', 0, 100, 80, { unit: '%', hint: 'How many hubs have axis lines with arrows through them' }),
    S('Lines', 'dashes', 'Dashes', 0, 100, 50, { unit: '%', hint: 'How many long dashed diagonals cross the plan' }),
    S('Lines', 'width', 'Width', 50, 250, 100, { unit: '%', hint: 'How thick all the lines are' }),
    S('Marks', 'crosses', 'Crosses', 0, 100, 50, { unit: '%', hint: 'How many hubs have a field of crosses (or pluses) beside them' }),
    S('Marks', 'pixels', 'Pixels', 0, 100, 50, { unit: '%', hint: 'How many hubs have a chain of pixel squares, with dashed lines back to the hub' }),
    S('Marks', 'blobs', 'Blobs', 0, 3, 2, { hint: 'How many red pixel blobs cling to each hub\'s ring' }),
    S('Marks', 'targets', 'Targets', 0, 100, 50, { unit: '%', hint: 'How many hubs have a red target on a column of nodes below them' }),
    S('Marks', 'notes', 'Notes', 0, 100, 50, { unit: '%', hint: 'How many hubs have a margin of ticks and scribbled notes beside them' }),
    seg('Movement', 'motion', 'Mode', 'flow', [['flow', 'Flow'], ['build', 'Build']], {
      hint: 'How the plan moves in the animation: it runs, its dashes marching, pulses running down the fans, rings swinging and curves swaying (Flow), or it is wiped away and draws itself again line by line (Build)' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { hint: 'How fast the plan moves (1: slowest)' }),
  ];

  /* ---- constants --------------------------------------------------------------------------- */
  // (sizes in short sides of the frame unless said)
  const K = {
    D: 0.75,          // hub sites this far apart at Spacing 100 % ...
    jitter: 0.2,      // ... each moved up to this share of that ...
    hubR: [0.27, 0.34], // ... a hub's radius (of the spacing) at Hub size 100 % ...
    near: 0.45,       // ... and never more than this share of the way to a neighbour's middle
    ring: 0.07,       // the ring's width (of the hub's radius)
    hatch: 0.011,     // the hubs' hatching: this far apart
    w: { thin: 0.0016, line: 0.0024, mid: 0.0032, thick: 0.0058, tick: 0.006 }, // line widths at Width 100 %
    field: { waves: 4, len: [1.3, 2.8], amp: [1, 0.72, 0.52, 0.36], sway: [0.035, 0.055] }, // the curves' field: waves this long, this strong, swaying (Flow) this far each way
    grid: 0.022,      // the curves are traced on a grid this fine
    cross: { step: 0.048, arm: 0.0078 }, // crosses this far apart, their arms this long (each way)
    plus: { step: 0.034, arm: 0.0046 },
    cell: 0.0118,     // a blob's pixels (diamonds) this far apart
    pixel: 0.056,     // a pixel square's side
    node: [0.0095, 0.0175], // a node's radius
    dash: { long: [0.018, 0.012], fine: [0.0065, 0.0055], dot: [0.0034, 0.0042], ring: [0.011, 0.007] }, // dash, gap
    swing: 16 * DEG,  // Flow: the rings swing this far each way
    margin: 1.8,      // features reach this far (in spacings) past their hub
  };

  /* ---- geometry helpers ------------------------------------------------------------ */
  // a circle's (or an arc's) points
  function arcPts(cx, cy, r, a0, a1, step) {
    const n = clamp(Math.ceil((Math.abs(a1 - a0) * r) / step), 6, 400), out = [];
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
    return out;
  }
  // a cubic Bezier's points
  function bez(x0, y0, x1, y1, x2, y2, x3, y3, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, v = 1 - u, a = v * v * v, b = 3 * v * v * u, c = 3 * v * u * u, d = u * u * u;
      out.push(a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3);
    }
    return out;
  }
  function lengthOf(pts) { let s = 0; for (let i = 2; i < pts.length; i += 2) s += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]); return s; }
  // the dashes along a line (dash and gap in its own units; phase in dashes: a whole one later they are as they
  // were, so they march seamlessly): each dash's points to emit
  function dashes(pts, dash, gap, phase, emit, closed) {
    const n = pts.length / 2;
    if (n < 2) return;
    const cum = new Float64Array(n);
    for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]);
    const total = cum[n - 1];
    let per = dash + gap;
    if (total <= 0 || per <= 0) return;
    if (closed) { const k = Math.max(1, Math.round(total / per)); const f = total / k / per; dash *= f; per = total / k; } // a whole number round a closed line
    const at = (d, k) => { const u = (d - cum[k]) / (cum[k + 1] - cum[k] || 1); return [pts[2 * k] + (pts[2 * k + 2] - pts[2 * k]) * u, pts[2 * k + 1] + (pts[2 * k + 3] - pts[2 * k + 1]) * u]; };
    let j = 0;
    for (let s = -frac(phase) * per; s < total; s += per) {
      const a = Math.max(0, s), b = Math.min(total, s + dash);
      if (b <= a) continue;
      while (j < n - 2 && cum[j + 1] < a) j++;
      const out = at(a, j);
      let k = j;
      while (k + 1 < n - 1 && cum[k + 1] < b) { k++; out.push(pts[2 * k], pts[2 * k + 1]); }
      out.push(...at(b, k));
      emit(out);
    }
  }
  // the first share f of a line (Build)
  function cut(pts, f) {
    if (f >= 1) return pts;
    if (f <= 0) return null;
    const goal = lengthOf(pts) * f, out = [pts[0], pts[1]];
    let s = 0;
    for (let i = 2; i < pts.length; i += 2) {
      const d = Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
      if (s + d >= goal) { const u = (goal - s) / (d || 1); out.push(pts[i - 2] + (pts[i] - pts[i - 2]) * u, pts[i - 1] + (pts[i + 1] - pts[i - 1]) * u); return out; }
      s += d; out.push(pts[i], pts[i + 1]);
    }
    return out;
  }
  // the chords of hatching (lines at angle a, sp apart, on a lattice fixed in the world) across a disc
  function hatchDisc(cx, cy, r, a, sp, emit) {
    const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, c = cx * nx + cy * ny;
    for (let s = Math.ceil((c - r) / sp) * sp; s <= c + r; s += sp) {
      const o = s - c, h = Math.sqrt(Math.max(0, r * r - o * o));
      if (h < 1e-9) continue;
      const px = cx + nx * o, py = cy + ny * o;
      emit(px - dx * h, py - dy * h, px + dx * h, py + dy * h);
    }
  }
  // smoothing (Chaikin) a traced curve
  function chaikin(pts, closed, times) {
    let p = pts;
    for (let t = 0; t < times; t++) {
      const n = p.length / 2, out = [];
      if (!closed) out.push(p[0], p[1]);
      for (let i = 0; i < (closed ? n : n - 1); i++) {
        const j = (i + 1) % n, ax = p[2 * i], ay = p[2 * i + 1], bx = p[2 * j], by = p[2 * j + 1];
        out.push(0.75 * ax + 0.25 * bx, 0.75 * ay + 0.25 * by, 0.25 * ax + 0.75 * bx, 0.25 * ay + 0.75 * by);
      }
      if (!closed) out.push(p[2 * n - 2], p[2 * n - 1]);
      p = out;
    }
    if (closed) p.push(p[0], p[1]);
    return p;
  }
  // the level lines of a field sampled on a grid (nx x ny cells from (gx, gy), step apart) at each level
  function contours(V, nx, ny, gx, gy, step, levels) {
    const out = [], W1 = nx + 1;
    for (let li = 0; li < levels.length; li++) {
      const lv = levels[li], segs = [], pos = new Map();
      const edge = (i, j, horiz) => {
        const id = 2 * (j * W1 + i) + (horiz ? 0 : 1);
        if (!pos.has(id)) {
          const a = V[j * W1 + i], b = horiz ? V[j * W1 + i + 1] : V[(j + 1) * W1 + i], u = (lv - a) / (b - a);
          pos.set(id, horiz ? [gx + (i + u) * step, gy + j * step] : [gx + i * step, gy + (j + u) * step]);
        }
        return id;
      };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = V[j * W1 + i], b = V[j * W1 + i + 1], c = V[(j + 1) * W1 + i + 1], d = V[(j + 1) * W1 + i];
        const k = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (d > lv ? 1 : 0);
        if (k === 0 || k === 15) continue;
        const T = () => edge(i, j, true), B = () => edge(i, j + 1, true), L = () => edge(i, j, false), R = () => edge(i + 1, j, false);
        const mid = (a + b + c + d) / 4 > lv;
        switch (k) {
          case 1: case 14: segs.push([L(), B()]); break;
          case 2: case 13: segs.push([B(), R()]); break;
          case 3: case 12: segs.push([L(), R()]); break;
          case 4: case 11: segs.push([T(), R()]); break;
          case 6: case 9: segs.push([T(), B()]); break;
          case 7: case 8: segs.push([L(), T()]); break;
          case 5: if (mid) { segs.push([L(), T()]); segs.push([B(), R()]); } else { segs.push([L(), B()]); segs.push([T(), R()]); } break;
          case 10: if (mid) { segs.push([T(), R()]); segs.push([L(), B()]); } else { segs.push([L(), T()]); segs.push([B(), R()]); } break;
        }
      }
      // join the pieces into lines
      const ends = new Map();
      segs.forEach((s, si) => { for (const e of s) { if (!ends.has(e)) ends.set(e, []); ends.get(e).push(si); } });
      const used = new Uint8Array(segs.length);
      for (let si = 0; si < segs.length; si++) {
        if (used[si]) continue;
        used[si] = 1;
        const chain = [segs[si][0], segs[si][1]];
        for (let dir = 0; dir < 2; dir++) {
          for (;;) {
            const tail = dir ? chain[0] : chain[chain.length - 1], nb = (ends.get(tail) || []).find((x) => !used[x]);
            if (nb == null) break;
            used[nb] = 1;
            const nxt = segs[nb][0] === tail ? segs[nb][1] : segs[nb][0];
            if (dir) chain.unshift(nxt); else chain.push(nxt);
          }
        }
        const closed = chain.length > 3 && chain[0] === chain[chain.length - 1];
        if (closed) chain.pop();
        const pts = [];
        for (const e of chain) pts.push(...pos.get(e));
        out.push({ li, pts, closed });
      }
    }
    return out;
  }

  /* ---- the plan's world ------------------------------------------------------------- */
  // Everything is placed in the world (short sides, from the frame's middle), so another view (General's
  // Rotation and Size) shows more of the same plan. Hubs sit at the sites of a jittered lattice; each one's
  // features come from random draws of its own (one stream per kind of feature, so changing one setting never
  // reshuffles the rest)
  function settings(p) {
    return {
      D: (K.D * clamp(num(p, 'spacing', 100), 20, 400)) / 100,
      hubs: clamp01(num(p, 'hubs', 70) / 100),
      size: clamp(num(p, 'hubSize', 100), 10, 400) / 100,
      curves: clamp(Math.round(num(p, 'curves', 7)), 0, 60),
      fans: clamp01(num(p, 'fans', 70) / 100),
      links: clamp(num(p, 'links', 2), 0, 12),
      axes: clamp01(num(p, 'axes', 80) / 100),
      dashes: clamp01(num(p, 'dashes', 50) / 100),
      width: clamp(num(p, 'width', 100), 10, 1000) / 100,
      crosses: clamp01(num(p, 'crosses', 50) / 100),
      pixels: clamp01(num(p, 'pixels', 50) / 100),
      blobs: clamp(Math.round(num(p, 'blobs', 2)), 0, 8),
      targets: clamp01(num(p, 'targets', 50) / 100),
      notes: clamp01(num(p, 'notes', 50) / 100),
    };
  }
  function world(seed, P) {
    const D = P.D, s32 = (a, b, c) => (Math.floor(hash(seed, a, b, c) * 4294967296) >>> 0) || 1;
    const rngOf = (i, j, kind) => PL.rng.create(s32(i * 73856093 + kind * 19349663, j * 83492791 + kind, 0x9e37 + kind));
    const ox = hash(seed, 11, 12, 13) * D, oy = hash(seed, 14, 15, 16) * D;
    const ci = Math.round(-ox / D - 0.5), cj = Math.round(-oy / D - 0.5); // the site nearest the middle holds a hub more often (so a frame is seldom empty)
    const sites = new Map();
    function site(i, j) {
      const key = i + ',' + j;
      if (sites.has(key)) return sites.get(key);
      const r = rngOf(i, j, 1), here = r.next() < (i === ci && j === cj ? Math.min(1, P.hubs * 2) : P.hubs);
      const h = here ? { i, j, x: (i + 0.5 + r.float(-K.jitter, K.jitter)) * D + ox, y: (j + 0.5 + r.float(-K.jitter, K.jitter)) * D + oy, r0: D * r.float(K.hubR[0], K.hubR[1]) * P.size } : null;
      sites.set(key, h);
      return h;
    }
    const hubs = new Map();
    // a hub, with its radius kept off its neighbours' and all its features
    function hub(i, j) {
      const key = i + ',' + j;
      if (hubs.has(key)) return hubs.get(key);
      const b = site(i, j);
      if (!b) { hubs.set(key, null); return null; }
      let near = Infinity;
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
        if (!a && !c) continue;
        const o = site(i + a, j + c);
        if (o) near = Math.min(near, Math.hypot(o.x - b.x, o.y - b.y));
      }
      const H = { i, j, x: b.x, y: b.y, r: Math.min(b.r0, K.near * near) };
      hubs.set(key, H);
      const R = H.r;
      // ring: a broken thick ring, now and then a short piece in a gap
      { const r = rngOf(i, j, 2), n = r.int(2, 4), cuts = [];
        let a = r.float(0, TAU);
        for (let k = 0; k < n; k++) { const gap = r.float(8, 34) * DEG; cuts.push([a, a + gap]); a += gap + r.float(0.5, 1.6); }
        H.ring = { cuts, piece: r.chance(0.6) ? r.int(0, n - 1) : -1, ph: r.next() };
        H.core = { kind: r.chance(0.55) ? 'bars' : 'blocks', dx: r.float(-0.04, 0.04) * R, dy: r.float(-0.03, 0.05) * R, green: [r.float(0.02, 0.08) * R, r.float(-0.04, 0.03) * R, r.float(0.44, 0.52) * R] }; }
      // blobs: red pixel blobs at the ring's inside
      { const r = rngOf(i, j, 3);
        H.blobs = [];
        for (let k = 0; k < P.blobs; k++) {
          const a = (k ? H.blobs[0].a + r.float(0.7, 1.4) * r.sign() : r.float(-2.2, 0.6)), big = k === 0;
          H.blobs.push({ a, d: r.float(0.74, 0.86) * R, sx: (big ? r.float(0.3, 0.42) : r.float(0.14, 0.22)) * R, sy: (big ? r.float(0.18, 0.26) : r.float(0.13, 0.2)) * R, n: r.float(0, 100), ph: r.next() });
        } }
      // the fan: blue and green curves out to a neighbour (one further along: right or down)
      { const r = rngOf(i, j, 5);
        H.fan = null;
        if (r.next() < P.fans) {
          const order = [[1, 1], [1, 0], [0, 1], [-1, 1], [1, -1]];
          for (let q = order.length - 1; q > 0; q--) { const e = Math.floor(r.next() * (q + 1)), t = order[q]; order[q] = order[e]; order[e] = t; } // shuffled (a sort with a random comparison isn't the same twice)
          for (const [a, c] of order) {
            const o = site(i + a, j + c);
            if (!o) continue;
            const to = Math.atan2(o.y - H.y, o.x - H.x), qa = to + r.float(-0.45, 0.45);
            const qx = H.x + 0.84 * R * Math.cos(qa), qy = H.y + 0.84 * R * Math.sin(qa), lines = [];
            const back = Math.atan2(H.y - o.y, H.x - o.x), n = r.int(8, 13);
            for (let k = 0; k < n; k++) {
              const u = n > 1 ? k / (n - 1) : 0.5, ta = back + (u - 0.5) * r.float(2.6, 3.4) + r.float(-0.12, 0.12);
              const far = r.chance(0.25), tr = (far ? r.float(1.3, 2.4) : r.float(0.55, 1.15)) * o.r0;
              lines.push({ ta, tr, bend: r.float(0.2, 0.9) * (u < 0.5 ? -1 : 1), color: r.chance(0.62) ? BLUE : GREEN, w: r.chance(0.18) ? 'mid' : 'thin', ph: r.next() });
            }
            H.fan = { to: [i + a, j + c], qx, qy, lines, dashed: r.chance(0.7) };
            break;
          }
        } }
      // the burst: dashed magenta curves out of a point in the hub, a blue spoke through it and the middle (across from the fan's foot)
      { const r = rngOf(i, j, 4), turn = r.float(-0.15, 0.15), a = H.fan ? Math.atan2(H.fan.qy - H.y, H.fan.qx - H.x) + Math.PI + turn : r.float(0, TAU);
        H.burst = { a, x: H.x + 0.5 * R * Math.cos(a), y: H.y + 0.5 * R * Math.sin(a), n: r.int(5, 8), spread: r.float(1.0, 1.6), bend: r.float(-0.6, 0.6), far: r.float(1.6, 2.6) * R, ph: r.next() }; }
      // links: chains of nodes wandering off the ring
      { const r = rngOf(i, j, 6), n = Math.floor(P.links + r.next() * 0.999), o = H.fan && site(H.fan.to[0], H.fan.to[1]);
        H.links = [];
        for (let c = 0; c < n; c++) {
          const over = c === 0 && o, to = over ? Math.atan2(o.y - H.y, o.x - H.x) : 0; // over: heading for the fan's neighbour
          let a = over ? to + r.float(-0.7, 0.7) : r.float(0, TAU), x = H.x + R * r.float(0.75, 1.05) * Math.cos(a), y = H.y + R * r.float(0.75, 1.05) * Math.sin(a);
          const m = over ? r.int(6, 9) : r.int(4, 8), nodes = [];
          let dir = a + r.float(-0.8, 0.8);
          for (let k = 0; k < m; k++) {
            nodes.push({ x, y, r: r.float(K.node[0], K.node[1]), hatch: r.chance(0.25), ph: r.next() });
            dir += r.float(-0.9, 0.9);
            if (over) { let d = Math.atan2(o.y - y, o.x - x) - dir; d = Math.atan2(Math.sin(d), Math.cos(d)); dir += d * 0.45; }
            const st = r.float(0.035, 0.075);
            x += st * Math.cos(dir); y += st * Math.sin(dir);
          }
          H.links.push({ nodes, ph: r.next() });
        } }
      // the target: concentric red rings on a column of hatched nodes, below the hub
      { const r = rngOf(i, j, 7);
        H.target = r.next() < P.targets ? { a: Math.PI / 2 + r.float(-0.35, 0.35), n: r.int(3, 5), at: r.int(1, 3), rings: r.int(4, 6), ph: r.next() } : null; }
      // pixels: a chain of pixel squares, dashed lines running back to the hub
      { const r = rngOf(i, j, 8);
        H.pixels = null;
        if (r.next() < P.pixels) {
          const a = r.float(0, TAU), d = R * r.float(1.3, 2.8), dir = a + r.float(-0.9, 0.9), n = r.int(5, 8), sq = K.pixel * r.float(0.85, 1.1), list = [];
          for (let k = 0; k < n; k++) {
            const off = r.chance(0.12) ? r.float(1.2, 2.2) * sq * r.sign() : r.float(-0.15, 0.15) * sq;
            list.push({ x: H.x + d * Math.cos(a) + k * 1.36 * sq * Math.cos(dir) - off * Math.sin(dir), y: H.y + d * Math.sin(a) + k * 1.36 * sq * Math.sin(dir) + off * Math.cos(dir), ph: r.next() });
          }
          const ga = a + r.float(-0.5, 0.5);
          H.pixels = { list, sq, rot: r.float(8, 22) * DEG, gx: H.x + R * 0.96 * Math.cos(ga), gy: H.y + R * 0.96 * Math.sin(ga), bend: r.float(-0.25, 0.25) };
        } }
      // crosses: a big circle of blue crosses, or a small one of purple pluses
      { const r = rngOf(i, j, 9);
        H.field = null;
        if (r.next() < P.crosses) {
          const big = r.chance(0.6), a = r.float(0, TAU);
          H.field = big
            ? { kind: 'x', x: H.x + R * r.float(1.2, 2.5) * Math.cos(a), y: H.y + R * r.float(1.2, 2.5) * Math.sin(a), r: R * r.float(1.5, 2.1) }
            : { kind: '+', x: H.x + R * r.float(0.95, 1.25) * Math.cos(a), y: H.y + R * r.float(0.95, 1.25) * Math.sin(a), r: R * r.float(0.5, 0.75) };
        } }
      // notes: ticks and scribbles in a margin beside the hub
      { const r = rngOf(i, j, 10);
        H.notes = r.next() < P.notes ? { side: r.sign(), gap: r.float(0.03, 0.08), top: r.float(-0.9, -0.3) * R, len: r.float(1.1, 1.8) * R, seed: r.int(1, 1e9) } : null; }
      // axes: an upright line with arrows both ends and one across with an arrow at its end, and two yellow lines
      { const r = rngOf(i, j, 11);
        H.axes = r.next() < P.axes ? { vx: r.float(-0.06, 0.06) * R, up: r.float(1.6, 3) * R, down: r.float(2.2, 4) * R, left: r.float(1, 1.6) * R, right: r.float(2.5, 4.5) * R, yx: r.float(-0.35, -0.2) * R, yy: r.float(-0.5, -0.35) * R, yl: r.float(3, 5) * R } : null; }
      return H;
    }
    return { D, ox, oy, site, hub, rngOf };
  }

  /* ---- the curves' field ------------------------------------------------------------- */
  function waves(seed) {
    const r = PL.rng.create((Math.floor(hash(seed, 0x51, 0x52, 0x53) * 4294967296) >>> 0) || 1), out = [];
    for (let m = 0; m < K.field.waves; m++) {
      const a = r.float(0, TAU), len = r.float(K.field.len[0], K.field.len[1]);
      out.push({ kx: (TAU / len) * Math.cos(a), ky: (TAU / len) * Math.sin(a), ph: r.float(0, TAU), amp: K.field.amp[m], sway: (TAU / len) * r.float(K.field.sway[0], K.field.sway[1]), tph: r.float(0, TAU) });
    }
    return out;
  }

  /* ---- build ------------------------------------------------------------------------------- */
  function build({ W, H, seed, p, colors, t = 0, anim, region, transparent = false }) {
    const R = region || { x0: 0, y0: 0, x1: W, y1: H };
    const C = PL.color, Sh = Math.min(W, H), cols = fit(colors), mx = W / 2, my = H / 2;
    const scene = new PL.Scene(W, H, cols[GROUND], GROUND);
    const P = settings(p), WD = world(seed | 0, P), D = WD.D;
    // the motion: Flow runs the plan k times a loop; Build wipes it away and draws it again (sweeping across) k times a loop
    const tt = frac(t), amount = anim ? Math.max(0, +anim.amount || 0) : 0, motion = p.motion || 'flow';
    const k = amount > 0 ? Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 6) * amount)) : 0;
    const flow = k && motion === 'flow', build = k && motion === 'build';
    const run = (ph) => (flow ? frac(k * tt + (ph || 0)) : 0); // 0 … 1 round a loop
    // Build: from the whole plan a wipe sweeps across (left to right), then it is drawn again, sweeping across, by the loop's end
    const sweep = (wx) => clamp01((wx - (R.x0 - mx) / Sh + 0.1) / ((R.x1 - R.x0) / Sh + 0.2));
    const shown = (wx, len = 0.12) => {
      if (!build) return 1;
      const c = frac(k * tt), s = sweep(wx);
      if (c < 0.42) return 1 - smooth((c - 0.3 * s) / (0.04 + len * 0.25));
      return smooth((c - 0.42 - 0.4 * s) / (0.04 + len * 0.3));
    };
    // world -> pixels, and the region in the world (with room for lines that reach in)
    const X = (x) => mx + x * Sh, Y = (y) => my + y * Sh, px = (v) => v * Sh;
    const wx0 = (R.x0 - mx) / Sh, wy0 = (R.y0 - my) / Sh, wx1 = (R.x1 - mx) / Sh, wy1 = (R.y1 - my) / Sh;
    const inView = (x0, y0, x1, y1, pad = 0.02) => x1 > wx0 - pad && x0 < wx1 + pad && y1 > wy0 - pad && y0 < wy1 + pad;
    const discIn = (x, y, r) => inView(x - r, y - r, x + r, y + r);
    const lw = (kind) => px(K.w[kind] * P.width), step = Math.max(1.5, Sh * 0.004);
    // the tints
    const g = cols[GROUND], light = C.luminance(g) > 0.4;
    const T = {
      fill: C.mix(g, cols[YEL], 0.3), hatch: C.mix(g, cols[YEL], 0.58), core: C.mix(g, cols[LIME], 0.32), coreHatch: C.mix(g, cols[LIME], 0.62),
      salmon: C.mix(C.mix(cols[RED], cols[YEL], 0.45), g, 0.42), crimson: C.mix(cols[RED], cols[PUR], 0.35), teal: C.mix(cols[BLUE], cols[GREEN], 0.4),
      white: light ? C.mix(g, '#FFFFFF', 0.85) : C.mix(g, cols[INK], 0.3), inner: C.mix(g, '#FFFFFF', light ? 0.12 : 0), spot: C.mix(cols[YEL], cols[RED], 0.35), dots: C.mix(g, cols[PUR], 0.12), scribble: C.mix(cols[PUR], g, 0.3),
    };
    // the layers, in drawing order
    const L = {};
    const lay = (key, fill, name, ci, cap) => { const l = scene.layer(key, fill, name, ci); if (cap) l.cap = cap; L[key] = l; return l; };
    lay('diag', T.salmon, 'Dashed diagonals', undefined, 'butt');
    lay('hubFill', T.fill, 'Hub fills');
    lay('hubHatch', T.hatch, 'Hub hatching', undefined, 'butt');
    lay('hubInner', T.inner, 'Hub middles');
    lay('fieldRing', cols[BLUE], 'Field circles', BLUE);
    lay('cross', cols[BLUE], 'Crosses', BLUE);
    lay('plus', cols[PUR], 'Pluses', PUR);
    lay('coreFill', T.core, 'Core fills');
    lay('coreHatch', T.coreHatch, 'Core hatching', undefined, 'butt');
    lay('stripe', cols[LIME], 'Core stripes', LIME, 'butt');
    lay('bar', cols[INK], 'Barcodes', INK, 'butt');
    lay('magBar', cols[MAG], 'Magenta bars', MAG, 'butt');
    lay('square', cols[LIME], 'Core squares', LIME);
    lay('squareLine', T.white, 'Core square lines');
    lay('whiteRing', T.white, 'Light circles');
    lay('dashRing', cols[INK], 'Dashed circles', INK, 'butt');
    lay('greenRing', cols[GREEN], 'Green circles', GREEN);
    lay('blob', cols[RED], 'Blobs', RED);
    lay('ring', cols[YEL], 'Rings', YEL);
    lay('axisY', cols[YEL], 'Yellow axes', YEL, 'butt');
    lay('axis', cols[LIME], 'Axes', LIME);
    lay('curveThin', cols[BLUE], 'Curves', BLUE);
    lay('curveTeal', T.teal, 'Teal curves');
    lay('curveThick', cols[BLUE], 'Thick curves', BLUE);
    lay('inkDash', cols[INK], 'Dashed lines', INK, 'butt');
    lay('fanGreen', cols[GREEN], 'Fan (green)', GREEN);
    lay('fanBlue', cols[BLUE], 'Fan (blue)', BLUE);
    lay('spoke', cols[BLUE], 'Spokes', BLUE);
    lay('burst', cols[MAG], 'Bursts', MAG, 'butt');
    lay('spot', T.spot, 'Burst points');
    lay('pixDash', cols[PUR], 'Pixel lines', PUR, 'butt');
    lay('pixel', cols[PUR], 'Pixels', PUR);
    lay('pixDot', T.dots, 'Pixel dots');
    lay('link', cols[MAG], 'Links', MAG, 'butt');
    lay('nodeFill', g, 'Node fills', GROUND);
    lay('nodeHatch', cols[GREEN], 'Node hatching', GREEN, 'butt');
    lay('node', cols[GREEN], 'Nodes', GREEN);
    lay('target', T.crimson, 'Targets');
    lay('tick', cols[PUR], 'Ticks', PUR, 'butt');
    lay('scribble', T.scribble, 'Notes');
    lay('pulse', cols[MAG], 'Pulses', MAG);
    const stroke = (l, pts, w, closed) => { if (pts && pts.length >= 4) PL.Scene.stroke(L[l], pts, w, closed); };
    const toPx = (pts) => { const out = new Array(pts.length); for (let q = 0; q < pts.length; q += 2) { out[q] = X(pts[q]); out[q + 1] = Y(pts[q + 1]); } return out; };
    const dashed = (l, ptsPx, dash, gap, w, phase, closed) => { if (ptsPx) dashes(ptsPx, px(dash), px(gap), phase || 0, (d) => PL.Scene.stroke(L[l], d, w), closed); };
    const ring = (l, cx, cy, r, w, f = 1, a0 = 0) => { if (f > 0) stroke(l, arcPts(X(cx), Y(cy), px(r), a0, a0 + TAU * Math.min(1, f), step), w, f >= 1); };

    // the sites near the view (their features reach this far)
    const reach = K.margin * D + 0.6;
    const i0 = Math.floor((wx0 - reach - WD.ox) / D) - 1, i1 = Math.ceil((wx1 + reach - WD.ox) / D) + 1;
    const j0 = Math.floor((wy0 - reach - WD.oy) / D) - 1, j1 = Math.ceil((wy1 + reach - WD.oy) / D) + 1;
    const list = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = WD.hub(i, j); if (h) list.push(h); }

    // long dashed diagonals (from sites with or without hubs)
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const r = WD.rngOf(i, j, 20);
      if (r.next() >= P.dashes * 0.55) continue;
      const cx = (i + r.next()) * D + WD.ox, cy = (j + r.next()) * D + WD.oy, a = (r.chance(0.5) ? 1 : -1) * r.float(32, 58) * DEG + (r.chance(0.3) ? Math.PI / 2 : 0), half = r.float(1.2, 2);
      const x0 = cx - half * Math.cos(a), y0 = cy - half * Math.sin(a), x1 = cx + half * Math.cos(a), y1 = cy + half * Math.sin(a);
      if (!inView(Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1))) continue;
      const f = shown((x0 + x1) / 2, 0.3);
      const ph = r.next();
      if (f > 0) dashed('diag', cut(toPx([x0, y0, x1, y1]), f), K.dash.long[0], K.dash.long[1], lw('thin'), run(ph));
    }

    // the hubs' discs
    for (const h of list) {
      if (!discIn(h.x, h.y, h.r)) continue;
      const f = shown(h.x);
      if (f <= 0) continue;
      PL.Scene.circle(L.hubFill, X(h.x), Y(h.y), px(h.r * 0.985 * Math.min(1, f * 1.4)));
      for (const a of [Math.PI / 4, -Math.PI / 4]) hatchDisc(X(h.x), Y(h.y), px(h.r * 0.975 * f), a, px(K.hatch), (x0, y0, x1, y1) => PL.Scene.stroke(L.hubHatch, [x0, y0, x1, y1], lw('thin') * 0.85));
      PL.Scene.circle(L.hubInner, X(h.x), Y(h.y), px(h.r * 0.56 * f)); // inside the dashed circle the hub is clear
    }
    // fields of crosses and pluses
    for (const h of list) {
      const F = h.field;
      if (!F || !discIn(F.x, F.y, F.r)) continue;
      const f = shown(F.x, 0.25), big = F.kind === 'x', st = big ? K.cross.step : K.plus.step, arm = big ? K.cross.arm : K.plus.arm;
      if (f <= 0) continue;
      ring('fieldRing', F.x, F.y, F.r, lw(big ? 'mid' : 'thin'), f, -Math.PI / 2);
      const gx0 = Math.ceil((Math.max(F.x - F.r, wx0 - 0.05)) / st), gx1 = Math.floor((Math.min(F.x + F.r, wx1 + 0.05)) / st);
      const gy0 = Math.ceil((Math.max(F.y - F.r, wy0 - 0.05)) / st), gy1 = Math.floor((Math.min(F.y + F.r, wy1 + 0.05)) / st);
      for (let b = gy0; b <= gy1; b++) for (let a = gx0; a <= gx1; a++) {
        const x = a * st + (big ? 0 : st / 2), y = b * st;
        if (Math.hypot(x - F.x, y - F.y) > F.r - arm * 1.5) continue;
        if (build && shown(x, 0.2) < 0.5) continue;
        const u = flow ? frac(k * tt - (x + y) * 0.6) : 0, swell = u > 0.78 ? 1 + 0.65 * Math.sin((Math.PI * (u - 0.78)) / 0.22) : 1; // in Flow a swell runs across the field
        const rot = big ? Math.PI / 4 : 0, c = Math.cos(rot) * arm * swell, s = Math.sin(rot) * arm * swell, l = big ? 'cross' : 'plus', w = lw('thin') * (big ? 1.2 : 1.05);
        PL.Scene.stroke(L[l], [X(x - c), Y(y - s), X(x + c), Y(y + s)], w);
        PL.Scene.stroke(L[l], [X(x + s), Y(y - c), X(x - s), Y(y + c)], w);
      }
    }
    // the hubs' insides: cores, bars, circles, blobs, then the rings
    for (const h of list) {
      if (!discIn(h.x, h.y, h.r)) continue;
      const f = shown(h.x);
      if (f <= 0) continue;
      const Rr = h.r, cx = h.x + h.core.dx, cy = h.y + h.core.dy, cr = 0.3 * Rr;
      // the core: a pale disc, hatched, half filled with upright stripes
      PL.Scene.circle(L.coreFill, X(cx), Y(cy), px(cr * f));
      for (const a of [Math.PI / 4, -Math.PI / 4]) hatchDisc(X(cx), Y(cy), px(cr * f), a, px(K.hatch * 1.25), (x0, y0, x1, y1) => PL.Scene.stroke(L.coreHatch, [x0, y0, x1, y1], lw('thin') * 0.8));
      const sp = 0.0068, sw = lw('line') * 1.2;
      if (f >= 1) {
        const top = cy - 0.05 * Rr, kind = h.core.kind;
        for (let x = cx - cr + sp / 2; x < cx + cr; x += sp) {
          if (kind === 'blocks' && Math.abs(x - cx) < cr * 0.28) continue;
          const half = Math.sqrt(Math.max(0, cr * cr - (x - cx) * (x - cx)));
          const y0 = Math.max(top, cy - half), y1 = kind === 'blocks' ? Math.min(cy + cr * 0.75, cy + half + cr * 0.15) : cy + 0.5 * Rr;
          if (y1 > y0) PL.Scene.stroke(L.stripe, [X(x), Y(y0), X(x), Y(y1)], sw);
        }
        // barcodes beside the core (bars) or two thin bars at its sides (blocks)
        if (kind === 'bars') {
          for (const side of [-1, 1]) {
            const xa = cx + side * cr * 1.03, xb = cx + side * 0.56 * Rr;
            for (let x = Math.min(xa, xb); x < Math.max(xa, xb); x += 0.0058) {
              const half = Math.sqrt(Math.max(0, (0.56 * Rr) ** 2 - (x - h.x) ** 2));
              PL.Scene.stroke(L.bar, [X(x), Y(cy - Math.min(0.28 * Rr, half * 0.75)), X(x), Y(cy + Math.min(0.22 * Rr, half * 0.6))], lw('thin') * 1.1);
            }
          }
        } else {
          for (const side of [-1, 1]) for (const o of [0, 0.012]) PL.Scene.stroke(L.bar, [X(cx + side * (cr + 0.012 + o)), Y(cy - 0.2 * Rr), X(cx + side * (cr + 0.012 + o)), Y(cy + 0.12 * Rr)], lw('thin'));
        }
        // the magenta bar (stripes) below the middle, and the small square
        const bw = (kind === 'blocks' ? 0.18 : 0.07) * Rr, by0 = cy + 0.04 * Rr, by1 = cy + (kind === 'blocks' ? 0.5 : 0.42) * Rr;
        for (let x = cx - bw / 2 + 0.003; x < cx + bw / 2; x += 0.0055) PL.Scene.stroke(L.magBar, [X(x), Y(by0), X(x), Y(by1)], lw('thin') * 1.05);
        const sq = 0.07 * Rr;
        PL.Scene.rect(L.square, X(cx - sq / 2), Y(cy - sq * 0.9), px(sq), px(sq));
        PL.Scene.stroke(L.squareLine, [X(cx - sq / 2), Y(cy + sq * 0.1), X(cx + sq / 2), Y(cy - sq * 0.9)], lw('thin') * 0.8);
      }
      // a thin light circle, a dashed one and a green one
      ring('whiteRing', h.x, h.y, Rr * 0.905, lw('thin') * 1.1, f);
      dashed('dashRing', arcPts(X(h.x), Y(h.y), px(Rr * 0.56), 0, TAU * f, step), K.dash.fine[0] * 0.9, K.dash.fine[1], lw('thin') * 1.1, run(h.ring.ph) * 2, f >= 1);
      ring('greenRing', h.x + h.core.green[0], h.y + h.core.green[1], h.core.green[2], lw('line'), f, Math.PI);
      // red pixel blobs (diamonds), kept inside the ring; in Flow their edges seethe
      if (f >= 1) for (const bl of h.blobs) {
        const bx = h.x + bl.d * Math.cos(bl.a), by = h.y + bl.d * Math.sin(bl.a), cs = K.cell, N = PL.noise.get((seed ^ Math.floor(bl.n * 1e6)) >>> 0);
        const cyc = flow ? TAU * frac(k * tt + bl.ph) : 0, rad = 0.35, nz = Math.cos(cyc) * rad, nw = Math.sin(cyc) * rad;
        const span = Math.max(bl.sx, bl.sy) * 1.3, m0 = Math.floor((bx - span) / cs) - 1, m1 = Math.ceil((bx + span) / cs) + 1, n0 = Math.floor((2 * (by - span)) / cs) - 1, n1 = Math.ceil((2 * (by + span)) / cs) + 1;
        for (let b = n0; b <= n1; b++) for (let a = m0; a <= m1; a++) {
          // diamond cells on a lattice turned 45 degrees
          const x = (a + (b & 1) * 0.5) * cs, y = b * cs * 0.5;
          const ux = (x - bx) / bl.sx, uy = (y - by) / bl.sy, d2 = ux * ux + uy * uy;
          if (d2 > 2.2) continue;
          if (Math.hypot(x - h.x, y - h.y) > Rr * (0.93 - K.ring * 0.5)) continue;
          const v = 1 - d2 * 0.7 + 0.75 * N.noise4(x * 11, y * 11, nz, nw);
          if (v < 0.35) continue;
          const s = cs * 0.5 * 0.84;
          PL.Scene.poly(L.blob, [X(x - s), Y(y), X(x), Y(y - s), X(x + s), Y(y), X(x), Y(y + s)]);
        }
      }
      // the ring: thick arcs with gaps (a short piece in one), swinging in Flow
      const rot = flow ? K.swing * Math.sin(TAU * (k * tt + h.ring.ph)) : 0, w = K.ring * Rr, r0 = Rr - w / 2, r1 = Rr + w / 2;
      const cuts = h.ring.cuts, n = cuts.length;
      for (let q = 0; q < n; q++) {
        let a0 = cuts[q][1], a1 = cuts[(q + 1) % n][0];
        if (a1 <= a0) a1 += TAU;
        const sector = (b0, b1) => {
          const e0 = b0 + rot, e1 = b0 + rot + (b1 - b0) * f;
          if (e1 <= e0) return;
          const outer = arcPts(X(h.x), Y(h.y), px(r1), e0, e1, step), inner = arcPts(X(h.x), Y(h.y), px(r0), e1, e0, step);
          PL.Scene.poly(L.ring, outer.concat(inner));
        };
        sector(a0, a1);
        if (q === h.ring.piece) { const g0 = cuts[(q + 1) % n][0], g1 = cuts[(q + 1) % n][1], m = (g0 + g1) / 2, len = (g1 - g0) * 0.28; sector(m - len / 2, m + len / 2); }
      }
    }
    // axis lines: yellow ones, then lime ones with arrows
    for (const h of list) {
      const A = h.axes;
      if (!A) continue;
      const f = shown(h.x, 0.3);
      if (f <= 0) continue;
      const yx = h.x + A.yx, yy = h.y + A.yy;
      if (inView(yx - 0.01, h.y - A.yl, yx + 0.01, h.y + A.yl)) stroke('axisY', cut(toPx([yx, h.y - A.yl, yx, h.y + A.yl]), f), lw('thin') * 1.2);
      if (inView(h.x - A.yl, yy - 0.01, h.x + A.yl, yy + 0.01)) stroke('axisY', cut(toPx([h.x - A.yl, yy, h.x + A.yl, yy]), f), lw('thin') * 1.2);
      const vx = h.x + A.vx, ah = 0.024, aw = 0.4;
      const arrow = (tx, ty, dx, dy) => { const c = Math.cos(aw), s = Math.sin(aw); stroke('axis', toPx([tx - ah * (dx * c - dy * s), ty - ah * (dy * c + dx * s), tx, ty, tx - ah * (dx * c + dy * s), ty - ah * (dy * c - dx * s)]), lw('line')); };
      if (inView(vx - ah, h.y - A.up, vx + ah, h.y + A.down)) {
        stroke('axis', cut(toPx([vx, h.y - A.up, vx, h.y + A.down]), f), lw('line'));
        if (f >= 1) { arrow(vx, h.y - A.up, 0, -1); arrow(vx, h.y + A.down, 0, 1); }
      }
      if (inView(h.x - A.left, h.y - ah, h.x + A.right, h.y + ah)) {
        stroke('axis', cut(toPx([h.x - A.left, h.y, h.x + A.right, h.y]), f), lw('line'));
        if (f >= 1) arrow(h.x + A.right, h.y, 1, 0);
      }
    }
    // the curves: level lines of a gently waving field (swaying in Flow)
    if (P.curves > 0) {
      const Wv = waves(seed | 0), gs = K.grid, pad = 0.1;
      const gx = Math.floor((wx0 - pad) / gs) * gs, gy = Math.floor((wy0 - pad) / gs) * gs, nx = Math.ceil((wx1 + pad - gx) / gs), ny = Math.ceil((wy1 + pad - gy) / gs);
      if (nx * ny < 400000) {
        const V = new Float32Array((nx + 1) * (ny + 1)), cyc = flow ? TAU * k * tt : 0;
        const sh = Wv.map((w) => (flow ? w.sway * Math.sin(cyc + w.tph) : 0)); // each wave sways to and fro
        let amp = 0;
        for (const w of Wv) amp += w.amp;
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
          const x = gx + i * gs, y = gy + j * gs;
          let v = 0;
          for (let m = 0; m < Wv.length; m++) { const w = Wv[m]; v += w.amp * Math.sin(w.kx * x + w.ky * y + w.ph + sh[m]); }
          V[j * (nx + 1) + i] = v;
        }
        const levels = [];
        for (let l = 0; l < P.curves; l++) levels.push(amp * 0.82 * (-1 + (2 * (l + 0.5)) / P.curves));
        for (const c of contours(V, nx, ny, gx, gy, gs, levels)) {
          if (c.pts.length < 6) continue;
          const pts = toPx(chaikin(c.pts, c.closed, 2)), kind = c.li % 3, xm = c.pts[0];
          const f = shown(xm, 0.3);
          if (f <= 0) continue;
          stroke(kind === 1 ? 'curveThick' : kind === 2 ? 'curveTeal' : 'curveThin', cut(pts, f), lw(kind === 1 ? 'thick' : 'thin') * (kind === 0 ? 1.15 : 1), c.closed && f >= 1);
        }
      }
    }
    // fans: curves from a point on one hub out round a neighbour, a dashed line between them, pulses running down them
    const fanLines = [];
    for (const h of list) {
      const F = h.fan;
      if (!F) continue;
      const o = WD.hub(F.to[0], F.to[1]);
      if (!o) continue;
      const box = [Math.min(F.qx, o.x) - o.r * 2.6, Math.min(F.qy, o.y) - o.r * 2.6, Math.max(F.qx, o.x) + o.r * 2.6, Math.max(F.qy, o.y) + o.r * 2.6];
      if (!inView(...box)) continue;
      const f = shown(F.qx, 0.35);
      if (f <= 0) continue;
      for (const ln of F.lines) {
        const tx = o.x + ln.tr * Math.cos(ln.ta), ty = o.y + ln.tr * Math.sin(ln.ta), dx = tx - F.qx, dy = ty - F.qy, d = Math.hypot(dx, dy), ux = dx / d, uy = dy / d;
        const b = ln.bend, c1x = F.qx + d * (0.38 * ux - b * 0.3 * uy), c1y = F.qy + d * (0.38 * uy + b * 0.3 * ux), c2x = tx - d * (0.34 * ux + b * 0.12 * uy), c2y = ty - d * (0.34 * uy - b * 0.12 * ux);
        const pts = toPx(bez(F.qx, F.qy, c1x, c1y, c2x, c2y, tx, ty, 48));
        stroke(ln.color === BLUE ? 'fanBlue' : 'fanGreen', cut(pts, f), lw(ln.w));
        if (flow) fanLines.push({ pts, ph: ln.ph, c: ln.color });
      }
      if (F.dashed) {
        const to = Math.atan2(o.y - h.y, o.x - h.x) + 0.15;
        dashed('inkDash', cut(toPx([h.x + h.core.dx, h.y + h.core.dy, o.x - o.r * 0.95 * Math.cos(to), o.y - o.r * 0.95 * Math.sin(to)]), f), K.dash.fine[0], K.dash.fine[1], lw('thin'), -run(F.lines[0].ph) * 3);
      }
    }
    // spokes and bursts
    for (const h of list) {
      const B = h.burst, Rr = h.r;
      if (!discIn(h.x, h.y, B.far + Rr)) continue;
      const f = shown(B.x, 0.25);
      if (f <= 0) continue;
      // the spoke: from far out, through the burst point and the middle, on to the fan's foot (or the ring)
      const fx = B.x + B.far * Math.cos(B.a), fy = B.y + B.far * Math.sin(B.a), end = h.fan ? [h.fan.qx, h.fan.qy] : [h.x - Rr * Math.cos(B.a), h.y - Rr * Math.sin(B.a)];
      stroke('spoke', cut(toPx(chaikin([fx, fy, B.x, B.y, h.x, h.y, end[0], end[1]], false, 2)), f), lw('mid'));
      for (let q = 0; q < B.n; q++) {
        const u = B.n > 1 ? q / (B.n - 1) : 0.5, a = B.a + (u - 0.5) * B.spread * 1.5, ex = h.x + Rr * 0.97 * Math.cos(a), ey = h.y + Rr * 0.97 * Math.sin(a);
        const mx2 = (B.x + ex) / 2 + (ey - B.y) * B.bend * 0.25, my2 = (B.y + ey) / 2 - (ex - B.x) * B.bend * 0.25;
        dashed('burst', cut(toPx(bez(B.x, B.y, mx2, my2, mx2, my2, ex, ey, 24)), f), K.dash.fine[0] * 0.8, K.dash.fine[1] * 0.9, lw('thin') * 1.1, -run(B.ph) * 3);
      }
      if (f >= 1) { const s = px(0.013); PL.Scene.rect(L.spot, X(B.x) - s / 2, Y(B.y) - s / 2, s, s); }
    }
    // pixels: dashed lines back to the hub (marching in Flow), then the squares with their holes
    for (const h of list) {
      const Pq = h.pixels;
      if (!Pq) continue;
      const xs = Pq.list.map((q) => q.x).concat(Pq.gx), ys = Pq.list.map((q) => q.y).concat(Pq.gy);
      if (!inView(Math.min(...xs) - Pq.sq, Math.min(...ys) - Pq.sq, Math.max(...xs) + Pq.sq, Math.max(...ys) + Pq.sq)) continue;
      const f = shown(Pq.list[0].x, 0.3);
      if (f <= 0) continue;
      const half = Pq.sq / 2, c = Math.cos(Pq.rot), s = Math.sin(Pq.rot);
      for (const q of Pq.list) {
        const ax = q.x - half * (c - s) * 0.9, ay = q.y + half * (s + c) * 0.9, mx2 = (ax + Pq.gx) / 2 + (Pq.gy - ay) * Pq.bend, my2 = (ay + Pq.gy) / 2 - (Pq.gx - ax) * Pq.bend;
        dashed('pixDash', cut(toPx(bez(ax, ay, mx2, my2, mx2, my2, Pq.gx, Pq.gy, 24)), f), K.dash.fine[0], K.dash.fine[1], lw('thin'), -run(q.ph) * 2);
      }
      for (const q of Pq.list) {
        if (build && shown(q.x, 0.2) < 0.5) continue;
        const corner = (u, v) => [X(q.x + (u * c - v * s) * half), Y(q.y + (u * s + v * c) * half)];
        const outline = [], rc = 0.16; // corners rounded
        for (const [u0, v0, a0] of [[1, 1, 0], [-1, 1, 0.5], [-1, -1, 1], [1, -1, 1.5]]) for (let e = 0; e <= 4; e++) { const a = (a0 + e / 8) * Math.PI; outline.push(...corner(u0 * (1 - rc) + rc * Math.cos(a), v0 * (1 - rc) + rc * Math.sin(a))); }
        PL.Scene.poly(L.pixel, outline);
        const m = 8, hd = 0.86 / m; // the holes: diamonds, so the purple between them runs on the slant
        for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) {
          const u = -1 + (2 * a + 1) / m, v = -1 + (2 * b + 1) / m;
          PL.Scene.poly(L.pixDot, [...corner(u - hd, v), ...corner(u, v - hd), ...corner(u + hd, v), ...corner(u, v + hd)]);
        }
      }
    }
    // links: dotted magenta lines through chains of green nodes (pulsing in Flow)
    for (const h of list) {
      for (const ch of h.links) {
        const ns = ch.nodes, xs = ns.map((q) => q.x), ys = ns.map((q) => q.y);
        if (!inView(Math.min(...xs) - 0.03, Math.min(...ys) - 0.03, Math.max(...xs) + 0.03, Math.max(...ys) + 0.03)) continue;
        const f = shown(ns[0].x, 0.3);
        if (f <= 0) continue;
        const path = [];
        for (const q of ns) path.push(q.x, q.y);
        dashed('link', cut(toPx(path), f), K.dash.dot[0], K.dash.dot[1], lw('line'), -run(ch.ph) * 3);
        ns.forEach((q, qi) => {
          if (build && f < (qi + 1) / ns.length) return;
          const r = q.r * (flow ? 1 + 0.14 * Math.sin(TAU * (k * tt + q.ph)) : 1);
          if (q.hatch) {
            PL.Scene.circle(L.nodeFill, X(q.x), Y(q.y), px(r));
            for (const a of [0.5, -0.9, 2.1]) hatchDisc(X(q.x), Y(q.y), px(r * 0.95), a, px(r * 0.55), (x0, y0, x1, y1) => PL.Scene.stroke(L.nodeHatch, [x0, y0, x1, y1], lw('thin')));
          }
          ring('node', q.x, q.y, r, lw('line'));
        });
      }
    }
    // targets: a column of hatched nodes down from the ring, red rings round one of them (rippling out in Flow)
    for (const h of list) {
      const Tg = h.target;
      if (!Tg) continue;
      const st = 0.042, ca = Math.cos(Tg.a), sa = Math.sin(Tg.a), x0 = h.x + (h.r + 0.02) * ca, y0 = h.y + (h.r + 0.02) * sa;
      if (!discIn(x0 + ca * st * 2, y0 + sa * st * 2, st * Tg.n + 0.08)) continue;
      const f = shown(x0, 0.2);
      if (f <= 0) continue;
      for (let q = 0; q < Tg.n; q++) {
        if (f < (q + 1) / Tg.n) break;
        const x = x0 + ca * st * q, y = y0 + sa * st * q, r = 0.017;
        PL.Scene.circle(L.nodeFill, X(x), Y(y), px(r));
        for (const a of [0.5, -0.9, 2.1, 1.3]) hatchDisc(X(x), Y(y), px(r * 0.95), a, px(r * 0.5), (a0, b0, a1, b1) => PL.Scene.stroke(L.nodeHatch, [a0, b0, a1, b1], lw('thin')));
        ring('node', x, y, r, lw('line'));
        if (q === Tg.at) {
          const sp = 0.0063, grow = flow ? frac(k * tt + Tg.ph) : 0;
          for (let m = 0; m < Tg.rings; m++) {
            const rr = 0.012 + (m + grow) * sp, fade = m === Tg.rings - 1 ? 1 - grow : m === 0 ? Math.min(1, grow * 3 + (flow ? 0 : 1)) : 1;
            if (fade > 0.02) ring('target', x, y, rr, lw('line') * fade);
          }
        }
      }
    }
    // notes: a margin of ticks and scribbles
    for (const h of list) {
      const N = h.notes;
      if (!N) continue;
      const x = h.x + N.side * (h.r * (1 + K.ring) + N.gap), y0 = h.y + N.top, y1 = y0 + N.len;
      if (!inView(x - 0.12, y0, x + 0.12, y1)) continue;
      const f = shown(x, 0.2);
      if (f <= 0) continue;
      const r = PL.rng.create(N.seed);
      for (let y = y0; y < y0 + (y1 - y0) * f; y += 0.019) if (r.next() > 0.12) stroke('tick', toPx([x, y, x, y + (r.chance(0.2) ? 0.006 : 0.011)]), lw('tick'));
      // scribbles: words in a running hand (loops of varying size), written upright beside the ticks, some boxed
      let y = y0 + 0.01;
      while (y < y0 + (y1 - y0) * f - 0.04) {
        const loops = r.int(3, 8), adv = r.float(0.0045, 0.007), rho = r.float(0.0035, 0.006), cx2 = x - N.side * r.float(0.028, 0.05), pts = [];
        let amp = r.float(0.5, 1.2);
        for (let q = 0; q <= loops * 10; q++) {
          const tq = (q / 10) * TAU;
          if (q % 10 === 0) amp = r.chance(0.2) ? r.float(1.6, 2.4) : r.float(0.5, 1.2);
          pts.push(cx2 + rho * amp * Math.cos(tq), y + (adv * tq) / TAU + rho * 0.8 * Math.sin(tq));
        }
        stroke('scribble', toPx(pts), lw('thin') * 0.8);
        const gh = loops * adv + 2 * rho;
        if (r.chance(0.3)) stroke('scribble', toPx([cx2 - 0.014, y - 0.006, cx2 + 0.014, y - 0.006, cx2 + 0.014, y + gh, cx2 - 0.014, y + gh, cx2 - 0.014, y - 0.006]), lw('thin') * 0.8); // a little box round it
        y += gh + r.float(0.01, 0.025);
      }
    }
    // pulses running down the fans (Flow)
    for (const fl of fanLines) {
      const n = fl.pts.length / 2, pos = run(fl.ph), idx = Math.min(n - 2, Math.floor(pos * (n - 1))), u = pos * (n - 1) - idx;
      const x = fl.pts[2 * idx] + (fl.pts[2 * idx + 2] - fl.pts[2 * idx]) * u, y = fl.pts[2 * idx + 1] + (fl.pts[2 * idx + 3] - fl.pts[2 * idx + 1]) * u;
      if (x > R.x0 - 10 && x < R.x1 + 10 && y > R.y0 - 10 && y < R.y1 + 10) PL.Scene.circle(L.pulse, x, y, lw('mid') * 0.95 * Math.sin(Math.PI * pos));
    }
    scene.status = `${list.filter((h) => discIn(h.x, h.y, h.r)).length} hubs in view`;
    return scene;
  }

  // New variation: one of the looks the style is made for, varied (the colors and the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand();
    const looks = [['plan', 50], ['crowded', 18], ['sparse', 16], ['field', 16]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), look = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { look = name; break; } }
    const P = { curves: r(5, 11), fans: r(55, 90), links: r(1, 3), axes: r(40, 80), dashes: r(30, 70), width: r(85, 120), crosses: r(35, 70), pixels: r(35, 70), blobs: r(1, 3), targets: r(30, 70), notes: r(30, 70) };
    if (look === 'plan') Object.assign(P, { spacing: r(88, 112), hubs: r(62, 85), hubSize: r(90, 110) });
    else if (look === 'crowded') Object.assign(P, { spacing: r(64, 80), hubs: r(75, 95), hubSize: r(85, 105), curves: r(8, 14), links: r(2, 4) });
    else if (look === 'sparse') Object.assign(P, { spacing: r(112, 132), hubs: r(65, 85), hubSize: r(100, 120), curves: r(4, 8), dashes: r(20, 50) });
    else Object.assign(P, { spacing: r(95, 115), hubs: r(50, 65), hubSize: r(85, 100), curves: r(8, 13), crosses: r(65, 95), pixels: r(55, 85) });
    return P;
  }

  PL.tools.register({
    id: 'vector',
    name: 'Vector',
    kind: 'Pop art',
    tagline: 'A busy plan of hubs, flows and marks',
    about: 'A busy technical plan in thin vector lines: round hubs ringed in broken yellow, hatched, with striped cores and red pixel blobs, joined by fans of blue and green curves, chains of green nodes on dotted magenta links and dashed lines, among flowing blue curves, axes with arrows, fields of crosses, purple pixel squares, red targets and scribbled notes. In the animation the plan runs, its dashes marching, pulses running down the fans, rings swinging, crosses swelling and curves swaying, or is wiped away and draws itself again line by line, in a seamless loop.',
    inks: {
      min: 9, max: 9, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the ink
      rotateFrom: 2, // Rotate turns the bright inks round (the ground and the ink stay)
      hint: 'The ground, the ink (dashed lines, barcodes), then blue (curves, crosses), yellow (rings, hub fills), lime (axes, cores), green (nodes), red (blobs, targets), magenta (links, bars) and purple (pixels, pluses, notes).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How fast the plan moves (2: twice as fast; 0: still)',
    defaults: {
      palette: 'Paper', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 120 }, // a 5 s loop
      output: { ratio: '2:3' },
      fx: {},
    },
    build,
    randomize,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    recolorable: false, // its tints are mixed from the inks, so a recolor builds the scene again
    _K: K,
    _world: (seed, p) => world(seed, settings(p)),
  });
})();
