/**
 * Sáu màn mở và cao trào, mỗi tướng một ngữ pháp điện ảnh. Không màn nào dùng chung danh sách cú máy.
 *   SHINO  bảng phấn 2D, rồi tĩnh tuyệt đối và nhát cắt đến trễ, khung hình vỡ
 *   FUMI   thuỷ mặc, rồng viết bằng câu văn, dấu chấm hết rơi từ trời
 *   SHIBU  pop-art, mưa nắm đấm, máy rung không nghỉ
 *   RIN    sóng nhiễu axit, vòng quay đột biến
 *   REI    phiên toà ba màu, ba nhát búa, mỗi nhát lùi xa một cỡ
 *   SENSEI máy đứng im, thời gian dừng, một trăm viên phấn
 */
import * as THREE from 'three';
import type { Shot } from './camera';
import { RIG, applyRig, freeRig, type Rig } from './cine';
import type { DomainId } from './domains';
import type { Unit } from './fight';
import { INK_RED, INK_WHITE, INK_YELLOW, type RGB } from './fx';
import { G } from './glsl';
import type { ClipName } from './poses';
import { Show, V, arm, near } from './shows';
import { TAU, clamp, ease, lerp, rng, sstep } from './util';
import { vfx, type Vfx, type VfxName, type VfxOpts } from './vfx';
import type { World } from './world';

const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
type C8 = [number, number, number, number, number, number, number, number];
/** Cú máy từ A tới B: [px,py,pz, lx,ly,lz, fov, roll]. */
const dolly = (a: C8, b: C8 = a, e: (k: number) => number = ease.outCubic) => (s: Shot, u: number) => {
  const k = e(u);
  s.p.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
  s.l.set(lerp(a[3], b[3], k), lerp(a[4], b[4], k), lerp(a[5], b[5], k));
  s.fov = lerp(a[6], b[6], k);
  s.roll = lerp(a[7], b[7], k);
};
const poly = (n: number, r: number, a0 = 0): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [Math.cos(a0 + (i / n) * TAU) * r, Math.sin(a0 + (i / n) * TAU) * r]);

abstract class Act extends Show {
  private saved: { pos: THREE.Vector3; rot: THREE.Euler; vis: boolean; clip: ClipName; scale: number }[] = [];
  private dom: DomainId | null;
  private keep: Vfx[] = [];
  private dead = false;
  private compass: boolean;
  protected rigs: [Rig, Rig] = [RIG.hero, RIG.cold];
  protected hero;
  protected foe;
  constructor(w: World, protected A: Unit, protected D: Unit, dom: DomainId | null) {
    super(w);
    this.hero = A.c;
    this.foe = D.c;
    this.dom = w.domains.current;
    w.onBanner(null);
    w.fx.clear();
    w.ghosts.clear();
    this.compass = w.compass.visible;
    w.compass.visible = false;
    w.bg(0);
    w.domains.set(dom, V());
    w.domains.props(false);
    for (const u of [A, D]) {
      this.saved.push({ pos: u.c.pos.clone(), rot: u.c.root.rotation.clone(), vis: u.a.root.visible, clip: u.c.clipName, scale: u.c.root.scale.x });
      u.a.root.visible = true;
      u.c.speed = 1;
      u.c.resetScale();
      u.c.root.rotation.set(0, 0, 0);
      u.c.root.scale.setScalar(1);
      arm(u, true);
    }
    w.teacher.root.visible = false;
  }
  protected act(_t: number) {}
  protected tick(t: number) {
    if (!this.dead) this.act(t);
  }
  protected only(u: Unit | null) {
    this.A.a.root.visible = !u || u === this.A;
    this.D.a.root.visible = !u || u === this.D;
  }
  protected play(u: Unit, clip: ClipName, speed = 1) {
    u.c.play(clip, { fade: 0, restart: true, speed });
  }
  protected vfx(name: VfxName, o: VfxOpts = {}) {
    const m = vfx(name, o);
    this.w.cine.add(m.obj);
    this.keep.push(m);
    return m;
  }
  protected title() {
    const d = this.A.def;
    this.w.onBanner({ kind: 'title', name: d.u.name[1], sub: `SECRET TECHNIQUE · ${d.subj[1].toUpperCase()}`, col: d.col });
  }
  protected say(who: string, text: string) {
    this.w.onBanner({ kind: 'say', who, text });
  }
  /** Trả sân khấu cho cảnh kế tiếp. `back` = trở lại đúng vị trí cũ (dành cho cao trào chen giữa). */
  protected wrap(back: boolean) {
    const { w } = this;
    this.dead = true;
    w.domains.props(true);
    w.compass.visible = back && this.compass;
    this.keep.forEach((m) => {
      m.obj.removeFromParent();
      m.dispose();
    });
    this.keep = [];
    w.fx.clear();
    w.bg(0);
    w.style(0);
    w.pipe.p.uSlice.value = 0;
    w.pipe.p.uDesat.value = 0;
    G.uBoard.value = 0;
    w.onBanner(null);
    [this.A, this.D].forEach((u, i) => {
      const s = this.saved[i];
      u.c.speed = 1;
      u.c.resetScale();
      u.a.root.visible = back ? s.vis : true;
      u.c.root.scale.setScalar(back ? s.scale : 1);
      freeRig(u.c);
      if (!back) return;
      u.c.place(s.pos.x, s.pos.z, s.rot.y, s.pos.y);
      u.c.root.rotation.copy(s.rot);
      u.c.play(s.clip, { fade: 0, restart: true });
    });
    if (back) w.domains.set(this.dom);
    else w.domains.set(null);
  }
  protected onFrame() {
    if (this.dead) return;
    applyRig(this.A.c, this.rigs[0], this.w.dir.cam);
    applyRig(this.D.c, this.rigs[1], this.w.dir.cam);
  }
}

/* ================================================================== SHINO */

/** Cả thế giới là bảng phấn: một chấm, một đường, một hình, rồi một con người. */
export class ShinoOpen extends Act {
  readonly dur = 2.5;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, null);
    const { fx, snd } = w;
    const B: RGB = [0.071, 0.224, 0.18];
    const c = V(0, 1.05, 0);
    const ch: RGB = [0.95, 0.97, 0.92];
    this.only(null);
    this.D.a.root.visible = this.A.a.root.visible = false;
    this.hero.place(0, 0, 0);
    snd.setMood('silent');
    this.shots = [
      { t: 0, cam: dolly([0, 1.05, 4.6, 0, 1.05, 0, 40, 0], [0, 1.05, 3.9, 0, 1.05, 0, 40, 0], ease.lin) },
      { t: 1.75, cam: dolly([0.75, 1.35, 3.0, 0.1, 1.1, 0.4, 44, 3], [0.62, 1.24, 2.05, 0.16, 1.1, 0.5, 66, 12], ease.outExpo) },
    ];
    this.at(0.01, () => { w.bg(1, B, B); G.uBoard.value = 1; fx.strokes(c, [poly(10, 0.03)], { w: 0.035, col: ch, life: 1.7, dur: 0.02, solid: true }); snd.chalk(0); snd.ruler(0.3); });
    this.at(0.25, () => { fx.strokes(c, [[[-2.6, 0], [2.6, 0]]], { w: 0.012, col: ch, life: 1.5, dur: 0.12 }); snd.scratch(); });
    this.at(0.45, () => { fx.strokes(c, [[[0, -1.3], [0, 1.3]]], { w: 0.012, col: ch, life: 1.3, dur: 0.1 }); snd.scratch(); });
    this.at(0.62, () => { fx.strokes(c, [poly(56, 1.16)], { w: 0.016, col: ch, life: 1.12, dur: 0.22 }); snd.scratch(); });
    this.at(0.84, () => { fx.strokes(c, [poly(4, 1.5, Math.PI / 4), poly(3, 1.16, Math.PI / 2)], { w: 0.014, col: ch, life: 0.9, dur: 0.2 }); snd.scratch(); });
    this.at(1.0, () => { this.A.a.root.visible = true; this.play(A, 'sh_awaken'); this.hero.setFace('calm', true); snd.glint(); w.dir.punch(0.05); this.title(); });
    this.at(1.75, () => { G.uBoard.value = 0; w.bg(1, [0.05, 0.12, 0.34], [0.62, 0.82, 1]); this.play(A, 'sh_n1'); this.hero.setFace('angry', true); w.flash(1); w.impact([1, 2], c); snd.boom(); snd.ruler(1); });
    this.at(2.48, () => { snd.setMood('off'); this.wrap(false); });
    this.begin();
  }
}

/** Iai: một khung hình duy nhất cho nhát chém, bốn mươi khung cho sự im lặng, rồi màn hình tự rơi thành mảnh. */
export class IaiShow extends Act {
  readonly dur = 4.3;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, null);
    const { fx, snd } = w;
    const { hero, foe } = this;
    const wide = dolly([0, 1.05, 6.6, 0, 1.12, 0, 34, 0], [0, 1.05, 6.4, 0, 1.12, 0, 34, 0], ease.lin);
    hero.place(-2.5, 0, Math.PI / 2);
    foe.place(0.4, 0, -Math.PI / 2);
    this.rigs = [{ ...RIG.silhouette, dark: 0.94 }, { ...RIG.silhouette, dark: 0.94 }];
    this.shots = [
      { t: 0, cam: wide },
      { t: 1.35, cam: (s, u) => near(s, hero, lerp(1.25, 1.02, u), 0.42, -0.05, -0.06, 38, 4) },
      { t: 2.75, cam: wide },
    ];
    this.at(0.01, () => { w.bg(1, [0.96, 0.98, 1], [0.93, 0.96, 1]); this.play(A, 'sh_iai'); this.play(D, 'guard'); foe.speed = 0; snd.setMood('silent'); snd.hush(0.8); });
    this.at(0.72, () => { hero.place(2.75, 0, Math.PI / 2); this.play(A, 'sh_iaiX'); fx.strokes(V(0, 1.2, 0.05), [[[-7, 0], [7, 0]]], { w: 0.022, col: [0.16, 0.5, 1], core: [0.16, 0.5, 1], dur: 0.001, life: 0.75, taper: true, solid: true }); w.hitstop(5); snd.glint(); });
    this.at(1.35, () => { this.rigs = [RIG.cold, RIG.silhouette]; w.bg(1, [0.86, 0.92, 1], [0.97, 0.99, 1]); this.play(A, 'sh_sheath'); hero.setFace('calm', true); this.say(A.def.name, 'You were divided four seconds ago.'); foe.setFace('calm', true); });
    this.at(1.7, () => snd.clock());
    this.at(2.2, () => snd.clock());
    this.at(2.75, () => {
      w.onBanner(null);
      this.rigs = [{ ...RIG.silhouette, dark: 0.96 }, { ...RIG.hero, dark: 0 }];
      w.bg(1, [0.02, 0.04, 0.13], [0.1, 0.24, 0.6]);
      snd.ruler(1);
      snd.crash();
      foe.speed = 1;
      foe.setFace('pain', true);
      this.play(D, 'launch');
      w.impact([2, 1, 2], V(0.4, 1.1, 0));
      w.slow(0.35, 1.0);
    });
    for (let i = 0; i < 9; i++) this.at(2.78 + i * 0.05, () => {
      const a = i * 2.4;
      snd.ruler(0.5 + i * 0.05);
      fx.strokes(V(0.4, 1.15, 0.1 + i * 0.01), [[[-Math.cos(a) * 5, -Math.sin(a) * 5], [Math.cos(a) * 5, Math.sin(a) * 5]]], { w: 0.05, col: [0.36, 0.72, 1], core: [1, 1, 1], dur: 0.015, life: 0.7, taper: true, solid: true });
    });
    this.at(3.05, () => {
      snd.boom();
      w.dir.shake(0.8);
      (['w_tet', 'w_cube', 'w_pyr', 'w_ico', 'w_tet', 'w_cube', 'w_pyr'] as const).forEach((n, i) => {
        const d = V(Math.cos(i * 0.9), Math.sin(i * 0.9), 0.5);
        fx.mesh(n, { at: V(0.4, 1.15, 0), s: 0.5, tint: [0.7, 0.9, 1], line: 0, flat: true, life: 1.3, melt: 0.7, tick: (m) => { m.obj.position.addScaledVector(d, 0.03); m.obj.rotateY(0.09); m.obj.rotateX(0.05); } });
      });
    });
    this.at(4.28, () => { snd.setMood('off'); this.wrap(true); });
    this.begin();
  }
  protected act(t: number) {
    this.w.pipe.p.uSlice.value = t < 2.78 ? 0 : 0.35 + ease.outExpo(seg(t, 2.78, 3.1)) * 0.9 + seg(t, 3.1, 4.28) * 1.1;
    if (t > 2.75) this.foe.root.position.set(lerp(0.4, 0.7, seg(t, 2.75, 4.2)), 0.25 + seg(t, 2.75, 4.2) * 0.7, 0);
  }
}

/* ================================================================== FUMI */

export class FumiOpen extends Act {
  readonly dur = 5.3;
  private head: Vfx;
  private segs: Vfx;
  private path: THREE.Vector3[] = [];
  private len: number[] = [];
  private hover = 0;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, 'literature');
    const { fx, snd } = w;
    const { hero, foe } = this;
    hero.place(-1.7, 0, Math.PI / 2);
    foe.place(1.9, 0, -Math.PI / 2);
    this.head = this.vfx('dragon_head', { line: 3.4 });
    this.segs = this.vfx('dragon_seg', { count: 34, line: 3 });
    this.head.obj.visible = this.segs.obj.visible = false;
    const P = [V(-1.0, 1.5, 0.2)];
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI + (i / 14) * TAU * 1.6;
      const r = 3.1 - i * 0.05;
      P.push(V(1.3 + Math.cos(a) * r, 0.9 + i * 0.17, Math.sin(a) * r * 0.85));
    }
    P.push(V(-2.6, 4.3, 0.9), V(-1.9, 3.2, 0.2), V(-0.5, 2.35, 0), V(0.7, 1.7, 0), V(1.9, 1.05, 0), V(4, 1.1, 0.3), V(8, 2.4, 1.4), V(15, 5, 3));
    const cv = new THREE.CatmullRomCurve3(P);
    const N = 500;
    let L = 0;
    for (let i = 0; i <= N; i++) {
      const p = cv.getPoint(i / N);
      if (i) L += p.distanceTo(this.path[i - 1]);
      this.path.push(p);
      this.len.push(L);
    }
    this.hover = this.len[Math.round(((P.length - 6) / (P.length - 1)) * N)];
    w.style('sumi', 1, [0.62, 0.3, 1]);
    this.rigs = [RIG.side, RIG.cold];
    this.shots = [
      { t: 0, cam: dolly([0.1, 1.2, 2.9, -1.5, 1.25, 0, 40, -3], [-0.2, 1.35, 2.3, -1.35, 1.35, 0, 38, 3]) },
      { t: 1.35, cam: (s, u) => { const a = lerp(-0.7, 0.8, ease.inOut(u)); s.p.set(0.6 + Math.sin(a) * 7.2, lerp(1.0, 3.0, u), Math.cos(a) * 7.2); s.l.set(0.7, lerp(1.2, 2.0, u), 0); s.fov = 54; s.roll = lerp(-8, 6, u); } },
      { t: 3.35, cam: dolly([3.0, 1.75, 0.75, -0.6, 2.05, 0, 50, 6], [2.75, 1.7, 0.62, -0.6, 2.15, 0, 44, 9]) },
      { t: 4.2, cam: dolly([4.7, 1.05, 0.75, 1.5, 1.2, 0, 62, -8], [4.4, 1.05, 0.7, 1.2, 1.3, 0, 74, -12]) },
    ];
    const S = (k: number): [number, number][] => Array.from({ length: 26 }, (_, i) => { const t = i / 25; return [(t - 0.5) * 2.3, Math.sin(t * TAU * 1.15 + k) * 0.42 * (1 - t * 0.35) + (t - 0.5) * 0.5]; });
    this.at(0.02, () => { this.play(A, 'fu_sign'); hero.setFace('calm', true); snd.brush(); snd.drone(1.6); this.title(); this.D.a.root.visible = false; });
    this.at(0.12, () => fx.strokes(V(-0.55, 1.75, -0.4), [S(0)], { w: 0.17, col: [0.1, 0.06, 0.16], dur: 0.42, life: 1.25, taper: true }));
    this.at(0.55, () => { this.play(A, 'fu_o1'); snd.brush(); fx.strokes(V(-0.6, 1.0, -0.3), [S(2.4)], { w: 0.24, col: [0.1, 0.06, 0.16], dur: 0.3, life: 0.9, taper: true }); fx.splash(V(-0.8, 1.3, 0.3), V(1, 0.3, 0), 16); });
    this.at(0.95, () => { this.play(A, 'fu_u3'); snd.brush(); w.zoom(0.1); });
    this.at(1.35, () => { w.onBanner(null); this.only(null); this.play(A, 'fu_swoon'); this.play(D, 'panic'); foe.setFace('shock', true); this.head.obj.visible = this.segs.obj.visible = true; snd.suck(0.3); snd.sub(); w.dir.shake(0.2); });
    ['AND THEN', 'AND THEN', 'BUT ALSO', 'AND YET', 'HENCE'].forEach((s, i) => this.at(1.55 + i * 0.32, () => { fx.text(s, { at: V(), size: 0.36, a: [0.66, 0.4, 1], b: [0.16, 0.08, 0.26], tilt: 0.08, yaw: 0, calm: true, life: 1.0, follow: (o) => o.copy(this.head.obj.position).add(V(-0.4, 1.1 + i * 0.12, 0)) }); snd.brush(); }));
    this.at(3.35, () => { fx.clear(); this.only(D); foe.place(1.9, 0, -Math.PI / 2); snd.setMood('silent'); this.say('The Sentence', '…and it still has no comma.'); });
    this.at(4.2, () => { w.onBanner(null); snd.setMood('off'); snd.boom(); w.dir.shake(0.6); w.lines(0.9, [0.1, 0.06, 0.16], 0.3); fx.text('BLAHBLAHBLAH', { at: V(1.3, 2.35, 0), size: 0.42, a: [0.7, 0.45, 1], b: [0.2, 0.1, 0.3], life: 0.5, grow: 0.8, yaw: 0.9 }); });
    this.at(4.5, () => { this.D.a.root.visible = false; w.impact([2, 1], V(1.9, 1, 0)); fx.mesh('crown', { at: V(1.9, 0, 0), s: (k) => [1.5 + k, 2.6 * Math.sin(Math.PI * Math.min(1, k * 1.1)) + 0.05, 1.5 + k], life: 0.7 }); snd.slip(); snd.heavy(); });
    this.at(4.9, () => { fx.clear(); this.head.obj.visible = this.segs.obj.visible = false; w.style(0); w.bg(1, [0.06, 0.04, 0.09], [0.08, 0.05, 0.12]); snd.hush(0.3); fx.text('GULP.', { at: V(1.2, 1.3, 0), size: 0.28, a: INK_WHITE[0], b: INK_WHITE[1], life: 0.4, calm: true, tilt: 0, yaw: 0.9 }); });
    this.at(5.28, () => this.wrap(false));
    this.begin();
  }
  private pt(l: number, out: THREE.Vector3) {
    const L = this.len;
    let a = 0;
    let b = L.length - 1;
    const x = clamp(l, 0, L[b]);
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (L[m] < x) a = m;
      else b = m;
    }
    return out.copy(this.path[a]).lerp(this.path[b], (x - L[a]) / Math.max(1e-5, L[b] - L[a]));
  }
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  protected act(t: number) {
    if (t < 1.3 || t > 4.9) return;
    const h = this.hover;
    const l = t < 4.15 ? ease.inOut(seg(t, 1.35, 3.3)) * h + Math.sin(t * 5) * 0.12 * seg(t, 3.2, 3.5) : h + ease.inCubic(seg(t, 4.15, 4.85)) * 13;
    const a = V();
    const b = V();
    this.pt(l, a);
    this.pt(l - 0.4, b);
    const wob = (i: number) => Math.sin(t * 6 - i * 0.55) * 0.16;
    const look = (p: THREE.Vector3, from: THREE.Vector3) => { this.m.lookAt(p, from, V(0, 1, 0)); this.q.setFromRotationMatrix(this.m); };
    look(a, b);
    this.head.obj.position.copy(a).setY(a.y + wob(0));
    this.head.obj.quaternion.copy(this.q);
    this.head.obj.scale.setScalar(1.05);
    const sc = V();
    for (let i = 0; i < 34; i++) {
      const s = l - 0.75 - i * 0.44;
      this.pt(s, a);
      this.pt(s - 0.3, b);
      look(a, b);
      const k = s <= 0.02 ? 0.0001 : (1 - Math.pow(i / 34, 1.6) * 0.85) * 0.92;
      a.y += wob(i + 1);
      this.segs.inst[0].setMatrixAt(i, this.m.compose(a, this.q, sc.set(k, k, k)));
    }
    this.segs.inst[0].instanceMatrix.needsUpdate = true;
  }
}

/** Câu văn dài vô tận chỉ có thể kết thúc bằng một dấu chấm. Dấu chấm rộng năm mét. */
export class FullStop extends Act {
  readonly dur = 4.1;
  private dot: Vfx;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, 'literature');
    const { fx, snd } = w;
    const { hero, foe } = this;
    w.bubble.mesh.visible = w.pen.visible = false;
    this.dot = this.vfx('period', { line: 4.5 });
    this.dot.obj.visible = false;
    hero.place(-3.2, 0.4, Math.PI / 2);
    foe.place(0, 0, 0);
    w.style('sumi', 1, [0.62, 0.3, 1]);
    this.rigs = [RIG.side, RIG.noon];
    this.shots = [
      { t: 0, cam: (s, u) => near(s, hero, lerp(1.15, 0.92, u), 0.55, 0, -0.02, 36, lerp(-6, -2, u)) },
      { t: 1.15, cam: dolly([1.5, 0.3, 2.9, -0.2, 3.1, -0.4, 70, 4], [1.35, 0.26, 2.5, -0.1, 2.5, -0.3, 80, 10], ease.inCubic) },
      { t: 2.05, cam: dolly([5.0, 1.5, 6.4, 0, 1.5, 0, 56, -6], [5.6, 2.0, 7.2, 0, 1.6, 0, 54, -2]) },
    ];
    this.at(0.01, () => { this.only(A); this.play(A, 'fu_idle'); hero.setFace('smug', true); snd.setMood('silent'); snd.hush(0.5); this.say(A.def.name, 'Every sentence, no matter how long, must end with a'); });
    this.at(0.75, () => { this.play(A, 'fu_sign'); snd.brush(); });
    this.at(1.15, () => { w.onBanner(null); this.only(D); w.bg(1, [0.94, 0.91, 0.83], [0.72, 0.68, 0.64]); this.play(D, 'panic'); foe.setFace('shock', true); this.dot.obj.visible = true; snd.snipe(); snd.suck(0.8); });
    this.at(2.05, () => {
      w.bg(0);
      this.only(null);
      this.D.a.root.visible = false;
      this.play(A, 'fu_swoon');
      hero.place(-3.6, 0.8, Math.PI / 2);
      snd.setMood('off');
      snd.boom();
      snd.slipper();
      w.impact([2, 1, 2, 1], V(0, 1, 0));
      w.dir.shake(1);
      w.zoom(0.32);
      w.slow(0.4, 0.55);
      fx.mesh('crown', { at: V(), s: (k) => [2.2 + k * 3.2, 5.4 * Math.sin(Math.PI * Math.min(1, k * 1.02)) + 0.05, 2.2 + k * 3.2], life: 1.7, melt: 0.6, line: 4 });
      fx.ink(V(0, 0, 0), 5.2, 6);
      for (let i = 0; i < 6; i++) fx.splash(V(Math.cos(i) * 1.6, 0.8, Math.sin(i) * 1.6), V(Math.cos(i), 1.2, Math.sin(i)), 12);
      fx.text('FULL STOP.', { at: V(-0.2, 4.6, 1.2), size: 0.95, a: [0.74, 0.5, 1], b: [0.2, 0.09, 0.32], life: 1.6, tilt: 0.06, yaw: 0.1, grow: 0.2 });
    });
    this.at(4.08, () => this.wrap(true));
    this.begin();
  }
  protected act(t: number) {
    const o = this.dot.obj;
    if (t < 2.05) {
      o.position.set(0, lerp(24, 4.2, ease.inCubic(seg(t, 1.15, 2.05))), -0.3);
      o.scale.set(2.3, 2.8, 2.3);
    } else {
      const k = t - 2.05;
      const j = Math.exp(-k * 4.5) * Math.cos(k * 17);
      o.scale.set(2.5 * (1 + j * 0.42), 2.5 * (1 - j * 0.5), 2.5 * (1 + j * 0.42));
      o.position.set(0, 2.1 * (1 - j * 0.5), 0);
      o.rotation.y = k * 0.5;
    }
  }
}

/* ================================================================== SHIBU */

export class Barrage extends Act {
  readonly dur = 5.2;
  private fists: Vfx;
  private big: Vfx;
  private rnd: number[][] = [];
  private n = 0;
  private side = 0;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, 'pe');
    const { fx, snd } = w;
    const { hero, foe } = this;
    const N = 30;
    this.fists = this.vfx('fist', { count: N, line: 3, tint: [1, 0.95, 0.86] });
    this.big = this.vfx('fist', { line: 5, tint: [1, 0.86, 0.6] });
    this.fists.obj.visible = this.big.obj.visible = false;
    for (let i = 0; i < N; i++) this.rnd.push([rng.next(), rng.range(-1, 1), rng.range(-1, 1), rng.range(0.6, 1.3)]);
    hero.place(-3.2, 0, Math.PI / 2);
    foe.place(0.95, 0, -Math.PI / 2);
    this.rigs = [RIG.hero, RIG.side];
    w.style('pop', 0.9);
    const jit = (s: Shot, a: number) => { s.p.x += rng.range(-a, a); s.p.y += rng.range(-a, a); };
    this.shots = [
      { t: 0, cam: dolly([-1.6, 0.28, 1.5, -3.0, 0.75, 0, 44, -10], [-1.9, 0.24, 1.15, -2.95, 0.72, 0, 38, -14]) },
      { t: 1.0, cam: dolly([1.7, 1.15, 0.6, -1, 1.05, 0, 60, 10], [0.98, 1.12, 0.36, -1, 1.02, 0, 92, 20], ease.outExpo) },
      { t: 1.4, cam: (s, u) => { dolly([0, 1.2, 4.1, 0.1, 1.15, 0, 50, -4], [0.1, 1.2, 3.1, 0.2, 1.15, 0, 46, 4], ease.lin)(s, u); jit(s, 0.035); } },
      { t: 2.25, cam: (s, u) => { dolly([3.0, 1.45, 0.75, -0.6, 1.2, 0, 62, 12], [2.6, 1.4, 0.55, -0.6, 1.2, 0, 72, 4], ease.lin)(s, u); jit(s, 0.05); } },
      { t: 3.05, cam: (s, u) => { dolly([-2.6, 1.75, 1.1, 1.1, 1.15, 0, 56, -12], [-2.0, 1.55, 0.8, 1.1, 1.15, 0, 70, -18], ease.lin)(s, u); jit(s, 0.06); } },
      { t: 3.75, cam: (s, u) => { dolly([0.8, 0.9, 5.2, 0.5, 1.25, 0, 40, 0], [0.8, 1.2, 2.2, 0.8, 1.3, 0, 60, 0], ease.inCubic)(s, u); jit(s, 0.08); } },
      { t: 4.25, cam: dolly([2.6, 0.2, 2.9, 0.4, 1.9, 0, 68, 14], [2.9, 0.2, 3.4, 0.5, 4.4, 0, 76, 20]) },
    ];
    this.at(0.01, () => { this.only(A); this.play(A, 'sb_sign', 0.5); hero.setFace('smug', true); w.bg(2, [0.98, 0.42, 0.08], [1, 0.82, 0.25]); this.title(); snd.foot(); });
    this.at(0.3, () => fx.text('READY...', { at: V(-2.7, 1.35, 0.1), size: 0.17, a: INK_WHITE[0], b: INK_YELLOW[1], life: 0.5, yaw: 0.6 }));
    this.at(0.8, () => { snd.whistle(0.25); fx.text('BANG!', { at: V(-2.6, 1.3, 0.2), size: 0.27, a: INK_YELLOW[0], b: INK_RED[1], life: 0.3, yaw: 0.6 }); });
    this.at(1.0, () => { w.onBanner(null); hero.place(-0.5, 0, Math.PI / 2); this.play(A, 'sb_cdash'); hero.setFace('shout', true); w.bg(2, [1, 0.3, 0.06], [1, 1, 1]); w.impact([1, 2], V(0.6, 1.1, 0)); snd.boom(); snd.dash(); for (let i = 0; i < 4; i++) fx.mesh('sonic', { at: V(-1.2 + i * 0.55, 1.05, 0), rot: [0, Math.PI / 2, 0], s: (k) => 0.25 + k * 0.5, life: 0.3 }); });
    this.at(1.4, () => { this.only(null); w.bg(0); hero.place(-0.8, 0, Math.PI / 2); this.play(A, 'sb_ora', 1.3); this.play(D, 'hurt1'); foe.setFace('pain', true); this.fists.obj.visible = true; });
    this.at(2.25, () => w.bg(1, [0.8, 0.08, 0.05], [1, 0.75, 0.12]));
    this.at(3.05, () => w.bg(2, [0.05, 0.3, 0.75], [0.55, 0.95, 1]));
    this.at(3.75, () => w.bg(1, [1, 0.9, 0.3], [1, 0.32, 0.05]));
    for (let i = 0; i < 26; i++) this.at(1.45 + i * 0.105, () => {
      this.n++;
      snd.punch(0.75 + (i % 5) * 0.09);
      this.side ^= 1;
      this.play(D, this.side ? 'hurt1' : 'hurt2');
      const p = V(0.75 + rng.range(-0.1, 0.2), rng.range(0.75, 1.65), rng.range(-0.25, 0.35));
      fx.burst(p, rng.range(0.4, 0.85), rng.pick([[1, 0.62, 0.1], [1, 0.9, 0.3], [1, 1, 1]] as RGB[]), 0.1);
      fx.streaks(p, 4, 9, [[1, 1, 1], [0.7, 0.94, 1]], V(1, 0.2, 0));
      w.dir.shake(0.14);
      if (i % 3 === 0) fx.text(['ONE!', 'TWO!', 'ONE!', 'TWO!', '20!', '45!', '70!', '98!', '99!'][i / 3], { at: V(rng.range(-0.8, 1.7), rng.range(1.9, 2.4), 0.3), size: 0.26 + i * 0.012, a: INK_YELLOW[0], b: INK_RED[1], life: 0.34, grow: 0.3, yaw: 0, tilt: rng.range(-0.25, 0.25) });
      if (i % 9 === 8) w.hitstop(3, foe);
    });
    this.at(4.2, () => snd.suck(0.1));
    this.at(4.25, () => {
      this.fists.obj.visible = false;
      this.big.obj.visible = true;
      w.bg(1, [1, 0.42, 0.06], [1, 0.96, 0.7]);
      this.play(A, 'sb_u3');
      this.play(D, 'launch');
      w.impact([2, 1, 2], V(0.8, 1.2, 0));
      w.slow(0.4, 0.3);
      w.dir.shake(0.9);
      w.zoom(0.3);
      snd.boom();
      snd.punch(1.7);
      for (let i = 0; i < 3; i++) fx.mesh('sonic', { at: V(0.8, 1.2 + i * 0.9, 0), rot: [0, -Math.PI / 2, 0], s: (k) => 0.8 + k * 1.7, life: 0.5 + i * 0.1 });
      for (let i = 0; i < 8; i++) fx.mesh((['flame0', 'flame1', 'flame2'] as const)[i % 3], { at: V(0.6 + Math.cos(i * 0.8) * 0.9, 0, Math.sin(i * 0.8) * 0.9), rot: [0, i, 0], s: 1.5, life: 0.8 });
      fx.text('HUNDRED!!', { at: V(0.6, 2.7, 0.5), size: 0.55, a: INK_YELLOW[0], b: INK_RED[1], life: 0.8, grow: 0.4 });
    });
    this.at(5.18, () => this.wrap(false));
    this.begin();
  }
  private m = new THREE.Matrix4();
  protected act(t: number) {
    if (t >= 1.4 && t < 4.25) {
      const q = new THREE.Quaternion();
      const s = V();
      const p = V();
      const Z = V(0, 0, 1);
      this.rnd.forEach((r, i) => {
        const k = (t * 5.6 * r[3] + r[0]) % 1;
        const e = k < 0.55 ? ease.inCubic(k / 0.55) : 1;
        const sc = (k < 0.55 ? 0.13 + e * 0.13 : 0.26 * (1 - (k - 0.55) / 0.45)) * (0.75 + r[0] * 0.6) * (1 + seg(t, 3, 4.2) * 0.6);
        p.set(lerp(-1.1, 0.62, e), 1.18 + r[1] * lerp(1.15, 0.42, e), r[2] * lerp(1.4, 0.4, e));
        q.setFromUnitVectors(Z, V(1, -r[1] * 0.35, -r[2] * 0.4).normalize());
        this.fists.inst[0].setMatrixAt(i, this.m.compose(p, q, s.set(sc, sc, sc * (1 + (1 - k) * 0.5))));
      });
      this.fists.inst[0].instanceMatrix.needsUpdate = true;
    }
    if (t >= 4.25) {
      const k = ease.outExpo(seg(t, 4.25, 4.9));
      this.foe.root.position.set(0.95, k * 6 + seg(t, 4.5, 5.2) * 5, 0);
      this.foe.root.rotation.set(-t * 9, -Math.PI / 2, 0);
      this.big.obj.position.set(0.75, -0.6 + k * 2.5, 0);
      this.big.obj.quaternion.setFromUnitVectors(V(0, 0, 1), V(0, 1, 0));
      this.big.obj.scale.setScalar(1.25 + k * 0.5);
      this.big.dis.value = seg(t, 4.75, 5.15);
    }
  }
}

/* ================================================================== RIN */

const ACID: RGB[] = [[0.45, 1, 0.5], [1, 0.42, 0.82], [0.4, 0.85, 1], [1, 0.86, 0.3], [0.72, 0.5, 1]];

export class RinOpen extends Act {
  readonly dur = 3.1;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, 'chemistry');
    const { fx, snd } = w;
    const { hero } = this;
    hero.place(0, 0, 0);
    this.only(A);
    this.rigs = [RIG.menace, RIG.cold];
    this.shots = [
      { t: 0, cam: (s, u, t) => { near(s, hero, 2.5, Math.sin(t * 2.4) * 0.5, -0.2, 0, 48, Math.sin(t * 3) * 14); void u; } },
      { t: 1.25, cam: (s, _u, t) => { const k = Math.floor(t * 12); s.p.set(Math.sin(k * 2.1) * 2.3, 0.7 + (k % 3) * 0.6, 2.4 + Math.cos(k) * 0.5); s.l.set(0, 1.15, 0); s.fov = 48 + (k % 4) * 9; s.roll = (k % 5) * 9 - 18; } },
      { t: 2.15, cam: dolly([0.1, 1.25, 2.6, 0, 1.2, 0, 50, 0], [0.05, 1.3, 1.45, 0, 1.2, 0, 92, -12], ease.outExpo) },
    ];
    this.at(0.01, () => { this.play(A, 'ri_pourmad'); hero.setFace('joy', true); snd.fizz(); this.title(); });
    ['H', 'HE', 'LI', '?', 'NA', 'NE', 'WTF', 'CL'].forEach((s, i) => this.at(0.1 + i * 0.13, () => {
      const c = ACID[i % 5];
      fx.text(s, { at: V(Math.cos(i * 0.8) * 1.0, 0.7 + (i % 4) * 0.42, -0.4 + Math.sin(i) * 0.4), size: 0.27, a: INK_WHITE[0], b: c, life: 1.4, calm: true, yaw: 0, rise: 0.4, tilt: (i % 3) * 0.2 - 0.2 });
      snd.glass(0.3);
      fx.mesh('goo', { at: hero.bone(i % 2 ? 'haL' : 'haR', V()).add(V(0, 0.2, 0)), s: 0.14, tint: c, life: 0.8, line: 2, tick: (m) => (m.obj.position.y += 0.02) });
    }));
    this.at(1.25, () => { w.onBanner(null); w.style('acid', 0.45); w.glitch(0.3, 0.35); this.rigs = [RIG.hero, RIG.cold]; this.play(A, 'ri_awaken'); hero.setFace('shock', true); snd.gulp(); snd.boom(); w.bg(3, [0.16, 0.5, 0.3], [0.7, 1, 0.6]); });
    [1.45, 1.65, 1.85].forEach((t, i) => this.at(t, () => { snd.pop(); w.bg(3, [0.45, 0.2, 0.6], ACID[i + 1]); fx.mesh('star', { at: V((i - 1) * 1.1, 1.2, -0.6), s: (k) => 0.4 + k * 1.1, tint: ACID[i], life: 0.3 }); }));
    this.at(2.15, () => { w.style(0); w.glitch(0.5, 0.15); w.bg(1, [0.05, 0.3, 0.12], [0.8, 1, 0.5]); this.play(A, 'ri_o2'); hero.setFace('joy', true); w.impact([1, 2], V(0, 1.2, 0.5)); snd.whoosh(1.5); });
    this.at(2.4, () => { snd.glass(1); fx.text('OOPS.', { at: V(0.1, 1.85, 0.5), size: 0.2, a: INK_WHITE[0], b: [0.4, 1, 0.5], life: 0.6, calm: true, tilt: 0.1, yaw: 0 }); });
    this.at(3.08, () => this.wrap(false));
    this.begin();
  }
}

/** Vòng quay phản ứng: sáu lần thử, sáu cơ thể khác nhau, không lần nào đúng. */
export class Roulette extends Act {
  readonly dur = 5.5;
  private mode = -1;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, 'chemistry');
    const { fx, snd } = w;
    const { hero, foe } = this;
    hero.place(-1.75, -0.7, 0.75);
    foe.place(0.25, 0, 0);
    this.rigs = [RIG.menace, RIG.noon];
    const R: [string, string][] = [['+ HELIUM', 'FWOOMP!'], ['+ SHRINK?', 'PIP!'], ['+ GROWTH', 'STREEETCH'], ['+ IRON(ING)', 'FLAT!'], ['+ GELATIN', 'WOBBLE'], ['+ WATER', '...']];
    this.shots = R.map((_, i) => ({ t: i * 0.78, cam: i === 5
      ? (s: Shot, u: number) => near(s, foe, lerp(1.5, 0.75, ease.inCubic(u)), 0.1, 0, 0, 36, 0)
      : dolly([i % 2 ? 1.6 : -0.5, 0.9 + (i % 3) * 0.35, i === 2 ? 5.2 : 4.0, -0.1, i === 2 ? 1.7 : 1.2, 0, i === 1 ? 34 : 52, i % 2 ? 7 : -7], [i % 2 ? 1.2 : -0.2, 1.2, i === 2 ? 4.7 : 3.5, -0.1, i === 2 ? 1.6 : i === 1 ? 0.6 : 1.25, 0, i === 1 ? 26 : 48, i % 2 ? 3 : -3]) }));
    R.forEach(([f, word], i) => this.at(i * 0.78 + 0.01, () => {
      this.mode = i;
      this.play(A, i === 5 ? 'ri_idle' : i % 2 ? 'ri_o2' : 'ri_sign');
      hero.setFace(i === 5 ? 'shock' : 'joy', true);
      this.play(D, i === 4 ? 'dizzy' : i === 5 || i === 2 ? 'stand' : 'panic');
      foe.setFace(i === 5 ? 'calm' : 'shock', true);
      const c = ACID[i % 5];
      w.glitch(i === 5 ? 0 : 0.9, 0.12);
      if (i < 5) {
        w.style('acid', 0.25 + i * 0.1);
        fx.mesh('star', { at: V(0.25, 1.1, 0.2), s: (k) => 0.5 + k * 1.2, tint: c, life: 0.13 });
        for (let j = 0; j < 5; j++) fx.smoke(V(0.25, 0.1, -0.7), 2, { ring: true, spread: 4.4, size: 0.2, up: 0.5, col: ACID[(i + j) % 5], life: 0.45 });
        snd.pop();
        snd.glass(0.7);
      } else {
        fx.clear();
        w.style(0);
        snd.setMood('silent');
        snd.gulp();
        this.A.a.root.visible = false;
      }
      w.onBanner({ kind: 'formula', text: `Attempt ${i + 1}: ${f}`, tone: 'chem' });
      fx.text(word, { at: V(i === 5 ? 0.5 : 1.35, i === 5 ? 2.0 : 2.1, 0.2), size: i === 5 ? 0.12 : i === 2 ? 0.2 : 0.28, a: INK_WHITE[0], b: c, life: 0.7, grow: i === 1 ? -0.5 : 0.5, calm: i === 5, yaw: 0 });
    }));
    this.at(4.75, () => { snd.fizz(); foe.setFace('joy', true); this.say(D.def.name, '…oh. I actually feel fi—'); });
    this.at(5.25, () => { snd.suck(0.22); w.flash(1); });
    this.at(5.48, () => { w.onBanner(null); snd.setMood('off'); this.wrap(true); });
    this.begin();
  }
  protected act(t: number) {
    const f = this.foe;
    const k = seg(t, this.mode * 0.78, this.mode * 0.78 + 0.62);
    const pop = ease.outBack(clamp(k * 2.4));
    f.resetScale();
    f.root.scale.set(1, 1, 1);
    f.root.position.set(0.25, 0, 0);
    f.root.rotation.set(0, 0.1, 0);
    if (this.mode === 0) {
      f.bones.head.scale.setScalar(1 + pop * 2.1);
      f.root.position.y = ease.inOut(k) * 0.9;
      f.root.rotation.z = Math.sin(t * 7) * 0.16;
    } else if (this.mode === 1) f.root.scale.setScalar(lerp(1, 0.26, pop));
    else if (this.mode === 2) {
      f.bones.neck.scale.set(1, 1 + pop * 11, 1);
      f.bones.head.scale.set(1, 1 / (1 + pop * 11), 1);
      f.root.rotation.z = Math.sin(t * 9) * 0.07;
    } else if (this.mode === 3) {
      f.root.scale.set(1.25, 1.1, 0.035);
      f.root.rotation.y = t * 7;
    } else if (this.mode === 4) {
      const j = Math.sin(t * 26) * 0.34;
      f.root.scale.set(1 + j, 1 - j * 0.8, 1 + j);
      for (const b of ['uaL', 'uaR'] as const) f.bones[b].scale.set(1.9 + j, 1, 1);
    } else if (t > 5.0) f.root.position.x += rng.range(-0.02, 0.02) * seg(t, 5, 5.4) * 3;
  }
}

/* ================================================================== REI */

export class ReiCourt extends Act {
  readonly dur = 5.0;
  private g: Vfx;
  private hits: [number, THREE.Vector3, number][] = [[0.95, V(-0.9, 0, 0.9), 0.7], [1.75, V(1.9, 0, -0.8), 1.25], [2.6, V(0.9, 0, 0), 2.3]];
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, 'discipline');
    const { fx, snd } = w;
    const { hero, foe } = this;
    this.g = this.vfx('gavel', { line: 4 });
    this.g.obj.visible = false;
    hero.place(-2.7, -1.2, Math.PI / 2 - 0.25);
    foe.place(0.9, 0, -Math.PI / 2 - 0.3);
    w.style('court', 1, [0.88, 0.07, 0.14]);
    this.rigs = [RIG.menace, RIG.noon];
    // mỗi nhát búa, máy lùi xa thêm một cỡ; máy không bao giờ rung lắc trước khi búa chạm
    this.shots = [
      { t: 0, cam: dolly([-1.5, 0.35, 0.5, -2.65, 1.2, -1.2, 44, 0], [-1.65, 0.32, 0.25, -2.65, 1.3, -1.2, 38, 0], ease.lin) },
      { t: 0.8, cam: dolly([0.3, 0.7, 3.6, -0.5, 0.8, 0.4, 46, 0]) },
      { t: 1.6, cam: dolly([-0.6, 1.5, 5.4, 0.6, 1.1, -0.2, 48, 0]) },
      { t: 2.4, cam: dolly([0.2, 2.7, 9.4, 0.3, 1.9, 0, 50, 0]) },
      { t: 3.3, cam: dolly([0.15, 1.35, -0.75, -2.7, 1.3, -1.2, 40, 0], [-0.75, 1.32, -0.95, -2.7, 1.32, -1.2, 58, 0], ease.outExpo) },
      { t: 4.1, cam: dolly([0.2, 1.3, 2.4, 0.9, 1.2, 0, 42, 0], [0.45, 1.3, 1.9, 0.9, 1.25, 0, 38, 0], ease.lin) },
    ];
    this.at(0.01, () => { this.only(A); this.play(A, 're_idle'); hero.setFace('smug', true); snd.setMood('silent'); snd.gong(); this.title(); });
    const charge = [['EXHIBIT A', 'LATE'], ['EXHIBIT B', 'UNTUCKED'], ['EXHIBIT C', 'BREATHING']];
    this.hits.forEach(([t, p, s], i) => {
      this.at(t - 0.15, () => { this.only(null); w.onBanner(null); this.play(A, 're_gavel', 1.1); this.play(D, 'panic'); foe.setFace('shock', true); this.g.obj.visible = true; snd.whoosh(0.5); });
      this.at(t, () => {
        snd.stomp();
        snd.stamp();
        if (i === 2) snd.boom();
        w.impact(i === 2 ? [2, 1, 2] : [2, 1], p);
        w.hitstop(5 + i * 3);
        w.dir.shake(0.35 + i * 0.35);
        fx.mesh('quake', { at: p.clone().setY(-0.05), s: 0.55 + s * 0.4, life: 0.9, melt: 0.6 });
        fx.crack(p, 1 + s, 4);
        fx.text('ORDER!', { at: p.clone().add(V(0, 1.4 + s * 1.5, 0.4)), size: 0.3 + s * 0.27, a: INK_WHITE[0], b: INK_RED[1], life: 0.6, tilt: 0, yaw: 0 });
        w.room.fur.blast(p, 3, 3, rng);
      });
      this.at(t + 0.2, () => fx.seal(`${charge[i][1]}`, V(0.9 + (i - 1) * 0.32, 1.75 - i * 0.4, 0.35), 0.26 + i * 0.16, { life: 3.2, tilt: (i - 1) * 0.22 }));
    });
    this.at(3.3, () => { this.g.obj.visible = false; this.only(A); w.bg(1, [0.06, 0.01, 0.03], [0.62, 0.04, 0.1]); this.play(A, 're_point'); hero.setFace('shout', true); w.impact([2], V(-2.4, 1.3, -1)); snd.gong(); w.lines(1, [1, 0.95, 0.88], 0.3); fx.text('GUILTY!', { at: V(-2.3, 2.0, -1.5), size: 0.34, a: INK_WHITE[0], b: INK_RED[1], life: 0.75, yaw: -0.3, grow: 0.35 }); });
    this.at(4.1, () => { this.only(D); w.bg(3, [0.06, 0.01, 0.03], [0.5, 0.04, 0.09]); this.play(D, 'stand'); foe.setFace('shock', true); snd.stamp(); w.dir.shake(0.3); fx.seal('GUILTY', V(0.86, 1.05, 0.5), 0.72, { life: 0.95, tilt: -0.14 }); this.say(A.def.name, 'Sentence: I am telling your mother.'); });
    this.at(4.98, () => { snd.setMood('off'); this.wrap(false); });
    this.begin();
  }
  protected act(t: number) {
    for (const [h, p, s] of this.hits) {
      if (t < h - 0.15 || t > h + 0.62) continue;
      const k = ease.inExpo(seg(t, h - 0.15, h));
      const o = this.g.obj;
      o.scale.setScalar(s);
      // cán ngả về phía sau, đầu búa bổ xuống quanh chuôi
      const a = lerp(-1.25, 0, k);
      const L = 2.7 * s;
      o.rotation.set(a, 0.35, 0, 'YXZ');
      const back = V(Math.sin(0.35), 0, Math.cos(0.35)).multiplyScalar(-L);
      const piv = p.clone().add(back);
      o.position.copy(piv).add(V(0, 0, L).applyEuler(o.rotation));
    }
  }
}

/* ================================================================== SENSEI */

export class SenseiOpen extends Act {
  readonly dur = 3.0;
  private c: Vfx;
  private h: Vfx;
  private m: Vfx;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, null);
    const { snd } = w;
    const { hero } = this;
    this.only(A);
    hero.place(0, 0, 0);
    this.c = this.vfx('clock', { line: 4 });
    this.h = this.vfx('hand_h', { line: 2 });
    this.m = this.vfx('hand_m', { line: 2 });
    for (const x of [this.c, this.h, this.m]) { x.obj.position.set(0, 1.9, -1.6); x.obj.scale.setScalar(1.75); }
    this.rigs = [{ ...RIG.silhouette, dark: 0.93, col: [0.7, 1, 0.88] }, RIG.cold];
    // máy hoàn toàn đứng im. Đó là điều đáng sợ.
    this.shots = [
      { t: 0, cam: dolly([0, 1.45, 4.6, 0, 1.5, 0, 38, 0]) },
      { t: 1.75, cam: (s) => near(s, hero, 0.95, 0.12, -0.2, -0.03, 28, 0) },
    ];
    this.at(0.01, () => { w.bg(1, [0.015, 0.04, 0.035], [0.03, 0.085, 0.07]); this.play(A, 'se_idle'); snd.setMood('silent'); w.pipe.p.uVig.value = 0.9; });
    [0.2, 0.7, 1.2].forEach((t) => this.at(t, () => snd.clock()));
    this.at(0.7, () => this.title());
    this.at(1.2, () => { if (A.a.glasses) A.a.glasses.glint.value = 1; });
    this.at(1.75, () => { w.onBanner(null); this.c.obj.visible = this.h.obj.visible = this.m.obj.visible = false; this.play(A, 'se_sign'); snd.glint(); this.rigs = [{ ...RIG.menace, dark: 0.42 }, RIG.cold]; });
    this.at(2.1, () => { snd.stamp(); w.hitstop(4); this.say('Teacher', 'I will wait.'); });
    this.at(2.98, () => { if (A.a.glasses) A.a.glasses.glint.value = 0; w.pipe.p.uVig.value = 0.42; this.wrap(false); });
    this.begin();
  }
  protected act(t: number) {
    const s = Math.floor(t * 2 + 0.6);
    this.m.obj.rotation.z = -s * (TAU / 60) - 5.6;
    this.h.obj.rotation.z = -2.1 - s * 0.01;
  }
}

/** "Hết giờ làm bài": cả thế giới ngừng, chỉ thầy còn đi lại, đặt từng viên phấn vào không khí. */
export class TimeStop extends Act {
  readonly dur = 6.9;
  private ch: Vfx;
  private home: { p: THREE.Vector3; t: number; d: number }[] = [];
  private clock: Vfx;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D, 'teacher');
    const { fx, snd } = w;
    const { hero, foe } = this;
    const N = 120;
    this.ch = this.vfx('chalk', { count: N, line: 1.8 });
    this.ch.obj.visible = false;
    this.clock = this.vfx('clock', { line: 3 });
    this.clock.obj.visible = false;
    for (let i = 0; i < N; i++) {
      const y = 1 - ((i + 0.5) / N) * 1.72;
      const a = i * 2.39996;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      this.home.push({ p: V(Math.cos(a) * r * 1.9, 1.12 + y * 1.75, Math.sin(a) * r * 1.9), t: 1.35 + (i / N) * 1.9, d: rng.range(0, 0.16) });
      this.home[i].p.y = Math.max(0.12, this.home[i].p.y);
    }
    hero.place(-2.6, 0, Math.PI / 2);
    foe.place(0, 0, -Math.PI / 2);
    this.rigs = [RIG.cold, RIG.side];
    this.shots = [
      { t: 0, cam: dolly([-1.0, 1.15, 2.5, -2.3, 1.25, 0, 44, -6], [-1.2, 1.1, 2.1, -2.3, 1.25, 0, 40, -10]) },
      { t: 1.25, cam: (s, u) => { const a = lerp(0.2, 1.5, ease.inOut(u)); s.p.set(Math.sin(a) * 5.4, lerp(1.2, 2.5, u), Math.cos(a) * 5.4); s.l.set(0, 1.15, 0); s.fov = 46; s.roll = 0; } },
      { t: 3.6, cam: dolly([1.35, 1.2, 4.3, 1.6, 1.05, 0, 44, 0]) },
      { t: 4.7, cam: (s, u) => near(s, hero, lerp(1.05, 0.92, u), 0.15, -0.2, -0.03, 30, 0) },
      { t: 5.45, cam: dolly([-0.4, 1.3, 4.6, 0, 1.2, 0, 44, 0], [-0.2, 1.3, 3.6, 0, 1.2, 0, 54, 0]) },
    ];
    this.at(0.01, () => { this.play(A, 'se_dio'); hero.setFace('smug', true); this.play(D, 'air2'); foe.setFace('angry', true); foe.root.position.y = 0.25; w.pipe.p.uCtr.value.set(0.42, 0.55); snd.suck(0.35); this.say('Teacher', 'Pencils down.'); });
    this.at(0.3, () => { foe.speed = 0; w.style('stop', 0); snd.boom(); snd.gong(); w.dir.shake(0.4); if (A.a.glasses) A.a.glasses.glint.value = 1; });
    this.at(1.0, () => snd.setMood('silent'));
    this.at(1.25, () => { w.onBanner(null); this.play(A, 'se_run', 0.55); this.ch.obj.visible = true; });
    for (let i = 0; i < 14; i++) this.at(1.35 + i * 0.136, () => snd.glint());
    this.at(3.6, () => { hero.place(2.75, 0.2, -Math.PI / 2 + 0.5); this.play(A, 'se_sit'); hero.setFace('calm', true); this.clock.obj.visible = true; this.clock.obj.position.set(1.0, 2.35, -1.5); this.clock.obj.scale.setScalar(0.62); snd.clock(); this.say('Teacher', 'Four seconds of lesson left. Plenty.'); });
    this.at(4.1, () => snd.clock());
    this.at(4.7, () => { snd.clock(); w.onBanner(null); hero.place(-2.7, 0, 0.6); this.play(A, 'se_sign'); this.clock.obj.visible = false; this.only(A); w.bg(1, [0.03, 0.07, 0.06], [0.1, 0.24, 0.2]); });
    this.at(4.98, () => { snd.stamp(); w.hitstop(5); this.say('Teacher', 'Class resumes.'); });
    this.at(5.45, () => { w.onBanner(null); w.bg(0); this.only(null); hero.place(-2.9, -0.6, -Math.PI / 2); this.play(A, 'se_idle'); foe.speed = 1; w.style(0); w.flash(0.8); snd.setMood('off'); snd.snipe(); });
    [5.56, 5.64, 5.72, 5.8].forEach((t, i) => this.at(t, () => {
      this.play(D, i % 2 ? 'hurt1' : 'hurt2');
      foe.setFace('pain', true);
      snd.punch(0.9);
      snd.snipe();
      w.dir.shake(0.5);
      fx.burst(V(rng.range(-0.3, 0.3), rng.range(0.7, 1.6), 0.3), 0.9, [1, 1, 0.94]);
      fx.smoke(V(0, 1.1, 0), 2, { spread: 5, size: 0.17, tone: 1, life: 0.5 });
    }));
    this.at(5.9, () => {
      this.ch.obj.visible = false;
      w.impact([2, 1, 2], V(0, 1.1, 0));
      snd.boom();
      w.slow(0.4, 0.5);
      fx.cubesBurst(V(0, 1.1, 0), 80, 8, [[1, 1, 0.96], [0.92, 0.92, 0.86]], 0.07);
      fx.smoke(V(0, 0, 0), 18, { ring: true, spread: 9, size: 0.3, up: 0.5, tone: 1, life: 0.9 });
      fx.strokes(V(0, 1.2, 0.8), [poly(40, 1.45, 1), [[-1, 1], [1, -1]], [[1, 1], [-1, -1]]], { w: 0.12, col: [0.93, 0.08, 0.08], dur: 0.2, life: 1.0 });
      fx.text('0/10', { at: V(1.25, 2.25, 0.8), size: 0.55, a: INK_RED[0], b: INK_RED[1], life: 0.95, calm: true, yaw: 0, tilt: 0.16 });
    });
    this.at(6.88, () => { if (A.a.glasses) A.a.glasses.glint.value = 0; this.wrap(true); });
    this.begin();
  }
  private mt = new THREE.Matrix4();
  protected act(t: number) {
    const p = this.w.pipe.p;
    if (t >= 0.3 && t < 5.45) p.uStyleK.value = Math.min(1, ease.outCubic(seg(t, 0.3, 1.15)) + (t > 1.15 ? 1 : 0));
    if (t >= 1.25 && t < 3.6) {
      // đi một vòng quanh nạn nhân, tay sau lưng
      const a = Math.PI + sstep(1.25, 3.6, t) * 3.9;
      this.hero.root.position.set(Math.cos(a) * 2.7, 0, Math.sin(a) * 2.7);
      this.hero.yaw = Math.atan2(-Math.sin(a), Math.cos(a));
    }
    if (t >= 5.45) this.foe.root.position.y = 0.25 * (1 - seg(t, 5.45, 5.55));
    if (t >= 1.25 && t < 5.95) {
      const aim = V(0, 1.15, 0);
      const s = V();
      const q = new THREE.Quaternion();
      this.home.forEach((h, i) => {
        const k = ease.inCubic(seg(t, 5.47 + h.d, 5.62 + h.d));
        const born = ease.outBack(seg(t, h.t, h.t + 0.12));
        const x = h.p.clone().lerp(aim, k * 0.85);
        this.mt.lookAt(aim, x, V(0, 1, 0));
        q.setFromRotationMatrix(this.mt);
        const z = k >= 1 ? 1e-4 : Math.max(1e-4, born) * 0.95;
        this.ch.inst[0].setMatrixAt(i, this.mt.compose(x, q, s.set(z, z, z * (1 + k * 2))));
      });
      this.ch.inst[0].instanceMatrix.needsUpdate = true;
    }
  }
}

type ActCtor = new (w: World, A: Unit, D: Unit) => Show;
export const OPEN: Record<Unit['def']['id'], ActCtor> = { shino: ShinoOpen, fumi: FumiOpen, shibu: Barrage, rin: RinOpen, rei: ReiCourt, sensei: SenseiOpen };
