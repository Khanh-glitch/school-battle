import * as THREE from 'three';

/** Same bone list and inverse-bind matrices imply exactly the same bone
 * palette, regardless of the mesh's own bindMatrix and material. */
function samePalette(a: THREE.Skeleton, b: THREE.Skeleton) {
  return a.bones.length === b.bones.length && a.bones.every((bone, i) =>
    bone === b.bones[i] && a.boneInverses[i].equals(b.boneInverses[i]));
}

class SharedPalette extends THREE.Skeleton {
  private readonly world = new Float64Array(this.bones.length * 16);
  private readonly inverse = new Float64Array(this.bones.length * 16);
  private ready = false;

  override update() {
    // Three calls once per skeleton *per render pass*. Re-upload only when
    // exact matrix inputs changed; the shadow and beauty passes share them.
    let changed = !this.ready;
    for (let i = 0; i < this.bones.length; i++) {
      const w = this.bones[i].matrixWorld.elements;
      const inv = this.boneInverses[i].elements;
      for (let k = 0; k < 16; k++) {
        const j = i * 16 + k;
        if (!Object.is(this.world[j], w[k]) || !Object.is(this.inverse[j], inv[k])) changed = true;
        this.world[j] = w[k];
        this.inverse[j] = inv[k];
      }
    }
    if (!changed) return;
    this.ready = true;
    super.update();
  }
}

/** Never share across actors: their distinct bone identities keep their
 * poses independent. This runs once per clone, before any rendering. */
export function shareSkinPalettes(root: THREE.Object3D) {
  const palettes: SharedPalette[] = [];
  root.traverse(o => {
    const mesh = o as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const src = mesh.skeleton;
    let palette = palettes.find(p => samePalette(p, src));
    if (!palette) {
      palette = new SharedPalette(src.bones, src.boneInverses);
      palettes.push(palette);
    }
    mesh.skeleton = palette;
  });
}
