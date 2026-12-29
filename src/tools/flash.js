/* ==========================================================================
   tools/flash.js — Flash: light flaring in the dark, its edges split into
   rainbow fringes, printed in red, green and blue grain (pixel texture:
   PNG, video).

   1. The light (Scene): a beam across the frame between two washes of
      haze (Beam), a big glare half out of the frame with streaks below it
      (Glare), a sun with flare lines and an arc (Sun), broad rainbow bands
      with glows and a beam across them (Bands), or two cones of light
      meeting at a point (Pinch). Exposure: how bright; Size: how big;
      Softness: how soft its edges; Flares: the thin flare lines and arcs;
      Haze: the dim light over the dark.
   2. The colors split: every light is three lights, one for each light
      ink, each a little bigger, smaller or further over than the others,
      so the edges break into rainbow fringes while the middles, where all
      three meet, burn white (Spread: how far apart).
   3. Grain: each light ink is printed in dots at random, as many as its
      light is bright (Grain: how much; 0: smooth light). Where two inks'
      dots meet they mix; where all three do, the core's ink shows. Dot
      size: how big the dots, in px on a 2048 px export.
   4. Colors: the ground, the core, then the three light inks (on a pale
      ground the inks darken one another where they meet, as printed inks
      do).
   5. Animation (Motion): Drift: the lights drift and turn a little, their
      colors parting and closing. Flare: they flare up and fade, one after
      another. Sweep: the beams and bands swing across, the glows slide.
      Speed: how many times a loop. Seamless; each loop starts from the
      still frame.
   6. New variation picks one of the scenes and varies it.
   Lengths go with the frame's short side. The dots are counted on the
   export (on a smaller frame as many fewer, never finer than a pixel) and
   hold still while the light moves through them.
   ========================================================================== */
(() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);
  const LE = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 4;
  const pack = (r, g, b, a = 255) => (LE ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0);

  /* ---- colors ------------------------------------------------------------------------ */
  // The ground, the core (where all three lights meet), then the three light inks. The first preset is the one the
  // style opens on.
  const PALETTES = [
    { name: 'Flash', colors: ['#0C050B', '#FFFFFF', '#FF2A16', '#3CFF46', '#3C14DC'] },
    { name: 'Neon', colors: ['#08020F', '#FFF4FF', '#FF2E8A', '#2EF2FF', '#7B2EFF'] },
    { name: 'Ember', colors: ['#0B0503', '#FFF8E6', '#FF3B12', '#FFB01E', '#D81E5B'] },
    { name: 'Lagoon', colors: ['#020A0E', '#F2FFFB', '#16D6C4', '#B8FF3A', '#2B5BFF'] },
    { name: 'Dusk', colors: ['#0A0614', '#FFF2E8', '#FF6A3D', '#FFD84D', '#7F3BFF'] },
    { name: 'Acid', colors: ['#050806', '#FAFFEE', '#E6FF2E', '#2EFF9A', '#FF2ECF'] },
    { name: 'Ice', colors: ['#03060D', '#F2FBFF', '#7FDBFF', '#3D7BFF', '#B46BFF'] },
    { name: 'Mono', colors: ['#080808', '#FFFFFF', '#6E6E6E', '#8C8C8C', '#AAAAAA'] },
    { name: 'Riso', colors: ['#F3EEE4', '#1B1A33', '#FFD21E', '#16A6E0', '#EE4593'] }, // printed: the inks darken one another
  ];
  const DEF = PALETTES[0].colors;
  const ROLES = ['Ground', 'Core', 'Light 1', 'Light 2', 'Light 3'];
  const roles = (n) => ROLES.slice(0, n);
  const spec = () => ({ ramp: 2, accents: 3 });
  // "New colors": mostly a dark ground, a pale core and three strong light inks a third of the hue circle apart; now
  // and then a pale ground, a dark core and three printing inks
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), out = [];
    if (rng.chance(0.18)) {
      out.push(C.lch(rng.float(0.93, 0.97), rng.float(0.01, 0.03), h), C.lch(rng.float(0.16, 0.24), rng.float(0.04, 0.08), h + 200));
      for (let i = 0; i < 3; i++) out.push(C.lch(rng.float(0.62, 0.82), rng.float(0.16, 0.24), h + 120 * i + rng.float(-15, 15)));
    } else {
      out.push(C.lch(rng.float(0.05, 0.1), rng.float(0.01, 0.04), h), C.lch(rng.float(0.97, 1), rng.float(0, 0.03), h + 60));
      for (let i = 0; i < 3; i++) out.push(C.lch(rng.float(0.52, 0.82), rng.float(0.2, 0.3), h + 120 * i + rng.float(-20, 20)));
    }
    return fit(out, n);
  }
  // five colors whatever came in: missing ones from the first preset
  function fit(colors) {
    const c = (colors || []).map(PL.color.normHex).filter(Boolean);
    while (c.length < 5) c.push(DEF[c.length]);
    return c.slice(0, 5);
  }
  const add = (colors) => fit(colors);

  /* ---- settings ---------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const seg = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'seg', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const SCENES = [['beam', 'Beam'], ['glare', 'Glare'], ['sun', 'Sun'], ['bands', 'Bands'], ['pinch', 'Pinch']];
  const PARAMS = [
    { section: 'Light', key: 'scene', label: 'Scene', type: 'select', def: 'glare', options: SCENES.map(([value, label]) => ({ value, label })),
      hint: 'How the light falls: a beam between two washes of haze, a glare half out of the frame, a sun with flare lines, rainbow bands, or two cones of light meeting at a point' },
    S('Light', 'exposure', 'Exposure', 20, 200, 117, { unit: '%', hint: 'How bright the light is (more: bigger white cores)' }),
    S('Light', 'size', 'Size', 50, 150, 91, { unit: '%', hint: 'How big the glows, beams and bands are' }),
    S('Light', 'soft', 'Softness', 0, 100, 45, { unit: '%', hint: 'How soft the light\'s edges are' }),
    S('Light', 'spread', 'Spread', 0, 200, 105, { unit: '%', hint: 'How far the colors split apart at the light\'s edges (0: no rainbow fringes)' }),
    S('Light', 'flares', 'Flares', 0, 100, 44, { unit: '%', hint: 'How bright the thin flare lines and arcs are' }),
    S('Light', 'haze', 'Haze', 0, 100, 52, { unit: '%', hint: 'How much dim light lies over the dark (a sparse grain)' }),
    S('Texture', 'grain', 'Grain', 0, 100, 100, { unit: '%', hint: 'How much of the light is printed in grain (0: smooth light)' }),
    S('Texture', 'dot', 'Dot size', 1, 6, 1, { unit: 'px', hint: 'How big the dots are, in px on a 2048 px export' }),
    seg('Movement', 'motion', 'Mode', 'drift', [['drift', 'Drift'], ['flare', 'Flare'], ['sweep', 'Sweep']], {
      hint: 'How it moves in the animation: the lights drift and turn a little, their colors parting and closing (Drift), they flare up and fade one after another (Flare), or the beams and bands swing across and the glows slide (Sweep)' }),
    S('Movement', 'amount', 'Amount', 0, 200, 100, { unit: '%', hint: 'How much it moves' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { hint: 'How many times a loop (1: slowest)' }),
  ];

  /* ---- constants (lengths in the frame's short side) ------------------------------------ */
  const K = {
    exposure: 1.0,    // the light's brightness at 100 % Exposure (x the brightness each light is given)
    floor: [0.012, 0.01, 0.016], // Haze: the dim light over everything at 50 % (each light ink's; and the hazy washes as bright
                      // as they are given), twice that at 100 %
    soft: [0.03, 0.2], // Softness: how much of a glow's light lies in its soft halo (0 to 100 %)
    beamSoft: [0.75, 1.35], // ... and how wide a beam's glow is (x)
    beamW: 1.8,       // a beam's light: half as bright this many times its width out from its middle as in it
    drift: { move: 0.035, turn: 0.07, part: 0.35, glow: 0.12 }, // Drift: the lights move this far, turn this much (radians), their colors
                      // part this much more or less (a share), and glow this much brighter or dimmer
    flare: { up: 2, bloom: 0.35, dim: 0.35, sharp: 3 }, // Flare: a light flares up to this much brighter (a share) and bigger, dims
                      // this much between, how sudden
    sweep: { turn: 0.3, slide: 0.16 }, // Sweep: the beams and bands swing this far (radians), the glows slide this far
  };

  /* ---- the plan: the scene's lights (cached) ------------------------------------------- */
  // A light: { t: kind, the place and shape, I: brightness, tint: [the three light inks' shares], ... and how its three
  // lights part (Spread): k: each one's share of the split, d: how far; a streak's kw: how wide each, kf: how fast each
  // fades along it }. Kinds: glow (a soft round or oval light), beam
  // (a long streak, its glow widening and its colors parting away from where it starts), band (a broad streak with a
  // flatter middle), pinch (two cones of light meeting at a point), line (a thin flare line), ring (a thin arc).
  const planCache = { key: '', P: null };
  function plan(seed, p, aspect) {
    const scene = SCENES.some((s) => s[0] === p.scene) ? p.scene : 'glare';
    const key = [seed, scene, aspect.toFixed(3)].join('|');
    if (planCache.key === key) return planCache.P;
    // (the seed well stirred first, so that seeds next to each other give looks quite unlike each other)
    let h0 = Math.imul((seed | 0) ^ 0x464c5348, 0x9e3779b1); h0 = Math.imul(h0 ^ (h0 >>> 16), 0x7feb352d); h0 = Math.imul(h0 ^ (h0 >>> 15), 0x846ca68b);
    const R = PL.rng.create((h0 ^ (h0 >>> 16)) >>> 0), rnd = R.next;
    const r = (a, b) => a + (b - a) * rnd(), pm = () => (rnd() < 0.5 ? -1 : 1);
    const hw = aspect >= 1 ? aspect / 2 : 0.5, hh = aspect >= 1 ? 0.5 : 0.5 / aspect; // (the frame's half width and height)
    const mx = pm(), my = scene === 'beam' || scene === 'bands' || rnd() < 0.7 ? 1 : -1; // (mirrored across, now and then upside down)
    const E = [];
    const ph = () => [rnd() * TAU, rnd() * TAU, rnd() * TAU];
    // (a place given as shares of the frame's width and height, mirrored with it; a length in the short side)
    const X = (fx) => (fx - 0.5) * 2 * hw * mx, Y = (fy) => (fy - 0.5) * 2 * hh * my;
    const deg = (d) => (d * Math.PI) / 180;
    const glow = (o) => E.push(Object.assign({ t: 'glow', x: 0, y: 0, rx: 0.2, ry: 0.2, ang: 0, I: 3, tint: [1, 1, 1], ks: [1, 0, -1], d: 0.08, ko: [0, 0, 0], ox: 0, oy: 0, edge: 0.3, soft: 0.5, haze: false, ph: ph() }, o));
    // a streak from (x0, y0) to (x1, y1), bowed sideways by sag at its middle
    const streak = (t, x0, y0, x1, y1, o) => {
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
      E.push(Object.assign({ t, x: x0, y: y0, ang: Math.atan2(dy, dx), len, sag: 0, w: 0.02, wg: 0, kw: [1, 1, 1], kf: [0, 0, 0], I: 3, tint: [1, 1, 1], k: [1, 0, -1], d0: 0.02, dg: 0, ph: ph() }, o));
    };
    const pinch = (o) => E.push(Object.assign({ t: 'pinch', x: 0, y: 0, ang: 0, slope: 0.4, w0: 0.004, bend: 0, I: 2.5, tint: [1, 1, 1], k: [1, 0, -1], d: 0.4, hole: 0.05, reach: 1, ph: ph() }, o));
    const line = (o) => E.push(Object.assign({ t: 'line', x: 0, y: 0, ang: 0, w: 0.003, len: 0.4, I: 1.2, tint: [1, 0.5, 0.6], k: [1, 0, -1], d: 0.004, flare: true, ph: ph() }, o));
    const ring = (o) => E.push(Object.assign({ t: 'ring', x: 0, y: 0, R: 1.2, w: 0.0035, I: 1.4, tint: [1, 1, 1], k: [1, 0, -1], d: 0.007, ax: 1, ay: 0, span: 0.06, flare: true, ph: ph() }, o));
    // (a ring through two places on the frame's edge, its middle at (fx, fy))
    const arc = (fx, fy, ax0, ay0, ax1, ay1, o) => {
      const cx = X(fx), cy = Y(fy), px = (X(ax0) + X(ax1)) / 2 - cx, py = (Y(ay0) + Y(ay1)) / 2 - cy, l = Math.hypot(px, py) || 1;
      ring(Object.assign({ x: cx, y: cy, R: (Math.hypot(X(ax0) - cx, Y(ay0) - cy) + Math.hypot(X(ax1) - cx, Y(ay1) - cy)) / 2, ax: px / l, ay: py / l }, o));
    };
    const VIOLET = [0.27, 0, 1];

    if (scene === 'beam') {
      // a streak up across the frame, its colors fanning out as it goes; violet haze either side of it, a dark gap between
      const fb = r(0.5, 0.72), ft = fb - r(0.32, 0.52), b0 = [X(fb), Y(1.04)], b1 = [X(ft), Y(-0.04)];
      streak('beam', b0[0], b0[1], b1[0], b1[1], { sag: r(0.01, 0.03) * pm(), w: 0.019, wg: 0.012, kw: [1.4, 0.9, 1.15], kf: [0.3, 0.4, 1.2], I: 4.5, k: [1, 0, -1.5], d0: 0.016, dg: 0.035 });
      if (rnd() < 0.6) streak('beam', b0[0] - X(0.62) + X(0.5), b0[1], b1[0] - X(0.6) + X(0.5), b1[1], { w: 0.004, wg: 0.002, I: 0.7, tint: [0.7, 1, 0.9], d0: 0.006, dg: 0.012, sag: r(0.01, 0.04) });
      // (the washes: broad bands of violet, sharp along their sides, fading away along them)
      const wr = r(0.9, 0.97);
      streak('band', X(wr), Y(-0.08), X(wr - r(0.14, 0.2)), Y(0.95), { w: r(0.16, 0.19), I: 2.4, tint: VIOLET, kf: [0.7, 0, 0.6], d0: 0.012, haze: true });
      streak('band', X(r(0.02, 0.08)), Y(1.08), X(r(0.12, 0.2)), Y(r(0.5, 0.58)), { w: r(0.15, 0.18), I: 2.2, tint: VIOLET, kf: [1.2, 0, 1], d0: 0.012, haze: true });
      glow({ x: X(r(0.97, 1.03)), y: Y(r(-0.03, 0.02)), rx: r(0.12, 0.16), ry: r(0.12, 0.16), I: 1.8, tint: [0.5, 1, 1], d: 0.12, soft: 0.6 });
      if (rnd() < 0.4) arc(r(-0.5, -0.2), r(0.6, 0.9), 0.4, -0.02, 1.02, 0.35, { I: 1 });
    } else if (scene === 'glare') {
      // a big glare at the top, half out of the frame, a blue halo round it, streaks below and a pink glow in a corner
      const gx = X(r(0.6, 0.75)), gy = Y(r(0.06, 0.14)), ga = deg(r(-22, -10)) * mx * my;
      glow({ x: gx, y: gy, rx: r(0.38, 0.46), ry: r(0.15, 0.19), ang: ga, I: 6, ks: [0.15, -0.6, 1], d: 0.3, ko: [0, -0.3, 1], ox: -0.06 * mx, oy: 0.06 * my, soft: 0.4 });
      glow({ x: X(r(0.12, 0.24)), y: Y(r(0.33, 0.42)), rx: r(0.3, 0.36), ry: r(0.14, 0.18), ang: ga - deg(6) * mx * my, I: 1.8, tint: [0.36, 0.01, 1], haze: true, d: 0.05, soft: 0.6 });
      const sy = r(0.3, 0.4), ex = r(0.22, 0.38);
      streak('beam', X(1.04), Y(sy), X(ex), Y(1.04), { w: 0.013, wg: 0.006, kw: [1, 0.9, 1.3], I: 1.6, k: [1, 0, -1], d0: 0.01, dg: 0.016, sag: r(-0.03, 0.03) });
      streak('beam', X(1.04), Y(sy + 0.09), X(ex + 0.12), Y(1.04), { w: 0.01, wg: 0.005, kw: [1, 0.9, 1.3], I: 1.1, tint: [1, 0.7, 1], k: [1, 0, -1], d0: 0.01, dg: 0.016, sag: r(-0.03, 0.03) });
      glow({ x: X(r(0.04, 0.14)), y: Y(r(0.9, 0.98)), rx: r(0.22, 0.28), ry: r(0.14, 0.18), ang: deg(r(20, 40)) * mx * my, I: 3, tint: [1, 0.15, 0.55], d: 0.1, edge: 0.6, soft: 0.6 });
      if (rnd() < 0.3) arc(r(-0.4, -0.1), r(1.1, 1.4), 0.45, 1.02, 1.02, 0.55, { I: 0.9 });
    } else if (scene === 'sun') {
      // a sun in the middle, its red light drawn up and its blue down, a violet halo, flare lines across and an arc in a corner
      const fx = r(0.42, 0.54), fy = r(0.42, 0.52), sx = X(fx), sy = Y(fy);
      glow({ x: sx, y: sy, rx: r(0.24, 0.29), ry: r(0.18, 0.21), ang: deg(r(-10, 10)), I: 7, ks: [1, 0, 0.32], d: 0.28, ko: [1, 0, -0.8], ox: -0.05 * mx, oy: -0.12 * my, edge: 0.04, soft: 0.25 });
      glow({ x: sx + X(0.53) - X(0.5), y: sy + Y(0.68) - Y(0.5), rx: 0.38, ry: 0.19, I: 1.6, tint: VIOLET, haze: true, d: 0.05, edge: 0.5, soft: 0.6 });
      glow({ x: X(fx - r(0.14, 0.24)), y: Y(r(0.0, 0.06)), rx: 0.14, ry: 0.11, I: 2, tint: [0.55, 0.05, 1], d: 0.06, edge: 0.6, soft: 0.6 });
      glow({ x: X(r(0.82, 0.96)), y: Y(r(0.9, 0.97)), rx: 0.26, ry: 0.1, ang: deg(-8) * mx * my, I: 1.5, tint: [1, 0.2, 0.5], d: 0.08, edge: 0.6, soft: 0.6 });
      line({ x: X(fx - 0.2), y: Y(fy - r(0.17, 0.23)), ang: deg(r(-2, 2)) * mx * my, len: r(0.36, 0.46), I: 1.2 });
      line({ x: X(fx - 0.32), y: Y(fy + r(0.07, 0.11)), ang: deg(r(-2, 2)) * mx * my, len: r(0.26, 0.34), I: 1 });
      arc(r(-0.05, 0.1), r(0.75, 0.9), r(0.6, 0.7), -0.02, 1.02, r(0.2, 0.3), { I: 1.4 });
    } else if (scene === 'bands') {
      // broad bands across, their colors in layers, warm glows between them and a bright beam across it all
      const tilt1 = deg(r(-5, 5)), tilt2 = deg(r(-6, 3)), f1 = r(0.12, 0.18), f2 = r(0.78, 0.85);
      const band = (fy, tl, o) => { const y = Y(fy), x0 = X(-0.1), x1 = X(1.1); streak('band', x0, y + Math.tan(tl) * x0, x1, y + Math.tan(tl) * x1, o); };
      band(f1, tilt1, { w: 0.055, I: 1.25, k: [my, 0, -my], d0: 0.13, kf: [0.9, 0.9, 0.9], sag: r(-0.04, 0.02) * my });
      band(f2, tilt2, { w: 0.07, I: 1.4, k: [-my, 0, my], d0: 0.1, kf: [0.2, 0.2, 0.2], sag: r(-0.02, 0.05) * my });
      glow({ x: X(r(0.34, 0.44)), y: Y(r(0.42, 0.48)), rx: r(0.27, 0.33), ry: r(0.11, 0.14), ang: deg(r(-6, 6)) * mx * my, I: 2.4, tint: [1, 0.55, 0.8], ks: [0.5, -0.6, -0.5], d: 0.35, ko: [0, 1, -0.6], ox: -0.2 * mx, oy: 0.03 * my, edge: 0.4, soft: 0.5 });
      glow({ x: X(r(0.78, 0.9)), y: Y(r(0.38, 0.45)), rx: r(0.2, 0.25), ry: r(0.06, 0.08), ang: deg(r(-5, 5)) * mx * my, I: 2.2, tint: [1, 0.3, 0.1], ko: [0, 1, 0], ox: -0.08 * mx, oy: 0, d: 0.1, edge: 0.4, soft: 0.5 });
      streak('beam', X(r(0.12, 0.24)), Y(1.04), X(1.04), Y(r(0.42, 0.52)), { w: 0.018, wg: 0.002, kw: [1, 1, 1.4], I: 5, k: [1, 0, -1], d0: 0.012, dg: 0.01, sag: r(-0.02, 0.02) });
    } else {
      // two cones of light meeting at a point, bright lobes along them, a thin rainbow streak through the point, haze to the sides
      const along = rnd() < 0.55;
      if (along) {
        const fx = r(0.47, 0.58), fy = r(0.47, 0.56), cx = X(fx), cy = Y(fy), axis = deg(90 + r(-14, 14)), ca = Math.cos(axis), sa = Math.sin(axis);
        pinch({ x: cx, y: cy, ang: axis, slope: r(0.36, 0.44), bend: r(-0.2, 0.2), I: 2.6, k: [1, 0, -1], d: 0.72, reach: 1.05 });
        for (const sd of [-1, 1]) {
          const lx = cx + ca * 0.56 * sd, ly = cy + sa * 0.56 * sd;
          glow({ x: lx, y: ly, rx: r(0.26, 0.32), ry: r(0.13, 0.17), ang: axis + Math.PI / 2, I: 4, tint: [1, 0.95, 0.12], ks: [1, 0, -1], d: 0.3, edge: 0.15, soft: 0.4 });
          glow({ x: lx - ca * 0.08 * sd, y: ly - sa * 0.08 * sd, rx: r(0.34, 0.4), ry: r(0.2, 0.24), ang: axis + Math.PI / 2, I: 0.45, tint: [0.7, 0, 1], d: 0.05, edge: 0.5, soft: 0.5 });
          glow({ x: cx + ca * 0.19 * sd, y: cy + sa * 0.19 * sd, rx: 0.07, ry: 0.06, I: 3, d: 0.2, edge: 0.3, soft: 0.4 });
        }
        pinch({ x: cx, y: cy, ang: axis + deg(r(62, 78)) * pm(), slope: r(0.035, 0.05), I: 1.6, d: 1.4, hole: 0.02, reach: 1.5 });
        glow({ x: X(-0.04), y: cy, rx: 0.2, ry: 0.32, I: 0.6, tint: [0.12, 0.05, 1], haze: true, d: 0.04, edge: 0.6, soft: 0.6 });
        glow({ x: X(1.04), y: cy + Y(0.55) - Y(0.5), rx: 0.2, ry: 0.32, I: 0.6, tint: [0.12, 0.05, 1], haze: true, d: 0.04, edge: 0.6, soft: 0.6 });
      } else {
        const fx = r(0.4, 0.55), fy = r(0.22, 0.32), cx = X(fx), cy = Y(fy), axis = deg(r(4, 18)) * mx * my;
        pinch({ x: cx, y: cy, ang: axis, slope: r(0.28, 0.36), bend: r(0.35, 0.6) * my, I: 1.6, tint: [1, 0.45, 0.25], d: 0.8, reach: 1.3 });
        pinch({ x: cx, y: cy, ang: axis - deg(r(14, 24)) * mx * my, slope: r(0.1, 0.15), bend: -r(0.2, 0.4) * my, I: 1.4, tint: [0.5, 1, 1], d: 0.9, reach: 1.3 });
        const band = (fy, o) => { const y = Y(fy), x0 = X(-0.1), x1 = X(1.1); streak('band', x0, y, x1, y + Y(r(0.4, 0.5)) - Y(0.5), o); };
        band(r(0.55, 0.62), { w: 0.05, I: 1.3, tint: [1, 0.9, 1], k: [my, 0, -my], d0: 0.08, kf: [0.3, 0.3, 0.3], sag: r(0.06, 0.12) * my });
        band(r(0.84, 0.9), { w: 0.08, I: 1.5, tint: [1, 0.8, 0.15], k: [-my, 0, my], d0: 0.06, kf: [0.15, 0.3, 0.3], sag: r(0.04, 0.1) * my });
        glow({ x: X(r(0.85, 0.95)), y: Y(r(0.02, 0.08)), rx: 0.2, ry: 0.14, I: 2, tint: [1, 1, 0.3], d: 0.1, soft: 0.5 });
      }
    }
    const P = { E, scene, hw, hh };
    planCache.key = key; planCache.P = P;
    return P;
  }

  /* ---- the lights at a moment, made ready to read ---------------------------------------- */
  // (each kind's numbers, for each of its three lights: where it is and how it is turned, how big, how bright)
  function liveLights(P, p, ph, live, mode, amt) {
    const size = clamp(num(p, 'size', 91), 30, 200) / 100, spread = clamp(num(p, 'spread', 105), 0, 300) / 100;
    const soft = clamp01(num(p, 'soft', 45) / 100), exposure = clamp(num(p, 'exposure', 117), 5, 300) / 100;
    const flares = clamp01(num(p, 'flares', 44) / 100), haze = clamp01(num(p, 'haze', 52) / 100);
    const gSoft = K.soft[0] + (K.soft[1] - K.soft[0]) * soft, bSoft = K.beamSoft[0] + (K.beamSoft[1] - K.beamSoft[0]) * soft;
    const out = [], a = TAU * ph;
    for (const e of P.E) {
      // the motion (0 at the start of each loop)
      let mvx = 0, mvy = 0, turn = 0, part = 1, bright = 1, grow = 1;
      if (live) {
        const w1 = Math.sin(a + e.ph[0]) - Math.sin(e.ph[0]), w2 = Math.sin(a + e.ph[1]) - Math.sin(e.ph[1]), w3 = Math.sin(a + e.ph[2]) - Math.sin(e.ph[2]);
        if (mode === 'drift') {
          mvx = K.drift.move * amt * w1; mvy = K.drift.move * amt * w2; turn = K.drift.turn * amt * w3;
          part = 1 + K.drift.part * amt * w2; bright = 1 + K.drift.glow * amt * w1;
        } else if (mode === 'flare') {
          // (a flash now and then: up fast, down slow)
          const fl = (x) => { const f = ((x % 1) + 1) % 1; return Math.exp(-K.flare.sharp * f) * (1 - Math.exp(-40 * f)); };
          const f0 = e.ph[0] / TAU;
          const fd = fl(ph + f0) - fl(f0);
          bright = Math.max(0.05, 1 + amt * (K.flare.up * fd - K.flare.dim * 0.5 * w3));
          grow = Math.max(0.3, 1 + K.flare.bloom * amt * fd); part = 1 + 0.4 * amt * fd;
        } else {
          turn = K.sweep.turn * amt * w1;
          if (e.t === 'glow') { const dl = K.sweep.slide * amt * w2; mvx = dl * Math.cos(e.ph[2]); mvy = dl * Math.sin(e.ph[2]); }
        }
      }
      const sz = size * grow;
      const I = e.I * exposure * K.exposure * bright * (e.haze ? 2 * haze : 1) * (e.flare ? flares / 0.6 : 1);
      if (I <= 0) continue;
      const Ic = [I * e.tint[0], I * e.tint[1], I * e.tint[2]];
      const sp = spread * part;
      if (e.t === 'glow') {
        const ang = e.ang + turn, c = Math.cos(ang), s = Math.sin(ang), L = { t: 0, Ic, c, s, soft: e.soft * gSoft, edge: clamp01(e.edge * 2 * soft), cx: [], cy: [], irx: [], iry: [] };
        for (let q = 0; q < 3; q++) {
          const sc = Math.max(0.2, 1 + sp * e.d * e.ks[q]);
          L.cx.push(e.x + mvx + sp * e.ko[q] * e.ox); L.cy.push(e.y + mvy + sp * e.ko[q] * e.oy);
          L.irx.push(1 / (e.rx * sz * sc)); L.iry.push(1 / (e.ry * sz * sc));
        }
        out.push(L);
      } else if (e.t === 'beam' || e.t === 'band') {
        const ang = e.ang + turn;
        const wm = sz * (e.t === 'beam' ? bSoft * K.beamW : 1);
        out.push({ t: e.t === 'beam' ? 1 : 2, Ic, x: e.x + mvx, y: e.y + mvy, c: Math.cos(ang), s: Math.sin(ang), len: e.len, sag: (4 * e.sag) / (e.len * e.len),
          w: e.kw.map((q) => e.w * wm * q), wg: e.kw.map((q) => e.wg * sz * bSoft * q), kf: e.kf, k: e.k, d0: sp * e.d0, dg: sp * e.dg, edge: e.t === 'band' ? 0.15 + 0.4 * soft : 0 });
      } else if (e.t === 'pinch') {
        const ang = e.ang + turn;
        out.push({ t: 3, Ic, x: e.x + mvx, y: e.y + mvy, c: Math.cos(ang), s: Math.sin(ang), slope: e.slope * sz, w0: e.w0 * sz, bend: e.bend, k: e.k, d: sp * e.d,
          hole: e.hole * size, reach: e.reach * sz });
      } else if (e.t === 'line') {
        const ang = e.ang + turn;
        out.push({ t: 4, Ic, x: e.x + mvx, y: e.y + mvy, c: Math.cos(ang), s: Math.sin(ang), w: e.w * Math.sqrt(sz) * bSoft, len: e.len, k: e.k, d: sp * e.d });
      } else if (e.t === 'ring') {
        const c = Math.cos(turn), s = Math.sin(turn);
        out.push({ t: 5, Ic, x: e.x + mvx, y: e.y + mvy, R: e.R, w: e.w * Math.sqrt(sz) * bSoft, k: e.k, d: sp * e.d, ax: e.ax * c - e.ay * s, ay: e.ax * s + e.ay * c, span: e.span });
      }
    }
    return { L: out, floor: K.floor.map((f) => f * haze * 2) };
  }

  // the light at (x, y), each light ink's, into o (before it is exposed)
  function lightAt(LL, x, y, o) {
    let r0 = LL.floor[0], r1 = LL.floor[1], r2 = LL.floor[2];
    const L = LL.L;
    for (let i = 0; i < L.length; i++) {
      const e = L[i], Ic = e.Ic;
      switch (e.t) {
        case 0: { // glow: a bright middle, its edge crisp or soft, and a halo
          for (let q = 0; q < 3; q++) {
            const dx = x - e.cx[q], dy = y - e.cy[q], lx = (dx * e.c + dy * e.s) * e.irx[q], ly = (dy * e.c - dx * e.s) * e.iry[q], d2 = lx * lx + ly * ly, d6 = d2 * d2 * d2;
            let f = (1 - e.edge) / (1 + d6 * d6) + e.edge / (1 + d6);
            if (d2 < 30) f += e.soft * Math.exp(-0.6 * d2);
            if (q === 0) r0 += Ic[0] * f; else if (q === 1) r1 += Ic[1] * f; else r2 += Ic[2] * f;
          }
          break;
        }
        case 1: case 2: { // beam or band: across its line (bowed), its glow widening and its colors parting further along
          const dx = x - e.x, dy = y - e.y, s = dx * e.c + dy * e.s;
          const n = dy * e.c - dx * e.s - e.sag * s * (e.len - s);
          const along = s < 0 ? 1 / (1 + (s * 12) * (s * 12)) : s > e.len ? 1 / (1 + ((s - e.len) * 12) * ((s - e.len) * 12)) : 1;
          if (along < 0.002) break;
          const sg = s > 0 ? s : 0, dd = e.d0 + e.dg * sg;
          for (let q = 0; q < 3; q++) {
            const u = (n - dd * e.k[q]) / (e.w[q] + e.wg[q] * sg), u2 = u * u, fd = e.kf[q] * sg;
            const f = (e.t === 1 ? 1 / ((1 + u2) * (1 + u2)) : 1 / (1 + u2 * u2 * u2) + e.edge / (1 + u2 * u2)) / (1 + fd * fd);
            if (q === 0) r0 += Ic[0] * f * along; else if (q === 1) r1 += Ic[1] * f * along; else r2 += Ic[2] * f * along;
          }
          break;
        }
        case 3: { // pinch: two cones of light from a point, dark right at it, fading far out
          const dx = x - e.x, dy = y - e.y, u = dx * e.c + dy * e.s, au = u < 0 ? -u : u;
          const v = dy * e.c - dx * e.s - e.bend * u * u;
          const h2 = e.hole * e.hole, ar = au / e.reach, B = ((au * au) / (au * au + h2)) / (1 + ar * ar * ar * ar);
          if (B < 0.002) break;
          for (let q = 0; q < 3; q++) {
            const wd = e.w0 + e.slope * au * Math.max(0.2, 1 + e.d * e.k[q]), t = v / wd, t2 = t * t, t4 = t2 * t2, f = B / (1 + t4 * t4);
            if (q === 0) r0 += Ic[0] * f; else if (q === 1) r1 += Ic[1] * f; else r2 += Ic[2] * f;
          }
          break;
        }
        case 4: { // line: a thin flare line, fading toward its ends
          const dx = x - e.x, dy = y - e.y, s = (dx * e.c + dy * e.s) / e.len, n = dy * e.c - dx * e.s;
          if (s < -1.6 || s > 1.6) break;
          const along = 1 - s * s * (1 / 2.56);
          const iw = 1 / e.w;
          for (let q = 0; q < 3; q++) {
            const u = (n - e.d * e.k[q]) * iw, f = along / (1 + u * u);
            if (q === 0) r0 += Ic[0] * f; else if (q === 1) r1 += Ic[1] * f; else r2 += Ic[2] * f;
          }
          break;
        }
        case 5: { // ring: a thin arc of a big circle, only on one side of it
          const dx = x - e.x, dy = y - e.y, rr = Math.sqrt(dx * dx + dy * dy) || 1e-9, cs = (dx * e.ax + dy * e.ay) / rr;
          const win = (cs - (1 - e.span)) / e.span;
          if (win <= 0) break;
          const A = win >= 1 ? 1 : win * win * (3 - 2 * win), iw = 1 / e.w;
          for (let q = 0; q < 3; q++) {
            const u = (rr - e.R - e.d * e.k[q]) * iw, f = A / (1 + u * u);
            if (q === 0) r0 += Ic[0] * f; else if (q === 1) r1 += Ic[1] * f; else r2 += Ic[2] * f;
          }
          break;
        }
        default: break;
      }
    }
    o[0] = r0; o[1] = r1; o[2] = r2;
    return o;
  }

  /* ---- drawing it -------------------------------------------------------------------- */
  let pvImg = null;
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, preview = false, refL = 0, map, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const Sf = Math.min(W, H), iS = 1 / Sf, ox = W / 2, oy = H / 2;
    const P = plan(seed | 0, p, W / H);

    // the motion (each loop starts from the still frame)
    const tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0;
    const k = amount > 0 ? Math.max(1, Math.round(clamp(num(p, 'speed', 1), 1, 6) * amount)) : 0;
    const mode = p.motion === 'flare' ? 'flare' : p.motion === 'sweep' ? 'sweep' : 'drift', amt = clamp(num(p, 'amount', 100), 0, 200) / 100;
    const ph = (k * tt) % 1, live = k > 0 && amt > 0;
    const LL = liveLights(P, p, ph, live, mode, amt);

    // 1. the light, every few pixels (smooth enough to read in between), exposed: each light ink's share of dots
    const G = 4, gw = Math.ceil(cw / G) + 2, gh = Math.ceil(ch / G) + 2, n = gw * gh;
    const GR = new Float32Array(n), GG = new Float32Array(n), GB = new Float32Array(n), o = [0, 0, 0];
    for (let j = 0; j < gh; j++) {
      const y = (my + (j * G + 0.5) * ms - oy) * iS;
      for (let i = 0; i < gw; i++) {
        lightAt(LL, (mx + (i * G + 0.5) * ms - ox) * iS, y, o);
        const q = j * gw + i;
        GR[q] = 1 - Math.exp(-o[0]); GG[q] = 1 - Math.exp(-o[1]); GB[q] = 1 - Math.exp(-o[2]);
      }
    }

    // 2. the colors of the eight ways the three inks' dots can fall (none, each alone, each two, all three)
    const cols = fit(colors), RGB = cols.map((c) => PL.color.hexToRgb(c));
    const two = (a, b) => [0, 1, 2].map((q) => clamp(a[q] + b[q] - RGB[0][q], 0, 255));
    const CC = [RGB[0], RGB[2], RGB[3], two(RGB[2], RGB[3]), RGB[4], two(RGB[2], RGB[4]), two(RGB[3], RGB[4]), RGB[1]];
    const CA = [transparent ? 0 : 255, 255, 255, 255, 255, 255, 255, 255];
    const PK = CC.map((c, i) => pack(c[0], c[1], c[2], CA[i]));

    // 3. every pixel: its three inks' dots (or, where a pixel holds several dots, their mix)
    const grain = clamp01(num(p, 'grain', 100) / 100);
    const Lf = Math.max(W, H), dotN = clamp(num(p, 'dot', 1), 1, 8), dotAt = (len) => Math.max(1, Math.round((dotN * len) / 2048));
    const dTrue = preview && refL > Lf ? (dotAt(refL) * Lf) / refL : dotAt(Lf), dp = Math.max(1, dTrue), idp = 1 / dp;
    const avg = dTrue < 1, AMP = new Float32Array(257);
    for (let q = 0; q <= 256; q++) AMP[q] = 3.464 * Math.min(1, dTrue) * Math.sqrt((q / 256) * (1 - q / 256));
    const seedMix = Math.imul((seed | 0) ^ 0x5bd1e995, 0x27d4eb2d) >>> 0;
    const img = preview ? (pvImg && pvImg.width === cw && pvImg.height === ch ? pvImg : (pvImg = ctx.createImageData(cw, ch))) : ctx.createImageData(cw, ch);
    const OUT = new Uint32Array(img.data.buffer, img.data.byteOffset, cw * ch);
    const RR = new Float32Array(gw), RG = new Float32Array(gw), RB = new Float32Array(gw);
    const C0 = Float32Array.from(CC, (c) => c[0]), C1 = Float32Array.from(CC, (c) => c[1]), C2 = Float32Array.from(CC, (c) => c[2]);
    const D0 = C0.map((v, i) => (i % 2 ? 0 : C0[i + 1] - v)), D1 = C1.map((v, i) => (i % 2 ? 0 : C1[i + 1] - v)), D2 = C2.map((v, i) => (i % 2 ? 0 : C2[i + 1] - v)); // (each pair's step: red off to on)
    for (let py = 0; py < ch; py++) {
      const gy = py / G, j0 = Math.min(gh - 2, Math.floor(gy)), fy = gy - j0, r0 = j0 * gw, row = py * cw, iy = Math.floor(py * idp);
      for (let i = 0; i < gw; i++) {
        RR[i] = GR[r0 + i] + (GR[r0 + gw + i] - GR[r0 + i]) * fy;
        RG[i] = GG[r0 + i] + (GG[r0 + gw + i] - GG[r0 + i]) * fy;
        RB[i] = GB[r0 + i] + (GB[r0 + gw + i] - GB[r0 + i]) * fy;
      }
      const hy = Math.imul(iy, 0x85ebca77) ^ seedMix;
      for (let px = 0; px < cw; px++) {
        const gx = px / G, i0 = Math.floor(gx), fx = gx - i0;
        const vr = RR[i0] + (RR[i0 + 1] - RR[i0]) * fx, vg = RG[i0] + (RG[i0 + 1] - RG[i0]) * fx, vb = RB[i0] + (RB[i0 + 1] - RB[i0]) * fx;
        // (each ink's dot: lit where its light beats its own chance)
        let h = Math.imul(Math.floor(px * idp), 0x9e3779b1) ^ hy;
        h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
        const tr = (h & 0x3ff) / 1024, tg = ((h >>> 10) & 0x3ff) / 1024, tb = ((h >>> 20) & 0x3ff) / 1024;
        if (!avg && grain >= 1) { OUT[row + px] = PK[(vr > tr ? 1 : 0) | (vg > tg ? 2 : 0) | (vb > tb ? 4 : 0)]; continue; }
        // (a mix: each ink's share of lit dots, softened as many as the pixel holds, or as the grain is light)
        let pr, pg, pb;
        if (avg) {
          pr = vr <= 0 ? 0 : vr >= 1 ? 1 : clamp01(vr + (tr - 0.5) * AMP[(vr * 256) | 0]);
          pg = vg <= 0 ? 0 : vg >= 1 ? 1 : clamp01(vg + (tg - 0.5) * AMP[(vg * 256) | 0]);
          pb = vb <= 0 ? 0 : vb >= 1 ? 1 : clamp01(vb + (tb - 0.5) * AMP[(vb * 256) | 0]);
        } else { pr = vr > tr ? 1 : 0; pg = vg > tg ? 1 : 0; pb = vb > tb ? 1 : 0; }
        if (grain < 1) { pr = vr + (pr - vr) * grain; pg = vg + (pg - vg) * grain; pb = vb + (pb - vb) * grain; }
        // (the eight colors blended by the red ink's share, then the green's, then the blue's)
        const r0 = C0[0] + D0[0] * pr, r1 = C0[2] + D0[2] * pr, r2 = C0[4] + D0[4] * pr, r3 = C0[6] + D0[6] * pr, rr = r0 + (r1 - r0) * pg;
        const g0 = C1[0] + D1[0] * pr, g1 = C1[2] + D1[2] * pr, g2 = C1[4] + D1[4] * pr, g3 = C1[6] + D1[6] * pr, gg = g0 + (g1 - g0) * pg;
        const b0 = C2[0] + D2[0] * pr, b1 = C2[2] + D2[2] * pr, b2 = C2[4] + D2[4] * pr, b3 = C2[6] + D2[6] * pr, bb = b0 + (b1 - b0) * pg;
        const cr = rr + (r2 + (r3 - r2) * pg - rr) * pb, cg = gg + (g2 + (g3 - g2) * pg - gg) * pb, cb = bb + (b2 + (b3 - b2) * pg - bb) * pb;
        const ca = transparent ? 255 * (1 - (1 - pr) * (1 - pg) * (1 - pb)) : 255;
        OUT[row + px] = pack(cr + 0.5 | 0, cg + 0.5 | 0, cb + 0.5 | 0, ca + 0.5 | 0);
      }
    }
    ctx.putImageData(img, 0, 0);
    return { status: `${SCENES.find((s) => s[0] === P.scene)[1]}, ${LL.L.length} lights` };
  }

  // New variation: one of the scenes, varied (the colors and the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand();
    const looks = [['beam', 22], ['glare', 16], ['sun', 16], ['bands', 16], ['pinch', 30]];
    let x = rand() * looks.reduce((s, l) => s + l[1], 0), scene = looks[0][0];
    for (const [name, w] of looks) { if ((x -= w) < 0) { scene = name; break; } }
    return { scene, exposure: r(85, 125), size: r(88, 115), soft: r(35, 65), spread: r(75, 135), flares: r(40, 80), haze: r(35, 70) };
  }

  PL.tools.register({
    id: 'flash',
    name: 'Flash',
    kind: 'Gradients',
    tagline: 'Light flaring into rainbow grain',
    about: 'Bright light flaring in the dark, a beam, a glare, a sun or two cones of light meeting at a point, its edges split into rainbow fringes and its middle burning white, all of it printed in red, green and blue grain. In the animation the lights drift, flare up and fade, or sweep across, through the grain, in a seamless loop.',
    raster: true,
    inks: {
      min: 5, max: 5, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the core
      rotateFrom: 2, // Rotate turns the three light inks round
      hint: 'The ground, the core (where all three lights meet), then the three light inks: where two meet their dots mix (on a pale ground they darken one another, as printed inks do).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How much and how often it moves (0: still)',
    defaults: {
      palette: 'Flash', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      output: { ratio: '3:4' },
      fx: {},
    },
    paint,
    randomize,
    _K: K,
    _plan: plan,
  });
})();
