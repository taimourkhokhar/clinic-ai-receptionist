// Six icons made for this page. Each is a warm shape behind a piece of frosted glass:
// the glass shows a blurred copy of what stands behind it, like the panels of the page do.
const TOOTH = "M5 13.4c0-4.3 3.2-6.5 6.5-5.6 1.4.4 2.1.8 3.2.8s1.8-.4 3.2-.8c3.3-.9 6.5 1.3 6.5 5.6 0 3.2-1.3 5-1.9 8-.6 2.9-.9 7.6-3.1 7.6-2.2 0-1.6-6.4-4.7-6.4S12.2 29 10 29c-2.2 0-2.5-4.7-3.1-7.6-.6-3-1.9-4.8-1.9-8Z";
const TICKET = "M4 13.5a2.5 2.5 0 0 1 2.5-2.5h18a2.5 2.5 0 0 1 2.5 2.5v2.2a2.8 2.8 0 0 0 0 5.6v2.2a2.5 2.5 0 0 1-2.5 2.5h-18a2.5 2.5 0 0 1-2.5-2.5v-2.2a2.8 2.8 0 0 0 0-5.6Z";
const DRAWN = {
  time: { back: '<circle cx="22.5" cy="10" r="7.5"/>', front: "M24 19.5a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z", mark: '<g class="gem-turns"><path d="M14 19.5v-5.8"/></g><path d="M14 19.5h3.8"/>' },
  visits: { back: '<path class="gem-star" d="M24 1.5c.9 5.2 2.3 6.6 7.5 7.5-5.2.9-6.6 2.3-7.5 7.5-.9-5.2-2.3-6.6-7.5-7.5 5.2-.9 6.6-2.3 7.5-7.5Z"/>', front: TOOTH, mark: '<path d="M9 14c.2-1.7 1-2.7 2.4-2.9"/>' },
  first: { back: '<path d="M11 6.5A2.5 2.5 0 0 1 13.5 4h12A2.5 2.5 0 0 1 28 6.5v21h-17Z"/>', front: "M4 9.7c0-1.2.8-2.2 1.9-2.5l9.7-2.9c1.2-.3 2.4.6 2.4 1.8v23.3c0 1.2-1.2 2.1-2.4 1.8l-9.7-2.9A2.6 2.6 0 0 1 4 25.8Z", mark: '<path d="M14 17.2v2.2"/>', leaf: true },
  ask: { back: '<path d="M14 3.5h12.5A3.5 3.5 0 0 1 30 7v8a3.5 3.5 0 0 1-3.5 3.5H14A3.5 3.5 0 0 1 10.5 15V7A3.5 3.5 0 0 1 14 3.5Z"/>', front: "M7 10.5h14a4 4 0 0 1 4 4v7.5a4 4 0 0 1-4 4h-7.2l-4.6 3.8c-.7.5-1.6.1-1.6-.8V26H7a4 4 0 0 1-4-4v-7.5a4 4 0 0 1 4-4Z", mark: '<g class="gem-talks"><path d="M9.2 18.3h.01"/><path d="M14 18.3h.01"/><path d="M18.8 18.3h.01"/></g>' },
  ticket: { back: `<path transform="rotate(-24 16 18) translate(2 -6)" d="${TICKET}"/>`, front: TICKET, mark: '<path stroke-dasharray=".01 3.7" d="M19.5 14.8v8"/><path d="M8.5 18.5h5.5"/>' },
  find: { back: '<ellipse cx="16" cy="26" rx="12" ry="4.6"/>', front: "M16 3a9.5 9.5 0 0 1 9.5 9.5c0 6-5.6 10.6-8.3 13.8-.6.7-1.8.7-2.4 0-2.7-3.2-8.3-7.8-8.3-13.8A9.5 9.5 0 0 1 16 3Z", mark: '<circle cx="16" cy="12.5" r="3"/>' },
};

export function glassIcon(name) {
  const { back, front, mark } = DRAWN[name];
  return `<svg class="gem gem-${name}" viewBox="0 0 32 32" aria-hidden="true"><defs><clipPath id="glass-${name}"><path d="${front}"/></clipPath></defs>
    <g class="gem-back">${back}</g><g class="gem-pane"><g clip-path="url(#glass-${name})"><g class="gem-frost">${back}</g></g><path class="gem-front" d="${front}"/><g class="gem-mark">${mark}</g></g></svg>`;
}
export const glassPaint = `<svg class="hide" aria-hidden="true"><defs>
  <linearGradient id="warm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--gem-a,#ffc08f)"/><stop offset="1" stop-color="var(--gem-b,#ff4d5f)"/></linearGradient>
  <linearGradient id="pane" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".82"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient>
  <linearGradient id="edge" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></linearGradient>
  <filter id="frost" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.7"/></filter></defs></svg>`;
