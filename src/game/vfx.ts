import vfxUrl from '../assets/generated/vfx.glb?url';
import * as THREE from 'three';
import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { G, GLSL_COMMON } from './glsl';

const lib = new Map<string, THREE.BufferGeometry>();
const hulls = new Map<string, THREE.BufferGeometry>();
export type VfxName =
  | 'fist' | 'flame0' | 'flame1' | 'flame2' | 'crown' | 'period' | 'dragon_head' | 'dragon_seg' | 'mushroom' | 'sonic' | 'gavel' | 'goo' | 'star'
  | 'brush' | 'swirl' | 'quake' | 'clock' | 'hand_h' | 'hand_m' | 'chalk' | 'w_ico' | 'w_cube' | 'w_tet' | 'w_pyr';

/** Mesh hiệu ứng dựng bằng Blender (blender/build_vfx.py). */
export async function loadVfx(gl: GLTFLoader, url = vfxUrl) {
  const g = await gl.parseAsync(await (await fetch(url)).arrayBuffer(), '');
  g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const geo = m.geometry;
    geo.applyMatrix4(m.matrixWorld);
    const c = geo.attributes.color;
    const a = new Float32Array(geo.attributes.position.count * 3).fill(1);
    if (c) for (let i = 0; i < c.count; i++) a.set([c.getX(i), c.getY(i), c.getZ(i)], i * 3);
    geo.setAttribute('aCol', new THREE.BufferAttribute(a, 3));
    geo.deleteAttribute('color');
    lib.set(m.name, geo);
  });
}

/** Pháp tuyến trung bình theo vị trí để viền không hở ở cạnh sắc. */
function hullGeo(n: string) {
  let h = hulls.get(n);
  if (h) return h;
  h = lib.get(n)!.clone();
  const p = h.attributes.position;
  const nn = h.attributes.normal;
  const map = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${p.getX(i).toFixed(3)}|${p.getY(i).toFixed(3)}|${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    const v = map.get(k) ?? new THREE.Vector3();
    v.x += nn.getX(i);
    v.y += nn.getY(i);
    v.z += nn.getZ(i);
    map.set(k, v);
  }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = map.get(key(i))!;
    const l = v.length() || 1;
    out.set([v.x / l, v.y / l, v.z / l], i * 3);
  }
  h.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  hulls.set(n, h);
  return h;
}

const VERT = /* glsl */ `
${GLSL_COMMON}
attribute vec3 aCol; varying vec3 vC; varying vec3 vN; varying vec3 vP; varying float vZ; uniform float uPush;
void main(){
  vC=aCol; vP=position; mat4 M=modelMatrix;
  #ifdef USE_INSTANCING
    M=modelMatrix*instanceMatrix;
  #endif
  vN=normalize(mat3(M)*normal); vec4 mv=viewMatrix*M*vec4(position,1.); vZ=-mv.z; vec4 c=projectionMatrix*mv;
  if(uPush>0.){ vec3 nv=normalize(mat3(viewMatrix)*vN); c.xy+=nv.xy*uPush*(uRes.y/1080.)*clamp(4./c.w,.35,2.4)*2./uRes*c.w; }
  gl_Position=c;
}`;
const FRAG = /* glsl */ `
${GLSL_COMMON}
uniform vec3 uSun; uniform vec3 uTint; uniform float uDis; uniform float uFlat; uniform float uPush; uniform vec3 uHull;
varying vec3 vC; varying vec3 vN; varying vec3 vP; varying float vZ; layout(location=1) out highp vec4 gAux;
void main(){
  float er=vn(vP.xy*4.3+vP.z*2.1+uTick*.13)*.62+vn(vP.yz*9.7+vP.x*3.)*.38; if(er<uDis*1.06-.03) discard;
  vec3 c;
  if(uPush>0.){ c=uHull; if(uInk>.5) c=vec3(uInk>1.5?1.:0.); c=mix(c,CHALK,uBoard); }
  else {
    float l=dot(normalize(vN),normalize(uSun+vec3(0.,.5,.25))); float a=step(.12,l),b=step(-.45,l);
    vec3 base=vC*uTint; c=mix(mix(base*vec3(.5,.42,.62),base*vec3(.76,.68,.82),b),base,max(a,uFlat));
    c=mix(c,vec3(1.),step(.93,l)*.55*(1.-uFlat)); if(er<uDis*1.06+.035&&uDis>0.) c=mix(vec3(1.),uTint,.35);
    if(uInk>.5){ vec2 px=gl_FragCoord.xy/uRes.y*1080.; c=vec3(max(a,b*(1.-hatch(px,.7,9.,2.4)))*step(.3,dot(base,vec3(.33)))); if(uInk>1.5) c=1.-c; }
    c=mix(c,mix(BOARD*1.15,CHALK,a*.55*chalkGrain(gl_FragCoord.xy)),uBoard);
  }
  gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.);
}`;

export interface VfxOpts { tint?: [number, number, number]; line?: number; flat?: boolean; hull?: [number, number, number]; count?: number }
export interface Vfx { obj: THREE.Group; tint: THREE.Vector3; dis: { value: number }; mesh: THREE.Mesh; inst: THREE.InstancedMesh[]; dispose: () => void }

/** Một vật thể VFX kiểu cel: hai tông, viền mực, tan theo nhiễu. */
export function vfx(name: VfxName, o: VfxOpts = {}): Vfx {
  const dis = { value: 0 };
  const tint = new THREE.Vector3(...(o.tint ?? [1, 1, 1]));
  const mk = (push: number) =>
    new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: push ? THREE.BackSide : THREE.DoubleSide,
      uniforms: { ...G, uTint: { value: tint }, uDis: dis, uFlat: { value: o.flat ? 1 : 0 }, uPush: { value: push }, uHull: { value: new THREE.Vector3(...(o.hull ?? [0.07, 0.04, 0.1])) } },
    });
  const obj = new THREE.Group();
  const mats = [mk(0)];
  const line = o.line ?? 2.6;
  if (line > 0) mats.push(mk(line));
  const inst: THREE.InstancedMesh[] = [];
  mats.forEach((m, i) => {
    const geo = i ? hullGeo(name) : lib.get(name)!;
    const mesh = o.count ? new THREE.InstancedMesh(geo, m, o.count) : new THREE.Mesh(geo, m);
    mesh.frustumCulled = false;
    if (!i) mesh.layers.enable(1);
    if (o.count) inst.push(mesh as unknown as THREE.InstancedMesh);
    obj.add(mesh);
  });
  if (inst.length === 2) inst[1].instanceMatrix = inst[0].instanceMatrix;
  return { obj, tint, dis, mesh: obj.children[0] as THREE.Mesh, inst, dispose: () => mats.forEach((m) => m.dispose()) };
}
