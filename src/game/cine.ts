/**
 * Secret Technique direction toolkit, modelled on CyberConnect2's Storm ultimates:
 * forced perspective + FOV kicks, per-shot lighting rigs, domain shift, compress–silence–explode and a manga finish screen.
 */
import * as THREE from 'three';
import type { Character } from './character';
import type { Fight, Unit } from './fight';
import type { RGB } from './fx';
import { G } from './glsl';
import { Show, arm } from './shows';
import { clamp, ease, lerp } from './util';
import type { World } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A fake light set up for one camera angle. Directions are in camera space: [right, up, toward camera]. */
export interface Rig { key: [number, number, number]; rim: [number, number, number]; col: RGB; amt?: number; dark?: number; shade?: RGB; lit?: RGB }
export const RIG = {
  hero: { key: [-0.55, 0.65, 0.55], rim: [0.92, 0.3, -0.45], col: [1, 0.84, 0.52], dark: 0 },
  menace: { key: [0.3, -0.62, 0.5], rim: [-0.9, 0.22, -0.42], col: [1, 0.3, 0.32], dark: 0.18, shade: [0.72, 0.52, 0.82] },
  silhouette: { key: [0, 0.1, -1], rim: [0.95, 0.32, -0.3], col: [1, 0.96, 0.86], dark: 0.86, amt: 1.2 },
  cold: { key: [0.72, 0.38, 0.42], rim: [-0.92, 0.3, -0.38], col: [0.62, 0.86, 1], dark: 0, shade: [0.68, 0.74, 1.08] },
  noon: { key: [0.1, 0.92, 0.38], rim: [0.7, 0.45, -0.6], col: [1, 0.98, 0.9], dark: 0, lit: [1.1, 1.07, 1.02] },
  side: { key: [1, 0.15, 0.1], rim: [-0.95, 0.1, -0.3], col: [1, 0.7, 0.3], dark: 0, shade: [0.62, 0.5, 0.72] },
} satisfies Record<string, Rig>;

export function applyRig(c: Character, r: Rig, cam: THREE.Camera) {
  cam.updateMatrixWorld();
  const e = cam.matrixWorld.elements;
  const right = V(e[0], e[1], e[2]);
  const up = V(e[4], e[5], e[6]);
  const back = V(e[8], e[9], e[10]);
  const to = (k: number[], out: THREE.Vector3) => out.set(0, 0, 0).addScaledVector(right, k[0]).addScaledVector(up, k[1]).addScaledVector(back, k[2]).normalize();
  c.locked = true;
  to(r.key, c.u.uL.value);
  to(r.rim, c.u.uRimDir.value);
  c.u.uRimCol.value.set(...r.col);
  c.u.uRim.value = r.amt ?? 1;
  if (r.dark !== undefined) c.u.uDark.value = r.dark;
  c.u.uShadeT.value.set(...((r.shade ?? [1, 1, 1]) as RGB));
  c.u.uKeyT.value.set(...((r.lit ?? [1, 1, 1]) as RGB));
  c.u.uShOff.value.set(-Math.sign(r.key[0] || 1) * 0.011, -0.017);
}
export function freeRig(c: Character) {
  c.locked = false;
  c.u.uShadeT.value.set(1, 1, 1);
  c.u.uKeyT.value.set(1, 1, 1);
  c.u.uDark.value = 0;
  c.u.uRim.value = 1;
}

/** Plays a list of shows back to back as one uninterruptible cinematic. */
export class Chain extends Show {
  readonly dur = 1e9;
  private cur: Show | null = null;
  private k = 0;
  constructor(w: World, private list: (() => Show)[]) {
    super(w);
    this.advance();
  }
  private advance() {
    this.cur = this.k < this.list.length ? this.list[this.k++]() : null;
  }
  update(dt: number) {
    if (this.done) return;
    this.t += dt;
    this.cur?.update(dt);
    if (!this.cur || this.cur.done) {
      this.advance();
      if (!this.cur) {
        this.done = true;
        this.w.onBanner(null);
        this.onEnd?.();
      }
    }
  }
}

/** Secret Technique Finish: the last frame becomes a manga panel with the fighter's own closing line. */
export class FinishShow extends Show {
  readonly dur = 3.8;
  constructor(private f: Fight, private A: Unit, private D: Unit) {
    super(f.w);
    const w = f.w;
    const { snd, fx } = w;
    const hero = A.c;
    const foe = D.c;
    w.onBanner(null);
    fx.clear();
    w.setExterior(false);
    w.clearLens();
    w.domains.set(A.def.domain, V(0, 0, 0));
    for (const u of [A, D]) {
      u.a.root.visible = true;
      u.c.root.rotation.set(0, 0, 0);
      u.c.root.scale.setScalar(1);
      u.c.resetStretch();
      u.c.resetScale();
      freeRig(u.c);
    }
    arm(A, true);
    hero.place(-0.55, 0.7, 0.34);
    foe.place(1.25, -1.3, -0.7, 0);
    hero.play(f.winClip(A), { fade: 0, restart: true });
    hero.setFace(A.def.id === 'rin' || A.def.id === 'shibu' ? 'joy' : 'smug', true);
    foe.play('down', { fade: 0, restart: true });
    foe.setFace('sleep', true);
    this.shots = [{ t: 0, cam: (s, u) => { const k = ease.outExpo(clamp(u * 3)); s.p.set(lerp(1.4, 0.45, k), lerp(1.0, 1.42, k), lerp(2.1, 2.75, k)); s.l.set(0.05, lerp(1.35, 1.08, k), 0); s.fov = lerp(62, 40, k); s.roll = lerp(-14, -5, k); } }];
    this.at(0.01, () => {
      // khung kết: mỗi môn một cách in ảnh
      if (A.def.id === 'shino') {
        G.uBoard.value = 1;
        w.bg(1, [0.071, 0.224, 0.18], [0.09, 0.27, 0.215]);
      } else if (A.def.id === 'fumi') w.style('sumi', 1, [0.62, 0.3, 1]);
      else if (A.def.id === 'shibu') w.style('pop', 1);
      else if (A.def.id === 'rin') w.style('acid', 1);
      else if (A.def.id === 'rei') w.style('court', 1, [0.88, 0.07, 0.14]);
      else {
        w.pipe.p.uManga.value = 1;
        w.pipe.p.uMangaC.value.set(0.92, 0.1, 0.1);
      }
      snd.setMood('silent');
      snd.hush(0.35);
      w.impact([1, 2, 1], V(0, 1.2, 0));
      f.finish = { id: A.def.id, name: A.def.name, tech: A.def.u.name[1], quote: A.def.finish };
    });
    this.at(0.4, () => { snd.gong(); snd.stamp(); });
    this.at(0.55, () => { hero.speed = 0; foe.speed = 0; });
    this.at(3.75, () => this.close());
    this.begin();
  }
  private close() {
    const w = this.w;
    this.f.finish = null;
    w.pipe.p.uManga.value = 0;
    w.style(0);
    w.bg(0);
    G.uBoard.value = 0;
    this.A.c.speed = 1;
    this.D.c.speed = 1;
    w.domains.set(null);
  }
  protected onFrame() {
    applyRig(this.A.c, RIG.hero, this.w.dir.cam);
    applyRig(this.D.c, RIG.silhouette, this.w.dir.cam);
  }
}
