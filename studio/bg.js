// הרקע החי של אפליקציית הניהול: שלוש גבעות של קווים כתומים דקים, כמו הגלים שבתחתית האתר,
// שמתנפחות לאט בתחתית המסך. רגוע: 30 פריימים בשנייה לכל היותר, עוצר כשחלון פתוח או כשהלשונית מוסתרת,
// ובלי תנועה בכלל למי שביקש פחות תנועה במכשיר.
(() => {
  const cv = document.querySelector('.bgfx canvas'), ctx = cv && cv.getContext && cv.getContext('2d');
  if (!ctx) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const SW = 1600, SB = 520;   // המרחב של הציור: רוחב וקו בסיס
  const HILLS = [ // x: פסגה, h: גובה, sp: מהירות, ph: מופע
    { x: 330, h: 380, sp: .21, ph: 0 },
    { x: 1250, h: 330, sp: .17, ph: 2.1 },
    { x: 800, h: 250, sp: .25, ph: 4.2 },
  ];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let W = 0, H = 0, N = 18, sx = 1, ox = 0, grad = null, t = 0, last = 0;

  const draw = () => {
    if (!W || !H) return;
    const sy = H / SB, step = 9 / sx, mid = (N - 1) / 2;
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    ctx.strokeStyle = grad;
    for (const h of HILLS) {
      // הגבעה זזה הצידה, נושמת למעלה ולמטה, וגל ארוך עובר לאורכה
      const cx = h.x + Math.sin(t * h.sp + h.ph) * 80;
      const hh0 = h.h * (0.9 + 0.1 * Math.sin(t * h.sp * 1.3 + h.ph * 1.7));
      const a1 = 420 * (1 + 0.12 * Math.sin(t * 0.3 + h.ph)), a2 = 260 * (1 + 0.15 * Math.sin(t * 0.26 + h.ph * 1.3));
      const path = i => {
        ctx.beginPath();
        const hh = hh0 * (1 - i * 0.03), dx = (i - mid) * 7 * (1 + 0.6 * Math.sin(t * 0.35 + h.ph + i * 0.08));
        const top = SB - hh, c = cx + dx;
        const segs = [[-120, SB, c - a1, SB, c - a2, top, c, top], [c, top, c + a2, top, c + a1, SB, SW + 120, SB]];
        let first = true;
        for (const [x0, y0, x1, y1, x2, y2, x3, y3] of segs) {
          const n = Math.max(12, Math.ceil(Math.abs(x3 - x0) / step));
          for (let k = first ? 0 : 1; k <= n; k++) {
            const u = k / n, v = 1 - u;
            const x = v * v * v * x0 + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * x3;
            let y = v * v * v * y0 + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * y3;
            const b = clamp((SB - y) / hh0, 0, 1);
            y -= Math.sin(x * 0.007 - t + h.ph + i * 0.05) * 14 * b + Math.sin(x * 0.0025 + t * 0.45 + h.ph) * 6 * (0.4 + 0.6 * b);
            const X = ox + x * sx, Y = H - (SB - y) * sy;
            if (first) { ctx.moveTo(X, Y); first = false; } else ctx.lineTo(X, Y);
          }
        }
      };
      path(mid);   // זוהר רך מתחת לקו האמצעי
      [[34, .05], [16, .07], [6, .1]].forEach(([lw, al]) => { ctx.lineWidth = lw; ctx.globalAlpha = al; ctx.stroke(); });
      ctx.lineWidth = 1.2;
      for (let i = 0; i < N; i++) {
        path(i);
        ctx.globalAlpha = 0.22 + 0.7 * (1 - Math.abs(i - mid) / (mid + 1));
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  };

  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sw = W < 700 ? W * 2.6 : Math.max(1600, W * 1.2);   // רחב מהמסך וממורכז; בטלפון פחות, כדי שגבעות שלמות ייראו
    sx = sw / SW; ox = (W - sw) / 2;
    N = W < 700 ? 13 : 18;
    grad = ctx.createLinearGradient(ox, 0, ox + sw, 0);
    grad.addColorStop(0, 'rgba(216,56,26,0)'); grad.addColorStop(.2, '#d8381a'); grad.addColorStop(.5, '#ff9a3c');
    grad.addColorStop(.8, '#f26906'); grad.addColorStop(1, 'rgba(216,56,26,0)');
    draw();
  };

  // כשחלון עריכה או אישור פתוח, הרקע מוסתר מאחוריו: לא מציירים
  const sheet = document.getElementById('sheet'), dlg = document.getElementById('dlg');
  const covered = () => (sheet && !sheet.hidden) || (dlg && !dlg.hidden);
  const loop = now => {
    requestAnimationFrame(loop);
    if (now - last < 33) return;
    const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    if (calm.matches || covered()) return;
    t += dt;
    draw();
  };
  size();
  addEventListener('resize', size);
  requestAnimationFrame(loop);
})();
