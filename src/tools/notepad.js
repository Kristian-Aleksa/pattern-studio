/* ==========================================================================
   tools/notepad.js — Notepad: a notebook page printed in a few inks laid over
   one another (pixel texture: PNG, video).

   1. Page: Chart or Maze.
      Chart: a grid (Grid: ruled, graph paper, polar or crosses; Cells: how
      many cells across the frame's short side) over a checker (Checker:
      squares, dots, diamonds or triangles; Checks: how many across, 0: none)
      and a field (Field: a ring, a square or a diamond with a hole, two
      rings, bands or a sunburst; Field size, Hole), flow lines with
      arrowheads running across the page and swirling round eddies (Lines,
      Swirl, Eddies, Arrows, Dashes, Weight), and labels, small rings and
      dots jotted about.
      Maze: a maze of lines winding through the page (Spacing: how far apart;
      Order: how much they line up in patches running one way; Cover: how
      much of the page it covers; Weight; Angles: which ways the patches run;
      Shape and Shapes: patches of nested boxes, rings, diamonds or spirals,
      small loops and dotted lines), rows of characters (Fill), frames
      standing in a grid (Frames: rounded squares, circles, solid squares or
      pills; Squares) and whorls of fine lines (Whorl: how big; Whorls: how
      many).
   2. Writing: what the labels and the maze's rows are written with
      (Characters: numbers, letters, binary, symbols or your own), how long
      the labels are (Length), how many of the maze's places hold another
      character than the first (Mix) and how big they are (Type size).
   3. Notes: Labels, Rings and Dots: how many (on the maze: circled
      characters and dots).
   4. Print: the inks are printed one over another, so where they cross they
      darken one another (on a dark paper they lighten it, as light inks do),
      each a little off from the others (Shift), grainy (Grain: specks, rough
      edges, uneven solids), over the paper's faint dot grid (Dot grid). Dot
      size: how big the grain's dots are, in px on a 2048 px export.
   5. Colors: the paper, then its four inks: Lines, Marks, Fields and Accents.
      Each prints in its own color where it is alone.
   6. Animation (Motion): the arrowheads and dashes run along the flow lines
      and the maze's lines flow and wind (Amount: how much; Speed: how many
      times a loop). Seamless; each loop starts from the still frame.
   7. New variation picks a page and its shapes and varies them (the colors,
      the characters, the print and the animation stay as they are).
   Lengths go with the frame's short side.
   ========================================================================== */
(() => {
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const num = (p, k, d = 0) => (Number.isFinite(+p[k]) ? +p[k] : d);
  const smooth = (x) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
  const sstep = (a, b, x) => smooth((x - a) / (b - a));
  const deg = (d) => (d * Math.PI) / 180;
  // 32 random bits from three integers
  const ihash = (a, b, c) => {
    let h = Math.imul(a | 0, 0x8da6b343) ^ Math.imul(b | 0, 0xd8163841) ^ Math.imul((c | 0) + 0x9e3779b9, 0xcb1ab31f);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return (h ^ (h >>> 16)) >>> 0;
  };
  const h01 = (a, b, c) => ihash(a, b, c) / 4294967296;
  const LE = new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 4;
  const pack = (r, g, b, a = 255) => (LE ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0);
  // 256 x 256 random words, looked up instead of hashing every pixel (the grain repeats only every 256 dots)
  const RT = new Uint32Array(65536);
  { let x = 0x6d2b79f5; for (let i = 0; i < 65536; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; RT[i] = x >>> 0; } }

  /* ---- colors ------------------------------------------------------------------------ */
  // The paper, then its four inks. Each ink prints in its own color where it is alone; where inks cross they
  // darken one another (or, lighter than the paper, lighten it). The first preset is the one the style opens on.
  const PALETTES = [
    { name: 'Tropic', colors: ['#F5EFDD', '#E3502F', '#00876F', '#F4B400', '#1D3557'] },
    { name: 'Riso', colors: ['#D9C5A6', '#B4412B', '#3B829F', '#D6C11F', '#25292B'] },
    { name: 'Mint', colors: ['#EEF3D5', '#CF4A44', '#2E7C96', '#E8C347', '#2A3437'] },
    { name: 'Fluoro', colors: ['#F4EEE6', '#FF4C86', '#00A2C7', '#FFE04A', '#2B2B66'] },
    { name: 'Ocean', colors: ['#E8EFEC', '#E25440', '#1E5EA6', '#7FD1C2', '#14213D'] },
    { name: 'Sepia', colors: ['#E7D8BC', '#7A4A2A', '#A0703F', '#D8B266', '#33261B'] },
    { name: 'Pencil', colors: ['#F2F1EC', '#3C3C3C', '#8E8E8E', '#D3D3D3', '#121212'] },
    { name: 'Blueprint', colors: ['#16386A', '#EAF2FF', '#7FC2FF', '#F6D25A', '#FFFFFF'] },
    { name: 'Night', colors: ['#1A1A22', '#FF6A58', '#4CB2FF', '#FFD64A', '#F1F1F1'] },
  ];
  const DEF = PALETTES[0].colors;
  const ROLES = ['Paper', 'Lines', 'Marks', 'Fields', 'Accents'];
  const roles = (n) => ROLES.slice(0, n);
  const spec = () => ({ ramp: 2, accents: 3 });
  // "New colors": mostly a pale paper with a strong warm ink for the lines, a cool one for the marks, a bright
  // one for the fields and a dark accent; now and then a dark paper with light inks
  function generate(n, rng) {
    const C = PL.color, h = rng.float(0, 360), out = [];
    if (rng.chance(0.2)) {
      out.push(C.lch(rng.float(0.16, 0.26), rng.float(0.03, 0.08), h));
      out.push(C.lch(rng.float(0.93, 0.98), rng.float(0.01, 0.04), h + rng.float(-30, 30)));
      out.push(C.lch(rng.float(0.66, 0.78), rng.float(0.12, 0.18), h + rng.float(150, 210)));
      out.push(C.lch(rng.float(0.82, 0.9), rng.float(0.14, 0.2), rng.float(70, 100)));
      out.push(C.lch(rng.float(0.95, 1), rng.float(0, 0.02), h));
    } else {
      const hl = rng.float(0, 360);
      out.push(C.lch(rng.float(0.88, 0.95), rng.float(0.02, 0.06), rng.float(60, 110)));
      out.push(C.lch(rng.float(0.5, 0.6), rng.float(0.18, 0.24), hl));
      out.push(C.lch(rng.float(0.48, 0.58), rng.float(0.11, 0.17), hl + rng.float(150, 210)));
      out.push(C.lch(rng.float(0.78, 0.88), rng.float(0.15, 0.21), hl + rng.float(70, 110)));
      out.push(C.lch(rng.float(0.16, 0.24), rng.float(0.02, 0.06), hl + rng.float(150, 210)));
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
  const isMaze = (p) => p.page === 'maze', isChart = (p) => !isMaze(p);
  const sel = (section, key, label, def, options, extra = {}) => ({ section, key, label, type: 'select', def, options: options.map(([value, lab]) => ({ value, label: lab })), ...extra });
  const isCustom = (p) => p.charset === 'custom';
  const EVEN = ['letters', 'symbols']; // (written evenly from the set; the others mostly with their first character)
  const PARAMS = [
    seg('Page', 'page', 'Page', 'chart', [['chart', 'Chart'], ['maze', 'Maze']], {
      hint: 'What is on the page: a chart (a ruled grid over a checker and a shape, flow lines with arrows swirling round eddies) or a maze (lines winding through rows of characters, framed squares and whorls)' }),
    sel('Chart', 'field', 'Field', 'ring', [['ring', 'Ring'], ['square', 'Square'], ['diamond', 'Diamond'], ['twin', 'Two rings'], ['bands', 'Bands'], ['sun', 'Sunburst']], {
      when: isChart, hint: 'The shape printed in the fields\' ink, under the checker' }),
    S('Chart', 'disc', 'Field size', 0, 140, 100, { unit: '%', when: isChart, hint: 'How big the field is (0: none)' }),
    S('Chart', 'hole', 'Hole', 0, 95, 68, { unit: '%', when: isChart, hint: 'How big the hole in the field\'s middle is (Bands: how wide the gaps between them are; Sunburst: how big its middle is)' }),
    sel('Chart', 'checker', 'Checker', 'squares', [['squares', 'Squares'], ['dots', 'Dots'], ['diamonds', 'Diamonds'], ['triangles', 'Triangles']], {
      when: isChart, hint: 'What the checker is made of' }),
    S('Chart', 'checks', 'Checks', 0, 30, 13, { when: isChart, hint: 'How many squares of the checker span it (0: no checker)' }),
    sel('Chart', 'grid', 'Grid', 'ruled', [['ruled', 'Ruled'], ['graph', 'Graph paper'], ['polar', 'Polar'], ['crosses', 'Crosses']], {
      when: isChart, hint: 'How the grid is drawn: ruled lines, graph paper (finer lines between), rings and spokes round the field, or crosses where the lines would meet' }),
    S('Chart', 'cells', 'Cells', 4, 20, 11, { when: isChart, hint: 'How many cells of the grid span the frame\'s short side' }),
    S('Flow', 'lines', 'Lines', 6, 50, 25, { when: isChart, hint: 'How many flow lines cross the page' }),
    S('Flow', 'swirl', 'Swirl', 0, 100, 60, { unit: '%', when: isChart, hint: 'How strongly the lines swirl round the eddies (0: they only run across)' }),
    S('Flow', 'eddies', 'Eddies', 1, 4, 2, { when: isChart, hint: 'How many eddies the lines swirl round: a big one and smaller ones nearer the edges' }),
    S('Flow', 'arrows', 'Arrows', 0, 100, 60, { unit: '%', when: isChart, hint: 'How many arrowheads ride on the lines' }),
    S('Flow', 'dashes', 'Dashes', 0, 100, 25, { unit: '%', when: isChart, hint: 'How many of the lines are dashed' }),
    S('Flow', 'fweight', 'Weight', 50, 250, 100, { unit: '%', when: isChart, hint: 'How thick the flow lines and their arrowheads are' }),
    S('Maze', 'spacing', 'Spacing', 50, 200, 100, { unit: '%', when: isMaze, hint: 'How far apart the maze\'s lines run' }),
    S('Maze', 'order', 'Order', 0, 100, 55, { unit: '%', when: isMaze, hint: 'How much the lines line up in patches running one way (0: a tangle)' }),
    S('Maze', 'cover', 'Cover', 10, 100, 100, { unit: '%', when: isMaze, hint: 'How much of the page the maze covers (the rest is bare paper, the maze\'s lines running round it)' }),
    S('Maze', 'mweight', 'Weight', 50, 200, 100, { unit: '%', when: isMaze, hint: 'How thick the maze\'s lines are' }),
    sel('Maze', 'angles', 'Angles', 'mixed', [['mixed', 'Mixed'], ['straight', 'Straight'], ['diagonal', 'Diagonal'], ['any', 'Any']], {
      when: isMaze, hint: 'Which ways the patches run: mostly across, up and at 45° (Mixed), only across and up (Straight), only at 45° (Diagonal) or any way' }),
    sel('Maze', 'motif', 'Shape', 'boxes', [['boxes', 'Boxes'], ['rings', 'Rings'], ['diamonds', 'Diamonds'], ['spirals', 'Spirals'], ['mixed', 'Mixed']], {
      when: isMaze, hint: 'What the nested shapes in the maze are' }),
    S('Maze', 'shapes', 'Shapes', 0, 100, 50, { unit: '%', when: isMaze, hint: 'How many patches of nested shapes, small loops and dotted lines the maze has' }),
    S('Marks', 'digits', 'Fill', 0, 100, 50, { unit: '%', when: isMaze, hint: 'How many of the rows\' places hold a character' }),
    sel('Marks', 'frames', 'Frames', 'squares', [['squares', 'Squares'], ['circles', 'Circles'], ['solid', 'Solid'], ['pills', 'Pills']], {
      when: isMaze, hint: 'What the frames standing in their grid are: rounded squares, circles, solid squares or pills' }),
    S('Marks', 'squares', 'Squares', 0, 100, 92, { unit: '%', when: isMaze, hint: 'How many of the frames stand in their grid' }),
    S('Marks', 'whorl', 'Whorl', 0, 100, 70, { unit: '%', when: isMaze, hint: 'How big the whorls of fine lines are (0: none)' }),
    S('Marks', 'whorls', 'Whorls', 1, 3, 1, { when: isMaze, hint: 'How many whorls there are, in the page\'s corners' }),
    sel('Writing', 'charset', 'Characters', 'numbers', [['numbers', 'Numbers'], ['letters', 'Letters'], ['binary', 'Binary'], ['symbols', 'Symbols'], ['custom', 'Your own']], {
      hint: 'What the labels and the maze\'s rows are written with' }),
    { section: 'Writing', key: 'chars', label: 'Your characters', type: 'text', def: 'XO', maxLength: 40, placeholder: 'XO', when: isCustom,
      hint: 'Type the characters to write with: letters, digits and punctuation. On the maze the first one fills most places (Mix mixes in the others)' },
    S('Writing', 'length', 'Length', 1, 4, 2, { when: isChart, hint: 'How many characters a label has, at most' }),
    S('Writing', 'mix', 'Mix', 0, 100, 10, { unit: '%', when: (p) => isMaze(p) && !EVEN.includes(p.charset),
      hint: 'How mixed the characters are: at 0 every place holds the first one (Numbers and Binary: a 1), at 100 % any of them as often. Letters and Symbols are always mixed evenly' }),
    S('Writing', 'tsize', 'Type size', 50, 200, 100, { unit: '%', hint: 'How big the characters are (on the maze, their rows and columns with them)' }),
    S('Notes', 'numbers', 'Labels', 0, 100, 60, { unit: '%', when: isChart, hint: 'How many labels are jotted on the page' }),
    S('Notes', 'rings', 'Rings', 0, 100, 50, { unit: '%', hint: 'How many small rings there are (on the maze: circled characters)' }),
    S('Notes', 'dots', 'Dots', 0, 100, 40, { unit: '%', hint: 'How many dots there are' }),
    S('Print', 'grain', 'Grain', 0, 100, 50, { unit: '%', hint: 'How grainy the inks print: specks, rough edges and uneven solids' }),
    S('Print', 'shift', 'Shift', 0, 100, 35, { unit: '%', hint: 'How far the inks are printed off from one another' }),
    S('Print', 'dotgrid', 'Dot grid', 0, 100, 45, { unit: '%', hint: 'How strongly the paper\'s faint dot grid shows' }),
    S('Print', 'dot', 'Dot size', 1, 6, 1, { unit: 'px', hint: 'How big the grain\'s dots are, in px on a 2048 px export' }),
    S('Movement', 'amount', 'Amount', 0, 200, 100, { unit: '%', hint: 'How much it moves: how far the arrowheads and dashes run along the lines, how much the maze flows' }),
    S('Movement', 'speed', 'Speed', 1, 6, 1, { hint: 'How many times a loop (1: slowest)' }),
  ];
  const opt = (p, key) => { const d = PARAMS.find((q) => q.key === key); return d.options.some((o) => o.value === p[key]) ? p[key] : d.def; };

  // the characters written: the first is the one the maze's rows are mostly written with
  const SETS = { numbers: '1234567890', letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', binary: '10', symbols: '+-=*/<>#%&' };
  function charsOf(p) {
    const src = p.charset === 'custom' ? String(p.chars == null ? 'XO' : p.chars) : SETS[opt(p, 'charset')] || SETS.numbers, out = [];
    for (const ch of src) if (ch.trim() && PL.glyphs.has(ch) && !out.includes(ch)) out.push(ch);
    if (!out.length) out.push(...SETS.numbers);
    return out;
  }

  /* ---- constants (lengths in the frame's short side) ------------------------------------ */
  const K = {
    margin: 0.049,    // the chart's grid: this far in from the frame's edges
    gridW: 0.0019,    // its rules: this thick ...
    gridWob: 0.0005,  // ... and wavering this much, as if ruled by hand
    checkAspect: 0.927, // the checker's squares: this tall for their width (its outer ring left out)
    disc: 0.455,      // the disc's outer radius at 100 % Disc
    discJit: 0.015,   // its middle up to this far off the page's
    lineW: 0.0021,    // the flow lines: this thick ...
    noise: 0.05, noiseF: 2.2, // ... bending this much (x Lines / 22), this finely
    swirl: 1.8,       // the eddy at 100 % Swirl: how fast it turns (x the stream's speed) ...
    core: 0.28,       // ... out to about this far (its loops evenly spaced) ...
    ecc: [1.15, 1.5], // ... and how long it is along the flow ...
    calm: 0.85,       // ... the stream this much slacker round it (out to about its size)
    dark: [0.2, 0.78], // a flow line is in the accent ink this likely (open, and a loop round an eddy)
    arrow: [0.0072, 0.0033], // an arrowhead: this long and this wide each way ...
    gap: 0.072,       // ... this far apart along a line at 60 % Arrows
    dash: [0.022, 0.012], // a dashed line: its dashes and gaps
    flowGaps: 3,      // Flow: the arrowheads (and dashes) move on this many gaps a cycle
    numEm: 0.0128, numBold: 0.0009, numN: 95, numGap: 0.032, // the numbers: their size (em), how much bolder,
                      // how many at 100 %, how far apart at least
    ring: [0.0068, 0.0022], ringN: 70, // the rings: radius, line, how many at 100 %
    dotR: 0.0027, dotN: 60, // the dots: radius, how many at 100 %
    dotGrid: [5.5, 0.0008, 0.5], // the paper's dot grid: dots per grid cell, their radius, how strong at 100 %
    // the maze
    inset: 0.052,     // its lines keep this far in from the frame's edges
    lambda: 0.0364,   // its stripes repeat every this far (two lines) at 100 % Spacing ...
    mazeW: 0.0054,    // ... the lines this thick
    waves: 28,        // waves summed to make the maze
    orderK: 30,       // Order: how narrow a patch's spread of directions is at 100 % ...
    patches: 10,      // ... the patches: about this many on a square page, this soft at their edges
    patchSoft: 0.075,
    mazeWob: 0.0006,  // the maze's lines waver this much, as if drawn by hand
    motifN: 6,        // Shapes: this many patches at 100 %
    dotsGap: 0.0115, dotsR: 0.0036, // dotted lines: dots this far apart, this big
    col: 0.0185, row: 0.0285, groupGap: 0.0122, group: 8, // the characters: their columns and rows (in groups of 8, a gap after each)
    digEm: 0.029, digBold: 0.0026, occ: 0.7, // their size (em), how much bolder, how many places hold one at 100 %
    circ: 0.05, dotP: 0.035, // at 100 % Rings and Dots: this share of the characters circled, dots
    sq: { sx: 0.153, sy: 0.172, w: [0.04, 0.052], h: [0.05, 0.064], r: 0.011, lw: 0.0068 }, // the framed squares
    whorl: { r: 0.105, gap: 0.0066, lw: 0.0025 }, // the whorl at 70 %: radius, line spacing, line
    // print
    shift: 0.0034,    // Shift: the inks up to this far off one another at 100 %
    speck: 0.075,     // Grain: specks in a solid this likely, at 100 % ...
    rough: 0.55,      // ... edges this rough ...
    mottle: 0.2,      // ... solids this uneven ...
    paper: 0.045,     // ... the paper this blotchy
    coverF: 2.4, coverD: 0.42, // Cover: the bare patches' noise (cycles a unit) and how far it is to their rims a unit of it
  };

  // an eddy's flow out from its middle (x its pull and size): turning evenly fast out to its size, then dying away
  const EDDY = new Float64Array(386);
  for (let i = 1; i < 386; i++) { const u0 = (i - 1) / 64, u1 = i / 64, sp = (u) => 1 / (1 + u * u * u * u * u * u); EDDY[i] = EDDY[i - 1] + ((sp(u0) + sp(u1)) / 2) / 64; }
  const rngFor = (seed, salt) => PL.rng.create((Math.imul(seed | 0, 0x9e3779b1) ^ salt) >>> 0);

  /* ---- the plans (cached) ---------------------------------------------------------------- */
  const planCache = { key: '', P: null };
  function plan(seed, p, aspect) {
    const page = isMaze(p) ? 'maze' : 'chart';
    const keys = page === 'chart' ? ['field', 'disc', 'hole', 'checker', 'checks', 'grid', 'cells', 'lines', 'swirl', 'eddies', 'arrows', 'dashes', 'fweight', 'length', 'numbers']
      : ['spacing', 'order', 'cover', 'angles', 'motif', 'shapes', 'digits', 'frames', 'squares', 'whorl', 'whorls', 'mix'];
    const key = [seed, page, aspect.toFixed(4), ...keys.concat(['tsize', 'rings', 'dots']).map((k) => String(p[k])), charsOf(p).join('')].join('|');
    if (planCache.key === key) return planCache.P;
    const hw = aspect >= 1 ? aspect / 2 : 0.5, hh = aspect >= 1 ? 0.5 : 0.5 / aspect;
    const P = page === 'chart' ? planChart(seed, p, hw, hh) : planMaze(seed, p, hw, hh);
    P.page = page; P.hw = hw; P.hh = hh;
    const R = rngFor(seed, 0x5348);
    P.off = [0, 1, 2, 3].map(() => { const a = R.next() * TAU, m = 0.45 + 0.55 * R.next(); return [Math.cos(a) * m, Math.sin(a) * m]; });
    planCache.key = key; planCache.P = P;
    return P;
  }

  // places spread over a box, each at least `gap` from the others (as many as fit, up to n)
  function scatter(rnd, n, x0, y0, x1, y1, gap, taken = []) {
    const out = [], all = taken.slice(), g2 = gap * gap;
    for (let i = 0; i < n; i++) {
      for (let tries = 0; tries < 40; tries++) {
        const x = x0 + (x1 - x0) * rnd(), y = y0 + (y1 - y0) * rnd();
        let ok = true;
        for (let k = 0; k < all.length; k += 2) { const dx = all[k] - x, dy = all[k + 1] - y; if (dx * dx + dy * dy < g2) { ok = false; break; } }
        if (ok) { out.push(x, y); all.push(x, y); break; }
      }
    }
    return out;
  }

  function planChart(seed, p, hw, hh) {
    const R = rngFor(seed, 0x43484152), rnd = R.next, r = (a, b) => a + (b - a) * rnd(), pm = () => (rnd() < 0.5 ? -1 : 1);
    // (the shapes' own turns and counts come from a second stream, so the rest of the page stays put)
    const R2 = rngFor(seed, 0x4649454c), rnd2 = R2.next, r2 = (a, b) => a + (b - a) * rnd2();
    const cells = Math.round(clamp(num(p, 'cells', 11), 2, 40)), m = K.margin, gc = (1 - 2 * m) / cells;
    const cols = Math.max(1, Math.round((2 * hw - 2 * m) / gc)), rows = Math.max(1, Math.round((2 * hh - 2 * m) / gc));
    const bx = (cols * gc) / 2, by = (rows * gc) / 2;
    const nc = Math.round(clamp(num(p, 'checks', 13), 0, 60));
    let chk = null;
    if (nc >= 3) {
      const cw = (2 * bx) / nc, nr = Math.max(3, Math.round((2 * by) / (cw * K.checkAspect)));
      chk = { nc, nr, cw, ch: (2 * by) / nr, style: opt(p, 'checker'), flip: rnd2() < 0.5 };
    }
    const ds = clamp(num(p, 'disc', 100), 0, 300) / 100, hole = clamp(num(p, 'hole', 68), 0, 99) / 100;
    const disc = ds > 0 ? { x: r(-1, 1) * K.discJit, y: r(-1, 1) * K.discJit, R: K.disc * ds, ri: hole, shape: opt(p, 'field') } : null;
    if (disc) {
      // (two rings side by side this way; bands across this way; a sunburst's rays)
      disc.a = disc.shape === 'bands' ? deg([0, 90, 45, -45][Math.floor(rnd2() * 4)]) : rnd2() * TAU;
      disc.rays = 2 * Math.round(r2(7, 12)); disc.ph = rnd2();
    }
    const grid = opt(p, 'grid');
    // the flow: a stream across the page, eddies and some bending
    const lines = clamp(num(p, 'lines', 25), 2, 100), swirl = clamp01(num(p, 'swirl', 60) / 100), nE = Math.round(clamp(num(p, 'eddies', 2), 1, 4));
    const head = deg(r(22, 48)) * pm() + (rnd() < 0.3 ? Math.PI : 0); // heading (0: up the page)
    const vx = Math.sin(head), vy = -Math.cos(head), nx = -vy, ny = vx;
    const V = [];
    if (swirl > 0) {
      const sg = pm();
      V.push({ x: r(-0.12, 0.08), y: r(-0.02, 0.16), G: K.swirl * swirl * sg, R: K.core * r(0.85, 1.2), e: r(K.ecc[0], K.ecc[1]), c: vx, s: vy, calm: K.calm * Math.min(1, swirl * 1.6) });
      rnd(); // (the odds of a second eddy, once: drawn still, so the pages stay as they were)
      const cxs = pm(), cys = pm();
      const e2 = { x: cxs * r(0.36, 0.5) * hw * 2, y: cys * r(0.3, 0.46) * hh * 2, G: -sg * K.swirl * swirl * r(0.5, 0.8), R: K.core * r(0.4, 0.6), e: r(1, 1.3), c: vx, s: vy };
      if (nE >= 2) V.push(e2);
      // more, smaller ones: in the other corners or halfway along the sides, away from the rest
      const spots = [[-cxs, cys], [cxs, -cys], [-cxs, -cys], [0, -cys], [-cxs, 0], [0, cys], [cxs, 0]];
      for (let q = 0; q < spots.length && V.length < nE; q++) {
        const [qx, qy] = spots[q], x = qx * r2(0.3, 0.46) * hw * 2, y = qy * r2(0.28, 0.42) * hh * 2;
        if (V.some((e) => Math.hypot(e.x - x, e.y - y) < 0.34)) continue;
        V.push({ x, y, G: (rnd2() < 0.5 ? -1 : 1) * K.swirl * swirl * r2(0.45, 0.8), R: K.core * r2(0.35, 0.55), e: r2(1, 1.3), c: vx, s: vy });
      }
    }
    const flow = { vx, vy, nx, ny, V, step: 1 / lines, off: rnd(), noise: PL.noise.get((seed ^ 0x2545f491) >>> 0), nz: r(0, 50), nw: r(0, 50), A: K.noise * (22 / lines) };
    const darkP = K.dark, salt = (seed * 7919) | 0;
    // the notes: labels, rings, dots
    const ts = clamp(num(p, 'tsize', 100), 20, 400) / 100, len = Math.round(clamp(num(p, 'length', 2), 1, 4));
    const em = K.numEm * ts, wide = Math.max(1, 0.5 + 0.25 * len) * ts;
    const inX0 = -bx + 0.012, inX1 = bx - 0.012, inY0 = -by + 0.012, inY1 = by - 0.012;
    const nN = Math.round(((clamp(num(p, 'numbers', 60), 0, 100) / 100) * K.numN * (bx * by)) / 0.203 / Math.max(1, wide * wide * 0.8));
    const nums = scatter(rnd, nN, inX0, inY0, inX1 - 0.01 * len * ts, inY1, K.numGap * wide);
    const span = Math.max(1, Math.min(99, Math.round((nums.length / 2) * 1.15))), pool = Array.from({ length: span }, (_, i) => i + 1); // (two digits at most)
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    // (what the labels say: Numbers two long are the numbers from 1 up, each once; else up to Length characters
    // from the set, now and then fewer)
    const set = charsOf(p), isNum = p.charset == null || opt(p, 'charset') === 'numbers', R3 = rngFor(seed, 0x4c41424c), rnd3 = R3.next;
    const label = (i) => {
      if (isNum && len === 2) return String(pool[i % pool.length]);
      const n = len > 1 && rnd3() < 0.3 ? 1 + Math.floor(rnd3() * (len - 1)) : len;
      let out = '';
      for (let q = 0; q < n; q++) {
        const pick = isNum && q === 0 && n > 1 ? set.slice(0, 9) : set; // (no number starts with a 0)
        out += pick[Math.floor(rnd3() * pick.length)];
      }
      return out;
    };
    const N = [];
    for (let i = 0; i < nums.length; i += 2) N.push({ x: nums[i], y: nums[i + 1], v: label(i / 2), dark: rnd() < 0.33 });
    const nR = Math.round((clamp(num(p, 'rings', 50), 0, 100) / 100) * K.ringN * (bx * by) / 0.203);
    const rings = scatter(rnd, nR, inX0, inY0, inX1, inY1, 0.024, nums);
    const RG = [];
    for (let i = 0; i < rings.length; i += 2) RG.push({ x: rings[i], y: rings[i + 1], dark: rnd() < 0.45 });
    const nD = Math.round((clamp(num(p, 'dots', 40), 0, 100) / 100) * K.dotN * (bx * by) / 0.203);
    const dots = scatter(rnd, nD, inX0, inY0, inX1, inY1, 0.03, nums.concat(rings));
    const DT = [];
    for (let i = 0; i < dots.length; i += 2) DT.push({ x: dots[i], y: dots[i + 1] });
    const arrows = clamp01(num(p, 'arrows', 60) / 100), dashes = clamp01(num(p, 'dashes', 25) / 100);
    const weight = clamp(num(p, 'fweight', 100), 10, 500) / 100;
    return { cells, cols, rows, gc, bx, by, chk, disc, grid, flow, darkP, salt, N, RG, DT, arrows, dashes, lines, em, weight };
  }

  function planMaze(seed, p, hw, hh) {
    const R = rngFor(seed, 0x4d415a45), rnd = R.next, r = (a, b) => a + (b - a) * rnd(), pm = () => (rnd() < 0.5 ? -1 : 1);
    // (the shapes' kinds and the extra whorls come from a second stream, so the rest of the page stays put)
    const R2 = rngFor(seed, 0x4d4f5449), rnd2 = R2.next, r2 = (a, b) => a + (b - a) * rnd2();
    const sp = clamp(num(p, 'spacing', 100), 20, 400) / 100, lam = K.lambda * sp, k0 = TAU / lam;
    const order = clamp01(num(p, 'order', 55) / 100), kap = K.orderK * order, angles = opt(p, 'angles');
    // the patches: each running one way (mostly across, up or at 45°), a few tangled
    const PT = [], nP = Math.max(3, Math.round(K.patches * hw * hh * 4));
    for (let i = 0; i < nP; i++) {
      const tangled = rnd() < 0.15 + 0.45 * (1 - order), u = rnd(), v = rnd();
      const base = angles === 'straight' ? Math.floor(v * 2) * 90 : angles === 'diagonal' ? 45 + Math.floor(v * 2) * 90 : angles === 'any' ? v * 180 : u < 0.75 ? Math.floor(v * 4) * 45 : v * 180;
      const th = deg(base + r(-7, 7));
      PT.push({ x: r(-hw, hw), y: r(-hh, hh), c2: Math.cos(2 * th), s2: Math.sin(2 * th), k: tangled ? 0.8 : kap * r(0.6, 1.3) + 1.5 });
    }
    const W = [];
    for (let j = 0; j < K.waves; j++) {
      const th = (Math.PI * (j + rnd())) / K.waves;
      W.push({ kx: k0 * Math.cos(th), ky: k0 * Math.sin(th), c2: Math.cos(2 * th), s2: Math.sin(2 * th), ph: rnd() * TAU, m: pm() * (1 + Math.floor(rnd() * 2)), mp: rnd() * TAU });
    }
    const noise = PL.noise.get((seed ^ 0x51ed270b) >>> 0), oz = r(0, 50), ow = r(0, 50);
    const bx = hw - K.inset, by = hh - K.inset;
    const cover = clamp(num(p, 'cover', 100), 0, 100) / 100;
    let bare = null;
    if (cover < 0.995) {
      const cz = r2(0, 50), cw2 = r2(0, 50), f = K.coverF, at = (x, y) => noise.noise4(x * f, y * f, cz, cw2), vs = [];
      for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) vs.push(at(-bx + ((i + 0.5) * 2 * bx) / 40, -by + ((j + 0.5) * 2 * by) / 40));
      vs.sort((a, b) => a - b);
      bare = { at, thr: vs[Math.min(vs.length - 1, Math.floor(cover * vs.length))] };
    }
    // the shapes: nested boxes (or rings, diamonds, spirals), small loops and patches of dotted lines
    const shapes = clamp01(num(p, 'shapes', 50) / 100), nM = Math.round(shapes * K.motifN * (hw * hh) / 0.25), motif = opt(p, 'motif');
    const M = [];
    for (let i = 0; i < nM; i++) {
      const u = rnd(), type = i === 0 ? 0 : i === 1 ? 2 : u < 0.42 ? 0 : u < 0.58 ? 1 : 2; // 0: nested shapes, 1: small loops, 2: dotted lines
      const Rr = type === 1 ? r(0.03, 0.055) : r(0.07, 0.15) * (type === 2 ? 1.15 : 1);
      const kind = motif === 'mixed' ? Math.floor(rnd2() * 4) : { boxes: 0, rings: 1, diamonds: 2, spirals: 3 }[motif];
      M.push({ type, x: r(-bx + Rr * 0.5, bx - Rr * 0.5), y: r(-by + Rr * 0.5, by - Rr * 0.5), R: Rr, ax: type === 0 ? r(0.7, 1.5) : 1, ph: rnd() * TAU, mp: rnd() * TAU, m: pm(),
        shape: type === 0 ? kind : 1, arms: (1 + Math.floor(rnd2() * 3)) * (rnd2() < 0.5 ? -1 : 1) });
    }
    // the characters: rows in groups, places spread evenly along them
    const ts = clamp(num(p, 'tsize', 100), 20, 400) / 100, col = K.col * ts, row = K.row * ts, em = K.digEm * ts;
    const cols = Math.max(1, Math.floor((2 * hw - 0.03) / col)), x0 = -((cols - 1) * col) / 2;
    const rowsY = [];
    { let y = -hh + 0.028 * Math.min(1.6, Math.max(0.7, ts)), g = 0;
      while (y < hh - 0.012) { rowsY.push(y); y += row; if (++g % K.group === 0) y += K.groupGap * ts; } }
    const off = rowsY.length ? (hh - 0.012 - rowsY[rowsY.length - 1]) / 2 - 0.004 : 0;
    const digits = clamp01(num(p, 'digits', 50) / 100), occ = K.occ * digits;
    const set = charsOf(p), main = set[0], even = EVEN.includes(opt(p, 'charset'));
    const other = clamp01(num(p, 'mix', 10) / 100), circ = clamp01(num(p, 'rings', 50) / 100) * K.circ, dotp = clamp01(num(p, 'dots', 40) / 100) * K.dotP;
    const D = [], vals = [];
    for (let j = 0; j < rowsY.length; j++) {
      const y = rowsY[j] + off;
      for (let i = 0; i < cols; i++) {
        const x = x0 + i * col;
        const v = 0.62 * noise.noise4(x * 5.6, y * 6.4, oz, ow) + 0.3 * noise.noise4(x * 6.5 + 40, y * 31, oz, ow) + 0.26 * (rnd() - 0.5);
        vals.push(v); D.push({ x, y, v, u: rnd(), w: rnd() });
      }
    }
    const sorted = vals.slice().sort((a, b) => a - b), thr = occ > 0 ? sorted[Math.min(sorted.length - 1, Math.floor((1 - occ) * sorted.length))] : Infinity;
    const DG = [];
    for (const d of D) {
      if (!(d.v >= thr) || occ <= 0) { if (d.u < dotp * 0.25) DG.push({ x: d.x, y: d.y, kind: 2, ch: main }); continue; }
      let kind = 0, ch = main;
      const hv = h01(Math.round(d.x * 1e4), Math.round(d.y * 1e4), seed);
      if (even || d.w < other) ch = set[Math.floor(hv * set.length)]; // (Mix: this share of the places any of the set)
      if (d.u < circ) kind = 1;
      else if (d.u < circ + dotp) kind = 2;
      else if (d.u < circ + dotp + 0.004) kind = 3;
      DG.push({ x: d.x, y: d.y, kind, ch });
    }
    // the frames in their grid
    const sqs = clamp01(num(p, 'squares', 92) / 100), SQ = [], frames = opt(p, 'frames');
    if (sqs > 0) {
      const ncx = Math.max(1, Math.round((2 * hw - 0.06) / K.sq.sx)), ncy = Math.max(1, Math.round((2 * hh - 0.06) / K.sq.sy));
      const sx = (2 * hw - 0.06) / ncx, sy = (2 * hh - 0.06) / ncy, ox = r(-0.2, 0.2) * sx * 0.3;
      for (let j = 0; j < ncy; j++) for (let i = 0; i < ncx; i++) {
        if (rnd() >= sqs) { rnd(); rnd(); rnd(); continue; }
        const narrow = rnd() < 0.18, w = narrow ? r(0.014, 0.02) : r(K.sq.w[0], K.sq.w[1]), h = r(K.sq.h[0], K.sq.h[1]) * (rnd() < 0.2 ? 0.65 : 1);
        SQ.push({ x: -hw + 0.03 + (i + 0.5) * sx + ox + r(-0.006, 0.006), y: -hh + 0.03 + (j + 0.5) * sy + r(-0.006, 0.006), w, h });
      }
    }
    // the whorls: the first in a corner, more in the others
    const wh = clamp(num(p, 'whorl', 70), 0, 200) / 100, nW = Math.round(clamp(num(p, 'whorls', 1), 1, 4)), WH = [];
    if (wh > 0) {
      const Rw = (K.whorl.r * wh) / 0.7, sx = pm(), sy = rnd() < 0.7 ? 1 : -1;
      const at = (qx, qy, Rk) => [qx * (hw - Math.max(0.14, Rk + 0.04)), qy * (hh - Math.max(0.16, Rk + 0.06))];
      const [wx, wy] = at(sx, sy, Rw);
      WH.push({ x: wx + r(-0.03, 0.03), y: wy + r(-0.03, 0.03), R: Rw, e: r(1.15, 1.4), a: r(-0.5, 0.5), ph: rnd() * TAU, mp: rnd() * TAU, seed: (seed ^ 0x77) >>> 0 });
      const spots = [[-sx, -sy], [-sx, sy], [sx, -sy]];
      for (let q = 0; q < nW - 1 && q < spots.length; q++) {
        const Rk = Rw * r2(0.6, 1), [qx, qy] = at(spots[q][0], spots[q][1], Rk);
        WH.push({ x: qx + r2(-0.03, 0.03), y: qy + r2(-0.03, 0.03), R: Rk, e: r2(1.15, 1.4), a: r2(-0.5, 0.5), ph: rnd2() * TAU, mp: rnd2() * TAU, seed: (seed ^ (0x1077 + q * 0x3131)) >>> 0 });
      }
    }
    const weight = clamp(num(p, 'mweight', 100), 10, 400) / 100;
    return { lam, k0, kap, W, PT, noise, oz, ow, bx, by, bare, weight, M, DG, cols, col, row, em, rowsY, rowOff: off, SQ, frames, WH, salt: (seed * 7919) | 0 };
  }

  /* ---- lines from a field: marching squares ---------------------------------------------- */
  // Every level off + k * step the values cross, traced cell by cell and joined into lines:
  // a Map from k to [{ pts: [x0, y0, …], closed }].
  let BUF = null;
  function contours(Hs, nx, ny, X0, Y0, cs, step, off) {
    const W1 = nx + 1, nH = nx * (ny + 1), nE = nH + W1 * ny;
    const segs = new Map();
    for (let j = 0; j < ny; j++) {
      const y0 = Y0 + j * cs, y1 = y0 + cs;
      for (let i = 0; i < nx; i++) {
        const a = Hs[j * W1 + i], b = Hs[j * W1 + i + 1], c = Hs[(j + 1) * W1 + i + 1], d = Hs[(j + 1) * W1 + i];
        const lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d);
        const kA = Math.ceil((lo - off) / step), kB = Math.ceil((hi - off) / step) - 1;
        if (kB < kA) continue;
        const x0 = X0 + i * cs, x1 = x0 + cs;
        const eT = j * nx + i, eB = (j + 1) * nx + i, eL = nH + j * W1 + i, eR = eL + 1;
        for (let k = kA; k <= kB; k++) {
          const L = off + k * step;
          if (!(L >= lo && L < hi)) continue;
          const cas = (a > L ? 1 : 0) | (b > L ? 2 : 0) | (c > L ? 4 : 0) | (d > L ? 8 : 0);
          if (cas === 0 || cas === 15) continue;
          let o = segs.get(k);
          if (!o) segs.set(k, (o = []));
          let s1, s2, s3 = -1, s4 = -1;
          switch (cas) {
            case 1: case 14: s1 = 0; s2 = 3; break;
            case 2: case 13: s1 = 0; s2 = 1; break;
            case 3: case 12: s1 = 3; s2 = 1; break;
            case 4: case 11: s1 = 1; s2 = 2; break;
            case 6: case 9: s1 = 0; s2 = 2; break;
            case 7: case 8: s1 = 3; s2 = 2; break;
            case 5:
              if (a + b + c + d > 4 * L) { s1 = 0; s2 = 1; s3 = 3; s4 = 2; } else { s1 = 0; s2 = 3; s3 = 1; s4 = 2; }
              break;
            default:
              if (a + b + c + d > 4 * L) { s1 = 0; s2 = 3; s3 = 1; s4 = 2; } else { s1 = 0; s2 = 1; s3 = 3; s4 = 2; }
          }
          for (const sd of s3 < 0 ? [s1, s2] : [s1, s2, s3, s4]) {
            if (sd === 0) o.push(eT, x0 + ((L - a) / (b - a)) * cs, y0);
            else if (sd === 1) o.push(eR, x1, y0 + ((L - b) / (c - b)) * cs);
            else if (sd === 2) o.push(eB, x0 + ((L - d) / (c - d)) * cs, y1);
            else o.push(eL, x0, y0 + ((L - a) / (d - a)) * cs);
          }
        }
      }
    }
    if (!BUF || BUF.mark.length < nE) BUF = { mark: new Int32Array(nE).fill(-1), A: new Int32Array(nE), B: new Int32Array(nE), lv: 0 };
    const { mark, A, B } = BUF;
    const out = new Map();
    for (const [k, E] of segs) {
      const lv = ++BUF.lv, n = E.length / 6;
      for (let s = 0; s < n; s++) for (let h = 0; h < 2; h++) {
        const e = E[6 * s + 3 * h];
        if (mark[e] !== lv) { mark[e] = lv; A[e] = s; B[e] = -1; } else B[e] = s;
      }
      const used = new Uint8Array(n), lines = [];
      const walk = (s, h) => {
        const e0 = E[6 * s + 3 * h], pts = [E[6 * s + 3 * h + 1], E[6 * s + 3 * h + 2]];
        let e = e0;
        while (s >= 0 && !used[s]) {
          used[s] = 1;
          const x = E[6 * s] === e ? 1 : 0;
          e = E[6 * s + 3 * x];
          pts.push(E[6 * s + 3 * x + 1], E[6 * s + 3 * x + 2]);
          s = A[e] === s ? B[e] : A[e];
        }
        const closed = e === e0 && pts.length > 6;
        if (closed) pts.length -= 2;
        return { pts, closed };
      };
      for (let s = 0; s < n; s++) {
        if (used[s]) continue;
        if (B[E[6 * s]] === -1) lines.push(walk(s, 0));
        else if (B[E[6 * s + 3]] === -1) lines.push(walk(s, 1));
      }
      for (let s = 0; s < n; s++) if (!used[s]) lines.push(walk(s, 0));
      out.set(k, lines);
    }
    return out;
  }
  // Round a line off (corner cutting), keeping an open line's ends.
  function smoothLine(pts, closed, times) {
    let q0 = pts;
    for (let it = 0; it < times; it++) {
      const n = q0.length / 2;
      if (n < 3) break;
      const q = [];
      if (!closed) q.push(q0[0], q0[1]);
      const m = closed ? n : n - 1;
      for (let i = 0; i < m; i++) {
        const x0 = q0[2 * i], y0 = q0[2 * i + 1], j = (i + 1) % n, x1 = q0[2 * j], y1 = q0[2 * j + 1];
        q.push(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1, 0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1);
      }
      if (!closed) { q.splice(2, 2); q.splice(q.length - 2, 2); q.push(q0[2 * n - 2], q0[2 * n - 1]); }
      q0 = q;
    }
    return q0;
  }
  // a line's length up to each of its points
  function lengths(pts, closed) {
    const n = pts.length / 2, L = new Float64Array(n + 1);
    for (let i = 1; i <= n; i++) {
      if (i === n && !closed) { L[i] = L[i - 1]; break; }
      const a = (i - 1) * 2, b = (i % n) * 2;
      L[i] = L[i - 1] + Math.hypot(pts[b] - pts[a], pts[b + 1] - pts[a + 1]);
    }
    return L;
  }

  /* ---- drawing ------------------------------------------------------------------------- */
  // the plates are read back every frame: kept in memory, so reading them is quick
  const CV = [null, null];
  const plateFor = (i, w, h) => {
    let c = CV[i];
    if (!c || c.canvas.width !== w || c.canvas.height !== h) {
      let cv;
      if (typeof document !== 'undefined') { cv = document.createElement('canvas'); cv.width = w; cv.height = h; } else cv = new OffscreenCanvas(w, h);
      c = CV[i] = cv.getContext('2d', { willReadFrequently: true });
    }
    return c;
  };
  let pvImg = null, fieldCache = { key: '', F: null };
  // a character drawn once at a size, stamped wherever it goes
  const STAMPS = new Map();
  function stamp(ch, F, bold, col) {
    const key = ch + '|' + F.toFixed(2) + '|' + bold.toFixed(2) + '|' + col;
    let st = STAMPS.get(key);
    if (st) return st;
    if (STAMPS.size > 64) STAMPS.clear();
    const P2 = PL.glyphs.path(ch);
    if (!P2) return null;
    const pad = Math.ceil(bold + 2), w = Math.ceil(F * 0.62) + 2 * pad, h = Math.ceil(F * 0.76) + 2 * pad;
    let cv;
    if (typeof document !== 'undefined') { cv = document.createElement('canvas'); cv.width = w; cv.height = h; } else cv = new OffscreenCanvas(w, h);
    const c = cv.getContext('2d'), u = F / PL.glyphs.UPM;
    c.fillStyle = c.strokeStyle = col; c.lineJoin = 'round';
    c.translate(pad, pad + F * 0.735); c.scale(u, -u); c.lineWidth = bold / u; c.fill(P2); c.stroke(P2);
    st = { cv, ox: pad, oy: pad + F * 0.735 };
    STAMPS.set(key, st);
    return st;
  }
  const EXPT = new Float32Array(1025); // e^-x for x in 0..8 (1024 steps)
  for (let i = 0; i <= 1024; i++) EXPT[i] = Math.exp(-(i * 8) / 1024);
  const LINES = 0, MARKS = 1, FIELDS = 2, ACCENT = 3;

  function paint({ ctx, W, H, seed, p, colors, t = 0, anim, preview = false, refL = 0, map, transparent = false }) {
    const cw = map ? map.cw : W, ch = map ? map.ch : H, mx = map ? map.x0 : 0, my = map ? map.y0 : 0, ms = map ? map.s : 1;
    const Sf = Math.min(W, H), pxF = ms / Sf; // (a canvas pixel, in the frame's short side)
    const P = plan(seed | 0, p, W / H);

    // the motion (each loop starts from the still frame)
    const tt = ((t % 1) + 1) % 1, amount = anim ? Math.max(0, +anim.amount || 0) : 0;
    const speed = clamp(num(p, 'speed', 1), 1, 6), amt = clamp(num(p, 'amount', 100), 0, 200) / 100;
    const k = amount > 0 ? Math.max(1, Math.round(speed * amount)) : 0, flowOn = k > 0 && amt > 0;
    const ph = flowOn ? (k * tt) % 1 : 0;

    // the frame's part the canvas shows
    const fx0 = (mx - W / 2) / Sf, fy0 = (my - H / 2) / Sf, fx1 = fx0 + cw * pxF, fy1 = fy0 + ch * pxF;
    // the inks' plates: three in one canvas's red, green and blue, the accents in another's red
    const a = plateFor(0, cw, ch), b = plateFor(1, cw, ch);
    for (const c of [a, b]) {
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.setLineDash([]);
      c.fillStyle = '#000'; c.fillRect(0, 0, cw, ch); c.globalCompositeOperation = 'lighter';
      c.lineJoin = 'round'; c.lineCap = 'round';
    }
    const shift = (clamp(num(p, 'shift', 35), 0, 100) / 100) * K.shift;
    const sc = Sf / ms, ex = (W / 2 - mx) / ms, ey = (H / 2 - my) / ms;
    const PLATE = [[a, '#f00'], [a, '#0f0'], [a, '#00f'], [b, '#f00']];
    const ink = (i, strength = 1) => {
      const [c, col] = PLATE[i], o = P.off[i];
      const dx = o[0] * shift, dy = o[1] * shift;
      c.setTransform(sc, 0, 0, sc, ex + dx * sc, ey + dy * sc);
      const v = Math.round(255 * clamp01(strength)), st = i === MARKS ? `rgb(0,${v},0)` : i === FIELDS ? `rgb(0,0,${v})` : `rgb(${v},0,0)`;
      c.fillStyle = strength >= 1 ? col : st; c.strokeStyle = c.fillStyle; c.setLineDash([]);
      return c;
    };
    // (where a place in the frame lands on an ink's plate, in its pixels)
    const toPx = (i, x, y) => { const o = P.off[i]; return [ex + (x + o[0] * shift) * sc, ey + (y + o[1] * shift) * sc]; };
    const view = { fx0, fy0, fx1, fy1, pxF, ph, flowOn, amt, sc, toPx };
    const dotg = clamp01(num(p, 'dotgrid', 45) / 100);
    let status;
    if (P.page === 'chart') status = drawChart(P, ink, view, dotg);
    else status = drawMaze(P, ink, view, dotg);

    // the print: every pixel's inks, grainy, over the paper
    const cols = fit(colors), RGB = cols.map((c) => PL.color.hexToRgb(c).map((v) => v / 255));
    const pr = RGB[0];
    // (an ink lays its own color on the paper: as a darkening where it is darker than the paper, a lightening where lighter)
    const MUL = [], FAC = [];
    for (let i = 1; i <= 4; i++) {
      const q = RGB[i], mu = [], fa = [];
      for (let c = 0; c < 3; c++) {
        if (q[c] <= pr[c]) { mu.push(1); fa.push(pr[c] > 0.002 ? q[c] / pr[c] : 1); } else { mu.push(0); fa.push(pr[c] < 0.998 ? (1 - q[c]) / (1 - pr[c]) : 1); }
      }
      MUL.push(mu); FAC.push(fa);
    }
    const grain = clamp01(num(p, 'grain', 50) / 100);
    const Lf = Math.max(W, H), dotN = clamp(num(p, 'dot', 1), 1, 8), dotAt = (len) => Math.max(1, Math.round((dotN * len) / 2048));
    const dTrue = preview && refL > Lf ? (dotAt(refL) * Lf) / refL : dotAt(Lf), idp = 1 / Math.max(1, dTrue), avg = dTrue < 1;
    const gox = ihash(seed, 1, 5) & 255, goy = ihash(seed, 2, 5) & 255;
    // uneven solids and the paper's blotches: smooth noise, read every few pixels
    const G = 8, gw = Math.ceil(cw / G) + 2, gh = Math.ceil(ch / G) + 2, MOT = new Float32Array(gw * gh * 5), nz = P.page === 'chart' ? P.flow.noise : P.noise;
    for (let j = 0; j < gh; j++) {
      const y = fy0 + j * G * pxF;
      for (let i = 0; i < gw; i++) {
        const x = fx0 + i * G * pxF, o = (j * gw + i) * 5;
        for (let q = 0; q < 5; q++) MOT[o + q] = 0.5 + 0.5 * nz.noise4(x * 38 + q * 17.1, y * 38 - q * 9.3, 3.1 + q, 8.2);
      }
    }
    const dA = a.getImageData(0, 0, cw, ch).data, dB = b.getImageData(0, 0, cw, ch).data;
    const img = preview ? (pvImg && pvImg.width === cw && pvImg.height === ch ? pvImg : (pvImg = ctx.createImageData(cw, ch))) : ctx.createImageData(cw, ch);
    const OUT = new Uint32Array(img.data.buffer, img.data.byteOffset, cw * ch);
    const spk = K.speck * grain, rough = K.rough * grain, mot = K.mottle * grain, pap = K.paper * grain;
    const f10 = FAC[0][0], f11 = FAC[0][1], f12 = FAC[0][2], f20 = FAC[1][0], f21 = FAC[1][1], f22 = FAC[1][2];
    const f30 = FAC[2][0], f31 = FAC[2][1], f32 = FAC[2][2], f40 = FAC[3][0], f41 = FAC[3][1], f42 = FAC[3][2];
    const m10 = MUL[0][0], m11 = MUL[0][1], m12 = MUL[0][2], m20 = MUL[1][0], m21 = MUL[1][1], m22 = MUL[1][2];
    const m30 = MUL[2][0], m31 = MUL[2][1], m32 = MUL[2][2], m40 = MUL[3][0], m41 = MUL[3][1], m42 = MUL[3][2];
    const pr0 = pr[0], pr1 = pr[1], pr2 = pr[2], inv = 1 / 255, invG = 1 / G, spkA = 1 - spk * 0.6;
    // the bare paper in 64 shades of its blotches, packed
    const PAPER = new Uint32Array(64), pfLo = 1 - pap * 0.68, pfSpan = pap * 1.36;
    for (let q = 0; q < 64; q++) { const f = pfLo + (pfSpan * q) / 63; PAPER[q] = pack(clamp(pr0 * f * 255 + 0.5, 0, 255) | 0, clamp(pr1 * f * 255 + 0.5, 0, 255) | 0, clamp(pr2 * f * 255 + 0.5, 0, 255) | 0, transparent ? 0 : 255); }
    const MR = new Float32Array(gw * 5);
    const tex = (c, mv, r8) => {
      if (avg) c *= spkA;
      else {
        if (c < 0.999) c = clamp01(c + rough * 4 * c * (1 - c) * (r8 - 0.5));
        if (r8 < spk * (0.4 + 0.6 * mv)) c *= 0.3;
      }
      return c * (1 - mot * mv);
    };
    for (let py = 0; py < ch; py++) {
      const gy = py * invG, j0 = Math.min(gh - 2, gy | 0), fy = gy - j0, r0 = j0 * gw * 5, r1 = r0 + gw * 5, iy = ((Math.floor(py * idp) + goy) & 255) << 8;
      for (let q = 0; q < gw * 5; q++) MR[q] = MOT[r0 + q] + (MOT[r1 + q] - MOT[r0 + q]) * fy;
      const row = py * cw;
      for (let px = 0; px < cw; px++) {
        const o = row + px, o4 = o << 2;
        const gx = px * invG, i0 = gx | 0, fx = gx - i0, q0 = i0 * 5, q1 = q0 + 5;
        const hv = RT[iy | ((Math.floor(px * idp) + gox) & 255)];
        const pm = MR[q0 + 4] + (MR[q1 + 4] - MR[q0 + 4]) * fx;
        const pf = 1 - pap * (pm - 0.5) - (avg ? 0 : pap * 0.35 * ((hv >>> 27) / 32 - 0.5));
        const a0 = dA[o4], a1 = dA[o4 + 1], a2 = dA[o4 + 2], a3 = dB[o4];
        if ((a0 | a1 | a2 | a3) === 0) { OUT[o] = PAPER[clamp(((pf - pfLo) / pfSpan) * 63 + 0.5, 0, 63) | 0]; continue; }
        let c0 = 0, c1 = 0, c2 = 0, c3 = 0;
        if (a0) c0 = tex(a0 * inv, MR[q0] + (MR[q1] - MR[q0]) * fx, (hv & 255) / 256);
        if (a1) c1 = tex(a1 * inv, MR[q0 + 1] + (MR[q1 + 1] - MR[q0 + 1]) * fx, ((hv >>> 8) & 255) / 256);
        if (a2) c2 = tex(a2 * inv, MR[q0 + 2] + (MR[q1 + 2] - MR[q0 + 2]) * fx, ((hv >>> 16) & 255) / 256);
        if (a3) c3 = tex(a3 * inv, MR[q0 + 3] + (MR[q1 + 3] - MR[q0 + 3]) * fx, (hv >>> 24) / 256);
        let R = pr0 * pf, Gc = pr1 * pf, Bc = pr2 * pf, t;
        if (c0 > 0) { t = 1 - c0; R = m10 ? R * (t + c0 * f10) : 1 - (1 - R) * (t + c0 * f10); Gc = m11 ? Gc * (t + c0 * f11) : 1 - (1 - Gc) * (t + c0 * f11); Bc = m12 ? Bc * (t + c0 * f12) : 1 - (1 - Bc) * (t + c0 * f12); }
        if (c1 > 0) { t = 1 - c1; R = m20 ? R * (t + c1 * f20) : 1 - (1 - R) * (t + c1 * f20); Gc = m21 ? Gc * (t + c1 * f21) : 1 - (1 - Gc) * (t + c1 * f21); Bc = m22 ? Bc * (t + c1 * f22) : 1 - (1 - Bc) * (t + c1 * f22); }
        if (c2 > 0) { t = 1 - c2; R = m30 ? R * (t + c2 * f30) : 1 - (1 - R) * (t + c2 * f30); Gc = m31 ? Gc * (t + c2 * f31) : 1 - (1 - Gc) * (t + c2 * f31); Bc = m32 ? Bc * (t + c2 * f32) : 1 - (1 - Bc) * (t + c2 * f32); }
        if (c3 > 0) { t = 1 - c3; R = m40 ? R * (t + c3 * f40) : 1 - (1 - R) * (t + c3 * f40); Gc = m41 ? Gc * (t + c3 * f41) : 1 - (1 - Gc) * (t + c3 * f41); Bc = m42 ? Bc * (t + c3 * f42) : 1 - (1 - Bc) * (t + c3 * f42); }
        const al = transparent ? 255 * (1 - (1 - c0) * (1 - c1) * (1 - c2) * (1 - c3)) : 255;
        OUT[o] = pack(clamp(R * 255 + 0.5, 0, 255) | 0, clamp(Gc * 255 + 0.5, 0, 255) | 0, clamp(Bc * 255 + 0.5, 0, 255) | 0, al | 0);
      }
    }
    ctx.putImageData(img, 0, 0);
    return { status };
  }

  /* ---- the chart ---------------------------------------------------------------------- */
  function drawChart(P, ink, V, dotg) {
    const { fx0, fy0, fx1, fy1 } = V;
    const { bx, by } = P;
    // the field (fields): a ring, a square or a diamond with a hole, two rings, bands across or a sunburst
    if (P.disc) {
      const d = P.disc, c = ink(FIELDS), R = d.R, ri = d.ri;
      const ring = (x, y, r1, r0) => { c.beginPath(); c.arc(x, y, r1, 0, TAU); if (r0 > 0) { c.moveTo(x + r0, y); c.arc(x, y, r0, 0, TAU, true); } c.fill(); };
      const poly = (pts) => { c.moveTo(pts[0], pts[1]); for (let q = 2; q < pts.length; q += 2) c.lineTo(pts[q], pts[q + 1]); c.closePath(); };
      if (d.shape === 'square') {
        const a = R * 0.86, b = a * ri, rr = a * 0.1;
        c.beginPath();
        c.moveTo(d.x - a + rr, d.y - a); c.arcTo(d.x + a, d.y - a, d.x + a, d.y + a, rr); c.arcTo(d.x + a, d.y + a, d.x - a, d.y + a, rr); c.arcTo(d.x - a, d.y + a, d.x - a, d.y - a, rr); c.arcTo(d.x - a, d.y - a, d.x + a, d.y - a, rr); c.closePath();
        if (b > 0) poly([d.x - b, d.y - b, d.x + b, d.y - b, d.x + b, d.y + b, d.x - b, d.y + b]);
        c.fill('evenodd');
      } else if (d.shape === 'diamond') {
        const a = R * 1.08, b = a * ri;
        c.beginPath(); poly([d.x, d.y - a, d.x + a, d.y, d.x, d.y + a, d.x - a, d.y]);
        if (b > 0) poly([d.x, d.y - b, d.x + b, d.y, d.x, d.y + b, d.x - b, d.y]);
        c.fill('evenodd');
      } else if (d.shape === 'twin') {
        const ox = Math.cos(d.a) * R * 0.44, oy = Math.sin(d.a) * R * 0.44;
        ring(d.x - ox, d.y - oy, R * 0.6, R * 0.6 * ri); ring(d.x + ox, d.y + oy, R * 0.6, R * 0.6 * ri);
      } else if (d.shape === 'bands') {
        // stripes across the grid's box, Field size apart, Hole wide between them
        const per = R * 0.62, wd = per * (0.25 + 0.65 * (1 - ri)), ca = Math.cos(d.a), sa = Math.sin(d.a), ext = Math.hypot(bx, by) + per;
        c.save(); c.beginPath(); c.rect(-bx, -by, 2 * bx, 2 * by); c.clip();
        c.beginPath();
        for (let q = -Math.ceil(ext / per) - 1; q <= Math.ceil(ext / per) + 1; q++) {
          const o = d.x * -sa + d.y * ca + (q + d.ph) * per; // (each band's middle, across the bands)
          const p0x = -sa * (o - wd / 2), p0y = ca * (o - wd / 2), p1x = -sa * (o + wd / 2), p1y = ca * (o + wd / 2);
          poly([p0x - ca * ext, p0y - sa * ext, p0x + ca * ext, p0y + sa * ext, p1x + ca * ext, p1y + sa * ext, p1x - ca * ext, p1y - sa * ext]);
        }
        c.fill(); c.restore();
      } else if (d.shape === 'sun') {
        // a solid middle (Hole: how big) and rays round it out to the field's size
        const rc = R * Math.max(0.12, ri * 0.55), r0 = rc * 1.22, n = d.rays;
        ring(d.x, d.y, rc, 0);
        c.beginPath();
        for (let q = 0; q < n; q++) {
          const a0 = d.a + (q * TAU) / n, a1 = a0 + TAU / (2 * n);
          c.moveTo(d.x + Math.cos(a0) * r0, d.y + Math.sin(a0) * r0); c.arc(d.x, d.y, R, a0, a1); c.lineTo(d.x + Math.cos(a1) * r0, d.y + Math.sin(a1) * r0); c.arc(d.x, d.y, r0, a1, a0, true);
        }
        c.fill();
      } else ring(d.x, d.y, R, R * ri);
    }
    // the checker (marks): squares, dots, diamonds or triangles, its outer ring left out
    if (P.chk) {
      const { nc, nr, cw, ch, style, flip } = P.chk, c = ink(MARKS), rd = 0.47 * Math.min(cw, ch);
      c.beginPath();
      for (let j = 1; j < nr - 1; j++) for (let i = 1; i < nc - 1; i++) {
        if ((i + j) % 2) continue;
        const x = -bx + i * cw, y = -by + j * ch, mx2 = x + cw / 2, my2 = y + ch / 2;
        if (x > fx1 || x + cw < fx0 || y > fy1 || y + ch < fy0) continue;
        if (style === 'dots') { c.moveTo(mx2 + rd, my2); c.arc(mx2, my2, rd, 0, TAU); } else if (style === 'diamonds') { c.moveTo(mx2, y); c.lineTo(x + cw, my2); c.lineTo(mx2, y + ch); c.lineTo(x, my2); c.closePath(); } else if (style === 'triangles') {
          // (half of each square, the halves turning from row to row)
          if ((j % 2 === 0) !== flip) { c.moveTo(x, y); c.lineTo(x + cw, y); c.lineTo(x, y + ch); } else { c.moveTo(x + cw, y); c.lineTo(x + cw, y + ch); c.lineTo(x, y + ch); }
          c.closePath();
        } else c.rect(x, y, cw, ch);
      }
      c.fill();
    }
    // the paper's dot grid (accents, faint)
    if (dotg > 0) {
      const sp = P.gc / K.dotGrid[0], c = ink(ACCENT, K.dotGrid[2] * dotg), rr = K.dotGrid[1];
      const n0x = Math.ceil((Math.max(fx0, -bx) + bx) / sp), n1x = Math.floor((Math.min(fx1, bx) + bx) / sp), n0y = Math.ceil((Math.max(fy0, -by) + by) / sp), n1y = Math.floor((Math.min(fy1, by) + by) / sp);
      c.beginPath();
      for (let j = n0y; j <= n1y; j++) for (let i = n0x; i <= n1x; i++) {
        if (h01(i, j, P.salt) < 0.35) continue;
        const x = -bx + i * sp, y = -by + j * sp;
        c.moveTo(x + rr, y); c.arc(x, y, rr, 0, TAU);
      }
      c.fill();
    }
    // the grid (lines): ruled, graph paper, rings and spokes, or crosses
    {
      const c = ink(LINES), N = P.flow.noise, g = P.grid;
      c.lineWidth = K.gridW; c.lineCap = 'butt';
      const rule = (xa, ya, xb, yb, id) => {
        const n = 16, L = Math.hypot(xb - xa, yb - ya), ux = (xb - xa) / L, uy = (yb - ya) / L;
        for (let s = 0; s <= n; s++) {
          const f = s / n, w = K.gridWob * N.noise4(id * 3.7, f * 3, 1.3, 0.7) * (s === 0 || s === n ? 0.3 : 1);
          const x = xa + (xb - xa) * f - uy * w, y = ya + (yb - ya) * f + ux * w;
          if (s) c.lineTo(x, y); else c.moveTo(x, y);
        }
      };
      const rules = (sub, id0) => {
        const st = P.gc / sub;
        for (let i = 0; i <= P.cols * sub; i++) { if (sub > 1 && i % sub === 0) continue; const x = -bx + i * st; if (x >= fx0 - 0.01 && x <= fx1 + 0.01) rule(x, -by, x, by, id0 + i); }
        for (let j = 0; j <= P.rows * sub; j++) { if (sub > 1 && j % sub === 0) continue; const y = -by + j * st; if (y >= fy0 - 0.01 && y <= fy1 + 0.01) rule(-bx, y, bx, y, id0 + 500 + j); }
      };
      const box = () => { rule(-bx, -by, bx, -by, 900); rule(bx, -by, bx, by, 901); rule(bx, by, -bx, by, 902); rule(-bx, by, -bx, -by, 903); };
      if (g === 'polar') {
        // rings round the field's middle, a cell apart, and spokes, inside the box
        const ox = P.disc ? P.disc.x : 0, oy = P.disc ? P.disc.y : 0, far = Math.hypot(bx + Math.abs(ox), by + Math.abs(oy));
        c.save(); c.beginPath(); c.rect(-bx, -by, 2 * bx, 2 * by); c.clip();
        c.beginPath();
        for (let q = 1; q * P.gc < far; q++) {
          const rq = q * P.gc, n = Math.max(24, Math.ceil(rq * 220));
          for (let s = 0; s <= n; s++) {
            const an = (s / n) * TAU, rr = rq + K.gridWob * N.noise4(Math.cos(an) * 2 + q * 3.1, Math.sin(an) * 2, 1.3, 0.7);
            const x = ox + Math.cos(an) * rr, y = oy + Math.sin(an) * rr;
            if (s) c.lineTo(x, y); else c.moveTo(x, y);
          }
        }
        const spokes = 4 * Math.max(3, Math.round(P.cols / 2));
        for (let q = 0; q < spokes; q++) { const an = (q / spokes) * TAU; rule(ox + Math.cos(an) * P.gc * 0.5, oy + Math.sin(an) * P.gc * 0.5, ox + Math.cos(an) * far, oy + Math.sin(an) * far, 300 + q); }
        c.stroke(); c.restore();
        c.beginPath(); box(); c.stroke();
      } else if (g === 'crosses') {
        // a small cross where each pair of lines would meet, and the box round them
        const arm = P.gc * 0.17;
        c.beginPath();
        for (let i = 0; i <= P.cols; i++) for (let j = 0; j <= P.rows; j++) {
          const x = -bx + i * P.gc, y = -by + j * P.gc;
          if (x < fx0 - 0.02 || x > fx1 + 0.02 || y < fy0 - 0.02 || y > fy1 + 0.02) continue;
          c.moveTo(x - arm, y); c.lineTo(x + arm, y); c.moveTo(x, y - arm); c.lineTo(x, y + arm);
        }
        box(); c.stroke();
      } else {
        c.beginPath(); rules(1, 0); c.stroke();
        if (g === 'graph') {
          // finer, fainter lines between, four to a cell
          const f = ink(LINES, 0.6);
          f.lineWidth = K.gridW * 0.6; f.lineCap = 'butt';
          f.beginPath(); rules(4, 2000); f.stroke();
        }
      }
    }
    // the flow lines: lines of even flow across the page, swirling round the eddies
    const F = P.flow, hs = 0.0045;
    const gx0 = Math.max(-bx, fx0 - 0.02), gx1 = Math.min(bx, fx1 + 0.02), gy0 = Math.max(-by, fy0 - 0.02), gy1 = Math.min(by, fy1 + 0.02);
    let nLines = 0;
    if (gx1 > gx0 && gy1 > gy0) {
      const cs = hs, nxx = Math.max(2, Math.ceil((gx1 - gx0) / cs) + 1), nyy = Math.max(2, Math.ceil((gy1 - gy0) / cs) + 1);
      const e0 = F.V[0];
      const psi = (x, y) => {
        let st = F.nx * x + F.ny * y;
        if (e0 && e0.calm) { const dx = x - e0.x, dy = y - e0.y, q2 = (dx * dx + dy * dy) / (e0.R * e0.R * 1.5); st = F.nx * e0.x + F.ny * e0.y + (st - F.nx * e0.x - F.ny * e0.y) * (1 - e0.calm * Math.exp(-q2)); }
        let v = st + F.A * F.noise.noise4(x * K.noiseF, y * K.noiseF, F.nz, F.nw);
        for (const e of F.V) {
          const dx = x - e.x, dy = y - e.y, u = dx * e.c + dy * e.s, w = -dx * e.s + dy * e.c;
          const q = Math.sqrt((u * u) / e.e + w * w * e.e) / e.R, qi = q * 64;
          v += e.G * e.R * (qi < 383 ? EDDY[qi | 0] + (EDDY[(qi | 0) + 1] - EDDY[qi | 0]) * (qi - (qi | 0)) : EDDY[384]);
        }
        return v;
      };
      const Hs = new Float64Array((nxx + 1) * (nyy + 1));
      for (let j = 0; j <= nyy; j++) for (let i = 0; i <= nxx; i++) Hs[j * (nxx + 1) + i] = psi(gx0 + i * cs, gy0 + j * cs);
      const levels = contours(Hs, nxx, nyy, gx0, gy0, cs, F.step, F.off * F.step);
      const lw = K.lineW * P.weight, aw0 = Math.sqrt(P.weight), gapBase = P.arrows > 0 ? K.gap * (0.6 / Math.max(0.12, P.arrows)) : 0;
      const plain = [[], []], dashed = [[], []], heads = [[], []];
      for (const [lvl, list] of levels) {
        list.forEach((ln, li) => {
          let pts = smoothLine(ln.pts, ln.closed, 2);
          if (pts.length < 6) return;
          // the way the flow runs along it
          const n2 = pts.length / 2, mi = Math.floor(n2 / 2) * 2, x = pts[mi], y = pts[mi + 1], e = 1e-4;
          const gxp = (psi(x + e, y) - psi(x - e, y)) / (2 * e), gyp = (psi(x, y + e) - psi(x, y - e)) / (2 * e);
          const tx = pts[(mi + 2) % pts.length] - pts[mi], ty = pts[(mi + 3) % pts.length] - pts[mi + 1];
          if (tx * gyp - ty * gxp < 0) { const q = []; for (let i = n2 - 1; i >= 0; i--) q.push(pts[2 * i], pts[2 * i + 1]); pts = q; }
          const id = ihash(lvl, li, P.salt), dk = h01(id, 1, 3) < (ln.closed ? P.darkP[1] : P.darkP[0]) ? 1 : 0;
          const isDash = h01(id, 2, 3) < P.dashes * 0.36;
          (isDash ? dashed : plain)[dk].push(pts, ln.closed);
          nLines++;
          if (gapBase > 0 && h01(id, 4, 3) < 0.25 + 0.75 * Math.min(1, P.arrows * 1.4)) {
            const Ls = lengths(pts, ln.closed), Ltot = Ls[Ls.length - 1];
            if (Ltot < gapBase * 0.5) return;
            const gap = ln.closed ? Ltot / Math.max(1, Math.round(Ltot / gapBase)) : gapBase;
            const sh = V.flowOn ? K.flowGaps * V.ph * gap : 0;
            let s = (h01(id, 5, 3) * gap + sh) % gap, seg = 0;
            const n = pts.length / 2;
            for (; s < Ltot; s += gap) {
              while (seg < n - 1 && Ls[seg + 1] < s) seg++;
              const a0 = seg * 2, b0 = ((seg + 1) % n) * 2, l0 = Ls[seg], l1 = Ls[seg + 1];
              const f = l1 > l0 ? (s - l0) / (l1 - l0) : 0, ax = pts[a0] + (pts[b0] - pts[a0]) * f, ay = pts[a0 + 1] + (pts[b0 + 1] - pts[a0 + 1]) * f;
              let dx = pts[b0] - pts[a0], dy = pts[b0 + 1] - pts[a0 + 1]; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
              if (ax < fx0 - 0.01 || ax > fx1 + 0.01 || ay < fy0 - 0.01 || ay > fy1 + 0.01) continue;
              heads[dk].push(ax, ay, dx, dy);
            }
          }
        });
      }
      for (let dk = 0; dk < 2; dk++) {
        const c = ink(dk ? ACCENT : LINES);
        c.save(); c.beginPath(); c.rect(-bx, -by, 2 * bx, 2 * by); c.clip();
        c.lineWidth = lw; c.lineCap = 'round';
        const path = (arr) => {
          c.beginPath();
          for (let i = 0; i < arr.length; i += 2) {
            const pts = arr[i];
            c.moveTo(pts[0], pts[1]);
            for (let q = 2; q < pts.length; q += 2) c.lineTo(pts[q], pts[q + 1]);
            if (arr[i + 1]) c.closePath();
          }
        };
        path(plain[dk]); c.stroke();
        if (dashed[dk].length) {
          const per = K.dash[0] + K.dash[1];
          c.setLineDash(K.dash); c.lineDashOffset = V.flowOn ? -K.flowGaps * V.ph * per : 0;
          path(dashed[dk]); c.stroke(); c.setLineDash([]);
        }
        const H2 = heads[dk], al = K.arrow[0] * aw0, aw = K.arrow[1] * aw0;
        c.beginPath();
        for (let i = 0; i < H2.length; i += 4) {
          const x = H2[i], y = H2[i + 1], dx = H2[i + 2], dy = H2[i + 3];
          c.moveTo(x + dx * al * 0.55, y + dy * al * 0.55);
          c.lineTo(x - dx * al * 0.45 - dy * aw, y - dy * al * 0.45 + dx * aw);
          c.lineTo(x - dx * al * 0.45 + dy * aw, y - dy * al * 0.45 - dx * aw);
          c.closePath();
        }
        c.fill();
        c.restore();
      }
    }
    // the notes: numbers, rings, dots
    const em = P.em, adv = (PL.glyphs.ADV / PL.glyphs.UPM) * em * 0.9;
    for (let dk = 0; dk < 2; dk++) {
      const c = ink(dk ? ACCENT : LINES);
      c.lineWidth = (K.numBold * (em / K.numEm) * PL.glyphs.UPM) / em;
      for (const n of P.N) {
        if (!!n.dark !== !!dk) continue;
        const s = String(n.v), x = n.x, y = n.y;
        if (x > fx1 + 0.02 || x < fx0 - 0.02 - adv * s.length || y > fy1 + 0.02 + em || y < fy0 - 0.02) continue;
        for (let q = 0; q < s.length; q++) {
          const P2 = PL.glyphs.path(s[q]);
          if (!P2) continue;
          c.save(); c.translate(x + q * adv, y); c.scale(em / PL.glyphs.UPM, -em / PL.glyphs.UPM); c.fill(P2); c.stroke(P2); c.restore();
        }
      }
    }
    for (let dk = 0; dk < 2; dk++) {
      const c = ink(dk ? ACCENT : LINES);
      c.lineWidth = K.ring[1];
      c.beginPath();
      for (const rg of P.RG) {
        if (!!rg.dark !== !!dk) continue;
        const x = rg.x, y = rg.y;
        c.moveTo(x + K.ring[0], y); c.arc(x, y, K.ring[0], 0, TAU);
      }
      c.stroke();
    }
    {
      const c = ink(MARKS);
      c.beginPath();
      for (const d of P.DT) {
        const x = d.x, y = d.y;
        c.moveTo(x + K.dotR, y); c.arc(x, y, K.dotR, 0, TAU);
      }
      c.fill();
    }
    return `Chart, ${P.cols} × ${P.rows} grid, ${nLines} flow lines`;
  }

  /* ---- the maze ----------------------------------------------------------------------- */
  // the maze's field on a grid over the part shown: the waves' amplitudes and phases kept while the part and the
  // settings stay the same, so a moving frame only adds them up again
  function mazeField(P, gx0, gy0, nx, ny, cs) {
    const key = [planCache.key, gx0.toFixed(5), gy0.toFixed(5), nx, ny, cs.toFixed(6)].join('|');
    if (fieldCache.key === key) return fieldCache.F;
    const n = (nx + 1) * (ny + 1), NW = P.W.length;
    const AC = new Float32Array(n * NW), AS = new Float32Array(n * NW), WB = new Float32Array(n);
    const MW = new Float32Array(n), MD = new Float32Array(n), MA = new Float32Array(n), MI = new Int16Array(n), MB = new Float32Array(n), EB = new Float32Array(n);
    const RC = new Float64Array(NW), RS = new Float64Array(NW);
    for (const w of P.W) { w.cx = Math.cos(w.kx * cs); w.sx = Math.sin(w.kx * cs); }
    for (let j = 0; j <= ny; j++) {
      const y = gy0 + j * cs;
      for (let q = 0; q < NW; q++) { const w = P.W[q], a0 = w.kx * gx0 + w.ky * y; RC[q] = Math.cos(a0); RS[q] = Math.sin(a0); }
      for (let i = 0; i <= nx; i++) {
        const x = gx0 + i * cs, s = j * (nx + 1) + i;
        if ((i & 63) === 63) for (let q = 0; q < NW; q++) { const w = P.W[q], a0 = w.kx * x + w.ky * y; RC[q] = Math.cos(a0); RS[q] = Math.sin(a0); } // (kept exact)
        // the patches' way here (their directions averaged, near ones counting most) and how sure it is, and how
        // much each wave belongs to it
        let C = 0, Sn = 0, kk = 0, ws = 0;
        const iv = 1 / (K.patchSoft * K.patchSoft);
        for (const q of P.PT) { const dx = x - q.x, dy = y - q.y, w = Math.exp(-(dx * dx + dy * dy) * iv); C += w * q.c2; Sn += w * q.s2; kk += w * q.k; ws += w; }
        if (ws > 1e-12) { C /= ws; Sn /= ws; kk /= ws; } else { C = 0; Sn = 0; kk = 1; }
        const rr = Math.hypot(C, Sn);
        let wsum = 0;
        for (let q = 0; q < NW; q++) {
          const w = P.W[q], ex = kk * (rr - w.c2 * C - w.s2 * Sn), o = s * NW + q;
          // (the wave's cos and sin here, turned on from the row's last place)
          const cr = RC[q], sr = RS[q], cn = cr * w.cx - sr * w.sx, sn = sr * w.cx + cr * w.sx;
          RC[q] = cn; RS[q] = sn;
          if (ex >= 7.99) { AC[o] = 0; AS[o] = 0; continue; }
          const fi = ex * 128, ii = fi | 0, amp = EXPT[ii] + (EXPT[ii + 1] - EXPT[ii]) * (fi - ii);
          AC[o] = amp * cr; AS[o] = amp * sr; wsum += amp * amp;
        }
        WB[s] = Math.sqrt(wsum / 2) || 1;
        // the shapes: the strongest one here, how much, and the distance it rings round (dotted patches apart)
        for (let m = 0; m < P.M.length; m++) {
          const M = P.M[m], dx = x - M.x, dy = y - M.y;
          if (M.type === 2) { const d = Math.hypot(dx, dy); if (d < M.R) MB[s] = Math.max(MB[s], 1 - sstep(M.R * 0.6, M.R, d)); continue; }
          // (how far out on its rings: boxes, rings, diamonds or a spiral's turns)
          const ux = dx / M.ax, uy = dy * M.ax;
          const d = M.shape === 0 ? Math.max(Math.abs(ux), Math.abs(uy)) : M.shape === 2 ? 0.72 * (Math.abs(ux) + Math.abs(uy)) : Math.hypot(ux, uy);
          const w = 1 - sstep(M.R * 0.55, M.R, d);
          if (w > MW[s]) { MW[s] = w; MI[s] = m; MD[s] = d; MA[s] = M.shape === 3 ? M.arms * Math.atan2(uy, ux) : 0; }
        }
        // the edge: lines run along it, none past it
        EB[s] = Math.min(P.bx - Math.abs(x), P.by - Math.abs(y), P.bare ? (P.bare.thr - P.bare.at(x, y)) * K.coverD : 9);
      }
    }
    const F = { AC, AS, WB, MW, MD, MA, MI, MB, EB, n, NW };
    fieldCache = { key, F };
    return F;
  }

  function drawMaze(P, ink, V, dotg) {
    const { fx0, fy0, fx1, fy1, ph, flowOn, amt } = V;
    const lam = P.lam, k0 = P.k0;
    // the dot grid (accents, faint): along the rows, between the characters' places
    if (dotg > 0) {
      const c = ink(ACCENT, K.dotGrid[2] * dotg), rr = K.dotGrid[1];
      c.beginPath();
      const half = P.col / 2, x0 = -((P.cols - 1) * P.col) / 2 - half;
      for (let j = 0; j < P.rowsY.length; j++) {
        const y = P.rowsY[j] + P.rowOff - P.em * 0.36;
        if (y < fy0 - 0.01 || y > fy1 + 0.01) continue;
        for (let i = 0; i <= P.cols * 2; i++) {
          const x = x0 + i * half;
          if (x < fx0 - 0.01 || x > fx1 + 0.01 || h01(i, j, P.salt) < 0.3) continue;
          c.moveTo(x + rr, y); c.arc(x, y, rr, 0, TAU);
        }
      }
      c.fill();
    }
    // the frames (fields): rounded squares, circles, solid squares or pills
    if (P.SQ.length) {
      const c = ink(FIELDS), fr = P.frames;
      c.lineWidth = K.sq.lw;
      c.beginPath();
      for (const s of P.SQ) {
        const x = s.x - s.w / 2, y = s.y - s.h / 2;
        if (x > fx1 || x + s.w < fx0 || y > fy1 || y + s.h < fy0) continue;
        if (fr === 'circles') { c.moveTo(s.x + s.w / 2, s.y); c.ellipse(s.x, s.y, s.w / 2, s.h / 2, 0, 0, TAU); continue; }
        const rr = fr === 'pills' ? Math.min(s.w, s.h) / 2 : Math.min(K.sq.r, s.w / 2, s.h / 2);
        c.moveTo(x + rr, y); c.arcTo(x + s.w, y, x + s.w, y + s.h, rr); c.arcTo(x + s.w, y + s.h, x, y + s.h, rr); c.arcTo(x, y + s.h, x, y, rr); c.arcTo(x, y, x + s.w, y, rr); c.closePath();
      }
      if (fr === 'solid') c.fill(); else c.stroke();
    }
    // the maze (lines): where a field of waves, lined up in patches and bent into the shapes, crosses nothing
    let nLines = 0;
    const gx0 = Math.max(-P.bx - lam, fx0 - 0.02), gx1 = Math.min(P.bx + lam, fx1 + 0.02), gy0 = Math.max(-P.by - lam, fy0 - 0.02), gy1 = Math.min(P.by + lam, fy1 + 0.02);
    if (gx1 > gx0 && gy1 > gy0) {
      const cs = lam / 7.5, nx = Math.ceil((gx1 - gx0) / cs), ny = Math.ceil((gy1 - gy0) / cs);
      const F = mazeField(P, gx0, gy0, nx, ny, cs), NW = F.NW;
      const cph = new Float32Array(NW), sph = new Float32Array(NW), A = flowOn ? 1.25 * amt : 0;
      for (let q = 0; q < NW; q++) {
        const w = P.W[q], f = w.ph + (A ? A * (Math.sin(TAU * w.m * ph + w.mp) - Math.sin(w.mp)) : 0);
        cph[q] = Math.cos(f); sph[q] = Math.sin(f);
      }
      const mph = P.M.map((M) => M.ph + (A ? A * 1.6 * (Math.sin(TAU * M.m * ph + M.mp) - Math.sin(M.mp)) : 0));
      const Hs = new Float64Array(F.n), AC = F.AC, AS = F.AS, WB = F.WB, MW = F.MW, MD = F.MD, MA = F.MA, MI = F.MI, EB = F.EB;
      for (let s = 0; s < F.n; s++) {
        let v = 0;
        const o = s * NW;
        for (let q = 0; q < NW; q++) v += AC[o + q] * cph[q] - AS[o + q] * sph[q];
        v /= WB[s];
        const w = MW[s];
        if (w > 0) v = v * (1 - w) + w * 1.25 * Math.cos(k0 * MD[s] + MA[s] + mph[MI[s]]);
        const de = EB[s];
        if (de < lam * 0.3) v = de < 0 ? -1.5 : v * sstep(0, lam * 0.3, de) - (1 - sstep(0, lam * 0.3, de)); // (none past the edge)
        Hs[s] = v;
      }
      const lines = contours(Hs, nx, ny, gx0, gy0, cs, 1e9, 0).get(0) || [];
      const c = ink(LINES);
      c.lineWidth = K.mazeW * P.weight; c.lineCap = 'round'; c.lineJoin = 'bevel';
      c.beginPath();
      const dots = [];
      const dotAt = (x, y) => {
        const i = Math.round((x - gx0) / cs), j = Math.round((y - gy0) / cs);
        if (i < 0 || j < 0 || i > nx || j > ny) return 0;
        return F.MB[j * (nx + 1) + i];
      };
      for (const ln of lines) {
        const raw = ln.pts;
        if (raw.length < 4) continue;
        // (a hand's wobble)
        for (let i = 0; i < raw.length; i += 2) {
          const px = raw[i], py = raw[i + 1];
          raw[i] = px + K.mazeWob * P.noise.noise4(px * 55, py * 55, 3.3, 1.1); raw[i + 1] = py + K.mazeWob * P.noise.noise4(px * 55 + 50, py * 55, 7.7, 2.2);
        }
        const pts = smoothLine(raw, ln.closed, V.sc > 1400 ? 2 : 1);
        nLines++;
        // dotted where a patch of dots lies over it, solid elsewhere
        const n = pts.length / 2;
        let open = false, acc = K.dotsGap * 0.5;
        for (let i = 0; i < n; i++) {
          const x = pts[2 * i], y = pts[2 * i + 1], dz = dotAt(x, y) > 0.5;
          if (dz) {
            if (open) { c.lineTo(x, y); open = false; }
            if (i) acc += Math.hypot(x - pts[2 * i - 2], y - pts[2 * i - 1]);
            if (acc >= K.dotsGap) { dots.push(x, y); acc = 0; }
          } else {
            if (!open) { c.moveTo(x, y); open = true; } else c.lineTo(x, y);
          }
        }
        if (open && ln.closed && dotAt(pts[0], pts[1]) <= 0.5) c.lineTo(pts[0], pts[1]);
      }
      c.stroke();
      c.beginPath();
      const dr = K.dotsR * Math.sqrt(P.weight);
      for (let i = 0; i < dots.length; i += 2) { c.moveTo(dots[i] + dr, dots[i + 1]); c.arc(dots[i], dots[i + 1], dr, 0, TAU); }
      c.fill();
    }
    // the whorls (marks): fine lines ringing round a middle, ragged at the rim
    for (const w of P.WH) {
      const R = w.R;
      if (!(w.x + R * 1.4 < fx0 || w.x - R * 1.4 > fx1 || w.y + R * 1.4 < fy0 || w.y - R * 1.4 > fy1)) {
        const cs = K.whorl.gap / 4.5, n = Math.ceil((2.8 * R) / cs), X0 = w.x - 1.4 * R, Y0 = w.y - 1.4 * R, kw = TAU / (2 * K.whorl.gap);
        const Nz = PL.noise.get(w.seed), ca = Math.cos(w.a), sa = Math.sin(w.a), wph = w.ph + (flowOn ? amt * 2 * (Math.sin(TAU * ph + w.mp) - Math.sin(w.mp)) : 0);
        const Hs = new Float64Array((n + 1) * (n + 1)), nc = Math.ceil(n / 4) + 1, BN = new Float32Array((nc + 1) * (nc + 1));
        for (let j = 0; j <= nc; j++) for (let i = 0; i <= nc; i++) { const x = X0 + i * 4 * cs, y = Y0 + j * 4 * cs; BN[j * (nc + 1) + i] = 0.0045 * Nz.noise4(x * 12, y * 12, 1, 2) + 0.0012 * Nz.noise4(x * 45, y * 45, 3, 4); }
        for (let j = 0; j <= n; j++) {
          const jb = j >> 2, fj = (j & 3) / 4;
          for (let i = 0; i <= n; i++) {
            const x = X0 + i * cs, y = Y0 + j * cs, dx = x - w.x, dy = y - w.y, u = (dx * ca + dy * sa) / w.e, v = -dx * sa + dy * ca;
            const ib = i >> 2, fi = (i & 3) / 4, b0 = jb * (nc + 1) + ib;
            const bend = (BN[b0] * (1 - fi) + BN[b0 + 1] * fi) * (1 - fj) + (BN[b0 + nc + 1] * (1 - fi) + BN[b0 + nc + 2] * fi) * fj;
            Hs[j * (n + 1) + i] = Math.cos(kw * (Math.hypot(u, v) + bend) + wph);
          }
        }
        const L = contours(Hs, n, n, X0, Y0, cs, 1e9, 0).get(0) || [];
        const c = ink(MARKS);
        c.save();
        c.beginPath();
        for (let q = 0; q <= 64; q++) {
          const an = (q / 64) * TAU, rr = R * (0.92 + 0.14 * Nz.noise4(Math.cos(an) * 2, Math.sin(an) * 2, 5, 5));
          const x = w.x + Math.cos(an) * rr * w.e * ca - Math.sin(an) * rr * sa, y = w.y + Math.cos(an) * rr * w.e * sa + Math.sin(an) * rr * ca;
          if (q) c.lineTo(x, y); else c.moveTo(x, y);
        }
        c.clip();
        c.lineWidth = K.whorl.lw;
        c.beginPath();
        for (const ln of L) {
          const pts = smoothLine(ln.pts, ln.closed, 1);
          if (pts.length < 4) continue;
          c.moveTo(pts[0], pts[1]);
          for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
          if (ln.closed) c.closePath();
        }
        c.setLineDash([0.05, 0.0035, 0.021, 0.004, 0.034, 0.003]);
        c.stroke();
        c.restore();
      }
    }
    // the characters (marks)
    const em = P.em, adv = (PL.glyphs.ADV / PL.glyphs.UPM) * em;
    let count = 0;
    {
      const c = ink(MARKS), sc = V.sc, F = em * sc, bold = K.digBold * (em / K.digEm) * sc;
      const rings = [], fills = [], bars = [], stamps = [], small = [];
      for (const d of P.DG) {
        const x = d.x, y = d.y, kind = d.kind, chh = d.ch;
        if (x < fx0 - 0.02 || x > fx1 + 0.02 || y < fy0 - 0.03 || y > fy1 + 0.03) continue;
        count++;
        if (kind === 1) { rings.push(x, y); small.push(chh, x, y); continue; }
        if (kind === 2) { fills.push(x, y); continue; }
        if (kind === 3) { bars.push(x, y); continue; }
        stamps.push(chh, x - adv / 2, y);
      }
      // the characters stamped on (in the plate's own pixels), the circled ones smaller in their rings
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
      for (let i = 0; i < stamps.length; i += 3) {
        const st = stamp(stamps[i], F, bold, '#0f0');
        if (!st) continue;
        const [X, Y] = V.toPx(MARKS, stamps[i + 1], stamps[i + 2]);
        c.drawImage(st.cv, X - st.ox, Y - st.oy);
      }
      const capH = em * 0.73, sm = 0.6;
      for (let i = 0; i < small.length; i += 3) {
        const st = stamp(small[i], F * sm, bold * 0.8, '#0f0');
        if (!st) continue;
        const [X, Y] = V.toPx(MARKS, small[i + 1] - (adv * sm) / 2, small[i + 2] - capH / 2 + (capH * sm) / 2);
        c.drawImage(st.cv, X - st.ox, Y - st.oy);
      }
      c.restore();
      c.lineWidth = K.digBold * (em / K.digEm) * 1.35;
      c.beginPath();
      for (let i = 0; i < rings.length; i += 2) { const x = rings[i], y = rings[i + 1] - capH / 2, r = capH * 0.6; c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }
      c.stroke();
      c.beginPath();
      for (let i = 0; i < fills.length; i += 2) { const x = fills[i], y = fills[i + 1] - capH / 2, r = capH * 0.4; c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }
      for (let i = 0; i < bars.length; i += 2) c.rect(bars[i] - capH * 0.2, bars[i + 1] - capH, capH * 0.4, capH);
      c.fill();
    }
    return `Maze, ${count.toLocaleString('en-US')} characters, ${nLines} lines`;
  }

  // New variation: a page with its shapes and their sizes picked afresh (the colors, the characters, the print and
  // the animation stay as they are)
  function randomize(rand) {
    const r = (a, b) => a + (b - a) * rand(), ri = (a, b) => Math.floor(a + (b - a + 1) * rand());
    const pick = (list) => {
      let u = rand() * list.reduce((t, q) => t + q[1], 0);
      for (const [v, w] of list) if ((u -= w) < 0) return v;
      return list[0][0];
    };
    if (rand() < 0.5) {
      const field = pick([['ring', 4], ['square', 1.2], ['diamond', 1], ['twin', 1.2], ['bands', 1.2], ['sun', 1.4]]);
      return {
        page: 'chart', field,
        disc: rand() < 0.06 ? 0 : field === 'bands' ? r(55, 110) : r(78, 116),
        hole: field === 'sun' ? r(15, 60) : field === 'bands' ? r(25, 80) : rand() < 0.12 ? r(0, 25) : r(45, 80),
        checker: pick([['squares', 5], ['dots', 1.6], ['diamonds', 1.6], ['triangles', 1.4]]), checks: rand() < 0.07 ? 0 : ri(8, 19),
        grid: pick([['ruled', 5], ['graph', 1.6], ['polar', 1.6], ['crosses', 1.4]]), cells: ri(7, 15),
        lines: ri(12, 34), swirl: rand() < 0.06 ? 0 : r(30, 92), eddies: pick([[1, 1.5], [2, 3], [3, 1.6], [4, 0.6]]), arrows: r(25, 85), dashes: r(0, 45), fweight: r(75, 170),
        length: pick([[1, 1], [2, 4], [3, 1.2]]), tsize: r(80, 130), numbers: r(35, 85), rings: r(25, 75), dots: r(15, 65),
      };
    }
    return {
      page: 'maze', spacing: r(75, 145), order: r(20, 85), cover: rand() < 0.55 ? 100 : r(45, 90), mweight: r(70, 150),
      angles: pick([['mixed', 4], ['straight', 1.5], ['diagonal', 1.2], ['any', 1.2]]),
      motif: pick([['boxes', 3], ['rings', 1.5], ['diamonds', 1.3], ['spirals', 1.3], ['mixed', 1.5]]), shapes: r(20, 85),
      digits: r(25, 75), frames: pick([['squares', 4], ['circles', 1.4], ['solid', 1], ['pills', 1.4]]), squares: rand() < 0.1 ? 0 : r(50, 100),
      whorl: rand() < 0.15 ? 0 : r(45, 100), whorls: pick([[1, 4], [2, 2], [3, 1]]),
      mix: r(0, 35), tsize: r(80, 130), rings: r(25, 70), dots: r(20, 60),
    };
  }

  PL.tools.register({
    id: 'notepad',
    name: 'Notepad',
    kind: 'Pop art',
    tagline: 'Charts and mazes in overprinted inks',
    about: 'A notebook page printed in a few inks laid over one another: a chart of a grid over a checker and a ring, a square, bands or a sunburst, with flow lines swirling round eddies; or a maze of lines winding through rows of characters, framed squares and whorls. Write it in numbers, letters, binary, symbols or characters of your own. Where inks cross they darken one another. In the animation the arrowheads run along the lines and the maze flows, in a seamless loop.',
    raster: true,
    inks: {
      min: 5, max: 5, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the paper and the lines' ink
      rotateFrom: 1, // Rotate turns the four inks round
      hint: 'The paper, then its four inks: Lines (the grid and the flow lines, the maze, most labels and rings), Marks (the checker, the maze\'s characters, the dots and the whorls), Fields (the field, the frames) and Accents (dark lines, labels and rings, the dot grid). Where inks cross they darken one another, as printed inks do.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How much and how often it moves (0: still)',
    defaults: {
      palette: 'Tropic', // the preset the style opens on (its card's colors)
      anim: { amount: 1, fps: 24, frames: 240 }, // a 10 s loop
      output: { ratio: '1:1' },
      fx: {},
    },
    paint,
    randomize,
    _K: K,
    _plan: plan,
  });
})();
