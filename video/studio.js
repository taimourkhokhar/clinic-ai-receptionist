// The film: what the cursor does, where the camera looks, and the words above. `?take=story` or `?take=details`.
const $ = (selector, root = document) => root.querySelector(selector);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const OUT = "cubic-bezier(.23,1,.32,1)", SOFT = "cubic-bezier(.65,0,.25,1)", BASE = 0.8445;
const app = $("#app"), camera = $(".camera"), pointer = $(".pointer"), caption = $(".caption");
let at = { x: 1100, y: 620 }, view = { x: 0, y: 0, zoom: 1 };
const inApp = (selector) => $(selector, app.contentDocument);
const all = (selector) => [...app.contentDocument.querySelectorAll(selector)];
const play = (node, frames, options) => node.animate(frames, { fill: "forwards", easing: OUT, ...options }).finished;

function say(words) {
  const old = caption.firstElementChild, fresh = document.createElement("span");
  fresh.textContent = words; fresh.style.position = "absolute"; caption.append(fresh);
  if (old) play(old, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-26px)" }], { duration: 260 }).then(() => old.remove());
  play(fresh, [{ opacity: 0, transform: "translateY(30px)" }, { opacity: 1, transform: "none" }], { duration: 520, delay: 90, fill: "both" });
}
/** Looks at a point of the page, closer or wider. */
function look(x, y, zoom, duration = 900) {
  const scale = BASE * zoom, left = Math.min(0, Math.max(1216 - 1440 * scale, 608 - x * scale)), top = Math.min(0, Math.max(684 - 810 * scale, 342 - y * scale)), to = { x: left, y: top, zoom };
  const css = (v) => `translate(${v.x}px,${v.y}px) scale(${BASE * v.zoom})`;
  const moving = play(camera, [{ transform: css(view) }, { transform: css(to) }], { duration, easing: SOFT }); view = to; return moving;
}
async function moveTo(target, duration = 620, { dx = 0.5, dy = 0.55 } = {}) {
  const box = (typeof target === "string" ? inApp(target) : target).getBoundingClientRect(), to = { x: box.left + box.width * dx, y: box.top + box.height * dy };
  await play(pointer, [{ transform: `translate(${at.x}px,${at.y}px)` }, { transform: `translate(${to.x}px,${to.y}px)` }], { duration, easing: SOFT }); at = to;
}
async function click(target, duration, where) {
  await moveTo(target, duration, where);
  play($(".press"), [{ opacity: 0.9, transform: "scale(.3)" }, { opacity: 0, transform: "scale(1.35)" }], { duration: 460 });
  play($(".pointer svg"), [{ transform: "scale(1)" }, { transform: "scale(.82)" }, { transform: "scale(1)" }], { duration: 240 });
  await sleep(90); const node = typeof target === "string" ? inApp(target) : target;
  node.dispatchEvent(new app.contentWindow.MouseEvent("click", { bubbles: true, cancelable: true })); await sleep(120);
}
async function write(words, each = 34) {
  const input = inApp("#words");
  for (let i = 1; i <= words.length; i += 1) { input.value = words.slice(0, i); input.dispatchEvent(new app.contentWindow.Event("input", { bubbles: true })); await sleep(each + (words[i - 1] === " " ? 22 : 0)); }
  await sleep(160); inApp("#say").requestSubmit();
}
const answered = async () => { await sleep(300); while (inApp("#log .dots")) await sleep(50); };
function turning(card) { const tooth = $(".sculpture", card), begin = performance.now(); const step = () => { const t = (performance.now() - begin) / 5200, frame = Math.round((Math.sin(t * Math.PI - 1.2) + 1) / 2 * 31); tooth.style.backgroundPosition = `${((frame % 8) / 7) * 100}% ${(Math.floor(frame / 8) / 3) * 100}%`; if (!card.hidden) requestAnimationFrame(step); }; step(); }
const rise = (nodes, gap = 130) => nodes.forEach((node, i) => play(node, [{ opacity: 0, transform: "translateY(44px)" }, { opacity: 1, transform: "none" }], { duration: 760, delay: 180 + i * gap, fill: "both" }));

async function open() {
  const loaded = new Promise((done) => app.addEventListener("load", done, { once: true })); app.src = "/"; await loaded;
  const style = app.contentDocument.createElement("style");
  style.textContent = 'input[name=phone]{-webkit-text-security:disc}.facts li:last-child,footer{visibility:hidden}html{scrollbar-width:none}'; app.contentDocument.head.append(style);
  await document.fonts.load('700 40px "Familjen Grotesk"'); await sleep(2600);
}
const jump = (selector) => inApp(selector).scrollIntoView();
const film = (on) => { window.filming = on; };

async function story() {
  await open(); pointer.style.transform = `translate(${at.x}px,${at.y}px)`;
  const opening = $("#opening");
  turning(opening); rise([...opening.querySelectorAll("h1 span"), $("p", opening)]); film(true);
  await sleep(2900); say("Pick a tooth, pick a time");
  await play(opening, [{ clipPath: "inset(0 0 0 0 round 0)" }, { clipPath: "inset(0 0 100% 0 round 0 0 60px 60px)" }], { duration: 850, easing: SOFT }); opening.hidden = true;

  await click(all("[data-day]")[1], 650); await sleep(850);
  await click(all('.kinds [data-kind="cleaning"]')[0], 600); await sleep(750);
  const teeth = all("#arch .tooth[tabindex]"); await click(teeth[Math.floor(teeth.length * 0.7)], 700); await sleep(1250);

  say("It answers from the clinic's own papers");
  await click('.tabs a[href="#ask"]', 600); await sleep(900); look(1130, 500, 1.32, 900);
  await click("#words", 520, { dx: 0.3 }); await write("How much is a cleaning, and when are you open on Saturday?", 30);
  await sleep(500); look(560, 480, 1.05, 700); await answered(); await sleep(500); look(330, 500, 1.36, 900); await sleep(1900); look(1130, 500, 1.32, 1000); await sleep(2500);

  say("It finds real free times and books them");
  await write("Can I come Tuesday after 3 for a cleaning?", 30);
  await answered(); await sleep(1500);
  await click(all("#log [data-day]:not(:disabled)")[0], 560); look(720, 405, 1, 700); await sleep(900);
  await click("#take", 560); await sleep(420); look(1010, 470, 1.16, 700);
  await click("#demo", 620); await sleep(380); await click("#confirm", 420); await sleep(1450); look(720, 405, 1, 800); await sleep(1750);

  say("The clinic sees the visit at once");
  await click('.tabs a[href="#ticket"]', 480); await sleep(1250); await moveTo("#pass", 700, { dx: 0.72, dy: 0.3 }); await sleep(2300);

  say("Medical questions go to a person");
  await click('.tabs a[href="#ask"]', 520); await sleep(800); look(1130, 500, 1.32, 800); await write("My gum is swollen. Which medicine should I take?", 28);
  await sleep(450); look(420, 560, 1.18, 900); await sleep(2300); look(1130, 500, 1.32, 1000); await sleep(4100); film(false);
}
async function details() {
  $("#opening").hidden = true; await open();
  const turner = () => inApp("#turner");
  jump("#visits"); await sleep(900); all('#menu [data-visit="checkup"]')[0].click(); await sleep(300); pointer.style.opacity = 0;
  say("Try a treatment on the tooth"); await sleep(700); all('#menu [data-visit="cleaning"]')[0].click(); await sleep(520);
  film(true); await sleep(2050); film(false);

  const first = inApp("#first"), root = app.contentDocument.scrollingElement, start = first.offsetTop, long = first.offsetHeight - 810;
  root.scrollTop = start + long * 0.27; await sleep(1500); say("Walk through a first visit"); await sleep(700); film(true);
  const began = performance.now(); while (performance.now() - began < 2900) { root.scrollTop = start + long * (0.27 + 0.73 * Math.min(1, (performance.now() - began) / 2300)); await new Promise(requestAnimationFrame); } film(false);

  jump("#find"); await sleep(2200); say("See when the door is open"); const hour = inApp("#hour"), set = (v) => { hour.value = v; hour.dispatchEvent(new app.contentWindow.Event("input", { bubbles: true })); };
  set(1200); await sleep(1800); film(true); await sleep(250);
  const s = performance.now(); while (performance.now() - s < 900) { set(1200 - 560 * ((performance.now() - s) / 900)); await new Promise(requestAnimationFrame); } await sleep(1000); film(false);

  const ending = $("#ending"); ending.hidden = false; turning(ending); rise([...ending.querySelectorAll("h1 span"), $("p", ending)], 260); film(true); await sleep(4900); film(false);
}
(new URLSearchParams(location.search).get("take") === "details" ? details : story)().then(() => { window.finished = true; }, (error) => { window.failed = String(error.stack ?? error); });
