// The clinic as the page shows it: visits, dentists, free times and how a time is said.
// Times are counted in half hours from 9:00, so 0 is 9:00 and 15 is 16:30.
// The same rules are in app/rules.py. The server checks every booking again, the page only offers what is possible.

export const services = {
  checkup: { name: "Check-up", length: 1, price: "$60" },
  child: { name: "Child check-up", length: 1, price: "$45" },
  cleaning: { name: "Cleaning", length: 2, price: "$95" },
  filling: { name: "Filling", length: 2, price: "from $140" },
  whitening: { name: "Whitening talk", length: 1, price: "$40" },
};

export const dentists = {
  reyes: { name: "Dr. Reyes", full: "Dr. Ayla Reyes", days: [1, 2, 3, 4, 5], does: Object.keys(services) },
  okafor: { name: "Dr. Okafor", full: "Dr. Tom Okafor", days: [2, 3, 4, 5, 6], does: ["checkup", "child", "cleaning"] },
};

// The clinic's own time and its next open days. The server sends both.
export const now = { day: "", slot: 0 };
export const openDays = [];
export function setCalendar(moment, days) {
  Object.assign(now, moment);
  openDays.splice(0, Infinity, ...days);
}

const LUNCH = [8, 9];
const SATURDAY = { from: 2, to: 9 };
const HOURS = ["twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const asDate = (day) => new Date(`${day}T12:00:00Z`);
export const weekday = (day) => asDate(day).getUTCDay();
export const weekdayName = (day) => WEEKDAYS[weekday(day)];
export const dateNumber = (day) => asDate(day).getUTCDate();
export const longDate = (day) => `${weekdayName(day)}, ${dateNumber(day)} ${MONTHS[asDate(day).getUTCMonth()]}`;
const daysUntil = (day) => Math.round((asDate(day) - asDate(now.day)) / 86400000);

export function relativeDay(day) {
  if (day === now.day) return "today";
  if (day === addDays(now.day, 1)) return "tomorrow";
  return (daysUntil(day) > 6 ? "next " : "on ") + weekdayName(day);
}

export function addDays(day, count) {
  const date = asDate(day);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function clock(slot) {
  const minutes = 540 + slot * 30;
  const hour = Math.floor(minutes / 60);
  return `${((hour + 11) % 12) + 1}:${minutes % 60 ? "30" : "00"}`;
}
export const clockFull = (slot) => `${clock(slot)} ${slot < 6 ? "AM" : "PM"}`;

export function inWords(slot) {
  const hour = HOURS[Math.floor(9 + slot / 2) % 12];
  return slot % 2 ? `half past ${hour}` : `${hour} o'clock`;
}

export function slotKind(day, slot) {
  if (weekday(day) === 0) return "closed";
  if (weekday(day) === 6) return slot >= SATURDAY.from && slot <= SATURDAY.to ? "open" : "closed";
  return LUNCH.includes(slot) ? "lunch" : "open";
}

// ---- calendar ------------------------------------------------------------

export const visitAt = (visits, day, dentist, slot) =>
  visits.find((v) => v.day === day && v.dentist === dentist && slot >= v.start && slot < v.start + v.length);

export function dentistFree(visits, day, dentist, start, length, ignoreId) {
  if (!dentists[dentist].days.includes(weekday(day))) return false;
  if (day < now.day || (day === now.day && start <= now.slot)) return false;
  for (let slot = start; slot < start + length; slot += 1) {
    if (slot > 15 || slotKind(day, slot) !== "open") return false;
    const visit = visitAt(visits, day, dentist, slot);
    if (visit && visit.id !== ignoreId) return false;
    if (visits.some((v) => v.mine && v.id !== ignoreId && v.day === day && slot >= v.start && slot < v.start + v.length)) return false;
  }
  return true;
}

export function whoIsFree(visits, day, service, wanted, start, ignoreId) {
  return Object.keys(dentists).filter((id) =>
    (wanted === "any" || wanted === id) && dentists[id].does.includes(service) &&
    dentistFree(visits, day, id, start, services[service].length, ignoreId));
}

export function freeTimes(visits, day, service, wanted = "any", ignoreId) {
  const times = [];
  for (let start = 0; start < 16; start += 1) {
    const free = whoIsFree(visits, day, service, wanted, start, ignoreId);
    if (free.length) times.push({ day, start, dentist: free[0] });
  }
  return times;
}

export function nextFree(visits, service, wanted = "any") {
  for (const day of openDays) {
    const [first] = freeTimes(visits, day, service, wanted);
    if (first) return first;
  }
  return null;
}

export const hoursUntil = (visit) =>
  daysUntil(visit.day) * 24 + (visit.start - now.slot) / 2;
