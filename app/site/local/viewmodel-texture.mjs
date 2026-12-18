// Viewmodel texture loader with off-main-thread ImageBitmap decode and GPU-tier resolution cap.
// Prevents 4K/2K skin PNGs (e.g. damascus-karambit 4096x4096 = ~256 MB) from exhausting 512 MB iGPU VRAM.
import { readPotato } from './potato.mjs';

export function viewmodelMaxTextureSize(tier = globalThis.__aimGpuTier ?? null, storage = globalThis.localStorage) {
  const override = globalThis.__aimMaxViewmodelTexture;
  if (typeof override === 'number' && Number.isFinite(override) && override >= 256) return Math.round(override);
  return tier === 'low' || readPotato(storage) ? 1024 : 2048;
}

export async function loadViewmodelTexture({
  loader,
  fetchBytes,
  fetchUrl,
  url,
  Texture,
  colorSpace = '',
  flipY = false,
  wrap = 1000,
  anisotropy = 1
}) {
  const fallback = () => fetchUrl(url).then(({ url: blobUrl, revoke }) => new Promise((resolve, reject) => {
    loader.load(blobUrl, tex => {
      revoke();
      tex.colorSpace = colorSpace;
      tex.flipY = flipY;
      tex.wrapS = wrap;
      tex.wrapT = wrap;
      if (anisotropy > 1) tex.anisotropy = anisotropy;
      resolve(tex);
    }, undefined, err => {
      revoke();
      reject(err);
    });
  }));

  if (typeof createImageBitmap !== 'function' || typeof Blob !== 'function' || typeof Texture !== 'function') {
    return fallback();
  }

  try {
    const bytes = await fetchBytes(url);
    const blob = new Blob([bytes]);
    let bitmap = await createImageBitmap(blob, {
      imageOrientation: flipY ? 'flipY' : 'from-image',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none'
    });
    const maxDim = viewmodelMaxTextureSize();
    const peak = Math.max(bitmap.width, bitmap.height);
    if (peak > maxDim) {
      const scale = maxDim / peak;
      const resizeWidth = Math.max(1, Math.round(bitmap.width * scale));
      const resizeHeight = Math.max(1, Math.round(bitmap.height * scale));
      try {
        const resized = await createImageBitmap(bitmap, {
          resizeWidth,
          resizeHeight,
          resizeQuality: 'high'
        });
        bitmap.close?.();
        bitmap = resized;
      } catch {}
    }
    const tex = new Texture(bitmap);
    tex.colorSpace = colorSpace;
    tex.flipY = false;
    tex.wrapS = wrap;
    tex.wrapT = wrap;
    if (anisotropy > 1) tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    const onDispose = () => {
      tex.removeEventListener?.('dispose', onDispose);
      bitmap?.close?.();
      bitmap = null;
    };
    tex.addEventListener?.('dispose', onDispose);
    return tex;
  } catch {
    return fallback();
  }
}
