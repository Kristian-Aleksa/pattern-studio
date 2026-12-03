/* ==========================================================================
   tools/figure.js — Figure: an abstract figure of dark, round ribbons
   twisting through a glowing backlight, seen up close through a lens: the
   ones at the focus sharp, the ones before and behind it soft.

   1. Figure: wide endless bands like the folds of a twisting ribbon (Width),
      each running across the whole picture and on out of it in long sweeping
      curves (Bend: how much they curve), turning over as they go: narrow
      where they turn edge-on (Twist). They stand in layers one behind another
      (Layers: the nearer, the bigger), each holding a few (Bands: how close
      they run); they run every which way or sweep along together (Flow). The
      world is endless: zoomed out there is more of it, and still no band
      ends in view.
   2. Focus: one depth is sharp (Focus: from the nearest layer to the
      farthest); before and behind it the bands blur (Blur) the further they
      are from it, as through a lens with a shallow depth of field. Each band
      stays at its layer's depth, as sharp or as soft all along, and solid.
   3. Light: the figure stands against a backlight in the Light color,
      swelling into the Glow color in soft patches (Glow). The bands are
      round ribbons: the light behind them wraps round their sides, most on
      the side it comes from (up and a little left), so their edges glow and
      their middles fall dark, brightest where a band turns edge-on, and
      dimmer where another band stands behind it (Shading: how much; 0 flat).
      The light darker toward the corners (Vignette), all under a film grain
      (Grain; Flicker: new every frame of the animation).
   4. Colors: the shadow (the figure), then the light's colors, the glow last.
   5. Animation (Motion): the bands sway, each in its own time: their waves
      run along them and back, and they turn over and back round their
      length. The layers drift, the near ones further (parallax); the focus
      moves through the layers and back, never past the nearest or the
      farthest; the glow breathes. Seamless; frame 1 is the still picture at
      any Motion.

   Drawing: each band is a strip of small four-sided pieces along it; every
   pixel finds where it falls across and along its piece, and from that its
   coverage (the edges smooth) and the light its surface gives back (worked
   out across the band at each place along it, as a ribbon with a rounded
   cross-section turned by its twist). A layer's bands go to blur levels by
   how blurred they are (sharp at the frame's pixels, then cells twice as big
   each level, each level blurred a little), the levels added up, and the
   layers laid over each other far to near.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;

  // The shadow, then the light from its main color to its glow.
  // The default look uses Lime (defaults.palette).
  const PALETTES = [
    { name: 'Lime', colors: ['#1C230F', '#6BAE0C', '#A6E33A'] },
    { name: 'Ember', colors: ['#170C08', '#C2410C', '#FF9A3C'] },
    { name: 'Rose', colors: ['#1A0B12', '#C2185B', '#FF8CC0'] },
    { name: 'Ice', colors: ['#07111C', '#1E7FB8', '#9BE7FF'] },
    { name: 'Violet', colors: ['#100B1E', '#5B3FD1', '#BBA8FF'] },
    { name: 'Gold', colors: ['#15110A', '#B88A16', '#FFE07A'] },
    { name: 'Red', colors: ['#140707', '#D7261E', '#FF7A55'] },
    { name: 'Teal', colors: ['#061413', '#0F8A7E', '#7DF2DC'] },
    { name: 'Dusk', colors: ['#120E1C', '#3B4FD8', '#C24FD0', '#FFB36B'] },
    { name: 'Paper', colors: ['#1E1D1A', '#D6CFBF', '#FFFDF6'] },
    { name: 'Mono', colors: ['#0D0D0D', '#7A7A7A', '#EDEDED'] },
  ];

  /* ---- color roles -------------------------------------------------------------------- */
  // n colors: the shadow, then the light's colors (n - 1 of them, the last its glow).
  function roles(n) {
    if (n <= 2) return ['Shadow', 'Light'].slice(0, n);
    if (n === 3) return ['Shadow', 'Light', 'Glow'];
    return ['Shadow', ...Array.from({ length: n - 2 }, (_, i) => 'Light ' + (i + 1)), 'Glow'];
  }
  const spec = (n) => ({ ramp: n, accents: 0 });
  const isLight = (hex) => PL.color.luminance(hex) > 0.35;

  // "New colors": a near-black shadow tinted like the light; the light a strong color running to a bright
  // glow (now and then through a second hue), or now and then a pale paper light under a dark shadow.
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), m = Math.max(1, n - 1), h2 = h + rng.sign() * rng.float(20, 70);
    const paper = rng.chance(0.12);
    const out = [paper ? C.lch(rng.float(0.13, 0.2), rng.float(0.005, 0.02), h) : C.lch(rng.float(0.08, 0.14), rng.float(0.02, 0.05), h)];
    for (let i = 0; i < m; i++) {
      const f = m === 1 ? 0 : i / (m - 1);
      out.push(paper ? C.lch(lerp(0.8, 0.98, f), lerp(0.03, 0.01, f), h + 40)
        : C.lch(lerp(rng.float(0.5, 0.62), rng.float(0.84, 0.92), f), lerp(rng.float(0.16, 0.22), rng.float(0.1, 0.16), f), lerp(h, h2, f)));
    }
    return out.slice(0, n);
  }
  // + adds a light color: halfway along the widest step of the light's ramp.
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (c.length < 2) { c.push(C.mix(c[0] || '#000000', '#FFFFFF', 0.6)); return c; }
    let best = 1, far = -1;
    for (let i = 1; i < c.length - 1; i++) {
      const a = C.hexToOklab(c[i]), b = C.hexToOklab(c[i + 1]), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (d > far) { far = d; best = i; }
    }
    if (c.length === 2) c.push(C.mix(c[1], '#FFFFFF', 0.45));
    else c.splice(best + 1, 0, C.mix(c[best], c[best + 1], 0.5));
    return c;
  }
  // Fewer colors: the light gives up colors from the middle of its ramp (the shadow, its main color and its
  // glow stay); more: added along it.
  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(C.mix(c[0], isLight(c[0]) ? '#000000' : '#FFFFFF', 0.55));
    while (c.length > n) c.splice(c.length > 3 ? c.length - 2 : c.length - 1, 1);
    while (c.length < n) c = add(c);
    return c;
  }

  /* ---- settings ----------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const PARAMS = [
    // (the defaults and New variation's ranges keep a frame to a few bands, about three, well back from the lens)
    S('Figure', 'layers', 'Layers', 1, 6, 2, { rand: [2, 3], hint: 'How many layers of bands stand one behind another, each at its own depth' }),
    S('Figure', 'bands', 'Bands', 0, 100, 10, { unit: '%', rand: [0, 15], hint: 'How many bands each layer holds: how close they run' }),
    S('Figure', 'width', 'Width', 0, 100, 35, { unit: '%', rand: [25, 40], hint: 'How wide the bands are' }),
    S('Figure', 'bend', 'Bend', 0, 100, 45, { unit: '%', rand: [15, 65], hint: 'How much the bands curve' }),
    S('Figure', 'twist', 'Twist', 0, 100, 25, { unit: '%', rand: [0, 70], hint: 'How much the bands twist: they narrow where they turn edge-on' }),
    S('Figure', 'flow', 'Flow', 0, 100, 40, { unit: '%', rand: [25, 80], hint: 'How much the bands run along together (0: every which way)' }),
    S('Focus', 'focus', 'Focus', 0, 100, 20, { unit: '%', rand: [0, 40], hint: 'Which depth is sharp: the nearest layer (0) to the farthest (100)' }),
    S('Focus', 'blur', 'Blur', 0, 100, 40, { unit: '%', rand: [25, 65], hint: 'How blurry the bands away from the focus get' }),
    S('Light', 'glow', 'Glow', 0, 100, 50, { unit: '%', rand: [25, 80], hint: 'How much the light swells into its glow color in soft patches' }),
    S('Light', 'shading', 'Shading', 0, 100, 85, { unit: '%', rand: [60, 100], hint: 'How round the bands look: the light from behind wrapping round their sides, their middles dark (0: flat)' }),
    S('Light', 'vignette', 'Vignette', 0, 100, 25, { unit: '%', rand: [10, 60], hint: 'How much darker the light gets toward the corners' }),
    S('Light', 'grain', 'Grain', 0, 100, 45, { unit: '%', rand: [25, 70], hint: 'A film grain over everything' }),
    { section: 'Light', key: 'flicker', label: 'Flicker', type: 'seg', def: 'off', rand: false, hint: 'On: the grain is new every frame of the animation, like film (Off: it holds still; smaller video files)',
      options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }] },
  ];
  const DEF = Object.fromEntries(PARAMS.map((d) => [d.key, d.def]));

  // Constants. Lengths as shares of the frame's size (the square root of its area) unless noted.
  const K = {
    width: [0.06, 0.26],  // a band's half-width at Width 0 -> 100 (at the farthest depth) ...
    persp: 0.3,           // ... at the nearest this much bigger again (perspective: and further apart) ...
    widthJit: 0.22,       // ... each band give or take this share
    cover: [0.2, 0.9],    // Bands 0 -> 100: a layer's bands about this far apart: their width over this ...
    fill: 0.85,           // ... with a band in this share of the places
    dirs: 6,              // Flow 0: the bands' lines spread over this many headings (fewer as Flow grows; 1 at 100 %), ...
    lean: 0.12,           // ... each heading a little off its place even at Flow 100 % (radians, either way: the layers' a little apart)
    bend: 1.25,           // Bend 100 %: a band's path swings up to this many radians off its line ...
    waves: [1.0, 2.6],    // ... in two waves this long (x the frame's size, at the farthest depth), the first the larger ...
    major: 0.68,          // ... (this share of the swing) ...
    curl: 0.9,            // ... never curving tighter than this share of its half-width (so its inner edge never folds over)
    twist: 0.75,          // Twist 100 %: a band turns this many half-turns over the frame's size of its length ...
    edge: 0.45,           // ... edge-on still this share of its width (its thickness)
    step: 0.025,          // a band's outline worked out every this much of its length (or finer where it curves)
    blur: 0.075,          // Blur 100 %: a band furthest from the focus blurs this much (sd, x the frame's size) ...
    dof: 0.25,            // ... within this far of the focus (in depth: the nearest layer 0, the farthest 1) sharp,
    defocus: 0.6,         // ... the blur growing over this much more depth
    glowF: 1.35,          // the light: its patches this many noise cycles across the frame's size ...
    glow: 0.95,           // ... swinging this far between the main color and the glow at Glow 100 % ...
    base: 0.6,            // ... about this far along the ramp on average (at Glow 100 %; at 0 the light is all its main color)
    round: 0.85,          // Shading: a band's cross-section seen as this thick to its width, rounded ...
    lightAt: -1.95,       // ... lit from behind and from this side (radians: up, a little to the left) ...
    behind: 1.2,          // ... the light this far round from straight behind (radians) ...
    wrap: 0.45,           // ... wrapping this much further round ...
    fall: 1.8,            // ... and falling off this steeply: at Shading 100 % the sides facing it giving back up to ...
    rim: 1.1,             // ... this share of the light behind them (a little more: a sheen), ...
    halo: 0.3,            // ... both sides this much (the light from all round behind) at their very edges, ...
    front: 0.2,           // ... the faces a little from the front (up and to the left, from frontAt) ...
    frontAt: [-0.45, -0.7, 0.55],
    amb: 0.01,            // ... and their middles this much; ...
    sheen: 0.35,          // ... and a soft sheen where they turn toward that light, this bright ...
    shine: 12,            // ... and this tight
    J: 17,                // (across a band its shading worked out at this many places, read between; along it at every
    pStep: 3,             // this many-th place)
    gate: 0.5,            // a band's sides lit this much less where other bands stand behind them (1: as much less as they stop) ...
    behindPx: 8,          // ... the light behind a band (round its sides) worked out every this many px at a 1080 px frame ...
    behindR: 2,           // ... and smoothed over this many of those cells (3 boxes this far either way)
    sharpPx: 0.5,         // blur under this many px: none
    lvSd: 1.26,           // a blur level's sd, in its cells (2 boxes 1 cell either way, the cell itself, reading between)
    vignette: 0.6,        // Vignette 100 %: the corners this much darker
    grain: 30,            // Grain 100 %: the grain's strength (0..255 levels, either way)
    grainPx: 1.1,         // ... and its cells this many px at a 1080 px frame
    lightStep: 12,        // the light worked out every this many px and read between
    sway: [1.4, 2.0],     // animation, at Motion 1: a band's waves run along it and back (their phases this many radians
                          // either way of the middle; the second twice as often) ...
    roll: 0.9,            // ... and it turns over and back this many radians round its length ...
    drift: 0.06,          // ... the nearest layer drifts round a loop this far (x the frame's size) ...
    pull: 1.25,           // ... the focus swings through the depths (this many radians round a circle whose height is the
                          // nearest layer to the farthest: so it never goes past them) ...
    breathe: 0.25,        // ... and the glow's noise goes round a circle this big
  };
  const KMAX = 8; // (the coarsest blur level: cells 256 px across)

  // How big things look at depth z (perspective): at the farthest (1) as they are, the nearest (0) 1 + K.persp times.
  const bigOf = (z) => (1 + K.persp) / (1 + K.persp * clamp(z, -0.45, 1.45));

  /* ---- the figure ------------------------------------------------------------------- */
  // What a band's surface gives back of the light, across it (K.J places from its right edge, -1, to its left, +1) at
  // each place along it: seen as a ribbon with a rounded cross-section (K.round as thick as it is wide), turned by its
  // twist and leaning as it sweeps in depth. Back: the light from behind wrapping round its sides (K.rim from the side
  // the light comes from, K.halo from all round behind), dimmed later where other bands stand behind it; front: the faint
  // light on its face (K.front) and in its middle (K.amb). (Camera space: x right, y down, z toward the lens.)
  // (worked out at every K.pStep-th place along it, counted from the line's middle so the same in any view, and read
  // between: its heading and twist change slowly from place to place)
  function profiles(A, TH, LN, n, k0 = 0) {
    const J = K.J, PR = new Float32Array((n + 1) * J), PG = new Float32Array((n + 1) * J), es = K.round, m = K.pStep;
    const sb = Math.sin(K.behind), lx = sb * Math.cos(K.lightAt), ly = sb * Math.sin(K.lightAt), lz = -Math.cos(K.behind);
    const fl = Math.hypot(K.frontAt[0], K.frontAt[1], K.frontAt[2]), fx = K.frontAt[0] / fl, fy = K.frontAt[1] / fl, fz = K.frontAt[2] / fl;
    const hl = Math.hypot(fx, fy, fz + 1), hx = fx / hl, hy = fy / hl, hz = (fz + 1) / hl; // (halfway between it and the lens: the sheen)
    const PH = new Float64Array(J);
    for (let j = 0; j < J; j++) PH[j] = Math.acos(clamp(-1 + (2 * j) / (J - 1), -1, 1));
    for (let i = 0, prev = -1; i <= n; i++) {
      if (i > 0 && i < n && ((((k0 + i) % m) + m) % m) !== 0) continue;
      const ca = Math.cos(A[i]), sa = Math.sin(A[i]), sl = LN[i], q = 1 / Math.sqrt(1 + sl * sl);
      const ox = sl * ca * q, oy = sl * sa * q, oz = q; // (its face, untwisted: toward the lens, leaning as it sweeps)
      const ct = Math.cos(TH[i]), st = Math.sin(TH[i]);
      const wx = -ct * sa + st * ox, wy = ct * ca + st * oy, wz = st * oz; // (across it, turned by the twist ...)
      const vx = st * sa + ct * ox, vy = -st * ca + ct * oy, vz = ct * oz; // (... and its face)
      const del = Math.atan2(es * st, ct);
      for (let j = 0, o = i * J; j < J; j++, o++) {
        const ph = PH[j] - del, cp = Math.cos(ph), sp = Math.sin(ph) / es;
        let nx = cp * wx + sp * vx, ny = cp * wy + sp * vy, nz = cp * wz + sp * vz;
        const nl = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= nl; ny *= nl; nz *= nl;
        const lit = Math.pow(clamp01((nx * lx + ny * ly + nz * lz + K.wrap) / (1 + K.wrap)), K.fall);
        PR[o] = K.rim * lit + K.halo * clamp01(1 - nz) * 0.5;
        PG[o] = K.amb + K.front * clamp01(nx * fx + ny * fy + nz * fz) + K.sheen * Math.pow(clamp01(nx * hx + ny * hy + nz * hz), K.shine);
      }
      for (let r = prev + 1; r < i; r++) { // (the places since the last one worked out: read between the two)
        const f = (r - prev) / (i - prev), a0 = prev * J, a1 = i * J, o = r * J;
        for (let j = 0; j < J; j++) { PR[o + j] = PR[a0 + j] + (PR[a1 + j] - PR[a0 + j]) * f; PG[o + j] = PG[a0 + j] + (PG[a1 + j] - PG[a0 + j]) * f; }
      }
      prev = i;
    }
    return { PR, PG };
  }

  // A band: an endless ribbon along a line (heading ph, at r from the world's origin), its path swinging off the line
  // in two waves (wavelengths L1, L2; slopes g1, g2: how steeply it swings; phases p1, p2), its half-width w where it
  // faces the lens, twisting tw half-turns per frame size from the turn tp. Worked out at rest, in world units, over
  // the stretch of the line from s0 to s1 (enough to cross the part of the world in view and run on out of it): its
  // middle line, and at each place along it its heading, twist, half-width as seen (narrower edge-on), its edges (left
  // and right) and its shading.
  function swing(b, s) { // (how far off its line, and how steeply: d and d')
    const a1 = (TAU * s) / b.L1 + b.p1, a2 = (TAU * s) / b.L2 + b.p2;
    return [(b.g1 * b.L1 * Math.sin(a1) + b.g2 * b.L2 * Math.sin(a2)) / TAU, b.g1 * Math.cos(a1) + b.g2 * Math.cos(a2)];
  }
  function outline(b, Sz, s0, s1) {
    const kTop = TAU * (b.g1 / b.L1 + b.g2 / b.L2), slope = b.g1 + b.g2; // (the most it curves; its steepest)
    const h = Math.min(K.step * Sz, 0.035 / Math.max(kTop, 1e-9)) / Math.sqrt(1 + slope * slope); // (fine enough that a curve's facets never show)
    const k0 = Math.floor(s0 / h), n = Math.max(4, Math.ceil(s1 / h) - k0); // (its places at whole steps along it: the same in any view)
    const ux = Math.cos(b.ph), uy = Math.sin(b.ph), ox = -uy * b.r, oy = ux * b.r; // (along its line; the line's nearest point to the origin)
    const e2 = K.edge * K.edge, tw = (b.tw * Math.PI) / Sz;
    const X = new Float64Array(n + 1), Y = new Float64Array(n + 1), A = new Float64Array(n + 1), TH = new Float64Array(n + 1), HW = new Float64Array(n + 1);
    const Lx = new Float64Array(n + 1), Ly = new Float64Array(n + 1), Rx = new Float64Array(n + 1), Ry = new Float64Array(n + 1);
    let wMax = 0;
    for (let i = 0; i <= n; i++) {
      const s = (k0 + i) * h, [d, dd] = swing(b, s), th = tw * s + b.tp, c = Math.cos(th), sn = Math.sin(th);
      X[i] = ox + s * ux - d * uy; Y[i] = oy + s * uy + d * ux; A[i] = b.ph + Math.atan(dd);
      const w = b.w * Math.sqrt(c * c + e2 * sn * sn), nx = -Math.sin(A[i]) * w, ny = Math.cos(A[i]) * w;
      TH[i] = th; HW[i] = w;
      Lx[i] = X[i] + nx; Ly[i] = Y[i] + ny; Rx[i] = X[i] - nx; Ry[i] = Y[i] - ny;
      if (w > wMax) wMax = w;
    }
    const { PR, PG } = profiles(A, TH, new Float64Array(n + 1), n, k0);
    return {
      X, Y, A, Z: new Float32Array(n + 1).fill(b.z), HW, Lx, Ly, Rx, Ry, PR, PG, n, wMax,
      qa: 0, qb: n, k0, // (all of it drawn: its ends are out of view; k0: its first place, counted from the line's middle)
      hits: (x0, y0, x1, y1, by = wMax / 2) => { // does its middle line come within this far of this box?
        const e = by + 2 * h;
        for (let i = 0; i <= n; i += 2) if (X[i] > x0 - e && X[i] < x1 + e && Y[i] > y0 - e && Y[i] < y1 + e) return true;
        return false;
      },
    };
  }

  // Where a line (heading ph, at r from the origin) crosses a box: the stretch [s0, s1] along it, or null.
  function cross(ph, r, x0, y0, x1, y1) {
    const ux = Math.cos(ph), uy = Math.sin(ph), ox = -uy * r, oy = ux * r;
    let s0 = -Infinity, s1 = Infinity;
    for (const [o, u, lo, hi] of [[ox, ux, x0, x1], [oy, uy, y0, y1]]) {
      if (Math.abs(u) < 1e-12) { if (o < lo || o > hi) return null; continue; }
      let a = (lo - o) / u, c = (hi - o) / u;
      if (a > c) [a, c] = [c, a];
      if (a > s0) s0 = a;
      if (c < s1) s1 = c;
    }
    return s0 < s1 ? [s0, s1] : null;
  }

  // The layers and their bands over the part of the world [x0, x1] x [y0, y1] (frame units), at rest: each layer at
  // its own depth z (0: the nearest, 1: the farthest), its bands along lines: a few headings round the flow's (one at
  // Flow 100 %), each heading's lines parallel and the same distance apart give or take, shifted by the seed (one
  // heading's lines fewer, the more headings), most of them holding a band. Each band runs over the whole box and on out of it, so its
  // ends are never in view, wherever the box is and however big. (The lines are numbered from the world's origin, so
  // the world never repeats and a zoomed-out frame shows more of the same.)
  const layoutCache = new Map();
  function layout(seed, p, W, H, x0, y0, x1, y1, pad) {
    const key = [seed, W, H, x0, y0, x1, y1, pad, ...PARAMS.map((d) => p[d.key])].join(',');
    const hit = layoutCache.get(key);
    if (hit) return hit;
    const Sz = Math.sqrt(W * H), v = (k) => clamp01((p[k] ?? DEF[k]) / 100);
    const nL = clamp(Math.round(p.layers ?? DEF.layers), 1, 8);
    const crowd = v('bands'), flow = v('flow'), bend = v('bend'), twist = v('twist');
    const w0 = lerp(K.width[0], K.width[1], v('width')) * Sz, cover = Math.exp(lerp(Math.log(K.cover[0]), Math.log(K.cover[1]), crowd));
    const nH = Math.max(1, Math.round(1 + (K.dirs - 1) * (1 - flow))), th0 = hash(seed, 31, 7) * Math.PI;
    const bx0 = x0 - pad, by0 = y0 - pad, bx1 = x1 + pad, by1 = y1 + pad;
    // a layer's lines over a box: each heading's, those whose band could reach the box
    const linesOf = (j, z, X0, Y0, X1, Y1, all) => {
      const big = bigOf(z), wl = w0 * big, gap = (2 * wl) / cover, S = nH * gap, out = [];
      const cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2, R = Math.hypot(X1 - X0, Y1 - Y0) / 2;
      for (let k = 0; k < nH; k++) {
        const hk = th0 + (hash(seed, j, 40 + k) - 0.5) * 2 * (K.lean + ((1 - flow) * Math.PI) / (2 * nH)) + (1 - flow) * Math.PI * ((k + 0.5) / nH - 0.5);
        const nx = -Math.sin(hk), ny = Math.cos(hk), off = hash(seed, j, 60 + k) * S, c = cx * nx + cy * ny;
        const reach = R + wl * (1 + K.widthJit) + S; // (the swing off the line is added below)
        for (let m = Math.floor((c - reach - off) / S) - 1; m <= Math.ceil((c + reach - off) / S) + 1; m++) {
          const hh = (q) => hash(seed, j * 977 + k, m, 500 + q);
          if (!all && hh(0) >= K.fill) continue;
          const b = {
            ph: hk, r: (m + 0.5 + (hh(2) - 0.5) * 0.6) * S + off, // (a heading's lines all parallel: as far apart anywhere in the world)
            w: wl * (1 + (hh(3) * 2 - 1) * K.widthJit), tw: twist * K.twist * (0.6 + 0.8 * hh(4)) * (hh(5) < 0.5 ? -1 : 1), tp: hh(6) * TAU,
            L1: lerp(K.waves[0], K.waves[1], 0.35 + 0.65 * hh(7)) * Sz * big, L2: lerp(K.waves[0], K.waves[1], 0.35 * hh(8)) * Sz * big * 0.55,
            p1: hh(9) * TAU, p2: hh(10) * TAU, z, key: hh(11),
            q1: hh(12) * TAU, q2: hh(13) * TAU, q3: hh(14) * TAU, // (where it is in its sway and turn when the loop starts)
          };
          // its swing: up to bend x K.bend radians off its line, but never curving tighter than K.curl allows
          const tg = Math.tan(bend * K.bend);
          b.g1 = tg * K.major; b.g2 = tg * (1 - K.major);
          const kTop = TAU * (b.g1 / b.L1 + b.g2 / b.L2), kMax = K.curl / b.w;
          if (kTop > kMax) { b.g1 *= kMax / kTop; b.g2 *= kMax / kTop; }
          b.off = (b.g1 * b.L1 + b.g2 * b.L2) / TAU; // (the furthest it gets off its line)
          out.push(b);
        }
      }
      return out;
    };
    // every layer shows at least one band in the frame at rest: one that has none gets one through the middle half of
    // the frame (so every depth is there to see, the one at the focus too)
    const zs = Array.from({ length: nL }, (_, j) => (nL === 1 ? 0.5 : clamp01(j / (nL - 1) + (hash(seed, j, 11) - 0.5) * (0.5 / nL))));
    const layers = [];
    zs.forEach((z, j) => {
      const bands = [], lines = linesOf(j, z, bx0, by0, bx1, by1);
      // (a band surely crosses the frame if its line crosses the frame drawn in by as far as the band swings off it)
      if (!linesOf(j, z, 0, 0, W, H).some((b) => b.off < Math.min(W, H) / 2 && cross(b.ph, b.r, b.off, b.off, W - b.off, H - b.off))) {
        const b = { ...linesOf(j, z, 0, 0, W, H, true)[0] }, px = W * (0.25 + 0.5 * hash(seed, j, 15)), py = H * (0.25 + 0.5 * hash(seed, j, 16));
        const sx = px * Math.cos(b.ph) + py * Math.sin(b.ph); // (where along its line the point is: the band itself through it, swing and all)
        b.r = -px * Math.sin(b.ph) + py * Math.cos(b.ph) - swing(b, sx)[0]; b.key = -1; // (laid behind its layer's others)
        lines.push(b);
      }
      for (const b of lines) {
        const e = b.off + b.w * 1.2, st = cross(b.ph, b.r, bx0 - e, by0 - e, bx1 + e, by1 + e);
        if (!st) continue;
        bands.push({ ...b, s0: st[0] - e, s1: st[1] + e, ...outline(b, Sz, st[0] - e, st[1] + e) });
      }
      bands.sort((a, b) => a.key - b.key); // (bands over each other: in an order of their own, the same in any view)
      layers.push({ z, bands, ph: hash(seed, j, 14) * TAU });
    });
    if (layoutCache.size > 8) layoutCache.clear();
    layoutCache.set(key, layers);
    return layers;
  }

  /* ---- painting --------------------------------------------------------------------- */
  // Scratch arrays, kept from frame to frame.
  const BUF = new Map();
  function buf(name, Type, len) {
    let b = BUF.get(name);
    if (!b || b.length < len) { b = new Type(len); BUF.set(name, b); }
    return b;
  }

  // Box blur of a w x h float grid, in place: 3 passes of 2r + 1 cells (about a Gaussian of sd sqrt(r (r + 1))).
  function box3(Ar, w, h, r, tmp) {
    const inv = 1 / (2 * r + 1);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) {
        const o = y * w;
        let acc = 0;
        for (let x = 0; x <= r && x < w; x++) acc += Ar[o + x];
        for (let x = 0; x < w; x++) {
          tmp[o + x] = acc * inv;
          const xa = x + r + 1, xr = x - r;
          if (xa < w) acc += Ar[o + xa];
          if (xr >= 0) acc -= Ar[o + xr];
        }
      }
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let y = 0; y <= r && y < h; y++) acc += tmp[y * w + x];
        for (let y = 0; y < h; y++) {
          Ar[y * w + x] = acc * inv;
          const ya = y + r + 1, yr = y - r;
          if (ya < h) acc += tmp[ya * w + x];
          if (yr >= 0) acc -= tmp[yr * w + x];
        }
      }
    }
  }
  // Box blur, 2 passes of 3 cells (sd about 1.15 cells), over rows y0..y1 only (the grid empty beyond them).
  function box2rows(Ar, w, y0, y1, tmp) {
    const inv = 1 / 3;
    for (let pass = 0; pass < 2; pass++) {
      for (let y = y0; y <= y1; y++) {
        const o = y * w, e = o + w - 1;
        tmp[o] = (Ar[o] + Ar[o + 1]) * inv;
        for (let i = o + 1; i < e; i++) tmp[i] = (Ar[i - 1] + Ar[i] + Ar[i + 1]) * inv;
        tmp[e] = (Ar[e - 1] + Ar[e]) * inv;
      }
      for (let y = y0; y <= y1; y++) {
        const o = y * w, up = y > y0, dn = y < y1;
        if (up && dn) for (let i = o, e = o + w; i < e; i++) Ar[i] = (tmp[i - w] + tmp[i] + tmp[i + w]) * inv;
        else if (up) for (let i = o, e = o + w; i < e; i++) Ar[i] = (tmp[i - w] + tmp[i]) * inv;
        else if (dn) for (let i = o, e = o + w; i < e; i++) Ar[i] = (tmp[i] + tmp[i + w]) * inv;
        else for (let i = o, e = o + w; i < e; i++) Ar[i] = tmp[i] * inv;
      }
    }
  }

  // The light's colors: a table of 256 from its main color to its glow, mixed perceptually.
  const rampCache = new Map();
  function lightRamp(colors) {
    const key = colors.join(',');
    let R = rampCache.get(key);
    if (R) return R;
    const C = PL.color, stops = colors.slice(1);
    if (stops.length === 1) stops.push(C.mix(stops[0], '#FFFFFF', 0.4));
    R = new Float32Array(256 * 3);
    for (let i = 0; i < 256; i++) {
      const f = (i / 255) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(f));
      const [r, g, b] = C.hexToRgb(C.mix(stops[k], stops[k + 1], f - k));
      R[3 * i] = r; R[3 * i + 1] = g; R[3 * i + 2] = b;
    }
    if (rampCache.size > 32) rampCache.clear();
    rampCache.set(key, R);
    return R;
  }

  // Where the focus is at time t, and how blurred (sd, frame units) and how dark (0..1) a band at depth z is there.
  // (the focus goes round a circle whose height runs from the nearest layer to the farthest, so it never passes them)
  const focusAt = (p, t, amount) => {
    const a = Math.acos(1 - 2 * clamp01((p.focus ?? DEF.focus) / 100)) + K.pull * amount * Math.sin(TAU * t);
    return (1 - Math.cos(a)) / 2;
  };
  function lensOf(p, Sz, z, t, amount) {
    const dz = clamp01((Math.abs(z - focusAt(p, t, amount)) - K.dof) / K.defocus);
    return { sd: K.blur * clamp01((p.blur ?? DEF.blur) / 100) * Sz * dz, dark: 1 };
  }

  // The grain, pixel by pixel (-127..127): cells gs px across, from a hash; kept while it holds still.
  let grainKey = '', grainBuf = null;
  function grainOf(w, h, gs, salt) {
    const key = w + 'x' + h + ':' + gs + ':' + salt;
    if (key === grainKey && grainBuf) return grainBuf;
    const G = buf('G', Int8Array, w * h);
    for (let y = 0; y < h; y++) {
      const hy = Math.imul(Math.floor(y / gs), 0x85ebca77) ^ salt, to = y * w;
      for (let x = 0; x < w; x++) {
        let q = Math.imul(Math.floor(x / gs), 0x9e3779b1) + hy;
        q = Math.imul(q ^ (q >>> 15), 0x2c1b3c6d); q = Math.imul(q ^ (q >>> 12), 0x297a2d39); q ^= q >>> 15;
        G[to + x] = Math.round(((q & 0xff) + ((q >>> 8) & 0xff)) * (127 / 255) - 127);
      }
    }
    grainKey = key; grainBuf = G;
    return G;
  }

  // How a band sways at time t, each band in its own time: how far its two waves have run along it (their phases; the
  // second wave back and forth twice in the loop) and how far it has turned over round its length; none at rest.
  function swayOf(b, t, amount) {
    const s = (q, k) => Math.sin(k * TAU * t + q) - Math.sin(q);
    return [amount * K.sway[0] * s(b.q1, 1), amount * K.sway[1] * s(b.q2, 2), amount * K.roll * s(b.q3, 1)];
  }
  // A band as it is at time t: its outline worked out again over the same stretch, its waves and twist moved on.
  function swayed(b, t, amount, Sz) {
    const [d1, d2, d3] = swayOf(b, t, amount);
    if (!d1 && !d2 && !d3) return b;
    return { ...b, ...outline({ ...b, p1: b.p1 + d1, p2: b.p2 + d2, tp: b.tp + d3 }, Sz, b.s0, b.s1) };
  }

  // How far a layer has drifted at time t: round a loop through its resting place (the near layers furthest).
  function driftOf(Ly, t, amount, Sz) {
    const dr = K.drift * amount * Sz * (1 - 0.7 * Ly.z);
    return [dr * (Math.cos(TAU * t + Ly.ph) - Math.cos(Ly.ph)), dr * 0.6 * (Math.sin(TAU * t + Ly.ph) - Math.sin(Ly.ph))];
  }

  // The blur levels a layer is drawn into: level 0 sharp, at the frame's pixels; level k (1 up) in cells 2^k px across
  // (with a margin round the frame for the blur), blurred by 2 boxes of 3 cells. Each holds, cell by cell, how much of
  // the light the bands there stop (their coverage, less as they fade), the light they give back (their shading, times
  // that), and the depth of the nearest (to lay a nearer band over a farther one). Rows y0..y1 hold something.
  const LV = [];
  function level(k, cw, ch) {
    const dn = 1 << k, mg = k ? 5 : 0, gw = Math.ceil(cw / dn) + 2 * mg + 1, gh = Math.ceil(ch / dn) + 2 * mg + 1, n = gw * gh;
    let L = LV[k];
    if (!L || L.A.length < n) L = LV[k] = { A: new Float32Array(n), S: new Float32Array(n), Z: new Float32Array(n), gw, y0: 0, y1: -1 };
    else if (L.y1 >= L.y0) { // (clear what the last layer left)
      const a = L.y0 * L.gw, e = Math.min(L.A.length, (L.y1 + 1) * L.gw);
      L.A.fill(0, a, e); L.S.fill(0, a, e);
    }
    Object.assign(L, { k, dn, mg, gw, gh, y0: gh, y1: -1 });
    return L;
  }

  // The light behind the layer being drawn (T so far, in cells cs px across, smoothed): read between its cells.
  const BEH = { A: null, w: 1, h: 1, cs: 1, flat: true };

  // Draw one piece of a band (between its places i and j: the next, or a few on in the coarser levels) into a level
  // (world -> cells: x sc + ox, y sc + oy). Each cell it might touch (the piece pushed out a cell either side) finds where it falls in it,
  // along (t: 0 -> 1) and across (v: its right edge 0 -> its left 1), undoing the piece's corners' blend; how far
  // inside the band's edges it is (its coverage, smooth over a cell) and its shading there (the light from behind its
  // sides, as much as gets there, and on its face); then goes over what the level holds, or under it if that is nearer
  // (zk: the band's place among the layer's).
  const PQ = new Float64Array(8);
  function piece(L, b, i, i1, sc, ox, oy, shade, zk) {
    const gw = L.gw, gh = L.gh, AA = L.A, SS = L.S, ZZ = L.Z, J = K.J, PR = b.PR, PG = b.PG;
    const ax = b.Rx[i] * sc + ox, ay = b.Ry[i] * sc + oy, bx = b.Rx[i1] * sc + ox, by = b.Ry[i1] * sc + oy;
    const cx = b.Lx[i1] * sc + ox, cy = b.Ly[i1] * sc + oy, qx = b.Lx[i] * sc + ox, qy = b.Ly[i] * sc + oy;
    const s0 = Math.sin(b.A[i]), c0 = Math.cos(b.A[i]), s1 = Math.sin(b.A[i1]), c1 = Math.cos(b.A[i1]), P = PQ;
    P[0] = ax + s0; P[1] = ay - c0; P[2] = bx + s1; P[3] = by - c1; P[4] = cx - s1; P[5] = cy + c1; P[6] = qx - s0; P[7] = qy + c0;
    let ymn = P[1], ymx = P[1], xmn = P[0], xmx = P[0];
    for (let k = 2; k < 8; k += 2) {
      if (P[k] < xmn) xmn = P[k]; if (P[k] > xmx) xmx = P[k];
      if (P[k + 1] < ymn) ymn = P[k + 1]; if (P[k + 1] > ymx) ymx = P[k + 1];
    }
    if (xmx < -1 || xmn > gw + 1) return;
    const ya = Math.max(0, Math.floor(ymn)), yb = Math.min(gh - 1, Math.ceil(ymx));
    if (ya > yb) return;
    const ex = bx - ax, ey = by - ay, fx = qx - ax, fy = qy - ay, gx = ax - bx + cx - qx, gy = ay - by + cy - qy;
    const k2 = gx * fy - gy * fx, ef = ex * fy - ey * fx;
    const hw0 = b.HW[i] * sc, dhw = b.HW[i1] * sc - hw0, zo = b.Z[i] + zk, o0 = i * J, o1 = i1 * J;
    // (cells -> the light behind's cells)
    const BA = BEH.A, bw = BEH.w, bh = BEH.h, flat = BEH.flat, bs = L.dn / BEH.cs, bo = (0.5 - L.mg) * bs - 0.5;
    let wrote = false;
    for (let y = ya; y <= yb; y++) {
      const yc = y + 0.5;
      let xl = Infinity, xr = -Infinity;
      for (let k = 0; k < 8; k += 2) {
        const py = P[k + 1], ny = P[(k + 3) & 7];
        if ((py <= yc) !== (ny <= yc)) { const px = P[k], x = px + ((yc - py) * (P[(k + 2) & 7] - px)) / (ny - py); if (x < xl) xl = x; if (x > xr) xr = x; }
      }
      if (xl > xr) continue;
      const xa = Math.max(0, Math.floor(xl - 1)), xb = Math.min(gw - 1, Math.ceil(xr + 1)), hy = yc - ay, row = y * gw;
      let by0 = 0, by1 = 0, bwy = 0;
      if (!flat) { const f = clamp(y * bs + bo, 0, bh - 1.001), j = f | 0; bwy = f - j; by0 = j * bw; by1 = by0 + bw; }
      let hx = xa + 0.5 - ax, k1 = ef + hx * gy - hy * gx, k0 = hx * ey - hy * ex;
      for (let x = xa; x <= xb; x++, hx += 1, k1 += gy, k0 += ey) {
        let v;
        if (k2 === 0) v = -k0 / k1;
        else {
          const disc = k1 * k1 - 4 * k0 * k2;
          if (disc < 0) continue;
          const sq = Math.sqrt(disc), q = -0.5 * (k1 < 0 ? k1 - sq : k1 + sq), va = q / k2, vb = q !== 0 ? k0 / q : va;
          v = Math.abs(va - 0.5) < Math.abs(vb - 0.5) ? va : vb;
        }
        const dX = ex + gx * v, dY = ey + gy * v, t = Math.abs(dX) > Math.abs(dY) ? (hx - fx * v) / dX : (hy - fy * v) / dY;
        if (!(t >= 0 && t < 1)) continue; // (the next piece's, or the last's)
        const u = 2 * v - 1, au = u < 0 ? -u : u;
        const d = (1 - au) * (hw0 + dhw * t); // (cells inside its nearer edge)
        if (d <= -0.5) continue;
        const a = d >= 0.5 ? 1 : d + 0.5;
        const fj = ((au > 1 ? (u < 0 ? -1 : 1) : u) + 1) * (J - 1) * 0.5;
        let j = fj | 0;
        if (j > J - 2) j = J - 2;
        const wj = fj - j, pa = o0 + j, pb = o1 + j;
        const ra = PR[pa] + (PR[pa + 1] - PR[pa]) * wj, rv = ra + (PR[pb] + (PR[pb + 1] - PR[pb]) * wj - ra) * t;
        const ga = PG[pa] + (PG[pa + 1] - PG[pa]) * wj, gv = ga + (PG[pb] + (PG[pb + 1] - PG[pb]) * wj - ga) * t;
        let lb = 1;
        if (!flat) {
          const f = clamp(x * bs + bo, 0, bw - 1.001), ix = f | 0, wx = f - ix, p0 = by0 + ix, p1 = by1 + ix;
          const l0_ = BA[p0] + (BA[p0 + 1] - BA[p0]) * wx;
          lb = 1 - K.gate * (1 - (l0_ + (BA[p1] + (BA[p1 + 1] - BA[p1]) * wx - l0_) * bwy));
        }
        const s = a * shade * (gv + rv * lb), q = row + x, Ao = AA[q];
        if (Ao === 0) { AA[q] = a; SS[q] = s; ZZ[q] = zo; }
        else if (zo < ZZ[q]) { const k = 1 - a; AA[q] = a + Ao * k; SS[q] = s + SS[q] * k; if (d >= 0) ZZ[q] = zo; }
        else { const k = 1 - Ao; if (k > 0) { AA[q] = Ao + a * k; SS[q] += s * k; } }
        wrote = true;
      }
    }
    if (wrote) { if (ya < L.y0) L.y0 = ya; if (yb > L.y1) L.y1 = yb; }
  }

  // Add a level (C) into the next finer one (F), read between its cells.
  function upAdd(C, F) {
    const cg = C.gw, fg = F.gw, XI = buf('XI', Int32Array, fg), XF = buf('XF', Float32Array, fg);
    for (let x = 0; x < fg; x++) { const f = clamp((x + 0.5 - F.mg) / 2 + C.mg - 0.5, 0, cg - 1.001), i = Math.floor(f); XI[x] = i; XF[x] = f - i; }
    const CA = C.A, CS = C.S, FA = F.A, FS = F.S;
    for (let y = 0; y < F.gh; y++) {
      const f = clamp((y + 0.5 - F.mg) / 2 + C.mg - 0.5, 0, C.gh - 1.001), j = Math.floor(f), wy = f - j;
      if (j + 1 < C.y0 || j > C.y1) continue;
      if (y < F.y0) F.y0 = y;
      if (y > F.y1) F.y1 = y;
      const r0 = j * cg, r1 = r0 + cg, o = y * fg;
      for (let x = 0; x < fg; x++) {
        const i = XI[x], w = XF[x], p0 = r0 + i, p1 = r1 + i;
        const a0 = CA[p0] + (CA[p0 + 1] - CA[p0]) * w, a1 = CA[p1] + (CA[p1 + 1] - CA[p1]) * w;
        const s0 = CS[p0] + (CS[p0 + 1] - CS[p0]) * w, s1 = CS[p1] + (CS[p1 + 1] - CS[p1]) * w;
        FA[o + x] += a0 + (a1 - a0) * wy; FS[o + x] += s0 + (s1 - s0) * wy;
      }
    }
  }

  // Where a band's blur (sd, px) falls among the levels: k + w, w of it in level k + 1, the rest in level k.
  function levelOf(s) {
    if (s <= K.sharpPx) return 0;
    const s1 = 2 * K.lvSd;
    if (s < s1) return (s - K.sharpPx) / (s1 - K.sharpPx);
    const f = Math.log2(s / K.lvSd);
    if (f >= KMAX) return KMAX;
    const k = Math.floor(f), sk = K.lvSd * 2 ** k;
    return k + (s - sk) / sk;
  }

  let IMG = null, IMG32 = null; // (the picture's pixels, kept from frame to frame; and as whole pixels, where the bytes go low first)
  const LITTLE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, frame = 0, preview = false, map, transparent = false }) {
    const amount = anim ? Math.max(0, anim.amount || 0) : 0, tt = ((t % 1) + 1) % 1, moving = amount > 0 && tt > 0;
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const Sz = Math.sqrt(W * H), unit = Math.max(W, H) / 1080; // (the frame's size, whatever part of the world it shows)
    const v01 = (k) => clamp01((p[k] ?? DEF[k]) / 100);
    const cols = fit(colors, Math.max(2, colors.length));
    const SH = PL.color.hexToRgb(cols[0]), RAMP = lightRamp(cols);
    // the layers, with room round the frame for the blurriest's blur and the furthest drift
    const sdMax = K.blur * v01('blur') * Sz, pad = sdMax * 3 + K.drift * amount * Sz * 2;
    const layers = layout(seed | 0, p, W, H, mx, my, mx + cw * ms, my + ch * ms, pad);
    // pixel by pixel: T, how much of the light gets past the bands; U, how much light comes to the lens (what gets
    // past, and what the bands' sides give back), the layers laid over each other far to near
    const N = cw * ch, T = buf('T', Float32Array, N), U = buf('U', Float32Array, N);
    T.fill(1, 0, N); U.fill(1, 0, N);
    const fz = focusAt(p, tt, amount), defK = 1 / K.defocus, sdPx = sdMax / ms, shade = v01('shading');
    // the light behind the bands (for how much comes round their sides): T, in cells, smoothed
    const cT = Math.max(2, Math.round(K.behindPx * unit)), tcw = Math.ceil(cw / cT) + 1, tch = Math.ceil(ch / cT) + 1, TC = buf('TC', Float32Array, tcw * tch);
    TC.fill(1, 0, tcw * tch);
    Object.assign(BEH, { A: TC, w: tcw, h: tch, cs: cT, flat: true });
    // layers with nothing sharp, one after another, laid over each other first in level 1's cells (GM: how much of
    // the light behind they let through; GB: the light they add), then over the frame at once
    const g1w = Math.ceil(cw / 2) + 11, g1h = Math.ceil(ch / 2) + 11, GM = buf('GM', Float32Array, g1w * g1h), GB = buf('GB', Float32Array, g1w * g1h);
    let grp = false, gy0 = g1h, gy1 = -1;
    const flush = () => { // (the group over the frame: each pixel read between the cells)
      const XI = buf('XG', Int32Array, cw), XF = buf('XGW', Float32Array, cw), RMr = buf('RMr', Float32Array, g1w), RBr = buf('RBr', Float32Array, g1w);
      for (let x = 0; x < cw; x++) { const f = clamp((x + 0.5) / 2 + 4.5, 0, g1w - 1.001), i = Math.floor(f); XI[x] = i; XF[x] = f - i; }
      const ya = Math.max(0, Math.floor((gy0 - 5.5) * 2)), yb = Math.min(ch - 1, Math.ceil((gy1 - 3.5) * 2));
      for (let y = ya; y <= yb; y++) {
        const f = clamp((y + 0.5) / 2 + 4.5, 0, g1h - 1.001), j = Math.floor(f), wy = f - j, r0 = j * g1w, r1 = r0 + g1w, to = y * cw;
        for (let i = 0; i < g1w; i++) { RMr[i] = GM[r0 + i] + (GM[r1 + i] - GM[r0 + i]) * wy; RBr[i] = GB[r0 + i] + (GB[r1 + i] - GB[r0 + i]) * wy; }
        for (let x = 0; x < cw; x++) {
          const i = XI[x], w = XF[x], m = RMr[i] + (RMr[i + 1] - RMr[i]) * w;
          if (m > 0.9995) continue;
          const q = to + x;
          T[q] *= m; U[q] = U[q] * m + RBr[i] + (RBr[i + 1] - RBr[i]) * w;
        }
      }
      grp = false; gy0 = g1h; gy1 = -1;
    };
    let bandN = 0;
    for (let li = layers.length - 1; li >= 0; li--) {
      const Ly = layers[li];
      if (!Ly.bands.length) continue;
      const [dx, dy] = driftOf(Ly, tt, amount, Sz);
      // its bands that reach the frame (or their blur does), as they sway at this time (worked out again only for those
      // that could reach it: a wave whose phase has moved on by d has moved its points at most 2 |sin(d / 2)| times as far
      // as it takes the band off its line), drawn into the blur levels piece by piece
      const x0 = mx - dx, y0 = my - dy, x1 = x0 + cw * ms, y1 = y0 + ch * ms, halo = 3 * sdMax + 2 * ms;
      const near = (b) => {
        const [d1, d2] = swayOf(b, tt, amount), r = (2 / TAU) * (b.g1 * b.L1 * Math.abs(Math.sin(d1 / 2)) + b.g2 * b.L2 * Math.abs(Math.sin(d2 / 2)));
        return b.hits(x0 - halo, y0 - halo, x1 + halo, y1 + halo, b.w + r);
      };
      const now = moving ? Ly.bands.filter(near).map((b) => swayed(b, tt, amount, Sz)) : Ly.bands;
      const got = [], vis = now.filter((b) => b.hits(x0 - halo, y0 - halo, x1 + halo, y1 + halo, b.wMax));
      // (the layer's depth: how blurred, so the two levels its bands go to, whole, and the share of the layer each
      // holds: the bands over each other in each level as they are, then the level weighed)
      const lv = levelOf(sdPx * clamp01((Math.abs(Ly.z - fz) - K.dof) * defK)), kA = Math.floor(lv), fB = lv - kA;
      const ks = fB > 1e-6 && kA < KMAX ? [kA, kA + 1] : [kA];
      let drawn = 0;
      for (const b of vis) {
        const zk = 10 * drawn++;
        // level by level, piece by piece: the coarser levels' cells too big for short pieces to matter
        for (const k of ks) {
          const sk = k >= 3 ? 4 : k === 2 ? 2 : 1, Lk = got[k] || (got[k] = level(k, cw, ch)), sc = 1 / (ms * Lk.dn);
          const ox = Lk.mg + (dx - mx) * sc, oy = Lk.mg + (dy - my) * sc;
          // (the longer pieces start at whole multiples along the band, so it draws the same in any view)
          const i0 = Math.min(b.qb, b.qa + ((sk - (((b.k0 + b.qa) % sk) + sk) % sk) % sk));
          if (i0 > b.qa) piece(Lk, b, b.qa, i0, sc, ox, oy, shade, zk);
          for (let i = i0; i < b.qb; i += sk) piece(Lk, b, i, Math.min(b.qb, i + sk), sc, ox, oy, shade, zk);
        }
      }
      for (const k of ks) {
        const Lk = got[k], w = k === kA ? 1 - fB : fB;
        if (!Lk || Lk.y1 < Lk.y0 || w >= 1) continue;
        for (let q = Lk.y0 * Lk.gw, e = (Lk.y1 + 1) * Lk.gw; q < e; q++) { Lk.A[q] *= w; Lk.S[q] *= w; }
      }
      if (!drawn) continue;
      for (const b of vis) if (b.hits(x0, y0, x1, y1, 0)) bandN++; // (the status counts the bands that come into the frame, their middles in it)
      // the coarse levels blurred, then added up into the finest of them
      let kf = -1, kh = -1;
      for (let k = 1; k <= KMAX; k++) {
        const Lk = got[k];
        if (!Lk || Lk.y1 < Lk.y0) continue;
        const ya = Math.max(0, Lk.y0 - 3), yb = Math.min(Lk.gh - 1, Lk.y1 + 3), tmp = buf('tmp', Float32Array, Lk.gw * Lk.gh);
        box2rows(Lk.A, Lk.gw, ya, yb, tmp); box2rows(Lk.S, Lk.gw, ya, yb, tmp);
        Lk.y0 = ya; Lk.y1 = yb;
        if (kf < 0) kf = k;
        kh = k;
      }
      for (let k = kh; k > kf && kf > 0; k--) {
        if (!got[k - 1]) got[k - 1] = level(k - 1, cw, ch);
        if (got[k].y1 >= got[k].y0) upAdd(got[k], got[k - 1]);
      }
      const L0 = got[0] && got[0].y1 >= got[0].y0 ? got[0] : null, Lc = kf > 0 ? got[kf] : null;
      if (!L0 && !Lc) continue;
      if (!L0) { // (nothing sharp: into the group, in level 1's cells)
        for (let k = kf; k > 1; k--) { if (!got[k - 1]) got[k - 1] = level(k - 1, cw, ch); upAdd(got[k], got[k - 1]); }
        const L1 = got[1], A1 = L1.A, S1_ = L1.S;
        if (!grp) { GM.fill(1, 0, g1w * g1h); GB.fill(0, 0, g1w * g1h); grp = true; }
        for (let y = L1.y0; y <= L1.y1; y++) for (let q = y * g1w, e = q + g1w; q < e; q++) {
          let a = A1[q];
          if (a < 5e-4) continue;
          let sv = S1_[q];
          if (a > 1) { sv /= a; a = 1; }
          GM[q] *= 1 - a; GB[q] = GB[q] * (1 - a) + sv;
        }
        if (L1.y0 < gy0) gy0 = L1.y0;
        if (L1.y1 > gy1) gy1 = L1.y1;
      } else {
      if (grp) flush();
      // laid over the layers behind, pixel by pixel: level 0 as it is, the coarse levels read between their cells;
      // where they add up to more than whole (bands in different levels over each other), shared out
      let ry0 = ch, ry1 = -1;
      if (L0) { ry0 = L0.y0; ry1 = Math.min(ch - 1, L0.y1); }
      const XC = buf('XC', Int32Array, cw), XW = buf('XW', Float32Array, cw);
      let CA = null, CS = null;
      if (Lc) {
        const dn = Lc.dn, mg = Lc.mg;
        for (let x = 0; x < cw; x++) { const f = clamp((x + 0.5) / dn + mg - 0.5, 0, Lc.gw - 1.001), i = Math.floor(f); XC[x] = i; XW[x] = f - i; }
        ry0 = Math.min(ry0, Math.max(0, Math.floor((Lc.y0 - mg - 0.5) * dn)));
        ry1 = Math.max(ry1, Math.min(ch - 1, Math.ceil((Lc.y1 - mg + 1.5) * dn)));
        CA = buf('CA', Float32Array, Lc.gw); CS = buf('CS', Float32Array, Lc.gw);
      }
      for (let y = ry0; y <= ry1; y++) {
        let cOn = false;
        if (Lc) {
          const f = clamp((y + 0.5) / Lc.dn + Lc.mg - 0.5, 0, Lc.gh - 1.001), j = Math.floor(f), wy = f - j;
          if (j + 1 >= Lc.y0 && j <= Lc.y1) {
            cOn = true;
            const r0 = j * Lc.gw, r1 = r0 + Lc.gw, gw = Lc.gw, A_ = Lc.A, S_ = Lc.S;
            for (let i = 0; i < gw; i++) { CA[i] = A_[r0 + i] + (A_[r1 + i] - A_[r0 + i]) * wy; CS[i] = S_[r0 + i] + (S_[r1 + i] - S_[r0 + i]) * wy; }
          }
        }
        const zOn = L0 !== null && y >= L0.y0 && y <= L0.y1;
        if (!cOn && !zOn) continue;
        const to = y * cw;
        if (zOn && cOn) {
          const zo = y * L0.gw, A0 = L0.A, S0 = L0.S;
          for (let x = 0; x < cw; x++) {
            const i = XC[x], w = XW[x];
            let a = A0[zo + x] + CA[i] + (CA[i + 1] - CA[i]) * w;
            if (a < 5e-4) continue;
            let s = S0[zo + x] + CS[i] + (CS[i + 1] - CS[i]) * w;
            if (a > 1) { s /= a; a = 1; }
            const k = 1 - a, q = to + x;
            T[q] *= k; U[q] = U[q] * k + s;
          }
        } else if (zOn) {
          const zo = y * L0.gw, A0 = L0.A, S0 = L0.S;
          for (let x = 0; x < cw; x++) {
            let a = A0[zo + x];
            if (a < 5e-4) continue;
            let s = S0[zo + x];
            if (a > 1) { s /= a; a = 1; }
            const k = 1 - a, q = to + x;
            T[q] *= k; U[q] = U[q] * k + s;
          }
        } else {
          for (let x = 0; x < cw; x++) {
            const i = XC[x], w = XW[x];
            let a = CA[i] + (CA[i + 1] - CA[i]) * w;
            if (a < 5e-4) continue;
            let s = CS[i] + (CS[i + 1] - CS[i]) * w;
            if (a > 1) { s /= a; a = 1; }
            const k = 1 - a, q = to + x;
            T[q] *= k; U[q] = U[q] * k + s;
          }
        }
      }
      }
      // the light behind the nearer layers: T, cell by cell (from a few of its pixels; and the group's, if one is open), smoothed
      if (li > 0) {
        const sp = cT >= 4 ? cT >> 2 : 1, off = sp >> 1;
        for (let j = 0; j < tch; j++) {
          const ya = Math.min(ch - 1, j * cT), yb = Math.min(ch, ya + cT);
          for (let i = 0; i < tcw; i++) {
            const xa = Math.min(cw - 1, i * cT), xb = Math.min(cw, xa + cT);
            let s = 0, n = 0;
            for (let yy = ya + off; yy < yb; yy += sp) for (let o = yy * cw + xa + off, e = yy * cw + xb; o < e; o += sp) { s += T[o]; n++; }
            let v = n ? s / n : T[ya * cw + xa];
            if (grp) {
              const fx = clamp((xa + xb) / 4 + 4.5, 0, g1w - 1.001), fy = clamp((ya + yb) / 4 + 4.5, 0, g1h - 1.001), gi = Math.floor(fx), gj = Math.floor(fy), wx = fx - gi, wy = fy - gj, q = gj * g1w + gi;
              const m0 = GM[q] + (GM[q + 1] - GM[q]) * wx, m1 = GM[q + g1w] + (GM[q + g1w + 1] - GM[q + g1w]) * wx;
              v *= m0 + (m1 - m0) * wy;
            }
            TC[j * tcw + i] = v;
          }
        }
        box3(TC, tcw, tch, K.behindR, buf('tmpT', Float32Array, tcw * tch));
        BEH.flat = false;
      }
    }
    if (grp) flush();
    // the light: the glow's patches (noise, worked out on a coarse grid and read between) and the vignette
    const NZ = PL.noise.get((seed ^ 0x6c8e9cf5) >>> 0), fq = K.glowF / Sz, gl = v01('glow'), vig = K.vignette * v01('vignette');
    const br = K.breathe * amount, bz = br * (Math.cos(TAU * tt) - 1), bw = br * Math.sin(TAU * tt);
    const ls = Math.max(2, Math.round(K.lightStep * unit)), lw_ = Math.ceil(cw / ls) + 2, lh = Math.ceil(ch / ls) + 2;
    const LVg = buf('LV', Float32Array, lw_ * lh), VG = buf('VG', Float32Array, lw_ * lh);
    const hx = W / 2, hy = H / 2, hd2 = 1 / ((hx * hx + hy * hy) * ms * ms); // (the vignette's in the frame, not the world)
    for (let j = 0; j < lh; j++) for (let i = 0; i < lw_; i++) {
      const X = mx + i * ls * ms, Y = my + j * ls * ms, q = j * lw_ + i;
      const n = NZ.noise4(X * fq, Y * fq, bz, bw) * 0.75 + NZ.noise4(X * fq * 2.1 + 5.2, Y * fq * 2.1 - 3.7, bz * 2, bw * 2) * 0.25;
      const ddx = X - hx, ddy = Y - hy, r2 = (ddx * ddx + ddy * ddy) * hd2;
      LVg[q] = clamp01(gl * (K.base + K.glow * 1.6 * n)) * 255; // (the light's place on its ramp: its main color to its glow)
      VG[q] = clamp01(1 - vig * r2); // (and how much of it the vignette leaves)
    }
    // the picture: the shadow's color where no light gets past, the light where it all does; then the grain
    if (!IMG || IMG.width !== cw || IMG.height !== ch) { IMG = ctx.createImageData(cw, ch); IMG32 = LITTLE ? new Uint32Array(IMG.data.buffer, IMG.data.byteOffset, cw * ch) : null; }
    const img = IMG, d8 = img.data, d32 = IMG32;
    const gAmp = K.grain * v01('grain'), gs = Math.max(1, Math.round(K.grainPx * unit));
    const frames = anim && anim.frames > 0 ? anim.frames : 1, fs = amount > 0 && p.flicker === 'on' ? ((((frame | 0) % frames) + frames) % frames) : 0;
    const salt = Math.imul((seed | 0) ^ 0x2545f491, 0x9e3779b1) ^ Math.imul(fs + 1, 0x85ebca77);
    const G = grainOf(cw, ch, gs, salt), gk = gAmp / 127;
    // (row by row, each grid row read between its two rows; along the row a grid cell at a time, the light and the
    // vignette stepped between its points)
    const ils = 1 / ls, LR = buf('LR', Float32Array, lw_), VR = buf('VR', Float32Array, lw_);
    const S0 = SH[0], S1 = SH[1], S2 = SH[2];
    for (let y = 0; y < ch; y++) {
      const fyl = y * ils, jl = Math.floor(fyl), wy = fyl - jl, r0 = jl * lw_, r1 = r0 + lw_, to = y * cw;
      for (let i = 0; i < lw_; i++) { LR[i] = LVg[r0 + i] + (LVg[r1 + i] - LVg[r0 + i]) * wy; VR[i] = VG[r0 + i] + (VG[r1 + i] - VG[r0 + i]) * wy; }
      for (let i = 0, x = 0; x < cw; i++) {
        const xe = Math.min(cw, x + ls), dl = (LR[i + 1] - LR[i]) * ils, dv = (VR[i + 1] - VR[i]) * ils;
        let l = LR[i], vv = VR[i];
        if (transparent) { // (the figure alone, shaded: see-through where the light gets past)
          for (; x < xe; x++, l += dl, vv += dv) {
            const q = to + x, o = q << 2, k3 = (l | 0) * 3, gn = G[q] * gk, tq = T[q], al = 1 - tq, sh = al > 1e-4 ? ((U[q] - tq) / al) * vv : 0;
            d8[o] = S0 + (RAMP[k3] - S0) * sh + gn; d8[o + 1] = S1 + (RAMP[k3 + 1] - S1) * sh + gn; d8[o + 2] = S2 + (RAMP[k3 + 2] - S2) * sh + gn; d8[o + 3] = al * 255;
          }
        } else if (d32) { // (the vignette darkens the light toward the shadow's color; whole pixels at once)
          for (; x < xe; x++, l += dl, vv += dv) {
            const q = to + x, k3 = (l | 0) * 3, tr = U[q] * vv, gn = G[q] * gk + 0.5;
            let r = (S0 + (RAMP[k3] - S0) * tr + gn) | 0, g = (S1 + (RAMP[k3 + 1] - S1) * tr + gn) | 0, b = (S2 + (RAMP[k3 + 2] - S2) * tr + gn) | 0;
            r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; b = b < 0 ? 0 : b > 255 ? 255 : b;
            d32[q] = 0xff000000 | (b << 16) | (g << 8) | r;
          }
        } else {
          for (; x < xe; x++, l += dl, vv += dv) {
            const q = to + x, o = q << 2, k3 = (l | 0) * 3, tr = U[q] * vv, gn = G[q] * gk;
            d8[o] = S0 + (RAMP[k3] - S0) * tr + gn; d8[o + 1] = S1 + (RAMP[k3 + 1] - S1) * tr + gn; d8[o + 2] = S2 + (RAMP[k3 + 2] - S2) * tr + gn; d8[o + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    if (N > 4e6) { // (after a file-sized picture, don't hold on to its scratch space)
      BUF.clear(); LV.length = 0; grainKey = ''; grainBuf = null; BEH.A = null; IMG = IMG32 = null;
    }
    const nl = layers.length;
    return { status: `${nl} layer${nl === 1 ? '' : 's'} · ${bandN} band${bandN === 1 ? '' : 's'}` };
  }

  PL.tools.register({
    id: 'figure',
    name: 'Figure',
    kind: 'Gradients',
    tagline: 'Backlit ribbon figure',
    about: 'Dark, round ribbons twisting through a glowing backlight in endless sweeping curves, seen up close through a lens: the light wraps round their sides, the ones at the focus sharp and the rest soft, under a film grain. In the animation the ribbons sway and turn as they drift, and the focus pulls through them and back.',
    raster: true,
    inks: {
      min: 2, max: 7, roles, fit, spec, add, generate,
      span: (n) => n, // Invert turns the palette round: a light figure against a dark glow
      rotateFrom: 1,  // Rotate keeps the shadow
      hint: 'The shadow (the figure) first, then the light behind it, from its main color to its glow.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How much moves over the loop: the bands sway and turn, the layers drift and the focus moves through them and back (0: still)',
    defaults: {
      palette: 'Lime', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      fx: {},
    },
    paint,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _layout: layout,
    _lens: lensOf,
    _drift: driftOf,
    _sway: swayOf,
    _swayed: swayed,
    _flush: () => layoutCache.clear(),
  });
})();
