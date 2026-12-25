import * as THREE from 'three';
import { L, tr } from '../i18n';
import type { Shot } from './camera';
import type { Character } from './character';
import type { MoodId } from './classroom';
import type { Unit } from './fight';
import { INK_BLUE, INK_RED, INK_WHITE, INK_YELLOW, type RGB } from './fx';
import { clamp, ease, lerp, rng } from './util';
import type { Runner, World } from './world';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const tmp = V();
export const tmp2 = V();

export interface ShotDef { t: number; cam: (s: Shot, u: number, t: number) => void }

/** Phân cảnh = danh sách cú máy + danh sách tín hiệu, chạy trên thời gian mô phỏng nên hitstop đóng băng cả hai. */
export abstract class Show implements Runner {
  smooth = 0;
  t = 0;
  done = false;
  abstract readonly dur: number;
  protected shots: ShotDef[] = [];
  private cues: { t: number; f: () => void }[] = [];
  private ci = 0;
  onEnd?: () => void;
  constructor(protected w: World) {}

  protected at(t: number, f: () => void) {
    this.cues.push({ t, f });
  }
  /** `from` cho phép vào giữa cảnh khi màn mở riêng đã thay phần đầu. */
  protected begin(from = 0) {
    this.t = from;
    this.cues.sort((x, y) => x.t - y.t);
    this.fire();
    this.frame();
  }
  protected tick(_t: number, _dt: number) {}
  /** Hook after the camera is placed: per-shot lighting rigs and forced perspective. */
  protected onFrame(_shot: number) {}
  private inserts: { t: number; make: () => Show }[] = [];
  private child: Show | null = null;
  /** Splice another cinematic (e.g. the compress–silence–explode flurry) into this timeline. */
  insert(t: number, make: () => Show) {
    this.inserts.push({ t, make });
    this.inserts.sort((a, b) => a.t - b.t);
  }
  private fire() {
    while (this.ci < this.cues.length && this.cues[this.ci].t <= this.t) this.cues[this.ci++].f();
  }
  private frame() {
    let i = this.shots.length - 1;
    while (i > 0 && this.t < this.shots[i].t) i--;
    const s = this.shots[i];
    const e = i + 1 < this.shots.length ? this.shots[i + 1].t : this.dur;
    this.w.dir.shot.roll = 0;
    s.cam(this.w.dir.shot, clamp((this.t - s.t) / (e - s.t)), this.t);
    this.w.dir.update(0, 0);
    this.onFrame(i);
  }

  update(dt: number) {
    if (this.done) return;
    if (this.child) {
      this.child.update(dt);
      if (this.child.done) {
        this.child = null;
        this.frame();
      }
      return;
    }
    const next = this.inserts[0];
    if (next && this.t + dt >= next.t) {
      this.inserts.shift();
      this.child = next.make();
      return;
    }
    this.t += dt;
    this.tick(this.t, dt);
    this.frame();
    this.fire();
    if (this.t >= this.dur) {
      this.done = true;
      this.w.onBanner(null);
      this.onEnd?.();
    }
  }
}

/** Cận cảnh quanh đầu một nhân vật: góc tính từ hướng mặt. */
export function near(s: Shot, c: Character, d: number, ang = 0, dy = 0, ly = 0, fov = 30, roll = 0) {
  c.head(tmp);
  const y = c.yaw + ang;
  s.p.set(tmp.x + Math.sin(y) * d, tmp.y + dy, tmp.z + Math.cos(y) * d);
  s.l.set(tmp.x, tmp.y + ly, tmp.z);
  s.fov = fov;
  s.roll = roll;
}
/** Điểm quanh đầu nhân vật theo khung nhìn của máy đang chĩa vào mặt: phải, lên, ra trước. */
export function rel(c: Character, right: number, up: number, fwd = 0.1) {
  const h = c.head(V());
  const x = Math.sin(c.yaw);
  const z = Math.cos(c.yaw);
  return h.add(V(z * right + x * fwd, up, -x * right + z * fwd));
}
export const arm = (u: Unit, on: boolean) => {
  if (u.a.weapon) u.a.weapon.visible = on;
  if (u.a.extra.flaskL) u.a.extra.flaskL.visible = on;
  if (u.a.book) u.a.book.visible = false;
};
export const dark = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/* ================================================================== */
/* MỞ MÀN: cả lớp đang học bài, thầy vừa quay lưng là hai đứa lao vào    */
/* ================================================================== */

export class IntroShow extends Show {
  readonly dur = 4.5;
  constructor(w: World, A: Unit, B: Unit) {
    super(w);
    const { room, fx, snd } = w;
    const sa = room.fur.rows[3];
    const sb = room.fur.rows[2];
    room.fur.snap('rows', true);
    for (const [u, s] of [[A, sa], [B, sb]] as const) {
      u.c.place(s[0], s[1] + 0.44, Math.PI);
      u.c.play('sitBook', { fade: 0, restart: true });
      u.c.setFace('calm', true);
      arm(u, false);
      u.a.book!.visible = true;
    }
    snd.setMood('off');
    this.shots = [
      { t: 0, cam: (s, u) => { s.p.set(lerp(1.7, 0.3, ease.inOut(u)), lerp(1.7, 1.36, u), lerp(-6.3, -5.55, ease.outCubic(u))); s.l.set(0, 0.98, -2.2); s.fov = 48; s.roll = 0; } },
      { t: 1.35, cam: (s, u) => near(s, A.c, lerp(0.86, 0.72, ease.outCubic(u)), 0.42, -0.03, 0.01, 32, -7) },
      { t: 2.0, cam: (s, u) => near(s, B.c, lerp(0.86, 0.72, ease.outCubic(u)), -0.42, -0.03, 0.01, 32, 7) },
      { t: 2.65, cam: (s, u) => { s.p.set(lerp(0.4, -0.2, u), lerp(0.5, 0.95, u), lerp(6.4, 5.7, u)); s.l.set(0, 1.35, 0); s.fov = 58; s.roll = 5; } },
      { t: 3.62, cam: (s, u) => { const k = ease.inOut(u); s.p.set(lerp(3.4, -5.2, k), lerp(1.1, 1.9, k), lerp(4.8, 1.6, k)); s.l.set(0, 1.05, 0.2); s.fov = 50; } },
    ];
    this.at(0.75, () => { A.c.yaw = Math.PI + 0.75; B.c.yaw = Math.PI - 0.75; A.c.setFace('angry'); B.c.setFace('angry'); snd.clock(); });
    this.at(1.1, () => snd.suck(0.25));
    for (const [t, u, x] of [[1.35, A, -1], [2.0, B, 1]] as const) this.at(t, () => {
      A.a.root.visible = u === A;
      B.a.root.visible = u === B;
      w.teacher.root.visible = false;
      u.c.place(x * 1.4, 0.4, x < 0 ? Math.PI / 2 : -Math.PI / 2);
      u.c.play('guard', { fade: 0, restart: true });
      u.c.setFace('angry', true);
      arm(u, true);
      w.bg(1, dark(u.def.rgb, 0.16), u.def.rgb);
      w.onBanner({ kind: 'title', name: u.def.name, sub: tr(u.def.subj), col: u.def.col });
      snd.whoosh(1.3);
      snd.glint();
      w.dir.punch(0.12);
    });
    this.at(2.65, () => {
      A.a.root.visible = B.a.root.visible = true;
      w.teacher.root.visible = w.teacherOn;
      w.bg(0);
      w.onBanner(null);
      room.fur.snap('arena');
      room.fur.blast(V(0, 0, 0), 5, 8, rng);
      snd.boom();
      w.dir.shake(0.6);
      w.zoom(0.25);
      w.lines(0.9);
      fx.smoke(V(0, 0, 0), 30, { ring: true, spread: 6.5, size: 0.5, up: 1.2 });
      fx.ring(V(0, 0, 0), 5.4, 0.55);
      fx.exams(V(0, 1, 0), 40, 6);
      fx.cubesBurst(V(0, 0.4, 0), 40, 7);
      fx.crack(V(0, 0, 0), 2.2, 4);
      fx.text('DOOOM!', { at: V(-0.2, 2.75, 1.2), size: 0.95, a: INK_YELLOW[0], b: INK_YELLOW[1], life: 0.85, grow: 0.3, tilt: 0.12 });
      A.c.play('air1', { fade: 0, restart: true });
      B.c.play('air2', { fade: 0, restart: true });
      A.c.setFace('shout', true);
      B.c.setFace('shout', true);
      w.slow(0.45, 0.5);
    });
    this.at(3.45, () => { snd.setMood('fight'); });
    this.at(3.62, () => {
      for (const [u, x, z] of [[A, -1.9, 0.6], [B, 1.9, -0.3]] as const) {
        u.c.place(x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2);
        u.c.play('dodge', { fade: 0, restart: true });
        fx.smoke(u.c.pos, 6, { spread: 2, size: 0.24 });
      }
      snd.thud(0.8);
    });
    this.at(4.0, () => { for (const u of [A, B]) u.c.play('guard', { fade: 0.16 }); });
    this.begin();
    
    
    this.tick = (t) => {
      if (t < 2.65 || t > 3.62) return;
      const k = clamp((t - 2.65) / 0.95);
      const y = Math.sin(k * Math.PI) * 1.5;
      A.c.root.position.set(lerp(-1.1, -0.62, k), y, 0.15);
      B.c.root.position.set(lerp(1.1, 0.62, k), y, 0.15);
    };
  }
}

/* ================================================================== */
/* THẦY QUAY LẠI: cả thế giới bật về lớp học bình thường                 */
/* ================================================================== */

export class LookShow extends Show {
  readonly dur: number;
  constructor(w: World, seated: Unit[], caught: Unit[], short: boolean) {
    super(w);
    const { fx, snd, room } = w;
    const T = w.teacher;
    this.dur = caught.length ? 1.75 : short ? 1.75 : 2.3;
    w.writing = false;
    room.fur.snap('rows', true);
    w.pipe.p.uDesat.value = 0;
    const sp = T.pos.clone();
    T.c.yaw = Math.PI;
    T.c.play('glance', { fade: 0.03, restart: true });
    T.glasses!.glint.value = 0.6;
    snd.setMood('silent');
    seated.forEach((u) => {
      const s = room.fur.rows[u.i ? 2 : 3];
      u.c.place(s[0], s[1] + 0.44, Math.PI);
      u.c.play('sitBook', { fade: 0, restart: true });
      u.c.setFace('calm', true);
      arm(u, false);
      u.a.book!.visible = true;
    });
    caught.forEach((u, i) => {
      u.c.place(caught.length > 1 ? (i ? -0.75 : 0.75) : 0, 0.75, Math.PI + (i ? 0.5 : -0.4));
      u.c.play(rng.pick(['atk1', 'kick1', 'cross'] as const), { fade: 0, restart: true });
      u.c.setFace('shock', true);
      u.c.root.scale.setScalar(u.size.k);
    });
    const t2 = 1.12;
    this.shots = [
      { t: 0, cam: (s, u) => { T.c.head(tmp); s.p.set(sp.x - 0.98, tmp.y - 0.02, sp.z + lerp(0.84, 0.72, ease.outCubic(u))); s.l.set(tmp.x - 0.02, tmp.y - 0.04, tmp.z); s.fov = 34; s.roll = -4; } },
      { t: 0.58, cam: (s, u) => { s.p.set(0.3, 2.35, -6.3 + u * 0.14); s.l.set(0, 0.72, 1.6); s.fov = 58; } },
      { t: t2, cam: (s, u) => {
        if (caught.length) near(s, caught[0].c, lerp(1.02, 0.9, u), 0.25, 0, -0.02, 36, 5);
        else { s.p.set(0, 1.24, lerp(-5.5, -5.2, u)); s.l.set(0, 1.0, -2.4); s.fov = 46; }
      } },
    ];
    this.at(0.16, () => { snd.glint(); fx.text('SWISH!', { at: T.c.head(V()).add(V(0.62, 0.24, 0.1)), size: 0.17, a: INK_WHITE[0], b: INK_BLUE[1], tilt: 0.1, yaw: 0, life: 0.42 }); });
    this.at(t2, () => {
      if (caught.length) {
        seated.forEach((u) => (u.a.root.visible = false));
        caught.slice(1).forEach((u) => (u.a.root.visible = false));
        w.bg(1, [0.05, 0.04, 0.09], [0.94, 0.95, 1]);
        snd.buzz();
        fx.text('!!', { at: rel(caught[0].c, 0.27, 0.16, 0), size: 0.13, a: INK_RED[0], b: INK_RED[1], life: 0.6 });
      } else {
        snd.clock();
        fx.text('......', { at: V(0, 1.86, -2.4), size: 0.26, a: INK_WHITE[0], b: INK_WHITE[1], tilt: 0, yaw: 0, calm: true, life: this.dur - t2 });
      }
    });
    this.at(t2 + 0.5, () => { if (!caught.length) snd.clock(); });
    this.begin();
  }
}

/* ================================================================== */
/* PHẤN SIÊU THANH: hình phạt chung cho cả hai bên                      */
/* ================================================================== */

export class ChalkShow extends Show {
  readonly dur = 3.3;
  private hand = V();
  constructor(w: World, private caught: Unit[], others: Unit[] = []) {
    super(w);
    others.forEach((u) => (u.a.root.visible = false));
    const { fx, snd, chalk, room } = w;
    const T = w.teacher;
    const sx = -0.4;
    const tz = -6.5;
    T.c.place(sx, tz, 0, 0.18);
    T.c.play('face', { fade: 0 });
    caught.forEach((u, i) => {
      u.a.root.visible = true;
      u.c.place(caught.length > 1 ? (i ? -0.62 : 0.62) : 0.1, 0.6 + i * 0.3, Math.PI);
      u.c.play('panic', { fade: 0, restart: true });
      u.c.setFace('shock', true);
    });
    const v0 = caught[0].c;
    const goal = () => v0.head(tmp).add(tmp2.set(0, 0.03, -0.14));
    this.shots = [
      { t: 0, cam: (s, u) => near(s, T.c, lerp(0.8, 0.66, ease.outCubic(u)), 0.28, -0.12, 0, 30, lerp(5, 8, u)) },
      { t: 0.74, cam: (s, u) => { s.p.set(sx + 1.6, 1.3, tz + 1.5 + u * 0.12); s.l.set(sx + 0.05, 1.55, tz + 0.3); s.fov = 52; s.roll = -9; } },
      { t: 1.1, cam: (s) => { s.p.copy(chalk.position).add(tmp.set(0.55, 0.14, 0.36)); s.l.copy(chalk.position).add(tmp.set(0, 0, 0.05)); s.fov = 34; s.roll = 6; } },
      { t: 1.5, cam: (s, u) => { s.p.set(-2.6, 1.4, lerp(0.2, 0.9, u)); s.l.set(0.3, 1.2, lerp(1.6, 4.8, ease.outCubic(clamp(u * 1.8)))); s.fov = 60; s.roll = 4; } },
      { t: 2.45, cam: (s, u) => { s.p.set(1.7, 1.5, lerp(-3.1, -3.3, u)); s.l.set(-0.5, 1.7, -6.9); s.fov = 42; s.roll = 0; } },
    ];
    this.at(0, () => { w.bg(1, [0.03, 0.02, 0.05], [0.5, 0.04, 0.08]); T.c.u.uDark.value = 0.84; snd.setMood('off'); });
    this.at(0.28, () => { snd.glint(); T.glasses!.glint.value = 1; w.dir.punch(0.1); fx.text('GLINT!', { at: rel(T.c, 0.13, 0.13, 0.1), size: 0.05, a: INK_WHITE[0], b: INK_BLUE[1], tilt: 0.16, yaw: 0, life: 0.46 }); });
    this.at(0.74, () => { w.bg(0); T.c.u.uDark.value = 0; T.c.play('wind', { fade: 0 }); });
    this.at(0.9, () => T.c.play('throw', { fade: 0 }));
    this.at(0.98, () => {
      T.c.bone('haR', this.hand).add(tmp.set(0, 0.02, 0.16));
      snd.snipe();
      fx.ring(this.hand, 0.9, 0.24, [1, 1, 1], false);
      fx.streaks(this.hand, 16, 8);
      w.dir.shake(0.3);
      w.lines(0.8, [1, 1, 1], 0.3);
      w.hitstop(3);
      chalk.visible = true;
      chalk.scale.setScalar(1.5);
      chalk.position.copy(this.hand);
    });
    this.at(1.1, () => w.bg(2, [0.07, 0.05, 0.13], [1, 0.95, 0.86]));
    this.at(1.5, () => {
      w.bg(0);
      chalk.visible = false;
      const g = goal().clone();
      w.impact([2, 1, 2], g);
      w.dir.shake(0.6);
      w.zoom(0.24);
      snd.heavy();
      snd.boom();
      fx.burst(g, 1.05, [1, 0.42, 0.3], 0.2);
      fx.streaks(g, 34, 13, undefined, V(0, 0.1, 1));
      fx.smoke(g, 10, { spread: 3, size: 0.24, tone: 1, life: 0.6 });
      fx.text('THWIP!', { at: V(0.1, 2.15, 2.2), size: 0.5, a: INK_RED[0], b: INK_RED[1], tilt: 0.14, yaw: 0.25, grow: 0.2, life: 0.85 });
      caught.forEach((u) => { u.c.play('launch', { fade: 0 }); u.c.setFace('pain', true); });
      w.slow(0.45, 0.3);
    });
    this.at(1.98, () => {
      snd.crash();
      w.dir.shake(0.5);
      w.hitstop(4);
      caught.forEach((u) => {
        fx.smoke(V(u.c.pos.x, 0.9, 6.6), 12, { spread: 3, size: 0.42, up: 1.4 });
        fx.cubesBurst(V(u.c.pos.x, 1, 6.5), 18, 5);
        u.c.play('down', { fade: 0 });
        u.c.place(u.c.pos.x, 5.8, Math.PI);
      });
      room.fur.blast(V(0.2, 0, 6), 2.5, 3.4, rng);
    });
    this.at(2.45, () => { T.c.yaw = Math.PI; T.c.play('write', { fade: 0 }); T.glasses!.glint.value = 0; w.writing = true; w.onBanner({ kind: 'say', who: L('Thầy', 'Teacher'), text: L('Chép bài tiếp đi.', 'Back to your notes.') }); });
    this.begin();
  }
  protected tick(t: number) {
    const { chalk } = this.w;
    if (t >= 0.98 && t < 1.5) {
      const k = Math.pow(clamp((t - 0.98) / 0.52), 1.5);
      this.caught[0].c.head(tmp2).add(tmp.set(0, 0.03, -0.14));
      chalk.position.lerpVectors(this.hand, tmp2, k);
      chalk.rotation.set(0, 0, t * 60);
    }
    if (t >= 1.5 && t < 1.98) {
      const k = ease.outCubic(clamp((t - 1.5) / 0.46));
      this.caught.forEach((u, i) => {
        u.c.root.position.z = lerp(0.6 + i * 0.3, 6.2, k);
        u.c.root.position.y = Math.sin(k * Math.PI) * 0.7 + 0.3;
      });
    }
  }
}

/* ================================================================== */
/* XUYÊN TƯỜNG: bay ra từ bảng đen của lớp bên cạnh                      */
/* ================================================================== */

export class WallShow extends Show {
  readonly dur = 4.1;
  constructor(w: World, by: Unit, private u: Unit, side: 'x-' | 'x+' | 'z-' | 'z+', next: MoodId) {
    super(w);
    const { room, fx, snd } = w;
    const yaw = side === 'x-' ? Math.PI / 2 : side === 'x+' ? -Math.PI / 2 : side === 'z-' ? 0 : Math.PI;
    u.c.yaw = yaw;
    u.c.play('wall', { fade: 0, restart: true });
    u.c.setFace('pain', true);
    const hx = -0.7;
    this.shots = [
      { t: 0, cam: (s, k) => near(s, u.c, lerp(1.5, 1.2, k), 0.5, -0.1, -0.12, 44, -10) },
      { t: 0.4, cam: (s, k) => { s.p.set(lerp(0.7, 0.9, k), lerp(0.62, 0.8, k), lerp(-1.2, -0.7, k)); s.l.set(hx, 1.7, -7.5); s.fov = 58; s.roll = 6; } },
      { t: 1.25, cam: (s, k) => { s.p.set(0.4, 2.0, lerp(-3.1, -2.8, k)); s.l.set(0, 0.3, 0.8); s.fov = 54; } },
      { t: 2.55, cam: (s, k) => { s.p.set(lerp(0.9, 0.75, k), 1.42, -3.7); s.l.set(-0.3, 1.36, -7); s.fov = 44; } },
      { t: 3.5, cam: (s, k) => { s.p.set(lerp(-4.4, -5, k), 1.9, 4.4); s.l.set(0, 0.9, -0.4); s.fov = 54; } },
    ];
    this.at(0, () => { w.impact([2, 1], u.c.pos.clone().setY(1.2)); snd.crash(); w.dir.shake(0.5); });
    this.at(0.4, () => {
      w.setMood(next);
      room.fur.snap('rows', true);
      if (w.teacherOn) {
        w.writing = false;
        w.teacher.c.place(1.5, -6.88, Math.PI, 0.18);
        w.teacher.c.play('freeze', { fade: 0 });
      }
      room.punchHole('z-', V(hx, 0, 0));
      w.setBoard('eng');
      w.writeP = 1;
      by.a.root.visible = false;
      snd.setMood('off');
      snd.boom();
      w.dir.shake(0.7);
      w.zoom(0.3);
      const c = V(hx, 1.4, -7.1);
      fx.smoke(c, 24, { spread: 5, size: 0.5, up: 1.6, tone: 1 });
      fx.cubesBurst(c, 70, 8, [[0.16, 0.4, 0.33], [0.2, 0.46, 0.38], [0.95, 0.92, 0.84], [0.6, 0.42, 0.28]], 0.17);
      fx.streaks(c, 30, 14, undefined, V(0, 0.1, 1));
      fx.text('KA-BOOOM!', { at: V(0.5, 2.7, -5.4), size: 0.72, a: INK_RED[0], b: INK_RED[1], life: 0.8, grow: 0.3 });
      u.c.play('launch', { fade: 0, restart: true });
      w.slow(0.5, 0.45);
    });
    this.at(1.25, () => {
      u.c.root.rotation.set(0, 0.6, 0);
      u.c.place(0, 0.5, 0.6);
      u.c.play('down', { fade: 0 });
      snd.setMood('silent');
      snd.thud(1);
      fx.thin();
      fx.smoke(V(0, 0, 0.5), 7, { ring: true, spread: 3, size: 0.17, life: 0.5 });
      w.dir.shake(0.16);
    });
    this.at(1.6, () => fx.text('......', { at: V(0, 1.9, 1.4), size: 0.44, a: INK_WHITE[0], b: INK_WHITE[1], tilt: 0, yaw: 0, calm: true, life: 0.85 }));
    this.at(1.7, () => { snd.clock(); if (w.teacherOn) w.onBanner({ kind: 'say', who: L('Thầy lớp bên', 'Teacher next door'), text: L('Em nhầm lớp à?', 'Wrong classroom?') }); });
    this.at(2.1, () => snd.clock());
    this.at(2.55, () => {
      by.a.root.visible = true;
      by.c.place(hx, -6.35, 0, 0.18);
      by.c.play('bow', { fade: 0, restart: true });
      by.c.setFace('calm', true);
      w.onBanner({ kind: 'say', who: by.def.name, text: L('Em xin lỗi thầy ạ.', 'Sorry to interrupt, sir.') });
    });
    this.at(3.5, () => {
      w.onBanner(null);
      room.fur.snap('arena');
      room.fur.blast(V(0, 0, 0), 4, 7, rng);
      snd.boom();
      w.dir.shake(0.5);
      w.lines(0.8);
      fx.smoke(V(0, 0, 0), 24, { ring: true, spread: 6, size: 0.45 });
      fx.exams(V(0, 1, 0), 24, 5);
      by.c.place(1.7, 0.5, -Math.PI / 2);
      by.c.play('guard', { fade: 0 });
      by.c.setFace('angry', true);
      if (w.teacherOn) {
        w.writing = true;
        w.teacher.c.play('write', { fade: 0.1 });
      }
    });
    this.begin();
  }
  protected tick(t: number) {
    const u = this.u;
    if (t >= 0.4 && t < 1.25) {
      const k = clamp((t - 0.4) / 0.85);
      u.c.root.position.set(lerp(-0.7, 0.2, k), 1.1 + Math.sin(k * Math.PI) * 0.7 - k * 0.6, lerp(-7, -0.2, ease.outCubic(k)));
      u.c.root.rotation.set(k * 4.4, Math.PI, 0);
    } else if (t >= 1.25) u.c.root.rotation.set(0, 0.6, 0);
  }
}

/* ================================================================== */
/* KẾT QUẢ: kẻ thua ra hành lang xách xô                                 */
/* ================================================================== */

export class ResultShow extends Show {
  readonly dur = 1e9;
  constructor(w: World, win: Unit, lose: Unit, clip: import('./poses').ClipName) {
    super(w);
    const { room, snd } = w;
    w.clearLens();
    w.fx.clear();
    room.fur.snap('arena', true);
    room.fur.group.visible = false;
    room.punchHole(null);
    w.teacher.root.visible = false;
    w.writing = false;
    for (const u of [win, lose]) {
      w.clean(u.a);
      u.a.root.visible = true;
    }
    arm(lose, false);
    lose.c.place(6.3, 0.25, -Math.PI / 2);
    lose.c.play('buckets', { fade: 0, restart: true });
    lose.c.setFace('sad', true);
    w.buckets.forEach((b, i) => {
      lose.c.bones[i ? 'haR' : 'haL'].add(b);
      b.visible = true;
      b.position.set(i ? 0.08 : -0.08, 0, 0);
      b.rotation.set(0, 0, i ? Math.PI / 2 : -Math.PI / 2);
    });
    win.c.place(4.35, -1.25, -Math.PI / 2 + 0.32);
    win.c.play(clip, { fade: 0, restart: true });
    win.c.setFace('smug', true);
    if (win.def.id === 'fumi') win.a.book!.visible = true;
    snd.setMood('title');
    this.shots = [{ t: 0, cam: (s, _u, t) => { const k = ease.outCubic(clamp(t / 1.6)); s.p.set(lerp(3.3, 2.15, k), 1.3 + Math.sin(t * 0.5) * 0.02, lerp(-0.1, -0.42, k)); s.l.set(6.3, 1.06, lerp(0.2, -0.42, k)); s.fov = 44; s.roll = -2; } }];
    this.begin();
  }
  /** Trả phòng về trạng thái thi đấu. */
  leave() {
    this.w.room.fur.group.visible = true;
    this.w.buckets.forEach((b) => b.removeFromParent());
  }
}
