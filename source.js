// Sign-in with the bot's one-time code, and the household's data. Nothing but the session is kept on the device.
import { SERVER, PUBLIC_KEY } from './config.js';
const KEY = 'home-budget-session', COPY = 'studio-copy', HOME = 'home-copy';
let mem = null; // used when the browser blocks storage
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return mem; } };
const write = s => { mem = s; try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else { localStorage.removeItem(KEY); localStorage.removeItem(COPY); localStorage.removeItem(HOME); } } catch { /* this visit only */ } };
const keep = r => write({ access: r.access_token, refresh: r.refresh_token, until: Date.now() + r.expires_in * 1000 });
const LIMIT = () => AbortSignal.timeout?.(20000); // a server that never answers must not hold the page
const auth = (path, body, token) => fetch(`${SERVER}/auth/v1/${path}`, { method: 'POST', cache: 'no-store', credentials: 'omit', signal: LIMIT(),
  headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

export class SignedOut extends Error {}
export class NotHere extends Error {}
export const demo = false;
export const signedIn = () => !!read()?.refresh;
// The code is the member's number followed by the 8 digits Supabase made.
export async function signIn(code) {
  const d = code.replace(/\D/g, '');
  if (!/^\d{9,11}$/.test(d)) return 'bad';
  const r = await auth('verify', { type: 'email', email: `member-${d.slice(0, -8)}@home-budget.invalid`, token: d.slice(-8) });
  if (r.status === 429) return 'wait';
  if (r.status >= 500) throw new Error('server');
  const s = r.ok ? await r.json() : null;
  if (!s?.access_token) return 'bad';
  keep(s); return 'ok';
}
async function token(force) {
  const work = async () => {
    const s = read(); // another tab may have renewed it while this one waited
    if (!s?.refresh) throw new SignedOut();
    if (!force && s.until - Date.now() > 60000) return s.access;
    const r = await auth('token?grant_type=refresh_token', { refresh_token: s.refresh });
    if (r.status === 429 || r.status >= 500) throw new Error('server');
    if (!r.ok) { write(null); throw new SignedOut(); }
    keep(await r.json()); return read().access;
  };
  return navigator.locks ? navigator.locks.request(KEY, work) : work();
}
// The studio opens from the last picture of itself, kept on this device only while he is signed in.
export const lastSeen = () => { try { return JSON.parse(localStorage.getItem(COPY)); } catch { return null; } };
export const remember = o => { try { if (read()?.refresh) localStorage.setItem(COPY, JSON.stringify(o)); } catch { /* no room: it opens a little slower */ } };
export const lastHome = () => { try { return JSON.parse(localStorage.getItem(HOME)); } catch { return null; } };
export const rememberHome = d => { try { if (read()?.refresh) localStorage.setItem(HOME, JSON.stringify(d)); } catch { /* no room */ } };
export async function load(path = 'screen', body, { limit, stays } = {}) {
  const ask = async t => fetch(`${SERVER}/functions/v1/bot/${path}?forceFunctionRegion=eu-west-1`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${t}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store', credentials: 'omit', ...(stays ? { keepalive: true } : {}), signal: limit ? AbortSignal.timeout?.(limit) : LIMIT() });
  let r = await ask(await token());
  if (r.status === 401) r = await ask(await token(true));
  if (r.status === 403 && path !== 'screen') throw new NotHere(); // signed in, but not to the studio
  if (r.status === 401 || r.status === 403) { write(null); throw new SignedOut(); }
  if (!r.ok) throw new Error(r.status === 400 ? 'bad' : 'server');
  return r.json();
}
// everywhere: also ends the session on every other device of this member.
export async function signOut(everywhere) {
  const s = read(); let t = null;
  try { t = await token(); } catch { /* already ended, or no network */ }
  write(null);
  if (!s || !t) return !everywhere;
  try { return (await auth(`logout?scope=${everywhere ? 'global' : 'local'}`, {}, t)).ok; } catch { return false; }
}
