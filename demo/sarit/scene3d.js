/* DOM-attached dimensional rendering on every device.
   Keeping the artwork in the document avoids a fixed canvas drifting away
   from native touch scrolling and preserves the source image colors. */
import { mountCSS3D } from './scene-css3d.js?v=20261022-listening-7';

mountCSS3D().catch(() => {
  // The original product photographs remain usable if enhancement cannot load.
  document.documentElement.dataset.three = 'fallback';
  document.querySelectorAll('.three-scene[data-scene]').forEach(slot => {
    delete slot.dataset.ready;
    const stage = slot.querySelector('.css3d-stage');
    if (stage) stage.remove();
  });
});
