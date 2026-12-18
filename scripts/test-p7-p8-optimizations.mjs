import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
}

test('P7: anti-aliasing defaults to off on low GPU tier and respects saved preference', async () => {
  const aa = await import(pathToFileURL(path.join(ROOT, 'app/site/local/anti-aliasing.mjs')).href);
  assert.equal(aa.readAntiAliasing(makeStorage(), 'low'), 'off');
  assert.equal(aa.readAntiAliasing(makeStorage(), 'high'), 'smaa');
  assert.equal(aa.readAntiAliasing(makeStorage({ 'aim-anti-aliasing-v1': 'smaa' }), 'low'), 'smaa');
  assert.equal(aa.readAntiAliasing(makeStorage({ 'aim-anti-aliasing-v1': 'msaa' }), 'low'), 'msaa');
  assert.equal(aa.readAntiAliasing(makeStorage({ 'aim-anti-aliasing-v1': 'smaa', 'aim-potato-v1': 'on' }), 'high'), 'off');
});

test('P7: sky-background decodes resized equirectangular bitmap without mipmaps and closes on dispose', async () => {
  const sky = await import(pathToFileURL(path.join(ROOT, 'app/site/local/sky-background.mjs')).href);
  const origFetch = globalThis.fetch;
  const origCreateBitmap = globalThis.createImageBitmap;
  const origAdd = globalThis.addEventListener;
  const origRemove = globalThis.removeEventListener;
  const origLS = globalThis.localStorage;

  let bitmapOpts = null;
  let closed = false;
  let disposed = false;
  const fakeBmp = { width: 1024, height: 512, close() { closed = true; } };
  class FakeTex {
    constructor(img) { this.image = img; this.flipY = true; this.generateMipmaps = true; this.minFilter = 1008; this.magFilter = 1006; }
    dispose() { disposed = true; }
  }

  try {
    globalThis.localStorage = makeStorage();
    globalThis.addEventListener = () => {};
    globalThis.removeEventListener = () => {};
    globalThis.fetch = async () => ({ ok: true, blob: async () => new Blob([new Uint8Array(4)]) });
    globalThis.createImageBitmap = async (_blob, opts) => { bitmapOpts = opts; return fakeBmp; };

    const scene = { background: null };
    const handle = sky.attachSkyBackground(scene, FakeTex, 'srgb', 303, () => ({ color: 0 }), { maxHeight: 512 });
    await handle.ready();

    assert.equal(bitmapOpts.resizeWidth, 1024);
    assert.equal(bitmapOpts.resizeHeight, 512);
    assert.equal(bitmapOpts.imageOrientation, 'flipY');
    assert.equal(scene.background.image, fakeBmp);
    assert.equal(scene.background.generateMipmaps, false);
    assert.equal(scene.background.flipY, false);
    assert.equal(scene.background.minFilter, 1006);

    handle.dispose();
    assert.equal(disposed, true);
    assert.equal(closed, true);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.createImageBitmap = origCreateBitmap;
    globalThis.addEventListener = origAdd;
    globalThis.removeEventListener = origRemove;
    globalThis.localStorage = origLS;
  }
});

test('P7: training-arena-style uses 1 shadow DirectionalLight (1024 on low tier, 2048 on high tier)', async () => {
  const arena = await import(pathToFileURL(path.join(ROOT, 'app/site/local/training-arena-style.mjs')).href);
  const origThree = globalThis.__aimThree;
  const origTier = globalThis.__aimGpuTier;

  class FakeGroup {
    constructor() { this.children = []; }
    add(o) { this.children.push(o); }
    traverse(fn) { fn(this); for (const c of this.children) c.traverse?.(fn) ?? fn(c); }
  }
  class FakeHemi { constructor(a, b, i) { this.type = 'Hemi'; this.intensity = i; } }
  class FakeDir {
    constructor(c, i) {
      this.type = 'DirectionalLight';
      this.intensity = i;
      this.position = { set: (x, y, z) => { this.pos = [x, y, z]; } };
      this.shadow = {
        mapSize: { set: (w, h) => { this.shadowSize = [w, h]; } },
        camera: {},
        dispose() {},
      };
    }
  }
  try {
    globalThis.__aimThree = {
      Group: FakeGroup,
      HemisphereLight: FakeHemi,
      DirectionalLight: FakeDir,
      MeshStandardMaterial: class {},
      Vector4: class {},
      Vector2: class {},
    };
    const map = { traverse() {} };

    globalThis.__aimGpuTier = 'low';
    const sceneLow = { children: [], userData: {}, add(g) { this.children.push(g); }, remove() {} };
    arena.applyArenaStyle(map, sceneLow, 'aimrush1', { toneMapping: 0, toneMappingExposure: 1, shadowMap: {} });
    const dirLow = sceneLow.userData.approvedArenaRig.group.children.filter(c => c.type === 'DirectionalLight');
    assert.equal(dirLow.length, 1);
    assert.equal(dirLow[0].intensity, 2.2);
    assert.deepEqual(dirLow[0].shadowSize, [1024, 1024]);
    assert.equal(dirLow[0].shadow.radius, 4);

    globalThis.__aimGpuTier = 'high';
    const sceneHigh = { children: [], userData: {}, add(g) { this.children.push(g); }, remove() {} };
    arena.applyArenaStyle({ traverse() {} }, sceneHigh, 'aimrush1', { toneMapping: 0, toneMappingExposure: 1, shadowMap: {} });
    const dirHigh = sceneHigh.userData.approvedArenaRig.group.children.filter(c => c.type === 'DirectionalLight');
    assert.equal(dirHigh.length, 1);
    assert.deepEqual(dirHigh[0].shadowSize, [2048, 2048]);
  } finally {
    globalThis.__aimThree = origThree;
    globalThis.__aimGpuTier = origTier;
  }
});

test('P7: viewmodel-texture caps 4K/2K textures by GPU tier and closes bitmaps cleanly', async () => {
  const vt = await import(pathToFileURL(path.join(ROOT, 'app/site/local/viewmodel-texture.mjs')).href);
  const origCreate = globalThis.createImageBitmap;
  const origTier = globalThis.__aimGpuTier;

  try {
    let closedInitial = 0, closedResized = 0;
    globalThis.createImageBitmap = async (src, opts) => {
      if (opts?.resizeWidth) {
        return { width: opts.resizeWidth, height: opts.resizeHeight, close() { closedResized++; } };
      }
      return { width: 4096, height: 4096, close() { closedInitial++; } };
    };
    class FakeTex {
      constructor(img) { this.image = img; this._listeners = new Map(); }
      addEventListener(k, fn) { this._listeners.set(k, fn); }
      removeEventListener(k) { this._listeners.delete(k); }
      dispose() { this._listeners.get('dispose')?.(); }
    }

    globalThis.__aimGpuTier = 'low';
    const texLow = await vt.loadViewmodelTexture({
      fetchBytes: async () => new ArrayBuffer(8),
      fetchUrl: async () => { throw new Error('should not fallback'); },
      url: '/aim-viewmodel/damascus-karambit-basecolor.png',
      Texture: FakeTex,
      colorSpace: 'srgb',
      flipY: true,
      wrap: 1000,
      anisotropy: 16,
    });
    assert.equal(texLow.image.width, 1024);
    assert.equal(texLow.image.height, 1024);
    assert.equal(texLow.flipY, false);
    assert.equal(closedInitial, 1);
    texLow.dispose();
    assert.equal(closedResized, 1);

    globalThis.__aimGpuTier = 'high';
    const texHigh = await vt.loadViewmodelTexture({
      fetchBytes: async () => new ArrayBuffer(8),
      fetchUrl: async () => { throw new Error('should not fallback'); },
      url: '/aim-viewmodel/damascus-karambit-basecolor.png',
      Texture: FakeTex,
    });
    assert.equal(texHigh.image.width, 2048);
    assert.equal(texHigh.image.height, 2048);
    texHigh.dispose();
  } finally {
    globalThis.createImageBitmap = origCreate;
    globalThis.__aimGpuTier = origTier;
  }
});

test('P7: wall-spray creates no permanent background timer and caches map grid across round resets', async () => {
  const ws = await import(pathToFileURL(path.join(ROOT, 'app/site/aim-sprays/wall-spray.mjs')).href);
  const origSetTimeout = globalThis.setTimeout;
  const origFetch = globalThis.fetch;
  let timerCalls = 0;

  class V3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
    applyMatrix4() { return this; }
  }
  class M4 {
    clone() { return new M4(); }
    getMaxScaleOnAxis() { return 1; }
  }
  const T = {
    cQ: class {}, dZ: class {}, dp: class {}, bd: class {}, cN: class {},
    be: V3, c_: M4, bg: 'srgb',
  };

  try {
    globalThis.fetch = async () => ({ ok: false, status: 404 });
    globalThis.setTimeout = (fn, ms) => { timerCalls++; return origSetTimeout(fn, ms); };
    let running = false;
    const map = {
      traverse(fn) {
        fn({
          isMesh: true,
          isSkinnedMesh: false,
          isInstancedMesh: false,
          matrixWorld: new M4(),
          geometry: {
            attributes: { position: { array: new Float32Array([0,0,0, 1,0,0, 0,1,0]), itemSize: 3, count: 3, normalized: false } },
            index: null,
            boundingSphere: { center: new V3(), radius: 1 },
          },
        });
      },
    };
    const spray = ws.createWallSpray(T, { scene: { add() {} }, canvas: null, camera: null }, () => map, () => running);
    assert.equal(timerCalls, 0, 'wall-spray must NOT schedule a polling timer on init');

    spray.warm();
    assert.equal(timerCalls, 1, 'explicit warm schedules a single build slice');
    await new Promise(r => origSetTimeout(r, 40));
    assert.equal(spray.hasCachedGrid(map), true, 'map grid should be cached after build');

    const countAfterDone = timerCalls;
    spray.clear();
    spray.warm();
    assert.equal(timerCalls, countAfterDone, 'cached map grid must not schedule rebuilds after round reset');
    spray.dispose();
  } finally {
    globalThis.setTimeout = origSetTimeout;
    globalThis.fetch = origFetch;
  }
});

test('P8: recording-audio bypasses Proxy/setTimeout at rate===1 and scales when rate===0.5', async () => {
  const { createGameClock } = await import(pathToFileURL(path.join(ROOT, 'app/site/local/recording-clock.mjs')).href);
  const { wrapRecordingContext } = await import(pathToFileURL(path.join(ROOT, 'app/site/local/recording-audio.mjs')).href);

  const clock = createGameClock(() => 0);
  const started = [];
  let createdNodes = [];
  const rawCtx = {
    currentTime: 10,
    destination: { isDest: true },
    createBufferSource() {
      const n = {
        buffer: null,
        playbackRate: { value: 1, setValueAtTime(v) { this.value = v; }, cancelScheduledValues() {} },
        connect(d) { return d; },
        disconnect() {},
        addEventListener() {},
        start(when, offset, dur) { started.push({ when, offset, dur }); },
        stop() {},
      };
      createdNodes.push(n);
      return n;
    },
    close: async () => {},
  };

  const ctx = wrapRecordingContext(rawCtx, clock);
  const src1 = ctx.createBufferSource();
  // Fast path: returns the exact native node without Proxy wrapping
  assert.equal(src1, createdNodes[0], 'at rate===1 before slow-mo, createBufferSource must return native node');
  src1.start(10.5, 0.1, 0.2);
  assert.deepEqual(started[0], { when: 10.5, offset: 0.1, dur: 0.2 });

  // Switch to 0.5x slow motion: now nodes are proxied and playbackRate is scaled
  clock.setRate(0.5);
  const src2 = ctx.createBufferSource();
  assert.notEqual(src2, createdNodes[1], 'at rate===0.5, nodes should be wrapped for scaling');
  assert.equal(createdNodes[1].playbackRate.value, 0.5);

  // Switch back to 1.0x: future start uses native Web Audio start(when, offset, duration) without setTimeout
  clock.setRate(1);
  const src3 = ctx.createBufferSource();
  src3.start(11.2, 0.05, 0.3);
  assert.equal(started.length, 2);
  assert.ok(started[1].when > 10 && started[1].offset === 0.05 && started[1].dur === 0.3);

  await ctx.close();
});

test('P7/P8: bundle invariants, DoubleSide culling, checkShaderErrors, shader keys, equalpower, hot-path deletes, and bundle sync', () => {
  const pairs = ['BiMsX6Xn.js', 'CnrSARj_.js', 'DXHU7cEs.js', 'OkAdunfX.js'];
  for (const name of pairs) {
    const a = fs.readFileSync(path.join(ROOT, 'app/site/_assets/r20261021-1/next/js', name), 'utf8');
    const b = fs.readFileSync(path.join(ROOT, 'app/site/next/js', name), 'utf8');
    assert.equal(a, b, `${name} must stay synced between _assets and next/js`);
  }

  const B = fs.readFileSync(path.join(ROOT, 'app/site/_assets/r20261021-1/next/js/BiMsX6Xn.js'), 'utf8');
  const C = fs.readFileSync(path.join(ROOT, 'app/site/_assets/r20261021-1/next/js/CnrSARj_.js'), 'utf8');
  const O = fs.readFileSync(path.join(ROOT, 'app/site/_assets/r20261021-1/next/js/OkAdunfX.js'), 'utf8');
  const devRt = fs.readFileSync(path.join(ROOT, 'app/site/aim-ads/reflex/device-runtime.mjs'), 'utf8');
  const glowRt = fs.readFileSync(path.join(ROOT, 'app/site/aim-ads/reflex/glow-runtime.mjs'), 'utf8');
  const kog = fs.readFileSync(path.join(ROOT, 'app/site/aim-viewmodel/kogitsune-sim.mjs'), 'utf8');
  const hit = fs.readFileSync(path.join(ROOT, 'app/hit-sound.js'), 'utf8');
  const ccAudio = fs.readFileSync(path.join(ROOT, 'app/site/local/copycat-audio.mjs'), 'utf8');

  // P7 checks
  assert.ok(B.includes('c.debug.checkShaderErrors=!!globalThis.__aimDebugShaders'), 'checkShaderErrors must default off');
  assert.ok(!B.includes('n.name==="map:rook"&&!s.transparent'), 'nU must not restrict backface culling to map:rook');
  assert.ok(B.includes('s.side!==Fn&&!s.transparent'), 'nU must preserve glTF DoubleSide and cull opaque FrontSide');
  assert.ok(devRt.includes("customProgramCacheKey']=()=>'reddot:tritium:v1'"), 'device-runtime tritium needs customProgramCacheKey');
  assert.ok(glowRt.includes('compileAsync(x.tone.scene,x.quadCam)'), 'glow-runtime must precompile tone shader');
  assert.ok(kog.includes('MAX_STEPS = 120'), 'kogitsune MAX_STEPS must be capped');
  assert.ok(O.includes('await __aimFinisher.prewarm?.(r.renderer,r.camera)'), 'OkAdunfX must prewarm ayakashi finisher');

  // P8 checks
  assert.ok(hit.includes('source.onended'), 'hit-sound must disconnect nodes on ended');
  assert.ok(!O.includes('panningModel="HRTF"'), 'OkAdunfX must use equalpower instead of HRTF');
  assert.ok(!ccAudio.includes("panningModel = 'HRTF'"), 'copycat-audio must use equalpower instead of HRTF');
  assert.ok(!C.includes('Object.fromEntries(Object.entries(A).map'), 'cB must avoid Object.fromEntries/entries allocations');
  assert.ok(C.includes('__aimDeadSnap=new WeakMap'), 'snapshot must cache immutable dead actor snapshots');
  assert.ok(C.includes('if((U&127)===0&&iA.length>24)'), 'step() must compact expired non-respawning actors');
  assert.ok(C.includes('h.__aimExpiredAt=U,h.expiredTick=-1'), 'expired actors must retain __aimExpiredAt for compaction grace window');
  assert.ok(C.includes('const __dt=__o.killedTick??__o.__aimExpiredAt;if(__dt===void 0||__dt<0||U-__dt<=384)'), 'compaction must honor 384-tick grace window for expired actors');
  assert.ok(!C.includes('delete h.__aimHold') && !C.includes('delete h.moving') && !C.includes('delete h.running') && !C.includes('delete h.leaveAt') && !C.includes('delete z.leaveAt'), 'hot-path actor deletes must be removed');
  assert.ok(!B.includes('for(const i of Object.keys(t))delete t[i]'), 'jN must not delete all keys on recycled actors');
  assert.ok(!B.includes('delete n.tagId') && !B.includes('delete r.px'), 'BiMsX6Xn hot-path deletes must be removed');

  // P7 GPU tier worker->page sync & video-settings parity checks
  const wge = fs.readFileSync(path.join(ROOT, 'app/site/local/worker-game-entry.mjs'), 'utf8');
  const tgb = fs.readFileSync(path.join(ROOT, 'app/site/local/threaded-game-bridge.mjs'), 'utf8');
  const vs = fs.readFileSync(path.join(ROOT, 'app/video-settings.js'), 'utf8');
  assert.ok(wge.includes("method:'onWorkerGpuTier'"), 'worker-game-entry must publish GPU tier to page');
  assert.ok(tgb.includes("m.method==='onWorkerGpuTier'") && tgb.includes('aim-gpu-tier-change'), 'threaded-game-bridge must sync window.__aimGpuTier and dispatch change event');
  assert.ok(vs.includes('function detectGpuTier()') && vs.includes('aim-gpu-tier-change'), 'video-settings must detect GPU tier before first round and react to worker updates');
});
