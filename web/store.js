// The page's copy of the clinic's calendar. The server decides, the page asks and shows.
import { freeTimes, nextFree, setCalendar } from "./clinic.js";

export const store = { ai: false, visits: [], day: "", service: "checkup", start: 0, dentist: "reyes", booked: null };
const listeners = {};
export const on = (name, listener) => { (listeners[name] ??= []).push(listener); };
export const tell = (name, detail) => (listeners[name] ?? []).forEach((listener) => listener(detail));
export const timesOn = (day, service = store.service, ignore) => freeTimes(store.visits, day, service, "any", ignore);

/** Why the server said no. `reason` is for the page, `message` is for the patient. */
export class Refused extends Error {
  constructor(reason, message) { super(message); this.reason = reason; }
}
const OFFLINE = "I can't reach the clinic's calendar right now. Please try again.";

async function ask(path, body, patience = 20000) {
  let answer;
  try {
    // A busy host says 429 without a word of ours, before the app has seen the request. Then it is safe to ask again.
    for (let i = 0; i < 4; i += 1) {
      answer = await fetch(`/api/${path}`, {
        signal: AbortSignal.timeout(patience),
        ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      if (answer.status !== 429 || (await answer.clone().json().catch(() => ({}))).reason) break;
      await new Promise((done) => { setTimeout(done, 600 * (i + 1)); });
    }
  } catch { throw new Refused("offline", OFFLINE); }
  if (answer.status === 204) return null;
  const said = await answer.json().catch(() => ({}));
  if (answer.ok) return said;
  throw new Refused(said.reason ?? (answer.status === 422 ? "details" : "offline"), said.message ?? (answer.status === 422 ? "Please check the name and the phone number." : OFFLINE));
}

let loadedAt = 0;
export async function load() {
  const { now, days, visits, ai } = await ask("calendar");
  store.ai = ai;
  setCalendar(now, days);
  store.visits = visits;
  store.booked = visits.findLast((visit) => visit.mine) ?? null;
  loadedAt = Date.now();
  document.body.classList.toggle("has-visit", Boolean(store.booked));
  if (!days.includes(store.day)) Object.assign(store, nextFree(visits, store.service) ?? { day: days[0], start: 0 });
}
export const isOld = () => Date.now() - loadedAt > 60000;

/** Asks for a change and then reads the calendar again, also after a no: the no often means the calendar has changed. */
async function change(path, body) {
  try { return await ask(path, body); } finally { await load().catch(() => {}); }
}
const proof = ({ code, phone }) => ({ code, phone });

/** One message to the AI. The server looks after emergencies, private details and limits. */
export const chat = (text, moving) => ask("chat", { text, moving: moving?.id ?? null }, 45000);

export const find = (code, phone) => ask("visits/find", { code, phone });
export const book = (requestId, details) =>
  change("visits", { request_id: requestId, day: store.day, start: store.start, service: store.service, dentist: store.dentist, ...details });
export const move = (visit, { day, start, dentist }) => change("visits/move", { ...proof(visit), day, start, dentist });
export const cancel = (visit) => change("visits/cancel", proof(visit));
