(() => {
  const opening = document.querySelector('.mobile-opening');
  if (!opening) return;
  const video = opening.querySelector('video');
  const control = opening.querySelector('button');
  const mobile = matchMedia('(max-width:760px)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const revealAt = Number(opening.dataset.revealAt);
  let userPaused = false;
  let frame = null;
  let failed = false;

  const motionOff = () => reduced.matches || document.documentElement.classList.contains('motion-off');
  // Tiferet's walk past the camera fills the frame, so that part plays faster.
  const syncPace = () => {
    const rate = video.currentTime >= 1.7 && video.currentTime < 4.6 ? 2 : 1;
    if (video.playbackRate !== rate) video.playbackRate = rate;
  };
  const syncTitle = () => opening.classList.toggle('is-revealed', motionOff() || failed || video.currentTime >= revealAt);
  function syncControl() {
    control.hidden = !mobile.matches || motionOff() || video.ended || failed;
    control.setAttribute('aria-label', video.paused ? 'הפעלת הסרטון' : 'עצירת הסרטון');
    control.classList.toggle('is-paused', video.paused);
  }
  function trackFrame() {
    frame = null;
    syncPace();
    syncTitle();
    if (!video.paused && !video.ended && video.requestVideoFrameCallback) {
      frame = video.requestVideoFrameCallback(trackFrame);
    }
  }
  function play() {
    if (!mobile.matches || motionOff() || userPaused || video.ended || failed || document.hidden) return;
    video.muted = true;
    video.playsInline = true;
    const attempt = video.play();
    if (attempt) attempt.catch(() => syncControl());
  }
  function applyPreferences() {
    opening.classList.toggle('is-reduced', motionOff());
    if (!mobile.matches || motionOff()) {
      video.autoplay = false;
      video.pause();
    } else {
      video.autoplay = true;
      if (!video.getAttribute('src')) {
        video.src = video.dataset.src;
        video.preload = 'auto';
        video.load();
      }
      play();
    }
    syncTitle();
    syncControl();
  }

  video.addEventListener('timeupdate', () => { syncPace(); syncTitle(); });
  video.addEventListener('seeked', syncTitle);
  video.addEventListener('playing', () => {
    syncControl();
    if (frame === null) trackFrame();
  });
  video.addEventListener('pause', syncControl);
  video.addEventListener('ended', () => { syncTitle(); syncControl(); });
  video.addEventListener('error', () => {
    failed = true;
    opening.classList.add('has-error');
    syncTitle();
    syncControl();
  });
  control.addEventListener('click', () => {
    userPaused = !video.paused;
    if (userPaused) video.pause();
    else play();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
    else play();
  });
  mobile.addEventListener('change', applyPreferences);
  reduced.addEventListener('change', applyPreferences);
  new MutationObserver(applyPreferences).observe(document.documentElement, {attributes:true,attributeFilter:['class']});
  applyPreferences();
})();
