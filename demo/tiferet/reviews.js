(() => {
 const section=document.querySelector('.reviews-marquee');
 if(!section)return;
 section.querySelectorAll('.tifiz-review-group').forEach(group=>{
  const clone=group.cloneNode(true);clone.setAttribute('aria-hidden','true');clone.inert=true;group.after(clone);
 });
 section.classList.add('reviews-animated');
 const button=document.getElementById('reviews-pause');
 button.addEventListener('click',()=>{
  const paused=section.classList.toggle('reviews-paused');
  button.setAttribute('aria-pressed',String(paused));button.textContent=paused?'הפעלת התנועה':'עצירת התנועה';
 });
 if('IntersectionObserver' in window)new IntersectionObserver(entries=>{
  section.classList.toggle('reviews-outside',!entries[0].isIntersecting);
 }).observe(section);
 document.addEventListener('visibilitychange',()=>section.classList.toggle('reviews-hidden',document.hidden));
})();
