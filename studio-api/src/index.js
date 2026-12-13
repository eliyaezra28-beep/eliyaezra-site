// studio-api: שרת אפליקציית ההכנסות של אליה עזרא סטודיו
// Cloudflare Worker + D1. בלי ספריות חיצוניות.
// אחסון: טבלת kv (נתונים, אנשי קשר, הגדרות אבטחה, מפתחות VAPID), טבלת subs (מנויי Push) וטבלת leads (פניות מהאתר).
// פניות מהאתר: POST /api/lead נשמר ב־leads ונשלח לוואטסאפ של אליה דרך CallMeBot (סוד CALLMEBOT_KEY).
// Push נשלח בלי תוכן (בלי הצפנת payload); ה־Service Worker מושך את הטקסט מ־/api/feed.

const ALLOWED_ORIGINS = [
  'https://eliyaezra.com',
  'https://www.eliyaezra.com',
  'http://localhost:8788',
  'http://127.0.0.1:8788',
];
const TZ = 'Asia/Jerusalem';
const TOKEN_DAYS = 180;
const enc = new TextEncoder();

// ---------- עזרים ----------
const b64u = (buf) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = (str) => {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const randHex = (n = 32) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');

function cors(req) {
  const origin = req.headers.get('Origin') || '';
  const ok = ALLOWED_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
const json = (req, data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(req) },
  });

let schemaReady = false;
async function ensureSchema(env) {
  if (schemaReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, ver INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT 0)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS subs (id TEXT PRIMARY KEY, endpoint TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS leads (id TEXT PRIMARY KEY, created INTEGER NOT NULL, name TEXT, phone TEXT, service TEXT, msg TEXT, page TEXT, ip TEXT, wa TEXT)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS leads_created ON leads (created)'),
  ]);
  schemaReady = true;
}
async function kvGet(env, k) {
  const row = await env.DB.prepare('SELECT v, ver, updated FROM kv WHERE k = ?').bind(k).first();
  return row ? { v: JSON.parse(row.v), ver: row.ver, updated: row.updated } : null;
}
async function kvSet(env, k, v, ver = 0) {
  await env.DB.prepare('INSERT INTO kv (k, v, ver, updated) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(k) DO UPDATE SET v = ?2, ver = ?3, updated = ?4')
    .bind(k, JSON.stringify(v), ver, Date.now()).run();
}

// ---------- אבטחה ----------
async function pbkdf2(password, saltHex) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
  return b64u(bits);
}
async function hmacKey(env) {
  let sec = await kvGet(env, 'secret');
  if (!sec) {
    sec = { v: randHex(32) };
    await kvSet(env, 'secret', sec.v);
  }
  return crypto.subtle.importKey('raw', enc.encode(sec.v), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
async function makeToken(env, epoch) {
  const payload = b64u(enc.encode(JSON.stringify({ exp: Date.now() + TOKEN_DAYS * 864e5, e: epoch })));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(payload));
  return payload + '.' + b64u(sig);
}
async function checkToken(env, req) {
  const h = req.headers.get('Authorization') || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  const [payload, sig] = tok.split('.');
  if (!payload || !sig) return false;
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(env), unb64u(sig), enc.encode(payload));
  if (!ok) return false;
  try {
    const p = JSON.parse(new TextDecoder().decode(unb64u(payload)));
    const auth = await kvGet(env, 'auth');
    return p.exp > Date.now() && auth && p.e === auth.v.epoch;
  } catch {
    return false;
  }
}

// ---------- תאריכים ----------
function todayIL() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function dayDiff(from, to) {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 864e5);
}
const fmtDate = (d) => (d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' + d.slice(2, 4) : '');
const money = (n) => '₪' + Math.round(n || 0).toLocaleString('en-US');

// אותה לוגיקה כמו באפליקציה: יתרה ותאריך יעד לתשלום
function jobPaid(job) {
  return (job.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
}
function jobDue(job) {
  if (job.dueDate) return job.dueDate;
  const terms = job.payStatus === 'net30' ? 30 : job.payStatus === 'net45' ? 45 : 0;
  if (terms && job.demandDate) {
    const d = new Date(job.demandDate + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + terms);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

function buildDigest(data) {
  const today = todayIL();
  const clients = Object.fromEntries((data.clients || []).map((c) => [c.id, c]));
  const overdue = [], soon = [], reminders = [];
  for (const job of data.jobs || []) {
    if (job.archived) continue;
    const name = clients[job.clientId]?.name || 'לקוח';
    const price = job.price == null || job.price === '' ? null : Number(job.price);
    const left = price == null ? null : price - jobPaid(job);
    const owes = job.payStatus !== 'paid' && (left == null || left > 0);
    const due = jobDue(job);
    if (owes && due) {
      const d = dayDiff(today, due);
      const amt = left == null ? 'סכום לא ידוע' : money(left);
      if (d < 0) overdue.push(`${name}: ${amt}, באיחור של ${-d} ימים`);
      else if (d <= 3) soon.push(`${name}: ${amt}, ${d === 0 ? 'היום' : d === 1 ? 'מחר' : `בעוד ${d} ימים`} (${fmtDate(due)})`);
    }
    if (job.reminderDate && job.reminderDate <= today && !job.reminderDone) {
      reminders.push(`${name}: ${job.reminderNote || 'תזכורת'}`);
    }
  }
  const lines = [];
  if (overdue.length) lines.push('באיחור: ' + overdue.join(' · '));
  if (soon.length) lines.push('קרוב לתשלום: ' + soon.join(' · '));
  if (reminders.length) lines.push('תזכורות: ' + reminders.join(' · '));
  if (!lines.length) return null;
  const count = overdue.length + soon.length + reminders.length;
  return {
    title: count === 1 ? 'תזכורת תשלום אחת להיום' : `${count} תזכורות תשלום להיום`,
    body: lines.join('\n'),
    url: '/studio/?view=alerts',
    at: Date.now(),
  };
}

// ---------- Web Push (VAPID, בלי payload) ----------
async function vapidKeys(env) {
  let k = await kvGet(env, 'vapid');
  if (k) return k.v;
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const priv = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const pub = b64u(await crypto.subtle.exportKey('raw', pair.publicKey));
  const v = { priv, pub };
  await kvSet(env, 'vapid', v);
  return v;
}
async function vapidAuth(env, endpoint) {
  const { priv, pub } = await vapidKeys(env);
  const key = await crypto.subtle.importKey('jwk', priv, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:eliyaezra28@gmail.com' })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${pub}`;
}
async function pushAll(env) {
  const { results } = await env.DB.prepare('SELECT id, endpoint FROM subs').all();
  let sent = 0, removed = 0;
  for (const s of results || []) {
    try {
      const r = await fetch(s.endpoint, {
        method: 'POST',
        headers: { Authorization: await vapidAuth(env, s.endpoint), TTL: '86400', Urgency: 'high', 'Content-Length': '0' },
      });
      if (r.status === 404 || r.status === 410) {
        await env.DB.prepare('DELETE FROM subs WHERE id = ?').bind(s.id).run();
        removed++;
      } else if (r.ok) sent++;
    } catch (e) { /* ננסה שוב בפעם הבאה */ }
  }
  return { sent, removed, total: (results || []).length };
}
async function runDigest(env, force = false) {
  const data = await kvGet(env, 'data');
  const digest = data ? buildDigest(data.v) : null;
  const msg = digest || (force ? { title: 'בדיקת התראות', body: 'ההתראות מהאפליקציה מגיעות לאייפון. אין כרגע תשלומים שממתינים לתזכורת.', url: '/studio/', at: Date.now() } : null);
  if (!msg) return { sent: 0, note: 'nothing due' };
  await kvSet(env, 'feed', msg);
  return pushAll(env);
}

// ---------- פניות מהאתר ----------
const LEAD_KEEP_DAYS = 365;     // פניות ישנות נמחקות לבד
const LEAD_PER_HOUR = 5;        // מאותו מכשיר
const LEAD_PER_DAY = 60;        // בסך הכול, הגנה מהצפה
const clip = (v, n) => String(v ?? '').replace(/\r/g, '').trim().slice(0, n);
async function ipTag(req) {
  const ip = req.headers.get('CF-Connecting-IP') || '';
  const h = await crypto.subtle.digest('SHA-256', enc.encode('lead:' + ip));
  return b64u(h).slice(0, 22); // נשמר רק טביעה, לא הכתובת עצמה
}
function intlPhone(digits) {
  if (digits.startsWith('972')) return digits;
  if (digits.startsWith('0')) return '972' + digits.slice(1);
  return digits;
}
function leadText(l) {
  const lines = ['*פנייה חדשה מהאתר*', 'שם: ' + l.name, 'טלפון: ' + l.phone];
  if (l.service) lines.push('שירות: ' + l.service);
  if (l.msg) lines.push('', l.msg.length > 700 ? l.msg.slice(0, 700) + '…' : l.msg);
  lines.push('', 'לחזרה בוואטסאפ: https://wa.me/' + intlPhone(l.phone.replace(/\D/g, '')));
  if (l.page && l.page !== '/') lines.push('מהעמוד: ' + l.page);
  return lines.join('\n');
}
async function sendWhatsApp(env, text) {
  const phone = env.CALLMEBOT_PHONE || '+972528790392';
  const u = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(phone) + '&text=' + encodeURIComponent(text) + '&apikey=' + encodeURIComponent(env.CALLMEBOT_KEY);
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
    const body = (await r.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const ok = r.ok && (/queued|sent/i.test(body) || !/error|invalid|not\s+active|wrong/i.test(body));
    return (ok ? 'ok ' : 'fail ') + r.status + ' ' + body.slice(0, 120);
  } catch (e) {
    return 'fail ' + String(e && e.message || e).slice(0, 120);
  }
}
async function deliverLead(env, l) {
  const wa = await sendWhatsApp(env, leadText(l));
  await env.DB.prepare('UPDATE leads SET wa = ? WHERE id = ?').bind(wa, l.id).run();
  if (!wa.startsWith('ok')) {
    // הוואטסאפ לא עבר: התראה לאפליקציה במקום, כדי שהפנייה לא תלך לאיבוד
    await kvSet(env, 'feed', { title: 'פנייה חדשה מהאתר', body: `${l.name} · ${l.phone}${l.service ? ' · ' + l.service : ''}`, url: '/studio/', at: Date.now() });
    await pushAll(env);
  }
  return wa;
}
async function takeLead(req, env, ctx) {
  if (!ALLOWED_ORIGINS.includes(req.headers.get('Origin') || '')) return json(req, { error: 'origin' }, 403);
  if (!env.CALLMEBOT_KEY) return json(req, { error: 'not_ready' }, 503);
  const raw = await req.text();
  if (raw.length > 8000) return json(req, { error: 'too_big' }, 413);
  let b;
  try { b = JSON.parse(raw); } catch { return json(req, { error: 'bad_json' }, 400); }
  if (!b || typeof b !== 'object') return json(req, { error: 'bad_json' }, 400);
  // שדה נסתר מלא או שליחה מהירה מדי: לא אדם. עונים "התקבל" ולא שומרים.
  if (clip(b.hp, 200) || !(Number(b.t) >= 2500)) return json(req, { ok: true });
  const l = {
    id: randHex(12),
    name: clip(b.name, 80),
    phone: clip(b.phone, 24),
    service: clip(b.service, 60),
    msg: clip(b.msg, 1500),
    page: clip(b.page, 100),
  };
  const digits = l.phone.replace(/\D/g, '');
  if (!l.name) return json(req, { error: 'name' }, 400);
  if (digits.length < 9 || digits.length > 15) return json(req, { error: 'phone' }, 400);
  const ip = await ipTag(req);
  const now = Date.now();
  const mine = await env.DB.prepare('SELECT COUNT(*) AS n FROM leads WHERE ip = ? AND created > ?').bind(ip, now - 3600e3).first();
  if ((mine?.n || 0) >= LEAD_PER_HOUR) return json(req, { error: 'too_many' }, 429);
  const all = await env.DB.prepare('SELECT COUNT(*) AS n FROM leads WHERE created > ?').bind(now - 864e5).first();
  if ((all?.n || 0) >= LEAD_PER_DAY) return json(req, { error: 'busy' }, 429);
  await env.DB.prepare('INSERT INTO leads (id, created, name, phone, service, msg, page, ip, wa) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)')
    .bind(l.id, now, l.name, l.phone, l.service, l.msg, l.page, ip, 'pending').run();
  const job = deliverLead(env, l);
  if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
  return json(req, { ok: true });
}

// ---------- ניתוב ----------
export default {
  async fetch(req, env, ctx) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');
    try {
      await ensureSchema(env);

      if (path === '' || path === '/api/health') return json(req, { ok: true, app: 'studio-api' });

      if (path === '/api/status') {
        const auth = await kvGet(env, 'auth');
        return json(req, { setup: !!auth });
      }

      if (path === '/api/setup' && req.method === 'POST') {
        const auth = await kvGet(env, 'auth');
        if (auth) return json(req, { error: 'already_setup' }, 409);
        const { password } = await req.json();
        if (!password || String(password).length < 6) return json(req, { error: 'short_password' }, 400);
        const salt = randHex(16);
        const epoch = randHex(8);
        await kvSet(env, 'auth', { salt, hash: await pbkdf2(String(password), salt), epoch });
        return json(req, { token: await makeToken(env, epoch) });
      }

      if (path === '/api/login' && req.method === 'POST') {
        const auth = await kvGet(env, 'auth');
        if (!auth) return json(req, { error: 'not_setup' }, 409);
        const { password } = await req.json();
        const ok = (await pbkdf2(String(password || ''), auth.v.salt)) === auth.v.hash;
        if (!ok) {
          await new Promise((r) => setTimeout(r, 800));
          return json(req, { error: 'bad_password' }, 401);
        }
        return json(req, { token: await makeToken(env, auth.v.epoch) });
      }

      // הטקסט של ההתראה האחרונה, לפי מפתח של מנוי (ה־Service Worker לא מחזיק טוקן)
      if (path === '/api/feed') {
        const key = url.searchParams.get('key') || '';
        const sub = key && (await env.DB.prepare('SELECT id FROM subs WHERE id = ?').bind(key).first());
        if (!sub) return json(req, { title: 'אליה עזרא סטודיו', body: 'יש עדכון באפליקציה', url: '/studio/' });
        const feed = await kvGet(env, 'feed');
        return json(req, feed ? feed.v : { title: 'אליה עזרא סטודיו', body: 'אין תזכורות חדשות', url: '/studio/' });
      }

      if (path === '/api/vapid') return json(req, { key: (await vapidKeys(env)).pub });

      // פנייה מהטפסים באתר (בלי טוקן; בודק מקור, שדה נסתר וקצב)
      if (path === '/api/lead' && req.method === 'POST') return takeLead(req, env, ctx);
      // האתר שואל אם השליחה הישירה מוכנה; אם לא, הטפסים פותחים וואטסאפ כמו קודם
      if (path === '/api/lead' && req.method === 'GET') return json(req, { ready: !!env.CALLMEBOT_KEY });

      // מכאן והלאה רק עם טוקן
      if (!(await checkToken(env, req))) return json(req, { error: 'unauthorized' }, 401);

      if (path === '/api/data' && req.method === 'GET') {
        const d = await kvGet(env, 'data');
        return json(req, d ? { data: d.v, ver: d.ver, updated: d.updated } : { data: null, ver: 0 });
      }
      if (path === '/api/data' && req.method === 'PUT') {
        const { data, baseVer } = await req.json();
        if (!data || typeof data !== 'object' || !Array.isArray(data.jobs) || !Array.isArray(data.clients)) return json(req, { error: 'bad_data' }, 400);
        const cur = await kvGet(env, 'data');
        const curVer = cur ? cur.ver : 0;
        if (Number(baseVer) !== curVer) return json(req, { error: 'conflict', data: cur?.v, ver: curVer }, 409);
        // גיבוי יומי לפני דריסה
        if (cur) {
          const day = todayIL();
          const bk = await kvGet(env, 'backup:' + day);
          if (!bk) await kvSet(env, 'backup:' + day, cur.v, cur.ver);
        }
        await kvSet(env, 'data', data, curVer + 1);
        return json(req, { ver: curVer + 1 });
      }

      if (path === '/api/backups' && req.method === 'GET') {
        const { results } = await env.DB.prepare("SELECT k, ver, updated FROM kv WHERE k LIKE 'backup:%' ORDER BY k DESC LIMIT 60").all();
        return json(req, { backups: results });
      }
      if (path === '/api/backup' && req.method === 'GET') {
        const b = await kvGet(env, 'backup:' + (url.searchParams.get('day') || ''));
        return b ? json(req, { data: b.v, ver: b.ver }) : json(req, { error: 'not_found' }, 404);
      }

      if (path === '/api/contacts' && req.method === 'GET') {
        const c = await kvGet(env, 'contacts');
        return json(req, { contacts: c ? c.v : [], updated: c?.updated || 0 });
      }
      if (path === '/api/contacts' && req.method === 'PUT') {
        const { contacts } = await req.json();
        if (!Array.isArray(contacts) || contacts.length > 20000) return json(req, { error: 'bad_contacts' }, 400);
        const clean = contacts
          .filter((c) => c && c.n)
          .map((c) => ({ n: String(c.n).slice(0, 120), p: String(c.p || '').slice(0, 20) }));
        await kvSet(env, 'contacts', clean);
        return json(req, { count: clean.length });
      }

      if (path === '/api/password' && req.method === 'POST') {
        const { oldPassword, newPassword } = await req.json();
        const auth = await kvGet(env, 'auth');
        if ((await pbkdf2(String(oldPassword || ''), auth.v.salt)) !== auth.v.hash) return json(req, { error: 'bad_password' }, 401);
        if (!newPassword || String(newPassword).length < 6) return json(req, { error: 'short_password' }, 400);
        const salt = randHex(16);
        const epoch = randHex(8); // מנתק את כל המכשירים האחרים
        await kvSet(env, 'auth', { salt, hash: await pbkdf2(String(newPassword), salt), epoch });
        return json(req, { token: await makeToken(env, epoch) });
      }

      if (path === '/api/leads' && req.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT id, created, name, phone, service, msg, page, wa FROM leads ORDER BY created DESC LIMIT 200').all();
        return json(req, { leads: results || [] });
      }
      if (path === '/api/lead' && req.method === 'DELETE') {
        await env.DB.prepare('DELETE FROM leads WHERE id = ?').bind(url.searchParams.get('id') || '').run();
        return json(req, { ok: true });
      }

      if (path === '/api/push/subscribe' && req.method === 'POST') {
        const { subscription } = await req.json();
        if (!subscription?.endpoint || !/^https:\/\//.test(subscription.endpoint)) return json(req, { error: 'bad_sub' }, 400);
        const existing = await env.DB.prepare('SELECT id FROM subs WHERE endpoint = ?').bind(subscription.endpoint).first();
        const id = existing?.id || randHex(16);
        await env.DB.prepare('INSERT INTO subs (id, endpoint, data, created) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(endpoint) DO UPDATE SET data = ?3')
          .bind(id, subscription.endpoint, JSON.stringify(subscription), Date.now()).run();
        return json(req, { key: id });
      }
      if (path === '/api/push/test' && req.method === 'POST') {
        return json(req, await runDigest(env, true));
      }
      if (path === '/api/push/run' && req.method === 'POST') {
        return json(req, await runDigest(env, false));
      }

      return json(req, { error: 'not_found' }, 404);
    } catch (e) {
      return json(req, { error: 'server', message: String(e && e.message || e) }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    await ensureSchema(env);
    await env.DB.prepare('DELETE FROM leads WHERE created < ?').bind(Date.now() - LEAD_KEEP_DAYS * 864e5).run();
    // ה־cron רץ פעמיים (06:00 ו־07:00 UTC) כדי לפגוש 09:00 בשעון ישראל גם בחורף וגם בקיץ
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(new Date()));
    if (hour !== 9) return;
    ctx.waitUntil(runDigest(env, false));
  },
};
