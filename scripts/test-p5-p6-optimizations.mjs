import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');

function walkJs(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkJs(p, out);
    else if (/\.(m?js)$/.test(e.name)) out.push(p);
  }
  return out;
}

test('P6: zero files under app/site/ import vendored Three.js r186', () => {
  const offenders = walkJs(path.join(ROOT, 'app/site'))
    .filter(f => !f.endsWith(path.join('local', 'three.mjs')))
    .filter(f => fs.readFileSync(f, 'utf8').includes('/studio/vendor/three.module.js'));
  assert.deepEqual(offenders, []);
});

test('P6: pearl-batching clears pearlRawPixels after building DataArrayTexture and via clearPearlRawPixels', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'app/site/aim-maps/pearl-batching.mjs')).href);
  class FakeSource { constructor(d) { this.data = d; } }
  class FakeTexture {
    constructor() { this.userData = {}; this.source = new FakeSource(null); }
  }
  const makeTex = () => {
    const t = new FakeTexture();
    t.userData.pearlRawPixels = { data: new Uint8Array(16).fill(42), width: 2, height: 2 };
    return t;
  };
  const t1 = makeTex(), t2 = makeTex();
  const arr = mod.makePearlRawArray([t1, t2]);
  assert.equal(arr.isDataArrayTexture, true);
  assert.equal(arr.source.data.data.length, 32);
  assert.equal(t1.userData.pearlRawPixels, undefined);
  assert.equal(t2.userData.pearlRawPixels, undefined);

  const orphan = makeTex();
  const root = {
    traverse(fn) { fn({ isMesh: true, material: { map: orphan } }); },
  };
  mod.clearPearlRawPixels(root);
  assert.equal(orphan.userData.pearlRawPixels, undefined);
});

test('P5: map-instance-visibility prewarm runs with shadowMap.enabled=true and restores it', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'app/site/local/map-instance-visibility.mjs')).href);
  let sawShadowDuringRender = null;
  let prewarmDrawCount = 0;

  class FakeMatrix {
    constructor() { this.elements = new Float64Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); }
    clone() { const m = new FakeMatrix(); m.elements.set(this.elements); return m; }
    multiplyMatrices() { return this; }
    premultiply() { return this; }
  }
  class FakeSphere {
    constructor() { this.center = { x: 0, y: 0, z: 0 }; this.radius = 1; }
    clone() { return new FakeSphere(); }
    copy() { return this; }
    applyMatrix4() { return this; }
  }
  class FakeAttr {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; this.meshPerAttribute = 1; this.version = 0; this.updateRanges = []; }
    clone() { return new FakeAttr(new this.array.constructor(this.array), this.itemSize); }
    setUsage() {}
    clearUpdateRanges() { this.updateRanges.length = 0; }
    addUpdateRange(s, c) { this.updateRanges.push({ start: s, count: c }); }
  }
  class FakeGeo {
    constructor() {
      this.attributes = { position: new FakeAttr(new Float32Array(9), 3) };
      this.index = null;
      this.groups = [];
      this.drawRange = { start: 0, count: 3 };
      this.boundingSphere = new FakeSphere();
      this.boundingBox = null;
      this.morphAttributes = {};
    }
    setAttribute(k, v) { this.attributes[k] = v; }
    setIndex(v) { this.index = v; }
    addGroup(s, c, m) { this.groups.push({ start: s, count: c, materialIndex: m }); }
    setDrawRange(s, c) { this.drawRange = { start: s, count: c }; }
    dispose() {}
  }
  const vec = () => ({ x: 0, y: 0, z: 0, w: 1, equals: () => true, clone() { return vec(); } });
  const mat = { version: 0, transparent: false, isShaderMaterial: false, displacementMap: null, transmission: 0, onBeforeCompile() {} };
  Object.setPrototypeOf(mat, { onBeforeRender() {} });
  const geo = new FakeGeo();
  const inst = {
    isInstancedMesh: true, matrixAutoUpdate: false, matrixWorldNeedsUpdate: false, count: 2,
    geometry: geo, material: mat,
    userData: { alInstanceNames: ['a', 'b'] },
    instanceMatrix: new FakeAttr(new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1, 1,0,0,0,0,1,0,0,0,0,1,0,10,0,0,1]), 16),
    instanceColor: null,
    matrix: new FakeMatrix(), matrixWorld: new FakeMatrix(),
    position: vec(), quaternion: vec(), scale: vec(),
    parent: null, visible: true, frustumCulled: true,
    boundingSphere: new FakeSphere(),
    getMatrixAt(i, m) { m.elements.set(this.instanceMatrix.array.subarray(i * 16, i * 16 + 16)); },
  };
  Object.setPrototypeOf(inst, { onBeforeRender() {}, onAfterRender() {} });
  const map = { name: 'map:ascent', children: [inst], updateMatrixWorld() {} };

  const renderer = {
    shadowMap: { enabled: true, autoUpdate: false, needsUpdate: false },
    info: { programs: [], memory: { geometries: 0 } },
    getRenderTarget: () => null,
    setRenderTarget() {},
    getViewport: (v) => ({ x: 0, y: 0, z: 100, w: 100 }),
    setViewport() {},
    getScissorTest: () => false,
    setScissorTest() {},
    getContext: () => ({ drawingBufferHeight: 720, isContextLost: () => false }),
    render() {
      sawShadowDuringRender = renderer.shadowMap.enabled;
      prewarmDrawCount++;
    },
  };
  const stage = {
    renderer,
    scene: { children: [map] },
    camera: { projectionMatrix: new FakeMatrix(), matrixWorldInverse: new FakeMatrix(), matrixWorld: new FakeMatrix(), updateMatrixWorld() {} },
    setMapVisual() {},
    prewarm: async () => true,
    render() {},
    dispose() {},
  };

  mod.attachMapInstanceVisibility(stage);
  stage.setMapVisual(map);
  assert.equal(stage.mapInstanceVisibility.snapshot().batches, 1);

  await stage.prewarm(() => true);
  assert.equal(prewarmDrawCount, 1, 'prewarm should run even when shadowMap.enabled is true');
  assert.equal(sawShadowDuringRender, false, 'shadowMap should be temporarily disabled during 16x16 prewarm draw');
  assert.equal(renderer.shadowMap.enabled, true, 'shadowMap.enabled must be restored after prewarm');
  stage.dispose();
});

test('P5: map-section-visibility skips proof and objectPvs when disabled and loads lazily on enable', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'app/site/local/map-section-visibility.mjs')).href);
  let proofSetMaps = [];
  const proof = {
    async setMap(map) { proofSetMaps.push(map ? map.name : null); },
    begin() {},
    hidden: () => false,
    snapshot: () => ({ ready: true, triangles: 0, hidden: 0, tests: 0, queries: 0 }),
  };
  class FakeMatrix {
    constructor() { this.elements = new Float64Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); }
    clone() { return new FakeMatrix(); }
    multiplyMatrices() { return this; }
  }
  const stage = {
    renderer: { shadowMap: { enabled: false, autoUpdate: false, needsUpdate: false }, getContext: () => ({ drawingBufferHeight: 720 }) },
    camera: { projectionMatrix: new FakeMatrix(), matrixWorldInverse: new FakeMatrix(), matrixWorld: new FakeMatrix() },
    updateMapVisibility() {},
    setMapVisual() {},
    render() { return 'ok'; },
    dispose() {},
  };

  mod.attachMapSectionVisibility(stage, { proof });
  const map = { name: 'map:ascent', children: [], updateMatrixWorld() {}, traverse() {} };
  stage.setMapVisual(map);
  assert.deepEqual(proofSetMaps, [null], 'proof.setMap(map) must NOT run when section visibility is disabled');

  stage.mapSectionVisibility.setEnabled(true);
  assert.deepEqual(proofSetMaps, [null, null, 'map:ascent'], 'proof.setMap(map) runs lazily when enabled');
  stage.dispose();
});

test('P6: raze-intercept/anim.mjs lazy-loads anim-clips.mjs on demand', async () => {
  const src = fs.readFileSync(path.join(ROOT, 'app/site/local/raze-intercept/anim.mjs'), 'utf8');
  assert.equal(/^\s*import\s+.*anim-clips\.mjs/m.test(src), false, 'anim.mjs must not statically import anim-clips.mjs');

  const anim = await import(pathToFileURL(path.join(ROOT, 'app/site/local/raze-intercept/anim.mjs')).href);
  assert.equal(anim.razeAnimClipsReady(), false);
  await anim.ensureRazeAnimClips();
  assert.equal(anim.razeAnimClipsReady(), true);
  assert.ok(anim.razeClipDuration('u.aim0') > 0);
});

test('P5/P6: worker-test-main.cjs runtime patch anchors stay intact across bundles', () => {
  const b = fs.readFileSync(path.join(ROOT, 'app/site/_assets/r20261021-1/next/js/BiMsX6Xn.js'), 'utf8');
  const o = fs.readFileSync(path.join(ROOT, 'app/site/_assets/r20261021-1/next/js/OkAdunfX.js'), 'utf8');
  const br = fs.readFileSync(path.join(ROOT, 'app/site/local/threaded-game-bridge.mjs'), 'utf8');

  assert.equal(b.split('function lU(n){return Hv(n).then(e=>{const t=e.clone(!0);return Ev(t),t})}').length, 2);
  assert.equal(b.split('t_=70,mA=2,EA=1').length, 2);
  assert.equal(b.split('lowLatency:!0,lowLatencyRev:mA').length, 2);
  assert.equal(b.split('lowLatency:!0,shadows:').length, 5);
  assert.equal(b.split('function q_(n){const[e,t,i]=dg(n.enemyHighlightColor)').length, 2);
  assert.equal(o.split('function Jy(e,t,n,s={}){').length, 2);
  assert.equal(o.split('s.scheduler??(me?_h():void 0)').length, 2);
  assert.equal(o.split('globalThis.__aimDrillPreparation={engine:Xu,').length, 2);
  assert.equal(o.split('xe.kind==="shot"&&(Kt.push(xe.tick*ve)').length, 2);
  assert.equal(br.split("pointerEvents:'none'});host.appendChild(badge);").length, 2);
  assert.equal(br.split("on(window,'keydown',e=>{if(e.code!=='F8'").length, 2);
  assert.equal(br.split("on(window,'keydown',e=>{if(e.code!=='F9'").length, 2);

  // P6: WorkshopMapLoad skips duplicate main-thread map load in worker mode
  for (const dir of ['app/site/_assets/r20261021-1/next/js', 'app/site/next/js']) {
    const ch = fs.readFileSync(path.join(ROOT, dir, 'ChJ6FlD4.js'), 'utf8');
    assert.ok(ch.includes('const __aimW=globalThis.__aimWorkerMode===!0||globalThis.__aimDrillPreparation?.engine?.__aimIsWorker===!0;'), `${dir}/ChJ6FlD4.js must skip main-thread loadMapCollision in E() when in worker mode`);
    assert.ok(ch.includes('v.value.mapId&&globalThis.__aimWorkerMode!==!0&&!globalThis.__aimDrillPreparation?.engine?.__aimIsWorker'), `${dir}/ChJ6FlD4.js must skip main-thread loadMapCollision in I() when in worker mode`);
  }
  const wtm = fs.readFileSync(path.join(ROOT, 'app/worker-test-main.cjs'), 'utf8');
  assert.ok(wtm.includes('globalThis.__aimWorkerMode=true;'), 'worker-test-main.cjs must set __aimWorkerMode on ChJ6FlD4.js');
  const wge = fs.readFileSync(path.join(ROOT, 'app/site/local/worker-game-entry.mjs'), 'utf8');
  assert.ok(wge.includes('core.gu.loadMapLighting(doc.environment.map)'), 'worker-game-entry.mjs must load map lighting in worker loadScene');
});
