// Part 2: every visit can be tried on the tooth itself. Lens, slider, press and tap.
import { services } from "./clinic.js";
import { icon } from "./icons.js";
import { $, calm, clamp, makeLoop, mix, OUT, smooth, Spring } from "./stage.js";
import { tell } from "./store.js";

const VISITS = {
  checkup: { mark: "magnifying-glass", glow: "blue", text: "The dentist looks at every tooth, inside too. Move the lens to see the nerve.", tip: "Move the lens" },
  cleaning: { mark: "sparkle", glow: "gold", text: "We take off stains and tartar that a brush can't reach.", tip: "Slide to wash" },
  filling: { mark: "bandaids", glow: "blue", text: "We clean the hole and close it. The final price depends on its size.", tip: "Hold to close the hole" },
  whitening: { mark: "sun-horizon", glow: "gold", text: "A talk about how white your teeth can become. No treatment in this visit.", tip: "Slide to whiten" },
  child: { mark: "baby", glow: "rose", text: "A short, friendly check-up for children under 12.", tip: "Tap the small tooth" },
};

export function startVisits(section) {
  const turner = $("#turner"), menu = $("#menu"), control = $("#control"), foam = $(".foam", turner), glints = $(".glints", turner);
  menu.innerHTML = Object.entries(VISITS).map(([id, v]) => `<button type="button" role="tab" data-visit="${id}" aria-selected="false" aria-controls="more-${id}"><span class="chip">${icon(v.mark)}</span><span><b>${services[id].name}</b><small>${services[id].length * 30} minutes</small></span><span class="cost">${services[id].price}</span></button><div class="more" id="more-${id}"><div><p>${v.text}</p><button type="button" class="soft" data-choose="${id}">${icon("clock")}Find a time</button></div></div>`).join("");
  const progress = new Spring(0, 60, 14), lensX = new Spring(0.5, 90, 15), lensY = new Spring(0.35, 90, 15), look = new Spring(0, 60, 13);
  let visit = "", auto = null, held = false, time = 0, bubbles = [], shown = false, done = false;
  const size = () => [turner.offsetWidth, turner.offsetHeight];

  function select(id, { demo = true } = {}) {
    if (visit === id) { if (demo) startDemo(); return; }
    visit = id; section.dataset.visit = id; document.body.dataset.glow = VISITS[id].glow; done = false; held = false; progress.jump(0); bubbles = []; foam.innerHTML = "";
    menu.querySelectorAll("[data-visit]").forEach((b) => b.setAttribute("aria-selected", b.dataset.visit === id));
    menu.querySelectorAll(".more").forEach((m) => { const open = m.id === `more-${id}`; m.classList.toggle("open", open); m.inert = !open; });
    const slider = `<label class="hide" for="slide">${VISITS[id].tip}</label><input id="slide" type="range" min="0" max="100" value="0">`;
    control.innerHTML = `${icon(id === "checkup" ? "magnifying-glass" : id === "child" ? "star-four" : VISITS[id].mark)}<span>${VISITS[id].tip}</span>${["cleaning", "whitening"].includes(id) ? slider : id === "filling" ? '<button type="button" class="hold">Hold</button>' : ""}`;
    if (!calm.matches) control.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 300, easing: OUT });
    if (demo) startDemo(); loop.wake();
  }
  // Each visit shows itself once. As soon as a hand touches it, the hand is in charge.
  function startDemo() { if (!shown || calm.matches) return; auto = { from: time + 0.35, time: visit === "checkup" ? 4.2 : 2.4 }; if (visit !== "checkup") { progress.jump(0); done = false; } loop.wake(); }

  function shine(count = 6) {
    if (calm.matches) return;
    for (let i = 0; i < count; i += 1) {
      const star = document.createElement("i"); glints.append(star);
      star.style.left = `${18 + ((i * 37) % 62)}%`; star.style.top = `${10 + ((i * 23) % 36)}%`;
      star.animate([{ transform: "scale(.2) rotate(0deg)", opacity: 0 }, { transform: `scale(${1 + (i % 3) * 0.3}) rotate(40deg)`, opacity: 1, offset: 0.4 }, { transform: "scale(.2) rotate(90deg)", opacity: 0 }], { duration: 760, delay: i * 85, easing: "ease-out", fill: "both" }).finished.then(() => star.remove()).catch(() => {});
    }
  }
  function wash(dt) {
    const [w, h] = size(), p = progress.value, moving = Math.abs(progress.speed) > 4 && p > 8 && p < 97;
    if (moving && !calm.matches && bubbles.length < 46) for (let i = 0; i < 3; i += 1) {
      const node = document.createElement("i"), r = 7 + Math.random() * 20; node.style.width = node.style.height = `${r}px`; foam.append(node);
      bubbles.push({ node, x: w * (0.16 + Math.random() * 0.68), y: (h * p) / 100 + (Math.random() - 0.5) * 26, vx: (Math.random() - 0.5) * 26, vy: -14 - Math.random() * 46, life: 1, r });
    }
    bubbles = bubbles.filter((b) => { b.life -= dt * (0.9 + b.r * 0.012); b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.985; if (b.life <= 0) { b.node.remove(); return false; } b.node.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px) scale(${smooth(Math.min(1, b.life * 3, (1 - b.life) * 7 + 0.25)).toFixed(3)})`; b.node.style.opacity = Math.min(1, b.life * 3).toFixed(2); return true; });
  }

  const loop = makeLoop(section, (dt, now) => {
    time = now;
    if (auto && now > auto.from) {
      const t = clamp((now - auto.from) / auto.time, 0, 1);
      if (visit === "checkup") { lensX.goal = 0.5 + Math.sin(t * Math.PI * 2) * 0.24; lensY.goal = mix(0.34, 0.66, smooth(t * 1.25)) - (t > 0.8 ? smooth((t - 0.8) * 5) * 0.32 : 0); } else progress.goal = smooth(t) * 100;
      if (t >= 1) auto = null;
    }
    if (visit === "filling" && !auto) { if (held) progress.goal = Math.min(100, progress.goal + dt * 72); else if (progress.goal < 100 && !done) progress.goal = Math.max(0, progress.goal - dt * 120); }
    [progress, lensX, lensY, look].forEach((s) => s.step(dt));
    const p = clamp(progress.value, 0, 100), [w, h] = size(), frame = Math.round(((clamp(look.value, -1, 1) + 1) / 2) * 11);
    turner.style.setProperty("--p", p.toFixed(1)); turner.style.setProperty("--fx", `${((frame % 4) / 3) * 100}%`); turner.style.setProperty("--fy", `${Math.floor(frame / 4) * 50}%`);
    turner.style.setProperty("--lx", `${(lensX.value * w).toFixed(1)}px`); turner.style.setProperty("--ly", `${(lensY.value * h).toFixed(1)}px`);
    turner.style.setProperty("--shade", visit === "whitening" ? `sepia(${(0.5 * (1 - p / 70)).toFixed(3).replace("-", "")}) saturate(${mix(1.55, 0.72, p / 100).toFixed(2)}) brightness(${mix(0.9, 1.17, p / 100).toFixed(3)})`.replace(/sepia\([^)]*\)/, `sepia(${Math.max(0, 0.5 * (1 - p / 70)).toFixed(3)})`) : "none");
    turner.style.setProperty("--ring", p >= 99 ? 0 : 1);
    if (visit === "cleaning" || bubbles.length) wash(dt);
    const slide = $("#slide", control); if (slide && document.activeElement !== slide && auto) slide.value = p;
    if (p > 98.5 && !done && ["cleaning", "filling", "whitening"].includes(visit)) { done = true; shine(visit === "filling" ? 3 : 7); $("span", control).textContent = { cleaning: "Clean", filling: "Closed", whitening: "Bright" }[visit]; }
    if (p < 60 && done && visit !== "filling") { done = false; $("span", control).textContent = VISITS[visit].tip; }
    return Boolean(auto) || held || bubbles.length > 0 || (visit === "filling" && progress.goal > 0 && progress.goal < 100) || [progress, lensX, lensY, look].some((s) => !s.still);
  });

  menu.addEventListener("click", (e) => { const tab = e.target.closest("[data-visit]"), choose = e.target.closest("[data-choose]"); if (tab) select(tab.dataset.visit); if (choose) tell("go-choose", { service: choose.dataset.choose }); });
  menu.addEventListener("keydown", (e) => { const tab = e.target.closest("[role=tab]"), step = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!tab || !step) return; e.preventDefault(); const all = [...menu.querySelectorAll("[role=tab]")], next = all[(all.indexOf(tab) + step + all.length) % all.length]; next.focus(); select(next.dataset.visit); });
  control.addEventListener("input", (e) => { if (e.target.id !== "slide") return; auto = null; progress.goal = Number(e.target.value); loop.wake(); });
  const press = (on) => (e) => { if (visit !== "filling" || (on && !e.target.closest(".hold"))) return; if (on) { auto = null; if (done) { progress.jump(0); done = false; $("span", control).textContent = VISITS.filling.tip; } } held = on; loop.wake(); };
  control.addEventListener("pointerdown", press(true)); addEventListener("pointerup", press(false)); addEventListener("pointercancel", press(false));
  control.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) press(true)(e); }); control.addEventListener("keyup", press(false));
  control.addEventListener("contextmenu", (e) => e.preventDefault());
  turner.addEventListener("pointermove", (e) => { const b = turner.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height; look.goal = clamp(x * 2 - 1, -1, 1); if (visit === "checkup") { auto = null; lensX.goal = clamp(x, 0.05, 0.95); lensY.goal = clamp(y, 0.05, 0.98); } loop.wake(); });
  turner.addEventListener("pointerleave", () => { look.goal = 0; loop.wake(); });
  turner.addEventListener("click", () => { if (visit !== "child") return; if (!calm.matches) turner.animate([{ transform: "translateY(12%) scale(.62)" }, { transform: "translateY(16%) scale(.68,.54)", offset: 0.22, easing: "ease-out" }, { transform: "translateY(-6%) scale(.58,.68) rotate(4deg)", offset: 0.5, easing: "ease-in" }, { transform: "translateY(14%) scale(.66,.57)", offset: 0.78 }, { transform: "translateY(12%) scale(.62)" }], { duration: 760 }); shine(3); });
  new IntersectionObserver(([entry]) => { if (entry.isIntersecting && !shown) { shown = true; startDemo(); } }, { threshold: 0.35 }).observe(turner);
  select("checkup", { demo: false });
}
