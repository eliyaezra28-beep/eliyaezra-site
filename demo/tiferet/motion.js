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
for(const [box,items] of [['.detail-photos','.detail-photos>img'],['#reel-rail','#reel-rail>.reel'],['.cake-close','.cake-zoom']])
 revealGroup(document.querySelector(box),all(items),'rv-photo');

// Depth and light. The values ease towards the scroll position, and the loop stops once they arrive.
const header=document.querySelector('.curved-header'),spark=document.createElement('i');
spark.className='led-spark';spark.setAttribute('aria-hidden','true');header?.append(spark);
const hero=document.querySelector('.centered-cake-hero'),heroMedia=all('.centered-cake-hero .hero-slide>picture,.mobile-opening-video,.mobile-opening-still');
const photos=all('.detail-photos>img'),photoBox=document.querySelector('.detail-photos');
const founder=document.querySelector('.founder-banner'),founderImage=document.querySelector('.founder-picture>img');
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));

// Opening of the home page: a frosting border is piped along the edge of the hero, then the cakes are dealt from one pile to their places.
const picks=document.querySelector('.tifiz-picks'),rail=document.querySelector('#tifiz-pick-rail'),cards=all('#tifiz-pick-rail>.pick');
const piping=document.createElement('canvas'),shell=new Image();let pen,pipeWidth=0,piped=-1,dealt=-1,spot=null;
if(picks){piping.className='piping';piping.setAttribute('aria-hidden','true');picks.prepend(piping);pen=piping.getContext('2d');shell.onload=()=>{piped=-1;pipe(spot?spot.pipe:0);};shell.src='assets/piping-shell.webp?v=1';}
function measure(){
 const top=element=>{let y=0;for(let e=element;e;e=e.offsetParent)y+=e.offsetTop;return y;};
 const edge=top(picks),row=top(rail),from=Math.max(0,row-innerHeight*.84);
 spot={edge:Math.max(160,edge-innerHeight*.42),from,to:Math.max(from+240,row-innerHeight*.29),pipe:0};
 const ratio=Math.min(2,devicePixelRatio||1);pipeWidth=picks.clientWidth;piping.width=Math.round(pipeWidth*ratio);piping.height=Math.round(piping.clientHeight*ratio);pen.setTransform(ratio,0,0,ratio,0,0);piped=dealt=-1;
}
function pipe(amount){
 if(!shell.naturalWidth||Math.abs(amount-piped)<.0008)return;piped=amount;
 const tall=piping.clientHeight,wide=tall*4/3,step=wide*.6,count=Math.ceil(pipeWidth/step)+1,done=amount*(count+2);
 pen.clearRect(0,0,pipeWidth,tall);
 for(let i=0;i<count;i++){const grown=clamp((done-i)/2,0,1);if(!grown)break;
  const size=1-(1-grown)**3,x=pipeWidth+wide*.2-i*step;
  pen.drawImage(shell,x-wide*size,tall/2-tall*size/2,wide*size,tall*size);}
}
function deal(amount){
 if(amount===dealt)return;dealt=amount;
 if(amount>=1)return settle();
 rail.style.setProperty('--row',rail.scrollWidth+'px');rail.classList.add('dealing');
 const width=rail.clientWidth,middle=rail.scrollLeft+width/2,size=cards[0].offsetWidth;
 cards.forEach(card=>{
  const away=(card.offsetLeft+size/2-middle)/size,near=Math.min(3,Math.abs(away));
  const local=clamp(amount*1.3-near*.1,0,1),e=local*local*(3-2*local),rest=1-e,lean=clamp(away,-3,3);
  card.style.transform=`translate(${(-away*size*rest+lean*size*.13*rest).toFixed(1)}px,${(near*size*.035*rest).toFixed(1)}px) rotate(${(lean*6.5*rest).toFixed(2)}deg) scale(${(1-.14*rest).toFixed(4)})`;
  card.style.zIndex=String(20-Math.round(Math.abs(away)*2));
  card.style.visibility=Math.abs(away)>3.6&&rest>.02?'hidden':'';
 });
}
function settle(){rail.classList.remove('dealing');cards.forEach(card=>{card.style.transform=card.style.zIndex=card.style.visibility='';});}
function opening(y){
 if(!spot||pipeWidth!==picks.clientWidth)measure();
 spot.pipe=clamp(y/spot.edge,0,1);pipe(spot.pipe);deal(clamp((y-spot.from)/(spot.to-spot.from),0,1));
}
if(picks){addEventListener('resize',()=>{spot=null;});addEventListener('load',()=>{spot=null;wake();});rail.addEventListener('scroll',()=>{if(rail.classList.contains('dealing')){dealt=-1;wake();}},{passive:true});}

let eased=scrollY,running=false,last=0,still=false;
function draw(){
 const lag=scrollY-eased,height=innerHeight;
 // -1 when the block enters from below, 1 when it leaves at the top
 const travel=box=>{const r=box.getBoundingClientRect();return clamp(1-2*(r.bottom+lag)/(height+r.height),-1,1);};
 spark.style.setProperty('--x',(97-94*clamp(eased/Math.max(1,root.scrollHeight-height),0,1)).toFixed(2)+'%');
 if(hero&&eased<hero.offsetHeight+200)heroMedia.forEach(media=>{media.style.translate=`0 ${(Math.max(0,eased)*.24).toFixed(1)}px`;media.style.scale=(1+Math.min(.09,Math.max(0,eased)*.00016)).toFixed(4);});
 if(picks)opening(eased);
 if(photoBox){const t=travel(photoBox),middle=photoBox.offsetWidth/2;if(Math.abs(t)<1)photos.forEach(photo=>{const side=photo.offsetLeft-photoBox.offsetLeft+photo.offsetWidth/2<middle?1:-1;photo.style.translate=`0 ${(t*side*20).toFixed(1)}px`;});}
 if(founder&&founderImage){const t=travel(founder);if(Math.abs(t)<1)founderImage.style.scale=(1.035-.035*t).toFixed(4);}
}
function clear(){[...heroMedia,...photos].forEach(item=>{item.style.translate='';});heroMedia.forEach(item=>{item.style.scale='';});if(picks)settle();if(founderImage)founderImage.style.scale='';}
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
