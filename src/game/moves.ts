import movesUrl from '../assets/generated/moves.bin?url';
import * as THREE from 'three';
import type { MoveName } from './moves.gen';

/** Một clip nướng từ F-curve của Blender: mỗi khung giữ quaternion của 19 khớp và các kênh vô hướng. */
export interface Baked { n: number; fps: number; loop: boolean; q: Int16Array; s: Float32Array; stride: number }
export const SCALARS = ['fl', 'fr', 'ptL', 'ptR', 'y', 'gnd', 'hy', 'SR', 'SL', 'LR', 'LL', 'HD', 'FR', 'FL', 'TR', 'TL'] as const;
export type Scalar = (typeof SCALARS)[number];
const NJ = 19;
const NS = SCALARS.length;
const FRAME = NJ * 4 + NS;
const lib = new Map<string, Baked>();

export async function loadMoves(url = movesUrl) {
  const buf = await (await fetch(url)).arrayBuffer();
  const v = new DataView(buf);
  const len = v.getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len))) as { clips: Record<string, { o: number; n: number; fps: number; loop: boolean }> };
  const base = 8 + len;
  for (const [k, c] of Object.entries(head.clips)) {
    const raw = new Int16Array(buf.slice(base + c.o, base + c.o + c.n * FRAME * 2));
    const q = new Int16Array(c.n * NJ * 4);
    const s = new Float32Array(c.n * NS);
    for (let f = 0; f < c.n; f++) {
      q.set(raw.subarray(f * FRAME, f * FRAME + NJ * 4), f * NJ * 4);
      for (let i = 0; i < NS; i++) s[f * NS + i] = raw[f * FRAME + NJ * 4 + i] / 4096;
    }
    lib.set(k, { n: c.n, fps: c.fps, loop: c.loop, q, s, stride: NJ * 4 });
  }
}
export const moveOf = (n: string) => lib.get(n) ?? null;
export const moveQuat = (b: Baked, f: number, j: number, out: THREE.Quaternion) => {
  const o = f * b.stride + j * 4;
  return out.set(b.q[o] / 32767, b.q[o + 1] / 32767, b.q[o + 2] / 32767, b.q[o + 3] / 32767).normalize();
};
export const moveScalar = (b: Baked, f: number, i: number) => b.s[f * NS + i];
export const moveNames = () => [...lib.keys()] as MoveName[];
