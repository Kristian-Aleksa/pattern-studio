/* ==========================================================================
   core/frame.js — one frame of a look, drawn into a 2D canvas: the picture
   at the output's shape, General's Rotation and Size, the Pixel render and
   the effects. The app draws its artboard, cards and exports with it, and
   the background threads that draw the Home previews use the same code
   (core/worker.js), so a preview is the same picture either way.
   ========================================================================== */
PL.frame = (() => {
  'use strict';

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // a canvas to draw on: a page's, or in a background thread (which has no page) an OffscreenCanvas
  const newCanvas = () => {
    if (typeof document !== 'undefined') return document.createElement('canvas');
    return new OffscreenCanvas(300, 150);
  };

  const RATIOS = [
    ['1:1', 1, 1, 'Square 1:1'], ['4:5', 4, 5, 'Portrait 4:5'], ['3:4', 3, 4, 'Portrait 3:4'], ['2:3', 2, 3, 'Portrait 2:3'],
    ['9:16', 9, 16, 'Story 9:16'], ['5:4', 5, 4, 'Landscape 5:4'], ['4:3', 4, 3, 'Landscape 4:3'], ['3:2', 3, 2, 'Landscape 3:2'],
    ['16:9', 16, 9, 'Wide 16:9'], ['2:1', 2, 1, 'Wide 2:1'], ['4:1', 4, 1, 'Banner 4:1'], ['custom', 0, 0, 'Custom size…'],
  ];
  const MAX_AREA = 16777216; // Safari's canvas limit (4096 x 4096)

  function ratioWH(o) {
    if (o.ratio === 'custom') return [clamp(o.cw | 0, 16, 8192), clamp(o.ch | 0, 16, 8192)];
    const r = RATIOS.find((x) => x[0] === o.ratio) || RATIOS[0];
    return [r[1], r[2]];
  }

  // The exact shape (width / height) of the frame a canvas shows. Preview canvases, thumbnails and
  // some export sizes are a pixel off the ratio, which can tip a tool that counts whole cells onto a
  // different row count than the export (Quilt's 58 cells at 4:3 are 43.5 rows: 44 in the file, 43
  // on an 810 x 607 artboard). So: the frame's own ratio when the canvas is that shape, else the
  // nearest standard ratio within a pixel or so (the home cards are 4:3), else the canvas's.
  function frameAspect(o, W, H) {
    const a = W / H, tol = a * (3 / W + 3 / H);
    const [rw, rh] = ratioWH(o);
    if (Math.abs(rw / rh - a) <= tol) return rw / rh;
    let best = a, bd = tol;
    for (const r of RATIOS) if (r[1] && Math.abs(r[1] / r[2] - a) <= bd) { bd = Math.abs(r[1] / r[2] - a); best = r[1] / r[2]; }
    return best;
  }

  function capArea(W, H) {
    const a = W * H;
    if (a > MAX_AREA) {
      const k = Math.sqrt(MAX_AREA / a);
      return [Math.floor(W * k), Math.floor(H * k)];
    }
    return [W, H];
  }

  function exportDims(o) {
    const [rw, rh] = ratioWH(o);
    if (o.ratio === 'custom') return capArea(rw, rh);
    const L = o.size;
    return capArea(rw >= rh ? L : Math.round((L * rw) / rh), rw >= rh ? Math.round((L * rh) / rw) : L);
  }

  // Pixel render: the picture drawn on a small canvas, one pixel per Pixel-size cell of the frame (pixelGrid), then
  // every pixel snapped to the nearest palette colour and the grid scaled up to the frame without smoothing
  // (snapAndScale). Vector styles draw their shapes onto the grid (drawPixelated); pixel styles paint it
  // (paintPixelated).
  let pixCanvas = null;
  function pixelGrid(W, H, st, unit) {
    const px = Math.max(2, Math.round((st.fx.ditherPx || 2) * unit));
    const sw = Math.ceil(W / px), sh = Math.ceil(H / px);
    if (!pixCanvas) pixCanvas = newCanvas();
    pixCanvas.width = sw; // (also clears it)
    pixCanvas.height = sh;
    return { px, sw, sh, pc: pixCanvas.getContext('2d', { willReadFrequently: true }) };
  }
  function drawPixelated(ctx, scene, W, H, st, unit, transparent, view) {
    const grid = pixelGrid(W, H, st, unit), { px, sw, sh, pc } = grid;
    if (view) { // General: the ground over everything, then the shapes turned and zoomed (the pixels stay square to the frame)
      if (!transparent && scene.bg) { pc.fillStyle = scene.bg; pc.fillRect(0, 0, sw, sh); }
      pc.save();
      pc.setTransform(new DOMMatrix([1 / px, 0, 0, 1 / px, 0, 0]).multiply(viewMatrix(W, H, view)));
      PL.render.drawScene(pc, scene, { transparent, ground: false });
      pc.restore();
    } else PL.render.drawScene(pc, scene, { transparent, scale: 1 / px });
    // Translucent layers (shadows, overprints) are shading, not inks: snap to the solid inks only.
    const pal = [scene.bg, ...scene.layers.filter((l) => l.opacity == null || l.opacity >= 1).flatMap((l) => (l.grad ? l.grad.stops : [l.fill]))].filter(Boolean).map(PL.color.hexToRgb);
    snapAndScale(ctx, W, H, grid, pal, transparent);
  }
  // A pixel style: painted straight onto the grid (each cell one pixel), snapped to its palette
  function paintPixelated(ctx, W, H, st, unit, transparent, view, paintTo) {
    const grid = pixelGrid(W, H, st, unit), { sw, sh, pc } = grid;
    const info = view ? paintView(pc, sw, sh, view, (c, map) => paintTo(c, map, sw, sh)) : paintTo(pc, undefined, sw, sh);
    snapAndScale(ctx, W, H, grid, st.colors.map(PL.color.hexToRgb), transparent);
    return info;
  }
  // Snap every pixel to the nearest palette colour (crisp, palette-exact pixel art), then scale the grid up
  function snapAndScale(ctx, W, H, { px, sw, sh, pc }, pal, transparent) {
    const img = pc.getImageData(0, 0, sw, sh);
    const d = img.data;
    const memo = new Map();
    for (let i = 0; i < d.length; i += 4) {
      if (transparent) {
        if (d[i + 3] < 128) { d[i + 3] = 0; continue; }
        d[i + 3] = 255;
      }
      const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      let best = memo.get(key);
      if (best === undefined) {
        let bd = Infinity;
        best = 0;
        for (let k = 0; k < pal.length; k++) {
          const p = pal[k];
          const dr = d[i] - p[0], dg = d[i + 1] - p[1], db = d[i + 2] - p[2];
          const dd = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
          if (dd < bd) { bd = dd; best = k; }
        }
        memo.set(key, best);
      }
      const p = pal[best];
      d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2];
    }
    pc.putImageData(img, 0, 0);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixCanvas, 0, 0, sw * px, sh * px);
    ctx.restore();
  }

  // Scene cache for the preview: once a loop has played, frames only need re-rasterizing,
  // and colour / effect / output tweaks never rebuild the geometry.
  const sceneCache = { key: '', frames: new Map() };
  // region: the part of the world to cover (General's Rotation and Size; none: the frame)
  function buildScene(tl, st, W, H, f, frames, useCache, preview, aspect, region) {
    const refL = Math.max(...exportDims(st.output));
    const transparent = !!st.output.transparent;
    const make = () => tl.build({ W, H, aspect, seed: st.seed, p: st.params, colors: st.colors, t: f / frames, anim: st.anim, crisp: !preview, refL, region, transparent });
    if (!useCache || tl.recolorable === false) return make();
    const key = JSON.stringify([st.tool, st.seed, st.params, st.anim.amount, frames, W, H, aspect, st.colors.length, !!preview, refL, region || 0, transparent]);
    if (key !== sceneCache.key) { sceneCache.key = key; sceneCache.frames.clear(); }
    let scene = sceneCache.frames.get(f);
    if (scene) return PL.render.recolor(scene, st.colors);
    scene = make();
    if (sceneCache.frames.size >= 72) sceneCache.frames.delete(sceneCache.frames.keys().next().value);
    sceneCache.frames.set(f, scene);
    return scene;
  }

  // General → Rotation and Size. The frame shows the pattern's world (measured in the frame's own units:
  // the frame is [0, W] x [0, H] at Size 100 %) turned about the frame's centre (clockwise for positive
  // angles) and zoomed in or out, and every style draws whatever part of that world the frame then shows:
  // zoomed out, more of the same pattern (never a repeat); zoomed in, drawn again at full detail. Dither
  // and Grain come after, so they never turn or scale. Nothing about the pattern itself changes.
  function viewOf(st) {
    const v = st.view;
    if (!v) return null;
    const rot = clamp(+v.rotate || 0, -180, 180), size = clamp(+v.size || 100, 25, 400);
    return Math.abs(rot) % 360 === 0 && size === 100 ? null : { rotate: rot, z: size / 100 };
  }
  // world -> frame: about the frame's centre, turned, then zoomed
  function viewMatrix(W, H, v) {
    return new DOMMatrix().translate(W / 2, H / 2).rotate(v.rotate).scale(v.z).translate(-W / 2, -H / 2);
  }
  // the part of the world the frame shows (its bounding box, in frame units), a hair larger all round;
  // z: frame pixels per world unit there (a style that samples finely can sample to match)
  function viewBox(W, H, v) {
    const th = (v.rotate * Math.PI) / 180, c = Math.abs(Math.cos(th)), s = Math.abs(Math.sin(th));
    const hw = (c * W + s * H) / (2 * v.z) + 1 / v.z, hh = (s * W + c * H) / (2 * v.z) + 1 / v.z;
    return { x0: W / 2 - hw, y0: H / 2 - hh, x1: W / 2 + hw, y1: H / 2 + hh, z: v.z };
  }
  // A vector style: the ground over the whole frame, then the shapes drawn straight through the turn and
  // zoom (sharp at any Size).
  function drawSceneView(ctx, W, H, scene, v, transparent) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (transparent || !scene.bg) ctx.clearRect(0, 0, W, H);
    else { ctx.fillStyle = scene.bg; ctx.fillRect(0, 0, W, H); }
    ctx.setTransform(viewMatrix(W, H, v));
    PL.render.drawScene(ctx, scene, { transparent, ground: false });
    ctx.restore();
  }
  // A pixel style paints the part of the world the frame shows at the frame's own resolution (so it is
  // never stretched); a turned one paints its bounding box, then lays it into the frame turned.
  let viewBase = null;
  function paintView(ctx, W, H, v, paint) {
    if (Math.abs(v.rotate) % 360 === 0) {
      const s = 1 / v.z;
      return paint(ctx, { cw: W, ch: H, s, x0: W / 2 - (W / 2) * s, y0: H / 2 - (H / 2) * s });
    }
    const b = viewBox(W, H, v), s = 1 / v.z;
    const cw = Math.max(1, Math.ceil((b.x1 - b.x0) / s)), ch = Math.max(1, Math.ceil((b.y1 - b.y0) / s));
    if (!viewBase) viewBase = newCanvas();
    viewBase.width = cw; // (also clears it)
    viewBase.height = ch;
    const info = paint(viewBase.getContext('2d'), { cw, ch, s, x0: b.x0, y0: b.y0 });
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(viewMatrix(W, H, v));
    ctx.drawImage(viewBase, b.x0, b.y0, cw * s, ch * s);
    ctx.restore();
    if (cw * ch > 4e6) { viewBase.width = viewBase.height = 1; } // don't hold on to a file-sized canvas
    return info;
  }

  // Render one frame of a state into a 2D context of size W x H.
  // Vector tools return a Scene (also used for SVG); raster tools paint pixels directly.
  function renderInto(ctx, W, H, st, frame, opts = {}) {
    const tl = PL.tools.get(st.tool);
    const frames = Math.max(1, st.anim.frames | 0);
    const f = ((frame % frames) + frames) % frames;
    const transparent = !!st.output.transparent && !opts.opaque;
    const unit = Math.max(W, H) / 1080;
    const aspect = opts.aspect || frameAspect(st.output, W, H);
    // the picture: a pixel style paints its canvas (map: the part of the world it shows, for General's
    // Rotation and Size); a vector style builds its shapes over the region of the world the frame shows
    const paintTo = (c, map, Wp = W, Hp = H) => { // (Wp x Hp: the Pixel render's small grid)
      const refL = opts.preview ? Math.max(...exportDims(st.output)) : 0;
      const r = tl.paint({ ctx: c, W: Wp, H: Hp, aspect, seed: st.seed, p: st.params, colors: st.colors, t: f / frames, anim: st.anim, frame: f, transparent, preview: !!opts.preview, refL, map });
      return { count: (r && (r.count != null ? r.count : r.dots)) || 0, label: (r && r.label) || 'dots', text: r && r.status };
    };
    const view = viewOf(st);
    let info;
    if (tl.paint) {
      if (st.output.render === 'pixel') info = paintPixelated(ctx, W, H, st, unit, transparent, view, paintTo);
      else info = view ? paintView(ctx, W, H, view, paintTo) : paintTo(ctx, undefined);
    }
    else {
      const scene = buildScene(tl, st, W, H, f, frames, !!opts.cache, !!opts.preview, aspect, view ? viewBox(W, H, view) : undefined);
      if (st.output.render === 'pixel') drawPixelated(ctx, scene, W, H, st, unit, transparent, view);
      else if (view) drawSceneView(ctx, W, H, scene, view, transparent);
      else PL.render.drawScene(ctx, scene, { transparent });
      info = { count: PL.render.countShapes(scene), label: 'shapes', text: scene.status, scene };
    }
    // Effects, the same for every style: Grain, then Dither (Mist's). Tools with print grain (stillGrain)
    // keep it fixed, like paper; the others re-scatter it every frame like film. Dither cells follow the
    // frame's short side (Pixel size 2 = 2 px when it is 713 px); on a Pixel render
    // they are its pixels, so the two grids line up.
    if (opts.fx !== false && PL.fx.isActive(st.fx)) {
      const cell = st.output.render === 'pixel' ? Math.max(2, Math.round((st.fx.ditherPx || 2) * unit)) : PL.fx.ditherCell(st.fx, W, H);
      PL.fx.apply(ctx, W, H, st.fx, { unit, cell, frame: tl.stillGrain ? 0 : f, seed: st.seed, colors: st.colors });
    }
    return info;
  }

  return { RATIOS, MAX_AREA, ratioWH, frameAspect, capArea, exportDims, viewOf, viewMatrix, viewBox, renderInto };
})();
