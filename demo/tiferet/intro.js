(() => {
 const intro=document.getElementById('tifiz-intro');if(!intro)return;
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 const close=()=>intro.remove();
 try{if(localStorage.getItem('tifiz-motion-off')==='true')document.documentElement.classList.add('motion-off');}catch{}
 if(document.querySelector('.mobile-opening')&&matchMedia('(max-width:760px)').matches)return close();
 if(reduced.matches||document.documentElement.classList.contains('motion-off'))return close();
 intro.hidden=false;
 // The cake must be ready before it rises; on a slow connection the intro is skipped.
 let begun=false;
 const giveUp=setTimeout(()=>{if(!begun)close();},1200);
 Promise.all([...intro.querySelectorAll('img')].map(image=>{image.loading='eager';return image.decode();})).then(()=>{
  if(!intro.isConnected)return;
  begun=true;clearTimeout(giveUp);
  requestAnimationFrame(()=>requestAnimationFrame(()=>intro.classList.add('is-running')));
  setTimeout(close,2400);
 }).catch(close);
 reduced.addEventListener('change',event=>{if(event.matches)close();});
 window.addEventListener('pageshow',event=>{if(event.persisted)close();});
})();
