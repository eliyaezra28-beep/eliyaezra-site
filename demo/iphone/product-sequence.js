import {createAirpodsScene} from './airpods-sequence.js?v=motion-20261023';
/* Supplied product photographs on a dimensional CSS body. No illustrated models. */
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const part=(t,a,b)=>smooth((t-a)/(b-a));
const finishes=['burgundy','glacier','silver','black'];
// One photographic surface and one body geometry for every finish.
const filters=['none','grayscale(1) sepia(.26) hue-rotate(158deg) saturate(1.7) brightness(1.95)','grayscale(1) brightness(2.13)','grayscale(1) brightness(.57)'];
export function createProductScene(container){
  const phone=document.createElement('div');phone.className='photo-phone';
  const pose=document.createElement('div');pose.className='phone-pose';phone.append(pose);
  for(let i=0;i<15;i++){const edge=document.createElement('div');edge.className='phone-edge';edge.style.transform=`translateZ(${(i-7)*1.4}px)`;pose.append(edge);}
  const layers=[];
  function surface(parent,crop){
    const [x,y,cw,ch]=crop;
    const group=finishes.map((key,i)=>{
      const layer=document.createElement('div');layer.className='photo-finish';layer.dataset.finish=key;
      Object.assign(layer.style,{
        backgroundImage:'url("assets/phone-burgundy-detail.png")',
        backgroundSize:`${1024/cw*100}% ${1536/ch*100}%`,
        backgroundPosition:`${x/(1024-cw)*100}% ${y/(1536-ch)*100}%`,
        filter:filters[i]
      });
      parent.append(layer);return layer;
    });layers.push(group);
  }
  const back=document.createElement('div');back.className='phone-face phone-rear';pose.append(back);surface(back,[177,69,672,1396]);
  const shelf=document.createElement('div');shelf.className='phone-camera-shelf';pose.append(shelf);surface(shelf,[216,103,592,333]);
  [[300,187],[448,267],[300,350]].forEach(([x,y])=>{
    const barrel=document.createElement('div');barrel.className='phone-lens-barrel';Object.assign(barrel.style,{left:`${(x-71-177)/672*100}%`,top:`${(y-71-69)/1396*100}%`});
    for(let j=0;j<7;j++){const ring=document.createElement('i');ring.style.transform=`translateZ(${j}px)`;barrel.append(ring);}
    const optic=document.createElement('div');optic.className='phone-optic';surface(optic,[x-71,y-71,142,142]);barrel.append(optic);pose.append(barrel);
  });
  const front=document.createElement('div');front.className='phone-face phone-screen';front.innerHTML='<img src="assets/phone-front.png" alt="מסך האייפון">';pose.append(front);container.append(phone);
  const airpods=createAirpodsScene(container);
  let mobile=false,lastT=0,lastPhoneT=-1;
  function resize(){mobile=container.clientWidth<700;airpods.resize();update(lastT);}
  function update(t){
    lastT=t;
    if(t<=5.86||lastPhoneT<=5.86){
    const phase=clamp(t/2.8)*3,lo=Math.floor(phase),hi=Math.min(3,lo+1),blend=part(phase-lo,.25,.8);
    layers.forEach(group=>group.forEach((l,i)=>l.style.opacity=String(i===lo?1:i===hi?blend:0)));
    const colors=[[115,66,79],[142,167,190],[176,178,185],[49,51,58]];
    phone.style.setProperty('--metal',colors[lo].map((v,j)=>Math.round(v+(colors[hi][j]-v)*blend)).join(','));
    const flip=part(t,2.9,4.15),exit=part(t,4.75,5.75),angle=-17+197*flip+117*exit;
    phone.style.opacity=String(1-part(t,5.05,5.85));phone.style.visibility=t>5.86?'hidden':'visible';
    phone.style.transform=`translate3d(calc(-50% + ${exit*(mobile?36:145)}px),0,0)`;
    pose.style.transform=`rotateY(${angle}deg) rotateX(${(1-flip)*-3}deg) rotateZ(${-exit*3}deg)`;
    container.dataset.phoneRotation=angle.toFixed(1);
    lastPhoneT=t;
    }
    airpods.update(t);
  }
  resize();return{resize,update,prepare:airpods.prepare,dispose(){airpods.dispose();}};
}
