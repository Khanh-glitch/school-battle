import * as THREE from 'three';
import { L } from '../i18n';
import type { FighterId } from './cast';
import { Kit } from './classroom';
import type { Unit } from './fight';
import { FIGHTERS } from './fighters';
import { INK_BLUE, INK_PINK, INK_RED, INK_WHITE, INK_YELLOW, type RGB } from './fx';
import { Flurry, RIG, applyRig, type Rig } from './cine';
import { G, GLSL_COMMON } from './glsl';
import { envMaterial } from './materials';
import { COMPASS, makeAfro, makeFlask, makePhone } from './props';
import { Show, V, arm, dark, near, rel, tmp, tmp2 } from './shows';
import { rollTexture } from './textures';
import { TAU, clamp, ease, lerp, rng, sstep } from './util';
import type { World } from './world';

const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));

const STYLE: Record<FighterId, Rig[]> = {
  shino: [RIG.cold, RIG.hero, RIG.side, RIG.noon],
  fumi: [RIG.side, RIG.menace, RIG.cold, RIG.hero],
  shibu: [RIG.hero, RIG.side, RIG.noon, RIG.hero],
  rin: [RIG.cold, RIG.menace, RIG.noon, RIG.side],
  rei: [RIG.menace, RIG.side, RIG.hero, RIG.menace],
  sensei: [RIG.cold, RIG.menace, RIG.side, RIG.hero],
};

/** Tuyệt kỹ hai người: A ra đòn, D chịu đòn. Bất kỳ cặp nhân vật nào cũng diễn được. */
abstract class Ult extends Show {
  constructor(w: World, protected A: Unit, protected D: Unit) {
    super(w);
    w.fx.clear();
    for (const u of [A, D]) {
      u.a.root.visible = true;
      u.c.root.rotation.set(0, u.c.yaw, 0);
      u.c.root.scale.setScalar(1);
      arm(u, true);
    }
    w.snd.setMood('off');
  }
  /** Cận cảnh chỉ một người: người kia và thầy tạm rời khung hình. */
  protected solo(u: Unit | null) {
    this.A.a.root.visible = !u || u === this.A;
    this.D.a.root.visible = !u || u === this.D;
    this.w.teacher.root.visible = !u && this.w.teacherOn;
  }
  /** Every cut gets its own light set-up (Storm keeps no arena lighting inside a technique). */
  protected onFrame(i: number) {
    const style = STYLE[this.A.def.id];
    applyRig(this.A.c, { ...style[i % style.length], dark: undefined }, this.w.dir.cam);
    applyRig(this.D.c, { ...style[(i + 2) % style.length], dark: undefined }, this.w.dir.cam);
  }
  protected cut(name: boolean) {
    const { w, A } = this;
    if (name) w.onBanner({ kind: 'title', name: L(...A.def.u.name), sub: L(...A.def.subj), col: A.def.col });
  }
}

/* ================================================================== */
/* TOÁN: "Điểm P phải dừng lại" (kế thừa bản gốc, dàn lại cho đấu trường) */
/* ================================================================== */

class GeoUlt extends Ult {
  readonly dur = 7.3;
  private O = V(0, 0, -0.55);
  private th = 0;
  private trail = 0;
  private proofOn = false;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D);
    const { compass, fx, snd, room } = w;
    const hero = A.c;
    const foe = D.c;
    const O = this.O;
    const R = COMPASS.r;
    const H = V(0, 0, 2.85);
    hero.place(H.x, H.z, Math.PI);
    foe.place(R, O.z, 0);
    w.setBoard('math');
    w.writeP = 0.9;
    this.shots = [
      { t: 0, cam: (s, u) => near(s, hero, lerp(0.86, 0.68, ease.outCubic(u)), 0.4, -0.05, 0, 30, lerp(-9, -5, u)) },
      { t: 0.8, cam: (s, u) => { s.p.set(3.75, 1.22, 2.3); s.l.set(-0.4, lerp(2.3, 1.55, ease.outCubic(clamp(u * 2.4))), 0.72); s.fov = 62; s.roll = 6; } },
      { t: 1.9, cam: (s, u) => {
        // Pull out over the folds; keep Shino and the moving point in the same eyeline.
        const k = ease.outCubic(u);
        s.p.set(lerp(6.5, 2.9, k), lerp(10.6, 14.3, k), O.z + lerp(7.8, 5.2, k));
        s.l.set(0, lerp(.5, .22, k), O.z);
        s.fov = lerp(58, 55, k);
        s.roll = lerp(-8, 0, k);
      } },
      { t: 3.55, cam: (s) => {
        const a = this.th;
        tmp.set(Math.sin(a), 0, Math.cos(a));
        tmp2.set(Math.cos(a), 0, -Math.sin(a));
        s.p.copy(foe.pos).addScaledVector(tmp2, 1.75).addScaledVector(tmp, 0.55).setY(0.3);
        s.l.copy(foe.pos).setY(1.02);
        s.fov = 58;
        s.roll = -11;
      } },
      { t: 4.2, cam: (s, u) => { hero.head(tmp); s.p.set(-0.68, 1.42, H.z - lerp(1.12, 0.98, u)); s.l.set(-0.02, tmp.y - 0.06, H.z); s.fov = 36; s.roll = 3; } },
      { t: 4.72, cam: (s, u) => { s.p.set(lerp(6.3, 5.6, u), 8.4, O.z + 7.3); s.l.set(0, 0.35, O.z); s.fov = 57; s.roll = -8; } },
      { t: 5.08, cam: (s, u) => { s.p.set(lerp(3.3, 3.6, u), lerp(0.86, 1.12, u), lerp(3.9, 4.2, u)); s.l.set(-0.35, lerp(1.85, 1.5, u), -1.1); s.fov = 59; s.roll = -5; } },
      { t: 6.05, cam: (s, u) => { s.p.set(-0.55, 1.45, H.z + lerp(1.7, 1.55, u)); s.l.set(0.3, 1.22, H.z - 0.6); s.fov = 48; s.roll = 4; } },
    ];
    hero.play('point', { fade: 0 });
    this.solo(A);
    w.bg(1, [0.07, 0.24, 0.19], [0.95, 0.97, 0.9]);
    w.onBanner({ kind: 'problem', no: L('Bài 1', 'Problem 1'), text: L('Cho điểm P chuyển động trên đường tròn tâm O, bán kính R.', 'Point P moves on a circle with centre O and radius R.') });
    this.at(0.02, () => snd.whoosh(1.4));
    this.at(0.34, () => { hero.setFace('angry'); w.dir.punch(0.13); w.zoom(0.12); snd.glint(); fx.flare(rel(hero, 0.075, 0.02, 0.12), 0.075, [1, 0.9, 0.5]); });
    this.at(0.8, () => { this.solo(null); w.bg(0); hero.play('cast', { fade: 0 }); hero.setFace('shout', true); compass.visible = true; compass.rotation.y = 0; snd.whoosh(0.6); foe.setFace('shock', true); foe.play('hurt1', { fade: 0 }); });
    this.at(1.2, () => {
      snd.needle();
      w.hitstop(7);
      w.dir.shake(0.42);
      w.lines(0.8, [1, 1, 1], 0.4);
      w.zoom(0.16);
      fx.crack(O, 1.7, 8);
      fx.ring(O, 3.2, 0.45);
      fx.smoke(O, 20, { ring: true, spread: 5.4, size: 0.42, up: 0.9 });
      fx.cubesBurst(O, 34, 6.5);
      fx.cubesBurst(V(0.6, 3.9, O.z), 16, 2.6, [[0.9, 0.88, 0.84]]);
      fx.text('THUD!', { at: V(1.35, 1.35, 0.1), size: 0.52, tilt: 0.16, yaw: -0.25, grow: -0.25, life: 0.62 });
      room.fur.blast(O, 4.6, 4.4, rng);
    });
    this.at(1.78, () => { w.onBanner(null); snd.spin(1.7); });
    this.at(1.9, () => {
      room.lamps.visible = false;
      foe.play('panic', { fade: 0 });
      const lab = (s: string, x: number, z: number, size: number) => fx.text(s, { at: V(x, 0.35, z), size, tilt: 0, yaw: 0, calm: true, life: 1.62, a: [.09, .23, .25], b: [.98, .94, .81] });
      lab('O', O.x + 0.34, O.z + 0.48, 0.49);
      fx.text('P', { at: V(), size: 0.68, tilt: 0, yaw: 0, calm: true, life: 3.02,
        a: [.72, .21, .16], b: [.98, .94, .81], follow: (o) => { const d = tmp.copy(foe.pos).sub(O).setY(0).normalize(); o.copy(foe.pos).addScaledVector(d, 0.48).setY(1.42); } });
      snd.ruler(.35);
    });
    this.at(2.09, () => snd.ruler(.45));
    this.at(2.22, () => snd.ruler(.55));
    this.at(2.35, () => snd.ruler(.7));
    this.at(2.52, () => w.onBanner({ kind: 'problem', no: L('Bước 02', 'Step 02'), text: L('Trải lớp học ra. P vẫn bị khóa trên đường tròn.', 'Unfold the classroom. P is still bound to the circle.') }));
    this.at(3.55, () => { room.lamps.visible = true; w.onBanner(null); foe.setFace('shout', true); w.lines(0.9, [1, 0.98, 0.9], 0.3); snd.whoosh(0.8); });
    this.at(3.85, () => { w.lines(0.8, [1, 0.98, 0.9], 0.32); snd.whoosh(1); });
    this.at(4.2, () => { hero.play('shoulder', { fade: 0 }); hero.setFace('calm', true); snd.setMood('silent'); snd.clock(); w.pipe.p.uDesat.value = 0.55; w.onBanner({ kind: 'say', who: A.def.name, text: L('Vậy, điểm P phải dừng lại.', 'Therefore, point P must stop.') }); });
    this.at(4.62, () => snd.suck(0.34));
    this.at(4.72, () => { w.onBanner(null); snd.ruler(.75); });
    this.at(4.95, () => {
      w.pipe.p.uDesat.value = 0;
      w.onBanner(null);
      foe.play('launch', { fade: 0 });
      foe.setFace('pain', true);
      snd.setMood('off');
      snd.boom();
      w.impact([2, 1, 2], V(foe.pos.x, 1.1, foe.pos.z));
      w.slow(0.32, 0.62);
      w.dir.shake(0.7);
      w.zoom(0.3);
      fx.smoke(O, 24, { ring: true, spread: 1.2, size: 0.52, up: 3.6, life: 1.4 });
      for (let i = 0; i < 9; i++) fx.smoke(V(O.x + Math.cos((i / 9) * TAU) * R, 0, O.z + Math.sin((i / 9) * TAU) * R), 4, { spread: 1.4, size: 0.44, up: 3, life: 1.2 });
      fx.cubesBurst(O, 70, 9, undefined, 0.17);
      fx.ring(O, 4.6, 0.6);
      fx.exams(V(0, 1, O.z), 24, 5);
      fx.streaks(V(foe.pos.x, 1.1, foe.pos.z), 34, 12);
      fx.crack(O, 2.6, 6);
      fx.text('KRAKOOOM!', { at: V(0.95, 2.1, 1.15), size: 0.66, a: INK_RED[0], b: INK_RED[1], tilt: 0.13, yaw: 0.3, grow: 0.35, life: 1.05 });
      room.fur.blast(O, 8, 6, rng);
      compass.visible = false;
    });
    this.at(6.05, () => { hero.place(H.x, H.z, -0.85); hero.play('shoulder', { fade: 0 }); hero.setFace('smug', true); });
    this.at(6.28, () => { foe.play('down', { fade: 0 }); foe.place(1.35, -0.4, 1.1); fx.smoke(V(1.35, 0, -0.4), 10, { spread: 2.2, size: 0.3 }); snd.ruler(0.5); });
    this.at(6.5, () => { w.onBanner({ kind: 'qed' }); snd.stamp(); w.dir.shake(0.13); w.hitstop(3); });
    this.at(0.01, () => w.domains.set('geometry', V(0, 0, 0)));
    this.at(0.8, () => w.domains.set(null));
    this.at(4.95, () => { w.setProofStage(false); w.domains.set('geometry', O); });
    this.at(6.05, () => w.domains.set(null));
    this.insert(4.93, () => new Flurry(w, A, D));
    this.begin();
  }
  protected tick(t: number, dt: number) {
    const { compass, fx } = this.w;
    const { O } = this;
    const foe = this.D.c;
    const R = COMPASS.r;
    const active = t >= 1.9 && t < 5.08;
    if (active !== this.proofOn) {
      this.proofOn = active;
      this.w.setProofStage(active);
    }
    if (active) {
      const net = this.w.getProofNet(R);
      net.group.position.copy(O);
      net.set(t, this.th - Math.PI / 2, R);
    }
    if (t < 1.2) compass.position.set(O.x, lerp(9.5, 0, ease.inCubic(clamp((t - 0.82) / 0.38))), O.z);
    else compass.position.set(O.x, 0, O.z);
    if (t >= 1.9 && t < 4.95) {
      const base = clamp((t - 1.95) / 1.42) * TAU;
      const a = t < 3.55 ? base : TAU + (t - 3.55) * 3.4;
      compass.rotation.y = a;
      const lead = a + 0.46;
      this.th = lead + Math.PI / 2;
      foe.root.position.set(O.x + Math.cos(lead) * R, 0, O.z - Math.sin(lead) * R);
      foe.yaw = lead + Math.PI;
      this.trail += dt;
      if (this.trail > 0.075 && t > 3.4) {
        this.trail = 0;
        fx.smoke(tmp.copy(foe.pos), 2, { size: 0.2, spread: 0.8, up: 0.8, life: 0.5 });
      }
    }
    if (t >= 4.95 && t < 6.28) {
      const k = clamp((t - 4.95) / 1.25);
      foe.root.position.set(lerp(foe.root.position.x, 1.35, 0.05), 0.5 + Math.sin(k * Math.PI) * 2.3, lerp(foe.root.position.z, -0.4, 0.05));
      foe.root.rotation.set(-k * 5.2, foe.yaw, 0);
    }
  }
}

/* ================================================================== */
/* VĂN: "Tiết 5, sau bữa trưa" (kế thừa bản gốc)                        */
/* ================================================================== */

/** Câu văn (Natsume Sōseki, hết bản quyền) chảy khỏi sách thành dải giấy dọc. */
function makeRibbons() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fbf8ea';
  g.fillRect(0, 0, 128, 1024);
  g.strokeStyle = '#d2553f';
  g.lineWidth = 3;
  for (let i = 0; i <= 13; i++) {
    g.beginPath();
    g.moveTo(24, 8 + i * 77);
    g.lineTo(104, 8 + i * 77);
    g.stroke();
  }
  g.strokeRect(24, 8, 80, 1002);
  g.fillStyle = '#19141d';
  g.font = '62px "Yusei Magic"';
  [...'IAMACATNONAME'].slice(0, 13).forEach((s, i) => g.fillText(s, 33, 68 + i * 77));
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.NoColorSpace;
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(0.2, 1.6, 1, 24);
  const list: { u: { value: number }; m: THREE.Mesh }[] = [];
  for (let i = 0; i < 7; i++) {
    const u = { value: 0 };
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...G, map: { value: map }, uK: u, uS: { value: i * 1.7 } }, side: THREE.DoubleSide,
      vertexShader: `${GLSL_COMMON} uniform float uK; uniform float uS; varying vec2 vUv; varying float vZ; varying float vL; void main(){ vUv=vec2(uv.x,uv.y);
        float s=uK*3.4-(1.-uv.y)*1.5; float y=sin(s*2.1+uS)*.16+sin(s*4.3+uS*2.)*.05; float z=cos(s*1.7+uS)*.3; vec3 p=vec3(s,y+position.x*1.1,z+position.x*.35);
        vL=cos(s*2.1+uS); vec4 mv=modelViewMatrix*vec4(p,1.); vZ=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `${GLSL_COMMON} uniform sampler2D map; uniform float uK; varying vec2 vUv; varying float vZ; varying float vL; layout(location=1) out highp vec4 gAux;
        void main(){ if((1.-vUv.y)*1.5>uK*3.4) discard; vec3 c=texture2D(map,vUv).rgb; c*=mix(vec3(.78,.70,.86),vec3(1.),step(-.1,vL)); if(vUv.x<.05||vUv.x>.95) c=INKC; if(uInk>.5) c=vec3(step(.5,c.r)); gl_FragColor=vec4(c,1.); gAux=vec4(0.,0.,vZ,1.); }`,
    }));
    m.frustumCulled = false;
    group.add(m);
    list.push({ u, m });
  }
  group.visible = false;
  return { group, list };
}
let ribbons: ReturnType<typeof makeRibbons> | null = null;

class LitUlt extends Ult {
  readonly dur = 8.5;
  private r = 0.01;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D);
    const { fx, snd, room, bubble, pen } = w;
    const hero = A.c;
    const foe = D.c;
    if (!ribbons) {
      ribbons = makeRibbons();
      w.scene.add(ribbons.group);
    }
    const rib = ribbons;
    const H = V(-2.95, 0, -0.35);
    const F = V(0.6, 0, -0.35);
    const C = V(0, 1.8, -0.35);
    const BR = 2.7;
    hero.place(H.x, H.z, Math.PI / 2);
    foe.place(F.x, F.z, -Math.PI / 2);
    arm(A, false);
    A.a.book!.visible = true;
    w.setBoard('lit');
    w.writeP = 0.85;
    rib.group.position.set(H.x + 0.38, 1.2, H.z);
    rib.group.visible = true;
    this.shots = [
      { t: 0, cam: (s, u) => { s.p.set(lerp(-1.0, -1.28, ease.outCubic(u)), 1.15, 0.56); s.l.set(-2.9, 1.34, -0.38); s.fov = 40; s.roll = 2; } },
      { t: 1.15, cam: (s, _u, t) => { s.p.set(F.x - 0.2, 1.5 - sstep(1.4, 2.4, t) * 0.14, F.z); s.l.set(H.x, 1.3 + Math.sin(t * 3.2) * 0.05, H.z + Math.sin(t * 2.3) * 0.08); s.fov = 42; s.roll = Math.sin(t * 2.6) * 5; } },
      { t: 2.5, cam: (s, u) => { foe.head(tmp); s.p.set(lerp(-0.78, -0.92, u), tmp.y + 0.02, 1.0); s.l.set(0.34, tmp.y - 0.05, -0.36); s.fov = 40; s.roll = -2; } },
      { t: 4.15, cam: (s, u) => { s.p.set(lerp(5.2, 5.7, u), lerp(2.7, 3.1, u), -5.6); s.l.set(-0.35, 1.25, 0.5); s.fov = 60; s.roll = 0; } },
      { t: 5.35, cam: (s, u) => { s.p.set(BR + 0.2, C.y + 0.05, C.z + lerp(0.86, 0.8, u)); s.l.set(BR + 0.06, C.y, C.z); s.fov = 34; s.roll = 0; } },
      { t: 6.25, cam: (s, u) => { s.p.set(-4.9, lerp(0.55, 0.8, u), lerp(4.4, 4.7, u)); s.l.set(0.35, 1.55, -0.2); s.fov = 62; s.roll = -6; } },
      { t: 7.35, cam: (s, u) => { s.p.set(0.5, 1.6, lerp(4.3, 4.15, u)); s.l.set(0.4, 1.7, 7.4); s.fov = 46; s.roll = 0; } },
    ];
    hero.play('read', { fade: 0 });
    hero.setFace('calm', true);
    foe.play('guard', { fade: 0 });
    foe.setFace('angry', true);
    this.at(0.02, () => { snd.drone(2.5); w.onBanner({ kind: 'problem', no: L('Tiết 5', 'Period 5'), text: L('Cả lớp mở trang 128. Đọc to, đều giọng, không cảm xúc.', 'Open page 128. Read aloud, evenly, without emotion.') }); });
    this.at(1.15, () => w.onBanner(null));
    this.at(2.42, () => { rib.group.visible = false; });
    this.at(2.5, () => { foe.play('nod', { fade: 0 }); foe.setFace('sleep', true); bubble.mesh.visible = true; bubble.alpha.value = 1; bubble.wobble.value = 0.012; snd.snore(); });
    this.at(2.72, () => snd.inflate(1.2));
    this.at(3.2, () => { snd.inflate(1.05); snd.snore(); });
    this.at(3.66, () => { snd.inflate(0.85); fx.text('PUFF...', { at: V(-0.02, 1.8, 0.3), size: 0.13, a: INK_BLUE[0], b: INK_BLUE[1], tilt: 0.14, yaw: -0.1, calm: true, life: 0.5 }); });
    [2.75, 3.1, 3.45].forEach((t, i) => this.at(t, () => fx.text('Z', { at: foe.head(V()).add(V(0.05 + i * 0.13, 0.16 + i * 0.13, 0.05)), size: 0.13 + i * 0.05, a: INK_WHITE[0], b: INK_WHITE[1], tilt: 0.2, yaw: 0, calm: true, life: 0.95, rise: 0.24 })));
    this.at(4.15, () => { foe.play('float', { fade: 0 }); hero.place(-5.4, -1.8, Math.PI / 2); hero.play('read', { fade: 0 }); snd.setMood('silent'); snd.inflate(0.5); });
    this.at(4.62, () => { snd.inflate(0.42); snd.chair(); });
    this.at(4.8, () => fx.text('......', { at: V(0.4, 2.7, -1.4), size: 0.62, a: INK_WHITE[0], b: INK_WHITE[1], tilt: 0, yaw: 0, calm: true, life: 0.62 }));
    this.at(5.35, () => { pen.visible = true; snd.clock(); w.onBanner({ kind: 'problem', no: L('Câu 1', 'Question 1'), text: L('Khi viết đoạn này, tác giả đang nghĩ gì? (10 điểm)', 'What was the author thinking when writing this? (10 points)') }); });
    this.at(5.7, () => snd.clock());
    this.at(5.92, () => snd.suck(0.32));
    this.at(6.25, () => {
      pen.visible = false;
      bubble.mesh.visible = false;
      w.onBanner(null);
      snd.setMood('off');
      snd.pop();
      w.impact([1, 2, 1], C);
      w.slow(0.3, 0.6);
      w.dir.shake(0.75);
      w.zoom(0.34);
      foe.play('launch', { fade: 0 });
      foe.setFace('shock', true);
      foe.place(0, C.z, Math.PI, 1);
      fx.smoke(C, 30, { spread: 6.5, size: 0.62, up: 2.4, tone: 1, life: 1.3 });
      fx.smoke(V(0, 0, C.z), 24, { ring: true, spread: 7.5, size: 0.5, up: 0.7, tone: 1, life: 1.2 });
      fx.ring(V(0, 0.03, C.z), 6, 0.6, [0.9, 0.98, 1]);
      fx.ring(C, 3.6, 0.42, [1, 1, 1], false);
      fx.cubesBurst(C, 62, 9, [[0.8, 0.95, 1], [1, 1, 1], [0.66, 0.86, 1]], 0.13);
      fx.exams(C, 60, 7.5);
      fx.streaks(C, 44, 15, [[1, 1, 1], [0.62, 0.88, 1], [0.08, 0.05, 0.1]]);
      fx.text('POP!', { at: V(-0.7, 2.2, 1.1), size: 1.15, a: INK_PINK[0], b: INK_PINK[1], tilt: 0.16, yaw: 0.28, grow: 0.2, life: 1.0 });
      room.fur.squeeze = 0;
      room.fur.snap('arena');
      room.fur.blast(C, 8, 7, rng);
    });
    this.at(7.2, () => { snd.heavy(); w.dir.shake(0.3); fx.smoke(V(0.25, 1.1, 7), 8, { spread: 2.6, size: 0.2, tone: 1, life: 0.5 }); fx.cubesBurst(V(0.25, 1.6, 6.9), 14, 3); });
    this.at(7.35, () => { foe.play('wall', { fade: 0 }); foe.place(0.25, 7.05, Math.PI, 0.75); foe.setFace('sleep', true); });
    this.at(7.62, () => { w.onBanner({ kind: 'grade', q: L('Khi viết đoạn này, tác giả đang nghĩ gì?', 'What was the author thinking?'), a: L('Hạn nộp bài.', 'The deadline.'), score: '0' }); snd.stamp(); w.dir.shake(0.08); });
    this.at(0.01, () => w.domains.set('literature', V(0, 0, 0)));
    this.at(7.34, () => w.domains.set(null));
    this.insert(6.23, () => new Flurry(w, A, D));
    this.begin();
  }
  protected tick(t: number) {
    const { pipe, bubble, pen, room } = this.w;
    const hero = this.A.c;
    const foe = this.D.c;
    const p = pipe.p;
    ribbons!.list.forEach((r, i) => {
      r.u.value = Math.max(0, (t - 0.12 - i * 0.2) * 0.72);
      r.m.position.set(0, (i % 3) * 0.16 - 0.1, ((i * 2) % 5) * 0.13 - 0.26);
    });
    const key: [number, number][] = [[1.15, 0.08], [1.42, 0.62], [1.62, 0.3], [1.92, 0.78], [2.1, 0.46], [2.44, 1.04], [2.5, 1.04], [2.68, 0]];
    let lid = 0;
    if (t >= 1.15 && t < 2.68) {
      let i = 0;
      while (i < key.length - 2 && t >= key[i + 1][0]) i++;
      lid = lerp(key[i][1], key[i + 1][1], ease.inOut(clamp((t - key[i][0]) / (key[i + 1][0] - key[i][0]))));
    }
    p.uLid.value = lid;
    if (t > 1.15 && t < 2.5) {
      p.uZoom.value = 0.05 + lid * 0.05;
      p.uSplit.value = 0.012 + lid * 0.02;
      p.uCtr.value.set(0.5, 0.5);
    }
    if (t >= 2.5 && t < 6.25) {
      if (t < 4.15) {
        const c = (t - 2.6) / 0.47;
        const n = Math.max(0, Math.floor(c));
        const f = clamp(c - n);
        const lo = [0.012, 0.035, 0.075, 0.12][Math.min(3, n)];
        const hi = [0.06, 0.12, 0.2, 0.36][Math.min(3, n)];
        this.r = c < 0 ? 0.01 : f < 0.62 ? lerp(lo, hi, ease.outCubic(f / 0.62)) : lerp(hi, [0.035, 0.075, 0.12, 0.4][Math.min(3, n)], ease.inOut((f - 0.62) / 0.38));
        const q = foe.bones.head.getWorldQuaternion(new THREE.Quaternion());
        foe.bone('head', tmp);
        const fw = tmp2.set(0, -0.35, -1).applyQuaternion(q).normalize();
        bubble.mesh.position.copy(tmp).add(V(0, 0.045, 0).applyQuaternion(q)).addScaledVector(fw, 0.1 + this.r * 0.96);
      } else {
        const k = ease.inOut(clamp((t - 4.15) / 0.95));
        this.r = lerp(0.4, 2.7, k);
        bubble.mesh.position.set(lerp(0.2, 0, k), 1.8, -0.35);
        foe.root.position.set(lerp(0.6, 0.1, k), lerp(0, 0.38, k), -0.35);
        room.fur.squeeze = ease.outCubic(clamp((t - 4.4) / 0.7));
        hero.root.position.x = -5.4;
      }
      bubble.mesh.scale.setScalar(this.r * (1 + Math.sin(t * 5) * 0.012) * (t > 6.1 ? 1 - (t - 6.1) * 0.3 : 1));
      bubble.wobble.value = t > 6.02 ? 0.03 : 0.012;
    }
    if (t >= 5.35 && t < 6.25) {
      const k = ease.outExpo(clamp((t - 5.35) / 0.42));
      pen.position.set(2.7 + lerp(0.62, 0.05, k) - (t > 6.1 ? (t - 6.1) * 0.55 : 0), 1.8, -0.35);
      pen.rotation.set(0, 0, 0.12);
    }
    if (t >= 6.25 && t < 7.2) {
      const k = ease.outCubic(clamp((t - 6.25) / 0.85));
      foe.root.position.set(lerp(0, 0.25, k), lerp(1, 0.85, k) + Math.sin(k * Math.PI) * 0.8, lerp(-0.35, 6.7, k));
      foe.root.rotation.set(-k * 6.28, Math.PI, 0);
    }
  }
}

/* ================================================================== */
/* THỂ DỤC: "Bóng ném xuyên khí quyển"                                  */
/* ================================================================== */

class PeUlt extends Ult {
  readonly dur = 8.2;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D);
    const { fx, snd, ball } = w;
    const hero = A.c;
    const foe = D.c;
    hero.place(0, 1.9, Math.PI);
    foe.place(0, -2.2, 0);
    const SKY = V(0, 28, -8);
    this.shots = [
      { t: 0, cam: (s, u) => near(s, hero, lerp(0.92, 0.76, ease.outCubic(u)), -0.4, -0.02, 0, 32, lerp(8, 4, u)) },
      { t: 0.95, cam: (s, u) => { s.p.set(1.9, 0.34, 4.6); s.l.set(0, lerp(1.1, 3.1, ease.inCubic(u)), 1.2); s.fov = 58; s.roll = 7; } },
      { t: 1.8, cam: (s, u) => { s.p.set(lerp(-7, -5, u), lerp(5, 9, u), lerp(24, 22, u)); s.l.set(0, lerp(10, 21, ease.outCubic(u)), -18); s.fov = 54; s.roll = -4; } },
      { t: 2.75, cam: (s, u) => { s.p.set(lerp(-1.9, -1.5, u), 26.9, lerp(-4.9, -5.3, u)); s.l.set(0.15, 28.75, -8.2); s.fov = 50; s.roll = lerp(-12, -7, u); } },
      { t: 3.95, cam: (s, u) => { s.p.set(0.95, lerp(28.4, 28.0, u), -5.1); s.l.set(0, 28.6, -8); s.fov = 56; s.roll = 9; } },
      { t: 4.5, cam: (s, _u, t) => { const y = this.ballY(t); s.p.set(3.2, y - 2.8, -7.4); s.l.set(0, y + 0.7, -18); s.fov = 50; s.roll = -12; } },
      { t: 5.15, cam: (s, u) => { s.p.set(lerp(9, 10, u), 3.2, lerp(20, 21.5, u)); s.l.set(-1, 9.5, -18); s.fov = 58; s.roll = 5; } },
      { t: 6.0, cam: (s, u) => near(s, foe, lerp(1.0, 0.86, u), 1.0, -0.03, -0.01, 32, -7) },
      { t: 6.95, cam: (s, u) => { s.p.set(lerp(1.9, 1.7, u), 0.9, 1.1); s.l.set(-0.35, 0.75, -2.2); s.fov = 46; s.roll = 3; } },
    ];
    // 1 · Còi
    hero.play('whistle', { fade: 0, restart: true });
    hero.setFace('calm', true);
    this.solo(A);
    w.bg(1, dark(A.def.rgb, 0.2), [1, 0.62, 0.2]);
    this.cut(true);
    this.at(0.4, () => { snd.whistle(0.5); w.flash(0.7); w.dir.punch(0.12); w.zoom(0.14); fx.text('TWEEEET!', { at: hero.head(V()).add(V(0.05, 0.26, -0.35)), size: 0.17, a: INK_YELLOW[0], b: INK_YELLOW[1], yaw: 0, life: 0.5, grow: 0.3 }); });
    // 2 · Bật nhảy xuyên trần
    this.at(0.95, () => { this.solo(null); w.bg(0); w.onBanner(null); hero.play('spikeW', { fade: 0, restart: true }); hero.setFace('shout', true); ball.visible = true; ball.scale.setScalar(0.5); snd.dash(); fx.smoke(V(0, 0, 1.9), 12, { ring: true, spread: 6.4, size: 0.24, life: 0.6 }); fx.ring(V(0, 0, 1.9), 3, 0.4); fx.crack(V(0, 0, 1.9), 1.4, 3); foe.play('guard', { fade: 0 }); foe.setFace('shock', true); });
    this.at(1.55, () => { snd.crash(); w.dir.shake(0.5); w.lines(0.8); fx.cubesBurst(V(0, 4, 1.5), 46, 6, [[0.9, 0.88, 0.84], [0.8, 0.76, 0.7]], 0.2); fx.smoke(V(0, 3.9, 1.5), 14, { spread: 4, size: 0.5, up: -0.6 }); });
    // 3 · Ngoài trời
    this.at(1.8, () => { fx.clear(); w.setExterior(true); fx.smoke(V(0, 14, -18), 22, { spread: 7, size: 1.9, up: 5, life: 1.6 }); fx.cubesBurst(V(0, 14, -18), 50, 13, undefined, 0.5); snd.boom(); w.dir.shake(0.6); ball.scale.setScalar(3.4); });
    this.at(2.75, () => { fx.clear(); hero.place(SKY.x, SKY.z, 0.25, 27.4); hero.play('spikeW', { fade: 0, restart: true }); hero.setFace('angry', true); ball.scale.setScalar(0.9); snd.setMood('silent'); w.pipe.p.uDesat.value = 0.15; w.onBanner({ kind: 'problem', no: L('Kiểm tra thể lực', 'Fitness test'), text: L('Nội dung: đỡ bóng. Khoảng cách: 28 mét, theo phương thẳng đứng.', 'Event: receiving. Distance: 28 metres, vertically.') }); });
    this.at(3.72, () => snd.suck(0.24));
    // 4 · Đập
    this.at(3.95, () => {
      w.onBanner(null);
      w.pipe.p.uDesat.value = 0;
      snd.setMood('off');
      hero.play('spike', { fade: 0, restart: true, speed: 3 });
      hero.setFace('shout', true);
      const p = ball.position.clone();
      w.impact([1, 2, 1], p);
      snd.punch(1.5);
      snd.boom();
      w.dir.shake(0.6);
      w.zoom(0.3);
      w.slow(0.35, 0.3);
      fx.burst(p, 1.6, [1, 0.5, 0.16], 0.26);
      fx.ring(p, 3.4, 0.4, [1, 1, 1], false);
      fx.streaks(p, 40, 16, [[1, 1, 1], [1, 0.6, 0.2], [0.08, 0.05, 0.1]]);
      fx.text('SNAP!', { at: p.clone().add(V(-0.5, 0.9, 0.6)), size: 0.42, a: INK_YELLOW[0], b: INK_YELLOW[1], life: 0.5, grow: 0.3 });
    });
    this.at(4.5, () => { fx.clear(); hero.root.visible = false; ball.scale.setScalar(4.4); snd.snipe(); w.lines(0.9, [1, 0.9, 0.7], 0.24); });
    this.at(4.85, () => w.lines(0.95, [1, 0.8, 0.5], 0.2));
    // 5 · Trúng trường
    this.at(5.15, () => {
      ball.visible = false;
      snd.boom();
      snd.crash();
      w.impact([2, 1, 2], V(0, 13, -18));
      w.dir.shake(0.9);
      fx.smoke(V(0, 14, -17), 30, { spread: 17, size: 4.4, up: 11, life: 2, col: [1, 0.8, 0.6] });
      fx.smoke(V(0, 1, -12), 26, { ring: true, spread: 24, size: 2.8, up: 2, life: 1.6 });
      fx.cubesBurst(V(0, 14, -17), 100, 17, undefined, 0.8);
      fx.ring(V(0, 0.1, -10), 22, 0.7);
      fx.text('KRAKAKOOOM!', { at: V(1, 7.4, 3), size: 3.4, a: INK_RED[0], b: INK_RED[1], tilt: 0.14, yaw: 0.2, grow: 0.3, life: 0.84 });
    });
    // 6 · Giữa mặt
    this.at(6.0, () => {
      fx.clear();
      w.setExterior(false);
      hero.root.visible = false;
      foe.place(0, -2.2, 0);
      foe.play('stand', { fade: 0, restart: true });
      foe.setFace('pain', true);
      arm(D, false);
      if (w.teacherOn) w.teacher.root.visible = false;
      ball.visible = true;
      w.bg(2, [0.98, 0.94, 0.84], [0.96, 0.5, 0.14]);
      w.slow(0.16, 0.7);
      snd.slap();
      fx.text('SQUISH!', { at: rel(foe, 0.1, 0.22, 0.1), size: 0.075, a: INK_WHITE[0], b: INK_PINK[1], yaw: 0, life: 0.2 });
    });
    this.at(6.13, () => { w.impact([2, 1], foe.head(V())); snd.punch(1.6); w.dir.shake(0.4); });
    // 7 · Chấm điểm
    this.at(6.95, () => {
      w.bg(0);
      this.solo(null);
      foe.bones.head.scale.setScalar(1);
      foe.place(0, -2.4, 0.4);
      foe.play('down', { fade: 0 });
      foe.setFace('sleep', true);
      hero.root.visible = true;
      hero.place(-1.7, -1.6, 1.1);
      hero.play('cheer', { fade: 0, restart: true });
      hero.setFace('joy', true);
      fx.smoke(V(0, 0, -2.6), 10, { ring: true, spread: 5.4, size: 0.24, life: 0.6 });
      fx.crack(V(0, 0, -2.3), 1.7, 4);
      ball.scale.setScalar(0.34);
      snd.thud(1.2);
      w.dir.shake(0.3);
    });
    this.at(7.25, () => { w.onBanner({ kind: 'grade', q: L('Kỹ thuật đỡ bóng', 'Receiving technique'), a: L('Bằng mặt.', 'With the face.'), score: '0' }); snd.stamp(); });
    this.at(7.3, () => snd.bounce());
    this.at(7.62, () => snd.bounce());
    this.at(0.01, () => w.domains.set('pe', V(0, 0, 0)));
    this.at(0.95, () => w.domains.set(null));
    this.at(6.0, () => w.domains.set('pe', V(0, 0, 0)));
    this.at(6.95, () => w.domains.set(null));
    this.insert(5.98, () => new Flurry(w, A, D));
    this.begin();
  }
  private ballY(t: number) {
    return lerp(46, 14, Math.pow(seg(t, 4.5, 5.15), 1.6));
  }
  protected tick(t: number, dt: number) {
    const { ball, fx } = this.w;
    const hero = this.A.c;
    const foe = this.D.c;
    ball.rotation.x += dt * 9;
    ball.rotation.z += dt * 5;
    if (t >= 0.95 && t < 1.8) {
      const k = ease.inCubic(seg(t, 1.05, 1.62));
      hero.root.position.y = k * 5;
      ball.position.set(0.1, 2.2 + k * 6, 1.55);
    } else if (t >= 1.8 && t < 2.75) {
      const k = ease.outCubic(seg(t, 1.8, 2.7));
      ball.position.set(0, lerp(14, 27, k), -18);
      hero.root.position.set(-0.8, lerp(12, 24, k), -17.4);
    } else if (t >= 2.75 && t < 3.95) {
      const k = seg(t, 2.75, 3.95);
      hero.root.position.y = 27.4 + Math.sin(k * Math.PI) * 0.22;
      ball.position.set(-0.12, 29.75 - k * 0.22, -8.35);
      if (Math.floor(t * 14) !== Math.floor((t - dt) * 14)) fx.streaks(V(rng.range(-2, 2), 26, rng.range(-10, -7)), 2, 5, [[1, 1, 1]], V(0, 1, 0));
    } else if (t >= 3.95 && t < 4.5) {
      const k = ease.inCubic(seg(t, 3.98, 4.5));
      ball.position.set(-0.12, 29.4 - k * 14, -8.6 - k * 3);
      ball.scale.set(0.9 * (1 - k * 0.2), 0.9 * (1 + k * 0.7), 0.9 * (1 - k * 0.2));
    } else if (t >= 4.5 && t < 5.15) {
      ball.position.set(0, this.ballY(t), -18);
      fx.smoke(tmp.copy(ball.position).setY(ball.position.y + 1.6), 1, { spread: 0.8, size: 1.5, up: 1, col: [1, 0.6, 0.26], life: 0.7 });
      fx.streaks(tmp.copy(ball.position).setY(ball.position.y + 1), 4, 26, [[1, 0.92, 0.5], [1, 0.5, 0.2], [1, 1, 1]], V(0, 1, 0));
    }
    if (t >= 5.15 && t < 6) {
      const k = t - 5.15;
      this.w.school.building.scale.set(1 + Math.exp(-k * 5) * Math.cos(k * 22) * 0.14, 1 - Math.exp(-k * 5) * Math.cos(k * 22) * 0.34, 1);
    } else if (t >= 6 && t < 6.95) {
      const k = seg(t, 6, 6.14);
      foe.head(tmp);
      const d = lerp(0.5, 0.2, ease.outCubic(k));
      ball.position.set(tmp.x + Math.sin(foe.yaw) * d, tmp.y - 0.045, tmp.z + Math.cos(foe.yaw) * d);
      ball.scale.set(0.27, 0.27, lerp(0.27, 0.17, k));
      ball.rotation.set(0, foe.yaw, t * 0.4);
      foe.bones.head.scale.set(1 + k * 0.1, 1 + k * 0.06, 1 - k * 0.3);
    } else if (t >= 6.95) {
      const b = t - 6.95;
      const y = Math.abs(Math.cos(b * 4.9)) * Math.max(0, 1.2 - b * 0.9);
      ball.position.set(0.1 + b * 0.16, 0.42 + y, -2.3 + b * 0.1);
    }
  }
}

/* ================================================================== */
/* HOÁ: "Không đọc nội quy phòng thí nghiệm"                            */
/* ================================================================== */

let bomb: THREE.Group | null = null;
class ChemUlt extends Ult {
  readonly dur = 8.4;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D);
    const { fx, snd } = w;
    const hero = A.c;
    const foe = D.c;
    bomb ??= makeFlask([1, 0.3, 0.55]);
    const B = bomb;
    w.scene.add(B);
    B.visible = false;
    hero.place(-1.6, 0.6, Math.PI / 2);
    foe.place(1.5, -0.4, -Math.PI / 2);
    const cols: RGB[] = [[0.4, 1, 0.5], [1, 0.45, 0.8], [0.45, 0.8, 1], [1, 0.85, 0.35]];
    this.shots = [
      { t: 0, cam: (s, u) => near(s, hero, lerp(0.9, 0.74, ease.outCubic(u)), 0.35, -0.04, 0.02, 32, lerp(-10, -5, u)) },
      { t: 1.0, cam: (s, u) => near(s, hero, lerp(2.15, 1.75, u), 0.16, -0.12, -0.24, 40, 4) },
      { t: 2.7, cam: (s, u) => { s.p.set(lerp(0.4, 0.55, u), 0.3, lerp(1.15, 1.0, u)); s.l.set(1.2, 0.5, -0.4); s.fov = 48; s.roll = -3; } },
      { t: 3.95, cam: (s, u) => near(s, foe, lerp(0.86, 0.74, u), 0.2, 0, 0, 34, 6) },
      { t: 4.35, cam: (s, u) => { s.p.set(0, lerp(4, 5.4, u), lerp(38, 43, u)); s.l.set(0, lerp(15, 18.5, u), -18); s.fov = 56; s.roll = 0; } },
      { t: 6.0, cam: (s, u) => { s.p.set(0, 1.32, lerp(3.5, 3.2, u)); s.l.set(0, 1.12, 0); s.fov = 42; s.roll = 0; } },
    ];
    // 1 · Kính bảo hộ (đeo trên trán, tức là không đeo)
    hero.play('gPocket', { fade: 0, restart: true });
    hero.setFace('joy', true);
    this.solo(A);
    w.bg(1, [0.02, 0.12, 0.07], A.def.rgb);
    this.cut(true);
    this.at(0.4, () => { snd.glint(); w.dir.punch(0.12); fx.flare(rel(hero, 0.07, 0.12, 0.13), 0.09, [0.8, 1, 0.6]); });
    // 2 · Đổ
    this.at(1.0, () => { this.solo(null); w.bg(0); hero.play('pour', { fade: 0, restart: true }); hero.setFace('smug', true); snd.gulp(); w.onBanner({ kind: 'problem', no: L('Bước 1', 'Step 1'), text: L('Đọc kỹ nội quy phòng thí nghiệm.', 'Read the lab safety rules carefully.') }); });
    [1.2, 1.45, 1.7, 1.95, 2.2, 2.45].forEach((t, i) => this.at(t, () => { snd.fizz(); const p = hero.bone('haL', V()).add(V(0, 0.12, 0)); fx.smoke(p, 5, { spread: 0.9, size: 0.13, up: 1.6, col: cols[i % 4], life: 0.8 }); fx.flare(p, 0.18, cols[i % 4]); }));
    this.at(1.95, () => w.onBanner({ kind: 'problem', no: L('Bước 2', 'Step 2'), text: L('Bỏ qua bước 1.', 'Skip step 1.') }));
    // 3 · Im lặng
    this.at(2.7, () => { w.onBanner(null); fx.clear(); snd.setMood('silent'); B.visible = true; B.scale.setScalar(1.6); foe.play('stand', { fade: 0 }); foe.setFace('calm', true); snd.glass(0.4); });
    this.at(3.25, () => { fx.smoke(V(1.05, 0.34, -0.3), 1, { spread: 0.1, size: 0.09, up: 0.7, life: 0.6, tone: 1 }); snd.gulp(); fx.text('BLOOP!', { at: V(0.86, 0.62, -0.2), size: 0.13, a: INK_WHITE[0], b: INK_BLUE[1], life: 0.5, yaw: 0, calm: true }); });
    this.at(3.95, () => { this.solo(D); foe.setFace('shock', true); foe.play('panic', { fade: 0 }); w.bg(1, [1, 1, 1], [0.1, 0.06, 0.12]); snd.suck(0.4); fx.text('HUH?', { at: rel(foe, -0.24, 0.12, 0.05), size: 0.09, a: INK_WHITE[0], b: INK_PINK[1], life: 0.38, yaw: 0 }); });
    // 4 · Nhìn từ sân trường
    this.at(4.35, () => {
      w.bg(0);
      fx.clear();
      B.visible = false;
      w.setExterior(true);
      hero.root.visible = foe.root.visible = false;
      snd.setMood('off');
      snd.boom();
      snd.pop();
      w.flash(1);
      w.impact([1, 2, 1, 2], V(0, 10, -18));
      w.dir.shake(0.9);
      w.slow(0.5, 0.7);
      const F: RGB = [1, 0.74, 0.42];
      for (let i = 0; i < 8; i++) fx.smoke(V(0, 12 + i * 2.2, -14), 3, { spread: 2.6, size: 3.1, up: 1.4, life: 4, col: F });
      fx.smoke(V(0, 30, -14), 26, { ring: true, spread: 26, size: 5.2, up: 2.4, life: 4, col: [1, 0.82, 0.55] });
      fx.smoke(V(0, 33, -14), 14, { spread: 14, size: 6, up: 5, life: 4, col: [0.8, 1, 0.7] });
      fx.smoke(V(0, 1, -9), 22, { ring: true, spread: 26, size: 2.8, up: 1.4, life: 2.6 });
      fx.cubesBurst(V(0, 13, -16), 100, 20, undefined, 0.8);
      fx.ring(V(0, 0.1, -10), 26, 0.9, [1, 0.9, 0.6]);
      fx.text('KABOOOOM!', { at: V(0, 5.6, 8), size: 3.3, a: INK_YELLOW[0], b: INK_RED[1], tilt: 0.08, yaw: 0, grow: 0.25, life: 1.5 });
    });
    // 5 · Khói tan
    this.at(6.0, () => {
      fx.clear();
      w.setExterior(false);
      for (const [u, x, y] of [[A, -0.62, 0.16], [D, 0.62, -0.16]] as const) {
        u.a.extra.afro ??= makeAfro(u.c);
        u.a.extra.afro.visible = true;
        u.a.root.visible = true;
        u.c.place(x, 0, y);
        u.c.play('stand', { fade: 0, restart: true });
        u.c.setFace('calm', true);
        u.c.u.uDark.value = 0.66;
        arm(u, false);
      }
      snd.setMood('silent');
      fx.smoke(V(-2.2, 0.2, -1.4), 9, { spread: 1.4, size: 0.42, life: 1.3 });
      fx.smoke(V(2.2, 0.2, -1.4), 9, { spread: 1.4, size: 0.42, life: 1.3 });
      for (const x of [-0.62, 0.62]) fx.smoke(V(x, 1.9, -0.1), 3, { spread: 0.3, size: 0.13, up: 0.9, life: 1.3 });
      w.room.fur.blast(V(0, 0, 0), 6, 6, rng);
    });
    this.at(6.65, () => snd.clock());
    this.at(6.95, () => { foe.play('cough', { fade: 0.05, restart: true }); snd.slap(); fx.smoke(foe.head(V()).add(V(0, -0.05, 0.25)), 4, { spread: 0.8, size: 0.12, up: 0.6, life: 0.7 }); });
    this.at(7.35, () => { foe.play('down', { fade: 0.08 }); foe.setFace('sleep', true); snd.thud(0.8); hero.play('cheer', { fade: 0.08, restart: true }); hero.setFace('joy', true); });
    this.at(7.5, () => { w.onBanner({ kind: 'grade', q: L('Kết quả thí nghiệm', 'Experiment result'), a: L('Có phản ứng.', 'It reacted.'), score: '0' }); snd.stamp(); w.dir.shake(0.1); });
    this.at(0.01, () => w.domains.set('chemistry', V(0, 0, 0)));
    this.at(4.33, () => w.domains.set(null));
    this.insert(4.3, () => new Flurry(w, A, D));
    this.begin();
    const end = this.onEnd;
    void end;
  }
  protected tick(t: number, dt: number) {
    const B = bomb!;
    if (t >= 2.7 && t < 3.95) {
      const k = seg(t, 2.7, 3.05);
      B.position.set(lerp(0.2, 1.05, ease.outCubic(k)), k < 1 ? Math.abs(Math.sin(k * 7)) * 0.12 * (1 - k) : 0, -0.3);
      B.rotation.set(0, 0, Math.sin(t * 22) * 0.12 * (1 - k * 0.6));
    }
    if (t >= 4.35 && t < 6) {
      const k = t - 4.35;
      this.w.school.building.scale.set(1 + Math.exp(-k * 4) * Math.cos(k * 20) * 0.12, 1 - Math.exp(-k * 4) * Math.cos(k * 20) * 0.3, 1);
      void dt;
    }
  }
}

/* ================================================================== */
/* KỶ LUẬT: "Mời phụ huynh"                                             */
/* ================================================================== */

let phone: THREE.Group | null = null;
class MomUlt extends Ult {
  readonly dur = 9.4;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D);
    const { fx, snd, mom, slipper, room } = w;
    const hero = A.c;
    const foe = D.c;
    phone ??= makePhone();
    const P = phone;
    hero.bones.haR.add(P);
    P.position.set(0.09, 0.0, -0.02);
    P.rotation.set(1.2, 0.2, 0);
    P.visible = true;
    arm(A, false);
    hero.place(-2.2, 1.4, Math.PI / 2 + 0.3);
    foe.place(0.3, -0.2, -Math.PI / 2);
    const g = mom.group;
    g.visible = false;
    const red = () => {
      G.uEnvLit.value.set(1.25, 0.42, 0.34);
      G.uEnvSh.value.set(0.56, 0.3, 0.5);
      room.tintSky([1.25, 0.34, 0.3]);
    };
    this.shots = [
      { t: 0, cam: (s, u) => near(s, hero, lerp(1.0, 0.84, ease.outCubic(u)), -0.5, -0.02, -0.02, 34, lerp(6, 3, u)) },
      { t: 1.55, cam: (s, u) => near(s, foe, lerp(0.9, 0.7, u), 0.12, 0, 0, 32, -4) },
      { t: 2.35, cam: (s, u) => { s.p.set(lerp(3.9, 3.4, u), 1.5, lerp(2.4, 2.0, u)); s.l.set(-7, 2.05, -0.9); s.fov = 48; s.roll = 0; } },
      { t: 3.95, cam: (s, u) => { s.p.set(lerp(-3.4, -4.4, ease.outCubic(u)), 1.95, -1.1); s.l.set(-13, 2.85, -1.27); s.fov = 40; s.roll = -5; } },
      { t: 4.85, cam: (s, u) => { s.p.set(lerp(-5, -2, u), lerp(2.2, 3.2, u), 36); s.l.set(-3.5, lerp(17, 20.5, u), -20); s.fov = 60; s.roll = 3; } },
      { t: 5.95, cam: (s, u) => { s.p.set(0.02, 0.4, lerp(0.4, 0.3, u)); s.l.set(0, 10, -0.6); s.fov = 66; s.roll = u * 5; } },
      { t: 6.7, cam: (s, u) => { s.p.set(lerp(4.9, 5.4, u), lerp(1.0, 1.25, u), lerp(4.5, 4.9, u)); s.l.set(0, 1.0, -0.2); s.fov = 56; s.roll = -6; } },
      { t: 7.7, cam: (s, u) => { s.p.set(lerp(0.9, 0.6, u), 3.1, lerp(3.0, 2.8, u)); s.l.set(-0.62, 0.35, -0.1); s.fov = 50; s.roll = 0; } },
    ];
    // 1 · Gọi điện
    hero.play('phone', { fade: 0, restart: true });
    hero.setFace('smug', true);
    this.cut(true);
    snd.phone();
    this.at(0.8, () => w.onBanner({ kind: 'say', who: A.def.name, text: L('Alo, cô ơi. Con cô lại đánh nhau ạ.', 'Hello, ma’am? Your kid is fighting again.') }));
    // 2 · Hồn lìa khỏi xác
    this.at(1.55, () => { this.solo(D); w.onBanner(null); w.bg(3, [0.1, 0.09, 0.26], [0.34, 0.42, 0.86]); foe.play('stand', { fade: 0 }); foe.setFace('shock', true); arm(D, false); snd.gong(); w.pipe.p.uDesat.value = 0.7; fx.text('GASP!', { at: rel(foe, 0, 0.2, 0.05), size: 0.066, a: INK_WHITE[0], b: INK_BLUE[1], life: 0.75, yaw: 0, grow: 0.3 }); });
    // 3 · Bước chân
    this.at(2.35, () => { this.solo(null); w.bg(0); w.pipe.p.uDesat.value = 0; red(); snd.setMood('silent'); g.visible = true; g.scale.setScalar(2.5); g.rotation.set(0, Math.PI / 2, 0); mom.arm.visible = false; foe.play('panic', { fade: 0 }); });
    [2.5, 3.0, 3.5].forEach((t, i) => this.at(t, () => { snd.stomp(); w.dir.shake(0.5 + i * 0.16); room.fur.blast(V(0, 0, 0), 0.6, 9, rng); fx.text('THOOM!', { at: V(-1.6 + i * 1.5, 2.9 - (i % 2) * 0.5, 0.3), size: 0.44 + i * 0.09, a: INK_RED[0], b: INK_RED[1], life: 0.42 }); fx.smoke(V(-5, 3.9, i - 1), 5, { spread: 1.4, size: 0.2, up: -1.4, life: 0.8 }); }));
    // 4 · Đôi mắt
    this.at(3.95, () => { snd.glint(); w.dir.punch(0.16); w.zoom(0.14); w.lines(0.8, [1, 0.3, 0.25], 0.36); for (const z of [-2.27, -0.27]) fx.flare(V(-10.8, 3.5, z), 1, [1, 0.95, 0.7], 0.5); w.onBanner({ kind: 'say', who: L('Mẹ', 'Mum'), text: L('Về nhà rồi biết tay mẹ.', 'Wait until we get home.') }); });
    // 5 · Kaiju
    this.at(4.85, () => {
      w.onBanner(null);
      fx.clear();
      w.setExterior(true);
      room.tintSky([1.2, 0.36, 0.34]);
      hero.root.visible = foe.root.visible = false;
      g.scale.setScalar(6.4);
      g.position.set(0, 25, -34);
      g.rotation.set(0, 0, 0);
      mom.arm.visible = true;
      mom.slipper.visible = true;
      snd.stomp();
      w.dir.shake(0.6);
      fx.smoke(V(0, 1, -13), 20, { ring: true, spread: 14, size: 2, up: 1.6, life: 1.8, col: [1, 0.6, 0.5] });
      fx.text('MENACE!', { at: V(18, 22, -6), size: 3.4, dir: 'v', a: [0.5, 0.1, 0.25], b: [0.16, 0.04, 0.16], life: 1.1, tilt: 0.06, yaw: 0 });
    });
    this.at(5.7, () => snd.suck(0.6));
    // 6 · Nhìn từ dưới lên
    this.at(5.95, () => { fx.clear(); g.visible = false; slipper.visible = true; slipper.scale.setScalar(7.5); slipper.rotation.set(0, 0.2, 0); w.setMood(room.mood); w.bg(1, [0.12, 0.02, 0.06], [0.9, 0.16, 0.16]); snd.snipe(); w.lines(0.9, [1, 0.9, 0.7], 0.3); });
    // 7 · CHÁT
    this.at(6.7, () => {
      w.bg(0);
      w.setExterior(false);
      foe.root.visible = true;
      foe.place(0, 0, -Math.PI / 2);
      foe.play('down', { fade: 0 });
      foe.setFace('shock', true);
      foe.squash(0.09, 1.3);
      hero.root.visible = true;
      hero.place(-2.6, 0.9, Math.PI / 2);
      hero.play('stand', { fade: 0 });
      P.visible = false;
      slipper.scale.setScalar(5.6);
      slipper.position.set(0, 0, 0);
      slipper.rotation.set(0, 0.25, 0);
      snd.slipper();
      w.impact([2, 1, 2, 1], V(0, 0.6, 0));
      w.dir.shake(1);
      w.zoom(0.36);
      w.slow(0.4, 0.5);
      fx.crack(V(0, 0, 0), 4.2, 6);
      fx.ring(V(0, 0, 0), 6.6, 0.6);
      fx.smoke(V(0, 0, 0), 40, { ring: true, spread: 9.5, size: 0.62, up: 1.4, life: 1.5 });
      fx.cubesBurst(V(0, 0.4, 0), 90, 10, undefined, 0.2);
      fx.cubesBurst(V(0, 4, 0), 30, 4, [[0.9, 0.88, 0.84]], 0.24);
      fx.exams(V(0, 1, 0), 50, 8);
      fx.text('SMAAACK!', { at: V(-0.4, 2.9, 1.6), size: 0.86, a: INK_YELLOW[0], b: INK_RED[1], tilt: 0.12, yaw: 0.15, grow: 0.3, life: 0.95 });
      room.fur.blast(V(0, 0, 0), 8, 8, rng);
    });
    this.at(7.66, () => fx.thin());
    this.at(7.7, () => { w.setMood(room.mood); hero.place(-1.35, 0.7, -Math.PI / 2); hero.play('bow', { fade: 0, restart: true }); hero.setFace('calm', true); w.onBanner({ kind: 'say', who: A.def.name, text: L('Cháu cảm ơn cô ạ.', 'Thank you for your cooperation, ma’am.') }); });
    this.at(8.75, () => { w.onBanner(null); foe.squash(1, 1); foe.play('down', { fade: 0 }); snd.sub(); fx.smoke(V(0, 0, 0), 8, { spread: 1.8, size: 0.24, tone: 1 }); });
    this.at(0.01, () => w.domains.set('discipline', V(0, 0, 0)));
    this.at(2.3, () => w.domains.set(null));
    this.at(5.95, () => w.domains.set('discipline', V(0, 0, 0)));
    this.at(6.69, () => w.domains.set(null));
    this.insert(6.66, () => new Flurry(w, A, D));
    this.begin();
  }
  protected tick(t: number) {
    const { mom, slipper } = this.w;
    const g = mom.group;
    if (t >= 2.35 && t < 4.85) {
      const y = -5.5 + 3.1 * (ease.outCubic(seg(t, 2.5, 2.8)) + ease.outCubic(seg(t, 3, 3.3)) * 0.95 + ease.outCubic(seg(t, 3.5, 3.8)) * 0.85);
      g.position.set(-13.4, y, -1.27);
    }
    if (t >= 4.85 && t < 5.95) {
      const k = ease.inOut(seg(t, 4.9, 5.6));
      mom.arm.rotation.set(0, 0, lerp(1.9, 0.62, k));
      mom.arm.rotation.x = t > 5.75 ? seg(t, 5.75, 5.95) * 1.5 : -k * 0.3;
      g.position.y = 24 + ease.outCubic(seg(t, 4.85, 5.5)) * 3;
    }
    if (t >= 5.95 && t < 6.7) slipper.position.set(0, lerp(26, 2.6, Math.pow(seg(t, 5.95, 6.7), 1.7)), -0.4);
    if (t >= 7.45) slipper.position.y = ease.inCubic(seg(t, 7.45, 7.95)) * 14;
    if (t >= 8) slipper.visible = false;
  }
}

/* ================================================================== */
/* THẦY: "Em nào lên bảng?"                                             */
/* ================================================================== */

class RollUlt extends Ult {
  readonly dur = 8.6;
  private chalks: THREE.InstancedMesh;
  private sheet: THREE.Mesh;
  private home: { p: THREE.Vector3; d: number }[] = [];
  private pick = 6;
  constructor(w: World, A: Unit, D: Unit) {
    super(w, A, D);
    const { fx, snd, pen } = w;
    const hero = A.c;
    const foe = D.c;
    const me = `${D.def.name}`;
    const names = ['Alex', 'Ben', 'Cleo', 'Dana', 'Gus', 'Hana', me, 'Kai', 'Lily', 'Max'];
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.74), envMaterial({ map: rollTexture(names, this.pick), prop: true, unlit: true, paint: 0 }));
    this.sheet.frustumCulled = false;
    this.sheet.position.set(0, 1.55, -3);
    w.scene.add(this.sheet);
    this.sheet.visible = false;
    const k = new Kit();
    k.add(new THREE.CylinderGeometry(0.024, 0.028, 0.2, 10).rotateX(Math.PI / 2), [1.08, 1.06, 1]);
    this.chalks = new THREE.InstancedMesh(k.build(), envMaterial({ vcol: true, paint: 0, unlit: true }), 100);
    this.chalks.frustumCulled = false;
    this.chalks.visible = false;
    w.scene.add(this.chalks);
    for (let i = 0; i < 100; i++) {
      const a = lerp(-0.12, 1.12, (i % 20) / 19) * Math.PI;
      const r = 1.15 + Math.floor(i / 20) * 0.36 + rng.range(-0.08, 0.08);
      this.home.push({ p: V(Math.cos(a) * r * 1.25, 1.25 + Math.sin(a) * r * 0.86, 1.5 + Math.floor(i / 20) * 0.26), d: rng.range(0, 1) });
    }
    hero.place(0, 0.9, Math.PI);
    foe.place(0, -3.4, 0);
    A.a.extra.roll.visible = true;
    arm(A, false);
    this.shots = [
      { t: 0, cam: (s, u) => near(s, hero, lerp(0.86, 0.7, ease.outCubic(u)), 0.34, -0.1, 0, 30, lerp(7, 4, u)) },
      { t: 1.0, cam: (s, _u, t) => { const y = this.penY(t); s.p.set(0.14, y + 0.04, -2.02); s.l.set(0.02, y, -3); s.fov = 46; s.roll = -4; } },
      { t: 3.1, cam: (s, u) => near(s, foe, lerp(1.0, 0.78, ease.outCubic(u)), 0.18, 0, 0, 34, -5) },
      { t: 3.95, cam: (s, u) => { s.p.set(lerp(1.0, 0.8, u), 1.55, lerp(-4.6, -4.35, u)); s.l.set(-0.1, 1.62, 1); s.fov = 46; s.roll = 3; } },
      { t: 5.35, cam: (s, u) => { s.p.set(lerp(3.3, 3.5, u), 1.35, lerp(-2.2, -2.7, u)); s.l.set(-0.4, 1.2, lerp(-2.2, -3.6, clamp(u * 2))); s.fov = 52; s.roll = -7; } },
      { t: 6.75, cam: (s, u) => { s.p.set(lerp(0.7, 0.55, u), 1.5, lerp(-3.2, -3.4, u)); s.l.set(-0.1, 1.42, -7); s.fov = 48; s.roll = 0; } },
    ];
    // 1 · Đẩy kính
    hero.play('gLazy', { fade: 0, restart: true });
    hero.setFace('calm', true);
    hero.u.uDark.value = 0.55;
    this.solo(A);
    w.bg(1, [0.02, 0.07, 0.05], [0.16, 0.5, 0.36]);
    this.cut(true);
    this.at(0.4, () => { snd.glint(); w.dir.punch(0.1); if (A.a.glasses) A.a.glasses.glint.value = 1; fx.flare(rel(hero, 0.07, 0.03, 0.15), 0.1, [1, 1, 1]); });
    // 2 · Ngón tay rà sổ
    this.at(1.0, () => { hero.u.uDark.value = 0; hero.root.visible = false; w.onBanner(null); w.bg(3, [0.05, 0.1, 0.09], [0.12, 0.26, 0.21]); this.sheet.visible = true; pen.visible = true; pen.scale.setScalar(0.5); snd.setMood('silent'); w.onBanner({ kind: 'say', who: L('Thầy', 'Teacher'), text: L('Hôm nay gọi ai nhỉ…', 'Whom shall I call today…') }); });
    this.at(2.72, () => { snd.stamp(); w.dir.punch(0.12); w.hitstop(4); fx.flare(V(-0.32, this.penY(2.72), -2.9), 0.36, [1, 0.3, 0.25]); });
    // 3 · Trúng số
    this.at(3.1, () => { this.solo(D); this.sheet.visible = false; pen.visible = false; w.onBanner({ kind: 'say', who: L('Thầy', 'Teacher'), text: L(`Mời em ${me} lên bảng.`, `${me}. To the board.`) }); w.bg(1, [0.03, 0.03, 0.05], [0.95, 0.96, 1]); foe.play('panic', { fade: 0 }); foe.setFace('shock', true); arm(D, false); snd.gong(); fx.text('!?', { at: rel(foe, 0.24, 0.14, 0.05), size: 0.11, a: INK_WHITE[0], b: INK_RED[1], life: 0.7, yaw: 0 }); });
    // 4 · Một trăm viên phấn
    this.at(3.95, () => { this.solo(null); w.bg(0); w.onBanner(null); hero.play('cast', { fade: 0, restart: true }); this.chalks.visible = true; foe.yaw = 0; foe.play('stand', { fade: 0 }); w.pipe.p.uDesat.value = 0.25; });
    [4.05, 4.3, 4.55, 4.8].forEach((t) => this.at(t, () => snd.glint()));
    this.at(5.0, () => snd.suck(0.35));
    // 5 · Xả
    this.at(5.35, () => { w.pipe.p.uDesat.value = 0; hero.play('throw', { fade: 0, restart: true }); foe.play('hurt1', { fade: 0 }); foe.setFace('pain', true); snd.snipe(); w.lines(0.9); w.dir.shake(0.5); });
    [5.5, 5.72, 5.94, 6.16].forEach((t, i) => this.at(t, () => {
      const p = V(rng.range(-0.3, 0.3), rng.range(0.7, 1.6), -3.2);
      snd.snipe();
      snd.punch(0.8);
      w.dir.shake(0.5);
      fx.burst(p, 0.8, [1, 0.95, 0.85]);
      fx.smoke(p, 4, { spread: 3.4, size: 0.2, tone: 1, life: 0.6 });
      fx.streaks(p, 18, 12, undefined, V(0, 0.1, -1));
      foe.play(i % 2 ? 'hurt1' : 'hurt2', { fade: 0, restart: true });
      if (i === 3) {
        w.impact([2, 1, 2], p);
        snd.boom();
        fx.text('RATATATA!', { at: V(-0.3, 2.35, -3.4), size: 0.34, a: INK_WHITE[0], b: INK_RED[1], life: 0.6, grow: 0.3 });
      }
    }));
    // 6 · Dính bảng
    this.at(6.75, () => {
      this.chalks.visible = false;
      hero.root.visible = false;
      foe.place(-0.1, -7.2, 0, 0.42);
      foe.play('wall', { fade: 0, restart: true });
      foe.setFace('sleep', true);
      snd.crash();
      w.dir.shake(0.4);
      fx.smoke(V(-0.1, 0.2, -6.9), 10, { spread: 3.6, size: 0.24, tone: 1, life: 0.7 });
      fx.cubesBurst(V(-0.1, 1.4, -7), 30, 4, [[0.99, 0.98, 0.94], [0.9, 0.9, 0.86]], 0.05);
      if (w.teacherOn) w.teacher.root.visible = false;
    });
    this.at(7.25, () => { w.onBanner({ kind: 'grade', q: L('Bài làm trên bảng', 'Work on the board'), a: L('Bằng cả cơ thể.', 'With the whole body.'), score: '0' }); snd.stamp(); w.dir.shake(0.1); });
    this.at(8.0, () => w.onBanner({ kind: 'say', who: L('Thầy', 'Teacher'), text: L('Không điểm. Về chỗ.', 'Zero. Sit down.') }));
    this.at(0.01, () => w.domains.set('teacher', V(0, 0, 0)));
    this.at(6.72, () => w.domains.set(null));
    this.insert(5.3, () => new Flurry(w, A, D));
    this.begin();
  }
  /** Ngòi bút trượt xuống danh sách, chậm dần rồi dừng đúng tên nạn nhân. */
  private penY(t: number) {
    const k = clamp((t - 1.1) / 1.62);
    const row = (1 - Math.pow(1 - k, 2.2)) * (this.pick + 0.9) - (k > 0.86 ? ((k - 0.86) / 0.14) * 0.9 : 0);
    return 1.55 + 0.87 - ((92 + row * 60 + 30) / 720) * 1.74;
  }
  private row = -1;
  private m = new THREE.Matrix4();
  protected tick(t: number) {
    const { pen, snd } = this.w;
    if (t >= 1 && t < 3.1) {
      const y = this.penY(t);
      pen.position.set(0.24, y, -2.9);
      pen.rotation.set(0, -0.35, 0.18);
      const r = Math.floor((1.55 + 0.87 - y) / 0.145);
      if (r !== this.row) {
        this.row = r;
        snd.clock();
      }
    }
    if (t >= 3.95 && t < 6.75) {
      const fly = t > 5.35;
      for (let i = 0; i < 100; i++) {
        const h = this.home[i];
        const born = ease.outBack(seg(t, 3.98 + h.d * 0.85, 4.16 + h.d * 0.85));
        const k = fly ? ease.inCubic(seg(t, 5.35 + h.d * 0.62, 5.6 + h.d * 0.62)) : 0;
        tmp.copy(h.p).lerp(tmp2.set(0, 1.1 + (h.d - 0.5) * 0.7, -3.3), k);
        tmp.y += Math.sin(t * 5 + i) * 0.03 * (1 - k);
        this.m.lookAt(tmp, tmp2.set(0, 1.15, -3.3), THREE.Object3D.DEFAULT_UP);
        const s = k >= 1 ? 0.0001 : Math.max(0.0001, born) * 2.1;
        this.m.scale(tmp2.set(s, s, s * (1 + k * 2.2)));
        this.m.setPosition(tmp);
        this.chalks.setMatrixAt(i, this.m);
      }
      this.chalks.instanceMatrix.needsUpdate = true;
    }
    if (t >= this.dur - 0.02) {
      this.sheet.removeFromParent();
      this.chalks.removeFromParent();
      this.chalks.dispose();
      pen.visible = false;
      pen.scale.setScalar(1);
    }
  }
}

export const ULTS: Record<FighterId, new (w: World, A: Unit, D: Unit, long: boolean) => Show> = {
  shino: GeoUlt, fumi: LitUlt, shibu: PeUlt, rin: ChemUlt, rei: MomUlt, sensei: RollUlt,
};
void FIGHTERS;
