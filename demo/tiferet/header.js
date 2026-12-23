(()=>{
const menu=document.querySelector('.menu-toggle'),nav=document.getElementById('site-nav');
if(!menu||!nav)return;
const mobile=matchMedia('(max-width:1000px)');
const background=[...document.querySelectorAll('main,body>footer')];
function setOpen(open,restore=false){
 open=Boolean(open&&mobile.matches);
 menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'סגירת תפריט':'פתיחת תפריט');
 nav.classList.toggle('open',open);document.body.classList.toggle('tifiz-menu-open',open);
 background.forEach(el=>el.inert=open);
 if(open)nav.querySelector('a')?.focus({preventScroll:true});
 else if(restore)menu.focus({preventScroll:true});
}
menu.addEventListener('click',()=>setOpen(menu.getAttribute('aria-expanded')!=='true',true));
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>setOpen(false,true)));
document.addEventListener('keydown',e=>{
 if(menu.getAttribute('aria-expanded')!=='true')return;
 if(e.key==='Escape'){e.preventDefault();setOpen(false,true);return;}
 if(e.key==='Tab'){
 const focusable=[...nav.querySelectorAll('a[href]'),menu];const first=focusable[0],last=menu;
 if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
 else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
 }
});
mobile.addEventListener('change',()=>setOpen(false));
})();
(()=>{
const header=document.querySelector('.curved-header');if(!header)return;
const update=()=>header.classList.toggle('is-scrolled',scrollY>60);
addEventListener('scroll',update,{passive:true});update();
})();
