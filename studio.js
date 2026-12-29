// The studio page: what waits for Bar, the films, and a note on the exact second. Everything it saves goes through the same rules as in WhatsApp.
import * as S from './source.js';
const $ = s => document.querySelector(s), main = $('#main'), toast = $('#toast');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const time = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg>', GO = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
const FILM = 'mp4', SOUND = 'mp3', isFilm = v => v?.type === FILM, isSound = v => v?.type === SOUND;
let calm = 0, data, loadedAt = 0, busy = false, picked = null; // picked = the version he chose to look at on a film's page
const drafts = new Map(); // words not sent yet, kept while he moves around

const onLeads = () => location.hash === '#leads';
const where = () => { const m = /^#p(\d+)$/.exec(location.hash); return m ? Number(m[1]) : null; };
const film = id => data.projects.find(p => p.id === id), ask = v => data.decisions.find(d => d.version === v);
const stageLine = p => { const all = Object.keys(data.stages), n = all.indexOf(p.stage) + 1; return `<span class="steps" aria-hidden="true">${all.map((_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</span><small>${esc(data.stages[p.stage])}, שלב ${n} מתוך ${all.length}</small>`; };

// The question and its buttons. The recommended answer comes first and stands out.
function answers(d) {
  const [q, ...more] = d.question.split('\n'), list = d.options.filter(o => o[0] !== 'note').sort((a, b) => (b[0] === d.recommend) - (a[0] === d.recommend)), rec = list.find(o => o[0] === d.recommend);
  return `<p class="q">${esc(q)}${more.length ? `<small>${esc(more.join('\n'))}</small>` : ''}</p>${rec && list.length > 1 ? `<p class="dim">ההמלצה שלי: ${esc(rec[1])}</p>` : ''}
    <div class="acts">${list.map((o, i) => `<button class="btn${i === 0 && (rec || list.length === 1) ? ' main' : ''}" data-do="answer" data-id="${esc(d.id)}" data-value="${esc(o[0])}">${esc(o[1])}</button>`).join('')}`;
}
// A price for making something. The server wrote it, and a yes here is the same yes as in WhatsApp.
const price = (x, name) => `<article class="ask"><div><h3>${esc(name && !x.title.includes(name) ? `${name}: ${x.title}` : x.title)}</h3><p class="q">${esc(x.total)}</p><p class="text">${esc(x.more)}</p><details><summary>מה בדיוק ייווצר</summary><p class="text">${esc(x.items)}</p></details><div class="acts"><button class="btn main" data-do="make" data-id="${esc(x.id)}" data-value="yes">כן, ליצור</button><button class="btn" data-do="make" data-id="${esc(x.id)}" data-value="no">לא</button></div></div></article>`;
const says = v => `${v.summary ? `<p class="text">${esc(v.summary)}</p>` : ''}${v.verdict ? `<p class="text"><b>הדעה שלי:</b> ${esc(v.verdict)}</p>` : ''}${/^https:\/\//.test(v.link ?? '') ? `<a class="link" href="${esc(v.link)}" target="_blank" rel="noopener noreferrer">לפתיחת הקישור<span class="sr"> בחלון חדש</span></a>` : ''}`;

const talks = t => `<h2>עובד עכשיו על מה שביקשת</h2><ul class="says">${t.map(x => `<li><p>${esc(x.text)}</p></li>`).join('')}</ul>`;
// The projects: a search over name, client and what happens now, and four groups by what he has to do with them.
const plainWords = s => String(s ?? '').toLowerCase().replace(/["'׳״.,\-־]/g, '').replace(/\s+/g, ' '), opened = new Set(['work']);
const GROUPS = [['work', 'בעבודה', p => p.state !== 'paused' && !['price', 'delivery'].includes(p.stage)], ['price', 'הצעות מחיר', p => p.state !== 'paused' && p.stage === 'price'], ['delivery', 'נמסרו או הוגשו', p => p.state !== 'paused' && p.stage === 'delivery'], ['paused', 'עצורים', p => p.state === 'paused']];
const filmRow = p => `<li><a href="#p${p.id}"><b>${esc(p.name)}</b>${GO}${stageLine(p)}<small><span data-now="${p.id}">${esc(p.now)}</span>${p.due ? `. ${esc(p.due)}` : ''}</small></a></li>`;
function filmRows() { const words = plainWords(drafts.get('find')).split(' ').filter(Boolean), all = data.projects;
  if (words.length) { const hit = all.filter(p => { const t = plainWords(`${p.name} ${p.client ?? ''} ${p.now} ${data.stages[p.stage]}`); return words.every(w => t.includes(w)); }); return hit.length ? `<p class="dim" role="status">${hit.length === 1 ? 'נמצא אחד' : `נמצאו ${hit.length}`}</p><ul class="films">${hit.map(filmRow).join('')}</ul>` : '<p class="dim" role="status">לא מצאתי. אפשר לחפש לפי שם הפרויקט, הלקוח או השלב.</p>'; }
  if (all.length < 7) return `<ul class="films">${all.map(filmRow).join('')}</ul>`;
  return GROUPS.map(([key, title, is]) => { const g = all.filter(is); return g.length ? `<details data-group="${key}"${opened.has(key) ? ' open' : ''}><summary>${title} (${g.length})</summary><ul class="films">${g.map(filmRow).join('')}</ul></details>` : ''; }).join(''); }
const filmList = () => `<h2>הפרויקטים<small>${data.projects.length} פתוחים</small></h2>${data.projects.length > 6 ? `<label for="find">חיפוש פרויקט<input id="find" type="search" autocomplete="off" enterkeyhint="search" placeholder="שם, לקוח או שלב" value="${esc(drafts.get('find') ?? '')}"></label>` : ''}<div id="found">${filmRows()}</div>`;
document.addEventListener('toggle', e => { const g = e.target.dataset?.group; if (g) opened[e.target.open ? 'add' : 'delete'](g); }, true);
function home() {
  const waits = data.decisions.map(d => ({ d, v: data.versions.find(v => v.id === d.version), p: film(d.project) })).filter(x => x.v && x.p), stuck = data.projects.filter(p => p.passed || (p.state === 'active' && (p.stuck || p.over))), rows = data.projects, prices = data.prices.filter(x => film(x.project)), count = waits.length + prices.length;
  document.title = count ? `(${count}) הסטודיו` : 'הסטודיו';
  main.innerHTML = `<div class="wrap stack home">
    <section class="wide"><h1 tabindex="-1">${count ? (count === 1 ? 'החלטה אחת מחכה לך' : `${count} החלטות מחכות לך`) : 'שום דבר לא מחכה לך'}</h1>
      ${count ? `<div class="asks">${prices.map(x => price(x, film(x.project).name)).join('')}${waits.map(({ d, v, p }) => { const watch = v.type; return `<article class="ask">
        ${v.poster || (v.url && !isFilm(v) && !isSound(v)) ? `<a class="shot" href="#p${p.id}" data-version="${v.id}" aria-label="${esc(`לצפייה: ${p.name}, ${v.item}`)}"><img src="${esc(v.poster ?? v.url)}" alt="">${isFilm(v) ? `<span>${PLAY}לצפייה</span>` : ''}</a>` : ''}
        <div><h3>${esc(p.name)}: ${esc(v.item)}</h3>${says(v)}${watch ? `<p class="q">${esc(d.question.split('\n')[0])}</p><div class="acts"><a class="btn main" href="#p${p.id}" data-version="${v.id}">${isFilm(v) ? 'לצפות ולענות' : isSound(v) ? 'להקשיב ולענות' : 'לראות ולענות'}</a></div>`
          : `${answers(d)}<a class="btn" href="#p${p.id}" data-version="${v.id}" data-note="1">לכתוב הערה</a></div>`}</div></article>`; }).join('')}</div>` : `<p class="dim">${rows.length ? 'כשתהיה החלטה היא תופיע כאן, וגם תגיע אליך בוואטסאפ.' : 'אין עדיין פרויקטים. אפשר לפתוח אחד כאן למטה, או בוואטסאפ.'}</p>`}</section>
    ${stuck.length ? `<section class="wide"><h2>דורש תשומת לב</h2><ul class="films">${stuck.map(p => `<li><a href="#p${p.id}"><b>${esc(p.name)}</b>${GO}<small class="hot">${esc(p.passed ? `עבר את התקרה${p.state === 'paused' ? ' ונעצר' : ''}: ${p.money}` : p.stuck ? p.trouble : `קרוב לתקרה: ${p.money}`)}</small></a></li>`).join('')}</ul></section>` : ''}
    ${rows.length ? `<section id="films">${filmList()}</section>` : ''}
    ${leadCard()}
    ${bell()}
    <section id="talks"${data.talks.length ? '' : ' hidden'}>${talks(data.talks)}</section>
    <section><h2>משהו חדש</h2><form class="new" id="new" novalidate>
      <label for="to">איפה<select id="to"><option value="">פרויקט חדש</option>${rows.map(p => `<option value="${p.id}">משימה: ${esc(p.name)}</option>`).join('')}</select></label>
      <label for="name" id="namebox">שם הפרויקט<input id="name" maxlength="80" autocomplete="off" value="${esc(drafts.get('name') ?? '')}"></label>
      <label for="what"><span id="whatlabel">מה הלקוח ביקש</span><textarea id="what" maxlength="4000">${esc(drafts.get('new') ?? '')}</textarea></label>
      <p class="err" role="alert"></p><button class="btn main">לפתוח</button></form></section></div>`;
}

// Notifications. On an iPhone they exist only in the app that was added to the home screen, so outside it the page says how.
const APP = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, PHONE = /iPhone|iPad/.test(navigator.userAgent); let ringing = null;
const canRing = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function bell() { if (!data.push || S.demo) return ''; const box = x => `<section id="bell"><h2>התראות</h2>${x}</section>`;
  if (PHONE && !APP) return box('<p>כדי לקבל התראות מוסיפים את הסטודיו למסך הבית: כפתור השיתוף ב-Safari, ואז "הוספה למסך הבית". פותחים משם, ולוחצים כאן על הפעלה.</p>');
  if (!canRing()) return ''; if (Notification.permission === 'denied') return box('<p>ההתראות חסומות בהגדרות הטלפון, תחת הסטודיו.</p>');
  return box(ringing ? '<p class="dim">פועלות במכשיר הזה.</p><button class="link" data-bell="off">לכבות</button>' : '<p>אקפיץ לך כשמשהו מחכה להחלטה שלך, כשסיימתי או נתקעתי, וכשליד ענה.</p><button class="btn main" data-bell="on">להפעיל התראות</button>'); }
const drawBell = () => { const b = $('#bell'); if (b) b.outerHTML = bell(); };
const keyOf = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const wait = ms => new Promise(ok => setTimeout(ok, ms)), within = (p, ms) => Promise.race([p, wait(ms).then(() => { throw Object.assign(new Error(), { name: 'Hang' }); })]);
// Safari sometimes registers the worker and never starts it. Then it is taken off and registered again.
let worker = null;
const up = () => worker ??= (async () => {
  for (let i = 0; i < 3; i++) { const r = await within(navigator.serviceWorker.register('sw.js'), 8000); for (let t = 0; t < 40 && !r.active; t++) await wait(100); if (r.active) return r; await within(r.unregister(), 3000).catch(() => {}); }
  throw Object.assign(new Error(), { name: 'NeverActive' });
})().catch(e => { worker = null; throw e; });
let asking = false; const ids = s => { const j = s.toJSON(); return { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }; }; // on = the server knows this phone, not only the phone itself
async function look() { if (!canRing()) return; try { const r = await up(); const s = await r.pushManager.getSubscription();
  if (s && Notification.permission === 'granted' && !asking) { asking = true; try { const a = await S.load('studio-page', { do: 'push_here', ...ids(s) }); ringing = a.saved ? s : null; if (a.said) tell(a.said); } finally { asking = false; } } drawBell(); } catch { /* the page works without it */ } }
async function ring(on) {
  if (!on) { const s = ringing; if (!s) return; await act({ do: 'push_off', endpoint: s.endpoint }); await s.unsubscribe().catch(() => {}); ringing = null; return drawBell(); }
  if (await Notification.requestPermission() !== 'granted') { tell('בלי אישור בטלפון אין התראות.'); return drawBell(); } // asked first, while the press still counts
  tell('מפעיל, זה לוקח כמה שניות…', null, true);
  let s, step = 'worker'; try { const r = await up(); step = 'subscribe'; s = await within(r.pushManager.getSubscription(), 5000) ?? await within(r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyOf(data.push) }), 20000); }
  catch (e) { S.load('studio-page', { do: 'push_stuck', step, why: e.name }).catch(() => {}); return tell('הטלפון לא הפעיל את ההתראות. סגור את האפליקציה לגמרי, פתח אותה ונסה שוב.'); }
  if (await act({ do: 'push_on', ...ids(s) })) ringing = s; else await s.unsubscribe().catch(() => {}); drawBell();
}
navigator.serviceWorker?.addEventListener('message', e => { if (/^#(?:p\d+|leads)?$/.test(e.data?.go ?? '')) { location.hash = e.data.go; if (data) refresh(true).catch(() => {}); } });

// Leads. Only as many cards as he may send now. He writes from his own phone; the page only opens the chat with the words ready.
let line = null;
const leadCard = () => { const l = data.leads, n = l.wa + l.ig, bits = [l.answered && `${l.answered === 1 ? 'אחד ענה ומחכה' : `${l.answered} ענו ומחכים`} לתשובה ממך`, n && `${n === 1 ? 'אחד חדש מחכה' : `${n} חדשים מחכים`} להודעה`].filter(Boolean); return `<section><h2>לידים</h2><ul class="films"><li><a href="#leads"><b>${esc(bits[0] ?? 'אין לידים שמחכים')}</b>${GO}${bits[1] ? `<small>${esc(bits[1])}</small>` : ''}</a></li></ul></section>`; };
const reach = (l, text) => l.phone ? `<a class="btn main" target="_blank" rel="noopener" href="https://wa.me/${encodeURIComponent(l.phone)}?text=${encodeURIComponent(text)}">לפתוח בוואטסאפ</a>` : `<a class="btn main" target="_blank" rel="noopener" data-copy="${esc(text)}" href="https://www.instagram.com/${encodeURIComponent(l.handle)}/">להעתיק ולפתוח את הפרופיל</a>`;
const answerMail = l => ['want', 'replying'].includes(l.mail_state) ? '<p class="dim">התשובה בדרך אליהם.</p>' : `<button class="btn main" data-lead="${l.id}" data-value="send">לשלוח את התשובה במייל</button>`;
const about = note => note.split('|').map(x => x.trim()).filter(Boolean).map(x => { const u = x.match(/https?:\/\/[^\s|]+/); const words = u ? x.replace(u[0], '').replace(/[:\s]+$/, '') : x; return `<li>${esc(words)}${u ? ` <a class="link" target="_blank" rel="noopener noreferrer" href="${esc(u[0])}">${esc(u[0].replace(/^https?:\/\/(www\.)?/, '').split('/')[0])}</a>` : ''}</li>`; }).join('');
const newLead = l => `<article class="lead"><h3>${esc(l.name)}<small>${esc([l.niche, l.place].filter(Boolean).join('. '))}</small></h3><p class="words" dir="auto">${esc(l.msg)}</p>
  <div class="acts">${reach(l, l.msg)}<button class="btn" data-lead="${l.id}" data-value="sent">שלחתי</button><button class="btn" data-lead="${l.id}" data-value="skip">לא מתאים</button><button class="btn" data-lead="${l.id}" data-value="dead">לא קיים</button></div><p class="dim">${{ wa_link: 'נבדק: המספר הזה מקושר לוואטסאפ באתר שלהם.', phone: 'נבדק: המספר מופיע באתר שלהם. לא ידוע אם יש עליו וואטסאפ.', ig_link: 'נבדק: החשבון מקושר מהאתר שלהם.' }[l.proof] ?? ''}</p>${l.note ? `<details><summary>למה הוא ברשימה</summary><ul class="about">${about(l.note)}</ul></details>` : ''}</article>`;
const openLead = l => `<article class="lead"><h3>${esc(l.name)}<small>${esc([l.niche, l.state === 'answered' ? `ענה ${l.when}` : `ענית ${l.when}`].filter(Boolean).join('. '))}</small></h3>
  ${l.reply ? `<p class="words them" dir="auto">${esc(l.reply)}</p>` : ''}${l.state === 'answered' ? (l.draft ? `${l.why ? `<p>${esc(l.why)}</p>` : ''}<p class="words" dir="auto">${esc(l.draft)}</p>` : `<p class="dim">${l.draft_state ? 'מכין לך תשובה. היא תופיע כאן בעוד כמה דקות.' : 'אין עדיין תשובה מוכנה.'}</p>`) : ''}
  <div class="acts">${l.state === 'answered' && l.draft ? (l.channel === 'mail' ? answerMail(l) : reach(l, l.draft)) : ''}${l.state === 'answered' ? `<button class="btn" data-lead="${l.id}" data-value="done">עניתי</button>` : ''}<button class="btn" data-lead="${l.id}" data-value="project">לפתוח פרויקט</button><button class="btn" data-lead="${l.id}" data-value="no">לא מתקדם</button></div>
  <details><summary>מה כתבתי לו</summary><p class="words" dir="auto">${esc(l.msg)}</p></details></article>`;
const until = at => { const m = Math.ceil((Date.parse(at) - Date.now()) / 6e4), d = new Date(at), t = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }); return m < 60 ? `בעוד ${m <= 1 ? 'דקה' : `${m} דקות`}` : `${d.toDateString() === new Date().toDateString() ? 'היום' : 'מחר'} ב-${t}`; };
function channel(key, title) { const c = line.channels[key];
  return `<section class="wide"><h2>${title}<small>${c.waiting === 1 ? 'אחד מחכה' : `${c.waiting} מחכים`}. ביממה האחרונה: ${c.today} מתוך ${c.max}</small></h2>
    ${c.held || (c.waiting && !c.slots) ? `<p class="hot">${c.held ? 'השליחה עצורה' : 'הגעת לקצב הבטוח'}. אפשר להמשיך ${until(c.next)}.</p>${c.held ? `<button class="btn" data-hold="${key}" data-off="1">להמשיך עכשיו</button>` : ''}` : c.cards.length ? c.cards.map(newLead).join('') : '<p class="dim">אין חדשים. החיפוש רץ לבד כל בוקר, עד שיש 30 ליום.</p>'}
    ${c.held ? '' : `<button class="link" data-hold="${key}">${title} חסם אותי, לעצור ליממה</button>`}</section>`; }
// Mails go out by themselves. Here he sees what leaves next, can take one off, and can stop everything.
function mails() { const m = line.mail; if (!m?.on) return '';
  const one = (l, off) => `<article class="lead"><h3>${esc(l.name)}<small>${esc([l.niche, l.place].filter(Boolean).join('. '))}</small></h3><p class="dim" dir="ltr">${esc(l.email)}</p><details><summary>${esc(l.subject)}</summary><p class="words" dir="auto">${esc(l.msg)}</p>${l.note ? `<ul class="about">${about(l.note)}</ul>` : ''}</details>${off ? `<div class="acts"><button class="btn" data-lead="${l.id}" data-value="skip">לא לשלוח</button></div>` : ''}</article>`;
  return `<section class="wide"><h2>מייל<small>${m.waiting === 1 ? 'אחד מחכה' : `${m.waiting} מחכים`}. ביממה האחרונה יצאו לבד: ${m.today} מתוך ${m.max}</small></h2>
    ${m.stop ? `<p class="hot">${esc(m.stop)}</p><button class="btn main" data-mail="1" data-off="1">להמשיך לשלוח</button>` : `<p>יוצאים לבד מ-<span dir="ltr">${esc(m.from)}</span> עם החתימה שלך, בשעות העבודה שלהם.</p>`}
    ${m.next.length ? `<h3>הבאים בתור</h3>${m.next.map(l => one(l, true)).join('')}` : ''}${m.sent.length ? `<details><summary>מה כבר יצא</summary>${m.sent.map(l => one(l)).join('')}</details>` : ''}
    ${m.stop ? '' : '<button class="link" data-mail="1">לעצור את המיילים</button>'}</section>`; }
function leadsPage() {
  document.title = 'לידים · הסטודיו'; if (!line) { main.innerHTML = '<div class="wrap stack"><section><h1 tabindex="-1">לידים</h1><p class="dim">טוען…</p></section></div>'; return; }
  const his = line.open.filter(l => l.state === 'answered'), theirs = line.open.filter(l => l.state === 'talk'), s = line.search, found = drafts.get('who') ?? '';
  main.innerHTML = `<div class="wrap stack leads"><section class="wide"><h1 tabindex="-1">${his.length ? (his.length === 1 ? 'ליד אחד מחכה לתשובה ממך' : `${his.length} לידים מחכים לתשובה ממך`) : 'לידים'}</h1>${his.map(openLead).join('')}</section>
    <section class="wide"><h2>מישהו ענה?</h2><p class="dim">הכי מהיר: לשלוח לבוט צילום מסך של השיחה, בלי לכתוב כלום. אפשר גם כאן:</p><form class="new" id="answered" novalidate>
      <label for="who">מי ענה<input id="who" list="names" autocomplete="off" value="${esc(found)}"></label><datalist id="names">${line.sent.map(l => `<option value="${esc(l.name)}">${esc(l.at)}</option>`).join('')}</datalist>
      <label for="they">מה כתבו<textarea id="they" maxlength="4000">${esc(drafts.get('they') ?? '')}</textarea></label><p class="err" role="alert"></p><button class="btn main">להכין תשובה</button></form></section>
    ${channel('wa', 'וואטסאפ')}${channel('ig', 'אינסטגרם')}${mails()}
    ${theirs.length ? `<section class="wide"><h2>בשיחה, מחכים להם</h2>${theirs.map(openLead).join('')}</section>` : ''}
    <section class="wide"><h2>החיפוש</h2><p>${s.wanted || s.last?.running ? 'מחפש עכשיו.' : s.last ? `החיפוש האחרון: ${esc(s.last.when)}.` : 'עוד לא היה חיפוש מכאן.'}</p>${!s.last?.running && s.last?.said ? `<p class="found">${esc(s.last.said)}</p>` : ''}${s.wanted || s.last?.running ? '' : '<button class="btn" data-search="1">לחפש עוד עכשיו</button>'}</section>
    <a class="link" href="#">לכל הפרויקטים</a></div>`;
}
async function loadLeads() { try { line = await S.load('studio-page', { do: 'leads' }); } catch (e) { if (!fail(e) && !line && onLeads()) main.innerHTML = '<div class="wrap stack"><section><h1 tabindex="-1">לידים</h1><p>הרשימה לא נטענה.</p><button class="btn" data-do="reload">לנסות שוב</button></section></div>'; return; } if (onLeads() && !document.activeElement?.closest?.('form')) { const y = scrollY; leadsPage(); scrollTo(0, y); } }

const noteRow = (n, v) => `<li>${n.at_ms !== null ? (n.version === v?.id && (isFilm(v) || isSound(v)) && v.url ? `<button class="at" data-do="seek" data-ms="${n.at_ms}" aria-label="לנגן מ-${time(n.at_ms)}">${time(n.at_ms)}</button>` : `<span class="at">${time(n.at_ms)}</span>`) : '<span class="at">כללי</span>'}
  <p>${esc(n.text)}</p>${n.state === 'new' ? `<button class="link" data-do="unnote" data-id="${n.id}">למחוק<span class="sr"> את ההערה: ${esc(n.text.slice(0, 60))}</span></button>` : `<span class="sign">${n.state === 'done' ? '✅' : '❌'}<span class="sr">${n.state === 'done' ? 'טופלה' : 'לא בוצעה'}</span></span>`}
  <small>${n.version !== v?.id && n.item ? `${esc(n.item)}. ` : ''}${n.state === 'new' ? 'עוד לא טופלה' : n.state === 'done' ? `טופלה${n.fixed_n ? ` בגרסה ${n.fixed_n}` : ''}${n.answer ? `: ${esc(n.answer)}` : ''}` : `לא בוצעה: ${esc(n.answer)}`}</small></li>`;
const writeButton = v => `<button class="btn" data-do="write">${v.url && (isFilm(v) || isSound(v)) ? 'הערה כאן' : 'לכתוב הערה'}</button>`;
const seekTo = (play, s) => { const go = () => { play.currentTime = s; }; if (play.readyState) go(); else play.addEventListener('loadedmetadata', go, { once: true }); }; // Safari forgets a second that is set too early
// The talk of a project comes by itself, apart from the page, and keeps growing while he reads or writes.
const threads = new Map(), WHO = { bar: 'אתה', claude: 'Claude', step: 'Claude עובד', mac: 'Claude Code', web: 'Claude Web' };
const clock = at => { const d = new Date(at), t = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? t : `${d.getDate()}.${d.getMonth() + 1}, ${t}`; };
const row = x => `<li class="${x.who}"><small>${WHO[x.who]} · ${clock(x.at)}</small><p>${esc(x.text)}</p>${x.detail ? `<p class="found">${esc(x.detail)}</p>` : ''}</li>`;
const talkRows = id => { const t = threads.get(id); if (!t) return '<p class="dim">טוען את השיחה…</p>'; if (!t.length) return '<p class="dim">עוד לא נכתב כאן כלום.</p>'; const old = t.slice(0, -12);
  return `${old.length ? `<details><summary>מה היה קודם (${old.length})</summary><ul>${old.map(row).join('')}</ul></details>` : ''}<ul>${t.slice(-12).map(row).join('')}</ul>`; };
async function loadTalk(id) {
  let r; try { r = await S.load('studio-page', { do: 'thread', project: id }); } catch (e) { if (!threads.has(id) && where() === id && $('#talk') && !fail(e)) $('#talk').innerHTML = '<p class="dim">השיחה לא נטענה. היא תיטען שוב לבד.</p>'; return; }
  const same = JSON.stringify(threads.get(id)) === JSON.stringify(r.thread); threads.set(id, r.thread); const box = $('#talk'); if (same || where() !== id || !box) return;
  const open = box.querySelector('details')?.open; box.innerHTML = talkRows(id); if (open && box.querySelector('details')) box.querySelector('details').open = true;
}
function page(id) {
  const p = film(id); if (!p) { main.innerHTML = '<div class="wrap stack"><section><h1 tabindex="-1">הפרויקט לא נמצא</h1><p class="dim">אולי הוא כבר נסגר.</p><a class="link" href="#">לכל הפרויקטים</a></section></div>'; return; }
  document.title = `${p.name} · הסטודיו`;
  const all = data.versions.filter(v => v.project === id), waiting = all.filter(v => ask(v.id)), v = all.find(x => x.id === picked) ?? waiting.at(-1) ?? all.find(x => x.type) ?? all[0], d = v && ask(v.id);
  const notes = data.notes.filter(n => n.project === id), mine = notes.filter(n => n.version === v?.id), other = notes.filter(n => n.version !== v?.id), openOther = other.filter(n => n.state === 'new'), newer = v && all.find(x => x.what === v.what && x.scene === v.scene && x.n > v.n);
  main.innerHTML = `<div class="stage"><div class="wrap"><h1 tabindex="-1">${esc(p.name)}<small>${esc(data.stages[p.stage])}. <span data-now="${p.id}">${esc(p.now)}</span></small></h1>
    ${v ? (v.type ? `<div class="view">${!v.url ? '<p class="none">הקובץ לא נטען. <button class="link" data-do="reload">לנסות שוב</button></p>' : isFilm(v) ? `<video id="play" src="${esc(v.url)}"${v.poster ? ` poster="${esc(v.poster)}"` : ''} controls playsinline preload="metadata" aria-label="${esc(`${p.name}, ${v.item}`)}"></video>` : isSound(v) ? `<audio id="play" src="${esc(v.url)}" controls preload="metadata" aria-label="${esc(v.item)}"></audio>` : `<img src="${esc(v.url)}" alt="${esc(`${p.name}, ${v.item}`)}">`}</div><div class="marks" id="marks" aria-hidden="true" hidden></div>` : '')
      + `<div id="writebox">${writeButton(v)}</div>` : '<p class="none">עוד אין מה לראות כאן. כשתהיה גרסה ראשונה היא תופיע במקום הזה.</p>'}
  </div></div>
  <div class="wrap stack film"><div class="stack">
    ${data.prices.filter(x => x.project === id && p.state === 'active').map(x => `<section class="now">${price(x)}</section>`).join('')}
    ${v ? `<section class="now"><h2>${esc(v.item)}</h2>${newer ? `<p class="hot">יש גרסה חדשה יותר: ${esc(newer.item)}. <button class="link" data-do="pick" data-id="${newer.id}">לעבור אליה</button></p>` : ''}${says(v)}${p.state === 'paused' && p.waiting ? '<p class="hot">הפרויקט עצור, ויש בו החלטה שמחכה לך. היא תחזור לכאן כשתלחץ "להמשיך את הפרויקט".</p>' : ''}${d ? `${answers(d)}</div>` : v.answer && v.answer !== 'note' ? `<p>✅ ענית: ${esc(v.chose ?? 'מאשר')}${v.decision ? ` <button class="link" data-do="undo" data-id="${esc(v.decision)}">לבטל את התשובה</button>` : ''}</p>` : v.answer === 'note' ? '<p class="dim">כתבת הערות, אז הגרסה הבאה תישאל שוב.</p>' : ''}</section>` : ''}
    ${mine.length ? `<section><h2>ההערות שלך לגרסה הזאת</h2><ul class="says">${mine.sort((a, b) => (a.at_ms ?? -1) - (b.at_ms ?? -1)).map(n => noteRow(n, v)).join('')}</ul></section>` : ''}
    ${openOther.length ? `<section><h2>הערות אחרות שעוד לא טופלו</h2><ul class="says">${openOther.map(n => noteRow(n, v)).join('')}</ul></section>` : ''}
    <section class="talk"><h2>השיחה עם Claude</h2><div id="talk">${talkRows(id)}</div>
      <form id="chat" data-project="${p.id}" novalidate><label for="msg">מה לעשות עכשיו<textarea id="msg" maxlength="4000">${esc(drafts.get(`c${p.id}`) ?? '')}</textarea></label><label for="bring">לצרף הקלטה, תמונה, PDF או סרטון (עד 12MB)<input id="bring" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,video/mp4,audio/*,.ogg,.opus,.m4a,.mp3"></label><p class="err" role="alert"></p><button class="btn main">לשלוח ל-Claude</button></form></section>
  </div><div class="stack">
    <section><h2>מצב הפרויקט</h2>${p.trouble ? `<p class="hot">${esc(p.trouble)}</p>` : ''}<div class="films">${stageLine(p)}</div>${[p.money && `<p${p.over ? ' class="hot"' : ''}>${esc(p.money)}</p>`, p.due && `<p>${esc(p.due)}</p>`, p.updated && `<p class="dim">עודכן ${esc(p.updated)}</p>`].filter(Boolean).join('')}
      <div class="acts"><button class="btn" data-do="state" data-id="${p.id}" data-value="${p.state === 'paused' ? 'go' : 'stop'}">${p.state === 'paused' ? 'להמשיך את הפרויקט' : 'לעצור את הפרויקט'}</button>${p.stuck && p.state === 'active' ? `<button class="btn" data-do="retry" data-id="${p.id}">לנסות שוב</button>${p.failed ? `<button class="btn" data-do="drop" data-id="${p.id}">לוותר על זה</button>` : ''}` : ''}</div></section>
    ${data.files.some(f => f.project === id) ? `<details><summary>הקבצים של הפרויקט (${data.files.filter(f => f.project === id).length})</summary><ul class="about">${data.files.filter(f => f.project === id).map(f => `<li>${f.url ? `<a class="link" target="_blank" rel="noopener" href="${esc(f.url)}">${esc(f.title)}</a>` : esc(f.title)}</li>`).join('')}</ul></details>` : ''}
    ${all.length > 1 ? `<details${newer ? ' open' : ''}><summary>כל הגרסאות (${all.length})</summary><ul class="old-v">${all.map(x => `<li><b>${esc(x.item)}${x.answer && x.answer !== 'note' ? ' ✅' : ask(x.id) ? ', מחכה לך' : ''}</b>${x.id === v.id ? '<span class="dim">מוצגת עכשיו</span>' : `<button class="link" data-do="pick" data-id="${x.id}">להציג<span class="sr"> את ${esc(x.item)}</span></button>`}</li>`).join('')}</ul></details>` : ''}
    ${other.length > openOther.length ? `<details><summary>הערות שטופלו (${other.length - openOther.length})</summary><ul class="says">${other.filter(n => n.state !== 'new').map(n => noteRow(n, v)).join('')}</ul></details>` : ''}
    <a class="link" href="#">לכל הפרויקטים</a></div></div>`;
  const play = $('#play'); if (!play) return;
  play.onloadedmetadata = () => { const at = mine.filter(n => n.at_ms !== null); if (!at.length || !Number.isFinite(play.duration)) return; const m = $('#marks'); m.innerHTML = at.map(n => `<i${n.state === 'done' ? ' class="ok"' : ''}></i>`).join(''); [...m.children].forEach((el, i) => el.style.setProperty('--p', `${Math.min(100, at[i].at_ms / play.duration / 10)}%`)); m.hidden = false; };
  play.onerror = async () => { // the address lives one hour. While he writes, only the address is replaced
    if (Date.now() - loadedAt > 5 * 6e4) { const at = play.currentTime; try { if (!$('#note')) return await refresh(true); data = await S.load('studio-page'); loadedAt = Date.now(); const url = data.versions.find(x => x.id === v.id)?.url; if (url) { play.src = url; seekTo(play, at); } } catch (e) { if (!fail(e)) tell(NET); } return; }
    if ($('.view')) $('.view').innerHTML = '<p class="none">הקובץ לא נטען. <button class="link" data-do="reload">לנסות שוב</button></p>'; };
}
// The box opens under the picture, holds the second he stopped at, and keeps his words if sending fails.
function write() {
  const play = $('#play'), id = where(), all = data.versions.filter(v => v.project === id), v = all.find(x => x.id === picked) ?? all.filter(x => ask(x.id)).at(-1) ?? all.find(x => x.type) ?? all[0], key = `v${v.id}`, ms = play ? Math.round(play.currentTime * 1000) : null, fresh = play && !ms && !play.played.length; // never played: he means the whole film
  play?.pause();
  $('#writebox').innerHTML = `<form class="write" id="note" data-version="${v.id}"${ms === null ? '' : ` data-ms="${ms}"`} novalidate><label for="say">${ms === null ? `מה לתקן: ${esc(v.item)}` : fresh ? `מה לתקן: ${esc(v.item)}` : `מה לתקן ב-${time(ms)}`}<textarea id="say" maxlength="4000">${esc(drafts.get(key) ?? '')}</textarea></label>
    ${ms === null ? '' : `<label class="whole" for="whole"><select id="whole"><option value="">רק ברגע הזה</option><option value="1"${fresh ? ' selected' : ''}>${isSound(v) ? 'בכל הקטע' : 'בכל הסרטון'}</option></select></label>`}<p class="err" role="alert"></p><div class="acts"><button class="btn main">לשמור הערה</button><button type="button" class="btn" data-do="close">סגירה</button></div></form>`;
  $('#say').oninput = e => drafts.set(key, e.target.value); $('#say').focus();
}

let gone; const tell = (text, undo, stay) => { clearTimeout(gone); toast.innerHTML = `<p>${esc(text)}</p>${undo ? `<button class="link" data-do="undo" data-id="${esc(undo)}">לבטל</button>` : ''}`; if (!stay) gone = setTimeout(() => { toast.innerHTML = ''; }, undo ? 12000 : 7000); };
const back = (id, was) => { toast.insertAdjacentHTML('beforeend', `<button class="link" data-back="${id}" data-value="un${was}">לבטל</button>`); };
const NET = 'אין חיבור לשרת. בדוק את האינטרנט ונסה שוב.', OLD = 'זה כבר השתנה. הנה המצב העדכני.';
const fail = e => { if (e instanceof S.SignedOut) { login('צריך להיכנס שוב. מה שכתבת נשמר כאן.'); return true; } if (e instanceof S.NotHere) { closed(); return true; } return false; };
// Says only what is known: saved, not saved, or not sure. form = a place for the answer when his words must stay in front of him.
async function act(body, form) {
  if (busy) { tell('רגע, הלחיצה הקודמת עוד נשמרת. לחץ שוב בעוד רגע.'); return false; }
  busy = true; tell('שומר…', null, true);
  const quiet = () => { clearTimeout(gone); toast.innerHTML = ''; };
  try {
    let r; try { r = await S.load('studio-page', body); } catch (e) {
      if (fail(e)) { quiet(); return false; }
      const old = e.message === 'bad';
      if (form && !old) { quiet(); form.textContent = 'אין תשובה מהשרת, ולא בטוח שנשמר. המילים נשארו כאן. אפשר לשלוח שוב, וזה לא יירשם פעמיים.'; return false; }
      try { await refresh(true); tell(old ? OLD : 'החיבור נקטע באמצע. מה שמופיע עכשיו הוא המצב האמיתי.'); } catch (x) { if (!fail(x)) tell(old ? OLD : 'אין תשובה מהשרת, ולא בטוח שנשמר. כשיחזור האינטרנט רענן את העמוד, ותראה מה נשמר.'); }
      return false;
    }
    if (r.saved === false && form) { quiet(); form.textContent = r.said; return false; }
    let late = ''; try { await refresh(true); } catch (e) { if (fail(e)) { tell(r.said); return true; } show(); late = '\nהמסך עוד לא התעדכן, כי אין חיבור.'; }
    tell(r.said + late, r.undo ? body.decision : null);
    if (document.activeElement === document.body) $('h1')?.focus({ preventScroll: true });
    return true;
  } finally { busy = false; }
}
// After the screen changes, another button may stand under the same finger. For a moment no answer and no price can be pressed.
function still() { calm = Date.now() + 1500; main.classList.add('calm'); setTimeout(() => { if (Date.now() >= calm - 20) main.classList.remove('calm'); }, 1500); }
function show(focus) { const id = where(), y = scrollY; id ? page(id) : onLeads() ? leadsPage() : home(); still(); if (onLeads()) loadLeads(); if (id && film(id)) loadTalk(id); if (focus) { scrollTo(0, 0); $('h1')?.focus({ preventScroll: true }); } else scrollTo(0, y); }
async function refresh(force) {
  const play = $('#play'), typing = $('#note') || document.activeElement?.id === 'find' || document.activeElement?.closest?.('form'); if (!force && (typing || (play && !play.paused))) return; // never pull the page from under him
  const at = play?.currentTime ?? 0, src = play?.id && picked; data = await S.load('studio-page'); loadedAt = Date.now(); show();
  if (at && $('#play') && src === picked) seekTo($('#play'), at);
}
// While the page is open it follows the work by itself. Words about "now" change in place; the page is drawn again only when something else is new,
// and never while he writes or watches.
const shape = d => JSON.stringify({ ...d, talks: 0, projects: d.projects.map(p => ({ ...p, now: 0, live: 0, updated: 0 })), versions: d.versions.map(v => ({ ...v, url: 0, poster: 0 })) });
let polledAt = 0;
async function follow() {
  if (document.hidden || !data || busy || !S.signedIn() || Date.now() - Math.max(polledAt, loadedAt) < (data.projects.some(p => p.live) || data.talks.length ? 15e3 : 6e4)) return;
  polledAt = Date.now(); const seen = data; let d; try { d = await S.load('studio-page'); } catch (e) { if (e.message !== 'net') fail(e); return; } if (busy || data !== seen) return; // he pressed something meanwhile, and that answer is newer
  for (const p of d.projects) { const el = main.querySelector(`[data-now="${p.id}"]`), old = film(p.id); if (el && el.textContent !== p.now) el.textContent = p.now; if (old) { old.now = p.now; old.live = p.live; } }
  if (onLeads()) loadLeads(); if (where() && film(where())) loadTalk(where()); data.talks = d.talks; const box = $('#talks'); if (box) { box.hidden = !d.talks.length; box.innerHTML = talks(d.talks); }
  const play = $('#play'); if (shape(d) === shape(data) || $('#note') || main.contains(document.activeElement?.closest?.('form')) || (play && !play.paused)) return;
  const at = play?.currentTime ?? 0, was = where(), pick = picked; data = d; loadedAt = Date.now(); const open = [...main.querySelectorAll('details')].map(x => x.open); show();
  main.querySelectorAll('details').forEach((x, i) => { if (open[i]) x.open = true; }); if (at && $('#play') && was === where() && pick === picked) seekTo($('#play'), at);
}
setInterval(follow, 5e3);
function closed() { main.innerHTML = '<div class="wrap stack"><section><h1 tabindex="-1">הסטודיו פתוח רק לעסק</h1><a class="link" href="./">למסך של הבית</a></section></div>'; }
const LOGIN = { bad: 'הקוד לא נכון או שפג תוקפו. כתוב שוב לבוט "כניסה" וקבל קוד חדש.', wait: 'היו יותר מדי ניסיונות. חכה כמה דקות ונסה שוב.', net: 'אין חיבור לשרת. בדוק את האינטרנט ונסה שוב.' };
function login(note = '') {
  document.title = 'כניסה · הסטודיו';
  main.innerHTML = `<form class="wrap login" id="login" novalidate><h1 tabindex="-1">כניסה</h1><ol><li>כתוב לבוט בוואטסאפ: <b>כניסה</b></li><li>הבוט ישלח קוד. הקלד אותו כאן.</li></ol><label for="code">הקוד מהבוט<input id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="16" dir="ltr" aria-describedby="err"></label><p class="err" id="err" role="alert">${esc(note)}</p><button class="btn main">כניסה</button></form>`;
}
async function start() {
  if (!S.signedIn()) return login();
  try { data = await S.load('studio-page'); loadedAt = Date.now(); $('#demo').hidden = !S.demo; show(true); look(); }
  catch (e) { if (!fail(e)) main.innerHTML = '<div class="wait"><p>הסטודיו לא נטען. בדוק את האינטרנט ונסה שוב.</p><button class="btn" data-do="again">לנסות שוב</button></div>'; }
}

const KIND = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf', 'video/mp4': 'mp4', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac' }, ENDS = { opus: 'ogg', ogg: 'ogg', m4a: 'm4a', mp3: 'mp3', pdf: 'pdf', jpg: 'jpg', jpeg: 'jpg', png: 'png', webp: 'webp', mp4: 'mp4', aac: 'aac', amr: 'amr' };
// One file goes straight to the private storage. Returns why it did not, or nothing.
async function bring(project, file) {
  const type = KIND[file.type] ?? ENDS[file.name.split('.').pop().toLowerCase()]; if (!type) return 'סוג קובץ שאני לא מקבל.'; if (file.size > 12 * 1048576) return 'גדול מדי. אפשר עד 12MB.';
  tell(`מעלה: ${file.name}`, null, true);
  try { const up = await S.load('studio-page', { do: 'upload', project, type, bytes: file.size }); if (!up.saved) return up.said;
    const r = await fetch(up.url, { method: 'PUT', body: file, headers: { 'Content-Type': up.type }, credentials: 'omit' }); if (!r.ok) return 'לא נשמר. נסה שוב.';
    await S.load('studio-page', { do: 'file', project, type, file: up.file, bytes: file.size, name: file.name }); } catch (e) { return fail(e) ? 'צריך להיכנס שוב.' : NET; }
}
addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, err = f.querySelector('.err'), b = f.querySelector('.btn.main'); if (b.getAttribute('aria-disabled') === 'true') return;
  const wait = on => { b.setAttribute('aria-disabled', on); }; err.textContent = '';
  if (f.id === 'login') { const code = $('#code'); if (!code.value.trim()) { err.textContent = 'צריך להקליד את הקוד שהבוט שלח.'; code.focus(); return; } wait(true); let r; try { r = await S.signIn(code.value); } catch { r = 'net'; } if (r === 'ok') return start(); wait(false); err.textContent = LOGIN[r]; code.focus(); code.select(); return; }
  if (f.id === 'note') { const say = $('#say'); if (!say.value.trim()) { err.textContent = 'כתוב מה לתקן.'; say.focus(); return; } wait(true); const key = `v${f.dataset.version}`, whole = $('#whole')?.value;
    picked = Number(f.dataset.version); const ok = await act({ do: 'note', version: Number(f.dataset.version), text: say.value, ...(f.dataset.ms && !whole ? { at_ms: Number(f.dataset.ms) } : {}) }, err); if (ok) drafts.delete(key); else wait(false); return; }
  if (f.id === 'chat') { const m = $('#msg'), key = `c${f.dataset.project}`; const picked_ = [...$('#bring').files]; if (!m.value.trim() && !picked_.length) { err.textContent = 'כתוב מה לעשות.'; m.focus(); return; } wait(true); drafts.set(key, m.value); const project = Number(f.dataset.project), words = m.value.trim() ? m.value : 'תעבור על הקבצים שהוספתי, ותגיד לי מה צריך לעשות.';
    for (const file of picked_) { const why = await bring(project, file); if (why) { err.textContent = `${file.name}: ${why}`; wait(false); return; } } $('#bring').value = '';
    if (await act({ do: 'task', project, text: words }, err)) { drafts.delete(key); if ($('#msg')) $('#msg').value = ''; } else wait(false); return; }
  if (f.id === 'answered') { const who = $('#who'), they = $('#they'), l = line.sent.find(x => x.name === who.value.trim()) ?? line.open.find(x => x.name === who.value.trim()); if (!l) { err.textContent = 'בחר שם מהרשימה שנפתחת.'; who.focus(); return; } if (!they.value.trim()) { err.textContent = 'הדבק מה הם כתבו.'; they.focus(); return; }
    wait(true); drafts.set('who', who.value); drafts.set('they', they.value); if (await act({ do: 'lead', lead: l.id, value: 'reply', text: they.value }, err)) { drafts.delete('who'); drafts.delete('they'); if ($('#who')) { $('#who').value = ''; $('#they').value = ''; } loadLeads(); } else wait(false); return; }
  if (f.id === 'new') { const to = $('#to').value, name = $('#name'), what = $('#what');
    if (!to && !name.value.trim()) { err.textContent = 'כתוב שם לפרויקט.'; name.focus(); return; } if (to && !what.value.trim()) { err.textContent = 'כתוב מה לעשות.'; what.focus(); return; }
    wait(true); drafts.set('new', what.value); drafts.set('name', name.value); const ok = await act(to ? { do: 'task', project: Number(to), text: what.value } : { do: 'new', name: name.value, text: what.value }, err); if (ok) { drafts.delete('new'); drafts.delete('name'); if ($('#what')) { $('#what').value = ''; $('#name').value = ''; } } else wait(false); }
});
addEventListener('change', e => { if (e.target.id !== 'to') return; const task = !!e.target.value; $('#namebox').hidden = task; $('#whatlabel').textContent = task ? 'מה לעשות' : 'מה הלקוח ביקש'; $('#new .btn').textContent = task ? 'להוסיף משימה' : 'לפתוח'; });
addEventListener('input', e => { if (e.target.id === 'find') { drafts.set('find', e.target.value); $('#found').innerHTML = filmRows(); return; } if (['who', 'they'].includes(e.target.id)) drafts.set(e.target.id, e.target.value); if (e.target.id === 'msg') drafts.set(`c${e.target.closest('form').dataset.project}`, e.target.value); if (e.target.id === 'what') drafts.set('new', e.target.value); if (e.target.id === 'name') drafts.set('name', e.target.value); });
addEventListener('click', async e => {
  const a = e.target.closest('a[data-version]'); if (a) { picked = Number(a.dataset.version); if (a.dataset.note) addEventListener('hashchange', () => write(), { once: true }); return; }
  const bl = e.target.closest('[data-bell]'); if (bl) { if (bl.getAttribute('aria-disabled') === 'true') return; bl.setAttribute('aria-disabled', 'true'); await ring(bl.dataset.bell === 'on'); bl.removeAttribute('aria-disabled'); return; }
  const copy = e.target.closest('[data-copy]'); if (copy) { navigator.clipboard?.writeText(copy.dataset.copy).then(() => tell('ההודעה הועתקה. הדבק אותה בצ׳אט, ואז חזור ולחץ "שלחתי".'), () => tell('לא הצלחתי להעתיק. סמן את ההודעה והעתק ביד.')); return; } // the link itself opens the profile
  const p = e.target.closest('[data-lead],[data-hold],[data-search],[data-mail]'); if (p) { const { lead, value, hold, off, mail } = p.dataset, text = value === 'send' ? line.open.find(x => x.id === Number(lead))?.draft : undefined; p.setAttribute('aria-disabled', 'true'); if (await act(lead ? { do: 'lead', lead: Number(lead), value, ...(text ? { text } : {}) } : mail ? { do: 'mail_hold', off: Boolean(off) } : hold ? { do: 'leads_hold', channel: hold, off: Boolean(off) } : { do: 'leads_search' })) { if (['sent', 'skip', 'dead'].includes(value)) back(Number(lead), value === 'dead' ? 'skip' : value); await loadLeads(); } p.removeAttribute('aria-disabled'); return; }
  const u = e.target.closest('[data-back]'); if (u) { await act({ do: 'lead', lead: Number(u.dataset.back), value: u.dataset.value }); return loadLeads(); }
  const b = e.target.closest('[data-do]'); if (!b) return; const { do: what, id, value } = b.dataset;
  if (what === 'write') return write(); if (what === 'close') { const id = where(), v = data.versions.find(x => x.id === Number($('#note')?.dataset.version)); if (!id || !v) return show(); $('#writebox').innerHTML = writeButton(v); $('#writebox button').focus(); return; } if (what === 'again') return start();
  if (what === 'reload') { try { await refresh(true); } catch (x) { if (!fail(x)) tell(NET); } return; }
  if (what === 'pick') { picked = Number(id); return show(true); }
  if (what === 'seek') { const p = $('#play'); seekTo(p, Number(b.dataset.ms) / 1000); p.play().catch(() => {}); p.scrollIntoView({ block: 'center' }); return; }
  if (['make', 'answer'].includes(what) && Date.now() < calm) return;
  b.setAttribute('aria-disabled', 'true'); toast.innerHTML = '';
  if (what === 'answer') await act({ do: 'answer', decision: id, value }); if (what === 'undo') await act({ do: 'undo', decision: id }); if (what === 'make') await act({ do: 'make', make: id, value }); if (['retry', 'drop'].includes(what)) await act({ do: what, project: Number(id) });
  if (what === 'unnote') await act({ do: 'unnote', note: Number(id) }); if (what === 'state') await act({ do: 'state', project: Number(id), value });
  b.removeAttribute('aria-disabled');
});
addEventListener('hashchange', () => { if (!data) return; const id = where(); if (picked && data.versions.find(v => v.id === picked)?.project !== id) picked = null; show(true); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && data && Date.now() - loadedAt > 6e4) refresh().catch(fail); });
start();
