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
