/* ==========================================================================
   tools/ratio.js — Ratio: a geometric construction drawn in fine ink on
   paper, wiped away and drawn again stroke by stroke (vector: SVG, PNG,
   video).

   1. Layout: the number line runs through the point O across the frame,
      an open arrow at each end (Angle: which way it runs; X, Y: where O
      sits), with ticks along it (Ticks: how many to a unit) and taller
      ones where the circles cross it. Size: the biggest inked circle's
      radius (x the frame's size); the unit is half that radius.
   2. Circles in a ratio: pairs of circles, one each side, all touching at
      O, each pair Ratio times the size of the pair inside it (Circles:
      the pairs drawn in ink; Dashed: more pairs outside them, dashed). A
      short line through O touches every one of them there.
   3. The lens: circles through two points A and B either side of a middle
      on the number line (Lens: how many; Span: how far out A and B are,
      x the unit), crossing in a lens; and circles ringing A and B, one
      inside the next, never meeting the other point's (Around: how many
      to each point).
   4. Skew: how far the drawing strays from a balanced plate. The circles
      on one side grow bigger than the other's and may lose one, their
      centres' line turns off the number line, the lens slides along it and
      turns, and the chains leave the middle, hang under the line or move
      onto the circles and the construction lines. At 0 all is balanced.
   5. Construction lines: long faint lines through pairs of the drawing's
      points (the circles' centres, sides, tops and bottoms, where the
      circles cross), some at an angle of their own through one point,
      some fanned out from one point, some parallel through several,
      solid, dashed or dotted, never turned further than Tilt from the
      number line; and an upright through one of the points, solid on one
      side of the number line and dashed on the other (Lines: how many).
      Dots mark where they cross; more dots ride on the circles (Dots).
   6. Chains: ringed points evenly along a track, rising and falling off it
      in a wave (Chains: how many; Points: how many each; Wave: how high, x
      the unit; Humps: how many crests along it), joined in a row and by
      long chords (Chords). The first runs along the number line (above it
      when balanced), the others round circles or along lines.
   7. Weight: how thick every line is. The frame's size is the square root
      of its area, so other frame shapes crop or extend the same picture;
      the number line always reaches across the frame, and the
      construction lines across whatever part of the world shows.
   8. Colors: the paper, the ink, the pencil (the construction lines and
      the dashed circles), then the chains and the dots (with four colors,
      one accent for both).
   9. Animation (Motion): the dots glide to and fro along their circles and
      the chains' waves slide to and fro along them, their ends held.
      Redraw times a loop the drawing is wiped away, each stroke from where
      it began towards its end (the dashed circles last), and drawn again:
      the number line sweeps across, the chains go down point by point,
      the circles grow as arcs, then come the lines, the chords and the
      dots. The dot at O stays. Below Motion 1 only part of each stroke
      goes. Seamless; frame 1 is the still picture at any Motion.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => clamp(v, 0, 1);
  const num = (v, d) => (Number.isFinite(+v) && v !== '' && v != null ? +v : d); // a setting, or its default
  const smooth = (x) => x * x * (3 - 2 * x);
  // a pen's pace along a stroke: it gets going, runs, and eases into the end
  const pace = (x) => 0.35 * x + 0.65 * smooth(x);

  // The paper, the ink, the pencil, then the chains and the dots. The default look uses Green pencil (defaults.palette).
  const PALETTES = [
    { name: 'Green pencil', colors: ['#F7E8D6', '#201610', '#7C6F64', '#008E57'] },
    { name: 'Plate', colors: ['#EDE7D9', '#2E2724', '#7E766C'] },
    { name: 'Sepia', colors: ['#F1E6CF', '#4A2E1C', '#95816D', '#B5482B'] },
    { name: 'Red pencil', colors: ['#F2EEE4', '#24211E', '#817D77', '#D33A2C'] },
    { name: 'Blueprint', colors: ['#1E4170', '#EEF3FA', '#90A3BC', '#FFD166'] },
    { name: 'Chalk', colors: ['#25352E', '#EEEDE4', '#949A92', '#F2C14E', '#F28C8C'] },
    { name: 'Night', colors: ['#14120F', '#ECE6D8', '#8B877E', '#FF6B3D'] },
    { name: 'Graphite', colors: ['#E8E8E5', '#262626', '#7D7D7C'] },
    { name: 'Sage', colors: ['#E3E6D8', '#2D3929', '#7F8778', '#C4622D'] },
    { name: 'Ink blue', colors: ['#F3EFE6', '#1C3A6B', '#7D8BA2', '#1C3A6B', '#D9452E'] },
    { name: 'Mono', colors: ['#FFFFFF', '#000000', '#737373'] },
  ];

  /* ---- color roles ---------------------------------------------------------------- */
  const roles = (n) => (n <= 3 ? ['Paper', 'Ink', 'Pencil'] : n === 4 ? ['Paper', 'Ink', 'Pencil', 'Accent'] : ['Paper', 'Ink', 'Pencil', 'Chain', 'Dots']).slice(0, n);
  const spec = (n) => ({ ramp: 1, accents: Math.max(1, n - 2) });
  const isLight = (hex) => PL.color.luminance(hex) > 0.35;

  // "New colors": a pale paper (now and then a dark one: a blueprint, a slate), an ink in the other tone, a pencil
  // between the two, and strong accents a good way round the hue circle from each other
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), dark = rng.chance(0.25);
    const paper = dark ? C.lch(rng.float(0.22, 0.32), rng.float(0.03, 0.08), h) : C.lch(rng.float(0.92, 0.96), rng.float(0.01, 0.035), rng.float(60, 100));
    const ink = dark ? C.lch(rng.float(0.92, 0.96), rng.float(0.01, 0.03), h + 30) : C.lch(rng.float(0.2, 0.3), rng.float(0.01, 0.06), rng.chance(0.5) ? h : 55);
    const out = [paper, ink, C.mix(paper, ink, rng.float(0.5, 0.6))];
    for (let i = 3; i < n; i++) out.push(C.lch(dark ? rng.float(0.74, 0.84) : rng.float(0.52, 0.64), rng.float(0.14, 0.2), h + 150 + (i - 3) * 110 + rng.float(-20, 20)));
    return out.slice(0, n);
  }
  // + adds a color: the ink or the pencil if they're missing, then an accent in the hue furthest from the accents there are
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (!c.length) c.push(PALETTES[0].colors[0]);
    if (c.length === 1) { c.push(isLight(c[0]) ? '#2E2724' : '#EDE7D9'); return c; }
    if (c.length === 2) { c.push(C.mix(c[0], c[1], 0.55)); return c; }
    const hues = c.slice(3).map((x) => C.hexToLch(x)[2]);
    let best = 30, bd = -1;
    for (let hh = 0; hh < 360; hh += 10) {
      const d = hues.length ? Math.min(...hues.map((x) => Math.abs((((hh - x) % 360) + 540) % 360 - 180))) : 180;
      if (d > bd) { bd = d; best = hh; }
    }
    c.push(C.lch(isLight(c[0]) ? 0.58 : 0.78, 0.18, best));
    return c;
  }
  // Fewer colors: the last accents go; more: colors added
  function fit(colors, n) {
    let c = (colors || []).map(PL.color.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length >= n) return c.slice(0, n);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ------------------------------------------------------------------------ */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    S('Layout', 'size', 'Size', 6, 40, 27, { unit: '%', rand: [12, 30], hint: 'How big the construction is: the biggest inked circle\'s radius (x the frame\'s size)' }),
    S('Layout', 'angle', 'Angle', -90, 90, -45, { unit: '°', randChoices: [0, 0, 0, 90, -90, -75, -60, -45, -33, -20, -10, 10, 20, 33, 45, 60, 75], hint: 'Which way the number line runs, everything on it turning with it (0°: left to right; 90°: top to bottom)' }),
    S('Layout', 'x', 'X', -50, 50, -17, { unit: '%', rand: [-22, 22], hint: 'Moves the construction across (x the frame\'s size)' }),
    S('Layout', 'y', 'Y', -50, 50, 16, { unit: '%', rand: [-22, 22], hint: 'Moves the construction down (x the frame\'s size)' }),
    S('Layout', 'skew', 'Skew', 0, 100, 46, { unit: '%', rand: [0, 100], hint: 'How far the drawing strays from a balanced plate: one side\'s circles bigger or fewer and their centres off the line, the lens moved along and turned, the chains off the middle, under the line or on the circles (0: balanced)' }),
    S('Circles', 'ratio', 'Ratio', 1.2, 3, 3, { step: 0.01, unit: '×', randChoices: [1.3, 1.5, 1.62, 2, 2, 2.5, 3], hint: 'How many times bigger each pair of circles is than the pair inside it (2: each twice the last; 1.62: the golden ratio)' }),
    S('Circles', 'circles', 'Circles', 1, 4, 2, { randChoices: [1, 2, 2, 3, 4], hint: 'How many pairs of circles are drawn in ink, all touching at O' }),
    S('Circles', 'dashed', 'Dashed', 0, 3, 1, { randChoices: [0, 1, 1, 2, 3], hint: 'How many more pairs, each bigger again, are drawn dashed outside them' }),
    S('Circles', 'lens', 'Lens', 0, 6, 0, { rand: [0, 5], hint: 'How many circles pass through the two points either side of the lens\'s middle, crossing in a lens' }),
    S('Circles', 'span', 'Span', 40, 200, 67, { unit: '%', rand: [60, 200], hint: 'How far out from the lens\'s middle those two points are (x the unit: half the biggest inked circle\'s radius)' }),
    S('Circles', 'around', 'Around', 0, 5, 0, { randChoices: [0, 0, 1, 2, 3, 4], hint: 'How many circles ring each of those two points, one inside the next' }),
    S('Lines', 'lines', 'Lines', 0, 16, 10, { rand: [4, 14], hint: 'How many long construction lines cross the drawing through points of it (some fanned out or parallel, one upright), with dots where they cross' }),
    S('Lines', 'tilt', 'Tilt', 0, 90, 87, { unit: '°', rand: [5, 90], hint: 'How far the construction lines may turn from the number line (0°: all along it; 90°: any way at all)' }),
    S('Lines', 'dots', 'Dots', 0, 16, 6, { rand: [3, 14], hint: 'How many dots ride on the circles' }),
    S('Lines', 'ticks', 'Ticks', 0, 8, 0, { randChoices: [0, 2, 4, 4, 8], hint: 'How many ticks mark each unit along the number line (0: none; taller ones where the circles cross it)' }),
    S('Chain', 'chains', 'Chains', 0, 3, 2, { randChoices: [1, 1, 2, 2, 3], hint: 'How many chains of ringed points there are: the first along the number line, the others round circles or along lines (0: none)' }),
    S('Chain', 'points', 'Points', 2, 30, 19, { rand: [7, 24], hint: 'How many ringed points each chain has' }),
    S('Chain', 'wave', 'Wave', 0, 150, 25, { unit: '%', rand: [20, 110], hint: 'How high the chains rise and fall off their tracks (x the unit)' }),
    S('Chain', 'humps', 'Humps', 0.5, 4, 2.85, { step: 0.05, rand: [0.6, 3], hint: 'How many crests the chains\' waves have along them' }),
    S('Chain', 'chords', 'Chords', 0, 10, 7, { rand: [2, 8], hint: 'How many long chords join points of each chain' }),
    S('Drawing', 'weight', 'Weight', 25, 300, 100, { unit: '%', hint: 'How thick every line is' }),
    S('Drawing', 'redraw', 'Redraw', 0, 4, 2, { hint: 'How many times over the loop the drawing is wiped away and drawn again (0: never; the dots and the chains still move)' }),
  ];

  // Constants. Lengths as shares of the frame's size (the square root of its area) unless noted.
  const K = {
    line: 0.0021,          // the number line's width at Weight 100 % (and the chain's), the boldest line there is
    circle: 0.62,          // the inked circles' lines, x that ...
    lens: 0.56,            // ... the lens circles' ...
    pencil: 0.62,          // ... the pencil's (construction lines, dashed circles) ...
    chord: 0.55,           // ... the chords' ...
    tickW: [0.5, 0.65],    // ... short and tall ticks' ...
    ringW: 0.9,            // ... and the rings'
    upright: [0.42, 0.75], // the short upright through O: how far it reaches up and down (x the unit), its width (x a line)
    margin: 0.024,         // the number line stops this far in from the frame's sides
    arrow: [0.02, 0.45],   // its arrows: their sides' length and their half-angle (radians)
    tick: [0.0042, 0.0098], // ticks: how far a short and a tall one reach either side of it ...
    tickGap: 0.008,        // ... and the least space between short ones
    ring: [0.0118, 0.3],   // the chain's rings: radius (but at most this share of the points' spacing) ...
    pip: 0.27,             // ... their middle dots' radius (x the ring's)
    dot: 0.0055,           // a dot's radius
    hub: 0.0075,           // the dot at O
    dash: [0.017, 0.011],  // dashed lines and circles: dash and gap
    dotted: 0.012,         // dotted lines: their dots' spacing
    lines: [0.5, 0.15, 0.17], // construction lines come through two points, at an angle of their own through one,
                           // in a fan from one point, or parallel through several, in these shares (the rest)
    fan: [0.1, 0.32],      // a fan's lines: the angle between neighbours (radians), least and most
    reach: [[2.0, 2.6], [2.2, 2.8]], // a chain on the number line reaches this far either side of its middle (x the unit)
    gap: [0.3, 0.42],      // a chain elsewhere: its points this far apart (x the unit) ...
    crest: [3, 2.5, 0.9, 0.3], // ... at least this many points to a crest of its wave (and to a ripple's), never climbing more
                           // than this times its spacing from one point to the next, and on an arc never turning more than
                           // this (radians) from one point to the next
    low: 0.12,             // ... a chain's lowest point this far below its track (x its height)
    around: [0.5, 0.32],   // the rings round A and B: the first one's spread (its "mu": 0.5 rings a point loosely) and
                           // how much tighter each next one is
    skew: { tilt: 0.55, bal: 1, drop: 0.6, lens: [1.6, 0.6], shift: 2, off: 0.45, under: 0.5 },
                           // at Skew 100 %: the circles' line of centres turns up to tilt (radians) off the number line;
                           // one side's circles grow up to bal ratio steps over the other's; that side loses its
                           // outermost inked circle with chance drop; the lens's middle slides up to lens[0] units along
                           // the line and turns up to lens[1]; the first chain slides up to shift units, leaves the line
                           // with chance off, and hangs under it with chance under
    glide: [0.12, 0.32],   // Motion 1: a dot glides this far either way along its circle (x the biggest inked radius) ...
    swing: [0.7, 1.2, 1.6], // ... and the chain's waves (main, lean, ripple) slide along it, their phases swinging this far (radians)
    cycle: [0.52, 0.17, 0.02, 0.29], // a redraw's share of its cycle: held whole, being wiped, blank, being drawn again
    tol: 0.22,             // curves are fine polylines, never more than this far (output px) off the true curve
  };

  /* ---- geometry ------------------------------------------------------------------------ */
  // where two circles cross (none, or two points)
  function crossings(A, B) {
    const dx = B.cx - A.cx, dy = B.cy - A.cy, d = Math.hypot(dx, dy);
    if (d < 1e-9 || d > A.r + B.r || d < Math.abs(A.r - B.r)) return [];
    const l = (A.r * A.r - B.r * B.r + d * d) / (2 * d), h = Math.sqrt(Math.max(0, A.r * A.r - l * l));
    const mx = A.cx + (dx * l) / d, my = A.cy + (dy * l) / d;
    return [[mx - (dy * h) / d, my + (dx * h) / d], [mx + (dy * h) / d, my - (dx * h) / d]];
  }
  // the part of the line through (px, py) at angle th that lies in the box, or null
  function clipLine(px, py, th, box) {
    const dx = Math.cos(th), dy = Math.sin(th);
    let t0 = -Infinity, t1 = Infinity;
    for (const [d, lo, hi, p] of [[dx, box[0], box[2], px], [dy, box[1], box[3], py]]) {
      if (Math.abs(d) < 1e-12) { if (p < lo || p > hi) return null; continue; }
      const a = (lo - p) / d, b = (hi - p) / d;
      t0 = Math.max(t0, Math.min(a, b));
      t1 = Math.min(t1, Math.max(a, b));
    }
    if (!(t1 > t0)) return null;
    return [px + dx * t0, py + dy * t0, px + dx * t1, py + dy * t1];
  }
  // where two segments' lines cross, and how far along each (0-1), or null
  function meet(A, B) {
    const ax = A.x1 - A.x0, ay = A.y1 - A.y0, bx = B.x1 - B.x0, by = B.y1 - B.y0;
    const den = ax * by - ay * bx;
    if (Math.abs(den) < 1e-9 * Math.hypot(ax, ay) * Math.hypot(bx, by)) return null;
    const cx = B.x0 - A.x0, cy = B.y0 - A.y0;
    const s = (cx * by - cy * bx) / den, u = (cx * ay - cy * ax) / den;
    if (s < 0 || s > 1 || u < 0 || u > 1) return null;
    return { x: A.x0 + ax * s, y: A.y0 + ay * s, s, u };
  }

  // The construction, fixed for a frame, a seed and the settings (the animation only moves the dots and the
  // chains and wipes and draws the strokes). Every random choice has a stream of its own, so changing one
  // setting leaves the rest of the drawing as it was. Positions on the number line: u along it from O, v up off it.
  function makePlan(W, H, seed, p) {
    const U = Math.sqrt(W * H);
    const ox = W / 2 + (clamp(num(p.x, 0), -50, 50) / 100) * U, oy = H / 2 + (clamp(num(p.y, 0), -50, 50) / 100) * U;
    const ang = (clamp(num(p.angle, 0), -90, 90) * Math.PI) / 180;
    const ex = Math.cos(ang), ey = Math.sin(ang), nx = ey, ny = -ex; // along the number line, and "up" off it
    const at = (u, v) => [ox + u * ex + v * nx, oy + u * ey + v * ny];
    const loc = (x, y) => [(x - ox) * ex + (y - oy) * ey, (x - ox) * nx + (y - oy) * ny];
    const rngOf = (tag) => PL.rng.create(Math.floor(hash(seed, tag, 0x52a7, 11) * 4294967296) || 1);
    const win = (da, dd, ea, ed) => ({ da: Math.min(da, 0.97 - dd), dd, ea: Math.min(ea, 0.97 - ed), ed });
    const size = clamp(num(p.size, 20), 6, 40) / 100, q = clamp(num(p.ratio, 2), 1.2, 3);
    const nC = clamp(Math.round(num(p.circles, 2)), 1, 4), nD = clamp(Math.round(num(p.dashed, 1)), 0, 3);
    const R = size * U, b = R / 2;

    // Skew's choices: drawn whatever the Skew (so a seed keeps them), then scaled by it
    const sk = clamp(num(p.skew, 0), 0, 100) / 100, rs = rngOf(9), KS = K.skew;
    const tiltP = sk * KS.tilt * rs.float(-1, 1), bal = sk * KS.bal * rs.float(-1, 1);
    const dropRoll = rs.next(), dropSide = rs.sign(), drop = dropRoll < sk * KS.drop ? dropSide : 0;
    const lensU = sk * KS.lens[0] * rs.float(-1, 1), tiltL = sk * KS.lens[1] * rs.float(-1, 1);

    // the circles: pairs touching at O, their centres on a line through it (the number line, when balanced)
    const circles = [];
    const rc = rngOf(1), cU = Math.cos(tiltP), cV = Math.sin(tiltP);
    for (let k = 0; k < nC + nD; k++) {
      const dashed = k >= nC;
      for (const s of [-1, 1]) {
        const th0 = rc.float(0, TAU), dir = rc.sign();
        const w = dashed ? win(rc.float(0.3, 0.45), rc.float(0.42, 0.5), rc.float(0.42, 0.52), rc.float(0.42, 0.46))
          : win(0.12 + 0.07 * k + rc.float(0, 0.08), rc.float(0.34, 0.44), rc.float(0.12, 0.45), rc.float(0.4, 0.5));
        if (!dashed && drop === s && k === nC - 1 && nC > 1) continue; // (this side one inked circle fewer)
        const r = R * Math.pow(q, k - (nC - 1) + (s * bal) / 2), [cx, cy] = at(s * r * cU, s * r * cV);
        circles.push({ cx, cy, r, kind: dashed ? 'dash' : 'ink', k, s, th0, dir, w });
      }
    }
    // the lens through A and B, and the rings round them
    const nL = clamp(Math.round(num(p.lens, 3)), 0, 6), nA = clamp(Math.round(num(p.around, 0)), 0, 5);
    const a = (clamp(num(p.span, 116), 40, 200) / 100) * b;
    const [mx, my] = at(lensU * b, 0);
    const lx = Math.cos(tiltL) * ex + Math.sin(tiltL) * nx, ly = Math.cos(tiltL) * ey + Math.sin(tiltL) * ny; // from A to B
    const Ap = [mx - a * lx, my - a * ly], Bp = [mx + a * lx, my + a * ly];
    // (the lens's centres on the line square to AB through its middle, spread out: one in each of nL equal bands)
    const rl = rngOf(2), offs = [];
    for (let j = 0; j < nL; j++) offs.push(a * (-0.45 + (0.9 * (j + rl.float(0.2, 0.8))) / nL));
    offs.forEach((d, j) => {
      circles.push({ cx: mx - d * ly, cy: my + d * lx, r: Math.hypot(a, d), kind: 'lens', k: j, s: 0, th0: rl.float(0, TAU), dir: rl.sign(),
        w: win(rl.float(0.18, 0.42), rl.float(0.32, 0.4), rl.float(0.15, 0.5), rl.float(0.4, 0.46)) });
    });
    const ra = rngOf(10);
    for (let j = 0; j < nA; j++) {
      const mu = K.around[0] * (1 + K.around[1] * j * ra.float(1.6, 2.4)); // (wider apart: each ring a little tighter round its point)
      for (const s of [-1, 1]) {
        const c = (a * Math.cosh(mu)) / Math.sinh(mu);
        circles.push({ cx: mx + s * c * lx, cy: my + s * c * ly, r: a / Math.sinh(mu), kind: 'around', k: j, s, th0: ra.float(0, TAU), dir: ra.sign(),
          w: win(ra.float(0.22, 0.45), ra.float(0.3, 0.38), ra.float(0.15, 0.5), ra.float(0.38, 0.44)) });
      }
    }

    // the number line (across the frame, the margin in from its sides), its ticks (minor ones every 1/Ticks of a
    // unit, tall ones at O, at A and B when they lie on it, and where the inked circles cross it) and arrows
    const mg = K.margin * U, al = K.arrow[0] * U, T = clamp(Math.round(num(p.ticks, 4)), 0, 8);
    const ax = clipLine(ox, oy, ang, [mg, mg, W - mg, H - mg]);
    let axis = null;
    if (ax) {
      const u0 = loc(ax[0], ax[1])[0], u1 = loc(ax[2], ax[3])[0], L = Math.max(1e-6, u1 - u0), ticks = [];
      if (T > 0 && L > 4 * al) {
        let st = b / T;
        while (st < K.tickGap * U) st *= 2; // (never so close they run together: every other one goes)
        const lo = u0 + 1.2 * al, hi = u1 - 1.2 * al, major = [0];
        if ((nL || nA) && Math.abs(loc(Ap[0], Ap[1])[1]) < 1e-6 * U) major.push(loc(Ap[0], Ap[1])[0], loc(Bp[0], Bp[1])[0]);
        for (const c of circles) {
          if (c.kind !== 'ink') continue;
          const [cu, cv] = loc(c.cx, c.cy), d2 = c.r * c.r - cv * cv;
          if (d2 >= 0) major.push(cu - Math.sqrt(d2), cu + Math.sqrt(d2));
        }
        const majors = [];
        for (const m of major) if (m >= lo && m <= hi && !majors.some((o) => Math.abs(o - m) < 0.3 * st)) majors.push(m);
        for (let i = Math.ceil(lo / st); i * st <= hi; i++) {
          const u = i * st;
          if (!majors.some((m) => Math.abs(m - u) < 0.35 * st)) ticks.push({ u, s: (u - u0) / L, major: false });
        }
        for (const u of majors) ticks.push({ u, s: (u - u0) / L, major: true });
      }
      axis = { x0: ax[0], y0: ax[1], x1: ax[2], y1: ax[3], u0, u1, L, ticks, w: { da: 0, dd: 0.72, ea: 0.05, ed: 0.45 } };
    }
    // the short line through O touching every pencil circle there (square to their centres' line)
    const ru = rngOf(3), tu = K.upright[0] * b, t0 = at(tu * cV, -tu * cU), t1 = at(-tu * cV, tu * cU);
    const upright = { x0: t0[0], y0: t0[1], x1: t1[0], y1: t1[1], w: win(ru.float(0.1, 0.2), 0.2, ru.float(0.2, 0.45), 0.25) };

    // points of the construction for lines to pass through: O, A and B, the circles' centres and their sides,
    // tops and bottoms (as the number line runs), the pencil circles' far sides, and where the circle families
    // cross one another (only those in the frame)
    const pts = [[ox, oy]];
    if (nL || nA) pts.push(Ap, Bp);
    const fam = (c) => (c.kind === 'dash' ? 'ink' : c.kind);
    for (const c of circles) {
      pts.push([c.cx, c.cy]);
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pts.push([c.cx + c.r * (du * ex + dv * nx), c.cy + c.r * (du * ey + dv * ny)]);
      if (fam(c) === 'ink') pts.push(at(2 * c.s * c.r * cU, 2 * c.s * c.r * cV));
    }
    for (let i = 0; i < circles.length; i++) for (let j = i + 1; j < circles.length; j++) {
      if (fam(circles[i]) !== fam(circles[j])) pts.push(...crossings(circles[i], circles[j]));
    }
    const inset = 0.02 * U, anchors = [];
    for (const P of pts) {
      if (P[0] < inset || P[0] > W - inset || P[1] < inset || P[1] > H - inset) continue;
      if (!anchors.some((Q) => Math.hypot(P[0] - Q[0], P[1] - Q[1]) < 0.02 * b)) anchors.push(P);
    }

    // the construction lines, never turned further than Tilt from the number line, never too like one already
    // drawn: through two of those points, at an angle of their own through one, fanned out from one, or parallel
    // through several; then the uprights (square to the number line) through points a little off O
    const nLines = clamp(Math.round(num(p.lines, 9)), 0, 16), tau = (clamp(num(p.tilt, 20), 0, 90) * Math.PI) / 180;
    const rn = rngOf(4), lines = [];
    const norm = (th) => ((((th + Math.PI / 2) % Math.PI) + Math.PI) % Math.PI) - Math.PI / 2; // a line's angle, in [-90°, 90°)
    const rel = (th) => norm(th - ang);
    const onAxis = (P) => Math.abs(loc(P[0], P[1])[1]) < 1e-6 * U;
    const cand = [];
    for (let i = 0; i < anchors.length; i++) for (let j = i + 1; j < anchors.length; j++) {
      const P = anchors[i], Q = anchors[j], th = Math.atan2(Q[1] - P[1], Q[0] - P[0]);
      if (Math.hypot(Q[0] - P[0], Q[1] - P[1]) < 0.8 * b || Math.abs(rel(th)) > tau + 1e-9 || (onAxis(P) && onAxis(Q))) continue;
      cand.push([P[0], P[1], th]);
    }
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(rn.next() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
    const nUp = nLines >= 12 ? 2 : nLines >= 3 ? 1 : 0, picked = [];
    const off = (px, py, th) => -(px - ox) * Math.sin(th) + (py - oy) * Math.cos(th); // how far the line passes from O
    const like = (px, py, th) => picked.some((o) => {
      let d = Math.abs(o[2] - th), f = 1;
      if (d > Math.PI / 2) { d = Math.PI - d; f = -1; }
      return d < 0.05 && Math.abs(off(px, py, th) - f * off(o[0], o[1], o[2])) < 0.08 * b;
    });
    const put = (px, py, th) => {
      th = norm(th);
      if (picked.length >= nLines - nUp || like(px, py, th) || (onAxis([px, py]) && Math.abs(rel(th)) < 0.04)) return;
      picked.push([px, py, th]);
    };
    const any = () => anchors[Math.floor(rn.next() * anchors.length)];
    let ci = 0;
    for (let guard = 0; picked.length < nLines - nUp && guard < 400 && anchors.length; guard++) {
      const r = rn.next(), [kp, kf, kn] = K.lines;
      if (r < kp && ci < cand.length) { const c = cand[ci++]; put(c[0], c[1], c[2]); }
      else if (r < kp + kf || (r < kp && ci >= cand.length)) { const P = any(); put(P[0], P[1], ang + rn.float(-1, 1) * tau); }
      else if (r < kp + kf + kn) { // a fan
        const P = any(), k = rn.next() < 0.4 ? 4 : 3, gap = Math.min(rn.float(K.fan[0], K.fan[1]), (2 * tau) / (k - 1));
        const mid = rn.float(-1, 1) * Math.max(0, tau - (gap * (k - 1)) / 2);
        for (let i = 0; i < k; i++) put(P[0], P[1], ang + mid + (i - (k - 1) / 2) * gap);
      } else { // parallels
        const th = ang + rn.float(-1, 1) * tau, k = 2 + Math.floor(rn.next() * 3);
        for (let i = 0; i < k; i++) { const P = any(); put(P[0], P[1], th); }
      }
    }
    const full = [0, 0, W, H]; // (each line as it crosses the frame; a wider view runs it on past both ends)
    for (const [px, py, th] of picked) {
      const sg = clipLine(px, py, th, full);
      if (!sg) continue;
      const flip = rn.next() < 0.5, r = rn.next();
      const style = r < 0.55 ? 'solid' : r < 0.82 ? 'dash' : 'dot';
      lines.push({ x0: sg[flip ? 2 : 0], y0: sg[flip ? 3 : 1], x1: sg[flip ? 0 : 2], y1: sg[flip ? 1 : 3], style, split: 1, after: style,
        w: win(rn.float(0.28, 0.62), rn.float(0.22, 0.32), rn.float(0.05, 0.55), rn.float(0.32, 0.42)) });
    }
    const ups = anchors.filter((P) => { const u = Math.abs(loc(P[0], P[1])[0]); return u > 0.6 * b && u < 3.5 * b; });
    for (let placed = 0; placed < nUp && ups.length; ) {
      const P = ups.splice(Math.floor(rn.next() * ups.length), 1)[0], pu = loc(P[0], P[1])[0];
      if (lines.some((l) => l.up && Math.abs(l.u - pu) < 0.3 * b)) continue;
      const sg = clipLine(P[0], P[1], ang + Math.PI / 2, full);
      if (!sg) continue;
      // drawn from one end, solid as far as the number line and dashed past it (mostly from its upper end)
      const down = rn.next() < 0.7, va = loc(sg[0], sg[1])[1], first = (va > 0) === down ? 0 : 2;
      const x0 = sg[first], y0 = sg[first + 1], x1 = sg[2 - first], y1 = sg[3 - first];
      const v0 = loc(x0, y0)[1], v1 = loc(x1, y1)[1];
      lines.push({ x0, y0, x1, y1, up: true, u: pu, style: 'solid', split: Math.abs(v0 - v1) > 1e-9 ? clamp01(v0 / (v0 - v1)) : 1, after: 'dash',
        w: win(rn.float(0.42, 0.58), rn.float(0.26, 0.32), rn.float(0.15, 0.5), rn.float(0.36, 0.42)) });
      placed++;
    }

    // dots where the lines cross (in the frame): each comes once both its lines are drawn past it, and goes
    // as soon as either is wiped past it
    const dotR = K.dot * U, cross = [];
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const m = meet(lines[i], lines[j]);
      if (!m || m.x < dotR || m.x > W - dotR || m.y < dotR || m.y > H - dotR) continue;
      cross.push({ x: m.x, y: m.y, i, j, si: m.s, sj: m.u });
    }
    const rd = rngOf(5);
    for (let i = cross.length - 1; i > 0; i--) { const j = Math.floor(rd.next() * (i + 1)); [cross[i], cross[j]] = [cross[j], cross[i]]; }
    const idots = [], cap = Math.round(1.4 * lines.length + 1);
    for (const c of cross) {
      if (idots.length >= cap) break;
      if (idots.some((d) => Math.hypot(d.x - c.x, d.y - c.y) < 3 * dotR) || Math.hypot(c.x - ox, c.y - oy) < 3 * dotR) continue;
      const A = lines[c.i].w, B = lines[c.j].w;
      const da = Math.min(0.9, Math.max(A.da + A.dd * c.si, B.da + B.dd * c.sj) + 0.02);
      const ea = Math.min(0.9, Math.min(A.ea + A.ed * c.si, B.ea + B.ed * c.sj));
      idots.push({ x: c.x, y: c.y, w: { da, dd: 0.06, ea, ed: 0.05 } });
    }

    // dots riding on the circles (where they start: in the frame, apart)
    const nG = clamp(Math.round(num(p.dots, 7)), 0, 16), gdots = [], rg = rngOf(6);
    for (let i = 0; i < nG && circles.length; i++) {
      for (let tries = 0; tries < 24; tries++) {
        const c = Math.floor(rg.next() * circles.length), C = circles[c], th = rg.float(0, TAU);
        const x = C.cx + C.r * Math.cos(th), y = C.cy + C.r * Math.sin(th);
        if (x < 0.03 * U || x > W - 0.03 * U || y < 0.03 * U || y > H - 0.03 * U) continue;
        if (gdots.some((g) => Math.hypot(g.x - x, g.y - y) < 4 * dotR)) continue;
        gdots.push({ c, th, x, y, A: Math.min(1.1, (rg.float(K.glide[0], K.glide[1]) * R) / C.r), f: rg.pick([1, 1, 2]) * rg.sign(), ph: rg.float(0, TAU),
          w: { da: rg.float(0.7, 0.88), dd: 0.07, ea: rg.float(0.08, 0.5), ed: 0.07 } });
        break;
      }
    }

    // the chains: points evenly along a track (a stretch of the number line, an arc of a circle, a stretch of a
    // construction line), lifted off it by a sum of three waves (the still shape: the waves at the loop's start,
    // scaled to Wave and lifted so it dips only a little past the track)
    const nCh = clamp(Math.round(num(p.chains, 1)), 0, 3), M0 = clamp(Math.round(num(p.points, 15)), 2, 30);
    const humps = clamp(num(p.humps, 1.15), 0.5, 4), wave = clamp(num(p.wave, 55), 0, 150) / 100;
    const chains = [];
    let axisSide = 0;
    for (let k = 0; k < nCh; k++) {
      const rw = rngOf(k ? 40 + k : 7), rt = rngOf(50 + k);
      const M = k ? Math.max(3, Math.round(M0 * rt.float(0.55, 1.1))) : M0;
      const tr = rt.next(), alt = rt.next(), sideRoll = rt.next(), shift = rt.float(-1, 1), gapT = b * rt.float(K.gap[0], K.gap[1]);
      let track = 'axis';
      if (k === 0) { if (tr < sk * KS.off) track = alt < 0.6 ? 'circle' : 'line'; }
      else track = tr < 0.45 ? 'circle' : tr < 0.75 ? 'line' : 'axis';
      const xl = -b * rw.float(K.reach[0][0], K.reach[0][1]), xr = b * rw.float(K.reach[1][0], K.reach[1][1]);
      const BX = [], BY = [], NX = [], NY = [];
      // (an arc: a circle wide enough and showing in the frame; a stretch: a construction line that isn't upright)
      if (track === 'circle') {
        const ok = circles.filter((c) => c.r >= b && c.cx + c.r > 0 && c.cx - c.r < W && c.cy + c.r > 0 && c.cy - c.r < H);
        if (!ok.length) track = 'line';
        else {
          // (the arc never turning more than K.crest[3] from one point to the next)
          const C = ok[Math.floor(rt.next() * ok.length)], span = Math.min(0.85 * TAU, ((M - 1) * gapT) / C.r, K.crest[3] * (M - 1)), dir = rt.sign(), out = rt.next() < 0.6 ? 1 : -1;
          let th0 = rt.float(0, TAU);
          for (let tries = 0; tries < 12; tries++) { // (its middle in the frame, if it can be)
            const am = th0 + (dir * span) / 2, xm = C.cx + C.r * Math.cos(am), ym = C.cy + C.r * Math.sin(am);
            if (xm > 0.08 * W && xm < 0.92 * W && ym > 0.08 * H && ym < 0.92 * H) break;
            th0 = rt.float(0, TAU);
          }
          for (let j = 0; j < M; j++) {
            const th = th0 + (dir * span * j) / (M - 1);
            BX.push(C.cx + C.r * Math.cos(th)); BY.push(C.cy + C.r * Math.sin(th)); NX.push(out * Math.cos(th)); NY.push(out * Math.sin(th));
          }
        }
      }
      if (track === 'line') {
        const ok = lines.filter((l) => !l.up && Math.hypot(l.x1 - l.x0, l.y1 - l.y0) > 2 * b);
        if (!ok.length) track = 'axis';
        else {
          const l = ok[Math.floor(rt.next() * ok.length)], len = Math.hypot(l.x1 - l.x0, l.y1 - l.y0), dx = (l.x1 - l.x0) / len, dy = (l.y1 - l.y0) / len;
          const sl = Math.min(0.8 * len, (M - 1) * gapT), c0 = rt.float(0.3, 0.7) * len - sl / 2, side = rt.sign();
          for (let j = 0; j < M; j++) {
            const d = clamp(c0, 0, len - sl) + (sl * j) / (M - 1);
            BX.push(l.x0 + dx * d); BY.push(l.y0 + dy * d); NX.push(side * dy); NY.push(-side * dx);
          }
        }
      }
      if (track === 'axis') { // (the first above the line when balanced; another on the other side, anywhere along it)
        const side = axisSide ? -axisSide : k === 0 ? (sideRoll < sk * KS.under ? -1 : 1) : sideRoll < 0.5 ? -1 : 1;
        if (!axisSide) axisSide = side;
        const mid = k === 0 ? sk * KS.shift * shift * b : shift * 2.5 * b;
        for (let j = 0; j < M; j++) {
          const [x, y] = at(mid + xl + ((xr - xl) * j) / (M - 1), 0);
          BX.push(x); BY.push(y); NX.push(side * nx); NY.push(side * ny);
        }
      }
      // (a main wave Humps crests long, a slow lean and a ripple; never so many crests that a point or two makes
      // one, the ripple never finer than its points can show; in the animation each slides to and fro along the
      // chain, swinging its phase up to K.swing either way, once or twice a loop)
      const hu = Math.min(humps, (M - 1) / K.crest[0]);
      const comps = [[1, 0.8 * hu, 1.2 * hu, 1], [0.35, 0.25, 0.5, 1], [0.3, 1.6 * hu, 2.1 * hu, 2]].map(([c, f0, f1, nn], m) => ({
        c: c * rw.float(0.8, 1.2), f: m === 2 ? Math.min(rw.float(f0, f1), (M - 1) / K.crest[1]) : rw.float(f0, f1), ph: rw.float(0, TAU), n: nn * rw.sign(), A: K.swing[m] * rw.float(0.8, 1.2), ps: rw.float(0, TAU) }));
      const u = [], w0 = [];
      for (let j = 0; j < M; j++) {
        const s = j / (M - 1);
        u.push(s);
        w0.push(comps.reduce((acc, o) => acc + o.c * Math.sin(TAU * o.f * s + o.ph), 0));
      }
      const lo = Math.min(...w0), hi = Math.max(...w0), sig = 1 / Math.max(1e-6, hi - lo);
      let sp = 0;
      for (let j = 1; j < M; j++) sp += Math.hypot(BX[j] - BX[j - 1], BY[j] - BY[j - 1]);
      sp /= M - 1;
      // (its height Wave units, but never so high it climbs or drops more than K.crest[2] times the points' spacing
      // from one point to the next)
      let dw = 1e-9;
      for (let j = 1; j < M; j++) dw = Math.max(dw, Math.abs(w0[j] - w0[j - 1]));
      const H0 = Math.min(wave * b * (k ? rt.float(0.6, 1.1) : 1), (K.crest[2] * sp) / (sig * dw));
      const rr = Math.min(K.ring[0] * U, K.ring[1] * sp);
      const nC2 = M >= 5 ? Math.round(clamp(Math.round(num(p.chords, 5)), 0, 10) * (k ? rt.float(0.3, 0.8) : 1)) : 0, rch = rngOf(k ? 60 + k : 8), chords = [];
      for (let tries = 0; chords.length < nC2 && tries < 200; tries++) {
        const i = Math.floor(rch.next() * M), j = Math.floor(rch.next() * M);
        if (Math.abs(i - j) < 3 || chords.some((c) => (c.i === i && c.k === j) || (c.i === j && c.k === i))) continue;
        chords.push({ i, k: j, w: win(rch.float(0.58, 0.8), rch.float(0.12, 0.17), rch.float(0.02, 0.3), rch.float(0.2, 0.26)) });
      }
      const w = k ? win(rt.float(0.15, 0.35), rt.float(0.4, 0.55), rt.float(0.05, 0.3), rt.float(0.45, 0.6))
        : win(rw.float(0.04, 0.1), rw.float(0.5, 0.58), rw.float(0.08, 0.2), rw.float(0.5, 0.65));
      chains.push({ track, M, BX, BY, NX, NY, u, w0, comps, lo, sig, H0, rr, chords, env: u.map((s) => Math.sqrt(Math.sin(Math.PI * s))),
        h0: w0.map((v) => H0 * ((v - lo) * sig - K.low)), w });
    }
    return { U, ox, oy, ex, ey, nx, ny, R, b, a, A: Ap, B: Bp, circles, axis, upright, lines, idots, gdots, chains, nC, nD, nL, nA };
  }
  let memo = { key: '', plan: null };
  function planOf(W, H, seed, p) {
    const key = JSON.stringify([W, H, seed, p]);
    if (memo.key !== key) memo = { key, plan: makePlan(W, H, seed, p) };
    return memo.plan;
  }

  /* ---- drawing ------------------------------------------------------------------------- */
  function build({ W, H, seed, p, colors, t = 0, anim, region, transparent }) {
    const n = colors.length;
    const box = region ? [region.x0, region.y0, region.x1, region.y1] : null;
    const P = planOf(W, H, seed, p);
    const { U, ox, oy, R } = P;
    const z = region && region.z > 0 ? region.z : 1; // output pixels per frame unit
    const wt = clamp(num(p.weight, 100), 25, 300) / 100, lw = K.line * U * wt;
    const cInk = 1, cPen = 2, cChain = n >= 4 ? 3 : 1, cDots = n >= 5 ? 4 : n >= 4 ? 3 : 1;
    const scene = new PL.Scene(W, H, colors[0], 0);
    const Lpen = scene.layer('pencil', colors[cPen], 'Construction lines', cPen);
    const Ldash = scene.layer('dashed', colors[cPen], 'Dashed lines', cPen);
    Ldash.cap = 'butt';
    const Lcirc = scene.layer('circles', colors[cInk], 'Circles', cInk);
    const Laxis = scene.layer('axis', colors[cInk], 'Number line', cInk);
    Laxis.cap = 'butt';
    const Larrow = scene.layer('arrows', colors[cInk], 'Arrows', cInk); // (round joins at the tips)
    const Lchord = scene.layer('chords', colors[cChain], 'Chords', cChain);
    const Llink = scene.layer('chain', colors[cChain], 'Chain', cChain);
    const Lpaper = transparent ? null : scene.layer('paper', colors[0], 'Ring fills', 0);
    const Lring = scene.layer('rings', colors[cChain], 'Rings', cChain);
    const Ldots = scene.layer('dots', colors[cDots], 'Dots', cDots);

    // where in a redraw the loop is: held whole, being wiped, blank, being drawn again
    const reps = clamp(Math.round(num(p.redraw, 2)), 0, 4), mot = clamp(num(anim && anim.amount, 0), 0, 2);
    const D = reps > 0 ? Math.min(1, mot) : 0, u = reps > 0 ? (((t * reps) % 1) + 1) % 1 : 0;
    const [ch, ce, cb] = K.cycle;
    const mode = !D || u < ch ? 0 : u < ch + ce ? 1 : u < ch + ce + cb ? 2 : 3;
    const x = mode === 1 ? (u - ch) / ce : mode === 3 ? (u - ch - ce - cb) / K.cycle[3] : 0;
    const FULL = [[0, 1]];
    // the parts of a stroke showing (shares of its length, from where its pen starts): wiped from the start
    // on, then drawn again from the start; below Motion 1 only the first D of it goes
    const spans = (w) => {
      if (mode === 0) return FULL;
      if (mode === 1) { const e = D * pace(clamp01((x - w.ea) / w.ed)); return e >= 1 ? [] : [[e, 1]]; }
      if (mode === 2) return D >= 1 ? [] : [[D, 1]];
      const g = D * pace(clamp01((x - w.da) / w.dd));
      if (g >= D) return FULL;
      const out = [];
      if (g > 0) out.push([0, g]);
      if (D < 1) out.push([D, 1]);
      return out;
    };
    // how big a dot is (1: whole): it shrinks away and grows back
    const shown = (w) => {
      if (mode === 0) return 1;
      const v = mode === 1 ? 1 - smooth(clamp01((x - w.ea) / w.ed)) : mode === 2 ? 0 : smooth(clamp01((x - w.da) / w.dd));
      return 1 - D * (1 - v);
    };
    const inSpan = (sp, s) => sp.some(([a, b]) => s >= a && s <= b && b > a);

    // pieces of strokes
    const seg = (L, x0, y0, x1, y1, sp, wd) => {
      for (const [a, b] of sp) if (b > a) PL.Scene.stroke(L, [x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b], wd);
    };
    const arc = (L, cx, cy, r, a0, a1, wd) => { // a0 -> a1 (radians, either way round)
      const step = Math.min(0.25, Math.sqrt((8 * K.tol) / Math.max(1e-6, r * z)));
      const m = Math.max(1, Math.ceil(Math.abs(a1 - a0) / step)), out = [];
      for (let i = 0; i <= m; i++) { const a = a0 + ((a1 - a0) * i) / m; out.push(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
      PL.Scene.stroke(L, out, wd);
    };
    const vb = box || [0, 0, W, H], pad = 0.05 * U;
    const near = (x, y, r) => x + r >= vb[0] - pad && x - r <= vb[2] + pad && y + r >= vb[1] - pad && y - r <= vb[3] + pad;
    // a closed dashed loop of length len: whole dashes all round (and the parts of them showing, as shares of it)
    const dashLoop = (len, sp, put) => {
      const per = (K.dash[0] + K.dash[1]) * U, m = Math.max(4, Math.round(len / per)), f = K.dash[0] / (K.dash[0] + K.dash[1]);
      for (let k = 0; k < m; k++) {
        const d0 = k / m, d1 = (k + f) / m;
        for (const [a, b] of sp) { const lo = Math.max(a, d0), hi = Math.min(b, d1); if (hi > lo) put(lo, hi); }
      }
    };

    // the construction lines: each is drawn from one end of where it crosses the frame to the other (s: 0 to 1);
    // in a wider view (General's Size below 100 %) it runs on past both ends (s below 0 and past 1), that part
    // showing once the pen has started there or got there. Dashes and dots keep their places along the line.
    const lwp = lw * K.pencil, perD = (K.dash[0] + K.dash[1]) * U, dashL = K.dash[0] * U, perT = K.dotted * U;
    for (const l of P.lines) {
      const dx = l.x1 - l.x0, dy = l.y1 - l.y0, len = Math.hypot(dx, dy);
      if (len < 1e-9) continue;
      let sA = 0, sB = 1;
      if (box) {
        const sg = clipLine(l.x0, l.y0, Math.atan2(dy, dx), box);
        if (sg) { sA = Math.min(0, ((sg[0] - l.x0) * dx + (sg[1] - l.y0) * dy) / (len * len)); sB = Math.max(1, ((sg[2] - l.x0) * dx + (sg[3] - l.y0) * dy) / (len * len)); }
      }
      const sp = spans(l.w).map(([a, b]) => [a <= 0 ? sA : a, b >= 1 ? sB : b]);
      const parts = l.split >= 1 ? [[sA, sB, l.style]] : [[sA, l.split, l.style], [l.split, sB, l.after]];
      const at = (sv) => [l.x0 + dx * sv, l.y0 + dy * sv];
      for (const [a, b, style] of parts) {
        for (const [c, d] of sp) {
          const lo = Math.max(a, c), hi = Math.min(b, d);
          if (hi <= lo) continue;
          if (style === 'solid') { const A = at(lo), B = at(hi); PL.Scene.stroke(Lpen, [A[0], A[1], B[0], B[1]], lwp); }
          else if (style === 'dash') {
            for (let k = Math.floor((lo * len) / perD); k * perD < hi * len; k++) {
              const u0 = Math.max(lo * len, k * perD), u1 = Math.min(hi * len, k * perD + dashL);
              if (u1 > u0) { const A = at(u0 / len), B = at(u1 / len); PL.Scene.stroke(Ldash, [A[0], A[1], B[0], B[1]], lwp); }
            }
          } else {
            for (let k = Math.ceil((lo * len) / perT - 0.5); (k + 0.5) * perT <= hi * len; k++) {
              const A = at(((k + 0.5) * perT) / len);
              PL.Scene.circle(Lpen, A[0], A[1], 0.75 * lwp);
            }
          }
        }
      }
    }

    // the circles: each grows from its own starting point, one way round or the other
    for (const c of P.circles) {
      const sp = spans(c.w);
      if (!sp.length || !near(c.cx, c.cy, c.r)) continue;
      if (c.kind === 'dash') {
        dashLoop(TAU * c.r, sp, (lo, hi) => {
          const a0 = c.th0 + c.dir * TAU * lo, a1 = c.th0 + c.dir * TAU * hi, am = (a0 + a1) / 2;
          if (near(c.cx + c.r * Math.cos(am), c.cy + c.r * Math.sin(am), (TAU * c.r * (hi - lo)) / 2)) arc(Ldash, c.cx, c.cy, c.r, a0, a1, lwp);
        });
      } else {
        const wd = lw * (c.kind === 'ink' ? K.circle : K.lens);
        for (const [a, b] of sp) if (b > a) arc(Lcirc, c.cx, c.cy, c.r, c.th0 + c.dir * TAU * a, c.th0 + c.dir * TAU * b, wd);
      }
    }
    // the short line through O (the circles' common tangent there)
    seg(Lcirc, P.upright.x0, P.upright.y0, P.upright.x1, P.upright.y1, spans(P.upright.w), lw * K.upright[1]);

    // the number line: swept across from its first end; its ticks and arrows come with it
    if (P.axis) {
      const A = P.axis, sp = spans(A.w), { ex, ey, nx, ny } = P;
      seg(Laxis, A.x0, A.y0, A.x1, A.y1, sp, lw);
      for (const tk of A.ticks) {
        if (!inSpan(sp, tk.s)) continue;
        const hgt = (tk.major ? K.tick[1] : K.tick[0]) * U, cx = ox + tk.u * ex, cy = oy + tk.u * ey;
        PL.Scene.stroke(Laxis, [cx - hgt * nx, cy - hgt * ny, cx + hgt * nx, cy + hgt * ny], lw * K.tickW[tk.major ? 1 : 0]);
      }
      const al = K.arrow[0] * U, ah = K.arrow[1];
      const fx = al * Math.cos(ah) * ex, fy = al * Math.cos(ah) * ey, sx = al * Math.sin(ah) * nx, sy = al * Math.sin(ah) * ny;
      if (sp.some(([a, b]) => a <= 0 && b > 0)) PL.Scene.stroke(Larrow, [A.x0 + fx + sx, A.y0 + fy + sy, A.x0, A.y0, A.x0 + fx - sx, A.y0 + fy - sy], lw);
      if (sp.some(([a, b]) => b >= 1 && a < 1)) PL.Scene.stroke(Larrow, [A.x1 - fx + sx, A.y1 - fy + sy, A.x1, A.y1, A.x1 - fx - sx, A.y1 - fy - sy], lw);
    }

    // the chains, where their points are now: their waves sway (the ends held), each drawn point by point
    for (const C of P.chains) {
      const k = C.H0 * C.sig, sh = C.comps.map((o) => mot * o.A * (Math.sin(TAU * o.n * t + o.ps) - Math.sin(o.ps)));
      const X = [], Y = [];
      for (let j = 0; j < C.M; j++) {
        let w = 0;
        C.comps.forEach((o, m) => { w += o.c * Math.sin(TAU * o.f * C.u[j] + o.ph + sh[m]); });
        const h = C.h0[j] + k * C.env[j] * (w - C.w0[j]);
        X.push(C.BX[j] + C.NX[j] * h); Y.push(C.BY[j] + C.NY[j] * h);
      }
      const S = [0];
      for (let j = 1; j < C.M; j++) S.push(S[j - 1] + Math.hypot(X[j] - X[j - 1], Y[j] - Y[j - 1]));
      const len = S[C.M - 1] || 1, rr = C.rr, sp = spans(C.w), wl = lw;
      for (let j = 0; j + 1 < C.M; j++) {
        const dl = S[j + 1] - S[j];
        if (dl <= 2 * rr) continue;
        for (const [a, b] of sp) {
          const lo = Math.max(a * len, S[j] + rr), hi = Math.min(b * len, S[j + 1] - rr);
          if (hi <= lo) continue;
          const f0 = (lo - S[j]) / dl, f1 = (hi - S[j]) / dl;
          PL.Scene.stroke(Llink, [X[j] + (X[j + 1] - X[j]) * f0, Y[j] + (Y[j + 1] - Y[j]) * f0, X[j] + (X[j + 1] - X[j]) * f1, Y[j] + (Y[j + 1] - Y[j]) * f1], wl);
        }
      }
      for (const cd of C.chords) {
        const xa = X[cd.i], ya = Y[cd.i], xb = X[cd.k], yb = Y[cd.k], d = Math.hypot(xb - xa, yb - ya);
        if (d <= 2 * rr) continue;
        const f = rr / d, csp = spans(cd.w).map(([a, b]) => [f + (1 - 2 * f) * a, f + (1 - 2 * f) * b]);
        seg(Lchord, xa, ya, xb, yb, csp, lw * K.chord);
      }
      // the rings: each comes as the pen reaches it and goes as the wiping passes it
      const eps = 0.5 * (len / Math.max(1, C.M - 1));
      for (let j = 0; j < C.M; j++) {
        let g = 0;
        for (const [a, b] of sp) {
          if (b <= a || S[j] < a * len - 1e-6 || S[j] > b * len + 1e-6) continue;
          const dl = a <= 0 ? Infinity : S[j] - a * len, dr = b >= 1 ? Infinity : b * len - S[j];
          g = Math.max(g, smooth(clamp01(Math.min(dl, dr) / eps)));
        }
        if (g <= 0.01) continue;
        const r = rr * g;
        if (Lpaper) PL.Scene.circle(Lpaper, X[j], Y[j], r);
        arc(Lring, X[j], Y[j], r, 0, TAU, lw * K.ringW * Math.min(1, g * 1.5));
        PL.Scene.circle(Lring, X[j], Y[j], K.pip * r);
      }
    }

    // the dots: where the lines cross, gliding on the circles, and O's (always there)
    const dr = K.dot * U * (0.7 + 0.3 * wt);
    for (const d of P.idots) { const k = shown(d.w); if (k > 0.01) PL.Scene.circle(Ldots, d.x, d.y, dr * k); }
    for (const g of P.gdots) {
      const k = shown(g.w);
      if (k <= 0.01) continue;
      const c = P.circles[g.c], th = g.th + mot * g.A * (Math.sin(TAU * g.f * t + g.ph) - Math.sin(g.ph));
      PL.Scene.circle(Ldots, c.cx + c.r * Math.cos(th), c.cy + c.r * Math.sin(th), dr * k);
    }
    PL.Scene.circle(Ldots, ox, oy, K.hub * U * (0.7 + 0.3 * wt));

    scene.layers = scene.layers.filter((L) => L.s.length || L.c.length);
    const nCirc = P.circles.length;
    scene.status = `${nCirc} circle${nCirc === 1 ? '' : 's'} · ${P.lines.length} line${P.lines.length === 1 ? '' : 's'}`;
    return scene;
  }

  PL.tools.register({
    id: 'ratio',
    name: 'Ratio',
    kind: 'Pop art',
    tagline: 'Geometric construction',
    about: 'A geometric construction in fine ink on paper: pairs of circles in a set ratio, all touching at one point on a number line, a lens of circles, faint construction lines meeting at dots, and chains of ringed points tied by chords, balanced or thrown off at any angle. In the animation the dots glide, the chains sway, and the drawing is wiped away and drawn again stroke by stroke.',
    inks: {
      min: 3, max: 5, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the paper and the ink (the pencil, between them, stays)
      rotateFrom: 1, // Rotate keeps the paper
      hint: 'Paper, ink (the circles, the number line, the chains), pencil (the construction lines and the dashed circles), then the chains and the dots (with four colors one accent for both).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How much moves over the loop: how far the dots glide and the chains sway, and how much of each stroke is wiped away and drawn again (0: still)',
    defaults: {
      palette: 'Green pencil', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop: two redraws
      fx: {},
    },
    build,
    zoom: true, // draws any region of its world (General's Rotation and Size)
    _K: K,
    _plan: planOf,
  });
})();
