import { ProofNet } from './proofNet';
import * as THREE from 'three';
import type { Assets } from './assets';
import { Sound } from './audio';
import { Director } from './camera';
import { Actor, type FighterId } from './cast';
import type { Character } from './character';
import { Classroom, ROOM, bakeMob, type BoardId, type MoodId } from './classroom';
import { Domains } from './domains';
import { Fx } from './fx';
import { Ghosts } from './ghosts';
import { Stage } from './stage';
import { Sig } from './sig';
import { G } from './glsl';
import { Pipeline } from './pipeline';
import { makeBall, makeBubble, makeBucket, makeChalk, makeCompass, makeMom, makeRedPen, makeSchool, makeSlip, makeSlipper, type Mom } from './props';
import { clamp, damp, rng } from './util';

export type Banner =
  | { kind: 'problem'; no: string; text: string }
  | { kind: 'say'; who: string; text: string }
  | { kind: 'title'; name: string; sub: string; col: string }
  | { kind: 'formula'; text: string; tone?: string }
  | { kind: 'qed' }
  | { kind: 'grade'; q: string; a: string; score: string };

/** Một phân cảnh điện ảnh hoặc một chế độ chơi. */
export interface Runner {
  /** dt = 0 khi thế giới đang bị đóng băng (hitstop) */
  update(dt: number, real: number): void;
  /** 0 = máy quay bám cứng theo shot, >0 = nội suy */
  smooth: number;
}

export const TICK = 1 / 60;

export class World {
  readonly scene = new THREE.Scene();
  readonly pipe: Pipeline;
  readonly room: Classroom;
  readonly fx: Fx;
  readonly dir = new Director();
  readonly snd = new Sound();
  readonly teacher: Actor;
  readonly compass = makeCompass();
  readonly pen = makeRedPen();
  readonly chalk = makeChalk();
  readonly bubble = makeBubble();
  readonly slip = makeSlip();
  readonly buckets = [makeBucket(), makeBucket()];
  private lazy: { mom?: Mom; school?: ReturnType<typeof makeSchool>; slipper?: THREE.Group; ball?: THREE.Group } = {};
  private proof?: ProofNet;
  getProofNet(radius: number) {
    if (!this.proof) {
      this.proof = new ProofNet(radius);
      this.scene.add(this.proof.group);
    }
    return this.proof;
  }
  setProofStage(on: boolean) {
    this.room.group.visible = !on;
    this.teacher.root.visible = !on && this.teacherOn;
    if (!on && this.proof) this.proof.group.visible = false;
  }
  private actors = new Map<string, Actor>();
  readonly shots: Partial<Record<string, HTMLCanvasElement>> = {};

  runner: Runner | null = null;
  readonly domains: Domains;
  readonly ghosts = new Ghosts();
  /** đạo cụ của các màn ultimate, dọn sạch khi thoát trận */
  readonly cine = new THREE.Group();
  readonly stage: Stage;
  readonly sig: Sig;
  now = 0;
  private acc = 0;
  stop = 0;
  private slowK = 1;
  private slowT = 0;
  private imp: { seq: number[]; t: number; each: number } | null = null;
  private shiv: { c: Character; a: number } | null = null;
  /** Giảm chớp: bỏ đảo màu đen/trắng, thay bằng một khung tối êm. */
  safe = false;
  writeP = 0;
  writing = true;
  private board: BoardId = 'math';
  onBanner: (b: Banner | null) => void = () => undefined;

  private constructor(readonly assets: Assets, canvas: HTMLCanvasElement) {
    this.pipe = new Pipeline(canvas);
    this.room = new Classroom(assets);
    this.fx = new Fx(assets.font);
    this.fx.setCamera(this.dir.cam);
    this.scene.add(this.room.group, this.fx.group);
    this.teacher = this.actor('sensei', 2);
    this.teacher.weapon!.visible = false;
    this.scene.add(this.cine, this.compass, this.pen, this.chalk, this.bubble.mesh, this.ghosts.group);
    this.domains = new Domains(this);
    this.stage = new Stage(this);
    this.sig = new Sig(this);
    this.setMood('dusk');
    this.reset();
  }

  /** Lấy (hoặc tạo) đấu sĩ. slot 1 dùng bảng màu phụ khi hai bên chọn cùng nhân vật. */
  actor(id: FighterId, slot: 0 | 1 | 2, alt = false): Actor {
    const key = `${id}:${slot}:${alt ? 1 : 0}`;
    let a = this.actors.get(key);
    if (!a) {
      a = new Actor(this.assets, id, alt);
      a.root.visible = false;
      this.scene.add(a.root);
      this.actors.set(key, a);
    }
    return a;
  }

  static async create(a: Assets, canvas: HTMLCanvasElement) {
    const w = new World(a, canvas);
    const mob = async (src: Character, hair: [number, number, number]) => {
      src.play('sit', { fade: 0, restart: true });
      for (let i = 0; i < 6; i++) src.update(1 / 12);
      src.place(0, -0.03, Math.PI);
      const g = await bakeMob(src, hair);
      return g;
    };
    const girl = await mob(w.actor('shibu', 0).c, [0.21, 0.2, 0.31]);
    const boy = await mob(w.actor('fumi', 0).c, [0.36, 0.26, 0.24]);
    const boy2 = boy.clone();
    w.room.fur.setMobs([girl, boy, girl.clone(), boy2]);
    await w.domains.ready;
    w.reset();
    return w;
  }

  get mom() {
    if (!this.lazy.mom) {
      this.lazy.mom = makeMom();
      this.lazy.mom.group.visible = false;
      this.scene.add(this.lazy.mom.group);
    }
    return this.lazy.mom;
  }
  get school() {
    if (!this.lazy.school) {
      this.lazy.school = makeSchool();
      this.lazy.school.group.visible = false;
      this.scene.add(this.lazy.school.group);
    }
    return this.lazy.school;
  }
  get slipper() {
    if (!this.lazy.slipper) {
      this.lazy.slipper = makeSlipper(4);
      this.lazy.slipper.visible = false;
      this.scene.add(this.lazy.slipper);
    }
    return this.lazy.slipper;
  }
  get ball() {
    if (!this.lazy.ball) {
      this.lazy.ball = makeBall(0.5, undefined, undefined, 3.6);
      this.lazy.ball.visible = false;
      this.scene.add(this.lazy.ball);
    }
    return this.lazy.ball;
  }

  /** Ra ngoài sân trường: ẩn lớp học, hiện toà nhà. */
  setExterior(on: boolean) {
    this.room.group.children.forEach((o) => (o.visible = o.userData.ext ? on : !on));
    if (on) this.school.group.visible = true;
    else if (this.lazy.school) this.lazy.school.group.visible = false;
    if (on) {
      this.school.group.position.set(0, 0, -20);
      this.school.building.scale.set(1, 1, 1);
    }
    this.teacher.root.visible = !on && this.teacherOn;
    if (!on) this.room.punchHole(null);
  }
  teacherOn = true;

  setMood(id: MoodId) {
    const m = this.room.setMood(id);
    this.pipe.aimSun();
    const p = this.pipe.p;
    p.uPar1.value.set(m.par1[0], m.par1[1], m.par1[2]);
    p.uPar2.value.set(m.par2[0], m.par2[1], m.par2[2]);
    p.uVoid.value.set(m.void[0], m.void[1], m.void[2]);
    p.uBloom.value = m.bloom;
    this.rim = m.rim;
    for (const a of this.actors.values()) a.c.u.uRimCol.value.set(m.rim[0], m.rim[1], m.rim[2]);
  }
  private rim = [1, 0.76, 0.42];

  /* ---------- dàn cảnh ---------- */

  reset() {
    this.cine.clear();
    this.setProofStage(false);
    this.domains.set(null);
    this.ghosts.clear();
    this.stage.clear();
    this.fx.clear();
    this.room.fur.squeeze = 0;
    this.room.fur.snap('arena', true);
    this.room.lamps.visible = true;
    this.compass.visible = this.pen.visible = this.chalk.visible = this.bubble.mesh.visible = false;
    this.slip.removeFromParent();
    this.buckets.forEach((b) => b.removeFromParent());
    if (this.lazy.mom) this.lazy.mom.group.visible = false;
    if (this.lazy.slipper) this.lazy.slipper.visible = false;
    if (this.lazy.ball) this.lazy.ball.visible = false;
    if (this.lazy.school) this.setExterior(false);
    for (const a of this.actors.values()) {
      a.root.visible = false;
      this.clean(a);
    }
    this.teacherOn = true;
    this.teacher.root.visible = true;
    this.teacher.c.play('write', { fade: 0 });
    this.writing = true;
    this.placeTeacher();
    this.stop = 0;
    this.slowK = 1;
    this.slowT = 0;
    this.imp = null;
    this.clearLens();
    this.onBanner(null);
  }

  /** Trả nhân vật về trạng thái sạch: không mực, không tóc xù, không bẹp. */
  resetRim(a: Actor) {
    a.c.u.uRimCol.value.set(this.rim[0], this.rim[1], this.rim[2]);
  }
  clean(a: Actor) {
    a.c.u.uDark.value = 0;
    a.c.u.uScuff.value = 0;
    a.c.u.uShadeT.value.set(1, 1, 1);
    a.c.u.uKeyT.value.set(1, 1, 1);
    a.c.u.uRim.value = 1;
    a.c.locked = false;
    a.c.speed = 1;
    a.c.resetScale();
    a.c.u.uFlash.value.w = 0;
    a.c.u.uRimCol.value.set(this.rim[0], this.rim[1], this.rim[2]);
    a.c.root.rotation.set(0, a.c.yaw, 0);
    a.c.root.scale.set(1, 1, 1);
    a.c.model.position.set(0, 0, 0);
    a.c.bones.head.scale.setScalar(1);
    a.c.setFace('calm', true);
    if (a.weapon) a.weapon.visible = a !== this.teacher;
    if (a.book) a.book.visible = false;
    if (a.glasses) a.glasses.glint.value = 0;
    if (a.extra.afro) a.extra.afro.visible = false;
    if (a.extra.roll) a.extra.roll.visible = false;
    if (a.extra.flaskL) a.extra.flaskL.visible = true;
  }

  /** Tắt mọi hiệu ứng ống kính còn sót lại sau phân cảnh. */
  clearLens() {
    const p = this.pipe.p;
    G.uInk.value = G.uBoard.value = 0;
    G.uFadeZ.value = 0;
    p.uLines.value = p.uZoom.value = p.uSplit.value = p.uLid.value = p.uBg.value = p.uDesat.value = p.uSolar.value = 0;
    p.uFlashS.value.w = 0;
    p.uParaffin.value = 1;
    p.uManga.value = 0;
    p.uStyle.value = p.uStyleK.value = p.uSlice.value = p.uGlitch.value = 0;
    this.glitchT = 0;
    p.uVig.value = 0.42;
    p.uCtr.value.set(0.5, 0.5);
    this.dir.shiftX = this.dir.shiftY = 0;
  }

  setBoard(i: BoardId) {
    this.board = i;
    this.room.setBoard(i);
    this.writeP = 0;
  }

  private cp = new THREE.Vector3();
  placeTeacher() {
    this.room.chalkPoint(this.writeP, this.cp);
    this.teacher.root.position.set(clamp(this.cp.x - 0.46, -5, 3.4), 0.18, -ROOM.z + 0.72);
    this.teacher.root.rotation.set(0, Math.PI, 0);
  }

  /* ---------- cảm giác lực ---------- */

  /** Đóng băng thế giới, tính bằng số khung hình ở 60 fps. */
  hitstop(frames: number, victim?: Character) {
    this.stop = Math.max(this.stop, frames / 60);
    if (victim) this.shiv = { c: victim, a: Math.min(0.075, 0.018 + frames * 0.0042) };
  }
  slow(k: number, t: number) {
    this.slowK = k;
    this.slowT = t;
  }
  center(at: THREE.Vector3) {
    const v = this.cp.copy(at).project(this.dir.cam);
    this.pipe.p.uCtr.value.set(clamp(v.x * 0.5 + 0.5, -0.2, 1.2), clamp(v.y * 0.5 + 0.5, -0.2, 1.2));
  }
  /** Chuỗi impact frame: 1 = mực trên giấy trắng, 2 = âm bản. */
  impact(seq: number[], at?: THREE.Vector3, each = 2.5 / 60) {
    if (at) this.center(at);
    this.imp = { seq: this.safe ? [0, 0] : seq, t: 0, each };
    this.stop = Math.max(this.stop, seq.length * each + 0.03);
  }
  lines(a: number, col: [number, number, number] = [1, 1, 1], inner = 0.34) {
    this.pipe.p.uLines.value = a;
    this.pipe.p.uLinesC.value.set(...col);
    this.pipe.p.uLinesIn.value = inner;
  }
  /** Đổi cả ngôn ngữ hình ảnh của khung hình: mỗi tướng một kiểu. */
  style(k: 0 | 'sumi' | 'pop' | 'stop' | 'court' | 'acid', amt = 1, accent?: [number, number, number]) {
    const p = this.pipe.p;
    p.uStyle.value = k === 0 ? 0 : { sumi: 1, pop: 2, stop: 3, court: 4, acid: 5 }[k];
    p.uStyleK.value = amt;
    if (accent) p.uAccent.value.set(...accent);
  }
  private glitchT = 0;
  glitch(a: number, t = 0.2) {
    this.pipe.p.uGlitch.value = this.safe ? a * 0.3 : a;
    this.glitchT = t;
  }
  zoom(a: number) {
    this.pipe.p.uZoom.value = a;
  }
  split(a: number) {
    this.pipe.p.uSplit.value = a;
  }
  flash(a: number, col: [number, number, number] = [1, 1, 1]) {
    this.pipe.p.uFlashS.value.set(col[0], col[1], col[2], this.safe ? a * 0.25 : a);
  }
  bg(mode: 0 | 1 | 2 | 3, a: [number, number, number] = [0, 0, 0], b: [number, number, number] = [1, 1, 1]) {
    const p = this.pipe.p;
    p.uBg.value = mode ? 1 : 0;
    if (mode) p.uBgMode.value = mode;
    p.uBgA.value.set(...a);
    p.uBgB.value.set(...b);
  }

  /* ---------- vòng lặp: nhịp cố định 60 Hz, tách khỏi tốc độ vẽ ---------- */

  step(real: number) {
    this.acc = Math.min(this.acc + real, TICK * 4);
    while (this.acc >= TICK - 1e-6) {
      this.acc -= TICK;
      this.tick(TICK);
    }
  }

  private tick(dt: number) {
    const p = this.pipe.p;
    if (this.slowT > 0) {
      this.slowT -= dt;
      if (this.slowT <= 0) this.slowK = 1;
    }
    let sim = dt * this.slowK;
    if (this.stop > 0) {
      this.stop -= dt;
      sim = 0;
      if (this.shiv) this.shiv.c.model.position.x = (Math.floor(this.stop * 60) % 2 ? 1 : -1) * this.shiv.a;
    } else if (this.shiv) {
      this.shiv.c.model.position.x = 0;
      this.shiv = null;
    }
    this.now += sim;
    G.uTick.value = Math.floor(this.now * 10) % 480;

    this.runner?.update(sim, dt);

    if (this.writing && this.teacherOn && sim > 0) {
      this.writeP += sim / 13;
      if (this.writeP > 1.12) this.setBoard(this.board);
      this.placeTeacher();
      this.snd.chalk(this.now);
    }
    this.room.setReveal(clamp(this.writeP));

    for (const a of this.actors.values()) if (a.root.visible) a.c.update(sim);
    this.room.fur.update(sim);
    this.dir.update(dt, this.runner?.smooth ?? 0);
    this.fx.update(sim);

    if (this.imp) {
      const i = Math.floor(this.imp.t / this.imp.each);
      this.imp.t += dt;
      if (i >= this.imp.seq.length) {
        this.imp = null;
        G.uInk.value = 0;
        p.uLines.value = 0.55;
        p.uSplit.value = 0.03;
      } else {
        const s = this.imp.seq[i];
        G.uInk.value = s;
        G.uTick.value += i * 17 + 5;
        this.lines(s === 0 ? 0.35 : 1, s === 1 ? [0, 0, 0] : [1, 1, 1], 0.2);
        if (this.safe) p.uDesat.value = Math.max(p.uDesat.value, 0.6);
      }
    } else {
      p.uLines.value = damp(p.uLines.value, 0, 9, dt);
      if (p.uLines.value < 0.03) p.uLines.value = 0;
    }
    if (this.glitchT > 0 && (this.glitchT -= dt) <= 0) p.uGlitch.value = 0;
    p.uZoom.value = damp(p.uZoom.value, 0, 8, dt);
    p.uSplit.value = damp(p.uSplit.value, 0, 10, dt);
    p.uFlashS.value.w = damp(p.uFlashS.value.w, 0, 13, dt);
    for (const a of this.actors.values()) {
      if (!a.root.visible) continue;
      const f = a.c.u.uFlash.value;
      f.w = sim > 0 || f.w < 0.02 ? damp(f.w, 0, 16, dt) : f.w;
      if (!a.c.locked) a.c.light(this.dir.cam, dt);
    }
    this.ghosts.update(sim);
    let pa: THREE.Vector3 | undefined;
    let pb: THREE.Vector3 | undefined;
    for (const a of this.actors.values()) {
      if (!a.root.visible || a === this.teacher) continue;
      if (!pa) pa = a.pos;
      else pb ??= a.pos;
    }
    this.domains.update(dt, this.dir.cam, pa, pb);
  }

  render() {
    this.room.cull(this.dir.cam.position);
    this.room.fur.prepareForCamera(this.dir.cam);
    this.pipe.render(this.scene, this.dir.cam);
  }

  resize(w: number, h: number, dpr: number) {
    this.pipe.setSize(w, h, dpr);
    this.dir.cam.aspect = w / h;
    this.dir.cam.updateProjectionMatrix();
  }

  /** Chân dung và bìa các-tông, chụp bằng chính pipeline của game. */
  portrait(a: Actor, kind: 'bust' | 'full'): HTMLCanvasElement {
    const key = `${a.id}:${kind}:${a.c.u.uRim.value}:${this.keyOf(a)}`;
    const hit = this.shots[key];
    if (hit) return hit;
    const vis = this.scene.children.map((o) => o.visible);
    this.scene.children.forEach((o) => (o.visible = false));
    const pos = a.pos.clone();
    const rot = a.c.yaw;
    const clip = a.c.clipName;
    const face = a.weapon?.visible ?? false;
    a.root.visible = true;
    a.root.scale.set(1, 1, 1);
    if (a.weapon && kind === 'bust') a.weapon.visible = false;
    a.c.play(kind === 'bust' ? 'stand' : 'cheer', { fade: 0, restart: true });
    a.c.setFace(kind === 'bust' ? 'smug' : 'joy', true);
    a.c.place(0, 0, kind === 'bust' ? 0.42 : 0.1);
    for (let i = 0; i < 8; i++) a.c.update(1 / 12);
    const h = a.c.head(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(kind === 'bust' ? 22 : 26, 1, 0.1, 50);
    if (kind === 'bust') {
      cam.position.set(0.12, h.y + 0.02, h.z + 1.32);
      cam.lookAt(h.x, h.y - 0.02, h.z);
    } else {
      cam.position.set(0, 1.05, 4.9);
      cam.lookAt(0, 0.98, 0);
    }
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    a.c.light(cam, 0);
    const c = this.pipe.snapshot(this.scene, cam, 320, 320);
    this.scene.children.forEach((o, i) => (o.visible = vis[i]));
    a.c.place(pos.x, pos.z, rot, pos.y);
    a.c.play(clip, { fade: 0, restart: true });
    a.c.setFace('calm', true);
    if (a.weapon) a.weapon.visible = face;
    this.shots[key] = c;
    return c;
  }
  private keyOf(a: Actor) {
    for (const [k, v] of this.actors) if (v === a) return k;
    return '';
  }

  /** Dựng sẵn mọi hiệu ứng và đạo cụ một lần khi nạp, để không khựng khung hình giữa trận. */
  warm() {
    const { fx } = this;
    const p = new THREE.Vector3(0, 1, 0);
    const d = new THREE.Vector3(0, 0, 1);
    fx.smoke(p, 2);
    fx.cubesBurst(p, 2);
    fx.exams(p, 2);
    fx.streaks(p, 2);
    fx.slash(p, { yaw: 0 });
    fx.burst(p, 0.5);
    fx.ring(p, 1);
    fx.crack(p);
    fx.ban(p);
    fx.ink(p);
    fx.flare(p);
    fx.chalkPath([p, d]);
    fx.text('AB0!', { at: p });
    const show = [this.compass, this.pen, this.chalk, this.bubble.mesh, this.slipper, this.ball, this.mom.group, this.school.group];
    show.forEach((o) => (o.visible = true));
    this.scene.add(this.slip);
    // compile the domain floor, prop sets and after-image shader before the first fight
    this.domains.prewarm(this.pipe.r);
    this.domains.set('geometry');
    const ghost = this.actor('shino', 0);
    ghost.root.visible = true;
    this.ghosts.spawn(ghost, [1, 1, 1], 1);
    this.dir.cam.position.set(0, 3, 9);
    this.dir.cam.lookAt(0, 1, 0);
    this.dir.cam.updateMatrixWorld();
    fx.update(0); // Publish the two warm-up puffs without advancing simulation.
    this.room.fur.prepareForCamera(this.dir.cam);
    this.pipe.render(this.scene, this.dir.cam);
    show.forEach((o) => (o.visible = false));
    this.domains.set(null);
    this.ghosts.clear();
    ghost.root.visible = false;
    this.slip.removeFromParent();
    fx.shelve();
    this.reset();
  }

  random() {
    return rng.next();
  }

  dispose() {
    this.snd.dispose();
    this.pipe.dispose();
  }
}
