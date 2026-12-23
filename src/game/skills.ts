import * as THREE from 'three';
import { L } from '../i18n';
import { ARENA, ROOM } from './classroom';
import type { Btn, Fight, Unit } from './fight';
import { INK_BLUE, INK_RED, INK_WHITE, INK_YELLOW, type RGB } from './fx';
import { makeBall, makeChalk, makeFlask, makeHanko } from './props';
import { Chain, FinishShow, Opener, freeRig } from './cine';
import { COST } from './fight';
import type { Show } from './shows';
import { ULTS } from './ults';
import { TAU, clamp, lerp, rng } from './util';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V();

/** Bắt sự kiện tại mốc thời gian t0 trong một chiêu. */
const on = (t: number, was: number, t0: number) => was < t0 && t >= t0;

const pow = (u: Unit) => (u.mods.has('pi4') ? 1.27 : 1);
const busy = (v: Unit) => v.inv > 0 || ['down', 'up', 'ko', 'launch', 'wall'].includes(v.st);

function begin(_f: Fight, u: Unit, v: Unit, dur: number, tick: (t: number, was: number) => void) {
  u.c.faceTo(v.c.pos);
  u.c.resetStretch();
  u.st = 'skill';
  u.t = 0;
  u.hit = u.landed = false;
  u.queue = null;
  u.kx = u.kz = 0;
  u.run = { dur, tick };
  if (u.a.weapon) u.a.weapon.visible = true;
}

type Cast = (f: Fight, u: Unit, v: Unit) => void;

/* ================================================================ */
/* TOÁN                                                              */
/* ================================================================ */

const pointP: Cast = (f, u, v) => {
  const { fx, snd } = f.w;
  const k = pow(u);
  const R = 1.12 * Math.sqrt(k);
  let pts: THREE.Vector3[] = [];
  begin(f, u, v, 0.62, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('point', { fade: 0.02, restart: true });
      u.c.setFace('angry');
      snd.glint();
    }
    if (on(t, was, 0.1)) {
      const cx = clamp(v.c.pos.x, -ARENA.x + R + 0.3, ARENA.x - R - 0.3);
      const cz = clamp(v.c.pos.z, ARENA.z0 + R + 0.3, ARENA.z1 - R - 0.3);
      pts = [V(cx - R, 0, cz - R), V(cx + R, 0, cz - R), V(cx + R, 0, cz + R), V(cx - R, 0, cz + R), V(cx - R, 0, cz - R)];
      fx.chalkPath(pts, { dur: 0.3, life: 2.9, w: 0.065 });
      snd.scratch();
      'ABCD'.split('').forEach((s, i) => fx.text(s, { at: V(pts[i].x + (i === 1 || i === 2 ? 0.24 : -0.24), 0.2, pts[i].z), size: 0.26, calm: true, tilt: 0, yaw: 0, a: INK_WHITE[0], b: INK_WHITE[1], life: 2.7 }));
    }
    if (on(t, was, 0.42)) {
      const inside = pts.length && v.c.pos.x > pts[0].x - 0.1 && v.c.pos.x < pts[2].x + 0.1 && v.c.pos.z > pts[0].z - 0.1 && v.c.pos.z < pts[2].z + 0.1;
      if (!inside || busy(v)) return;
      f.command(v, 'point', 2.1, 'panic', { path: pts, d: 0 });
      v.c.setFace('shock', true);
      snd.perfect();
      f.w.dir.shake(0.12);
      fx.text('P', { at: V(), size: 0.42, calm: true, tilt: 0, yaw: 0, life: 2.1, a: INK_YELLOW[0], b: INK_YELLOW[1], follow: (o) => o.copy(v.c.pos).setY(2.15) });
      f.tell(L('Điểm P không được dừng!', 'Point P may not stop!'), v.i, 'bad');
    }
  });
};

const tilt30: Cast = (f, u, v) => {
  const { w } = f;
  begin(f, u, v, 0.66, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('cast', { fade: 0.02, restart: true });
      u.c.setFace('shout');
      w.snd.glint();
    }
    if (on(t, was, 0.3)) {
      // Trượt về phía bức tường gần địch hơn theo khung nhìn.
      const e = w.dir.cam.matrixWorld.elements;
      const s = (v.c.pos.x - u.c.pos.x) * e[0] + (v.c.pos.z - u.c.pos.z) * e[2];
      const wall = v.c.pos.x * e[0] + v.c.pos.z * e[2];
      const dir = Math.abs(s) > 0.6 ? Math.sign(s) : Math.sign(wall) || 1;
      f.startTilt(u, dir);
      w.snd.creak();
      w.snd.heavy();
      w.dir.shake(0.35);
      w.lines(0.5);
      const p = u.c.pos.clone();
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 26; i++) pts.push(V(p.x + Math.cos((i / 26) * (TAU / 12) * 1) * 1.6, 0, p.z - Math.sin((i / 26) * (TAU / 12)) * 1.6));
      w.fx.chalkPath([p, V(p.x + 2.2, 0, p.z)], { dur: 0.1, life: 2 });
      w.fx.chalkPath([p, V(p.x + 1.9, 0, p.z - 1.1)], { dur: 0.1, life: 2 });
      w.fx.chalkPath(pts, { dur: 0.15, life: 2, col: [1, 0.88, 0.4] });
      w.fx.text('30°', { at: p.clone().add(V(0, 2.35, 0)), size: 0.6, life: 1.3, a: INK_YELLOW[0], b: INK_YELLOW[1], tilt: 0.52, yaw: 0 });
    }
  });
};

/* ================================================================ */
/* VĂN                                                               */
/* ================================================================ */

const LINE = [...'BLAHBLAHBLAH'];
const slowRead: Cast = (f, u, v) => {
  const { w } = f;
  begin(f, u, v, 0.78, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('read', { fade: 0.04, restart: true });
      u.c.setFace('calm');
      if (u.a.weapon) u.a.weapon.visible = false;
      if (u.a.book) u.a.book.visible = true;
      w.snd.drone(1.1);
    }
    if (on(t, was, 0.34)) {
      const dir = V(v.c.pos.x - u.c.pos.x, 0, v.c.pos.z - u.c.pos.z).normalize();
      const p = u.c.pos.clone().addScaledVector(dir, 0.6);
      const side = V(-dir.z, 0, dir.x);
      let done = false;
      const live = ['Z', 'B', 'L', 'A', 'H', 'H', '…', 'z'].map((_, i) => {
        const ch = 'ZZZ…ZZZ…'[i % 8];
        return w.fx.text(ch === 'z' ? 'Z' : ch, { at: V(), size: 0.3 + (i % 3) * 0.07, calm: true, tilt: 0, yaw: 0, life: 1.5, a: INK_WHITE[0], b: INK_BLUE[1], follow: (o) => o.copy(p).addScaledVector(dir, -i * 0.2).addScaledVector(side, Math.sin(w.now * 7 + i * 1.3) * 0.32).setY(1.15 + Math.cos(w.now * 6 + i) * 0.3) });
      });
      void LINE;
      f.ents.push({
        t: 0, life: 1.35, end: () => live.forEach((x) => w.fx.kill(x)),
        tick: (dt) => {
          a.set(v.c.pos.x - p.x, 0, v.c.pos.z - p.z);
          dir.lerp(a.normalize(), dt * 1.6).normalize();
          p.addScaledVector(dir, dt * 6.6);
          if (done || Math.hypot(v.c.pos.x - p.x, v.c.pos.z - p.z) > 0.75) return undefined;
          if (busy(v)) return undefined;
          done = true;
          if (v.st === 'guard' || v.st === 'gstun') {
            v.guard -= 34;
            w.snd.block();
            return false;
          }
          f.command(v, 'sleep', 2.7, 'nod', { r: 0.02 });
          v.c.setFace('sleep', true);
          w.snd.snore();
          w.snd.inflate(1.1);
          f.tell(L('Ngủ gật rồi!', 'Dozed off!'), v.i, 'bad');
          return false;
        },
      });
    }
  });
};

const inkStroke: Cast = (f, u, v) => {
  const { w } = f;
  begin(f, u, v, 0.74, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('hamSlam', { fade: 0.03, restart: true, speed: 1.5 });
      u.c.setFace('shout');
      w.snd.whoosh(0.6);
    }
    if (on(t, was, 0.28)) {
      const dir = V(Math.sin(u.c.yaw), 0, Math.cos(u.c.yaw));
      const from = u.c.pos.clone().addScaledVector(dir, 0.8);
      const L0 = 7.4;
      const end = from.clone().addScaledVector(dir, L0);
      end.x = clamp(end.x, -ARENA.x, ARENA.x);
      end.z = clamp(end.z, ARENA.z0, ARENA.z1);
      const len = from.distanceTo(end);
      const mid: THREE.Vector3[] = [];
      for (let i = 0; i <= 14; i++) mid.push(from.clone().lerp(end, i / 14).add(V(-dir.z, 0, dir.x).multiplyScalar(Math.sin(i * 0.9) * 0.09)));
      w.fx.chalkPath(mid, { dur: 0.36, w: 0.42, col: [0.1, 0.07, 0.14], life: 5.2 });
      w.snd.brush();
      w.dir.shake(0.18);
      let hit = false;
      let slip = 0;
      f.ents.push({
        t: 0, life: 5.1,
        tick: (_dt, T) => {
          const k = clamp(T / 0.36);
          const h = from.clone().lerp(end, k);
          if (k < 1 && Math.floor(T * 30) % 2 === 0) {
            w.fx.splash(h, dir, 5);
            w.fx.smoke(h, 2, { spread: 1.2, size: 0.26, col: [0.32, 0.24, 0.42], life: 0.5, up: 2 });
          }
          a.copy(v.c.pos).sub(from).setY(0);
          const al = a.dot(dir);
          const off = Math.abs(a.x * -dir.z + a.z * dir.x);
          if (!hit && k < 1 && !busy(v) && off < 0.7 && Math.abs(al - k * len) < 0.8 && v.c.pos.y < 0.4) {
            hit = true;
            if (v.st === 'guard') {
              v.guard -= 30;
              w.snd.block();
            } else f.hurt(v, 78 * pow(u), { by: u, up: 7.2, kb: 2, lvl: 2, stop: 9 });
          }
          // vệt mực ướt: chạy qua là trượt
          if (T > 0.8 && T > slip && off < 0.42 && al > 0 && al < len && v.st === 'idle' && Math.hypot(v.mx, v.mz) > 0.4) {
            slip = T + 2.5;
            f.set(v, 'down', 'down', 0.06);
            v.kx = v.mx * 6;
            v.kz = v.mz * 6;
            v.hp = Math.max(1, v.hp - 14);
            w.snd.slip();
            w.fx.text('SLIP!', { at: v.c.pos.clone().setY(1.3), size: 0.34, a: INK_BLUE[0], b: INK_BLUE[1], life: 0.7 });
          }
          return undefined;
        },
      });
    }
  });
};

/* ================================================================ */
/* THỂ DỤC                                                           */
/* ================================================================ */

const whistle: Cast = (f, u, v) => {
  const { w } = f;
  begin(f, u, v, 0.7, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('whistle', { fade: 0.04, restart: true });
      u.c.setFace('calm');
    }
    if (on(t, was, 0.32)) {
      w.snd.whistle(0.5);
      const h = u.c.head(V());
      w.fx.ring(h, 2.2, 0.35, [1, 0.95, 0.6], false);
      w.fx.ring(u.c.pos, 5, 0.5, [1, 0.7, 0.3]);
      w.fx.text('TWEEEET!', { at: h.clone().add(V(0, 0.55, 0)), size: 0.46, life: 0.8, grow: 0.3 });
      w.lines(0.5, [1, 0.96, 0.7]);
      if (f.dist() > 4.8 * Math.sqrt(pow(u)) || busy(v) || v.st === 'sit') return;
      f.command(v, 'jacks', 2.3, 'jacks');
      v.c.setFace('shout', true);
      f.tell(L('Một, hai! Một, hai!', 'One, two! One, two!'), v.i, 'bad');
    }
  });
};

const spike: Cast = (f, u, v) => {
  const { w } = f;
  const ball = makeBall(0.17);
  begin(f, u, v, 0.72, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('spikeW', { fade: 0.04, restart: true });
      w.scene.add(ball);
      w.snd.bounce();
    }
    if (t < 0.34) {
      const k = clamp(t / 0.34);
      u.c.pos.y = Math.sin(k * Math.PI * 0.5) * 0.75;
      ball.position.set(u.c.pos.x + Math.sin(u.c.yaw) * 0.35, 1.2 + k * 1.75, u.c.pos.z + Math.cos(u.c.yaw) * 0.35);
      u.c.faceTo(v.c.pos);
    }
    if (on(t, was, 0.3)) u.c.play('spike', { fade: 0.02, restart: true, speed: 2.4 });
    if (on(t, was, 0.38)) {
      w.snd.punch(1.3);
      w.fx.burst(ball.position, 0.7, [1, 0.6, 0.2]);
      w.fx.ring(ball.position, 1.1, 0.25, [1, 1, 1], false);
      w.dir.shake(0.18);
      const p = ball.position;
      const vel = V(v.c.pos.x - p.x, v.c.pos.y + 1 - p.y, v.c.pos.z - p.z).normalize().multiplyScalar(17);
      let bounces = 0;
      let cool = 0;
      f.ents.push({
        t: 0, life: 2.6, end: () => ball.removeFromParent(),
        tick: (dt) => {
          cool -= dt;
          p.addScaledVector(vel, dt);
          ball.rotation.x += dt * 22;
          ball.rotation.z += dt * 13;
          w.fx.streaks(p, 1, 2, [[1, 1, 1], [1, 0.6, 0.2]], a.copy(vel).normalize().negate());
          // trúng đầu thầy
          if (w.teacherOn && p.z < -ROOM.z + 1.3 && Math.abs(p.x - w.teacher.pos.x) < 0.7 && p.y < 2.2) {
            w.snd.punch(1.4);
            w.fx.burst(p, 1, [1, 0.4, 0.3]);
            w.fx.text('BONK!', { at: p.clone().add(V(0, 0.6, 0.3)), size: 0.5, a: INK_RED[0], b: INK_RED[1], life: 0.9 });
            f.tell(L('Trúng đầu thầy rồi!!', 'That hit the teacher!!'), -1, 'bad');
            f.provoke();
            return false;
          }
          const hitWall = (ax: 'x' | 'z', lo: number, hi: number) => {
            if (p[ax] > lo && p[ax] < hi) return;
            p[ax] = clamp(p[ax], lo, hi);
            vel[ax] *= -1;
            bounces++;
            w.snd.bounce();
            w.fx.smoke(p, 3, { spread: 1.2, size: 0.16, life: 0.4 });
            // nảy lại phía địch
            a.set(v.c.pos.x - p.x, 0, v.c.pos.z - p.z).normalize().multiplyScalar(13);
            vel.x = lerp(vel.x, a.x, 0.75);
            vel.z = lerp(vel.z, a.z, 0.75);
          };
          hitWall('x', -ROOM.x + 0.3, ROOM.x - 0.3);
          hitWall('z', -ROOM.z + 0.3, ROOM.z - 0.4);
          if (p.y < 0.17) {
            p.y = 0.17;
            vel.y = Math.abs(vel.y) * 0.7 + 1.5;
          }
          if (p.y > 3.6) vel.y = -Math.abs(vel.y);
          vel.y -= dt * 5;
          if (cool <= 0 && !busy(v) && Math.hypot(p.x - v.c.pos.x, p.z - v.c.pos.z) < 0.55 && Math.abs(p.y - v.c.pos.y - 1) < 1.1) {
            cool = 0.3;
            if (v.st === 'guard' || v.st === 'gstun') {
              v.guard -= 22;
              w.snd.block();
            } else f.hurt(v, (bounces ? 46 : 62) * pow(u), { by: u, kb: 6, lvl: 1, stop: 7, from: p });
            vel.multiplyScalar(-0.55);
            vel.y = 4;
            bounces++;
          }
          return bounces > 3 ? false : undefined;
        },
      });
    }
    if (t > 0.42) u.c.pos.y = Math.max(0, u.c.pos.y - 0.06);
  });
};

/* ================================================================ */
/* HOÁ                                                               */
/* ================================================================ */

type React = 'boom' | 'foam' | 'laugh' | 'shrink' | 'rev';
const REACT: Record<React, { col: RGB; vi: string; en: string; f: string }> = {
  boom: { col: [1, 0.5, 0.25], vi: 'NỔ', en: 'BOOM', f: '2H₂ + O₂ + 🔥 → ' },
  foam: { col: [0.72, 0.94, 1], vi: 'SÙI BỌT', en: 'FOAM', f: 'H₂O₂ + KI → ' },
  laugh: { col: [1, 0.9, 0.35], vi: 'KHÍ CƯỜI', en: 'LAUGHING GAS', f: 'NH₄NO₃ → N₂O → ' },
  shrink: { col: [0.85, 0.5, 1], vi: 'TEO NHỎ', en: 'SHRINK', f: '??? + ??? → ' },
  rev: { col: [0.45, 1, 0.6], vi: 'ĐẢO NÚT', en: 'REVERSED', f: 'C₂H₅OH + ??? → ' },
};
const pour: Cast = (f, u, v) => {
  const { w } = f;
  const k: React = rng.pick(['boom', 'boom', 'foam', 'laugh', 'laugh', 'shrink', 'rev'] as React[]);
  const R = REACT[k];
  const fl = makeFlask(R.col);
  fl.scale.setScalar(1.5);
  begin(f, u, v, 0.6, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('wind', { fade: 0.03, restart: true });
      u.c.setFace('joy');
    }
    if (on(t, was, 0.22)) {
      u.c.play('throw', { fade: 0, restart: true });
      w.snd.whoosh(0.9);
      const from = u.c.bone('haR', V());
      const to = v.c.pos.clone().setY(0.1).add(V(v.kx * 0.1, 0, v.kz * 0.1));
      w.scene.add(fl);
      const T = clamp(from.distanceTo(to) / 13, 0.18, 0.5);
      f.ents.push({
        t: 0, life: T, end: () => {
          fl.removeFromParent();
          react(f, u, v, k, to);
        },
        tick: (_d, x) => {
          const q = clamp(x / T);
          fl.position.lerpVectors(from, to, q);
          fl.position.y += Math.sin(q * Math.PI) * 1.1;
          fl.rotation.set(x * 14, x * 6, 0);
          return undefined;
        },
      });
    }
  });
};
function react(f: Fight, u: Unit, v: Unit, k: React, at: THREE.Vector3) {
  const { w } = f;
  const R = REACT[k];
  const near = Math.hypot(v.c.pos.x - at.x, v.c.pos.z - at.z) < 1.55 * Math.sqrt(pow(u)) && !busy(v) && v.c.pos.y < 1.6;
  const guard = v.st === 'guard' || v.st === 'gstun';
  w.snd.glass(1);
  w.fx.cubesBurst(at, 10, 4, [[0.85, 0.96, 1], [1, 1, 1]], 0.06);
  w.fx.smoke(at, k === 'boom' ? 18 : 14, { spread: k === 'boom' ? 5 : 2.6, size: k === 'foam' ? 0.5 : 0.42, col: R.col, up: k === 'foam' ? 4.4 : 1.8, life: 1.1 });
  w.fx.text(L(R.vi, R.en), { at: at.clone().setY(2.2), size: 0.42, life: 1, a: [1, 1, 1], b: R.col, tilt: 0.1 });
  w.onBanner({ kind: 'formula', text: R.f + L(R.vi, R.en), tone: `rgb(${R.col.map((c) => Math.round(c * 255)).join(',')})` });
  if (k === 'boom') {
    w.snd.boom();
    w.dir.shake(0.4);
    w.fx.ring(at, 3, 0.4, [1, 0.8, 0.5]);
    w.fx.crack(at, 1.3, 3);
    w.room.fur.blast(at, 4, 3, rng);
  } else w.snd.fizz();
  if (!near) return;
  if (guard) {
    v.guard -= 40;
    w.snd.block();
    return;
  }
  const p = pow(u);
  if (k === 'boom') f.hurt(v, 92 * p, { by: u, up: 6.4, kb: 4, lvl: 2, stop: 11, from: at });
  if (k === 'foam') f.hurt(v, 44 * p, { by: u, up: 10.4, kb: 1, lvl: 2, stop: 7, from: at });
  if (k === 'laugh') {
    f.hurt(v, 22 * p, { by: u, kb: 0, lvl: 0, stop: 3 });
    f.command(v, 'laugh', 2.2, 'laugh');
    v.c.setFace('joy', true);
  }
  if (k === 'shrink') {
    f.hurt(v, 26 * p, { by: u, kb: 2, lvl: 1, stop: 5 });
    v.size = { k: 0.52, t: 6.5 };
    w.snd.shrink();
  }
  if (k === 'rev') {
    f.hurt(v, 26 * p, { by: u, kb: 0, lvl: 0, stop: 3 });
    f.command(v, 'dizzy', 0.9, 'dizzy');
    v.rev = 5;
  }
}
const taste: Cast = (f, u, v) => {
  const { w } = f;
  const out = rng.pick(['big', 'fast', 'heal', 'big', 'fast', 'heal', 'bad'] as const);
  begin(f, u, v, 0.95, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('pour', { fade: 0.05, restart: true });
      u.c.setFace('smug');
      w.snd.gulp();
    }
    if (on(t, was, 0.6)) {
      const p = u.c.pos.clone();
      const say = (vi: string, en: string, col: RGB) => {
        w.fx.text(L(vi, en), { at: p.clone().setY(2.3), size: 0.4, life: 1, a: [1, 1, 1], b: col });
        w.fx.smoke(p, 14, { spread: 2.6, size: 0.36, col, up: 2 });
        w.fx.ring(p, 2.2, 0.4, col);
      };
      if (out === 'big') {
        u.size = { k: 1.42, t: 6 };
        u.armor = 6;
        w.snd.grow();
        say('KHỔNG LỒ', 'GIANT', [1, 0.6, 0.3]);
      } else if (out === 'fast') {
        u.haste = 6;
        w.snd.perfect();
        say('SIÊU TỐC', 'TURBO', [0.5, 0.9, 1]);
      } else if (out === 'heal') {
        u.hp = Math.min(u.max, u.hp + 130);
        w.snd.perfect();
        say('+130', '+130', [0.5, 1, 0.55]);
      } else {
        w.snd.haha();
        say('ĐAU BỤNG', 'TUMMY ACHE', [0.6, 0.6, 0.2]);
        u.hp = Math.max(1, u.hp - 45);
        u.c.play('cough', { fade: 0.03, restart: true });
        u.c.setFace('pain', true);
      }
    }
  });
};

/* ================================================================ */
/* KỶ LUẬT                                                           */
/* ================================================================ */

let hanko: THREE.Group | null = null;
const banStamp: Cast = (f, u, v) => {
  const { w } = f;
  hanko ??= makeHanko();
  const H = hanko;
  begin(f, u, v, 0.62, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('stampW', { fade: 0.04, restart: true });
      u.c.setFace('shout');
      w.snd.suck(0.6);
      const p = v.c.pos.clone().setY(0);
      w.fx.ring(p, 1.4, 0.8, [1, 0.32, 0.26]);
      w.scene.add(H);
      H.scale.setScalar(1.25);
      f.ents.push({
        t: 0, life: 1.5, end: () => H.removeFromParent(),
        tick: (dt, T) => {
          if (T < 0.45) {
            p.x = lerp(p.x, v.c.pos.x, dt * 5);
            p.z = lerp(p.z, v.c.pos.z, dt * 5);
          }
          const k = clamp((T - 0.62) / 0.13);
          H.position.set(p.x, T < 0.75 ? lerp(5.4, 0, k * k) : 0, p.z);
          H.visible = T < 1.15 || Math.floor(T * 20) % 2 === 0;
          if (T >= 0.75 && T - dt < 0.75) {
            w.snd.stamp();
            w.snd.heavy();
            w.dir.shake(0.45);
            w.hitstop(6);
            w.fx.smoke(p, 14, { ring: true, spread: 4.6, size: 0.34 });
            w.fx.ring(p, 2.6, 0.34);
            w.fx.ban(p, 1.05, 5);
            w.room.fur.blast(p, 3, 2.3, rng);
            w.fx.text('STAMP!', { at: p.clone().setY(2.6), size: 0.56, a: INK_RED[0], b: INK_RED[1], life: 0.7 });
            if (Math.hypot(v.c.pos.x - p.x, v.c.pos.z - p.z) < 1.25 && !busy(v)) {
              if (v.st === 'guard') v.guard -= 40;
              f.hurt(v, (v.st === 'guard' ? 30 : 88) * pow(u), { by: u, kb: 3, lvl: 2, stop: 10, up: 4.4, from: p });
              const B: Btn[] = ['atk', 'chakra', 'jump', 'dash', 'guard'];
              v.ban = { b: rng.pick(B), t: 4.5 };
              const n: Record<string, [string, string]> = { atk: ['', 'attacking'], chakra: ['', 'Overdrive'], jump: ['', 'jumping'], dash: ['', 'dashing'], guard: ['', 'guarding'] };
              f.tell(L(`Cấm ${n[v.ban.b][0]} 4,5 giây!`, `No ${n[v.ban.b][1]} for 4.5 s!`), v.i, 'bad');
            }
          }
          return undefined;
        },
      });
    }
    if (on(t, was, 0.45)) u.c.play('stampH', { fade: 0, restart: true });
  });
};

const citation: Cast = (f, u, v) => {
  const { w } = f;
  begin(f, u, v, 0.56, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('wind', { fade: 0.03, restart: true });
      u.c.setFace('angry');
    }
    if (on(t, was, 0.24)) {
      u.c.play('throw', { fade: 0, restart: true });
      w.snd.paper();
      const m = w.slip;
      const p = u.c.bone('haR', V());
      w.scene.add(m);
      m.scale.setScalar(1.5);
      f.ents.push({
        t: 0, life: 0.9, end: () => {
          if (m.parent === w.scene) m.removeFromParent();
        },
        tick: (dt) => {
          a.copy(v.c.pos).setY(v.c.pos.y + 1.35).sub(p);
          const d = a.length();
          p.addScaledVector(a.normalize(), Math.min(d, dt * 13.5));
          m.position.copy(p);
          m.rotation.set(0, Math.atan2(a.x, a.z) + Math.PI, Math.sin(w.now * 30) * 0.3);
          if (d > 0.45) return undefined;
          if (busy(v)) return false;
          if (v.st === 'guard' || v.st === 'gstun') {
            v.guard -= 26;
            w.snd.block();
            return false;
          }
          f.hurt(v, 30 * pow(u), { by: u, kb: 0, lvl: 1, stop: 6 });
          f.command(v, 'hop', 2.9, 'hop');
          v.c.setFace('shock', true);
          v.c.bones.head.add(m);
          m.scale.setScalar(1);
          m.position.set(0, 0.06, -0.135);
          m.rotation.set(-0.12, Math.PI, 0);
          w.snd.slap();
          w.fx.text('SPLAT!', { at: v.c.head(V()).add(V(0, 0.4, 0)), size: 0.34, life: 0.7 });
          f.tell(L('Bị dán biên bản!', 'Written up!'), v.i, 'bad');
          return false;
        },
      });
    }
  });
};

/* ================================================================ */
/* THẦY                                                              */
/* ================================================================ */

const chalkShot: Cast = (f, u, v) => {
  const { w } = f;
  const m = makeChalk();
  m.scale.setScalar(2);
  begin(f, u, v, 0.55, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('wind', { fade: 0.03, restart: true });
      if (u.a.glasses) u.a.glasses.glint.value = 1;
      w.snd.glint();
    }
    if (on(t, was, 0.24)) {
      u.c.play('throw', { fade: 0, restart: true });
      if (u.a.glasses) u.a.glasses.glint.value = 0;
      w.snd.snipe();
      const p = u.c.bone('haR', V());
      const dir = V(v.c.pos.x - p.x, v.c.pos.y + 1.2 - p.y, v.c.pos.z - p.z).normalize();
      w.scene.add(m);
      w.fx.ring(p, 0.9, 0.24, [1, 1, 1], false);
      w.dir.shake(0.16);
      f.ents.push({
        t: 0, life: 0.55, end: () => m.removeFromParent(),
        tick: (dt) => {
          for (let i = 0; i < 3; i++) {
            p.addScaledVector(dir, (dt * 30) / 3);
            if (Math.hypot(p.x - v.c.pos.x, p.z - v.c.pos.z) < 0.5 && Math.abs(p.y - v.c.pos.y - 1.1) < 1 && !busy(v)) {
              f.land(u, v, { clip: 'throw', su: 0, rec: 0, dmg: 76 * pow(u), stop: 9, stun: 30, kb: 7, reach: 9, lvl: 2, guard: 36, uni: 8 }, p);
              w.fx.smoke(p, 8, { spread: 2.4, size: 0.22, tone: 1, life: 0.6 });
              return false;
            }
          }
          m.position.copy(p);
          m.lookAt(a.copy(p).add(dir));
          w.fx.streaks(p, 2, 1.5, [[1, 1, 1], [0.8, 0.95, 0.9]], a.copy(dir).negate());
          return undefined;
        },
      });
    }
  });
};

const popQuiz: Cast = (f, u, v) => {
  const { w } = f;
  begin(f, u, v, 0.9, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('cast', { fade: 0.03, restart: true });
      w.snd.glint();
      w.fx.text(L('KIỂM TRA!', 'POP QUIZ!'), { at: u.c.head(V()).add(V(0, 0.6, 0)), size: 0.42, a: INK_RED[0], b: INK_RED[1], life: 1 });
    }
    if (on(t, was, 0.5) && f.dist() < 7 && !busy(v) && v.st !== 'ctrl') f.startQuiz(u);
  });
};

const TABLE = {
  shino: [pointP, tilt30], fumi: [slowRead, inkStroke], shibu: [whistle, spike], rin: [pour, taste], rei: [banStamp, citation], sensei: [chalkShot, popQuiz],
} as const;

export function castSkill(f: Fight, u: Unit, v: Unit, w: 'k' | 'l') {
  if (w === 'k') u.cdK = u.def.k.cd;
  else u.cdL = u.def.l.cd;
  f.w.fx.flare(u.c.head(V()).add(a.set(0, 0.1, 0)), 0.3, u.def.rgb);
  TABLE[u.def.id][w === 'k' ? 0 : 1](f, u, v);
}

/** Secret Technique: a starter rush. Only a clean hit (not guarded, not evaded) rolls the cinematic. */
export const ULT_DMG = 320;
export function castUlt(f: Fight, u: Unit, v: Unit) {
  const { w } = f;
  u.od -= COST.ult;
  begin(f, u, v, 0.95, (t, was) => {
    if (on(t, was, 0.01)) {
      u.c.play('handsign', { fade: 0.02, restart: true });
      u.c.setFace('shout', true);
      w.snd.glint();
      w.snd.suck(0.3);
      w.slow(0.25, 0.42);
      w.lines(0.9, u.def.rgb, 0.3);
      w.zoom(0.12);
      w.dir.punch(0.1);
      w.fx.ring(u.c.pos, 2.6, 0.5, u.def.rgb);
      w.fx.ring(u.c.pos.clone().setY(1.1), 1.8, 0.4, [1, 1, 1], false);
      if (!f.attract) w.fx.text('SECRET TECHNIQUE!', { at: u.c.head(V()).add(V(0, 0.6, 0)), size: 0.24, a: INK_WHITE[0], b: u.def.rgb, life: 0.6, yaw: 0 });
      u.inv = Math.max(u.inv, 0.3);
    }
    if (on(t, was, 0.22)) {
      u.c.play(u.def.id === 'sensei' ? 'glide' : 'cdash', { fade: 0.02, restart: true });
      w.snd.dash();
    }
    if (t > 0.22 && !u.hit) {
      const d = f.dist();
      u.c.faceTo(v.c.pos, 0.3);
      const st = Math.min(Math.max(0, d - 0.95), 19 * (t - was));
      u.c.pos.x += Math.sin(u.c.yaw) * st;
      u.c.pos.z += Math.cos(u.c.yaw) * st;
      u.c.pos.y += (v.c.pos.y - u.c.pos.y) * 0.25;
      if (Math.floor(t * 24) !== Math.floor(was * 24)) w.ghosts.spawn(u.a, u.def.rgb, 0.22);
      if (d < 1.35 && Math.abs(v.c.pos.y - u.c.pos.y) < 2.6) {
        u.hit = true;
        if (v.inv > 0 || ['down', 'up', 'ko', 'thrown'].includes(v.st)) return miss();
        if (v.st === 'guard' || v.st === 'gstun' || v.st === 'counter') {
          v.guard -= 45;
          w.snd.block();
          w.hitstop(8);
          f.tell(L('', 'Secret Technique guarded!'), v.i, 'good');
          return miss();
        }
        w.snd.heavy();
        v.ctrl = null;
        w.bubble.mesh.visible = false;
        w.slip.removeFromParent();
        f.ents.forEach((e) => e.end?.());
        f.ents = [];
        f.stage.clear();
        w.fx.clear();
        const long = !f.attract;
        const dmg = ULT_DMG * pow(u);
        const lethal = long && f.o.mode !== 'train' && f.predict(v, dmg, u, true) >= v.hp && !(v.mods.has('retake') && !v.revived);
        const U = ULTS[u.def.id];
        const parts: (() => Show)[] = [() => new U(w, u, v, long)];
        if (long) parts.unshift(() => new Opener(w, u, v));
        if (lethal) parts.push(() => new FinishShow(f, u, v));
        f.play(new Chain(w, parts), () => {
          f.finish = null;
          w.setExterior(false);
          freeRig(u.c);
          freeRig(v.c);
          f.settle(u, v, [1.5, 0.9], [-1.3, -0.5]);
          v.taken = 0;
          f.hurt(v, dmg, { by: u, quiet: true, stop: 0, up: 0.1, kb: 0, uni: 40 });
          if (v.hp > 0) f.set(v, 'down', 'down', 0);
          if (f.attract) f.gain(u, 50);
        });
        return;
      }
      if (t > 0.62) {
        u.hit = true;
        miss();
      }
    }
  });
  const miss = () => {
    u.od = Math.min(100, u.od + 30);
    f.tell(L('', 'Missed! 30 Overdrive refunded'), u.i, 'bad');
    if (u.run) u.run.dur = u.t + 0.28;
  };
}
