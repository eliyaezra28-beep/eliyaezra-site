import {advance,toScroll,fromScroll,SCROLL_LENGTH,LOOP_START,LOOP_END,loopState,shouldWrap} from './motion-timeline.js?v=loop-20261023';
import {createProductScene} from './product-sequence.js?v=motion-20261023';

const root=document.documentElement;
const stage=document.querySelector('.experience-stage');
const canvas=document.querySelector('#product-canvas');
const reduceQuery=matchMedia('(prefers-reduced-motion: reduce)');
const mobileQuery=matchMedia('(max-width:700px)');
let reduced=reduceQuery.matches || new URLSearchParams(location.search).get('motion')==='reduce';
let loopCount=0;
const clamp=(v,min=0,max=1)=>Math.max(min,Math.min(max,v));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const part=(t,a,b)=>smooth((t-a)/(b-a));
const opacityWindow=(t,a,b,inRamp=.2,outRamp=.25)=>part(t,a,a+inRamp)*(1-part(t,b-outRamp,b));
const setOpacity=(el,v)=>{el.style.opacity=String(v);el.style.visibility=v<.002?'hidden':'visible';};
const names=['בורדו','כחול קרח','כסף','שחור'];
const keys=['burgundy','glacier','silver','black'];
const dock=document.querySelector('#color-dock');
const copies=Object.fromEntries([...document.querySelectorAll('[data-copy]')].map(el=>[el.dataset.copy,el]));
const macro=document.querySelector('.macro-scene'),shell=document.querySelector('.macro-outside'),innerShell=document.querySelector('.macro-inside'),scan=document.querySelector('.macro-scan');
const word=document.querySelector('.stage-word'),shadow=document.querySelector('.stage-shadow');
let macroReady=false,macroError=null;
Promise.all([...macro.querySelectorAll('img')].map(img=>img.decode())).then(()=>{macroReady=true;}).catch(error=>{macroError=error;});
const details=[...document.querySelectorAll('.phone-detail')];
const facts=[...document.querySelectorAll('.airpods-facts')],footerCaption=document.querySelector('.experience-footer>p');
const spacer=document.querySelector('[data-sc-spacer]');
const insideLabel=document.querySelector('.inside-label'),finalActions=document.querySelector('.final-actions');
const fallbackPhone=document.querySelector('.visual-fallback'),fallbackBuds=document.querySelector('.fallback-earbuds');
let products=null,frame=0,target=0,rendered=0,previousColor=-1,previousPhase='',stageHeight=innerHeight,scrollMax=1,lastTime=0,measuredWidth=0,previousY=0,waitingSince=0;

// The experience owns one clock and one stable scroll ruler. No second runtime.
root.classList.add('sc-ready');
try {if(!reduced)products=createProductScene(canvas);root.classList.add('webgl-ready');}
catch(error){console.warn('Canvas unavailable; using the accessible product gallery.',error);reduced=true;root.classList.add('webgl-fallback');}

const restoreMotion=document.createElement('button');restoreMotion.className='reduced-motion-control';restoreMotion.type='button';restoreMotion.textContent='לחזור לחוויה בתנועה';document.body.append(restoreMotion);

function setReduced(value){
  reduced=value;root.classList.toggle('motion-reduced',value);
  const btn=document.querySelector('#motion-toggle');btn.setAttribute('aria-pressed',String(value));btn.setAttribute('aria-label',value?'החזרת תנועה מלאה':'הפעלת תנועה מופחתת');
  if(value){scrollTo({top:0,behavior:'instant'});cancelAnimationFrame(frame);frame=0;}
  else{if(!products)products=createProductScene(canvas);scrollTo({top:0,behavior:'instant'});rendered=0;target=0;lastTime=0;measure();draw(0);}
}
document.querySelector('#motion-toggle').addEventListener('click',()=>setReduced(true));restoreMotion.addEventListener('click',()=>setReduced(false));
reduceQuery.addEventListener('change',e=>setReduced(e.matches));
if(reduced)setReduced(true);

function measure(){
  // 100svh is stable while Safari's address bar opens and closes. Height-only
  // resize events must never replace the ruler underneath the finger.
  const width=stage.clientWidth;
  if(measuredWidth===width&&scrollMax>1)return;
  const progress=scrollMax>1?scrollY/scrollMax:0;
  measuredWidth=width;stageHeight=stage.clientHeight||innerHeight;
  scrollMax=stageHeight*SCROLL_LENGTH;
  spacer.style.height=`${Math.round(scrollMax+innerHeight)}px`;
  products?.resize();
  if(progress>0)scrollTo({top:progress*scrollMax,behavior:'instant'});
  requestDraw();
}
function targetFromScroll(){
  const bottom=document.documentElement.scrollHeight-innerHeight;
  if(bottom>1&&scrollY>=bottom-2)return LOOP_END;
  return fromScroll(clamp(scrollY/scrollMax)*SCROLL_LENGTH);
}
function requestDraw(){if(reduced||document.hidden)return;target=targetFromScroll();if(!frame){lastTime=0;frame=requestAnimationFrame(tick);}}
function tick(now){
  frame=0;if(reduced||document.hidden)return;
  target=targetFromScroll();
  const elapsed=lastTime?now-lastTime:16.667;lastTime=now;
  const next=advance(rendered,target,elapsed);
  let ready=true;
  try{ready=products?.prepare(next)!==false;if(next>=9.48){if(macroError)throw macroError;ready=ready&&macroReady;}}catch(error){console.warn('Animation asset unavailable.',error);setReduced(true);return;}
  if(ready){
    waitingSince=0;rendered=next;draw(rendered);
    if(shouldWrap(rendered,target)&&!document.querySelector('dialog[open]')){
      // Both ends now show the exact same burgundy hero, so changing the
      // document's scroll position produces no visible backward journey.
      rendered=target=0;scrollTo({top:0,behavior:'instant'});draw(0);
      stage.dataset.loopCount=String(++loopCount);
      history.replaceState(null,'',location.pathname+location.search+'#iphone');
      lastTime=0;return;
    }
  }
  else if(!waitingSince)waitingSince=now;
  updateDiagnostics(now,elapsed,ready);
  if(!ready||Math.abs(target-rendered)>.0005)frame=requestAnimationFrame(tick);
}

function copyState(name,opacity){const el=copies[name];setOpacity(el,opacity);el.setAttribute('aria-hidden',String(opacity<.5));}
function draw(t){
  if(t>LOOP_START){drawReturn(t);return;}
  canvas.style.opacity='1';canvas.style.transform='none';
  products?.update(t,reduced);
  stage.dataset.timeline=t.toFixed(3);
  stage.dataset.scVerifyState=[t.toFixed(3),canvas.dataset.phoneRotation,canvas.dataset.leftSpin,canvas.dataset.rightSpin].join(':');
  const phoneAlpha=1-part(t,2.72,3.12);
  copyState('phone',phoneAlpha);
  copyState('screen',opacityWindow(t,3.4,5.55,.4,.55));
  copyState('airpods',opacityWindow(t,5.62,7.30,.35,.25));
  copyState('flight',opacityWindow(t,7.33,9.1,.25,.3));
  copyState('inside',opacityWindow(t,9.38,11.58,.32,.23));
  copyState('final',part(t,11.4,11.9));
  setOpacity(dock,phoneAlpha);dock.inert=phoneAlpha<.5;dock.setAttribute('aria-hidden',String(phoneAlpha<.5));
  details.forEach(el=>setOpacity(el,phoneAlpha));
  setOpacity(word,.76*(1-part(t,3.2,5.3)));setOpacity(shadow,0);
  facts.forEach(el=>{const a=opacityWindow(t,6.15,9.0,.35,.4);setOpacity(el,a);el.inert=a<.5;el.setAttribute('aria-hidden',String(a<.5));});

  const phase=clamp(t/2.8)*3,lo=Math.floor(phase),hi=Math.min(3,lo+1),mix=part(phase-lo,.25,.8),idx=mix>.5?hi:lo;
  if(idx!==previousColor){previousColor=idx;document.querySelector('#hero-color-name').textContent=names[idx];document.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.color)===idx)));}

  const macroIn=part(t,9.48,9.62),closeOut=part(t,11.35,11.9);
  setOpacity(macro,macroIn*(1-closeOut*.35));
  const reveal=part(t,9.75,11.25);
  shell.style.clipPath='none';innerShell.style.clipPath=`circle(${reveal*35}% at 56% 34%)`;
  scan.style.transform=`translate3d(${reveal*100}%,0,0)`;scan.style.opacity=String(reveal>.04&&reveal<.98?.65:0);
  macro.style.transform=`translate(-50%,-50%) scale(${1-closeOut*.08})`;
  setOpacity(insideLabel,part(t,10.38,10.98)*(1-part(t,11.35,11.8)));
  const finalAlpha=part(t,11.45,11.95);setOpacity(finalActions,finalAlpha);finalActions.inert=finalAlpha<.65;finalActions.setAttribute('aria-hidden',String(finalAlpha<.65));
  footerCaption.style.opacity=String(finalAlpha);
  if(!products){setOpacity(fallbackPhone,1-part(t,5.05,5.8));fallbackPhone.style.transform=`translateX(-50%) rotateY(${part(t,2.9,4.15)*180}deg)`;const fo=opacityWindow(t,6.3,9.4,.2,.3);setOpacity(fallbackBuds,fo);fallbackBuds.style.transform=`translate(-50%,${-part(t,6.7,8.6)*160}px)`;}

  const active=t<5.6?'iphone':t<9.3?'airpods':'inside';
  if(active!==previousPhase){previousPhase=active;document.querySelectorAll('[data-nav]').forEach(el=>{const selected=el.dataset.nav===active;el.classList.toggle('is-active',selected);if(selected)el.setAttribute('aria-current','location');else el.removeAttribute('aria-current');});}
}

function drawReturn(t){
  const {out,incoming}=loopState(t);
  draw(0);
  canvas.style.opacity=String(incoming);
  canvas.style.transform=`translate3d(0,${(1-incoming)*22}px,0)`;
  copyState('phone',incoming);copyState('final',out);
  setOpacity(dock,incoming);dock.inert=incoming<.5;dock.setAttribute('aria-hidden',String(incoming<.5));
  details.forEach(el=>setOpacity(el,incoming));setOpacity(word,.76*incoming);
  setOpacity(macro,.65*out);
  innerShell.style.clipPath='circle(35% at 56% 34%)';
  macro.style.transform=`translate(calc(-50% - ${(1-out)*26}px),-50%) scale(${.92-(1-out)*.06})`;
  setOpacity(finalActions,out);finalActions.inert=out<.65;finalActions.setAttribute('aria-hidden',String(out<.65));
  footerCaption.style.opacity=String(out);
  stage.dataset.timeline=t.toFixed(3);
  stage.dataset.scVerifyState=`return:${out.toFixed(3)}:${incoming.toFixed(3)}`;
}

function goTo(t,behavior='smooth'){
  if(reduced){const articles=document.querySelectorAll('.reduced-gallery article');const i=t<5.6?0:t<9.3?1:2;articles[i].scrollIntoView({behavior:'instant',block:'start'});return;}
  scrollTo({top:toScroll(t)/SCROLL_LENGTH*scrollMax,behavior});
}
document.querySelectorAll('[data-at]').forEach(link=>link.addEventListener('click',e=>{e.preventDefault();goTo(Number(link.dataset.at));history.replaceState(null,'',link.getAttribute('href'));}));
document.querySelectorAll('[data-color]').forEach(btn=>btn.addEventListener('click',()=>goTo(Number(btn.dataset.color)*2.8/3)));
document.querySelectorAll('[data-static-color]').forEach(btn=>btn.addEventListener('click',()=>{const img=document.querySelector('.reduced-gallery article img');img.style.filter=({burgundy:'none',glacier:'grayscale(1) sepia(.26) hue-rotate(158deg) saturate(1.7) brightness(1.95)',silver:'grayscale(1) brightness(2.13)',black:'grayscale(1) brightness(.57)'})[btn.dataset.staticColor];img.alt='iPhone 18 Pro Max '+btn.textContent;document.querySelectorAll('[data-static-color]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));}));
finalActions.addEventListener('focusin',()=>{if(rendered<11.7)goTo(11.95,'instant');});
addEventListener('scroll',requestDraw,{passive:true});
let resizeTimer;addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(measure,100)},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frame);frame=0;}else requestDraw();});
addEventListener('load',()=>{measure();const dest={'#iphone':0,'#airpods':6.3,'#inside':10.6,'#finale':11.8};if(location.hash in dest)goTo(dest[location.hash],'instant');});
// Optional on-device inspection, no telemetry and no external requests.
const diagnosticMode=new URLSearchParams(location.search).get('diagnostics')==='motion';
const diagnostic=document.createElement('output');let diagnosticTicks=0,diagnosticSlow=0,diagnosticDraws=0,diagnosticLast=0;
if(diagnosticMode){diagnostic.className='motion-diagnostics';diagnostic.setAttribute('aria-live','off');document.body.append(diagnostic);}
function updateDiagnostics(now,elapsed,ready){
  if(!diagnosticMode)return;
  diagnosticTicks++;if(elapsed>34)diagnosticSlow++;if(ready)diagnosticDraws++;
  if(now-diagnosticLast<250)return;diagnosticLast=now;
  diagnostic.textContent=`loop-20261023 | ${Math.round(1000/elapsed)} fps\nמסלול ${rendered.toFixed(3)} ← ${target.toFixed(3)} | ${ready?'מוכן':'טוען רצף'}\nציורים ${diagnosticDraws} / ${diagnosticTicks} | מעל 34ms: ${diagnosticSlow}`;
}
document.fonts?.ready.then(measure);
measure();draw(0);


// Native dialogs preserve keyboard focus, Escape dismissal, and the scroll position.
document.querySelectorAll('[data-spec]').forEach(button=>button.addEventListener('click',()=>{const dialog=document.querySelector('#spec-'+button.dataset.spec);dialog.showModal();}));
document.querySelectorAll('.spec-dialog').forEach(dialog=>{dialog.addEventListener('close',requestDraw);dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dialog.close();}});});
