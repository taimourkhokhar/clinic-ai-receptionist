// "Your first visit": scrolling moves the clock from 8:50 to 9:30. Everything on the stage follows that one clock.
// The facts come from the clinic's papers 02, 03 and 05.
import { icon } from "./icons.js";
import { $, calm, clamp, makeLoop, mix, smooth, Spring } from "./stage.js";
import { tell } from "./store.js";

const MOMENTS = [
  ["8:50", "Come ten minutes early", "You fill in one short form. That is all the paperwork."],
  ["8:55", "Show what you have", "Bring an ID. If another dentist took X\u2011rays in the last two years, bring them too."],
  ["9:00", "Meet your dentist", "The check\u2011up takes 30 minutes. Then you know if you need another visit."],
  ["9:30", "Pay at the front desk", "A check\u2011up is $60, by card or in cash. You get a printed receipt."],
];
const RADIUS = 236, START = 50;
const dot = (minute, r) => { const a = ((minute * 6 - 90) * Math.PI) / 180; return [(Math.cos(a) * r).toFixed(1), (Math.sin(a) * r).toFixed(1)]; };
const part = (p, from, to) => clamp((p - from) / (to - from), 0, 1);

export function startFirst(section) {
  const ticks = Array.from({ length: 60 }, (_, i) => { const long = i % 5 === 0, [x1, y1] = dot(i, RADIUS - (long ? 13 : 8)), [x2, y2] = dot(i, RADIUS + (long ? 13 : 8)); return `<path data-minute="${(i - START + 60) % 60}" d="M${x1} ${y1}L${x2} ${y2}"/>`; }).join("");
  $(".moments", section).innerHTML = MOMENTS.map(([time, title, text]) => `<li><b class="still-time">${time}</b><h3>${title}</h3><p>${text}</p></li>`).join("");
  $(".dial", section).innerHTML = `<g class="ticks">${ticks}</g><circle class="run" r="${RADIUS}" pathLength="60" transform="rotate(${START * 6 - 90})"/><g class="hand"><circle r="13"/><circle class="core" r="6"/></g>`;
  $(".form-card", section).innerHTML = `<b>${icon("file-text")}First visit</b><i></i><i></i><i></i><svg viewBox="0 0 150 44"><path pathLength="1" d="M6 30c9-20 17-25 20-20 4 7-13 22-7 24 8 3 15-24 23-20 5 3-5 16 1 17 7 1 10-14 17-14 6 0 1 13 8 13 9 0 10-22 19-23 7-1 3 18 10 19 10 1 14-12 24-13 7-1 10 5 21 1"/></svg>`;
  $(".receipt", section).innerHTML = `<b>Half Past Dental</b><p><span>Check\u2011up</span><span>$60</span></p><p><span>30 minutes</span><span>9:00</span></p><hr><p class="total"><span>Paid</span><span>$60</span></p>`;
  const button = $("#first-go", section);
  button.innerHTML = `${icon("calendar-check")}<span>Find a time for a check\u2011up</span>`;
  button.addEventListener("click", () => tell("go-choose", { service: "checkup" }));
  if (calm.matches) { section.classList.add("listed"); return; }

  const time = $(".big-time", section), items = [...section.querySelectorAll(".moments li")], tooth = $(".visitor", section), xray = $(".visitor .xray-view", section);
  const film = $(".film", section), form = $(".form-card", section), receipt = $(".receipt", section), beam = $(".beam-light", section), hand = $(".hand", section), run = $(".run", section), pen = $(":scope > svg path", form);
  const lit = [...section.querySelectorAll("[data-minute]")], now = new Spring(0, 70, 17);
  let shown = -1, frameShown = -1;

  function place(node, x, y, turn, seen) { node.style.transform = `translate3d(${x.toFixed(1)}%,${y.toFixed(1)}%,0) rotate(${turn.toFixed(2)}deg)`; node.style.opacity = seen.toFixed(3); }
  const loop = makeLoop(section, (dt) => {
    const box = section.getBoundingClientRect();
    now.goal = clamp(-box.top / (box.height - innerHeight), 0, 1);
    now.step(dt);
    const p = clamp(now.value, 0, 1);
    // Ten minutes of form and hello, thirty minutes of check-up, then the desk.
    const minutes = p < 0.5 ? part(p, 0.03, 0.5) * 10 : 10 + smooth(part(p, 0.53, 0.8)) * 30, whole = Math.round(minutes);
    if (whole !== shown) { shown = whole; const m = START + whole; time.textContent = `${8 + Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`; lit.forEach((tick) => tick.classList.toggle("on", Number(tick.dataset.minute) <= whole)); }
    run.style.strokeDasharray = `${minutes.toFixed(2)} 60`;
    hand.setAttribute("transform", `translate(${dot(START + minutes, RADIUS).join(" ")})`);

    items.forEach((item, i) => {
      const from = [-1, 0.25, 0.5, 0.8][i], to = [0.25, 0.5, 0.8, 2][i], enter = part(p, from, from + 0.045), leave = part(p, to - 0.045, to), seen = Math.min(enter, 1 - leave);
      item.style.opacity = seen.toFixed(3); item.style.transform = `translateY(${((1 - smooth(enter)) * 34 - smooth(leave) * 34).toFixed(1)}px)`; item.inert = seen < 0.5;
    });

    const turn = p < 0.5 ? mix(-0.9, 0.1, smooth(part(p, 0, 0.5))) : mix(0.1, 0.95, smooth(part(p, 0.5, 0.8))) - smooth(part(p, 0.8, 1)) * 0.75, frame = Math.round(((clamp(turn, -1, 1) + 1) / 2) * 11);
    if (frame !== frameShown) { frameShown = frame; tooth.style.setProperty("--at", `${((frame % 4) / 3) * 100}% ${Math.floor(frame / 4) * 50}%`); }

    const signed = smooth(part(p, 0.06, 0.18)), formGone = smooth(part(p, 0.21, 0.29));
    place(form, mix(26, 0, smooth(part(p, -0.02, 0.05))) + formGone * 60, formGone * -40, 7 - formGone * 16, 1 - formGone);
    pen.style.strokeDashoffset = (1 - signed).toFixed(3);

    // The film passes over the tooth, and the tooth shows its inside only behind the film.
    const pass = part(p, 0.25, 0.5), x = mix(-85, 100, 0.5 + (2 * pass - 1) ** 3 * 0.42 + (2 * pass - 1) * 0.08), on = Math.min(part(p, 0.25, 0.3), 1 - part(p, 0.45, 0.5));
    film.style.transform = `translate3d(${x.toFixed(1)}%,0,0)`; film.style.opacity = on.toFixed(3); xray.style.opacity = on.toFixed(3);
    const left = 21 + (x * 58) / 100; xray.style.clipPath = `inset(13% ${(21 - (x * 58) / 100).toFixed(2)}% 41% ${left.toFixed(2)}%)`;

    beam.style.opacity = (Math.min(part(p, 0.5, 0.56), 1 - part(p, 0.77, 0.83)) * 0.95).toFixed(3);
    const print = part(p, 0.82, 0.94); receipt.style.clipPath = `inset(0 0 ${((1 - print) * 100).toFixed(1)}% 0)`; receipt.style.transform = `translate3d(0,${((print - 1) * 26).toFixed(1)}px,0) rotate(${mix(0, -5, smooth(part(p, 0.93, 1))).toFixed(2)}deg)`;
    button.classList.toggle("ready", p > 0.86); button.inert = p <= 0.86;
    return !now.still;
  });
  addEventListener("scroll", () => loop.wake(), { passive: true }); addEventListener("resize", () => loop.wake()); loop.wake();
}
