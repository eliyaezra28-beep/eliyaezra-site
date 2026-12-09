// One time-based playhead for products, typography and transitions.
export const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
export const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
export const part=(t,a,b)=>smooth((t-a)/(b-a));
export function advance(current,target,elapsedMs){
  const dt=clamp(elapsedMs,0,50)/1000;
  const difference=target-current;
  if(Math.abs(difference)<.0005)return target;
  const step=difference*(1-Math.exp(-dt/.085));
  return current+clamp(step,-4.8*dt,4.8*dt);
}
// More room for the hinge, extraction and full turn, without changing the story.
const score=[[0,0],[2.9,2.9],[5.6,5.6],[6.25,6.25],[6.85,7.05],[7.8,8.3],[8.98,10.1],[9.62,11.05],[12.1,13.5],[14,15.6]];
export const SCROLL_LENGTH=score.at(-1)[1];
export function toScroll(t){return remap(t,0,1);}
export function fromScroll(s){return remap(s,1,0);}
function remap(value,from,to){
  value=clamp(value,score[0][from],score.at(-1)[from]);
  for(let i=1;i<score.length;i++)if(value<=score[i][from]){
    const a=score[i-1],b=score[i],p=(value-a[from])/(b[from]-a[from]);
    return a[to]+p*(b[to]-a[to]);
  }
  return score.at(-1)[to];
}

// The return is a forward scene, not a reverse playback of the whole story.
export const LOOP_START=12.1,LOOP_END=14;
export function loopState(t){return {out:1-part(t,12.2,13.05),incoming:part(t,12.65,13.8)};}
export function shouldWrap(rendered,target){return rendered>=LOOP_END-.0005&&target>=LOOP_END-.0005;}
