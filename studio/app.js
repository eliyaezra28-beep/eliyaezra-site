/* אפליקציית ניהול ההכנסות של אליה עזרא סטודיו.
   הנתונים נשמרים בשרת (Cloudflare Worker + D1) ובעותק מקומי במכשיר. */
(() => {
'use strict';

// ---------- הגדרות ----------
const DEFAULT_API = 'https://studio-api.eliyaezra28.workers.dev';
const API = (localStorage.getItem('studio.api') || DEFAULT_API).replace(/\/+$/, '');
const LS = { token: 'studio.token', cache: 'studio.cache', contacts: 'studio.contacts', feedKey: 'studio.feedKey' };

const PAY = [
  { k: 'deposit',   t: 'מקדמה',                   c: '#5aa9ff' },
  { k: 'partial',   t: 'תשלום חלקי',              c: '#b694ff' },
  { k: 'full',      t: 'תשלום מלא',               c: '#3ecf8e' },
  { k: 'paid',      t: 'שולם',                    c: '#3ecf8e' },
  { k: 'unpaid',    t: 'לא שולם',                 c: '#ff6b52' },
  { k: 'waiting',   t: 'ממתין לתשלום',            c: '#f29a3a' },
  { k: 'materials', t: 'ממתין לחומרים מהלקוח',    c: '#f4c54a' },
  { k: 'master',    t: 'מוכן ממתין למאסטר',       c: '#9fd3ff' },
  { k: 'net30',     t: 'שוטף +30',                c: '#ffad5c' },
  { k: 'net45',     t: 'שוטף +45',                c: '#ffad5c' },
];
const WORK = [
  { k: 'open',      t: 'פתוחה',                   c: '#5aa9ff' },
  { k: 'progress',  t: 'בעבודה',                  c: '#ffad5c' },
  { k: 'stuck',     t: 'תקוע',                    c: '#ff6b52' },
  { k: 'materials', t: 'ממתין לחומרים מהלקוח',    c: '#f4c54a' },
  { k: 'closed',    t: 'סגורה',                   c: '#8d7f75' },
];
const payOf = (k) => PAY.find((p) => p.k === k) || PAY[5];
const workOf = (k) => WORK.find((w) => w.k === k) || WORK[0];
const DEFAULT_WA = 'היי {שם} 👋\nכאן קלודט, המזכירה הדיגיטלית של אליה עזרא סטודיו 🤖\n\nמזכירה לך שנשארה יתרה של *{יתרה}* עבור {עבודה}\n📅 מועד התשלום: {מועד}\n\nאם כבר שילמת, אפשר להתעלם מההודעה 🙏\nיום נפלא!';
const OLD_WA = ['היי {שם}, מה שלומך? רק מזכיר לגבי {עבודה}: נשארה יתרה של {יתרה}{עד_תאריך}. תודה רבה, אליה', 'היי {שם}, מה שלומך? רציתי להזכיר לגבי {עבודה}. נשארה יתרה של {יתרה}{עד_תאריך}. אפשר להעביר בביט, בפייבוקס או בהעברה בנקאית. תודה רבה, אליה'];

// ---------- מצב ----------
let token = localStorage.getItem(LS.token) || '';
let data = null;        // { v, clients, jobs, services, settings, deleted }
let ver = 0;
let contacts = [];
let tab = 'dash';
let jobFilter = { work: 'active', pay: 'all', q: '' };
let clientQ = '';
let saveTimer = null, saving = false, dirty = false;

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const now = () => Date.now();

// ---------- תאריכים וסכומים ----------
function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function addDays(d, n) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function diffDays(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5); }
const fd = (d) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(2, 4)}` : '');
const fmt = (n) => Math.round(n || 0).toLocaleString('en-US');
const money = (n) => `<span class="num">${fmt(n)} ₪</span>`;
const moneyT = (n) => `${fmt(n)} ₪`;

const paidOf = (j) => (j.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
const priceOf = (j) => (j.price === '' || j.price == null ? null : Number(j.price));
const leftOf = (j) => { const p = priceOf(j); return p == null ? null : Math.max(0, p - paidOf(j)); };
const owes = (j) => !j.archived && j.payStatus !== 'paid' && (leftOf(j) == null || leftOf(j) > 0);
function dueOf(j) {
  if (j.dueDate) return j.dueDate;
  const t = j.payStatus === 'net30' ? 30 : j.payStatus === 'net45' ? 45 : 0;
  return t && j.demandDate ? addDays(j.demandDate, t) : null;
}
function dueInfo(j) {
  const due = dueOf(j);
  if (!due || !owes(j)) return null;
  const d = diffDays(today(), due);
  if (d < 0) return { cls: 'late', text: `באיחור של ${-d} ${-d === 1 ? 'יום' : 'ימים'}`, d, due };
  if (d === 0) return { cls: 'late', text: 'היום יום התשלום', d, due };
  return { cls: d <= 3 ? 'near' : '', text: d === 1 ? 'נותר יום אחד לתשלום' : `נותרו ${d} ימים לתשלום`, d, due };
}
const clientById = (id) => data.clients.find((c) => c.id === id);
const jobsOf = (cid) => data.jobs.filter((j) => j.clientId === cid && !j.archived);
const serviceName = (j) => j.title || j.serviceName || 'סוג העבודה לא נמסר';

// ---------- תקשורת ----------
async function api(path, opts = {}) {
  if (window.STUDIO_DEMO_API) return window.STUDIO_DEMO_API(path, opts);
  const r = await fetch(API + path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  let j = {};
  try { j = await r.json(); } catch {}
  if (r.status === 401 && path !== '/api/login') { logout(true); throw new Error('unauthorized'); }
  if (!r.ok) { const e = new Error(j.error || 'http_' + r.status); e.status = r.status; e.body = j; throw e; }
  return j;
}

function setSync(state, text) {
  const el = $('#sync');
  el.className = 'sync ' + state;
  $('span', el).textContent = text;
}

function emptyData() {
  return { v: 1, clients: [], jobs: [], services: (window.STUDIO_SERVICES || []).map((s) => ({ ...s })), settings: { wa: DEFAULT_WA }, deleted: {} };
}
function normalize(d) {
  d = d || emptyData();
  d.clients ||= []; d.jobs ||= []; d.deleted ||= {}; d.settings ||= {};
  if (!d.services || !d.services.length) d.services = (window.STUDIO_SERVICES || []).map((s) => ({ ...s }));
  if (!d.settings.wa || OLD_WA.includes(d.settings.wa)) d.settings.wa = DEFAULT_WA;
  return d;
}

// מיזוג בין שני עותקים לפי זמן עדכון של כל פריט (למקרה ששני מכשירים ערכו במקביל)
function merge(a, b) {
  const out = normalize(JSON.parse(JSON.stringify(b)));
  const del = { ...(a.deleted || {}), ...(b.deleted || {}) };
  for (const key of ['clients', 'jobs']) {
    const map = new Map();
    for (const it of b[key] || []) map.set(it.id, it);
    for (const it of a[key] || []) { const o = map.get(it.id); if (!o || (it.u || 0) > (o.u || 0)) map.set(it.id, it); }
    out[key] = [...map.values()].filter((it) => !(del[it.id] && del[it.id] >= (it.u || 0)));
  }
  out.deleted = del;
  if ((a.settingsU || 0) > (b.settingsU || 0)) { out.settings = a.settings; out.services = a.services; out.settingsU = a.settingsU; }
  return out;
}

function persistLocal() {
  try { localStorage.setItem(LS.cache, JSON.stringify({ data, ver, dirty })); } catch {}
}
function changed() {
  dirty = true;
  persistLocal();
  render();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 700);
}
async function save() {
  if (saving) { saveTimer = setTimeout(save, 500); return; }
  if (!dirty) return;
  saving = true;
  setSync('busy', 'שומר…');
  try {
    const r = await api('/api/data', { method: 'PUT', body: { data, baseVer: ver } });
    ver = r.ver; dirty = false;
    setSync('ok', 'נשמר בענן');
  } catch (e) {
    if (e.status === 409 && e.body) {
      data = merge(data, normalize(e.body.data));
      ver = e.body.ver;
      saving = false;
      persistLocal(); render();
      return save();
    }
    setSync('off', 'שמור במכשיר, לא בענן');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 15000);
  } finally {
    saving = false;
    persistLocal();
  }
}
async function load() {
  // קודם מה שבמכשיר, כדי שהמסך יעלה מיד
  try {
    const c = JSON.parse(localStorage.getItem(LS.cache) || 'null');
    if (c && c.data) { data = normalize(c.data); ver = c.ver || 0; dirty = !!c.dirty; render(); }
  } catch {}
  try { contacts = JSON.parse(localStorage.getItem(LS.contacts) || '[]'); } catch {}
  setSync('busy', 'מסנכרן…');
  try {
    const r = await api('/api/data');
    const server = normalize(r.data);
    if (!data) data = server;
    else if (dirty) data = merge(data, server);
    else data = server;
    ver = r.ver || 0;
    persistLocal(); render();
    if (dirty) save(); else setSync('ok', 'נשמר בענן');
  } catch (e) {
    if (e.message === 'unauthorized') return;
    if (!data) { data = emptyData(); render(); }
    setSync('off', 'אין חיבור לשרת');
  }
  api('/api/contacts').then((r) => { if (r.contacts?.length) { contacts = r.contacts; localStorage.setItem(LS.contacts, JSON.stringify(contacts)); } }).catch(() => {});
}

// ---------- כניסה ----------
async function showLogin() {
  $('#app').hidden = true;
  $('#login').hidden = false;
  let setup = true;
  try { setup = (await api('/api/status')).setup; } catch { $('#loginErr').textContent = 'אין חיבור לשרת. בדוק את האינטרנט ונסה שוב.'; }
  const first = !setup;
  $('#loginTitle').textContent = first ? 'הגדרת סיסמה' : 'כניסה לניהול';
  $('#loginLead').textContent = first ? 'פעם ראשונה כאן. בחר סיסמה של 6 תווים לפחות. היא תשמש אותך בכל המכשירים.' : 'הזן את הסיסמה שלך.';
  $('#pw2wrap').hidden = !first;
  $('#pw1').autocomplete = first ? 'new-password' : 'current-password';
  $('#loginBtn').textContent = first ? 'שמירה וכניסה' : 'כניסה';
  $('#loginForm').onsubmit = async (ev) => {
    ev.preventDefault();
    const p1 = $('#pw1').value, p2 = $('#pw2').value;
    $('#loginErr').textContent = '';
    if (first && p1 !== p2) { $('#loginErr').textContent = 'הסיסמאות לא זהות.'; return; }
    $('#loginBtn').disabled = true;
    try {
      const r = await api(first ? '/api/setup' : '/api/login', { method: 'POST', body: { password: p1 } });
      token = r.token; localStorage.setItem(LS.token, token);
      $('#pw1').value = $('#pw2').value = '';
      start();
    } catch (e) {
      $('#loginErr').textContent = e.message === 'bad_password' ? 'הסיסמה לא נכונה.' : e.message === 'short_password' ? 'הסיסמה קצרה מדי.' : 'משהו השתבש. נסה שוב.';
    } finally { $('#loginBtn').disabled = false; }
  };
}
function logout(expired) {
  token = ''; localStorage.removeItem(LS.token);
  if (expired) toast('צריך להתחבר מחדש');
  showLogin();
}
function start() {
  $('#login').hidden = true;
  $('#app').hidden = false;
  const v = new URLSearchParams(location.search).get('view');
  if (v === 'alerts') setTimeout(openAlerts, 300);
  load();
  registerSW();
}

// ---------- רינדור ----------
function render() {
  if (!data) return;
  $$('.tabs [data-tab]').forEach((b) => (b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  const m = $('#main');
  m.innerHTML = tab === 'dash' ? viewDash() : tab === 'jobs' ? viewJobs() : tab === 'clients' ? viewClients() : viewSettings();
  bindMain();
  const a = alerts();
  $('#bellCount').hidden = !a.length;
  $('#bellCount').textContent = a.length;
}

function alerts() {
  const out = [];
  const t = today();
  for (const j of data.jobs) {
    if (j.archived) continue;
    const c = clientById(j.clientId);
    const di = dueInfo(j);
    if (di && di.d <= 3) out.push({ cls: di.d <= 0 ? 'late' : 'near', job: j, client: c, text: di.text, sort: di.d });
    if (j.reminderDate && j.reminderDate <= t && !j.reminderDone) out.push({ cls: 'rem', job: j, client: c, text: j.reminderNote || 'תזכורת', sort: -999 + diffDays(j.reminderDate, t) * -1 });
  }
  return out.sort((a, b) => a.sort - b.sort);
}

function totals() {
  let left = 0, unknown = 0, open = 0, late = 0, month = 0;
  const mk = today().slice(0, 7);
  for (const j of data.jobs) {
    for (const p of j.payments || []) if ((p.date || '').startsWith(mk)) month += Number(p.amount) || 0;
    if (j.archived) continue;
    if (j.workStatus !== 'closed') open++;
    if (owes(j)) {
      const l = leftOf(j);
      if (l == null) unknown++; else left += l;
      const di = dueInfo(j);
      if (di && di.d < 0) late++;
    }
  }
  return { left, unknown, open, late, month };
}

function payPill(k) { const p = payOf(k); return `<span class="pill" style="color:${p.c}"><i></i><span style="color:var(--ink)">${p.t}</span></span>`; }
function workPill(k) { const w = workOf(k); return `<span class="pill" style="color:${w.c}"><i></i><span style="color:var(--ink)">${w.t}</span></span>`; }

function jobBlock(j, showClient) {
  const price = priceOf(j), paid = paidOf(j), left = leftOf(j);
  const di = dueInfo(j);
  const net = j.payStatus === 'net30' || j.payStatus === 'net45';
  const c = showClient ? clientById(j.clientId) : null;
  const pct = price ? Math.min(100, Math.round((paid / price) * 100)) : 0;
  let termsLine = '';
  if (net && j.demandDate) termsLine = `<span class="terms">${j.payStatus === 'net30' ? 30 : 45} יום מהדרישה · ${fd(dueOf(j))}</span>`;
  else if (j.dueDate && owes(j)) termsLine = `<span class="terms">לתשלום עד ${fd(j.dueDate)}</span>`;
  return `<button class="job" type="button" data-job="${j.id}">
    <div class="jt"><div><b>${esc(serviceName(j))}</b>${c ? `<div class="who">${esc(c.name)}</div>` : ''}</div></div>
    <div class="pills">${payPill(j.payStatus)}${j.workStatus && j.workStatus !== 'open' ? workPill(j.workStatus) : workPill('open')}${termsLine}${di ? `<span class="due ${di.cls}">${di.text}</span>` : ''}</div>
    <div class="nums">
      <div><span>מחיר כולל</span><b>${price == null ? 'לא ידוע' : money(price)}</b></div>
      <div><span>התקבל עד כה</span><b>${money(paid)}</b></div>
      <div class="left"><span>יתרה לתשלום</span><b>${left == null ? 'לא ידוע' : money(left)}</b></div>
    </div>
    ${price ? `<div class="bar"><i style="width:${pct}%"></i></div>` : ''}
    ${j.date ? `<div class="jdate">תאריך העבודה: ${fd(j.date)}</div>` : ''}
  </button>`;
}

function clientCard(c, jobs) {
  const bal = jobs.filter(owes).reduce((s, j) => s + (leftOf(j) || 0), 0);
  const unk = jobs.some((j) => owes(j) && leftOf(j) == null);
  const anyOwes = jobs.some(owes);
  return `<article class="ccard">
    <button class="chead" type="button" data-client="${c.id}">
      <span class="av">${esc((c.name || '?').trim().charAt(0))}</span>
      <span class="cname"><b>${esc(c.name)}</b><span>${jobs.length === 1 ? 'עבודה אחת' : jobs.length + ' עבודות'}</span></span>
      <span class="cbal"><b>${money(bal)}${unk ? ' +' : ''}</b><span>יתרה לגבייה</span></span>
    </button>
    ${anyOwes ? `<div class="cact">
      <button class="btn sm paidbtn" type="button" data-paid="${c.id}">שולם</button>
      <button class="btn sm wa" type="button" data-wa="${c.id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.3-.5.1-1 .1-1.7-.1a15 15 0 0 1-1.5-.6 11.9 11.9 0 0 1-4.6-4.1c-.3-.5-1-1.5-1-2.8s.7-2 .9-2.3c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.3.5-.4.5c-.2.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.2 1.4 2.5 1.5.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2 1c.3.1.5.2.5.3.1.2.1.8-.1 1.4z"/></svg>תזכורת תשלום</button>
    </div>` : ''}
    ${jobs.map((j) => jobBlock(j, false)).join('')}
  </article>`;
}

function viewDash() {
  const t = totals();
  const a = alerts();
  const groups = new Map();
  for (const j of data.jobs) {
    if (j.archived || !owes(j)) continue;
    if (!groups.has(j.clientId)) groups.set(j.clientId, []);
    groups.get(j.clientId).push(j);
  }
  const cards = [...groups.entries()]
    .map(([cid, jobs]) => ({ c: clientById(cid) || { id: cid, name: 'לקוח שנמחק' }, jobs, bal: jobs.reduce((s, j) => s + (leftOf(j) || 0), 0), first: Math.min(...jobs.map((j) => dueInfo(j)?.d ?? 9999)) }))
    .sort((x, y) => (x.c.name || '').localeCompare(y.c.name || '', 'he'));   // לפי א-ב (ביקשת 16.12.26); הדחופים מופיעים ב״דורש טיפול״
  return `
  <section class="hero">
    <div class="lbl">סה״כ יתרה לגבייה</div>
    <div class="big">${money(t.left)}</div>
    ${t.unknown ? `<p class="hint" style="margin:-8px 0 14px">ועוד ${t.unknown} ${t.unknown === 1 ? 'עבודה' : 'עבודות'} בסכום לא ידוע</p>` : ''}
    <div class="stats">
      <div class="stat"><div class="v">${money(t.month)}</div><div class="k">התקבל החודש</div></div>
      <div class="stat"><div class="v">${t.open}</div><div class="k">עבודות פתוחות</div></div>
      <div class="stat ${t.late ? 'warn' : ''}"><div class="v">${t.late}</div><div class="k">באיחור בתשלום</div></div>
    </div>
  </section>
  ${a.length ? `<h2 class="h">דורש טיפול <small>${a.length}</small></h2><div class="list">${a.slice(0, 5).map(alertRow).join('')}</div>${a.length > 5 ? `<button class="btn sm o more" data-open-alerts type="button">הצג את כל ${a.length}</button>` : ''}` : ''}
  <h2 class="h">לקוחות עם יתרה <small>${cards.length}</small></h2>
  ${cards.length ? `<div class="cgrid">${cards.map((x) => clientCard(x.c, x.jobs)).join('')}</div>` : `<div class="empty">אין כרגע יתרות פתוחות. כדי להוסיף עבודה לחץ על הפלוס למטה.</div>`}`;
}
function alertRow(a) {
  return `<button class="alert ${a.cls}" type="button" data-job="${a.job.id}"><span class="ic"></span><span class="grow"><b>${esc(a.client?.name || '')}</b> · ${esc(serviceName(a.job))}<br><span class="dim">${esc(a.text)}${a.cls !== 'rem' && leftOf(a.job) != null ? ' · ' + moneyT(leftOf(a.job)) : ''}</span></span></button>`;
}

function viewJobs() {
  const q = jobFilter.q.trim();
  let list = data.jobs.filter((j) => !j.archived || jobFilter.work === 'archived');
  if (jobFilter.work === 'active') list = list.filter((j) => j.workStatus !== 'closed' || owes(j));
  else if (jobFilter.work === 'archived') list = list.filter((j) => j.archived);
  else if (jobFilter.work !== 'all') list = list.filter((j) => (j.workStatus || 'open') === jobFilter.work);
  if (jobFilter.pay === 'owes') list = list.filter(owes);
  else if (jobFilter.pay !== 'all') list = list.filter((j) => j.payStatus === jobFilter.pay);
  if (q) list = list.filter((j) => (serviceName(j) + ' ' + (clientById(j.clientId)?.name || '') + ' ' + (j.notes || '')).includes(q));
  list.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.u || 0) - (a.u || 0));
  const wchips = [['active', 'פעילות'], ['all', 'הכול'], ...WORK.map((w) => [w.k, w.t]), ['archived', 'בארכיון']];
  const pchips = [['all', 'כל התשלומים'], ['owes', 'יש יתרה'], ...PAY.map((p) => [p.k, p.t])];
  return `
  <h2 class="h" style="margin-top:6px">עבודות <small>${list.length}</small></h2>
  <input class="search" type="search" id="jobQ" placeholder="חיפוש לפי לקוח או עבודה" value="${esc(jobFilter.q)}">
  <div class="chips" style="margin-bottom:10px">${wchips.map(([k, t]) => `<button class="chip" type="button" data-wf="${k}" aria-pressed="${jobFilter.work === k}">${t}</button>`).join('')}</div>
  <div class="chips" style="margin-bottom:16px">${pchips.map(([k, t]) => `<button class="chip" type="button" data-pf="${k}" aria-pressed="${jobFilter.pay === k}">${t}</button>`).join('')}</div>
  ${list.length ? `<div class="ccard jlist">${list.map((j) => jobBlock(j, true)).join('')}</div>` : `<div class="empty">אין עבודות שמתאימות לסינון.</div>`}`;
}

function viewClients() {
  const q = clientQ.trim();
  let list = data.clients.slice();
  if (q) list = list.filter((c) => (c.name + ' ' + (c.phone || '')).includes(q));
  const rows = list.map((c) => {
    const js = jobsOf(c.id);
    return { c, js, bal: js.filter(owes).reduce((s, j) => s + (leftOf(j) || 0), 0) };
  }).sort((a, b) => (a.c.name || '').localeCompare(b.c.name || '', 'he'));   // לפי א-ב
  return `
  <h2 class="h" style="margin-top:6px">לקוחות <small>${data.clients.length}</small></h2>
  <input class="search" type="search" id="clientQ" placeholder="חיפוש לקוח" value="${esc(clientQ)}">
  <button class="btn o wide" type="button" id="addClient" style="margin-bottom:14px">לקוח חדש מאנשי הקשר</button>
  ${rows.length ? `<div class="list">${rows.map(({ c, js, bal }) => `<button class="item" type="button" data-client="${c.id}"><span class="av">${esc(c.name.trim().charAt(0))}</span><span class="grow"><b>${esc(c.name)}</b><span>${js.length} עבודות${c.phone ? ' · <span class="num">' + esc(c.phone) + '</span>' : ''}</span></span>${bal ? `<b style="color:var(--am)">${money(bal)}</b>` : ''}</button>`).join('')}</div>` : `<div class="empty">${q ? 'לא נמצא לקוח בשם הזה.' : 'עדיין אין לקוחות.'}</div>`}`;
}

function viewSettings() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return `
  <h2 class="h" style="margin-top:6px">הגדרות</h2>
  <div class="sgrid">
  <div class="sec ccard" style="padding:16px">
    <h3>התראות לאייפון</h3>
    ${ios && !standalone ? `<p class="hint">כדי לקבל התראות באייפון צריך קודם להוסיף את האפליקציה למסך הבית: בספארי לוחצים על כפתור השיתוף ואז על ״הוספה למסך הבית״. אחר כך פותחים אותה מהאייקון וחוזרים לכאן.</p>` : ''}
    <p class="hint">כל בוקר ב־9:00 תקבל התראה על תשלומים שהגיע זמנם, תשלומים שמתקרבים (עד 3 ימים) ותזכורות שקבעת.</p>
    <p class="hint">מצב: ${perm === 'granted' ? 'התראות מופעלות במכשיר הזה' : perm === 'denied' ? 'ההתראות חסומות. אפשר לפתוח אותן בהגדרות האייפון, תחת ״התראות״.' : perm === 'unsupported' ? 'הדפדפן הזה לא תומך בהתראות' : 'עדיין לא הופעלו'}</p>
    <div class="actions"><button class="btn p sm" type="button" id="enablePush">הפעלת התראות</button><button class="btn sm" type="button" id="testPush">שליחת התראת בדיקה</button></div>
  </div>
  <div class="sec ccard" style="padding:16px">
    <h3>אנשי קשר</h3>
    <p class="hint">${contacts.length ? `שמורים ${contacts.length.toLocaleString('en-US')} אנשי קשר לבחירה מהירה של לקוח.` : 'עוד לא נטענו אנשי קשר.'} כדי לעדכן, ייצא מהאייפון קובץ vCard (‏.vcf) וטען אותו כאן.</p>
    <label class="btn o sm" style="width:max-content">טעינת קובץ אנשי קשר<input type="file" id="vcf" accept=".vcf,text/vcard,text/x-vcard" hidden></label>
  </div>
  <div class="sec ccard" style="padding:16px">
    <h3>הודעת תזכורת תשלום בוואטסאפ</h3>
    <label class="field"><textarea id="waTpl" rows="9">${esc(data.settings.wa)}</textarea></label>
    <p class="hint">משתנים: {שם} {עבודה} {יתרה} {מועד}. שורה עם {מועד} נמחקת כשאין תאריך יעד. כוכביות = הדגשה בוואטסאפ.</p>
    <button class="btn sm" type="button" id="waReset" style="width:max-content">חזרה לנוסח הרגיל</button>
  </div>
  <div class="sec ccard" style="padding:16px">
    <h3>שירותים ומחירים</h3>
    <p class="hint">${data.services.length} שירותים, לפי המחירון באתר. המחיר נכנס אוטומטית לעבודה חדשה ואפשר לשנות אותו בכל עבודה.</p>
    <button class="btn o sm" type="button" id="editServices" style="width:max-content">עריכת שירותים</button>
  </div>
  <div class="sec ccard" style="padding:16px">
    <h3>גיבוי</h3>
    <p class="hint">השרת שומר גיבוי יומי אוטומטי. אפשר גם להוריד עותק לקובץ.</p>
    <div class="actions"><button class="btn sm" type="button" id="exportJson">הורדת גיבוי</button><label class="btn sm">שחזור מקובץ<input type="file" id="importJson" accept="application/json,.json" hidden></label></div>
  </div>
  <div class="sec ccard" style="padding:16px">
    <h3>חשבון</h3>
    <div class="actions"><button class="btn sm" type="button" id="changePw">שינוי סיסמה</button><button class="btn sm danger" type="button" id="logoutBtn">יציאה</button></div>
  </div>
  </div>
  <p class="hint" style="text-align:center;margin-top:18px">שרת: <span class="num">${esc(API.replace('https://', ''))}</span></p>`;
}

// ---------- אירועים במסך הראשי ----------
function bindMain() {
  const m = $('#main');
  $$('[data-job]', m).forEach((b) => b.onclick = () => openJob(b.dataset.job));
  $$('[data-client]', m).forEach((b) => b.onclick = () => openClient(b.dataset.client));
  $$('[data-wa]', m).forEach((b) => b.onclick = (e) => { e.stopPropagation(); waRemind(b.dataset.wa); });
  $$('[data-paid]', m).forEach((b) => b.onclick = (e) => { e.stopPropagation(); markClientPaid(b.dataset.paid); });
  $$('[data-open-alerts]', m).forEach((b) => b.onclick = openAlerts);
  $$('[data-wf]', m).forEach((b) => b.onclick = () => { jobFilter.work = b.dataset.wf; render(); });
  $$('[data-pf]', m).forEach((b) => b.onclick = () => { jobFilter.pay = b.dataset.pf; render(); });
  const jq = $('#jobQ'); if (jq) jq.oninput = debounceInput(jq, (v) => { jobFilter.q = v; });
  const cq = $('#clientQ'); if (cq) cq.oninput = debounceInput(cq, (v) => { clientQ = v; });
  const ac = $('#addClient'); if (ac) ac.onclick = () => pickClient((c) => openClient(c.id));
  if (tab === 'settings') bindSettings();
}
function debounceInput(el, set) {
  let t;
  return () => { clearTimeout(t); t = setTimeout(() => { set(el.value); const pos = el.selectionStart; render(); const n = $('#' + el.id); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch {} } }, 250); };
}

// ---------- חלון תחתון ----------
let sheetOnClose = null;
function openSheet(title, html, onClose) {
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  $('#sheet').hidden = false; $('#sheetBg').hidden = false;
  document.body.style.overflow = 'hidden';
  sheetOnClose = onClose || null;
  return $('#sheetBody');
}
function closeSheet() {
  $('#sheet').hidden = true; $('#sheetBg').hidden = true;
  document.body.style.overflow = '';
  const f = sheetOnClose; sheetOnClose = null; if (f) f();
}

// חלון אישור/הזנה בתוך האפליקציה. מחזיר Promise: true/false, או מערך ערכים כשיש שדות.
function ask({ title, text = '', fields = null, ok = 'אישור', cancel = 'ביטול', danger = false, html = '' }) {
  return new Promise((resolve) => {
    const dlg = $('#dlg');
    $('#dlgTitle').textContent = title;
    $('#dlgText').textContent = text;
    $('#dlgFields').innerHTML = html + (fields || []).map((f, i) => `<label class="field"><span>${esc(f.label)}</span><input data-f="${i}" type="${f.type || 'text'}" ${f.inputmode ? `inputmode="${f.inputmode}"` : ''} value="${esc(f.value || '')}" autocomplete="${f.autocomplete || 'off'}"></label>`).join('');
    $('#dlgOk').textContent = ok;
    $('#dlgOk').className = 'btn sm ' + (danger ? 'danger-ok' : 'p');
    $('#dlgCancel').textContent = cancel;
    $('#dlgCancel').hidden = cancel === null;
    dlg.hidden = false;
    const first = $('[data-f]', dlg); setTimeout(() => (first || $('#dlgOk')).focus(), 30);
    const done = (v) => { dlg.hidden = true; $('#dlgForm').onsubmit = null; $('#dlgCancel').onclick = null; resolve(v); };
    $('#dlgForm').onsubmit = (e) => { e.preventDefault(); done(fields ? $$('[data-f]', dlg).map((i) => i.value.trim()) : true); };
    $('#dlgCancel').onclick = () => done(fields ? null : false);
  });
}

function toast(t) {
  const el = $('#toast');
  el.textContent = t; el.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600);
}

// ---------- עבודה ----------
function openJob(id, preset = {}) {
  const isNew = !id;
  const orig = isNew ? null : data.jobs.find((j) => j.id === id);
  if (!isNew && !orig) return;
  const j = isNew
    ? { id: uid(), clientId: preset.clientId || '', serviceId: '', serviceName: '', title: '', date: today(), price: '', payStatus: 'waiting', workStatus: 'open', demandDate: '', dueDate: '', payments: [], notes: '', reminderDate: '', reminderNote: '' }
    : JSON.parse(JSON.stringify(orig));
  const cats = [...new Set(data.services.map((s) => s.cat))];
  const body = openSheet(isNew ? 'עבודה חדשה' : 'עריכת עבודה', `
    <div class="sec"><h3>לקוח</h3><div id="jClient"></div></div>
    <div class="sec">
      <h3>סוג העבודה</h3>
      <label class="field"><select id="jService"><option value="">בחר שירות מהמחירון</option>${cats.map((c) => `<optgroup label="${esc(c)}">${data.services.filter((s) => s.cat === c).map((s) => `<option value="${esc(s.id)}" ${s.id === j.serviceId ? 'selected' : ''}>${esc(s.name)}${s.price ? ' · ' + fmt(s.price) + ' ₪' : ''}</option>`).join('')}</optgroup>`).join('')}<option value="__other" ${j.serviceId === '__other' ? 'selected' : ''}>אחר</option></select></label>
      <label class="field"><span>שם העבודה (לא חובה)</span><input id="jTitle" value="${esc(j.title)}" placeholder="למשל: קליף מילים לשיר ״האמונה״"></label>
    </div>
    <div class="row2">
      <label class="field"><span>מחיר כולל (₪)</span><input id="jPrice" inputmode="decimal" value="${j.price ?? ''}" placeholder="ריק = לא ידוע"></label>
      <label class="field"><span>תאריך העבודה</span><input id="jDate" type="date" value="${j.date || ''}"></label>
    </div>
    <div class="sec"><h3>מצב העבודה</h3><div class="chips" id="jWork">${WORK.map((w) => `<button type="button" class="chip" data-v="${w.k}" aria-pressed="${(j.workStatus || 'open') === w.k}"><span class="d" style="background:${w.c}"></span>${w.t}</button>`).join('')}</div></div>
    <div class="sec"><h3>מצב התשלום</h3><div class="chips" id="jPay">${PAY.map((p) => `<button type="button" class="chip" data-v="${p.k}" aria-pressed="${j.payStatus === p.k}"><span class="d" style="background:${p.c}"></span>${p.t}</button>`).join('')}</div></div>
    <div class="row2" id="jDueRow">
      <label class="field" id="jDemandWrap"><span>תאריך הדרישה</span><input id="jDemand" type="date" value="${j.demandDate || ''}"></label>
      <label class="field"><span id="jDueLbl">תאריך יעד לתשלום</span><input id="jDue" type="date" value="${j.dueDate || ''}"></label>
    </div>
    <div class="sum" id="jSum"></div>
    <div class="sec">
      <h3>תשלומים שהתקבלו</h3>
      <div id="jPays" class="list"></div>
      <div class="row2"><label class="field"><span>סכום</span><input id="pAmt" inputmode="decimal" placeholder="₪"></label><label class="field"><span>תאריך</span><input id="pDate" type="date" value="${today()}"></label></div>
      <label class="field"><span>אמצעי / הערה</span><input id="pNote" placeholder="ביט, העברה, מזומן…"></label>
      <div class="actions"><button type="button" class="btn sm o" id="pAdd">הוספת תשלום</button><button type="button" class="btn sm" id="pRest">התקבלה כל היתרה</button></div>
    </div>
    <div class="sec">
      <h3>תזכורת</h3>
      <div class="row2"><label class="field"><span>תאריך</span><input id="jRemDate" type="date" value="${j.reminderDate || ''}"></label><label class="field"><span>מה להזכיר</span><input id="jRemNote" value="${esc(j.reminderNote || '')}" placeholder="למשל: לשלוח חשבונית"></label></div>
    </div>
    <label class="field"><span>הערות</span><textarea id="jNotes">${esc(j.notes || '')}</textarea></label>
    <button class="btn p wide" type="button" id="jSave">${isNew ? 'שמירת העבודה' : 'שמירת שינויים'}</button>
    ${isNew ? '' : `<div class="actions"><button class="btn sm" type="button" id="jArchive">${j.archived ? 'החזרה מהארכיון' : 'העברה לארכיון'}</button><button class="btn sm danger" type="button" id="jDelete">מחיקת העבודה</button></div><p class="hint">סגירת עבודה לא מוחקת את התשלומים או את היתרה שלה. ארכיון מסתיר אותה מהמסכים בלי למחוק.</p>`}
  `);

  const renderClient = () => {
    const c = clientById(j.clientId);
    $('#jClient', body).innerHTML = c
      ? `<div class="selected"><span><b>${esc(c.name)}</b>${c.phone ? ` · <span class="num">${esc(c.phone)}</span>` : ''}</span><button type="button" class="btn sm" id="jPickClient">החלפה</button></div>`
      : `<button type="button" class="btn o wide" id="jPickClient">בחירת לקוח</button>`;
    $('#jPickClient', body).onclick = () => pickClientInline($('#jClient', body), (cl) => { j.clientId = cl.id; renderClient(); });
  };
  const renderDue = () => {
    const net = j.payStatus === 'net30' || j.payStatus === 'net45';
    $('#jDemandWrap', body).hidden = !net;
    $('#jDueLbl', body).textContent = net ? 'או תאריך יעד ידני' : 'תאריך יעד לתשלום (לא חובה)';
    if (net && !$('#jDemand', body).value) { $('#jDemand', body).value = today(); j.demandDate = today(); }
  };
  const renderSum = () => {
    const price = priceOf(j), paid = paidOf(j);
    const di = dueInfo(j);
    $('#jSum', body).innerHTML = `<div><span>מחיר כולל</span><b>${price == null ? 'לא ידוע' : money(price)}</b></div><div><span>התקבל עד כה</span><b>${money(paid)}</b></div><div><span>יתרה לתשלום</span><b style="color:var(--am)">${price == null ? 'לא ידוע' : money(Math.max(0, price - paid))}</b></div>${di ? `<div style="grid-column:1/-1"><span class="due ${di.cls}" style="margin:0">${di.text} · ${fd(di.due)}</span></div>` : ''}`;
    $('#jPays', body).innerHTML = (j.payments || []).length
      ? j.payments.map((p, i) => `<div class="pay"><span class="grow"><b>${money(p.amount)}</b> <span class="dim">· ${fd(p.date)}${p.note ? ' · ' + esc(p.note) : ''}</span></span><button type="button" class="del" data-del="${i}" aria-label="מחיקת תשלום">✕</button></div>`).join('')
      : `<p class="hint">עוד לא התקבל תשלום.</p>`;
    $$('[data-del]', body).forEach((b) => b.onclick = async () => { if (await ask({ title: 'למחוק את התשלום הזה?', ok: 'מחיקה', danger: true })) { j.payments.splice(+b.dataset.del, 1); autoPay(); renderSum(); } });
  };
  const autoPay = () => {
    // הצעה אוטומטית למצב תשלום לפי הסכומים, בלי לדרוס שוטף או מצבים מיוחדים
    const price = priceOf(j), paid = paidOf(j);
    if (['net30', 'net45', 'materials', 'master'].includes(j.payStatus)) { if (price != null && paid >= price && paid > 0) j.payStatus = 'paid'; return; }
    if (price != null && paid >= price && paid > 0) j.payStatus = 'paid';
    else if (paid > 0 && (j.payStatus === 'waiting' || j.payStatus === 'unpaid' || j.payStatus === 'paid')) j.payStatus = 'partial';
    $$('#jPay .chip', body).forEach((c) => c.setAttribute('aria-pressed', c.dataset.v === j.payStatus));
    renderDue();
  };

  renderClient(); renderDue(); renderSum();
  $('#jService', body).onchange = (e) => {
    const s = data.services.find((x) => x.id === e.target.value);
    j.serviceId = e.target.value;
    j.serviceName = s ? s.name : '';
    if (s && s.price && ($('#jPrice', body).value === '' || !id)) { $('#jPrice', body).value = s.price; j.price = s.price; renderSum(); }
    if (e.target.value === '__other') $('#jTitle', body).focus();
  };
  $('#jPrice', body).oninput = (e) => { const v = e.target.value.replace(/[^\d.]/g, ''); j.price = v === '' ? '' : Number(v); renderSum(); };
  $('#jDemand', body).onchange = (e) => { j.demandDate = e.target.value; renderSum(); };
  $('#jDue', body).onchange = (e) => { j.dueDate = e.target.value; renderSum(); };
  $$('#jWork .chip', body).forEach((c) => c.onclick = () => { j.workStatus = c.dataset.v; $$('#jWork .chip', body).forEach((x) => x.setAttribute('aria-pressed', x === c)); });
  $$('#jPay .chip', body).forEach((c) => c.onclick = () => { j.payStatus = c.dataset.v; $$('#jPay .chip', body).forEach((x) => x.setAttribute('aria-pressed', x === c)); renderDue(); renderSum(); });
  $('#pAdd', body).onclick = () => {
    const amt = Number(($('#pAmt', body).value || '').replace(/[^\d.]/g, ''));
    if (!amt) { toast('הזן סכום'); return; }
    j.payments.push({ id: uid(), amount: amt, date: $('#pDate', body).value || today(), note: $('#pNote', body).value.trim() });
    $('#pAmt', body).value = ''; $('#pNote', body).value = '';
    autoPay(); renderSum();
  };
  $('#pRest', body).onclick = () => {
    const l = leftOf(j);
    if (l == null) { toast('קודם צריך להזין מחיר כולל'); return; }
    if (l <= 0) { toast('אין יתרה'); return; }
    j.payments.push({ id: uid(), amount: l, date: $('#pDate', body).value || today(), note: $('#pNote', body).value.trim() });
    autoPay(); renderSum();
  };
  $('#jSave', body).onclick = () => {
    if (!j.clientId) { toast('צריך לבחור לקוח'); return; }
    j.title = $('#jTitle', body).value.trim();
    j.date = $('#jDate', body).value;
    j.notes = $('#jNotes', body).value.trim();
    const rd = $('#jRemDate', body).value;
    if (rd !== (orig?.reminderDate || '')) j.reminderDone = false;
    j.reminderDate = rd; j.reminderNote = $('#jRemNote', body).value.trim();
    if (j.serviceId === '__other' && !j.title) { toast('כתוב את שם העבודה'); $('#jTitle', body).focus(); return; }
    j.u = now();
    if (isNew) data.jobs.push(j); else data.jobs[data.jobs.findIndex((x) => x.id === j.id)] = j;
    closeSheet(); changed(); toast(isNew ? 'העבודה נשמרה' : 'השינויים נשמרו');
  };
  if (!isNew) {
    $('#jArchive', body).onclick = () => { const o = data.jobs.find((x) => x.id === j.id); o.archived = !o.archived; o.u = now(); closeSheet(); changed(); toast(o.archived ? 'הועבר לארכיון' : 'הוחזר מהארכיון'); };
    $('#jDelete', body).onclick = async () => {
      if (!(await ask({ title: 'למחוק את העבודה?', text: 'העבודה וכל התשלומים שלה יימחקו. אי אפשר לבטל. אם רק סיימת אותה, עדיף לסמן ״סגורה״ או להעביר לארכיון.', ok: 'מחיקה', danger: true }))) return;
      data.jobs = data.jobs.filter((x) => x.id !== j.id); data.deleted[j.id] = now();
      closeSheet(); changed(); toast('העבודה נמחקה');
    };
  }
}

// ---------- לקוחות ----------
function normPhone(p) {
  let d = String(p || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('972972')) d = d.slice(3);
  if (d.startsWith('9720')) d = '972' + d.slice(4);
  if (d.startsWith('0')) d = '972' + d.slice(1);
  return d;
}
const displayPhone = (p) => { const d = normPhone(p); return d.startsWith('972') ? '0' + d.slice(3) : d; };

function pickerHtml() {
  return `<input class="search" type="search" id="pkQ" placeholder="חיפוש בלקוחות ובאנשי הקשר" autocomplete="off"><div class="pick" id="pkList"></div><button type="button" class="btn sm" id="pkManual">לקוח חדש ידנית</button>`;
}
function bindPicker(root, done) {
  const list = $('#pkList', root), q = $('#pkQ', root);
  const draw = () => {
    const s = q.value.trim();
    const cl = data.clients.filter((c) => !s || (c.name + (c.phone || '')).includes(s)).slice(0, 30);
    const sd = s.replace(/\D/g, '');
    const ct = s ? contacts.filter((c) => c.n.includes(s) || (sd.length > 2 && normPhone(c.p).includes(sd))).filter((c) => !data.clients.some((x) => normPhone(x.phone) === normPhone(c.p) && x.name === c.n)).slice(0, 40) : [];
    list.innerHTML =
      (cl.length ? cl.map((c) => `<button type="button" data-cl="${c.id}"><b>${esc(c.name)}</b><span>לקוח קיים</span></button>`).join('') : '') +
      ct.map((c, i) => `<button type="button" data-ct="${i}"><b>${esc(c.n)}</b><span>${esc(displayPhone(c.p))}</span></button>`).join('') ||
      `<p class="hint">${s ? 'לא נמצא. אפשר להוסיף ידנית.' : contacts.length ? 'התחל להקליד שם או מספר.' : 'עדיין אין אנשי קשר. אפשר לטעון אותם בהגדרות, או להוסיף לקוח ידנית.'}</p>`;
    $$('[data-cl]', list).forEach((b) => b.onclick = () => done(clientById(b.dataset.cl)));
    $$('[data-ct]', list).forEach((b) => b.onclick = () => { const c = ct[+b.dataset.ct]; done(addClient(c.n, displayPhone(c.p))); });
  };
  q.oninput = draw; draw();
  setTimeout(() => q.focus(), 50);
  $('#pkManual', root).onclick = async () => {
    const v = await ask({ title: 'לקוח חדש', fields: [{ label: 'שם', value: q.value.trim() }, { label: 'טלפון (לא חובה)', type: 'tel', inputmode: 'tel' }], ok: 'הוספה' });
    if (!v || !v[0]) return;
    done(addClient(v[0], v[1] || ''));
  };
}
function addClient(name, phone) {
  const ex = data.clients.find((c) => c.name === name && normPhone(c.phone) === normPhone(phone));
  if (ex) return ex;
  const c = { id: uid(), name, phone, u: now() };
  data.clients.push(c); changed();
  return c;
}
function pickClient(done) {
  const body = openSheet('בחירת לקוח', pickerHtml());
  bindPicker(body, (c) => { closeSheet(); done(c); });
}
function pickClientInline(el, done) {
  el.innerHTML = pickerHtml();
  bindPicker(el, done);
}

function openClient(id) {
  const c = clientById(id);
  if (!c) return;
  const js = data.jobs.filter((j) => j.clientId === id);
  const bal = js.filter(owes).reduce((s, j) => s + (leftOf(j) || 0), 0);
  const paidAll = js.reduce((s, j) => s + paidOf(j), 0);
  const body = openSheet(c.name, `
    <div class="sum"><div><span>יתרה לגבייה</span><b style="color:var(--am)">${money(bal)}</b></div><div><span>התקבל סה״כ</span><b>${money(paidAll)}</b></div><div><span>עבודות</span><b>${js.length}</b></div></div>
    <div class="row2"><label class="field"><span>שם</span><input id="cName" value="${esc(c.name)}"></label><label class="field"><span>טלפון</span><input id="cPhone" inputmode="tel" value="${esc(c.phone || '')}"></label></div>
    <div class="actions">
      <button class="btn p sm" type="button" id="cNewJob">עבודה חדשה</button>
      ${c.phone ? `<a class="btn sm wa" href="https://wa.me/${normPhone(c.phone)}" target="_blank" rel="noopener">וואטסאפ</a>` : '<span></span>'}
    </div>
    ${bal ? `<div class="actions"><button class="btn sm paidbtn" type="button" id="cPaid">שולם, כל היתרה</button><button class="btn sm wa" type="button" id="cWa">תזכורת תשלום</button></div>` : ''}
    <div class="ccard">${js.length ? js.sort((a, b) => (b.date || '').localeCompare(a.date || '')).map((j) => jobBlock(j, false)).join('') : '<p class="hint" style="padding:16px">אין עבודות ללקוח הזה.</p>'}</div>
    <button class="btn sm danger" type="button" id="cDel" style="width:max-content">מחיקת הלקוח</button>
  `, () => {
    const n = $('#cName', body)?.value.trim(), p = $('#cPhone', body)?.value.trim();
    const cur = clientById(id);
    if (cur && n && (n !== cur.name || p !== (cur.phone || ''))) { cur.name = n; cur.phone = p; cur.u = now(); changed(); }
  });
  $$('[data-job]', body).forEach((b) => b.onclick = () => { closeSheet(); openJob(b.dataset.job); });
  $('#cNewJob', body).onclick = () => { closeSheet(); openJob(null, { clientId: id }); };
  if ($('#cPaid', body)) $('#cPaid', body).onclick = () => { closeSheet(); markClientPaid(id); };
  if ($('#cWa', body)) $('#cWa', body).onclick = () => waRemind(id);
  $('#cDel', body).onclick = async () => {
    if (js.length) { await ask({ title: 'אי אפשר למחוק', text: 'יש ללקוח עבודות. קודם מוחקים אותן.', cancel: null, ok: 'הבנתי' }); return; }
    if (!(await ask({ title: `למחוק את ${c.name}?`, ok: 'מחיקה', danger: true }))) return;
    data.clients = data.clients.filter((x) => x.id !== id); data.deleted[id] = now();
    sheetOnClose = null; closeSheet(); changed();
  };
}

async function markClientPaid(cid) {
  const c = clientById(cid);
  const js = jobsOf(cid).filter(owes);
  const unknown = js.filter((j) => leftOf(j) == null);
  const sum = js.reduce((s, j) => s + (leftOf(j) || 0), 0);
  if (!js.length) return;
  const text = `יירשם תשלום של ${moneyT(sum)} מ${c.name}${js.length > 1 ? ` על ${js.length} עבודות` : ''}, בתאריך של היום.` + (unknown.length ? `\n${unknown.length} עבודות בלי מחיר יסומנו כ״שולם״ בלי סכום.` : '');
  if (!(await ask({ title: 'לסמן ששולם?', text, ok: 'כן, שולם' }))) return;
  for (const j of js) {
    const l = leftOf(j);
    if (l) j.payments.push({ id: uid(), amount: l, date: today(), note: 'סומן כשולם' });
    j.payStatus = 'paid'; j.u = now();
  }
  changed(); toast('סומן כשולם');
}

function waRemind(cid) {
  const c = clientById(cid);
  const js = jobsOf(cid).filter(owes);
  if (!c || !js.length) return;
  if (!c.phone) { toast('אין טלפון ללקוח. אפשר להוסיף אותו בכרטיס הלקוח.'); openClient(cid); return; }
  const sum = js.reduce((s, j) => s + (leftOf(j) || 0), 0);
  const dues = js.map(dueOf).filter(Boolean).sort();
  const work = js.length === 1 ? serviceName(js[0]) : 'העבודות הבאות:\n' + js.map((j) => `• ${serviceName(j)}${leftOf(j) != null ? ' · ' + moneyT(leftOf(j)) : ''}`).join('\n');
  const due = dues.length ? fd(dues[0]) : '';
  const text = (data.settings.wa || DEFAULT_WA)
    .split('\n').filter((line) => due || !line.includes('{מועד}')).join('\n')
    .replaceAll('{שם}', c.name)
    .replaceAll('{עבודה}', work)
    .replaceAll('{יתרה}', sum ? moneyT(sum) : 'שעדיין פתוחה')
    .replaceAll('{מועד}', due)
    .replaceAll('{עד_תאריך}', due ? `, לתשלום עד ${due}` : '');
  // תצוגה מקדימה של ההודעה, ואז פתיחה בוואטסאפ
  const url = `https://wa.me/${normPhone(c.phone)}?text=${encodeURIComponent(text)}`;
  ask({ title: `תזכורת ל${c.name}`, html: `<div class="waprev">${esc(text).replace(/\*([^*\n]+)\*/g, '<b>$1</b>')}</div><a class="btn wa wide" href="${esc(url)}" target="_blank" rel="noopener" id="waGo">פתיחה בוואטסאפ</a>`, ok: 'סגירה', cancel: null });
  setTimeout(() => { const g = $('#waGo'); if (g) g.onclick = () => { $('#dlgOk').click(); }; }, 0);
}

function openAlerts() {
  if (!data) return;
  const a = alerts();
  const body = openSheet('התראות', a.length ? `<div class="list">${a.map((x) => alertRow(x) + (x.cls === 'rem' ? `<button class="btn sm" type="button" data-done="${x.job.id}" style="width:max-content">סימון שטופל</button>` : '')).join('')}</div>` : `<div class="empty">אין כרגע תשלומים באיחור או תזכורות.</div>`);
  $$('[data-job]', body).forEach((b) => b.onclick = () => { closeSheet(); openJob(b.dataset.job); });
  $$('[data-done]', body).forEach((b) => b.onclick = () => { const j = data.jobs.find((x) => x.id === b.dataset.done); j.reminderDone = true; j.u = now(); changed(); closeSheet(); openAlerts(); });
}

// ---------- הגדרות ----------
function bindSettings() {
  $('#enablePush').onclick = enablePush;
  $('#testPush').onclick = async () => {
    try { const r = await api('/api/push/test', { method: 'POST' }); toast(r.total ? `נשלח ל־${r.sent} מתוך ${r.total} מכשירים` : 'אין מכשיר רשום. קודם הפעל התראות.'); } catch { toast('השליחה נכשלה'); }
  };
  $('#vcf').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const list = parseVcf(await f.text());
    if (!list.length) { toast('לא נמצאו אנשי קשר בקובץ'); return; }
    try {
      await api('/api/contacts', { method: 'PUT', body: { contacts: list } });
      contacts = list; localStorage.setItem(LS.contacts, JSON.stringify(list));
      toast(`נטענו ${list.length.toLocaleString('en-US')} אנשי קשר`); render();
    } catch { toast('השמירה בשרת נכשלה'); }
  };
  $('#waTpl').onchange = (e) => { data.settings.wa = e.target.value.trim() || DEFAULT_WA; data.settingsU = now(); changed(); toast('הנוסח נשמר'); };
  $('#waReset').onclick = () => { data.settings.wa = DEFAULT_WA; data.settingsU = now(); changed(); };
  $('#editServices').onclick = openServices;
  $('#exportJson').onclick = () => {
    const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), data }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `studio-backup-${today()}.json`; a.click();
  };
  $('#importJson').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text()); const d = normalize(j.data || j);
      if (!(await ask({ title: 'לשחזר מהקובץ?', text: `${d.clients.length} לקוחות ו־${d.jobs.length} עבודות יחליפו את הנתונים הנוכחיים. גיבוי של היום נשמר בשרת.`, ok: 'שחזור', danger: true }))) return;
      d.jobs.forEach((x) => x.u = now()); d.clients.forEach((x) => x.u = now()); d.deleted = {};
      data = d; changed(); toast('שוחזר');
    } catch { toast('הקובץ לא תקין'); }
  };
  $('#changePw').onclick = async () => {
    const v = await ask({ title: 'שינוי סיסמה', fields: [{ label: 'הסיסמה הנוכחית', type: 'password', autocomplete: 'current-password' }, { label: 'סיסמה חדשה (6 תווים לפחות)', type: 'password', autocomplete: 'new-password' }], ok: 'עדכון' });
    if (!v || !v[0] || !v[1]) return;
    const [o, n] = v;
    try { const r = await api('/api/password', { method: 'POST', body: { oldPassword: o, newPassword: n } }); token = r.token; localStorage.setItem(LS.token, token); toast('הסיסמה עודכנה. מכשירים אחרים יתבקשו להתחבר מחדש.'); }
    catch (e) { toast(e.message === 'bad_password' ? 'הסיסמה הנוכחית לא נכונה' : 'לא עודכן'); }
  };
  $('#logoutBtn').onclick = async () => { if (await ask({ title: 'לצאת מהחשבון במכשיר הזה?', ok: 'יציאה', danger: true })) logout(); };
}

function openServices() {
  const draw = () => {
    const cats = [...new Set(data.services.map((s) => s.cat))];
    const body = openSheet('שירותים ומחירים', `
      ${cats.map((c) => `<div class="sec"><h3>${esc(c)}</h3>${data.services.filter((s) => s.cat === c).map((s) => `<div class="pay"><span class="grow">${esc(s.name)}</span><input data-sp="${esc(s.id)}" inputmode="decimal" value="${s.price ?? ''}" style="width:90px;min-height:38px;border-radius:10px;border:1px solid var(--line2);background:#120d0a;padding:6px 10px;text-align:left"><button type="button" class="del" data-sd="${esc(s.id)}" aria-label="מחיקה">✕</button></div>`).join('')}</div>`).join('')}
      <div class="sec"><h3>שירות חדש</h3>
        <label class="field"><span>קטגוריה</span><input id="sCat" list="sCats" placeholder="למשל: צילומים"><datalist id="sCats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
        <div class="row2"><label class="field"><span>שם</span><input id="sName"></label><label class="field"><span>מחיר</span><input id="sPrice" inputmode="decimal"></label></div>
        <button class="btn o sm" type="button" id="sAdd">הוספה</button>
      </div>
      <button class="btn sm" type="button" id="sReset">טעינה מחדש מהמחירון באתר</button>`);
    $$('[data-sp]', body).forEach((i) => i.onchange = () => { const s = data.services.find((x) => x.id === i.dataset.sp); const v = i.value.replace(/[^\d.]/g, ''); s.price = v ? Number(v) : null; data.settingsU = now(); changed(); });
    $$('[data-sd]', body).forEach((b) => b.onclick = async () => { if (!(await ask({ title: 'למחוק את השירות מהרשימה?', text: 'עבודות קיימות לא ישתנו.', ok: 'מחיקה', danger: true }))) return; data.services = data.services.filter((x) => x.id !== b.dataset.sd); data.settingsU = now(); changed(); draw(); });
    $('#sAdd', body).onclick = () => {
      const name = $('#sName', body).value.trim(); if (!name) return;
      const v = $('#sPrice', body).value.replace(/[^\d.]/g, '');
      data.services.push({ id: 'c-' + uid(), cat: $('#sCat', body).value.trim() || 'אחר', name, price: v ? Number(v) : null });
      data.settingsU = now(); changed(); draw();
    };
    $('#sReset', body).onclick = async () => { if (!(await ask({ title: 'להחליף את רשימת השירותים במחירון שבאתר?' }))) return; data.services = (window.STUDIO_SERVICES || []).map((s) => ({ ...s })); data.settingsU = now(); changed(); draw(); };
  };
  draw();
}

function parseVcf(text) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const out = [], seen = new Set();
  let cur = null;
  for (const line of lines) {
    if (/^BEGIN:VCARD/i.test(line)) cur = { n: '', p: [] };
    else if (/^END:VCARD/i.test(line)) {
      if (cur) {
        const phone = cur.p.map(normPhone).find((d) => d.length >= 9 && d.length <= 15);
        const name = cur.n.replace(/\\,/g, ',').replace(/\s+/g, ' ').trim();
        if (name && phone && !seen.has(name + phone)) { seen.add(name + phone); out.push({ n: name, p: '+' + phone }); }
      }
      cur = null;
    } else if (cur) {
      const m = line.match(/^(?:item\d+\.)?([A-Z-]+)(?:;[^:]*)?:(.*)$/i);
      if (!m) continue;
      const key = m[1].toUpperCase();
      if (key === 'FN') cur.n = m[2];
      else if (key === 'TEL') cur.p.push(m[2]);
    }
  }
  return out.sort((a, b) => a.n.localeCompare(b.n, 'he'));
}

// ---------- Service Worker והתראות ----------
async function registerSW() {
  if (window.STUDIO_DEMO_API || !('serviceWorker' in navigator)) return null;
  try { return await navigator.serviceWorker.register('sw.js', { scope: './' }); } catch { return null; }
}
async function enablePush() {
  if (window.STUDIO_DEMO_API) { toast('בגרסת הדוגמה אין התראות. באפליקציה האמיתית זה יעבוד מהאייקון במסך הבית.'); return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    toast(ios && !standalone ? 'קודם צריך להוסיף את האפליקציה למסך הבית ולפתוח אותה משם' : 'הדפדפן הזה לא תומך בהתראות');
    return;
  }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('לא אושרו התראות'); render(); return; }
    const reg = (await registerSW()) && (await navigator.serviceWorker.ready);
    const { key } = await api('/api/vapid');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(key) });
    const r = await api('/api/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
    localStorage.setItem(LS.feedKey, r.key);
    // ה־Service Worker קורא את המפתח ואת כתובת השרת מכאן
    const cache = await caches.open('studio-meta');
    await cache.put('meta', new Response(JSON.stringify({ key: r.key, api: API })));
    toast('ההתראות הופעלו במכשיר הזה'); render();
  } catch (e) {
    toast('הפעלת ההתראות נכשלה');
  }
}
function b64uToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
  const bin = atob(s); return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// ---------- אתחול ----------
$$('.tabs [data-tab]').forEach((b) => b.onclick = () => { tab = b.dataset.tab; $$('.tabs [data-tab]').forEach((x) => x.removeAttribute('aria-current')); b.setAttribute('aria-current', 'page'); render(); scrollTo(0, 0); });
$('#fab').onclick = () => openJob(null);
$('#bellBtn').onclick = openAlerts;
$('#sheetClose').onclick = closeSheet;
$('#sheetBg').onclick = closeSheet;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && token && data && !dirty) load(); });
window.addEventListener('online', () => { if (dirty) save(); });

if (token) start(); else showLogin();
})();
