import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
// @ts-expect-error three chưa kèm khai báo kiểu cho module này
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import type { Assets } from './assets';
import type { Character } from './character';
import { G, GLSL_COMMON } from './glsl';
import { SHADOW_GLSL, envMaterial } from './materials';
import { boardChem, boardEng, boardLit, boardMath, calligraphy, clockFace, floorTexture, holeTexture, slogan, timetable } from './textures';
import { Rng, clamp, ease, lerp } from './util';

export const ROOM = { x: 7.2, z: 7.6, h: 4.2 };
/** Vùng đánh nhau trống ở giữa lớp. */
export const ARENA = { x: 5.75, z0: -5.35, z1: 5.6 };

type RGB = [number, number, number];

/** Gộp nhiều khối hộp cùng vật liệu vào một draw call, màu nằm ở đỉnh. */
export class Kit {
  private g: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, c: RGB) {
    const n = geo.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set(c, i * 3);
    geo.setAttribute('aCol', new THREE.BufferAttribute(a, 3));
    this.g.push(geo.index ? geo.toNonIndexed() : geo);
    return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, c: RGB, rx = 0, ry = 0, rz = 0) {
    const b = new THREE.BoxGeometry(w, h, d);
    if (rx || ry || rz) b.rotateX(rx).rotateY(ry).rotateZ(rz);
    return this.add(b.translate(x, y, z), c);
  }
  build() {
    return mergeGeometries(this.g)!;
  }
}

const WOOD: RGB = [0.83, 0.62, 0.38];
const DARKWOOD: RGB = [0.56, 0.37, 0.23];
const STEEL: RGB = [0.6, 0.65, 0.68];
const CREAM: RGB = [0.9, 0.86, 0.75];
const SASH: RGB = [0.72, 0.76, 0.78];

function deskGeometry() {
  const k = new Kit();
  k.box(0.64, 0.03, 0.44, 0, 0.71, 0, WOOD);
  k.box(0.54, 0.11, 0.36, 0, 0.63, 0.01, STEEL);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) k.box(0.028, 0.69, 0.028, sx * 0.28, 0.35, sz * 0.17, STEEL);
    k.box(0.024, 0.024, 0.36, sx * 0.28, 0.12, 0, STEEL);
  }
  k.box(0.54, 0.024, 0.024, 0, 0.12, -0.17, STEEL);
  k.box(0.24, 0.012, 0.17, -0.07, 0.732, 0.04, [0.97, 0.96, 0.9]);
  k.box(0.008, 0.01, 0.15, 0.13, 0.732, 0.05, [0.92, 0.62, 0.1], 0, 0.4);
  return k.build();
}
function chairGeometry() {
  const k = new Kit();
  k.box(0.38, 0.026, 0.37, 0, 0.43, 0, WOOD);
  k.box(0.37, 0.19, 0.022, 0, 0.72, 0.18, WOOD);
  for (const sx of [-1, 1]) {
    k.box(0.026, 0.43, 0.026, sx * 0.17, 0.215, -0.16, STEEL);
    k.box(0.026, 0.8, 0.026, sx * 0.17, 0.4, 0.17, STEEL);
  }
  return k.build();
}

/* ------------------------------------------------------------------ */
/* Bàn ghế: có hai sơ đồ, "đang học" thẳng hàng và "sàn đấu" dạt ra rìa  */
/* ------------------------------------------------------------------ */

type Slot = [number, number, number];
interface Item { p: THREE.Vector3; q: THREE.Quaternion; v: THREE.Vector3; w: THREE.Vector3; live: boolean; from: THREE.Vector3; fq: THREE.Quaternion; k: number }

const COLS = [-4.5, -2.7, -0.9, 0.9, 2.7, 4.5];
const ROWS = [-3.4, -1.7, 0, 1.7, 3.4];
/** Ghế nhân vật chính: sát cửa sổ, cuối lớp, đúng luật anime. */
export const HERO_SEAT = 24;
export const FOE_SEATS = [2, 3, 13, 16];

export class Furniture {
  readonly group = new THREE.Group();
  readonly n = 30;
  readonly rows: Slot[] = [];
  readonly arena: Slot[] = [];
  private home: Slot[] = [];
  readonly fighters: number[];
  readonly mobs: number[] = [];
  private desk: THREE.InstancedMesh;
  private chair: THREE.InstancedMesh;
  private mobMesh: THREE.InstancedMesh[] = [];
  // Each batch has a full instance list for the shadow camera, and a packed
  // list for the image camera. Both use the very same geometry and materials.
  private shadowBatches = new Map<THREE.InstancedMesh, THREE.InstancedMesh>();
  private changed = new Set<THREE.InstancedMesh>();
  private cameraVolume = new THREE.Frustum();
  private viewProjection = new THREE.Matrix4();
  private worldInstance = new THREE.Matrix4();
  private bound = new THREE.Sphere();
  private items: Item[] = [];
  private hop = new Float32Array(30);
  private hopV = new Float32Array(30);
  mode: 'rows' | 'arena' = 'rows';
  /** đẩy cả lớp dạt sát tường, dùng cho bong bóng mũi */
  squeeze = 0;
  private m = new THREE.Matrix4();
  private one = new THREE.Vector3(1, 1, 1);
  private tp = new THREE.Vector3();
  private tq = new THREE.Quaternion();
  private e = new THREE.Euler();

  constructor() {
    const mat = envMaterial({ vcol: true, paint: 0.12, fade: true });
    this.desk = new THREE.InstancedMesh(deskGeometry(), mat, this.n);
    this.chair = new THREE.InstancedMesh(chairGeometry(), mat, this.n);
    this.fighters = [HERO_SEAT, ...FOE_SEATS];
    for (const z of ROWS) for (const x of COLS) this.rows.push([x, z, 0]);
    const rim: Slot[] = [];
    for (let i = 0; i < 8; i++) rim.push([-6.5, -4.4 + i * 1.3, 0], [6.5, -4.4 + i * 1.3, 0]);
    for (let i = 0; i < 9; i++) rim.push([-5.2 + i * 1.3, 6.55, 0]);
    const loose: Slot[] = [[-4.6, 4.7, 0.5], [4.7, 3.9, -0.7], [-4.9, -3.6, 2.4], [4.6, -4.4, 0.9], [0.4, 5.2, -0.2]];
    let r = 0;
    let l = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.fighters.includes(i)) this.arena.push(loose[l++]);
      else {
        this.arena.push(rim[r++]);
        this.mobs.push(i);
      }
    }
    this.home = [...this.arena];
    for (let i = 0; i < this.n * 2; i++) {
      this.items.push({ p: new THREE.Vector3(), q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), live: false, from: new THREE.Vector3(), fq: new THREE.Quaternion(), k: 1 });
    }
    for (const m of [this.desk, this.chair]) {
      this.addBatch(m);
    }
    this.snap('rows', true);
  }

  setMobs(geos: THREE.BufferGeometry[]) {
    const mat = envMaterial({ vcol: true, bob: true, paint: 0.04, fade: true });
    geos.forEach((g, gi) => {
      const ids = this.mobs.filter((_, i) => i % geos.length === gi);
      const im = new THREE.InstancedMesh(g, mat, ids.length);
      im.userData.ids = ids;
      this.addBatch(im);
      this.mobMesh.push(im);
    });
    this.write();
  }
  showMobs(on: boolean) {
    for (const m of this.mobMesh) {
      m.visible = on;
      this.shadowBatches.get(m)!.visible = on;
    }
  }

  private addBatch(mesh: THREE.InstancedMesh) {
    mesh.geometry.computeBoundingSphere();
    mesh.frustumCulled = false;
    mesh.layers.set(0);
    const shadow = new THREE.InstancedMesh(mesh.geometry, mesh.material, mesh.count);
    shadow.frustumCulled = false;
    shadow.layers.set(1);
    this.shadowBatches.set(mesh, shadow);
    this.group.add(mesh, shadow);
  }

  /** Conservative frustum rejection, not LOD: never reject an instance
   * that can reach the image. Include the student shader's .02m Z and
   * .01m Y bob. Shadow instances and simulation are always complete. */
  prepareForCamera(cam: THREE.Camera) {
    if (!this.group.visible || !this.group.parent?.visible) return;
    cam.updateMatrixWorld();
    this.group.updateWorldMatrix(true, false);
    this.viewProjection.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.cameraVolume.setFromProjectionMatrix(this.viewProjection);
    for (const [mesh, shadow] of this.shadowBatches) {
      if (!mesh.visible) continue;
      shadow.updateWorldMatrix(false, false);
      const src = shadow.instanceMatrix.array, dst = mesh.instanceMatrix.array;
      let n = 0, dirty = false;
      for (let i = 0; i < shadow.count; i++) {
        this.m.fromArray(src, i * 16);
        this.worldInstance.multiplyMatrices(shadow.matrixWorld, this.m);
        this.bound.copy(mesh.geometry.boundingSphere!);
        this.bound.radius += 0.05;
        this.bound.applyMatrix4(this.worldInstance);
        if (!this.cameraVolume.intersectsSphere(this.bound)) continue;
        for (let k = 0; k < 16; k++) {
          const v = src[i * 16 + k], at = n * 16 + k;
          if (!Object.is(dst[at], v)) { dst[at] = v; dirty = true; }
        }
        n++;
      }
      mesh.count = n;
      if (dirty) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private writeMatrix(mesh: THREE.InstancedMesh, i: number) {
    const full = this.shadowBatches.get(mesh)!;
    const a = full.instanceMatrix.array;
    for (let k = 0; k < 16; k++) {
      const v = Math.fround(this.m.elements[k]), at = 16 * i + k;
      if (!Object.is(v, a[at])) { a[at] = v; this.changed.add(full); }
    }
  }

  private target(i: number, out: THREE.Vector3, q: THREE.Quaternion) {
    const id = i % this.n;
    const [x, z, yaw] = (this.mode === 'rows' ? this.rows : this.arena)[id];
    const back = i >= this.n ? 0.44 : 0;
    out.set(x + Math.sin(yaw) * back, 0, z + Math.cos(yaw) * back);
    if (this.squeeze > 0) {
      out.x = lerp(out.x, Math.sign(out.x || 1) * (6.75 - (i >= this.n ? 0.05 : 0)), this.squeeze * (Math.abs(x) > 3 ? 1 : 0.75));
      out.z = lerp(out.z, out.z > 0 ? 6.9 : -5.8, this.squeeze * (Math.abs(z) > 3 ? 0.8 : 0.45));
    }
    q.setFromEuler(this.e.set(0, yaw, 0));
  }

  /** Mọi thứ bật về đúng chỗ, tức thì hoặc trong 0,12 giây. */
  snap(mode: 'rows' | 'arena', now = false) {
    this.mode = mode;
    if (mode === 'arena' && now) this.arena.forEach((_, i) => (this.arena[i] = this.home[i]));
    this.items.forEach((it, i) => {
      it.live = false;
      it.v.set(0, 0, 0);
      it.w.set(0, 0, 0);
      it.from.copy(it.p);
      it.fq.copy(it.q);
      it.k = now ? 1 : 0;
      if (now) this.target(i, it.p, it.q);
    });
    this.write();
  }

  /** Bàn ghế tự trượt tới ngay dưới người vừa bấm nút Ngồi. (x, z) là vị trí người ngồi. */
  summon(id: number, x: number, z: number, yaw: number) {
    this.arena[id] = [x - Math.sin(yaw) * 0.44, z - Math.cos(yaw) * 0.44, yaw];
    for (const i of [id, id + this.n]) {
      const it = this.items[i];
      it.live = false;
      it.v.set(0, 0, 0);
      it.w.set(0, 0, 0);
      it.from.copy(it.p);
      it.fq.copy(it.q);
      it.k = 0;
    }
  }

  /** Sóng xung kích: bàn trống văng thật, bàn có người chỉ nảy lên rồi học tiếp. */
  blast(c: THREE.Vector3, power: number, radius: number, r: Rng) {
    this.items.forEach((it, i) => {
      const id = i % this.n;
      const dx = it.p.x - c.x;
      const dz = it.p.z - c.z;
      const d = Math.hypot(dx, dz);
      const f = clamp(1 - d / radius) * power;
      if (!this.fighters.includes(id)) {
        if (i < this.n) this.hopV[id] = Math.max(this.hopV[id], 0.9 + f * 0.35 + r.next() * 0.5) * (power > 1 ? 1 : 0.4);
        return;
      }
      if (f <= 0.05) return;
      it.live = true;
      it.v.set((dx / (d + 0.2)) * f * 2.2 + r.range(-0.6, 0.6), 1.6 + f * r.range(0.7, 1.4), (dz / (d + 0.2)) * f * 2.2 + r.range(-0.6, 0.6));
      it.w.set(r.range(-7, 7), r.range(-5, 5), r.range(-7, 7)).multiplyScalar(0.4 + f * 0.25);
    });
  }

  private corner = new THREE.Vector3();
  private axis = new THREE.Vector3();
  private dq = new THREE.Quaternion();
  update(dt: number) {
    if (dt <= 0) return;
    for (let i = 0; i < this.n; i++) {
      if (this.hop[i] > 0 || this.hopV[i] > 0) {
        this.hopV[i] -= 9.8 * dt;
        this.hop[i] = Math.max(0, this.hop[i] + this.hopV[i] * dt);
        if (this.hop[i] === 0) this.hopV[i] = 0;
      }
    }
    this.items.forEach((it, i) => {
      if (!it.live) {
        this.target(i, this.tp, this.tq);
        it.k = Math.min(1, it.k + dt / 0.12);
        const k = it.k < 1 ? ease.outBack(it.k) : 1;
        it.p.lerpVectors(it.from, this.tp, k);
        it.q.slerpQuaternions(it.fq, this.tq, Math.min(1, k));
        if (it.k >= 1) {
          it.from.copy(it.p);
          it.fq.copy(it.q);
        }
        return;
      }
      const isChair = i >= this.n;
      const hx = isChair ? 0.19 : 0.32;
      const hy = isChair ? 0.4 : 0.36;
      const hz = isChair ? 0.19 : 0.22;
      it.v.y -= 11 * dt;
      it.p.addScaledVector(it.v, dt);
      const wl = it.w.length();
      if (wl > 1e-3) it.q.premultiply(this.dq.setFromAxisAngle(this.axis.copy(it.w).divideScalar(wl), wl * dt)).normalize();
      // p là tâm đáy khi đứng thẳng; kiểm tra góc thấp nhất của hộp bao.
      let low = 9;
      for (let c = 0; c < 8; c++) {
        this.corner.set(c & 1 ? hx : -hx, c & 2 ? hy * 2 : 0, c & 4 ? hz : -hz).applyQuaternion(it.q);
        low = Math.min(low, this.corner.y);
      }
      if (it.p.y + low < 0) {
        it.p.y = -low;
        if (it.v.y < 0) it.v.y *= -0.28;
        it.v.x *= 0.7;
        it.v.z *= 0.7;
        it.w.multiplyScalar(0.62);
        // Ngả về mặt phẳng gần nhất để không đứng chênh vênh trên một góc.
        let best = -2;
        for (const a of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          this.corner.set(a[0], a[1], a[2]).applyQuaternion(it.q);
          if (this.corner.y > best) {
            best = this.corner.y;
            this.axis.copy(this.corner);
          }
        }
        this.dq.setFromUnitVectors(this.axis, this.tp.set(0, 1, 0));
        this.tq.identity().slerp(this.dq, 0.3);
        it.q.premultiply(this.tq);
      }
      if (Math.abs(it.p.x) > ROOM.x - 0.3) {
        it.p.x = Math.sign(it.p.x) * (ROOM.x - 0.3);
        it.v.x *= -0.4;
      }
      if (Math.abs(it.p.z) > ROOM.z - 0.4) {
        it.p.z = Math.sign(it.p.z) * (ROOM.z - 0.4);
        it.v.z *= -0.4;
      }
    });
    this.write();
  }

  private write() {
    for (let i = 0; i < this.n * 2; i++) {
      const it = this.items[i];
      const id = i % this.n;
      this.tp.copy(it.p);
      this.tp.y += this.hop[id];
      this.m.compose(this.tp, it.q, this.one);
      this.writeMatrix(i < this.n ? this.desk : this.chair, id);
    }
    for (const im of this.mobMesh) {
      (im.userData.ids as number[]).forEach((id, j) => {
        const it = this.items[id + this.n];
        this.tp.copy(it.p);
        this.tp.y += this.hop[id] * 1.25;
        this.m.compose(this.tp, it.q, this.one);
        this.writeMatrix(im, j);
      });
    }
    for (const m of this.changed) m.instanceMatrix.needsUpdate = true;
    this.changed.clear();
  }
}

/** Nung một nhân vật đang ngồi thành học sinh quần chúng: không mặt mũi, vài nghìn tam giác, một draw call. */
export async function bakeMob(ch: Character, hair: RGB): Promise<THREE.BufferGeometry> {
  await MeshoptSimplifier.ready;
  const COL: Record<string, RGB> = { FACE: [0.93, 0.8, 0.74], BODY: [0.93, 0.8, 0.74], TOPS: [0.33, 0.35, 0.45], NECK: [0.75, 0.42, 0.34], BOTTOMS: [0.24, 0.25, 0.34], SHOES: [0.26, 0.2, 0.2], HAIR: hair, HAIRBACK: hair };
  ch.root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const out: THREE.BufferGeometry[] = [];
  ch.model.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const kind = (m.material as THREE.Material).name;
    const c = COL[kind];
    if (!c) return;
    const n = m.geometry.attributes.position.count;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld);
      p.set([v.x, v.y, v.z], i * 3);
    }
    let g: THREE.BufferGeometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setIndex(m.geometry.index!.clone());
    g = mergeVertices(g, 0.0012);
    const idx = new Uint32Array(g.index!.array);
    const ratio = kind.startsWith('HAIR') ? 0.2 : kind === 'TOPS' ? 0.22 : 0.16;
    const [ni] = MeshoptSimplifier.simplify(idx, g.attributes.position.array as Float32Array, 3, Math.floor((idx.length * ratio) / 3) * 3, 0.04);
    g.setIndex(new THREE.BufferAttribute(ni, 1));
    g.computeVertexNormals();
    const k = g.attributes.position.count;
    const col = new Float32Array(k * 3);
    const bob = new Float32Array(k);
    for (let i = 0; i < k; i++) {
      const y = g.attributes.position.getY(i);
      // áo sơ mi trắng ở tay, gi-lê ở thân: đủ để đọc ra đồng phục từ xa
      const sleeve = kind === 'TOPS' && Math.abs(g.attributes.position.getX(i)) > 0.135;
      col.set(sleeve ? [0.93, 0.92, 0.94] : c, i * 3);
      bob[i] = clamp((y - 0.85) / 0.35);
    }
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aBob', new THREE.BufferAttribute(bob, 1));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(k * 2), 2));
    out.push(g);
  });
  return mergeGeometries(out)!;
}

/* ------------------------------------------------------------------ */

export type MoodId = 'dusk' | 'day' | 'night';
interface MoodDef { sun: number[]; lit: number[]; sh: number[]; shaft: number[]; sky: number[]; wall: number[]; ceil: number[]; floor: number[]; curtain: number[]; par1: number[]; par2: number[]; void: number[]; rim: number[]; bloom: number }
/** Ba "tiết học": cùng một căn phòng, ba bộ ánh sáng tô tay. */
export const MOODS: Record<MoodId, MoodDef> = {
  dusk: { sun: [-0.9, 0.42, 0.2], lit: [1.36, 1.1, 0.8], sh: [0.85, 0.75, 0.92], shaft: [1, 0.74, 0.4], sky: [1.1, 1.08, 1.04], wall: [0.9, 0.86, 0.75], ceil: [0.88, 0.85, 0.82], floor: [1, 1, 1], curtain: [0.98, 0.91, 0.76], par1: [1, 0.6, 0.26], par2: [0.66, 0.6, 0.9], void: [0.17, 0.11, 0.21], rim: [1, 0.76, 0.42], bloom: 0.42 },
  day: { sun: [-0.8, 0.52, -0.2], lit: [1.3, 1.22, 1.06], sh: [0.9, 0.95, 1.07], shaft: [0.9, 0.96, 1], sky: [1.04, 1.04, 1.04], wall: [0.92, 0.94, 0.93], ceil: [0.92, 0.95, 0.98], floor: [1.02, 0.98, 0.92], curtain: [0.92, 0.97, 1], par1: [0.5, 0.75, 1], par2: [0.74, 0.84, 1], void: [0.13, 0.2, 0.34], rim: [1, 0.97, 0.86], bloom: 0.3 },
  night: { sun: [-0.76, 0.56, 0.3], lit: [0.82, 1.0, 1.36], sh: [0.6, 0.57, 0.92], shaft: [0.45, 0.62, 1], sky: [1.15, 1.12, 1.2], wall: [0.78, 0.8, 0.9], ceil: [0.86, 0.9, 1], floor: [0.86, 0.82, 0.92], curtain: [0.62, 0.52, 0.8], par1: [0.3, 0.45, 1], par2: [0.6, 0.52, 0.94], void: [0.07, 0.06, 0.16], rim: [0.62, 0.86, 1.05], bloom: 0.5 },
};

type WallId = 'win' | 'door' | 'front' | 'back' | 'ceil';
export type BoardId = 'math' | 'lit' | 'chem' | 'eng';

export class Classroom {
  readonly group = new THREE.Group();
  readonly fur = new Furniture();
  readonly reveal = { value: 0 };
  readonly walls: Record<WallId, THREE.Mesh[]> = { win: [], door: [], front: [], back: [], ceil: [] };
  private boards: Record<BoardId, THREE.Texture>;
  private boardMat: THREE.ShaderMaterial;
  private shaftMat: THREE.ShaderMaterial;
  private shaft: THREE.Mesh;
  private wallMat: THREE.ShaderMaterial;
  private ceilMat: THREE.ShaderMaterial;
  private floorMat: THREE.ShaderMaterial;
  private curMat: THREE.ShaderMaterial;
  private skyMat: THREE.ShaderMaterial;
  private hole: THREE.Mesh;
  private holeMat: THREE.ShaderMaterial;
  private rowsN = 12;
  readonly lamps: THREE.Mesh;
  mood: MoodId = 'dusk';

  constructor(private a: Assets) {
    const g = this.group;
    const { x: X, z: Z, h: H } = ROOM;
    const mesh = (wall: WallId | null, geo: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
      const o = new THREE.Mesh(geo, m);
      if (cast) o.layers.enable(1);
      o.frustumCulled = false;
      if (wall) this.walls[wall].push(o);
      g.add(o);
      return o;
    };

    const fg = new THREE.PlaneGeometry(X * 2, Z * 2).rotateX(-Math.PI / 2);
    const uv = fg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.8, uv.getY(i) * 2.8);
    this.floorMat = envMaterial({ map: floorTexture(), paint: 0.16 });
    mesh(null, fg, this.floorMat, false);
    // hành lang bao quanh, chỉ thấy khi máy quay lùi ra ngoài tường
    mesh(null, new THREE.RingGeometry(1, 2.6, 4, 1).rotateZ(Math.PI / 4).scale(X * Math.SQRT2, Z * Math.SQRT2, 1).rotateX(-Math.PI / 2).translate(0, -0.02, 0), envMaterial({ color: [0.42, 0.37, 0.46], paint: 0.12, out: true }), false);

    this.wallMat = envMaterial({ color: CREAM, paint: 0.08 });
    mesh(null, new THREE.PlaneGeometry(X * 2, H).translate(0, H / 2, -Z), this.wallMat, false);
    mesh(null, new THREE.PlaneGeometry(X * 2, H).rotateY(Math.PI).translate(0, H / 2, Z), this.wallMat, false);
    mesh(null, new THREE.PlaneGeometry(Z * 2, H).rotateY(-Math.PI / 2).translate(X, H / 2, 0), this.wallMat, false);
    this.ceilMat = envMaterial({ color: [0.88, 0.85, 0.82], paint: 0.05 });
    mesh(null, new THREE.PlaneGeometry(X * 2 + 3, Z * 2 + 3).rotateX(Math.PI / 2).translate(0, H, 0), this.ceilMat);

    /* Tường cửa sổ bên trái học sinh: chuẩn lớp học Nhật từ năm 1895. */
    const win = new Kit();
    const wx = -X - 0.09;
    const y0 = 0.95;
    const y1 = 3.35;
    win.box(0.18, y0, Z * 2, wx, y0 / 2, 0, CREAM);
    win.box(0.18, H - y1, Z * 2, wx, (H + y1) / 2, 0, CREAM);
    win.box(0.3, 0.05, Z * 2, wx + 0.1, y0 + 0.02, 0, [0.78, 0.76, 0.7]);
    const bays = 6;
    const bw = (Z * 2) / bays;
    for (let i = 0; i <= bays; i++) win.box(0.22, y1 - y0, 0.26, wx, (y0 + y1) / 2, -Z + i * bw, CREAM);
    for (let i = 0; i < bays; i++) {
      const c = -Z + (i + 0.5) * bw;
      const w = bw - 0.26;
      for (const s of [-1, 0, 1]) win.box(0.05, y1 - y0, 0.055, wx, (y0 + y1) / 2, c + (s * w) / 2, SASH);
      for (const y of [y0 + 0.05, 2.68, y1 - 0.03]) win.box(0.05, 0.05, w, wx, y, c, SASH);
    }
    mesh('win', win.build(), envMaterial({ vcol: true, paint: 0.06 }));

    const cur: THREE.BufferGeometry[] = [];
    for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) {
      const c = new THREE.PlaneGeometry(0.46, 2.46, 22, 8);
      const p = c.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const u = p.getX(k) / 0.46;
        const v = p.getY(k) / 2.46;
        const pinch = 1 - 0.55 * Math.exp(-Math.pow((v + 0.08) * 7, 2));
        p.setXYZ(k, u * 0.46 * pinch, p.getY(k), Math.sin(u * 26) * 0.035 * pinch);
      }
      c.computeVertexNormals();
      c.rotateY(Math.PI / 2).translate(-X + 0.1, 2.2, clamp(-Z + i * bw + s * 0.24, -Z + 0.22, Z - 0.22));
      cur.push(c.toNonIndexed());
    }
    this.curMat = envMaterial({ color: [0.98, 0.91, 0.76], side: THREE.DoubleSide, paint: 0.05 });
    mesh('win', mergeGeometries(cur)!, this.curMat);

    /* Tường hành lang */
    const d = new Kit();
    const cx = X - 0.03;
    d.box(0.06, 0.98, Z * 2, cx, 0.49, 0, [0.74, 0.58, 0.4]).box(0.09, 0.05, Z * 2, cx, 1, 0, DARKWOOD);
    for (const dz of [-5.9, 5.7]) {
      for (const s of [-1, 1]) {
        d.box(0.07, 2.2, 0.9, cx - 0.03 - (s > 0 ? 0.03 : 0), 1.1, dz + s * 0.45, [0.86, 0.72, 0.5]);
        d.box(0.08, 0.66, 0.52, cx - 0.035 - (s > 0 ? 0.03 : 0), 1.6, dz + s * 0.45, [0.62, 0.74, 0.78]);
        d.box(0.1, 0.16, 0.05, cx - 0.05 - (s > 0 ? 0.03 : 0), 1.08, dz - s * 0.06, DARKWOOD);
      }
      d.box(0.12, 0.09, 2.02, cx - 0.03, 2.26, dz, DARKWOOD);
      for (const s of [-1, 1]) d.box(0.12, 2.26, 0.08, cx - 0.03, 1.13, dz + s * 0.97, DARKWOOD);
    }
    for (let i = 0; i < 4; i++) {
      const z = -3.35 + i * 2.2;
      d.box(0.05, 0.84, 1.9, cx, 2.86, z, [0.74, 0.84, 0.86]);
      for (const s of [-1, 0, 1]) d.box(0.09, 0.92, 0.05, cx, 2.86, z + s * 0.97, SASH);
      for (const s of [-1, 1]) d.box(0.09, 0.05, 2, cx, 2.86 + s * 0.44, z, SASH);
    }
    d.box(0.05, 0.86, 7, cx, 1.72, -0.05, [0.42, 0.6, 0.47]);
    const pr = new Rng(21);
    for (let i = 0; i < 17; i++) d.box(0.06, pr.range(0.26, 0.42), pr.range(0.2, 0.32), cx - 0.005, 1.72 + pr.range(-0.14, 0.14), -3.25 + i * 0.4, pr.pick([[0.98, 0.97, 0.92], [1, 0.9, 0.55], [0.72, 0.86, 0.96], [1, 0.76, 0.76]] as RGB[]), pr.range(-0.05, 0.05));
    mesh('door', d.build(), envMaterial({ vcol: true, paint: 0.1 }));

    /* Bục giảng và bảng */
    const k = new Kit();
    const bz = -Z + 0.03;
    const BW = 8.6;
    k.box(BW + 0.24, 1.86, 0.05, -0.5, 2.04, bz, DARKWOOD).box(BW + 0.2, 0.05, 0.16, -0.5, 1.09, bz + 0.07, [0.72, 0.6, 0.44]);
    for (let i = 0; i < 7; i++) k.box(0.09, 0.02, 0.02, -3.2 + i * 0.13, 1.125, bz + 0.1, i % 3 === 1 ? [1, 0.88, 0.4] : i % 3 === 2 ? [1, 0.62, 0.7] : [0.98, 0.98, 0.95]);
    for (const x of [-1.2, 1.9]) k.box(0.17, 0.05, 0.08, x, 1.14, bz + 0.1, [0.25, 0.4, 0.62]);
    k.box(10.2, 0.18, 1.35, -0.4, 0.09, -Z + 0.68, [0.7, 0.5, 0.32]);
    k.box(1.2, 0.95, 0.55, 4.55, 0.48, -Z + 1.75, WOOD).box(1.3, 0.04, 0.65, 4.55, 0.97, -Z + 1.75, WOOD).box(0.28, 0.03, 0.2, 4.4, 1.01, -Z + 1.75, [0.16, 0.18, 0.24]);
    k.box(1.7, 1.2, 0.03, 5.35, 2.04, bz, [0.42, 0.6, 0.47]).box(0.56, 0.28, 0.2, 2.1, 3.62, bz + 0.06, [0.62, 0.5, 0.38]).box(2.1, 0.6, 0.03, -2.4, 3.56, bz, DARKWOOD);
    mesh('front', k.build(), envMaterial({ vcol: true, paint: 0.1 }));

    /* Tủ cuối lớp */
    const b = new Kit();
    const lz = Z - 0.22;
    const LW = 11.4;
    b.box(LW, 0.05, 0.44, -0.4, 1.16, lz, WOOD).box(LW, 0.06, 0.42, -0.4, 0.03, lz, DARKWOOD).box(LW, 1.1, 0.03, -0.4, 0.58, Z - 0.03, [0.42, 0.28, 0.2]);
    for (const y of [0.41, 0.79]) b.box(LW, 0.035, 0.42, -0.4, y, lz, WOOD);
    const bag = new Rng(4);
    for (let i = 0; i <= 20; i++) {
      const x = -0.4 - LW / 2 + i * (LW / 20);
      b.box(0.035, 1.13, 0.42, x, 0.58, lz, WOOD);
      if (i < 20) for (const y of [0.05, 0.43, 0.81]) if (bag.next() > 0.32) b.box(bag.range(0.3, 0.44), bag.range(0.18, 0.28), 0.24, x + 0.29, y + 0.13, lz + 0.04, bag.pick([[0.2, 0.24, 0.38], [0.56, 0.2, 0.2], [0.24, 0.42, 0.36], [0.3, 0.26, 0.26], [0.82, 0.68, 0.36]] as RGB[]), 0, 0, bag.range(-0.06, 0.06));
    }
    b.box(0.7, 2.1, 0.5, 6.5, 1.05, Z - 0.26, [0.62, 0.7, 0.68]).box(0.02, 1.94, 0.02, 6.5, 1.05, Z - 0.52, [0.36, 0.42, 0.42]);
    b.box(11.8, 1.12, 0.03, -0.4, 2.42, Z - 0.02, [0.42, 0.6, 0.47]);
    mesh('back', b.build(), envMaterial({ vcol: true, paint: 0.1 }));

    const lamps = new Kit();
    for (const lx of [-3.4, 0, 3.4]) for (const l of [-4.6, -0.2, 4.2]) lamps.box(0.28, 0.08, 1.7, lx, H - 0.05, l, [1.3, 1.27, 1.2]);
    this.lamps = mesh('ceil', lamps.build(), envMaterial({ vcol: true, paint: 0.02, unlit: true }), false);

    this.boards = { math: boardMath(), lit: boardLit(), chem: boardChem(), eng: boardEng() };
    this.boardMat = envMaterial({ color: [0.13, 0.33, 0.27], paint: 0.12, write: { text: this.boards.math, reveal: this.reveal, rows: this.rowsN } });
    mesh('front', new THREE.PlaneGeometry(BW, 1.68).translate(-0.5, 2.04, bz + 0.03), this.boardMat, false);

    const pic = (w: WallId, t: THREE.Texture, pw: number, ph: number, x: number, y: number, z: number, ry = 0) => mesh(w, new THREE.PlaneGeometry(pw, ph).rotateY(ry).translate(x, y, z), envMaterial({ map: t, paint: 0.03 }), false);
    pic('back', calligraphy(), 11.2, 0.95, -0.4, 2.42, Z - 0.045, Math.PI);
    pic('front', timetable(), 0.82, 1.02, 5.0, 2.04, bz + 0.02);
    pic('front', slogan(), 1.98, 0.49, -2.4, 3.56, bz + 0.02);
    mesh('front', new THREE.CircleGeometry(0.25, 24).translate(0, 3.56, bz + 0.03), envMaterial({ map: clockFace(), paint: 0 }), false).renderOrder = 1;

    this.skyMat = envMaterial({ map: a.skies.dusk, color: [1.1, 1.08, 1.04], unlit: true, paint: 0 });
    const sky = mesh(null, new THREE.PlaneGeometry(92, 51.75).rotateY(Math.PI / 2).translate(-38, 11.5, 0), this.skyMat, false);
    sky.renderOrder = -1;
    this.sky = sky;
    // Bầu trời ngoại cảnh: soi gương sang hai bên để không bao giờ lộ mép.
    const so = new THREE.PlaneGeometry(520, 300, 1, 1);
    const suv = so.attributes.uv;
    for (let i = 0; i < suv.count; i++) suv.setXY(i, (suv.getX(i) - 0.5) * 3.4 + 0.5, (suv.getY(i) - 0.2) * 3.3);
    this.skyOut = new THREE.Mesh(so.translate(0, 82, -84), this.skyMat);
    this.skyOut.frustumCulled = false;
    this.skyOut.renderOrder = -1;
    this.skyOut.visible = false;
    this.skyOut.userData.ext = true;
    g.add(this.skyOut);
    for (const t of Object.values(a.skies)) {
      t.wrapS = THREE.MirroredRepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
    }

    /* Lỗ thủng hình người trên tường sau khi "sang lớp bên cạnh" */
    this.holeMat = envMaterial({ map: holeTexture(), unlit: true, paint: 0 });
    this.hole = mesh(null, new THREE.PlaneGeometry(2.3, 2.3), this.holeMat, false);
    this.hole.visible = false;

    this.shaftMat = new THREE.ShaderMaterial({
      uniforms: { ...G, uAmt: { value: 1 }, uC: { value: new THREE.Vector3(1, 0.74, 0.4) } },
      vertexShader: `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: `${GLSL_COMMON} uniform float uAmt; uniform vec3 uC; varying vec2 vUv; varying vec3 vW; layout(location=1) out highp vec4 gAux;
        void main(){ float e=smoothstep(0.,.22,vUv.x)*smoothstep(1.,.78,vUv.x); float f=mix(1.,.12,vUv.y); float n=.6+.4*vn(vW.yz*2.4+uTick*.02);
        float a=e*f*n*.045*uAmt*(1.-min(1.,uInk+uBoard)); gl_FragColor=vec4(uC*a,1.); gAux=vec4(0.); }`,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    });
    this.shaft = mesh(null, new THREE.BufferGeometry(), this.shaftMat, false);
    this.shaft.renderOrder = 40;

    const dn = 240;
    const dp = new Float32Array(dn * 3);
    const dr = new Rng(9);
    for (let i = 0; i < dn; i++) dp.set([dr.range(-X, X * 0.7), dr.range(0.1, 3.4), dr.range(-Z, Z)], i * 3);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    const dust = new THREE.Points(dg, new THREE.ShaderMaterial({
      uniforms: { ...G },
      vertexShader: `${GLSL_COMMON} ${SHADOW_GLSL} varying float vA; void main(){ vec3 p=position; float k=h21(position.xz); float t=uTick/12.;
        p+=vec3(sin(t*.31+k*20.),sin(t*.23+k*40.)*.6,cos(t*.27+k*31.))*.22; vA=sunShadow(p,vec3(0.))*(.35+.65*k); vec4 mv=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv; gl_PointSize=clamp((2.+5.*k)*uRes.y/1080.*3./-mv.z,1.,9.); }`,
      fragmentShader: `${GLSL_COMMON} varying float vA; layout(location=1) out highp vec4 gAux; void main(){ float d=length(gl_PointCoord-.5); if(d>.5||vA<.2) discard; gl_FragColor=vec4(vec3(1.,.9,.66)*vA*.8*(1.-min(1.,uInk+uBoard)),1.); gAux=vec4(0.); }`,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthWrite: false,
    }));
    dust.frustumCulled = false;
    dust.renderOrder = 41;
    g.add(dust);
    g.add(this.fur.group);
    this.setMood('dusk');
  }
  readonly sky: THREE.Mesh;
  readonly skyOut: THREE.Mesh;

  /** Vệt nắng xuyên cửa sổ, dựng lại theo hướng mặt trời. */
  private buildShaft() {
    const { x: X, z: Z } = ROOM;
    const S = G.uSun.value;
    const bays = 6;
    const bw = (Z * 2) / bays;
    const q: number[] = [];
    const u: number[] = [];
    for (let i = 0; i < bays; i++) for (let j = 0; j < 7; j++) {
      const z = -Z + i * bw + 0.2 + (j / 6) * (bw - 0.4);
      const hit = (y: number) => [-X - (S.x * y) / S.y, 0.01, z - (S.z * y) / S.y];
      const A = [-X, 1.03, z];
      const B = [-X, 3.35, z];
      const C = hit(3.35);
      const D = hit(1.03);
      q.push(...A, ...B, ...C, ...A, ...C, ...D);
      u.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    this.shaft.geometry.dispose();
    this.shaft.geometry = g;
  }

  /** Trả về định nghĩa để World áp phần còn lại (hậu kỳ, viền sáng nhân vật). */
  setMood(id: MoodId) {
    this.mood = id;
    const m = MOODS[id];
    const set = (mat: THREE.ShaderMaterial, c: number[]) => (mat.uniforms.uColor.value as THREE.Vector3).set(c[0], c[1], c[2]);
    G.uSun.value.set(m.sun[0], m.sun[1], m.sun[2]).normalize();
    G.uEnvLit.value.set(m.lit[0], m.lit[1], m.lit[2]);
    G.uEnvSh.value.set(m.sh[0], m.sh[1], m.sh[2]);
    set(this.wallMat, m.wall);
    set(this.ceilMat, m.ceil);
    set(this.floorMat, m.floor);
    set(this.curMat, m.curtain);
    set(this.skyMat, m.sky);
    this.skyMat.uniforms.map.value = this.a.skies[id];
    (this.shaftMat.uniforms.uC.value as THREE.Vector3).set(m.shaft[0], m.shaft[1], m.shaft[2]);
    this.shaftMat.uniforms.uAmt.value = id === 'night' ? 0.7 : 1;
    this.buildShaft();
    return m;
  }

  tintSky(c: number[]) {
    (this.skyMat.uniforms.uColor.value as THREE.Vector3).set(c[0], c[1], c[2]);
  }

  /** Nhà búp bê: bức tường nào chắn giữa máy quay và sàn đấu thì ẩn ở lượt vẽ chính, vẫn giữ bóng đổ. */
  cull(p: THREE.Vector3) {
    const { x: X, z: Z, h: H } = ROOM;
    const on = (w: WallId, v: boolean) => this.walls[w].forEach((o) => (v ? o.layers.enable(0) : o.layers.disable(0)));
    on('win', p.x > -X + 0.2);
    on('door', p.x < X - 0.2);
    on('front', p.z > -Z + 0.25);
    on('back', p.z < Z - 0.55);
    on('ceil', p.y < H - 0.15);
  }

  /** Khoét lỗ hình người trên bức tường vừa bị húc thủng. */
  punchHole(side: 'x-' | 'x+' | 'z-' | 'z+' | null, at?: THREE.Vector3) {
    this.hole.visible = !!side;
    if (!side || !at) return;
    const { x: X, z: Z } = ROOM;
    const y = 1.25;
    if (side === 'x-') this.hole.position.set(-X + 0.02, y, clamp(at.z, -Z + 1.4, Z - 1.4));
    if (side === 'x+') this.hole.position.set(X - 0.16, y, clamp(at.z, -Z + 1.4, Z - 1.4));
    if (side === 'z-') this.hole.position.set(clamp(at.x, -X + 1.4, X - 1.4), y, -Z + 0.14);
    if (side === 'z+') this.hole.position.set(clamp(at.x, -X + 1.4, X - 1.4), y, Z - 0.5);
    this.hole.rotation.y = side === 'x-' ? Math.PI / 2 : side === 'x+' ? -Math.PI / 2 : side === 'z-' ? 0 : Math.PI;
  }

  setBoard(i: BoardId) {
    this.boardMat.uniforms.uText.value = this.boards[i];
    this.reveal.value = 0;
  }
  setReveal(p: number) {
    this.reveal.value = p * this.rowsN;
  }
  /** Toạ độ đầu viên phấn trên bảng ứng với tiến độ viết. */
  chalkPoint(p: number, out: THREE.Vector3) {
    const r = clamp(p) * this.rowsN;
    const col = Math.min(this.rowsN - 1, Math.floor(r));
    return out.set(-0.5 - 4.3 + ((col + 0.5) / this.rowsN) * 8.6, 2.04 + 0.84 - (r - col) * 1.68, -ROOM.z + 0.1);
  }
}
