// Part 4: the ticket you keep, and the same visit on the clinic's board.
import { drawArch, nudge } from "./board.js";
import { clock, dentists, longDate, services, slotKind, visitAt, weekday, weekdayName, inWords } from "./clinic.js";
import { icon } from "./icons.js";
import { $, calm, clamp, safe } from "./stage.js";
import { on, store, tell } from "./store.js";

export function startTicket(section) {
  const pass = $("#pass"); let chosen = null;
  function ticket(fresh = false) {
    const v = store.booked;
    $("#ticket-title").textContent = v ? "Your visit" : "Your ticket waits here";
    $("#ticket-text").textContent = v ? "Keep the code. You need it to move or cancel." : "Take a time, and the ticket and the clinic's board fill in at the same moment.";
    pass.className = `pass ${v ? "" : "empty"}`;
    pass.innerHTML = v ? `<div class="main-half"><p>Half Past Dental</p><h3>${weekdayName(v.day)},<br>${inWords(v.start)}</h3><dl><div><dt>Visit</dt><dd>${services[v.service].name}</dd></div><div><dt>With</dt><dd>${dentists[v.dentist].name}</dd></div><div><dt>Name</dt><dd>${safe(v.name)}</dd></div><div><dt>Price</dt><dd>${services[v.service].price}</dd></div></dl></div><div class="stub"><div class="mini"></div><span class="code">${v.code}</span></div>`
      : `<div class="main-half"><p>Half Past Dental</p><h3>No visit yet</h3><button type="button" class="go" data-go>${icon("calendar-check")}Choose a time</button></div><div class="stub"><div class="mini"></div><span class="code">HP</span></div>`;
    if (fresh) { void pass.offsetWidth; pass.classList.add("new"); }
    $("#steps").innerHTML = [["calendar-check", "Booked", v ? "Saved in the clinic's calendar" : "After you confirm"], ["paper-plane-right", "Reminder", "The day before, by message"], ["tooth", "Your visit", v ? `${longDate(v.day)}, ${clock(v.start)}` : "Come 10 minutes early"]].map(([mark, title, text], i) => `<li class="${v && i === 0 ? "on" : ""}">${icon(mark)}<b>${title}</b>${text}</li>`).join("");
  }
  function board(flow = "") {
    const day = store.booked?.day ?? store.day, mine = store.booked;
    $("#board-day").textContent = longDate(day);
    for (const [host, id, opensDown] of [["#upper", "reyes", true], ["#lower", "okafor", false]]) {
      const works = dentists[id].days.includes(weekday(day));
      const teeth = Array.from({ length: 16 }, (_, slot) => {
        const label = clock(slot); if (!works || slotKind(day, slot) !== "open") return { state: works ? slotKind(day, slot) : "closed", label: "" };
        const visit = visitAt(store.visits, day, id, slot); if (!visit) return { state: "empty", label };
        const now = visit === (chosen ?? mine); return { state: now ? "picked" : visit === mine ? "fresh" : "booked", label, checked: now, joinsNext: slot < visit.start + visit.length - 1, name: `${label}, ${safe(visit.name)}, ${services[visit.service].name}` };
      });
      const count = store.visits.filter((v) => v.day === day && v.dentist === id).length;
      $(`${host} small`).textContent = works ? `${count} ${count === 1 ? "visit" : "visits"}` : "is off today";
      drawArch($(host), { teeth, flow, opensDown, groupName: `${dentists[id].name}, ${longDate(day)}`, onPick(slot) { const v = visitAt(store.visits, day, id, slot); chosen = v === chosen ? null : v; board(); } });
    }
    const v = chosen && store.visits.includes(chosen) ? chosen : mine;
    $("#middle").innerHTML = v ? `<span><b>${safe(v.name)}</b>, ${services[v.service].name.toLowerCase()}<br>${clock(v.start)} to ${clock(v.start + v.length)}, ${dentists[v.dentist].name}</span>` : "<span>Blue is booked, white is free.<br>Pick a blue tooth to see the visit.</span>";
  }
  section.addEventListener("click", (e) => { if (e.target.closest("[data-go]")) tell("go-choose", {}); });
  // The ticket leans toward the pointer like a card in the hand.
  pass.addEventListener("pointermove", (e) => { if (calm.matches || e.pointerType === "touch") return; const b = pass.getBoundingClientRect(), x = clamp((e.clientX - b.left) / b.width, 0, 1) - 0.5, y = clamp((e.clientY - b.top) / b.height, 0, 1) - 0.5; pass.classList.remove("new"); pass.style.transform = `rotateY(${(x * 13).toFixed(1)}deg) rotateX(${(-y * 11).toFixed(1)}deg)`; });
  pass.addEventListener("pointerleave", () => { pass.style.transform = ""; });
  let waiting = false, seen = false;
  const arrive = () => { waiting = false; ticket(true); chosen = null; board(); const v = store.booked; if (v) nudge($(v.dentist === "reyes" ? "#upper" : "#lower"), v.start, v.length); };
  new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; if (seen && waiting) setTimeout(arrive, 250); }, { threshold: 0.25 }).observe(section);
  on("landed", () => { if (seen) arrive(); else waiting = true; });
  on("ticket", () => { ticket(); chosen = null; board(); });
  let width = 0; new ResizeObserver(() => { const w = $("#upper").clientWidth; if (w !== width) { width = w; board(); } }).observe(section);
  ticket(); board();
}
