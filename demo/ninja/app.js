const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const canvas = $('#film');
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
const poster = $('#scene-poster');
const wrap = $('#scene-wrap');
const journey = $('#journey');
const dialog = $('#details-dialog');
const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const mobileQuery = matchMedia('(max-width: 700px)');
const pointerQuery = matchMedia('(hover: hover) and (pointer: fine)');
const captions = [...document.querySelectorAll('[data-caption]')];
let quiet = motionQuery.matches;
let target = 0, current = 0, raf = 0, frame = -1, wantedFrame = 0;
let pointer = { x: 0, y: 0 }, pointerTarget = { x: 0, y: 0 };
let filmReady = false, config, width = 1, height = 1, pixelRatio = 1;
let lastCaption = '', decodeCount = 0, fetchCount = 0, stopped = false;
const blobs = new Map(), bitmaps = new Map(), fetching = new Map(), decoding = new Set(), failed = new Set();
const fetchQueue = [], decodeQueue = [];
let activeSheet = 0, activeFollowingSheet = 0;
const neededSheet = (index) => Math.abs(index-activeSheet)<=1 || index===activeFollowingSheet;
let pageWasHidden = false;
let lastTick=0;
const depthBeans=[];
for(let i=0;i<7;i++){
 const el=document.createElement("img");el.src="assets/depth-bean.webp";el.alt="";el.className="depth-bean";el.setAttribute("aria-hidden","true");
 el.style.zIndex=i%3===0?"6":"4";stage.append(el);depthBeans.push(el);
}

// The two clips share an anchor. The last motion receives extra scroll room.
const frameMap = [[0,0],[.025,0],[.06,8],[.18,40],[.32,78],[.40,100],[.52,239],[.57,282],[.67,360],[.78,410],[.88,442],[.94,479],[1,479]];
const windows = [
  ['intro',0,.06], ['burst',.065,.18], ['grind',.205,.38],
  ['extract',.40,.56], ['milk',.60,.70], ['heart',.725,.795], ['finale',.925,1.1]
];
const clamp = (n,a=0,b=1) => Math.max(a,Math.min(b,n));
const smooth = (n) => { n=clamp(n); return n*n*(3-2*n); };

function timeToFrame(p) {
  for(let i=1;i<frameMap.length;i++) {
    const [x,b]=frameMap[i], [prev,a]=frameMap[i-1];
    if(p<=x) return a+(b-a)*clamp((p-prev)/(x-prev));
  }
  return 479;
}
function updateCopy(p) {
  let shade = 0;
  for(const caption of captions) {
    const name=caption.dataset.caption;
    const [,start,end]=windows.find(w=>w[0]===name);
    const fadeIn=start===0?1:smooth((p-start)/.018);
    const fadeOut=end>1?1:smooth((end-p)/.018);
    const opacity=name==='burst'?smooth((frame-7)/7)*smooth((43-frame)/7):fadeIn*fadeOut;
    const visible=opacity>.005;
    caption.style.opacity=opacity.toFixed(3);
    caption.style.transform=`translateY(${((1-opacity)*22).toFixed(1)}px)`;
    caption.style.filter='none';caption.style.clipPath='none';
    if(name==='burst'){
      const emergence=1-Math.pow(1-clamp((frame-7)/19),3);
      caption.style.transform=`perspective(1000px) translate3d(0,${(1-emergence)*18}px,${-280*(1-emergence)}px) scale(${.08+emergence*.92})`;
      caption.style.filter=`blur(${(1-emergence)*9}px)`;
    }
    if(name==='grind' || name==='extract' || name==='milk'){
      const reveal=smooth((p-start)/.035);
      caption.style.clipPath=`inset(0 0 ${(1-reveal)*100}% 0)`;
      caption.style.transform=`translateY(${(1-reveal)*-24}px)`;
    }
    caption.classList.toggle('is-visible',visible);
    caption.setAttribute('aria-hidden',String(!visible));
    caption.inert=!visible;
    caption.querySelectorAll('button').forEach(b=>b.tabIndex=visible?0:-1);
    if(visible && opacity>.8) lastCaption=name;
    if(name==='burst') shade=opacity;
  }
  $('#copy-shade').style.opacity=shade.toFixed(3);
  stage.style.setProperty('--smoke-opacity',((1-smooth((p-.06)/.06))*.8+smooth((p-.9)/.06)*.8).toFixed(3));
  $('#replay').classList.toggle('show',p>.8);
  stage.dataset.chapter=lastCaption;
}

function dimensions() {
  width=wrap.clientWidth; height=wrap.clientHeight;
  pixelRatio=Math.min(devicePixelRatio||1,mobileQuery.matches?1.5:1.75);
  canvas.width=Math.round(width*pixelRatio);
  canvas.height=Math.round(height*pixelRatio);
  if(filmReady) drawFrame(frame<0?0:frame);
}

function renderImage(image,sx,sy,sw,sh,following=null,mix=0) {
  ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
  ctx.fillStyle='#08090b';ctx.fillRect(0,0,width,height);
  let dw,dh,dx,dy;
  if(mobileQuery.matches) {
    dw=width*1.15;dh=dw*(sh/sw);dx=(width-dw)/2;dy=(height-dh)*.28;
  } else {
    const scale=Math.max(width/sw,height/sh);
    dw=sw*scale;dh=sh*scale;dx=(width-dw)/2;dy=(height-dh)/2;
  }
  // A gentle roll resolves to the upright heart as the existing camera rises.
  // This is a photographic camera treatment, not a synthetic 3D glass model.
  const cupTurn=smooth((current-.68)/.10);
  const cupWindow=smooth((current-.66)/.035)*(1-smooth((current-.79)/.02));
  const angle=(-17*(1-cupTurn))*cupWindow*Math.PI/180;
  const finale=smooth((current-.89)/.065);
  const intro=1-smooth((current-.045)/.045);
  const shrink=1-finale*(mobileQuery.matches?.10:.18)-intro*.16;
  const originalW=dw,originalH=dh;
  dw*=shrink;dh*=shrink;dx+=(originalW-dw)/2;dy+=(originalH-dh)/2;
  ctx.save();
  const pivotX=dx+dw*.50,pivotY=dy+dh*.52;
  ctx.translate(pivotX,pivotY);ctx.rotate(angle);ctx.translate(-pivotX,-pivotY);
  ctx.drawImage(image,sx,sy,sw,sh,dx,dy,dw,dh);
  if(following && mix>.001){
    ctx.globalAlpha=mix;
    ctx.drawImage(following.image,following.sx,following.sy,sw,sh,dx,dy,dw,dh);
    ctx.globalAlpha=1;
  }
  ctx.restore();
  // Feather the reduced scene into the black set, without a rectangular border.
  if(finale>0 || intro>0){
    for(const [x0,x1] of [[dx,dx+dw*.10],[dx+dw,dx+dw*.90]]){
      const edge=ctx.createLinearGradient(x0,0,x1,0);
      edge.addColorStop(0,'#08090b');edge.addColorStop(1,'#08090b00');ctx.fillStyle=edge;
      ctx.fillRect(Math.min(x0,x1),dy,Math.abs(x1-x0),dh);
    }
    for(const [y0,y1] of [[dy,dy+dh*.12],[dy+dh,dy+dh*.86]]){
      const edge=ctx.createLinearGradient(0,y0,0,y1);
      edge.addColorStop(0,'#08090b');edge.addColorStop(1,'#08090b00');ctx.fillStyle=edge;
      ctx.fillRect(dx,Math.min(y0,y1),dw,Math.abs(y1-y0));
    }
    const sweep=smooth((current-.94)/.06);
    const strength=Math.sin(sweep*Math.PI)*.24;
    if(strength>.001){
      ctx.save();ctx.globalCompositeOperation='screen';
      const lightX=dx+dw*(.29+sweep*.38),lightY=dy+dh*.38;
      ctx.translate(lightX,lightY);ctx.scale(1,4);
      const light=ctx.createRadialGradient(0,0,0,0,0,dw*.065);
      light.addColorStop(0,`rgba(225,235,255,${strength})`);
      light.addColorStop(.35,`rgba(215,228,255,${strength*.4})`);
      light.addColorStop(1,'rgba(215,228,255,0)');
      ctx.fillStyle=light;ctx.fillRect(-dw*.07,-dw*.07,dw*.14,dw*.14);ctx.restore();
    }
  }
  canvas.dataset.cupAngle=(angle*180/Math.PI).toFixed(1);
  canvas.dataset.finaleScale=shrink.toFixed(3);
  if(mobileQuery.matches){
    const topFade=ctx.createLinearGradient(0,dy,0,dy+dh*.14);
    topFade.addColorStop(0,'#08090b');topFade.addColorStop(1,'#08090b00');
    ctx.fillStyle=topFade;ctx.fillRect(0,dy-1,width,dh*.14+2);
    const fade=ctx.createLinearGradient(0,dy+dh*.82,0,dy+dh);
    fade.addColorStop(0,'#08090b00');fade.addColorStop(1,'#08090b');
    ctx.fillStyle=fade;ctx.fillRect(0,dy+dh*.82,width,dh*.18+2);
  }
}

function sheetUrl(index) {
  return `assets/frames/${mobileQuery.matches?'m':'d'}-${String(index).padStart(3,'0')}.webp?v=auto3`;
}
function cacheKey(index) {return `${mobileQuery.matches?'m':'d'}:${index}`;}

function requestSheet(index,priority=false) {
  if(!config || index<0 || index>=config.sheets || quiet || stopped) return;
  const key=cacheKey(index);
  if(bitmaps.has(key))return;
  if(blobs.has(key)){queueDecode(index,priority);return;}
  if(fetching.has(key)||fetchQueue.some(t=>t.key===key)||failed.has(key))return;
  const job={index,key,url:sheetUrl(index)};
  if(priority) fetchQueue.unshift(job); else fetchQueue.push(job);
  pumpFetch();
}
function pumpFetch() {
  while(fetchCount<4 && fetchQueue.length && !quiet && !stopped){
    fetchQueue.sort((a,b)=>Math.abs(a.index-activeSheet)-Math.abs(b.index-activeSheet));
    const job=fetchQueue.shift();fetchCount++;
    const task=fetch(job.url,{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error(`Frame asset ${r.status}`);return r.blob();})
      .then(blob=>{
        blobs.set(job.key,blob);
        if(neededSheet(job.index))queueDecode(job.index,job.index===activeSheet);
      }).catch(()=>{failed.add(job.key);setLoadNote('חלק מהתנועה לא נטען. תצוגה שקטה זמינה למטה.');})
      .finally(()=>{fetching.delete(job.key);fetchCount--;pumpFetch();});
    fetching.set(job.key,task);
  }
}
function queueDecode(index,priority=false) {
  const key=cacheKey(index);
  if(bitmaps.has(key)||decoding.has(key)||decodeQueue.some(j=>j.key===key)||!blobs.has(key))return;
  const job={index,key};
  if(priority)decodeQueue.unshift(job);else decodeQueue.push(job);
  pumpDecode();
}
async function decodeBlob(blob) {
  if('createImageBitmap' in window)return createImageBitmap(blob);
  const url=URL.createObjectURL(blob);const image=new Image();image.src=url;
  try{await image.decode();return image;}finally{URL.revokeObjectURL(url);}
}
function pumpDecode(){
  while(decodeCount<1 && decodeQueue.length && !quiet && !stopped){
    const job=decodeQueue.shift();
    if(!neededSheet(job.index))continue;
    decoding.add(job.key);decodeCount++;
    decodeBlob(blobs.get(job.key)).then(bitmap=>{
      if(!neededSheet(job.index)){bitmap.close?.();return;}
      bitmaps.set(job.key,bitmap);
      for(const [key,value] of bitmaps){
        const index=Number(key.split(':')[1]);
        if(!neededSheet(index) || key[0]!==cacheKey(activeSheet)[0]){value.close?.();bitmaps.delete(key);}
      }
      // The RAF commits image, playhead, and copy together after decoding.
      schedule();
    }).catch(()=>{failed.add(job.key);}).finally(()=>{decoding.delete(job.key);decodeCount--;pumpDecode();});
  }
}
function drawFrame(next) {
  if(!config||quiet)return false;
  next=clamp(next,0,config.frames-1);wantedFrame=next;
  // The first clip already contains the opening 41 frames of the second.
  // Retiming the extraction removes that repeated action; interpolate directly
  // from source 239 to its matching continuation at 281, in either direction.
  const editFrame=next<=100?next:next<281?100+(next-100)*140/181:next-41;
  const sourceAt=(n)=>n<240?n:n+41;
  const whole=Math.floor(editFrame),mix=editFrame-whole;
  const source=sourceAt(whole),followingSource=sourceAt(Math.min(whole+1,438));
  const sheet=Math.floor(source/config.framesPerSheet);
  activeSheet=sheet;
  activeFollowingSheet=Math.floor(followingSource/config.framesPerSheet);
  requestSheet(sheet,true);
  requestSheet(activeFollowingSheet,true);
  requestSheet(sheet+1);requestSheet(sheet-1);
  const bitmap=bitmaps.get(cacheKey(sheet));
  const followingBitmap=bitmaps.get(cacheKey(activeFollowingSheet));
  if(!bitmap || (mix>.001 && !followingBitmap)) {
    if(Math.abs(next-frame)>18 && target>.03)setLoadNote('מכינים את הרגע הבא');
    return false;
  }
  const cell=source%config.framesPerSheet;
  const sw=bitmap.width/config.columns,sh=bitmap.height/config.rows;
  const followingCell=followingSource%config.framesPerSheet;
  const following=followingBitmap?{image:followingBitmap,sx:(followingCell%config.columns)*sw,sy:Math.floor(followingCell/config.columns)*sh}:null;
  renderImage(bitmap,(cell%config.columns)*sw,Math.floor(cell/config.columns)*sh,sw,sh,following,mix);
  frame=next;canvas.style.opacity='1';poster.style.opacity='0';filmReady=true;
  setLoadNote('');
  canvas.dataset.frame=next.toFixed(2);
  stage.dataset.scVerifyState=`frame:${next.toFixed(2)}`;
  stage.dataset.scVerifyHold=String(next===0||next===479);
  // Compressed sheets are prefetched in sequence; decoded memory is limited to three sheets.
  if(!fetchQueue.length) for(let i=sheet+2;i<Math.min(config.sheets,sheet+8);i++) requestSheet(i);
  return true;
}
function setLoadNote(text){const note=$('#loading-note');note.textContent=text;note.classList.toggle('active',Boolean(text));}
function measureScroll(){
  if(quiet)return;
  const distance=journey.offsetHeight-stage.clientHeight;
  const returning=window.scrollY>=document.querySelector("#loop-return").offsetTop;
  if(returning){target=0;current=0;pointer={x:0,y:0};pointerTarget={x:0,y:0};schedule();return;}
  target=clamp(window.scrollY/Math.max(1,distance));schedule();
}
function schedule(){if(!raf&&!document.hidden&&!quiet)raf=requestAnimationFrame(tick);}
function tick(timestamp){
  raf=0;
  const dt=lastTick?Math.min(50,timestamp-lastTick):16.67;lastTick=timestamp;
  if(quiet||document.hidden)return;
  const previous=current;
  current+=(target-current)*(1-Math.exp(-dt/(mobileQuery.matches?95:125)));
  if(Math.abs(target-current)<.00006)current=target;
  pointer.x+=(pointerTarget.x-pointer.x)*.08;
  pointer.y+=(pointerTarget.y-pointer.y)*.08;
  stage.style.setProperty('--px',pointer.x.toFixed(3));
  stage.style.setProperty('--py',pointer.y.toFixed(3));
  stage.style.setProperty('--sc-p',current.toFixed(4));
  const next=timeToFrame(current);
  if(next!==frame || current>.60){
    if(!drawFrame(next))current=previous;
  }
  updateCopy(current);
  updateDepth();
  if(typeof loopCanvasReady!=='undefined' && loopCanvasReady)syncLoopCanvas();
  if(Math.abs(current-target)>.00005||Math.abs(pointer.x-pointerTarget.x)>.002||Math.abs(pointer.y-pointerTarget.y)>.002)schedule();
}

function updateDepth(){
  const t=clamp((frame-7)/40),visible=smooth((frame-7)/7)*smooth((55-frame)/10);
  depthBeans.forEach((el,i)=>{
    const theta=i*2.39996+.4;
    const travel=Math.pow(t,.76);
    const rx=innerWidth*(.12+travel*(.42+(i%3)*.14));
    const ry=innerHeight*(.06+travel*(.35+(i%2)*.20));
    const x=Math.cos(theta)*rx+pointer.x*(i%3+1)*10;
    const y=Math.sin(theta)*ry+pointer.y*(i%3+1)*7;
    const z=-380+travel*(i%3===0?920:560);
    el.style.opacity=(visible*.85).toFixed(3);
    el.style.transform=`translate3d(${x}px,${y}px,${z}px) rotate(${i*43+t*140}deg) rotateY(${Math.sin(theta+t)*32}deg) scale(${.18+travel*(i%3===0?1.8:1.1)})`;
  });
}
function setQuiet(value,reset=true){
  quiet=value;lastTick=0;document.documentElement.classList.toggle('motion-off',quiet);
  if(reset){target=0;current=0;frame=-1;wantedFrame=0;canvas.style.opacity='0';poster.style.opacity='1';updateCopy(0);}
  $('#motion-toggle').setAttribute('aria-pressed',String(quiet));
  $('#motion-label').textContent=quiet?'חזרה לחוויה':'תצוגה שקטה';
  if(quiet){cancelAnimationFrame(raf);raf=0;setLoadNote('');for(const image of bitmaps.values())image.close?.();bitmaps.clear();}
  else{dimensions();pumpFetch();pumpDecode();schedule();}
  if(reset)window.scrollTo({top:0,behavior:'instant'});
  measureScroll();
}
$('#motion-toggle').addEventListener('click',()=>setQuiet(!quiet));
motionQuery.addEventListener('change',event=>setQuiet(event.matches));
$('#replay').addEventListener('click',()=>window.scrollTo({top:0,behavior:quiet?'instant':'smooth'}));
$('.wordmark').addEventListener('click',event=>{event.preventDefault();window.scrollTo({top:0,behavior:quiet?'instant':'smooth'});});
window.addEventListener('scroll',measureScroll,{passive:true});
window.addEventListener('resize',()=>{dimensions();measureScroll();},{passive:true});
document.addEventListener('visibilitychange',()=>{
  pageWasHidden=document.hidden;
  if(pageWasHidden){cancelAnimationFrame(raf);raf=0;}else schedule();
});
if(pointerQuery.matches)window.addEventListener('pointermove',event=>{
  if(quiet||dialog.open)return;
  pointerTarget.x=(event.clientX/innerWidth-.5)*2;
  pointerTarget.y=(event.clientY/innerHeight-.5)*2;
  schedule();
},{passive:true});

let lastFocus;
function openDetails(){const destination=$('#discover');destination.scrollIntoView({behavior:quiet?'instant':'smooth',block:'start'});destination.focus({preventScroll:true});}
function closeDetails(){dialog.close();}
document.querySelectorAll('.details-trigger').forEach(button=>button.addEventListener('click',openDetails));
$('.skip-link').addEventListener('click',event=>{event.preventDefault();openDetails();});
$('.close-dialog').addEventListener('click',closeDetails);
dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeDetails();}});
dialog.addEventListener('close',()=>{document.body.classList.remove('dialog-open');lastFocus?.focus({preventScroll:true});});

setQuiet(quiet,false);dimensions();measureScroll();
fetch('assets/film.json?v=auto3').then(r=>{if(!r.ok)throw Error('Film manifest unavailable');return r.json();})
  .then(data=>{config=data;if(!quiet){requestSheet(0,true);requestSheet(1);for(let i=2;i<config.sheets;i++)requestSheet(i);schedule();}})
  .catch(()=>{stopped=true;setQuiet(true);});

// Local diagnostic surface exposes state only, never sends visitor data anywhere.
window.addEventListener('pagehide',()=>{for(const bitmap of bitmaps.values())bitmap.close?.();bitmaps.clear();});
window.addEventListener('pageshow',event=>{if(event.persisted){stopped=false;dimensions();measureScroll();}});


// Product atelier: reading is native document flow; only the closing set pins.
const drinkData={
 espresso:['ESPRESSO','קטן בכוס. גדול באופי.','קפה מרוכז עם קרמה. הבסיס לרגע קצר, עמוק ומדויק.'],
 americano:['AMERICANO','עוד רגע עם הקפה שלך.','אספרסו ומים חמים. טעם מוכר בכוס ארוכה יותר.'],
 cappuccino:['CAPPUCCINO','רכות עם נוכחות.','אספרסו וחלב עם שכבת קצף עשירה. מקציפים בכד ומוזגים לכוס.'],
 latte:['LATTE','לתת לבוקר להתרכך.','אספרסו פוגש חלב ומרקם עדין. רגע שאפשר לקחת לאט.'],
 flat:['FLAT WHITE','האיזון שבין חזק לרך.','קפה וחלב במרקם חלק, עם שכבת מיקרו־קצף דקה.'],
 filter:['FILTER COFFEE','פשוט לאהוב קפה.','תוכנית קפה פילטר לכוס נינוחה, מהפולים הטריים שלכם.'],
 cold:['COLD BREW','הצד הקר של הטקס.','תוכנית קולד ברו ייעודית. קפה קר לרגע שבו מתחשק להתרענן.'],
 pressed:['COLD-PRESSED','קר. עמוק. מדויק.','תוכנית חליטה קרה בלחץ. דרך נוספת לגלות את האופי של הפולים.'],
 ice:['OVER ICE','לשבור את החום.','תוכנית קפה המיועדת להגשה על קרח. מכינים כוס עם קרח לפי הוראות השימוש.'],
 water:['HOT WATER','ויש מקום גם לתה.','תוכנית מים חמים. כי לפעמים הטקס שלכם מתחיל אחרת.']
};
document.querySelectorAll('[data-drink]').forEach(button=>button.addEventListener('click',()=>{
 document.querySelectorAll('[data-drink]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 const [en,title,description]=drinkData[button.dataset.drink];
 $('#drink-en').textContent=en;$('#drink-title').textContent=title;$('#drink-copy').textContent=description;
}));
const milkData={steamed:'חלב מחומם ללא קצף. מתאים גם לשוקו או למאצ׳ה.',thin:'מרקם עדין ללאטה ולפלאט וייט. הבסיס למזיגה אמנותית מהכד.',thick:'שכבת קצף עשירה לקפוצ׳ינו. אווריריות שמוסיפה לכל לגימה.',cold:'קצף קר לסיום רך של משקאות קרים או חמים.'};
document.querySelectorAll('[data-milk]').forEach(button=>button.addEventListener('click',()=>{
 document.querySelectorAll('[data-milk]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
 $('#milk-description').textContent=milkData[button.dataset.milk];
}));
const revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
 if(entry.isIntersecting){entry.target.classList.remove('waiting-reveal');entry.target.classList.add('revealed');revealObserver.unobserve(entry.target);}
}),{threshold:.08});
document.querySelectorAll('.reveal-block').forEach(el=>{if(!quiet)el.classList.add('waiting-reveal');revealObserver.observe(el);});
const loopSection=$('#loop-return'),loopCanvas=$('#loop-film'),loopCtx=loopCanvas.getContext('2d',{alpha:false});
const loopCanvasReady=true;
let featureRaf=0,lastFeatureY=scrollY,loopCooldown=0,pendingWrap=false;
function syncLoopCanvas(){
 if(scrollY<loopSection.offsetTop || frame!==0 || quiet)return;
 if(loopCanvas.width!==canvas.width||loopCanvas.height!==canvas.height){loopCanvas.width=canvas.width;loopCanvas.height=canvas.height;}
 loopCtx.drawImage(canvas,0,0);
 if(pendingWrap)queueAtelier();
}
function returnToBean(){
 pendingWrap=false;loopCooldown=performance.now()+1600;
 target=0;current=0;frame=-1;wantedFrame=0;pointer={x:0,y:0};pointerTarget={x:0,y:0};
 window.scrollTo({top:0,behavior:'instant'});
 stage.style.setProperty('--px','0');stage.style.setProperty('--py','0');
 if(!quiet)drawFrame(0);updateCopy(0);updateDepth();lastTick=0;measureScroll();
 document.body.classList.remove('in-atelier');
 if(document.activeElement!==document.body)document.activeElement.blur();
}
function updateAtelier(){
 featureRaf=0;
 const y=scrollY,h=innerHeight;
 document.body.classList.toggle('in-atelier',y>$('#atelier').offsetTop-h*.3);
 const collection=$('.collection-finale'),set=$('.collection-set');
 const cp=clamp(-collection.getBoundingClientRect().top/Math.max(1,collection.offsetHeight-set.clientHeight));
 set.style.setProperty('--collection-p',cp.toFixed(4));
 const lp=clamp((y-loopSection.offsetTop)/Math.max(1,loopSection.offsetHeight-$('.loop-stage').clientHeight));
 $('.loop-invitation').style.opacity=(1-smooth((lp-.15)/.25)).toFixed(3);
 $('.loop-opening').style.opacity=smooth((lp-.45)/.28).toFixed(3);
 $('.loop-opening').setAttribute('aria-hidden',String(lp<.45));
 if(lp>.7)document.body.classList.remove('in-atelier');
 $('.loop-invitation').inert=!quiet && lp>.4;
 syncLoopCanvas();
 const bottom=document.documentElement.scrollHeight-innerHeight;
 if(y<bottom-5 || quiet)pendingWrap=false;
 if(!quiet && y>=bottom-3 && lp>.99 && y>lastFeatureY && performance.now()>loopCooldown && !dialog.open)pendingWrap=true;
 if(pendingWrap && frame===0 && loopCanvas.width===canvas.width){returnToBean();}
 lastFeatureY=scrollY;
}
function queueAtelier(){if(!featureRaf)featureRaf=requestAnimationFrame(updateAtelier);}
window.addEventListener('scroll',queueAtelier,{passive:true});window.addEventListener('resize',queueAtelier,{passive:true});
$('#loop-button').addEventListener('click',returnToBean);
updateAtelier();
