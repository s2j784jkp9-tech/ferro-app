export const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

let counter = 0;
export const uid = () => Date.now().toString(36) + (counter++).toString(36) + Math.random().toString(36).slice(2, 8);

/** 32 -> "32", 28.75 -> "28.75", 22.5 -> "22.5" */
export const num = (n: number) => String(Math.round(n * 100) / 100);

export const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

/** 2052 -> "34:12", 5985 -> "1:39:45" */
export const time = (sec: number) => {
  const s = Math.round(sec), h = Math.floor(s / 3600);
  return h ? `${h}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : clock(s);
};

export const minutes = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const midnight = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
export const daysAgo = (t: number, now = Date.now()) => Math.round((midnight(now) - midnight(t)) / 86400000);

export const dayLabel = (t: number, now = Date.now()) => {
  const n = daysAgo(t, now);
  const d = new Date(t);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n > 1 && n < 7) return DAYS[d.getDay()];
  const year = d.getFullYear() === new Date(now).getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}${year}`;
};
export const longDate = (t: number) => { const d = new Date(t); return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const monthLabel = (t: number) => { const d = new Date(t); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
