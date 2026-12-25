// Draws a day as a dental chart: sixteen teeth for sixteen half hours.
// The teeth are made once and then only change state, so CSS can move them smoothly.

const M = "molar", P = "premolar", C = "canine", I = "incisor";
const ROW = [M, M, M, P, P, C, I, I, I, I, C, P, P, M, M, M];
const WIDTH = { molar: 1.13, premolar: 0.97, canine: 0.92, incisor: 0.88 };
const DEPTH = { molar: 1.06, premolar: 1, canine: 0.94, incisor: 0.8 };

// Seen from above, one unit wide and deep. The outside of the arch is up.
export const SHAPE = {
  molar: "M-.47-.1C-.51-.4-.38-.5-.2-.49-.1-.48-.07-.44.02-.44.1-.44.14-.49.24-.49.4-.48.51-.36.47-.08.45.03.46.1.47.2.49.4.36.51.18.49.08.48.04.45-.04.45-.12.45-.16.5-.26.48-.42.45-.5.33-.47.14-.46.05-.45 0-.47-.1Z",
  premolar: "M-.45-.02C-.46-.32-.26-.48.02-.48.3-.47.46-.28.45 0 .45.3.27.48-.02.48-.3.47-.45.28-.45-.02Z",
  canine: "M-.45.04C-.42-.2-.2-.47.02-.48.2-.46.43-.2.45.05.43.3.22.46 0 .46-.24.46-.44.28-.45.04Z",
  incisor: "M-.47-.06C-.47-.34-.24-.46.02-.46.28-.45.48-.32.47-.04.44.2.24.44.02.46-.22.45-.45.22-.47-.06Z",
};
const GROOVE = {
  molar: "M-.3.05C-.2-.09-.11.08-.01.01.09-.06.17.08.3-.04M-.17-.01C-.09-.09-.22-.16-.14-.27M.12-.01C.21-.08.1-.15.2-.25M-.07.04C-.15.12-.04.17-.12.27M.19.03C.13.12.25.15.19.26",
  premolar: "M-.24-.05C-.14.05-.07.02 0 .02.08.02.15.05.24-.05M-.19.1C-.17.05-.15.03-.12.02M.13.03C.16.05.18.08.19.12",
  canine: "M-.23.1C-.14.02-.07-.05.01-.05.09-.05.15.03.23.09",
  incisor: "M-.28-.06C-.14-.16.14-.17.29-.05",
};
const LIGHT = { x: -0.55, y: -0.83 }; // the lamp hangs above, a little to the left
const EMPTY = ["lunch", "closed", "past"];
const LIVE = ["free", "offered", "picked", "booked", "fresh"];

function layout(width, opensDown, roomy) {
  const small = width < 430;
  const depth = Math.max(32, Math.min(50, width * 0.09));
  const gum = depth * 0.68;
  const radius = width / 2 - gum - (small ? 37 : 44);
  const leg = radius * (small ? 1.2 : roomy ? 0.82 : 0.42);
  const top = 20 + gum, centre = width / 2;
  const height = top + radius + leg + gum + 2;

  const points = [];
  const add = (x, y) => points.push([x, y]);
  for (let i = 0; i <= 40; i += 1) add(centre - radius, top + radius + leg * (1 - i / 40));
  for (let i = 1; i <= 160; i += 1) {
    const angle = Math.PI * (1 - i / 160);
    add(centre + radius * Math.cos(angle), top + radius - radius * Math.sin(angle));
  }
  for (let i = 1; i <= 40; i += 1) add(centre + radius, top + radius + leg * (i / 40));

  const along = [0];
  for (let i = 1; i < points.length; i += 1) along.push(along[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const at = (distance) => {
    const i = Math.min(points.length - 1, Math.max(1, along.findIndex((d) => d >= distance)));
    const t = (distance - along[i - 1]) / (along[i] - along[i - 1]);
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    const size = Math.hypot(x1 - x0, y1 - y0);
    return { x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, nx: (y1 - y0) / size, ny: -(x1 - x0) / size };
  };

  const share = along.at(-1) / ROW.reduce((sum, kind) => sum + WIDTH[kind], 0);
  let cursor = 0;
  const teeth = ROW.map((kind) => {
    const wide = WIDTH[kind] * share;
    const place = at(cursor + wide / 2);
    cursor += wide;
    if (!opensDown) { place.y = height - place.y; place.ny = -place.ny; }
    const reach = gum + 5 + Math.abs(place.nx) * 16 + Math.abs(place.ny) * 6;
    return {
      ...place, kind, wide, deep: depth * DEPTH[kind], angle: Math.atan2(place.nx, -place.ny),
      labelX: place.x + place.nx * reach, labelY: place.y + place.ny * reach,
    };
  });
  const line = points.filter((_, i) => i % 4 === 0 || i === points.length - 1)
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${(opensDown ? y : height - y).toFixed(1)}`).join("");
  return { teeth, line, width, height, depth, gum, inner: 2 * radius - depth - 12 };
}

const n = (value) => value.toFixed(1);

function build(host, shape, opensDown) {
  const teeth = shape.teeth.map((t, slot) => {
    const turn = (t.angle * 180) / Math.PI;
    // The light comes from one side for all teeth, so its direction is turned back into each tooth.
    const lx = LIGHT.x * Math.cos(t.angle) + LIGHT.y * Math.sin(t.angle);
    const ly = -LIGHT.x * Math.sin(t.angle) + LIGHT.y * Math.cos(t.angle);
    const size = `scale(${n(t.wide * 0.97)} ${n(t.deep)})`;
    const path = SHAPE[t.kind];
    return `<g class="tooth" data-slot="${slot}" style="--i:${slot}">
      <line class="reach" x1="${n(t.x)}" y1="${n(t.y)}" x2="${n(t.labelX)}" y2="${n(t.labelY)}" stroke-width="${n(t.wide)}"/>
      <g transform="translate(${n(t.x)} ${n(t.y)}) rotate(${n(turn)})">
        <ellipse class="gap" rx="${n(t.wide * 0.22)}" ry="${n(t.deep * 0.15)}"/>
        <path class="cast" d="${path}" transform="translate(${n(-lx * 4)} ${n(-ly * 4)}) ${size}"/>
        <g class="grow">
          <path class="crown" d="${path}" transform="${size}"/>
          <path class="enamel" d="${path}" transform="translate(${n(lx * 1.9)} ${n(ly * 1.9)}) scale(${n(t.wide * 0.83)} ${n(t.deep * 0.84)})"/>
          <g class="mark"><path class="ink-crown" d="${path}" transform="${size}"/><path class="ink-light" d="${path}" transform="translate(${n(lx * 2)} ${n(ly * 2)}) scale(${n(t.wide * 0.8)} ${n(t.deep * 0.8)})"/></g>
          <path class="groove" d="${GROOVE[t.kind]}" transform="${size}"/>
          <ellipse class="gloss" cx="${n(lx * t.wide * 0.25)}" cy="${n(ly * t.deep * 0.25)}" rx="${n(t.wide * 0.1)}" ry="${n(t.deep * 0.055)}" transform="rotate(${n((Math.atan2(ly, lx) * 180) / Math.PI + 90)} ${n(lx * t.wide * 0.25)} ${n(ly * t.deep * 0.25)})"/>
        </g>
      </g>
      <text x="${n(t.labelX)}" y="${n(t.labelY + 4.5)}"></text></g>`;
  }).join("");
  const joins = shape.teeth.slice(0, -1).map((a, slot) => {
    const b = shape.teeth[slot + 1];
    return `<line class="join" data-join="${slot}" x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(b.x)}" y2="${n(b.y)}" stroke-width="${n(a.deep * 0.46)}"/>`;
  }).join("");
  const [a, b] = [shape.teeth[8], shape.teeth[9]];
  let chart = host.querySelector(".chart");
  if (!chart) {
    chart = Object.assign(document.createElement("div"), { className: "chart" });
    host.prepend(chart);
  }
  chart.innerHTML = `<svg viewBox="0 0 ${shape.width} ${n(shape.height)}" width="${shape.width}" height="${n(shape.height)}">
    <g class="gums" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path class="gum-low" pathLength="1" d="${shape.line}" stroke-width="${n(shape.gum * 2)}" transform="translate(0 4)"/>
      <path class="gum" pathLength="1" d="${shape.line}" stroke-width="${n(shape.gum * 2)}"/>
      <path class="gum-high" pathLength="1" d="${shape.line}" stroke-width="${n(shape.gum * 1.55)}" transform="translate(-1.5 -2)"/>
    </g>${joins}${teeth}
    <text class="pause" x="${n((a.labelX + b.labelX) / 2)}" y="${n((a.labelY + b.labelY) / 2 + 4)}">lunch</text></svg>`;
  host.style.height = `${shape.height}px`;
  host.style.setProperty("--inner", `${Math.floor(shape.inner)}px`);
  host.classList.toggle("opens-up", !opensDown);

  const svg = chart.firstElementChild;
  const slotOf = (event) => event.target.closest(".tooth[tabindex]")?.dataset.slot;
  svg.addEventListener("click", (event) => { const slot = slotOf(event); if (slot) host.chart.onPick(Number(slot)); });
  svg.addEventListener("keydown", (event) => {
    const slot = slotOf(event);
    if (!slot) return;
    if (event.key === "Enter" || event.key === " ") { event.preventDefault(); host.chart.onPick(Number(slot)); return; }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || host.chart.role !== "radio") return;
    event.preventDefault();
    const live = [...svg.querySelectorAll(".tooth[tabindex]")];
    const next = live[(live.indexOf(event.target.closest(".tooth")) + step + live.length) % live.length];
    next.focus();
    host.chart.onPick(Number(next.dataset.slot));
  });
  return { svg, shape, opensDown, nodes: [...svg.querySelectorAll(".tooth")], joins: [...svg.querySelectorAll(".join")] };
}

/**
 * teeth: sixteen objects { state, label, name, checked, joinsNext }.
 * States: free, offered, picked, taken, booked, fresh, empty, past, lunch, closed.
 * flow: "rise" when the chart appears, "day" when another day comes in, empty for a quick answer to a tap.
 */
export function drawArch(host, { teeth, opensDown = true, roomy = false, role = "button", groupName, onPick, flow = "" }) {
  const width = Math.floor(host.clientWidth);
  if (!width) return;
  const isNew = !host.chart || host.chart.shape.width !== width || host.chart.opensDown !== opensDown;
  if (isNew) host.chart = build(host, layout(width, opensDown, roomy), opensDown);
  const { svg, nodes, joins } = host.chart;
  Object.assign(host.chart, { onPick, role, teeth });

  if (flow === "rise") { svg.classList.add("before"); svg.getBoundingClientRect(); }
  host.dataset.flow = flow;
  svg.setAttribute("role", role === "radio" ? "radiogroup" : "group");
  svg.setAttribute("aria-label", groupName);
  const checked = teeth.findIndex((t) => t.checked);
  const entry = checked >= 0 ? checked : teeth.findIndex((t) => LIVE.includes(t.state));

  nodes.forEach((node, slot) => {
    const tooth = teeth[slot], live = LIVE.includes(tooth.state);
    node.setAttribute("class", `tooth ${tooth.state}${EMPTY.includes(tooth.state) ? " gone" : ""}`);
    node.lastElementChild.textContent = tooth.label;
    if (live) {
      node.setAttribute("role", role);
      node.setAttribute("tabindex", role === "radio" && slot !== entry ? -1 : 0);
      node.setAttribute("aria-label", tooth.name);
      node.setAttribute(role === "radio" ? "aria-checked" : "aria-pressed", Boolean(tooth.checked));
      node.removeAttribute("aria-hidden");
    } else {
      ["role", "tabindex", "aria-label", "aria-checked", "aria-pressed"].forEach((name) => node.removeAttribute(name));
      node.setAttribute("aria-hidden", "true");
    }
  });
  joins.forEach((join, slot) => join.setAttribute("class", `join ${teeth[slot].joinsNext ? `on ${teeth[slot].state}` : ""}`));
  svg.querySelector(".pause").classList.toggle("on", teeth[8].state === "lunch");
  if (flow === "rise") svg.classList.remove("before");
}

export const toothNode = (host, slot) => host.chart?.nodes[slot]?.querySelector(".crown");
export function toothPlace(host, slot) {
  const { x, y } = host.chart.shape.teeth[slot];
  return { x, y, width: host.chart.shape.width, height: host.chart.shape.height };
}

// The clinic's mark: a tooth that is also a clock. The hands show the chosen time.
export const logo = `<svg class="logo" viewBox="-.56 -.56 1.12 1.12" aria-hidden="true"><path d="${SHAPE.molar}" fill="currentColor"/><g class="hands"><path class="hour" d="M0 0V-.19"/><path class="minute" d="M0 0V-.31"/></g></svg>`;
export function setClock(slot, root = document) {
  const minutes = 540 + slot * 30;
  root.querySelectorAll(".logo").forEach((mark) => {
    mark.querySelector(".hour").style.transform = `rotate(${minutes / 2}deg)`;
    mark.querySelector(".minute").style.transform = `rotate(${minutes * 6}deg)`;
  });
}
