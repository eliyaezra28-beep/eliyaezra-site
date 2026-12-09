/* Physical 3D frames, packed into sheets for deterministic scroll playback. */
import {clamp,part} from './motion-timeline.js?v=motion-20261023';

class Sources {
  constructor(){this.entries=new Map();this.queue=[];this.active=0;}
  get(url,urgent=false){
    let entry=this.entries.get(url);
    if(!entry){
      let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
      // A background download can fail before a decoded sheet requests it.
      promise.catch(()=>{});entry={url,promise,resolve,reject};this.entries.set(url,entry);
      urgent?this.queue.unshift(entry):this.queue.push(entry);
    }else if(urgent){const i=this.queue.indexOf(entry);if(i>0){this.queue.splice(i,1);this.queue.unshift(entry);}}
    this.pump();return entry.promise;
  }
  pump(){while(this.active<4&&this.queue.length){
    const item=this.queue.shift();this.active++;
    fetch(item.url,{cache:'force-cache'}).then(r=>{if(!r.ok)throw Error(`Animation asset: ${r.status}`);return r.blob();})
      .then(blob=>{item.objectURL=URL.createObjectURL(blob);item.resolve(item.objectURL);})
      .catch(item.reject).finally(()=>{this.active--;this.pump();});
  }}
  warm(){for(const [name,count] of [['assembly',8],['left',10],['right',10]])for(let i=0;i<count;i++)this.get(sheetURL(name,i));}
  dispose(){for(const e of this.entries.values())if(e.objectURL)URL.revokeObjectURL(e.objectURL);}
}
const sheetURL=(name,i)=>`assets/airpods3d/sheets/${name}-${String(i).padStart(3,'0')}.webp`;
const sources=new Sources();
class AtlasSequence {
  constructor(name,count,width,height){this.name=name;this.count=count;this.width=width;this.height=height;this.cache=new Map();this.last=0;this.clock=0;this.mixCanvas=document.createElement('canvas');this.mixCanvas.width=width;this.mixCanvas.height=height;this.mixCtx=this.mixCanvas.getContext('2d',{alpha:true});}
  load(index){
    let item=this.cache.get(index);
    if(!item){
      const img=new Image();img.decoding='async';item={img,ready:false,used:0,error:null};this.cache.set(index,item);
      sources.get(sheetURL(this.name,index),true).then(url=>new Promise((resolve,reject)=>{
        img.onload=resolve;img.onerror=()=>reject(Error('Animation image unavailable'));img.src=url;
      })).then(()=>img.decode?.()).then(()=>{item.ready=true;}).catch(error=>{item.error=error;});
    }
    item.used=++this.clock;return item;
  }
  indices(value,loop=false){
    value=loop?((value%this.count)+this.count)%this.count:clamp(value,0,this.count-1);
    const a=Math.floor(value),b=loop?(a+1)%this.count:Math.min(a+1,this.count-1);
    return [a,b,value-a];
  }
  prepare(value,loop=false){
    const [a,b]=this.indices(value,loop),sa=Math.floor(a/12),sb=Math.floor(b/12);
    const first=this.load(sa),second=this.load(sb);
    if(first.error||second.error)throw(first.error||second.error);
    const forward=value>=this.last;this.last=value;
    const neighbor=sa+(forward?1:-1),count=Math.ceil(this.count/12);
    if(neighbor>=0&&neighbor<count)this.load(neighbor);
    const keep=new Set([sa,sb,neighbor]);
    for(const [i,item] of this.cache)if(!keep.has(i)&&item.ready){item.img.onload=null;item.img.src='';this.cache.delete(i);}
    return first.ready&&second.ready;
  }
  draw(ctx,value,x,y,w,h,alpha=1,loop=false){
    if(alpha<.001)return;
    const [a,b,mix]=this.indices(value,loop);
    const paint=(context,index,opacity,dx,dy,dw,dh)=>{
      const item=this.cache.get(Math.floor(index/12));if(!item?.ready)return;
      const cell=index%12;context.globalAlpha=opacity;
      context.drawImage(item.img,(cell%4)*this.width,Math.floor(cell/4)*this.height,this.width,this.height,dx,dy,dw,dh);
    };
    // Adjacent physical poses are 3 degrees apart. Interpolate their pixels on
    // the same canvas to remove frame stepping at slow finger speeds.
    ctx.save();
    if(mix<.001)paint(ctx,a,alpha,x-w/2,y-h/2,w,h);
    else{
      const m=this.mixCtx;m.clearRect(0,0,this.width,this.height);m.globalCompositeOperation='source-over';
      paint(m,a,1-mix,0,0,this.width,this.height);m.globalCompositeOperation='lighter';
      paint(m,b,mix,0,0,this.width,this.height);m.globalCompositeOperation='source-over';
      ctx.globalAlpha=alpha;ctx.drawImage(this.mixCanvas,x-w/2,y-h/2,w,h);
    }
    ctx.restore();
  }
  dispose(){for(const item of this.cache.values())item.img.src='';this.cache.clear();}
}

export function createAirpodsScene(container){
  const canvas=document.createElement('canvas');canvas.className='airpods-physical';canvas.setAttribute('aria-hidden','true');container.append(canvas);
  const ctx=canvas.getContext('2d',{alpha:true});
  let w=0,h=0,mobile=false,lastT=0,visible=false;
  const assembly=new AtlasSequence('assembly',90,640,640),left=new AtlasSequence('left',120,360,460),right=new AtlasSequence('right',120,360,460);
  const empty=new Image();let emptyReady=false,emptyError=false;empty.decoding='async';empty.onload=()=>{emptyReady=true;};empty.onerror=()=>{emptyError=true;};empty.src='assets/airpods3d/case-open.webp';
  // Exact renderer projection. This never changes after the first draw.
  const projection={left:{x:.33505154639175255,y:.19464485519352764},right:{x:.6649484536082475,y:.19464485519352764},budCanvasHeight:.4004581901489118,budCanvasAspect:360/460};
  function pose(t){
    const open=part(t,6.25,6.85),lift=part(t,6.85,7.8);
    return {assembly:open<1?open*44:44+lift*45,left:part(t,7.82,8.83)*120,right:part(t,7.96,8.97)*120};
  }
  function prepare(t){
    if(emptyError)throw Error("Case image unavailable");
    const p=pose(t);
    if(t>3.2&&t<5.5)assembly.prepare(0);
    if(t>7.1&&t<7.8){left.prepare(0);right.prepare(0);}
    if(t<5.5||t>9.62)return true;
    if(t<7.8)return assembly.prepare(p.assembly);
    const l=left.prepare(p.left,true),r=right.prepare(p.right,true);
    return l&&r&&emptyReady;
  }
  function resize(){w=container.clientWidth;h=container.clientHeight;mobile=w<700;const dpr=Math.min(devicePixelRatio||1,mobile?1.75:1.5);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);update(lastT);}
  function blit(img,x,y,width,height,alpha=1){if(!img||alpha<.001)return;ctx.save();ctx.globalAlpha=clamp(alpha);ctx.drawImage(img,x-width/2,y-height/2,width,height);ctx.restore();}
  function update(t){
    lastT=t;
    if(t<5.5||t>9.62){if(visible){ctx.clearRect(0,0,w,h);visible=false;}return;}
    visible=true;ctx.clearRect(0,0,w,h);
    const spinL=part(t,7.82,8.83),spinR=part(t,7.96,8.97);
    container.dataset.leftSpin=(spinL*360).toFixed(1);container.dataset.rightSpin=(spinR*360).toFixed(1);
    // Final coordinates are calibrated to the assembly renderer's camera.
    const size=mobile?Math.min(w*1.2,h*.63):Math.min(680,h*.74);
    const centerX=w/2,centerY=h*(mobile?.59:.62);
    const enter=part(t,5.6,6.25),open=part(t,6.25,6.85),lift=part(t,6.85,7.8),zoom=part(t,8.98,9.48);
    const alpha=enter*(1-part(t,9.48,9.62)),scale=.9+enter*.1;
    const cy=centerY+(1-enter)*80,cs=size*scale;
    if(t<7.8){assembly.draw(ctx,open<1?open*44:44+lift*45,centerX,cy,cs,cs,alpha);return;}
    const caseExit=part(t,8.55,9.4);
    if(empty.complete&&empty.naturalWidth)blit(empty,centerX,cy+caseExit*70,cs,cs,alpha*(1-caseExit));
    const macroWidth=mobile?w*1.05:Math.min(640,w*.48),macroHeight=macroWidth*460/360;
    const macroX=w*(mobile?.5:.43),macroY=h*(mobile?.60:.55);
    const baseHeight=cs*projection.budCanvasHeight;
    const lh=baseHeight*(1-zoom*.35),rh=baseHeight+(macroHeight-baseHeight)*zoom;
    const lx=centerX+(projection.left.x-.5)*cs-zoom*cs*.14,ly=cy+(projection.left.y-.5)*cs;
    // Same camera, same frame and same center at the macro handoff.
    const startX=centerX+(projection.right.x-.5)*cs,startY=cy+(projection.right.y-.5)*cs;
    const rx=startX+(macroX-startX)*zoom,ry=startY+(macroY-startY)*zoom;
    left.draw(ctx,spinL*120,lx,ly,lh*projection.budCanvasAspect,lh,alpha*(1-part(t,8.98,9.25)),true);
    right.draw(ctx,spinR*120,rx,ry,rh*projection.budCanvasAspect,rh,alpha,true);

  }
  const warmup=setTimeout(()=>sources.warm(),500);
  resize();return{resize,update,prepare,dispose(){clearTimeout(warmup);sources.dispose();assembly.dispose();left.dispose();right.dispose();}};
}
