// Runs before every page of the film. Time stands still until the camera asks for the next frame.
// Timers, frame callbacks and all animations then move by exactly one frame, however long a picture takes.
(() => {
  let now = 0, next = 1;
  const timers = new Map(), frames = new Map(), seen = new WeakMap(), begin = Date.now();
  window.__pending = 0;
  performance.now = () => now;
  Date.now = () => begin + now;
  window.setTimeout = (run, ms = 0, ...rest) => { timers.set(next, { at: now + Math.max(0, Number(ms) || 0), run, rest }); return next++; };
  window.setInterval = (run, ms = 0, ...rest) => { timers.set(next, { at: now + ms, run, rest, every: Math.max(1, ms) }); return next++; };
  window.clearTimeout = window.clearInterval = (id) => timers.delete(id);
  window.requestAnimationFrame = (run) => { frames.set(next, run); return next++; };
  window.cancelAnimationFrame = (id) => frames.delete(id);

  // The camera waits for the server. The film then shows a fixed thinking time instead of the real one.
  const ask = window.fetch;
  window.fetch = async (...details) => {
    window.__pending += 1;
    try {
      const answer = await ask(...details), body = await answer.arrayBuffer();
      if (String(details[0]).includes("/api/chat")) setTimeout(() => {}, 0);
      return new Response(answer.status === 204 ? null : body, { status: answer.status, headers: answer.headers });
    } finally { window.__pending -= 1; }
  };

  // Smooth scrolling belongs to the browser's own clock, so it is done here instead.
  let glide = 0;
  Element.prototype.scrollIntoView = function (how = {}) {
    const box = this.getBoundingClientRect(), root = document.scrollingElement, from = root.scrollTop;
    let to = from + box.top;
    if (how.block === "center") to -= (innerHeight - box.height) / 2;
    if (how.block === "nearest") { if (box.top >= 0 && box.bottom <= innerHeight) return; }
    to = Math.max(0, Math.min(root.scrollHeight - innerHeight, to));
    const start = now, mine = ++glide, time = how.behavior === "smooth" ? Math.min(1100, 500 + Math.abs(to - from) / 6) : 0;
    root.style.scrollBehavior = "auto";
    const step = () => { if (mine !== glide) return; const t = time ? Math.min(1, (now - start) / time) : 1; root.scrollTop = from + (to - from) * (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2); if (t < 1) requestAnimationFrame(step); };
    step();
  };
  const scroll = Element.prototype.scrollTo;
  Element.prototype.scrollTo = function (...a) { if (a[0]?.behavior === "smooth") { const node = this, from = node.scrollTop, to = Math.min(a[0].top, node.scrollHeight - node.clientHeight), start = now; const step = () => { const t = Math.min(1, (now - start) / 350); node.scrollTop = from + (to - from) * (1 - (1 - t) ** 3); if (t < 1) requestAnimationFrame(step); }; step(); } else scroll.apply(this, a); };

  function moveAnimations() {
    for (const animation of document.getAnimations()) {
      let start = seen.get(animation);
      if (start === undefined) { if (animation.playState === "finished") continue; animation.pause(); start = now - (Number(animation.currentTime) || 0); seen.set(animation, start); }
      const end = animation.effect.getComputedTiming().endTime, at = now - start;
      if (at >= end) { if (animation.playState !== "finished") animation.finish(); } else animation.currentTime = at;
    }
  }
  window.__tick = async (ms) => {
    const until = now + ms;
    for (;;) {
      const [id, timer] = [...timers].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0] ?? [];
      if (!timer) break;
      now = Math.max(now, timer.at);
      if (timer.every) timer.at += timer.every; else timers.delete(id);
      timer.run(...timer.rest); await null; await null;
    }
    now = until;
    const due = [...frames.values()]; frames.clear();
    due.forEach((run) => run(now));
    await null; moveAnimations();
    for (const child of document.querySelectorAll("iframe")) await child.contentWindow.__tick?.(ms);
  };
  window.__waiting = () => window.__pending + [...document.querySelectorAll("iframe")].reduce((sum, f) => sum + (f.contentWindow.__waiting?.() ?? 0), 0);
})();
