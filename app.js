import * as C from './calc.js';
import * as S from './source.js';

const $ = s => document.querySelector(s), main = $('#main'), sheet = $('#sheet');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = (v, d = 0) => new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d }).format(Math.abs(v));
const SIGN = { ILS: '₪', THB: '฿', USD: '$', EUR: '€', GBP: '£' }, SAY = { ILS: 'שקלים', THB: 'באט', USD: 'דולר', EUR: 'אירו', GBP: 'ליש״ט' };
// Drawn as in Hebrew text (number on the right, sign on its left) and read aloud in words.
const money = (v, cur = 'ILS', d = 0, sign = '') => `<span class="n" aria-hidden="true"><bdi dir="rtl"><bdi dir="ltr">${v < 0 && Number(num(v, d).replace(/,/g, '')) ? '−' : sign}${num(v, d)}</bdi> ${esc(SIGN[cur] ?? cur)}</bdi></span><span class="sr">${plain(v, cur, d)}</span>`;
const ONE = { ILS: 'שקל אחד', THB: 'באט אחד' };
const plain = (v, cur = 'ILS', d = 0) => `${v < 0 ? 'מינוס ' : ''}${num(v, d) === '1' && ONE[cur] ? ONE[cur] : `${num(v, d)} ${esc(SAY[cur] ?? cur)}`}`;
const date = d => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}`;
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const SHORT = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'];
const SOURCE = { card_sms: 'הודעת SMS מהכרטיס', card_file: 'קובץ של הכרטיס', kplus: 'התראה של קסיקורן', receipt: 'קבלה ממערכת המסמכים', cash: 'מזומן, נרשם בוואטסאפ', manual: 'נרשם בוואטסאפ' };
const KIND = { expense: 'הוצאה', income: 'הכנסה', refund: 'זיכוי', withdrawal: 'משיכת מזומן', transfer: 'העברה בין החשבונות שלכם', card_payment: 'חיוב חודשי של הכרטיס', review: 'מחכה לתשובה' };
const SKIPPED = { withdrawal: 'לא נספרה', transfer: 'לא נספרה', card_payment: 'לא נספר' };
const WHY = {
  expense: 'נספר כהוצאה.', income: 'נספר כהכנסה.', refund: 'כסף שחזר. הוא מקטין את ההוצאות.',
  withdrawal: 'לא נספרה כהוצאה. הכסף עבר לארנק, ונספר רק כשמשלמים ממנו.', transfer: 'לא נספרה. הכסף רק עבר בין החשבונות שלכם.',
  card_payment: 'לא נספר. הקניות בכרטיס כבר נספרו אחת אחת.', review: 'עוד לא נספר. הבוט מחכה לתשובה שלכם בוואטסאפ: הכנסה או העברה.' };
const ASIDE = { withdrawal: 'עבר לארנק. נספר כשמשלמים ממנו.', transfer: 'הכסף נשאר אצלכם.', card_payment: 'הקניות עצמן כבר נספרו.' };
const COUNTED = ['expense', 'refund', 'income'];
const name = x => x.merchant ?? x.note ?? (['income', 'withdrawal', 'transfer', 'card_payment'].includes(x.kind) ? KIND[x.kind] : x.kind === 'review' ? 'כסף שנכנס' : x.source === 'kplus' ? 'תשלום בקסיקורן' : 'בלי שם עסק');
const icon = (d, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, GO = icon('M15 5l-7 7 7 7', 'go');
const nMoves = n => n === 1 ? 'תנועה אחת' : `${n} תנועות`;

let data, view = 'now', month, filter, shown, ro, loadedAt = 0;
const CLEAR = () => ({ q: '', cat: '', kind: '' });
const now = () => C.monthOf(data.today), thb = v => v / data.rate.ILS_PER_THB;
const first = () => data.rows.reduce((a, x) => x.counted_on < a ? x.counted_on : a, data.today).slice(0, 7);
const openQuestion = id => data.status.open.find(o => o.id === id);
// Sizes are set from script, never as inline style attributes, so the live page can forbid inline styles.
const paint = root => { for (const el of root.querySelectorAll('[data-p]')) el.style.setProperty('--p', `${el.dataset.p}%`); };
const pc = (v, max) => Math.max(0, Math.min(100, v / max * 100)).toFixed(2);

const monthBar = what => `<div class="month"><button id="prev" aria-disabled="${month <= first()}" aria-label="החודש הקודם">${icon('M9 5l7 7-7 7')}</button>
  <h1 tabindex="-1">${C.monthName(month)} <small class="n">${month.slice(0, 4)}</small><span class="sr">, ${what}</span></h1>
  <button id="next" aria-disabled="${month >= now()}" aria-label="החודש הבא">${icon('M15 5l-7 7 7 7')}</button></div>`;

function headline(cmp) {
  if (!cmp) return 'ההוצאות לאורך החודש';
  const prev = C.monthName(cmp.prev), day = Math.min(cmp.upTo, C.daysIn(cmp.prev)), when = cmp.open ? `עד ${day} ב${prev}` : `ב${prev}`;
  if (Math.abs(cmp.diff) < 50) return `יצא כמעט אותו סכום כמו ${when}`;
  const lead = cmp.changes.find(c => Math.sign(c.diff) === Math.sign(cmp.diff));
  return `יצאו ${money(Math.abs(cmp.diff))} ${cmp.diff > 0 ? 'יותר' : 'פחות'} מאשר ${when}${lead ? `. בעיקר: ${esc(lead.name)}` : ''}`;
}

const NAME = { discount: 'דיסקונט', kplus: 'קסיקורן' };
// Where we stand today: what is in the bank, what is about to leave and what should come in. The server computes it with the bot's own code.
function now_() {
  const p = data.picture, ago = d => ['היום', 'אתמול'][C.daysBetween(d, p.today)] ?? `ב-${date(d)}`, known = Object.keys(NAME).filter(k => p.accounts[k]), missing = Object.keys(NAME).filter(k => !p.accounts[k]);
  const both = x => `${money(x.amount, x.currency)}${x.currency === 'ILS' ? '' : `<small>${money(x.ils)}</small>`}`;
  const bill = x => `<li><span><bdi>${esc(x.name)}</bdi><small>${x.due ? date(x.due) : 'פעם בחודש'}${x.kind === 'card' ? ', לפי הקניות עד עכשיו' : x.kind === 'loan' ? `, נשארו ${money(x.left)}` : ''}</small></span>${x.amount === null ? '<span>עוד לא ידוע כמה</span>' : `<b>${both(x)}</b>`}</li>`;
  const low = p.rest !== null && p.rest < 0;
  main.innerHTML = `<div class="hero"><div class="wrap"><h1 tabindex="-1">המצב עכשיו</h1>
    <div class="sumup"><div class="left">${p.total === null ? '<p>כדי לראות כמה יש ביחד, כתבו לבוט את היתרה החסרה.</p>' : `<p>יש בבנק</p><strong>${money(p.total)}</strong><p>${money(thb(p.total), 'THB')}</p>`}</div></div>
    <div class="flow">${known.map(k => { const a = p.accounts[k]; return `<div class="tile"><span>${NAME[k]}</span><b>${money(a.amount, k === 'kplus' ? 'THB' : 'ILS')}</b><small>${k === 'kplus' ? money(a.ils) : money(thb(a.ils), 'THB')}</small><small>היתרה נכתבה ${ago(a.written)}</small></div>`; }).join('')}
      ${missing.map(k => `<div class="tile"><span>${NAME[k]}</span><small>עוד לא ידוע. כתבו לבוט: יתרה ${k === 'kplus' ? 'קסיקורן' : 'דיסקונט'} והסכום.</small></div>`).join('')}
      ${p.way ? `<p class="later">כולל ${money(p.way)} שבדרך לקסיקורן.</p>` : ''}<p class="later">היתרה שכתבתם לבוט, ועוד מה שנרשם מאז.</p></div></div></div>
  ${data.issues?.length ? `<div class="wrap"><div class="rest low" role="note"><h2>שימו לב</h2>${data.issues.map(x => `<p>${esc(x)}</p>`).join('')}</div></div>` : ''}
  <div class="wrap cols"><div>
    <section><h2>יורד עד ${date(p.until)}</h2>${p.soon.length ? `<ul class="list">${p.soon.map(bill).join('')}</ul>` : '<p class="empty">אין תשלומים ידועים בחודש הקרוב.</p>'}
    ${p.rest === null ? '' : `<div class="rest${low ? ' low' : ''}"><p>אחרי זה יישאר בדיסקונט</p><b>${money(p.rest)}</b><p>${low && p.overdraft ? (p.rest < -p.overdraft ? `זה מעבר למסגרת של ${money(p.overdraft)}. ` : `זה בתוך המסגרת של ${money(p.overdraft)}. `) : ''}${p.near ? `אם ייכנס כל מה שאמור להיכנס עד אז: ${money(p.rest + p.near)}.` : 'בלי הכנסות חדשות.'}</p></div>`}</section>
    ${p.later.length ? `<section><h2>בהמשך</h2><ul class="list">${p.later.map(bill).join('')}</ul></section>` : ''}
  </div><div>
    <section><h2>אמור להיכנס</h2>${p.expected.length ? `<p class="sub">לפי מערכת המסמכים.</p><ul class="list">${p.expected.map(x => `<li><span>${x.invoice ? 'חשבון פתוח' : 'קבלה יצאה, הכסף עוד לא הגיע'}${x.due ? `<small class="${x.late ? 'old' : ''}">${x.late ? 'התאריך עבר: ' : 'עד '}${date(x.due)}</small>` : ''}</span><b>${both(x)}</b></li>`).join('')}</ul>` : '<p class="empty">אין חשבונות פתוחים.</p>'}</section>
    <section class="exit"><h2>הכניסה למסך</h2><button class="more" id="out">יציאה מהמכשיר הזה</button> <button class="more" id="outall">יציאה מכל המכשירים שלי</button></section>
  </div></div>`;
}

const LOGIN = { bad: 'הקוד לא נכון או שפג תוקפו. כתבו שוב לבוט "כניסה" וקבלו קוד חדש.', wait: 'היו יותר מדי ניסיונות. חכו כמה דקות ונסו שוב.', net: 'אין חיבור לשרת. בדקו את האינטרנט ונסו שוב.' };
function login(note = '') {
  data = null; ro?.disconnect(); if (sheet.open) sheet.close(); $('nav').hidden = true; document.title = 'כניסה · הכלכלה שלנו';
  main.innerHTML = `<form class="wrap login" novalidate><h1 tabindex="-1">כניסה</h1><ol><li>כתבו לבוט בוואטסאפ: <b>כניסה</b></li><li>הבוט ישלח קוד. הקלידו אותו כאן.</li></ol>
    <label for="code">הקוד מהבוט<input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="16" dir="ltr" aria-describedby="err"></label>
    <p class="old" id="err" role="alert">${esc(note)}</p><button class="copy" id="enter">כניסה</button></form>`;
  const form = $('.login'), err = $('#err'), code = $('#code');
  form.onsubmit = async e => {
    e.preventDefault(); const b = $('#enter'); if (b.getAttribute('aria-disabled') === 'true') return;
    if (!code.value.trim()) { err.textContent = 'צריך להקליד את הקוד שהבוט שלח.'; code.focus(); return; }
    b.setAttribute('aria-disabled', 'true'); b.textContent = 'בודק'; err.textContent = '';
    let r; try { r = await S.signIn(code.value); } catch { r = 'net'; }
    if (r === 'ok') { main.innerHTML = '<p class="wait" role="status">טוען את הנתונים</p>'; return start(true); }
    b.removeAttribute('aria-disabled'); b.textContent = 'כניסה'; err.textContent = LOGIN[r]; code.setAttribute('aria-invalid', 'true'); code.focus(); code.select();
  };
}

function home() {
  const rows = C.inMonth(data.rows, month), out = C.spent(rows), inc = C.income(rows), left = inc - out, cmp = C.compare(data.rows, month, data.today);
  const cats = C.byCategory(rows), top = Math.max(1, ...cats.map(c => c.value)), open = month === now(), diff = new Map(cmp?.changes.map(c => [c.name, c.diff]));
  const later = C.spent(rows.filter(x => x.counted_on > data.today)), prev = cmp && C.monthName(cmp.prev);
  const wait = data.status.open.map(o => ({ ...o, x: data.rows.find(r => r.id === o.id) })).filter(o => o.x);
  const aside = Object.keys(ASIDE).map(k => [k, rows.filter(x => x.kind === k)]).filter(([, l]) => l.length);
  const live = data.rows.filter(x => x.status === 'active'), cashIn = live.some(x => x.kind === 'withdrawal' && x.currency === 'THB'), cashOut = live.some(x => x.source === 'cash'), wallet = C.wallet(data.rows);
  const seen = ['card_sms', 'kplus', 'card_file', 'receipt', 'cash', 'manual'].map(s => [s, live.filter(x => x.source === s).reduce((a, x) => x.occurred_at > a ? x.occurred_at : a, '')]).filter(([, d]) => d);
  main.innerHTML = `<div class="hero"><div class="wrap">${monthBar('סיכום החודש')}
    <div class="sumup"><div class="left">${inc ? `<p>${left < 0 ? 'יצא יותר ממה שנכנס' : open ? 'נשאר עד עכשיו' : 'נשאר בסוף החודש'}</p><strong>${money(left)}</strong><p>${money(thb(left), 'THB')}</p>`
      : `<p>${open ? 'עוד לא נרשמה הכנסה החודש' : `לא נרשמה הכנסה ב${C.monthName(month)}`}, ולכן אי אפשר לחשב כמה נשאר.</p>`}</div>
    <div class="flow"><button data-kind="income">${GO}<span>נכנס</span><b>${money(inc)}</b><small>${money(thb(inc), 'THB')}</small></button>
      <button data-kind="expense">${GO}<span>יצא</span><b>${money(out)}</b><small>${money(thb(out), 'THB')}</small></button>
      ${inc && out >= 0 ? `<div class="meter"><i data-p="${pc(out, inc)}"></i><span>יצאו ${num(out / inc * 100)}% ממה שנכנס</span></div>` : ''}${later > 0 ? `<p class="later">${money(later)} מההוצאות הן בתאריך עתידי.</p>` : ''}</div></div>
    <div class="pace"><h2>${headline(cmp)}</h2><p class="read" id="read" aria-hidden="true"></p>
      <svg id="line" tabindex="0" role="slider" aria-label="הוצאות מצטברות לפי יום" aria-valuemin="1"></svg>
      <div class="key"><span><i class="k-now"></i>${C.monthName(month)}</span>${cmp ? `<span><i class="k-old"></i>${prev}</span>` : ''}</div></div>
  </div></div>
  <div class="wrap cols"><div>
    <section><h2>על מה יצא הכסף</h2><p class="sub">לחיצה פותחת את התנועות.${cmp ? ` ההשוואה היא ל${cmp.open ? 'אותם ימים ב' : ''}${prev}.` : ''}</p>
    ${cats.length ? `<ul class="cat">${cats.map(c => { const d = diff.get(c.name) ?? 0; return `<li><button data-cat="${esc(c.name)}"><b>${esc(c.name)}</b><b>${money(c.value)}</b>${GO}<i data-p="${pc(c.value, top)}"></i>
      ${cmp ? `<small>${Math.abs(d) < 10 ? 'כמעט בלי שינוי' : `${money(Math.abs(d))} ${d > 0 ? 'יותר' : 'פחות'}<span class="sr"> מאשר ב${prev}</span>`}</small>` : ''}</button></li>`; }).join('')}</ul>` : '<p class="empty">אין הוצאות בחודש הזה.</p>'}</section>
  </div><div>
    ${open && wait.length ? `<section class="todo"><h2>${wait.length === 1 ? 'תנועה אחת מחכה' : `${wait.length} תנועות מחכות`} לתשובה</h2><p class="sub">עונים לבוט בוואטסאפ.</p><ul>${wait.map(({ x, kind }) => `<li><button data-id="${x.id}"><span>${
      kind === 'kplus_in' ? `ב-${date(x.counted_on)} נכנסו ${money(x.amount, x.currency)}. הכנסה או העברה מחשבון שלכם? <small>בינתיים לא נספר.</small>`
        : `ב-${date(x.counted_on)} יצאו ${money(x.amount, x.currency)}. משיכת מזומן או תשלום? <small>בינתיים נספר כהוצאה.</small>`}</span>${GO}</button></li>`).join('')}</ul></section>` : ''}
    ${open && (cashIn || cashOut) ? `<section><h2>מזומן בארנק</h2><ul class="list"><li><span>לפי מה שנרשם<small>משיכות פחות תשלומים במזומן</small></span>${cashIn && wallet >= 0 ? `<b>${money(wallet, 'THB')}</b>` : '<span>כנראה חסרה משיכה</span>'}</li></ul></section>` : ''}
    ${aside.length ? `<section><h2>כסף שזז ולא נספר</h2><p class="sub">כדי ששום דבר לא ייספר פעמיים.</p><ul class="list">${aside.map(([k, l]) => `<li><span>${KIND[k]}<small>${ASIDE[k]}</small></span><b>${money(l.reduce((a, x) => a + x.amount_ils, 0))}</b></li>`).join('')}</ul></section>` : ''}
    <section><h2>מתי התעדכן לאחרונה</h2><ul class="list">${seen.map(([s, d]) => { const n = Math.max(0, C.daysBetween(d, data.today)), stale = n >= 3 && (s === 'card_sms' || s === 'kplus');
      return `<li><span>${SOURCE[s]}</span><span class="${stale ? 'old' : ''}">${['היום', 'אתמול', 'לפני יומיים'][n] ?? `לפני ${n} ימים`}${stale ? ', כדאי לבדוק' : ''}</span></li>`; }).join('')}
      ${data.status.unread ? `<li><span>${data.status.unread === 1 ? 'הודעה אחת שהבוט לא הצליח לקרוא' : `${data.status.unread} הודעות שהבוט לא הצליח לקרוא`}<small>ב-30 הימים האחרונים</small></span><span class="old">${data.status.unread === 1 ? 'לא נספרה' : 'לא נספרו'}</span></li>` : ''}
      <li><span>שער הבאט<small>שער רשמי יומי. לפיו מחושבים כל הסיכומים בבאט.</small></span><span>${money(1, 'THB')} = ${money(data.rate.ILS_PER_THB, 'ILS', 4)}<small>${date(data.rate.day)}</small></span></li></ul></section>
  </div></div>`;
  line(cmp);
}

function line(cmp) {
  const svg = $('#line'), read = $('#read'), last = month === now() ? C.dayOf(data.today) : C.daysIn(month);
  const cur = C.running(C.inMonth(data.rows, month), last), old = cmp ? C.running(C.inMonth(data.rows, cmp.prev), C.daysIn(cmp.prev)) : [];
  let day = last, g;
  svg.setAttribute('aria-valuemax', last);
  const mark = d => {
    if (!g) return; // not drawn yet
    day = Math.min(last, Math.max(1, d));
    const v = cur[day - 1], o = old.length ? old[Math.min(day, old.length) - 1] : null;
    svg.querySelector('#dot path').setAttribute('d', `M${g.x(day)} 8V${g.h - 24}`);
    svg.querySelector('#dot circle').setAttribute('cx', g.x(day)); svg.querySelector('#dot circle').setAttribute('cy', g.y(v));
    svg.setAttribute('aria-valuenow', day);
    svg.setAttribute('aria-valuetext', `עד ${day} בחודש: ${plain(v)}${o === null ? '' : `. ב${C.monthName(cmp.prev)}: ${plain(o)}`}`);
    read.innerHTML = `עד ${day} בחודש: ${money(v)}${o === null ? '' : `, לעומת ${money(o)} ב${C.monthName(cmp.prev)}`}`;
  };
  const draw = () => {
    const w = svg.clientWidth, h = svg.clientHeight; if (!w) return;
    const raw = Math.max(100, ...cur, ...old), pow = 10 ** Math.floor(Math.log10(raw)), step = [0.5, 1, 1.25, 2.5, 5].map(k => k * pow).find(s => raw / s <= 3) ?? pow * 5, max = Math.ceil(raw / step) * step;
    const R = w - 10, L = 58, x = d => R - (d - 1) / 30 * (R - L), y = v => h - 24 - Math.max(0, v) / max * (h - 38); // time runs right to left, like the text
    const path = a => a.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join('');
    let grid = '';
    for (let v = 0; v <= max + 1; v += step) grid += `<path d="M${L} ${y(v)}H${R}" stroke="#2e2d50"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end" direction="ltr">${num(v)}</text>`;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = `${grid}${[1, 10, 20, 30].map(d => `<text x="${x(d)}" y="${h - 4}" text-anchor="middle">${d}</text>`).join('')}
      <path d="${path(old)}" fill="none" stroke="#a19eab" stroke-width="2" stroke-dasharray="5 4" stroke-linejoin="round"/>
      <path d="${path(cur)}L${x(last)} ${y(0)}L${x(1)} ${y(0)}Z" fill="#d9730d" opacity=".12"/><path d="${path(cur)}" fill="none" stroke="#d9730d" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
      <g id="dot"><path stroke="#f4f0e8" stroke-opacity=".5"/><circle r="6" fill="#d9730d" stroke="#f4f0e8" stroke-width="2"/></g>`;
    g = { x, y, h, L, R }; mark(day);
  };
  const at = e => { if (!g) return; const r = svg.getBoundingClientRect(); mark(Math.round((g.R - (e.clientX - r.left)) / (g.R - g.L) * 30) + 1); };
  svg.onpointerdown = at; svg.onpointermove = at;
  svg.onpointercancel = () => mark(last); // a scroll that began on the chart
  svg.onpointerleave = e => { if (e.pointerType === 'mouse') mark(last); }; // a tapped day stays readable
  svg.onkeydown = e => { const to = { ArrowLeft: day + 1, ArrowUp: day + 1, ArrowRight: day - 1, ArrowDown: day - 1, Home: 1, End: last }[e.key]; if (to !== undefined) { e.preventDefault(); mark(to); } };
  ro = new ResizeObserver(draw); ro.observe(svg);
}

const KINDS = [['', 'הכול'], ['expense', 'יצא'], ['income', 'נכנס'], ['off', 'לא נספר']];
const spends = x => x.kind === 'expense' || x.kind === 'refund';
function moves() {
  const cats = [...new Set(C.inMonth(data.rows, month).filter(spends).map(x => x.category).concat(filter.cat || []))].sort((a, b) => a.localeCompare(b, 'he'));
  main.innerHTML = `<div class="wrap page">${monthBar('תנועות')}
    <div class="tools"><label for="q">חיפוש<input id="q" type="search" enterkeyhint="search" placeholder="שם עסק, הערה או סכום" value="${esc(filter.q)}" autocomplete="off"></label>
    <label for="kind">מה להציג<select id="kind">${KINDS.map(([v, t]) => `<option value="${v}"${v === filter.kind ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    <label for="cat">קטגוריה<select id="cat"><option value="">הכול</option>${cats.map(c => `<option${c === filter.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label></div>
    <div id="found"></div></div>`;
  found();
}
function matches() {
  const q = filter.q.trim().toLowerCase(), digits = q.replace(/[,\s₪฿$]/g, '');
  return C.inMonth(data.rows, month).filter(x => (!filter.cat || (x.category === filter.cat && spends(x)))
    && (!filter.kind || (filter.kind === 'off' ? !COUNTED.includes(x.kind) : filter.kind === 'expense' ? spends(x) : x.kind === filter.kind))
    && (!q || `${name(x)} ${x.note ?? ''} ${x.category} ${KIND[x.kind]} #${x.id}`.toLowerCase().includes(q) || (/^\d+(\.\d+)?$/.test(digits) && [x.amount, x.amount_ils].some(v => String(v).startsWith(digits) || String(Math.round(v)).startsWith(digits)))))
    .sort((a, b) => a.counted_on === b.counted_on ? (a.occurred_at < b.occurred_at ? 1 : -1) : a.counted_on < b.counted_on ? 1 : -1);
}
function found() {
  const list = matches(), out = C.spent(list), inc = C.income(list), days = new Map(), used = filter.q || filter.cat || filter.kind;
  for (const x of list.slice(0, shown)) days.set(x.counted_on, [...(days.get(x.counted_on) ?? []), x]);
  $('#found').innerHTML = `<div class="sum"><p><b>${nMoves(list.length)}</b>${inc ? `, נכנסו ${money(inc)}` : ''}${out ? `, ${out < 0 ? 'חזרו' : 'יצאו'} ${money(Math.abs(out))}` : ''}</p>${used ? '<button id="clear">ניקוי הסינון</button>' : ''}</div>
    ${[...days].map(([d, l]) => `<section class="day"><h2>יום ${DAYS[new Date(d + 'T00:00Z').getUTCDay()]}, ${date(d)}</h2><ul>${l.map(row).join('')}</ul></section>`).join('') || `<p class="empty">${used ? 'לא נמצאו תנועות. אפשר לנקות את הסינון או לעבור לחודש אחר.' : 'אין תנועות בחודש הזה.'}</p>`}
    ${list.length > shown ? '<button class="more" id="more">עוד תנועות</button>' : ''}`;
}
const say = text => { clearTimeout(say.t); say.t = setTimeout(() => { $('#say').textContent = text; }, 400); };
const row = x => { const off = !COUNTED.includes(x.kind), plus = x.kind === 'income' || x.kind === 'refund' ? '+' : '';
  return `<li><button class="row${off ? ' off' : ''}" data-id="${x.id}"><b><bdi>${esc(name(x))}</bdi></b><b>${money(x.amount_ils, 'ILS', 0, plus)}</b>
  <small>${esc(x.kind === 'expense' ? x.category : `${KIND[x.kind]}${SKIPPED[x.kind] ? `, ${SKIPPED[x.kind]}` : ''}`)}${openQuestion(x.id)?.kind === 'cash_out' ? ', מחכה לתשובה' : ''}${x.installments ? `, תשלום ${x.installment_no} מתוך ${x.installments}` : ''}</small><small>${x.currency === 'ILS' ? '' : money(x.amount, x.currency, 2)}</small></button></li>`; };

function months() {
  const list = []; for (let m = first(); m <= now(); m = C.shiftMonth(m, 1)) { const r = C.inMonth(data.rows, m); list.push({ m, inc: C.income(r), out: C.spent(r) }); }
  const last = list.slice(-6), max = Math.max(1, ...last.flatMap(x => [x.inc, x.out])), full = last.filter(x => x.m !== now() && C.isWhole(data.rows, x.m)), avg = full.length ? full.reduce((a, x) => a + x.out, 0) / full.length : 0;
  const label = m => `${C.monthName(m)}${list[0].m.slice(0, 4) === now().slice(0, 4) ? '' : ` ${m.slice(0, 4)}`}`;
  main.innerHTML = `<div class="wrap page"><h1 tabindex="-1">חודש מול חודש</h1>${avg ? `<p class="left">בממוצע יוצאים ${money(avg)} בחודש מלא.</p>` : ''}
    <div class="key plain"><span><i class="k-in"></i>נכנס</span><span><i class="k-out"></i>יצא</span>${avg ? '<span><i class="avgkey"></i>ממוצע ההוצאות</span>' : ''}</div>
    <div class="bars">${last.map(x => `<button data-month="${x.m}"><span class="p" aria-hidden="true"><i data-p="${pc(x.inc, max)}"></i><i data-p="${pc(x.out, max)}"></i>${avg ? `<span class="avg" data-p="${pc(avg, max)}"></span>` : ''}</span><small>${SHORT[Number(x.m.slice(5)) - 1]}</small><span class="sr">${C.monthName(x.m)}: נכנס ${plain(x.inc)}, יצא ${plain(x.out)}. פתיחת החודש</span></button>`).join('')}</div>
    <table><caption class="sr">נכנס, יצא ונשאר לפי חודש, בשקלים</caption><thead><tr><th scope="col">חודש</th><th scope="col">נכנס</th><th scope="col">יצא</th><th scope="col">נשאר</th></tr></thead>
    <tbody>${list.reverse().map(x => `<tr><th scope="row"><button data-month="${x.m}">${label(x.m)}</button></th><td>${money(x.inc)}</td><td>${money(x.out)}</td><td>${x.inc ? money(x.inc - x.out) : 'אין הכנסה'}</td></tr>`).join('')}</tbody></table>
    <p class="sub">${C.monthName(now())} עוד לא נגמר.</p></div>`;
  $('.bars').style.setProperty('--c', last.length);
}

function details(id) {
  const x = data.rows.find(r => r.id === id); if (!x) return false;
  const ask = openQuestion(id), cmd = `תקן #${x.id} `;
  const facts = [['תאריך', date(x.counted_on)], ['סוג', KIND[x.kind]], ['קטגוריה', spends(x) ? x.category : null], ['מאיפה הגיע', SOURCE[x.source]], ['כרטיס או חשבון', x.account && `מסתיים ב-${x.account}`],
    ['תשלומים', x.installments && `${x.installment_no} מתוך ${x.installments}, סך הכול ${num(x.full_amount, 2)} ${SIGN[x.currency] ?? x.currency}`], ['הערה', x.merchant && x.note]].filter(f => f[1]);
  sheet.innerHTML = `<header><h2 id="sheet-title"><bdi>${esc(name(x))}</bdi></h2><button class="x" id="close" aria-label="סגירה">${icon('M5 5l14 14M19 5L5 19')}</button></header>
    <p class="big">${money(x.amount, x.currency, 2)}</p>${x.currency === 'ILS' ? '' : `<p>${money(x.amount_ils, 'ILS', 2)}${x.ils_final ? ', הסכום הסופי' : ', לפי השער הרשמי. הסכום הסופי יכול להשתנות מעט'}</p>`}
    <p class="why">${ask?.kind === 'cash_out' ? 'בינתיים נספר כהוצאה. הבוט מחכה לתשובה שלכם בוואטסאפ: משיכה או תשלום.' : WHY[x.kind]}${x.installments ? ' רק התשלום של החודש הזה נספר.' : ''}</p>
    <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd><bdi>${esc(v)}</bdi></dd></div>`).join('')}</dl>
    ${x.kind === 'review' ? '' : `<button class="copy" id="copy" data-cmd="${esc(cmd)}">העתקת הודעת תיקון לוואטסאפ</button><p class="sub" id="copied" role="status">מדביקים בוואטסאפ ומוסיפים סכום או קטגוריה, למשל: <bdi>${esc(cmd)}אוכל</bdi></p>`}`;
  sheet.showModal(); return true;
}

const VIEWS = { now: now_, home, moves, months }, TITLE = { now: 'עכשיו', home: 'החודש', moves: 'תנועות', months: 'חודשים' };
function render(focus) {
  ro?.disconnect();
  for (const a of document.querySelectorAll('nav a')) if (a.hash === `#${view}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  VIEWS[view](); paint(main);
  document.title = `${TITLE[view]} · הכלכלה שלנו`;
  if (focus) ((focus !== true && main.querySelector(focus)) || main.querySelector('h1'))?.focus({ preventScroll: true });
}

// Every screen is one step in the browser history, so the back gesture returns to the same place, and closes an open sheet first.
const opener = () => { const [k, v] = Object.entries(document.activeElement?.dataset ?? {}).find(([k]) => ['cat', 'kind', 'month'].includes(k)) ?? []; return k ? `[data-${k}="${CSS.escape(v)}"]` : null; };
const state = () => ({ view, month, filter: { ...filter }, shown, y: scrollY, from: opener() });
const keep = () => { try { history.replaceState(state(), '', `#${view}`); } catch { /* history is blocked in some frames */ } };
const push = s => { try { history.pushState(s, '', `#${view}`); return true; } catch { return false; } };
function go(to, change = {}) {
  const same = to === view;
  keep(); shown = 60; filter = CLEAR(); view = to;
  if (change.month) month = change.month;
  if (change.filter) Object.assign(filter, change.filter);
  if (same) keep(); else push({ ...state(), y: 0, from: null });
  render(true); scrollTo(0, 0);
}
let pushed = false;
const openSheet = id => { keep(); if (details(id)) pushed = push({ sheet: id }); };
const closeSheet = () => { if (pushed) history.back(); else sheet.close(); };
addEventListener('popstate', e => {
  if (!data) return;
  if (sheet.open) { pushed = false; sheet.close(); return; }
  if (e.state?.sheet) { pushed = details(e.state.sheet); return; }
  if (e.state?.view) { ({ view, month, shown } = e.state); filter = { ...e.state.filter }; render(e.state.from ?? true); scrollTo(0, e.state.y); return; }
  const v = location.hash.slice(1); if (v in VIEWS && v !== view) { view = v; render(true); scrollTo(0, 0); }
});
sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
sheet.addEventListener('click', async e => {
  const r = sheet.getBoundingClientRect(), outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  if (e.target.closest('#close') || (e.target === sheet && outside)) return closeSheet();
  const b = e.target.closest('#copy'); if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.cmd); $('#copied').textContent = 'הועתק. עכשיו מדביקים בוואטסאפ ומוסיפים סכום או קטגוריה.'; }
  catch { $('#copied').textContent = `לא הצלחתי להעתיק. אפשר לכתוב לבוט: ${b.dataset.cmd}`; }
});

$('.skip').addEventListener('click', e => { e.preventDefault(); main.focus(); });
$('nav').addEventListener('click', e => { const a = e.target.closest('a'); if (!a || !data) return; e.preventDefault(); const to = a.hash.slice(1); go(to, to === 'home' ? { month: now() } : {}); });
main.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !data || b.getAttribute('aria-disabled') === 'true') return;
  if (b.id === 'out' || b.id === 'outall') { const all = b.id === 'outall'; b.setAttribute('aria-disabled', 'true'); S.signOut(all).then(ok => { login(ok ? 'יצאתם מהמסך.' : all ? 'יצאתם מהמכשיר הזה. לא הצלחתי לנתק את האחרים: היכנסו ונסו שוב.' : 'יצאתם מהמסך.'); $('h1').focus(); }); return; }
  if (b.id === 'prev' || b.id === 'next') { month = C.shiftMonth(month, b.id === 'prev' ? -1 : 1); shown = 60; filter.cat = ''; render(`#${b.id}`); keep(); say(`${C.monthName(month)} ${month.slice(0, 4)}${view === 'moves' ? `, ${nMoves(matches().length)}` : ''}`); }
  else if (b.dataset.cat) go('moves', { filter: { cat: b.dataset.cat } });
  else if (b.dataset.kind) go('moves', { filter: { kind: b.dataset.kind } });
  else if (b.dataset.id) openSheet(Number(b.dataset.id));
  else if (b.dataset.month) go('home', { month: b.dataset.month });
  else if (b.id === 'more') { const at = shown; shown += 60; found(); main.querySelectorAll('.row')[at]?.focus(); }
  else if (b.id === 'clear') { filter = CLEAR(); render(true); say(nMoves(matches().length)); }
});
main.addEventListener('input', e => {
  if (!data || !['q', 'cat', 'kind'].includes(e.target.id)) return;
  filter[e.target.id] = e.target.value; shown = 60;
  if (e.target.id === 'cat' && filter.cat && filter.kind && filter.kind !== 'expense') { filter.kind = ''; $('#kind').value = ''; }
  if (e.target.id === 'kind' && filter.cat && filter.kind && filter.kind !== 'expense') { filter.cat = ''; $('#cat').value = ''; }
  found(); say(nMoves(matches().length));
});
main.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'q' && matchMedia('(pointer:coarse)').matches) e.target.blur(); });

async function start(focus) {
  if (!S.demo && self !== top) { main.innerHTML = '<p class="wait">המסך נפתח רק בכתובת שלו.</p>'; return; } // never inside another site's page
  if (!S.signedIn()) return login();
  const c = data ? null : S.lastHome?.(); if (c?.rows) { data = c; open(focus); return fresher(true); } // the last picture at once, the fresh one a moment later
  try { data = await S.load(); S.rememberHome?.(data); }
  catch (e) {
    if (e instanceof S.SignedOut) return login('הכניסה פגה. צריך קוד חדש מהבוט.');
    main.innerHTML = '<div class="wait" role="alert"><h1 class="sr">הכלכלה שלנו</h1><p>לא הצלחתי לטעון את הנתונים. בדקו את החיבור לאינטרנט.</p><button class="more" id="retry">ניסיון נוסף</button></div>';
    $('#retry').onclick = () => { main.innerHTML = '<p class="wait" role="status">טוען את הנתונים</p>'; start(true); }; return;
  }
  open(focus);
}
function open(focus) {
  loadedAt = Date.now(); month = now(); filter = CLEAR(); shown = 60; $('#demo').hidden = !S.demo; $('nav').hidden = false; $('#tostudio').hidden = !data.studio;
  const v = location.hash.slice(1); view = v in VIEWS ? v : 'now';
  render(focus); keep(); setTimeout(() => { if (!document.hidden) fresher(); }, 5000); // new receipts arrive behind the first answer
}
// Coming back to the screen after a while brings fresh numbers, without moving the person from where they are.
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !data || Date.now() - loadedAt < 1e4 || sheet.open || document.activeElement?.id === 'q') return;
  loadedAt = Date.now(); fresher();
});
async function fresher(first) {
  try { const fresh = await S.load(); S.rememberHome?.(fresh); if (!data || sheet.open || document.activeElement?.id === 'q') return; const wasNow = month === now(); data = fresh; if (wasNow) month = now(); const y = scrollY; render(); scrollTo(0, y); }
  catch (e) { if (e instanceof S.SignedOut) login('הכניסה פגה. צריך קוד חדש מהבוט.'); else if (first && data) main.insertAdjacentHTML('afterbegin', '<p class="empty" role="alert">אין חיבור כרגע. אלה המספרים מהפעם הקודמת.</p>'); }
}
try { history.scrollRestoration = 'manual'; } catch { /* not available in some frames */ }
start();
