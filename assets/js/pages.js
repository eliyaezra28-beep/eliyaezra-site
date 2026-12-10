/* Inner pages: accessibility panel, price list filter, order form, client guide tabs, card sharing, Shabbat page */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const WA = 'https://wa.me/972528790392';
  const smooth = el => {
    if (!el) return;
    const y = el.getBoundingClientRect().top + scrollY - 96;
    if (window.__lenis) window.__lenis.scrollTo(y); else scrollTo({ top: y, behavior: root.classList.contains('rm') ? 'auto' : 'smooth' });
  };

  // old addresses of the works page: /work?type=video and friends
  if (/\/work\/(index\.html)?$/.test(location.pathname) && params.get('type')) {
    const ix = /index\.html$/.test(location.pathname) ? 'index.html' : '', h = location.hash.slice(1);
    const to = {
      video: h === 'video-reels' ? ['../services/business-videos/', ''] : ['../clips/', h === 'video-ai' ? '#ai' : '#filmed'],
      covers: ['covers/', ''], lyrics: ['../clips/', '#lyrics'], photo: ['../photography/', ''], branding: ['../branding/', '']
    }[params.get('type')];
    if (to) location.replace(to[0] + ix + to[1]);
  }

  // accessibility: calm motion and highlighted links, kept in this browser
  const panel = $('.a11y');
  if (panel) {
    const btn = $('button', panel), pan = $('.pan', panel);
    let st = {};
    try { st = JSON.parse(localStorage.getItem('a11y') || '{}'); } catch (e) { st = {}; }
    const apply = () => {
      root.classList.toggle('rm', !!st.rm);
      root.classList.toggle('hl', !!st.hl);
      if (st.rm && window.__lenis) { window.__lenis.destroy(); window.__lenis = null; }
      if (st.rm) $$('.rv,.split').forEach(el => el.classList.add('in'));
    };
    $$('input[data-k]', pan).forEach(inp => {
      inp.checked = !!st[inp.dataset.k];
      inp.addEventListener('change', () => {
        st[inp.dataset.k] = inp.checked;
        try { localStorage.setItem('a11y', JSON.stringify(st)); } catch (e) { /* private mode */ }
        apply();
      });
    });
    const open = v => { pan.hidden = !v; btn.setAttribute('aria-expanded', String(v)); };
    btn.addEventListener('click', () => open(pan.hidden));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pan.hidden) { open(false); btn.focus(); } });
    document.addEventListener('click', e => { if (!pan.hidden && !panel.contains(e.target)) open(false); });
  }

  // price list: a row of services, and ?service= or #price-... from links
  const plist = $('#plist');
  if (plist) {
    const chips = $$('.pfil .chipb'), cats = $$('.pcat', plist);
    const pick = (v, scroll) => {
      chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.c === v)));
      cats.forEach(c => { c.hidden = v !== 'all' && c.id !== v; });
      if (window.__lenis) window.__lenis.resize();
      if (scroll) smooth($('.pfil'));
    };
    chips.forEach(c => c.addEventListener('click', () => {
      pick(c.dataset.c, false);
      history.replaceState(null, '', c.dataset.c === 'all' ? location.pathname : location.pathname + '?service=' + c.dataset.c);
    }));
    const want = params.get('service');
    if (want && cats.some(c => c.id === want)) pick(want, false);
    const openRow = () => {
      const row = location.hash && $(location.hash);
      if (row && row.matches('details.prow')) {
        const cat = row.closest('.pcat');
        if (cat.hidden) pick('all', false);
        row.open = true;
        setTimeout(() => smooth(row), 60);
      }
    };
    openRow();
    addEventListener('hashchange', openRow);
  }

  // short videos: a play button over the picture; the player's own controls show once the video plays, and one plays at a time
  const vids = $$('.vids video');
  vids.forEach(v => {
    const w = document.createElement('div');
    w.className = 'vwrap';
    v.before(w);
    w.appendChild(v);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'vgo';
    b.setAttribute('aria-label', 'לצפייה: ' + (v.getAttribute('aria-label') || 'סרטון'));
    b.innerHTML = '<span class="play"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg></span>';
    w.appendChild(b);
    v.controls = false;
    b.addEventListener('click', () => { v.controls = true; b.remove(); v.play().catch(() => {}); });
    v.addEventListener('play', () => vids.forEach(o => { if (o !== v && !o.paused) o.pause(); }));
  });

  // price list v2: one field at a time, and a card opens a window with what is included and the way to order
  const ptabs = $('#ptabs');
  if (ptabs) {
    const tabs = $$('[role=tab]', ptabs), pans = $$('.pcat2'), dlg = $('.pdlg');
    const show = (key, focus) => {
      tabs.forEach(t => {
        const on = t.id === 'pt-' + key;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        if (!on) return;
        if (focus) t.focus({ preventScroll: true });
        if (ptabs.scrollWidth > ptabs.clientWidth) {   // phones: bring the chosen field to the middle of its row
          const r = t.getBoundingClientRect(), pr = ptabs.getBoundingClientRect();
          ptabs.scrollBy({ left: (r.left + r.width / 2) - (pr.left + pr.width / 2), behavior: 'smooth' });
        }
      });
      pans.forEach(p => { p.hidden = p.dataset.c !== key; });
      if (window.__lenis) window.__lenis.resize();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => { show(t.id.slice(3)); history.replaceState(null, '', location.pathname + '?service=' + t.id.slice(3)); });
      t.addEventListener('keydown', e => {
        const d = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;   // right to left: the next field is on the left
        if (!d) return;
        e.preventDefault();
        const n = tabs[(i + d + tabs.length) % tabs.length];
        show(n.id.slice(3), true);
      });
    });
    let last = null;
    const openCard = card => {
      const txt = $('p', card).textContent;
      $('.pde', dlg).textContent = $('#pt-' + card.closest('.pcat2').dataset.c).textContent;
      $('#pdlg-h', dlg).textContent = $('h3', card).textContent;
      const a = $('.amt', dlg), ca = $('.amt', card);
      a.innerHTML = ca.innerHTML;
      a.className = ca.className;
      $('.pdl', dlg).textContent = txt;
      $('.pdl', dlg).hidden = !txt;
      $('.pdm', dlg).innerHTML = $('.pdet', card).innerHTML;
      last = card;
      if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
      dlg.scrollTop = 0;
      if (window.__lenis) window.__lenis.stop();
      history.replaceState(null, '', location.pathname + location.search + '#' + card.id);
    };
    dlg.addEventListener('close', () => {
      if (window.__lenis) window.__lenis.start();
      history.replaceState(null, '', location.pathname + location.search);
      if (last) $('.pgo', last).focus({ preventScroll: true });
    });
    $('.pdx', dlg).addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // a click outside the window
    $$('.pc2').forEach(c => $('.pgo', c).addEventListener('click', () => openCard(c)));
    const want = params.get('service');
    if (want && pans.some(p => p.dataset.c === want)) show(want);
    const card = location.hash && document.getElementById(location.hash.slice(1));
    if (card && card.matches('.pc2')) { show(card.closest('.pcat2').dataset.c); openCard(card); }
  }

  // order: category, package, then the details go out as a WhatsApp message
  const ord = $('#order');
  if (ord) {
    const cats = $$('.ocats .chipb', ord), groups = $$('.ocat', ord), cards = $$('.pk', ord);
    const det = $('#odet'), formSec = $('#o-form'), form = $('#oform'), err = $('#o-err');
    let cat = null, pk = null;
    const showCat = (c, scroll) => {
      cat = c;
      cats.forEach(x => x.setAttribute('aria-pressed', String(x.dataset.c === c)));
      groups.forEach(g => { g.hidden = g.dataset.c !== c; });
      if (pk && pk.dataset.c !== c) choose(null);
      $$('.ofld, .ocn', form).forEach(f => { f.hidden = !(' ' + f.dataset.c + ' ').includes(' ' + c + ' '); });
      if (window.__lenis) window.__lenis.resize();
      if (scroll) smooth($('#o-pk'));
    };
    const choose = (card, scroll) => {
      pk = card;
      cards.forEach(x => x.setAttribute('aria-pressed', String(x === card)));
      $$('.pkd', det).forEach(d => { d.hidden = !card || d.dataset.p !== card.dataset.p; });
      det.hidden = !card;
      if (card) {
        const g = card.closest('.ocat');
        g.after(det);
        $('#o-name').textContent = $('b', card).textContent;
        $('#o-price').textContent = $('.pr', card).textContent;
      } else formSec.hidden = true;
      if (window.__lenis) window.__lenis.resize();
      if (card && scroll) smooth(det);
    };
    cats.forEach(c => c.addEventListener('click', () => showCat(c.dataset.c, true)));
    cards.forEach(c => c.addEventListener('click', () => choose(c, true)));
    $$('.go-form', det).forEach(b => b.addEventListener('click', () => {
      formSec.hidden = false;
      if (window.__lenis) window.__lenis.resize();
      smooth(formSec);
      setTimeout(() => { const f = $('.ofld:not([hidden]) input, .ofld:not([hidden]) select, #o-fname', form); if (f) f.focus({ preventScroll: true }); }, 500);
    }));
    $('#o-change').addEventListener('click', () => { formSec.hidden = true; smooth($('#o-pk')); });
    const firstCat = params.get('service'), firstPk = params.get('package');
    showCat(cats.some(c => c.dataset.c === firstCat) ? firstCat : cats[0].dataset.c, false);
    const pre = firstPk && cards.find(c => c.dataset.p === firstPk);
    if (pre) { showCat(pre.dataset.c, false); choose(pre, false); setTimeout(() => smooth(det), 300); }

    form.addEventListener('submit', e => {
      e.preventDefault();
      err.textContent = '';
      if ($('#o-web', form).value) return;   // a filled hidden field: not a person
      const miss = [];
      $$('[required]', form).forEach(f => {
        const box = f.closest('.ofld');
        if (box && box.hidden) return;
        const bad = f.type === 'checkbox' ? !f.checked : !f.value.trim();
        f.toggleAttribute('aria-invalid', bad);
        if (bad) miss.push(f);
      });
      const phone = $('#o-phone', form);
      if (phone.value.trim() && phone.value.replace(/\D/g, '').length < 9) { miss.push(phone); phone.setAttribute('aria-invalid', ''); }
      if (miss.length) {
        err.textContent = miss.includes($('#o-consent', form)) && miss.length === 1 ? 'כדי לשלוח, סמנו שקראתם את פרטי החבילה.' : 'חסרים כמה פרטים. השדות המסומנים נדרשים לשליחה.';
        miss[0].focus();
        return;
      }
      const lines = ['היי אליה, אשמח להזמין דרך האתר.', '', 'שירות: ' + $('.ocats [aria-pressed=true]', ord).textContent.trim()];
      if (pk) lines.push('חבילה: ' + $('b', pk).textContent.trim() + ' · ' + $('.pr', pk).textContent.trim());
      $$('.ofld:not([hidden])', form).forEach(box => {
        const m = box.dataset.m;
        if (box.matches('fieldset')) {
          const on = $$('input:checked', box).map(x => x.value);
          if (on.length) lines.push(m + ': ' + on.join(', '));
          return;
        }
        const f = $('input,select,textarea', box);
        let v = f.value.trim();
        if (!v) return;
        if (f.type === 'date') { const [y, mo, d] = v.split('-'); v = d + '.' + mo + '.' + y; }
        lines.push(m + ': ' + v);
      });
      lines.push('', 'שם: ' + $('#o-fname', form).value.trim(), 'טלפון: ' + phone.value.trim());
      window.open(WA + '?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
    });
    $$('input,select,textarea', form).forEach(f => f.addEventListener('input', () => f.removeAttribute('aria-invalid')));
  }

  // client guide: one way of working at a time, chosen by its pill or by the address (#web-process ...)
  const procs = $('.procs');
  if (procs) {
    const items = $$('.proc', procs), pills = $$('.ptabs .chipb');
    procs.classList.add('tabbed');
    const show = (id, scroll) => {
      const el = items.find(x => x.id === id) || items[0];
      items.forEach(x => { x.hidden = x !== el; });
      pills.forEach(p => p.setAttribute('aria-current', String(p.getAttribute('href') === '#' + el.id)));
      if (window.__lenis) window.__lenis.resize();
      if (scroll) smooth($('.ptabs'));
    };
    pills.forEach(p => p.addEventListener('click', e => {
      e.preventDefault();
      const id = p.getAttribute('href').slice(1);
      show(id, false);
      history.replaceState(null, '', '#' + id);
    }));
    const fromHash = () => {
      const id = location.hash.slice(1);
      if (items.some(x => x.id === id)) { show(id, false); setTimeout(() => smooth($('.ptabs')), 60); return true; }
      const d = id && document.getElementById(id);
      if (d && d.matches('details')) { d.open = true; setTimeout(() => smooth(d), 60); }
      return false;
    };
    if (!fromHash()) show(items[0].id, false);
    addEventListener('hashchange', fromHash);
  }

  // business card: share
  const share = $('#share');
  if (share) {
    const status = $('#status');
    share.addEventListener('click', async () => {
      const data = { title: 'אליה עזרא · ELIYA EZRA STUDIO', text: 'עיצוב, צילום ווידאו. אליה עזרא, עכו.', url: location.href.split('#')[0].split('?')[0] };
      try {
        if (navigator.share) { await navigator.share(data); return; }
        await navigator.clipboard.writeText(data.url);
        status.textContent = 'הקישור הועתק.';
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        status.textContent = 'אפשר להעתיק את הקישור משורת הכתובת.';
      }
    });
  }

  // Shabbat page: a few faint specks floating up through the air (fewer and fainter on phones)
  const dust = $('.shab-dust');
  if (dust && dust.getContext) {
    const ctx = dust.getContext('2d');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const tints = [[236, 140, 176], [244, 166, 196], [255, 196, 150], [226, 168, 212]];
    const sprites = tints.map(([r, g, b]) => {   // a soft round dot drawn once per colour, then stamped
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, `rgba(${r},${g},${b},1)`); gr.addColorStop(.22, `rgba(${r},${g},${b},.85)`);
      gr.addColorStop(.5, `rgba(${r},${g},${b},.28)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return c;
    });
    let W = 0, H = 0, parts = [], raf = 0, last = 0, phone = innerWidth < 641;
    const make = (y, big) => {
      big = big == null ? Math.random() < .06 : big;
      return { big, x: Math.random() * W, y: y == null ? Math.random() * H : y,
        r: big ? 7 + Math.random() * 10 : phone ? 1 + Math.random() * 1.8 : 1.2 + Math.random() * 2.4,
        vy: -(big ? 3 + Math.random() * 5 : 6 + Math.random() * 12), sway: 6 + Math.random() * 16,
        ph: Math.random() * 6.28, sp: .25 + Math.random() * .6,
        a: big ? .04 + Math.random() * .05 : phone ? .15 + Math.random() * .25 : .2 + Math.random() * .3, tw: .4 + Math.random() * 1.1,
        s: sprites[Math.random() * sprites.length | 0] };
    };
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = innerWidth; H = innerHeight; dust.width = W * dpr; dust.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      phone = W < 641;
      const n = Math.round(phone ? Math.min(24, Math.max(12, W * H / 16000)) : Math.min(70, Math.max(20, W * H / 26000)));
      while (parts.length < n) parts.push(make());
      parts.length = n;
    };
    const draw = t => {
      const dt = last ? Math.min(.05, (t - last) / 1000) : 0; last = t;
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.y += p.vy * dt; p.ph += p.sp * dt;
        if (p.y < -p.r * 3) Object.assign(p, make(H + p.r * 3, p.big));
        const x = p.x + Math.sin(p.ph) * p.sway, R = p.r * 2.4;
        ctx.globalAlpha = p.a * (.55 + .45 * Math.sin(t / 1000 * p.tw + p.ph));
        ctx.drawImage(p.s, x - R, p.y - R, R * 2, R * 2);
      }
      ctx.globalAlpha = 1;
      if (!calm.matches) raf = requestAnimationFrame(draw);
    };
    const start = () => { cancelAnimationFrame(raf); last = 0; raf = requestAnimationFrame(draw); };
    size(); start();
    addEventListener('resize', () => { size(); if (calm.matches) start(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else start(); });
  }

  // Shabbat page: the times of this Shabbat or holiday, or of the next one
  const sh = $('#shabbat');
  if (sh && window.SHABBAT_TIMES) {
    const now = Date.now() + (window.__skew || 0);
    const list = window.SHABBAT_TIMES;
    const w = list.find(x => now < x.open) || list[list.length - 1];
    const closed = now >= w.close && now < w.open;
    $('.lbl', sh).textContent = w.label;
    $('.dt', sh).textContent = w.date;
    $('tbody', sh).innerHTML = w.cities.map(c => '<tr><th scope="row">' + c[0] + '</th><td>' + c[1] + '</td><td>' + c[2] + '</td></tr>').join('');
    const holiday = w.kind !== 'shabbat';
    $('.bye', sh).textContent = w.kind === 'both' ? 'שבת שלום וחג שמח.' : holiday ? 'חג שמח.' : 'שבת שלום.';
    $('#reopen').textContent = 'ניפגש ב' + (w.kind === 'both' ? 'צאת השבת והחג' : holiday ? 'צאת החג' : 'צאת השבת') + ', בשעה ' + w.end + '.';
    $('#tt-in').textContent = holiday ? 'כניסה' : 'כניסת שבת';
    $('#tt-out').textContent = holiday ? 'יציאה' : 'צאת שבת';
    const pv = $('.pv');
    if (pv) pv.hidden = closed;
  }
})();
