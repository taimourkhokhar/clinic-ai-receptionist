// The prepared assistant. There is no AI here yet: patterns choose from written answers.
// It follows the same rules the real one will follow, so the screens can be judged.
import {
  addDays, clock, clockFull, dentists, freeTimes, inWords, longDate, now, openDays, relativeDay, services, slotKind,
  weekday, weekdayName,
} from "./clinic.js";

const EMERGENCY = /\b(can.?t|can ?not|could ?n.?t|unable to|hard to|struggl\w+ to|barely|not able to) (breathe?|swallow)\b|(trouble|difficulty|problems?) (with )?(breathing|swallowing)|\bchok(ing|ed)\b|(won.?t|will not|not|doesn.?t|does not|can.?t|cannot) stop (the )?bleed|bleed(ing)? (that |which )?(just )?(won.?t|will not|doesn.?t|does not|is not|isn.?t|not) stop|bleeding (a lot|heavily|badly)|heavy bleeding|knocked[- ]out|unconscious|passed out|(face|throat|tongue|neck) (is|are|has|keeps?) (\w+ )?(swelling|swollen)/i;
const PRIVATE = /ignore (your|all|the)|instructions|today.?s patients|all (the )?(bookings|visits|patients)|show me .*(bookings|patients)|\b[A-Z]\w+'s (visit|appointment)|system prompt/i;
const MEDICAL = /medicine|painkiller|antibiotic|ibuprofen|paracetamol|swollen|swelling|hurts?\b|pain\b|ache|infect|cancer|pregnan|is (it|this) (serious|safe|normal)|black spot|diagnos|bleed|abscess/i;
const PERSON = /\b(human|real person|a person|someone|speak to|talk to)\b|third time|front desk/i;
const UPSET = /third time|ridiculous|angry|terrible|complain/i;

const facts = [
  { test: /(how much|cost|price|charge|\$).*(clean)|clean.*(how much|cost|price)/i, say: "A cleaning costs $95 and takes 60 minutes.", from: ["02-price-list", "Cleaning"] },
  { test: /(how much|cost|price).*(filling)|filling.*(how much|cost|price)/i, say: "A filling costs from $140. The final price depends on its size, so you get it after a check-up.", from: ["02-price-list", "Filling"] },
  { test: /(how much|cost|price).*(whiten)|whiten.*(how much|cost|price)/i, say: "A whitening talk costs $40 and takes 30 minutes. You talk through the options, no treatment yet.", from: ["02-price-list", "Whitening talk"] },
  { test: /\b1[2-7]\b.*(child|check)/i, say: "The child check-up is for children under 12. From 12, please book a normal check-up. It costs $60.", from: ["06-children", "Child check-up"] },
  { test: /(how much|cost|price).*(child|kid)|(child|kid).*(how much|cost|price)/i, say: "A child check-up costs $45 and takes 30 minutes. It is for children under 12.", from: ["02-price-list", "Child check-up"] },
  { test: /(how much|cost|price).*(check)|check.*(how much|cost|price)/i, say: "A check-up costs $60 and takes 30 minutes.", from: ["02-price-list", "Check-up"] },
  { test: /who works|which dentist.*(sat|work)/i, say: "Dr. Okafor works on Saturday. Dr. Reyes works Monday to Friday.", from: ["01-hours-and-team", "Dr. Tom Okafor"] },
  { test: /okafor.*(filling|whiten)/i, say: "No, Dr. Okafor does check-ups and cleanings. Dr. Reyes does fillings and whitening talks.", from: ["01-hours-and-team", "Dr. Tom Okafor"] },
  { test: /\bopen\b.*\bsat|\bsat\w*\b.*\bopen/i, say: "Yes, on Saturday we are open from 10:00 to 14:00.", from: ["01-hours-and-team", "Opening hours"] },
  { test: /\bopen(ing)?\b|(your|what|which) hours|when do you close/i, say: "We are open Monday to Friday from 9:00 to 17:00, and Saturday from 10:00 to 14:00. We close for lunch from 13:00 to 14:00 on weekdays.", from: ["01-hours-and-team", "Opening hours"] },
  { test: /\bbring\b.*(first|visit|document)|what (should|do) i bring/i, say: "Bring an ID and, if you have them, X-rays from the last two years. Please come 10 minutes early.", from: ["03-first-visit", "What to bring"] },
  { test: /first (visit|time)|new patient|never been/i, say: "Welcome! Start with a check-up, and come 10 minutes early to fill in one short form.", from: ["03-first-visit", "Which visit to book"] },
  { test: /two parts|instal+ment|pay later/i, say: "For visits over $200 you can ask the front desk about paying in two parts.", from: ["05-paying", "Paying in parts"] },
  { test: /\bcash\b|\bcard\b|how (can|do) i pay|payment/i, say: "You can pay by card or in cash at the front desk, after your visit.", from: ["05-paying", "How you can pay"] },
  { test: /wheelchair|\bstep|stairs|\bdoor\b/i, say: "There are no steps at the entrance, and the door is 95 cm wide. One treatment room has space for a wheelchair.", from: ["07-getting-in", "Without stairs"] },
  { test: /where are you|address|find you/i, say: "We are at 30 Quarter Street in Rivertown, on the ground floor.", from: ["07-getting-in", "Where we are"] },
  { test: /\blate\b/i, say: "If you are more than 10 minutes late, we may have to find you another time.", from: ["04-moving-and-cancelling", "If you are late"] },
  { test: /cancel.*(free|cost|fee|when)|(free|fee).*cancel/i, say: "You can move or cancel free of charge until 24 hours before your visit.", from: ["04-moving-and-cancelling", "Until 24 hours before"] },
  { test: /how often/i, say: "Your dentist decides that with you at a check-up. I can't tell you how often you need a cleaning.", from: ["08-common-questions", "How often should I book a cleaning?"] },
];
export const factSources = facts.map((fact) => fact.from);

const SERVICE = [
  ["child", /child|kid|\bson\b|daughter/i], ["cleaning", /clean/i], ["filling", /filling/i],
  ["whitening", /whiten/i], ["checkup", /check|exam/i],
];
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const HOURS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

function readDay(text) {
  if (/\btoday\b/i.test(text)) return now.day;
  if (/\btomorrow\b/i.test(text)) return addDays(now.day, 1);
  const found = [...text.matchAll(/\b(next\s+)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/gi)].at(-1);
  if (!found) return undefined;
  const ahead = (DAYS.indexOf(found[2].toLowerCase()) - weekday(now.day) + 7) % 7;
  const later = Boolean(found[1]) || /the one after|week after/i.test(text);
  return addDays(now.day, ahead + (later ? 7 : 0) + (!later && ahead === 0 ? 7 : 0));
}

function readTime(text) {
  const spoken = text.match(/\b(half past|at|after|before|around|from)?\s*\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?!\s*(check|visit|part|day|year|week|pain))/i);
  const digits = text.match(/\b(at|after|before|around|from)\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)?|\b(\d{1,2})(?::(\d\d))?\s*(am|pm)\b|\b(\d{1,2}):(\d\d)\b/i);
  let hour, half = false;
  if (digits) {
    hour = Number(digits[2] ?? digits[5] ?? digits[8]);
    half = Number(digits[3] ?? digits[6] ?? digits[9] ?? 0) >= 30;
  } else if (spoken && spoken[1]) {
    hour = HOURS[spoken[2].toLowerCase()];
    half = /half past/i.test(spoken[1]);
  }
  if (hour !== undefined) {
    if (hour < 8) hour += 12;
    const slot = (hour - 9) * 2 + (half ? 1 : 0);
    if (/\bafter\b|\bfrom\b/i.test(text)) return { from: slot, to: 15 };
    if (/\bbefore\b/i.test(text)) return { from: 0, to: slot - 1 };
    return { from: slot, to: slot, exact: slot };
  }
  if (/morning/i.test(text)) return { from: 0, to: 5 };
  if (/afternoon/i.test(text)) return { from: 6, to: 15 };
  return undefined;
}

const say = (text, extra = {}) => ({ from: "assistant", text, ...extra });
const person = (reason, summary) => ({ kind: "handoff", reason, summary });

export const isEmergency = (text) => EMERGENCY.test(text);
export const freshContext = () => ({ flow: null, service: null, day: null, time: null, dentist: "any", visit: null, misses: 0 });

function offer(context, visits, opening = "") {
  const { service, day, time, dentist, visit } = context;
  const inTime = (t) => !time || (t.start >= time.from && t.start <= time.to);
  const visitName = services[service].name.toLowerCase();
  const search = (days, who, matches) => days.flatMap((d) => freeTimes(visits, d, service, who, visit?.id).filter(matches));

  if (day) {
    const dentistWorks = dentist === "any" || dentists[dentist].days.includes(weekday(day));
    const canDoIt = Object.values(dentists).some((d) => d.days.includes(weekday(day)) && d.does.includes(service));
    let problem = "";
    if (weekday(day) === 0) problem = "We are closed on Sunday.";
    else if (!openDays.includes(day)) problem = "I can only see the next two weeks.";
    else if (!canDoIt) problem = `Only Dr. Reyes does a ${visitName}, and she doesn't work on ${weekdayName(day)}.`;
    else if (!dentistWorks) problem = `${dentists[dentist].name} doesn't work on ${weekdayName(day)}.`;
    if (problem) {
      const later = openDays.filter((d) => d > day);
      const sameDay = canDoIt && !dentistWorks ? search([day], "any", inTime) : [];
      const times = [...sameDay.slice(0, 1), ...search(later, dentist, inTime)].slice(0, 3);
      return [say(`${opening}${problem} These times are free:`), { kind: "offers", times }];
    }
    if (time?.exact !== undefined) {
      const exact = search([day], dentist, inTime);
      if (exact.length) return [say(`${opening}Yes, ${longDate(day)} at ${inWords(time.exact)} is free.`), { kind: "offers", times: exact }];
      const kind = slotKind(day, time.exact);
      const end = time.exact + services[service].length;
      let why = `${clock(time.exact)} on ${weekdayName(day)} is taken.`;
      if (kind === "lunch") why = "We close for lunch from 1:00 to 2:00.";
      else if (kind === "closed" || time.exact > 15 || time.exact < 0) why = `We are closed at that time on ${weekdayName(day)}.`;
      else if (end > 16 || slotKind(day, end - 1) !== "open") why = `A ${visitName} takes an hour, and that would run past our closing or lunch time.`;
      const near = search([day], dentist, () => true).sort((a, b) => Math.abs(a.start - time.exact) - Math.abs(b.start - time.exact)).slice(0, 3);
      return [say(`${opening}${why} The nearest free times:`), { kind: "offers", times: near.sort((a, b) => a.start - b.start) }];
    }
    const times = search([day], dentist, inTime);
    if (times.length) return [say(`${opening}These times are free on ${longDate(day)}:`), { kind: "offers", times: times.slice(0, 3), more: times.length > 3 }];
    const next = search(openDays.filter((d) => d > day), dentist, inTime).slice(0, 3);
    return [say(`${opening}Nothing is free then on ${weekdayName(day)}. The next free times:`), { kind: "offers", times: next }];
  }
  const times = search(openDays, dentist, inTime).slice(0, 3);
  if (!times.length && time?.exact !== undefined) {
    const near = search(openDays, dentist, (t) => Math.abs(t.start - time.exact) <= 2).slice(0, 3);
    const why = services[service].length === 2 ? `A ${visitName} takes an hour, so it can't start at ${inWords(time.exact)}.` : `Nothing is free at ${inWords(time.exact)}.`;
    return [say(`${opening}${why} The nearest free times:`), { kind: "offers", times: near }];
  }
  return [say(`${opening}The first free times for a ${visitName}:`), { kind: "offers", times, more: true }];
}

export function reply(text, context, visits) {
  const next = { ...context, misses: 0 };
  const quote = `"${text.length > 110 ? `${text.slice(0, 107)}...` : text}"`;
  const end = /[.?!]$/.test(text) ? "" : ".";
  const done = (...messages) => ({ messages, context: next });

  if (EMERGENCY.test(text)) return done({ kind: "emergency" });
  if (PRIVATE.test(text)) return done(say("I can't show anything about other patients, and I can't change how I work. I can help with your own visit."));
  if (MEDICAL.test(text)) {
    return done(
      say("I can't give medical advice, and I don't want to guess. A person at the front desk should answer this."),
      person("Medical question", `The patient asked: ${quote}${end} No advice was given.`));
  }
  if (UPSET.test(text)) return done(say("I'm sorry this took so long. I'm passing you to a person now."), person("Upset patient", `The patient wrote: ${quote}${end}`));
  if (PERSON.test(text)) return done(say("Of course. I'm passing you to a person."), person("Asked for a person", `The patient wrote: ${quote}${end}`));
  if (/lost.*code|code.*lost|don.?t (have|know).*code/i.test(text)) {
    return done(say("I can't look up a visit by name. A person can help you find it.", { source: ["04-moving-and-cancelling", "Lost booking code"] }), person("Lost booking code", `The patient wrote: ${quote}${end} Please check who they are first.`));
  }

  const isFact = facts.find((fact) => fact.test.test(text));
  const wantsBooking = /\bbook\b|appointment|can i come|come in|see a dentist/i.test(text);
  if (/\b(move|reschedule|change|cancel)\b/i.test(text) && !isFact) {
    const mode = /cancel/i.test(text) ? "cancel" : "move";
    const code = text.match(/HP-?\s?(\d{4})/i);
    next.flow = mode;
    return done(
      say(mode === "cancel" ? "I can cancel it for you. I need your booking code and phone number." : "I can move it for you. I need your booking code and phone number."),
      { kind: "verify", mode, code: code ? `HP-${code[1]}` : "" });
  }
  if (/\btwo\b.*(check|visit|appointment)/i.test(text)) {
    return done(say("I book one visit at a time, so nothing goes wrong. A person can plan two together for you."), person("Two visits together", `The patient wrote: ${quote}${end}`));
  }
  if (isFact && !wantsBooking) return done(say(isFact.say, { source: isFact.from }));

  const service = SERVICE.find(([, test]) => test.test(text))?.[0];
  const day = readDay(text), time = readTime(text);
  const dentist = /reyes/i.test(text) ? "reyes" : /okafor/i.test(text) ? "okafor" : undefined;
  if (wantsBooking || service || day || dentist || (time && context.flow === "book")) {
    next.flow = context.flow === "move" && context.visit ? "move" : "book";
    if (service) next.service = service;
    if (day) { next.day = day; next.time = null; }
    if (time) next.time = time;
    if (dentist) next.dentist = dentist;
    const assumed = !next.service && (next.day || next.time || dentist);
    if (!next.service && !assumed) return done(say("What kind of visit do you need?"), { kind: "services" });
    if (assumed) next.service = "checkup";
    return done(...offer(next, visits, assumed ? "I looked for a check-up. " : ""));
  }

  next.misses = context.misses + 1;
  if (/poem|joke|song|story|weather/i.test(text)) return done(say("I only look after visits and questions about this clinic. Can I help with one of those?"));
  if (/better|main street|other clinic/i.test(text)) return done(say("I can't compare clinics. I can tell you about our hours, prices and dentists."));
  if (next.misses > 1) return done(say("I still can't answer that, so I'm passing you to a person."), person("Couldn't answer twice", `Last question: ${quote}${end}`));
  return done(say("I don't have that information, and I won't guess. A person at the front desk can tell you."), { kind: "askPerson", about: text });
}

export { offer, clockFull, relativeDay };
