/* ==========================================================================
   core/worker.js — the Home previews' background threads. ui/app.js starts
   a few workers, each running a copy of the pattern engine (the page's
   #pl-engine block); in one, this draws the frames the page asks for on an
   OffscreenCanvas and sends each back as a finished picture (an
   ImageBitmap), so the page only has to show them. On the page itself it
   does nothing.

   Messages from the page:
     { type: 'look', id, st }                 a card's look (a state: style, seed, settings, colours…)
     { type: 'forget', id }                   that look is no longer needed
     { type: 'frame', job, id, frame, W, H }  draw that frame of that look at W x H pixels
   and back to it:
     { type: 'ready' }                        the engine is loaded (sent once, first)
     { type: 'frame', job, pic, ms }          the picture (ms: how long it took to draw)
     { type: 'failed', job, why }             this look can't be drawn here (the page draws it instead)
   ========================================================================== */
(() => {
  'use strict';
  if (typeof document !== 'undefined' || typeof WorkerGlobalScope === 'undefined' || !(self instanceof WorkerGlobalScope)) return;

  const looks = new Map();
  let cv = null, ctx = null;
  self.onmessage = (e) => {
    const m = e.data || {};
    if (m.type === 'look') { looks.set(m.id, m.st); return; }
    if (m.type === 'forget') { looks.delete(m.id); return; }
    if (m.type !== 'frame') return;
    const t0 = performance.now();
    try {
      const st = looks.get(m.id);
      if (!st) throw new Error('no look ' + m.id);
      // a fresh canvas state for every frame (setting the size clears it), as each card's own canvas starts
      if (!cv) cv = new OffscreenCanvas(m.W, m.H);
      cv.width = m.W;
      cv.height = m.H;
      ctx = cv.getContext('2d');
      PL.frame.renderInto(ctx, m.W, m.H, st, m.frame, { preview: true, opaque: true });
      const pic = cv.transferToImageBitmap();
      self.postMessage({ type: 'frame', job: m.job, pic, ms: performance.now() - t0 }, [pic]);
    } catch (err) {
      self.postMessage({ type: 'failed', job: m.job, why: String((err && err.message) || err) });
    }
  };
  self.postMessage({ type: 'ready' });
})();
