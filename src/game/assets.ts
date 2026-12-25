import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Font } from 'three/addons/loaders/FontLoader.js';
import './glsl';
import glyphs from '../assets/glyphs.json';
import shinoUrl from '../assets/models/shino.glb?url';
import shibuUrl from '../assets/models/shibu.glb?url';
import fumiUrl from '../assets/models/fumi.glb?url';
import senseiUrl from '../assets/models/sensei.glb?url';
import skyUrl from '../assets/sky.jpg?url';
import dayUrl from '../assets/sky_day.jpg?url';
import nightUrl from '../assets/sky_night.jpg?url';
import type { Kind } from './materials';
import { loadMoves } from './moves';
import { loadVfx } from './vfx';

export type CastId = 'shino' | 'shibu' | 'fumi' | 'sensei';

export interface SpringDef { s: number; g: number; d: number; r: number; b: string[] }
export interface ColliderDef { n: string; c: [number, number, number, number][] }
export interface CharTemplate {
  scene: THREE.Group;
  springs: SpringDef[];
  cols: ColliderDef[];
  faceC: THREE.Vector3;
  faceR: THREE.Vector3;
}

export interface Assets {
  cast: Record<CastId, CharTemplate>;
  skies: { dusk: THREE.Texture; day: THREE.Texture; night: THREE.Texture };
  font: Font;
}

/** Tài nguyên nằm ngay trong bundle dưới dạng data URI nên phải tự giải mã base64. */
async function bytes(url: string): Promise<ArrayBuffer> {
  if (!url.startsWith('data:')) return (await fetch(url)).arrayBuffer();
  const bin = atob(url.slice(url.indexOf(',') + 1));
  const a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return a.buffer;
}

/**
 * Dữ liệu đỉnh kiểu "vertex colour" của GGXrd: aOcc đẩy ngưỡng bóng lên ở cổ và dưới gấu váy
 * để hai vùng này luôn rơi vào bóng mà không cần tính AO thật.
 */
function bakeOcclusion(scene: THREE.Group) {
  scene.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  let hem = -1;
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || (m.material as THREE.Material).name !== 'BOTTOMS') return;
    let min = 9;
    const n = m.geometry.attributes.position.count;
    for (let i = 0; i < n; i += 3) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      min = Math.min(min, v.y);
    }
    if (min > 0.35) hem = min;
  });
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const kind = (m.material as THREE.Material).name;
    const pos = m.geometry.attributes.position;
    const occ = new Float32Array(pos.count);
    const dye = new Float32Array(pos.count);
    if (kind === 'BODY') {
      const si = m.geometry.attributes.skinIndex;
      const sw = m.geometry.attributes.skinWeight;
      const neck = m.skeleton.bones.findIndex((b) => b.name === 'J_Bip_C_Neck');
      for (let i = 0; i < pos.count; i++) {
        let k = 0;
        for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === neck) k += sw.getComponent(i, c);
        occ[i] = k * 1.25;
        if (hem > 0) {
          m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
          const t = THREE.MathUtils.smoothstep(v.y, hem - 0.075, hem - 0.03);
          if (v.y < hem + 0.3) occ[i] = Math.max(occ[i], t * 1.3);
          // Mọi nữ sinh mặc quần thể thao dưới váy, không có tư thế nào hở.
          if (v.y > hem - 0.012 && v.y < hem + 0.46 && Math.abs(v.x) < 0.26) dye[i] = 1;
        }
      }
    }
    m.geometry.setAttribute('aOcc', new THREE.BufferAttribute(occ, 1));
    m.geometry.setAttribute('aDye', new THREE.BufferAttribute(dye, 1));
  });
}

function prepFace(scene: THREE.Group, t: CharTemplate) {
  const box = new THREE.Box3();
  scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || (m.material as THREE.Material).name !== 'FACE') return;
    const g = m.geometry;
    const p = g.attributes.position;
    const f = new Float32Array(p.count * 3);
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      f.set([v.x, v.y, v.z], i * 3);
      box.expandByPoint(v);
    }
    const raw = new THREE.BufferGeometry();
    raw.setAttribute('position', new THREE.BufferAttribute(f, 3));
    raw.setIndex(g.index);
    raw.computeVertexNormals();
    g.setAttribute('aRaw', raw.attributes.normal);
  });
  box.getCenter(t.faceC);
  box.getSize(t.faceR).multiplyScalar(0.5);
}

export const kindOf = (m: THREE.Material) => m.name.replace(/_\d+$/, '') as Kind;

let cache: Promise<Assets> | null = null;

export function loadAssets(onStep?: (done: number, total: number) => void): Promise<Assets> {
  if (cache) return cache;
  cache = (async () => {
    await loadMoves();
    const gl = new GLTFLoader();
    await loadVfx(gl);
    gl.setMeshoptDecoder(MeshoptDecoder);
    const urls: Record<CastId, string> = { shino: shinoUrl, shibu: shibuUrl, fumi: fumiUrl, sensei: senseiUrl };
    const ids = Object.keys(urls) as CastId[];
    const cast = {} as Record<CastId, CharTemplate>;
    let done = 0;
    for (const id of ids) {
      const gltf = await gl.parseAsync(await bytes(urls[id]), '');
      const t: CharTemplate = {
        scene: gltf.scene,
        springs: gltf.scene.userData.springs ?? [],
        cols: gltf.scene.userData.cols ?? [],
        faceC: new THREE.Vector3(),
        faceR: new THREE.Vector3(1, 1, 1),
      };
      gltf.scene.traverse((o) => {
        const m = o as THREE.SkinnedMesh;
        const map = (m.material as THREE.MeshStandardMaterial | undefined)?.map;
        if (map) {
          map.colorSpace = THREE.NoColorSpace;
          map.anisotropy = 4;
        }
      });
      bakeOcclusion(gltf.scene);
      prepFace(gltf.scene, t);
      cast[id] = t;
      onStep?.(++done, ids.length + 1);
      await new Promise((r) => setTimeout(r));
    }
    const [dusk, day, night] = await Promise.all([skyUrl, dayUrl, nightUrl].map((u) => new THREE.TextureLoader().loadAsync(u)));
    for (const t of [dusk, day, night]) t.colorSpace = THREE.NoColorSpace;
    await Promise.all([
      document.fonts.load('64px "Dela Gothic One"', 'AÂỔ'),
      document.fonts.load('64px "M PLUS 1"', 'Âộ'),
      document.fonts.load('64px "Yusei Magic"', 'QA'),
    ]).catch(() => undefined);
    onStep?.(ids.length + 1, ids.length + 1);
    return { cast, skies: { dusk, day, night }, font: new Font(glyphs as never) };
  })();
  return cache;
}
