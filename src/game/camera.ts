import * as THREE from 'three';
import { DEG, damp } from './util';

/** Một khung máy: vị trí, điểm nhìn, tiêu cự, độ nghiêng (độ). */
export interface Shot {
  p: THREE.Vector3;
  l: THREE.Vector3;
  fov: number;
  roll: number;
}
export const newShot = (): Shot => ({ p: new THREE.Vector3(0, 1.6, 5), l: new THREE.Vector3(0, 1.2, 0), fov: 42, roll: 0 });

export class Director {
  readonly cam = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 240);
  readonly shot = newShot();
  private cur = newShot();
  private shakeA = 0;
  private shakeN = 0;
  private off = new THREE.Vector3();
  private offR = 0;
  private punchA = 0;
  private kickO = new THREE.Vector3();
  /** dời khung hình sang phải/trái để chừa chỗ cho chữ, đơn vị nửa màn hình */
  shiftX = 0;
  shiftY = 0;
  /** giảm rung cho người nhạy cảm chuyển động */
  calm = false;

  shake(a: number) {
    this.shakeA = Math.max(this.shakeA, a);
  }
  /** Giật zoom: số dương lao vào, số âm bật ra. */
  punch(a: number) {
    this.punchA = a;
  }
  /** Momentum: the lens is dragged along the line of force, then springs back. */
  kick(v: THREE.Vector3) {
    this.kickO.addScaledVector(v, this.calm ? 0.25 : 1);
  }
  /** Cắt cảnh tức thì, không nội suy. */
  cut() {
    this.kickO.set(0, 0, 0);
    this.cur.p.copy(this.shot.p);
    this.cur.l.copy(this.shot.l);
    this.cur.fov = this.shot.fov;
    this.cur.roll = this.shot.roll;
  }

  update(dt: number, smooth = 0) {
    const c = this.cur;
    const s = this.shot;
    if (smooth > 0) {
      for (const k of ['x', 'y', 'z'] as const) {
        c.p[k] = damp(c.p[k], s.p[k], smooth, dt);
        c.l[k] = damp(c.l[k], s.l[k], smooth * 1.35, dt);
      }
      c.fov = damp(c.fov, s.fov, smooth, dt);
      c.roll = damp(c.roll, s.roll, smooth, dt);
    } else this.cut();
    // Rung nhảy từng nấc 24 hình/giây, giống rung khung hình vẽ tay.
    this.shakeN += dt;
    if (this.shakeN > 1 / 24) {
      this.shakeN = 0;
      const a = this.shakeA * (this.calm ? 0.2 : 1);
      this.off.set((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a * 0.4);
      this.offR = (Math.random() - 0.5) * a * 5;
    }
    this.shakeA = damp(this.shakeA, 0, 6.5, dt);
    this.punchA = damp(this.punchA, 0, 9, dt);
    this.kickO.multiplyScalar(Math.exp(-10 * dt));
    this.cam.position.copy(c.p).add(this.off).add(this.kickO);
    this.cam.up.set(0, 1, 0);
    // Nhìn thẳng đứng xuống thì "lên" phải là hướng bảng.
    if (Math.abs(c.p.x - c.l.x) + Math.abs(c.p.z - c.l.z) < 0.12) this.cam.up.set(0, 0, -1);
    this.cam.lookAt(this.off.x * 0.6 + c.l.x, this.off.y * 0.6 + c.l.y, this.off.z * 0.6 + c.l.z);
    this.cam.rotateZ((c.roll + this.offR) * DEG);
    this.cam.fov = c.fov * (1 - this.punchA);
    // Màn hình dọc: nới góc nhìn để không mất nhân vật.
    if (this.cam.aspect < 1.25) this.cam.fov = 2 * Math.atan(Math.tan((this.cam.fov * DEG) / 2) * Math.min(1.75, 1.25 / this.cam.aspect)) / DEG;
    this.cam.updateProjectionMatrix();
    this.cam.projectionMatrix.elements[8] = -this.shiftX;
    this.cam.projectionMatrix.elements[9] = -this.shiftY;
    this.cam.projectionMatrixInverse.copy(this.cam.projectionMatrix).invert();
    this.cam.updateMatrixWorld();
  }
}
