// "Find us": the clinic's own street. The windows are lit when the clinic is open, and the clock on the sign is right.
// It starts with the clinic's real time. A visitor can also move the hour and see the street at another time.
import { SHAPE } from "./chart.js";
import { addDays, now, slotKind, weekday, weekdayName } from "./clinic.js";
import { icon } from "./icons.js";
import { $, calm, clamp, mix, mixColour, smooth, Spring, makeLoop } from "./stage.js";
import { tell } from "./store.js";

const FACTS = [["map-pin", "30 Quarter Street, Rivertown", "On the ground floor"], ["door-open", "No steps at the entrance", "The door is 95 cm wide"], ["wheelchair", "Space for a wheelchair", "In one treatment room"], ["phone-call", "312-555-0130", "Or ask in the chat"]];
const said = (m) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${m < 720 ? "am" : "pm"}`;
const openAt = (day, m) => { const slot = Math.floor((m - 540) / 30); return slot >= 0 && slot < 16 && slotKind(day, slot) === "open"; };

/** The hours in which the clinic is open on a day, in minutes. */
function hoursOf(day) {
  const hours = [];
  for (let slot = 0; slot < 16; slot += 1) if (slotKind(day, slot) === "open") { const from = 540 + slot * 30, last = hours.at(-1); if (last?.[1] === from) last[1] += 30; else hours.push([from, from + 30]); }
  return hours;
}
function status(day, m) {
  const today = hoursOf(day), inside = today.find(([from, to]) => m >= from && m < to);
  if (inside) return ["Come in, we are open", inside === today.at(-1) ? `Open until ${said(inside[1])}.` : `Lunch break at ${said(inside[1])}.`];
  const later = today.find(([from]) => from > m);
  if (later) return later === today[0] ? ["Not open yet", `We open at ${said(later[0])}.`] : ["At lunch", `Back at ${said(later[0])}.`];
  let next = addDays(day, 1); while (!hoursOf(next).length) next = addDays(next, 1);
  return ["Closed for today", `We open on ${weekdayName(next)} at ${said(hoursOf(next)[0][0])}.`];
}

const awning = Array.from({ length: 13 }, (_, i) => `<path transform="translate(${778 + i * 37} 318) scale(43 50)" d="${SHAPE.molar}"/>`).join("");
const panes = (x, y, cols, rows, lit) => Array.from({ length: cols * rows }, (_, i) => `<rect class="${lit.includes(i) ? "home" : "dark"}" x="${x + (i % cols) * 62}" y="${y + Math.floor(i / cols) * 92}" width="34" height="54" rx="4"/>`).join("");
const street = () => `<svg viewBox="0 0 1440 720" preserveAspectRatio="xMidYMax slice" role="img" aria-label="The clinic's front on Quarter Street: a wide glass door without steps, a big window with a dentist's chair, and a tooth with clock hands as a sign">
<defs>
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8344f"/><stop offset="1" stop-color="#7a1b38"/></linearGradient>
  <linearGradient id="inside" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0cf"/><stop offset=".55" stop-color="#ffc58a"/><stop offset="1" stop-color="#ff9a6b"/></linearGradient>
  <linearGradient id="shut" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38163f"/><stop offset="1" stop-color="#1e0a26"/></linearGradient>
  <linearGradient id="spill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".62"/><stop offset="1" stop-color="#ff9a6b" stop-opacity="0"/></linearGradient>
  <radialGradient id="halo"><stop offset="0" stop-color="#ffd9b0" stop-opacity=".85"/><stop offset=".4" stop-color="#ff9a6b" stop-opacity=".32"/><stop offset="1" stop-color="#ff9a6b" stop-opacity="0"/></radialGradient>
  <linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b1029"/><stop offset="1" stop-color="#1c0510"/></linearGradient>
  <clipPath id="window"><rect x="1000" y="372" width="230" height="188" rx="8"/></clipPath><clipPath id="doorway"><rect x="800" y="366" width="156" height="244"/></clipPath>
</defs>
<g class="far"><path d="M0 330h92v-46h128v96h84v-140h54l22-34 22 34h62v206H0Z"/><path d="M1296 610V196h60v-40h84v454Z"/></g>
<g class="houses"><path d="M0 610V416h150v-52l74-52 74 52v246Z"/><path d="M330 610V214h330v396Z"/><path d="M322 214h346v-20H322Z" class="edge"/><path d="M1284 610V300h156v310Z"/>${panes(366, 252, 4, 3, [1, 6, 8])}${panes(36, 446, 2, 1, [0])}<rect class="home" x="206" y="446" width="34" height="54" rx="4"/>${panes(1318, 338, 2, 2, [2])}</g>
<path d="M744 610V168h520v442Z" fill="url(#wall)"/><path d="M732 168h544v-24H732Z" fill="#c44a5e"/><path d="M744 168h520v10H744Z" fill="#5c1129" opacity=".55"/>
<g class="upstairs">${[812, 936, 1060, 1184].map((x) => `<rect x="${x - 26}" y="204" width="56" height="70" rx="6"/><path d="M${x + 2} 204v70M${x - 26} 238h56"/>`).join("")}</g>
<rect x="990" y="362" width="250" height="208" rx="14" fill="#f6d9c8"/><rect x="1000" y="372" width="230" height="188" rx="8" fill="url(#shut)"/>
<g clip-path="url(#window)"><rect class="light" x="1000" y="372" width="230" height="188" fill="url(#inside)"/>
  <g class="room"><path d="M1052 372v34" stroke-width="5"/><path d="M1032 420a20 16 0 0 1 40 0Z" class="fill"/><path d="M1070 508c-10-26-26-44-40-52-10-6-18 4-12 14l34 56h84c16 0 18-20 2-22l-40-2Z" class="fill"/><path d="M1092 526v24M1068 552h50" stroke-width="8"/><path d="M1204 560v-34M1190 560h28" stroke-width="6"/><path d="M1204 528c-22-6-24-30-18-42 12 6 18 18 18 30 2-16 8-28 20-34 6 16 2 40-20 46Z" class="fill"/><path d="M1130 440l34-22 22 12" stroke-width="5"/></g>
  <path d="M1000 372h84l-120 188h-30Z" fill="#fff" opacity=".13"/></g>
<rect x="790" y="356" width="176" height="254" rx="10" fill="#f6d9c8"/><rect x="800" y="366" width="156" height="244" fill="url(#shut)"/>
<g clip-path="url(#doorway)"><rect class="light" x="800" y="366" width="156" height="244" fill="url(#inside)"/><g class="desk light"><path d="M828 610v-62h100v62Z" fill="#b8455a"/><path d="M820 540h116v12H820Z" fill="#8c2440"/><circle cx="878" cy="500" r="15" fill="#7a1b38"/><path d="M852 540c0-34 52-34 52 0Z" fill="#7a1b38"/></g>
  <g class="leaf left"><rect x="800" y="366" width="78" height="244" fill="#c9d3ff" fill-opacity=".2"/><path d="M800 366h78v244h-78Z" fill="none" stroke="#fff4ea" stroke-width="7"/><path d="M866 470v44" stroke="#fff4ea" stroke-width="6" stroke-linecap="round"/><path d="M812 560 866 420" stroke="#fff" stroke-opacity=".3" stroke-width="9"/></g>
  <g class="leaf right"><rect x="878" y="366" width="78" height="244" fill="#c9d3ff" fill-opacity=".2"/><path d="M878 366h78v244h-78Z" fill="none" stroke="#fff4ea" stroke-width="7"/><path d="M890 470v44" stroke="#fff4ea" stroke-width="6" stroke-linecap="round"/></g></g>
<g class="plate"><path d="M856 398 878 384l22 14" fill="none" stroke="#fff4ea" stroke-width="2.5"/><rect x="838" y="398" width="80" height="32" rx="7"/><text x="878" y="420" text-anchor="middle">Open</text></g>
<path d="M752 318h504v28H752Z" fill="#5c1129" opacity=".35"/><g fill="#fff4ea">${awning}</g><path d="M762 268h484l16 50H746Z" fill="#ff8a66"/><path d="M746 312h516v9H746Z" fill="#d9483f"/><path d="M762 268h484l4 12H758Z" fill="#fff" opacity=".28"/>
<text class="name" x="1004" y="302" text-anchor="middle">Half Past Dental</text>
<circle class="halo" cx="694" cy="262" r="150" fill="url(#halo)"/><path d="M744 210h-50" stroke="#5c1129" stroke-width="9" stroke-linecap="round"/><path d="M694 210v14" stroke="#5c1129" stroke-width="7"/>
<g class="clock" transform="translate(694 268) scale(92)"><path d="${SHAPE.molar}" fill="#c98d78" transform="translate(.03 .05)"/><path d="${SHAPE.molar}" fill="#fff4ea"/><path class="h" d="M0 0V-.2"/><path class="m" d="M0 0V-.33"/><circle r=".045" fill="#6d1430"/></g>
<path d="M0 610h1440v28H0Z" fill="#8d3550"/><path d="M0 638h1440v82H0Z" fill="url(#road)"/><path d="M0 610h1440v5H0Z" fill="#e08a86" opacity=".5"/>
<path class="pool light" d="M800 612h156l70 108H730Z" fill="url(#spill)"/><path class="pool light" d="M1010 612h210l66 108H944Z" fill="url(#spill)" opacity=".7"/>
<g class="wide"><path d="M803 652h150M803 643v18M953 643v18"/><text x="878" y="682" text-anchor="middle">95 cm, no step</text></g>
<g class="post"><circle class="halo late" cx="560" cy="318" r="130" fill="url(#halo)"/><path d="M560 612V330" stroke="#2c0a1b" stroke-width="9"/><path d="M544 612h32l-6-22h-20Z" fill="#2c0a1b"/><path d="M536 330h48l-9-38h-30Z" fill="#ffe3b8"/><path d="M530 292h60l-30-18Z" fill="#2c0a1b"/></g>
</svg>`;

export function startFind(section) {
  $(".facts", section).innerHTML = FACTS.map(([mark, title, text]) => `<li>${icon(mark)}<span><b>${title}</b>${text}</span></li>`).join("");
  const days = Array.from({ length: 7 }, (_, i) => addDays(now.day, i)), real = () => clamp(Math.round(540 + now.slot * 30), 0, 1439);
  const line = (m) => ((m - 420) / 840) * 100;
  $(".week", section).innerHTML = days.map((day, i) => `<button type="button" data-day="${day}"><span>${i ? weekdayName(day).slice(0, 3) : "Today"}</span><i>${hoursOf(day).map(([from, to]) => `<u style="left:${line(from)}%;width:${line(to) - line(from)}%"></u>`).join("")}</i></button>`).join("");
  const place = $(".street", section); place.innerHTML = street();
  const svg = $("svg", place), slider = $("#hour", section), hour = $(".h", svg), minute = $(".m", svg), left = $(".leaf.left", svg), right = $(".leaf.right", svg), sign = $(".plate", svg), lights = [...svg.querySelectorAll(".light")];
  const door = new Spring(0, 60, 14), glow = new Spring(0, 34, 11), hands = new Spring(real(), 60, 15), sway = new Spring(0, 80, 3.4);
  let day = now.day, minutes = real(), open = false, came = false;

  const loop = makeLoop(section, (dt) => {
    [door, glow, hands, sway].forEach((s) => (calm.matches ? s.jump(s.goal) : s.step(dt)));
    left.style.transform = `translateX(${(-door.value * 66).toFixed(1)}px)`; right.style.transform = `translateX(${(door.value * 66).toFixed(1)}px)`;
    lights.forEach((node) => { node.style.opacity = clamp(glow.value, 0, 1).toFixed(3); });
    hour.style.transform = `rotate(${(hands.value / 2).toFixed(2)}deg)`; minute.style.transform = `rotate(${(hands.value * 6).toFixed(1)}deg)`;
    sign.style.transform = `rotate(${sway.value.toFixed(2)}deg)`;
    // Morning comes and evening falls: the houses, the sky and the street lamp follow the hour.
    const light = smooth((hands.value - 390) / 150) * (1 - smooth((hands.value - 1000) / 170));
    svg.style.setProperty("--houses", mixColour("#3a1030", "#94405a", light)); svg.style.setProperty("--far", mixColour("#2b0b28", "#7b3350", light)); svg.style.setProperty("--late", (1 - light).toFixed(3));
    section.style.setProperty("--day", light.toFixed(3));
    return [door, glow, hands, sway].some((s) => !s.still);
  });
  function show() {
    const isNow = day === now.day && minutes === real(), [title, text] = status(day, minutes), was = open;
    open = openAt(day, minutes);
    $("#find-title").textContent = title; $("#find-text").textContent = text;
    $("#hour-says").innerHTML = `<b>${weekdayName(day)}, ${said(minutes)}</b> ${isNow ? "It is this time at the clinic now" : "Move the hour"}`;
    slider.value = clamp(minutes, 420, 1260); slider.setAttribute("aria-valuetext", `${said(minutes)}, ${open ? "open" : "closed"}`); $("#to-now").disabled = isNow;
    section.querySelectorAll("[data-day]").forEach((b) => { b.setAttribute("aria-pressed", b.dataset.day === day); b.setAttribute("aria-label", `${weekdayName(b.dataset.day)}, ${hoursOf(b.dataset.day).map(([from, to]) => `${said(from)} to ${said(to)}`).join(" and ") || "closed"}`); });
    $(".week", section).style.setProperty("--at", `${clamp(line(minutes), 0, 100)}%`);
    $("text", sign).textContent = open ? "Open" : "Closed"; sign.classList.toggle("shut", !open);
    hands.goal = minutes; glow.goal = came && open ? 1 : 0; door.goal = came && open ? 1 : 0;
    if (was !== open && came) sway.speed += 130;
    loop.wake();
  }
  slider.addEventListener("input", () => { minutes = Number(slider.value); show(); });
  $("#to-now").addEventListener("click", () => { day = now.day; minutes = real(); show(); });
  $(".week", section).addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { day = b.dataset.day; show(); } });
  svg.addEventListener("click", () => { sway.speed += 150; loop.wake(); });
  const narrow = matchMedia("(max-width:860px)"), fit = () => svg.setAttribute("viewBox", narrow.matches ? "600 110 690 610" : "0 0 1440 720");
  narrow.addEventListener("change", fit); fit();
  new IntersectionObserver(([entry], watcher) => { if (!entry.isIntersecting) return; watcher.disconnect(); setTimeout(() => { came = true; sway.speed += 110; show(); }, 350); }, { threshold: 0.35 }).observe(place);
  show();
}
