import * as THREE from 'three';
import type { FighterId } from './cast';
import { ARENA, Kit, ROOM } from './classroom';
import type { Atk, El } from './fighters';
import type { Fight, Unit } from './fight';
import { INK_BLUE, INK_RED, INK_WHITE, INK_YELLOW, type RGB } from './fx';
import { makeBall, makeChalk, makeFlask, makeHanko, makeRedPen, propMesh } from './props';
import { clamp, rng } from './util';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const on = (t: number, was: number, at: number) => was < at && t >= at;
const open = (v: Unit) => v.inv <= 0 && !['down', 'up', 'ko', 'thrown'].includes(v.st);
const hit = (o: Partial<Atk>): Atk => ({ clip: 'thrustQ', su: 0, rec: 0, dmg: 40, stop: 4, stun: 30, kb: 2, reach: 2.2, lvl: 1, guard: 14, uni: 5, ...o });

function run(u: Unit, dur: number, tick: (t: number, was: number) => void) {
  u.st = 'tilt';
  u.t = 0;
  u.hit = u.landed = false;
  u.kx = u.kz = 0;
  u.c.resetStretch();
  u.run = { dur, tick };
}

/* ------------------------------------------------------------------ */
/* Tilt moves: one bespoke trick per subject                           */
/* ------------------------------------------------------------------ */

export function castTilt(f: Fight, u: Unit, v: Unit) {
  const { w } = f;
  const { fx, snd } = w;
  u.c.faceTo(v.c.pos);
  const fwd = () => V(Math.sin(u.c.yaw), 0, Math.cos(u.c.yaw));

  if (u.def.id === 'shino') {
    const d = V(v.c.pos.x - u.c.pos.x, 0, v.c.pos.z - u.c.pos.z).normalize();
    const to = V(clamp(v.c.pos.x + d.x * 1.15, -ARENA.x + 0.4, ARENA.x - 0.4), 0, clamp(v.c.pos.z + d.z * 1.15, ARENA.z0 + 0.4, ARENA.z1 - 0.4));
    run(u, 0.52, (t, was) => {
      if (on(t, was, 0.01)) {
        u.c.play('point', { fade: 0.02, restart: true });
        snd.scratch();
        const from = u.c.pos.clone().setY(0);
        fx.chalkPath([from, to], { dur: 0.12, life: 0.8, w: 0.05, col: [0.75, 0.88, 1] });
        const side = V(-d.z, 0, d.x).multiplyScalar(0.3);
        fx.chalkPath([to.clone().addScaledVector(d, -0.45).add(side), to, to.clone().addScaledVector(d, -0.45).sub(side)], { dur: 0.1, life: 0.8, w: 0.05, col: [0.75, 0.88, 1] });
      }
      if (on(t, was, 0.15)) {
        w.ghosts.spawn(u.a, u.def.rgb, 0.3);
        fx.smoke(u.c.pos, 5, { spread: 1.4, size: 0.18, tone: 1 });
        u.c.place(to.x, to.z, Math.atan2(v.c.pos.x - to.x, v.c.pos.z - to.z), u.c.pos.y);
        u.inv = Math.max(u.inv, 0.18);
        snd.dash();
        fx.flare(u.c.head(V()), 0.4, [0.7, 0.85, 1]);
        u.c.play('atk2', { fade: 0, restart: true });
      }
      if (on(t, was, 0.25)) f.strike(u, v, hit({ dmg: 46, stun: 34, slash: { from: 2, arc: -3.3, roll: 0.2 }, reach: 2.3 }));
    });
  } else if (u.def.id === 'fumi') {
    const drop = new THREE.Group();
    const k = new Kit();
    k.add(new THREE.IcosahedronGeometry(0.14, 1), [0.12, 0.07, 0.2]);
    drop.add(propMesh(k.build(), 2.4));
    run(u, 0.5, (t, was) => {
      if (on(t, was, 0.01)) u.c.play('wind', { fade: 0.02, restart: true, speed: 2 });
      if (on(t, was, 0.14)) {
        u.c.play('throw', { fade: 0, restart: true, speed: 1.6 });
        snd.brush();
        const from = u.c.bone('haR', V());
        const to = v.c.pos.clone().setY(0.05);
        w.scene.add(drop);
        f.ents.push({
          t: 0, life: 0.34, end: () => {
            drop.removeFromParent();
            f.stage.zone('slick', to, 1.25, 4.5, u.i);
            fx.splash(to.clone().setY(0.2), V(0, 1, 0), 14);
            snd.slip();
            fx.text('SPLAT!', { at: to.clone().setY(1.3), size: 0.3, a: INK_WHITE[0], b: [0.5, 0.2, 0.7], life: 0.6 });
            if (open(v) && Math.hypot(v.c.pos.x - to.x, v.c.pos.z - to.z) < 0.9 && v.c.pos.y < 1) {
              if (v.st === 'guard') v.guard -= 20;
              else f.hurt(v, 34, { by: u, kb: 1, lvl: 1, stun: 0.5, from: to });
            }
          },
          tick: (_d, x) => {
            const q = clamp(x / 0.34);
            drop.position.lerpVectors(from, to, q);
            drop.position.y += Math.sin(q * Math.PI) * 1.2;
            fx.splash(drop.position, V(0, -1, 0), 1);
          },
        });
      }
    });
  } else if (u.def.id === 'shibu') {
    run(u, 0.56, (t, was) => {
      if (on(t, was, 0.01)) {
        u.c.play('slide', { fade: 0.02, restart: true });
        u.c.setFace('shout');
        snd.dash();
        snd.scratch();
      }
      if (t > 0.05 && t < 0.4) {
        const sp = 10.5 * (1 - t) * (t - was);
        const d = f.dist(u, v);
        const st = Math.min(sp, Math.max(0, d - 0.6));
        u.c.pos.x += Math.sin(u.c.yaw) * st;
        u.c.pos.z += Math.cos(u.c.yaw) * st;
        if (Math.floor(t * 20) !== Math.floor(was * 20)) fx.smoke(u.c.pos, 2, { spread: 1, size: 0.18, life: 0.4 });
        if (!u.hit && d < 1.15) {
          u.hit = true;
          f.land(u, v, hit({ dmg: 44, up: 5.2, kb: 2.5, lvl: 2, stop: 5 }));
        }
      }
    });
  } else if (u.def.id === 'rin') {
    run(u, 0.66, (t, was) => {
      if (on(t, was, 0.01)) {
        u.c.play('cast', { fade: 0.03, restart: true });
        u.c.setFace('joy');
        snd.fizz();
      }
      if (t > 0.16 && t < 0.52 && Math.floor(t * 40) !== Math.floor(was * 40)) {
        const d = fwd();
        const from = u.c.bone('haR', V());
        const r = rng.range(0.5, 2.6);
        const p = from.addScaledVector(d, r).add(V(rng.range(-0.2, 0.2) * r, rng.range(-0.1, 0.2), rng.range(-0.2, 0.2) * r));
        fx.smoke(p, 1, { spread: 0.6, size: 0.1 + r * 0.07, up: 1.4, life: 0.3, col: rng.pick([[0.3, 0.7, 1], [1, 0.6, 0.15], [1, 0.85, 0.3]] as RGB[]) });
      }
      for (const [at, k] of [[0.2, 0], [0.32, 1], [0.44, 2]] as const) if (on(t, was, at)) {
        const d = V(v.c.pos.x - u.c.pos.x, 0, v.c.pos.z - u.c.pos.z);
        const l = d.length();
        if (open(v) && l < 3 && d.normalize().dot(fwd()) > 0.75) {
          if (v.st === 'guard' || v.st === 'gstun') v.guard -= 14;
          else f.hurt(v, 14, { by: u, kb: 0.6, lvl: 0, stun: 0.45, stop: 2, el: k === 2 ? 'fire' : undefined, uni: 3 });
        }
        if (k === 0) {
          snd.boom();
          f.stage.zone('fire', u.c.pos.clone().addScaledVector(fwd(), 1.7), 0.9, 2.4, u.i);
        }
      }
    });
  } else if (u.def.id === 'rei') {
    const pen = makeRedPen();
    pen.scale.setScalar(0.55);
    run(u, 0.5, (t, was) => {
      if (on(t, was, 0.01)) {
        u.c.play('thrust', { fade: 0.02, restart: true, speed: 2.6 });
        if (u.a.weapon) u.a.weapon.visible = false;
        u.c.bones.haR.add(pen);
        pen.rotation.set(0, 0, Math.PI / 2);
        pen.position.set(0.1, -0.02, -0.4);
        snd.glint();
        f.ents.push({ t: 0, life: 0.46, tick: () => undefined, end: () => { pen.removeFromParent(); if (u.a.weapon) u.a.weapon.visible = true; } });
      }
      if (t > 0.08 && t < 0.2) {
        const st = Math.min(11 * (t - was), Math.max(0, f.dist(u, v) - 1));
        u.c.pos.x += Math.sin(u.c.yaw) * st;
        u.c.pos.z += Math.cos(u.c.yaw) * st;
      }
      if (on(t, was, 0.17)) {
        fx.streaks(u.c.pos.clone().setY(1.2).addScaledVector(fwd(), 1.4), 14, 10, [[1, 0.2, 0.15], [1, 1, 1]], fwd());
        f.strike(u, v, hit({ dmg: 30, guard: 58, reach: 2.7, stun: 28 }));
        if (u.landed || u.blockedHit) fx.text('F', { at: v.c.head(V()).add(V(0.4, 0.3, 0)), size: 0.55, a: INK_WHITE[0], b: INK_RED[1], life: 0.7 });
      }
    });
  } else {
    run(u, 0.46, (t, was) => {
      if (on(t, was, 0.01)) {
        u.c.play('thrustQ', { fade: 0.02, restart: true });
        u.counterT = 0.13;
        if (u.a.glasses) u.a.glasses.glint.value = 1;
        snd.glint();
      }
      if (on(t, was, 0.13)) {
        if (u.a.glasses) u.a.glasses.glint.value = 0;
        fx.streaks(u.c.pos.clone().setY(1.2).addScaledVector(fwd(), 2), 12, 14, [[1, 1, 1], [0.8, 1, 0.9]], fwd());
        snd.ruler(1);
        f.strike(u, v, hit({ dmg: 36, reach: 3.5, stun: 30, kb: 5 }));
      }
    });
  }
}

/* ------------------------------------------------------------------ */
/* Grab finishers                                                       */
/* ------------------------------------------------------------------ */

export function grabImpact(f: Fight, u: Unit, v: Unit) {
  const { w } = f;
  const { fx, snd } = w;
  const p = v.c.pos.clone();
  const dmg = u.def.grab.dmg;
  const word = (s: string, col: RGB) => fx.text(s, { at: p.clone().setY(1.9), size: 0.48, a: INK_WHITE[0], b: col, life: 0.8, grow: 0.25 });
  f.stage.scorch(p, 1.25);
  fx.ring(p, 2.2, 0.35);
  fx.smoke(p, 12, { ring: true, spread: 4.2, size: 0.28 });
  w.dir.shake(0.45);
  w.impact([2, 1], p.clone().setY(1));
  snd.heavy();
  const o = { by: u, lvl: 2 as const, stop: 5, uni: 14, from: u.c.pos };
  if (u.def.id === 'shino') {
    fx.chalkPath([p.clone().add(V(-1, 0, 0)), p, p.clone().add(V(0, 0, -1))], { dur: 0.1, life: 2.5, w: 0.06, col: [1, 0.88, 0.4] });
    word('90°!', u.def.rgb);
    f.hurt(v, dmg, { ...o, up: 6.2, kb: 1 });
  } else if (u.def.id === 'fumi') {
    fx.exams(p.clone().setY(0.8), 30, 5);
    snd.paper();
    word('CHAPTER 1!', u.def.rgb);
    f.hurt(v, dmg, { ...o, kb: 10, wall: true });
  } else if (u.def.id === 'shibu') {
    fx.cubesBurst(p, 30, 7);
    w.room.fur.blast(p, 3.4, 3, rng);
    word('SUPLEX!', u.def.rgb);
    f.hurt(v, dmg, { ...o, up: 4.2, kb: 3, noRebound: true });
  } else if (u.def.id === 'rin') {
    const el = rng.pick(['fire', 'shock', 'slick'] as El[]);
    fx.smoke(p.clone().setY(1.2), 16, { spread: 3, size: 0.4, col: el === 'fire' ? [1, 0.5, 0.2] : el === 'shock' ? [0.5, 0.8, 1] : [0.6, 1, 0.6], up: 2.6 });
    snd.glass(1);
    word('GULP!', u.def.rgb);
    f.hurt(v, dmg, { ...o, up: 5, kb: 2, el });
  } else if (u.def.id === 'rei') {
    fx.ban(p, 1, 4);
    snd.stamp();
    word('DETENTION!', INK_RED[1]);
    f.hurt(v, dmg, { ...o, up: 4.5, kb: 1 });
    v.ban = { b: 'guard', t: 3 };
  } else {
    word('OW OW OW!', u.def.rgb);
    snd.slap();
    f.hurt(v, dmg, { ...o, kb: 7, up: 3.5 });
  }
}

/* ------------------------------------------------------------------ */
/* Thrown tools                                                        */
/* ------------------------------------------------------------------ */

const protos = new Map<FighterId, THREE.Object3D>();
function toolMesh(id: FighterId): THREE.Object3D {
  let m = protos.get(id);
  if (!m) {
    if (id === 'shino') {
      const k = new Kit();
      k.add(new THREE.TorusGeometry(0.15, 0.022, 6, 20, Math.PI), [0.55, 0.85, 1]);
      k.box(0.34, 0.04, 0.02, 0, 0, 0, [0.55, 0.85, 1]);
      m = propMesh(k.build(), 2);
    } else if (id === 'fumi') {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 0.24, -0.17, 0.02, -0.14, 0, 0.01, -0.1, 0, 0, 0.24, 0, 0.01, -0.1, 0.17, 0.02, -0.14,
        0, 0, 0.24, 0, 0.01, -0.1, 0, -0.07, -0.12, 0, 0, 0.24, 0, -0.07, -0.12, 0, 0.01, -0.1,
        0, 0, 0.24, 0, 0.01, -0.1, -0.17, 0.02, -0.14, 0, 0, 0.24, 0.17, 0.02, -0.14, 0, 0.01, -0.1,
      ], 3));
      g.computeVertexNormals();
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      const k = new Kit();
      k.add(g, [0.98, 0.97, 0.92]);
      m = propMesh(k.build(), 1.8);
    } else if (id === 'shibu') m = makeBall(0.12);
    else if (id === 'rin') {
      const g = new THREE.Group();
      const fl = makeFlask([1, 0.3, 0.7]);
      fl.scale.setScalar(0.85);
      g.add(fl);
      m = g;
    } else if (id === 'rei') {
      const g = new THREE.Group();
      const h = makeHanko();
      h.scale.setScalar(0.22);
      h.position.y = -0.12;
      g.add(h);
      m = g;
    } else {
      const g = new THREE.Group();
      const c = makeChalk();
      c.scale.setScalar(1.8);
      g.add(c);
      m = g;
    }
    protos.set(id, m);
  }
  return m.clone();
}

/** Throw the subject's tool; the Chakra version is bigger, breaks guard and carries an element. */
export function shoot(f: Fight, u: Unit, v: Unit, big: boolean) {
  const { w } = f;
  const m = toolMesh(u.def.id);
  if (big) m.scale.multiplyScalar(2.1);
  const p = u.c.bone('haR', V());
  if (u.c.pos.y < 0.1) p.y = Math.min(p.y, 1.35);
  m.position.copy(p);
  w.scene.add(m);
  const aim = () => V(v.c.pos.x - p.x, v.c.pos.y + 1.1 - p.y, v.c.pos.z - p.z).normalize();
  const dir = aim();
  w.snd.snipe();
  w.fx.ring(p, big ? 1.2 : 0.6, 0.2, [1, 1, 1], false);
  let spin = 0;
  f.ents.push({
    t: 0, life: 1.1, proj: { owner: u.i, pos: m.position }, end: () => m.removeFromParent(),
    tick: (dt) => {
      if (f.dist(u, v) > 0.1) dir.lerp(aim(), Math.min(1, dt * (big ? 6 : 3.5))).normalize();
      const speed = big ? 16 : 19;
      for (let i = 0; i < 2; i++) {
        m.position.addScaledVector(dir, (speed * dt) / 2);
        const q = m.position;
        const sliding = v.st === 'tilt' && v.def.id === 'shibu';
        if (open(v) && !sliding && Math.hypot(q.x - v.c.pos.x, q.z - v.c.pos.z) < (big ? 0.7 : 0.5) && Math.abs(q.y - v.c.pos.y - 1) < 1.05) {
          if (v.st === 'guard' || v.st === 'gstun') {
            v.guard -= big ? 30 : 8;
            w.snd.block();
            w.fx.streaks(q, 10, 7, [[1, 1, 1], [0.6, 0.85, 1]]);
            if (v.guard <= 0) f.command(v, 'broken', 1.2, 'dizzy');
          } else {
            const el: El | undefined = big ? (u.def.id === 'rin' ? 'shock' : u.def.id === 'fumi' ? 'slick' : u.def.id === 'shibu' ? 'fire' : undefined) : undefined;
            f.hurt(v, big ? 52 : 18, { by: u, kb: big ? 6.5 : 0.4, lvl: big ? 2 : 0, stun: big ? 0.6 : 0.34, stop: big ? 5 : 3, from: q.clone().addScaledVector(dir, -1), uni: big ? 9 : 2, wall: big, el });
          }
          return false;
        }
        if (Math.abs(q.x) > ROOM.x - 0.2 || Math.abs(q.z) > ROOM.z - 0.2 || q.y < 0.05) return false;
      }
      spin += dt * 24;
      m.rotation.set(u.def.id === 'fumi' ? 0 : spin, Math.atan2(dir.x, dir.z), u.def.id === 'fumi' ? Math.sin(spin) * 0.15 : spin * 0.7);
      w.fx.streaks(m.position, big ? 3 : 1, big ? 4 : 2, [[1, 1, 1], u.def.rgb], dir.clone().negate());
      if (big && Math.floor(spin) % 3 === 0) w.fx.smoke(m.position, 1, { spread: 0.3, size: 0.16, life: 0.3, col: u.def.rgb });
      return undefined;
    },
  });
  if (u.def.id === 'sensei' && !big) w.fx.text('TAK!', { at: p.clone().add(V(0, 0.4, 0)), size: 0.2, a: INK_YELLOW[0], b: INK_YELLOW[1], life: 0.35 });
  if (big) w.fx.text('HYAH!', { at: u.c.head(V()).add(V(0, 0.45, 0)), size: 0.24, a: INK_WHITE[0], b: INK_BLUE[1], life: 0.45 });
}
