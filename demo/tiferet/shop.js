// Product photography stays within the selected cake's own image set.
const productThumbs=[...document.querySelectorAll('.product-thumb')];
productThumbs.forEach(button=>button.addEventListener('click',()=>{const main=document.getElementById('product-main-image');main.src=button.dataset.mainImage;main.alt=button.dataset.mainAlt;document.getElementById('product-image-link').href=button.dataset.mainImage;productThumbs.forEach(b=>{b.classList.toggle('selected',b===button);b.setAttribute('aria-pressed',String(b===button))})}));
const orderForm=document.getElementById('cake-order-form');
if(orderForm){
 const choice=document.getElementById('cake-choice'),date=document.getElementById('order-date');
 const params=new URLSearchParams(location.search);const requested=params.get('cake');
 if(requested&&[...choice.options].some(o=>o.value===requested))choice.value=requested;
 function updateCake(){const selected=choice.selectedOptions[0];document.getElementById('summary-image').src=selected.dataset.image;document.getElementById('summary-image').alt=selected.textContent;document.getElementById('summary-name').textContent=selected.textContent;document.getElementById('summary-price').textContent=selected.dataset.price;for(const id of ['summary-link','summary-details'])document.getElementById(id).href='cakes/'+selected.value+'/'}
 choice.addEventListener('change',updateCake);updateCake();
 const now=new Date();date.min=String(now.getFullYear())+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
 orderForm.addEventListener('submit',event=>{
  event.preventDefault();if(!orderForm.reportValidity())return;
  const value=id=>document.getElementById(id).value.trim();
  const [year,month,day]=date.value.split('-');
  const lines=['היי תפארת, אשמח לבדוק הזמנה של '+choice.selectedOptions[0].textContent+'.','שם: '+value('customer-name'),'טלפון: '+value('customer-phone'),'אירוע: '+value('order-occasion'),'תאריך מבוקש: '+day+'.'+month+'.'+year,'כמות: '+value('order-quantity')];
  if(value('order-guests'))lines.push('מספר אנשים משוער: '+value('order-guests'));
  if(value('order-flavor'))lines.push('טעם מועדף לבדיקה: '+value('order-flavor'));
  if(value('order-notes'))lines.push('התאמות ופרטים נוספים: '+value('order-notes'));
  lines.push('מחיר ומועד לאישור מולך.');
  location.href='https://wa.me/972559613623?text='+encodeURIComponent(lines.join('\n'));
 });
 orderForm.querySelector('button[type="submit"]').disabled=false;
}
