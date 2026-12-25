// Springs, a frame loop that sleeps when nothing moves, and small helpers shared by every scene.
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const $ = (selector, root = document) => root.querySelector(selector);
export const safe = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
export const n = (v) => v.toFixed(1);
export const capital = (text) => text.replace(/^./, (c) => c.toUpperCase());
export const OUT = "cubic-bezier(.23,1,.32,1)";
export const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const parts = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mixColour = (a, b, t) => { const x = parts(a), y = parts(b); return `rgb(${x.map((v, i) => Math.round(mix(v, y[i], t))).join(",")})`; };

/** A value that follows its goal like something with weight. */
export class Spring {
  constructor(value, stiff = 90, damp = 14) { Object.assign(this, { value, goal: value, speed: 0, stiff, damp }); }
  step(dt) {
    const steps = Math.ceil(dt / 0.012), d = dt / steps; // small steps keep a slow frame from shaking the spring
    for (let i = 0; i < steps; i += 1) { this.speed += ((this.goal - this.value) * this.stiff - this.speed * this.damp) * d; this.value += this.speed * d; }
  }
  jump(value) { this.value = value; this.goal = value; this.speed = 0; }
  get still() { return Math.abs(this.goal - this.value) < 0.002 * (1 + Math.abs(this.goal)) && Math.abs(this.speed) < 0.01 * (1 + Math.abs(this.goal)); }
}

const pace = Number(new URLSearchParams(location.search).get("pace") ?? 1); // ?pace=0.2 shows the motion five times slower

/** draw(dt, now) returns true while something moves, "rest" for slow breathing, false to sleep. It only runs while its section is on screen. */
export function makeLoop(section, draw) {
  let id = 0, last = 0, clock = 0, resting = 0, seen = true;
  const frame = (time) => {
    const dt = clamp((time - last) / 1000 || 0.016, 0.001, 0.08) * pace;
    last = time; id = 0; clock += dt;
    const more = draw(dt, clock);
    if (!more || !seen || document.hidden) return;
    if (more === "rest") { id = -1; resting = setTimeout(() => { id = requestAnimationFrame(frame); }, 50); } else id = requestAnimationFrame(frame);
  };
  const loop = { wake() {
    if (id === -1) { clearTimeout(resting); id = requestAnimationFrame(frame); return; }
    if (!id && seen && !document.hidden) { last = performance.now(); id = requestAnimationFrame(frame); }
  }, get seen() { return seen; } };
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; section.classList.toggle("asleep", !seen); if (seen) loop.wake(); }, { rootMargin: "80px" }).observe(section);
  document.addEventListener("visibilitychange", () => loop.wake());
  return loop;
}

/** Writes to a picture only when something really changed. */
export function painter(root) {
  const before = new Map();
  return (selector, name, value) => { const key = selector + name; if (before.get(key) === value) return; before.set(key, value); root.querySelector(selector).setAttribute(name, value); };
}

/** Old words leave, new words arrive from just below. */
export function changeWords(node, text) {
  if (node.dataset.now === text) return;
  const first = node.dataset.now === undefined;
  node.dataset.now = text; node.innerHTML = `<span>${safe(text)}</span>`;
  if (first) return;
  node.firstChild.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(.3em)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: OUT });
}

/** One element travels to the place of another in a soft arc. */
export async function travel(html, from, to, { time = 700, turn = 8 } = {}) {
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  if (calm.matches || !a.width || !b.width) return;
  const box = document.createElement("div"), inner = document.createElement("div");
  box.className = "traveller"; inner.innerHTML = html; box.append(inner); document.body.append(box);
  const w = inner.offsetWidth / 2, h = inner.offsetHeight / 2, y0 = a.top + a.height / 2 - h, y1 = b.top + b.height / 2 - h, top = Math.min(y0, y1) - 46;
  box.animate([{ transform: `translateX(${a.left + a.width / 2 - w}px)` }, { transform: `translateX(${b.left + b.width / 2 - w}px)` }], { duration: time, easing: "cubic-bezier(.45,.05,.4,1)", fill: "both" });
  await inner.animate([
    { transform: `translateY(${y0}px) scale(.7) rotate(${-turn}deg)`, opacity: 0, easing: "cubic-bezier(.3,.6,.5,1)" },
    { opacity: 1, offset: 0.15 },
    { transform: `translateY(${top}px) scale(1.05) rotate(${turn}deg)`, opacity: 1, offset: 0.48, easing: "cubic-bezier(.5,0,.7,.5)" },
    { transform: `translateY(${y1}px) scale(1) rotate(0deg)`, opacity: 1 },
  ], { duration: time, fill: "both" }).finished.catch(() => {});
  box.remove();
}
