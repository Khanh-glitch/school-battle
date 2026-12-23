/**
 * Secret Technique direction toolkit, modelled on CyberConnect2's Storm ultimates:
 * forced perspective + FOV kicks, per-shot lighting rigs, domain shift, compress–silence–explode and a manga finish screen.
 */
import * as THREE from 'three';
import type { Shot } from './camera';
import { IDLE } from './cast';
import type { Character } from './character';
import type { Fight, Unit } from './fight';
import { INK_RED, INK_WHITE, INK_YELLOW, type RGB } from './fx';
import { Show, arm, dark, near } from './shows';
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

/** Tip of the fighter's weapon (or fist) in world space. */
function tipOf(u: Unit): { tip: THREE.Vector3; hand: THREE.Vector3; weapon: boolean } {
  const hand = u.c.bone('haR', V());
  const wp = u.a.weapon;
  if (!wp || !wp.visible || u.def.id === 'rin') return { tip: hand.clone(), hand, weapon: false };
  wp.updateWorldMatrix(true, true);
  const box = new THREE.Box3();
  wp.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox!);
  });
  const far = Math.abs(box.min.z) > Math.abs(box.max.z) ? box.min.z : box.max.z;
  return { tip: wp.localToWorld(V(0, 0, far)), hand, weapon: true };
}

/**
 * Forced perspective: the lens sits just beside the weapon tip (or fist), so the blade looms huge in a
 * corner while the face stays readable behind it, and the FOV blows out from 35° toward 90°.
 */
function forcedCam(s: Shot, u: Unit, k: number) {
  const hero = u.c;
  const { tip, hand, weapon } = tipOf(u);
  const fwd = V(Math.sin(hero.yaw), 0, Math.cos(hero.yaw));
  const side = V(-fwd.z, 0, fwd.x);
  const head = hero.head(V());
  const anchor = weapon ? tip.clone().lerp(hand, 0.15) : hand;
  s.p.copy(anchor)
    .addScaledVector(fwd, lerp(1.2, weapon ? 0.34 : 0.4, k))
    .addScaledVector(side, lerp(0.8, weapon ? 0.46 : 0.14, k))
    .add(V(0, lerp(0.4, weapon ? 0.2 : 0.06, k), 0));
  const away = s.p.clone().sub(head);
  if (away.length() < 0.85) s.p.copy(head).addScaledVector(away.normalize(), 0.85);
  s.l.copy(head).lerp(anchor, weapon ? 0.3 : 0.45);
  s.fov = lerp(35, weapon ? 86 : 96, k);
}
const usesWeapon = (u: Unit) => !!u.a.weapon && u.a.weapon.visible && u.def.id !== 'rin';
/** Thicken the blade itself for the perspective cheat (length is already stretched by the hand). */
const widen = (u: Unit, k: number) => u.a.weapon?.scale.set(k, k, 1);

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

const OPEN_CLIP = { shino: 'thrustQ', fumi: 'thrustQ', shibu: 'punch', rin: 'throw', rei: 'thrustQ', sensei: 'thrustQ' } as const;
const SHOUT: Record<string, string> = { shino: 'SHING!', fumi: 'SPLASH!', shibu: 'DOOOM!', rin: 'BOOM?!', rei: 'ORDER!', sensei: 'SILENCE!' };

/** 2.4 s opening: eyes → forced-perspective thrust at the lens → domain shift → the victim realises. */
export class Opener extends Show {
  readonly dur = 2.45;
  private rigs: [Rig, Rig][] = [[RIG.hero, RIG.cold], [RIG.side, RIG.cold], [RIG.menace, RIG.cold], [RIG.hero, RIG.menace]];
  private shot = 0;
  constructor(w: World, private A: Unit, private D: Unit) {
    super(w);
    const { fx, snd } = w;
    const hero = A.c;
    const foe = D.c;
    const def = A.def;
    fx.clear();
    w.domains.set(null);
    snd.setMood('off');
    for (const u of [A, D]) {
      u.a.root.visible = true;
      u.c.root.rotation.set(0, u.c.yaw, 0);
      u.c.root.scale.setScalar(1);
      u.c.resetStretch();
      arm(u, true);
    }
    hero.place(-1.5, 0.2, Math.PI / 2);
    foe.place(1.8, 0.2, -Math.PI / 2);
    hero.play('guard', { fade: 0, restart: true });
    foe.play('guard', { fade: 0, restart: true });
    hero.setFace('angry', true);
    foe.setFace('angry', true);
    this.only(A);
    w.bg(1, dark(def.rgb, 0.1), def.rgb);
    this.shots = [
      { t: 0, cam: (s, u) => near(s, hero, lerp(0.7, 0.5, ease.outExpo(u)), 0.22, -0.01, 0.015, 30, lerp(-12, -6, u)) },
      { t: 0.42, cam: (s, u) => this.thrustCam(s, u) },
      { t: 1.18, cam: (s, u) => { const k = ease.outCubic(u); hero.head(V()); s.p.set(hero.pos.x + lerp(2.6, 1.7, k), lerp(1.05, 1.5, k), hero.pos.z + lerp(1.0, 1.9, k)); s.l.set(hero.pos.x, 1.22, hero.pos.z); s.fov = lerp(64, 40, k); s.roll = lerp(14, 4, k); } },
      { t: 1.86, cam: (s, u) => near(s, foe, lerp(1.05, 0.72, ease.outCubic(u)), -0.28, 0.02, 0, lerp(52, 36, u), 10) },
    ];
    this.at(0.02, () => { this.shot = 0; snd.suck(0.3); snd.glint(); });
    this.at(0.2, () => { fx.flare(hero.head(V()).add(V(Math.sin(hero.yaw) * 0.12, 0.015, Math.cos(hero.yaw) * 0.12)), 0.11, [1, 0.95, 0.7], 0.22); w.dir.punch(0.12); });
    this.at(0.42, () => {
      this.shot = 1;
      hero.play(OPEN_CLIP[def.id], { fade: 0, restart: true });
      hero.setFace('shout', true);
      w.bg(1, dark(def.rgb, 0.14), [1, 1, 1]);
      snd.whoosh(1.6);
      w.impact([2], hero.bone('haR', V()));
    });
    this.at(0.72, () => {
      const p = tipOf(A).tip;
      fx.flare(p, 0.3, def.rgb, 0.3);
      snd.heavy();
      w.dir.shake(0.12);
    });
    this.at(1.18, () => {
      this.shot = 2;
      hero.resetScale();
      widen(A, 1);
      hero.play(IDLE[def.id], { fade: 0, restart: true });
      w.bg(0);
      w.domains.set(def.domain, V(0, 0, 0));
      w.flash(0.9, [1, 1, 1]);
      w.impact([1, 2], hero.head(V()));
      snd.boom();
      snd.gong();
      w.dir.shake(0.35);
      w.onBanner({ kind: 'title', name: def.u.name[1], sub: `SECRET TECHNIQUE · ${def.subj[1].toUpperCase()}`, col: def.col });
      fx.ring(V(hero.pos.x, 0, hero.pos.z), 3, 0.6, def.rgb);
      fx.text(SHOUT[def.id], { at: V(hero.pos.x - 0.2, 2.08, hero.pos.z - 0.6), size: 0.46, a: INK_WHITE[0], b: def.rgb, life: 0.66, grow: 0.3, yaw: 0.6 });
    });
    this.at(1.86, () => {
      this.shot = 3;
      this.only(D);
      foe.play('panic', { fade: 0, restart: true });
      foe.setFace('shock', true);
      snd.whoosh(1);
      fx.text('!?', { at: foe.head(V()).add(V(0.25, 0.22, 0)), size: 0.14, a: INK_YELLOW[0], b: INK_RED[1], life: 0.45, yaw: 0 });
    });
    this.at(2.43, () => { w.onBanner(null); this.only(null); hero.resetScale(); widen(A, 1); freeRig(hero); freeRig(foe); });
    this.begin();
  }
  private only(u: Unit | null) {
    this.A.a.root.visible = !u || u === this.A;
    this.D.a.root.visible = !u || u === this.D;
  }
  private thrustCam(s: Shot, u: number) {
    const k = ease.outExpo(clamp(u * 1.6));
    forcedCam(s, this.A, k);
    s.roll = lerp(-4, 16, k);
  }
  protected onFrame() {
    const [ra, rd] = this.rigs[this.shot];
    applyRig(this.A.c, ra, this.w.dir.cam);
    applyRig(this.D.c, rd, this.w.dir.cam);
    if (this.shot === 1) {
      const e = ease.outExpo(clamp((this.t - 0.42) * 3.4));
      const k = 1 + e * (usesWeapon(this.A) ? 0.55 : 1.9);
      const b = this.A.c.bones;
      b.haR.scale.setScalar(k);
      b.laR.scale.setScalar(1 + (k - 1) * 0.22);
      if (usesWeapon(this.A)) widen(this.A, 1 + e * (this.A.def.id === 'rei' || this.A.def.id === 'fumi' ? 0.35 : 1.1));
    }
  }
}

/**
 * Compress – silence – explode: the sound drops out on an extreme close-up, then five cuts in under a second,
 * each with its own light, impact frames and hitstop.
 */
export class Flurry extends Show {
  readonly dur = 1.62;
  private shot = 0;
  private rigs: [Rig, Rig][] = [[RIG.menace, RIG.cold], [RIG.side, RIG.cold], [RIG.hero, RIG.menace], [RIG.silhouette, RIG.silhouette], [RIG.noon, RIG.side], [RIG.hero, RIG.menace]];
  private saved: { pos: THREE.Vector3; yaw: number; vis: boolean; clip: import('./poses').ClipName }[] = [];
  private dom: typeof this.w.domains.current;
  constructor(w: World, private A: Unit, private D: Unit) {
    super(w);
    const { snd, fx } = w;
    const hero = A.c;
    const foe = D.c;
    const def = A.def;
    this.dom = w.domains.current;
    for (const u of [A, D]) this.saved.push({ pos: u.c.pos.clone(), yaw: u.c.yaw, vis: u.a.root.visible, clip: u.c.clipName });
    w.onBanner(null);
    fx.clear();
    w.domains.set(def.domain, V(0, 0, 0));
    w.bg(0);
    hero.root.rotation.set(0, 0, 0);
    foe.root.rotation.set(0, 0, 0);
    hero.place(-1.25, 0, Math.PI / 2);
    foe.place(1.15, 0, -Math.PI / 2);
    for (const u of [A, D]) {
      u.a.root.visible = true;
      u.c.resetStretch();
    }
    arm(A, true);
    hero.play('guard', { fade: 0, restart: true });
    foe.play('hurt1', { fade: 0, restart: true });
    hero.setFace('calm', true);
    foe.setFace('shock', true);
    this.shots = [
      // compress: slow push on the eyes, no music, no sound
      { t: 0, cam: (s, u) => near(s, hero, lerp(0.62, 0.42, u), -0.12, 0, 0.012, 24, -3) },
      // lens-breaking lunge
      { t: 0.62, cam: (s, u) => { forcedCam(s, A, 1); s.p.y -= u * 0.05; s.fov = lerp(108, 90, u); s.roll = -18; } },
      { t: 0.8, cam: (s, u) => near(s, foe, lerp(0.56, 0.48, u), 0.35, 0.01, 0, 36, lerp(16, 20, u)) },
      { t: 0.98, cam: (s, u) => { s.p.set(lerp(0.4, -0.1, u), 1.15, 3.6); s.l.set(0, 1.12, 0); s.fov = 34; s.roll = 0; } },
      // momentum: the camera is dragged along the line of force
      { t: 1.18, cam: (s, u) => { const k = ease.inCubic(u); const x = lerp(-2.7, 0.2, k); s.p.set(x, lerp(1.9, 1.45, k), 0.85); s.l.set(x + 2.4, 1.05, -0.2); s.fov = lerp(52, 78, k); s.roll = lerp(-6, -16, k); } },
      { t: 1.4, cam: (s, u) => { s.p.set(1.9 + u * 0.2, 1.3, 1.45); s.l.set(0.7, 1.15, 0); s.fov = lerp(66, 46, ease.outCubic(u)); s.roll = 12; } },
    ];
    this.at(0.01, () => {
      snd.setMood('silent');
      snd.hush(0.55);
      w.pipe.p.uDesat.value = 0.72;
      w.slow(0.55, 0.55);
      w.lines(0.25, [0.1, 0.08, 0.14], 0.5);
    });
    this.at(0.3, () => { fx.flare(hero.head(V()).add(V(0.12, 0.02, 0.02)), 0.1, [1, 1, 1], 0.2); hero.setFace('shout', true); });
    this.at(0.62, () => {
      this.shot = 1;
      w.pipe.p.uDesat.value = 0;
      hero.play(OPEN_CLIP[def.id], { fade: 0, restart: true });
      hero.place(-0.35, 0, Math.PI / 2);
      w.bg(2, dark(def.rgb, 0.12), [1, 1, 1]);
      w.impact([1, 2], foe.head(V()));
      w.lines(1, [1, 1, 1], 0.24);
      snd.whoosh(1.8);
    });
    this.at(0.8, () => { this.shot = 2; w.bg(1, [0.05, 0.02, 0.08], def.rgb); w.impact([2], foe.head(V())); snd.punch(1.3); w.dir.shake(0.4); foe.setFace('pain', true); });
    this.at(0.98, () => {
      this.shot = 3;
      w.bg(1, [0.98, 0.97, 0.92], dark(def.rgb, 0.8));
      hero.place(0.1, 0, Math.PI / 2);
      hero.play('air3', { fade: 0, restart: true });
      foe.play('launch', { fade: 0, restart: true });
      foe.place(1.0, 0, -Math.PI / 2, 0.35);
      w.impact([1], V(0.7, 1.1, 0));
      if (A.a.weapon) A.a.weapon.visible = false;
      snd.ruler(1);
      fx.slash(V(0.55, 1.15, 0.15), { yaw: Math.PI / 2, roll: 0.5, r: 1.6, w: 0.42, col: def.rgb });
    });
    this.at(1.18, () => { this.shot = 4; arm(A, true); w.bg(0); hero.place(-0.9, 0, Math.PI / 2); hero.play('cdash', { fade: 0, restart: true }); w.lines(1, [1, 1, 1], 0.3); snd.dash(); w.ghosts.spawn(A.a, def.rgb, 0.3); });
    this.at(1.4, () => {
      this.shot = 5;
      hero.place(0.45, 0, Math.PI / 2);
      hero.play('air3', { fade: 0, restart: true });
      foe.place(1.4, 0, -Math.PI / 2, 0.2);
      w.impact([2, 1, 2], V(1.1, 1.15, 0));
      snd.boom();
      snd.heavy();
      w.dir.shake(0.9);
      w.flash(0.75);
      fx.burst(V(1.05, 1.2, 0.2), 1.5, def.rgb, 0.2);
      fx.streaks(V(1.1, 1.15, 0), 40, 14, [[1, 1, 1], def.rgb, [0.08, 0.05, 0.1]]);
      fx.cubesBurst(V(1.2, 1, 0), 24, 8);
      fx.text(def.words[0], { at: V(1.1, 2.15, 0.3), size: 0.44, a: INK_YELLOW[0], b: INK_RED[1], life: 0.5, grow: 0.35, yaw: 0.4 });
    });
    this.at(1.6, () => this.restore());
    this.begin();
  }
  private restore() {
    const w = this.w;
    [this.A, this.D].forEach((u, i) => {
      const s = this.saved[i];
      u.c.place(s.pos.x, s.pos.z, s.yaw, s.pos.y);
      u.a.root.visible = s.vis;
      u.c.play(s.clip, { fade: 0, restart: true });
      freeRig(u.c);
    });
    arm(this.A, true);
    widen(this.A, 1);
    this.A.c.resetScale();
    w.pipe.p.uDesat.value = 0;
    w.bg(0);
    w.domains.set(this.dom);
    w.fx.clear();
  }
  protected onFrame() {
    const [ra, rd] = this.rigs[this.shot];
    applyRig(this.A.c, ra, this.w.dir.cam);
    applyRig(this.D.c, rd, this.w.dir.cam);
    if (this.shot === 1) {
      this.A.c.bones.haR.scale.setScalar(usesWeapon(this.A) ? 1.55 : 2.8);
      this.A.c.bones.laR.scale.setScalar(1.2);
      if (usesWeapon(this.A)) widen(this.A, this.A.def.id === 'rei' || this.A.def.id === 'fumi' ? 1.3 : 2);
    } else {
      this.A.c.resetScale();
      widen(this.A, 1);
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
      w.pipe.p.uManga.value = 1;
      w.pipe.p.uMangaC.value.set(...A.def.rgb);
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
    this.A.c.speed = 1;
    this.D.c.speed = 1;
    w.domains.set(null);
  }
  protected onFrame() {
    applyRig(this.A.c, RIG.hero, this.w.dir.cam);
    applyRig(this.D.c, RIG.silhouette, this.w.dir.cam);
  }
}
