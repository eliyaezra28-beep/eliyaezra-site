import {CATEGORIES,money,makeItem,restoreCart,itemDetails,quantity,requestMessage} from './storefront-core.js?v=20261223';

const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const motionOff=()=>reduced.matches||document.documentElement.classList.contains('motion-off');
try{if(localStorage.getItem('tifiz-motion-off')==='true')document.documentElement.classList.add('motion-off');}catch{}
const catalog=JSON.parse($('#tifiz-catalog').textContent);
const byId=new Map(catalog.map(p=>[p.id,p]));
const config=$('#cake-configurator'),form=$('#cake-config-form'),cartDialog=$('#cake-cart'),finishDialog=$('#finish-preview');
let selected=null,opener=null,cart=[];
try{cart=restoreCart(localStorage.getItem('tifiz-order-v1'),catalog);}catch{}
const text=(tag,content,cls)=>{const el=document.createElement(tag);el.textContent=content;if(cls)el.className=cls;return el;};

function saveCart(){
 try{localStorage.setItem('tifiz-order-v1',JSON.stringify(cart));}catch{}
 const count=cart.reduce((sum,i)=>sum+i.quantity,0);
 $('#cart-toggle').hidden=!count;$('#cart-count').textContent=count;
 $('#cart-toggle').setAttribute('aria-label',`הבקשה שלי ${count} – פתיחת ההזמנה`);
}
function showImage(image){
 $('#config-image').src=image.src;$('#config-image').alt=image.alt;
 $$('#config-thumbs button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.src===image.src)));
}
function showAddPrice(total){$('#config-add-price').textContent=total>0?' · '+money(total):'';}
function openProduct(id,trigger){
 const p=byId.get(id);if(!p)return;
 selected=p;opener=trigger||null;form.reset();$('#config-status').textContent='';
 $('#config-title').textContent=p.name;$('#config-name-en').textContent=p.nameEn;$('#config-description').textContent=p.description;
 $('#config-price').textContent=money(p.price);showAddPrice(p.price);
 $('#glitter-options').hidden=!p.glitterRequest;
 $('#glitter-options').querySelectorAll('input').forEach(input=>input.disabled=!p.glitterRequest);
 $('#config-thumbs').replaceChildren(...p.images.map((image,index)=>{
  const button=document.createElement('button');button.type='button';button.dataset.src=image.src;
  button.setAttribute('aria-label','הצגת '+image.alt);button.setAttribute('aria-pressed',String(index===0));
  const img=document.createElement('img');img.src=image.src;img.alt='';img.width=72;img.height=72;button.append(img);
  button.addEventListener('click',()=>showImage(image));return button;
 }));
 showImage(p.images[0]);config.showModal();$('.cake-config-body').scrollTop=0;$('#config-title').focus({preventScroll:true});
}
$$('[data-open-cake]').forEach(link=>{
 link.setAttribute('aria-haspopup','dialog');
 link.addEventListener('click',event=>{if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();openProduct(link.dataset.openCake,link);});
});
config.addEventListener('close',()=>opener?.focus({preventScroll:true}));
$$('[data-close-dialog]').forEach(button=>button.addEventListener('click',()=>document.getElementById(button.dataset.closeDialog).close()));
for(const dialog of [config,cartDialog,finishDialog])dialog.addEventListener('click',event=>{
 if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();
 if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
});
form.addEventListener('input',()=>{
 if(!selected)return;
 try{showAddPrice(selected.price*quantity(form.elements.quantity.value));$('#config-status').textContent='';}catch{}
});
form.addEventListener('submit',event=>{
 event.preventDefault();if(!selected||!form.reportValidity())return;
 try{
  if(cart.length>=30)throw new Error('אפשר להוסיף עד 30 עיצובים לבקשה אחת');
  cart.push(makeItem(selected,Object.fromEntries(new FormData(form))));saveCart();config.close();openCart();
 }catch(error){$('#config-status').textContent=error.message;}
});
$$('[data-preview-finish]').forEach(button=>button.addEventListener('click',()=>{
 const glitter=button.dataset.previewFinish==='yes';$('#finish-title').textContent=glitter?'עם גליטר אכיל':'ללא גליטר';
 $('#finish-sample').classList.toggle('sparkle',glitter);finishDialog.showModal();
}));

function renderCart(){
 const target=$('#cart-items');target.replaceChildren();
 if(!cart.length){target.append(text('p','ההזמנה עדיין ריקה. בחרו עוגה שאהבתם.','cart-price-note'));}
 cart.forEach((item,index)=>{
  const p=byId.get(item.productId),row=document.createElement('article');row.className='cart-line';
  const image=document.createElement('img');image.src=p.images[0].src;image.alt=p.name;image.width=78;image.height=78;
  const copy=document.createElement('div');copy.append(text('h3',p.name),text('p',p.nameEn),text('p',itemDetails(item).join(' · ')));
  const controls=document.createElement('div'),input=document.createElement('input');
  input.type='number';input.min='1';input.max='12';input.step='1';input.value=item.quantity;input.className='cart-item-quantity';input.setAttribute('aria-label','כמות: '+p.name);
  input.addEventListener('change',()=>{try{cart[index].quantity=quantity(input.value);saveCart();renderCart();}catch{input.value=item.quantity;input.reportValidity();}});
  const remove=text('button','הסרה','cart-remove');remove.type='button';remove.setAttribute('aria-label','הסרה: '+p.name);
  remove.addEventListener('click',()=>{cart.splice(index,1);saveCart();renderCart();$('#cart-title').focus({preventScroll:true});});
  controls.append(input,remove);row.append(image,copy,controls);target.append(row);
 });
 const priced=cart.every(item=>byId.get(item.productId).price>0);
 $('#cart-total').textContent=money(priced?cart.reduce((sum,item)=>sum+byId.get(item.productId).price*item.quantity,0):0);
 $('#checkout-form').hidden=!cart.length;$('#cart-totals').hidden=!cart.length;
}
function openCart(){renderCart();$('#checkout-status').textContent='';cartDialog.showModal();$('#cart-title').focus({preventScroll:true});}
$('#cart-toggle').addEventListener('click',openCart);saveCart();
$('#continue-shopping').addEventListener('click',()=>cartDialog.close());
const date=$('#checkout-date'),now=new Date();
date.min=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
$('#checkout-form').addEventListener('submit',event=>{
 event.preventDefault();const checkout=event.currentTarget;if(!checkout.reportValidity())return;
 try{
  const customer=Object.fromEntries(new FormData(checkout));
  if(customer.date<date.min)throw new Error('בחרו תאריך מהיום והלאה');
  const message=requestMessage(cart,catalog,customer);
  location.href='https://wa.me/972559613623?text='+encodeURIComponent(message);
 }catch(error){$('#checkout-status').textContent=error.message;}
});

// Categories are identical on the home catalogue and the dedicated order page.
const filters=$$('[data-filter]'),groups=$$('#cake-grid .cake-group');
function filterCakes(id){
 const category=CATEGORIES.find(c=>c.id===id)||CATEGORIES[0];let shown=0;
 filters.forEach(button=>{const active=button.dataset.filter===category.id;button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(active));});
 groups.forEach(group=>{const p=byId.get(group.dataset.product);group.hidden=category.id!=='all'&&!p.categories.includes(category.id);if(!group.hidden)shown++;});
 if($('#filter-status'))$('#filter-status').textContent=`מוצגות ${shown} מתוך ${catalog.length} עוגות`;
 if($('#catalog-empty')){$('#catalog-empty').hidden=shown!==0;$('#empty-category').textContent=category.he;}
 if($('#empty-order'))$('#empty-order').href='https://wa.me/972559613623?text='+encodeURIComponent('היי תפארת, אשמח לפרטים על '+category.he+'.');
}
// A category without cakes stays hidden until a cake is assigned to it in the catalogue.
filters.forEach(button=>{const id=button.dataset.filter;button.hidden=id!=='all'&&!catalog.some(p=>p.categories.includes(id));});
filters.forEach(button=>button.addEventListener('click',()=>filterCakes(button.dataset.filter)));if(groups.length)filterCakes('all');

// The floating contact buttons step aside whenever they would cover a category button.
const dock=$('.contact-dock');
if(dock&&filters.length){
 let queued=false;
 const place=()=>{queued=false;const d=dock.getBoundingClientRect();
  dock.classList.toggle('is-away',filters.some(button=>{const r=button.getBoundingClientRect();return r.width>0&&r.left<d.right+4&&r.right>d.left-4&&r.top<d.bottom+4&&r.bottom>d.top-4;}));};
 const queue=()=>{if(!queued){queued=true;requestAnimationFrame(place);}};
 window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue);
 filters[0].parentElement.addEventListener('scroll',queue,{passive:true});place();
}

// Autoplay moves the opening selection one card at a time; manual swipe remains available.
const rail=$('#tifiz-pick-rail');
if(rail){
 let positions=[],current=0,userPaused=false,visible=true,manualUntil=0,scrollTimer;
 const dots=$('#picks-dots'),play=$('#picks-play'),cards=[...rail.children];
 function updateDots(){[...dots.children].forEach((button,i)=>button.setAttribute('aria-current',String(i===current)));}
 function rebuild(){
  const max=Math.max(0,rail.scrollWidth-rail.clientWidth),first=cards[0].offsetLeft;
  positions=[...new Set(cards.map(card=>Math.min(max,card.offsetLeft-first)))];
  current=Math.min(current,positions.length-1);dots.replaceChildren(...positions.map((position,index)=>{
   const button=document.createElement('button');button.type='button';button.setAttribute('aria-label',`מבחר עוגות ${index+1}`);
   button.addEventListener('click',()=>{manualUntil=Date.now()+6000;go(index);});return button;
  }));updateDots();
 }
 function go(index){current=index;rail.scrollTo({left:positions[index],behavior:motionOff()?'instant':'smooth'});updateDots();}
 function updatePlay(){const stopped=userPaused||motionOff();play.textContent=stopped?'▶':'Ⅱ';play.setAttribute('aria-label',stopped?'הפעלת מעבר אוטומטי':'עצירת מעבר אוטומטי');play.setAttribute('aria-pressed',String(stopped));play.disabled=motionOff();}
 play.addEventListener('click',()=>{userPaused=!userPaused;updatePlay();});
 rail.addEventListener('pointerdown',()=>{manualUntil=Date.now()+6000;});
 rail.addEventListener('keydown',()=>{manualUntil=Date.now()+6000;});
 rail.addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(()=>{
  current=positions.reduce((best,value,i)=>Math.abs(value-rail.scrollLeft)<Math.abs(positions[best]-rail.scrollLeft)?i:best,0);updateDots();
 },150);},{passive:true});
 if('ResizeObserver'in window)new ResizeObserver(rebuild).observe(rail);else window.addEventListener('resize',rebuild);
 if('IntersectionObserver'in window)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;}).observe(rail);
 setInterval(()=>{
  if(userPaused||motionOff()||!visible||document.hidden||Date.now()<manualUntil||document.querySelector('dialog[open]')||document.body.classList.contains('tifiz-menu-open')||rail.contains(document.activeElement))return;
  go((current+1)%positions.length);
 },4500);
 reduced.addEventListener('change',updatePlay);new MutationObserver(updatePlay).observe(document.documentElement,{attributes:true,attributeFilter:['class']});
 rebuild();updatePlay();
}
$$('#motion-toggle').forEach(button=>{
 const label=()=>{const value=document.documentElement.classList.contains('motion-off');button.setAttribute('aria-pressed',String(value));button.textContent=value?'הפעלת תנועה':'הפחתת תנועה';};label();
 button.addEventListener('click',()=>{const value=document.documentElement.classList.toggle('motion-off');try{localStorage.setItem('tifiz-motion-off',String(value));}catch{}label();});
});
const requested=new URLSearchParams(location.search).get('cake');
if(document.body.dataset.storePage==='order'&&byId.has(requested))openProduct(requested,null);
