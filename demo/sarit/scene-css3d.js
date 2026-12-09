/* DOM-attached dimensional rendering, shared by desktop and mobile.
   Original artwork is cropped by CSS; source colors and faces are preserved.
   site.js owns the only animation frame. This renderer writes transforms
   synchronously from its supplied progress and cached scene dimensions. */
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
const artwork = {
  hagiga: { url: new URL('./assets/hagiga.webp', import.meta.url).href, width: 1592, height: 996, x: 141, y: 107, size: 780, title: 'חגיגה' },
  cinderella: { url: new URL('./assets/cinderella.webp', import.meta.url).href, width: 669, height: 457, x: 64, y: 49, size: 358, title: 'כמו סינדרלה' }
};
let mounted;

// Tighter presentation frames make the actual jackets and discs more prominent.
// These envelopes include the complete scroll/pointer excursion, not only the
// opening pose. Width remains the hard limit on narrow phone compositions.
const sceneFrames = {
  hero: { width: 680, height: 550, offsetX: -34, offsetY: 10 },
  hagiga: { width: 625, height: 420, offsetX: -23, offsetY: 0 },
  cinderella: { width: 570, height: 400, offsetX: -26, offsetY: 0 },
  finale: { width: 560, height: 402, offsetX: -13, offsetY: 0 }
};

// All dimensions are model pixels, with the jacket measuring 300 × 300.
// This deterministic pose function also makes reverse scrolling exact.
export function computeCSS3DPose(name, values = {}) {
  const p = clamp(values.progress ?? 0);
  const motion = values.motion !== false;
  const px = motion ? clamp(values.pointerX ?? 0, -1, 1) : 0;
  const py = motion ? clamp(values.pointerY ?? 0, -1, 1) : 0;
  const turn = motion ? p : 0.48;
  const inspect = clamp(values.inspectTurn ?? 0);
  const disc = (x, y, z, spin, ry = 0) => ({ x, y, z, spin, ry });
  let extraction = 0;
  let assemblies;
  if (name === 'hero') {
    assemblies = [
      { album: 'hagiga', x: -103 - turn * 10, y: 79 - turn * 12, z: 66, rx: -7 + py * 4, ry: -21 + turn * 12 + px * 7, rz: -10 + turn * 7, scale: 0.96,
        discs: [disc(111 + turn * 27, -6, -15, motion ? p * 180 : 22), disc(150 + turn * 24, -24, -25, motion ? -p * 160 + 14 : -17)] },
      { album: 'cinderella', x: 105 + turn * 9, y: -111 + turn * 9, z: -58, rx: 6 - py * 3, ry: 20 + px * 7, rz: 12 - turn * 6, scale: 0.88,
        discs: [disc(128 + turn * 24, -4, -11, motion ? -p * 160 : -13)] }
    ];
  } else if (name === 'hagiga') {
    extraction = motion ? smooth((p - 0.08) / 0.79) : 0.82;
    assemblies = [{ album: 'hagiga', x: -109 + extraction * 8, y: 11, z: 34, rx: -7 + py * 3, ry: -23 + extraction * 35 + px * 6, rz: -7 + extraction * 10, scale: 1,
      discs: [disc(37 + extraction * 169, -5 - extraction * 12, -16, motion ? p * 540 : 12, extraction * 2),
        disc(50 + extraction * 218, -7 - extraction * 46, -29, motion ? -p * 450 : -22, -extraction * 3)] }];
  } else if (name === 'cinderella') {
    extraction = turn;
    assemblies = [{ album: 'cinderella', x: -67, y: 5, z: 32, rx: -5 + py * 3, ry: 20 - turn * 31 + px * 6, rz: -6 + turn * 9, scale: 1,
      discs: [disc(156 + turn * 49, -6 - turn * 9, -12, motion ? p * 420 : 17)] }];
  } else {
    assemblies = ['hagiga', 'cinderella'].map(album => ({ album, hidden: album !== (values.album || 'hagiga'), x: -87, y: 0, z: 18,
      rx: -5, ry: -14 + (inspect - 0.5) * 8 + px * 4, rz: -5, scale: 1,
      // The listening-room stylesheet spins only these records continuously.
      discs: [disc(216, -6, -12, inspect * 360)] }));
  }
  return { assemblies, extraction, inspect, loopTurn: -5 + turn * 14 };
}

function element(className, parent, tag = 'div') {
  const node = document.createElement(tag);
  node.className = className;
  if (parent) parent.append(node);
  return node;
}

function makeLabel(parent, album, side) {
  const label = element('css3d-label', parent);
  label.dir = 'rtl';
  const artist = element('css3d-label-artist', label, 'span');
  artist.textContent = 'שרית חדד';
  const title = element('css3d-label-title', label, 'span');
  title.textContent = artwork[album].title;
  const latin = element('css3d-label-latin', label, 'span');
  latin.textContent = 'SARIT HADAD';
  const marking = element('css3d-label-side', label, 'span');
  marking.textContent = side;
}

function makeDisc(parent, album, side) {
  const record = element('css3d-record', parent);
  record.dataset.record = side;
  // Radial grooves are rotationally symmetric. Keep this fine texture stable
  // and turn only the asymmetric label to avoid sampling shimmer on phones.
  const face = element('css3d-disc-face', record);
  element('css3d-runout', face);
  const spin = element('css3d-record-spin', record);
  makeLabel(spin, album, side);
  element('css3d-spindle', record);
  // Reflections stay aligned with the studio light while the label turns.
  element('css3d-disc-glint', record);
  return { node: record, spin };
}

function makeAssembly(parent, album, count) {
  const assembly = element(`css3d-assembly css3d-${album}`, parent);
  assembly.dataset.album = album;
  assembly.style.setProperty('--jacket-depth', count === 2 ? '14px' : '9px');
  const jacket = element('css3d-jacket', assembly);
  element('css3d-jacket-shadow', jacket);
  const front = element('css3d-jacket-face css3d-jacket-front', jacket);
  const image = element('css3d-cover-image', front, 'img');
  const crop = artwork[album];
  image.src = crop.url;
  image.alt = '';
  image.draggable = false;
  image.width = crop.width;
  image.height = crop.height;
  Object.assign(image.style, {
    width: `${crop.width / crop.size * 100}%`, height: `${crop.height / crop.size * 100}%`,
    left: `${-crop.x / crop.size * 100}%`, top: `${-crop.y / crop.size * 100}%`
  });
  element('css3d-jacket-face css3d-jacket-back', jacket);
  for (const side of ['left', 'right', 'top', 'bottom']) element(`css3d-jacket-edge css3d-jacket-${side}`, jacket);
  const spine = element('css3d-spine-type', jacket);
  spine.textContent = `שרית חדד · ${crop.title}`;
  const discs = [];
  for (let i = 0; i < count; i++) {
    const disc = makeDisc(assembly, album, i === 0 ? 'A' : 'C');
    disc.node.style.zIndex = String(3 - i);
    discs.push(disc);
  }
  return { node: assembly, jacket, album, discs };
}

function makeLoops(world, gold) {
  const group = element('css3d-loops' + (gold ? ' css3d-loops-gold' : ''), world);
  const tones = gold ? ['#705311', '#95751e', '#b0922d', '#cfb44c', '#efcf74', '#c4a046'] : ['#47151c', '#6f202a', '#922e39', '#bd4852', '#e78979', '#ac3541'];
  for (let ring = 0; ring < 2; ring++) {
    const oval = element(`css3d-loop css3d-loop-${ring + 1}`, group);
    for (let layer = 0; layer < tones.length; layer++) {
      const plane = element('css3d-loop-plane', oval);
      plane.style.borderColor = tones[layer];
      plane.style.transform = `translateZ(${layer * 1.8}px)`;
    }
  }
  return group;
}

function makeScene(slot) {
  const stage = element('css3d-stage', slot);
  stage.setAttribute('aria-hidden', 'true');
  stage.style.visibility = 'hidden';
  const world = element('css3d-world', stage);
  element('css3d-ground-shadow', world);
  const name = slot.dataset.scene;
  let loops;
  if (name === 'hagiga' || name === 'cinderella') loops = makeLoops(world, name === 'cinderella');
  const assemblies = name === 'hero'
    ? [makeAssembly(world, 'hagiga', 2), makeAssembly(world, 'cinderella', 1)]
    : name === 'finale'
      ? [makeAssembly(world, 'hagiga', 1), makeAssembly(world, 'cinderella', 1)]
      : [makeAssembly(world, name, name === 'hagiga' ? 2 : 1)];
  const host = slot.closest('[data-motion-section]') || slot;
  return { slot, name, stage, world, loops, assemblies, host,
    progressKey: host.dataset.motionSection || name,
    progress: 0, painted: false, visible: true, fit: 0, signature: '' };

}

function loadStyles() {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector('link[data-sarit-css3d]');
    if (existing?.sheet) { resolve(); return; }
    const link = existing || document.createElement('link');
    link.rel = 'stylesheet';
    if (!existing) link.href = new URL('./scene-css3d.css?v=20261022-listening-5', import.meta.url).href;
    link.dataset.saritCss3d = 'true';
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', reject, { once: true });
    if (!existing) document.head.append(link);
  });
}

function decodeArtwork(url) {
  const image = new Image();
  image.src = url;
  if (image.decode) return image.decode();
  return new Promise((resolve, reject) => {
    if (image.complete && image.naturalWidth) { resolve(); return; }
    image.onload = resolve;
    image.onerror = reject;
  });
}

export async function mountCSS3D({ initialState = {} } = {}) {
  if (mounted) return mounted;
  if (!CSS.supports('transform-style', 'preserve-3d')) throw new Error('CSS 3D unavailable');
  await Promise.all([loadStyles(), ...Object.values(artwork).map(asset => decodeArtwork(asset.url)), document.fonts?.ready]);
  const root = document.documentElement;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const state = { motion: true, pointerX: 0, pointerY: 0, inspectTurn: 0, album: 'hagiga', ...initialState, progress: { ...initialState.progress } };
  const scenes = [...document.querySelectorAll('.three-scene[data-scene]')].map(makeScene);
  // Decode the actual DOM images before the fallback and composition swap.
  await Promise.all(scenes.flatMap(scene => [...scene.stage.querySelectorAll('img')]).map(image => image.decode?.()));
  let renderCount = 0;
  const motionEnabled = () => state.motion && root.dataset.motion !== 'off' && !media.matches;
  const invalidate = () => dispatchEvent(new CustomEvent('sarit:invalidate'));
  const setStyle = (node, property, value) => {
    if (node.style[property] !== value) node.style[property] = value;
  };
  const setData = (node, property, value) => {
    if (node.dataset[property] !== value) node.dataset[property] = value;
  };
  const fixed = value => (+value.toFixed(5)).toString();

  function cacheSize(scene, width, height) {
    const frame = sceneFrames[scene.name];
    const fit = Math.min(width * 0.98 / frame.width, height * 0.96 / frame.height);
    if (fit === scene.fit) return false;
    scene.fit = fit;
    return true;
  }

  // Layout reads happen once at mounting and subsequently in resize callbacks,
  // never in the animation update. Native scrolling moves the scene with its DOM.
  scenes.forEach(scene => {
    const rect = scene.slot.getBoundingClientRect();
    cacheSize(scene, rect.width, rect.height);
    scene.visible = rect.bottom > -180 && rect.top < innerHeight + 180;
    scene.assemblies.forEach(assembly => {
      assembly.node.style.zIndex = assembly.album === 'hagiga' ? '3' : '2';
    });
  });

  function update(values = {}) {
    if (typeof values.motion === 'boolean') state.motion = values.motion;
    if (typeof values.pointerX === 'number') state.pointerX = clamp(values.pointerX, -1, 1);
    if (typeof values.pointerY === 'number') state.pointerY = clamp(values.pointerY, -1, 1);
    if (typeof values.inspectTurn === 'number') state.inspectTurn = clamp(values.inspectTurn);
    if (values.progress) Object.keys(values.progress).forEach(key => {
      if (typeof values.progress[key] === 'number') state.progress[key] = clamp(values.progress[key]);
    });
    render();
  }

  function selectAlbum(album) {
    if (album !== 'hagiga' && album !== 'cinderella') return;
    state.album = album;
    // Listening scenes each retain their own album; no shared album switch.
    invalidate();
  }

  function render() {
    if (document.hidden) return;
    const motion = motionEnabled();
    const inspect = state.inspectTurn;
    let changed = false;
    for (const scene of scenes) {
      if (scene.fit <= 0 || (scene.painted && !scene.visible)) continue;
      const progress = state.progress[scene.progressKey] || 0;
      const album = scene.slot.dataset.album || state.album;
      const signature = [motion, fixed(progress), fixed(state.pointerX), fixed(state.pointerY),
        scene.name === 'finale' ? fixed(inspect) + album : '', fixed(scene.fit)].join('|');
      if (signature === scene.signature && scene.painted) continue;
      const pose = computeCSS3DPose(scene.name, { ...state, album, motion, progress, inspectTurn: inspect });
      setStyle(scene.world, 'transform', `scale(${fixed(scene.fit)})`);
      const frame = sceneFrames[scene.name];
      setStyle(scene.world, 'marginLeft', `${fixed(frame.offsetX * scene.fit)}px`);
      setStyle(scene.world, 'marginTop', `${fixed(frame.offsetY * scene.fit)}px`);
      if (scene.loops) setStyle(scene.loops, 'transform', `rotateZ(${fixed(pose.loopTurn)}deg)`);
      pose.assemblies.forEach((value, index) => {
        const assembly = scene.assemblies[index];
        setStyle(assembly.node, 'display', value.hidden ? 'none' : '');
        // Flat object stacking is intentional. Perspective belongs to each
        // jacket and disc; no scene-wide preserve-3d depth sorting is needed.
        const depthScale = 1080 / (1080 - value.z);
        setStyle(assembly.node, 'transform', `translate(${fixed(value.x)}px,${fixed(value.y)}px) rotate(${fixed(value.rz)}deg) scale(${fixed(value.scale * depthScale)})`);
        setStyle(assembly.jacket, 'transform', `perspective(1000px) rotateX(${fixed(value.rx)}deg) rotateY(${fixed(value.ry)}deg)`);
        const rx = value.rx * Math.PI / 180;
        const ry = value.ry * Math.PI / 180;
        value.discs.forEach((disc, discIndex) => {
          const record = assembly.discs[discIndex];
          const x = Math.cos(ry) * disc.x + Math.sin(ry) * disc.z;
          const rotatedZ = -Math.sin(ry) * disc.x + Math.cos(ry) * disc.z;
          const y = Math.cos(rx) * disc.y - Math.sin(rx) * rotatedZ;
          setStyle(record.node, 'transform', `translate(${fixed(x)}px,${fixed(y)}px) perspective(1000px) rotateX(${fixed(value.rx)}deg) rotateY(${fixed(value.ry + disc.ry)}deg)`);
          setStyle(record.spin, 'transform', `rotateZ(${fixed(disc.spin)}deg)`);
          setData(record.node, 'spin', disc.spin.toFixed(3));
        });
      });
      scene.progress = progress;
      scene.signature = signature;
      setData(scene.slot, 'scVerifyState', JSON.stringify({ renderer: 'css', fit: +scene.fit.toFixed(5), p: +progress.toFixed(5), motion, album,
        inspect: +inspect.toFixed(5), extraction: +pose.extraction.toFixed(5),
        covers: pose.assemblies.filter(value => !value.hidden).map(value => ({ album: value.album, x: value.x, y: value.y, z: value.z,
          rx: value.rx, ry: value.ry, rz: value.rz, discs: value.discs.map(disc => ({ x: disc.x, y: disc.y, z: disc.z, spin: disc.spin })) })) }));
      if (!scene.painted) {
        // All cover images are decoded. Swap in this same frame so the original
        // photograph never flashes behind a second, differently angled model.
        scene.stage.style.visibility = 'visible';
        scene.slot.dataset.renderer = 'css';
        scene.slot.dataset.ready = 'true';
        scene.painted = true;
      }
      changed = true;
    }
    if (changed) renderCount++;
  }

  if ('ResizeObserver' in window) {
    const resize = new ResizeObserver(entries => {
      let changed = false;
      for (const entry of entries) {
        const scene = scenes.find(item => item.slot === entry.target);
        if (scene) changed = cacheSize(scene, entry.contentRect.width, entry.contentRect.height) || changed;
      }
      if (changed) invalidate();
    });
    scenes.forEach(scene => resize.observe(scene.slot));
  } else {
    addEventListener('resize', () => {
      scenes.forEach(scene => { const rect = scene.slot.getBoundingClientRect(); cacheSize(scene, rect.width, rect.height); });
      invalidate();
    }, { passive: true });
  }
  if ('IntersectionObserver' in window) {
    const intersection = new IntersectionObserver(entries => {
      let changed = false;
      for (const entry of entries) {
        const scene = scenes.find(item => item.slot === entry.target);
        if (scene && scene.visible !== entry.isIntersecting) {
          scene.visible = entry.isIntersecting;
          changed = true;
        }
      }
      if (changed) invalidate();
    }, { rootMargin: '180px' });
    scenes.forEach(scene => intersection.observe(scene.slot));
  }
  addEventListener('pageshow', invalidate);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) invalidate(); });
  media.addEventListener('change', invalidate);
  mounted = Object.freeze({ update, selectAlbum, getState: () => ({ available: true, renderer: 'css', motion: motionEnabled(), album: state.album, renderCount,
    scenes: scenes.map(scene => ({ name: scene.name, ready: scene.slot.dataset.ready === 'true', progress: scene.progress })) }) });
  window.Sarit3D = mounted;
  root.dataset.three = 'css';
  dispatchEvent(new CustomEvent('sarit:ready', { detail: { renderer: 'css' } }));
  invalidate();
  return mounted;
}
