/**
 * SIGNATURE: ngôn ngữ hình ảnh của từng tướng. Không có hiệu ứng "đổi màu": mỗi môn học có luật riêng.
 *   SHINO  đường thẳng, đa giác, nhát cắt đến trước, tiếng vang đến sau, không khói
 *   FUMI   vệt cọ xơ, vương miện mực, từ ngữ rơi vãi
 *   SHIBU  nắm đấm khổng lồ, nón âm thanh, lửa, mồ hôi
 *   RIN    phản ứng ngẫu nhiên, nhầy, sao nổ, hình bị nhiễu
 *   REI    con dấu, sàn trồi, thanh đỏ, đứng hình lâu
 *   SENSEI gần như không có gì… rồi bút đỏ chấm điểm lên người bạn
 */
import * as THREE from 'three';
import type { Atk, El } from './fighters';
import type { Unit } from './fight';
import { INK_RED, INK_WHITE, INK_YELLOW, type RGB } from './fx';
import { TAU, rng } from './util';
import type { World } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Z = V(0, 0, 1);
const UP = V(0, 1, 0);
const face = (d: THREE.Vector3) => new THREE.Quaternion().setFromUnitVectors(Z, d.clone().normalize());
const poly = (n: number, r: number, a0 = 0): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [Math.cos(a0 + (i / n) * TAU) * r, Math.sin(a0 + (i / n) * TAU) * r]);
const line = (a: number, r: number, off = 0): [number, number][] => [[-Math.cos(a) * r - Math.sin(a) * off, -Math.sin(a) * r + Math.cos(a) * off], [Math.cos(a) * r - Math.sin(a) * off, Math.sin(a) * r + Math.cos(a) * off]];
const ACID: RGB[] = [[0.45, 1, 0.5], [1, 0.42, 0.82], [0.4, 0.85, 1], [1, 0.86, 0.3], [0.72, 0.5, 1]];
const PROSE = ['ALAS!', 'THUS,', 'AND SO', 'BUT WHY?', 'IRONY!', 'SIGH...', '(SIC)', 'O FATE!'];
const FORMULA = ['H2O?', 'TNT!', 'PH 14', 'NACL', 'C8H10', 'OOPS', '+HEAT'];
const VERDICT = ['REJECTED', 'VIOLATION', 'DENIED', 'LATE!', 'RULE 14', 'NO.'];
const MARKS = ['-1', '-5', '0/10', 'WHY?', 'SEE ME'];
/** nhát cắt của Shino theo clip: góc trong mặt phẳng máy, tính bằng độ */
const CUT: Record<string, number> = { sh_o1: 0, sh_o2: 90, sh_n1: 0, sh_n2: 0, sh_u1: 90, sh_u3: 90, sh_d1: 0, sh_d3: 90, sh_n3: 30, sh_a1: 0, sh_a2: 45, sh_a4: 90 };
const FIST = new Set(['sb_o1', 'sb_o2', 'sb_u3', 'sb_a4']);
const SPIN = new Set(['sb_n1', 'sb_d1', 'sb_a2', 'fu_u2', 'fu_a2', 'ri_u2', 'ri_a2', 'ri_o2']);

export class Sig {
  constructor(private w: World) {}
  private at = new Map<Unit, THREE.Vector3>();
  private n = 0;

  /* ================= di chuyển ================= */

  run(u: Unit, dt: number) {
    const { fx, snd, dir } = this.w;
    const p = u.c.pos;
    const id = u.def.id;
    const tick = (k: number) => Math.floor(u.t * k) !== Math.floor((u.t - dt) * k);
    const back = V(-Math.sin(u.c.yaw), 0, -Math.cos(u.c.yaw));
    if (id === 'shino') {
      if (tick(9)) fx.chalkPath([p.clone().addScaledVector(back, 0.1), p.clone().addScaledVector(back, 0.42)], { dur: 0.02, life: 0.55, w: 0.028, col: [0.75, 0.88, 1] });
      if (tick(3.33)) snd.ruler(0.18);
    } else if (id === 'fumi') {
      const last = this.at.get(u);
      if (tick(12)) {
        const q = p.clone().addScaledVector(back, 0.75);
        if (last && last.distanceTo(q) < 1.6) fx.chalkPath([last, q], { dur: 0.02, life: 1.1, w: 0.1 + 0.05 * Math.sin(u.t * 9), col: [0.12, 0.08, 0.18] });
        this.at.set(u, q);
      }
      if (tick(2.4)) snd.brush();
    } else if (id === 'shibu') {
      if (tick(14.3)) {
        snd.foot();
        fx.smoke(p.clone().addScaledVector(back, 0.35), 2, { spread: 1.5, size: 0.2, life: 0.4, up: 0.9 });
      }
      if (tick(7)) fx.streaks(p.clone().setY(rng.range(0.7, 1.5)).addScaledVector(back, 0.3), 2, 4, [[0.7, 0.92, 1], [1, 1, 1]], back.clone().setY(0.5));
    } else if (id === 'rin') {
      const wob = Math.cos(u.t * 9.5) * dt * 1.7;
      p.x += Math.cos(u.c.yaw) * wob;
      p.z -= Math.sin(u.c.yaw) * wob;
      if (tick(7)) {
        fx.mesh('goo', { at: p.clone().add(V(rng.range(-0.3, 0.3), rng.range(0.6, 1.5), rng.range(-0.3, 0.3))), s: rng.range(0.05, 0.11), tint: rng.pick(ACID), life: 0.55, line: 1.6, tick: (m, _k, t) => (m.obj.position.y += t * 0.03) });
        snd.foot();
      }
    } else if (id === 'rei') {
      if (tick(4.17)) {
        snd.stomp();
        dir.shake(0.045);
        fx.crack(p.clone().addScaledVector(back, -0.25), 0.42, 1.1);
        fx.smoke(p.clone().addScaledVector(back, -0.25), 3, { ring: true, spread: 1.6, size: 0.12, life: 0.3, up: 0.3 });
      }
    } else if (tick(7)) snd.scratch();
  }

  step(u: Unit, d: THREE.Vector3) {
    const { fx, snd, ghosts } = this.w;
    const id = u.def.id;
    const p = u.c.pos.clone();
    if (id !== 'sensei') snd.dash();
    if (id === 'shino') {
      const to = p.clone().addScaledVector(d, 2.2);
      const s = V(-d.z, 0, d.x).multiplyScalar(0.2);
      fx.chalkPath([p, to], { dur: 0.05, life: 0.6, w: 0.03, col: [0.75, 0.9, 1] });
      fx.chalkPath([to.clone().addScaledVector(d, -0.3).add(s), to, to.clone().addScaledVector(d, -0.3).sub(s)], { dur: 0.08, life: 0.6, w: 0.03, col: [0.75, 0.9, 1] });
    } else if (id === 'fumi') fx.mesh('swirl', { at: p.clone().setY(0.1), s: (k) => 0.7 + k * 0.7, tint: [0.42, 0.28, 0.6], life: 0.42, tick: (m) => (m.obj.rotation.y += 0.35) });
    else if (id === 'shibu') fx.mesh('sonic', { at: p.clone().setY(0.8), q: face(d), s: (k) => 0.4 + k * 0.9, tint: [1, 0.96, 0.86], life: 0.26 });
    else if (id === 'rin') {
      fx.text('WHOA!', { at: p.clone().setY(1.95), size: 0.2, a: INK_WHITE[0], b: rng.pick(ACID), life: 0.5 });
      fx.mesh('goo', { at: p.clone().setY(0.06), s: (k) => [0.5 + k * 0.3, 0.12, 0.5 + k * 0.3], tint: rng.pick(ACID), life: 0.7 });
    } else if (id === 'rei') {
      snd.stomp();
      fx.mesh('quake', { at: p.setY(-0.08), s: (k) => 0.42 * Math.min(1, k * 8), tint: [0.95, 0.72, 0.7], life: 0.34 });
    } else {
      snd.glint();
      ghosts.spawn(u.a, [0.7, 0.86, 0.8], 0.5);
      fx.strokes(p.setY(1), [poly(30, 0.5)], { w: 0.02, col: [0.85, 1, 0.92], life: 0.35, dur: 0.1 });
    }
  }
  /** Cùng một quãng đường, sáu cách đi khác nhau. */
  stepMove(u: Unit, k: number, boost: number, dt: number) {
    const id = u.def.id;
    const p = u.c.pos;
    const D = 2.14 * boost;
    let f = 1 - k * 0.45;
    let side = 0;
    if (id === 'shino') f = k < 0.55 ? 1.42 : 0;
    else if (id === 'fumi') side = Math.cos(k * Math.PI) * 5;
    else if (id === 'shibu') f = 1.05 - k * 0.3;
    else if (id === 'rin') side = Math.sin(k * 15) * 5;
    else if (id === 'rei') f = 0.95 - k * 0.4;
    else f = k > 0.4 && k < 0.6 ? 3.9 : 0;
    const sp = (D / 0.186) * f;
    p.x += (u.kx * sp - u.kz * side) * dt;
    p.z += (u.kz * sp + u.kx * side) * dt;
    if (id === 'sensei') u.a.root.visible = !(k > 0.3 && k < 0.7);
    else if (id !== 'rei' && Math.floor(k * 4) !== Math.floor((k - dt / 0.24) * 4)) this.w.ghosts.spawn(u.a, id === 'rin' ? rng.pick(ACID) : u.def.rgb, id === 'shino' ? 0.34 : 0.18);
    if (k + dt / 0.24 >= 1) u.a.root.visible = true;
  }

  jump(u: Unit) {
    const { fx } = this.w;
    const p = u.c.pos.clone();
    const id = u.def.id;
    if (id === 'shino') fx.strokes(p.clone().setY(1.1), [[[0, -1.1], [0, 1.3]], [[-0.16, 1.05], [0, 1.3], [0.16, 1.05]]], { w: 0.022, col: [0.8, 0.92, 1], life: 0.45, dur: 0.1 });
    else if (id === 'fumi') fx.mesh('crown', { at: p, s: (k) => [0.35 + k * 0.4, 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.2)) + 0.05, 0.35 + k * 0.4], life: 0.4 });
    else if (id === 'shibu') {
      fx.ring(p, 1.5, 0.25, [1, 0.72, 0.35]);
      fx.smoke(p, 7, { ring: true, spread: 3, size: 0.18, life: 0.35 });
    } else if (id === 'rin') fx.mesh('star', { at: p.setY(0.15), s: (k) => 0.3 + k * 0.7, tint: rng.pick(ACID), life: 0.24 });
    else if (id === 'rei') fx.mesh('quake', { at: p.setY(-0.06), s: 0.4, tint: [0.95, 0.75, 0.72], life: 0.35 });
  }

  /** Bùng ra khỏi vạch: xuất phát của cú lao. */
  dashOut(u: Unit) {
    const { fx, snd, w } = { fx: this.w.fx, snd: this.w.snd, w: this.w };
    const d = V(Math.sin(u.c.yaw), 0, Math.cos(u.c.yaw));
    const p = u.c.pos.clone();
    const c = p.clone().setY(p.y + 1);
    const id = u.def.id;
    snd.dash();
    if (id === 'shino') {
      snd.ruler(1);
      fx.chalkPath([p.clone().setY(0), p.clone().setY(0).addScaledVector(d, 7)], { dur: 0.06, life: 0.8, w: 0.035, col: [0.7, 0.88, 1] });
      fx.strokes(c, [poly(3, 0.9, Math.PI / 2), poly(4, 0.7, Math.PI / 4)], { w: 0.025, col: [0.8, 0.92, 1], life: 0.4, dur: 0.06, spin: 1.2, grow: 0.8 });
    } else if (id === 'fumi') {
      snd.brush();
      fx.mesh('crown', { at: p.clone().setY(0), s: (k) => 0.7 + k * 0.9, life: 0.45 });
      fx.chalkPath(Array.from({ length: 15 }, (_, i) => p.clone().setY(0).addScaledVector(d, i * 0.48).add(V(-d.z, 0, d.x).multiplyScalar(Math.sin(i * 0.8) * 0.3))), { dur: 0.3, life: 2.4, w: 0.24, col: [0.11, 0.07, 0.17] });
    } else if (id === 'shibu') {
      snd.boom();
      for (let i = 0; i < 3; i++) fx.mesh('sonic', { at: c.clone().addScaledVector(d, i * 0.75), q: face(d), s: (k) => 0.4 + i * 0.12 + k * 1.2, tint: [1, 0.94, 0.8], life: 0.3 + i * 0.06 });
      fx.smoke(p, 12, { ring: true, spread: 4, size: 0.28, life: 0.5 });
      w.dir.shake(0.18);
    } else if (id === 'rin') {
      snd.boom();
      w.glitch(0.6, 0.18);
      const b = c.clone().addScaledVector(d, -0.5);
      fx.mesh('star', { at: b, s: (k) => 0.6 + k * 1.3, tint: [1, 0.85, 0.75], life: 0.3 });
      ACID.forEach((col) => fx.smoke(b, 4, { spread: 3.4, size: 0.34, life: 0.6, col }));
    } else if (id === 'rei') {
      snd.stamp();
      fx.mesh('quake', { at: p.clone().setY(-0.05), s: 0.75, tint: [1, 0.66, 0.62], life: 0.5 });
      w.dir.shake(0.22);
    } else {
      snd.clock();
      w.split(0.03);
      w.ghosts.spawn(u.a, [0.6, 0.8, 0.75], 0.8);
      const m = fx.mesh('clock', { at: c.clone().addScaledVector(d, -0.4), s: (k) => 0.5 + k * 0.25, life: 0.5, tick: (x) => x.obj.quaternion.copy(w.dir.cam.quaternion) });
      m.obj.quaternion.copy(w.dir.cam.quaternion);
    }
  }
  dashTrail(u: Unit) {
    const { fx, ghosts } = this.w;
    const d = V(Math.sin(u.c.yaw), 0, Math.cos(u.c.yaw));
    const p = u.c.pos.clone();
    const id = u.def.id;
    this.n++;
    if (id === 'shino') {
      ghosts.spawn(u.a, [0.62, 0.84, 1], 0.42);
    } else if (id === 'fumi') {
      fx.splash(p.setY(p.y + 0.4), d.clone().multiplyScalar(-1).setY(0.8), 3);
      if (this.n % 2) fx.exams(p, 1, 2);
    } else if (id === 'shibu') {
      ghosts.spawn(u.a, [1, 0.6, 0.25], 0.16);
      fx.mesh(this.n % 2 ? 'flame0' : 'flame1', { at: p.setY(p.y + 0.9).addScaledVector(d, -0.5), q: face(V(-d.x, 0.25, -d.z)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)), s: 0.6, life: 0.3 });
    } else if (id === 'rin') {
      fx.mesh(this.n % 3 ? 'goo' : 'star', { at: p.add(V(rng.range(-0.3, 0.3), rng.range(0.4, 1.5), rng.range(-0.3, 0.3))), s: rng.range(0.2, 0.42), tint: rng.pick(ACID), life: 0.4 });
      ghosts.spawn(u.a, rng.pick(ACID), 0.2);
    } else if (id === 'rei') {
      // thanh ray: sàn bật lên hai bên đường đi thẳng băng
      for (const s of [-1, 1]) fx.crack(p.clone().setY(0).add(V(-d.z * 0.5 * s, 0, d.x * 0.5 * s)), 0.5, 1.2);
      fx.strokes(p.setY(p.y + rng.range(0.4, 1.6)), [[[-0.6, 0], [0.6, 0]]], { q: face(V(-d.z, 0, d.x)), w: 0.05, col: [0.9, 0.12, 0.18], life: 0.22, dur: 0.03, solid: true });
    } else if (this.n % 3 === 0) {
      ghosts.spawn(u.a, [0.6, 0.78, 0.74], 0.5);
    }
  }

  charge(u: Unit) {
    const { fx, snd } = this.w;
    const p = u.c.pos.clone();
    const id = u.def.id;
    this.n++;
    if (id === 'shino') {
      if (this.n % 4 === 0) fx.strokes(p.setY(1.05), [poly(3 + (this.n / 4) % 5, 0.95, this.n)], { w: 0.018, col: [0.7, 0.9, 1], life: 0.7, dur: 0.2, spin: 0.8, grow: -0.7 });
    } else if (id === 'fumi') {
      if (this.n % 3 === 0) fx.text(rng.pick(PROSE), { at: p.clone().add(V(rng.range(-0.8, 0.8), rng.range(0.2, 1.2), rng.range(-0.4, 0.4))), size: 0.13, a: [0.5, 0.35, 0.7], b: [0.14, 0.09, 0.22], life: 0.8, rise: 0.7, calm: true, yaw: 0 });
    } else if (id === 'shibu') {
      fx.streaks(p.setY(1.5), 3, 3.4, [[0.7, 0.92, 1], [1, 1, 1]], UP);
      if (this.n % 3 === 0) fx.smoke(u.c.pos, 2, { spread: 1.7, size: 0.16, life: 0.35 });
    } else if (id === 'rin') {
      fx.mesh('goo', { at: p.add(V(rng.range(-0.5, 0.5), rng.range(0.8, 1.7), rng.range(-0.5, 0.5))), s: rng.range(0.06, 0.18), tint: rng.pick(ACID), life: 0.5, line: 1.6 });
      if (this.n % 5 === 0) snd.fizz();
    } else if (id === 'rei') {
      if (this.n % 6 === 0) {
        fx.strokes(p.setY(0.03), [poly(4, 1.1, Math.PI / 4)], { q: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2), w: 0.05, col: [0.92, 0.14, 0.2], life: 0.5, dur: 0.1, solid: true, grow: 0.5 });
        snd.stomp();
      }
    } else if (this.n % 8 === 0) {
      snd.clock();
      fx.text('...', { at: p.add(V(0.2, 1.75, 0)), size: 0.16, a: INK_WHITE[0], b: INK_WHITE[1], life: 0.5, calm: true, yaw: 0, tilt: 0 });
    }
  }

  /** Hào quang thức tỉnh, gọi 8 lần mỗi giây. */
  aura(u: Unit) {
    const { fx, ghosts } = this.w;
    const p = u.c.pos.clone();
    const id = u.def.id;
    this.n++;
    if (id === 'shino') {
      const names = ['w_tet', 'w_cube', 'w_pyr', 'w_ico'] as const;
      if (this.n % 2) fx.mesh(names[(this.n >> 1) % 4], { at: p.clone().add(V(Math.cos(this.n) * 0.8, rng.range(0.4, 1.7), Math.sin(this.n) * 0.8)), s: 0.13, tint: [0.7, 0.9, 1], life: 0.8, line: 0, flat: true, tick: (m) => m.obj.rotateY(0.06) });
    } else if (id === 'fumi') {
      fx.splash(p.clone().add(V(rng.range(-0.4, 0.4), 0.1, rng.range(-0.4, 0.4))), UP, 2);
      if (this.n % 6 === 0) fx.ink(p, 0.55, 1.6);
    } else if (id === 'shibu') {
      const b = u.c.bone(rng.pick(['haR', 'haL', 'ftR', 'ftL', 'head']), V());
      fx.mesh(rng.pick(['flame0', 'flame1', 'flame2'] as const), { at: b, rot: [0, rng.range(0, 6), 0], s: 0.34, life: 0.32, line: 1.8 });
    } else if (id === 'rin') {
      fx.smoke(p.clone().setY(p.y + rng.range(0.3, 1.5)), 1, { spread: 0.6, size: 0.2, up: 1.6, life: 0.5, col: rng.pick(ACID) });
      if (this.n % 9 === 0) this.w.glitch(0.35, 0.12);
    } else if (id === 'rei') {
      if (this.n % 5 === 0) fx.strokes(p.clone().setY(p.y + 1), [poly(4, 0.95, Math.PI / 4)], { w: 0.03, col: [1, 0.16, 0.22], life: 0.45, dur: 0.08, solid: true, grow: 0.35, follow: (o) => o.copy(u.c.pos).setY(u.c.pos.y + 1) });
    } else {
      if (u.a.glasses) u.a.glasses.glint.value = 1;
      if (this.n % 8 === 0) ghosts.spawn(u.a, [0.55, 0.75, 0.7], 0.8);
    }
  }

  awaken(u: Unit) {
    const { fx, snd, w } = { fx: this.w.fx, snd: this.w.snd, w: this.w };
    const p = u.c.pos.clone();
    const c = p.clone().setY(p.y + 1.05);
    const id = u.def.id;
    if (id === 'shino') {
      // Người Vitruvius: vòng tròn, hình vuông, tam giác vẽ quanh cơ thể
      fx.strokes(c, [poly(48, 1.12), poly(4, 1.5, Math.PI / 4), poly(3, 1.12, Math.PI / 2)], { w: 0.022, col: [0.78, 0.92, 1], life: 1.1, dur: 0.35, solid: true });
      snd.scratch();
      w.pipe.p.uSlice.value = 0;
    } else if (id === 'fumi') {
      fx.mesh('crown', { at: p, s: (k) => [1.2 + k * 1.6, 2.4 * Math.sin(Math.PI * Math.min(1, k * 1.05)) + 0.05, 1.2 + k * 1.6], life: 0.9 });
      fx.ink(p, 2.4, 6);
      fx.exams(c, 20, 6);
    } else if (id === 'shibu') {
      for (let i = 0; i < 9; i++) fx.mesh((['flame0', 'flame1', 'flame2'] as const)[i % 3], { at: p.clone().add(V(Math.cos(i * 0.7) * 0.9, 0, Math.sin(i * 0.7) * 0.9)), rot: [0, i, 0], s: 1.25, life: 0.75 });
      fx.ring(p, 4.4, 0.5, [1, 0.6, 0.2]);
    } else if (id === 'rin') {
      w.glitch(1, 0.6);
      ACID.forEach((col, i) => fx.mesh('goo', { at: c.clone().add(V(Math.cos(i * 1.25) * 0.9, rng.range(-0.4, 0.6), Math.sin(i * 1.25) * 0.9)), s: 0.55, tint: col, life: 0.9 }));
      fx.mesh('star', { at: c, s: (k) => 1 + k * 2.2, life: 0.4 });
    } else if (id === 'rei') {
      fx.mesh('quake', { at: p.setY(-0.05), s: 1.7, tint: [1, 0.68, 0.64], life: 1 });
      fx.seal('MARTIAL LAW', c.setY(c.y + 1.3), 0.6, { life: 1.1 });
      snd.stamp();
    } else {
      const m = fx.mesh('clock', { at: c, s: (k) => 1.2 + k * 0.4, life: 1.1, melt: 0.6, tick: (x) => x.obj.quaternion.copy(w.dir.cam.quaternion) });
      m.obj.quaternion.copy(w.dir.cam.quaternion);
      snd.clock();
      w.split(0.05);
    }
  }

  /** Khoảnh khắc tung tuyệt kỹ: người trong phòng phải đoán được môn học trước khi thấy tên chiêu. */
  ultStart(u: Unit, loud: boolean) {
    const { fx, snd } = this.w;
    const p = u.c.pos.clone();
    const c = p.clone().setY(p.y + 1.1);
    const id = u.def.id;
    const say = (s: string, col: RGB, size = 0.24) => loud && fx.text(s, { at: u.c.head(V()).add(V(0, 0.6, 0)), size, a: INK_WHITE[0], b: col, life: 0.6, yaw: 0, tilt: 0.05 });
    if (id === 'shino') {
      fx.strokes(c, [poly(3, 1.3, Math.PI / 2), poly(4, 1.5, Math.PI / 4), poly(40, 1.05), [[-2.4, 0], [2.4, 0]], [[0, -1.1], [0, 1.6]]], { w: 0.02, col: [0.78, 0.92, 1], dur: 0.2, life: 0.6, solid: true });
      snd.scratch();
      say('LET P BE YOU.', [0.36, 0.7, 1]);
    } else if (id === 'fumi') {
      fx.mesh('crown', { at: p.setY(0), s: (k) => [1 + k, 1.7 * Math.sin(Math.PI * Math.min(1, k * 1.05)) + 0.05, 1 + k], life: 0.65 });
      fx.exams(c, 14, 5);
      say('ONCE UPON A TIME...', [0.6, 0.35, 0.95]);
    } else if (id === 'shibu') {
      for (let i = 0; i < 3; i++) fx.mesh('sonic', { at: p.clone().setY(0.2 + i * 0.7), rot: [0, -Math.PI / 2, 0], q: face(UP), s: (k) => 0.7 + k * 1.1, life: 0.35 + i * 0.08 });
      for (let i = 0; i < 6; i++) fx.mesh((['flame0', 'flame1', 'flame2'] as const)[i % 3], { at: p.clone().add(V(Math.cos(i) * 0.7, 0, Math.sin(i) * 0.7)), rot: [0, i, 0], s: 0.95, life: 0.55 });
      say('WARM-UP IS OVER!', [1, 0.6, 0.15]);
    } else if (id === 'rin') {
      this.w.glitch(0.6, 0.2);
      ACID.forEach((col, i) => fx.mesh('goo', { at: c.clone().add(V(Math.cos(i * 1.25) * 0.8, rng.range(-0.3, 0.7), Math.sin(i * 1.25) * 0.8)), s: 0.3, tint: col, life: 0.6 }));
      say('WHAT DOES THIS DO?', [0.4, 1, 0.5]);
    } else if (id === 'rei') {
      snd.stamp();
      fx.mesh('quake', { at: p.setY(-0.05), s: 1.1, tint: [1, 0.68, 0.64], life: 0.6 });
      say('COURT IS IN SESSION.', INK_RED[1]);
    } else {
      snd.clock();
      const m = fx.mesh('clock', { at: c, s: (k) => 0.9 + k * 0.3, life: 0.6, melt: 0.6, tick: (x) => x.obj.quaternion.copy(this.w.dir.cam.quaternion) });
      m.obj.quaternion.copy(this.w.dir.cam.quaternion);
      say('QUIET.', [0.7, 0.95, 0.85], 0.3);
    }
  }

  /* ================= ra đòn ================= */

  swing(u: Unit, v: Unit, at: Atk, f: THREE.Vector3, reach: number) {
    const { fx, snd } = this.w;
    const id = u.def.id;
    const p = u.c.pos;
    const big = at.lvl === 2;
    const c = V(p.x + f.x * 0.9, p.y + 1.1, p.z + f.z * 0.9);
    const up = !!at.up;
    const low = /_d1$/.test(at.clip);
    if (id === 'shino') {
      const a = ((CUT[at.clip] ?? 0) * Math.PI) / 180;
      const R = (big ? 3.6 : 2.3) * reach;
      const m = V(p.x + f.x * 1.3, p.y + (low ? 0.35 : 1.15), p.z + f.z * 1.3);
      fx.strokes(m, [line(a, R)], { w: big ? 0.075 : 0.045, col: [0.36, 0.7, 1], core: [1, 1, 1], dur: 0.035, life: big ? 0.42 : 0.26, taper: true, solid: true });
      if (big) for (const o of [-0.35, 0.35]) fx.strokes(m, [line(a + o * 0.5, R * 0.8, o)], { w: 0.03, col: [0.36, 0.7, 1], core: [1, 1, 1], dur: 0.05, life: 0.34, taper: true, solid: true });
      if (/n1|n2|a1/.test(at.clip)) fx.strokes(m, [line(0, 0.4, 0)], { q: face(f), w: 0.02, col: [1, 1, 1], life: 0.2 });
      snd.glint();
    } else if (id === 'fumi') {
      const roll = up ? 1.25 : at.slam ? 1.5 : /o2|u1/.test(at.clip) ? 0.75 : low ? 0.04 : -0.4;
      const R = (at.reach / 2) * reach * (big ? 1.0 : 0.76);
      fx.mesh('brush', { at: V(p.x, p.y + (low ? 0.3 : 1.05), p.z), rot: [0, u.c.yaw - 0.5, roll], s: (k) => [R, R * (1 + k * 0.4), R], life: big ? 0.42 : 0.24, melt: 0.12, tick: (m, _k, t) => m.obj.rotateY(t < 0.16 ? 0.1 : 0.01) });
      if (SPIN.has(at.clip) || big) fx.mesh('swirl', { at: V(p.x, p.y + 0.15, p.z), s: (k) => 0.9 + k * 0.6, tint: [0.45, 0.3, 0.68], life: 0.45, melt: 0.2, tick: (m) => m.obj.rotateY(0.3) });
      fx.splash(c, f, big ? 14 : 6);
      snd.brush();
    } else if (id === 'shibu') {
      const q = face(up ? V(f.x * 0.25, 1, f.z * 0.25) : at.slam ? V(f.x * 0.5, -1, f.z * 0.5) : f);
      if (FIST.has(at.clip)) {
        const d = up ? V(f.x * 0.25, 1, f.z * 0.25) : at.slam ? V(f.x * 0.6, -1, f.z * 0.6).normalize() : f.clone();
        for (let i = 0; i < (big ? 1 : 2); i++) fx.mesh('fist', { at: c.clone().add(V(rng.range(-0.2, 0.2), rng.range(-0.2, 0.25), rng.range(-0.2, 0.2))), q, s: (big ? 1.15 : 0.42 + i * 0.1), tint: big ? [1, 0.86, 0.6] : [1, 0.95, 0.88], life: big ? 0.3 : 0.17, melt: 0.35, tick: (m, k) => m.obj.position.addScaledVector(d, 0.09 * (1 - k)) });
      }
      if (SPIN.has(at.clip)) fx.mesh('swirl', { at: V(p.x, p.y + (low ? 0.05 : 0.5), p.z), s: (k) => [1 + k * 0.8, 0.45, 1 + k * 0.8], tint: [1, 0.6, 0.25], life: 0.42, melt: 0.2, tick: (m) => m.obj.rotateY(0.5) });
      fx.mesh('sonic', { at: c, q, s: (k) => (big ? 0.7 : 0.32) + k * (big ? 1.3 : 0.7), tint: [1, 0.95, 0.84], life: big ? 0.32 : 0.2 });
    } else if (id === 'rin') {
      const n = big ? 6 : 3;
      for (let i = 0; i < n; i++) {
        const d = f.clone().add(V(rng.range(-0.6, 0.6), rng.range(-0.3, 0.9), rng.range(-0.6, 0.6)));
        fx.mesh('goo', { at: c, s: rng.range(0.08, big ? 0.26 : 0.16), tint: rng.pick(ACID), life: 0.45, line: 2, tick: (m, k) => { m.obj.position.addScaledVector(d, 0.09 * (1 - k)); m.obj.position.y -= k * 0.03; m.obj.rotateX(0.2); } });
      }
      if (/u3|d3|n2|a4/.test(at.clip)) {
        fx.mesh('star', { at: V(p.x, p.y + (at.clip === 'ri_n2' ? 1.3 : 0.4), p.z).addScaledVector(f, at.clip === 'ri_n2' ? 0.7 : 0), s: (k) => 0.5 + k * 1.2, tint: rng.pick(ACID), life: 0.26 });
        snd.pop();
      }
      if (at.clip === 'ri_n2') fx.text('ACHOO!', { at: c.clone().setY(p.y + 1.9), size: 0.3, a: INK_WHITE[0], b: [0.4, 1, 0.5], life: 0.5, grow: 0.4 });
      snd.fizz();
    } else if (id === 'rei') {
      // các vạch ngang đỏ như dòng nội quy bị gạch
      const roll = up ? 1.35 : at.slam ? -1.35 : 0;
      const R = at.reach * reach;
      const L = [0.26, 0, -0.26].map((o, i) => line(roll, R * (0.62 - i * 0.1), o));
      fx.strokes(c, L, { w: big ? 0.075 : 0.05, col: [0.9, 0.1, 0.17], dur: 0.05, life: big ? 0.34 : 0.22, solid: true });
      if (at.clip === 're_n2') fx.text('OBJECTION!', { at: V(p.x + f.x * 0.5, p.y + 2.05, p.z + f.z * 0.5), size: 0.34, a: INK_RED[0], b: INK_RED[1], life: 0.7, grow: 0.3 });
      if (low) this.slam(u, V(p.x + f.x * 0.5, 0, p.z + f.z * 0.5), 0.7);
      snd.whoosh(0.5);
    } else {
      fx.strokes(c, [line(up ? 1.4 : at.slam ? -1.4 : 0.12, at.reach * 0.55)], { w: 0.018, col: [0.95, 0.16, 0.14], dur: 0.06, life: 0.2, taper: true });
      if (/n1|n3/.test(at.clip)) fx.mesh('chalk', { at: c, q: face(f), s: 0.9, life: 0.22, tick: (m) => m.obj.position.addScaledVector(f, 0.24) });
      if (/d1|d3/.test(at.clip)) {
        // trọng lực bằng lời: "ngồi xuống!"
        fx.strokes(V(v.c.pos.x, 0.03, v.c.pos.z), [poly(36, 0.7), poly(36, 1.05)], { q: new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2), w: 0.025, col: [0.8, 1, 0.9], life: 0.5, dur: 0.12, grow: -0.4 });
        if (big) fx.text('SIT.', { at: V(v.c.pos.x, v.c.pos.y + 2.2, v.c.pos.z), size: 0.42, a: INK_WHITE[0], b: [0.7, 0.95, 0.85], life: 0.6, tilt: 0, yaw: 0, calm: true });
      }
    }
  }

  /** Chạm sàn: mỗi môn để lại một kiểu dấu vết. */
  slam(u: Unit, p: THREE.Vector3, k = 1) {
    const { fx, snd } = this.w;
    const id = u.def.id;
    const flat = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2);
    if (id === 'shino') {
      fx.strokes(p.clone().setY(0.03), [poly(3, 1.5, 0.5), poly(6, 1.5, 0.5), poly(48, 1.5)], { q: flat, w: 0.03, col: [0.8, 0.93, 1], life: 1.3, dur: 0.2, solid: true });
      fx.mesh('w_pyr', { at: p.clone().setY(0.6), s: (q) => 0.5 + q, tint: [0.75, 0.9, 1], life: 0.5, line: 0, flat: true, tick: (m) => m.obj.rotateY(0.08) });
    } else if (id === 'fumi') {
      fx.mesh('crown', { at: p, s: (q) => [0.9 + q * 0.8, 1.35 * Math.sin(Math.PI * Math.min(1, q * 1.1)) + 0.04, 0.9 + q * 0.8], life: 0.6 });
      fx.ink(p, 1.1, 4);
    } else if (id === 'shibu') {
      fx.ring(p, 2.6, 0.32, [1, 0.72, 0.35]);
      for (let i = 0; i < 6; i++) fx.mesh((['flame0', 'flame1', 'flame2'] as const)[i % 3], { at: p.clone().add(V(Math.cos(i * 1.05) * 0.8, 0, Math.sin(i * 1.05) * 0.8)), rot: [0, i, 0], s: 0.55, life: 0.4 });
      fx.smoke(p, 10, { ring: true, spread: 4.6, size: 0.25, life: 0.5 });
    } else if (id === 'rin') {
      fx.mesh('star', { at: p.clone().setY(0.3), s: (q) => 0.9 + q * 1.7, tint: rng.pick(ACID), life: 0.32 });
      ACID.slice(0, 3).forEach((col) => fx.smoke(p, 5, { spread: 3.4, size: 0.36, col }));
      this.w.glitch(0.5, 0.14);
      snd.glass(0.8);
    } else if (id === 'rei') {
      fx.mesh('quake', { at: p.clone().setY(-0.04), s: (q) => [1.05 * k, 1.05 * k * Math.min(1, q * 9) * (1 - q * 0.3), 1.05 * k], tint: [1, 0.78, 0.74], life: 0.65, melt: 0.6 });
      if (k >= 1) fx.ban(p, 0.62, 3.2);
      this.w.dir.shake(0.3 * k);
      snd.stomp();
    } else {
      fx.smoke(p, 12, { ring: true, spread: 3.6, size: 0.2, tone: 1, life: 0.6 });
      fx.strokes(p.clone().setY(0.03), [poly(40, 1.4)], { q: flat, w: 0.03, col: [0.95, 0.16, 0.14], life: 0.9, dur: 0.25 });
    }
  }

  /* ================= trúng đòn ================= */

  hit(by: Unit | null, v: Unit, at: THREE.Vector3, dir: THREE.Vector3, lvl: number, big: boolean, pop: boolean, el?: El) {
    const { fx, snd, w } = { fx: this.w.fx, snd: this.w.snd, w: this.w };
    const id = by?.def.id ?? 'sensei';
    const p = at.clone().addScaledVector(dir, -0.12);
    const words = by && !pop ? by.def.words : null;
    const stick = (dx: number, dy: number) => (o: THREE.Vector3) => o.set(v.c.pos.x + dx, v.c.pos.y + 1.15 + dy, v.c.pos.z);
    const n = v.taken;
    if (id === 'shino') {
      // hit thứ n vẽ đa giác n+2 cạnh quanh nạn nhân
      snd.ruler(big ? 1 : 0.7);
      const sides = 3 + ((n - 1) % 6);
      fx.strokes(p, [poly(sides, big ? 1.05 : 0.62, Math.PI / 2)], { w: big ? 0.032 : 0.018, col: [0.72, 0.9, 1], core: [1, 1, 1], dur: 0.05, life: big ? 0.6 : 0.36, grow: 0.35, spin: 0.35, solid: true });
      const k = big ? 4 : 2;
      fx.strokes(p, Array.from({ length: k }, (_, i) => line((i * Math.PI) / k + 0.26, big ? 1.1 : 0.55)), { w: 0.026, col: [0.4, 0.74, 1], core: [1, 1, 1], dur: 0.03, life: 0.2, taper: true, solid: true });
      if (big) {
        (['w_tet', 'w_cube', 'w_pyr', 'w_ico'] as const).forEach((m, i) => {
          const d = V(Math.cos(i * 1.57 + 0.6), 0.6, Math.sin(i * 1.57 + 0.6)).add(dir);
          fx.mesh(m, { at: p, s: 0.26, tint: [0.72, 0.9, 1], life: 0.8, line: 0, flat: true, tick: (x, q) => { x.obj.position.addScaledVector(d, 0.05 * (1 - q)); x.obj.rotateY(0.16); x.obj.rotateX(0.1); } });
        });
        fx.text(rng.pick(['90°!', '= 0', 'Q.E.D', '180°']), { at: at.clone().add(V(-0.3, 0.75, 0)), size: 0.38, a: INK_WHITE[0], b: [0.4, 0.74, 1], life: 0.6, tilt: 0, yaw: 0, calm: true });
      }
      w.dir.shake(big ? 0.2 : 0.05);
    } else if (id === 'fumi') {
      snd.brush();
      snd.slap();
      const s = big ? 0.95 : 0.42;
      fx.mesh('crown', { at: p, q: new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().setY(0.35).normalize()), s: (k) => [s * (0.7 + k * 0.7), s * (0.4 + Math.sin(Math.PI * Math.min(1, k * 1.15)) * 1.2), s * (0.7 + k * 0.7)], life: big ? 0.55 : 0.36 });
      fx.splash(p, dir, big ? 18 : 7);
      if (big || n % 2 === 0) fx.text(rng.pick(PROSE), { at: at.clone().add(V(rng.range(-0.5, 0.3), 0.6, 0)), size: big ? 0.4 : 0.2, a: [0.62, 0.42, 0.92], b: [0.15, 0.08, 0.24], life: big ? 0.8 : 0.5, rise: 0.4, tilt: rng.range(-0.2, 0.25) });
      if (big) fx.exams(p, 8, 4);
      w.dir.shake(big ? 0.24 : 0.07);
    } else if (id === 'shibu') {
      snd.punch(big ? 1.5 : 1.05);
      fx.burst(p, big ? 1.25 : 0.7, [1, 0.62, 0.18], big ? 0.2 : 0.13);
      fx.mesh('sonic', { at: p, q: face(dir), s: (k) => (big ? 0.9 : 0.4) + k * (big ? 1.6 : 0.7), tint: [1, 0.93, 0.8], life: big ? 0.36 : 0.2 });
      fx.streaks(at, big ? 22 : 8, big ? 13 : 8, [[0.72, 0.94, 1], [1, 1, 1], [1, 0.62, 0.2]], dir);
      if (big) {
        fx.ring(p, 2.4, 0.28, [1, 0.75, 0.35], false);
        for (let i = 0; i < 4; i++) fx.mesh((['flame0', 'flame1', 'flame2'] as const)[i % 3], { at: p, q: face(V(Math.cos(i * 1.57) * 0.8, 0.5, Math.sin(i * 1.57) * 0.8).add(dir)).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), Math.PI / 2)), s: 0.7, life: 0.36 });
        w.zoom(0.14);
      } else if (el === 'fire') fx.mesh('flame1', { at: p, s: 0.5, life: 0.3 });
      w.dir.shake(big ? 0.42 : 0.1);
      w.dir.punch(big ? 0.09 : 0.02);
    } else if (id === 'rin') {
      snd.glass(big ? 1 : 0.5);
      const col = rng.pick(ACID);
      fx.mesh('star', { at: p, rot: [rng.range(0, 3), rng.range(0, 3), 0], s: (k) => (big ? 0.7 : 0.3) + k * (big ? 1.5 : 0.6), tint: el === 'fire' ? [1, 1, 1] : col, life: big ? 0.34 : 0.2 });
      for (let i = 0; i < (big ? 7 : 3); i++) {
        const d = V(rng.range(-1, 1), rng.range(0.2, 1.4), rng.range(-1, 1)).add(dir);
        fx.mesh('goo', { at: p, s: rng.range(0.08, big ? 0.3 : 0.16), tint: rng.pick(ACID), life: 0.55, line: 2, tick: (m, k) => { m.obj.position.addScaledVector(d, 0.07 * (1 - k)); m.obj.position.y -= k * k * 0.08; } });
      }
      fx.smoke(p, big ? 8 : 2, { spread: 2.4, size: big ? 0.28 : 0.15, life: 0.5, col });
      if (big || n % 3 === 0) fx.text(rng.pick(big ? by!.def.words : FORMULA), { at: at.clone().add(V(-0.3, 0.65, 0)), size: big ? 0.46 : 0.2, a: INK_WHITE[0], b: rng.pick(ACID), life: 0.6, grow: rng.range(-0.3, 0.6), tilt: rng.range(-0.4, 0.4) });
      if (lvl) w.glitch(big ? 0.7 : 0.25, big ? 0.16 : 0.07);
      w.dir.shake(big ? 0.34 : 0.09);
    } else if (id === 'rei') {
      snd.stamp();
      snd.heavy();
      fx.seal(rng.pick(VERDICT), p.clone(), big ? 0.62 : 0.36, { life: big ? 0.9 : 0.55, tilt: rng.range(-0.35, 0.2), follow: stick(rng.range(-0.12, 0.12), rng.range(-0.25, 0.35)) });
      fx.streaks(at, big ? 14 : 5, 9, [[0.92, 0.1, 0.17], [0.08, 0.03, 0.06]], dir);
      if (big) {
        fx.cubesBurst(p, 16, 6, [[0.95, 0.88, 0.8], [0.8, 0.14, 0.2]], 0.14);
        w.lines(0.7, [0.75, 0.05, 0.12], 0.4);
      }
      w.dir.shake(big ? 0.5 : 0.17);
      w.dir.punch(big ? 0.07 : 0.03);
    } else {
      // chấm bài: gạch X, khoanh tròn, trừ điểm
      snd.ruler(0.8);
      const r = big ? 0.62 : 0.3;
      const dx = rng.range(-0.14, 0.14);
      const dy = rng.range(-0.3, 0.3);
      const f = stick(dx, dy);
      fx.strokes(p, big ? [poly(26, r * 1.35, 1), [[-r, r], [r, -r]], [[r, r], [-r, -r]]] : [[[-r, r], [r, -r]], [[r, r], [-r, -r]]], { w: big ? 0.075 : 0.045, col: [0.93, 0.1, 0.1], dur: big ? 0.22 : 0.12, life: big ? 1.1 : 0.7, follow: f });
      fx.smoke(p, big ? 5 : 1, { spread: 2.4, size: big ? 0.2 : 0.1, tone: 1, life: 0.5 });
      if (by && (big || n % 2 === 0)) fx.text(big ? rng.pick(['0/10', 'SEE ME', 'WRONG']) : rng.pick(MARKS), { at: at.clone().add(V(0.42, 0.5, 0)), size: big ? 0.42 : 0.24, a: INK_RED[0], b: INK_RED[1], life: 0.7, calm: true, rise: 0.3, tilt: 0.12, yaw: 0 });
      w.dir.shake(big ? 0.18 : 0.04);
    }
    if (big) {
      snd.heavy();
      if (words && (id === 'shibu' || id === 'fumi')) fx.text(rng.pick(words), { at: at.clone().add(V(0.35, 0.95, 0)), size: 0.42, a: id === 'fumi' ? INK_WHITE[0] : INK_YELLOW[0], b: id === 'fumi' ? [0.6, 0.36, 0.95] : INK_YELLOW[1], life: 0.62, grow: 0.25, tilt: rng.range(0.05, 0.22) });
    }
    if (el === 'shock') fx.streaks(at, 12, 9, [[0.5, 0.85, 1], [1, 1, 0.5]]);
  }
}
