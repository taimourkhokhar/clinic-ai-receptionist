// Part 3: the assistant answers from the clinic's own papers. You see it look, find the page, or pass you to a person.
import { freshContext, isEmergency, offer, reply } from "./assistant.js";
import { clock, clockFull, dateNumber, dentists, hoursUntil, inWords, longDate, services, weekdayName } from "./clinic.js";
import { documents } from "./documents.js";
import { icon } from "./icons.js";
import { $, calm, safe, wait } from "./stage.js";
import { cancel, chat, find, load, move, on, store, tell } from "./store.js";

const MARKS = { "01-hours-and-team": "clock", "02-price-list": "currency-dollar", "03-first-visit": "hand-heart", "04-moving-and-cancelling": "calendar-check", "05-paying": "ticket", "06-children": "baby", "07-getting-in": "map-pin", "08-common-questions": "chat-circle-dots" };
const unbroken = (text) => safe(text).replace(/(check|Check|X)-(up|ray)/g, "$1\u2011$2");
const KINDS = { checkup: "magnifying-glass", child: "baby", cleaning: "sparkle", filling: "bandaids", whitening: "sun-horizon" };

export function startAsk() {
  const library = $("#library"), log = $("#log"), input = $("#words");
  $(".send").innerHTML = icon("paper-plane-right"); $(".desk-plate>span").innerHTML = icon("phone-call");
  $(".fan").innerHTML = Object.entries(documents).map(([id, d], k) => `<article class="paper" data-paper="${id}" style="--k:${k}">${icon(MARKS[id])}<b>${d.title}</b><p></p></article>`).join("");
  const papers = [...library.querySelectorAll(".paper")];
  let context = freshContext(), turn = 0, moving = null, started = false;

  const add = (html, kind = "bot") => { const item = document.createElement("div"); item.className = `item ${kind}`; item.innerHTML = html; log.append(item);
    const behavior = calm.matches ? "auto" : "smooth";
    // On a phone the answer can land below the screen, so the page moves with it.
    if (started && innerWidth <= 860) item.scrollIntoView({ block: "nearest", behavior }); else log.scrollTo({ top: log.scrollHeight, behavior });
    return item;
  };
  const freeze = () => log.querySelectorAll("button:not(:disabled),input:not(:disabled)").forEach((b) => { b.disabled = true; });
  const chips = (list) => `<div class="chips">${list.map(([label, data, mark]) => `<button type="button" ${data}>${mark ? icon(mark) : ""}${label}</button>`).join("")}</div>`;
  const putBack = () => { library.classList.remove("reading", "passing", "with-person"); papers.forEach((p) => p.classList.remove("scan", "found")); };

  async function look(source, mine, quick) {
    putBack(); library.classList.add("thinking");
    const at = source ? papers.findIndex((p) => p.dataset.paper === source[0]) : -1;
    if (!calm.matches && !quick) for (let i = 0; i < papers.length; i += 1) { if (mine !== turn) return; papers.forEach((p, k) => p.classList.toggle("scan", k === i)); await wait(source && i === at ? 210 : 78); if (i === at) break; }
    papers.forEach((p) => p.classList.remove("scan"));
    if (at >= 0) { const page = documents[source[0]].sections.find((s) => s.heading === source[1]); papers[at].querySelector("p").innerHTML = `<mark>${unbroken(page.text)}</mark>`; papers[at].classList.add("found"); library.classList.add("reading"); await wait(calm.matches ? 0 : 420); }
    library.classList.remove("thinking");
  }

  async function pass({ reason, summary }, mine) {
    putBack(); await wait(120); library.classList.add("passing");
    add(`<p><b>Why:</b> ${safe(reason)}<br><b>Nadia sees:</b> ${unbroken(summary)}</p>`);
    await wait(calm.matches ? 100 : 1050); library.classList.add("with-person");
    await wait(calm.matches ? 300 : 1900); if (mine !== turn) return;
    const words = { "Medical question": "Hello, this is Nadia. Thank you for telling us. I would like to call you about this. Is the number on your ticket the right one?", "Late cancel": "Hello, this is Nadia. I see your visit. I'll talk to the dentist and write back here.", "Late move": "Hello, this is Nadia. I see your visit. Let me look for another time and write back here." }[reason] ?? "Hello, this is Nadia. I've read your message, and I'll write back here in a moment.";
    add(`<b>${icon("phone-call")}Nadia, front desk</b><p>${words}</p>`, "human");
  }

  const show = {
    offers({ times, service }) { if (service) context.service = service; add(chips(times.map((t) => [`${weekdayName(t.day).slice(0, 3)} ${dateNumber(t.day)}, ${clock(t.start)}<small>${dentists[t.dentist].name}</small>`, `data-day="${t.day}" data-start="${t.start}" data-dentist="${t.dentist}" aria-label="${longDate(t.day)}, ${clockFull(t.start)}, ${dentists[t.dentist].name}"`, "clock"])), "list"); },
    services() { add(chips(Object.entries(services).map(([id, s]) => [`${s.name}<small>${s.price}</small>`, `data-say="${s.name}"`, KINDS[id]])), "list"); },
    verify({ mode, code }) { const item = add(`<form class="find" novalidate><label>Booking code<input name="code" value="${safe(code || store.booked?.code || "")}" placeholder="HP-0000" autocomplete="off"></label><label>Phone number<input name="phone" inputmode="tel" value="${store.booked ? safe(store.booked.phone) : ""}" placeholder="312-555-0100" autocomplete="off"></label><p class="wrong" role="alert" style="color:#ffc4b8"></p><div class="chips"><button>${icon("magnifying-glass")}Find my visit</button><button type="button" data-demo>${icon("ticket")}Use the demo visit</button></div></form>`); item.dataset.mode = mode; },
    askPerson() { add(chips([["Yes, ask Nadia", 'data-person=""', "phone-call"], ["No, thanks", 'data-no=""', "x"]]), "list"); },
    emergency() { add('<h3>Call your local emergency number now if someone:</h3><ul><li>can\'t breathe or swallow well</li><li>has bleeding that doesn\'t stop</li><li>has a serious injury to the face or head</li></ul><p>I am an automated assistant and can\'t help in an emergency.</p>', "urgent"); },
  };

  /** The papers keep glancing past until the AI answers. Then the right one comes forward. */
  async function askAi(words, mine) {
    putBack(); library.classList.add("thinking");
    const dots = add("<i></i><i></i><i></i>", "bot dots");
    let messages;
    const answer = chat(words, moving).then((said) => { messages = said.messages; }, async (refusal) => {
      messages = [{ text: refusal.message }, ...(refusal.reason === "chat-limit" ? [] : [{ kind: "askPerson" }])];
      if (refusal.reason === "expired") { messages = [{ text: "Your copy of the demo was a day old, so it started again. Please ask me once more." }]; await load().catch(() => {}); tell("changed"); tell("ticket"); }
    });
    for (let i = 0; !messages && mine === turn; i += 1) {
      if (!calm.matches) papers.forEach((p, k) => p.classList.toggle("scan", k === i % papers.length));
      await Promise.race([answer, wait(130)]);
    }
    dots.remove(); if (mine !== turn) return;
    papers.forEach((p) => p.classList.remove("scan"));
    await run(messages, mine, true);
  }

  async function run(messages, mine, quick = false) {
    const source = messages.find((m) => m.source)?.source;
    if (messages[0].kind === "emergency") { putBack(); show.emergency(); return; }
    const dots = add("<i></i><i></i><i></i>", "bot dots");
    await look(source, mine, quick); dots.remove(); if (mine !== turn) return;
    for (const m of messages) {
      if (m.kind === "handoff") { await pass(m, mine); return; }
      if (m.kind) show[m.kind](m); else add(`<p>${unbroken(m.text)}</p>${m.source ? `<span class="from">${icon("file-text")}From: ${documents[m.source[0]].title}</span>` : ""}`);
    }
  }
  function say(words) { started = true; const mine = ++turn; freeze(); add(`<p>${safe(words)}</p>`, "me");
    if (store.ai && !isEmergency(words)) { askAi(words, mine); return; }
    const answer = reply(words, context, store.visits); context = answer.context; if (context.flow !== "move") moving = null; run(answer.messages, mine); }
  const tellMe = (text, source) => run([{ text, source }], ++turn);

  /** Says "done" only after the server has saved the change. */
  async function change(saving, done) {
    let words = done;
    try { await saving; } catch (refusal) { words = `${refusal.message} Nothing has changed.`; }
    tellMe(words); tell("changed"); tell("ticket");
  }

  async function findVisit(form) {
    const code = form.elements.code.value.trim().toUpperCase(), phone = form.elements.phone.value.trim(), mode = form.closest(".item").dataset.mode;
    const buttons = form.querySelectorAll("button"); let visit;
    buttons.forEach((b) => { b.disabled = true; });
    try { visit = await find(code, phone); } catch (refusal) { buttons.forEach((b) => { b.disabled = false; }); $(".wrong", form).textContent = refusal.message; return; }
    freeze(); const name = services[visit.service].name.toLowerCase(), mine = ++turn;
    if (hoursUntil(visit) < 24) { run([{ text: `Your ${name} is on ${longDate(visit.day)} at ${inWords(visit.start)}. That is less than 24 hours away, so a person decides.`, source: ["04-moving-and-cancelling", "Less than 24 hours before"] }, { kind: "handoff", reason: mode === "cancel" ? "Late cancel" : "Late move", summary: `Visit ${visit.code}, ${longDate(visit.day)}, ${clockFull(visit.start)}.` }], mine); return; }
    if (mode === "cancel") { moving = visit; run([{ text: `Cancel your ${name} on ${longDate(visit.day)} at ${inWords(visit.start)}? You pay nothing.` }], mine).then(() => add(chips([["Yes, cancel it", 'data-cancel=""', "check"], ["Keep it", 'data-no=""', "x"]]), "list")); return; }
    moving = visit; context = { ...freshContext(), flow: "move", visit: { ...visit }, service: visit.service };
    const [first, ...rest] = offer(context, store.visits.filter((v) => v.id !== visit.id)); first.text = `I found it: ${name} on ${longDate(visit.day)} at ${inWords(visit.start)}. Pick a new time, or tell me another day:`; run([first, ...rest], mine);
  }

  $("#ask .chat").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || b.disabled) return; const d = b.dataset;
    if (d.say) say(d.say);
    if (d.day) {
      freeze(); const start = Number(d.start);
      if (moving) { const visit = moving; add(`<p>${longDate(d.day)}, ${clockFull(start)}</p>`, "me"); moving = null; context = freshContext(); change(move(visit, { day: d.day, start, dentist: d.dentist }), `Done. Your visit is now on ${longDate(d.day)} at ${inWords(start)}. Your code is still ${visit.code}.`); }
      else tell("go-choose", { day: d.day, start, service: context.service ?? store.service });
    }
    if ("person" in d) { freeze(); const mine = ++turn; pass({ reason: "Asked for a person", summary: "The papers had no answer to the question." }, mine); }
    if ("no" in d) { freeze(); moving = null; context = freshContext(); tellMe("All right. Is there something else?"); }
    if ("cancel" in d) { const visit = moving; freeze(); moving = null; context = freshContext(); change(cancel(visit), "Your visit is cancelled. You pay nothing."); }
    if ("demo" in d) { const f = b.closest("form"); f.elements.code.value = "HP-2741"; f.elements.phone.value = "312-555-0177"; findVisit(f); }
  });
  log.addEventListener("submit", (e) => { e.preventDefault(); findVisit(e.target); });
  $("#say").addEventListener("submit", (e) => { e.preventDefault(); const words = input.value.trim(); if (!words) return; input.value = ""; library.classList.remove("listening"); say(words); });
  input.addEventListener("input", () => library.classList.toggle("listening", input.value.length > 0));
  on("ask", say);
  if (store.ai) $(".chat>.tiny").textContent += " This demo uses Google Gemini, and Google may read the messages. Please don't write real personal or health details.";
  else $("#ask header p").textContent = "This demo shows prepared answers here, without the live AI. Hard questions go to Nadia.";
  add(`<p>Hi, I'm the clinic's ${store.ai ? "AI " : ""}assistant. I answer from the clinic's own papers, and I can find, move or cancel a visit.</p>`);
  add(chips([["What should I bring?", 'data-say="What should I bring the first time?"', "file-text"], ["My gum is swollen", 'data-say="My gum is swollen, which medicine should I take?"', "hand-heart"], ["A cleaning after 3?", 'data-say="Can I come Tuesday after 3 for a cleaning?"', "clock"], ["Is there parking?", 'data-say="Is there parking?"', "map-pin"], ["Move my visit", 'data-say="I want to move my visit"', "calendar-check"]]), "list");
}
