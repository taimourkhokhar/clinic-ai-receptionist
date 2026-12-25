// The menu: a glossy drop flows along the bar. It follows the page while you scroll, stretches when it is fast,
// and the icon under it comes closer, like under a lens. Each icon has one small movement of its own when the drop arrives.
import { glassIcon, glassPaint } from "./glass-icons.js";
import { $, calm, clamp, makeLoop, smooth, Spring } from "./stage.js";

const PARTS = [["time", "Time"], ["visits", "Visits"], ["first", "First visit"], ["ask", "Ask"], ["ticket", "Ticket"], ["find", "Find us"]];
const SPRINGY = "cubic-bezier(.34,1.56,.64,1)";
const ARRIVE = {
  time: [".gem-turns", [{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], 900, "cubic-bezier(.5,0,.1,1)"],
  visits: [".gem-star", [{ transform: "scale(1) rotate(0deg)" }, { transform: "scale(.35) rotate(-50deg)" }, { transform: "scale(1.18) rotate(20deg)" }, { transform: "none" }], 720, "ease-out"],
  first: [".gem-pane", [{ transform: "none" }, { transform: "scaleX(.45)" }, { transform: "none" }], 900, "cubic-bezier(.5,0,.2,1)"],
  ask: [".gem-talks path", [{ transform: "none" }, { transform: "translateY(-3px)" }, { transform: "none" }], 420, "ease-in-out", 95],
  ticket: [".gem-pane", [{ transform: "none" }, { transform: "translateY(-2px) rotate(13deg)" }, { transform: "rotate(-6deg)" }, { transform: "none" }], 640, "ease-out"],
  find: [".gem-pane", [{ transform: "translateY(-9px)" }, { transform: "translateY(1px) scale(1.08,.9)" }, { transform: "none" }], 460, "cubic-bezier(.5,0,.6,1)"],
};

export function startNav() {
  const nav = $(".bar"), tabs = $(".tabs", nav);
  nav.insertAdjacentHTML("beforeend", glassPaint);
  tabs.innerHTML = `<span class="drop"><i></i></span>${PARTS.map(([id, name]) => `<a href="#${id}">${glassIcon(id)}<span>${name}</span>${id === "ticket" ? '<i class="dot"></i>' : ""}</a>`).join("")}`;
  const drop = $(".drop", tabs), links = [...tabs.querySelectorAll("a")], sections = PARTS.map(([id]) => document.getElementById(id));
  const gems = links.map((link) => $(".gem", link)), place = new Spring(0, 150, 19);
  let current = -1, going = null, tops = [];

  const measure = () => { tops = sections.map((s) => s.getBoundingClientRect().top + scrollY); };
  /** Between two parts the drop stands between two icons. Inside a part it rests on its icon. */
  function goalNow() {
    const high = innerHeight, from = scrollY + high * 0.72, zone = high * 0.44;
    let goal = 0;
    for (let i = 1; i < tops.length; i += 1) goal += smooth(clamp((from - tops[i]) / zone, 0, 1));
    return scrollY + high >= document.documentElement.scrollHeight - 4 ? tops.length - 1 : goal;
  }
  function arrive(index) {
    if (index === current) return;
    const first = current === -1; current = index;
    document.body.dataset.part = PARTS[index][0];
    links.forEach((link, i) => { if (i === index) link.setAttribute("aria-current", "true"); else link.removeAttribute("aria-current"); });
    if (first || calm.matches) return;
    const [what, frames, duration, easing, step = 0] = ARRIVE[PARTS[index][0]];
    gems[index].querySelectorAll(what).forEach((node, i) => node.animate(frames, { duration, easing, delay: 60 + i * step }));
  }
  const loop = makeLoop(nav, (dt) => {
    place.goal = going ?? goalNow();
    if (calm.matches) place.jump(place.goal); else place.step(dt);
    const speed = Math.min(1, Math.abs(place.speed) / 16);
    drop.style.transform = `translate3d(${(place.value * 100).toFixed(2)}%,0,0) scale(${(1 + speed * 0.42).toFixed(3)},${(1 - speed * 0.26).toFixed(3)})`;
    links.forEach((link, i) => {
      const near = smooth(1 - Math.abs(i - place.value));
      link.style.setProperty("--near", near.toFixed(3));
      gems[i].style.transform = `translateY(${(-near * 2).toFixed(2)}px) scale(${(1 + near * 0.2).toFixed(3)})`;
    });
    arrive(clamp(Math.round(place.value), 0, links.length - 1));
    return !place.still;
  });

  let ended = 0;
  const free = () => { going = null; loop.wake(); };
  addEventListener("scroll", () => { if (going !== null) { clearTimeout(ended); ended = setTimeout(free, 160); } loop.wake(); }, { passive: true });
  addEventListener("wheel", () => { going = null; }, { passive: true });
  addEventListener("touchstart", () => { going = null; }, { passive: true });
  tabs.addEventListener("click", (event) => {
    const link = event.target.closest("a"); if (!link) return;
    event.preventDefault(); going = links.indexOf(link); loop.wake();
    clearTimeout(ended); ended = setTimeout(free, 400);
    link.animate(calm.matches ? [] : [{ transform: "scale(1)" }, { transform: "scale(.9)" }, { transform: "scale(1)" }], { duration: 320, easing: SPRINGY });
    sections[going].scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" });
  });
  new ResizeObserver(() => { measure(); loop.wake(); }).observe($("main"));
  measure(); place.jump(goalNow()); loop.wake();
}
