(() => {
 const intro=document.getElementById('tifiz-intro');if(!intro)return;
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const close=()=>intro.remove();
 try{if(localStorage.getItem('tifiz-motion-off')==='true')document.documentElement.classList.add('motion-off');}catch{}
 if(document.querySelector('.mobile-opening')&&matchMedia('(max-width:760px)').matches)return close();
 if(reduced.matches||document.documentElement.classList.contains('motion-off'))return close();
 intro.hidden=false;
 requestAnimationFrame(()=>requestAnimationFrame(()=>intro.classList.add('is-running')));
 setTimeout(close,1600);
 reduced.addEventListener('change',event=>{if(event.matches)close();});
 window.addEventListener('pageshow',event=>{if(event.persisted)close();});
})();
