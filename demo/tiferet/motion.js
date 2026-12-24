// Scroll motion for the home and cake pages: gentle reveals, slow depth on the large photos, and a light that follows the page.
(()=>{
const root=document.documentElement,reduced=matchMedia('(prefers-reduced-motion:reduce)');
if(reduced.matches||!('IntersectionObserver'in window)||!CSS.supports('translate','0 1px'))return;
const all=selector=>[...document.querySelectorAll(selector)];

// Reveals. Anything already on screen when the page opens is left alone.
const below=element=>element.getBoundingClientRect().top>innerHeight*.92;
const watcher=new IntersectionObserver(entries=>{
 const shown=entries.filter(entry=>entry.isIntersecting)
  .sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top||b.boundingClientRect.right-a.boundingClientRect.right);
 shown.forEach(({target},i)=>{
  watcher.unobserve(target);
  (target.revealItems||[target]).forEach((item,j)=>{
   item.style.setProperty('--d',Math.min((i+j)*75,450)+'ms');item.classList.add('in');
   setTimeout(()=>{item.classList.remove('rv','rv-cake','rv-photo','in');item.style.removeProperty('--d');},2300);
  });
 });
},{rootMargin:'0px 0px -9% 0px'});
const reveal=(elements,name)=>elements.filter(below).forEach(element=>{element.classList.add(name);watcher.observe(element);});
const revealGroup=(box,items,name)=>{if(!box||!below(box))return;items.forEach(item=>item.classList.add(name));box.revealItems=items;watcher.observe(box);};
reveal(all('.pick-heading,.detail-copy>*,.founder-copy>h2,.founder-story,.founder-signature,.personal-cake-copy>*,.section-heading>*,.filters,.order-copy>*,.order-form-wrap,.footer-main>*,.product-facts>div,.cake-quote>*'),'rv');
reveal(all('#cake-grid .cake-group'),'rv-cake');
for(const [box,items] of [['#tifiz-pick-rail','#tifiz-pick-rail>.pick'],['.detail-photos','.detail-photos>img'],['#reel-rail','#reel-rail>.reel'],['.cake-close','.cake-zoom']])
 revealGroup(document.querySelector(box),all(items),'rv-photo');

// Depth and light. The values ease towards the scroll position, and the loop stops once they arrive.
const header=document.querySelector('.curved-header'),spark=document.createElement('i');
spark.className='led-spark';spark.setAttribute('aria-hidden','true');header?.append(spark);
const hero=document.querySelector('.centered-cake-hero'),heroMedia=all('.centered-cake-hero .hero-slide>picture,.mobile-opening-video,.mobile-opening-still');
const photos=all('.detail-photos>img'),photoBox=document.querySelector('.detail-photos');
const founder=document.querySelector('.founder-banner'),founderImage=document.querySelector('.founder-picture>img');
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
let eased=scrollY,running=false,last=0,still=false;
function draw(){
 const lag=scrollY-eased,height=innerHeight;
 // -1 when the block enters from below, 1 when it leaves at the top
 const travel=box=>{const r=box.getBoundingClientRect();return clamp(1-2*(r.bottom+lag)/(height+r.height),-1,1);};
 spark.style.setProperty('--x',(97-94*clamp(eased/Math.max(1,root.scrollHeight-height),0,1)).toFixed(2)+'%');
 if(hero&&eased<hero.offsetHeight+200)heroMedia.forEach(media=>{media.style.translate=`0 ${(Math.max(0,eased)*.16).toFixed(1)}px`;});
 if(photoBox){const t=travel(photoBox),middle=photoBox.offsetWidth/2;if(Math.abs(t)<1)photos.forEach(photo=>{const side=photo.offsetLeft-photoBox.offsetLeft+photo.offsetWidth/2<middle?1:-1;photo.style.translate=`0 ${(t*side*20).toFixed(1)}px`;});}
 if(founder&&founderImage){const t=travel(founder);if(Math.abs(t)<1)founderImage.style.scale=(1.035-.035*t).toFixed(4);}
}
function clear(){[...heroMedia,...photos].forEach(item=>{item.style.translate='';});if(founderImage)founderImage.style.scale='';}
function frame(now){
 if(root.classList.contains('motion-off')){clear();running=false;still=true;return;}
 const step=Math.min(50,now-last||16);last=now;
 eased+=(scrollY-eased)*(1-Math.exp(-step/110));
 if(Math.abs(scrollY-eased)<.4)eased=scrollY;
 draw();
 if(eased===scrollY)running=false;else requestAnimationFrame(frame);
}
const wake=()=>{if(running)return;if(root.classList.contains('motion-off')){if(!still)clear();still=true;return;}still=false;running=true;last=performance.now();requestAnimationFrame(frame);};
addEventListener('scroll',wake,{passive:true});addEventListener('resize',wake);
new MutationObserver(wake).observe(root,{attributes:true,attributeFilter:['class']});
wake();
})();
