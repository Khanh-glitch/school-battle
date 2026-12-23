import * as THREE from 'three';
import type { Character } from './character';
import { Kit } from './classroom';
import { G, GLSL_COMMON } from './glsl';
import { envMaterial, plainHull } from './materials';
import { clockFace, slipTexture } from './textures';
import { Rng } from './util';

/** Normal trung bình theo vị trí, để viền inverted hull không hở ở góc khối. */
function smooth(geo: THREE.BufferGeometry) {
  const g = geo.clone();
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const map = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${p.getX(i).toFixed(3)}|${p.getY(i).toFixed(3)}|${p.getZ(i).toFixed(3)}`;
  for (let i = 0; i < p.count; i++) {
    const k = key(i);
    const v = map.get(k) ?? new THREE.Vector3();
    v.x += n.getX(i);
    v.y += n.getY(i);
    v.z += n.getZ(i);
    map.set(k, v);
  }
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const v = map.get(key(i))!;
    const l = v.length() || 1;
    out.set([v.x / l, v.y / l, v.z / l], i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

export function propMesh(geo: THREE.BufferGeometry, line = 2.6) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(geo, envMaterial({ vcol: true, prop: true, paint: 0.04 }));
  m.layers.enable(1);
  const h = new THREE.Mesh(smooth(geo), plainHull(line));
  m.frustumCulled = h.frustumCulled = false;
  g.add(m, h);
  return g;
}

const cyl = (r1: number, r2: number, h: number, s = 12) => new THREE.CylinderGeometry(r1, r2, h, s);
type RGB = [number, number, number];
const STEEL: RGB = [0.74, 0.8, 0.86];
const RED: RGB = [0.92, 0.2, 0.15];
const INK: RGB = [0.13, 0.11, 0.17];
const PAPER: RGB = [0.98, 0.97, 0.91];

/** Thước bảng của giáo viên, phóng to thành đại đao. Cán nằm trong lòng bàn tay, lưỡi chạy về -Z. */
export function makeRuler() {
  const k = new Kit();
  k.box(0.08, 0.013, 1.5, 0, 0, -0.62, [1, 0.8, 0.36]);
  k.box(0.018, 0.0145, 1.5, -0.031, 0, -0.62, [1, 0.92, 0.62]);
  for (let i = 0; i <= 28; i++) k.box(i % 5 === 0 ? 0.046 : 0.025, 0.0155, 0.007, i % 5 === 0 ? 0.017 : 0.0275, 0, 0.05 - i * 0.05, INK);
  k.box(0.086, 0.024, 0.2, 0, 0, 0.04, RED).box(0.12, 0.03, 0.02, 0, 0, -0.07, INK);
  const g = propMesh(k.build(), 2.6);
  g.position.set(0.078, -0.022, 0);
  return g;
}

export function makeBook() {
  const k = new Kit();
  k.box(0.17, 0.02, 0.25, -0.085, 0.012, 0, PAPER, 0, 0, 0.16).box(0.17, 0.02, 0.25, 0.085, 0.012, 0, PAPER, 0, 0, -0.16);
  k.box(0.182, 0.008, 0.264, -0.088, -0.003, 0, [0.16, 0.42, 0.62], 0, 0, 0.16).box(0.182, 0.008, 0.264, 0.088, -0.003, 0, [0.16, 0.42, 0.62], 0, 0, -0.16);
  for (let s = -1; s <= 1; s += 2) for (let i = 0; i < 6; i++) k.box(0.012, 0.004, 0.2, s * (0.03 + i * 0.022), 0.03 - i * 0.0035, 0, [0.4, 0.38, 0.42], 0, 0, -s * 0.16);
  return propMesh(k.build(), 2.2);
}

/** Compa cao 6 mét, gốc toạ độ nằm ở mũi kim. */
export const COMPASS = { r: 2.55, h: 6.2 };
export function makeCompass() {
  const k = new Kit();
  const { r, h } = COMPASS;
  const top = new THREE.Vector3(r * 0.5, h, 0);
  const leg = (x: number, c: RGB, tip: RGB, needle: boolean) => {
    const a = new THREE.Vector3(x, 0, 0);
    const d = top.clone().sub(a);
    const L = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const put = (g: THREE.BufferGeometry, y: number, col: RGB) => {
      g.translate(0, y, 0).applyQuaternion(q).translate(a.x, 0, 0);
      k.add(g, col);
    };
    put(new THREE.BoxGeometry(0.34, L * 0.6, 0.2), L * 0.68, c);
    put(new THREE.BoxGeometry(0.2, L * 0.6, 0.215), L * 0.68, [c[0] * 0.82, c[1] * 0.84, c[2] * 0.9]);
    put(cyl(0.2, 0.2, 0.42, 14), L * 0.37, RED);
    if (needle) {
      put(cyl(0.11, 0.11, L * 0.17, 10), L * 0.27, STEEL);
      put(cyl(0.075, 0.004, L * 0.19, 8), L * 0.095, tip);
    } else {
      put(cyl(0.16, 0.16, L * 0.2, 6), L * 0.25, [1, 0.8, 0.26]);
      put(cyl(0.16, 0.03, L * 0.13, 6), L * 0.085, [0.96, 0.8, 0.58]);
      put(cyl(0.05, 0.004, L * 0.035, 6), L * 0.016, INK);
    }
  };
  leg(0, STEEL, [0.95, 0.97, 1], true);
  leg(r, STEEL, INK, false);
  k.add(cyl(0.42, 0.42, 0.42, 20).rotateX(Math.PI / 2).translate(top.x, top.y - 0.1, 0), STEEL);
  k.add(cyl(0.24, 0.24, 0.5, 16).rotateX(Math.PI / 2).translate(top.x, top.y - 0.1, 0), RED);
  k.add(cyl(0.1, 0.13, 0.7, 12).translate(top.x, top.y + 0.55, 0), INK);
  return propMesh(k.build(), 3.4);
}

export function makeRedPen() {
  const k = new Kit();
  k.add(cyl(0.05, 0.05, 0.9, 18).rotateZ(Math.PI / 2).translate(0.75, 0, 0), RED);
  k.add(cyl(0.052, 0.052, 0.13, 18).rotateZ(Math.PI / 2).translate(0.36, 0, 0), PAPER);
  k.add(cyl(0.05, 0.016, 0.2, 18).rotateZ(-Math.PI / 2).translate(0.2, 0, 0), INK);
  k.add(cyl(0.013, 0.004, 0.1, 10).rotateZ(-Math.PI / 2).translate(0.05, 0, 0), RED);
  return propMesh(k.build(), 3);
}

export function makeChalk() {
  const k = new Kit();
  k.add(cyl(0.016, 0.019, 0.12, 12).rotateX(Math.PI / 2), PAPER);
  return propMesh(k.build(), 2.4);
}

/** Con dấu khổng lồ của hội trưởng hội học sinh. */
export function makeHanko() {
  const k = new Kit();
  k.add(cyl(0.52, 0.62, 1.7, 28).translate(0, 1.1, 0), [0.7, 0.42, 0.24]);
  k.add(cyl(0.4, 0.52, 0.36, 28).translate(0, 2.1, 0), [0.8, 0.5, 0.3]);
  k.add(cyl(0.72, 0.72, 0.26, 28).translate(0, 0.13, 0), RED);
  k.add(cyl(0.6, 0.6, 0.05, 28).translate(0, 1.72, 0), [0.95, 0.78, 0.3]);
  return propMesh(k.build(), 3.2);
}

export function makeBucket() {
  const k = new Kit();
  k.add(cyl(0.135, 0.1, 0.24, 18, ).translate(0, -0.33, 0), [0.35, 0.62, 0.86]);
  k.add(cyl(0.142, 0.142, 0.02, 18).translate(0, -0.21, 0), [0.24, 0.46, 0.7]);
  k.add(cyl(0.122, 0.122, 0.012, 18).translate(0, -0.196, 0), [0.66, 0.9, 1]);
  k.add(new THREE.TorusGeometry(0.135, 0.007, 6, 18, Math.PI).translate(0, -0.2, 0), STEEL);
  return propMesh(k.build(), 2.2);
}

/** Băng tay đỏ của hội học sinh. */
export function makeArmband() {
  const k = new Kit();
  k.add(cyl(0.058, 0.062, 0.09, 16).rotateZ(Math.PI / 2), RED);
  k.box(0.05, 0.004, 0.05, 0, 0.06, 0, [1, 0.88, 0.4]);
  return propMesh(k.build(), 2);
}

export interface Glasses { group: THREE.Group; glint: { value: number } }
/** Kính của thầy: tròng kính loé trắng là tín hiệu "có người sắp chết". */
export function addGlasses(ch: Character): Glasses {
  // Đo vị trí tròng mắt ngay trên lưới để kính luôn ngồi đúng sống mũi, bất kể model nào.
  ch.root.updateMatrixWorld(true);
  const eye = new THREE.Box3();
  const p = new THREE.Vector3();
  ch.model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || (m.material as THREE.Material).name !== 'IRIS') return;
    for (let i = 0; i < m.geometry.attributes.position.count; i++) eye.expandByPoint(ch.bones.head.worldToLocal(m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld)));
  });
  const half = (eye.max.x - eye.min.x) / 2;
  const cx = half * 0.66;
  const g = new THREE.Group();
  const k = new Kit();
  const w = cx * 1.62;
  const h = w * 0.66;
  for (const s of [-1, 1]) {
    const x = s * cx * 1.06;
    k.box(w, 0.0045, 0.005, x, h / 2, 0, INK).box(w, 0.0045, 0.005, x, -h / 2, 0, INK);
    for (const e of [-1, 1]) k.box(0.0045, h + 0.004, 0.005, x + (e * w) / 2, 0, 0, INK);
    k.box(0.004, 0.005, 0.1, s * (cx * 1.06 + w / 2 + 0.002), h * 0.2, 0.05, INK);
  }
  k.box(cx * 0.5, 0.0045, 0.005, 0, h * 0.12, 0, INK);
  g.add(propMesh(k.build(), 1.3));
  const glint = { value: 0 };
  const lens = new THREE.Mesh(
    new THREE.PlaneGeometry(cx * 2.12 + w, h).rotateY(Math.PI).translate(0, 0, -0.0005),
    new THREE.ShaderMaterial({
      uniforms: { ...G, uG: glint },
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `${GLSL_COMMON} uniform float uG; varying vec2 vUv; layout(location=1) out highp vec4 gAux;
        void main(){ float gap=step(.09,abs(vUv.x-.5)); float s=step(.5-uG*.75,fract(vUv.x*2.)+vUv.y*.28-.1)*step(.01,uG);
          float a=gap*max(.12,s*min(1.,uG*3.)); vec3 c=mix(vec3(.75,.9,1.),vec3(1.),s); if(uInk>1.5) c=1.-c; gl_FragColor=vec4(c,a); gAux=vec4(0.); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }),
  );
  lens.renderOrder = 30;
  lens.frustumCulled = false;
  g.add(lens);
  g.position.set((eye.max.x + eye.min.x) / 2, (eye.max.y + eye.min.y) / 2 - 0.002, eye.min.z - 0.017);
  ch.bones.head.add(g);
  return { group: g, glint };
}

/** Bong bóng mũi: vật thể trong suốt duy nhất của game, viền mực lấy từ fresnel. */
export function makeBubble() {
  const u = { ...G, uWob: { value: 0 }, uAl: { value: 1 } };
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 32),
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: `${GLSL_COMMON} uniform float uWob; varying vec3 vN; varying vec3 vV; varying float vZ;
        void main(){ vec3 p=position; float w=sin(p.y*5.+uTick*.9)*.5+sin(p.x*4.-uTick*.7)*.5; p*=1.+w*uWob; vec4 mv=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); vZ=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `${GLSL_COMMON} uniform float uAl; varying vec3 vN; varying vec3 vV; varying float vZ; layout(location=1) out highp vec4 gAux;
        void main(){ vec3 N=normalize(vN); float f=1.-clamp(dot(N,vV),0.,1.); float w=fwidth(f)*1.2;
          vec3 c=mix(vec3(.66,.90,1.),vec3(.93,.80,1.),smoothstep(-.4,.7,N.y)); float a=.10+.42*smoothstep(.45,.9,f);
          vec2 q=N.xy-vec2(-.42,.46); q=mat2(.86,.5,-.5,.86)*q; vec2 b=abs(q)-vec2(.15,.21); float win=(1.-smoothstep(-.01,.01,max(b.x,b.y)))*step(.014,abs(q.x))*step(.014,abs(q.y+.02));
          float crescent=smoothstep(.70,.72,f)*(1.-smoothstep(.80,.82,f))*step(N.y,-.1)*step(.15,N.x);
          float hi=max(win,crescent*.8); c=mix(c,vec3(1.),hi); a=max(a,hi*.92);
          float e=smoothstep(.93-w,.95+w,f); c=mix(c,INKC,e); a=max(a,e);
          if(uInk>.5){ c=vec3(e>.5?0.:1.); if(uInk>1.5) c=1.-c; } c=mix(c,CHALK,uBoard);
          gl_FragColor=vec4(c,a*uAl); gAux=vec4(0.); }`,
      transparent: true, depthWrite: false,
    }),
  );
  m.renderOrder = 45;
  m.frustumCulled = false;
  return { mesh: m, wobble: u.uWob, alpha: u.uAl };
}

/* ================================================================== */
/* ĐẠO CỤ MỚI                                                          */
/* ================================================================== */

const toZ = (g: THREE.BufferGeometry) => g.rotateX(-Math.PI / 2);
const lathe = (pts: [number, number][], s = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), s);

/** Bút lông khổng lồ của môn Văn. */
export function makeBrush() {
  const k = new Kit();
  k.add(toZ(cyl(0.021, 0.024, 1.15, 12).translate(0, 0.12, 0)), [0.66, 0.1, 0.12]);
  k.add(toZ(cyl(0.03, 0.03, 0.05, 12).translate(0, -0.46, 0)), [0.95, 0.76, 0.3]);
  k.add(toZ(cyl(0.05, 0.028, 0.12, 14).translate(0, 0.72, 0)), INK);
  k.add(toZ(cyl(0.053, 0.053, 0.03, 14).translate(0, 0.79, 0)), [0.95, 0.76, 0.3]);
  k.add(toZ(lathe([[0.046, 0.8], [0.074, 0.9], [0.079, 0.98], [0.07, 1.06]])), [0.96, 0.93, 0.86]);
  k.add(toZ(lathe([[0.071, 1.05], [0.06, 1.13], [0.034, 1.24], [0.001, 1.36]])), [0.1, 0.07, 0.14]);
  const g = propMesh(k.build(), 2.8);
  g.position.set(0.078, -0.022, 0);
  return g;
}

/** Búa con dấu CẤM: con dấu hội học sinh lắp cán. */
export function makeHammer() {
  const k = new Kit();
  k.add(toZ(cyl(0.024, 0.026, 1.5, 12).translate(0, 0.22, 0)), [0.24, 0.16, 0.18]);
  for (const y of [-0.48, 0.62]) k.add(toZ(cyl(0.034, 0.034, 0.06, 12).translate(0, y, 0)), [0.95, 0.76, 0.3]);
  const head = (g: THREE.BufferGeometry, c: RGB) => k.add(g.rotateZ(Math.PI / 2).translate(0, 0, -1.02), c);
  head(cyl(0.15, 0.15, 0.44, 24), [0.78, 0.48, 0.27]);
  for (const x of [-0.14, 0.14]) head(cyl(0.162, 0.162, 0.045, 24).translate(0, x, 0), [0.95, 0.76, 0.3]);
  for (const x of [-0.24, 0.24]) head(cyl(0.17, 0.17, 0.05, 24).translate(0, x, 0), RED);
  const g = propMesh(k.build(), 3);
  g.position.set(0.078, -0.022, 0);
  return g;
}

export function makeFlask(liquid: RGB = [0.3, 1, 0.45]) {
  const k = new Kit();
  k.add(lathe([[0.001, 0], [0.074, 0], [0.079, 0.012], [0.053, 0.07]], 18), liquid);
  k.add(lathe([[0.053, 0.07], [0.022, 0.13], [0.022, 0.18], [0.031, 0.186], [0.031, 0.196], [0.001, 0.196]], 18), [0.86, 0.96, 1]);
  k.box(0.012, 0.07, 0.004, 0.02, 0.06, 0.066, [1, 1, 1], -0.5);
  return propMesh(k.build(), 2.2);
}

export function makePointer() {
  const k = new Kit();
  k.add(toZ(cyl(0.007, 0.012, 0.95, 8).translate(0, 0.38, 0)), [0.86, 0.72, 0.5]);
  k.add(toZ(cyl(0.013, 0.013, 0.12, 8).translate(0, -0.06, 0)), INK);
  k.add(new THREE.SphereGeometry(0.02, 10, 8).translate(0, 0, -0.87), RED);
  const g = propMesh(k.build(), 2);
  g.position.set(0.078, -0.022, 0);
  return g;
}

export function makeRollbook() {
  const k = new Kit();
  k.box(0.22, 0.026, 0.31, 0, 0, 0, INK).box(0.2, 0.02, 0.3, 0.006, 0, 0.004, PAPER).box(0.12, 0.028, 0.1, 0, 0, -0.04, PAPER);
  return propMesh(k.build(), 2.2);
}

/** Bóng ném: hai màu xen múi, tô theo từng tam giác. */
export function makeBall(r = 0.15, a: RGB = [1, 0.62, 0.12], b: RGB = [0.98, 0.96, 0.9], line = 2.6) {
  const s = new THREE.SphereGeometry(r, 28, 18).toNonIndexed();
  const n = s.attributes.position.count;
  const col = new Float32Array(n * 3);
  const c = new THREE.Vector3();
  for (let i = 0; i < n; i += 3) {
    c.set(0, 0, 0);
    for (let j = 0; j < 3; j++) c.add(new THREE.Vector3().fromBufferAttribute(s.attributes.position as THREE.BufferAttribute, i + j));
    c.normalize();
    const seam = Math.min(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)) < 0.055;
    const k = seam ? INK : (c.x > 0 ? 1 : 0) ^ (c.y > 0 ? 1 : 0) ^ (c.z > 0 ? 1 : 0) ? a : b;
    for (let j = 0; j < 3; j++) col.set(k, (i + j) * 3);
  }
  s.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  return propMesh(s, line);
}

export function makeSlip() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.3, 1, 6), envMaterial({ map: slipTexture(), side: THREE.DoubleSide, prop: true, paint: 0 }));
  m.frustumCulled = false;
  return m;
}

export function makePhone() {
  const k = new Kit();
  k.box(0.075, 0.014, 0.15, 0, 0, 0, INK).box(0.066, 0.016, 0.13, 0, 0.001, 0, [0.5, 0.92, 1]);
  return propMesh(k.build(), 2);
}

/** Dép tổ ong cỡ 39. Vũ khí tối thượng của mọi bà mẹ. Chiều dài 1 đơn vị, mũi dép về -Z. */
export function makeSlipper(line = 4) {
  const CREAM_Y: RGB = [1, 0.88, 0.5];
  const DARK_Y: RGB = [0.86, 0.66, 0.3];
  const k = new Kit();
  const sh = new THREE.Shape();
  sh.moveTo(-0.15, 0.5);
  sh.bezierCurveTo(-0.2, 0.2, -0.13, 0.02, -0.18, -0.22);
  sh.bezierCurveTo(-0.23, -0.5, -0.06, -0.56, 0.05, -0.54);
  sh.bezierCurveTo(0.22, -0.5, 0.24, -0.26, 0.19, -0.02);
  sh.bezierCurveTo(0.16, 0.18, 0.2, 0.34, 0.15, 0.5);
  sh.bezierCurveTo(0.08, 0.58, -0.08, 0.58, -0.15, 0.5);
  const sole = (d: number, y: number, c: RGB, s: number) => k.add(new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 10 }).scale(s, s, 1).rotateX(Math.PI / 2).translate(0, y, 0), c);
  sole(0.055, 0.1, CREAM_Y, 1);
  sole(0.05, 0.047, DARK_Y, 1.03);
  const cell = (m: THREE.Matrix4, r: number, t: number, c: RGB) => k.add(new THREE.TorusGeometry(r, t, 4, 6).applyMatrix4(m), c);
  const M = new THREE.Matrix4();
  const X = new THREE.Vector3();
  const Y = new THREE.Vector3();
  const Zv = new THREE.Vector3();
  // quai dép: lưới lục giác uốn quanh mu bàn chân
  for (let j = 0; j < 5; j++) for (let i = 0; i < 9; i++) {
    const th = (0.12 + ((i + (j % 2) * 0.5) / 9) * 0.76) * Math.PI;
    const z = -0.36 + j * 0.062;
    const n = Zv.set(Math.cos(th), Math.sin(th) * 1.15, 0).normalize().clone();
    X.set(-n.y, n.x, 0);
    Y.set(0, 0, 1);
    M.makeBasis(X, Y, n);
    M.setPosition(Math.cos(th) * 0.225 + 0.01, 0.08 + Math.sin(th) * 0.19, z);
    cell(M, 0.036, 0.012, CREAM_Y);
  }
  for (const z of [-0.41, -0.07]) for (let i = 0; i < 16; i++) {
    const th = (0.03 + (i / 15) * 0.94) * Math.PI;
    k.box(0.05, 0.022, 0.028, Math.cos(th) * 0.225 + 0.01, 0.08 + Math.sin(th) * 0.19, z, DARK_Y, 0, 0, th + Math.PI / 2);
  }
  // đế dưới: tổ ong
  for (let j = 0; j < 13; j++) for (let i = 0; i < 5; i++) {
    const x = -0.14 + (i + (j % 2) * 0.5) * 0.066;
    const z = -0.44 + j * 0.074;
    if (Math.abs(x) > 0.155 - Math.max(0, Math.abs(z) - 0.38) * 0.7) continue;
    M.makeRotationX(Math.PI / 2);
    M.setPosition(x, -0.006, z);
    cell(M, 0.032, 0.009, CREAM_Y);
  }
  const g = propMesh(k.build(), line);
  // Dép luôn vàng rực dù trời có đỏ: đạo cụ này là nhân vật chính.
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
    if (m?.name !== 'ENV') return;
    m.uniforms.uEnvLit = { value: new THREE.Vector3(1.22, 1.14, 0.98) };
    m.uniforms.uEnvSh = { value: new THREE.Vector3(0.96, 0.8, 0.72) };
  });
  return g;
}

const SHADE: RGB = [0.13, 0.07, 0.17];
export interface Mom { group: THREE.Group; arm: THREE.Group; eyes: THREE.Mesh; slipper: THREE.Group }
/** Mẹ, nhìn từ phía học sinh: tóc uốn lô, chống nạnh, mắt phát sáng. Đầu có bán kính 1. */
export function makeMom(): Mom {
  const g = new THREE.Group();
  const k = new Kit();
  const ball = (r: number, x: number, y: number, z: number, c: RGB = SHADE, sx = 1, sy = 1, sz = 1) => k.add(new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z), c);
  ball(1, 0, 0, 0, SHADE, 0.92, 1.08, 0.9);
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 * 2.6;
    const h = -0.35 + (i / 34) * 1.55;
    const r = Math.sqrt(Math.max(0.05, 1.45 - h * h * 0.72));
    if (Math.sin(a) > 0.35 && h < 0.55) continue;
    ball(0.42, Math.cos(a) * r * 0.95, h + 0.12, Math.sin(a) * r * 0.75 - 0.1);
  }
  for (const [x, y, r] of [[-0.62, 1.02, 0.5], [0, 1.36, 0], [0.62, 1.02, -0.5], [-0.32, 0.92, 0.2], [0.34, 0.92, -0.2]]) k.add(cyl(0.2, 0.2, 0.62, 12).rotateZ(Math.PI / 2 + r).translate(x, y, 0.72), [0.96, 0.4, 0.58]);
  k.add(cyl(0.42, 0.55, 0.9, 14).translate(0, -1.25, 0), SHADE);
  ball(1, 0, -2.35, 0, SHADE, 1.75, 0.9, 0.9);
  k.add(cyl(1.35, 1.75, 3.6, 18).translate(0, -4, 0), SHADE);
  k.add(cyl(1.8, 2.7, 5, 18).translate(0, -8, 0), SHADE);
  // tay trái chống nạnh
  k.add(cyl(0.36, 0.42, 2.3, 12).rotateZ(-0.72).translate(2.25, -3.1, 0), SHADE);
  k.add(cyl(0.3, 0.36, 2.1, 12).rotateZ(0.95).translate(2.2, -4.6, 0.1), SHADE);
  g.add(propMesh(k.build(), 5));
  const e = new THREE.Shape();
  e.moveTo(-0.34, 0.16);
  e.lineTo(0.3, -0.06);
  e.quadraticCurveTo(0.06, -0.3, -0.2, -0.14);
  e.closePath();
  const eg = new Kit();
  eg.add(new THREE.ShapeGeometry(e).translate(-0.4, 0.05, 0.93), [1, 0.96, 0.72]);
  eg.add(new THREE.ShapeGeometry(e).scale(-1, 1, 1).translate(0.4, 0.05, 0.93), [1, 0.96, 0.72]);
  const eyes = new THREE.Mesh(eg.build(), envMaterial({ vcol: true, unlit: true, prop: true, paint: 0, side: THREE.DoubleSide }));
  eyes.frustumCulled = false;
  g.add(eyes);
  const arm = new THREE.Group();
  arm.position.set(-1.6, -2.1, 0);
  const ak = new Kit();
  ak.add(cyl(0.34, 0.42, 2.6, 12).translate(0, 1.3, 0), SHADE);
  ak.add(cyl(0.28, 0.34, 2.2, 12).translate(0, 1.1, 0).rotateX(0.35).translate(0, 2.5, 0), SHADE);
  ak.add(new THREE.SphereGeometry(0.44, 14, 10).translate(0, 4.65, 0.8), SHADE);
  arm.add(propMesh(ak.build(), 5));
  const slipper = makeSlipper(4);
  slipper.scale.setScalar(3.4);
  slipper.position.set(0, 5.2, 0.9);
  slipper.rotation.set(1.35, 0, 0);
  arm.add(slipper);
  arm.rotation.z = 0.5;
  g.add(arm);
  return { group: g, arm, eyes, slipper };
}

/** Trường học nhìn từ sân: chỉ xuất hiện trong các cú máy ngoại cảnh. */
export function makeSchool() {
  const g = new THREE.Group();
  const k = new Kit();
  const W: RGB = [0.95, 0.91, 0.8];
  k.box(44, 13, 10, 0, 6.5, 0, W).box(45, 0.7, 11, 0, 13.2, 0, [0.62, 0.58, 0.64]).box(8, 4.6, 8, 0, 15.6, 0, W).box(8.6, 0.6, 8.6, 0, 18.1, 0, [0.72, 0.3, 0.26]);
  for (let f = 0; f < 4; f++) {
    k.box(44.2, 0.22, 0.3, 0, 0.5 + f * 3.2, 5.05, [0.78, 0.74, 0.68]);
    for (let i = 0; i < 14; i++) {
      const x = -20.2 + i * 3.1;
      if (f === 0 && (i === 6 || i === 7)) continue;
      k.box(2.3, 1.75, 0.2, x, 2.05 + f * 3.2, 5.02, [0.42, 0.62, 0.78]).box(0.12, 1.75, 0.26, x, 2.05 + f * 3.2, 5.04, W).box(2.5, 0.12, 0.34, x, 1.1 + f * 3.2, 5.06, [0.7, 0.68, 0.64]);
    }
  }
  k.box(5.4, 3, 1.4, 0, 1.5, 5.6, [0.8, 0.76, 0.68]).box(4.2, 2.6, 0.3, 0, 1.3, 6.35, [0.32, 0.3, 0.4]).box(6.4, 0.4, 2.6, 0, 3.2, 6, [0.66, 0.6, 0.6]);
  const b = new THREE.Mesh(k.build(), envMaterial({ vcol: true, out: true, prop: true, paint: 0.05 }));
  const hull = new THREE.Mesh(smooth(k.build()), plainHull(3));
  const clock = new THREE.Mesh(new THREE.CircleGeometry(1.35, 28).translate(0, 15.7, 4.06), envMaterial({ map: clockFace(), out: true, prop: true, paint: 0 }));
  const building = new THREE.Group();
  building.add(b, hull, clock);
  g.add(building);
  const t = new Kit();
  const r = new Rng(8);
  for (let i = 0; i < 15; i++) {
    const x = -30 + i * 4.3 + r.range(-1, 1);
    if (Math.abs(x) < 5) continue;
    const z = 9.5 + r.range(-1.4, 1.4);
    const s = r.range(1.1, 1.7);
    t.add(cyl(0.22, 0.32, 2.6, 8).translate(x, 1.3, z), [0.44, 0.3, 0.24]);
    for (let j = 0; j < 5; j++) t.add(new THREE.IcosahedronGeometry(s * r.range(0.8, 1.1), 2).translate(x + r.range(-1, 1), 3.4 + r.range(-0.4, 1.4), z + r.range(-0.8, 0.8)), r.pick([[0.98, 0.7, 0.78], [1, 0.8, 0.84], [0.94, 0.6, 0.72]] as RGB[]));
  }
  g.add(propMesh(t.build(), 2.4));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 160).rotateX(-Math.PI / 2).translate(0, 0, 20), envMaterial({ color: [0.9, 0.76, 0.56], out: true, paint: 0.3 }));
  g.add(ground);
  g.traverse((o) => (o.frustumCulled = false));
  return { group: g, building };
}

/* ---------- phụ kiện đội đầu: đo trực tiếp trên lưới để luôn vừa khít ---------- */

function headPoints(ch: Character, kinds: string[]) {
  ch.root.updateMatrixWorld(true);
  const out: THREE.Vector3[] = [];
  ch.model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh || !kinds.includes((m.material as THREE.Material).name)) return;
    const n = m.geometry.attributes.position.count;
    for (let i = 0; i < n; i += 2) out.push(ch.bones.head.worldToLocal(m.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(m.matrixWorld)));
  });
  return out;
}
export interface HeadFit { eyeY: number; eyeZ: number; ring: (y: number) => { cx: number; cz: number; rx: number; rz: number }; top: number }
export function fitHead(ch: Character): HeadFit {
  const eye = new THREE.Box3().setFromPoints(headPoints(ch, ['IRIS']));
  const pts = headPoints(ch, ['HAIR', 'HAIRBACK', 'FACE']).filter((p) => p.y > eye.max.y - 0.02);
  const all = new THREE.Box3().setFromPoints(pts);
  return {
    eyeY: (eye.max.y + eye.min.y) / 2, eyeZ: eye.min.z, top: all.max.y,
    ring: (y) => {
      const b = new THREE.Box3().setFromPoints(pts.filter((p) => Math.abs(p.y - y) < 0.014));
      return { cx: (b.max.x + b.min.x) / 2, cz: (b.max.z + b.min.z) / 2, rx: (b.max.x - b.min.x) / 2, rz: (b.max.z - b.min.z) / 2 };
    },
  };
}
function band(k: Kit, f: HeadFit, y: number, h: number, c: RGB, grow = 0.004) {
  const r = f.ring(y);
  const n = 40;
  const w = ((r.rx + r.rz) * Math.PI) / n * 1.25;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * (r.rx + grow);
    const z = Math.sin(a) * (r.rz + grow);
    k.box(w, h, 0.006, r.cx + x, y, r.cz + z, c, 0, Math.atan2(Math.cos(a) / (r.rx + grow), Math.sin(a) / (r.rz + grow)), 0);
  }
  return r;
}
export function makeHeadband(ch: Character, c: RGB = [0.95, 0.16, 0.12]) {
  const f = fitHead(ch);
  const y = f.eyeY + 0.062;
  const k = new Kit();
  const r = band(k, f, y, 0.026, c);
  const z = r.cz + r.rz + 0.008;
  k.box(0.034, 0.03, 0.02, r.cx, y, z, c).box(0.026, 0.24, 0.005, r.cx - 0.03, y - 0.115, z + 0.03, c, -0.2, 0, -0.2).box(0.026, 0.2, 0.005, r.cx + 0.034, y - 0.095, z + 0.026, c, -0.24, 0, 0.26);
  const g = propMesh(k.build(), 2);
  ch.bones.head.add(g);
  return g;
}
export function makeGoggles(ch: Character) {
  const f = fitHead(ch);
  const y = f.eyeY + 0.074;
  const k = new Kit();
  const r = band(k, f, y, 0.02, INK, 0.003);
  const front = r.cz - r.rz - 0.012;
  const lens = new Kit();
  for (const s of [-1, 1]) {
    k.add(cyl(0.036, 0.036, 0.032, 18).rotateX(Math.PI / 2).rotateX(0.3).translate(r.cx + s * 0.04, y, front), [0.2, 0.2, 0.26]);
    lens.add(cyl(0.029, 0.029, 0.012, 18).rotateX(Math.PI / 2).translate(0, 0, -0.014).rotateX(0.3).translate(r.cx + s * 0.04, y, front), [0.55, 1, 0.42]);
  }
  k.box(0.03, 0.014, 0.02, r.cx, y, front, [0.2, 0.2, 0.26]);
  const g = new THREE.Group();
  g.add(propMesh(k.build(), 2), propMesh(lens.build(), 1.4));
  ch.bones.head.add(g);
  return g;
}
/** Tóc xù cháy khét sau thí nghiệm. */
export function makeAfro(ch: Character) {
  const f = fitHead(ch);
  const r = f.ring(f.eyeY + 0.07);
  const k = new Kit();
  const rn = new Rng(12);
  const R = Math.max(r.rx, r.rz);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996;
    const v = 1 - (i / 46) * 1.32;
    const s = Math.sqrt(Math.max(0, 1 - v * v));
    const z = Math.sin(a) * s;
    if (z < -0.35 && v < 0.42) continue;
    k.add(new THREE.IcosahedronGeometry(R * rn.range(0.5, 0.68), 1).translate(r.cx + Math.cos(a) * s * R * 1.22, f.eyeY + 0.1 + v * R * 1.18, r.cz + z * R * 1.16), rn.pick([[0.23, 0.15, 0.17], [0.19, 0.12, 0.15], [0.28, 0.18, 0.18]] as RGB[]));
  }
  const g = propMesh(k.build(), 2.4);
  ch.bones.head.add(g);
  return g;
}
export function makeWrist(c: RGB) {
  const k = new Kit();
  k.add(cyl(0.036, 0.034, 0.07, 14).rotateZ(Math.PI / 2), c);
  return propMesh(k.build(), 1.8);
}
