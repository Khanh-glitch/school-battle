import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { shareSkinPalettes } from './skinning';
import { kindOf, type CharTemplate } from './assets';
import { G } from './glsl';
import { HULLED, hairShadowMaterial, hullMaterial, newCharUniforms, toonMaterial, type Kind, type ToonOpts } from './materials';
import { CLIPS, type Clip, type ClipName, type Pose } from './poses';
import { SCALARS, moveOf, moveQuat, moveScalar, type Baked as Move } from './moves';
import { DEG, angDiff, clamp, ease } from './util';

const BONES: Record<string, string> = {
  hips: 'J_Bip_C_Hips', spine: 'J_Bip_C_Spine', chest: 'J_Bip_C_Chest', uchest: 'J_Bip_C_UpperChest', neck: 'J_Bip_C_Neck', head: 'J_Bip_C_Head',
  shL: 'J_Bip_L_Shoulder', uaL: 'J_Bip_L_UpperArm', laL: 'J_Bip_L_LowerArm', haL: 'J_Bip_L_Hand',
  shR: 'J_Bip_R_Shoulder', uaR: 'J_Bip_R_UpperArm', laR: 'J_Bip_R_LowerArm', haR: 'J_Bip_R_Hand',
  ulL: 'J_Bip_L_UpperLeg', llL: 'J_Bip_L_LowerLeg', ftL: 'J_Bip_L_Foot', toL: 'J_Bip_L_ToeBase',
  ulR: 'J_Bip_R_UpperLeg', llR: 'J_Bip_R_LowerLeg', ftR: 'J_Bip_R_Foot', toR: 'J_Bip_R_ToeBase',
};
const POSED = ['hips', 'spine', 'chest', 'neck', 'head', 'shL', 'uaL', 'laL', 'haL', 'shR', 'uaR', 'laR', 'haR', 'ulL', 'llL', 'ftL', 'ulR', 'llR', 'ftR'] as const;
const FINGERS = ['Index', 'Middle', 'Ring', 'Little'];

interface Baked { q: Record<string, THREE.Quaternion>; fl: number; fr: number; ptL: number; ptR: number; y: number; gnd: number; hy: number }
const baked = new WeakMap<Pose, Baked>();
const eul = new THREE.Euler();
function bake(p: Pose): Baked {
  let b = baked.get(p);
  if (!b) {
    const q: Record<string, THREE.Quaternion> = {};
    for (const k of POSED) {
      const v = p[k] ?? [0, 0, 0];
      q[k] = new THREE.Quaternion().setFromEuler(eul.set(v[0] * DEG, v[1] * DEG, v[2] * DEG, 'XYZ'));
    }
    b = { q, fl: p.fl ?? 0.2, fr: p.fr ?? 0.2, ptL: p.ptL ?? 0, ptR: p.ptR ?? 0, y: p.y ?? 0, gnd: p.gnd === false ? 0 : 1, hy: p.hy ?? 0 };
    baked.set(p, b);
  }
  return b;
}

interface Joint { b: THREE.Object3D; p: THREE.Object3D; axis: THREE.Vector3; len: number; q0: THREE.Quaternion; cur: THREE.Vector3; prev: THREE.Vector3; s: number; g: number; d: number; r: number }
interface Ball { b: THREE.Object3D; o: THREE.Vector3; r: number; w: THREE.Vector3 }

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();

export type Smear = 'armR' | 'armL' | 'legR' | 'legL';
export type Face = 'calm' | 'angry' | 'shout' | 'smug' | 'joy' | 'shock' | 'sleep' | 'sad' | 'pain';
const FACES: Record<Face, Record<string, number>> = {
  calm: {},
  angry: { Fcl_ALL_Angry: 0.85 },
  shout: { Fcl_BRW_Angry: 1, Fcl_MTH_A: 1, Fcl_ALL_Angry: 0.35 },
  smug: { Fcl_ALL_Fun: 1, Fcl_BRW_Angry: 0.6 },
  joy: { Fcl_ALL_Joy: 1 },
  shock: { Fcl_ALL_Surprised: 1, Fcl_MTH_O: 0.5 },
  sleep: { Fcl_EYE_Close: 1, Fcl_MTH_O: 0.35 },
  sad: { Fcl_ALL_Sorrow: 1 },
  pain: { Fcl_EYE_Close: 0.8, Fcl_BRW_Angry: 0.8, Fcl_MTH_A: 0.7 },
};

export interface CharOpts {
  scale?: number;
  tint?: Partial<Record<Kind, number[]>>;
  dye?: Partial<Record<Kind, number[]>>;
}

export class Character {
  readonly root = new THREE.Group();
  readonly model: THREE.Group;
  readonly u = newCharUniforms();
  readonly bones: Record<string, THREE.Bone> = {};
  readonly hulls: THREE.Mesh[] = [];
  private faces: THREE.SkinnedMesh[] = [];
  private fingers: { b: THREE.Object3D; side: number; i: number; name: string }[] = [];
  private joints: Joint[] = [];
  private balls: Ball[] = [];
  private hipsRest = new THREE.Vector3();
  private sole = 0;
  private scale: number;

  clip: Clip = CLIPS.stand;
  /** clip nướng từ Blender; null = clip viết tay trong poses.ts */
  move: Move | null = null;
  private limb = false;
  clipName: ClipName = 'stand';
  t = 0;
  speed = 1;
  private acc = 1;
  private from: Record<string, THREE.Quaternion> = {};
  private cur: Record<string, THREE.Quaternion> = {};
  private fadeT = 1;
  private fadeD = 0.1;
  private hipsY = 0;
  private fromY = 0;
  private lightSide = -1;
  private blinkT = 2;
  private face: Face = 'calm';
  private faceW: Record<string, number> = {};
  /** false: nội suy 60 hình/giây, chỉ dùng để so sánh trong phòng lab */
  limited = true;
  /** a cinematic owns this character's lights */
  locked = false;
  private smear: { kind: Smear; wait: number; hold: number } | null = null;
  private stretched: THREE.Bone[] = [];

  constructor(t: CharTemplate, o: CharOpts = {}) {
    this.scale = o.scale ?? 1;
    this.model = SkeletonUtils.clone(t.scene) as THREE.Group;
    shareSkinPalettes(this.model);
    this.model.rotation.y = Math.PI; // VRM 0.x nhìn về -Z; quy ước game: tiến = +Z
    this.model.scale.setScalar(this.scale);
    this.root.add(this.model);

    const byName = new Map<string, THREE.Object3D>();
    const meshes: THREE.SkinnedMesh[] = [];
    this.model.traverse((n) => {
      byName.set(n.name, n);
      if ((n as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(n as THREE.SkinnedMesh);
    });
    for (const [k, n] of Object.entries(BONES)) this.bones[k] = byName.get(n) as THREE.Bone;
    for (const s of ['L', 'R']) {
      for (const f of FINGERS) for (let i = 1; i <= 3; i++) {
        const b = byName.get(`J_Bip_${s}_${f}${i}`);
        if (b) this.fingers.push({ b, side: s === 'L' ? 1 : -1, i, name: f });
      }
      for (let i = 1; i <= 3; i++) {
        const b = byName.get(`J_Bip_${s}_Thumb${i}`);
        if (b) this.fingers.push({ b, side: s === 'L' ? 1 : -1, i, name: 'Thumb' });
      }
    }

    for (const m of meshes) {
      const src = m.material as THREE.MeshStandardMaterial;
      const kind = kindOf(src);
      const ex = src.userData as { col?: number[]; cull?: number };
      const tint = o.tint?.[kind] ?? [1, 1, 1];
      const col = (ex.col ?? [1, 1, 1]).map((c, i) => c * tint[i]);
      const c = t.faceC.clone();
      const r = t.faceR.clone();
      // Proxy hình elip: tâm lùi ra sau gáy và dẹt mặt trước để đường ranh sáng tối chạy một nét sạch.
      c.z += r.z * 0.5;
      c.y -= r.y * 0.3;
      r.set(r.x * 1.02, r.y * 2.3, r.z * 1.35);
      const opt: ToonOpts = { map: src.map as THREE.Texture, col, cull: ex.cull ?? 2, shared: this.u, faceC: c, faceR: r, dye: o.dye?.[kind] };
      m.material = toonMaterial(kind, opt);
      m.frustumCulled = false;
      m.layers.enable(1);
      m.renderOrder = kind === 'FACE' ? 10 : kind === 'EYEWHITE' ? 11 : kind === 'IRIS' ? 12 : kind === 'MOUTH' ? 11 : kind.startsWith('HAIR') ? 14 : 8;
      if (m.morphTargetInfluences?.length) this.faces.push(m);
      if (HULLED.includes(kind)) {
        const h = m.clone() as THREE.SkinnedMesh;
        h.material = hullMaterial(kind, opt);
        h.layers.set(0);
        h.renderOrder = m.renderOrder;
        h.frustumCulled = false;
        if (h.morphTargetInfluences) h.morphTargetInfluences = m.morphTargetInfluences;
        m.parent!.add(h);
        this.hulls.push(h);
      }
      if (kind === 'HAIR') {
        const s = m.clone() as THREE.SkinnedMesh;
        s.material = hairShadowMaterial(this.u);
        s.layers.set(0);
        s.renderOrder = 13;
        s.frustumCulled = false;
        m.parent!.add(s);
      }
    }

    this.model.updateMatrixWorld(true);
    this.hipsRest.copy(this.bones.hips.position);
    this.sole = this.bones.ftL.getWorldPosition(v1).y;
    this.hipsY = this.hipsRest.y;
    for (const k of POSED) {
      this.cur[k] = new THREE.Quaternion();
      this.from[k] = new THREE.Quaternion();
    }
    this.setupSprings(t, byName);
    this.apply(true);
    this.settle();
  }

  /* ---------- hoạt ảnh ---------- */

  play(name: ClipName, o: { fade?: number; speed?: number; restart?: boolean } = {}) {
    if (this.clipName === name && !o.restart) {
      this.speed = o.speed ?? this.speed;
      return;
    }
    for (const k of POSED) this.from[k].copy(this.cur[k]);
    this.fromY = this.hipsY;
    this.move = moveOf(name);
    this.clip = this.move ? CLIPS.stand : ((CLIPS as Record<string, Clip>)[name] ?? CLIPS.stand);
    if (!this.move) this.unlimb();
    this.clipName = name;
    this.t = 0;
    this.speed = o.speed ?? 1;
    this.fadeD = o.fade ?? 0.09;
    this.fadeT = 0;
    this.acc = 1;
  }

  private unlimb() {
    if (!this.limb) return;
    this.limb = false;
    for (const n of ['uaR', 'uaL', 'ulR', 'ulL', 'head', 'haR', 'haL', 'ftR', 'ftL']) this.bones[n].scale.set(1, 1, 1);
  }

  get done() {
    if (this.move) return !this.move.loop && this.t >= (this.move.n - 1) / this.move.fps;
    const k = this.clip.keys;
    return !this.clip.loop && this.t >= k[k.length - 1][0];
  }

  setFace(f: Face, now = false) {
    this.face = f;
    if (now) {
      this.faceW = { ...FACES[f] };
      this.pushFace();
    }
  }

  private pushFace() {
    for (const m of this.faces) {
      const d = m.morphTargetDictionary!;
      const w = m.morphTargetInfluences!;
      for (const [k, i] of Object.entries(d)) w[i] = this.faceW[k] ?? 0;
    }
  }

  /** Anime smear: elongate the striking limb for a single drawn frame. */
  stretch(kind: Smear, wait: number, hold: number) {
    this.resetStretch();
    this.smear = { kind, wait, hold };
  }
  resetStretch() {
    this.smear = null;
    for (const b of this.stretched) b.scale.set(1, 1, 1);
    this.stretched = [];
  }
  resetScale() {
    this.resetStretch();
    for (const n of POSED) this.bones[n]?.scale.set(1, 1, 1);
  }
  private tickSmear(dt: number) {
    const s = this.smear;
    if (!s) return;
    if (s.wait > 0) {
      s.wait -= dt;
      if (s.wait > 0) return;
      const side = s.kind.endsWith('R') ? 'R' : 'L';
      const arm = s.kind.startsWith('arm');
      const a = this.bones[(arm ? 'la' : 'll') + side];
      const b = this.bones[(arm ? 'ha' : 'ft') + side];
      a.scale.set(arm ? 1.34 : 1.1, arm ? 1.08 : 1.32, 1.08);
      b.scale.setScalar(1.36);
      this.stretched = [a, b];
      return;
    }
    s.hold -= dt;
    if (s.hold <= 0) this.resetStretch();
  }

  update(dt: number) {
    if (dt <= 0) return;
    this.tickSmear(dt);
    this.t += dt * this.speed;
    this.fadeT += dt;
    this.blinkT -= dt;
    if (this.blinkT < -0.12) this.blinkT = 1.6 + ((this.t * 7.31) % 2.6);
    const step = this.limited ? 1 / (this.move?.fps ?? this.clip.fps ?? 12) - 1e-4 : 0;
    this.acc += dt;
    if (this.acc < step) return;
    const used = Math.min(this.acc, 0.12);
    this.acc = 0;
    this.apply(false);
    const n = used > 0.05 ? 2 : 1;
    for (let i = 0; i < n; i++) this.springs(used / n);
    const tgt = FACES[this.face];
    const keys = new Set([...Object.keys(this.faceW), ...Object.keys(tgt)]);
    const w: Record<string, number> = {};
    for (const k of keys) w[k] = (this.faceW[k] ?? 0) + ((tgt[k] ?? 0) - (this.faceW[k] ?? 0)) * 0.6;
    if (this.blinkT < 0 && (this.face === 'calm' || this.face === 'smug')) w.Fcl_EYE_Close = 1;
    this.faceW = w;
    this.pushFace();
  }

  private apply(first: boolean) {
    const f = first ? 1 : clamp(this.fadeT / Math.max(this.fadeD, 1e-3));
    const put = (n: string) => {
      if (f < 1) this.cur[n].copy(this.from[n]).slerp(q1, ease.outCubic(f));
      else this.cur[n].copy(q1);
      this.bones[n].quaternion.copy(this.cur[n]);
    };
    let mix: (x: 'fl' | 'fr' | 'ptL' | 'ptR' | 'y' | 'gnd' | 'hy') => number;
    const mv = this.move;
    if (mv) {
      const raw = Math.floor(this.t * mv.fps + 1e-3);
      const fr = mv.loop ? raw % mv.n : Math.min(raw, mv.n - 1);
      POSED.forEach((n, i) => {
        moveQuat(mv, fr, i, q1);
        put(n);
      });
      mix = (x) => moveScalar(mv, fr, SCALARS.indexOf(x));
      const k = (i: number) => moveScalar(mv, fr, i);
      const B = this.bones;
      this.limb = true;
      B.uaR.scale.set(k(7), 1, 1);
      B.uaL.scale.set(k(8), 1, 1);
      B.ulR.scale.set(1, k(9), 1);
      B.ulL.scale.set(1, k(10), 1);
      B.head.scale.setScalar(k(11));
      B.haR.scale.setScalar(k(12));
      B.haL.scale.setScalar(k(13));
      B.ftR.scale.setScalar(k(14));
      B.ftL.scale.setScalar(k(15));
    } else {
      const { keys, loop } = this.clip;
      const end = keys[keys.length - 1][0];
      const fps = this.limited ? this.clip.fps ?? 12 : 120;
      let t = Math.floor(this.t * fps + 1e-3) / fps;
      t = loop && end > 0 ? t % end : Math.min(t, end);
      let i = 0;
      while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
      const a = keys[i];
      const b = keys[Math.min(i + 1, keys.length - 1)];
      const span = b[0] - a[0];
      const k = ease[b[2] ?? 'lin'](span > 0 ? clamp((t - a[0]) / span) : 1);
      const A = bake(a[1]);
      const B = bake(b[1]);
      for (const n of POSED) {
        q1.copy(A.q[n]).slerp(B.q[n], k);
        put(n);
      }
      mix = (x) => A[x] + (B[x] - A[x]) * k;
    }
    this.curl(1, mix('fl'), mix('ptL'));
    this.curl(-1, mix('fr'), mix('ptR'));
    // Tự đặt chân: hạ hoặc nâng hông sao cho bàn chân thấp nhất chạm sàn.
    const gnd = mix('gnd');
    const hips = this.bones.hips;
    hips.position.copy(this.hipsRest);
    let y = this.hipsRest.y;
    if (gnd > 0) {
      this.model.updateMatrixWorld(true);
      const base = this.root.getWorldPosition(v4).y;
      let low = 9;
      for (const n of ['ftL', 'ftR']) {
        this.bones[n].getWorldPosition(v1);
        low = Math.min(low, v1.y - this.sole);
        const toe = this.bones[n === 'ftL' ? 'toL' : 'toR'];
        toe?.getWorldPosition(v1);
        if (toe) low = Math.min(low, v1.y - 0.028 * this.scale);
      }
      y = this.hipsRest.y - (low - base) / this.scale;
    }
    y = y * gnd + mix('hy') * (1 - gnd) + mix('y');
    this.hipsY = f < 1 ? this.fromY + (y - this.fromY) * ease.outCubic(f) : y;
    hips.position.y = this.hipsY;
    this.model.updateMatrixWorld(true);
  }

  private curl(side: number, amt: number, pt: number) {
    for (const f of this.fingers) {
      if (f.side !== side) continue;
      if (f.name === 'Thumb') {
        f.b.rotation.set(0, side * amt * (f.i === 1 ? 26 : 34) * DEG, side * amt * 18 * DEG);
        continue;
      }
      const k = f.name === 'Index' ? amt * (1 - pt) : amt;
      f.b.rotation.set(0, 0, side * k * (f.i === 1 ? 72 : 82) * DEG);
    }
  }

  /* ---------- vật lý tóc & váy ---------- */

  private setupSprings(t: CharTemplate, by: Map<string, THREE.Object3D>) {
    for (const c of t.cols) {
      const b = by.get(c.n);
      if (b) for (const [x, y, z, r] of c.c) this.balls.push({ b, o: new THREE.Vector3(x, y, z), r: r * this.scale, w: new THREE.Vector3() });
    }
    const add = (b: THREE.Object3D, s: (typeof t.springs)[number]) => {
      const child = b.children.find((c) => !(c as THREE.Mesh).isMesh);
      const tail = child ? child.position.clone() : b.position.clone().normalize().multiplyScalar(0.07);
      const len = tail.length() * this.scale;
      if (len < 1e-4) return;
      this.joints.push({ b, p: b.parent!, axis: tail.normalize(), len, q0: b.quaternion.clone(), cur: new THREE.Vector3(), prev: new THREE.Vector3(), s: s.s, g: s.g, d: s.d, r: s.r * this.scale });
      if (child) add(child, s);
    };
    for (const s of t.springs) for (const n of s.b) {
      const b = by.get(n);
      if (b) add(b, s);
    }
  }

  /** Đặt lại lò xo về tư thế nghỉ, gọi sau mỗi lần dịch chuyển tức thời. */
  settle() {
    this.root.updateMatrixWorld(true);
    for (const j of this.joints) {
      j.b.quaternion.copy(j.q0);
      j.b.updateMatrixWorld(true);
      j.cur.copy(j.axis).multiplyScalar(j.len / this.scale).applyMatrix4(j.b.matrixWorld);
      j.prev.copy(j.cur);
    }
  }

  /** Bẹp dí như tờ giấy (1 = bình thường). Lò xo tóc tạm nghỉ khi khối bị ép. */
  squash(y: number, xz = 1) {
    this.root.scale.set(xz, y, xz);
    if (Math.abs(y - xz) > 0.02) this.settle();
  }

  /** Gắn đạo cụ vào xương. */
  attach(bone: string, o: THREE.Object3D, p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], s = 1) {
    o.position.set(...p);
    o.rotation.set(...r);
    o.scale.setScalar(s);
    this.bones[bone].add(o);
    return o;
  }

  private springs(dt: number) {
    const rs = this.root.scale;
    if (Math.abs(rs.x - rs.y) > 0.02) return;
    for (const c of this.balls) c.w.copy(c.o).applyMatrix4(c.b.matrixWorld);
    for (const j of this.joints) {
      j.b.quaternion.copy(j.q0);
      j.b.updateMatrix();
      j.b.matrixWorld.multiplyMatrices(j.p.matrixWorld, j.b.matrix);
      j.b.matrixWorld.decompose(v1, q1, v2);
      const S = v2.y / this.scale;
      const L = j.len * S;
      const dir = v2.copy(j.axis).applyQuaternion(q1);
      const nx = v3.copy(j.cur).sub(j.prev).multiplyScalar(1 - j.d).add(j.cur);
      nx.addScaledVector(dir, j.s * dt * 1.4);
      nx.y -= (j.g * 0.6 + 0.12) * dt;
      nx.sub(v1).normalize().multiplyScalar(L).add(v1);
      for (const c of this.balls) {
        const d = nx.distanceTo(c.w);
        const rr = (c.r + j.r) * S;
        if (d < rr) {
          nx.sub(c.w).multiplyScalar(rr / Math.max(d, 1e-4)).add(c.w);
          nx.sub(v1).normalize().multiplyScalar(L).add(v1);
        }
      }
      j.prev.copy(j.cur);
      j.cur.copy(nx);
      q2.setFromUnitVectors(dir, nx.sub(v1).normalize());
      j.p.matrixWorld.decompose(v1, q3, v4);
      j.b.quaternion.copy(q3.invert().multiply(q2).multiply(q1));
      j.b.updateMatrix();
      j.b.matrixWorld.multiplyMatrices(j.p.matrixWorld, j.b.matrix);
    }
  }

  /* ---------- không gian ---------- */

  get pos() {
    return this.root.position;
  }
  get yaw() {
    return this.root.rotation.y;
  }
  set yaw(a: number) {
    this.root.rotation.y = a;
  }
  place(x: number, z: number, yaw = this.yaw, y = 0) {
    this.root.position.set(x, y, z);
    this.root.rotation.set(0, yaw, 0);
    this.root.updateMatrixWorld(true);
    this.settle();
  }
  faceTo(p: THREE.Vector3, k = 1) {
    this.yaw += angDiff(this.yaw, Math.atan2(p.x - this.pos.x, p.z - this.pos.z)) * k;
  }
  bone(n: string, out = new THREE.Vector3()) {
    return this.bones[n].getWorldPosition(out);
  }
  head(out = new THREE.Vector3()) {
    this.bones.head.getWorldPosition(out);
    out.y += 0.08 * this.scale;
    return out;
  }

  /** Sáng theo từng nhân vật: bám hướng cửa sổ nhưng luôn chừa một mặt sáng về phía máy quay. */
  light(cam: THREE.Camera, dt: number) {
    const e = cam.matrixWorld.elements;
    const rx = v1.set(e[0], e[1], e[2]);
    const bk = v2.set(e[8], e[9], e[10]);
    const want = G.uSun.value.dot(rx) >= 0 ? 1 : -1;
    this.lightSide += (want - this.lightSide) * Math.min(1, dt * 8 + (dt === 0 ? 1 : 0));
    const s = this.lightSide >= 0 ? Math.max(this.lightSide, 0.4) : Math.min(this.lightSide, -0.4);
    this.u.uL.value.copy(rx).multiplyScalar(s * 0.7).addScaledVector(bk, 0.5).add(v3.set(0, 0.56, 0)).normalize().lerp(G.uSun.value, 0.18).normalize();
    this.u.uRimDir.value.copy(rx).multiplyScalar(s * 0.9).addScaledVector(bk, -0.45).add(v3.set(0, 0.3, 0)).normalize();
    this.u.uShOff.value.set(-s * 0.011 * this.scale, -0.017 * this.scale);
  }

  setHull(on: boolean) {
    this.hulls.forEach((h) => (h.visible = on));
  }
}
