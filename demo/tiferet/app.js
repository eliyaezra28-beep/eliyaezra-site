const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
document.documentElement.classList.add('has-js');
$('#inquiry').addEventListener('submit',e=>{e.preventDefault();const name=$('#name').value.trim(),occasion=$('#occasion').value,date=$('#date').value,idea=$('#idea').value.trim();let text='היי תפארת'+(name?', אני '+name:'')+'. אשמח לתכנן עוגה ל'+occasion+'.';if(date){const [y,m,d]=date.split('-');text+=' התאריך: '+d+'.'+m+'.'+y+'.'}if(idea)text+=' הרעיון שלי: '+idea;location.href='https://wa.me/972559613623?text='+encodeURIComponent(text)});
$('#inquiry button[type=submit]').disabled=false;
{const now=new Date();$('#date').min=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');}
// Keep Reel viewing inside the page; load Instagram only when requested.
(() => {
 const player=document.getElementById('reel-player');
 const mount=document.getElementById('reel-embed');
 const original=document.getElementById('reel-original');
 let opener=null,loading=null;
 function loadInstagram(){
  if(window.instgrm?.Embeds)return Promise.resolve();
  if(!loading)loading=new Promise((resolve,reject)=>{
   const script=document.createElement('script');script.src='https://www.instagram.com/embed.js';script.async=true;
   script.onload=resolve;script.onerror=()=>{script.remove();loading=null;reject(new Error('Embed unavailable'))};document.head.append(script);
  });
  return loading;
 }
 document.querySelectorAll('.reel').forEach(link=>{
  link.setAttribute('aria-haspopup','dialog');
  link.addEventListener('click',async event=>{
   if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
   event.preventDefault();opener=link;
   const shortcode=new URL(link.href).pathname.split('/').filter(Boolean).pop();
   const url='https://www.instagram.com/reel/'+shortcode+'/';
   const block=document.createElement('blockquote');block.className='instagram-media';
   block.dataset.instgrmPermalink=url;block.dataset.instgrmVersion='14';
   const fallback=document.createElement('a');fallback.href=url;fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.textContent='צפייה בסרטון באינסטגרם';block.append(fallback);
   mount.replaceChildren(block);original.href=url;player.showModal();
   try{await loadInstagram();if(player.open)window.instgrm?.Embeds.process()}catch{fallback.textContent='הנגן לא נטען. אפשר לצפות בסרטון באינסטגרם';}
  });
 });
 document.getElementById('reel-player-close').addEventListener('click',()=>player.close());
 player.addEventListener('click',event=>{if(event.target===player){const r=player.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)player.close()}});
 player.addEventListener('close',()=>{mount.replaceChildren();opener?.focus()});
})();

