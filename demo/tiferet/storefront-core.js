export const CATEGORIES = [
  {id:'all',he:'כל העוגות',en:'All cakes'},
  {id:'bento',he:'עוגות בנטו',en:'Bento cakes'},
  {id:'custom',he:'עוגות מעוצבות',en:'Custom cakes'},
  {id:'kindergarten',he:'עוגות גן',en:'Kindergarten cakes'},
  {id:'tiered',he:'עוגות קומות',en:'Tiered cakes'},
  {id:'boxes',he:'מארזים',en:'Gift boxes'}
];
export const PRICE_TBD = 'מחיר לפי גודל ועיצוב';
// A price of 0 means it has not been set yet, so no amount is shown.
export const money = value => Number(value) > 0 ? `${Number(value).toLocaleString('he-IL')} ₪` : PRICE_TBD;
export const cleanText = (value,max=400) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max);
export function quantity(value){const n=Number(value);if(!Number.isInteger(n)||n<1||n>12)throw new Error('בחרו כמות בין 1 ל־12');return n;}
export function makeItem(product,values={}){
  const decoration=['pictured','custom'].includes(values.decoration)?values.decoration:'pictured';
  return {productId:product.id,quantity:quantity(values.quantity??1),decoration,
    glitter:product.glitterRequest===true&&values.glitter==='yes'?'yes':'no',
    inscription:cleanText(values.inscription,40),size:cleanText(values.size,80),flavor:cleanText(values.flavor,80),notes:cleanText(values.notes,400)};
}
export function restoreCart(raw,products){
  try{const saved=JSON.parse(raw);if(!Array.isArray(saved))return [];return saved.slice(0,30).flatMap(item=>{
    const p=products.find(p=>p.id===item?.productId);if(!p)return [];
    try{return [makeItem(p,item)];}catch{return [];}
  });}catch{return [];}
}
export function itemDetails(item){
  return [item.decoration==='custom'?'קישוטים: התאמה אישית':'קישוטים: כמו בתמונה',
    item.glitter==='yes'?'גליטר אכיל: מבוקש, בכפוף להתאמה':null,
    item.inscription?`כיתוב על העוגה: ${item.inscription}`:null,
    item.size?`גודל מבוקש: ${item.size}`:'גודל: בתיאום עם תפארת',
    item.flavor?`טעם מבוקש: ${item.flavor}`:'טעם: בתיאום עם תפארת',
    item.notes?`הערות: ${item.notes}`:null].filter(Boolean);
}
export function requestMessage(items,products,customer){
  if(!items.length)throw new Error('הוסיפו עוגה להזמנה');
  const name=cleanText(customer.name,80),phone=cleanText(customer.phone,24);
  if(!name||!/^\+?[\d\s()-]{9,24}$/.test(phone)||!/^\d{9,15}$/.test(phone.replace(/\D/g,'')))throw new Error('יש למלא שם ומספר טלפון תקין');
  const lines=['היי תפארת, אשמח לבדוק את בקשת ההזמנה הבאה:',`שם: ${name}`,`טלפון: ${phone}`];
  if(customer.date){if(!/^\d{4}-\d{2}-\d{2}$/.test(customer.date))throw new Error('תאריך לא תקין');const [y,m,d]=customer.date.split('-');lines.push(`תאריך מבוקש: ${d}.${m}.${y}`);}
  if(cleanText(customer.occasion,80))lines.push(`אירוע: ${cleanText(customer.occasion,80)}`);
  items.forEach((item,index)=>{const product=products.find(p=>p.id===item.productId);if(!product)throw new Error('העוגה אינה זמינה');
    const safe=makeItem(product,item);lines.push('',`${index+1}. ${product.name} | ${product.nameEn}`,`כמות: ${safe.quantity}`,...itemDetails(safe));});
  lines.push('','אשמח לאישור המחיר, העיצוב והזמינות לפני סגירת ההזמנה.');
  return lines.join('\n');
}
