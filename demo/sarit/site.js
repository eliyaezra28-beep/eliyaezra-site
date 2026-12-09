(() => {
  'use strict';
  const root = document.documentElement;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const sections = [...document.querySelectorAll('[data-motion-section]')];
  const toggle = document.getElementById('motion-toggle');
  const status = document.getElementById('page-status');
  let paused = false;
  try { paused = sessionStorage.getItem('sarit-motion-paused') === 'true'; } catch {}
  let motion = true, frame = 0, pointerX = 0, pointerY = 0, targetX = 0, targetY = 0;
  let dirty = true, geometry = [], height = innerHeight, width = innerWidth;
  let previousTime = 0, firstFrame = true;
  const progress = new Map(sections.map(el => [el,0]));
  const paintedProgress = new Map();
  const albums = {
    hagiga: {title:'חגיגה',detail:'2004 · 16 שירים · שרית חדד',image:'assets/hagiga.webp',width:1592,height:996,spotify:'https://open.spotify.com/album/5IVtC2TqdD3mP7EQ1KCNRp',apple:'https://music.apple.com/us/album/%D7%97%D7%92%D7%99%D7%92%D7%94/1515609771',alt:'עטיפת חגיגה והתקליט הכפול'},
    cinderella: {title:'כמו סינדרלה',detail:'1999 · 12 שירים · שרית חדד',image:'assets/cinderella.webp',width:669,height:457,spotify:'https://open.spotify.com/album/6UornBmu7FEPziehukocoq',apple:'https://music.apple.com/us/album/%D7%9B%D7%9E%D7%95-%D7%A1%D7%99%D7%A0%D7%93%D7%A8%D7%9C%D7%94/1102770277',alt:'עטיפת כמו סינדרלה ותקליט הוויניל'}
  };
  const clamp = (v,min=0,max=1) => Math.min(max,Math.max(min,v));
  // The page owns the only animation frame. The renderer paints these exact
  // values synchronously, so the jackets and their surrounding layers agree.
  const schedule = () => {
    if (!frame && !document.hidden) {
      if (!previousTime) previousTime=performance.now();
      frame=requestAnimationFrame(tick);
    }
  };
  const measure = () => {
    const y = scrollY;
    geometry = sections.map(el => {
      const r = el.getBoundingClientRect();
      return {el, name:el.dataset.motionSection, top:r.top+y, height:r.height};
    });
    dirty = false;
  };
  function tick(time) {
    frame = 0;
    if (document.hidden) { previousTime = 0; return; }
    const dt = previousTime ? Math.min(50, Math.max(1, time-previousTime)) : 1000/60;
    previousTime = time;
    const scrollEase = 1-Math.exp(-dt/(width<=850 ? 90 : 110));
    const pointerEase = 1-Math.exp(-dt/150);
    if (dirty) measure();
    const y = Math.max(0,scrollY);
    const sceneProgress = {};
    let moving = false;
    for (const item of geometry) {
      let target;
      if (item.name==='hero') target=clamp(y/Math.max(1,item.height*.85));
      else if (item.name==='hagiga' && width>850 && motion) target=clamp((y-item.top)/Math.max(1,item.height-height));
      else target=clamp((y+height*.82-item.top)/Math.max(1,item.height+height*.3));
      if (!motion) target=0;
      const current = progress.get(item.el)||0;
      let next = !motion || firstFrame ? target : current+(target-current)*scrollEase;
      if (Math.abs(target-next)<.0001) next=target;
      else moving=true;
      progress.set(item.el,next);
      sceneProgress[item.name]=next;
      const value=next.toFixed(5);
      if (paintedProgress.get(item.el)!==value) {
        item.el.style.setProperty('--scene-p',value);
        paintedProgress.set(item.el,value);
      }
    }
    const destinationX=motion&&fine.matches ? targetX : 0;
    const destinationY=motion&&fine.matches ? targetY : 0;
    pointerX=motion ? pointerX+(destinationX-pointerX)*pointerEase : 0;
    pointerY=motion ? pointerY+(destinationY-pointerY)*pointerEase : 0;
    if (Math.abs(destinationX-pointerX)<.0005) pointerX=destinationX;
    else moving=true;
    if (Math.abs(destinationY-pointerY)<.0005) pointerY=destinationY;
    else moving=true;
    window.Sarit3D?.update({motion,pointerX,pointerY,progress:sceneProgress});
    firstFrame=false;
    if (moving) schedule();
    else if (!frame) previousTime=0;
  }
  function applyMotion(announce=false){
    motion=!paused&&!reduce.matches;
    root.dataset.motion=motion?'on':'off';
    toggle.setAttribute('aria-pressed',String(!motion));
    toggle.setAttribute('aria-label',motion?'עצירת התנועה':'הפעלת התנועה');
    toggle.title=reduce.matches?'התנועה מופחתת לפי הגדרות המכשיר':motion?'עצירת התנועה':'הפעלת התנועה';
    toggle.disabled=reduce.matches;
    if(!motion)document.querySelectorAll('[data-reveal]').forEach(el=>el.classList.add('is-visible'));
    if(announce)status.textContent=motion?'התנועה הופעלה':'התנועה נעצרה';
    dirty=true;schedule();
  }
  toggle.addEventListener('click',()=>{paused=!paused;try{sessionStorage.setItem('sarit-motion-paused',String(paused));}catch{}applyMotion(true);});
  reduce.addEventListener('change',()=>applyMotion());
  fine.addEventListener('change',()=>{targetX=0;targetY=0;schedule();});
  addEventListener('pointermove',e=>{if(!motion||!fine.matches)return;targetX=clamp(e.clientX/innerWidth,0,1)*2-1;targetY=clamp(e.clientY/innerHeight,0,1)*2-1;schedule();},{passive:true});
  document.addEventListener('pointerleave',()=>{targetX=0;targetY=0;schedule();});
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',()=>{
    const nextWidth=innerWidth;
    // The browser's collapsing toolbar changes innerHeight while a finger is
    // scrolling. Keep the animation timeline stable until the width changes.
    if (width<=850 && nextWidth===width) return;
    width=nextWidth;height=innerHeight;dirty=true;schedule();
  },{passive:true});
  document.addEventListener('visibilitychange',()=>{
    previousTime=0;
    if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;}
    else{dirty=true;schedule();}
  });
  if('ResizeObserver' in window){const ro=new ResizeObserver(()=>{dirty=true;schedule();});sections.forEach(el=>ro.observe(el));}
  document.fonts?.ready.then(()=>{dirty=true;schedule();});
  addEventListener('load',()=>{dirty=true;schedule();});
  addEventListener('pageshow',()=>{dirty=true;firstFrame=true;previousTime=0;schedule();});
  addEventListener('sarit:invalidate',schedule);
  addEventListener('sarit:ready',schedule);
  const revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');revealObserver.unobserve(entry.target);}}),{threshold:.12});
  document.querySelectorAll('[data-reveal]').forEach(el=>revealObserver.observe(el));
  const chapterObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{const a=document.querySelector(`[data-nav="${entry.target.id}"]`);if(a){if(entry.isIntersecting)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');}}),{rootMargin:'-25% 0px -45% 0px'});
  ['hagiga','cinderella'].forEach(id=>chapterObserver.observe(document.getElementById(id)));

  document.querySelectorAll('.choose-album').forEach(link=>link.addEventListener('click',event=>{
    const album=document.getElementById('listen-'+link.dataset.album);
    if(!album)return;
    event.preventDefault();
    album.focus({preventScroll:true});
    album.scrollIntoView({behavior:motion?'smooth':'instant',block:'start'});
  }));

  const dialog=document.getElementById('artwork-dialog');
  let returnFocus=null, oldOverflow='';
  function openArtwork(id,trigger){const a=albums[id];if(!a)return;returnFocus=trigger;dialog.dataset.album=id;document.getElementById('artwork-title').textContent=a.title;const image=document.getElementById('artwork-image');image.src=a.image;image.width=a.width;image.height=a.height;image.alt=a.alt;oldOverflow=document.body.style.overflow;document.body.style.overflow='hidden';dialog.showModal();document.getElementById('close-artwork').focus();}
  document.querySelectorAll('[data-artwork]').forEach(button=>button.addEventListener('click',()=>openArtwork(button.dataset.artwork,button)));
  document.getElementById('close-artwork').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();});
  dialog.addEventListener('close',()=>{document.body.style.overflow=oldOverflow;returnFocus?.focus({preventScroll:true});dirty=true;schedule();});
  applyMotion();
})();
