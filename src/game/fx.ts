import * as THREE from 'three';
import type { Font } from 'three/addons/loaders/FontLoader.js';
import { G, GLSL_COMMON } from './glsl';
import { envMaterial } from './materials';
import { banStamp, crackTexture, examPaper, inkSplat } from './textures';
import { TAU, clamp, ease, rng, sstep } from './util';
import { vfx, type Vfx, type VfxName, type VfxOpts } from './vfx';

export type RGB = [number, number, number];
const v = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const sc = new THREE.Vector3();
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

const SMOKE_COMMON = /* glsl */ `
${GLSL_COMMON}
attribute vec4 aS; attribute vec3 aC; varying vec3 vT; varying vec3 vP; varying vec3 vN; varying vec4 vS; varying float vZ; uniform float uPush;
float n3(vec3 p){return vn(p.xy*1.7+p.z*1.3+3.1)*.5+vn(p.yz*1.9-p.x*1.1+7.7)*.5;}
float R(vec3 d,float s){return .7+.5*n3(d*1.5+s)+.2*n3(d*3.4+s*1.7);}
void main(){
  vec3 d=normalize(position); float s=aS.y*31.7; float r=R(d,s); float e=.2;
  vec3 t1=normalize(cross(d,vec3(.31,1.,.17))),t2=cross(d,t1);
  float rx=R(normalize(d+t1*e),s),ry=R(normalize(d+t2*e),s);
  vec3 n=normalize(d-t1*(rx-r)/(e*r)-t2*(ry-r)/(e*r));
  vP=d; vS=aS; vT=aC; mat4 M=modelMatrix*instanceMatrix; vN=normalize(mat3(M)*n);
  vec4 mv=viewMatrix*M*vec4(d*r,1.); vZ=-mv.z; vec4 c=projectionMatrix*mv;
  if(uPush>0.){ vec3 nv=normalize(mat3(viewMatrix)*vN); c.xy+=nv.xy*uPush*(uRes.y/1080.)*clamp(4./c.w,.5,1.8)*2./uRes*c.w; }
  gl_Position=c;
}`;
const SMOKE_FRAG = /* glsl */ `
${GLSL_COMMON}
uniform vec3 uSun; varying vec3 vT; varying vec3 vP; varying vec3 vN; varying vec4 vS; varying float vZ; layout(location=1) out highp vec4 gAux;
float n3(vec3 p){return vn(p.xy*1.7+p.z*1.3+3.1)*.5+vn(p.yz*1.9-p.x*1.1+7.7)*.5;}
float R(vec3 d,float s){return .7+.5*n3(d*1.5+s)+.2*n3(d*3.4+s*1.7);}
void main(){
  float er=n3(vP*2.6+vS.y*50.); if(er<sstepE(vS.x)) discard;
  #ifdef INKHULL
    vec3 c=mix(vec3(.20,.10,.20),CHALK,uBoard); if(uInk>.5) c=vec3(uInk>1.5?1.:0.);
  #else
    vec3 d=normalize(vP); float s=vS.y*31.7,r=R(d,s),e=.16; vec3 t1=normalize(cross(d,vec3(.31,1.,.17))),t2=cross(d,t1);
    vec3 N=normalize(d-t1*(R(normalize(d+t1*e),s)-r)/(e*r)*1.25-t2*(R(normalize(d+t2*e),s)-r)/(e*r)*1.25); float l=dot(N,normalize(uSun+vec3(0.,.55,0.)));
    float a=step(.14,l),b=step(-.42,l);
    vec3 hi=mix(vec3(1.,.965,.88),vec3(.98,.99,.96),vS.z),md=mix(vec3(.90,.74,.72),vec3(.80,.86,.86),vS.z),lo=mix(vec3(.66,.50,.62),vec3(.58,.66,.70),vS.z);
    vec3 c=mix(lo*vT*vT,mix(md*vT,hi*mix(vec3(1.),vT,.75),a),b);
    if(uInk>.5){ vec2 px=gl_FragCoord.xy/uRes.y*1080.; c=vec3(max(a,b*(1.-hatch(px,.7,9.,2.4)))); if(uInk>1.5) c=1.-c; }
    c=mix(c,mix(BOARD*1.1,CHALK,a*.8*chalkGrain(gl_FragCoord.xy)),uBoard);
  #endif
  gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.);
}`.replace('sstepE(vS.x)', 'clamp((vS.x-.42)/.58,0.,1.)*1.02');

interface Puff { p: THREE.Vector3; v: THREE.Vector3; s: number; life: number; t: number; seed: number; tone: number; col: THREE.Vector3 }
interface Bit { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; s: THREE.Vector3; life: number; t: number }

interface Live { obj: THREE.Object3D; t: number; life: number; tick: (k: number, t: number) => void; end?: () => void }

export interface TextOpts {
  at: THREE.Vector3;
  size?: number;
  a?: RGB;
  b?: RGB;
  tilt?: number;
  yaw?: number;
  life?: number;
  /** chữ sau to hơn chữ trước bao nhiêu lần */
  grow?: number;
  dir?: 'h' | 'v';
  calm?: boolean;
  follow?: (out: THREE.Vector3) => void;
  rise?: number;
}

export const INK_YELLOW: [RGB, RGB] = [[1, 0.96, 0.7], [1, 0.72, 0.1]];
export const INK_RED: [RGB, RGB] = [[1, 0.55, 0.36], [0.9, 0.1, 0.12]];
export const INK_WHITE: [RGB, RGB] = [[1, 1, 1], [0.86, 0.92, 0.98]];
export const INK_PINK: [RGB, RGB] = [[1, 0.86, 0.9], [1, 0.44, 0.58]];
export const INK_BLUE: [RGB, RGB] = [[0.9, 0.98, 1], [0.34, 0.72, 1]];

export class Fx {
  readonly group = new THREE.Group();
  private cam: THREE.Camera = new THREE.PerspectiveCamera();
  private font: Font;
  private letters = new Map<string, { face: THREE.BufferGeometry; ink: THREE.BufferGeometry; rim: THREE.BufferGeometry; w: number }>();
  private live: Live[] = [];

  private puffs: Puff[] = [];
  private smokeN = 104;
  private smokeA: THREE.InstancedMesh;
  private smokeB: THREE.InstancedMesh;
  private smokeS: THREE.InstancedBufferAttribute;
  private smokeC: THREE.InstancedBufferAttribute;
  private si = 0;

  private cubes: Bit[] = [];
  private cubeM: THREE.InstancedMesh;
  private ci = 0;
  private papers: Bit[] = [];
  private paperM: THREE.InstancedMesh;
  private pi = 0;
  private streaksL: Bit[] = [];
  private streakM: THREE.InstancedMesh;
  private ki = 0;
  private crackT = crackTexture();
  private banT: THREE.Texture | null = null;
  private acc = 0;

  constructor(font: Font) {
    this.font = font;
    const g = new THREE.IcosahedronGeometry(1, 7);
    this.smokeS = new THREE.InstancedBufferAttribute(new Float32Array(this.smokeN * 4), 4);
    g.setAttribute('aS', this.smokeS);
    this.smokeC = new THREE.InstancedBufferAttribute(new Float32Array(this.smokeN * 3).fill(1), 3);
    g.setAttribute('aC', this.smokeC);
    const mk = (hull: boolean) =>
      new THREE.ShaderMaterial({ uniforms: { ...G, uPush: { value: hull ? 3 : 0 } }, defines: hull ? { INKHULL: '1' } : {}, vertexShader: SMOKE_COMMON, fragmentShader: SMOKE_FRAG, side: hull ? THREE.BackSide : THREE.FrontSide });
    this.smokeA = new THREE.InstancedMesh(g, mk(false), this.smokeN);
    this.smokeB = new THREE.InstancedMesh(g, mk(true), this.smokeN);
    this.smokeB.instanceMatrix = this.smokeA.instanceMatrix;
    this.smokeA.count = this.smokeB.count = 0;
    for (let i = 0; i < this.smokeN; i++) {
      this.puffs.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, life: 1, t: 9, seed: 0, tone: 0, col: new THREE.Vector3(1, 1, 1) });
    }

    const bit = (): Bit => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), life: 1, t: 9 });
    this.cubeM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), envMaterial({ prop: false, paint: 0.05 }), 110);
    this.cubeM.setColorAt(0, new THREE.Color(1, 1, 1));
    this.cubeM.layers.enable(1);
    this.paperM = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.24, 0.34), envMaterial({ map: examPaper(), side: THREE.DoubleSide, paint: 0 }), 70);
    this.paperM.layers.enable(1);
    this.streakM = new THREE.InstancedMesh(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.2, -0.5, 0, 0.5, 0, 0, -0.5, 0, 0, 0.5, 0, 0, 0.2, 0.5, 0], 3)),
      new THREE.ShaderMaterial({
        uniforms: { ...G }, side: THREE.DoubleSide,
        vertexShader: 'varying vec3 vC; varying float vZ; void main(){ vC=vec3(1.); \n#ifdef USE_INSTANCING_COLOR\n vC=instanceColor;\n#endif\n vec4 mv=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
        fragmentShader: `${GLSL_COMMON} varying vec3 vC; varying float vZ; layout(location=1) out highp vec4 gAux; void main(){ vec3 c=vC; if(uInk>.5) c=vec3(uInk>1.5?1.:0.); c=mix(c,CHALK,uBoard); gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.); }`,
      }),
      110,
    );
    this.streakM.setColorAt(0, new THREE.Color(1, 1, 1));
    for (let i = 0; i < 110; i++) {
      this.cubes.push(bit());
      this.streaksL.push(bit());
      this.cubeM.setMatrixAt(i, HIDE);
      this.streakM.setMatrixAt(i, HIDE);
    }
    for (let i = 0; i < 70; i++) {
      this.papers.push(bit());
      this.paperM.setMatrixAt(i, HIDE);
    }
    for (const m of [this.smokeA, this.smokeB, this.cubeM, this.paperM, this.streakM]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
  }

  setCamera(c: THREE.Camera) {
    this.cam = c;
  }

  /* ---------- hạt ---------- */

  smoke(at: THREE.Vector3, n: number, o: { spread?: number; size?: number; up?: number; tone?: number; life?: number; ring?: boolean; col?: RGB } = {}) {
    const { col = [1, 1, 1], spread = 2.4, size = 0.36, up = 1.2, tone = 0, life = 0.95, ring = false } = o;
    for (let i = 0; i < n; i++) {
      const p = this.puffs[this.si];
      const a = ring ? (i / n) * TAU + rng.range(-0.1, 0.1) : rng.range(0, TAU);
      const r = ring ? 1 : Math.sqrt(rng.next());
      p.p.copy(at).add(v.set(Math.cos(a) * r * size * 0.6, rng.range(0, size * 0.6), Math.sin(a) * r * size * 0.6));
      p.v.set(Math.cos(a) * spread * (ring ? 1 : r), rng.range(0.25, 1) * up, Math.sin(a) * spread * (ring ? 1 : r));
      p.s = size * rng.range(0.65, 1.35);
      p.life = life * rng.range(0.75, 1.25);
      p.t = 0;
      p.seed = rng.next();
      p.tone = tone;
      p.col.set(...col);
      this.si = (this.si + 1) % this.smokeN;
    }
    this.acc = 1;
  }

  /** Mảnh vỡ hình khối kiểu "Yutapon cubes" của Yutaka Nakamura. */
  cubesBurst(at: THREE.Vector3, n: number, power = 5, col: RGB[] = [[0.95, 0.8, 0.56], [0.82, 0.6, 0.38], [0.96, 0.93, 0.86]], size = 0.13) {
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const b = this.cubes[this.ci];
      const a = rng.range(0, TAU);
      const h = rng.range(0.25, 1);
      b.p.copy(at).add(v.set(rng.range(-0.3, 0.3), rng.range(0, 0.2), rng.range(-0.3, 0.3)));
      b.v.set(Math.cos(a) * power * rng.range(0.2, 0.8), power * h, Math.sin(a) * power * rng.range(0.2, 0.8));
      b.w.set(rng.range(-9, 9), rng.range(-9, 9), rng.range(-9, 9));
      b.q.setFromAxisAngle(v.set(rng.next(), rng.next(), rng.next()).normalize(), rng.range(0, 3));
      const s = size * rng.range(0.4, 1.7);
      b.s.set(s, s * rng.range(0.7, 1.3), s);
      b.t = 0;
      b.life = rng.range(0.9, 1.7);
      const k = rng.pick(col);
      this.cubeM.setColorAt(this.ci, c.setRGB(k[0], k[1], k[2]));
      this.ci = (this.ci + 1) % this.cubes.length;
    }
    this.cubeM.instanceColor!.needsUpdate = true;
    this.acc = 1;
  }

  exams(at: THREE.Vector3, n: number, power = 4) {
    for (let i = 0; i < n; i++) {
      const b = this.papers[this.pi];
      const a = rng.range(0, TAU);
      b.p.copy(at).add(v.set(rng.range(-0.8, 0.8), rng.range(0, 0.8), rng.range(-0.8, 0.8)));
      b.v.set(Math.cos(a) * power * rng.range(0.3, 1), power * rng.range(0.3, 1), Math.sin(a) * power * rng.range(0.3, 1));
      b.w.set(rng.range(-5, 5), rng.range(-5, 5), rng.range(-5, 5));
      b.q.setFromAxisAngle(v.set(rng.next(), rng.next(), rng.next()).normalize(), rng.range(0, 3));
      b.s.setScalar(rng.range(0.9, 1.4));
      b.t = 0;
      b.life = rng.range(2.6, 4.2);
      this.pi = (this.pi + 1) % this.papers.length;
    }
    this.acc = 1;
  }

  streaks(at: THREE.Vector3, n: number, power = 7, cols: RGB[] = [[1, 1, 1], [1, 0.86, 0.36], [0.08, 0.05, 0.1]], dir?: THREE.Vector3) {
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const b = this.streaksL[this.ki];
      v.set(rng.range(-1, 1), rng.range(-0.5, 1), rng.range(-1, 1)).normalize();
      if (dir) v.lerp(dir, 0.6).normalize();
      b.v.copy(v).multiplyScalar(power * rng.range(0.4, 1.2));
      b.p.copy(at).addScaledVector(v, 0.12);
      b.s.set(rng.range(0.25, 0.8), rng.range(0.018, 0.05), 1);
      b.t = 0;
      b.life = rng.range(0.14, 0.32);
      const k = rng.pick(cols);
      this.streakM.setColorAt(this.ki, c.setRGB(k[0], k[1], k[2]));
      this.ki = (this.ki + 1) % this.streaksL.length;
    }
    this.streakM.instanceColor!.needsUpdate = true;
    this.acc = 1;
  }

  /* ---------- hình đơn ---------- */

  add(obj: THREE.Object3D, life: number, tick: Live['tick'], end?: () => void) {
    this.group.add(obj);
    const l: Live = { obj, t: 0, life, tick, end };
    tick(0, 0);
    this.live.push(l);
    return l;
  }

  /** Vệt chém: cung trăng khuyết với sợi mực khô. */
  slash(at: THREE.Vector3, o: { yaw: number; pitch?: number; roll?: number; r?: number; arc?: number; from?: number; w?: number; col?: RGB; life?: number }) {
    const { r = 1.05, arc = 2.6, from = -1.3, w = 0.34, col = [1, 0.84, 0.36], life = 0.24 } = o;
    const seg = 40;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const a = from + arc * u;
      const t = Math.pow(Math.sin(Math.PI * clamp(u * 0.92 + 0.06)), 0.75) * w;
      for (const s of [0, 1]) {
        const rr = r + (s - 0.62) * t * 2;
        pos.push(Math.sin(a) * rr, 0, Math.cos(a) * rr);
        uv.push(u, s);
      }
      if (i < seg) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const u = { ...G, uT: { value: 0 }, uC: { value: new THREE.Vector3(...col) }, uSeed: { value: rng.range(0, 50) } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying float vZ; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `${GLSL_COMMON} uniform float uT; uniform vec3 uC; uniform float uSeed; varying vec2 vUv; varying float vZ; layout(location=1) out highp vec4 gAux;
        void main(){ float u=vUv.x,s=vUv.y; float n=vn(vec2(u*7.+uSeed,s*24.))*.65+vn(vec2(u*21.+uSeed,s*60.))*.35;
          float head=uT*3.4; if(u>head) discard; float tail=(uT-.3)*1.75; if(n+u*.55<tail*1.5) discard;
          vec3 c=mix(uC,vec3(1.),smoothstep(.42,.6,s+n*.22-.1)); c=mix(c,uC*.55,step(s,.2)*step(.4,n)); if(s<.07||s>.95) c=INKC;
          if(uInk>.5){ c=vec3(s<.12||s>.93||n<.3?0.:1.); if(uInk>1.5) c=1.-c; } c=mix(c,CHALK*chalkGrain(gl_FragCoord.xy),uBoard);
          gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.); }`,
    }));
    m.frustumCulled = false;
    m.position.copy(at);
    m.rotation.set(o.pitch ?? 0, o.yaw, o.roll ?? 0, 'YXZ');
    this.add(m, life, (k) => (u.uT.value = Math.floor(k * 6) / 6 + 0.12), () => {
      g.dispose();
      (m.material as THREE.Material).dispose();
    });
  }

  /** Bông va chạm hình sao gai, sống đúng 3–4 hình. */
  burst(at: THREE.Vector3, size = 0.9, col: RGB = [1, 0.8, 0.25], life = 0.15) {
    const u = { ...G, uT: { value: 0 }, uC: { value: new THREE.Vector3(...col) }, uSeed: { value: rng.range(0, 99) } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: 'varying vec2 vP; varying float vZ; void main(){ vP=position.xy; vec4 mv=modelViewMatrix*vec4(position,1.); mv.xyz*=.93; vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `${GLSL_COMMON} uniform float uT; uniform vec3 uC; uniform float uSeed; varying vec2 vP; varying float vZ; layout(location=1) out highp vec4 gAux;
        void main(){ float a=atan(vP.y,vP.x)/6.28318+.5; float r=length(vP); float n=13.; float k=floor(a*n); float f=abs(fract(a*n)-.5)*2.;
          float h=.42+.58*h11(k+uSeed+floor(uT*4.)*7.); float e=mix(h,.2+.08*h11(k+uSeed*2.),pow(f,.62)); e*=mix(.72,1.,uT);
          if(r>e) discard; float q=r/e; vec3 c=q>.86?INKC:(q>.56?uC:vec3(1.)); if(uT>.7&&q<.42) discard;
          if(uInk>.5){ c=vec3(q>.8?0.:1.); if(uInk>1.5) c=1.-c; } c=mix(c,CHALK,uBoard); gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.); }`,
    }));
    m.frustumCulled = false;
    m.position.copy(at);
    m.scale.setScalar(size);
    m.quaternion.copy(this.cam.quaternion);
    this.add(m, life, (k) => (u.uT.value = k), () => (m.material as THREE.Material).dispose());
  }

  ring(at: THREE.Vector3, r = 2.4, life = 0.4, col: RGB = [1, 0.97, 0.88], flat = true) {
    const u = { ...G, uT: { value: 0 }, uC: { value: new THREE.Vector3(...col) } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vP; varying float vZ; void main(){ vP=position.xy; vec4 mv=modelViewMatrix*vec4(position,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `${GLSL_COMMON} uniform float uT; uniform vec3 uC; varying vec2 vP; varying float vZ; layout(location=1) out highp vec4 gAux;
        void main(){ float a=atan(vP.y,vP.x); float r=length(vP); float n=vn(vec2(a*6.+20.,uT*3.))*.10; float o=uT*.92+n*.6; float w=.17*(1.-uT)+.012; float d=(o-r)/w;
          if(d<0.||d>1.||vn(vec2(a*13.+7.,r*9.))<uT*.75-.1) discard; vec3 c=d<.16?INKC:mix(uC,uC*vec3(.82,.7,.72),step(.62,d)); if(uInk>.5) c=vec3(uInk>1.5?1.:0.); c=mix(c,CHALK,uBoard);
          gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.); }`,
    }));
    m.frustumCulled = false;
    m.position.copy(at);
    if (flat) {
      m.rotation.x = -Math.PI / 2;
      m.position.y = Math.max(at.y, 0.03);
    } else m.quaternion.copy(this.cam.quaternion);
    m.scale.setScalar(r);
    this.add(m, life, (k) => (u.uT.value = ease.outCubic(k)), () => (m.material as THREE.Material).dispose());
    return m;
  }

  crack(at: THREE.Vector3, size = 1.6, life = 3) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), envMaterial({ map: this.crackT, prop: true, paint: 0 }));
    m.position.set(at.x, at.y + 0.014, at.z);
    m.rotation.y = rng.range(0, TAU);
    this.add(m, life, (k, t) => m.scale.setScalar(size * ease.outExpo(clamp(t / 0.12)) * (k > 0.92 ? (1 - k) / 0.08 : 1) + 0.001), () => (m.material as THREE.Material).dispose());
  }

  /** Dấu CẤM đỏ đóng xuống sàn. */
  ban(at: THREE.Vector3, size = 1.1, life = 4) {
    this.banT ??= banStamp();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), envMaterial({ map: this.banT, prop: true, unlit: true, paint: 0 }));
    m.position.set(at.x, 0.018, at.z);
    m.rotation.y = 0.12;
    m.scale.setScalar(size);
    this.add(m, life, (k) => m.scale.setScalar(size * (k > 0.94 ? (1 - k) / 0.06 : 1) + 0.001));
  }

  /** Nét phấn vẽ trên sàn, chạy dần theo thời gian. */
  chalkPath(pts: THREE.Vector3[], o: { dur?: number; w?: number; col?: RGB; life?: number; dash?: boolean } = {}) {
    const { dur = 0.4, w = 0.055, col = [0.98, 0.99, 0.94], life = 2, dash = false } = o;
    const pos: number[] = [];
    const uv: number[] = [];
    let L = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const l = a.distanceTo(b);
      v.copy(b).sub(a).normalize();
      v2.set(-v.z, 0, v.x).multiplyScalar(w);
      const y = 0.02;
      const P = [a.x - v2.x, y, a.z - v2.z, a.x + v2.x, y, a.z + v2.z, b.x + v2.x, y, b.z + v2.z, b.x - v2.x, y, b.z - v2.z];
      pos.push(...P.slice(0, 3), ...P.slice(3, 6), ...P.slice(6, 9), ...P.slice(0, 3), ...P.slice(6, 9), ...P.slice(9, 12));
      uv.push(L, 0, L, 1, L + l, 1, L, 0, L + l, 1, L + l, 0);
      L += l;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const u = { ...G, uL: { value: 0 }, uC: { value: new THREE.Vector3(...col) }, uDash: { value: dash ? 1 : 0 }, uE: { value: 0 } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying float vZ; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `${GLSL_COMMON} uniform float uL; uniform vec3 uC; uniform float uDash; uniform float uE; varying vec2 vUv; varying float vZ; layout(location=1) out highp vec4 gAux;
        void main(){ if(vUv.x>uL) discard; if(uDash>.5&&fract(vUv.x*4.)>.58) discard; float n=vn(vec2(vUv.x*60.,vUv.y*7.))*.6+vn(vec2(vUv.x*14.,vUv.y*3.))*.4;
          float e=abs(vUv.y-.5)*2.; if(n<.22+e*e*.5+uE) discard; vec3 c=uC; if(uInk>.5) c=vec3(uInk>1.5?1.:0.); gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.); }`,
    }));
    m.frustumCulled = false;
    this.add(m, life, (k, t) => {
      u.uL.value = L * clamp(t / dur) + 0.001;
      u.uE.value = sstep(0.8, 1, k);
    }, () => g.dispose());
  }

  /* ---------- hiệu ứng mới ---------- */

  /** Tia sáng bốn cánh: loé mắt, loé kính, chuẩn bị ra đòn nặng. */
  flare(at: THREE.Vector3, size = 0.5, col: RGB = [1, 1, 1], life = 0.3) {
    const u = { ...G, uT: { value: 0 }, uC: { value: new THREE.Vector3(...col) } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide, depthTest: false,
      vertexShader: 'varying vec2 vP; varying float vZ; void main(){ vP=position.xy; vec4 mv=modelViewMatrix*vec4(position,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `${GLSL_COMMON} uniform float uT; uniform vec3 uC; varying vec2 vP; varying float vZ; layout(location=1) out highp vec4 gAux;
        void main(){ vec2 q=abs(vP); float k=(1.-uT)*(1.-uT); float s=max(k*.09/(q.x+.012)-q.y*1.1-.05*q.x, k*.09/(q.y+.012)-q.x*1.1); float r=length(vP);
          float a=max(smoothstep(.0,.12,s-.02*r-.06),1.-smoothstep(.1*k+.02,.14*k+.03,r)); if(a<.4||r>1.) discard; vec3 c=mix(uC,vec3(1.),smoothstep(.45,.95,a+.25*k)); if(uInk>.5) c=vec3(uInk>1.5?0.:1.); c=mix(c,CHALK,uBoard); gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.); }`,
    }));
    m.frustumCulled = false;
    m.renderOrder = 45;
    m.position.copy(at);
    m.scale.setScalar(size);
    this.add(m, life, (k) => {
      u.uT.value = k;
      m.quaternion.copy(this.cam.quaternion);
      m.rotateZ(k * 0.7);
    }, () => (m.material as THREE.Material).dispose());
  }

  private inkT: THREE.Texture | null = null;
  /** Vũng mực loang trên sàn. */
  ink(at: THREE.Vector3, size = 1, life = 4) {
    this.inkT ??= inkSplat();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), envMaterial({ map: this.inkT, prop: true, unlit: true, paint: 0 }));
    m.position.set(at.x, 0.016, at.z);
    m.rotation.y = rng.range(0, TAU);
    this.add(m, life, (k, t) => m.scale.setScalar(size * ease.outExpo(clamp(t / 0.14)) * (k > 0.9 ? (1 - k) / 0.1 : 1) + 0.001), () => (m.material as THREE.Material).dispose());
  }

  /** Giọt mực bắn. */
  splash(at: THREE.Vector3, dir: THREE.Vector3, n = 8) {
    this.streaks(at, n, 9, [[0.1, 0.07, 0.14], [0.3, 0.16, 0.42], [0.1, 0.07, 0.14]], dir);
    this.cubesBurst(at, Math.ceil(n / 2), 3.6, [[0.1, 0.07, 0.14], [0.2, 0.12, 0.28]], 0.05);
  }

  private boards = new Map<HTMLCanvasElement, THREE.Texture>();
  /** Dựng (một lần) tấm bìa viền trắng kiểu standee từ ảnh chụp nhân vật. */
  standee(img: HTMLCanvasElement) {
    let tex = this.boards.get(img);
    if (!tex) {
      const S = 512;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d')!;
      const sil = document.createElement('canvas');
      sil.width = sil.height = S;
      const h = sil.getContext('2d')!;
      h.drawImage(img, 0, 0, S, S);
      h.globalCompositeOperation = 'source-in';
      h.fillStyle = '#fffdf2';
      h.fillRect(0, 0, S, S);
      for (let i = 0; i < 20; i++) g.drawImage(sil, Math.cos((i / 20) * TAU) * 13, Math.sin((i / 20) * TAU) * 13);
      g.drawImage(img, 0, 0, S, S);
      g.fillStyle = '#c99a5b';
      g.fillRect(S * 0.32, S * 0.955, S * 0.36, S * 0.045);
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.NoColorSpace;
      this.boards.set(img, tex);
    }
    return tex;
  }
  /** Bìa các-tông in hình nhân vật, đứng thế chỗ rồi bị đánh bay. */
  decoy(img: HTMLCanvasElement, at: THREE.Vector3, yaw: number, dir: THREE.Vector3) {
    const tex = this.standee(img);
    const root = new THREE.Group();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.24, 2.24).translate(0, 1.02, 0), envMaterial({ map: tex, prop: true, unlit: true, paint: 0, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    m.layers.enable(1);
    root.add(m);
    root.position.copy(at).setY(Math.max(0, at.y));
    const e = this.cam.matrixWorld.elements;
    root.rotation.y = Math.atan2(e[8], e[10]) * 0.8 + yaw * 0.0;
    const vel = new THREE.Vector3(dir.x * 5.4, 4.2, dir.z * 5.4);
    const y0 = root.position.y;
    this.add(root, 1.7, (_k, t) => {
      if (t < 0.24) {
        root.rotation.z = Math.sin(t * 42) * 0.07;
        return;
      }
      const s = t - 0.24;
      root.position.set(at.x + vel.x * s, Math.max(0.05, y0 + vel.y * s - 6.4 * s * s), at.z + vel.z * s);
      if (root.position.y > 0.06) {
        root.rotation.x = -s * 7;
        root.rotation.z = s * 5;
      }
    }, () => (m.material as THREE.Material).dispose());
  }

  /* ---------- mesh Blender và nét vẽ phẳng ---------- */

  /** Bung một mesh VFX: `s` là cỡ hoặc hàm cỡ theo tiến trình, `melt` là mốc bắt đầu tan. */
  mesh(name: VfxName, o: VfxOpts & { at: THREE.Vector3; q?: THREE.Quaternion; rot?: [number, number, number]; s?: number | ((k: number) => number | [number, number, number]); life?: number; melt?: number; tick?: (m: Vfx, k: number, t: number) => void }) {
    const { life = 0.4, melt = 0.45, s: S = 1 } = o;
    const m = vfx(name, o);
    m.obj.position.copy(o.at);
    if (o.q) m.obj.quaternion.copy(o.q);
    if (o.rot) m.obj.rotation.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ');
    const size = (k: number) => {
      const x = typeof S === 'number' ? S * ease.outBack(clamp(k * 3.2)) : S(k);
      if (typeof x === 'number') m.obj.scale.setScalar(Math.max(1e-3, x));
      else m.obj.scale.set(...x);
    };
    size(0.02);
    this.add(m.obj, life, (k, t) => {
      // cỡ và tan đi theo nhịp 24 hình/giây cho ra chất vẽ tay
      const q = Math.floor(k * life * 24) / 24 / life;
      size(q);
      m.dis.value = clamp((q - melt) / (1 - melt));
      o.tick?.(m, k, t);
    }, () => m.dispose());
    return m;
  }

  /** Nét vẽ trong một mặt phẳng (mặc định quay về máy): đa giác phấn, vết chém thẳng, dấu X đỏ. */
  strokes(at: THREE.Vector3, lines: [number, number][][], o: { w?: number; col?: RGB; core?: RGB; dur?: number; life?: number; taper?: boolean; q?: THREE.Quaternion; follow?: (out: THREE.Vector3) => void; spin?: number; grow?: number; solid?: boolean } = {}) {
    const { w = 0.04, col = [1, 1, 1], core = col, dur = 0.08, life = 0.4, taper = false, spin = 0, grow = 0, solid = false } = o;
    const pos: number[] = [];
    const uv: number[] = [];
    let total = 0;
    for (const l of lines) for (let i = 0; i < l.length - 1; i++) total += Math.hypot(l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]);
    let L = 0;
    for (const l of lines) {
      let len = 0;
      for (let i = 0; i < l.length - 1; i++) len += Math.hypot(l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]);
      let at0 = 0;
      for (let i = 0; i < l.length - 1; i++) {
        const [ax, ay] = l[i];
        const [bx, by] = l[i + 1];
        const d = Math.hypot(bx - ax, by - ay) || 1;
        const nx = -(by - ay) / d;
        const ny = (bx - ax) / d;
        const n = taper ? 14 : 1;
        for (let j = 0; j < n; j++) {
          const u0 = j / n;
          const u1 = (j + 1) / n;
          const wd = (u: number) => w * (taper ? Math.pow(Math.sin(Math.PI * clamp((at0 + d * u) / len, 0.004, 0.996)), 0.8) : 1);
          const P = [[u0, -1], [u0, 1], [u1, 1], [u1, -1]].map(([u, sd]) => [ax + (bx - ax) * u + nx * wd(u) * sd, ay + (by - ay) * u + ny * wd(u) * sd, u, sd]);
          for (const k of [0, 1, 2, 0, 2, 3]) {
            pos.push(P[k][0], P[k][1], 0);
            uv.push((L + d * P[k][2]) / total, P[k][3] * 0.5 + 0.5);
          }
        }
        L += d;
        at0 += d;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const u = { ...G, uL: { value: 0 }, uE: { value: 0 }, uC: { value: new THREE.Vector3(...col) }, uK: { value: new THREE.Vector3(...core) }, uSolid: { value: solid ? 1 : 0 }, uLen: { value: total } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vUv; varying float vZ; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `${GLSL_COMMON} uniform float uL; uniform float uE; uniform vec3 uC; uniform vec3 uK; uniform float uSolid; uniform float uLen; varying vec2 vUv; varying float vZ; layout(location=1) out highp vec4 gAux;
        void main(){ if(vUv.x>uL) discard; float e=abs(vUv.y-.5)*2.; float n=vn(vec2(vUv.x*uLen*22.,vUv.y*6.))*.6+vn(vec2(vUv.x*uLen*5.,vUv.y*3.))*.4;
          if(uSolid>.5){ if(e>1.-uE*1.05) discard; } else if(n<.2+e*e*.4+uE) discard;
          vec3 c=mix(uK,uC,step(.45,e)); if(uInk>.5) c=vec3(uInk>1.5?1.:0.); c=mix(c,CHALK,uBoard); gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.); }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    m.renderOrder = 18;
    m.position.copy(at);
    if (o.q) m.quaternion.copy(o.q);
    this.add(m, life, (k, t) => {
      u.uL.value = clamp(t / dur) + 1e-3;
      u.uE.value = sstep(0.62, 1, k);
      if (!o.q) {
        m.quaternion.copy(this.cam.quaternion);
        m.rotateZ(spin * k);
      }
      if (grow) m.scale.setScalar(1 + grow * k);
      o.follow?.(m.position);
    }, () => {
      g.dispose();
      mat.dispose();
    });
    return m;
  }

  private seals = new Map<string, THREE.Texture>();
  /** Con dấu đỏ đập thẳng vào người: to rồi sập nhỏ trong ba khung hình. */
  seal(word: string, at: THREE.Vector3, size = 0.5, o: { life?: number; tilt?: number; follow?: (out: THREE.Vector3) => void; q?: THREE.Quaternion; col?: string } = {}) {
    const { life = 0.7, tilt = -0.2, col = '#d8121f' } = o;
    let tex = this.seals.get(word + col);
    if (!tex) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 224;
      const x = c.getContext('2d')!;
      x.fillStyle = '#fff6ea';
      x.fillRect(10, 10, 492, 204);
      x.strokeStyle = x.fillStyle = col;
      x.lineWidth = 16;
      x.strokeRect(22, 22, 468, 180);
      x.lineWidth = 5;
      x.strokeRect(40, 40, 432, 144);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      let fs = 104;
      do x.font = `${(fs -= 4)}px "Dela Gothic One", sans-serif`; while (x.measureText(word).width > 400 && fs > 20);
      x.fillText(word, 256, 118);
      x.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 260; i++) {
        x.globalAlpha = rng.range(0.3, 1);
        x.fillRect(rng.range(0, 512), rng.range(0, 224), rng.range(1, 7), rng.range(1, 4));
      }
      tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.NoColorSpace;
      this.seals.set(word + col, tex);
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.28, 1), envMaterial({ map: tex, prop: true, unlit: true, paint: 0, side: THREE.DoubleSide }));
    m.frustumCulled = false;
    m.renderOrder = 19;
    m.position.copy(at);
    if (o.q) m.quaternion.copy(o.q);
    this.add(m, life, (k, t) => {
      if (!o.q) {
        m.quaternion.copy(this.cam.quaternion);
        m.rotateZ(tilt);
      }
      const e = ease.inCubic(clamp(t / 0.07));
      m.scale.setScalar(size * (1.5 - 0.5 * e) * (k > 0.88 ? (1 - k) / 0.12 : 1) + 1e-3);
      o.follow?.(m.position);
    }, () => {
      (m.material as THREE.Material).dispose();
      m.geometry.dispose();
    });
    return m;
  }

  /* ---------- chữ tượng thanh 3D ---------- */

  private letter(ch: string) {
    let l = this.letters.get(ch);
    if (!l) {
      const sh = this.font.generateShapes(ch, 1);
      const ex = (depth: number, bevel: number, z: number) => {
        const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: 0.025, bevelSegments: 1, curveSegments: 4 });
        g.translate(-((this.font.data as unknown as { glyphs: Record<string, { ha: number }> }).glyphs[ch]?.ha ?? 1000) / 2000, -0.38, z);
        return g;
      };
      l = { face: ex(0.05, 0, 0.13), ink: ex(0.13, 0.066, -0.01), rim: ex(0.02, 0.115, -0.03), w: /[A-ZĐÀ-ỹ0-9!?.+\-×÷=]/.test(ch) && !/[ァ-ヺ]/.test(ch) ? Math.max(0.42, Math.min(1, ((this.font.data as unknown as { glyphs: Record<string, { ha: number }> }).glyphs[ch]?.ha ?? 700) / 1000 + 0.05)) : 'ッィァゥェォ・'.includes(ch) ? 0.82 : 1 };
      this.letters.set(ch, l);
    }
    return l;
  }

  private textMat(kind: number, a: RGB, b: RGB) {
    return new THREE.ShaderMaterial({
      uniforms: { ...G, uA: { value: new THREE.Vector3(...a) }, uB: { value: new THREE.Vector3(...b) }, uK: { value: kind } },
      vertexShader: 'varying vec3 vP; varying float vF; varying float vZ; void main(){ vP=position; vF=normal.z; vec4 mv=modelViewMatrix*vec4(position,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: `${GLSL_COMMON} uniform vec3 uA; uniform vec3 uB; uniform float uK; varying vec3 vP; varying float vF; varying float vZ; layout(location=1) out highp vec4 gAux;
        void main(){ vec3 c; if(uK<.5){ float y=clamp(vP.y+.42,0.,1.); c=mix(uB,uA,smoothstep(.1,.85,y)); vec2 q=mat2(.707,-.707,.707,.707)*vP.xy*24.; vec2 f=fract(q)-.5; c=mix(c,uB*.82,step(length(f),mix(.52,.0,y*1.25))*step(.5,vF)); c*=mix(.5,1.,step(.5,vF)); }
          else if(uK<1.5) c=INKC; else c=vec3(1.)*mix(.72,1.,step(.5,vF));
          if(uInk>.5){ c=uK<.5||uK>1.5?vec3(1.):vec3(0.); if(uInk>1.5) c=1.-c; } if(uBoard>0.) c=mix(c,uK<.5?CHALK:(uK<1.5?BOARD:BOARD),uBoard);
          gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.); }`,
    });
  }

  text(s: string, o: TextOpts) {
    const { size = 0.6, a = INK_YELLOW[0], b = INK_YELLOW[1], tilt = 0.12, yaw = 0.24, life = 0.8, grow = 0, dir = 'h', calm = false, rise = 0 } = o;
    const root = new THREE.Group();
    const inner = new THREE.Group();
    root.add(inner);
    const mats = [this.textMat(0, a, b), this.textMat(1, a, b), this.textMat(2, a, b)];
    const parts: THREE.Group[] = [];
    let x = 0;
    const chars = [...s];
    chars.forEach((ch, i) => {
      if (ch === ' ') {
        x += 0.5;
        return;
      }
      const l = this.letter(ch);
      const k = 1 + grow * (i / Math.max(1, chars.length - 1));
      const g = new THREE.Group();
      g.add(new THREE.Mesh(l.face, mats[0]), new THREE.Mesh(l.ink, mats[1]), new THREE.Mesh(l.rim, mats[2]));
      const adv = l.w * k * (dir === 'v' ? 0.98 : 0.94);
      if (dir === 'v') g.position.set((i % 2 ? 0.06 : -0.06) * k, -x - adv / 2, i * 0.02);
      else g.position.set(x + adv / 2, (i % 2 ? -0.07 : 0.07) * (calm ? 0.2 : 1), i * 0.02);
      g.userData.k = k;
      g.userData.r = calm ? 0 : rng.range(-0.1, 0.1);
      x += adv;
      g.traverse((c) => {
        c.frustumCulled = false;
        c.renderOrder = 20;
      });
      parts.push(g);
      inner.add(g);
    });
    parts.forEach((p) => (dir === 'v' ? (p.position.y += x / 2) : (p.position.x -= x / 2)));
    root.position.copy(o.at);
    root.quaternion.copy(this.cam.quaternion).multiply(q4.setFromEuler(new THREE.Euler(0, yaw, tilt)));
    const live = this.add(root, life, (_, t) => {
      const f = Math.floor(t * 24);
      parts.forEach((p, i) => {
        const tt = t - (calm ? i * 0.07 : i * 0.018);
        const pop = tt < 0 ? 0 : calm ? ease.outCubic(clamp(tt / 0.2)) : tt < 0.05 ? 1.9 : tt < 0.1 ? 0.92 : 1;
        const out = clamp((life - t) / 0.09);
        p.scale.setScalar(Math.max(0.0001, p.userData.k * pop * out));
        const j = !calm && f < 7 ? (((f * 7 + i * 3) % 5) - 2) * 0.035 : 0;
        p.rotation.z = p.userData.r + j;
      });
      root.scale.setScalar(size);
      if (o.follow) {
        o.follow(root.position);
        root.quaternion.copy(this.cam.quaternion).multiply(q4.setFromEuler(new THREE.Euler(0, yaw, tilt)));
      }
      if (rise) root.position.y = o.at.y + t * rise;
    }, () => mats.forEach((m) => m.dispose()));
    return live;
  }

  kill(l?: Live) {
    if (l) l.t = l.life;
  }

  /* ---------- vòng lặp ---------- */

  update(dt: number) {
    if (dt > 0) {
      this.acc += dt;
      for (const p of this.puffs) {
        if (p.t >= p.life) continue;
        p.t += dt;
        const drag = Math.exp(-dt * 4.2);
        p.v.multiplyScalar(drag);
        p.v.y += dt * 0.5;
        p.p.addScaledVector(p.v, dt);
      }
      for (const b of this.cubes) {
        if (b.t >= b.life) continue;
        b.t += dt;
        b.v.y -= 13 * dt;
        b.p.addScaledVector(b.v, dt);
        if (b.p.y < b.s.y / 2) {
          b.p.y = b.s.y / 2;
          b.v.set(b.v.x * 0.6, Math.abs(b.v.y) * 0.36, b.v.z * 0.6);
          b.w.multiplyScalar(0.6);
        }
        const w = b.w.length();
        if (w > 0.01) b.q.premultiply(q4.setFromAxisAngle(v.copy(b.w).divideScalar(w), w * dt));
      }
      for (const b of this.papers) {
        if (b.t >= b.life) continue;
        b.t += dt;
        const drag = Math.exp(-dt * 1.9);
        b.v.multiplyScalar(drag);
        b.v.y -= 1.9 * dt;
        b.p.addScaledVector(b.v, dt);
        b.p.x += Math.sin(b.t * 3.1 + b.life * 9) * dt * 0.6;
        if (b.p.y < 0.012) {
          b.p.y = 0.012;
          b.v.set(0, 0, 0);
          b.w.multiplyScalar(0.5);
          b.q.slerp(q4.setFromAxisAngle(v.set(1, 0, 0), -Math.PI / 2), 0.35);
        } else {
          const w = b.w.length();
          b.q.premultiply(q4.setFromAxisAngle(v.copy(b.w).divideScalar(w || 1), w * dt));
        }
      }
      for (const b of this.streaksL) {
        if (b.t >= b.life) continue;
        b.t += dt;
        b.p.addScaledVector(b.v, dt);
        b.v.multiplyScalar(Math.exp(-dt * 5));
      }
      for (let i = this.live.length - 1; i >= 0; i--) {
        const l = this.live[i];
        l.t += dt;
        if (l.t >= l.life) {
          this.group.remove(l.obj);
          l.end?.();
          this.live.splice(i, 1);
        } else l.tick(l.t / l.life, l.t);
      }
    }
    if (this.acc < 1 / 24) return;
    this.acc = 0;
    // Khói vẽ theo nhịp 12 hình/giây nên nở ra từng nấc như phim vẽ tay.
    // Keep the logical ring and its draw order; pack only living puffs into the
    // two GPU batches. A zero-scale puff still ran the full outline/noise shader.
    let n = 0;
    for (const p of this.puffs) {
      if (p.t >= p.life) continue;
      const t = Math.floor(p.t * 12) / 12;
      const k = t / p.life;
      const s = p.s * (0.45 + 0.75 * ease.outExpo(clamp(t / 0.3)) + 0.25 * k);
      m4.compose(p.p, q4.identity(), sc.set(s, s * 0.92, s));
      this.smokeA.setMatrixAt(n, m4);
      this.smokeS.setXYZW(n, k, p.seed, p.tone, 0);
      this.smokeC.setXYZ(n, p.col.x, p.col.y, p.col.z);
      n++;
    }
    this.smokeA.count = this.smokeB.count = n;
    if (n) {
      this.smokeA.instanceMatrix.needsUpdate = true;
      this.smokeC.needsUpdate = true;
      this.smokeS.needsUpdate = true;
    }
    this.cubes.forEach((b, i) => {
      if (b.t >= b.life) return this.cubeM.setMatrixAt(i, HIDE);
      const k = clamp((b.life - b.t) / 0.2);
      m4.compose(b.p, b.q, sc.copy(b.s).multiplyScalar(k));
      this.cubeM.setMatrixAt(i, m4);
    });
    this.cubeM.instanceMatrix.needsUpdate = true;
    this.papers.forEach((b, i) => {
      if (b.t >= b.life) return this.paperM.setMatrixAt(i, HIDE);
      m4.compose(b.p, b.q, sc.copy(b.s).multiplyScalar(clamp((b.life - b.t) / 0.25)));
      this.paperM.setMatrixAt(i, m4);
    });
    this.paperM.instanceMatrix.needsUpdate = true;
    this.cam.getWorldDirection(v3);
    this.streaksL.forEach((b, i) => {
      if (b.t >= b.life) return this.streakM.setMatrixAt(i, HIDE);
      const k = b.t / b.life;
      const X = v.copy(b.v).normalize();
      const Y = v2.crossVectors(v3, X).normalize();
      const Z = sc.crossVectors(X, Y);
      m4.makeBasis(X, Y, Z);
      m4.scale(sc.set(b.s.x * (1 - k * 0.4) * Math.min(1, b.v.length() * 0.22 + 0.3), b.s.y * (1 - k), 1));
      m4.setPosition(b.p);
      this.streakM.setMatrixAt(i, m4);
    });
    this.streakM.instanceMatrix.needsUpdate = true;
  }

  /** Cho khói tan nhanh mà vẫn giữ vết nứt, giấy, mảnh vỡ. */
  thin() {
    this.puffs.forEach((p) => {
      if (p.t < p.life) p.life = Math.min(p.life, p.t + 0.1);
    });
    this.acc = 1;
  }

  /** Giữ lại một bản của mỗi vật liệu để shader không bị biên dịch lại giữa trận. */
  readonly vault = new THREE.Group();
  shelve() {
    this.live.forEach((l) => this.vault.add(l.obj));
    this.live.length = 0;
    this.clear();
  }

  clear() {
    this.puffs.forEach((p) => (p.t = p.life));
    [this.cubes, this.papers, this.streaksL].forEach((l) => l.forEach((b) => (b.t = b.life)));
    this.live.forEach((l) => {
      this.group.remove(l.obj);
      l.end?.();
    });
    this.live.length = 0;
    this.acc = 1;
    this.update(0);
  }
}
