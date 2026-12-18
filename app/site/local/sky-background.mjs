// Display-only panorama: map lights, reflections and fog keep their own settings.
const KEY = 'aim-sky-background-v1';
const CHANGE = 'aim-sky-change';
const LINEAR_FILTER = 1006;

export function attachSkyBackground(scene, Texture, colorSpace, mapping, originalColor, options = {}) {
  const maxHeight = options.maxHeight > 0 ? Math.min(2048, Math.round(options.maxHeight)) : 1024;
  let texture = null, bitmap = null, pending = null, disposed = false;
  let ready = Promise.resolve(), settle = () => {};
  const selected = () => {
    try { return localStorage.getItem(KEY) !== 'original'; } catch { return true; }
  };
  function finish(source, isBitmap) {
    pending = null;
    if (disposed) {
      if (isBitmap) source?.close?.();
      settle();
      return;
    }
    bitmap = isBitmap ? source : null;
    texture = new Texture(source);
    texture.name = 'Autumn Field Pure Sky';
    texture.colorSpace = colorSpace;
    texture.mapping = mapping;
    texture.flipY = !isBitmap;
    texture.generateMipmaps = false;
    texture.minFilter = LINEAR_FILTER;
    texture.magFilter = LINEAR_FILTER;
    texture.needsUpdate = true;
    if (selected()) scene.background = texture;
    settle();
  }
  function loadFallback() {
    const image = pending = new Image();
    image.onload = () => finish(image, false);
    image.onerror = () => {
      pending = null;
      console.warn('Autumn Field sky could not load; using the original sky.');
      settle();
    };
    image.src = '/local/skies/autumn-field-puresky-4k.jpg';
  }
  function refresh() {
    if (disposed) return;
    scene.background = originalColor();
    if (!selected()) return;
    if (texture) { scene.background = texture; return; }
    if (pending) return;
    ready = new Promise(resolve => { settle = resolve; });
    if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
      const token = pending = {};
      fetch('/local/skies/autumn-field-puresky-4k.jpg')
        .then(r => { if (!r.ok) throw Error('Sky HTTP ' + r.status); return r.blob(); })
        .then(blob => createImageBitmap(blob, {
          resizeWidth: maxHeight * 2,
          resizeHeight: maxHeight,
          resizeQuality: 'high',
          imageOrientation: 'flipY',
          premultiplyAlpha: 'none'
        }))
        .then(bmp => {
          if (pending !== token) { bmp.close?.(); return; }
          finish(bmp, true);
        })
        .catch(() => {
          if (pending !== token || disposed) { settle(); return; }
          if (typeof Image === 'function') loadFallback();
          else {
            pending = null;
            console.warn('Autumn Field sky could not load; using the original sky.');
            settle();
          }
        });
      return;
    }
    loadFallback();
  }
  addEventListener(CHANGE, refresh);
  refresh();
  return {
    refresh,
    ready() { return selected() ? ready : Promise.resolve(); },
    dispose() {
      disposed = true;
      removeEventListener(CHANGE, refresh);
      if (pending && 'onload' in pending) pending.onload = pending.onerror = null;
      pending = null;
      settle();
      texture?.dispose();
      texture = null;
      bitmap?.close?.();
      bitmap = null;
    }
  };
}
