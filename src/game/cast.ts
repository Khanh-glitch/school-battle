import * as THREE from 'three';
import type { Assets, CastId } from './assets';
import { Character } from './character';
import type { Kind } from './materials';
import type { ClipName } from './poses';
import { addGlasses, makeArmband, makeBook, makeBrush, makeFlask, makeGoggles, makeHammer, makeHeadband, makePointer, makeRollbook, makeRuler, makeWrist, type Glasses } from './props';

export type FighterId = 'shino' | 'fumi' | 'shibu' | 'rin' | 'rei' | 'sensei';
export const ROSTER: FighterId[] = ['shino', 'fumi', 'shibu', 'rin', 'rei', 'sensei'];

interface Look { model: CastId; scale: number; tint?: Partial<Record<Kind, number[]>>; dye?: Partial<Record<Kind, number[]>>; alt: Partial<Record<Kind, number[]>> }
/** Bốn model gốc trong Drive, nhuộm lại thành sáu học sinh, mỗi người một màu chủ đạo. */
const LOOK: Record<FighterId, Look> = {
  shino: { model: 'shino', scale: 1.04, dye: { TOPS: [0.16, 0.24, 0.56], BOTTOMS: [0.13, 0.18, 0.42] }, alt: { TOPS: [0.62, 0.16, 0.36], BOTTOMS: [0.4, 0.12, 0.26] } },
  fumi: { model: 'fumi', scale: 1.0, dye: { TOPS: [0.42, 0.22, 0.56], BOTTOMS: [0.19, 0.15, 0.28] }, alt: { TOPS: [0.16, 0.42, 0.44], BOTTOMS: [0.12, 0.2, 0.24], HAIR: [0.3, 0.3, 0.42] } },
  shibu: { model: 'shibu', scale: 1.06, dye: { TOPS: [1, 0.42, 0.1], BOTTOMS: [0.22, 0.18, 0.26], HAIR: [0.42, 0.21, 0.15], HAIRBACK: [0.3, 0.15, 0.12] }, alt: { TOPS: [0.2, 0.62, 0.95], BOTTOMS: [0.16, 0.18, 0.3], HAIR: [0.86, 0.66, 0.3], HAIRBACK: [0.6, 0.45, 0.2] } },
  rin: { model: 'sensei', scale: 1.0, dye: { HAIR: [0.1, 0.66, 0.5], HAIRBACK: [0.08, 0.45, 0.36], BOTTOMS: [0.16, 0.2, 0.28] }, alt: { HAIR: [0.95, 0.42, 0.7], HAIRBACK: [0.6, 0.26, 0.45], BOTTOMS: [0.24, 0.16, 0.26] } },
  rei: { model: 'shino', scale: 1.1, dye: { HAIR: [0.86, 0.87, 1], HAIRBACK: [0.66, 0.67, 0.84], BROW: [0.6, 0.6, 0.75], TOPS: [0.74, 0.08, 0.15], BOTTOMS: [0.15, 0.13, 0.19] }, tint: { NECK: [1.5, 0.25, 0.3] }, alt: { HAIR: [0.95, 0.8, 0.5], HAIRBACK: [0.7, 0.56, 0.32], TOPS: [0.18, 0.18, 0.24], BOTTOMS: [0.5, 0.08, 0.14] } },
  sensei: { model: 'sensei', scale: 1.12, tint: { TOPS: [0.22, 0.5, 0.41], HAIR: [1.7, 1.6, 1.75], HAIRBACK: [1.7, 1.6, 1.75] }, alt: { TOPS: [0.3, 0.3, 0.4] } },
};

export class Actor {
  readonly c: Character;
  readonly weapon: THREE.Object3D | null = null;
  readonly book: THREE.Object3D | null = null;
  readonly glasses: Glasses | null = null;
  /** món phụ thay đổi theo cảnh: tóc xù, biên bản… */
  readonly extra: Record<string, THREE.Object3D> = {};
  constructor(A: Assets, readonly id: FighterId, alt = false) {
    const L = LOOK[id];
    const c = (this.c = new Character(A.cast[L.model], { scale: L.scale, tint: L.tint, dye: alt ? { ...L.dye, ...L.alt } : L.dye }));
    const hand = (o: THREE.Object3D) => {
      c.bones.haR.add(o);
      return o;
    };
    if (id === 'shino') this.weapon = hand(makeRuler());
    if (id === 'fumi') this.weapon = hand(makeBrush());
    if (id === 'rei') {
      this.weapon = hand(makeHammer());
      c.attach('uaL', makeArmband(), [-0.13, 0, 0], [0, 0, 0], 0.92);
    }
    if (id === 'shibu') {
      makeHeadband(c);
      c.attach('laL', makeWrist([0.96, 0.95, 0.92]), [-0.19, 0, 0]);
      c.attach('laR', makeWrist([0.96, 0.95, 0.92]), [0.19, 0, 0]);
    }
    if (id === 'rin') {
      makeGoggles(c);
      this.weapon = c.attach('haR', makeFlask(), [0.085, -0.06, 0], [0, 0, 0], 1.15);
      this.extra.flaskL = c.attach('haL', makeFlask([1, 0.42, 0.78]), [-0.085, -0.06, 0], [0, 0, 0], 1.15);
    }
    if (id === 'sensei') {
      this.weapon = hand(makePointer());
      this.glasses = addGlasses(c);
      this.extra.roll = c.attach('haL', makeRollbook(), [-0.1, -0.02, 0], [0, 0.2, 0.2]);
      this.extra.roll.visible = false;
    }
    this.book = c.attach('haL', makeBook(), [-0.12, -0.05, -0.03], [0.2, 0.2, 0.5]);
    this.book.visible = false;
  }
  get root() {
    return this.c.root;
  }
  get pos() {
    return this.c.pos;
  }
  dispose() {
    this.c.root.removeFromParent();
  }
}

/** Tiền tố clip Blender của từng tướng. */
export const PRE = { shino: 'sh', fumi: 'fu', shibu: 'sb', rin: 'ri', rei: 're', sensei: 'se' } as const satisfies Record<FighterId, string>;
export type Slot = 'idle' | 'run' | 'dash' | 'jump' | 'cdash' | 'sign' | 'awaken';
export const own = (id: FighterId, slot: Slot): ClipName => `${PRE[id]}_${slot}`;
export const IDLE: Record<FighterId, ClipName> = { shino: 'sh_idle', fumi: 'fu_idle', shibu: 'sb_idle', rin: 'ri_idle', rei: 're_idle', sensei: 'se_idle' };
/** Nạp Overdrive: thầy ngồi ghế tưởng tượng, Shibu chạy tại chỗ, Rin pha bừa… */
export const CHARGE: Record<FighterId, ClipName> = { shino: 'sh_sign', fumi: 'fu_swoon', shibu: 'sb_idle', rin: 'ri_pourmad', rei: 're_idle', sensei: 'se_sit' };
export const WIN: Record<FighterId, ClipName> = { shino: 'sh_sheath', fumi: 'fu_swoon', shibu: 'sb_awaken', rin: 'laugh', rei: 're_sign', sensei: 'se_sit' };
export const TOSS: Record<FighterId, ClipName> = { shino: 'sh_n1', fumi: 'fu_o1', shibu: 'sb_o1', rin: 'ri_o2', rei: 're_point', sensei: 'se_n1' };
