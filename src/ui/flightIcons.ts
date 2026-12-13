// Original small silhouettes for the flight deck, drawn on a common 32px grid.
const icons={
 demo:'<path d="m6 4 22 22-5 5L2 9z" fill="#ff974e"/><path fill="#fff6bb" d="M4 12 16 1l10 8-7 7-4-3-6 6z"/><path d="m5 25-3 4m11-5-1 6M26 14l4-2" stroke="#fff" />',
 tractor:'<path fill="#c6fdff" d="m9 12-6 17h26l-6-17Z"/><ellipse cx="16" cy="12" rx="14" ry="6" fill="#ffaf6a"/><path fill="#9eeaff" d="M7 11a9 9 0 0 1 18 0Q17 16 7 11Z"/><path fill="#ffe169" d="m16 17 2 4 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1Z" stroke-width="1.4"/>',
 wormhole:'<path fill="#ffffff" d="M3 7h4c8 0 11 13 16 13v-4l7 7-7 7v-4C12 26 12 13 6 13H3Z"/><path fill="#ffee89" d="M3 21h4C14 21 14 7 23 7V3l7 7-7 7v-4C17 13 18 27 6 27H3Z"/>',
 hint:'<path fill="#ffce32" d="M11 23C11 19 5 18 5 12a11 11 0 1 1 22 0c0 6-6 7-6 11Z"/><path fill="#fff" d="M11 23H21L20 28L16 30L12 28Z"/><path d="M10 12Q10 7 15 7" stroke="white" fill="none" stroke-width="3"/>',
 guide:'<path fill="#fff" d="M2 6Q10 3 16 8Q22 3 30 6V27Q23 24 16 29Q9 24 2 27Z"/><path d="M16 8V28M7 12L11 13M7 17L11 18M21 13L25 12M21 18L25 17" fill="none"/>',
 missions:'<path fill="none" stroke="#fff" stroke-dasharray="2 4" stroke-width="3" d="M5 24L15 7L26 22"/><circle cx="6" cy="24" r="5" fill="#adfdfc"/><circle cx="26" cy="22" r="5" fill="#ff93a5"/><path fill="#ffda37" d="M15 1L18 5L23 6L19 10L20 15L15 13L10 15L11 10L7 6L12 5Z"/>',
 restart:'<path fill="#fff" d="M7 8A13 13 0 1 1 5 24L9 20A8 8 0 1 0 11 12L16 17H2V3Z"/>',
 supplies:'<rect x="3" y="8" width="26" height="21" rx="5" fill="#ffad48"/><path fill="#fff3bb" d="M11 8V4H21V8H25V3Q25 1 22 1H10Q7 1 7 4V8Z"/><path d="M3 17H29"/><rect x="12" y="14" width="8" height="7" rx="2" fill="#fff"/>'
};
export const flightIcon=(id:keyof typeof icons)=>`<svg aria-hidden="true" viewBox="0 0 32 32" stroke="#26235c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${icons[id]}</svg>`;
