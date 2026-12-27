// The same rules as the WhatsApp bot (lib/bot.js), so the screen and the bot always show the same numbers.
// tests/part8.test.js compares the two.
export const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
export const monthOf = d => d.slice(0, 7);
export const dayOf = d => Number(d.slice(8, 10));
export const monthName = m => MONTHS[Number(m.slice(5, 7)) - 1];
export const shiftMonth = (m, by) => { const n = Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7)) - 1 + by; return `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`; };
export const daysIn = m => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
export const daysBetween = (a, b) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 864e5);

const cents = n => Math.round(n * 100) / 100;
export const spentPart = x => x.kind === 'expense' ? x.amount_ils : x.kind === 'refund' ? -x.amount_ils : 0;
export const inMonth = (rows, m) => rows.filter(x => x.status === 'active' && monthOf(x.counted_on) === m);
export const spent = rows => cents(rows.reduce((a, x) => a + spentPart(x), 0));
export const income = rows => cents(rows.reduce((a, x) => a + (x.kind === 'income' ? x.amount_ils : 0), 0));
export const wallet = rows => rows.filter(x => x.status === 'active' && x.currency === 'THB')
  .reduce((a, x) => a + (x.kind === 'withdrawal' ? x.amount : x.source === 'cash' && x.kind === 'expense' ? -x.amount : 0), 0);

export function byCategory(rows) {
  const sums = new Map();
  for (const x of rows) if (x.kind === 'expense' || x.kind === 'refund') sums.set(x.category, cents((sums.get(x.category) ?? 0) + spentPart(x)));
  return [...sums].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}

// Running total of spending, one value for each day from 1 to `last`.
export function running(rows, last) {
  const days = Array(last).fill(0);
  for (const x of rows) if (dayOf(x.counted_on) <= last) days[dayOf(x.counted_on) - 1] += spentPart(x);
  let sum = 0;
  return days.map(v => cents(sum += v));
}

// Was the month recorded from its beginning? Recording that started mid-month must not look like a cheap month.
export function isWhole(rows, m) {
  const first = rows.reduce((a, x) => x.status === 'active' && x.counted_on < a ? x.counted_on : a, '9999');
  return first <= `${m}-03` && inMonth(rows, m).some(x => dayOf(x.counted_on) <= 7);
}

// An unfinished month is compared with the same days of the month before it, never with the whole month.
export function compare(rows, m, today) {
  const prev = shiftMonth(m, -1), open = m === monthOf(today), upTo = open ? dayOf(today) : 31;
  const cut = list => list.filter(x => dayOf(x.counted_on) <= upTo);
  const now = cut(inMonth(rows, m)), before = cut(inMonth(rows, prev));
  if (!isWhole(rows, prev)) return null;
  const old = new Map(byCategory(before).map(c => [c.name, c.value])), cur = new Map(byCategory(now).map(c => [c.name, c.value]));
  const changes = [...new Set([...old.keys(), ...cur.keys()])].map(name => ({ name, diff: cents((cur.get(name) ?? 0) - (old.get(name) ?? 0)) }));
  return { prev, open, upTo, diff: cents(spent(now) - spent(before)), changes: changes.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)) };
}
