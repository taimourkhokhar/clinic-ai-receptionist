import { logo } from "./chart.js";
import { $, calm } from "./stage.js";
import { startAsk } from "./ask.js";
import { startFind } from "./find.js";
import { startFirst } from "./first.js";
import { startNav } from "./nav.js";
import { startTicket } from "./ticket.js";
import { isOld, load, tell } from "./store.js";
import { startTime } from "./time.js";
import { startVisits } from "./visits.js";

document.querySelectorAll(".sign").forEach((sign) => { sign.innerHTML = logo; });
$("#to-ask").addEventListener("click", (e) => { e.preventDefault(); $("#ask").scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" }); });

startNav();
const slow = setTimeout(() => { $("#headline").textContent = "Opening the calendar"; }, 700);
try { await load(); } catch (refusal) {
  $("#headline").textContent = "The calendar is closed"; $("#detail").textContent = refusal.message;
  $("#take").textContent = "Try again"; $("#take").addEventListener("click", () => location.reload());
  throw refusal;
} finally { clearTimeout(slow); }
startTime($("#time")); startVisits($("#visits")); startFirst($("#first")); startAsk(); startTicket($("#ticket")); startFind($("#find"));

// Parts settle into place the first time they come into view. Without this script they are simply there.
document.querySelectorAll(".part:not(#time)").forEach((s) => { s.classList.add("rises"); new IntersectionObserver(([entry], watcher) => { if (entry.isIntersecting) { s.classList.add("here"); watcher.disconnect(); } }, { threshold: 0.12 }).observe(s); });
// Someone comes back to a page that was open for a while: show the calendar as it is now.
document.addEventListener("visibilitychange", () => { if (!document.hidden && isOld()) load().then(() => { tell("changed"); tell("ticket"); }, () => {}); });
// The sheen on the glass follows the pointer.
if (matchMedia("(hover:hover)").matches && !calm.matches) document.addEventListener("pointermove", (e) => { const glass = e.target.closest?.(".glass,.pass"); if (!glass) return; const b = glass.getBoundingClientRect(); glass.style.setProperty("--mx", `${Math.round(e.clientX - b.left)}px`); glass.style.setProperty("--my", `${Math.round(e.clientY - b.top)}px`); }, { passive: true });
