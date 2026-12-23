import * as THREE from 'three';
import { Kit, ROOM } from './classroom';
import type { El } from './fighters';
import type { Fight } from './fight';
import { INK_BLUE, INK_WHITE, INK_YELLOW, type RGB } from './fx';
import { envMaterial } from './materials';
import { propMesh } from './props';
import { crackTexture } from './textures';
import { rng } from './util';
import type { World } from './world';

interface Zone { type: El; x: number; z: number; r: number; life: number; owner: 0 | 1; t: number }
interface Coin { m: THREE.Object3D; v: THREE.Vector3; life: number }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FIRE: RGB[] = [[1, 0.5, 0.12], [1, 0.78, 0.2], [0.95, 0.28, 0.1]];

/** Elemental floor hazards, persistent destruction decals and dropped "lunch money" Overdrive coins. */
export class Stage {
  private zones: Zone[] = [];
  private decals: THREE.Mesh[] = [];
  private coinList: Coin[] = [];
  private group = new THREE.Group();
  private crack: THREE.Texture | null = null;
  private coinProto: THREE.Object3D | null = null;

  constructor(private w: World) {
    w.scene.add(this.group);
  }

  clear() {
    this.zones = [];
    for (const d of this.decals) {
      d.removeFromParent();
      (d.material as THREE.Material).dispose();
    }
    this.decals = [];
    for (const c of this.coinList) c.m.removeFromParent();
    this.coinList = [];
  }

  private decal(size: number) {
    this.crack ??= crackTexture();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), envMaterial({ map: this.crack, prop: true, paint: 0 }));
    m.scale.setScalar(size);
    this.group.add(m);
    this.decals.push(m);
    if (this.decals.length > 28) {
      const old = this.decals.shift()!;
      old.removeFromParent();
      (old.material as THREE.Material).dispose();
    }
    return m;
  }

  /** Permanent crack on the floor. */
  scorch(at: THREE.Vector3, size: number) {
    const m = this.decal(size);
    m.rotation.set(-Math.PI / 2, 0, rng.range(0, 6.28));
    m.position.set(at.x, 0.012 + rng.range(0, 0.004), at.z);
  }

  /** Map destruction: cracked plaster, shattered windows (window wall) or a split blackboard. */
  wallHit(side: 'x-' | 'x+' | 'z-' | 'z+', at: THREE.Vector3) {
    const m = this.decal(rng.range(1.1, 1.45));
    const y = Math.max(0.9, Math.min(ROOM.h - 0.8, at.y));
    if (side === 'x-') {
      m.position.set(-ROOM.x + 0.09, y, at.z);
      m.rotation.set(0, Math.PI / 2, rng.range(0, 6.28));
    } else if (side === 'x+') {
      m.position.set(ROOM.x - 0.09, y, at.z);
      m.rotation.set(0, -Math.PI / 2, rng.range(0, 6.28));
    } else if (side === 'z-') {
      m.position.set(at.x, y, -ROOM.z + 0.13);
      m.rotation.set(0, 0, rng.range(0, 6.28));
    } else {
      m.position.set(at.x, y, ROOM.z - 0.09);
      m.rotation.set(0, Math.PI, rng.range(0, 6.28));
    }
    const { fx, snd } = this.w;
    if (side === 'x-') {
      fx.cubesBurst(m.position.clone(), 34, 6, [[0.75, 0.92, 1], [1, 1, 1]], 0.07);
      fx.text('SHATTER!', { at: m.position.clone().add(V(0.6, 0.9, 0)), size: 0.4, a: INK_WHITE[0], b: INK_BLUE[1], life: 0.8 });
      snd.glass(1.2);
    } else if (side === 'z-') {
      fx.cubesBurst(m.position.clone().setZ(m.position.z + 0.2), 16, 3, [[0.1, 0.32, 0.25], [0.95, 0.96, 0.9]], 0.09);
    }
  }

  zone(type: El, at: THREE.Vector3, r: number, life: number, owner: 0 | 1) {
    const near = this.zones.find((z) => z.type === type && Math.hypot(z.x - at.x, z.z - at.z) < 0.8);
    if (near) {
      near.life = Math.max(near.life, life);
      return;
    }
    if (this.zones.length >= 8) this.zones.shift();
    this.zones.push({ type, x: at.x, z: at.z, r, life, owner, t: 0 });
    const p = V(at.x, 0.01, at.z);
    if (type === 'slick') this.w.fx.ink(p, r, life);
    else if (type === 'fire') this.scorch(p, r * 0.8);
  }

  coins(at: THREE.Vector3, n: number) {
    if (!this.coinProto) {
      const k = new Kit();
      k.add(new THREE.CylinderGeometry(0.11, 0.11, 0.035, 14).rotateX(Math.PI / 2), [1, 0.8, 0.22]);
      k.box(0.035, 0.1, 0.045, 0, 0, 0, [0.6, 0.38, 0.05]);
      this.coinProto = propMesh(k.build(), 2);
    }
    for (let i = 0; i < n; i++) {
      const m = this.coinProto.clone();
      m.position.set(at.x, 0.3, at.z);
      this.group.add(m);
      this.coinList.push({ m, v: V(rng.range(-2.6, 2.6), rng.range(3, 4.6), rng.range(-2.6, 2.6)), life: 7 });
    }
  }

  update(f: Fight, dt: number) {
    const { w } = this;
    for (const z of this.zones) {
      const was = z.t;
      z.t += dt;
      z.life -= dt;
      const tick = (k: number) => Math.floor(z.t * k) !== Math.floor(was * k);
      if (z.type === 'fire' && tick(14)) {
        const a = rng.range(0, 6.28);
        const d = Math.sqrt(rng.next()) * z.r * 0.8;
        w.fx.smoke(V(z.x + Math.cos(a) * d, 0, z.z + Math.sin(a) * d), 1, { spread: 0.15, size: 0.15, up: 2.6, life: 0.34, col: rng.pick(FIRE) });
      }
      if (z.type === 'shock' && tick(5)) {
        const pts = [0, 1, 2, 3, 4].map((i) => V(z.x + (i - 2) * z.r * 0.45, 0, z.z + (i % 2 ? 1 : -1) * rng.range(0.1, z.r * 0.6)));
        w.fx.chalkPath(pts, { dur: 0.04, life: 0.16, w: 0.028, col: [0.6, 0.9, 1] });
      }
      for (const u of f.units) {
        if (u.i === z.owner || u.c.pos.y > 0.15 || u.inv > 0 || ['down', 'up', 'ko', 'thrown', 'sit'].includes(u.st)) continue;
        if (Math.hypot(u.c.pos.x - z.x, u.c.pos.z - z.z) > z.r) continue;
        if (z.type === 'fire') {
          if (u.burn < 0.8) u.burn = 1.6;
        } else if (z.type === 'slick') {
          const fast = u.st === 'ndash' || u.st === 'step' || (u.st === 'idle' && Math.hypot(u.mx, u.mz) > 0.4);
          if (fast) {
            z.owner = u.i;
            f.set(u, 'down', 'down', 0.06);
            u.kx = u.mx * 6;
            u.kz = u.mz * 6;
            u.hp = Math.max(1, u.hp - 14);
            w.snd.slip();
            w.fx.text('SLIP!', { at: u.c.pos.clone().setY(1.3), size: 0.32, a: INK_BLUE[0], b: INK_BLUE[1], life: 0.7 });
          }
        } else if (tick(1.4)) f.hurt(u, 16, { lvl: 0, stun: 0.34, stop: 3, from: V(z.x, 0, z.z), el: 'shock', uni: 1 });
      }
    }
    this.zones = this.zones.filter((z) => z.life > 0);

    for (const c of this.coinList) {
      c.life -= dt;
      c.v.y -= dt * 12;
      c.m.position.addScaledVector(c.v, dt);
      if (c.m.position.y < 0.14) {
        c.m.position.y = 0.14;
        c.v.y = Math.abs(c.v.y) * 0.4;
        c.v.x *= 0.7;
        c.v.z *= 0.7;
      }
      c.m.rotation.y += dt * 9;
      c.m.visible = c.life > 1.4 || Math.floor(c.life * 12) % 2 === 0;
      for (const u of f.units) {
        if (c.life <= 0 || c.life > 6.6 || Math.hypot(u.c.pos.x - c.m.position.x, u.c.pos.z - c.m.position.z) > 0.55 || u.c.pos.y > 0.6 || u.st === 'down') continue;
        c.life = 0;
        u.od = Math.min(100, u.od + 10);
        w.snd.ui(1.4);
        w.fx.text('+10', { at: c.m.position.clone().setY(1.2), size: 0.2, a: INK_YELLOW[0], b: INK_YELLOW[1], life: 0.6, rise: 0.5 });
      }
    }
    this.coinList = this.coinList.filter((c) => {
      if (c.life > 0) return true;
      c.m.removeFromParent();
      return false;
    });
  }
}
