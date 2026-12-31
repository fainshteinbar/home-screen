// What a client sees: the films and pictures that Bar chose for them. No account, no request, nothing is kept.
import * as V from '../view.js';
import { SERVER } from '../config.js';
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), main = $('#main');
const W = { he: { all: 'להוריד הכול', full: 'איכות מלאה', gone: 'הלינק הזה כבר סגור. אפשר לבקש מבר לינק חדש.', net: 'הדף לא נטען. בדקו את האינטרנט ונסו שוב.', again: 'לנסות שוב', open: 'לפתוח את הקובץ', making: 'מכין את הקבצים', send: 'לשמור', tap: 'מוכן. לחצו לשמירה' }, en: { all: 'Download all', full: 'Full quality', gone: 'This link is closed. Please ask Bar for a new one.', net: 'The page did not load. Check your connection and try again.', again: 'Try again', open: 'Open the file', making: 'Preparing your files', send: 'Save', tap: 'Ready. Tap to save' } };
let w = W.he, data = null, gone; const token = () => location.hash.slice(1), heb = t => /[֐-׿]/.test(t);
const tell = t => { clearTimeout(gone); $('#toast').innerHTML = `<p>${esc(t)}</p>`; gone = setTimeout(() => { $('#toast').innerHTML = ''; }, 5000); };
const load = async () => { const r = await fetch(`${SERVER}/functions/v1/bot/give?k=${encodeURIComponent(token())}&forceFunctionRegion=eu-west-1`, { cache: 'no-store', credentials: 'omit' }); if (r.status === 404) return null; if (!r.ok) throw new Error('server'); return r.json(); };
const say = (t, b = '') => { main.innerHTML = `<div class="none"><p>${esc(t)}</p>${b}</div>`; };
const full = x => x.full ? `<a class="btn" href="${esc(x.full)}" rel="noopener">${esc(w.full)}</a>` : '';
function item(x, i) { const k = V.lookKind(x.type), name = `<b dir="auto">${esc(x.name)}</b>`; if (!x.url) return ''; if (k === 'sound') return `<li class="wide">${V.earHtml(x)}<div class="acts">${full(x)}</div></li>`; if (k === 'file') return `<li class="wide doc">${name}<div class="acts"><a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(w.open)}</a></div></li>`;
  return `<li><button class="tile" data-i="${i}" aria-label="${esc(x.name)}">${V.small(x)}</button><div class="under">${name}${full(x)}</div></li>`; }
async function start() { try { data = await load(); } catch { return say(w.net, `<button class="btn" data-again>${esc(w.again)}</button>`); } if (!data) return main.innerHTML = `<div class="none"><p>${W.he.gone}</p><p dir="ltr">${W.en.gone}</p></div>`;
  const he = heb(data.title + data.items.map(x => x.name).join()); w = W[he ? 'he' : 'en']; document.documentElement.lang = he ? 'he' : 'en'; document.documentElement.dir = he ? 'rtl' : 'ltr'; document.title = data.title; V.setup({ lang: he ? 'he' : 'en', tell, fresh });
  const n = data.items.filter(x => x.url).length; main.innerHTML = `<div class="lead"><h1 dir="auto">${esc(data.title)}</h1>${n > 1 ? `<button class="btn main" data-all>${esc(w.all)}</button>` : ''}</div><ul class="grid${n === 1 ? ' one' : ''}">${data.items.map(item).join('')}</ul>`; }
// An address lives a few hours. A page that stays open gets new ones by itself.
async function fresh(x) { const d = await load(), i = data.items.findIndex(y => y === x || V.bareUrl(y.url) === V.bareUrl(x.url) || V.bareUrl(y.poster) === V.bareUrl(x.url)), now = d?.items[i]; if (!now) return null; const was = data.items[i], poster = was !== x && V.bareUrl(was.poster) === V.bareUrl(x.url); Object.assign(was, now); return poster ? now.poster : now.url; }
const shown = () => data.items.filter(x => x.url && ['film', 'picture'].includes(V.lookKind(x.type)));
main.addEventListener('click', async e => { const t = e.target.closest('[data-i]'), a = e.target.closest('[data-all]'); if (e.target.closest('[data-again]')) return start(); if (t) { const l = shown(); return V.openView(l, l.indexOf(data.items[Number(t.dataset.i)])); }
  if (a) { a.disabled = true; const r = await V.giveFiles(data.items.filter(x => x.url), p => { a.textContent = p === null ? w.tap : `${w.making}, ${p}%`; }); a.disabled = false; if (r !== 'press') a.textContent = w.all; } });
addEventListener('hashchange', start); start();
