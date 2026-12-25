import * as THREE from 'three';
import chemUrl from '../assets/domains/chemistry.jpg?url';
import discUrl from '../assets/domains/discipline.jpg?url';
import geoUrl from '../assets/domains/geometry.jpg?url';
import litUrl from '../assets/domains/literature.jpg?url';
import peUrl from '../assets/domains/pe.jpg?url';
import teachUrl from '../assets/domains/teacher.jpg?url';
import { Kit } from './classroom';
import { G, GLSL_COMMON } from './glsl';
import { envMaterial } from './materials';
import { makeBall, makeHanko, makeRedPen, propMesh } from './props';
import { rng } from './util';
import type { World } from './world';

export type DomainId = 'geometry' | 'literature' | 'pe' | 'chemistry' | 'discipline' | 'teacher';

const URLS: Record<DomainId, string> = { geometry: geoUrl, literature: litUrl, pe: peUrl, chemistry: chemUrl, discipline: discUrl, teacher: teachUrl };
const MODE: Record<DomainId, number> = { geometry: 0, literature: 1, pe: 2, chemistry: 3, discipline: 4, teacher: 5 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A per-subject floor that dissolves into the painted backdrop, with contact shadows under both fighters. */
function floorMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uMode: { value: 0 }, uP1: { value: new THREE.Vector3() }, uP2: { value: new THREE.Vector3() }, uR: { value: 0 } },
    vertexShader: 'varying vec3 vW; varying float vZ; void main(){ vec4 wp=modelMatrix*vec4(position,1.); vW=wp.xyz; vec4 mv=viewMatrix*wp; vZ=-mv.z; gl_Position=projectionMatrix*mv; }',
    fragmentShader: `${GLSL_COMMON}
uniform float uMode; uniform vec3 uP1; uniform vec3 uP2; uniform float uR; varying vec3 vW; varying float vZ; layout(location=1) out highp vec4 gAux;
float line(float x,float w){ return 1.-smoothstep(w,w*1.8,abs(fract(x-.5)-.5)); }
void main(){
  vec2 p=vW.xz; float r=length(p); if(r>uR*9.) discard;
  float fade=smoothstep(8.6,4.2,r); if(fade<dith(gl_FragCoord.xy)*.98) discard;
  vec3 c; float n=vn(p*3.)*.5+vn(p*11.)*.5;
  if(uMode<.5){ c=vec3(.05,.19,.17)+n*.03; float g=max(line(p.x,.018),line(p.y,.018)); float rings=line(r*.62,.02); float diag=line((p.x+p.y)*.5,.008); c=mix(c,CHALK,max(max(g*.55,rings),diag*.5)*chalkGrain(gl_FragCoord.xy)); }
  else if(uMode<1.5){ c=vec3(.93,.89,.78)-n*.05; float blot=step(.66,vn(p*.7+4.)*.7+vn(p*2.6)*.3); float stroke=step(abs(length(p-vec2(.6,-.4))-2.3+vn(p*2.)*.5),.16*vn(p*1.3)+.06); c=mix(c,vec3(.1,.07,.13),max(blot*.85,stroke)); }
  else if(uMode<2.5){ c=vec3(.82,.34,.16)+n*.07; float lane=line(p.y*.72+.25,.03); c=mix(c,vec3(.98,.95,.88),lane); float start=step(abs(p.x+2.6),.08); c=mix(c,vec3(.98),start); }
  else if(uMode<3.5){ vec2 q=p*1.5; vec2 h=vec2(1.,1.732); vec2 a=mod(q,h)-h*.5; vec2 b=mod(q-h*.5,h)-h*.5; vec2 g=dot(a,a)<dot(b,b)?a:b; float d=max(abs(g.x),dot(abs(g),normalize(h))); c=vec3(.04,.12,.09)+n*.04; c=mix(c,vec3(.42,1.,.5),smoothstep(.43,.47,d)*.8); c=mix(c,vec3(1.,.3,.65),step(.8,h11(floor(q.x*.9)*7.+floor(q.y*.6)))*.25); }
  else if(uMode<4.5){ float chk=mod(floor(p.x*.9)+floor(p.y*.9),2.); c=mix(vec3(.05,.02,.05),vec3(.3,.04,.08),chk); c+=step(.965,vn(vec2(p.x*8.,p.y*1.2)))*.35; float spot=smoothstep(3.4,.8,r); c=mix(c,c+vec3(.22,.16,.14),spot); }
  else { float pl=floor(p.x*3.2); c=vec3(.16,.13,.1)*(.85+.3*h11(pl))+n*.03; c=mix(c,vec3(.04,.03,.04),line(p.x*3.2,.03)); c=mix(c,vec3(.75,.85,.8),line(r*.45,.006)*.6); }
  float s1=length((p-uP1.xz)*vec2(1.,1.25)); float s2=length((p-uP2.xz)*vec2(1.,1.25));
  float sh=max((1.-smoothstep(.34,.4,s1))*step(uP1.y,2.5),(1.-smoothstep(.34,.4,s2))*step(uP2.y,2.5));
  c=mix(c,c*vec3(.34,.24,.42),sh);
  if(uInk>.5){ float v=step(.3,dot(c,vec3(.33))); c=vec3(uInk>1.5?1.-v:v); }
  gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.);
}`,
  });
}

function banner(word: string, ink: string) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 768;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f7f1e0';
  g.fillRect(8, 0, 112, 768);
  g.strokeStyle = ink;
  g.lineWidth = 8;
  g.strokeRect(14, 6, 100, 756);
  g.fillStyle = ink;
  g.font = '76px "Dela Gothic One", sans-serif';
  g.textAlign = 'center';
  [...word].slice(0, 9).forEach((ch, i) => g.fillText(ch, 64, 92 + i * 80));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/**
 * Domain Shift: the classroom is switched off and both fighters are pulled into a symbolic space —
 * a painted anime backdrop (composited behind the character mask) plus a few 3D props per subject.
 */
export class Domains {
  readonly group = new THREE.Group();
  current: DomainId | null = null;
  private tex = new Map<DomainId, THREE.Texture>();
  private sets = new Map<DomainId, THREE.Group>();
  private floor: THREE.Mesh;
  private mat = floorMaterial();
  private t = 0;
  private reveal = 0;

  /** resolves once every backdrop is decoded, so the first Secret Technique never hitches */
  readonly ready: Promise<unknown>;

  constructor(private w: World) {
    const loader = new THREE.TextureLoader();
    this.ready = Promise.all(
      (Object.entries(URLS) as [DomainId, string][]).map(([id, url]) =>
        new Promise<void>((done) => {
          const t = loader.load(url, () => done(), undefined, () => done());
          t.colorSpace = THREE.NoColorSpace;
          t.generateMipmaps = false;
          t.minFilter = THREE.LinearFilter;
          this.tex.set(id, t);
        }),
      ),
    );
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(9, 64).rotateX(-Math.PI / 2), this.mat);
    this.floor.position.y = 0.002;
    this.floor.frustumCulled = false;
    this.group.add(this.floor);
    this.group.visible = false;
    w.scene.add(this.group);
  }

  /** Màn có máy quay lượn quanh thì cất đạo cụ bay để không che ống kính. */
  props(on: boolean) {
    this.showProps = on;
  }
  private showProps = true;

  private build(id: DomainId) {
    const g = new THREE.Group();
    const place = (o: THREE.Object3D, i: number, n: number, r: number, y: number) => {
      const a = Math.PI * (0.62 + (i / Math.max(1, n - 1)) * 1.76);
      o.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
      o.userData = { y, a, r, spin: rng.range(-0.7, 0.7), phase: rng.range(0, 6) };
      g.add(o);
    };
    if (id === 'geometry') {
      const shapes = [new THREE.TetrahedronGeometry(0.7), new THREE.OctahedronGeometry(0.66), new THREE.BoxGeometry(0.9, 0.9, 0.9), new THREE.IcosahedronGeometry(0.62), new THREE.ConeGeometry(0.55, 1.1, 4)];
      for (let i = 0; i < 9; i++) {
        const edges = new THREE.EdgesGeometry(shapes[i % shapes.length]);
        const pos = edges.attributes.position;
        const k = new Kit();
        for (let e = 0; e < pos.count; e += 2) {
          const a = V().fromBufferAttribute(pos, e);
          const b = V().fromBufferAttribute(pos, e + 1);
          const len = a.distanceTo(b);
          const cyl = new THREE.CylinderGeometry(0.018, 0.018, len, 5);
          cyl.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()));
          const m = a.add(b).multiplyScalar(0.5);
          cyl.translate(m.x, m.y, m.z);
          k.add(cyl, [0.93, 0.97, 0.92]);
        }
        const mesh = new THREE.Mesh(k.build(), envMaterial({ vcol: true, prop: true, unlit: true, paint: 0 }));
        mesh.frustumCulled = false;
        place(mesh, i, 9, 5.4 + (i % 3), 1 + (i % 4) * 0.9);
      }
    } else if (id === 'literature') {
      const words = ['METAPHOR', 'SYMBOLISM', 'IRONY', 'SIMILE', 'THEME', 'MOTIF', 'SUBTEXT', 'ALLEGORY'];
      words.forEach((wd, i) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 2.05), envMaterial({ map: banner(wd, i % 3 === 0 ? '#5b2390' : '#191420'), prop: true, unlit: true, paint: 0, side: THREE.DoubleSide }));
        m.frustumCulled = false;
        place(m, i, words.length, 4.6 + (i % 2) * 1.6, 2.1 + (i % 3) * 0.55);
      });
    } else if (id === 'pe') {
      for (let i = 0; i < 9; i++) {
        const b = makeBall(0.3 + (i % 3) * 0.08);
        place(b, i, 9, 4.8 + (i % 3) * 0.8, 1.4 + (i % 4) * 0.7);
      }
    } else if (id === 'chemistry') {
      const cols: [number, number, number][] = [[0.45, 1, 0.5], [1, 0.4, 0.75], [0.95, 0.95, 0.92], [0.35, 0.8, 1]];
      for (let i = 0; i < 7; i++) {
        const mol = new THREE.Group();
        const k = new Kit();
        const c = V();
        k.add(new THREE.SphereGeometry(0.26, 14, 10), cols[i % 4]);
        for (let j = 0; j < 3; j++) {
          const d = V(Math.cos(j * 2.1 + i), Math.sin(j * 1.3 + i), Math.sin(j * 2.1 + i)).normalize().multiplyScalar(0.62);
          k.add(new THREE.SphereGeometry(0.17, 12, 8).translate(d.x, d.y, d.z), cols[(i + j + 1) % 4]);
          const bond = new THREE.CylinderGeometry(0.04, 0.04, d.length(), 6);
          bond.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
          c.copy(d).multiplyScalar(0.5);
          bond.translate(c.x, c.y, c.z);
          k.add(bond, [0.85, 0.85, 0.88]);
        }
        mol.add(propMesh(k.build(), 2.2));
        place(mol, i, 7, 5 + (i % 2), 1.1 + (i % 4) * 0.8);
      }
    } else if (id === 'discipline') {
      for (let i = 0; i < 6; i++) {
        const h = makeHanko();
        h.scale.setScalar(1.7 + (i % 2) * 0.5);
        place(h, i, 6, 5.6 + (i % 2), 2.3 + (i % 3) * 0.5);
      }
    } else {
      for (let i = 0; i < 10; i++) {
        const k = new Kit();
        k.box(0.64, 0.04, 0.44, 0, 0, 0, [0.83, 0.62, 0.38]);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(0.03, 0.66, 0.03, sx * 0.28, -0.34, sz * 0.17, [0.6, 0.65, 0.68]);
        const d = propMesh(k.build(), 2);
        d.rotation.set(rng.range(-0.3, 0.3), rng.range(0, 6), rng.range(-0.3, 0.3));
        place(d, i, 10, 4.8 + (i % 3) * 0.9, 1.2 + (i % 4) * 0.75);
      }
      const pen = makeRedPen();
      pen.scale.setScalar(2.2);
      pen.position.set(0, 3.8, -6);
      pen.rotation.z = 0.5;
      pen.userData = { y: 3.8, a: 0, r: 0, spin: 0.2, phase: 0 };
      g.add(pen);
    }
    this.group.add(g);
    this.sets.set(id, g);
    return g;
  }

  set(id: DomainId | null, center?: THREE.Vector3) {
    if (center) this.group.position.set(center.x, 0, center.z);
    else if (!id) this.group.position.set(0, 0, 0);
    if (id === this.current) return;
    const was = this.current;
    this.current = id;
    const w = this.w;
    this.group.visible = !!id;
    w.room.group.visible = !id;
    w.teacher.root.visible = !id && w.teacherOn;
    const p = w.pipe.p;
    if (!id) {
      p.uDom.value = 0;
      return;
    }
    this.reveal = was ? 0.6 : 0;
    this.sets.forEach((g) => (g.visible = false));
    (this.sets.get(id) ?? this.build(id)).visible = true;
    p.tDom.value = this.tex.get(id)!;
    this.mat.uniforms.uMode.value = MODE[id];
    p.uDom.value = Math.max(0.02, this.reveal);
  }

  /** Upload backdrops and build every prop set up front. */
  prewarm(renderer: THREE.WebGLRenderer) {
    for (const [id, t] of this.tex) {
      renderer.initTexture(t);
      if (!this.sets.has(id)) this.build(id).visible = false;
    }
  }

  update(dt: number, cam: THREE.PerspectiveCamera, a?: THREE.Vector3, b?: THREE.Vector3) {
    if (!this.current) return;
    this.t += dt;
    const w = this.w;
    w.room.group.visible = false;
    w.teacher.root.visible = false;
    this.reveal = Math.min(1, this.reveal + dt * 3.2);
    const p = w.pipe.p;
    p.uDom.value = Math.max(0.02, this.reveal);
    this.mat.uniforms.uR.value = Math.min(1, this.reveal * 1.6);
    if (a) this.mat.uniforms.uP1.value.copy(a);
    if (b) this.mat.uniforms.uP2.value.copy(b);
    const dir = cam.getWorldDirection(V());
    const yaw = Math.atan2(dir.x, dir.z);
    const zoom = Math.min(1, 0.6 + cam.fov / 230);
    p.uDomT.value.set(Math.sin(yaw) * 0.09, dir.y * 0.45 + 0.03, zoom, 0);
    const g = this.sets.get(this.current)!;
    g.visible = this.showProps;
    for (const o of g.children) {
      const u = o.userData as { y: number; spin: number; phase: number };
      o.position.y = u.y + Math.sin(this.t * 0.9 + u.phase) * 0.18;
      if (this.current === 'literature') o.rotation.y = Math.atan2(cam.position.x - o.position.x, cam.position.z - o.position.z);
      else {
        o.rotation.y += dt * u.spin;
        if (this.current === 'geometry' || this.current === 'chemistry') o.rotation.x += dt * u.spin * 0.6;
      }
    }
  }
}
