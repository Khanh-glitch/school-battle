import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { shareSkinPalettes } from './skinning';
import type { Actor } from './cast';
import type { RGB } from './fx';
import { G, GLSL_COMMON } from './glsl';

interface Ghost { root: THREE.Group; model: THREE.Object3D; bones: THREE.Object3D[]; mat: THREE.ShaderMaterial; t: number; life: number }

const bonesOf = (o: THREE.Object3D) => {
  const out: THREE.Object3D[] = [];
  o.traverse((n) => {
    if ((n as THREE.Bone).isBone) out.push(n);
  });
  return out;
};

function ghostMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { ...G, uC: { value: new THREE.Vector3(1, 1, 1) }, uA: { value: 1 } },
    vertexShader: /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
varying float vZ; varying vec3 vNv;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mv=modelViewMatrix*vec4(transformed,1.); vZ=-mv.z; vNv=normalize(normalMatrix*objectNormal);
  gl_Position=projectionMatrix*mv;
}`,
    fragmentShader: /* glsl */ `
${GLSL_COMMON}
uniform vec3 uC; uniform float uA; varying float vZ; varying vec3 vNv; layout(location=1) out highp vec4 gAux;
void main(){
  if(dith(gl_FragCoord.xy)>uA) discard;
  float edge=1.-abs(vNv.z);
  vec3 c=mix(uC,vec3(1.),step(.55,edge)*.8);
  gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.);
}`,
  });
}

/** After-images for dashes and awakenings: posed snapshots that dither away. */
export class Ghosts {
  readonly group = new THREE.Group();
  private pools = new Map<Actor, Ghost[]>();
  private next = new Map<Actor, number>();

  private make(a: Actor): Ghost {
    const model = SkeletonUtils.clone(a.c.model);
    shareSkinPalettes(model);
    const mat = ghostMaterial();
    const hide: THREE.Object3D[] = [];
    model.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      const name = (m.material as THREE.Material).name;
      if (name.startsWith('HULL') || name === 'HAIR_SHADOW') hide.push(m);
      else {
        m.material = mat;
        m.frustumCulled = false;
        m.layers.set(0);
        m.renderOrder = 2;
      }
    });
    hide.forEach((o) => (o.visible = false));
    const root = new THREE.Group();
    root.add(model);
    this.group.add(root);
    return { root, model, bones: bonesOf(model), mat, t: 9, life: 0.2 };
  }

  spawn(a: Actor, col: RGB, life: number) {
    let pool = this.pools.get(a);
    if (!pool) {
      pool = [];
      this.pools.set(a, pool);
    }
    const i = this.next.get(a) ?? 0;
    const g = pool[i] ?? (pool[i] = this.make(a));
    this.next.set(a, (i + 1) % 4);
    const src = bonesOf(a.c.model);
    for (let k = 0; k < Math.min(src.length, g.bones.length); k++) {
      g.bones[k].quaternion.copy(src[k].quaternion);
      g.bones[k].position.copy(src[k].position);
      g.bones[k].scale.copy(src[k].scale);
    }
    g.root.position.copy(a.c.root.position);
    g.root.rotation.copy(a.c.root.rotation);
    g.root.scale.copy(a.c.root.scale);
    g.model.position.copy(a.c.model.position);
    g.model.rotation.copy(a.c.model.rotation);
    g.model.scale.copy(a.c.model.scale);
    g.root.visible = true;
    g.t = 0;
    g.life = life;
    (g.mat.uniforms.uC.value as THREE.Vector3).set(col[0] * 0.75 + 0.2, col[1] * 0.75 + 0.2, col[2] * 0.75 + 0.2);
    g.mat.uniforms.uA.value = 0.72;
  }

  update(dt: number) {
    for (const pool of this.pools.values()) for (const g of pool) {
      if (!g.root.visible) continue;
      g.t += dt;
      g.mat.uniforms.uA.value = 0.72 * Math.max(0, 1 - g.t / g.life);
      if (g.t >= g.life) g.root.visible = false;
    }
  }

  clear() {
    for (const pool of this.pools.values()) for (const g of pool) g.root.visible = false;
  }
}
