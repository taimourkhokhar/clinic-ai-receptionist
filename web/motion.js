// The few movements CSS can't do alone. Every one explains something: where a visit goes, who has the question.
import { SHAPE } from "./chart.js";

const calmQuery = matchMedia("(prefers-reduced-motion: reduce)");
export const isCalm = () => calmQuery.matches;

// A soft spring as a CSS curve: goes about five percent too far, then settles.
export const SPRING = `linear(${Array.from({ length: 33 }, (_, i) => {
  const t = i / 32;
  return i === 32 ? 1 : (1 - Math.exp(-7.5 * t) * (Math.cos(8 * t) + (7.5 / 8) * Math.sin(8 * t))).toFixed(3);
}).join(",")})`;
export const OUT = "cubic-bezier(.23,1,.32,1)";
export const INOUT = "cubic-bezier(.77,0,.175,1)";
document.documentElement.style.setProperty("--spring", SPRING);

const middle = (box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
export function onScreen(node) {
  if (!node) return false;
  const b = node.getBoundingClientRect();
  return b.width > 0 && b.top > 40 && b.bottom < innerHeight && b.left >= 0 && b.right <= innerWidth;
}

/** A blue tooth travels from one place to another in a gentle arc. */
export async function fly(from, to, { time = 620 } = {}) {
  if (isCalm() || !onScreen(from) || !onScreen(to)) return false;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const start = middle(a), end = middle(b), size = Math.max(b.width, b.height, 26);
  const outer = document.createElement("div"), inner = document.createElement("div");
  outer.className = "traveller";
  inner.innerHTML = `<svg viewBox="-.54 -.54 1.08 1.08" width="${size}" height="${size}"><path d="${SHAPE.molar}"/><path class="light" d="${SHAPE.molar}" transform="translate(-.02 -.035) scale(.82)"/></svg>`;
  outer.append(inner); document.body.append(outer);
  const lift = Math.min(90, 26 + Math.abs(end.x - start.x) * 0.12);
  const top = Math.min(start.y, end.y) - lift, half = size / 2;
  // Sideways and up-down move on different curves; together they make an arc instead of a straight line.
  outer.animate([{ transform: `translateX(${start.x - half}px)` }, { transform: `translateX(${end.x - half}px)` }], { duration: time, easing: "cubic-bezier(.45,.05,.4,1)", fill: "both" });
  const flight = inner.animate([
    { transform: `translateY(${start.y - half}px) scale(.8) rotate(-14deg)`, easing: "cubic-bezier(.3,.6,.5,1)" },
    { transform: `translateY(${top - half}px) scale(1.18) rotate(6deg)`, offset: 0.46, easing: "cubic-bezier(.5,0,.7,.5)" },
    { transform: `translateY(${end.y - half}px) scale(1) rotate(0deg)` },
  ], { duration: time, fill: "both" });
  await flight.finished.catch(() => {});
  outer.remove();
  return true;
}

/** The mark is simply there (or gone) when a tooth lands or leaves; only the flight is seen. */
export function settle(host, slot, length = 1) {
  for (let i = slot; i < slot + length; i += 1) host.chart?.nodes[i]?.classList.add("instant");
}

/** Neighbours feel a visit land: they lean away a little and come back. */
export function nudge(host, slot, length = 1) {
  if (isCalm() || !host.chart) return;
  [[slot - 1, -1], [slot + length, 1]].forEach(([at, side]) => {
    host.chart.nodes[at]?.querySelector(".grow")?.animate([{ transform: "none" }, { transform: `translateX(${side * 2.4}px) rotate(${side * 4}deg)`, offset: 0.3 }, { transform: "none" }], { duration: 420, easing: OUT });
  });
}

/** Old words leave upwards, new words arrive from below. */
export function changeWords(node, html) {
  if (node.dataset.now === html) return;
  const first = !node.dataset.now;
  node.dataset.now = html;
  node.innerHTML = `<span>${html}</span>`;
  if (first) return;
  node.firstElementChild.animate(isCalm() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateY(.32em)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: OUT });
}

/** The big tooth: 32 pictures of one sculpture. A spring decides which one shows. */
export function turningTooth(node, { frames = 32, columns = 8 } = {}) {
  let at = 0, speed = 0, goal = 0, running = 0, last = 0;
  const rows = frames / columns;
  const paint = () => {
    const i = Math.round(((at + 1) / 2) * (frames - 1)), frame = Math.max(0, Math.min(frames - 1, i));
    node.style.backgroundPosition = `${((frame % columns) / (columns - 1)) * 100}% ${(Math.floor(frame / columns) / (rows - 1)) * 100}%`;
  };
  const step = (time) => {
    const dt = Math.min(0.032, (time - last) / 1000 || 0.016);
    last = time;
    speed += ((goal - at) * 46 - speed * 10.5) * dt;
    at += speed * dt;
    paint();
    if (Math.abs(goal - at) > 0.004 || Math.abs(speed) > 0.01) running = requestAnimationFrame(step);
    else { at = goal; speed = 0; running = 0; paint(); }
  };
  return {
    to(value, jump = false) {
      goal = Math.max(-1, Math.min(1, value));
      if (jump || isCalm()) { at = goal; speed = 0; paint(); return; }
      if (!running) { last = performance.now(); running = requestAnimationFrame(step); }
    },
    get at() { return at; },
  };
}
