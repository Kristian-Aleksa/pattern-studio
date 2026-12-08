/* ==========================================================================
   tools/circle.js — Circle: swirling circles.

   1. Layout: Swirl (rows of circles along arms that run out of a hole,
      bending round on the way: near the hole, out at the edge or anywhere
      between, by Bend at; the circles one size or growing going out, by
      Taper), Rosette (circles one golden angle apart that grow as they wind
      out from the middle), Rings (rings of circles round an empty middle,
      each ring bigger than the one inside it and turned by Twist) or Scatter
      (dots spread loosely over the frame). Each layout keeps its own size,
      hole, reach, centre, echoes, mix and opacity, so each opens on a look
      of its own: tight trails on the swirl (round a hole a little off
      centre), fewer and plainer circles on the others (centred).
      The swirl's circles never take more than half the room between two
      arms, so many arms or a hard bend give smaller circles, not a crowd.
   2. Echoes: each circle can trail copies of itself: turned back round the
      middle, against the way the circles turn as they flow (a scattered
      dot's copies trail back along its round). Each trail is printed as a
      stack of its own, and the circles go on top of them all.
   3. Inks: the ground, the circles' ink, then the inks the echoes step
      through (Ramp), alternate with the last ink (Stripes) or are all the
      last ink (Solid). Mix starts some streams of circles (dots) further
      along the inks. Opacity prints every copy as a see-through ink that
      darkens where it overlaps another.
   4. Animation (Motion): the circles swirl into the hole (or out of it, with
      Flow) in beats: each eases off and rests (Pulse) or winds up and
      overshoots before it settles (Spring), or the flow glides on. On each
      beat the swirl moves on one place and one arm round, the rings one
      ring, the rosette and the dots a quarter of the way round (at Motion
      0.5); the rings' spokes, the rosette's arms and the dots start their
      beats in turn, so each beat ripples round. With Drag the echoes fall
      behind as the circles move, stretching the trails, and catch up as
      they settle. Swell rolls waves of swelling through the circles (the
      swirl's only swell, so it never cracks open); Sway sets the swirl's
      arms swaying, the rosette winding and unwinding, every other ring
      turning to and fro and the dots wandering. The loop always carries the
      pattern on by whole steps and every wave is 0 at both its ends, so the
      loop is seamless and frame 1 is the still; Motion 0 holds it.
   Print grain (Multiply) holds still on top, like ink on paper.
   ========================================================================== */
(() => {
  const { hash } = PL.rng;
  const TAU = Math.PI * 2;
  const GOLD = TAU * (1 - 2 / (1 + Math.sqrt(5))); // the golden angle, 137.5°
  // The rosette flows along 21 arms: circle i moves on to where circle i + 21 was. 21 is a Fibonacci
  // number, so the arms are real spirals of the pattern; one step turns the picture 7.7° (21 golden angles),
  // and the circles of an arm (one ink each) are never next to each other.
  const ARMS = 21;
  const STEP = (() => { const a = (ARMS * GOLD) % TAU; return a > Math.PI ? a - TAU : a; })();
  const LAYOUTS = ['swirl', 'rosette', 'rings', 'scatter'];

  // The ground, the circles' ink, then the inks their echoes step through, one each.
  const PALETTES = [
    { name: 'Vortex', colors: ['#721EBA', '#9119F1', '#AD21F6', '#C64FF3', '#E083FA', '#E7B9FB', '#ECCEFD', '#F1DEF9'] },
    { name: 'Lilac', colors: ['#D2BAF6', '#6A1EE0', '#3A12C4', '#9A3AF6', '#2E1080', '#A266F6', '#C6A2F6', '#EADEF6'] },
    { name: 'Paper', colors: ['#F6F6F6', '#8A1EDE', '#C666F6', '#C6A2F6', '#D2BAF6', '#EADEF6', '#2A1E36'] },
    { name: 'Confetti', colors: ['#8A1EDE', '#EADEF6', '#C6A2F6', '#5A2A7E', '#1E122A'] },
    { name: 'Ember', colors: ['#5A0F14', '#E0301E', '#F2602A', '#F78A3A', '#FAB05A', '#FCCB86', '#FDE2B8', '#FFF3DE'] },
    { name: 'Lagoon', colors: ['#0B2A4A', '#1E7FD6', '#2BA3E0', '#3FC4DF', '#6ADCD8', '#9EEBD9', '#CBF5E6', '#F0FBF5'] },
    { name: 'Moss', colors: ['#17301E', '#3E8E3A', '#5BAA3E', '#86C24A', '#B0D65E', '#D0E486', '#E6EFB4', '#F6F8E2'] },
    { name: 'Rose', colors: ['#FBF3EF', '#D9566A', '#E98488', '#F2B2B0', '#F7D6D2', '#B22D52', '#5E1430'] },
    { name: 'Cobalt', colors: ['#F2F4F8', '#2443B8', '#4A6CD4', '#7896E0', '#A9BDEB', '#D4DEF4', '#101B4A'] },
    { name: 'Mono', colors: ['#151515', '#F2F2F2', '#D6D6D6', '#B4B4B4', '#8E8E8E', '#6A6A6A', '#4A4A4A', '#2E2E2E'] },
  ];

  function roles(n) {
    if (n <= 2) return ['Ground', 'Circles'];
    return ['Ground', 'Circles', ...Array.from({ length: n - 2 }, (_, i) => `Echo ${i + 1}`)];
  }
  const spec = (n) => ({ ramp: Math.max(1, n - 1), accents: 0 });
  const isLight = (hex) => PL.color.luminance(hex) > 0.35;

  // "New colors": a deep ground under a ramp from a strong ink out to a pale tint, or a paper ground under
  // a ramp from a strong ink to a pale one, with a dark ink last (the very back of the echoes).
  function generate(n, rng) {
    const C = PL.color;
    const h = rng.float(0, 360);
    const m = Math.max(1, n - 1);
    if (rng.chance(0.72)) {
      const ground = C.lch(rng.float(0.27, 0.4), rng.float(0.1, 0.17), h);
      const hf = h + rng.float(-12, 18), hm = hf + rng.pick([-1, 1]) * rng.float(15, 45);
      const stops = [C.lch(rng.float(0.5, 0.62), rng.float(0.19, 0.27), hf), C.lch(rng.float(0.7, 0.78), rng.float(0.14, 0.2), hm), C.lch(rng.float(0.93, 0.97), rng.float(0.02, 0.05), hm)];
      return [ground, ...C.ramp(stops, m)];
    }
    const ground = C.lch(rng.float(0.95, 0.98), rng.float(0.003, 0.015), h);
    const stops = [C.lch(rng.float(0.45, 0.55), rng.float(0.19, 0.26), h), C.lch(rng.float(0.66, 0.74), rng.float(0.13, 0.19), h + rng.float(-25, 25)), C.lch(rng.float(0.9, 0.94), rng.float(0.03, 0.06), h)];
    if (m < 3) return [ground, ...C.ramp(stops, m)];
    return [ground, ...C.ramp(stops, m - 1), C.lch(rng.float(0.17, 0.24), rng.float(0.03, 0.07), h + rng.float(-30, 30))];
  }

  // + adds an ink in the middle of the widest step of the ramp (with only the ground and the circles' ink,
  // an end for the echoes: paler on a dark ground, darker on a light one).
  function add(colors) {
    const C = PL.color;
    const c = colors.slice();
    if (c.length < 2) return fit(c, 2);
    if (c.length === 2) { c.push(C.mix(c[1], isLight(c[0]) ? '#1A1424' : '#FFFFFF', 0.6)); return c; }
    const dist = (a, b) => { const A = C.hexToOklab(a), B = C.hexToOklab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
    let best = 1, bd = -1;
    for (let k = 1; k < c.length - 1; k++) { const d = dist(c[k], c[k + 1]); if (d > bd) { bd = d; best = k; } }
    c.splice(best + 1, 0, C.mix(c[best], c[best + 1], 0.5));
    return c;
  }

  function fit(colors, n) {
    const C = PL.color;
    let c = (colors || []).map(C.normHex).filter(Boolean);
    if (!c.length) c = PALETTES[0].colors.slice();
    if (c.length === 1) c.push(C.mix(c[0], isLight(c[0]) ? '#000000' : '#FFFFFF', 0.8));
    if (c.length === n) return c;
    if (c.length > n) return n <= 2 ? [c[0], c[1]] : [...c.slice(0, n - 1), c[c.length - 1]]; // keep the ramp's end
    while (c.length < n) c = add(c);
    return c;
  }

  const S = (section, key, label, min, max, def, extra = {}) => ({ section, key, label, type: 'range', min, max, def, step: 1, ...extra });
  const layoutOf = (p) => (LAYOUTS.includes(p.layout) ? p.layout : 'swirl');
  const is = (...ls) => (p) => ls.includes(layoutOf(p));
  const radial = is('swirl', 'rosette', 'rings');
  // Each layout keeps its own Size, Hole, Reach, Centre, Echoes, Mix and Opacity (Swirl's under the plain key,
  // the others' under r-, g- and d- keys), so every layout opens on its own look and keeps it when you switch back.
  // (The Swirl opens off-centre; the Rosette and the Rings open centred.)
  const PRE = { swirl: '', rosette: 'r', rings: 'g', scatter: 'd' };
  const own = (p, key) => { const v = p[PRE[layoutOf(p)] + key]; return v === undefined ? p[key] : v; };

  const HOLE = 'How big the empty middle is that the circles come out of';
  const ECHOES = 'How many copies trail each circle, each a step further through the inks';
  const MIX = 'Share of the streams of circles that start further along the inks';
  const OPACITY = 'How solid the circles are: below 100 % every copy prints as a see-through ink that darkens where it overlaps';
  const ACROSS = 'Where the middle sits, left to right', DOWN = 'Where the middle sits, top to bottom';
  const PARAMS = [
    { section: 'Layout', key: 'layout', label: 'Layout', type: 'seg', def: 'swirl', rand: false,
      hint: 'Swirl: rows of circles along arms that bend round a hole. Rosette: circles that grow as they wind out. Rings: rings of circles, each ring bigger. Scatter: loose dots. Each keeps its own settings (New variation keeps the layout)',
      options: [{ value: 'swirl', label: 'Swirl' }, { value: 'rosette', label: 'Rosette' }, { value: 'rings', label: 'Rings' }, { value: 'scatter', label: 'Scatter' }] },
    S('Layout', 'arms', 'Arms', 2, 40, 7, { rand: [4, 12], when: is('swirl'), hint: 'How many spiral arms wind out of the hole' }),
    S('Layout', 'count', 'Per arm', 3, 60, 9, { rand: [6, 13], when: is('swirl'), hint: 'How many circles sit along each arm, from the hole out to the edge' }),
    S('Layout', 'curl', 'Curl', 0, 100, 9, { unit: '%', rand: [4, 30], when: is('swirl'), hint: 'How far round each arm bends on its way out (100 %: a whole turn; 0: straight spokes)' }),
    S('Layout', 'bend', 'Bend at', 0, 100, 94, { unit: '%', rand: [0, 100], when: is('swirl'), hint: 'Where along the arms they bend round: 0 % right by the hole (a whirl in the middle), 100 % out at the edge (hooks)' }),
    S('Layout', 'growth', 'Growth', 2, 20, 7, { unit: '%', rand: [6, 10], when: is('rosette'), hint: 'How much bigger each circle is than the one before it, winding out from the middle (more: fewer, bigger circles)' }),
    S('Layout', 'spokes', 'Per ring', 3, 24, 10, { rand: [7, 12], when: is('rings'), hint: 'How many circles make up each ring' }),
    S('Layout', 'ringstep', 'Ring step', 15, 150, 69, { unit: '%', rand: [60, 95], when: is('rings'), hint: 'How much bigger each ring is than the one inside it' }),
    S('Layout', 'twist', 'Twist', 0, 100, 50, { unit: '%', rand: [0, 100], when: is('rings'), hint: 'How far each ring is turned against the one inside it (x the space between two circles)' }),
    S('Layout', 'dots', 'Dots', 4, 300, 30, { rand: [18, 45], when: is('scatter'), hint: 'How many dots are scattered over the frame' }),
    S('Layout', 'size', 'Size', 20, 150, 102, { unit: '%', rand: [100, 110], when: is('swirl'), hint: 'How big the circles are (100 %: they just about touch along an arm, or fill as much of the room between two arms as they may)' }),
    S('Layout', 'taper', 'Taper', -60, 200, 105, { unit: '%', rand: [0, 120], when: is('swirl'), hint: 'How much bigger the circles get going out along an arm (100 %: the last twice the size of the first; 0: all one size)' }),
    S('Layout', 'rsize', 'Size', 20, 150, 110, { unit: '%', rand: [90, 115], when: is('rosette'), hint: 'How big the circles are against the room each one has' }),
    S('Layout', 'gsize', 'Size', 20, 150, 87, { unit: '%', rand: [70, 95], when: is('rings'), hint: 'How big the circles are (100 %: they just about touch round a ring)' }),
    S('Layout', 'dsize', 'Dot size', 5, 100, 26, { unit: '%', rand: [18, 36], when: is('scatter'), hint: 'How big the dots are (x the space between them)' }),
    S('Layout', 'orbit', 'Orbit', 0, 100, 35, { unit: '%', rand: [20, 60], when: is('scatter'), hint: 'How big the rounds are that the dots travel (x the space between them)' }),
    S('Layout', 'hole', 'Hole', 0, 80, 22, { unit: '%', rand: [0, 35], when: is('swirl'), hint: HOLE }),
    S('Layout', 'rhole', 'Hole', 0, 80, 0, { unit: '%', randChoices: [0, 0, 10, 20], when: is('rosette'), hint: HOLE }),
    S('Layout', 'ghole', 'Hole', 0, 80, 32, { unit: '%', rand: [20, 42], when: is('rings'), hint: `${HOLE} (the first ring sits round it)` }),
    S('Layout', 'reach', 'Reach', 20, 150, 103, { unit: '%', rand: [65, 110], when: is('swirl'), hint: 'How far out the circles reach (100 %: to the corners of the frame)' }),
    S('Layout', 'rreach', 'Reach', 20, 150, 58, { unit: '%', rand: [50, 75], when: is('rosette'), hint: 'How far out the circles reach (100 %: to the corners of the frame)' }),
    S('Layout', 'cx', 'Centre across', 0, 100, 56, { unit: '%', rand: [32, 68], when: is('swirl'), hint: ACROSS }),
    S('Layout', 'rcx', 'Centre across', 0, 100, 50, { unit: '%', rand: [32, 68], when: is('rosette'), hint: ACROSS }),
    S('Layout', 'gcx', 'Centre across', 0, 100, 50, { unit: '%', rand: [32, 68], when: is('rings'), hint: ACROSS }),
    S('Layout', 'cy', 'Centre down', 0, 100, 41, { unit: '%', rand: [32, 68], when: is('swirl'), hint: DOWN }),
    S('Layout', 'rcy', 'Centre down', 0, 100, 50, { unit: '%', rand: [32, 68], when: is('rosette'), hint: DOWN }),
    S('Layout', 'gcy', 'Centre down', 0, 100, 50, { unit: '%', rand: [32, 68], when: is('rings'), hint: DOWN }),
    { section: 'Layout', key: 'spin', label: 'Spin', type: 'seg', def: 'right', rand: true, when: radial, hint: 'Which way the circles turn as they flow (left: anticlockwise), and the spirals wind',
      options: [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }] },
    S('Echoes', 'echoes', 'Echoes', 0, 8, 6, { rand: [3, 8], when: is('swirl'), hint: ECHOES }),
    S('Echoes', 'rechoes', 'Echoes', 0, 8, 0, { randChoices: [0, 0, 0, 1], when: is('rosette'), hint: ECHOES }),
    S('Echoes', 'gechoes', 'Echoes', 0, 8, 0, { randChoices: [0, 0, 1], when: is('rings'), hint: ECHOES }),
    S('Echoes', 'dechoes', 'Echoes', 0, 8, 0, { randChoices: [0, 0, 0, 2], when: is('scatter'), hint: ECHOES }),
    S('Echoes', 'spacing', 'Spacing', 0, 100, 64, { unit: '%', rand: [30, 70], when: (p) => own(p, 'echoes') > 0, hint: 'How far apart the copies are (they trail back round the middle, or a dot\'s back along its round)' }),
    { section: 'Echoes', key: 'echoink', label: 'Inks', type: 'seg', def: 'ramp', rand: true, when: (p) => own(p, 'echoes') > 0,
      hint: 'Ramp: each copy the next ink along. Stripes: every other copy the last ink, the rest stepping along between them. Solid: every copy the last ink',
      options: [{ value: 'ramp', label: 'Ramp' }, { value: 'stripes', label: 'Stripes' }, { value: 'solid', label: 'Solid' }] },
    { section: 'Echoes', key: 'flow', label: 'Flow', type: 'seg', def: 'in', rand: true, when: radial, hint: 'In: the circles swirl into the hole, their echoes trailing out behind them. Out: they swirl out of it',
      options: [{ value: 'in', label: 'In' }, { value: 'out', label: 'Out' }] },
    S('Print', 'mix', 'Mix', 0, 100, 0, { unit: '%', when: is('swirl'), hint: `${MIX} (New variation keeps it, so the arms stay clear)` }),
    S('Print', 'rmix', 'Mix', 0, 100, 100, { unit: '%', rand: [60, 100], when: is('rosette'), hint: MIX }),
    S('Print', 'gmix', 'Mix', 0, 100, 100, { unit: '%', rand: [60, 100], when: is('rings'), hint: MIX }),
    S('Print', 'dmix', 'Mix', 0, 100, 100, { unit: '%', rand: [60, 100], when: is('scatter'), hint: 'Share of the dots that start further along the inks' }),
    S('Print', 'opacity', 'Opacity', 10, 100, 91, { unit: '%', rand: [80, 100], when: is('swirl'), hint: OPACITY }),
    S('Print', 'ropacity', 'Opacity', 10, 100, 78, { unit: '%', rand: [60, 90], when: is('rosette'), hint: OPACITY }),
    S('Print', 'gopacity', 'Opacity', 10, 100, 90, { unit: '%', rand: [75, 100], when: is('rings'), hint: OPACITY }),
    S('Print', 'dopacity', 'Opacity', 10, 100, 100, { unit: '%', rand: [85, 100], when: is('scatter'), hint: OPACITY }),
    { section: 'Movement', key: 'rhythm', label: 'Rhythm', type: 'seg', def: 'glide', rand: true,
      hint: 'How the circles move in the animation: steadily (Glide), in beats that ease off and rest (Pulse), or in beats that wind up and overshoot before they settle (Spring)',
      options: [{ value: 'glide', label: 'Glide' }, { value: 'pulse', label: 'Pulse' }, { value: 'spring', label: 'Spring' }] },
    S('Movement', 'beats', 'Beats', 1, 12, 3, { rand: [2, 8], hint: 'How many beats the loop has: the moves of Pulse and Spring, and the waves of Swell and Sway' }),
    S('Movement', 'drag', 'Drag', 0, 100, 60, { unit: '%', rand: [20, 100], when: (p) => p.rhythm !== 'glide' && own(p, 'echoes') > 0, hint: 'How far the echoes fall behind on each beat: their trails stretch out along the way and close up as the circles settle' }),
    S('Movement', 'swell', 'Swell', 0, 100, 63, { unit: '%', rand: [0, 80], hint: 'How much the circles swell and shrink as waves roll through them' }),
    S('Movement', 'sway', 'Sway', 0, 100, 35, { unit: '%', rand: [0, 80], hint: 'How much the arms sway (Swirl), the spiral winds and unwinds (Rosette), the rings turn to and fro against each other (Rings) or the dots wander (Scatter)' }),
  ];

  // Shape constants (lengths in units of the frame's short edge unless noted).
  const K = {
    touch: 1,         // swirl: circles along an arm touch at Size 100 % (x their spacing / 2)
    roseFill: 1.2533, // rosette: the same cover (x the square root of ln(growth), x the distance from the middle)
    rose: 0.1,        // rosette: distance of circle 0 from the middle (only sets where the spiral starts)
    roseMin: 0.01,    // rosette: the circles in the middle grow in from nothing up to this radius, so it doesn't fill with dust
    ring: 0.1,        // rings: radius of ring 0 when there's no hole (with one, the first ring sits round it)
    maxK: 0.6,        // a circle's radius is at most this share of its distance from the middle
    fade: 0.6,        // circles shrink into a hole smaller than they are over this many diameters ...
    fadeOut: 0.8,     // ... and shrink away over this many past the reach
    roseFadeOut: 0.45, // (the rosette's big outer circles: over this many, so its rim stays clean)
    minR: 0.3,        // circles smaller than this (output px) are left out
    maxEchoes: 8,
    bendW: 0.55,      // swirl: an arm bends over this share of the way from the hole's edge to the reach ...
    bendAt: [0.225, 0.725], // ... centred this far out at Bend at 0 % and 100 % (50 %: from 0.2 to 0.75)
    gap: 0.5,         // swirl: at Size 100 % a circle is at most this share of the room between two arms across ...
    guardAt: [0.25, 0.5, 0.75, 1], // ... measured at these shares of the way out (round the hole they may crowd)
    // between echoes at Spacing 50 %: swirl, radians round the middle (tight stacks of crescents); rosette and
    // rings, the circles' diameters; a dot's copies, rounds
    space: { swirl: 0.065, rosette: 0.25, rings: 0.3, scatter: 0.04 },
    trailCap: 0.4,    // swirl: two copies are at most this many diameters apart (at Spacing 50 %), so the trails stay
                      // stacks of crescents out to the corners instead of breaking up into rows of separate circles
    perBeat: { swirl: 1, rosette: 0.25, rings: 1, scatter: 0.25 }, // pattern steps a beat at Motion 0.5 (the swirl: one place
                      // along and one arm round; the rings: one ring; the rosette, a quarter of its 21-circle step; a
                      // dot, a quarter round); the loop always moves a whole number of steps, at least one, so it is seamless
    move: 0.4,        // Pulse, Spring: the circles move in the first 40 % of a beat and rest for the rest ...
    stagger: 0.2,     // ... each stream starting up to this much of a beat late, so every beat ripples round ...
    drag: 0.12,       // ... and the last copy following up to this much of a beat behind (Drag 100 %: enough to stretch
                      // a trail by half again, not to break it up); stagger + drag stay within the rest, so at the
                      // loop's start everything is still and frame 1 is the still
    springBack: 2.5949, // Spring: how far a beat winds up and overshoots (the back factor of the ease)
    swell: 0.25,      // Swell 100 %: the circles swell and shrink by up to e^(2 x this) ...
    swellWave: 1,     // ... in spiral waves this many to an arm's length (swirl) ...
    swellLog: 1.4,    // ... or to this e-fold of distance (rosette, rings)
    sway: 0.3,        // Sway 100 %: the swirl's arm tips swing up to 2 x this (radians) ...
    swayWave: 0.8,    // ... in waves this many to an arm's length, running out along them
    swayRose: 0.35,   // rosette: the spiral winds and unwinds by up to this (radians per e-fold of distance)
    swayRing: 0.5,    // rings: every other ring turns to and fro against its neighbours, up to this much of the room between two circles
    swayDot: 0.22,    // scatter: the dots wander up to 2 x this (x the space between them)
    fastShare: 0.3,   // scatter: this share of the dots go round twice as fast
    jitter: 0.75,     // scatter: how far a dot strays inside its cell of the grid
    orbitVar: 0.5,    // scatter: per-dot spread of the size of its round
  };

  const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const RHYTHMS = ['glide', 'pulse', 'spring'];
  // a beat's move: eased in and out (Pulse), or winding up a little first and overshooting before it settles (Spring)
  const easePulse = (x) => x * x * x * (x * (6 * x - 15) + 10);
  const easeSpring = (x) => {
    const c = K.springBack;
    return x < 0.5 ? (4 * x * x * ((c + 1) * 2 * x - c)) / 2 : ((2 * x - 2) * (2 * x - 2) * ((c + 1) * (2 * x - 2) + c) + 2) / 2;
  };

  function build(args) {
    const { W, H, seed, p, colors, t = 0, anim } = args;
    const n = colors.length;
    const scene = new PL.Scene(W, H, colors[0], 0);
    if (n < 2) return scene;
    const rg = PL.tools.region(args);
    const z = rg.z > 0 ? rg.z : 1;
    const layout = layoutOf(p);
    const amt = Math.max(0, anim ? +anim.amount || 0 : 0);
    const nbt = Math.max(1, Math.round(+p.beats || 1)); // beats in the loop
    const steps = amt > 0 ? Math.max(1, Math.round((nbt * K.perBeat[layout] * amt) / 0.5)) : 0;
    const tt = ((t % 1) + 1) % 1;
    const E = Math.max(0, Math.min(K.maxEchoes, Math.round(+own(p, 'echoes') || 0)));
    const sp50 = Math.max(0, p.spacing) / 50;
    const dl = K.space[layout] * sp50; // echo spacing (units: see K.space)
    const op = Math.min(1, Math.max(0.05, (+own(p, 'opacity') || 0) / 100));
    const minR = K.minR / z;

    // Inks: a circle starts on ink 1 (or, with Mix, further along). Its echoes step on through the inks
    // (Ramp, held at the last), alternate with the last ink (Stripes) or are all the last ink (Solid). With
    // echoes, the last ink is where the trails end, so no circle starts on it.
    const last = n - 1, nb = E > 0 && n > 2 ? n - 2 : n - 1, mixP = Math.max(0, Math.min(1, (+own(p, 'mix') || 0) / 100));
    const baseOf = (a, b) => (hash(a, b, seed, 31) < mixP ? 1 + Math.min(nb - 1, Math.floor(hash(a, b, seed, 32) * nb)) : 1);
    const ink = p.echoink === 'stripes' || p.echoink === 'solid' ? p.echoink : 'ramp';
    const inkOf = (b, e) => {
      if (!e) return b;
      if (ink === 'solid') return last;
      if (ink === 'stripes') return e % 2 ? Math.max(1, Math.min(last - 1, b + (e + 1) / 2)) : last;
      return Math.min(last, b + e);
    };

    // Motion. The flow moves in beats (Pulse, Spring) or glides along; each stream of circles starts its beat
    // a little after the one before it, so the beat ripples round, and Drag holds each copy back a moment, so
    // the trails stretch out while the circles move and close up when they settle. Swell rolls waves of
    // swelling through the circles; Sway swings the arms (winds the spiral, turns the rings, sets the dots
    // wandering). Every circle ends the loop a whole number of steps along and the waves are 0 at both ends of
    // it, so the loop is seamless and frame 1 is the still; Motion 0 holds it.
    const live = amt > 0;
    const rh = RHYTHMS.includes(p.rhythm) ? p.rhythm : 'pulse';
    const beat = live && rh !== 'glide';
    const ease = rh === 'spring' ? easeSpring : easePulse;
    const Bt = (tq) => { // share of the loop's flow done by time tq (any tq: a whole loop's flow for each loop)
      if (!beat) return tq;
      const x = tq * nbt, i = Math.floor(x), f = x - i;
      return (i + (f >= K.move ? 1 : ease(f / K.move))) / nbt;
    };
    const lagW = beat ? K.stagger / nbt : 0; // the latest a stream starts its beat
    const tau = beat && E > 0 ? (K.drag * clamp01((+p.drag || 0) / 100)) / nbt / E : 0; // how much later each copy follows
    const am = Math.min(1, amt / 0.5);
    const swA = live ? K.swell * clamp01((+p.swell || 0) / 100) * am : 0;
    const syA = live ? clamp01((+p.sway || 0) / 100) * am : 0;
    const kw = nbt, ks = Math.max(1, Math.round(nbt / 2)); // waves per loop: one swell a beat, one sway every two
    const roll = (k, ph) => Math.sin(TAU * k * tt - ph) + Math.sin(ph); // a wave rolling through a place (phase ph): 0 at both ends of the loop
    const swing = (k, ps) => Math.sin(TAU * k * tt + ps) - Math.sin(ps); // a circle's own swing: 0 at both ends
    const svAt = (tq) => steps * Bt(tq) * (layout === 'scatter' ? 1 : dir); // path steps travelled by time tq (signed)
    const svPad = beat ? (steps / nbt) * 0.2 : 0; // how far a Spring beat may wind back or overshoot

    // copies by echo level (0: the circles themselves): ink, order, centre, radius
    const lv = Array.from({ length: E + 1 }, () => []);
    const bx0 = rg.x0, bx1 = rg.x1, by0 = rg.y0, by1 = rg.y1;
    const emit = (e, i, k, x, y, r, poly) => {
      if (!(r >= minR) || x + r < bx0 || x - r > bx1 || y + r < by0 || y - r > by1) return;
      lv[e].push({ i, k, x, y, r, poly });
    };

    const Sm = Math.min(W, H);
    const cx = (+own(p, 'cx') / 100) * W, cy = (+own(p, 'cy') / 100) * H;
    const Rmax = Math.hypot(Math.max(Math.abs(bx0 - cx), Math.abs(bx1 - cx)), Math.max(Math.abs(by0 - cy), Math.abs(by1 - cy)));
    const Rmin = Math.hypot(Math.max(0, bx0 - cx, cx - bx1), Math.max(0, by0 - cy, cy - by1));
    const H0 = layout === 'scatter' ? 0 : (Math.max(0, +own(p, 'hole') || 0) / 100) * Sm * 0.5;
    // dir: +1 when the circles flow out. sig sets which way the spirals wind: the circles turn left
    // (anticlockwise on screen) as they flow when sig * dir < 0.
    const dir = p.flow === 'out' ? 1 : -1, sig = (p.spin === 'right' ? 1 : -1) * dir;
    const th0 = TAU * hash(seed, 3, 7, 0);

    // One copy of a circle (e: 0 for the circle itself) at distance r and angle th: copy e is turned e steps
    // back round the middle, against the way the circles turn, so the trails sweep round behind them (and with
    // Drag it sits where the circle was a moment before). full: the circle's size there before any shrinking
    // in or away (a shrinking circle's copies close up with it, so its trail stays a stack instead of breaking
    // into a row of dots). With a hole (clip), the circles slide under its edge and are cut off by it, so the
    // hole stays round. da: the turn between two copies (the swirl's spacing is an angle; the rosette's and the
    // rings' a share of a circle's diameter, a circle k x r across being 2k radians wide seen from the middle).
    // capK: the most room between two copies, x the circle's full size.
    let da = -dir * sig * dl, capK = Infinity;
    let clip = false;
    const put = (b, key, e, r, th, rad, full) => {
      if (!(rad > 0) || (clip && r + rad <= H0)) return;
      let st = da * Math.min(1, rad / Math.max(1e-9, full));
      if (capK < Infinity) { const lim = (capK * full) / Math.max(1e-9, r); if (Math.abs(st) > lim) st = Math.sign(st) * lim; }
      const a = th + e * st, ca = Math.cos(a), sa = Math.sin(a);
      let poly = null;
      if (clip && r - rad < H0 && rad < H0 + r) { // the part outside the hole, turned into place
        const cut = lune(r, rad);
        poly = new Array(cut.length);
        for (let i = 0; i < cut.length; i += 2) { poly[i] = cx + cut[i] * ca - cut[i + 1] * sa; poly[i + 1] = cy + cut[i] * sa + cut[i + 1] * ca; }
      }
      emit(e, inkOf(b, e), key, cx + r * ca, cy + r * sa, rad, poly);
    };
    // the part of a circle of radius rad, its centre d out along the x axis, that lies outside the hole
    // (its outline, round the middle at 0, 0)
    const lune = (d, rad) => {
      const al = Math.acos(Math.max(-1, Math.min(1, (rad * rad + d * d - H0 * H0) / (2 * rad * d)))); // where the edges cross, seen from the circle's centre
      const pts = [], span = TAU - 2 * al, nA = Math.max(8, Math.ceil((48 * span) / TAU));
      for (let i = 0; i <= nA; i++) { const t = Math.PI + al + (span * i) / nA; pts.push(d + rad * Math.cos(t), rad * Math.sin(t)); }
      const a1 = Math.atan2(pts[pts.length - 1], pts[pts.length - 2]), a0 = Math.atan2(pts[1], pts[0]);
      let dd = a0 - a1;
      while (dd > Math.PI) dd -= TAU;
      while (dd < -Math.PI) dd += TAU;
      const nB = Math.max(4, Math.ceil((64 * Math.abs(dd)) / TAU));
      for (let i = 1; i < nB; i++) { const t = a1 + (dd * i) / nB; pts.push(H0 * Math.cos(t), H0 * Math.sin(t)); }
      return pts;
    };
    // a stream's flow at time tq for each of its copies (the circle, then each copy a moment behind)
    const flows = (lag) => { const sv = new Array(E + 1); for (let e = 0; e <= E; e++) sv[e] = svAt(tt - lag - e * tau); return sv; };

    if (layout === 'swirl') {
      // N arms of circles run out from the hole: straight near it and at the edge, bending round by Curl in
      // between (where, by Bend at). M circles sit along each arm, the first right at the hole's edge, growing
      // going out by Taper. A step of the flow moves a circle one place along its arm and on to the next arm
      // round, so the circles swirl.
      const N = Math.max(1, Math.round(p.arms)), M = Math.max(1, p.count);
      const R = (Math.max(1, p.reach) / 100) * Math.hypot(W, H) * 0.5;
      const Psi = (TAU * Math.max(0, p.curl)) / 100, size = Math.max(1, p.size) / 100;
      const bc = K.bendAt[0] + (K.bendAt[1] - K.bendAt[0]) * clamp01((+p.bend || 0) / 100);
      const b0 = bc - K.bendW / 2, b1 = bc + K.bendW / 2;
      // Taper: the places along an arm (x: 0 at the first circle, 1 at the last) are spaced so that each
      // circle is e^ta times the size of the one a whole arm's length before it
      const ta = Math.log(Math.max(0.2, 1 + (+p.taper || 0) / 100)), tap = Math.abs(ta) > 1e-6, eta = Math.exp(ta) - 1;
      const Eg = (x) => (tap ? (Math.exp(ta * x) - 1) / eta : x); // share of the arm's length up to place x
      const gq = (x) => (tap ? (ta * Math.exp(ta * x)) / eta : 1); // a circle's size at place x, against the untapered size
      const yLo = tap && eta > 0 ? -1 / eta + 1e-9 : -Infinity, yHi = tap && eta < 0 ? -1 / eta - 1e-9 : Infinity;
      const xOf = (y) => (tap ? Math.log(1 + Math.min(yHi, Math.max(yLo, y)) * eta) / ta : y); // back from a share of the length
      let rho1 = 0, rs = H0, L = 0;
      const bendAt = (r) => Psi * smooth(((r - rs) / Math.max(1e-6, R - rs) - b0) / (b1 - b0));
      const bendRate = (r) => { const x = ((r - rs) / Math.max(1e-6, R - rs) - b0) / (b1 - b0); return x <= 0 || x >= 1 ? 0 : (Psi * 6 * x * (1 - x)) / ((b1 - b0) * Math.max(1e-6, R - rs)); };
      // length along an arm from the middle (a table, then read back the other way)
      const T = 384, tr = new Float64Array(T + 1), ts = new Float64Array(T + 1), RT = R * (1 + K.fadeOut); // the table runs past the reach
      const table = () => {
        let acc = 0, pr = 0, pb = bendAt(0);
        for (let i = 0; i <= T; i++) {
          const r = (RT * i) / T, bb = bendAt(r);
          if (i) acc += Math.hypot(r - pr, 0.5 * (r + pr) * (bb - pb));
          tr[i] = r; ts[i] = acc; pr = r; pb = bb;
        }
      };
      const sAt = (r) => { const x = Math.max(0, Math.min(T, (r / RT) * T)), i = Math.min(T - 1, Math.floor(x)); return ts[i] + (ts[i + 1] - ts[i]) * (x - i); };
      const rAbs = (tg) => { // distance from the middle at length tg along an arm
        if (tg <= 0) return 0;
        if (tg >= ts[T]) return RT;
        let lo = 0, hi = T;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ts[mid] < tg) lo = mid; else hi = mid; }
        return tr[lo] + ((tr[hi] - tr[lo]) * (tg - ts[lo])) / Math.max(1e-9, ts[hi] - ts[lo]);
      };
      // Size 100 %: the circles just about touch along an arm, but take no more than K.gap of the room between
      // two arms across (measured square to the arms, out from a quarter of the way), so many arms or a hard
      // bend make them smaller rather than run the arms together
      for (let it = 0; it < 5; it++) {
        rs = H0 + rho1 * gq(0); table();
        const sa = sAt(rs);
        L = Math.max(1e-6, sAt(R) - sa);
        let ref = L / (2 * M);
        for (const x of K.guardAt) {
          const r = rAbs(sa + L * Eg(x)), tilt = r * bendRate(r);
          ref = Math.min(ref, (K.gap * (TAU * r) / N) / Math.sqrt(1 + tilt * tilt) / (2 * gq(x)));
        }
        rho1 = size * ref;
      }
      const s0 = sAt(rs);
      const sOf = (mu) => L * Eg(mu / M), rhoOf = (mu) => rho1 * gq(mu / M); // place mu (0 to M): length along, size
      const rhoA = rhoOf(0), rhoZ = rhoOf(M);
      clip = H0 >= rhoA; // (a smaller hole: the circles shrink away into it instead)
      capK = K.trailCap * sp50 * 2;
      const Wf = 2 * rhoA * K.fade, a0 = clip ? H0 - rhoA : Math.max(0, rs - Wf), a1 = rs;
      const Wo = Math.min(2 * rhoZ * K.fadeOut, R * K.fadeOut);
      const fadeOf = (r) => (clip ? 1 : smooth((r - a0) / (a1 - a0))) * smooth((R + Wo - r) / Wo);
      const muOf = (r) => M * xOf((sAt(r) - s0) / L);
      const ua = muOf(a0), ub = muOf(Math.min(R + Wo, Rmax + rhoZ));
      const span = Math.max(1e-6, R - rs);
      // Circle j sits on arm j mod N, j / N of a step along the arms: each arm a step's Nth further out than
      // the one before it, so the circles reach the hole (and the edge) one after another. A step of the
      // flow carries circle j on to where circle j + N + 1 was: one place along and on to the next arm. The
      // arms move as one (so they never open into cracks), and Swell only swells the circles, never shrinks them.
      const J = N + 1;
      const sv0 = svAt(tt), svE = svAt(tt - E * tau);
      const lo = Math.min(sv0, svE) - svPad, hi = Math.max(sv0, svE) + svPad;
      const j0 = Math.floor((ua - (Math.max(lo, hi) * J) / N) * N) - 2, j1 = Math.ceil((ub - (Math.min(lo, hi) * J) / N) * N) + 2;
      for (let j = j0; j <= j1; j++) {
        const sj = ((j % J) + J) % J;
        const sv = flows(0);
        const b = baseOf(sj, 2), key = -(j / N + (sv[0] * J) / N); // one ink all along a stream; the outer circles' trails printed first
        for (let e = 0; e <= E; e++) {
          const mu = j / N + (sv[e] * J) / N; // place along the arms, in steps from the first circle
          if (mu < ua || mu > ub) continue;
          const r = rAbs(s0 + sOf(mu));
          if (!(r > 0)) continue;
          let th = th0 + sig * ((TAU * (j + sv[e])) / N + bendAt(r)); // (a step turns it one arm round, the short way)
          if (syA) th += sig * syA * K.sway * smooth((r - rs) / span) * roll(ks, (TAU * K.swayWave * (r - rs)) / span);
          let rad = rhoOf(mu) * fadeOf(r);
          if (swA) rad *= Math.exp(swA * Math.max(0, roll(kw, (TAU * K.swellWave * (r - rs)) / span + sig * (th - th0))));
          put(b, key, e, r, th, rad, rhoOf(mu));
        }
      }
    } else if (layout === 'rosette') {
      // circle i sits r0 x growth^i out, i golden angles round, its size growing with its distance; the
      // smallest ones in the middle grow in from nothing, and past the reach the circles shrink away
      const lg = Math.log(1 + Math.max(0.5, p.growth) / 100);
      const k = Math.min(K.maxK, (Math.max(1, p.rsize) / 100) * K.roseFill * Math.sqrt(lg));
      const r0 = K.rose * Sm, R = (Math.max(1, p.rreach) / 100) * Math.hypot(W, H) * 0.5;
      clip = H0 > 0;
      da *= 2 * k;
      const Wo = 2 * k * R * K.roseFadeOut;
      const ri = (K.roseMin * Sm) / k; // in from half this distance to this one
      const radOf = (r) => k * r * smooth((2 * r) / ri - 1) * smooth((R + Wo - r) / Wo);
      const rlo = Math.max(minR / k, ri / 2, Rmin / (1 + k), H0 / (1 + k), 1e-9), rhi = Math.min(R + Wo, Rmax / (1 - k));
      const nlo = Math.log(rlo / r0) / lg, nhi = Math.log(rhi / r0) / lg;
      const rRef = R * 0.5; // Sway turns the spiral about this distance: the inside one way, the outside the other
      const wind = syA ? sig * syA * K.swayRose * Math.sin(TAU * ks * tt) : 0;
      // the circles of arm l (21 of them, each a spiral) move on together; the arms start their beats in turn
      // round the rosette, so each beat ripples round it
      for (let l = 0; l < ARMS; l++) {
        const b = baseOf(l, 0);
        const sv = flows((lagW * (1 - Math.cos(l * GOLD))) / 2);
        const lo = Math.min(sv[0], sv[E]) - svPad, hi = Math.max(sv[0], sv[E]) + svPad;
        const m0 = Math.ceil((nlo - l) / ARMS - hi), m1 = Math.floor((nhi - l) / ARMS - lo);
        for (let m = m0; m <= m1; m++) {
          for (let e = 0; e <= E; e++) {
            const u = m + sv[e], ni = l + ARMS * u;
            if (ni < nlo || ni > nhi) continue;
            const r = r0 * Math.exp(ni * lg);
            let th = th0 + sig * (l * GOLD + u * STEP);
            if (wind) th += wind * Math.log(r / rRef);
            let rad = radOf(r);
            if (swA) rad *= Math.exp(swA * roll(kw, (TAU * Math.log(r / rRef)) / K.swellLog + sig * (th - th0)));
            put(b, -(l + ARMS * m), e, r, th, rad, k * r);
          }
        }
      }
    } else if (layout === 'rings') {
      // ring m is r0 x step^m out; spoke j's circle on it sits (j + twist x m) / N of a turn round. With a
      // hole, the first ring sits round it, just touching its edge, and the rings shrink into it as they
      // flow in (a circle never reaches over the edge), so the middle stays clear and every circle whole.
      // The spokes start their beats in turn round the rings; Sway turns every other ring to and fro.
      const N = Math.max(3, Math.round(p.spokes));
      const lg = Math.log(1 + Math.max(1, p.ringstep) / 100);
      const tw = p.twist / 100;
      const k = Math.min(K.maxK, (Math.max(1, p.gsize) / 100) * Math.sin(Math.PI / N));
      const r0 = H0 > 0 ? H0 / (1 - k) : K.ring * Sm;
      da *= 2 * k;
      const rlo = Math.max(minR / k, Rmin / (1 + k), H0, 1e-9), rhi = Rmax / (1 - k);
      const ua = Math.log(rlo / r0) / lg, ub = Math.log(rhi / r0) / lg;
      const turn = syA ? syA * K.swayRing * (TAU / N) * Math.sin(TAU * ks * tt) : 0;
      for (let j = 0; j < N; j++) {
        const b = baseOf(j, 1);
        const sv = flows((lagW * (1 - Math.cos((TAU * j) / N))) / 2);
        const lo = Math.min(sv[0], sv[E]) - svPad, hi = Math.max(sv[0], sv[E]) + svPad;
        const m0 = Math.ceil(ua - hi), m1 = Math.floor(ub - lo);
        for (let m = m0; m <= m1; m++) {
          const tr_ = turn * (m % 2 ? 1 : -1);
          for (let e = 0; e <= E; e++) {
            const u = m + sv[e];
            if (u < ua || u > ub) continue;
            const r = r0 * Math.exp(u * lg);
            const th = th0 + (sig * TAU * (j + tw * u)) / N + tr_;
            const f = swA ? Math.exp(swA * roll(kw, (TAU * Math.log(r / r0)) / K.swellLog + sig * (th - th0))) : 1;
            put(b, -(m * N + j), e, r, th, Math.min(k * r * f, r - H0), k * r);
          }
        }
      }
    } else {
      // dots on a jittered grid; each travels its own round (whole rounds per loop, some twice as fast) and is
      // home at the start; each starts its beats at a time of its own, and swells and wanders in its own time
      const sp = Math.sqrt((W * H) / Math.max(1, p.dots));
      const rho = (Math.max(1, p.dsize) / 100) * sp * 0.5;
      const orb = (Math.max(0, p.orbit) / 100) * sp;
      const wan = syA * K.swayDot * sp;
      const mg = 2 * orb + 2 * rho + sp + 2 * wan;
      const i0 = Math.floor((bx0 - mg) / sp), i1 = Math.floor((bx1 + mg) / sp);
      const j0 = Math.floor((by0 - mg) / sp), j1 = Math.floor((by1 + mg) / sp);
      const nj = j1 - j0 + 1;
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const hx = (i + 0.5 + K.jitter * (hash(i, j, seed, 11) - 0.5)) * sp;
          const hy = (j + 0.5 + K.jitter * (hash(i, j, seed, 12) - 0.5)) * sp;
          const ph = TAU * hash(i, j, seed, 13), s = hash(i, j, seed, 14) < 0.5 ? -1 : 1;
          const ro = orb * (1 - K.orbitVar * hash(i, j, seed, 15));
          const q = hash(i, j, seed, 16) < K.fastShare ? 2 : 1;
          const b = baseOf(i, j), key = (i - i0) * nj + (j - j0);
          const cp = Math.cos(ph), sp2 = Math.sin(ph);
          const sv = flows(lagW * hash(i, j, seed, 17));
          const wx = wan ? wan * swing(ks, TAU * hash(i, j, seed, 18)) : 0, wy = wan ? wan * swing(2 * ks, TAU * hash(i, j, seed, 19)) : 0;
          const rr = swA ? rho * Math.exp(swA * swing(kw, TAU * hash(i, j, seed, 20))) : rho;
          for (let e = 0; e <= E; e++) {
            const a = ph + s * TAU * (q * sv[e] - e * dl);
            emit(e, inkOf(b, e), key, hx + ro * (Math.cos(a) - cp) + wx, hy + ro * (Math.sin(a) - sp2) + wy, rr);
          }
        }
      }
    }

    // Layers. Each circle's echoes are printed as a stack, its farthest copy first, so every trail shows
    // as a strand of its own; the stacks go down in a fixed order (k: the outer circles first), the same at
    // both ends of the loop. The circles themselves go on top of all the trails: solid ones share a layer
    // per ink, see-through ones get a layer each (in the same order), so every overlap darkens.
    const names = roles(n);
    if (E > 0) {
      const all = [];
      for (let e = 1; e <= E; e++) for (const q of lv[e]) { q.e = e; all.push(q); }
      all.sort((a, b) => a.k - b.k || b.e - a.e);
      for (let j = 0; j < all.length; j++) {
        const q = all[j];
        const L = scene.layer(`s${j}`, colors[q.i], `Echo ${q.e} · ${j + 1}`, q.i, op);
        if (q.poly) L.p.push(q.poly); else L.c.push(q.x, q.y, q.r);
      }
    }
    if (op >= 1) {
      const byInk = new Map();
      for (const q of lv[0]) { let a = byInk.get(q.i); if (!a) byInk.set(q.i, (a = [])); a.push(q); }
      for (let ci = 1; ci <= last; ci++) {
        const a = byInk.get(ci);
        if (!a) continue;
        const L = scene.layer(`c${ci}`, colors[ci], ci > 1 ? `Circles · ${names[ci]}` : 'Circles', ci);
        for (const q of a) { if (q.poly) L.p.push(q.poly); else L.c.push(q.x, q.y, q.r); }
      }
    } else {
      const recs = lv[0].sort((a, b) => a.k - b.k);
      for (let j = 0; j < recs.length; j++) {
        const q = recs[j];
        const L = scene.layer(`c${j}`, colors[q.i], `Circle · ${j + 1}`, q.i, op);
        if (q.poly) L.p.push(q.poly); else L.c.push(q.x, q.y, q.r);
      }
    }
    return scene;
  }

  PL.tools.register({
    id: 'circle',
    name: 'Circle',
    kind: 'Pop art',
    tagline: 'Swirling circles',
    about: 'Circles in rows along arms that swirl round a hole, wound out in a growing rosette, set in rings round an empty middle or scattered loose, trailed by echoes that step through your inks. In the animation they swirl into the hole (or out of it), gliding steadily or in beats that stretch their trails, swelling and swaying as they go, in a seamless loop.',
    inks: {
      min: 2, max: 10, roles, fit, spec, add, generate,
      span: () => 2, // Invert swaps the ground and the circles' ink
      rotateFrom: 1, // Rotate turns the inks round (the ground stays)
      hint: 'The ground, the circles\' ink, then the inks their echoes step through, one ink each (held at the last). Mix starts some circles further along.',
    },
    palettes: PALETTES,
    params: PARAMS,
    animLabel: 'Motion',
    animHint: 'How far the circles move on each beat (Glide: as far, without stopping). The loop always carries the pattern on by whole steps, so it is seamless; 0: still',
    defaults: {
      palette: 'Ember', // the preset the style opens on (its card's colors)
      anim: { amount: 0.5, fps: 24, frames: 240 }, // a 10 s loop
      frame: 31, // the default look shows (and opens on) frame 32 of its loop
      fx: { grainOn: true, grainBlend: 'multiply', grain: 14, grainSize: 1, grainSpecks: 24, vignette: 0 },
    },
    build,
    zoom: true, // builds whatever part of its world the frame shows (General's Rotation and Size)
    stillGrain: true, // print grain sits in the paper: it holds still while the circles move
    _K: K,
  });
})();
