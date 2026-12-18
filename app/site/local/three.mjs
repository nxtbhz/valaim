// Unified Three.js r185 bridge for all game/VFX modules under app/site/.
// Re-exports the exact Three.js r185 classes bundled in BiMsX6Xn.js so gameplay
// never fetches, parses, or mixes a second Three.js r186 copy from /studio/vendor/.
import { __aimThree as T } from '/_assets/r20261021-1/next/js/BiMsX6Xn.js';

export const {
  Bone,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DepthTexture,
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OrthographicCamera,
  PlaneGeometry,
  Points,
  Quaternion,
  Scene,
  ShaderMaterial,
  Skeleton,
  SkinnedMesh,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} = T;

export const ACESFilmicToneMapping = 4;
export const AdditiveBlending = 2;
export const BackSide = 1;
export const ClampToEdgeWrapping = 1001;
export const CustomBlending = 5;
export const DoubleSide = 2;
export const DynamicDrawUsage = 35048;
export const EquirectangularReflectionMapping = 303;
export const FloatType = 1015;
export const LinearFilter = 1006;
export const LinearMipmapLinearFilter = 1008;
export const LinearSRGBColorSpace = 'srgb-linear';
export const NearestFilter = 1003;
export const NoBlending = 0;
export const NoColorSpace = '';
export const NormalBlending = 1;
export const OneFactor = 201;
export const OneMinusSrcAlphaFactor = 205;
export const RGBAFormat = 1023;
export const RedFormat = 1028;
export const RepeatWrapping = 1000;
export const SRGBColorSpace = 'srgb';

export class Float32BufferAttribute extends BufferAttribute {
  constructor(array, itemSize, normalized) {
    super(new Float32Array(array), itemSize, normalized);
  }
}

export class FramebufferTexture extends Texture {
  constructor(width, height) {
    super({ width, height });
    this.isFramebufferTexture = true;
    this.magFilter = NearestFilter;
    this.minFilter = NearestFilter;
    this.generateMipmaps = false;
    this.needsUpdate = true;
  }
}

export class CircleGeometry extends BufferGeometry {
  constructor(radius = 1, segments = 32, thetaStart = 0, thetaLength = Math.PI * 2) {
    super();
    this.type = 'CircleGeometry';
    this.parameters = { radius, segments, thetaStart, thetaLength };
    segments = Math.max(3, segments);
    const indices = [], vertices = [0, 0, 0], normals = [0, 0, 1], uvs = [0.5, 0.5];
    for (let s = 0, i = 3; s <= segments; s++, i += 3) {
      const seg = thetaStart + (s / segments) * thetaLength;
      const vx = radius * Math.cos(seg), vy = radius * Math.sin(seg);
      vertices.push(vx, vy, 0);
      normals.push(0, 0, 1);
      uvs.push((vx / radius + 1) / 2, (vy / radius + 1) / 2);
    }
    for (let i = 1; i <= segments; i++) indices.push(i, i + 1, 0);
    this.setIndex(indices);
    this.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    this.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    this.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  }
}
