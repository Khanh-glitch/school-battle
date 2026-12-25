import * as THREE from 'three';
import { loadAssets } from './assets';
import { IDLE, ROSTER, WIN, own, type Actor, type FighterId } from './cast';
import type { MoodId } from './classroom';
import { Fight, type FightOpts, type HudState } from './fight';
import { FIGHTERS } from './fighters';
import { G } from './glsl';
import { Input } from './input';
import type { ClipName } from './poses';
import { ResultShow, V } from './shows';
import { TAU, clamp, damp, lerp, rng } from './util';
import { World, type Banner, type Runner } from './world';


/** Màn chọn nhân vật: hai người đứng trên bục giảng, đổi người là một cú khói. */
class SelectScene implements Runner {
  smooth = 0;
  private t = 0;
  private slot: [Actor | null, Actor | null] = [null, null];
  constructor(private w: World) {
    w.reset();
    w.setMood('dusk');
    w.setBoard('math');
    w.writeP = 1;
    w.writing = false;
    w.teacherOn = false;
    w.teacher.root.visible = false;
  }
  set(i: 0 | 1, id: FighterId | null, alt = false, quiet = false) {
    const w = this.w;
    const was = this.slot[i];
    if (was) was.root.visible = false;
    if (!id) {
      this.slot[i] = null;
      return;
    }
    const a = w.actor(id, i, alt);
    w.clean(a);
    this.slot[i] = a;
    a.root.visible = true;
    a.c.place(i ? 1.42 : -1.42, -5.1, i ? -0.42 : 0.42);
    a.c.play(IDLE[id], { fade: 0, restart: true });
    a.c.setFace('angry', true);
    if (quiet) return;
    w.fx.smoke(V(a.pos.x, 0, a.pos.z + 0.1), 7, { spread: 2.6, size: 0.2, life: 0.55, tone: 1 });
    w.fx.ring(V(a.pos.x, 0, a.pos.z), 1.5, 0.35);
    w.snd.whoosh(1.2);
  }
  confirm(i: 0 | 1) {
    const a = this.slot[i];
    if (!a) return;
    a.c.play(WIN[a.id], { fade: 0.08, restart: true });
    a.c.setFace(a.id === 'rin' || a.id === 'shibu' ? 'joy' : 'smug');
    if (a.id === 'fumi' && a.book) a.book.visible = true;
    this.w.dir.punch(0.05);
  }
  update(_dt: number, real: number) {
    this.t += real;
    const s = this.w.dir.shot;
    s.p.set(Math.sin(this.t * 0.3) * 0.12, 1.32, -1.55);
    s.l.set(0, 1.0, -5.1);
    s.fov = 40;
    s.roll = 0;
  }
}

export interface LabState { outline: boolean; normals: boolean; hatch: boolean; limited: boolean; grey: boolean; ink: boolean; close: boolean; who: FighterId }
export const LAB_DEFAULT: LabState = { outline: true, normals: true, hatch: true, limited: true, grey: false, ink: false, close: true, who: 'shino' };

const moveSeq = (id: FighterId): [ClipName, number][] => {
  const m = FIGHTERS[id].moves;
  return [...m.open, ...m.n].map((a) => [a.clip, Math.max(0.42, a.rec / 60)]);
};

/** Phòng kỹ thuật: bật tắt từng lớp dựng hình để tự soi. */
class LabScene implements Runner {
  smooth = 0;
  yaw = 0.62;
  vel = 0;
  private a: Actor;
  private d = 1.1;
  private n = 0;
  private i = -1;
  constructor(private w: World, public s: LabState) {
    w.reset();
    w.setMood('dusk');
    w.teacherOn = false;
    w.teacher.root.visible = false;
    this.a = this.take();
  }
  private take() {
    const a = this.w.actor(this.s.who, 0);
    this.w.clean(a);
    a.root.visible = true;
    a.c.place(-1.2, 1.2, 0.2);
    a.c.play('stand', { fade: 0, restart: true });
    this.i = -1;
    return a;
  }
  update(dt: number, real: number) {
    const { w, s } = this;
    if (this.a.id !== s.who) {
      this.reset();
      this.a.root.visible = false;
      this.a = this.take();
    }
    const c = this.a.c;
    const seq: [ClipName, number][] = [[IDLE[s.who], 1.3], ...moveSeq(s.who), [IDLE[s.who], 0.8], [own(s.who, 'run'), 1.4]];
    this.n += dt;
    let i = 0;
    let acc = 0;
    const T = this.n % seq.reduce((x, y) => x + y[1], 0);
    while (i < seq.length - 1 && T >= acc + seq[i][1]) acc += seq[i++][1];
    const want = s.close ? 99 : i;
    if (want !== this.i) {
      this.i = want;
      c.play(s.close ? 'stand' : seq[i][0], { fade: 0.08, restart: true });
      c.setFace(s.close ? 'calm' : i > 0 && i < 6 ? 'shout' : 'angry');
    }
    this.yaw += this.vel * real;
    this.vel = damp(this.vel, 0, 5, real);
    this.d = damp(this.d, s.close ? 1.05 : 3.7, 7, real);
    const k = clamp((this.d - 1.05) / 2.65);
    const h = c.head(V());
    const o = w.dir.shot;
    o.p.set(c.pos.x + Math.sin(this.yaw) * this.d, lerp(h.y + 0.02, 1.4, k), c.pos.z + Math.cos(this.yaw) * this.d);
    o.l.set(c.pos.x, lerp(h.y - 0.05, 0.95, k), c.pos.z);
    o.fov = 32 + k * 8;
    o.roll = 0;
    c.setHull(s.outline);
    c.u.uNrm.value = s.normals ? 1 : 0;
    c.limited = s.limited;
    w.pipe.p.uEdge.value = s.outline ? 1.15 : 0;
    G.uHatch.value = s.hatch ? 0.6 : 0;
    w.pipe.p.uGrey.value = s.grey ? 1 : 0;
    G.uInk.value = s.ink ? 1 : 0;
  }
  reset() {
    const { w } = this;
    this.a.c.setHull(true);
    this.a.c.u.uNrm.value = 1;
    this.a.c.limited = true;
    w.pipe.p.uEdge.value = 1.15;
    w.pipe.p.uGrey.value = 0;
    G.uHatch.value = 0.6;
    G.uInk.value = 0;
  }
}

export interface Settings { sound: boolean; safe: boolean; calm: boolean; quality: 0 | 1 | 2 }
const KEY = 'bos-settings';
const DEF: Settings = { sound: true, safe: false, calm: false, quality: 2 };

export class Game {
  private static inst: Promise<Game> | null = null;
  readonly input = new Input();
  readonly canvas: HTMLCanvasElement;
  fight: Fight | null = null;
  private sel: SelectScene | null = null;
  private lab: LabScene | null = null;
  private result: ResultShow | null = null;
  private host: HTMLElement | null = null;
  private ro = new ResizeObserver(() => this.resize());
  private last = 0;
  private scale = 1;
  private slowN = 0;
  private fastN = 0;
  private attractT = 0;
  paused = false;
  visible = true;
  set: Settings = DEF;
  fps = 60;
  faces: Partial<Record<FighterId, string>> = {};
  onHud: (h: HudState) => void = () => undefined;
  onBanner: (b: Banner | null) => void = () => undefined;

  static load(onStep?: (d: number, n: number) => void) {
    Game.inst ??= (async () => {
      const a = await loadAssets((d) => onStep?.(d, 8));
      const c = document.createElement('canvas');
      c.className = 'stage-canvas';
      const w = await World.create(a, c);
      onStep?.(6, 8);
      await new Promise((r) => setTimeout(r));
      const g = new Game(w, c);
      w.resize(640, 360, 1);
      for (const id of ROSTER) {
        g.faces[id] = w.portrait(w.actor(id, 0), 'bust').toDataURL('image/webp', 0.86);
        await new Promise((r) => setTimeout(r));
      }
      onStep?.(7, 8);
      w.warm();
      onStep?.(8, 8);
      return g;
    })();
    return Game.inst;
  }

  private constructor(readonly w: World, c: HTMLCanvasElement) {
    this.canvas = c;
    try {
      this.set = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    } catch {
      this.set = DEF;
    }
    this.apply(this.set);
    w.onBanner = (b) => {
      if (this.fight?.attract) return;
      this.onBanner(b);
    };
    const wake = () => w.snd.unlock();
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  apply(s: Settings) {
    this.set = s;
    this.w.snd.setEnabled(s.sound);
    this.w.safe = s.safe;
    this.w.dir.calm = s.calm;
    this.scale = 1;
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* bỏ qua */
    }
    this.resize();
  }

  mount(el: HTMLElement) {
    if (this.host) this.ro.unobserve(this.host);
    this.host = el;
    el.appendChild(this.canvas);
    this.ro.observe(el);
    this.resize();
  }

  /* ---------- chuyển cảnh ---------- */

  private leave() {
    this.fight?.leave();
    this.result?.leave();
    this.lab?.reset();
    this.fight = null;
    this.sel = null;
    this.lab = null;
    this.result = null;
    this.input.active = false;
    this.input.clear();
    this.paused = false;
    this.w.snd.mute = false;
    this.w.snd.hold = null;
    this.w.runner = null;
    this.onBanner(null);
  }

  /** Sảnh chờ: hai máy đánh nhau thật phía sau logo. */
  attract() {
    this.leave();
    this.w.snd.mute = true;
    this.w.snd.hold = 'title';
    this.w.snd.setMood('title');
    this.nextAttract();
  }
  private nextAttract() {
    this.fight?.leave();
    const ids = [...ROSTER].sort(() => rng.next() - 0.5);
    this.fight = new Fight(this.w, { p: [ids[0], ids[1]], human: [null, null], level: 2, mode: 'attract', mood: rng.pick(['dusk', 'day', 'night', 'dusk'] as MoodId[]) });
    this.w.runner = this.fight;
    this.attractT = 38;
  }
  title() {
    if (!this.fight?.attract) this.attract();
  }

  select() {
    this.leave();
    this.w.snd.hold = 'title';
    this.w.snd.setMood('title');
    this.sel = new SelectScene(this.w);
    this.w.runner = this.sel;
    return this.sel;
  }

  start(o: Omit<FightOpts, 'human'> & { players: 1 | 2 }) {
    this.leave();
    this.input.duo = o.players === 2;
    this.input.active = true;
    const f = new Fight(this.w, { ...o, human: [this.input.pads[0], o.players === 2 ? this.input.pads[1] : null] });
    f.prewarm();
    f.onHud = (h) => this.onHud(h);
    this.fight = f;
    this.w.runner = f;
    return f;
  }

  showResult() {
    const f = this.fight;
    if (!f || f.winner === null) return;
    const win = f.units[f.winner];
    const lose = f.units[1 - f.winner];
    this.input.active = false;
    this.result = new ResultShow(this.w, win, lose, f.winClip(win));
    this.w.runner = this.result;
  }

  openLab(s: LabState) {
    this.leave();
    this.lab = new LabScene(this.w, s);
    this.w.runner = this.lab;
  }
  setLab(s: LabState) {
    if (this.lab) this.lab.s = s;
  }
  drag(dx: number) {
    if (!this.lab) return;
    this.lab.yaw = ((this.lab.yaw - dx * 0.008 + TAU / 2) % TAU) - TAU / 2;
    this.lab.vel = -dx * 0.12;
  }

  /* ---------- khung hình ---------- */

  private resize() {
    if (!this.host) return;
    const r = this.host.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const cap = [0.7, 1, 1.6][this.set.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, cap) * this.scale;
    this.w.resize(r.width, r.height, dpr);
  }

  private frame = (now: number) => {
    requestAnimationFrame(this.frame);
    const ms = now - this.last;
    this.last = now;
    if (!this.host || !this.visible || document.hidden) return;
    const dt = Math.min(0.066, ms / 1000);
    this.fps = lerp(this.fps, 1000 / Math.max(1, ms), 0.05);
    this.input.poll();
    if (!this.paused) {
      if (this.fight?.attract) {
        this.attractT -= dt;
        if (this.attractT <= 0 && !this.fight.show) this.nextAttract();
      }
      this.w.step(dt);
    }
    this.w.render();
    this.adapt(ms);
  };

  /** Máy yếu thì hạ độ phân giải để giữ 60 hình/giây; không bao giờ bỏ nét viền. */
  private adapt(ms: number) {
    if (ms > 200) return;
    this.slowN = ms > 21 ? this.slowN + 1 : Math.max(0, this.slowN - 2);
    this.fastN = ms < 17.6 ? this.fastN + 1 : 0;
    if (this.slowN > 40 && this.scale > 0.45) {
      this.scale = Math.max(0.45, this.scale * 0.85);
      this.slowN = this.fastN = 0;
      this.resize();
    } else if (this.fastN > 900 && this.scale < 1) {
      this.scale = Math.min(1, this.scale * 1.1);
      this.fastN = 0;
      this.resize();
    }
  }
  get renderScale() {
    return this.scale;
  }
}
export { THREE };
