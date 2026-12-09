(() => {
  'use strict';
  const albums = new Map();
  let apiPromise;
  let requestedAlbum;

  function youtubeAPI() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (apiPromise) return apiPromise;
    apiPromise = new Promise(resolve => {
      const timeout = setTimeout(() => resolve(null), 12000);
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        clearTimeout(timeout);
        try { previous?.(); } catch {}
        resolve(window.YT);
      };
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => { clearTimeout(timeout); resolve(null); };
      document.head.append(script);
    });
    return apiPromise;
  }

  function pauseOthers(id) {
    albums.forEach((entry, key) => {
      if (key !== id && entry.ready) {
        try { entry.player.pauseVideo(); } catch {}
      }
    });
  }

  document.querySelectorAll('[data-album-player]').forEach(container => {
    const id = container.dataset.albumPlayer;
    const rows = [...container.querySelectorAll('[data-track-index]')];
    const videoIds = rows.map(row => row.dataset.videoId);
    if (!rows.length || videoIds.some(value => !/^[\w-]{11}$/.test(value))) return;
    const host = container.querySelector('.album-embed');
    const poster = container.querySelector('[data-player-start]');
    const list = container.querySelector('.album-track-list');
    const title = container.querySelector('[data-current-title]');
    const status = container.querySelector('[data-playback-status]');
    const feedback = container.querySelector('.album-player-feedback');
    const toggle = container.querySelector('[data-player-toggle]');
    const prev = container.querySelector('[data-player-prev]');
    const next = container.querySelector('[data-player-next]');
    const entry = { player: null, ready: false, loading: false, index: 0, generation: 0 };
    let stalled;
    albums.set(id, entry);

    function setState(state, message) {
      clearTimeout(stalled);
      container.dataset.state = state;
      status.textContent = message;
      toggle.setAttribute('aria-label', state === 'playing' ? 'השהיית המוזיקה' : 'הפעלת המוזיקה');
      if (state === 'loading') stalled = setTimeout(() => showFallback('הטעינה מתעכבת. אפשר לנסות להפעיל בתוך הנגן או לפתוח ביוטיוב.'), 15000);
      else if (state !== 'error') feedback.hidden = true;
    }

    function select(index, reveal = false) {
      if (!Number.isInteger(index) || index < 0 || index >= rows.length) return;
      entry.index = index;
      rows.forEach((row, i) => {
        if (i === index) row.setAttribute('aria-current', 'true');
        else row.removeAttribute('aria-current');
      });
      title.textContent = rows[index].querySelector('.track-name').textContent;
      prev.disabled = index === 0;
      next.disabled = index === rows.length - 1;
      if (reveal) {
        const row = rows[index];
        if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
        else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight) {
          list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
        }
      }
    }

    function showFallback(message) {
      feedback.textContent = message + ' ';
      const link = document.createElement('a');
      link.href = rows[entry.index].href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'פתיחת השיר ב־YouTube';
      feedback.append(link);
      feedback.hidden = false;
    }

    async function start(index) {
      select(index, true);
      requestedAlbum = id;
      pauseOthers(id);
      feedback.hidden = true;
      setState('loading', 'טוען את השיר…');
      if (entry.ready) {
        entry.player.playVideoAt(entry.index);
        return;
      }
      if (entry.loading) return;
      entry.loading = true;
      const generation = ++entry.generation;
      container.dataset.started = 'true';
      container.querySelector('.album-player-stage').scrollIntoView({ block: 'nearest' });
      try { entry.player?.destroy(); } catch {}
      const params = new URLSearchParams({
        list: container.dataset.playlist, autoplay: '0', controls: '1',
        playsinline: '1', rel: '0', hl: 'he', enablejsapi: '1', origin: location.origin
      });
      const frame = document.createElement('iframe');
      frame.id = 'youtube-' + id;
      frame.title = 'האזנה לאלבום ' + container.dataset.title + ' ב־YouTube';
      frame.src = 'https://www.youtube-nocookie.com/embed/' + videoIds[entry.index] + '?' + params;
      frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      host.replaceChildren(frame);
      host.hidden = false;
      poster.hidden = true;

      const YT = await youtubeAPI();
      if (generation !== entry.generation) return;
      if (!YT?.Player) {
        entry.loading = false;
        setState('paused', 'להפעלה, לחצו בתוך נגן YouTube');
        showFallback('אפשר להפעיל את השיר בתוך הנגן.');
        return;
      }
      const timer = setTimeout(() => {
        if (generation === entry.generation && !entry.ready) {
          entry.loading = false;
          showFallback('הנגן מתעכב בטעינה.');
        }
      }, 14000);
      try {
        entry.player = new YT.Player(frame, { events: {
          onReady: event => {
            if (generation !== entry.generation) return;
            clearTimeout(timer);
            entry.ready = true;
            entry.loading = false;
            feedback.hidden = true;
            // Exact verified video IDs keep the visible list and playback aligned.
            if (requestedAlbum === id) event.target.loadPlaylist(videoIds, entry.index, 0);
            else {
              event.target.cuePlaylist(videoIds, entry.index, 0);
              setState('paused', 'מושהה');
            }
          },
          onStateChange: event => {
            if (generation !== entry.generation || !entry.ready) return;
            if ([YT.PlayerState.PLAYING, YT.PlayerState.PAUSED, YT.PlayerState.BUFFERING].includes(event.data)) {
              select(event.target.getPlaylistIndex(), true);
            }
            if (event.data === YT.PlayerState.PLAYING) {
              pauseOthers(id);
              feedback.hidden = true;
              setState('playing', 'מתנגן דרך YouTube');
            } else if (event.data === YT.PlayerState.PAUSED) setState('paused', 'מושהה');
            else if (event.data === YT.PlayerState.BUFFERING) setState('loading', 'טוען את השיר…');
            else if (event.data === YT.PlayerState.ENDED) setState('paused', 'השיר הסתיים');
          },
          onAutoplayBlocked: () => {
            setState('paused', 'לחצו על הפעלה בנגן YouTube');
          },
          onError: () => {
            clearTimeout(timer);
            entry.loading = false;
            setState('error', 'השיר אינו זמין כרגע');
            showFallback('אפשר לבחור שיר אחר או לפתוח ביוטיוב.');
          }
        }});
      } catch {
        clearTimeout(timer);
        entry.loading = false;
        setState('paused', 'להפעלה, לחצו בתוך נגן YouTube');
        showFallback('אפשר להפעיל את השיר בתוך הנגן.');
      }
    }

    rows.forEach((row, index) => row.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      start(index);
    }));
    poster.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      start(entry.index);
    });
    toggle.disabled = false;
    next.disabled = rows.length < 2;
    toggle.addEventListener('click', () => {
      if (!entry.ready) { start(entry.index); return; }
      if (entry.player.getPlayerState() === 1) entry.player.pauseVideo();
      else {
        requestedAlbum = id;
        pauseOthers(id);
        entry.player.playVideo();
      }
    });
    prev.addEventListener('click', () => start(Math.max(0, entry.index - 1)));
    next.addEventListener('click', () => start(Math.min(rows.length - 1, entry.index + 1)));
  });
})();
