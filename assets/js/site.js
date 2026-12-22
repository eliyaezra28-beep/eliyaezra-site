{
  window.__ok = true;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || root.classList.contains('rm');   // the system setting, or calm motion from the accessibility panel
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // smooth, slightly weighted scrolling
  let lenis = null;
  if (!calm && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.95, anchors: { offset: -84 } });
    window.__lenis = lenis;   // the accessibility panel stops it when motion is turned down
  }
  // while the opening screen plays, the page waits: no scrolling, and the numbers count only once it has faded
  const afterIntro = f => { if (root.classList.contains('intro')) document.addEventListener('introend', f, { once: true }); else f(); };
  if (lenis && root.classList.contains('intro')) { lenis.stop(); afterIntro(() => lenis.start()); }

  let io = null;
  const reveal = els => els.forEach(el => { if (io) io.observe(el); else el.classList.add('in'); });
  if ('IntersectionObserver' in window && !calm) {
    io = new IntersectionObserver(entries => entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  }

  // back button: back in the visitor's own history when they came from this site, else its link (the page above this one)
  const back = $('.top .back');
  if (back) back.addEventListener('click', e => {
    try {
      if (history.length > 1 && document.referrer && new URL(document.referrer).origin === location.origin) { e.preventDefault(); history.back(); }
    } catch (_) {}
  });

  // mobile menu
  const bar = $('.top'), menuBtn = $('.menu');
  if (bar && menuBtn) {
    const closeMenu = () => { bar.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); };
    menuBtn.addEventListener('click', () => { const open = bar.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', String(open)); });
    $$('.nav a').forEach(a => a.addEventListener('click', closeMenu));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  }

  // tabs (every tablist on the page)
  $$('[role=tablist]').forEach(list => {
    const tabs = $$('[role=tab]', list);
    const select = (t, push) => {
      tabs.forEach(x => {
        const on = x === t;
        x.setAttribute('aria-selected', String(on));
        x.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(x.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      if (push && document.body.contains($('.phead'))) history.replaceState(null, '', '#' + t.id.replace(/^t-/, ''));
      if (lenis) lenis.resize();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t, true));
      t.addEventListener('keydown', e => {
        // RTL: the left arrow moves to the next tab
        const step = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const n = tabs[(i + step + tabs.length) % tabs.length];
        select(n, true); n.focus();
      });
    });
    // a link like clips/#filmed opens that tab
    const want = location.hash && document.getElementById('t-' + location.hash.slice(1));
    if (want && tabs.includes(want)) select(want, false);
  });

  // long lists show their first works, and a button under them shows more. On phones that is 10, then 20 at a time;
  // on wider screens 12, then 24, so the last row of the grid stays full.
  const wide = matchMedia('(min-width: 641px)');
  $$('[data-more]').forEach(grid => {
    const bar = document.createElement('div');
    bar.className = 'morebar';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn o';
    bar.appendChild(btn);
    grid.after(bar);
    let pages = 0;
    const apply = fresh => {
      const max = (wide.matches ? (+grid.dataset.more || 12) : 10) + pages * (wide.matches ? 24 : 20);   // data-more="20" sets the first count on wide screens
      const list = Array.from(grid.children).filter(el => !el.classList.contains('gone'));
      list.forEach((el, i) => {
        const was = el.classList.contains('over');
        el.classList.toggle('over', i >= max);
        if (was && i < max && fresh) { el.classList.add('in'); el.classList.remove('fin'); void el.offsetWidth; el.classList.add('fin'); }
      });
      const left = Math.max(0, list.length - max);
      bar.hidden = left === 0;
      btn.innerHTML = 'הצג עוד <span class="left">· נשארו ' + left + '</span>';
      if (lenis) lenis.resize();
    };
    btn.addEventListener('click', () => { pages++; apply(true); });
    grid.__reset = () => { pages = 0; apply(false); };   // a new filter starts again from the first works
    if (wide.addEventListener) wide.addEventListener('change', () => apply(false)); else wide.addListener(() => apply(false));
    apply(false);
  });

  // sub filters (lyric styles, photo albums): a chip shows the items that carry its value
  $$('.filters').forEach(group => {
    const panel = group.closest('[role=tabpanel]') || group.parentElement;
    const desc = $('.sdesc', panel);
    const chipsEls = $$('button.chipb', group);
    chipsEls.forEach(c => c.addEventListener('click', () => {
      chipsEls.forEach(x => x.setAttribute('aria-pressed', String(x === c)));
      const v = ' ' + (c.dataset.f || 'all') + ' ';
      $$('[data-f]', panel).forEach(el => {
        if (el.classList.contains('chipb')) return;
        const show = (' ' + el.dataset.f + ' ').includes(v);
        el.classList.toggle('gone', !show);
        if (show) { el.classList.add('in'); el.classList.remove('fin'); void el.offsetWidth; el.classList.add('fin'); }
      });
      if (desc) desc.textContent = c.dataset.desc || '';
      $$('[data-more]', panel).forEach(g => g.__reset && g.__reset());
      if (lenis) lenis.resize();
    }));
  });

  // pictures open large, one after another (arrows, swipe, Esc)
  const lb = $('#lb');
  if (lb && typeof lb.showModal === 'function') {
    const im = $('img', lb), cap = $('figcaption', lb);
    let list = [], k = 0;
    const show = i => {
      if (!list.length) return;
      k = (i + list.length) % list.length;
      const a = list[k];
      im.classList.remove('ok');
      im.onload = () => im.classList.add('ok');
      im.src = a.getAttribute('href');
      im.alt = a.dataset.cap || '';
      cap.textContent = a.dataset.cap || '';
      [1, -1].forEach(d => { const n = list[(k + d + list.length) % list.length]; if (n) { const p = new Image(); p.src = n.getAttribute('href'); } });
    };
    document.addEventListener('click', e => {
      const a = e.target.closest('a[data-lb]');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      const scope = a.closest('[data-lbg]') || a.parentElement;
      list = $$('a[data-lb]', scope).filter(x => !x.classList.contains('gone'));
      show(Math.max(0, list.indexOf(a)));
      lb.showModal();
      if (lenis) lenis.stop();
    });
    $('.prev', lb).addEventListener('click', () => show(k - 1));
    $('.next', lb).addEventListener('click', () => show(k + 1));
    $('.x', lb).addEventListener('click', () => lb.close());
    lb.addEventListener('click', e => { if (e.target === lb || e.target.tagName === 'FIGURE') lb.close(); });
    lb.addEventListener('close', () => { im.removeAttribute('src'); if (lenis) lenis.start(); });
    lb.addEventListener('keydown', e => {   // right to left: the left arrow goes on
      if (e.key === 'ArrowLeft') show(k + 1);
      if (e.key === 'ArrowRight') show(k - 1);
    });
    let tx = null;
    lb.addEventListener('touchstart', e => { tx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', e => {
      if (tx === null) return;
      const d = e.changedTouches[0].clientX - tx;
      if (Math.abs(d) > 50) show(d > 0 ? k + 1 : k - 1);
      tx = null;
    });
  }

  // video player: clips open in a player window inside the page. If the player does not answer within a few seconds,
  // a link to watch it on YouTube shows under the window. Inside a frame (Claude's preview), players from other sites
  // are blocked, so the window shows the clip's picture and a button to watch it on YouTube.
  let framed = true;
  try { framed = window.self !== window.top; } catch (e) { framed = true; }
  const dlg = $('#player');
  if (dlg && typeof dlg.showModal === 'function') {
    const frame = dlg.querySelector('iframe'), out = dlg.querySelector('.out'), alt = dlg.querySelector('.alt');
    let heard = false, wait = null;
    addEventListener('message', e => { if (e.source === frame.contentWindow && typeof e.data === 'string') heard = true; });
    frame.addEventListener('load', () => {
      if (frame.src === 'about:blank') return;
      try { frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 'player', channel: 'widget' }), '*'); } catch (e) {}
    });
    document.addEventListener('click', e => {
      const a = e.target.closest('[data-yt]');
      if (!a || a.closest('.sv') || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      const id = encodeURIComponent(a.dataset.yt), watch = 'https://www.youtube.com/watch?v=' + id;
      clearTimeout(wait);
      if (out) { out.hidden = true; out.href = watch; }
      if (framed && alt) {
        const pic = a.querySelector('img');
        alt.querySelector('img').src = pic ? (pic.currentSrc || pic.src) : '';
        alt.querySelector('a').href = watch;
        alt.hidden = false;
        frame.hidden = true;
      } else {
        if (alt) alt.hidden = true;
        frame.hidden = false;
        heard = false;
        frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&rel=0&playsinline=1&enablejsapi=1';
        wait = setTimeout(() => { if (!heard && out && dlg.open) out.hidden = false; }, 5000);
      }
      dlg.showModal();
      if (lenis) lenis.stop();
    });
    dlg.addEventListener('close', () => { clearTimeout(wait); frame.src = 'about:blank'; if (lenis) lenis.start(); });
    dlg.querySelector('.x').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  }

  // contact form: builds a ready WhatsApp message, nothing is stored
  const form = $('#lead'), send = $('#send');
  if (form && send) {
    const base = 'https://wa.me/972528790392?text=';
    const update = () => {
      const name = $('#f-name').value.trim();
      const service = $('#f-service').value;
      const msg = $('#f-msg').value.trim();
      let text = 'היי אליה, הגעתי מהאתר.';
      if (name) text += ' קוראים לי ' + name + '.';
      if (service) text += ' אשמח לשמוע על ' + service + '.';
      if (msg) text += '\n' + msg;
      if (!name && !service && !msg) text = 'היי אליה, הגעתי מהאתר ואשמח לשמוע פרטים';
      send.href = base + encodeURIComponent(text);
    };
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    form.addEventListener('submit', e => { e.preventDefault(); update(); send.click(); });
    update();
  }

  // "בואו נדבר": bring the whole contact card into view just under the header (centred when there is room)
  const card = $('#contact .contact');
  if (card) {
    const fit = smoothIt => {
      card.classList.add('in');
      let y = 0;
      for (let el = card; el; el = el.offsetParent) y += el.offsetTop;
      const hd = $('header'), top = hd ? hd.getBoundingClientRect().bottom : 0;
      const spare = Math.max(8, Math.min(60, (innerHeight - top - card.offsetHeight) / 2));
      const to = Math.max(0, y - top - spare);
      if (lenis && smoothIt) lenis.scrollTo(to, { duration: 1.1 });
      else if (lenis) lenis.scrollTo(to, { immediate: true });
      else window.scrollTo({ top: to, behavior: smoothIt && !calm ? 'smooth' : 'auto' });
    };
    $$('a[href="#contact"]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();   // the smooth-scroll library would stop at the section's edge instead
      if (location.hash !== '#contact') history.pushState(null, '', '#contact');
      fit(true);
    }));
    if (location.hash === '#contact') addEventListener('load', () => setTimeout(() => fit(false), 60));
    // the floating WhatsApp button hides while the card (which has its own) is on screen
    if ('IntersectionObserver' in window) new IntersectionObserver(es => root.classList.toggle('at-contact', es[0].isIntersecting), { threshold: 0.5 }).observe(card);
  }

  const yr = $('#yr');
  if (yr) yr.textContent = String(new Date().getFullYear());

  // headlines: split into words so they can rise one after another
  $$('.split').forEach(h => {
    let i = 0;
    const walk = node => {
      Array.from(node.childNodes).forEach(n => {
        if (n.nodeType === 3) {
          const parts = n.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach(p => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            const w = document.createElement('span');
            w.className = 'w'; w.style.setProperty('--i', i++); w.textContent = p;
            frag.appendChild(w);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.classList.contains('en')) {
          n.classList.add('w'); n.style.setProperty('--i', i++);
        } else if (n.nodeType === 1) {
          walk(n);
        }
      });
    };
    walk(h);
  });

  // soft reveals as things come into view
  const auto = '.band .head .eye, .sv, .clip, .wi, .brow, .site, .album, .price-card, .lp-card, .step, .ph, .kit li, .rail figure, .filters, .about .facts';
  $$(auto).forEach(el => {
    if (el.classList.contains('rv')) return;
    el.classList.add('rv');
    const sib = Array.from(el.parentElement.children).filter(x => x.matches(auto));
    const k = sib.indexOf(el);
    if (k > 0) el.style.setProperty('--d', (Math.min(k, 7) % 8) * 0.07 + 's');
  });
  reveal($$('.rv, .split'));

  // Instagram: the newest posts, which a GitHub Action copies into the site once a day (assets/data/ig.json).
  // The pictures are the site's own files, so nothing loads from Instagram; a post opens on Instagram when clicked.
  const ig = $('#insta');
  if (ig) fetch('/assets/data/ig.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(d => {
    const esc = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const items = (d && d.items || []).filter(i => /^https:\/\/www\.instagram\.com\//.test(i.url) && /^\/assets\/img\/ig\/[\w-]+\.webp$/.test(i.img));
    if (items.length < 4) return;
    $('.igrid', ig).innerHTML = items.slice(0, items.length < 6 ? 3 : items.length < 9 ? 6 : 9).map(i =>
      `<a class="ig" href="${esc(i.url)}" target="_blank" rel="noopener" aria-label="${i.type === 'reel' ? 'רילס' : 'פוסט'} באינסטגרם${i.alt ? ': ' + esc(i.alt.slice(0, 80)) : ''}">`
      + `<img src="${i.img}" alt="" width="1080" height="1080" loading="lazy" decoding="async"></a>`).join('');
    ig.hidden = false;
    const tiles = $$('.ig', ig);
    tiles.forEach((el, k) => { el.classList.add('rv'); el.style.setProperty('--d', (k % 3) * 0.07 + 's'); });
    reveal(tiles);
    dispatchEvent(new Event('resize'));
  }).catch(() => {});

  // Reviews: messages from clients that the user sent (in the page, from data/testimonials.json), and the
  // studio's Google rating and reviews, which the studio's server (the income app's Worker) asks Google for on
  // each visit and keeps nothing. They run as a strip like the artists' names, over a faint wall of covers that
  // slides slowly; with fewer than three they stand still in the middle. No reviews at all: no section.
  const rvs = $('#reviews');
  if (rvs) {
    const esc = t => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const g = u => typeof u === 'string' && /^https:\/\/(www\.|maps\.)?google\.com\//.test(u) ? u : '';
    let local = [];
    try { local = JSON.parse(($('.rv-local', rvs) || {}).textContent || '[]'); } catch (e) {}
    local = (Array.isArray(local) ? local : []).filter(r => r && r.text && r.author);
    const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z"/></svg>';
    const stars = (n, label) => '<span class="stars"' + (label ? ' role="img" aria-label="' + n + ' מתוך 5 כוכבים"' : '') + '>'
      + [0, 1, 2, 3, 4].map(k => '<i' + (k < Math.round(n) ? ' class="on"' : '') + '>' + STAR + '</i>').join('') + '</span>';
    const GLOGO = '<svg class="g" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
    const card = (r, dup) => {
      const google = !r.source || r.source === 'google', st = google ? Math.min(5, +r.stars || 0) : 0;
      const who = esc(r.author), url = google ? g(r.url) : '', tab = dup ? ' tabindex="-1"' : '';
      return '<figure class="rcard"' + (dup ? ' aria-hidden="true"' : '') + '><div class="rtop">'
        + (st >= 1 ? stars(st, !dup) : '<span class="q" aria-hidden="true">”</span>')
        + '<span class="rtag">' + (google ? GLOGO + 'גוגל' : 'לקוחות') + '</span></div>'
        + '<blockquote><span class="rt">' + esc(r.text) + '</span>'
        + (rd ? '<button class="rmore" type="button" hidden' + tab + '>להמשך קריאה</button>' : '') + '</blockquote>'
        + '<figcaption><span class="ini" aria-hidden="true">' + esc([...r.author.trim()][0] || '') + '</span><span><b>'
        + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener"' + tab + '>' + who + '</a>' : who) + '</b>'
        + (r.role || r.when ? '<small>' + esc(r.role || r.when) + '</small>' : '') + '</span></figcaption></figure>';
    };
    // the whole review, in a window like the clip player's
    const rd = typeof HTMLDialogElement === 'function' && document.createElement('dialog');
    if (rd) {
      rd.className = 'rvd';
      rd.setAttribute('aria-label', 'ביקורת');
      rd.innerHTML = '<button class="x" type="button" aria-label="סגירה">✕</button><div class="rvd-in"></div>';
      document.body.appendChild(rd);
      $('.x', rd).addEventListener('click', () => rd.close());
      rd.addEventListener('click', e => { if (e.target === rd) rd.close(); });
      rvs.addEventListener('click', e => {
        const b = e.target.closest('.rmore');
        if (!b) return;
        const k = b.closest('.rcard').cloneNode(true);
        k.removeAttribute('aria-hidden');
        $$('[tabindex]', k).forEach(x => x.removeAttribute('tabindex'));
        $('.rmore', k).remove();
        $('.rvd-in', rd).replaceChildren(k);
        rd.showModal();
      });
    }
    // "להמשך קריאה" only on cards whose text is cut (after the fonts, and again when the width changes)
    const markLong = () => $$('.rcard', rvs).forEach(c => {
      const t = $('.rt', c), b = $('.rmore', c);
      if (b) b.hidden = !(t.scrollHeight > t.clientHeight + 2);
    });
    let mlT = 0;
    addEventListener('resize', () => { clearTimeout(mlT); mlT = setTimeout(markLong, 200); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(markLong);
    const strip = $('.rvq', rvs), mq = $('.mq', strip);
    const fill = list => {
      // the strip moves to the right, so the reviews stand right to left in the order given; one set is
      // repeated until it is wider than a big screen, then doubled for the loop
      const still = calm || list.length < 3;
      strip.classList.toggle('still', still);
      // standing still the strip scrolls by hand, so a keyboard can reach it too
      if (still) { strip.tabIndex = 0; strip.setAttribute('role', 'region'); strip.setAttribute('aria-label', 'ביקורות של לקוחות'); }
      else ['tabindex', 'role', 'aria-label'].forEach(n => strip.removeAttribute(n));
      if (still) { mq.innerHTML = list.map(r => card(r, false)).join(''); return; }
      const back = list.slice().reverse(), rep = Math.max(1, Math.ceil(2800 / (back.length * 360)));
      let one = back.map(r => card(r, false)).join('');
      for (let k = 1; k < rep; k++) one += back.map(r => card(r, true)).join('');
      mq.innerHTML = one + back.map(r => card(r, true)).join('').repeat(rep);
      mq.dataset.start = '1';   // the strip puts the first review at the right edge
    };
    const show = () => {
      if (!rvs.hidden) { dispatchEvent(new Event('resize')); return; }
      // without moving what the visitor is looking at
      const nx = rvs.nextElementSibling, y0 = nx ? nx.getBoundingClientRect().top : 0;
      $$('img[data-src]', rvs).forEach(im => { im.src = im.dataset.src; im.removeAttribute('data-src'); });
      rvs.hidden = false;
      const dy = nx ? nx.getBoundingClientRect().top - y0 : 0;
      if (dy && y0 < 0) { if (lenis) lenis.scrollTo(scrollY + dy, { immediate: true, force: true }); else scrollBy(0, dy); }
      if ('IntersectionObserver' in window) new IntersectionObserver(es => rvs.classList.toggle('off', !es[0].isIntersecting)).observe(rvs);
      dispatchEvent(new Event('resize'));
    };
    if (local.length) { fill(local); show(); }
    const fromGoogle = d => {
      const list = (d && Array.isArray(d.reviews) ? d.reviews : []).filter(r => r && r.text && r.author).slice(0, 10);
      if (!list.length || !(d.rating > 0)) return;
      const sc = $('.score', rvs);
      $('b', sc).textContent = (+d.rating).toFixed(1);
      $('.stars', sc).outerHTML = stars(+(+d.rating).toFixed(1), true);
      const n = +d.count || list.length;
      $('.cnt', sc).textContent = n === 1 ? 'ביקורת אחת בגוגל' : n.toLocaleString('he-IL') + ' ביקורות בגוגל';
      sc.hidden = false;
      const [all, write] = $$('.revs-cta a', rvs);
      if (g(d.maps)) { all.href = g(d.maps); all.hidden = false; }
      if (g(d.write)) { write.href = g(d.write); write.hidden = false; }
      $('.gm', rvs).hidden = false;   // Google's data is shown with its name, as Google asks
      fill(list.concat(local));
      show();
    };
    if (rvs.dataset.api && 'IntersectionObserver' in window) {
      const near = rvs.previousElementSibling || rvs;
      const ask = new IntersectionObserver(es => {
        if (!es.some(e => e.isIntersecting)) return;
        ask.disconnect();
        fetch(rvs.dataset.api, { cache: 'no-store', credentials: 'omit' }).then(r => r.ok ? r.json() : null).then(fromGoogle).catch(() => {});
      }, { rootMargin: '0px 0px 700px 0px' });
      ask.observe(near);
    }
  }

  // service cards: dark until hovered; then their work fills them (a clip plays, a row of pictures changes one by one,
  // or the pictures change slowly); on phones, the card at the middle of the screen. Pictures load as the card nears view.
  const ytCmd = (f, func, args) => { try { f.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), '*'); } catch (e) {} };
  const ytFrames = new Map();   // the player tells us when it really plays, so its picture shows only then
  addEventListener('message', e => {
    const c = ytFrames.get(e.source);
    if (!c || typeof e.data !== 'string') return;
    let d; try { d = JSON.parse(e.data); } catch (er) { return; }
    const st = d.event === 'onStateChange' ? d.info : d.info && d.info.playerState;
    if (st === 1) c.playing(); else if (st === 2 || st === 0) c.paused();
  });
  const loadPics = m => $$('img[data-src]', m).forEach(im => { im.src = im.dataset.src; im.removeAttribute('data-src'); });
  const svs = $$('.sv').map(card => {
    const m = $('.sv-m', card), vid = $('video', m), yt = $('.yt', m), tiles = $$('.tile', m), imgs = $$(':scope > img', m);
    let t = null, k = 0, frame = null, on = false;
    const start = () => {
      on = true;
      card.classList.add('act');
      loadPics(m);
      if (vid) {
        if (!vid.getAttribute('src') && vid.dataset.src) vid.src = vid.dataset.src;
        const pr = vid.play();
        if (pr && pr.catch) pr.catch(() => {});
        vid.classList.add('vis');
        return;
      }
      if (yt) {
        if (!frame) {
          const id = encodeURIComponent(yt.dataset.yt), s = parseInt(yt.dataset.start, 10) || 0;
          frame = document.createElement('iframe');
          frame.tabIndex = -1;
          frame.setAttribute('aria-hidden', 'true');
          frame.allow = 'autoplay; encrypted-media';
          frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1&mute=1&controls=0&loop=1&playlist=' + id
            + '&start=' + s + '&playsinline=1&rel=0&iv_load_policy=3&disablekb=1&modestbranding=1&enablejsapi=1';
          frame.addEventListener('load', () => {
            ytFrames.set(frame.contentWindow, {
              playing: () => { if (on) frame.classList.add('ready'); else ytCmd(frame, 'pauseVideo'); },
              paused: () => frame.classList.remove('ready'),
            });
            try { frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: yt.dataset.yt, channel: 'widget' }), '*'); } catch (e) {}
            ytCmd(frame, 'addEventListener', ['onStateChange']);
          });
          yt.appendChild(frame);
        } else {
          ytCmd(frame, 'playVideo');
        }
        return;
      }
      if (calm || t) return;
      if (tiles.length) {   // a row of pictures: one picture at a time gives way to the next
        t = setInterval(() => {
          const pics = $$('img', tiles[k]);
          if (pics.length > 1) pics.forEach(p => p.classList.toggle('on'));
          k = (k + 1) % tiles.length;
        }, 1500);
      } else if (imgs.length > 1) {
        t = setInterval(() => {
          imgs[k].classList.remove('on'); k = (k + 1) % imgs.length; imgs[k].classList.add('on');
        }, 2200);
      }
    };
    const stop = () => {
      on = false;
      card.classList.remove('act');
      if (vid) { vid.pause(); vid.classList.remove('vis'); }
      if (frame) { frame.classList.remove('ready'); ytCmd(frame, 'pauseVideo'); }
      clearInterval(t); t = null;
    };
    card.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') start(); });
    card.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') stop(); });
    card.addEventListener('focus', start);
    card.addEventListener('blur', stop);
    return { card, m, start, stop };
  });
  if (svs.length && 'IntersectionObserver' in window) {
    const near = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      near.unobserve(en.target);
      loadPics($('.sv-m', en.target));
    }), { rootMargin: '400px 0px' });
    svs.forEach(c => near.observe(c.card));
    if (!fine) {   // phones: the card crossing the middle of the screen plays
      const mid = new IntersectionObserver(es => es.forEach(en => {
        const c = svs.find(x => x.card === en.target);
        if (en.isIntersecting) c.start(); else c.stop();
      }), { rootMargin: '-42% 0px -42% 0px' });
      svs.forEach(c => mid.observe(c.card));
    }
  } else svs.forEach(c => loadPics(c.m));

  // numbers under the hero: count up once, softly, when they come into view
  const nums = $$('.st b[data-n]');
  if (nums.length && !calm && 'IntersectionObserver' in window) {
    const count = b => {
      const n = +b.dataset.n, pre = b.dataset.p || '', suf = b.dataset.s || '', t0 = performance.now(), dur = 1800;
      const show = v => { b.textContent = pre + v.toLocaleString('en-US') + suf; };
      const step = now => {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        show(Math.round(n * e));
        if (p < 1) requestAnimationFrame(step);
      };
      show(0);
      requestAnimationFrame(step);
    };
    const seenN = new IntersectionObserver(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      seenN.unobserve(en.target);
      count(en.target);
    }), { threshold: 0.6 });
    afterIntro(() => nums.forEach(b => seenN.observe(b)));
  }

  // gradient words: one continuous gradient across the words of a line, as before the split
  const tint = () => $$('.split .g').forEach(g => {
    const lines = new Map();
    $$('.w', g).forEach(w => {
      const r = w.getBoundingClientRect();
      const k = Math.round(r.top / 8);
      if (!lines.has(k)) lines.set(k, []);
      lines.get(k).push([w, r]);
    });
    lines.forEach(ws => {
      const left = Math.min(...ws.map(x => x[1].left)), right = Math.max(...ws.map(x => x[1].right));
      ws.forEach(([w, r]) => {
        w.style.backgroundSize = (right - left).toFixed(1) + 'px 100%';
        w.style.backgroundPosition = (left - r.left).toFixed(1) + 'px 0';
      });
    });
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(tint);
  addEventListener('resize', tint);

  // cursor light: a soft halo that trails the pointer, and a glow inside the cell under it
  const spot = $('.spot');
  let mx = -999, my = -999, sx = -999, sy = -999;
  if (fine && !calm && spot) {
    addEventListener('pointermove', e => {
      mx = e.clientX; my = e.clientY;
      if (sx < -900) { sx = mx; sy = my; }
      spot.classList.add('on');
    }, { passive: true });
    document.addEventListener('pointerleave', () => spot.classList.remove('on'));
  }
  $$('.sv, .price-card').forEach(c => c.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    c.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }));

  // covers: on laptops the section holds still while the covers glide sideways
  const cov = $('.covers'), rail = cov && $('.rail', cov), fill = cov && $('.bar i', cov), stick = cov && $('.stick', cov);
  let pinDist = 0, pinTop = 0;
  const setupPin = () => {
    if (!cov || !rail || !stick) return;
    const want = !calm && innerWidth >= 900;
    cov.classList.toggle('pin', want);
    if (!want) { cov.style.height = ''; stick.style.top = ''; rail.style.transform = ''; pinDist = 0; return; }
    rail.style.transform = '';
    pinDist = Math.max(0, rail.scrollWidth - rail.clientWidth);
    // the section is only as tall as its content plus the sideways glide, so no empty screen above or below it;
    // while it holds still, the content sits centred in the space under the header
    const cs = getComputedStyle(stick), pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
    const sh = stick.offsetHeight, hd = $('header'), hh = hd ? hd.offsetHeight : 0;
    pinTop = Math.round(hh + (innerHeight - hh - (sh - pt - pb)) / 2 - pt);
    stick.style.top = pinTop + 'px';
    cov.style.height = (sh + pinDist) + 'px';
  };

  // strips (artists' names, client logos): they drift on their own and speed up with the scroll,
  // and a finger or the mouse can drag them, with a soft glide after letting go
  const strips = calm ? [] : $$('.mq').map(el => {
    const w = el.parentElement, logos = !!el.closest('.lg'), revs = w.classList.contains('rvq');
    const dur = parseFloat(el.style.animationDuration) || 70;
    const s = { x: 0, half: 0, speed: revs ? 30 : 28, on: true, drag: false, fling: 0, v: 0, px: 0, pt: 0, moved: 0, hold: false, k: 1,
      dir: logos ? -1 : 1, boost: logos || revs ? 0.35 : 1 };
    el.classList.remove('css');
    const measure = () => {
      const first = !s.half;
      s.half = el.scrollWidth / 2;
      if (logos) s.speed = s.half / dur;
      if (revs && s.half && (first || el.dataset.start)) { s.x = w.clientWidth; delete el.dataset.start; }   // the first review at the right edge
    };
    if (revs) {   // a review can be read: under the mouse the strip slows down to a crawl (the user wants it to keep moving)
      w.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') s.hold = true; });
      w.addEventListener('pointerleave', () => { s.hold = false; });
      w.addEventListener('click', e => { if (s.moved > 6) { e.preventDefault(); e.stopPropagation(); } }, true);
    }
    measure();
    addEventListener('resize', measure);
    addEventListener('load', measure);
    el.addEventListener('load', measure, true);   // logo pictures change the width as they arrive
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { s.on = es[0].isIntersecting; }).observe(w);
    s.paint = () => {
      if (!s.half) return;
      s.x = ((s.x % s.half) + s.half) % s.half;
      el.style.transform = 'translate3d(' + (s.x - s.half).toFixed(1) + 'px,0,0)';
    };
    w.classList.add('drag');
    w.addEventListener('dragstart', e => e.preventDefault());
    w.addEventListener('pointerdown', e => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || w.classList.contains('still')) return;
      s.drag = true; s.fling = 0; s.v = 0; s.px = e.clientX; s.pt = e.timeStamp; s.moved = 0;
      w.classList.add('grabbing');
      if (e.pointerType === 'mouse') w.setPointerCapture(e.pointerId);
    });
    w.addEventListener('pointermove', e => {
      if (!s.drag) return;
      const dx = e.clientX - s.px, ms = Math.max(1, e.timeStamp - s.pt);
      s.x += dx; s.moved += Math.abs(dx);
      s.v = s.v * 0.5 + (dx / ms * 1000) * 0.5;
      s.px = e.clientX; s.pt = e.timeStamp;
      s.paint();
    });
    const end = e => {
      if (!s.drag) return;
      s.drag = false;
      w.classList.remove('grabbing');
      const still = e.type === 'pointercancel' || e.timeStamp - s.pt > 90;
      s.fling = still ? 0 : Math.max(-2600, Math.min(2600, s.v));
    };
    w.addEventListener('pointerup', end);
    w.addEventListener('pointercancel', end);
    w.addEventListener('wheel', e => {   // sideways on a trackpad
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || w.classList.contains('still')) return;
      e.preventDefault();
      s.fling = 0; s.x -= e.deltaX; s.paint();
    }, { passive: false });
    return s;
  });

  // waves above the footer: three soft hills of thin orange lines (the same picture as the svg),
  // rising from below as the page ends and always swelling gently, like a slow sea
  let wave = null;
  const wv = $('.waves'), cv = wv && $('canvas', wv), ctx = cv && cv.getContext && cv.getContext('2d');
  if (ctx) {
    wv.classList.add('live');
    const SW = 1600, SB = 520, N = 18;   // the svg's own space: width, baseline, lines per hill
    const HILLS = [ // x: crest, h: height, sp: speed, ph: phase
      { x: 330, h: 380, sp: .21, ph: 0 },
      { x: 1250, h: 330, sp: .17, ph: 2.1 },
      { x: 800, h: 250, sp: .25, ph: 4.2 },
    ];
    let W = 0, H = 0, t = 0, p = 0, inView = true, drawn = false, grad = null, sx = 1, ox = 0, rad = 0;
    // when the page ends with the contact card, the waves rise right up to it: on the left they climb a little
    // over its bottom edge, on the right they pass behind it, for a touch of depth
    const last = wv.previousElementSibling && wv.previousElementSibling.lastElementChild;
    const card = last && $('.contact', last);
    const docTop = el => { let y = 0; for (; el; el = el.offsetParent) y += el.offsetTop; return y; };
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = wv.clientWidth; H = wv.clientHeight;
      if (card) {
        wv.style.marginTop = '';
        const gap = docTop(wv) - (docTop(card) + card.offsetHeight);
        const crest = H * (1 - HILLS[0].h / SB), over = clamp(W * 0.03, 14, 48);
        wv.style.marginTop = -Math.round(gap + crest + over) + 'px';
        rad = parseFloat(getComputedStyle(card).borderBottomLeftRadius) || 0;
      }
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sw = W < 700 ? W * 2.6 : Math.max(1600, W * 1.2);   // wider than the screen, centred; on a phone less so, so whole hills show
      sx = sw / SW; ox = (W - sw) / 2;
      grad = ctx.createLinearGradient(ox, 0, ox + sw, 0);
      grad.addColorStop(0, 'rgba(216,56,26,0)'); grad.addColorStop(.2, '#d8381a'); grad.addColorStop(.5, '#ff9a3c');
      grad.addColorStop(.8, '#f26906'); grad.addColorStop(1, 'rgba(216,56,26,0)');
      drawn = false;
    };
    size();
    addEventListener('resize', size);
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { inView = es[0].isIntersecting; }, { rootMargin: '160px 0px' }).observe(wv);
    const ease = v => 1 - Math.pow(1 - v, 3);
    wave = (dt, vh, vel) => {
      if (!inView && drawn) return;
      const r = wv.getBoundingClientRect();
      const target = calm ? 1 : clamp((vh - r.top) / (r.height * 1.1), 0, 1);
      p += (target - p) * (calm ? 1 : 0.045);
      if (!calm) t += dt * (1 + Math.min(Math.abs(vel), 40) * 0.012);
      const e = ease(p);
      const lift = (1 - e) * 0.7 * H, sy = (H / SB) * (0.35 + 0.65 * e), fade = 0.25 + 0.75 * e;
      const step = 8 / sx;   // about 8 screen pixels between points
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round';
      for (const h of HILLS) {
        // the hill drifts sideways, breathes up and down, and a long wave travels along it
        const cx = h.x + Math.sin(t * h.sp + h.ph) * 80;
        const hh0 = h.h * (0.9 + 0.1 * Math.sin(t * h.sp * 1.3 + h.ph * 1.7));
        // the svg's own curve: steep on one side, a long soft tail on the other
        const a1 = 420 * (1 + 0.12 * Math.sin(t * 0.3 + h.ph)), a2 = 260 * (1 + 0.15 * Math.sin(t * 0.26 + h.ph * 1.3));
        const path = i => {
          ctx.beginPath();
          const hh = hh0 * (1 - i * 0.03), dx = (i - 9) * 7 * (1 + 0.6 * Math.sin(t * 0.35 + h.ph + i * 0.08));
          const top = SB - hh, c = cx + dx;
          const segs = [[-120, SB, c - a1, SB, c - a2, top, c, top], [c, top, c + a2, top, c + a1, SB, SW + 120, SB]];
          let first = true;
          for (const [x0, y0, x1, y1, x2, y2, x3, y3] of segs) {
            const n = Math.max(12, Math.ceil(Math.abs(x3 - x0) / step));
            for (let k = first ? 0 : 1; k <= n; k++) {
              const u = k / n, v = 1 - u;
              const x = v * v * v * x0 + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * x3;
              let y = v * v * v * y0 + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * y3;
              const b = clamp((SB - y) / hh0, 0, 1);   // how high this point is on the hill
              y -= Math.sin(x * 0.007 - t * 1.0 + h.ph + i * 0.05) * 14 * b + Math.sin(x * 0.0025 + t * 0.45 + h.ph) * 6 * (0.4 + 0.6 * b);
              const X = ox + x * sx, Y = H - (SB - y) * sy + lift;
              if (first) { ctx.moveTo(X, Y); first = false; } else ctx.lineTo(X, Y);
            }
          }
        };
        ctx.strokeStyle = grad;
        path(8);   // a soft glow under the middle line
        [[34, .05], [16, .07], [6, .1]].forEach(([lw, al]) => { ctx.lineWidth = lw; ctx.globalAlpha = al * fade; ctx.stroke(); });
        ctx.lineWidth = 1.2;
        for (let i = 0; i < N; i++) {
          path(i);
          ctx.globalAlpha = (0.22 + 0.7 * (1 - Math.abs(i - 8) / 10)) * fade;
          ctx.stroke();
        }
      }
      if (card) {
        // the right side of the card hides the lines behind it; across its middle they fade in, on its left they stay in front
        const c = card.getBoundingClientRect(), x = c.left - r.left, y = c.top - r.top, w = c.width, h = c.height;
        if (y < H && y + h > 0) {
          const g = ctx.createLinearGradient(x, 0, x + w, 0), rr = Math.min(rad, w / 2, h / 2);
          g.addColorStop(.3, 'rgba(0,0,0,0)'); g.addColorStop(.62, '#000');
          ctx.globalCompositeOperation = 'destination-out'; ctx.globalAlpha = 1; ctx.fillStyle = g;
          ctx.beginPath(); ctx.moveTo(x + rr, y);
          ctx.arcTo(x + w, y, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr);
          ctx.arcTo(x, y + h, x, y, rr); ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
      }
      ctx.globalAlpha = 1;
      drawn = true;
    };
  }

  const par = $$('[data-speed]');
  let lastY = scrollY, vel = 0, lastT = performance.now();

  const frame = now => {
    const dt = Math.min(64, now - lastT) / 1000; lastT = now;
    const y = scrollY, vh = innerHeight;
    const v = lenis ? lenis.velocity : (y - lastY) / Math.max(dt, 0.001) / 60;
    lastY = y;
    vel += (v - vel) * 0.1;

    if (!calm) {
      // parallax: images drift a little slower than the page
      for (const el of par) {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) continue;
        const c = r.top + r.height / 2 - vh / 2;
        el.style.translate = '0 ' + (c * parseFloat(el.dataset.speed)).toFixed(1) + 'px';
      }
      for (const st of strips) {
        if (!st.half || st.drag || (!st.on && !st.fling)) continue;
        st.k += ((st.hold ? 0.4 : 1) - st.k) * Math.min(1, dt * 3);   // eases to the slow pace and back
        st.x += (st.dir * (st.speed + Math.min(Math.abs(vel) * 9, 260) * st.boost) * st.k + st.fling) * dt;
        st.fling *= Math.exp(-3.2 * dt);
        if (Math.abs(st.fling) < 4) st.fling = 0;
        st.paint();
      }
      if (pinDist && cov.classList.contains('pin')) {
        const r = cov.getBoundingClientRect();
        const p = clamp((pinTop - r.top) / pinDist, 0, 1);
        rail.style.transform = 'translate3d(' + (p * pinDist).toFixed(1) + 'px,0,0)';
        if (fill) fill.parentElement.style.setProperty('--p', p.toFixed(4));
      }
      if (spot && sx > -900) {
        sx += (mx - sx) * 0.08; sy += (my - sy) * 0.08;
        spot.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0)';
      }
    }
    if (wave) wave(dt, vh, vel);
    if (lenis) lenis.raf(now);
    requestAnimationFrame(frame);
  };

  const ready = () => { setupPin(); if (lenis) lenis.resize(); };
  addEventListener('resize', ready);
  addEventListener('load', ready);
  ready();
  requestAnimationFrame(frame);
}
