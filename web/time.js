// Part 1: choose a time on the jaw chart, then book it on a sheet of glass.
import { clock, clockFull, dateNumber, dentists, inWords, longDate, nextFree, openDays, relativeDay, services, slotKind, weekdayName } from "./clinic.js";
import { drawArch, setClock, toothNode, toothPlace } from "./chart.js";
import { icon } from "./icons.js";
import { changeWords, fly, nudge, settle, turningTooth } from "./motion.js";
import { $, calm, OUT, safe, wait } from "./stage.js";
import { book, on, store, tell, timesOn } from "./store.js";

const KINDS = { checkup: ["magnifying-glass", "Check-up"], child: ["baby", "Child"], cleaning: ["sparkle", "Cleaning"], filling: ["bandaids", "Filling"], whitening: ["sun-horizon", "Whitening"] };
const unbroken = (text) => text.replace(/check-up/g, "check\u2011up").replace(/Dr\. /g, "Dr.\u00a0");

export function startTime(section) {
  const arch = $("#arch"), dock = $("#dock"), sheet = $("#sheet"), take = $("#take"), sculpture = turningTooth($("#sculpture"));
  let busy = false, requestId = "";
  $("#to-ask").innerHTML = `${icon("chat-circle-dots")}Ask a question`;
  $("#sheet-close").innerHTML = icon("x"); $("#confirm").innerHTML = `${icon("check")}<span>Confirm</span>`;
  $(".kinds", dock).innerHTML = Object.entries(KINDS).map(([id, [mark, name]]) => `<button type="button" data-kind="${id}">${icon(mark)}<span>${name}</span></button>`).join("");
  const drawDays = () => { $(".days", dock).innerHTML = `<span class="cursor"></span>${openDays.slice(0, 6).map((d) => `<button type="button" data-day="${d}"><small>${weekdayName(d).slice(0, 3)}</small><b>${dateNumber(d)}</b></button>`).join("")}`; };
  const ownVisits = (day) => store.visits.filter((v) => v.mine && v.day === day);

  function draw(flow = "") {
    const { day, service } = store, s = services[service], times = timesOn(day);
    const picked = times.find((t) => t.start === store.start), own = ownVisits(day), open = !sheet.hidden;
    const booked = !picked && own.find((v) => v.start === store.start), shown = picked ?? booked;
    if (picked) store.dentist = picked.dentist;
    const teeth = Array.from({ length: 16 }, (_, slot) => {
      const label = clock(slot), kind = slotKind(day, slot);
      if (kind !== "open") return { state: kind, label: "" };
      const visit = own.find((v) => slot >= v.start && slot < v.start + v.length);
      if (visit) return { state: "fresh", label, name: `${label}, your visit`, joinsNext: slot < visit.start + visit.length - 1 };
      if (picked && slot >= picked.start && slot < picked.start + s.length) return { state: open ? "offered" : "picked", label, name: `${clockFull(slot)}, chosen`, checked: slot === picked.start, joinsNext: !open && slot < picked.start + s.length - 1 };
      const time = times.find((t) => t.start === slot);
      return time ? { state: "free", label, name: `${clockFull(slot)}, free with ${dentists[time.dentist].name}` } : { state: "taken", label };
    });
    drawArch(arch, { teeth, flow, roomy: true, role: "radio", groupName: `Free times on ${longDate(day)}`, onPick(slot) { if (busy || !timesOn(store.day).some((t) => t.start === slot)) return; store.start = slot; close(); draw(); } });
    const next = nextFree(store.visits, service), isNext = picked && next?.day === day && next.start === picked.start;
    changeWords($("#kicker"), unbroken(booked ? "Your visit is booked" : isNext ? `Next free ${s.name.toLowerCase()}` : longDate(day)));
    changeWords($("#headline"), shown ? `${isNext ? relativeDay(day).replace(/^(on|next) /, "") : weekdayName(day)} at<br>${inWords(shown.start)}` : `${weekdayName(day)} is<br>fully booked`);
    changeWords($("#detail"), unbroken(booked ? `${services[booked.service].name} with ${dentists[booked.dentist].name}. Your code is ${booked.code}.` : picked ? `${s.length * 30} minutes, ${s.price}, with ${dentists[picked.dentist].name}` : "Try another day, or ask the front desk."));
    take.disabled = !shown;
    const label = booked ? `${icon("ticket")}<span>See your ticket</span>` : `${icon("calendar-check")}<span>Take this time</span>`;
    if (take.dataset.label !== label) { take.dataset.label = label; take.innerHTML = label; }
    dock.querySelectorAll("[data-kind]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.kind === service));
    dock.querySelectorAll("[data-day]").forEach((b, i) => { const count = timesOn(b.dataset.day).length, now = b.dataset.day === day; b.setAttribute("aria-pressed", now); b.setAttribute("aria-label", `${longDate(b.dataset.day)}, ${count} free times`); b.classList.toggle("full", !count && !now); if (now) $(".cursor", dock).style.transform = `translateX(${i * 100}%)`; });
    if (shown) setClock(shown.start);
    if (!arch.chart) return;
    const { width, height } = arch.chart.shape, at = shown ? toothPlace(arch, shown.start) : { x: width / 2, y: height * 0.55 };
    $("#lamp").style.transform = `translate(${Math.round(arch.offsetLeft + width / 2 + (at.x - width / 2) * 0.72)}px,${Math.round(height * 0.5 + (at.y - height * 0.5) * 0.72)}px)`;
    const turn = ((at.x - width / 2) / (width / 2)) * 1.15;
    if (flow === "rise") sculpture.to(turn > 0 ? -1 : 1, true);
    sculpture.to(turn);
  }

  function fitDay() { const times = timesOn(store.day); if (!times.some((t) => t.start === store.start)) store.start = times[0]?.start ?? 0; }
  function nameTheTime() { requestId = crypto.randomUUID(); $("#sheet-what").textContent = `${services[store.service].name}, ${weekdayName(store.day)} at ${clock(store.start)}`; }
  function open() {
    if (!timesOn(store.day).some((t) => t.start === store.start)) { $("#ticket").scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" }); return; }
    nameTheTime();
    $(".wrong", sheet).textContent = ""; sheet.classList.remove("done"); sheet.hidden = false; draw();
    if (!calm.matches) sheet.animate([{ opacity: 0, transform: "translate(-50%,-44%) scale(.93)" }, { opacity: 1, transform: "translate(-50%,-50%)" }], { duration: 380, easing: OUT });
    if (matchMedia("(pointer:fine)").matches) sheet.elements.name.focus({ preventScroll: true }); else sheet.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function close() { if (sheet.hidden) return; sheet.hidden = true; }

  // The server said no. The sheet moves to the nearest time that is still free, and the patient decides again.
  function sayNo(refusal) {
    const wrong = $(".wrong", sheet);
    wrong.textContent = refusal.message;
    if (!["taken", "not-possible", "expired"].includes(refusal.reason)) return;
    const near = timesOn(store.day).sort((a, b) => Math.abs(a.start - store.start) - Math.abs(b.start - store.start))[0] ?? nextFree(store.visits, store.service);
    if (!near) { close(); drawDays(); draw(); return; }
    Object.assign(store, near); nameTheTime(); drawDays(); draw();
    wrong.textContent = `${refusal.reason === "expired" ? "Your copy of the demo was a day old, so it started again." : "Someone just took this time."} The nearest free time is ${weekdayName(near.day)} at ${clock(near.start)}. Do you want it?`;
  }

  async function confirm(name, phone) {
    if (busy) return; busy = true;
    const button = $("#confirm"), { start } = store; let visit;
    button.disabled = true; $(".wrong", sheet).textContent = "";
    try { visit = await book(requestId, { name, phone }); } catch (refusal) { busy = false; sayNo(refusal); return; } finally { button.disabled = false; }
    const press = $("#confirm").getBoundingClientRect(), box = sheet.getBoundingClientRect();
    sheet.style.setProperty("--x", `${press.left + press.width / 2 - box.left}px`); sheet.style.setProperty("--y", `${press.top + press.height / 2 - box.top}px`);
    $(".stamp", sheet).innerHTML = `${icon("tooth")}<b>Booked</b><p>${safe(name)}, ${weekdayName(visit.day)} at ${clock(visit.start)}</p><strong>${visit.code}</strong>`;
    sheet.getBoundingClientRect(); sheet.classList.add("done");
    await wait(calm.matches ? 900 : 1500);
    const icon_ = $(".stamp .icon", sheet), target = toothNode(arch, start), tab = $('.tabs a[href="#ticket"]');
    const flights = [fly(icon_, target), fly(icon_, tab, { time: 820 })];
    close(); await flights[0]; draw(); settle(arch, start, visit.length); nudge(arch, start, visit.length);
    await flights[1]; busy = false; tell("landed", visit);
  }

  dock.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b || busy) return; if (b.dataset.day) store.day = b.dataset.day; if (b.dataset.kind) store.service = b.dataset.kind; close(); fitDay(); draw("day"); });
  take.addEventListener("click", open);
  $("#sheet-close").addEventListener("click", () => { close(); draw(); take.focus({ preventScroll: true }); });
  sheet.addEventListener("keydown", (e) => { if (e.key === "Escape") { close(); draw(); take.focus({ preventScroll: true }); } });
  $("#demo").addEventListener("click", () => { sheet.elements.name.value = "Mina"; sheet.elements.phone.value = "312-555-0164"; $(".wrong", sheet).textContent = ""; });
  sheet.addEventListener("submit", (e) => {
    e.preventDefault(); const name = sheet.elements.name.value.trim(), phone = sheet.elements.phone.value.replace(/\D/g, ""), wrong = $(".wrong", sheet);
    if (!name) { wrong.textContent = "Please write a first name."; sheet.elements.name.focus(); return; }
    if (phone.length < 7) { wrong.textContent = "Please write a phone number with at least 7 digits."; sheet.elements.phone.focus(); return; }
    confirm(name, phone);
  });
  on("go-choose", ({ day, start, service }) => { if (service) store.service = service; if (day) store.day = day; if (start !== undefined) store.start = start; fitDay(); close(); draw("day"); section.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" }); });
  on("changed", () => { if (busy || !sheet.hidden) return; drawDays(); fitDay(); draw("day"); });
  let width = 0; new ResizeObserver(() => { if (arch.clientWidth !== width) { width = arch.clientWidth; draw(); } }).observe(arch);
  drawDays(); fitDay(); draw("rise"); document.fonts?.ready.then(() => draw());
}
