// Accessibility menu: text size, contrast, marked links and motion. Saved choices are applied before the page is drawn.
(()=>{
const root=document.documentElement,KEY='tifiz-a11y',MOTION='tifiz-motion-off';
let state={text:0,contrast:false,links:false};
try{const saved=JSON.parse(localStorage.getItem(KEY))||{};state={text:[0,1,2].includes(saved.text)?saved.text:0,contrast:saved.contrast===true,links:saved.links===true};
 if(localStorage.getItem(MOTION)==='true')root.classList.add('motion-off');}catch{}
const apply=()=>{for(const n of [1,2])root.classList.toggle('a11y-text-'+n,state.text===n);root.classList.toggle('a11y-contrast',state.contrast);root.classList.toggle('a11y-links',state.links);dispatchEvent(new Event('resize'));};
apply();
document.addEventListener('DOMContentLoaded',()=>{
 const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4.6" r="1.9" fill="currentColor" stroke="none"/><path d="M4.5 8.6 10 10v4l-2.4 6.4M19.5 8.6 14 10v4l2.4 6.4M10 10h4M10 14h4"/></svg>';
 const open=document.createElement('button');open.type='button';open.className='a11y-open';open.setAttribute('aria-label','תפריט נגישות');open.setAttribute('aria-haspopup','dialog');open.innerHTML=icon;
 const box=document.createElement('dialog');box.className='a11y-dialog';box.setAttribute('aria-labelledby','a11y-title');
 box.innerHTML='<h2 id="a11y-title" tabindex="-1">נגישות</h2><button class="a11y-close" type="button" aria-label="סגירת תפריט הנגישות">×</button><fieldset class="a11y-size"><legend>גודל הטקסט</legend><div><button type="button" data-text="0">רגיל</button><button type="button" data-text="1">גדול</button><button type="button" data-text="2">גדול מאוד</button></div></fieldset><button class="a11y-row" type="button" data-set="contrast">ניגודיות גבוהה</button><button class="a11y-row" type="button" data-set="links">הדגשת קישורים</button><button class="a11y-row" type="button" data-set="motion">עצירת תנועה</button><div class="a11y-end"><button type="button" data-reset>איפוס</button><a href="accessibility/">הצהרת נגישות</a></div>';
 const region=document.createElement('section');region.setAttribute('aria-label','נגישות');region.append(open);
 const skip=document.querySelector('.skip');if(skip)skip.after(region);else document.body.prepend(region);
 document.body.append(box);
 const motion=()=>root.classList.contains('motion-off');
 const show=()=>{box.querySelectorAll('[data-text]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.text===state.text)));
  box.querySelectorAll('[data-set]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.set==='motion'?motion():state[b.dataset.set])));};
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(state));}catch{}apply();show();};
 const setMotion=value=>{if(motion()===value)return;const toggle=document.getElementById('motion-toggle');
  if(toggle)toggle.click();else{root.classList.toggle('motion-off',value);try{localStorage.setItem(MOTION,String(value));}catch{}}show();};
 open.addEventListener('click',()=>{show();box.showModal();box.querySelector('h2').focus();});
 box.addEventListener('close',()=>open.focus());
 box.addEventListener('click',event=>{
  if(event.target===box){const r=box.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)box.close();return;}
  const button=event.target.closest('button');if(!button)return;
  if(button.matches('.a11y-close'))box.close();
  else if('text' in button.dataset){state.text=+button.dataset.text;save();}
  else if('reset' in button.dataset){state={text:0,contrast:false,links:false};setMotion(false);save();}
  else if(button.dataset.set==='motion')setMotion(!motion());
  else{state[button.dataset.set]=!state[button.dataset.set];save();}
 });
});
})();
