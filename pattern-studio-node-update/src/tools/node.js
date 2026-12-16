/* ==========================================================================
   tools/node.js — Node: a screen-printed wireframe ball (pixel texture: PNG,
   video).

   1. Structure: a ball of struts and nodes, a sphere divided into triangles
      (Detail: how finely), each node nudged off its place (Jitter) and some
      struts missing (Gaps), seen close up in perspective (Depth): the struts
      at the front look bigger than the ones at the back, which show between
      them. Size, Across and Down place it; Turn and Tilt set which way it
      faces. The seed turns it to a side of its own.
   2. Network: struts of one width (Width; thinner toward the back by Taper),
      a round node where they meet (Nodes), and on some nodes one or two
      rivet holes (Rivets).
   3. Cloud: a printed cloud made of lumps round the middle of the frame
      (Cloud: how much of the frame; Lumps: how many; Spread: how far apart),
      solid inside and breaking up toward its edges into fragments, holes and
      specks (Erosion; Grain: how big they are). The faces in front change it
      from one to the next, some solid, some broken up (Patches). Some faces
      between the struts are screened with dots (Dots), which the cloud
      prints over.
   4. Print: where the struts cross the solid cloud, the ink drops out and
      they show as gaps through it; where it breaks up, they keep their ink.
      The struts' and the dots' edges are a little rough (Roughness); Paper
      gives everything the paper's tooth.
   5. Colors: the Ground, the Network's ink (struts and nodes), then the
      Cloud's ink and the Dots' ink (with fewer inks, the one before prints
      them). Transparent leaves the Ground see-through.
   6. Animation (Motion): the ball sways (its front tipping round a circle
      and back) or spins (whole turns a loop), its struts sliding across the
      cloud and turning from ink to gap as they cross it; the cloud's grain
      drifts round a small circle (Drift), and the cloud swells and shrinks
      (Swell). The loop is seamless; frame 1 is the still picture at any
      Motion.
   Sizes go with the frame's short side, so another frame shape keeps the
   same picture.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  // The Ground, the Network's ink (then the Cloud's and the Dots').
  const PALETTES = [
    { name: 'Fluoro', colors: ['#E94FCF', '#EECB3C'] },
    { name: 'Lemon', colors: ['#F3DF3B', '#2F55D4'] },
    { name: 'Acid', colors: ['#1C1B21', '#C8F250', '#C6EA61'] },
    { name: 'Ink', colors: ['#F2EDE2', '#1E1D23'] },
    { name: 'Tomato', colors: ['#EE563A', '#F8E8D4'] },
    { name: 'Tide', colors: ['#103B5E', '#F2C14E', '#53C4C9'] },
    { name: 'Candy', colors: ['#FFD2E1', '#E2304D', '#5A3CD6'] },
    { name: 'Mint', colors: ['#CDEFDF', '#0B5A48', '#2F9F7C', '#F26B5B'] },
    { name: 'Violet', colors: ['#3A1F8F', '#FF9B42', '#E9DDF7'] },
    { name: 'Night', colors: ['#101018', '#EDEAE2', '#5B5969'] },
    { name: 'Mono', colors: ['#ECEAE5', '#1A1A1A'] },
  ];

  /* ---- color roles ---------------------------------------------------------------- */
  const ROLES = ['Ground', 'Network', 'Cloud', 'Dots'];
  const roles = (n) => ROLES.slice(0, n);
  const spec = (n) => ({ ramp: 1, accents: Math.max(1, n - 1) });

  // "New colors": a loud ground under a bright ink a good way round the wheel (now and then paper and a strong
  // ink, or night and a pale one); then inks for the cloud and the dots a turn on from the network's.
  function generate(n, rng) {
    const C = PL.color, h0 = rng.float(0, 360), m = rng.next();
    let out;
    if (m < 0.5) {
      const h1 = h0 + rng.sign() * rng.float(100, 165);
      out = [C.lch(rng.float(0.6, 0.72), rng.float(0.17, 0.25), h0), C.lch(rng.float(0.8, 0.9), rng.float(0.13, 0.2), h1)];
    } else if (m < 0.78) {
      out = [C.lch(rng.float(0.93, 0.97), rng.float(0.01, 0.035), h0), C.lch(rng.float(0.3, 0.55), rng.float(0.12, 0.22), h0 + 180 + rng.float(-60, 60))];
    } else {
      out = [C.lch(rng.float(0.12, 0.2), rng.float(0.02, 0.06), h0), C.lch(rng.float(0.82, 0.92), rng.float(0.08, 0.18), h0 + rng.float(-90, 90))];
    }
    while (out.length < n) out = add(out);
    return out.slice(0, n);
  }

  // + adds the next ink: the cloud's (a third of the way round the wheel from the network's), then the dots'
  // (the same way round from the cloud's).
  function add(colors) {
    const C = PL.color, c = colors.slice();
    if (c.length < 2) return fit(c, 2);
    if (c.length < 4) { const [L, Ch, h] = C.hexToLch(c[c.length - 1]); c.push(C.lch(L, Math.max(0.06, Ch), h + 120)); }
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

  /* ---- settings ----------------------------------------------------------------------- */
  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const moving = (...ms) => (p) => ms.includes(p.turning || 'sway');
  const PARAMS = [
    S('Structure', 'detail', 'Detail', 1, 10, 4, { rand: [3, 8], hint: 'How finely the ball is divided into triangles: more, smaller ones' }),
    S('Structure', 'size', 'Size', 30, 400, 71, { unit: '%', rand: [70, 200], hint: 'How big the ball is (its middle, in the frame\'s short side)' }),
    S('Structure', 'depth', 'Depth', 0, 100, 79, { unit: '%', rand: [25, 85], hint: 'How close you are to the ball: the closer, the bigger its front against its back (0 %: flat)' }),
    S('Structure', 'across', 'Across', -50, 150, 59, { unit: '%', rand: [30, 70], hint: 'Where the ball\'s middle is, from the left' }),
    S('Structure', 'down', 'Down', -50, 150, 68, { unit: '%', rand: [30, 70], hint: 'Where the ball\'s middle is, from the top' }),
    S('Structure', 'turn', 'Turn', -180, 180, 76, { unit: '°', rand: [-180, 180], hint: 'Turns the ball round its upright' }),
    S('Structure', 'tilt', 'Tilt', -90, 90, -20, { unit: '°', rand: [-45, 45], hint: 'Tips the ball toward you or away' }),
    S('Structure', 'jitter', 'Jitter', 0, 100, 25, { unit: '%', rand: [15, 80], hint: 'How far each node is nudged off its place, so the triangles come out uneven' }),
    S('Structure', 'gaps', 'Gaps', 0, 80, 15, { unit: '%', rand: [0, 25], hint: 'Share of the struts left out' }),
    S('Network', 'width', 'Width', 1, 40, 10, { rand: [5, 15], hint: 'How thick the struts are (in thousandths of the frame\'s short side)' }),
    S('Network', 'nodes', 'Nodes', 0, 500, 234, { unit: '%', rand: [150, 350], hint: 'How big the nodes are where struts meet (in the struts\' width; 0: none)' }),
    S('Network', 'rivets', 'Rivets', 0, 100, 60, { unit: '%', rand: [0, 70], hint: 'Share of the nodes with one or two rivet holes' }),
    S('Network', 'taper', 'Taper', 0, 100, 5, { unit: '%', rand: [0, 85], hint: 'How much thinner the struts at the back of the ball are than at its front' }),
    S('Cloud', 'cloud', 'Cloud', 0, 100, 49, { unit: '%', rand: [20, 65], hint: 'How much of the frame the cloud covers' }),
    S('Cloud', 'lumps', 'Lumps', 1, 12, 4, { rand: [2, 8], hint: 'How many lumps the cloud is made of' }),
    S('Cloud', 'spread', 'Spread', 0, 100, 18, { unit: '%', rand: [15, 80], hint: 'How far apart its lumps lie round the middle of the frame' }),
    S('Cloud', 'patches', 'Patches', 0, 100, 40, { unit: '%', rand: [0, 90], hint: 'How much the cloud changes from one face of the ball to the next: some faces solid, some broken up' }),
    S('Cloud', 'erosion', 'Erosion', 0, 100, 34, { unit: '%', rand: [25, 90], hint: 'How far in from its edges the cloud breaks up into fragments, holes and specks' }),
    S('Cloud', 'grain', 'Grain', 30, 300, 121, { unit: '%', rand: [45, 140], hint: 'How big its fragments and specks are' }),
    S('Cloud', 'dots', 'Dots', 0, 100, 13, { unit: '%', rand: [0, 35], hint: 'Share of the faces between the struts screened with dots' }),
    S('Print', 'rough', 'Roughness', 0, 100, 55, { unit: '%', rand: [10, 65], hint: 'How rough the edges of the struts and the dots print' }),
    S('Print', 'paper', 'Paper', 0, 100, 30, { unit: '%', rand: [30, 85], hint: 'How much the paper\'s tooth shows through the inks' }),
    { section: 'Movement', key: 'turning', label: 'Turning', type: 'seg', def: 'sway', hint: 'How the ball moves in the animation: sways (its front tipping round a circle and back), spins (whole turns a loop) or holds still',
      options: [{ value: 'sway', label: 'Sway' }, { value: 'spin', label: 'Spin' }, { value: 'still', label: 'Still' }] },
    S('Movement', 'swing', 'Swing', 0, 60, 18, { unit: '°', rand: [6, 32], when: moving('sway'), hint: 'How far the ball tips as it sways' }),
    S('Movement', 'turns', 'Turns', 1, 4, 1, { when: moving('spin'), hint: 'How many whole turns the ball spins a loop (at Motion 1)' }),
    S('Movement', 'drift', 'Drift', 0, 100, 50, { unit: '%', rand: [0, 80], hint: 'How far the cloud\'s grain drifts round in a loop' }),
    S('Movement', 'swell', 'Swell', 0, 100, 50, { unit: '%', rand: [0, 70], hint: 'How much the cloud swells and shrinks in a loop' }),
  ];
  const DEF = Object.fromEntries(PARAMS.map((d) => [d.key, d.def]));
  const num = (p, k) => { const v = +p[k]; return Number.isFinite(v) ? v : DEF[k]; };

  /* ---- constants ------------------------------------------------------------------------ */
  const K = {
    tile: 1024,            // the grain's tile side (texels; a power of 2)
    texAmps: [0.15, 0.3, 0.85, 0.85, 0.25, 0.06], // its lattices' weights, 16 cells across the tile to 512
    texel: 0.0011,         // a texel of the grain at Grain 100 %, in the frame's short side
    roughTexel: 0.0009,    // ... and of the struts' and dots' rough edges
    rough: 0.0018,         // how far those edges wander at Roughness 100 % (a standard deviation), in the short side
    jitter: 0.45,          // how far a node is nudged at Jitter 100 %, in its struts' length
    lift: 0.07,            // ... and in or out from the ball, in its radius
    dotPitch: 0.026,       // the dot screen's pitch, in the short side ...
    dotAngle: 15,          // ... its angle (degrees) ...
    dotR: [0.15, 0.31],    // ... a dot's radius, in the pitch ...
    dotJit: 0.16,          // ... and how far it sits off its place, in the pitch
    inset: 1.4,            // a dotted face keeps this many strut half-widths clear of its struts
    rivet: [0.24, 0.32],   // a rivet hole's radius, in its node's
    lumpR: [0.15, 0.32],   // a cloud lump's size (a standard deviation), in the short side
    lumpy: 0.8,            // how much a broad wander bends the cloud's outline (against a lump's height)
    lumpTexel: 0.02,       // ... its texel, in the short side
    erode: 0.13,           // how far in from the cloud's outline the grain decides at Erosion 100 % (a standard deviation), in the short side
    flip: [0.3, 0.6],      // the struts turn from ink to gaps this far into the cloud, give or take this much (in Erosion's reach)
    faceVar: 1.6,          // how far a face leans toward solid or broken at Patches 100 % (in Erosion's reach) ...
    core: 1.2,             // ... and how deep into the cloud counts against it at Patches over 0 (in Erosion's reach)
    out: 0.6,              // the grain reaches this much less far out of the cloud than into it (clean ground round it)
    drift: 0.03,           // how far the grain drifts round at Drift 100 % and Motion 1, in the short side
    swell: 0.12,           // how much more and less of the frame the cloud covers at Swell 100 % and Motion 1
    paper: 0.2,            // the paper's tooth at Paper 100 % (how much it lightens and darkens)
    grid: 8,               // the cloud's lumps are read off a grid this many pixels apart
  };

  /* ---- textures ------------------------------------------------------------------------- */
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
  let TEX = null, GT = 1, PAPER = null, texKey = '';
  const PT = 256; // (the paper's tile)
  function textures() {
    const key = K.texAmps.join();
    if (TEX && texKey === key) return;
    texKey = key;
    cache = { key: '', L: null }; // (the cloud's outline reads the grain too)
    const n = K.tile, M = n - 1;
    // the grain: broad swells down to fine specks
    TEX = noiseTile(n, [16, 32, 64, 128, 256, 512], K.texAmps, 0x40de);
    // how steep it is, on average, a texel (for smoothing the cloud's edges by a pixel)
    let g = 0;
    for (let y = 0; y < n; y += 2) for (let x = 0; x < n; x += 2) {
      const i = y * n + x, dx = TEX[y * n + ((x + 1) & M)] - TEX[i], dy = TEX[((y + 1) & M) * n + x] - TEX[i];
      g += dx * dx + dy * dy;
    }
    GT = Math.sqrt(g / ((n / 2) * (n / 2)));
    // the paper: fine grit, lit from the top left (a little relief), over a faint mottle
    const pg = noiseTile(PT, [64, 128, 256], [0.55, 1, 0.8], 0xbeef), mo = noiseTile(PT, [8, 16, 32], [1, 0.7, 0.5], 0xface);
    PAPER = new Float32Array(PT * PT);
    for (let y = 0; y < PT; y++) for (let x = 0; x < PT; x++) {
      const i = y * PT + x, up = ((y + PT - 1) % PT) * PT + ((x + PT - 1) % PT);
      PAPER[i] = 0.6 * pg[i] + 0.4 * (pg[i] - pg[up]) + 0.35 * mo[i];
    }
    let v = 0;
    for (let i = 0; i < PAPER.length; i++) v += PAPER[i] * PAPER[i];
    const k = 1 / Math.sqrt(v / PAPER.length);
    for (let i = 0; i < PAPER.length; i++) PAPER[i] = clamp(PAPER[i] * k, -3, 3) / 3;
  }
  // the grain at (u, v) texels, smoothly between them
  function texAt(u, v) {
    const n = K.tile, M = n - 1, T = TEX, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv;
    const x0 = iu & M, x1 = (iu + 1) & M, r0 = (iv & M) * n, r1 = ((iv + 1) & M) * n;
    const a = T[r0 + x0] + (T[r0 + x1] - T[r0 + x0]) * fu, b = T[r1 + x0] + (T[r1 + x1] - T[r1 + x0]) * fu;
    return a + (b - a) * fv;
  }

  /* ---- the ball ---------------------------------------------------------------------------- */
  // A sphere divided into triangles: an icosahedron's faces cut into f x f smaller ones, pushed out onto the
  // sphere. Its nodes (x, y, z), its faces (three nodes) and its struts (two), the same every time for one f.
  const balls = new Map();
  let cache = { key: '', L: null };
  function geodesic(f) {
    if (balls.has(f)) return balls.get(f);
    const t = (1 + Math.sqrt(5)) / 2;
    const IV = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
    const IF = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
    const V = [], seen = new Map(), faces = [];
    const node = (x, y, z) => {
      const l = Math.hypot(x, y, z);
      x /= l; y /= l; z /= l;
      const key = Math.round(x * 1e5) + ',' + Math.round(y * 1e5) + ',' + Math.round(z * 1e5);
      let i = seen.get(key);
      if (i === undefined) { i = V.length / 3; V.push(x, y, z); seen.set(key, i); }
      return i;
    };
    for (const [a, b, c] of IF) {
      const A = IV[a], B = IV[b], C = IV[c], at = [];
      for (let i = 0; i <= f; i++) {
        const row = [];
        for (let j = 0; j <= f - i; j++) {
          const u = i / f, v = j / f, w = 1 - u - v;
          row.push(node(A[0] * w + B[0] * u + C[0] * v, A[1] * w + B[1] * u + C[1] * v, A[2] * w + B[2] * u + C[2] * v));
        }
        at.push(row);
      }
      for (let i = 0; i < f; i++) for (let j = 0; j < f - i; j++) {
        faces.push([at[i][j], at[i + 1][j], at[i][j + 1]]);
        if (j < f - i - 1) faces.push([at[i + 1][j], at[i + 1][j + 1], at[i][j + 1]]);
      }
    }
    const E = new Map();
    for (const fc of faces) for (let k = 0; k < 3; k++) {
      const p = fc[k], q = fc[(k + 1) % 3], lo = Math.min(p, q), hi = Math.max(p, q), key = lo * 65536 + hi;
      if (!E.has(key)) E.set(key, [lo, hi]);
    }
    const out = { V: Float64Array.from(V), faces, edges: [...E.values()] };
    let len = 0;
    for (const [a, b] of out.edges) len += Math.hypot(out.V[3 * a] - out.V[3 * b], out.V[3 * a + 1] - out.V[3 * b + 1], out.V[3 * a + 2] - out.V[3 * b + 2]);
    out.len = len / out.edges.length; // (a strut's length, on average)
    balls.set(f, out);
    return out;
  }

  // a turn of `a` radians round the axis (x, y, z) (of length 1), as a 3 x 3 matrix (rows)
  function turnM(x, y, z, a) {
    const c = Math.cos(a), s = Math.sin(a), k = 1 - c;
    return [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
  }
  function mulM(A, B) {
    const C = new Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[3 * i + j] = A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j];
    return C;
  }
  const transposeM = (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];

  // Everything that only changes with the settings: the ball (its nodes nudged, its struts and faces picked),
  // the way it faces, and the cloud's lumps (with how high they stand over the frame, sorted, to find how
  // high the cloud's edge is for any share of the frame).
  function model(seed, p, W, H) {
    textures();
    const Sh = Math.min(W, H), f = Math.round(clamp(num(p, 'detail'), 1, 12)), G = geodesic(f), nv = G.V.length / 3, salt = seed | 0;
    const rng = PL.rng.create((hash(salt, 0x40de, 3, 1) * 4294967296) >>> 0);
    // the nodes, nudged (each the same way at any Jitter) and lifted in or out
    const jit = clamp01(num(p, 'jitter') / 100), V = new Float64Array(G.V.length), d = K.jitter * jit * G.len;
    for (let i = 0; i < nv; i++) {
      const x = G.V[3 * i], y = G.V[3 * i + 1], z = G.V[3 * i + 2];
      const gx = hash(i, f, 1, salt) + hash(i, f, 2, salt) - 1, gy = hash(i, f, 3, salt) + hash(i, f, 4, salt) - 1, gz = hash(i, f, 5, salt) + hash(i, f, 6, salt) - 1;
      const dot = gx * x + gy * y + gz * z, lift = 1 + K.lift * jit * (2 * hash(i, f, 7, salt) - 1);
      V[3 * i] = x * lift + d * (gx - dot * x);
      V[3 * i + 1] = y * lift + d * (gy - dot * y);
      V[3 * i + 2] = z * lift + d * (gz - dot * z);
    }
    // the struts left in (more gaps leave out more of the same ones), the nodes they meet at, the rivets
    const gaps = clamp01(num(p, 'gaps') / 100), edges = [], deg = new Uint16Array(nv), has = new Set();
    for (const [a, b] of G.edges) if (hash(a, b, f, salt ^ 0x9a95) >= gaps) { edges.push(a, b); deg[a]++; deg[b]++; has.add(a * 65536 + b); }
    const riv = clamp01(num(p, 'rivets') / 100), nodes = [];
    for (let i = 0; i < nv; i++) {
      if (!deg[i]) continue;
      const r = hash(i, f, 11, salt), holes = r < riv ? (hash(i, f, 12, salt) < 0.6 ? 1 : 2) : 0;
      nodes.push(i, holes, hash(i, f, 13, salt) * TAU);
    }
    // the faces screened with dots: whole triangles (all three struts there)
    const dots = clamp01(num(p, 'dots') / 100), dotted = [];
    G.faces.forEach((fc, k) => {
      if (hash(k, f, 21, salt) >= dots) return;
      const ok = [0, 1, 2].every((j) => { const a = fc[j], b = fc[(j + 1) % 3]; return has.has(Math.min(a, b) * 65536 + Math.max(a, b)); });
      if (ok) dotted.push(fc[0], fc[1], fc[2]);
    });
    // which way it faces: a side of its own (the seed), then Turn and Tilt
    let q0 = rng.next() * 2 - 1, q1 = rng.next() * 2 - 1, q2 = rng.next() * 2 - 1, q3 = rng.next() * 2 - 1;
    const ql = Math.hypot(q0, q1, q2, q3) || 1;
    q0 /= ql; q1 /= ql; q2 /= ql; q3 /= ql;
    const Rs = [1 - 2 * (q2 * q2 + q3 * q3), 2 * (q1 * q2 - q0 * q3), 2 * (q1 * q3 + q0 * q2), 2 * (q1 * q2 + q0 * q3), 1 - 2 * (q1 * q1 + q3 * q3), 2 * (q2 * q3 - q0 * q1),
      2 * (q1 * q3 - q0 * q2), 2 * (q2 * q3 + q0 * q1), 1 - 2 * (q1 * q1 + q2 * q2)];
    const R0 = mulM(turnM(1, 0, 0, (num(p, 'tilt') * Math.PI) / 180), mulM(turnM(0, 1, 0, (num(p, 'turn') * Math.PI) / 180), Rs));
    // the camera: Depth 0 % far off (flat), 100 % close
    const dep = clamp01(num(p, 'depth') / 100), dist = 1 + K.lift + 0.22 + 9 * (1 - dep) * (1 - dep);
    // the cloud's lumps round the middle of the frame
    const nl = Math.round(clamp(num(p, 'lumps'), 1, 24)), spread = clamp01(num(p, 'spread') / 100), lumps = [];
    for (let i = 0; i < nl; i++) {
      const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * spread * 0.55 * Sh;
      lumps.push(W / 2 + r * Math.cos(a), H / 2 + r * Math.sin(a), Sh * rng.float(K.lumpR[0], K.lumpR[1]), rng.float(0.75, 1.15));
    }
    const lo = [rng.next() * K.tile, rng.next() * K.tile]; // (where the outline's wander is read)
    // each face's lean toward printing solid or broken (-1..1), and which way round the faces at the front run
    const tone = new Float32Array(G.faces.length);
    for (let k = 0; k < tone.length; k++) tone[k] = 2 * hash(k, f, 41, salt) - 1;
    const [a0, b0, c0] = G.faces[0], P = G.V;
    const ux = P[3 * b0] - P[3 * a0], uy = P[3 * b0 + 1] - P[3 * a0 + 1], uz = P[3 * b0 + 2] - P[3 * a0 + 2], vx = P[3 * c0] - P[3 * a0], vy = P[3 * c0 + 1] - P[3 * a0 + 1], vz = P[3 * c0 + 2] - P[3 * a0 + 2];
    const out = (uy * vz - uz * vy) * P[3 * a0] + (uz * vx - ux * vz) * P[3 * a0 + 1] + (ux * vy - uy * vx) * P[3 * a0 + 2] > 0;
    const L = { Sh, f, G, V, nv, edges, nodes, dotted, R0, dist, lumps, lo, salt, tone, wind: out ? -1 : 1, ns: edges.length / 2 };
    // how high the lumps stand over the whole frame (a grid of 48 x 48), sorted
    const N = 48, hs = new Float32Array(N * N);
    let m = 0, v2 = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const h = lumpAt(L, ((i + 0.5) / N) * W, ((j + 0.5) / N) * H);
      hs[j * N + i] = h; m += h; v2 += h * h;
    }
    m /= N * N;
    L.hsd = Math.sqrt(Math.max(1e-9, v2 / (N * N) - m * m)); // (their spread)
    L.heights = hs.sort();
    return L;
  }
  // how high the cloud's lumps stand at (x, y) (frame units): a bell for each, bent by a broad wander
  function lumpAt(L, x, y) {
    let h = 0;
    const Lm = L.lumps;
    for (let k = 0; k < Lm.length; k += 4) {
      const dx = x - Lm[k], dy = y - Lm[k + 1], s = Lm[k + 2];
      h += Lm[k + 3] * Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
    }
    return h + K.lumpy * texAt(L.lo[0] + x / (K.lumpTexel * L.Sh), L.lo[1] + y / (K.lumpTexel * L.Sh)) * 0.5;
  }
  // how high the cloud's edge is for it to cover this share of the frame
  function edgeFor(L, share) {
    const hs = L.heights, n = hs.length, q = clamp((1 - share) * n, 0, n - 1), i = Math.floor(q), f = q - i;
    if (share <= 0) return hs[n - 1] + 10;
    if (share >= 1) return hs[0] - 10;
    return hs[i] + (hs[Math.min(n - 1, i + 1)] - hs[i]) * f;
  }

  function prepare(seed, p, W, H) {
    const key = JSON.stringify([seed, p.detail, p.jitter, p.gaps, p.rivets, p.dots, p.turn, p.tilt, p.depth, p.lumps, p.spread, W, H]);
    if (cache.key !== key) cache = { key, L: model(seed, p, W, H) };
    return cache.L;
  }

  /* ---- drawing ----------------------------------------------------------------------------- */
  // A strut: a line with round ends, half as wide as r0 at (ax, ay) and r1 at (bx, by) (pixels), into the cover
  // A (where it covers more than what is there). Its edges wander by the grain read at tx0 + x ts, ty0 + y ts
  // (texels) by up to rough pixels (a standard deviation).
  function strut(A, cw, ch, ax, ay, r0, bx, by, r1, rough, tx0, ty0, ts) {
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
    if (L2 < 1e-6) return; // (its node covers it)
    const iL = 1 / Math.sqrt(L2), iL2 = 1 / L2, dr = r1 - r0, reach = 2.5 * rough + 1, rm = Math.max(r0, r1) + reach;
    const along = Math.abs(dx) >= Math.abs(dy); // (step along x, down each column; else along y, across each row)
    const n0 = along ? Math.max(0, Math.floor(Math.min(ax, bx) - rm)) : Math.max(0, Math.floor(Math.min(ay, by) - rm));
    const n1 = along ? Math.min(cw - 1, Math.ceil(Math.max(ax, bx) + rm)) : Math.min(ch - 1, Math.ceil(Math.max(ay, by) + rm));
    const sl = along ? dy / dx : dx / dy, he = rm * Math.sqrt(1 + sl * sl), mMax = along ? ch - 1 : cw - 1;
    const lo = along ? Math.min(ax, bx) : Math.min(ay, by), hi = along ? Math.max(ax, bx) : Math.max(ay, by);
    // along the column (or row): how far along the strut (t) and off its line (d) change a pixel
    const tStep = along ? dy * iL2 : dx * iL2, dStep = along ? -dx * iL : dy * iL;
    for (let i = n0; i <= n1; i++) {
      const ic = i < lo ? lo : i > hi ? hi : i, jc = along ? ay + (ic - ax) * sl : ax + (ic - ay) * sl;
      const m0 = Math.max(0, Math.floor(jc - he)), m1 = Math.min(mMax, Math.ceil(jc + he));
      const x0 = along ? i : m0, y0 = along ? m0 : i;
      let t = ((x0 - ax) * dx + (y0 - ay) * dy) * iL2, d = ((x0 - ax) * dy - (y0 - ay) * dx) * iL;
      for (let j = m0; j <= m1; j++, t += tStep, d += dStep) {
        let f;
        if (t >= 0 && t <= 1) f = r0 + dr * t - (d < 0 ? -d : d);
        else { // (past an end: round)
          const x = along ? i : j, y = along ? j : i, ex = t < 0 ? ax : bx, ey = t < 0 ? ay : by;
          f = (t < 0 ? r0 : r1) - Math.sqrt((x - ex) * (x - ex) + (y - ey) * (y - ey));
        }
        if (f <= -reach) continue;
        const x = along ? i : j, y = along ? j : i;
        if (rough > 0 && f < reach) f += rough * texAt(tx0 + x * ts, ty0 + y * ts);
        if (f <= -0.5) continue;
        const c = f >= 0.5 ? 1 : f + 0.5, o = y * cw + x;
        if (c > A[o]) A[o] = c;
      }
    }
  }
  // A node: a disc of radius r at (cx, cy) (pixels), into the cover A; holes > 0: punch that many rivet holes
  // out of whatever is there instead (turned by `a`).
  function disc(A, cw, ch, cx, cy, r, rough, tx0, ty0, ts, holes, a) {
    if (holes) {
      const hr = r * (K.rivet[0] + (K.rivet[1] - K.rivet[0]) * ((a * 7.3) % 1)), off = holes === 1 ? r * 0.12 : r * 0.42;
      for (let k = 0; k < holes; k++) {
        const hx = cx + off * Math.cos(a + k * Math.PI), hy = cy + off * Math.sin(a + k * Math.PI);
        const x0 = Math.max(0, Math.floor(hx - hr - 1)), x1 = Math.min(cw - 1, Math.ceil(hx + hr + 1)), y0 = Math.max(0, Math.floor(hy - hr - 1)), y1 = Math.min(ch - 1, Math.ceil(hy + hr + 1));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const c = hr - Math.hypot(x - hx, y - hy) + 0.5;
          if (c > 0) { const o = y * cw + x; A[o] *= c >= 1 ? 0 : 1 - c; }
        }
      }
      return;
    }
    const reach = 2.5 * rough + 1, R = r + reach;
    const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(cw - 1, Math.ceil(cx + R)), y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(ch - 1, Math.ceil(cy + R));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let f = r - Math.hypot(x - cx, y - cy);
      if (f < -reach) continue;
      if (rough > 0 && f < reach) f += rough * texAt(tx0 + x * ts, ty0 + y * ts);
      if (f <= -0.5) continue;
      const c = f >= 0.5 ? 1 : f + 0.5, o = y * cw + x;
      if (c > A[o]) A[o] = c;
    }
  }
  // A face screened with dots: the triangle (pixels) less a margin of `inset` pixels along its struts, over a
  // screen of dots fixed to the paper (pitch, angle and place in frame units: mx, my, ms map the pixels there).
  function dotted(C, cw, ch, P, inset, mx, my, ms, rough, tx0, ty0, ts) {
    let [ax, ay, bx, by, cx, cy] = P;
    if ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax) < 0) { [bx, by, cx, cy] = [cx, cy, bx, by]; } // (clockwise on the screen)
    const E = [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]].map(([x0, y0, x1, y1]) => {
      const l = Math.hypot(x1 - x0, y1 - y0) || 1;
      return [-(y1 - y0) / l, (x1 - x0) / l, x0, y0]; // (inward normal, a point)
    });
    const [n0x, n0y, p0x, p0y] = E[0], [n1x, n1y, p1x, p1y] = E[1], [n2x, n2y, p2x, p2y] = E[2];
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(cw - 1, Math.ceil(Math.max(ax, bx, cx)));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(ch - 1, Math.ceil(Math.max(ay, by, cy)));
    const pitch = K.dotPitch * DS, sc = dotScreen(mx, my, ms, cw, ch, pitch), { ca, sa, u0, v0, nu, JU, JV, RR } = sc, px = ms / pitch;
    const du = (ms * ca) / pitch, dv = (-ms * sa) / pitch, reach = 2.5 * rough + 1;
    for (let y = y0; y <= y1; y++) {
      const wy = my + (y + 0.5) * ms, wx0 = mx + (x0 + 0.5) * ms;
      let u = (wx0 * ca + wy * sa) / pitch, v = (-wx0 * sa + wy * ca) / pitch;
      for (let x = x0; x <= x1; x++, u += du, v += dv) {
        const d0 = n0x * (x - p0x) + n0y * (y - p0y), d1 = n1x * (x - p1x) + n1y * (y - p1y), d2 = n2x * (x - p2x) + n2y * (y - p2y);
        const fc = (d0 < d1 ? (d0 < d2 ? d0 : d2) : d1 < d2 ? d1 : d2) - inset + 0.5;
        if (fc <= 0) continue;
        // the dots: the four screen places round it, each dot its own size and a little off its place
        const k = (Math.floor(v) - v0) * nu + (Math.floor(u) - u0);
        let best = -1e9;
        for (let q = 0; q < 4; q++) {
          const kk = k + (q & 1) + (q >> 1) * nu, eu = u - JU[kk], ev = v - JV[kk], e = RR[kk] - Math.sqrt(eu * eu + ev * ev);
          if (e > best) best = e;
        }
        best /= px; // (pixels inside the dot)
        if (best <= -reach) continue;
        if (rough > 0 && best < reach) best += 0.7 * rough * texAt(tx0 + x * ts + 57, ty0 + y * ts + 91);
        const dc = best + 0.5;
        if (dc <= 0) continue;
        const c = (fc >= 1 ? 1 : fc) * (dc >= 1 ? 1 : dc), o = y * cw + x;
        if (c > C[o]) C[o] = c;
      }
    }
  }
  // The dot screen over the part of the frame painted (kept for the last one): for each place on its turned grid,
  // where its dot sits and how big it is.
  let screen = null;
  function dotScreen(mx, my, ms, cw, ch, pitch) {
    const key = [mx, my, ms, cw, ch, pitch].join();
    if (screen && screen.key === key) return screen;
    const an = (K.dotAngle * Math.PI) / 180, ca = Math.cos(an), sa = Math.sin(an);
    const cs = [[mx, my], [mx + cw * ms, my], [mx, my + ch * ms], [mx + cw * ms, my + ch * ms]].map(([x, y]) => [(x * ca + y * sa) / pitch, (-x * sa + y * ca) / pitch]);
    const u0 = Math.floor(Math.min(...cs.map((c) => c[0]))) - 2, u1 = Math.ceil(Math.max(...cs.map((c) => c[0]))) + 3;
    const v0 = Math.floor(Math.min(...cs.map((c) => c[1]))) - 2, v1 = Math.ceil(Math.max(...cs.map((c) => c[1]))) + 3;
    const nu = u1 - u0 + 1, nv = v1 - v0 + 1, JU = new Float32Array(nu * nv), JV = new Float32Array(nu * nv), RR = new Float32Array(nu * nv);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const gu = u0 + i, gv = v0 + j, k = j * nu + i;
      JU[k] = gu + (hash(gu, gv, 31, 7) - 0.5) * 2 * K.dotJit;
      JV[k] = gv + (hash(gu, gv, 32, 7) - 0.5) * 2 * K.dotJit;
      RR[k] = K.dotR[0] + (K.dotR[1] - K.dotR[0]) * hash(gu, gv, 33, 7);
    }
    screen = { key, ca, sa, u0, v0, nu, nv, JU, JV, RR };
    return screen;
  }
  let DS = 1; // (the frame's short side, for the dot screen)

  // The paper's tooth over a canvas (fixed to the frame, in 1080ths of its long side): -1..1 a pixel, from two
  // readings of the paper tile at different scales (so it never shows a repeat), smoothly between its texels.
  // Kept for the last size or two.
  const papers = [];
  function paperFor(cw, ch) {
    for (const q of papers) if (q.cw === cw && q.ch === ch) return q.a;
    const TM = PT - 1, pu = 1 / Math.max(0.35, Math.max(cw, ch) / 1080), a = new Float32Array(cw * ch);
    const axis = (n, sc, off) => {
      const I0 = new Int32Array(n), I1 = new Int32Array(n), FR = new Float32Array(n);
      for (let i = 0; i < n; i++) { const t = i * sc + off, f = Math.floor(t); I0[i] = f & TM; I1[i] = (f + 1) & TM; FR[i] = t - f; }
      return [I0, I1, FR];
    };
    const [X0, X1, FX] = axis(cw, pu, 0), [Y0, Y1, FY] = axis(ch, pu, 0), [U0, U1, FU] = axis(cw, pu * 0.71, 97), [V0, V1, FV] = axis(ch, pu * 0.71, 31);
    const P_ = PAPER;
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

  // the cover buffers, kept for the last size
  let bufs = null;
  function buffers(n) {
    if (!bufs || bufs.n !== n) bufs = { n, A: new Float32Array(n), B: new Float32Array(n), C: new Float32Array(n), SD: new Float32Array(n), FI: new Int32Array(n) };
    else { bufs.A.fill(0); bufs.C.fill(0); }
    return bufs;
  }

  // How the ball is turned at t (frame 1: not at all): swaying, its front tips round a circle, by Swing at the
  // most (half way round), and back; spinning, it turns round its upright `turns` whole times a loop.
  function motion(p, t, amount) {
    const mode = p.turning || 'sway';
    if (!(amount > 0) || mode === 'still') return null;
    if (mode === 'spin') {
      const n = Math.max(1, Math.round(clamp(num(p, 'turns'), 1, 12) * amount));
      return turnM(0, 1, 0, TAU * n * t);
    }
    const a = (clamp(num(p, 'swing'), 0, 90) * Math.PI * Math.min(2, amount)) / 360; // (two half tips make the whole)
    if (!(a > 0)) return null;
    const th = TAU * t;
    return mulM(turnM(Math.cos(th), Math.sin(th), 0, a), transposeM(turnM(1, 0, 0, a)));
  }

  let pvImg = null;
  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, preview = false, map, transparent = false }) {
    textures();
    const amount = anim ? Math.max(0, anim.amount) : 0;
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const L = prepare(seed | 0, p, W, H), Sh = L.Sh, tt = ((t % 1) + 1) % 1;
    DS = Sh;
    const n = cw * ch, { A, B, C, SD, FI } = buffers(n);
    // the grain's place: drifting round a small circle (frame 1: where it starts)
    const gs = K.texel * Sh * clamp(num(p, 'grain'), 10, 1000) / 100, dr = (amount * K.drift * Sh * clamp01(num(p, 'drift') / 100)) / gs;
    const gx0 = dr * (Math.cos(TAU * tt) - 1), gy0 = dr * Math.sin(TAU * tt);
    const rs = K.roughTexel * Sh, rtx0 = (mx + 0.5 * ms) / rs + 311, rty0 = (my + 0.5 * ms) / rs + 173, rts = ms / rs;
    const rough = (K.rough * Sh * clamp01(num(p, 'rough') / 100)) / ms;

    // ---- the ball, turned and seen in perspective
    const Rm = motion(p, tt, amount), R = Rm ? mulM(Rm, L.R0) : L.R0, V = L.V, nv = L.nv, dist = L.dist;
    const rad = (clamp(num(p, 'size'), 1, 2000) / 100) * Sh, cxw = (num(p, 'across') / 100) * W, cyw = (num(p, 'down') / 100) * H;
    const PX = new Float32Array(nv), PY = new Float32Array(nv), PF = new Float32Array(nv), PZ = new Float32Array(nv);
    for (let i = 0; i < nv; i++) {
      const x = V[3 * i], y = V[3 * i + 1], z = V[3 * i + 2];
      const X = R[0] * x + R[1] * y + R[2] * z, Y = R[3] * x + R[4] * y + R[5] * z, Z = R[6] * x + R[7] * y + R[8] * z;
      const f = dist / (dist - Z);
      PF[i] = f;
      PZ[i] = Z;
      PX[i] = (cxw + rad * X * f - mx) / ms - 0.5;
      PY[i] = (cyw - rad * Y * f - my) / ms - 0.5;
    }
    const taper = clamp01(num(p, 'taper') / 100), hw = (0.5 * clamp(num(p, 'width'), 0, 200) * 0.001 * Sh) / ms;
    const tp = 1.2 * taper, half = (i) => hw * Math.pow(PF[i], tp); // (a strut's half width at node i: as set at the ball's middle, wider in front)

    // ---- which face at the front of the ball each pixel lies in (the cloud prints more or less solid face by face)
    const pv = clamp01(num(p, 'patches') / 100);
    if (pv > 0) {
      FI.fill(-1);
      const FC = L.G.faces;
      for (let k = 0; k < FC.length; k++) {
        const [a, b, c] = FC[k];
        let ax = PX[a], ay = PY[a], bx = PX[b], by = PY[b], cx = PX[c], cy = PY[c];
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (area * L.wind <= 0) continue; // (facing away)
        if (area < 0) { [bx, by, cx, cy] = [cx, cy, bx, by]; }
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(cw - 1, Math.ceil(Math.max(ax, bx, cx)));
        const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(ch - 1, Math.ceil(Math.max(ay, by, cy)));
        if (x0 > x1 || y0 > y1) continue;
        const e0x = ay - by, e0y = bx - ax, e1x = by - cy, e1y = cx - bx, e2x = cy - ay, e2y = ax - cx, eps = -1e-6; // (inside: all three at least 0)
        for (let y = y0; y <= y1; y++) {
          for (let x = x0, o = y * cw + x0; x <= x1; x++, o++) {
            if ((x - ax) * e0x + (y - ay) * e0y < eps || (x - bx) * e1x + (y - by) * e1y < eps || (x - cx) * e2x + (y - cy) * e2y < eps) continue;
            FI[o] = k;
          }
        }
      }
    }
    const TF = L.tone, pE = K.faceVar * pv; // (each face's lean toward solid or broken, in Erosion's reach)

    // ---- the cloud: how far in from its outline each pixel lies (its lumps' height over how steeply they rise,
    // read off a coarse grid), against the grain: within about Erosion of the outline, the grain decides
    const share = clamp01(clamp01(num(p, 'cloud') / 100) + (amount > 0 ? K.swell * clamp01(num(p, 'swell') / 100) * Math.min(2, amount) * Math.sin(TAU * tt) : 0));
    const edge = edgeFor(L, share), Ez = (K.erode * clamp01(num(p, 'erosion') / 100) * Sh) / ms; // (pixels)
    const g = K.grid, gw = Math.ceil(cw / g) + 2, gh = Math.ceil(ch / g) + 2, FG = new Float32Array(gw * gh), SG = new Float32Array(gw * gh), WG = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const wx = mx + (i * g + 0.5) * ms, wy = my + (j * g + 0.5) * ms;
      FG[j * gw + i] = lumpAt(L, wx, wy);
      WG[j * gw + i] = texAt((wx / gs + gx0) * 0.25 + 71, (wy / gs + gy0) * 0.25 + 29); // (a broad reading of the grain, for where the struts turn)
    }
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(gw - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(gh - 1, j + 1);
      const a = (FG[j * gw + i1] - FG[j * gw + i0]) / ((i1 - i0) * g), b = (FG[j1 * gw + i] - FG[j0 * gw + i]) / ((j1 - j0) * g);
      SG[j * gw + i] = clamp((FG[j * gw + i] - edge) / Math.max(1e-7, Math.hypot(a, b)), -1e5, 1e5);
    }
    // (however deep into the cloud, a face can lean it back toward broken: the depth that counts stops at core)
    const core = K.core * Ez, TC = 3.2, aa = 1 / Math.sqrt((Ez * GT * ms / gs) ** 2 + 1), ig = 1 / g, du = ms / gs;
    const ko = K.out, sure = TC * Ez + 0.5 / aa, reach = sure + pE * Ez; // (beyond `sure`, the grain cannot change it ...
    const sureO = ko * TC * Ez + 0.5 / aa, reachO = sureO + pE * Ez; // ... nor, outside, beyond `sureO`)
    if (share > 0) {
      for (let y = 0, o = 0; y < ch; y++) {
        const fy = y * ig, j = Math.floor(fy), wy = fy - j, r0 = j * gw, r1 = r0 + gw;
        const v0 = (my + (y + 0.5) * ms) / gs + gy0;
        let u = (mx + 0.5 * ms) / gs + gx0;
        for (let x = 0; x < cw; x++, o++, u += du) {
          const fx = x * ig, i = fx | 0, wx = fx - i;
          const st = SG[r0 + i] + (SG[r0 + i + 1] - SG[r0 + i]) * wx, sb = SG[r1 + i] + (SG[r1 + i + 1] - SG[r1 + i]) * wx;
          let v = st + (sb - st) * wy;
          if (pv > 0 && v > core) v = core;
          SD[o] = v;
          if (v >= reach) { B[o] = 1; continue; }
          if (v <= -reachO) { B[o] = 0; continue; }
          if (pv > 0) { const fi = FI[o]; if (fi >= 0) v += pE * Ez * TF[fi]; }
          if (v >= sure) { B[o] = 1; continue; }
          if (v <= -sureO) { B[o] = 0; continue; }
          if (Ez > 0) {
            let T = texAt(u, v0);
            T = T > TC ? TC : T < -TC ? -TC : T;
            v += Ez * (T > 0 ? ko * T : T);
          }
          const c = 0.5 + v * aa;
          B[o] = c <= 0 ? 0 : c >= 1 ? 1 : c;
        }
      }
    } else { B.fill(0); SD.fill(-1e5); }

    // ---- dotted faces (under the cloud)
    const DT = L.dotted;
    for (let k = 0; k < DT.length; k += 3) {
      const a = DT[k], b = DT[k + 1], c = DT[k + 2];
      if (Math.max(PX[a], PX[b], PX[c]) < 0 || Math.min(PX[a], PX[b], PX[c]) > cw || Math.max(PY[a], PY[b], PY[c]) < 0 || Math.min(PY[a], PY[b], PY[c]) > ch) continue;
      const ins = K.inset * (half(a) + half(b) + half(c)) / 3 + 0.5;
      dotted(C, cw, ch, [PX[a], PY[a], PX[b], PY[b], PX[c], PY[c]], ins, mx, my, ms, rough, rtx0, rty0, rts);
    }
    // ---- the struts
    const E = L.edges, pad = hw * 4 + 4;
    let shown = 0, hwMax = 0;
    if (hw > 0) {
      for (let k = 0; k < E.length; k += 2) {
        const a = E[k], b = E[k + 1];
        if (Math.max(PX[a], PX[b]) < -pad || Math.min(PX[a], PX[b]) > cw + pad || Math.max(PY[a], PY[b]) < -pad || Math.min(PY[a], PY[b]) > ch + pad) continue;
        const ra = half(a), rb = half(b);
        strut(A, cw, ch, PX[a], PY[a], ra, PX[b], PY[b], rb, rough, rtx0, rty0, rts);
        if (ra > hwMax) hwMax = ra;
        if (rb > hwMax) hwMax = rb;
        shown++;
      }
      // the nodes, then their rivet holes
      const nk = clamp(num(p, 'nodes'), 0, 1000) / 100, ND = L.nodes;
      if (nk > 0) {
        for (let k = 0; k < ND.length; k += 3) {
          const i = ND[k], r = half(i) * nk;
          if (PX[i] < -r - 2 || PX[i] > cw + r + 2 || PY[i] < -r - 2 || PY[i] > ch + r + 2) continue;
          disc(A, cw, ch, PX[i], PY[i], r, rough, rtx0, rty0, rts, 0, 0);
          if (r > hwMax) hwMax = r;
        }
        for (let k = 0; k < ND.length; k += 3) {
          const i = ND[k], holes = ND[k + 1], r = half(i) * nk;
          if (!holes || r < 2.5 || PX[i] < -r - 2 || PX[i] > cw + r + 2 || PY[i] < -r - 2 || PY[i] > ch + r + 2) continue;
          disc(A, cw, ch, PX[i], PY[i], r, 0, 0, 0, 0, holes, ND[k + 2]);
        }
      }
    }

    // ---- the print: the struts over the cloud, inked where it breaks up or is not, gaps where it is mostly ink
    // (by the faces either side of them too, so a strut round a solid face is a gap all along it); the cloud
    // covers the dots
    const ncol = colors.length, rgb = colors.map((c) => PL.color.hexToRgb(c));
    const G0 = rgb[0], N0 = rgb[1], C0 = rgb[ncol >= 3 ? 2 : 1], D0 = rgb[ncol >= 4 ? 3 : ncol >= 3 ? 2 : 1];
    const pk = K.paper * clamp01(num(p, 'paper') / 100), PAP = pk > 0 ? paperFor(cw, ch) : null;
    const q0 = K.flip[0] * Ez, qv = K.flip[1] * Ez, aq = 1 / Math.sqrt((qv * GT * ms / (4 * gs)) ** 2 + 1);
    const look = Math.max(1, Math.min(Math.ceil(hwMax * 0.75 + 1.5), 60)); // (how far to look either side for a face)
    if (preview) { if (!pvImg || pvImg.width !== cw || pvImg.height !== ch) pvImg = ctx.createImageData(cw, ch); }
    const img = preview ? pvImg : ctx.createImageData(cw, ch), D32 = new Int32Array(img.data.buffer, img.data.byteOffset, n);
    // (the bare ground and the solid cloud, over the paper's tooth in 256 steps: most pixels are one or the other)
    const pack = (c, k) => { const r = c[0] * k, gg = c[1] * k, bl = c[2] * k; return (255 << 24) | ((bl >= 255 ? 255 : (bl + 0.5) | 0) << 16) | ((gg >= 255 ? 255 : (gg + 0.5) | 0) << 8) | (r >= 255 ? 255 : (r + 0.5) | 0); };
    const LG = new Int32Array(256), LC = new Int32Array(256);
    for (let i = 0; i < 256; i++) { const k = 1 + pk * ((i / 255) * 2.4 - 1.2); LG[i] = pack(G0, k); LC[i] = pack(C0, k); }
    const fast = !transparent;
    for (let y = 0, o = 0; y < ch; y++) {
      const yu = y >= look ? -look * cw : -y * cw, yd = y + look < ch ? look * cw : (ch - 1 - y) * cw;
      const fy = y / g, gj = fy | 0, gwy = fy - gj, gr0 = gj * gw, gr1 = gr0 + gw;
      for (let x = 0; x < cw; x++, o++) {
        const a = A[o], b = B[o], c = C[o];
        if (fast && a === 0 && c === 0 && (b === 0 || b === 1)) {
          const pi = pk > 0 ? ((PAP[o] + 1.2) * 106.25 + 0.5) | 0 : 128;
          D32[o] = (b === 0 ? LG : LC)[pi < 0 ? 0 : pi > 255 ? 255 : pi];
          continue;
        }
        let q = 0;
        if (a > 0) {
          let s = SD[o];
          if (pv > 0) {
            const xl = x >= look ? -look : -x, xr = x + look < cw ? look : cw - 1 - x;
            let best = -1e9;
            const f0 = FI[o + xl], f1 = FI[o + xr], f2 = FI[o + yu], f3 = FI[o + yd], f4 = FI[o];
            if (f0 >= 0 && TF[f0] > best) best = TF[f0];
            if (f1 >= 0 && TF[f1] > best) best = TF[f1];
            if (f2 >= 0 && TF[f2] > best) best = TF[f2];
            if (f3 >= 0 && TF[f3] > best) best = TF[f3];
            if (f4 >= 0 && TF[f4] > best) best = TF[f4];
            if (best > -1e9) s += pE * Ez * best;
          }
          const fx = x / g, gi = fx | 0, gwx = fx - gi;
          const wt = WG[gr0 + gi] + (WG[gr0 + gi + 1] - WG[gr0 + gi]) * gwx, wb = WG[gr1 + gi] + (WG[gr1 + gi + 1] - WG[gr1 + gi]) * gwx;
          const qk = 0.5 + (s - q0 + qv * (wt + (wb - wt) * gwy)) * aq;
          q = qk <= 0 ? 0 : qk >= 1 ? 1 : qk;
        }
        const wn = a * (1 - q), wc = b * (1 - a), wd = c * (1 - b) * (1 - a), wg = 1 - wn - wc - wd;
        let r = G0[0] * wg + N0[0] * wn + C0[0] * wc + D0[0] * wd, gg = G0[1] * wg + N0[1] * wn + C0[1] * wc + D0[1] * wd, bl = G0[2] * wg + N0[2] * wn + C0[2] * wc + D0[2] * wd;
        if (pk > 0) { const k2 = 1 + pk * PAP[o]; r *= k2; gg *= k2; bl *= k2; }
        const R8 = r <= 0 ? 0 : r >= 255 ? 255 : (r + 0.5) | 0, G8 = gg <= 0 ? 0 : gg >= 255 ? 255 : (gg + 0.5) | 0, B8 = bl <= 0 ? 0 : bl >= 255 ? 255 : (bl + 0.5) | 0;
        const A8 = transparent ? (((1 - wg) * 255 + 0.5) | 0) : 255;
        D32[o] = (A8 << 24) | (B8 << 16) | (G8 << 8) | R8;
      }
    }
    ctx.putImageData(img, 0, 0);
    if (n > 4.5e6) bufs = null; // (don't hold on to file-sized buffers)
    return { status: `${L.ns} struts` };
  }

  PL.tools.register({
    id: 'node',
    name: 'Node',
    kind: 'Pop art',
    tagline: 'Printed wireframe ball',
    about: 'A ball of struts and nodes seen close up, its front struts big against the ones behind, screen-printed on paper with a cloud that breaks up into fragments and specks toward its edges: where the struts cross the solid cloud the ink drops out, so they show as gaps through it. Some faces are screened with dots and some nodes have rivet holes. In the animation the ball sways or spins, its struts sliding across the cloud and flipping between ink and gap, while the grain drifts and the cloud swells, in a seamless loop.',
    raster: true,
    inks: {
      min: 2, max: 4, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the Ground and the Network's ink
      rotateFrom: 1, // Rotate turns the inks round (the Ground stays)
      hint: 'The Ground and the Network\'s ink (struts and nodes), then the Cloud\'s ink and the Dots\' ink (with fewer inks, the one before prints them).',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How far the ball sways (or how many turns it spins), with the cloud\'s drift and swell (0: still)',
    defaults: {
      palette: 'Acid', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      fx: {},
    },
    paint,
    zoom: true, // paints any part of its world (General's Rotation and Size)
    _K: K,
    _model: model,
    _geodesic: geodesic,
  });
})();
