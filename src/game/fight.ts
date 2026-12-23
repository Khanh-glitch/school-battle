import * as THREE from 'three';
import { L } from '../i18n';
import { Brain } from './ai';
import { CARDS, QUIZ, deal, type Card, type Quiz } from './cards';
import { IDLE, type Actor, type FighterId } from './cast';
import type { Character } from './character';
import { ARENA, FOE_SEATS, ROOM, type MoodId } from './classroom';
import { FIGHTERS, type Atk, type Dir, type El, type FighterDef } from './fighters';
import { INK_BLUE, INK_PINK, INK_RED, INK_WHITE, INK_YELLOW, type RGB } from './fx';
import { G } from './glsl';
import type { ClipName } from './poses';
import { ChalkShow, IntroShow, LookShow, WallShow, type Show } from './shows';
import { ULT_DMG, castSkill, castUlt } from './skills';
import { Stage } from './stage';
import { castTilt, grabImpact, shoot } from './tactics';
import { angDiff, clamp, damp, lerp, rng } from './util';
import type { Runner, World } from './world';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const a = V();
const b = V();

/** Overdrive costs, Storm-style. */
export const COST = { jutsu: 25, ult: 70, cdash: 12, charged: 8, cshur: 10, counter: 10 };
export const MAX_SUBS = 4;
export const AWAKE_TIME = 18;
export const AWAKE_AT = 0.38;

export type Btn = 'atk' | 'chakra' | 'jump' | 'shur' | 'tilt' | 'ult' | 'dash' | 'guard' | 'sit';
export type Cmd = 'jutsu' | 'ult' | 'cdash' | 'cshur';
export type St =
  | 'idle' | 'step' | 'jump' | 'land' | 'ndash' | 'cdash' | 'charge' | 'awaken' | 'windup'
  | 'atk' | 'chase' | 'air' | 'grab' | 'throw' | 'thrown' | 'shur' | 'tilt' | 'skill' | 'counter'
  | 'guard' | 'gstun' | 'hurt' | 'launch' | 'wall' | 'down' | 'up' | 'rebound' | 'sit' | 'ctrl' | 'ko';
export type Phase = 'intro' | 'fight' | 'warn' | 'cine' | 'quiz' | 'ko' | 'card' | 'over';
export type Ctrl = 'point' | 'sleep' | 'jacks' | 'hop' | 'laugh' | 'dizzy' | 'broken';

/** Virtual pad: keyboard, gamepad and touch all feed it. */
export interface Pad { x: number; y: number; held: Set<Btn>; pressed: Set<Btn> }
export const newPad = (): Pad => ({ x: 0, y: 0, held: new Set(), pressed: new Set() });

export interface Unit {
  i: 0 | 1;
  a: Actor;
  c: Character;
  def: FighterDef;
  hp: number;
  max: number;
  /** Overdrive 0–100 */
  od: number;
  subs: number;
  subT: number;
  guard: number;
  guardAt: number;
  /** uniform integrity 0–100; at 0 the uniform "breaks" */
  uni: number;
  broken: boolean;
  awake: number;
  awakeUsed: boolean;
  st: St;
  t: number;
  kx: number;
  kz: number;
  vy: number;
  mx: number;
  mz: number;
  sx: number;
  sy: number;
  buf: Partial<Record<Btn, number>>;
  held: Set<Btn>;
  /** chakra taps armed (1 = jutsu, 2 = ultimate) */
  tap: number;
  tapT: number;
  holdK: number;
  jumpTap: number;
  cur: Atk | null;
  route: Dir;
  idx: number;
  queue: Dir | null;
  hit: boolean;
  landed: boolean;
  blockedHit: boolean;
  aiDir: Dir;
  aiAlt: boolean;
  djump: boolean;
  charged: boolean;
  big: boolean;
  cdK: number;
  cdL: number;
  cdS: number;
  cdT: number;
  cdG: number;
  inv: number;
  crit: boolean;
  stun: number;
  counterT: number;
  burn: number;
  taken: number;
  takenDmg: number;
  noRebound: boolean;
  wallHit: boolean;
  fly: boolean;
  ctrl: { k: Ctrl; dur: number; path?: THREE.Vector3[]; d?: number; r?: number } | null;
  run: { dur: number; tick: (t: number, was: number) => void } | null;
  ban: { b: Btn; t: number } | null;
  rev: number;
  size: { k: number; t: number };
  haste: number;
  armor: number;
  still: number;
  brain: Brain | null;
  pad: Pad | null;
  mods: Set<string>;
  revived: boolean;
  wins: number;
  seat: number;
  stats: { dmg: number; best: number; perfect: number; caught: number; subs: number; cancels: number; counters: number; rebounds: number };
}

export interface SideHud {
  id: FighterId; alt: boolean; hp: number; max: number; od: number; subs: number; guard: number; uni: number; broken: boolean;
  awake: number; awakeReady: boolean; awakeUsed: boolean; k: number; l: number; shur: number; tilt: number; ban: Btn | null; crit: boolean; wins: number;
  combo: number; comboDmg: number; route: string; armed: number; ultKill: boolean; burn: boolean; mods: string[]; ctrl: Ctrl | null; mash: boolean;
}
export interface FinishInfo { id: FighterId; name: string; tech: string; quote: string }
export interface HudState {
  phase: Phase;
  side: [SideHud, SideHud];
  clock: number;
  round: number;
  teacher: 'write' | 'stop' | 'look' | 'none';
  warn: number;
  sat: [boolean, boolean];
  human: [boolean, boolean];
  toast: { id: number; text: string; side: 0 | 1 | -1; tone: 'good' | 'bad' | 'info' } | null;
  cards: Card[];
  picker: 0 | 1 | null;
  quiz: { q: Quiz; t: number; dur: number; side: 0 | 1; res: null | boolean; pick: number } | null;
  winner: 0 | 1 | null;
  stats: [Unit['stats'], Unit['stats']];
  banner: { id: number; text: string; sub: string } | null;
  finish: FinishInfo | null;
  train: boolean;
}

export interface FightOpts {
  p: [FighterId, FighterId];
  human: [Pad | null, Pad | null];
  level: number;
  mode: 'arcade' | 'vs' | 'duo' | 'train' | 'attract';
  mods?: [string[], string[]];
  mood?: MoodId;
  toWin?: number;
  cam?: 'solo' | 'side';
  intro?: boolean;
}

const SEATS: [number, number] = [FOE_SEATS[1], FOE_SEATS[0]];
const MOOD_NEXT: Record<MoodId, MoodId> = { dusk: 'day', day: 'night', night: 'dusk' };

export interface Ent {
  t: number;
  life: number;
  tick: (dt: number, t: number) => void | boolean;
  end?: () => void;
  /** projectiles can be deflected by dashes */
  proj?: { owner: 0 | 1; pos: THREE.Vector3 };
  dead?: boolean;
}

export interface HurtOpts {
  by?: Unit; kb?: number; up?: number; wall?: boolean; stop?: number; lvl?: 0 | 1 | 2; from?: THREE.Vector3; pop?: boolean; slam?: boolean;
  quiet?: boolean; keep?: boolean; stun?: number; uni?: number; el?: El; noRebound?: boolean;
}

export class Fight implements Runner {
  smooth = 9;
  phase: Phase = 'intro';
  units: [Unit, Unit];
  round = 1;
  clock = 90;
  ents: Ent[] = [];
  show: Show | null = null;
  quiz: HudState['quiz'] = null;
  winner: 0 | 1 | null = null;
  finish: FinishInfo | null = null;
  readonly attract: boolean;
  readonly stage: Stage;
  private toast: HudState['toast'] = null;
  private toastN = 0;
  private banner: HudState['banner'] = null;
  private bannerT = 0;
  private hudT = 0;
  private chalkT = 9;
  private warnT = 0;
  private warnDur = 1.2;
  private looks = 0;
  private camA = 0;
  private orbit = 0;
  private koT = 0;
  private koL: Unit | null = null;
  private tiltT = 0;
  private tiltDir = 1;
  private tiltOn: Unit | null = null;
  private wallHp = 2;
  cards: Card[] = [];
  picker: 0 | 1 | null = null;
  private cardT = 0;
  onHud: (h: HudState) => void = () => undefined;

  constructor(readonly w: World, readonly o: FightOpts) {
    this.attract = o.mode === 'attract';
    w.reset();
    w.setMood(o.mood ?? 'dusk');
    this.stage = w.stage;
    const mirror = o.p[0] === o.p[1];
    this.units = [this.make(0, w.actor(o.p[0], 0)), this.make(1, w.actor(o.p[1], 1, mirror))];
    w.teacherOn = !o.p.includes('sensei');
    w.teacher.root.visible = w.teacherOn;
    w.setBoard(o.p.includes('rin') ? 'chem' : o.p.includes('fumi') ? 'lit' : o.p.includes('shibu') ? 'eng' : 'math');
    w.writeP = 0.35;
    this.startRound(o.intro !== false && !this.attract && o.mode !== 'train');
  }

  private make(i: 0 | 1, act: Actor): Unit {
    const def = FIGHTERS[act.id];
    const pad = this.o.human[i];
    return {
      i, a: act, c: act.c, def, hp: def.hp, max: def.hp, od: 30, subs: MAX_SUBS, subT: 0, guard: 100, guardAt: 9, uni: 100, broken: false, awake: 0, awakeUsed: false,
      st: 'idle', t: 0, kx: 0, kz: 0, vy: 0, mx: 0, mz: 0, sx: 0, sy: 0, buf: {}, held: new Set(), tap: 0, tapT: 0, holdK: 0, jumpTap: 9,
      cur: null, route: 'n', idx: 0, queue: null, hit: false, landed: false, blockedHit: false, aiDir: 'n', aiAlt: false, djump: false, charged: false, big: false,
      cdK: 0, cdL: 0, cdS: 0, cdT: 0, cdG: 0, inv: 0, crit: false, stun: 0.36, counterT: 0, burn: 0, taken: 0, takenDmg: 0, noRebound: false, wallHit: false, fly: false,
      ctrl: null, run: null, ban: null, rev: 0, size: { k: 1, t: 0 }, haste: 0, armor: 0, still: 0, pad, brain: pad || this.o.mode === 'train' ? null : new Brain(this.o.level),
      mods: new Set(this.o.mods?.[i] ?? []), revived: false, wins: 0, seat: SEATS[i],
      stats: { dmg: 0, best: 0, perfect: 0, caught: 0, subs: 0, cancels: 0, counters: 0, rebounds: 0 },
    };
  }

  foe(u: Unit) {
    return this.units[1 - u.i];
  }
  get level() {
    return this.o.level;
  }

  /* ================================================================ */
  /* ROUNDS                                                            */
  /* ================================================================ */

  private startRound(intro: boolean) {
    const { w } = this;
    this.ents.forEach((e) => e.end?.());
    this.ents = [];
    this.stage.clear();
    w.domains.set(null);
    w.ghosts.clear();
    w.fx.clear();
    w.clearLens();
    w.room.fur.snap('arena', true);
    w.bubble.mesh.visible = false;
    w.slip.removeFromParent();
    this.quiz = null;
    this.finish = null;
    this.tiltT = 0;
    this.clock = 99;
    this.chalkT = this.round === 1 ? 11 : rng.range(9, 13);
    this.wallHp = 2;
    const X = [-1.9, 1.9];
    this.units.forEach((u, i) => {
      w.clean(u.a);
      u.max = u.def.hp + (u.mods.has('pan') ? 180 : 0);
      u.hp = u.max;
      u.od = Math.max(this.o.mode === 'train' ? 100 : Math.min(u.od, 50), u.mods.has('seat') ? 45 : 30);
      if (this.attract) u.od = 75 + i * 10;
      u.subs = MAX_SUBS;
      u.guard = 100;
      u.uni = 100;
      u.broken = false;
      u.awake = 0;
      u.awakeUsed = false;
      u.cdK = u.cdL = u.cdS = u.cdT = u.cdG = u.inv = u.vy = u.kx = u.kz = u.rev = u.haste = u.armor = u.taken = u.takenDmg = u.burn = u.counterT = u.tapT = u.tap = 0;
      u.size = { k: 1, t: 0 };
      u.ban = null;
      u.ctrl = null;
      u.run = null;
      u.crit = u.fly = u.wallHit = u.noRebound = false;
      u.a.root.visible = true;
      u.c.place(X[i], 0.6 - i * 0.9, i ? -Math.PI / 2 : Math.PI / 2, 0);
      this.idle(u, 0);
      u.c.faceTo(b.set(X[1 - i], 0, 0.6 - (1 - i) * 0.9));
    });
    w.writing = w.teacherOn;
    if (w.teacherOn) w.teacher.c.play('write', { fade: 0.1 });
    this.camA = Math.PI / 2;
    this.camera(true);
    w.dir.cut();
    this.phase = 'fight';
    w.snd.setMood(this.o.p.includes('sensei') ? 'boss' : 'fight');
    const round = L('', `Period ${this.round}`);
    if (intro) this.play(new IntroShow(w, this.units[0], this.units[1]), () => this.say(L('', 'FIGHT!'), round));
    else if (!this.attract) this.say(this.o.mode === 'train' ? L('', 'Study Hall') : round, this.o.mode === 'train' ? L('', 'Meters refill automatically') : L('', 'FIGHT!'));
    this.push();
  }

  say(text: string, sub = '') {
    this.banner = { id: ++this.toastN, text, sub };
    this.bannerT = 1.5;
    if (!this.attract) this.w.snd.gong();
    this.push();
  }
  tell(text: string, side: 0 | 1 | -1 = -1, tone: 'good' | 'bad' | 'info' = 'info') {
    this.toast = { id: ++this.toastN, text, side, tone };
    this.push();
  }

  play(s: Show, end?: () => void) {
    this.show = s;
    const was = this.phase;
    this.phase = 'cine';
    G.uFadeZ.value = 1.9;
    this.push();
    s.onEnd = () => {
      this.show = null;
      this.phase = was === 'cine' || was === 'warn' || was === 'quiz' ? 'fight' : was;
      this.w.clearLens();
      end?.();
      this.camera(true);
      this.w.dir.cut();
      this.push();
    };
  }
  /** Pre-render substitution cardboard standees so the first use never hitches. */
  prewarm() {
    for (const u of this.units) this.w.fx.standee(this.w.portrait(u.a, 'full'));
  }
  /** Skip a cinematic: fast-forward, still firing every cue. */
  skip() {
    const s = this.show;
    if (!s || s.t < 0.35) return;
    const w = this.w;
    w.snd.mute = true;
    for (let i = 0; i < 2400 && this.show === s; i++) s.update(1 / 60);
    w.snd.mute = this.attract;
    w.fx.clear();
    w.stop = 0;
    w.slow(1, 0);
  }

  /* ================================================================ */
  /* UPDATE                                                            */
  /* ================================================================ */

  update(dt: number, real: number) {
    this.hudT -= real;
    if (this.hudT <= 0) {
      this.hudT = 1 / 20;
      this.push();
    }
    if (this.bannerT > 0 && (this.bannerT -= real) <= 0) {
      this.banner = null;
      this.push();
    }
    for (const u of this.units) this.sense(u, dt, real);
    if (this.show) {
      this.smooth = 0;
      this.show.update(dt);
      return;
    }
    this.smooth = 9;
    if (this.phase === 'card') return this.cardPhase(real);
    if (this.phase === 'over') return this.camera(false);
    if (this.phase === 'quiz') return this.quizPhase(dt, real);
    if (this.phase === 'ko') this.koPhase(real);
    if (dt <= 0) return;
    if (this.phase === 'fight' && this.o.mode !== 'train') {
      this.clock -= dt;
      if (this.clock <= 0 && !this.attract) return this.timeUp();
    }
    if (this.phase !== 'ko') this.teacher(dt);
    if (this.show) return;
    for (const u of this.units) this.meters(u, dt);
    for (const u of this.units) this.control(u, dt);
    if (this.show || (this.phase as Phase) === 'quiz') return;
    for (const u of this.units) this.physics(u, dt);
    this.separate();
    this.stage.update(this, dt);
    this.ents = this.ents.filter((e) => {
      e.t += dt;
      const dead = e.dead || e.tick(dt, e.t) === false || e.t >= e.life;
      if (dead) e.end?.();
      return !dead;
    });
    if (this.show) return;
    this.roomTilt(dt);
    this.camera(false);
  }

  /* ---------- input buffer ---------- */

  /** Buffered presses survive hitstop, so inputs made during impact still come out. */
  private sense(u: Unit, dt: number, real: number) {
    for (const k of Object.keys(u.buf) as Btn[]) u.buf[k] = (u.buf[k] ?? 0) - (dt > 0 ? real : 0);
    if (dt > 0 && u.tapT > 0 && (u.tapT -= real) <= 0) u.tap = 0;
    u.jumpTap += dt;
    u.holdK = u.held.has('chakra') ? u.holdK + dt : 0;
    const p = u.pad;
    if (p) {
      const m = Math.hypot(p.x, p.y);
      for (let x of p.pressed) {
        // gamepad: a gentle stick tilt + attack = tilt move
        if (x === 'atk' && m > 0.25 && m < 0.72) x = 'tilt';
        if (x === 'chakra') {
          u.tap = u.tapT > 0 ? u.tap + 1 : 1;
          u.tapT = 0.6;
        }
        u.buf[x] = 0.22;
      }
      p.pressed.clear();
      u.held = p.held;
      const e = this.w.dir.cam.matrixWorld.elements;
      const rx = e[0];
      const rz = e[2];
      const l = Math.hypot(rx, rz) || 1;
      const k = m > 1 ? 1 / m : m < 0.2 ? 0 : 1;
      const s = u.rev > 0 ? -1 : 1;
      u.sx = p.x * s;
      u.sy = p.y * s;
      const X = p.x * k * s;
      const Y = -p.y * k * s;
      u.mx = (X * rx + Y * rz) / l;
      u.mz = (X * rz - Y * rx) / l;
    } else if (u.brain) {
      u.brain.think(this, u, this.foe(u), dt);
    } else u.mx = u.mz = 0;
  }
  press(u: Unit, x: Btn) {
    if (x === 'chakra') {
      u.tap = u.tapT > 0 ? u.tap + 1 : 1;
      u.tapT = 0.6;
    }
    u.buf[x] = 0.14;
  }
  /** AI shortcut for the chakra command inputs. */
  cmd(u: Unit, c: Cmd) {
    u.tap = c === 'ult' ? 2 : 1;
    u.tapT = 0.5;
    u.buf[c === 'cdash' ? 'jump' : c === 'cshur' ? 'shur' : 'atk'] = 0.2;
  }
  private take(u: Unit, x: Btn) {
    if ((u.buf[x] ?? 0) <= 0) return false;
    u.buf[x] = 0;
    if (u.ban?.b === x) {
      this.w.snd.buzz();
      this.tell(L('', 'School rules: that button is banned!'), u.i, 'bad');
      return false;
    }
    return true;
  }
  private peek(u: Unit, x: Btn) {
    return (u.buf[x] ?? 0) > 0 && u.ban?.b !== x;
  }
  /** Which chakra command is waiting in the buffer, if any. */
  private peekCmd(u: Unit): Cmd | null {
    const taps = u.tapT > 0 ? u.tap : u.held.has('chakra') ? 1 : 0;
    if (!taps) return null;
    if (this.peek(u, 'atk')) return taps >= 2 ? 'ult' : 'jutsu';
    if (this.peek(u, 'jump')) return 'cdash';
    if (this.peek(u, 'shur')) return 'cshur';
    return null;
  }
  private eatCmd(u: Unit) {
    u.tap = 0;
    u.tapT = 0;
    u.holdK = 0;
    u.buf.atk = u.buf.jump = u.buf.shur = u.buf.chakra = u.buf.ult = 0;
  }
  private tryCommand(u: Unit, v: Unit) {
    const c = this.peekCmd(u);
    return c ? this.execute(u, v, c, false) : false;
  }
  private dirOf(u: Unit): Dir {
    if (!u.pad) return u.aiDir;
    return u.sy < -0.5 ? 'u' : u.sy > 0.5 ? 'd' : 'n';
  }

  private execute(u: Unit, v: Unit, c: Cmd, cancel: boolean): boolean {
    const { w } = this;
    if (u.ban?.b === 'chakra') {
      this.eatCmd(u);
      w.snd.buzz();
      this.tell(L('', 'School rules: Overdrive is banned!'), u.i, 'bad');
      return false;
    }
    if (u.od < COST[c]) {
      this.eatCmd(u);
      if (u.pad) {
        w.snd.buzz();
        this.tell(c === 'ult' ? L('', 'Ultimate needs 70 Overdrive — hold K to charge') : L('', 'Not enough Overdrive — hold K to charge'), u.i, 'bad');
      }
      return false;
    }
    this.eatCmd(u);
    if (cancel) {
      u.stats.cancels++;
      w.fx.ring(u.c.head(V()), 0.8, 0.22, [1, 1, 1], false);
      const label = c === 'ult' ? 'SECRET CANCEL!' : c === 'jutsu' ? 'JUTSU CANCEL!' : c === 'cdash' ? 'DASH CANCEL!' : 'THROW CANCEL!';
      if (!this.attract) w.fx.text(label, { at: u.c.head(V()).add(V(0, 0.42, 0)), size: 0.2, a: INK_WHITE[0], b: u.def.rgb, life: 0.55, tilt: 0.08 });
      // the golden zone guarantees the follow-up: hold the victim in hitstun
      if (v.st === 'hurt' && (c === 'ult' || c === 'jutsu')) v.stun = Math.max(v.stun, v.t + (c === 'ult' ? 0.95 : 0.85));
    }
    if (c === 'jutsu') {
      u.od -= COST.jutsu;
      this.windup(u, v);
    } else if (c === 'ult') castUlt(this, u, v);
    else if (c === 'cdash') {
      u.od -= COST.cdash;
      this.cdash(u);
    } else {
      u.od -= COST.cshur;
      this.shuriken(u, v, true);
    }
    return true;
  }

  /* ---------- meters ---------- */

  private meters(u: Unit, dt: number) {
    const { w } = this;
    u.t += dt;
    u.inv = Math.max(0, u.inv - dt);
    const cd = dt * (u.mods.has('warm') ? 1.4 : 1);
    u.cdK = Math.max(0, u.cdK - cd);
    u.cdL = Math.max(0, u.cdL - cd);
    u.cdS = Math.max(0, u.cdS - cd);
    u.cdT = Math.max(0, u.cdT - cd);
    u.cdG = Math.max(0, u.cdG - cd);
    u.counterT = Math.max(0, u.counterT - dt);
    u.rev = Math.max(0, u.rev - dt);
    u.haste = Math.max(0, u.haste - dt);
    u.armor = Math.max(0, u.armor - dt);
    u.guardAt += dt;
    if (u.ban && (u.ban.t -= dt) <= 0) u.ban = null;
    if (u.st !== 'guard' && u.st !== 'gstun') u.guard = Math.min(100, u.guard + dt * 16);
    u.subT -= dt;
    if (u.subT <= 0) u.subs = Math.min(MAX_SUBS, u.subs + dt * (u.mods.has('proxy') ? 0.19 : 0.095));
    if (this.phase === 'fight' && u.awake <= 0) u.od = Math.min(100, u.od + dt * 1.6);
    if (u.size.t > 0) {
      u.size.t -= dt;
      if (u.size.t <= 0) {
        w.fx.smoke(u.c.pos, 9, { spread: 1.8, size: 0.26 });
        u.size.k = 1;
      }
    }
    const s = u.c.root.scale.x;
    if (Math.abs(s - u.size.k) > 0.002) u.c.root.scale.setScalar(damp(s, u.size.k, 14, dt));
    u.still = u.st === 'idle' && !u.mx && !u.mz ? u.still + dt : 0;
    if (u.still > 1 && u.mods.has('nap')) u.hp = Math.min(u.max, u.hp + dt * 26);
    if (this.o.mode === 'train') {
      if (u.taken === 0) {
        u.hp = Math.min(u.max, u.hp + dt * 700);
        u.uni = Math.min(100, u.uni + dt * 60);
        if (u.broken && u.uni >= 100) {
          u.broken = false;
          u.c.u.uScuff.value = 0;
        }
      }
      u.od = 100;
      u.subs = MAX_SUBS;
      u.awakeUsed = false;
    }
    const tick = (k: number) => Math.floor(u.t * k) !== Math.floor((u.t - dt) * k);
    if (u.burn > 0) {
      const moving = u.st === 'ndash' || u.st === 'step' || u.st === 'cdash' || u.st === 'jump';
      u.burn -= dt * (moving ? 3.5 : 1);
      if (tick(9)) w.fx.smoke(u.c.pos.clone().setY(u.c.pos.y + rng.range(0.4, 1.4)), 1, { spread: 0.3, size: 0.13, up: 2.4, life: 0.4, col: rng.pick([[1, 0.55, 0.15], [1, 0.8, 0.25]] as RGB[]) });
      if (tick(4) && this.o.mode !== 'train' && !this.attract) u.hp = Math.max(1, u.hp - 5);
    }
    if (u.awake > 0) {
      u.awake -= dt;
      if (tick(10)) w.fx.streaks(a.copy(u.c.pos).setY(u.c.pos.y + rng.range(0.2, 1.3)), 2, 2.4, [u.def.rgb, [1, 1, 1]], b.set(0, 1, 0));
      if (tick(2) && u.st !== 'thrown') w.ghosts.spawn(u.a, u.def.rgb, 0.3);
      if (u.awake <= 0) {
        this.tell(L('', `${u.def.name}'s awakening wore off`), u.i, 'info');
        w.resetRim(u.a);
      }
    }
    const rim = u.c.u.uRimCol.value;
    if (u.crit && Math.floor(w.now * 12) % 2) rim.set(1.6, 1.3, 0.35);
    else if (u.crit) rim.set(1, 0.7, 0.2);
    else if (u.awake > 0) rim.set(u.def.rgb[0] * 1.3, u.def.rgb[1] * 1.3, u.def.rgb[2] * 1.3);
    if (!['hurt', 'launch', 'wall', 'ctrl', 'down', 'thrown'].includes(u.st) && u.taken) {
      const f = this.foe(u);
      f.stats.best = Math.max(f.stats.best, u.taken);
      u.taken = 0;
      u.takenDmg = 0;
      u.wallHit = false;
    }
  }

  set(u: Unit, st: St, clip?: ClipName, fade = 0.05, speed = 1) {
    u.st = st;
    u.t = 0;
    u.hit = u.landed = u.blockedHit = false;
    if (st !== 'skill' && st !== 'tilt') u.run = null;
    if (st !== 'ctrl') u.ctrl = null;
    u.c.resetStretch();
    if (clip) u.c.play(clip, { fade, restart: true, speed });
  }
  idle(u: Unit, fade = 0.12) {
    this.set(u, 'idle', IDLE[u.def.id], fade);
    u.idx = 0;
    u.cur = null;
    u.queue = null;
    if (u.a.weapon) u.a.weapon.visible = true;
    if (u.a.book) u.a.book.visible = false;
    u.c.setFace(u.hp < u.max * 0.25 ? 'pain' : 'angry');
  }
  /** End of a technique: fall if airborne, otherwise return to stance. */
  endTech(u: Unit) {
    if (u.c.pos.y > 0.08) {
      this.set(u, 'jump', 'fall', 0.08);
      u.vy = 0;
    } else {
      u.c.pos.y = 0;
      this.idle(u, 0.1);
    }
  }
  gain(u: Unit, n: number) {
    if (u.awake > 0) n *= 0.5;
    u.od = clamp(u.od + n, 0, 100);
  }
  dist(u = this.units[0], v = this.units[1]) {
    return Math.hypot(u.c.pos.x - v.c.pos.x, u.c.pos.z - v.c.pos.z);
  }
  speedMul(u: Unit) {
    return (u.haste > 0 ? 1.22 : 1) * (u.awake > 0 ? 1.1 : 1);
  }
  private moveSpeed(u: Unit) {
    return u.def.speed * (u.haste > 0 ? 1.5 : 1) * (u.mods.has('fric') ? 1.22 : 1) * (u.size.k < 0.8 ? 1.15 : 1) * (u.awake > 0 ? (u.def.id === 'shibu' ? 1.35 : 1.2) : 1);
  }
  private lean(u: Unit): 'n' | 'f' | 'b' {
    const m = Math.hypot(u.mx, u.mz);
    if (m < 0.3) return 'n';
    const v = this.foe(u);
    a.copy(v.c.pos).sub(u.c.pos).setY(0).normalize();
    const d = (a.x * u.mx + a.z * u.mz) / m;
    return d > 0.55 ? 'f' : d < -0.55 ? 'b' : 'n';
  }

  /* ================================================================ */
  /* STATE MACHINE                                                     */
  /* ================================================================ */

  private control(u: Unit, dt: number) {
    const v = this.foe(u);
    const { w } = this;
    if (this.phase === 'ko') return this.koControl(u, dt);
    switch (u.st) {
      case 'idle':
        this.free(u, v, dt);
        break;
      case 'step': {
        const k = u.t / 0.24;
        if (k < 1) {
          const sp = (u.haste > 0 || u.mods.has('fric') ? 14 : 11.5) * (1 - k * 0.45);
          u.c.pos.x += u.kx * sp * dt;
          u.c.pos.z += u.kz * sp * dt;
          if (Math.floor(u.t * 16) !== Math.floor((u.t - dt) * 16)) w.ghosts.spawn(u.a, u.def.rgb, 0.18);
        }
        if (u.t > 0.08 && this.tryCommand(u, v)) break;
        if (u.t > 0.1 && this.peek(u, 'atk')) {
          u.kx = u.kz = 0;
          this.attack(u, v);
        } else if (u.t > 0.27) {
          u.kx = u.kz = 0;
          this.idle(u, 0.08);
        }
        break;
      }
      case 'jump':
        this.updateJump(u, v, dt);
        break;
      case 'land':
        if (this.tryCommand(u, v)) break;
        if (u.t > 0.08 || (u.t > 0.03 && this.peek(u, 'atk'))) this.idle(u, 0.05);
        break;
      case 'ndash':
        this.updateNdash(u, v, dt);
        break;
      case 'cdash':
        this.updateCdash(u, v, dt);
        break;
      case 'charge':
        this.updateCharge(u, v, dt);
        break;
      case 'awaken':
        if (u.t > 0.95) this.endTech(u);
        break;
      case 'windup':
        u.c.faceTo(v.c.pos, 0.4);
        if (u.t >= 0.2) this.jutsuFire(u, v);
        break;
      case 'atk':
        this.attacking(u, v);
        break;
      case 'chase': {
        const k = clamp(u.t / 0.13);
        const back = a.copy(u.c.pos).sub(v.c.pos).setY(0).normalize().multiplyScalar(0.95);
        u.c.pos.lerp(b.copy(v.c.pos).add(back), k * 0.5 + 0.1);
        u.c.pos.y = lerp(u.c.pos.y, Math.max(1.1, v.c.pos.y), k);
        v.vy = Math.max(v.vy, 0.4);
        u.c.faceTo(v.c.pos);
        if (u.t > 0.13) this.airSwing(u, v, 0);
        break;
      }
      case 'air':
        this.airAttack(u, v, dt);
        break;
      case 'grab':
        this.updateGrab(u, v);
        break;
      case 'throw':
        this.updateThrow(u, v);
        break;
      case 'thrown':
        if (v.st !== 'throw') {
          this.set(u, 'launch', 'launch', 0.05);
          u.vy = 2;
        }
        break;
      case 'shur':
        this.updateShur(u, v, dt);
        break;
      case 'skill':
      case 'tilt': {
        const r = u.run;
        if (!r) return this.endTech(u);
        r.tick(u.t, u.t - dt);
        const st = u.st as St;
        if ((st === 'skill' || st === 'tilt') && u.t >= r.dur) this.endTech(u);
        break;
      }
      case 'counter':
        if (u.t > 0.38) this.idle(u, 0.1);
        break;
      case 'guard': {
        u.c.yaw += angDiff(u.c.yaw, Math.atan2(v.c.pos.x - u.c.pos.x, v.c.pos.z - u.c.pos.z)) * Math.min(1, dt * 14);
        if (this.take(u, 'sit')) this.sit(u);
        else if (this.peekCmd(u) === 'cdash') this.execute(u, v, 'cdash', false);
        else if (this.peek(u, 'jump')) this.counterStance(u);
        else if (this.take(u, 'dash')) this.step(u, v);
        else if (this.tryCommand(u, v)) break;
        else if (u.t > 0.04 && this.peek(u, 'atk')) this.grab(u, v);
        else if (!u.held.has('guard') && u.t > 0.1) this.idle(u, 0.08);
        break;
      }
      case 'gstun':
        if (u.t > 0.2) {
          if (u.held.has('guard')) this.set(u, 'guard', 'block', 0.08);
          else this.idle(u, 0.08);
        }
        break;
      case 'hurt':
        this.trySub(u, v);
        if (u.st === 'hurt' && u.t > u.stun) this.endTech(u);
        break;
      case 'launch':
      case 'wall':
        this.trySub(u, v);
        if (u.st === 'launch') this.tryRebound(u);
        if (u.st === 'wall' && u.t > 0.58) {
          this.set(u, 'launch', 'launch', 0.05);
          u.vy = 0.5;
          u.fly = false;
        }
        break;
      case 'rebound':
        if (u.t > 0.28 && this.peek(u, 'atk') && u.c.pos.y > 0.4) this.airOpen(u, v);
        break;
      case 'down':
        if (u.t > 0.18 && (this.take(u, 'dash') || this.take(u, 'guard') || this.take(u, 'jump'))) {
          this.set(u, 'up', 'getup', 0.04, 1.6);
          u.inv = 0.55;
        } else if (u.t > (this.phase === 'warn' ? 1.1 : 0.62)) {
          this.set(u, 'up', 'getup', 0.05);
          u.inv = 0.62;
        }
        break;
      case 'up':
        if (u.t > 0.4) this.idle(u, 0.1);
        break;
      case 'sit': {
        const wake = u.t > 0.18 && this.phase === 'fight' && (this.peek(u, 'atk') || this.peek(u, 'dash') || this.peek(u, 'guard') || this.peek(u, 'jump') || this.peek(u, 'shur') || this.peek(u, 'chakra') || this.take(u, 'sit') || (u.t > 0.4 && Math.hypot(u.mx, u.mz) > 0.5));
        if (wake || (this.phase === 'warn' && u.t > 0.25 && this.take(u, 'sit'))) this.stand(u);
        break;
      }
      case 'ctrl':
        this.controlled(u, v, dt);
        break;
      default:
    }
  }

  private free(u: Unit, v: Unit, dt: number) {
    if (this.take(u, 'sit')) return this.sit(u);
    if (this.take(u, 'ult')) return void this.execute(u, v, 'ult', false);
    if (this.tryCommand(u, v)) return;
    const guarding = u.held.has('guard') && u.ban?.b !== 'guard';
    if (guarding && this.peek(u, 'atk')) return this.grab(u, v);
    if (guarding) {
      this.set(u, 'guard', 'block', 0.03);
      u.guardAt = 0;
      u.buf.guard = 0;
      return;
    }
    if (this.take(u, 'jump')) {
      if (u.jumpTap < 0.28) return this.ndash(u);
      u.jumpTap = 0;
      return this.jump(u, false);
    }
    if (this.take(u, 'dash')) return this.step(u, v);
    if (this.take(u, 'tilt')) return this.useTilt(u, v);
    if (this.take(u, 'shur')) return this.shuriken(u, v, false);
    if (this.peek(u, 'atk')) return this.attack(u, v);
    if (u.held.has('chakra') && u.holdK > 0.24) return this.charge(u);
    const m = Math.hypot(u.mx, u.mz);
    const c = u.c;
    if (m > 0.2) {
      const yaw = Math.atan2(u.mx, u.mz);
      c.yaw += angDiff(c.yaw, yaw) * Math.min(1, dt * 15);
      const sp = this.moveSpeed(u) * Math.min(1, m) * dt;
      c.pos.x += Math.sin(c.yaw) * sp;
      c.pos.z += Math.cos(c.yaw) * sp;
      c.play(u.def.id === 'sensei' ? 'glide' : 'run', { speed: u.haste > 0 || u.awake > 0 ? 1.6 : 1.12 });
      if (Math.floor(u.t * 5) !== Math.floor((u.t - dt) * 5) && u.def.id !== 'sensei') {
        this.w.fx.smoke(c.pos, 1, { spread: 0.5, size: 0.12, life: 0.35, up: 0.4 });
        this.w.snd.foot();
      }
    } else {
      c.play(IDLE[u.def.id], { fade: 0.12 });
      c.yaw += angDiff(c.yaw, Math.atan2(v.c.pos.x - c.pos.x, v.c.pos.z - c.pos.z)) * Math.min(1, dt * 11);
    }
  }

  reach(u: Unit) {
    const awake = u.awake > 0 ? (u.def.id === 'shino' || u.def.id === 'fumi' || u.def.id === 'rei' ? 1.25 : 1.1) : 1;
    return (u.mods.has('ruler') ? 1.4 : 1) * awake * Math.max(0.8, u.c.root.scale.x);
  }

  /* ---------- movement ---------- */

  /** Ninja Move: a short side-step with invulnerability. */
  private step(u: Unit, v: Unit) {
    const { w } = this;
    let x = u.mx;
    let z = u.mz;
    const m = Math.hypot(x, z);
    if (m < 0.25) {
      a.copy(v.c.pos).sub(u.c.pos).setY(0).normalize();
      x = a.x;
      z = a.z;
    } else {
      x /= m;
      z /= m;
    }
    const f = this.lean(u);
    this.set(u, 'step', f === 'f' || m < 0.25 ? 'run' : 'dodge', 0.02, 1.7);
    u.kx = x;
    u.kz = z;
    u.inv = Math.max(u.inv, 0.19);
    if (f !== 'b') u.c.yaw = Math.atan2(x, z);
    w.snd.dash();
    w.fx.smoke(u.c.pos, 5, { spread: 1.5, size: 0.2, life: 0.45 });
    w.fx.streaks(a.copy(u.c.pos).setY(0.9), 7, 6, [[1, 1, 1], u.def.rgb], b.set(-x, 0.05, -z));
  }

  private jump(u: Unit, second: boolean) {
    const { w } = this;
    this.set(u, 'jump', 'jump', 0.03);
    u.vy = second ? 6.4 : 7.4;
    if (!second) u.djump = false;
    else w.fx.ring(u.c.pos, 0.9, 0.25);
    w.snd.whoosh(1.5);
    if (!second) w.fx.smoke(u.c.pos, 4, { spread: 1.3, size: 0.16, life: 0.4 });
  }
  private updateJump(u: Unit, v: Unit, dt: number) {
    u.vy -= 19 * dt;
    u.c.pos.y += u.vy * dt;
    if (u.vy < 0 && u.c.clipName === 'jump') u.c.play('fall', { fade: 0.12 });
    const m = Math.hypot(u.mx, u.mz);
    if (m > 0.2) {
      u.c.pos.x += (u.mx / m) * 4.6 * dt;
      u.c.pos.z += (u.mz / m) * 4.6 * dt;
      u.c.faceTo(b.set(u.c.pos.x + u.mx, 0, u.c.pos.z + u.mz), 0.15);
    } else u.c.faceTo(v.c.pos, 0.2);
    if (this.take(u, 'ult')) return void this.execute(u, v, 'ult', false);
    if (this.tryCommand(u, v)) return;
    if (this.peek(u, 'atk')) return this.airOpen(u, v);
    if (this.take(u, 'shur')) return this.shuriken(u, v, false);
    if (this.take(u, 'tilt')) return this.useTilt(u, v);
    if (this.take(u, 'jump')) {
      if (u.jumpTap < 0.28) return this.ndash(u);
      u.jumpTap = 0;
      if (!u.djump) {
        u.djump = true;
        return this.jump(u, true);
      }
    }
    if (this.take(u, 'dash')) return this.ndash(u);
    if (u.c.pos.y <= 0 && u.vy < 0) {
      u.c.pos.y = 0;
      u.vy = 0;
      this.set(u, 'land', 'land', 0.04);
      this.w.fx.smoke(u.c.pos, 4, { spread: 1.6, size: 0.16, life: 0.4 });
      this.w.snd.foot();
    }
  }

  /** Ninja Dash (double-tap jump): homing, deflects thrown tools. */
  private ndash(u: Unit) {
    const { w } = this;
    const v = this.foe(u);
    this.set(u, 'ndash', 'ndash', 0.03);
    u.jumpTap = 9;
    u.inv = Math.max(u.inv, 0.08);
    u.c.faceTo(v.c.pos);
    w.snd.dash();
    w.fx.ring(u.c.pos.clone().setY(u.c.pos.y + 1), 0.9, 0.22, [1, 1, 1], false);
    w.fx.smoke(u.c.pos, 5, { spread: 1.7, size: 0.18, life: 0.4 });
  }
  private updateNdash(u: Unit, v: Unit, dt: number) {
    const { w } = this;
    u.c.faceTo(v.c.pos, 0.35);
    const d = this.dist(u, v);
    const st = Math.min(Math.max(0, d - 1.0), 14.5 * dt);
    u.c.pos.x += Math.sin(u.c.yaw) * st;
    u.c.pos.z += Math.cos(u.c.yaw) * st;
    u.c.pos.y += (v.c.pos.y - u.c.pos.y) * Math.min(1, dt * 7);
    this.deflect(u);
    if (Math.floor(u.t * 18) !== Math.floor((u.t - dt) * 18)) {
      w.ghosts.spawn(u.a, u.def.rgb, 0.2);
      w.fx.streaks(a.copy(u.c.pos).setY(u.c.pos.y + 0.9), 2, 3, [[1, 1, 1], u.def.rgb], b.set(-Math.sin(u.c.yaw), 0, -Math.cos(u.c.yaw)));
    }
    if (this.tryCommand(u, v)) return;
    if (this.take(u, 'jump')) return this.jump(u, false);
    if (this.peek(u, 'atk') && (d < 2.2 || u.t > 0.3)) {
      if (u.c.pos.y > 0.4) this.airOpen(u, v);
      else {
        u.c.pos.y = 0;
        this.attack(u, v);
      }
      return;
    }
    if (u.t > 0.45 || d < 1.05) this.endTech(u);
  }

  /** Chakra Dash (K → Space): crosses the whole room, swats projectiles, resets strings. */
  private cdash(u: Unit) {
    const { w } = this;
    const v = this.foe(u);
    this.set(u, 'cdash', 'cdash', 0.02);
    u.charged = false;
    u.c.faceTo(v.c.pos);
    u.c.setFace('shout', true);
    w.snd.suck(0.14);
    w.snd.glint();
    w.fx.ring(u.c.pos.clone().setY(u.c.pos.y + 1), 1.3, 0.28, u.def.rgb, false);
    w.fx.flare(u.c.head(V()), 0.45, u.def.rgb);
    if (!this.attract) w.lines(0.45, u.def.rgb, 0.36);
  }
  private updateCdash(u: Unit, v: Unit, dt: number) {
    const { w } = this;
    const start = u.charged ? 0.3 : 0.12;
    if (u.t < start) {
      u.c.faceTo(v.c.pos, 0.5);
      if (!u.charged && u.t > 0.09 && u.held.has('jump') && u.od >= COST.charged) {
        u.od -= COST.charged;
        u.charged = true;
        w.snd.heavy();
        w.fx.flare(u.c.head(V()), 0.8, [1, 1, 1]);
        w.fx.ring(u.c.pos, 2.2, 0.35, u.def.rgb);
      }
      return;
    }
    if (u.t - dt < start) {
      w.snd.dash();
      w.fx.burst(u.c.pos.clone().setY(u.c.pos.y + 1), 0.7, u.def.rgb, 0.12);
    }
    if (this.take(u, 'guard')) return this.endTech(u);
    const speed = u.charged ? 27 : 20;
    const d = this.dist(u, v);
    u.c.faceTo(v.c.pos, u.charged ? 0.6 : 0.35);
    const st = Math.min(Math.max(0, d - 0.85), speed * dt);
    u.c.pos.x += Math.sin(u.c.yaw) * st;
    u.c.pos.z += Math.cos(u.c.yaw) * st;
    u.c.pos.y += clamp(v.c.pos.y - u.c.pos.y, -speed * 0.6 * dt, speed * 0.6 * dt);
    this.deflect(u);
    if (Math.floor(u.t * 30) !== Math.floor((u.t - dt) * 30)) {
      w.ghosts.spawn(u.a, u.def.rgb, 0.24);
      w.fx.streaks(a.copy(u.c.pos).setY(u.c.pos.y + rng.range(0.3, 1.4)), 3, 5, [[1, 1, 1], u.def.rgb, [0.08, 0.05, 0.1]], b.set(-Math.sin(u.c.yaw), 0, -Math.cos(u.c.yaw)));
    }
    if (d < 1.2 && Math.abs(v.c.pos.y - u.c.pos.y) < 1.5) return this.cdashHit(u, v);
    if (u.t > start + 0.55) this.endTech(u);
  }
  private cdashHit(u: Unit, v: Unit) {
    const k = u.charged;
    const at: Atk = { clip: 'cdash', su: 0, rec: 0, dmg: k ? 58 : 36, stop: k ? 5 : 4, stun: k ? 40 : 30, kb: k ? 6 : 1.2, reach: 9, lvl: k ? 2 : 1, guard: k ? 34 : 14, uni: k ? 10 : 5, up: k ? 5.5 : undefined, wall: k };
    this.land(u, v, at);
    if (u.st === 'cdash') this.endTech(u);
  }

  private deflect(u: Unit) {
    const { w } = this;
    for (const e of this.ents) {
      if (!e.proj || e.proj.owner === u.i || e.dead) continue;
      if (e.proj.pos.distanceTo(a.copy(u.c.pos).setY(u.c.pos.y + 1)) > 1.45) continue;
      e.dead = true;
      w.snd.parry();
      w.fx.burst(e.proj.pos, 0.55, [0.85, 0.95, 1]);
      w.fx.streaks(e.proj.pos, 10, 8, [[1, 1, 1], u.def.rgb]);
      w.fx.text('DEFLECT!', { at: e.proj.pos.clone().add(V(0, 0.45, 0)), size: 0.2, a: INK_WHITE[0], b: INK_BLUE[1], life: 0.45 });
    }
  }

  /* ---------- overdrive & awakening ---------- */

  private charge(u: Unit) {
    this.set(u, 'charge', 'charge', 0.08);
    u.c.setFace('shout');
    this.w.snd.drone(0.7);
  }
  private updateCharge(u: Unit, v: Unit, dt: number) {
    const { w } = this;
    if (this.tryCommand(u, v)) return;
    if (!u.held.has('chakra') || this.take(u, 'guard')) return this.idle(u, 0.08);
    if (this.peek(u, 'atk') || this.peek(u, 'jump') || this.peek(u, 'dash') || this.peek(u, 'shur')) return this.idle(u, 0.05);
    u.od = Math.min(100, u.od + dt * (u.mods.has('warm') ? 46 : 36));
    if (Math.floor(u.t * 12) !== Math.floor((u.t - dt) * 12)) {
      w.fx.streaks(a.copy(u.c.pos).add(b.set(rng.range(-0.45, 0.45), rng.range(0, 0.5), rng.range(-0.45, 0.45))), 2, 3, [u.def.rgb, [1, 1, 1]], V(0, 1, 0));
      if (Math.floor(u.t * 3) !== Math.floor((u.t - dt) * 3)) w.fx.ring(u.c.pos, 1.3, 0.35, u.def.rgb);
    }
    if (!u.awakeUsed && u.hp <= u.max * AWAKE_AT && u.t > 0.8) this.awaken(u);
  }
  private awaken(u: Unit) {
    const { w } = this;
    u.awakeUsed = true;
    u.awake = AWAKE_TIME;
    u.od = Math.max(u.od, 70);
    u.tapT = u.tap = 0;
    this.set(u, 'awaken', 'awaken', 0.04);
    u.inv = 1.1;
    u.c.setFace('shout', true);
    w.slow(0.25, 0.55);
    w.snd.boom();
    w.snd.gong();
    w.zoom(0.2);
    w.dir.shake(0.55);
    if (!this.attract) w.lines(1, u.def.rgb, 0.24);
    w.impact([2, 1], u.c.head(V()));
    w.fx.ring(u.c.pos, 4, 0.55, u.def.rgb);
    w.fx.cubesBurst(u.c.pos.clone().setY(0.2), 26, 6);
    w.fx.smoke(u.c.pos, 18, { ring: true, spread: 5, size: 0.34, up: 1.2 });
    w.fx.crack(u.c.pos, 1.4, 5);
    w.room.fur.blast(u.c.pos, 3.4, 2.6, rng);
    w.onBanner({ kind: 'title', name: u.def.awaken.name, sub: 'AWAKENING', col: u.def.col });
    this.ents.push({ t: 0, life: 1.3, tick: () => undefined, end: () => w.onBanner(null) });
    const v = this.foe(u);
    if (this.dist() < 2.8 && !['down', 'up', 'ko', 'thrown'].includes(v.st) && v.inv <= 0) this.hurt(v, 24, { by: u, kb: 10, lvl: 1, stun: 0.42, stop: 4 });
  }

  /* ---------- offence ---------- */

  attack(u: Unit, v: Unit) {
    u.buf.atk = 0;
    u.idx = 0;
    u.route = 'n';
    if (v.st === 'launch' && v.c.pos.y > 0.5 && this.dist(u, v) < 3.8) return this.chase(u);
    this.swing(u, this.moveAt(u, 0));
  }
  private moveAt(u: Unit, i: number): Atk {
    const m = u.def.moves;
    return i < 2 ? m.open[i] : (u.route === 'u' ? m.u : u.route === 'd' ? m.d : m.n)[i - 2];
  }
  private swing(u: Unit, at: Atk) {
    const v = this.foe(u);
    u.cur = at;
    u.queue = null;
    const d = this.dist(u, v);
    if (d < 5) u.c.faceTo(v.c.pos);
    const sp = this.speedMul(u);
    this.set(u, 'atk', at.clip, 0.02, sp);
    u.c.setFace(at.lvl === 2 ? 'shout' : 'angry');
    this.w.snd.whoosh(at.lvl === 2 ? 0.7 : 1.1);
    let kv = at.step ?? 2.4;
    if (d < 1.15) kv *= 0.15;
    else if (d > 1.45 && d < 4.2) kv = Math.max(kv, (d - 1.2) * 9);
    u.kx = Math.sin(u.c.yaw) * kv;
    u.kz = Math.cos(u.c.yaw) * kv;
    if (at.smear) u.c.stretch(at.smear, Math.max(0, at.su / 60 / sp - 0.05), 0.11);
  }
  private nextHit(u: Unit) {
    const dir = u.queue ?? 'n';
    u.idx++;
    if (u.idx === 2) u.route = dir;
    this.swing(u, this.moveAt(u, u.idx));
  }

  private attacking(u: Unit, v: Unit) {
    const at = u.cur!;
    const f = u.t * this.speedMul(u) * 60;
    if (this.take(u, 'sit')) return this.sit(u);
    if (!u.hit && f >= at.su) {
      u.hit = true;
      this.strike(u, v, at);
      if (u.st !== 'atk') return;
    }
    if (f > 2 && this.peek(u, 'atk') && u.tapT <= 0 && !u.held.has('chakra')) {
      u.buf.atk = 0;
      u.queue = this.dirOf(u);
    }
    const connected = u.landed || u.blockedHit;
    if (u.hit && connected && f >= at.su + 2 && this.cancels(u, v)) return;
    const last = u.idx >= 4;
    if (last && u.route === 'u' && u.landed && v.st === 'launch' && (u.queue || this.peek(u, 'atk')) && f > at.su + 9) return this.chase(u);
    if (u.queue && !last && f >= (connected ? at.su + 7 : at.rec - 5)) return this.nextHit(u);
    if (f >= at.rec) this.endTech(u);
  }

  /** Cancel windows: jutsu/ultimate in the Golden Zone (hits 2–4); dash, jump and throw cancels on contact. */
  private cancels(u: Unit, v: Unit): boolean {
    const golden = u.idx >= 1 && u.idx <= 3;
    const cmd = this.peekCmd(u);
    if (cmd) {
      if ((cmd === 'jutsu' || cmd === 'ult') && golden && u.landed) return this.execute(u, v, cmd, true);
      if (cmd === 'cdash' && u.idx <= 3) return this.execute(u, v, cmd, true);
      if (cmd === 'cshur' && golden) return this.execute(u, v, cmd, true);
      return false;
    }
    if (golden && u.landed && this.take(u, 'ult')) return this.execute(u, v, 'ult', true);
    if (this.take(u, 'jump')) {
      u.stats.cancels++;
      this.jump(u, false);
      return true;
    }
    if (golden && this.take(u, 'shur')) {
      u.stats.cancels++;
      u.cdS = 0;
      this.shuriken(u, v, false);
      return true;
    }
    if (golden && this.peek(u, 'tilt') && u.cdT <= 0) {
      u.stats.cancels++;
      this.useTilt(u, v);
      return true;
    }
    if (this.take(u, 'dash')) {
      u.stats.cancels++;
      this.step(u, v);
      return true;
    }
    return false;
  }

  private chase(u: Unit) {
    u.buf.atk = 0;
    this.set(u, 'chase', 'ndash', 0.02);
    this.w.snd.dash();
    this.w.fx.ring(u.c.pos, 1.5, 0.3);
    this.w.fx.smoke(u.c.pos, 6, { spread: 2, size: 0.22, life: 0.5 });
    if (!this.attract) this.w.lines(0.5);
  }
  private airOpen(u: Unit, v: Unit) {
    u.buf.atk = 0;
    if ((v.st === 'launch' || v.c.pos.y > 0.5) && this.dist(u, v) < 4) return this.chase(u);
    this.airSwing(u, v, 0);
    const d = this.dist(u, v);
    if (d < 3.6 && d > 1.2) {
      u.kx = Math.sin(u.c.yaw) * (d - 1.1) * 9;
      u.kz = Math.cos(u.c.yaw) * (d - 1.1) * 9;
    }
  }
  private airSwing(u: Unit, v: Unit, n: number) {
    u.idx = n;
    u.cur = u.def.moves.air[n];
    u.queue = null;
    this.set(u, 'air', u.cur.clip, 0.02, this.speedMul(u));
    u.c.faceTo(v.c.pos);
    u.c.setFace(n >= 3 ? 'shout' : 'angry');
    this.w.snd.whoosh(1.2);
  }
  private airAttack(u: Unit, v: Unit, dt: number) {
    const at = u.cur!;
    const f = u.t * this.speedMul(u) * 60;
    if (f > 2 && this.peek(u, 'atk') && u.tapT <= 0 && !u.held.has('chakra')) {
      u.buf.atk = 0;
      u.queue = 'n';
    }
    u.c.pos.y = Math.max(0.9, u.c.pos.y - dt * 0.35);
    if (v.st === 'launch' && u.landed) v.vy = Math.max(v.vy, -0.6);
    if (!u.hit && f >= at.su) {
      u.hit = true;
      this.strike(u, v, at);
      if (u.st !== 'air') return;
    }
    const connected = u.landed || u.blockedHit;
    if (u.hit && connected && f >= at.su + 2) {
      const cmd = this.peekCmd(u);
      if (cmd && (cmd === 'cdash' || (u.landed && u.idx >= 1 && u.idx <= 2 && cmd !== 'cshur'))) return void this.execute(u, v, cmd, true);
      if (this.take(u, 'jump')) {
        this.set(u, 'jump', 'fall', 0.05);
        u.vy = 3.4;
        return;
      }
      if (this.take(u, 'shur')) {
        u.cdS = 0;
        return this.shuriken(u, v, false);
      }
    }
    if (u.queue && u.idx < 3 && f >= (connected ? at.su + 6 : at.rec - 3)) return this.airSwing(u, v, u.idx + 1);
    if (f >= at.rec) {
      this.set(u, 'jump', 'fall', 0.06);
      u.vy = 1;
    }
  }

  /* ---------- grab ---------- */

  private grab(u: Unit, v: Unit) {
    u.buf.atk = 0;
    if (u.cdG > 0) return;
    this.set(u, 'grab', 'grabReach', 0.03);
    u.c.faceTo(v.c.pos);
    u.c.setFace('shout');
    u.kx = Math.sin(u.c.yaw) * 5.5;
    u.kz = Math.cos(u.c.yaw) * 5.5;
    this.w.snd.whoosh(0.8);
  }
  private grabbable(v: Unit) {
    return v.inv <= 0 && v.c.pos.y < 0.5 && !['down', 'up', 'ko', 'launch', 'wall', 'thrown', 'throw', 'rebound'].includes(v.st);
  }
  private updateGrab(u: Unit, v: Unit) {
    if (!u.hit && u.t >= 0.17) {
      u.hit = true;
      if (this.dist(u, v) < 1.6 && this.grabbable(v)) return this.startThrow(u, v);
    }
    if (u.t > 0.5) {
      u.cdG = 0.6;
      this.idle(u, 0.12);
    }
  }
  private startThrow(u: Unit, v: Unit) {
    const { w } = this;
    this.set(u, 'throw', 'lift', 0.05);
    this.set(v, 'thrown', 'thrown', 0.05);
    w.bubble.mesh.visible = false;
    w.slip.removeFromParent();
    v.vy = v.kx = v.kz = u.kx = u.kz = 0;
    v.c.setFace('shock', true);
    w.hitstop(5, v.c);
    w.snd.heavy();
    w.snd.slap();
    w.fx.text(u.def.grab.name.toUpperCase() + '!', { at: u.c.head(V()).add(V(0, 0.5, 0)), size: 0.17, a: INK_WHITE[0], b: u.def.rgb, life: 0.9, yaw: 0 });
    if (!this.attract) w.lines(0.6, u.def.rgb, 0.35);
  }
  private updateThrow(u: Unit, v: Unit) {
    if (v.st !== 'thrown' && !u.landed) return this.idle(u, 0.1);
    const fx = Math.sin(u.c.yaw);
    const fz = Math.cos(u.c.yaw);
    if (u.t < 0.34) {
      const k = clamp(u.t / 0.3);
      v.c.pos.set(u.c.pos.x + fx * 0.62, u.c.pos.y + k * 1.15, u.c.pos.z + fz * 0.62);
      v.c.yaw = u.c.yaw + Math.PI;
      v.t = 0;
    } else if (!u.landed) {
      if (u.c.clipName !== 'drive') {
        u.c.play('drive', { fade: 0.02, restart: true });
        this.w.snd.whoosh(0.5);
      }
      const k = clamp((u.t - 0.34) / 0.12);
      v.c.pos.set(u.c.pos.x + fx * lerp(0.62, 1.15, k), lerp(1.15, 0, k * k), u.c.pos.z + fz * lerp(0.62, 1.15, k));
      if (k >= 1) {
        u.landed = true;
        v.st = 'hurt';
        v.t = 0;
        grabImpact(this, u, v);
      }
    }
    if (u.t > 0.8) this.idle(u, 0.12);
  }
  private release(thrower: Unit) {
    const p = this.foe(thrower);
    if (p.st === 'thrown') {
      this.set(p, 'launch', 'launch', 0.05);
      p.vy = 2.5;
    }
  }

  /* ---------- tools ---------- */

  private shuriken(u: Unit, v: Unit, big: boolean) {
    if (u.cdS > 0 && !big) return;
    u.cdS = big ? 0.9 : 0.42;
    const air = u.c.pos.y > 0.15;
    this.set(u, 'shur', 'wind', 0.02, 2.4);
    u.big = big;
    u.c.faceTo(v.c.pos);
    u.vy = air ? 1.5 : 0;
    this.w.snd.whoosh(1.4);
    if (big) {
      this.w.fx.flare(u.c.bone('haR', V()), 0.5, u.def.rgb);
      this.w.snd.glint();
    }
  }
  private updateShur(u: Unit, v: Unit, dt: number) {
    if (!u.hit && u.t >= 0.1) {
      u.hit = true;
      u.c.play('throw', { fade: 0, restart: true, speed: 1.6 });
      shoot(this, u, v, u.big);
    }
    if (u.c.pos.y > 0) {
      u.vy -= 10 * dt;
      u.c.pos.y = Math.max(0, u.c.pos.y + u.vy * dt);
    }
    if (u.hit && u.t > 0.14) {
      if (this.tryCommand(u, v)) return;
      if (this.peek(u, 'atk') && u.t > 0.16) {
        if (u.c.pos.y > 0.4) return this.airOpen(u, v);
        return this.attack(u, v);
      }
      if (this.take(u, 'jump')) return this.jump(u, false);
    }
    if (u.t > 0.3) this.endTech(u);
  }

  private useTilt(u: Unit, v: Unit) {
    u.buf.tilt = 0;
    if (u.cdT > 0) {
      if (u.pad) this.tell(L('', `${u.def.tilt.name} is recharging`), u.i, 'info');
      return;
    }
    u.cdT = u.def.tilt.cd;
    castTilt(this, u, v);
  }

  /* ---------- ninjutsu ---------- */

  private windup(u: Unit, v: Unit) {
    const { w } = this;
    const air = u.c.pos.y > 0.15;
    this.set(u, 'windup', 'handsign', 0.02);
    u.c.faceTo(v.c.pos);
    u.c.setFace('angry');
    w.snd.glint();
    w.fx.ring(u.c.head(V()), 0.6, 0.22, u.def.rgb, false);
    w.fx.flare(u.c.bone('haR', V()), 0.32, u.def.rgb);
    u.vy = air ? 0.6 : 0;
  }
  /** Tap J = Ninjutsu A; keep holding J = the alternate Ninjutsu B. */
  private jutsuFire(u: Unit, v: Unit) {
    const alt = (!!u.pad && u.held.has('atk')) || u.aiAlt;
    u.aiAlt = false;
    const use = (alt && u.cdL <= 0) || u.cdK > 0 ? 'l' : 'k';
    castSkill(this, u, v, use);
  }

  private counterStance(u: Unit) {
    const { w } = this;
    u.buf.jump = 0;
    if (u.od < COST.counter) return;
    u.od -= COST.counter;
    this.set(u, 'counter', 'block', 0.02);
    u.counterT = 0.24;
    u.c.setFace('smug');
    w.snd.glint();
    w.fx.flare(u.c.head(V()).add(V(0, 0.2, 0)), 0.42, [0.8, 0.95, 1]);
  }
  private doCounter(v: Unit, u: Unit) {
    const { w } = this;
    v.counterT = 0;
    v.stats.counters++;
    v.inv = 0.6;
    this.set(v, 'tilt', 'upper', 0.02);
    v.run = { dur: 0.42, tick: () => undefined };
    const p = v.c.head(V());
    w.snd.parry();
    w.slow(0.3, 0.45);
    w.impact([2, 1], p);
    w.fx.text('COUNTER!', { at: p.clone().add(V(0, 0.55, 0)), size: 0.52, a: INK_YELLOW[0], b: INK_RED[1], life: 0.95, grow: 0.3 });
    w.fx.ring(p, 1.8, 0.3, [1, 0.95, 0.6], false);
    this.hurt(u, 82, { by: v, up: 6.5, kb: 6, lvl: 2, stop: 5 });
  }
  private counterFx(v: Unit) {
    const { w } = this;
    w.snd.parry();
    w.fx.text('COUNTER HIT!', { at: v.c.head(V()).add(V(0, 0.55, 0)), size: 0.34, a: INK_WHITE[0], b: INK_RED[1], life: 0.8, grow: 0.25 });
    w.slow(0.4, 0.16);
  }

  /* ---------- hit resolution ---------- */

  strike(u: Unit, v: Unit, at: Atk) {
    const { w } = this;
    const R = this.reach(u);
    const f = V(Math.sin(u.c.yaw), 0, Math.cos(u.c.yaw));
    const col: RGB = u.crit ? [1, 0.42, 0.36] : u.def.fx === 'blade' ? [1, 0.84, 0.36] : u.def.fx === 'ink' ? [0.42, 0.24, 0.62] : u.def.fx === 'chalk' ? [0.92, 1, 0.95] : u.def.rgb;
    if (at.slash) {
      const s = at.slash;
      const y = u.c.pos.y + (s.y ?? (at.lvl === 2 && !at.up ? 0.95 : 1.08)) * u.c.root.scale.y;
      w.fx.slash(V(u.c.pos.x + f.x * 0.25, y, u.c.pos.z + f.z * 0.25), { yaw: u.c.yaw, r: (s.r ?? 1.18) * (at.reach / 2) * R, w: (s.w ?? 0.3) * (u.awake > 0 ? 1.35 : 1), from: s.from, arc: s.arc, roll: s.roll, col: u.awake > 0 ? u.def.rgb : col });
    } else w.fx.streaks(V(u.c.pos.x + f.x * 0.7, u.c.pos.y + 1.2, u.c.pos.z + f.z * 0.7), 8, 9, [[1, 1, 1], col], f);
    const slam = at.slam && u.st === 'atk';
    if (slam) {
      const p = V(u.c.pos.x + f.x * 1.1, 0, u.c.pos.z + f.z * 1.1);
      w.fx.ring(p, 1.9, 0.32);
      this.stage.scorch(p, 1);
      w.room.fur.blast(p, 2.4, 1.9, rng);
      w.dir.shake(0.2);
      if (u.def.fx === 'stamp') w.fx.ban(p, 0.62, 3.2);
      if (u.def.fx === 'ink') w.fx.ink(p, 0.9, 4);
      if (u.def.fx === 'chem') w.fx.smoke(p, 10, { spread: 3, size: 0.34, col: rng.pick([[0.5, 1, 0.55], [1, 0.55, 0.85], [0.5, 0.8, 1]] as RGB[]) });
    }
    const d = b.copy(v.c.pos).sub(u.c.pos);
    const dy = Math.abs(d.y);
    d.y = 0;
    const l = d.length();
    if (l > at.reach * R + 0.15 || dy > 1.75) return;
    if (l > 0.5 && d.normalize().dot(f) < (slam ? 0.1 : 0.3)) return;
    this.land(u, v, at);
  }

  /** Contact: resolve dodge, counter, guard or hit. */
  land(u: Unit, v: Unit, at: Atk, src?: THREE.Vector3) {
    const { w } = this;
    if (v.inv > 0 || ['down', 'up', 'ko', 'thrown'].includes(v.st) || this.show) return;
    if (v.counterT > 0) return this.doCounter(v, u);
    if (v.st === 'sit' && !at.slam && v.t < 0.24) {
      this.perfect(v, L('', 'Sit dodge!'));
      w.slow(0.3, 0.4);
      if (u.st === 'atk') {
        this.set(u, 'hurt', 'hurt2', 0.05);
        u.stun = 0.62;
      }
      return;
    }
    if (v.st === 'guard' || v.st === 'gstun') return this.blocked(u, v, at);
    const counterHit = v.st === 'cdash' || v.st === 'ndash' || v.st === 'grab' || v.st === 'windup' || v.st === 'shur' || (v.st === 'atk' && !v.hit) || (v.st === 'tilt' && !v.landed);
    u.landed = true;
    let dmg = at.dmg * (u.size.k > 1.1 ? 1.25 : u.size.k < 0.8 ? 0.8 : 1);
    const slept = v.ctrl?.k === 'sleep';
    if (u.crit) dmg *= 1.6;
    if (v.st === 'sit') dmg *= 0.6;
    if (v.st === 'ctrl') dmg *= (slept ? 2.2 : 1.2) * (u.mods.has('loud') ? 1.4 : 1);
    if (u.mods.has('sum') && (v.taken + 1) % 3 === 0) dmg *= 2;
    if (counterHit) {
      dmg *= 1.25;
      this.counterFx(v);
    }
    this.gain(u, 3.2 + at.lvl * 1.4);
    const big = at.lvl === 2 || u.crit || slept;
    let el = at.el;
    if (u.awake > 0) {
      if (u.def.id === 'shibu') el = 'fire';
      if (u.def.id === 'rin') el = rng.pick(['fire', 'shock', 'slick'] as El[]);
      if (u.def.id === 'fumi' && at.lvl === 2) this.stage.zone('slick', v.c.pos, 1.3, 5, u.i);
    }
    const awakeShot = u.awake > 0 && u.def.id === 'sensei' && at.lvl === 2 && u.st === 'atk';
    this.hurt(v, dmg, {
      by: u, kb: at.kb, up: at.up ?? (slept || (u.crit && at.lvl < 2) ? 6.4 : 0), wall: at.wall, stop: at.stop + (u.crit ? 2 : 0), lvl: big ? 2 : at.lvl,
      stun: at.stun / 60 + (counterHit ? 0.15 : 0), from: src ?? u.c.pos, pop: slept, slam: at.slam && u.st === 'air', noRebound: at.noRebound, uni: at.uni, el,
    });
    if (u.awake > 0 && u.def.id === 'shino') this.geometryMark(v);
    if (awakeShot) shoot(this, u, v, false);
    u.crit = false;
    this.unCrit(u);
  }
  private geometryMark(v: Unit) {
    const p = v.c.pos;
    const r = rng.range(0.6, 0.9);
    const k = rng.range(0, 6);
    const pts = [0, 1, 2, 3].map((i) => V(p.x + Math.cos(k + (i % 3) * 2.094) * r, 0, p.z + Math.sin(k + (i % 3) * 2.094) * r));
    this.w.fx.chalkPath(pts, { dur: 0.12, life: 1.2, w: 0.035, col: [0.7, 0.86, 1] });
  }
  private unCrit(u: Unit) {
    u.c.u.uRimCol.value.copy(this.foe(u).crit ? this.w.teacher.c.u.uRimCol.value : this.foe(u).c.u.uRimCol.value);
  }

  private blocked(u: Unit, v: Unit, at: Atk) {
    const { w } = this;
    const p = V((u.c.pos.x + v.c.pos.x) / 2, 1.25 + v.c.pos.y, (u.c.pos.z + v.c.pos.z) / 2);
    a.copy(v.c.pos).sub(u.c.pos).setY(0).normalize();
    u.blockedHit = true;
    if (v.guardAt < 0.14) {
      w.snd.parry();
      w.hitstop(5, u.c);
      w.fx.flare(p, 0.8, [0.6, 0.95, 1]);
      w.fx.ring(p, 1.5, 0.3, [0.7, 0.95, 1], false);
      w.fx.streaks(p, 16, 9, [[1, 1, 1], [0.6, 0.9, 1]]);
      w.dir.punch(0.05);
      this.gain(v, 8);
      this.tell(L('', 'Perfect guard!'), v.i, 'good');
      if (u.st === 'atk' || u.st === 'cdash' || u.st === 'air') {
        this.set(u, 'hurt', 'hurt1', 0.03);
        u.stun = 0.55;
        u.kx = -a.x * 4;
        u.kz = -a.z * 4;
      }
      this.set(v, 'guard', 'block', 0.05);
      return;
    }
    v.guard -= at.guard;
    v.kx = a.x * (2 + at.kb * 0.35);
    v.kz = a.z * (2 + at.kb * 0.35);
    v.hp = Math.max(1, v.hp - at.dmg * 0.06);
    w.fx.burst(p, 0.4, [0.7, 0.9, 1], 0.12);
    w.fx.streaks(p, 6, 6, [[1, 1, 1], [0.6, 0.85, 1]]);
    w.hitstop(3);
    w.snd.block();
    if (v.guard <= 0) {
      v.guard = 60;
      w.snd.crash();
      w.hitstop(5, v.c);
      w.impact([2], p);
      w.dir.shake(0.3);
      w.fx.cubesBurst(p, 22, 5, [[0.7, 0.92, 1], [1, 1, 1]], 0.1);
      w.fx.text('SHATTER!', { at: p.clone().add(V(0, 0.75, 0)), size: 0.42, a: INK_BLUE[0], b: INK_BLUE[1], life: 0.8 });
      this.tell(L('', 'Guard crush!'), v.i, 'bad');
      this.command(v, 'broken', 1.35, 'dizzy');
      return;
    }
    this.set(v, 'gstun', 'blockHit', 0.02);
  }

  /** Damage multipliers shared by hits and the finish-chance predictor. */
  predict(v: Unit, dmg: number, by?: Unit, fresh = false) {
    const scale = fresh ? 1 : Math.max(0.36, 1 - 0.055 * v.taken);
    let k = scale * (v.mods.has('iron') ? 0.85 : 1) * (v.size.k < 0.8 ? 1.2 : 1) * (this.attract ? 0.55 : 1);
    if (by && by.awake > 0) k *= 1.18;
    if (by?.broken) k *= 1.2;
    if (v.broken) k *= 1.2;
    return Math.max(1, Math.round(dmg * k));
  }

  /** Every point of damage goes through here. */
  hurt(v: Unit, dmg: number, o: HurtOpts = {}) {
    const { w } = this;
    const { by, kb = 2, up = 0, wall = false, stop = 4, lvl = 0, from = this.foe(v).c.pos, pop = false, slam = false, quiet = false, keep = false, stun, uni, el, noRebound = false } = o;
    if (v.st === 'ko') return;
    dmg = this.predict(v, dmg, by);
    v.hp -= dmg;
    v.taken++;
    v.takenDmg += dmg;
    this.gain(v, 2 + lvl);
    if (by) by.stats.dmg += dmg;
    if (v.hp <= 0 && v.mods.has('retake') && !v.revived) {
      v.revived = true;
      v.hp = 1;
      this.tell(L('', 'Retake!'), v.i, 'good');
      w.snd.perfect();
    }
    if (v.hp <= 0 && this.o.mode === 'train') v.hp = 1;
    if (v.hp <= 0 && this.attract) v.hp = v.max;
    const lethal = v.hp <= 0;
    if (!v.broken) {
      v.uni = Math.max(0, v.uni - (uni ?? (lvl === 2 ? 11 : lvl === 1 ? 6 : 3)));
      if (v.uni <= 0 && !lethal) this.breakUniform(v);
    }
    const at = v.c.pos.clone().setY(v.c.pos.y + 1.15 * v.c.root.scale.y);
    const dir = at.clone().sub(from).setY(0);
    if (dir.lengthSq() < 1e-4) dir.set(Math.sin(v.c.yaw + Math.PI), 0, Math.cos(v.c.yaw + Math.PI));
    dir.normalize();
    v.c.u.uFlash.value.set(1, 1, 1, 0.85);
    v.c.setFace('pain', true);
    if (v.a.book) v.a.book.visible = false;
    if (v.a.weapon) v.a.weapon.visible = true;
    const bubble = v.ctrl?.k === 'sleep';
    if (bubble) w.bubble.mesh.visible = false;
    if (v.ctrl?.k === 'hop') w.slip.removeFromParent();
    if (!quiet) this.hitFx(at, dir, by, lvl, lethal, pop, el);
    if (pop) {
      w.snd.pop();
      w.fx.ring(at, 2, 0.34, [0.86, 0.96, 1], false);
      w.fx.text('POP!', { at: at.clone().add(V(0, 0.7, 0)), size: 0.5, a: INK_PINK[0], b: INK_PINK[1], life: 0.8, grow: 0.2 });
    }
    w.hitstop(Math.round(Math.min(stop, 5) + (lethal ? 3 : 0)), v.c);
    if (v.st === 'throw') this.release(v);
    const armored = v.armor > 0 || (v.awake > 0 && v.def.id === 'rei');
    if (armored && !lethal && lvl < 2) return;
    if (keep && !lethal) return;
    v.c.faceTo(from);
    v.kx = dir.x * kb;
    v.kz = dir.z * kb;
    v.fly = false;
    v.noRebound = noRebound;
    v.tapT = v.tap = 0;
    if (lethal) return this.ko(v, dir);
    let extra = 0;
    if (el === 'fire') {
      v.burn = 3;
      this.stage.zone('fire', v.c.pos, 0.8, 2.6, by?.i ?? this.foe(v).i);
    } else if (el === 'shock') {
      extra = 0.3;
      w.snd.snipe();
      w.fx.flare(at, 0.9, [0.6, 0.9, 1]);
      w.fx.text('ZAP!', { at: at.clone().add(V(0.3, 0.5, 0)), size: 0.3, a: INK_WHITE[0], b: INK_BLUE[1], life: 0.6 });
    } else if (el === 'slick') this.stage.zone('slick', v.c.pos, 1, 4, by?.i ?? this.foe(v).i);
    const airborne = v.st === 'launch' || v.st === 'wall' || v.st === 'rebound' || v.c.pos.y > 0.05;
    if (slam) {
      this.set(v, 'launch', 'launch', 0.02);
      v.vy = -17;
      v.fly = true;
    } else if (up > 0) {
      this.set(v, 'launch', 'launch', 0.02);
      v.vy = up;
      v.kx *= 0.5;
      v.kz *= 0.5;
    } else if (wall) {
      this.set(v, 'launch', 'launch', 0.02);
      v.vy = 3.2;
      v.fly = true;
    } else if (airborne) {
      this.set(v, 'launch', 'launch', 0.02);
      v.vy = Math.max(1.4, 3.4 - v.taken * 0.12);
    } else {
      this.set(v, 'hurt', rng.next() > 0.5 ? 'hurt1' : 'hurt2', 0.02);
      v.stun = (stun ?? (lvl === 2 ? 0.55 : lvl === 1 ? 0.45 : 0.36)) + extra;
    }
  }

  private breakUniform(v: Unit) {
    const { w } = this;
    v.broken = true;
    v.uni = 0;
    v.c.u.uScuff.value = 1;
    const p = v.c.pos.clone().setY(v.c.pos.y + 1.15);
    w.snd.crash();
    w.snd.paper();
    w.fx.cubesBurst(p, 16, 4.5, [v.def.rgb, [0.95, 0.95, 0.92], [0.2, 0.18, 0.28]], 0.07);
    w.fx.exams(p, 10, 4);
    w.fx.text('UNIFORM VIOLATION!', { at: p.clone().add(V(0, 0.95, 0)), size: 0.3, a: INK_WHITE[0], b: INK_RED[1], life: 1.2, yaw: 0 });
    w.dir.shake(0.3);
    this.tell(L('', `${v.def.name}: uniform ruined! Attack up, defence down`), v.i, 'info');
  }

  private hitFx(at: THREE.Vector3, dir: THREE.Vector3, by: Unit | undefined, lvl: number, lethal: boolean, pop: boolean, el?: El) {
    const { w } = this;
    const { fx, snd } = w;
    const k = by?.def.fx ?? 'chalk';
    const col: RGB = el === 'fire' ? [1, 0.55, 0.15] : (by?.def.rgb ?? [1, 0.82, 0.3]);
    const big = lvl === 2 || lethal;
    const p = at.clone().addScaledVector(dir, -0.12);
    fx.burst(p, big ? 1.05 : 0.62, big ? [1, 0.45, 0.28] : k === 'blade' ? [1, 0.82, 0.3] : col, big ? 0.2 : 0.14);
    fx.streaks(at, big ? 22 : 9, big ? 12 : 7, [[1, 1, 1], col, [0.08, 0.05, 0.1]], dir);
    if (k === 'fist') snd.punch(big ? 1.2 : 1);
    else if (k === 'stamp') snd.stamp();
    else if (k === 'chem') snd.glass(big ? 1 : 0.6);
    else if (k === 'chalk') snd.ruler(0.8);
    else snd.ruler();
    if (k === 'ink') fx.splash(p, dir, big ? 18 : 8);
    if (k === 'chem' && lvl > 0) fx.smoke(p, 5, { spread: 2, size: 0.22, life: 0.6, col: rng.pick([[0.5, 1, 0.55], [1, 0.55, 0.85], [0.5, 0.8, 1]] as RGB[]) });
    if (k === 'chalk') fx.smoke(p, 4, { spread: 1.8, size: 0.16, life: 0.5, tone: 1 });
    if (big) {
      snd.heavy();
      fx.smoke(a.copy(at).setY(Math.max(0, at.y - 1.1)), 6, { spread: 3.4, size: 0.21, life: 0.7 });
      if (!pop && by) fx.text(rng.pick(by.def.words), { at: at.clone().add(V(-0.35, 0.62, 0)), size: 0.46, a: k === 'stamp' ? INK_RED[0] : INK_YELLOW[0], b: k === 'stamp' ? INK_RED[1] : INK_YELLOW[1], life: 0.62, grow: 0.25, tilt: rng.range(0.05, 0.22) });
      if (by?.crit || lethal || pop) w.impact(lethal ? [2, 1, 2] : [2, 1], at);
      w.dir.shake(0.28);
      w.dir.punch(0.06);
      w.dir.kick(dir.clone().multiplyScalar(0.28));
    } else {
      w.dir.shake(lvl ? 0.13 : 0.08);
      w.dir.kick(dir.clone().multiplyScalar(lvl ? 0.12 : 0.06));
    }
  }

  /** Proxy Attendance (substitution): a cardboard standee takes the hit, you reappear behind them. */
  private trySub(u: Unit, v: Unit) {
    if ((u.buf.guard ?? 0) <= 0 || this.show) return;
    if (u.subs < 1) {
      if (u.pad) this.tell(L('', 'No one left to cover for you'), u.i, 'bad');
      u.buf.guard = 0;
      return;
    }
    const { w } = this;
    u.buf.guard = 0;
    u.subs -= 1;
    u.subT = 3.5;
    u.stats.subs++;
    const at = u.c.pos.clone();
    w.fx.decoy(w.portrait(u.a, 'full'), at, u.c.yaw, a.copy(at).sub(v.c.pos).setY(0).normalize().clone());
    w.fx.smoke(at.clone().setY(at.y + 0.3), 9, { spread: 3, size: 0.2, tone: 1, life: 0.55 });
    w.fx.text('POOF!', { at: at.clone().add(V(0, 1.9, 0)), size: 0.3, a: INK_WHITE[0], b: INK_WHITE[1], life: 0.55 });
    w.snd.sub();
    const y = v.c.yaw;
    const px = clamp(v.c.pos.x - Math.sin(y) * 1.45, -ARENA.x + 0.4, ARENA.x - 0.4);
    const pz = clamp(v.c.pos.z - Math.cos(y) * 1.45, ARENA.z0 + 0.4, ARENA.z1 - 0.4);
    u.c.place(px, pz, y, 0);
    u.kx = u.kz = u.vy = 0;
    u.inv = 0.42;
    u.taken = 0;
    u.burn = 0;
    this.idle(u, 0);
    u.c.faceTo(v.c.pos);
    w.fx.smoke(u.c.pos, 6, { spread: 1.8, size: 0.24, tone: 1, life: 0.5 });
    if (v.st === 'atk' || v.st === 'air' || v.st === 'chase') {
      v.queue = null;
      v.buf.atk = 0;
      if (v.st !== 'atk') {
        this.set(v, 'jump', 'fall', 0.05);
        v.vy = 0;
      } else v.hit = true;
    }
    this.tell(L('', 'Proxy Attendance!'), u.i, 'info');
  }

  /** Rebound: tap jump mid-launch to flip and land safely (not after down-combo slams). */
  private tryRebound(u: Unit) {
    if (u.noRebound || u.t < 0.2 || u.c.pos.y < 0.2 || !this.take(u, 'jump')) return;
    const { w } = this;
    this.set(u, 'rebound', 'rebound', 0.02);
    u.vy = 4;
    u.kx *= 0.3;
    u.kz *= 0.3;
    u.fly = false;
    u.inv = 0.5;
    u.taken = 0;
    u.stats.rebounds++;
    w.snd.whoosh(1.5);
    w.fx.ring(u.c.pos, 1, 0.3);
    w.fx.text('REBOUND!', { at: u.c.head(V()).add(V(0, 0.5, 0)), size: 0.28, a: INK_WHITE[0], b: INK_BLUE[1], life: 0.7 });
  }

  /* ---------- sit (teacher rule) ---------- */

  sit(u: Unit) {
    const { w } = this;
    this.set(u, 'sit', 'sitBook', 0.02);
    u.c.yaw = Math.PI;
    u.kx = u.kz = 0;
    u.c.pos.y = 0;
    w.room.fur.summon(u.seat, u.c.pos.x, u.c.pos.z, 0);
    w.snd.chair();
    w.fx.smoke(u.c.pos, 5, { spread: 2, size: 0.16, life: 0.45 });
    if (u.a.book) u.a.book.visible = true;
    if (u.a.weapon) u.a.weapon.visible = false;
    if (u.a.extra.flaskL) u.a.extra.flaskL.visible = false;
    u.c.setFace('smug');
    if (u.mods.has('slam')) {
      w.fx.ring(u.c.pos, 2.6, 0.35);
      w.dir.shake(0.2);
      w.snd.heavy();
      const v = this.foe(u);
      if (this.dist() < 2.4 && v.inv <= 0 && !['down', 'up', 'ko', 'sit', 'thrown'].includes(v.st)) this.hurt(v, 40, { by: u, up: 5.4, kb: 3, lvl: 1 });
    }
    if (this.phase === 'warn' && this.warnT < 0.4) this.perfect(u, L('', 'Oscar-worthy!'));
  }
  private stand(u: Unit) {
    const { w } = this;
    this.idle(u, 0.06);
    if (u.a.extra.flaskL) u.a.extra.flaskL.visible = true;
    w.snd.chair();
    w.room.fur.blast(b.copy(u.c.pos), 1.7, 1.2, rng);
  }
  private perfect(u: Unit, text: string) {
    const { w } = this;
    u.stats.perfect++;
    u.crit = true;
    this.gain(u, u.mods.has('model') ? 35 : 15);
    if (u.mods.has('model')) u.hp = Math.min(u.max, u.hp + 90);
    w.snd.perfect();
    if (!this.attract) w.lines(0.7, [1, 0.94, 0.6]);
    w.dir.punch(0.06);
    w.fx.flare(u.c.head(V()).add(a.set(0, 0.2, 0)), 0.5, [1, 0.9, 0.4]);
    this.tell(text, u.i, 'good');
  }

  /* ---------- crowd control states ---------- */

  command(v: Unit, k: Ctrl, dur: number, clip: ClipName, o: Partial<NonNullable<Unit['ctrl']>> = {}) {
    this.set(v, 'ctrl', clip, 0.04);
    v.ctrl = { k, dur, ...o };
    v.kx = v.kz = 0;
    if (v.c.pos.y > 0) v.c.pos.y = 0;
    v.buf = {};
    v.tapT = v.tap = 0;
  }
  private controlled(u: Unit, v: Unit, dt: number) {
    const { w } = this;
    const c = u.ctrl!;
    for (const x of ['atk', 'dash', 'sit', 'guard', 'jump', 'shur', 'chakra'] as Btn[]) if ((u.buf[x] ?? 0) > 0) {
      u.buf[x] = 0;
      c.dur -= c.k === 'point' || c.k === 'broken' ? 0.05 : 0.13;
    }
    if (c.k === 'point' && c.path) {
      c.d = (c.d ?? 0) + dt * 7.6;
      const P = c.path;
      const side = P[0].distanceTo(P[1]);
      const seg = Math.floor(c.d / side) % 4;
      const k = (c.d % side) / side;
      a.lerpVectors(P[seg], P[seg + 1], k);
      const q = Math.min(1, dt * 20);
      u.c.pos.x = lerp(u.c.pos.x, a.x, q);
      u.c.pos.z = lerp(u.c.pos.z, a.z, q);
      b.copy(P[seg + 1]).sub(P[seg]);
      u.c.yaw = Math.atan2(b.x, b.z);
      if (Math.floor(u.t * 12) !== Math.floor((u.t - dt) * 12)) w.fx.smoke(u.c.pos, 1, { spread: 0.7, size: 0.14, life: 0.35 });
    }
    if (c.k === 'sleep') {
      const r = (c.r = Math.min(0.34, (c.r ?? 0.02) + dt * 0.13));
      const br = r * (1 + Math.sin(u.t * 5) * 0.09);
      const h = u.c.bones.head;
      const q = h.getWorldQuaternion(new THREE.Quaternion());
      const s = u.c.root.scale.y;
      w.bubble.mesh.visible = true;
      w.bubble.mesh.position.copy(h.getWorldPosition(a)).add(b.set(0, 0.045 * s, 0).applyQuaternion(q)).add(b.set(0, -0.35, -1).normalize().applyQuaternion(q).multiplyScalar(0.1 * s + br * 0.96));
      w.bubble.mesh.scale.setScalar(br);
      if (Math.floor(u.t / 0.55) !== Math.floor((u.t - dt) / 0.55)) w.fx.text('Z', { at: u.c.head(V()).add(V(0.22, 0.24, 0)), size: 0.17, a: INK_WHITE[0], b: INK_BLUE[1], life: 0.8, rise: 0.5, calm: true, tilt: 0.2, yaw: 0 });
    }
    if (c.k === 'jacks' && Math.floor(u.t / 0.46) !== Math.floor((u.t - dt) / 0.46)) w.snd.whistle(0.16);
    if (c.k === 'laugh' && Math.floor(u.t / 0.42) !== Math.floor((u.t - dt) / 0.42)) {
      w.snd.haha();
      w.fx.text(rng.pick(['HAHA', 'BWAHA', 'HA']), { at: u.c.head(V()).add(V(rng.range(-0.4, 0.4), 0.34, 0)), size: 0.18, a: INK_YELLOW[0], b: INK_YELLOW[1], life: 0.5, rise: 0.5 });
    }
    if (c.k === 'hop') {
      const m = Math.hypot(u.mx, u.mz);
      const air = u.t % 0.44 < 0.34;
      if (air) {
        const y = m > 0.3 ? Math.atan2(u.mx, u.mz) : Math.atan2(v.c.pos.x - u.c.pos.x, v.c.pos.z - u.c.pos.z);
        u.c.yaw += angDiff(u.c.yaw, y) * Math.min(1, dt * 6);
        u.c.pos.x += Math.sin(u.c.yaw) * 1.5 * dt;
        u.c.pos.z += Math.cos(u.c.yaw) * 1.5 * dt;
      } else if ((u.t - dt) % 0.44 < 0.34) w.snd.foot(2);
    }
    if (u.t < c.dur) return;
    if (c.k === 'sleep') w.bubble.mesh.visible = false;
    if (c.k === 'hop') w.slip.removeFromParent();
    if (c.k === 'point') return this.hurt(u, 46, { by: v, up: 6, kb: 2, lvl: 2, stop: 9 });
    this.idle(u, 0.1);
    if (c.k === 'sleep') {
      u.c.setFace('shock');
      w.fx.text('!?', { at: u.c.head(V()).add(V(0, 0.32, 0)), size: 0.26, life: 0.5, a: INK_WHITE[0], b: INK_BLUE[1] });
    }
  }

  /* ================================================================ */
  /* PHYSICS & STAGE                                                   */
  /* ================================================================ */

  private physics(u: Unit, dt: number) {
    const { w } = this;
    const c = u.c;
    if (!['step', 'ndash', 'cdash', 'thrown'].includes(u.st)) {
      const air = u.st === 'launch' || u.st === 'ko' || u.st === 'rebound';
      const drag = Math.exp(-dt * (air ? 0.7 : 8.5));
      c.pos.x += u.kx * dt;
      c.pos.z += u.kz * dt;
      u.kx *= drag;
      u.kz *= drag;
    }
    if (u.st === 'launch' || u.st === 'rebound' || (u.st === 'ko' && (c.pos.y > 0 || u.vy > 0))) {
      const g = this.foe(u).mods.has('grav') && !u.fly ? 9 : 15.5;
      u.vy -= g * dt;
      c.pos.y += u.vy * dt;
      if (c.pos.y <= 0 && u.vy < 0) {
        const hard = u.vy < -11;
        c.pos.y = 0;
        w.fx.smoke(c.pos, hard ? 14 : 5, { spread: hard ? 5 : 2.2, size: hard ? 0.27 : 0.17, ring: hard, life: 0.75 });
        w.snd.thud(hard ? 1.2 : 0.6);
        if (hard) {
          this.stage.scorch(c.pos, 1.35);
          w.fx.ring(c.pos, 2.6, 0.36);
          w.dir.shake(0.4);
          w.hitstop(5);
          w.room.fur.blast(c.pos, 3, 2.4, rng);
          w.fx.cubesBurst(c.pos, 16, 5);
        }
        if (u.st === 'ko') {
          u.vy = 0;
          u.kx *= 0.3;
          u.kz *= 0.3;
          c.play('down', { fade: 0.03 });
        } else if (u.st === 'rebound') {
          u.vy = 0;
          this.set(u, 'land', 'land', 0.03);
        } else {
          this.set(u, 'down', 'down', 0.03);
          if (hard && this.phase === 'fight') this.stage.coins(c.pos, 2);
        }
      }
    } else if (c.pos.y > 0 && ['skill', 'tilt', 'windup', 'awaken', 'charge', 'hurt', 'gstun', 'counter', 'guard', 'idle'].includes(u.st)) {
      c.pos.y = Math.max(0, c.pos.y - dt * (u.st === 'hurt' || u.st === 'idle' ? 5 : 2.2));
    }
    const m = 0.35;
    const ox = c.pos.x;
    const oz = c.pos.z;
    c.pos.x = clamp(ox, -ARENA.x + m, ARENA.x - m);
    c.pos.z = clamp(oz, ARENA.z0 + m, ARENA.z1 - m);
    const sp = Math.hypot(u.kx, u.kz);
    if (u.st === 'launch' && u.fly && (ox !== c.pos.x || oz !== c.pos.z) && sp > 4) this.splat(u);
    if (Math.floor(w.now * 10) % 2 === 0 && (u.st === 'ndash' || u.st === 'cdash' || u.st === 'step' || u.st === 'launch') && c.pos.y < 1) w.room.fur.blast(c.pos, 1.3, 0.75, rng);
  }

  /** Wall splat. The wall survives once; the second time you go into the next classroom. */
  private splat(u: Unit) {
    const { w } = this;
    const by = this.foe(u);
    const p = u.c.pos;
    const side = Math.abs(p.x) / ARENA.x > Math.max(-p.z / -ARENA.z0, p.z / ARENA.z1) ? (p.x < 0 ? 'x-' : 'x+') : p.z < 0 ? 'z-' : 'z+';
    const at = p.clone().setY(p.y + 1.1);
    w.snd.crash();
    w.dir.shake(0.4);
    w.fx.smoke(at, 9, { spread: 3.4, size: 0.22, life: 0.7 });
    w.fx.cubesBurst(at, 18, 4.5, [[0.95, 0.9, 0.8], [0.8, 0.72, 0.62]]);
    w.fx.text('CRAAASH!', { at: at.clone().add(V(0, 0.9, 0)), size: 0.46, a: INK_RED[0], b: INK_RED[1], life: 0.7, grow: 0.2 });
    this.stage.wallHit(side, at);
    this.wallHp--;
    if (this.wallHp <= 0 && this.phase === 'fight' && !this.attract && this.o.mode !== 'train' && u.hp > 60) return this.breakWall(u, by, side);
    w.impact([2], at);
    w.hitstop(5, u.c);
    this.set(u, 'wall', 'wall', 0.03);
    u.fly = false;
    u.kx = u.kz = u.vy = 0;
    u.hp = Math.max(1, u.hp - 24);
    u.takenDmg += 24;
    u.c.pos.y = Math.max(0.35, Math.min(u.c.pos.y, 0.8));
    u.c.yaw = side === 'x-' ? Math.PI / 2 : side === 'x+' ? -Math.PI / 2 : side === 'z-' ? 0 : Math.PI;
    u.wallHit = true;
  }
  private breakWall(u: Unit, by: Unit, side: 'x-' | 'x+' | 'z-' | 'z+') {
    const next = MOOD_NEXT[this.w.room.mood];
    this.play(new WallShow(this.w, by, u, side, next), () => {
      this.wallHp = 2;
      this.stage.clear();
      this.settle(by, u, [1.7, 0.5], [-1.2, -0.4]);
      this.hurt(u, 60, { by, quiet: true, stop: 0, keep: true });
      this.set(u, 'up', 'getup', 0);
      u.inv = 0.7;
      this.gain(by, 15);
      this.w.setBoard(rng.pick(['math', 'lit', 'chem', 'eng'] as const));
      this.w.writeP = 0.3;
      this.tell(L('', 'Wrong classroom!'), by.i, 'good');
    });
  }

  /** Reset both fighters after a cinematic. */
  settle(A: Unit, D: Unit, pa: [number, number], pd: [number, number], down = false) {
    const { w } = this;
    w.domains.set(null);
    w.ghosts.clear();
    for (const [u, p] of [[A, pa], [D, pd]] as const) {
      u.c.root.rotation.set(0, u.c.yaw, 0);
      u.a.root.visible = true;
      u.c.u.uDark.value = 0;
      u.c.locked = false;
      u.c.resetScale();
      u.kx = u.kz = u.vy = 0;
      u.tapT = u.tap = 0;
      u.buf = {};
      u.c.place(p[0], p[1], 0, 0);
      u.c.root.scale.setScalar(u.size.k);
      this.idle(u, 0);
      if (u.a.extra.flaskL) u.a.extra.flaskL.visible = true;
      if (u.a.extra.roll) u.a.extra.roll.visible = false;
      if (u.a.extra.afro) u.a.extra.afro.visible = false;
    }
    A.c.faceTo(D.c.pos);
    D.c.faceTo(A.c.pos);
    if (down) this.set(D, 'down', 'down', 0);
    D.taken = 0;
    w.teacher.root.visible = w.teacherOn;
    if (w.teacherOn && !w.writing) {
      w.writing = true;
      w.teacher.c.play('write', { fade: 0 });
    }
    w.teacher.c.u.uDark.value = 0;
    if (w.teacher.glasses) w.teacher.glasses.glint.value = 0;
    if (w.room.fur.mode !== 'arena') w.room.fur.snap('arena');
    const d = Math.atan2(D.c.pos.x - A.c.pos.x, D.c.pos.z - A.c.pos.z);
    this.camA = this.units[0] === A ? d : d + Math.PI;
    w.snd.setMood(this.o.p.includes('sensei') ? 'boss' : 'fight');
  }

  private separate() {
    const [u, v] = this.units;
    if ([u, v].some((x) => ['launch', 'down', 'wall', 'air', 'chase', 'ko', 'ndash', 'cdash', 'jump', 'rebound', 'throw', 'thrown', 'step'].includes(x.st) || x.ctrl?.k === 'point')) return;
    const p = u.c.pos;
    const q = v.c.pos;
    const dx = q.x - p.x;
    const dz = q.z - p.z;
    const d = Math.hypot(dx, dz) || 0.01;
    if (d >= 0.78) return;
    const k = (0.78 - d) / 2 / d;
    p.x -= dx * k;
    p.z -= dz * k;
    q.x += dx * k;
    q.z += dz * k;
  }

  /** "Tilt 30°": the camera rolls, the foe and furniture slide downhill. */
  startTilt(by: Unit, dir: number) {
    this.tiltT = 2.3;
    this.tiltDir = dir;
    this.tiltOn = this.foe(by);
  }
  private roomTilt(dt: number) {
    if (this.tiltT <= 0) return;
    this.tiltT -= dt;
    const u = this.tiltOn!;
    const e = this.w.dir.cam.matrixWorld.elements;
    const l = Math.hypot(e[0], e[2]) || 1;
    if (!['down', 'up', 'ko', 'wall', 'launch', 'thrown'].includes(u.st)) {
      const f = 26 * dt * this.tiltDir;
      u.kx += (e[0] / l) * f;
      u.kz += (e[2] / l) * f;
      const m = Math.max(Math.abs(u.c.pos.x) / (ARENA.x - 0.36), u.c.pos.z > 0 ? u.c.pos.z / (ARENA.z1 - 0.36) : -u.c.pos.z / (-ARENA.z0 - 0.36));
      if (m >= 0.999 && Math.hypot(u.kx, u.kz) > 3.4) {
        this.tiltT = Math.min(this.tiltT, 0.4);
        this.hurt(u, 74, { by: this.foe(u), kb: 0, lvl: 2, stop: 9, wall: true });
        const st = u.st as St;
        if (st === 'launch') {
          u.kx = (e[0] / l) * this.tiltDir * 6;
          u.kz = (e[2] / l) * this.tiltDir * 6;
        }
      } else if (Math.floor(this.tiltT * 9) !== Math.floor((this.tiltT + dt) * 9)) this.w.fx.smoke(u.c.pos, 2, { spread: 1, size: 0.15, life: 0.4 });
    }
    if (Math.floor(this.tiltT * 5) !== Math.floor((this.tiltT + dt) * 5)) this.w.room.fur.blast(a.set((-e[0] / l) * this.tiltDir * 3, 0, (-e[2] / l) * this.tiltDir * 3), 1.1, 5, rng);
  }

  /* ================================================================ */
  /* THE TEACHER                                                       */
  /* ================================================================ */

  provoke() {
    if (this.phase === 'fight' && this.w.teacherOn) this.chalkT = 0;
  }

  private teacher(dt: number) {
    const { w } = this;
    if (!w.teacherOn || this.o.mode === 'train') return;
    if (this.phase === 'fight') {
      this.chalkT -= dt;
      if (this.chalkT > 0) return;
      if (this.units.some((u) => ['chase', 'air', 'throw', 'thrown', 'cdash', 'awaken'].includes(u.st))) return;
      this.phase = 'warn';
      this.looks++;
      this.warnDur = this.warnT = this.looks === 1 ? 1.65 : rng.range(1.05, 1.45);
      w.writing = false;
      w.teacher.c.play('freeze', { fade: 0.02 });
      w.snd.chalkStop();
      w.snd.duck();
      this.push();
      return;
    }
    if (this.phase !== 'warn') return;
    this.warnT -= dt;
    w.pipe.p.uDesat.value = Math.min(0.7, (1 - this.warnT / this.warnDur) * 0.9);
    if (Math.floor(this.warnT * 4) !== Math.floor((this.warnT + dt) * 4)) w.snd.clock();
    if (this.warnT > 0) return;
    if (this.looks > 1 && rng.next() < 0.2) {
      this.phase = 'fight';
      w.pipe.p.uDesat.value = 0;
      w.writing = true;
      w.teacher.c.play('write', { fade: 0.1 });
      w.snd.sneeze();
      w.fx.text('ACHOO!', { at: w.teacher.c.head(V()).add(V(0, 0.5, 0.2)), size: 0.36, a: INK_WHITE[0], b: INK_BLUE[1], life: 1, grow: 0.3 });
      this.chalkT = rng.range(8, 13);
      w.snd.setMood('fight');
      this.tell(L('', 'He just sneezed…'), -1, 'info');
      return;
    }
    const seated = this.units.filter((u) => u.st === 'sit');
    const caught = this.units.filter((u) => u.st !== 'sit');
    const spot = this.units.map((u) => [u.c.pos.x, u.c.pos.z] as [number, number]);
    const [p, q] = this.units;
    this.stage.clear();
    this.ents.forEach((e) => e.end?.());
    this.ents = [];
    this.play(new LookShow(w, seated, caught, this.looks > 1), () => {
      const back = () => {
        const near = Math.hypot(spot[0][0] - spot[1][0], spot[0][1] - spot[1][1]) < 1.6;
        const s1: [number, number] = near ? [spot[0][0] < 0 ? spot[0][0] + 2 : spot[0][0] - 2, spot[1][1]] : spot[1];
        const crit = [p.crit, q.crit];
        this.settle(p, q, spot[0], s1);
        p.crit = crit[0];
        q.crit = crit[1];
        this.chalkT = rng.range(12, 18);
      };
      if (!caught.length) return back();
      this.play(new ChalkShow(w, caught, seated), () => {
        back();
        for (const u of caught) {
          u.stats.caught++;
          const dmg = 135 * (this.foe(u).mods.has('pierce') ? 1.5 : 1);
          u.taken = 0;
          if (u.hp <= dmg && this.o.mode !== 'train') u.hp = Math.max(1, Math.min(u.hp, 1));
          else this.hurt(u, dmg, { quiet: true, stop: 0, keep: true });
          this.set(u, 'down', 'down', 0);
          u.od = Math.max(0, u.od - 20);
        }
        this.tell(caught.length > 1 ? L('', 'Both caught red-handed!') : L('', 'Caught red-handed!'), caught.length > 1 ? -1 : caught[0].i, 'bad');
      });
    });
  }

  /* ================================================================ */
  /* POP QUIZ                                                          */
  /* ================================================================ */

  startQuiz(by: Unit) {
    const v = this.foe(by);
    const { w } = this;
    this.phase = 'quiz';
    const q = rng.pick(QUIZ);
    this.quiz = { q, t: 0, dur: v.pad ? 4.2 : 1.7, side: v.i, res: null, pick: -1 };
    this.set(v, 'ctrl', 'panic', 0.05);
    v.ctrl = { k: 'broken', dur: 9 };
    v.c.setFace('shock', true);
    v.buf = {};
    if (v.pad) v.pad.pressed.clear();
    by.c.play('point', { fade: 0.05, restart: true });
    w.snd.duck();
    w.snd.bell();
    w.pipe.p.uDesat.value = 0.75;
    this.push();
  }
  private quizPhase(dt: number, real: number) {
    const Q = this.quiz!;
    const { w } = this;
    Q.t += real;
    const v = this.units[Q.side];
    const by = this.foe(v);
    this.camera(false);
    void dt;
    if (Q.res === null) {
      if (Math.floor(Q.t * 2) !== Math.floor((Q.t - real) * 2)) w.snd.clock();
      let pick = -1;
      if (v.pad) {
        const p = v.pad;
        if (Q.t > 0.35) {
          if (p.y < -0.6) pick = 0;
          else if (p.x < -0.6) pick = 1;
          else if (p.y > 0.6) pick = 2;
          else if (p.x > 0.6) pick = 3;
        }
      } else if (Q.t > 1.2) pick = rng.next() < 0.35 + this.level * 0.14 ? Q.q.ok : (Q.q.ok + 1) % 4;
      if (pick >= 0 || Q.t >= Q.dur) this.answer(pick);
      return;
    }
    if (Q.t > 0.95) {
      this.quiz = null;
      this.phase = 'fight';
      w.pipe.p.uDesat.value = 0;
      w.snd.setMood('boss');
      if (Q.res) {
        this.gain(v, 20);
        this.idle(v);
        this.command(by, 'broken', 1.7, 'dizzy');
        by.c.setFace('shock', true);
      } else {
        this.idle(v);
        v.taken = 0;
        this.hurt(v, 150, { by, up: 6, kb: 5, lvl: 2, stop: 14 });
      }
    }
  }
  /** pick: 0 up, 1 left, 2 down, 3 right. */
  answer(pick: number) {
    const Q = this.quiz;
    if (!Q || Q.res !== null) return;
    Q.pick = pick;
    Q.res = pick === Q.q.ok;
    Q.t = 0;
    if (Q.res) this.w.snd.perfect();
    else {
      this.w.snd.buzz();
      this.w.snd.stamp();
    }
    this.push();
  }

  /* ================================================================ */
  /* KO, CARDS                                                         */
  /* ================================================================ */

  private ko(v: Unit, dir: THREE.Vector3) {
    const { w } = this;
    v.hp = 0;
    this.phase = 'ko';
    this.koT = 0;
    this.koL = v;
    this.set(v, 'ko', 'launch', 0.02);
    v.vy = 6.4;
    v.kx = dir.x * 7;
    v.kz = dir.z * 7;
    v.burn = 0;
    w.slow(0.22, 0.95);
    w.snd.setMood('off');
    w.snd.boom();
    w.zoom(0.28);
    w.dir.shake(0.6);
    w.fx.cubesBurst(v.c.pos.clone().setY(1), 40, 7);
    w.fx.exams(v.c.pos.clone().setY(1), 30, 5);
    w.bubble.mesh.visible = false;
    w.slip.removeFromParent();
    w.pipe.p.uDesat.value = 0;
    const f = this.foe(v);
    f.stats.best = Math.max(f.stats.best, v.taken);
    f.awake = 0;
    v.awake = 0;
    this.push();
  }
  private timeUp() {
    const [p, q] = this.units;
    const w = this.w;
    this.clock = 0;
    w.snd.chime(true);
    const l = p.hp / p.max === q.hp / q.max ? (rng.next() < 0.5 ? p : q) : p.hp / p.max < q.hp / q.max ? p : q;
    this.phase = 'ko';
    this.koT = 0;
    this.koL = l;
    this.set(l, 'ko', 'nod', 0.1);
    l.c.setFace('sad', true);
    w.snd.setMood('off');
    this.say(L('', "TIME'S UP!"), L('', 'Pens down'));
  }
  private koControl(u: Unit, dt: number) {
    if (u.st === 'sit') this.stand(u);
    if (u === this.koL) return;
    if (u.c.pos.y > 0) {
      u.vy -= 18 * dt;
      u.c.pos.y = Math.max(0, u.c.pos.y + u.vy * dt);
      return;
    }
    if (this.koT > 1.1 && u.c.clipName !== this.winClip(u)) {
      u.st = 'idle';
      u.c.play(this.winClip(u), { fade: 0.14 });
      u.c.setFace(u.def.id === 'rin' || u.def.id === 'shibu' ? 'joy' : 'smug');
      if (u.a.book) u.a.book.visible = u.def.id === 'fumi';
    }
  }
  winClip(u: Unit): ClipName {
    return ({ shino: 'shoulder', fumi: 'read', shibu: 'cheer', rin: 'laugh', rei: 'fold', sensei: 'gLazy' } as Record<FighterId, ClipName>)[u.def.id];
  }
  private koPhase(real: number) {
    const was = this.koT;
    this.koT += real;
    if (was < 0.85 && this.koT >= 0.85 && this.clock > 0) this.say(L('', 'FLUNKED!'), this.koL!.def.name);
    if (this.koT < 3.1) return;
    const win = this.foe(this.koL!);
    win.wins++;
    const need = this.o.toWin ?? 2;
    if (win.wins >= need) {
      this.winner = win.i;
      this.phase = 'over';
      this.w.snd.chime();
      this.push();
      return;
    }
    this.phase = 'card';
    this.picker = this.koL!.i;
    this.cards = deal(this.koL!.mods);
    this.cardT = this.koL!.pad ? 99 : 1.4;
    this.push();
  }
  private cardPhase(real: number) {
    this.camera(false);
    this.cardT -= real;
    if (this.cardT <= 0) this.pick(rng.pick(this.cards).id);
  }
  pick(id: string) {
    if (this.phase !== 'card' || this.picker === null) return;
    if (!this.cards.some((c) => c.id === id)) return;
    const u = this.units[this.picker];
    u.mods.add(id);
    this.w.snd.stamp();
    this.picker = null;
    this.cards = [];
    this.round++;
    this.startRound(false);
    this.tell(`${u.def.name}: ${L(...CARDS.find((c) => c.id === id)!.name)}`, u.i, 'info');
  }

  /* ================================================================ */
  /* CAMERA                                                            */
  /* ================================================================ */

  private camera(hard: boolean) {
    const { w } = this;
    const s = w.dir.shot;
    const [p, q] = this.units;
    const P = p.c.pos;
    const Q = q.c.pos;
    const dx = Q.x - P.x;
    const dz = Q.z - P.z;
    const d = Math.hypot(dx, dz);
    const want = Math.atan2(dx, dz);
    const top = Math.max(P.y, Q.y);
    const solo = this.o.cam ? this.o.cam === 'solo' : !!p.pad && !q.pad;
    const roll = this.tiltT > 0 ? -this.tiltDir * 26 * clamp(this.tiltT / 0.35) * clamp((2.3 - this.tiltT) / 0.22) : 0;
    const rush = p.st === 'cdash' || q.st === 'cdash';
    if (this.phase === 'ko' || this.phase === 'over' || this.phase === 'card') {
      const T = this.phase === 'ko' && this.koT < 1.3 ? this.koL! : this.foe(this.koL ?? q);
      const lose = T === this.koL;
      const y = T.c.yaw + (lose ? 0.9 : 0.35 + Math.sin(this.koT * 0.3) * 0.2);
      const r = lose ? 3.4 : 2.5;
      s.p.set(T.c.pos.x + Math.sin(y) * r, lose ? 0.7 : 1.35, T.c.pos.z + Math.cos(y) * r);
      s.l.set(T.c.pos.x, T.c.pos.y + (lose ? 0.7 : 1.12), T.c.pos.z);
      s.fov = lose ? 46 : 40;
      s.roll = lose ? -7 : 3;
      this.smooth = lose ? 12 : 5;
      G.uFadeZ.value = Math.max(0, r - 0.9);
      return;
    }
    if (solo) {
      if (d > 0.5) this.camA += angDiff(this.camA, want) * (hard ? 1 : 1 - Math.exp(-(p.st === 'step' || p.st === 'cdash' || p.st === 'ndash' ? 1.6 : 3.4) * (1 / 60)));
      const melee = Math.min(1, q.taken / 5);
      const back = 2.95 + d * 0.3 - melee * 0.3;
      const cA = this.camA + lerp(1.02, 0.4, clamp((d - 0.9) / 3.4));
      s.p.set(P.x - Math.sin(cA) * back, 1.58 + d * 0.07 - melee * 0.3 + top * 0.4, P.z - Math.cos(cA) * back);
      s.l.set(lerp(P.x, Q.x, 0.45), 1.02 + top * 0.55, lerp(P.z, Q.z, 0.45));
      s.fov = 47 - melee * 3 + (rush ? 10 : 0);
    } else {
      this.orbit += this.attract ? 0.0022 : 0;
      const n1 = want + Math.PI / 2;
      const n2 = want - Math.PI / 2;
      const t = Math.abs(angDiff(this.camA, n1)) < Math.abs(angDiff(this.camA, n2)) ? n1 : n2;
      this.camA += angDiff(this.camA, t) * (hard ? 1 : 0.035);
      const y = this.camA + (this.attract ? Math.sin(this.orbit) * 0.5 : 0);
      const r = 3.5 + d * 0.78;
      const mx = (P.x + Q.x) / 2;
      const mz = (P.z + Q.z) / 2;
      s.p.set(mx + Math.sin(y) * r, 1.42 + d * 0.07 + top * 0.45, mz + Math.cos(y) * r);
      s.l.set(mx, 1 + top * 0.5, mz);
      s.fov = 42 + (rush ? 7 : 0);
    }
    s.p.y = Math.min(s.p.y, ROOM.h - 0.3);
    s.roll = roll;
    if (this.tiltT > 0) s.fov += 8;
    const n = solo ? P : a.copy(P).add(Q).multiplyScalar(0.5);
    G.uFadeZ.value = Math.max(0, Math.hypot(s.p.x - n.x, s.p.z - n.z) - (solo ? 0.85 : 1.1 + d * 0.35));
  }

  /* ================================================================ */

  private push() {
    if (this.attract) return;
    this.onHud(this.hud());
  }
  hud(): HudState {
    const side = (u: Unit): SideHud => {
      const v = this.foe(u);
      return {
        id: u.def.id, alt: u.a !== this.w.actor(u.def.id, u.i as 0 | 1), hp: Math.max(0, u.hp), max: u.max, od: u.od, subs: u.subs, guard: u.guard, uni: u.uni, broken: u.broken,
        awake: clamp(u.awake / AWAKE_TIME), awakeReady: !u.awakeUsed && u.hp > 0 && u.hp <= u.max * AWAKE_AT, awakeUsed: u.awakeUsed,
        k: clamp(1 - u.cdK / u.def.k.cd), l: clamp(1 - u.cdL / u.def.l.cd), shur: clamp(1 - u.cdS / 0.42), tilt: clamp(1 - u.cdT / u.def.tilt.cd),
        ban: u.ban?.b ?? null, crit: u.crit, wins: u.wins, combo: v.taken, comboDmg: v.takenDmg,
        route: u.st === 'atk' && u.idx >= 2 ? u.def.routes[u.route === 'n' ? 0 : u.route === 'u' ? 1 : 2] : '',
        armed: u.tapT > 0 ? Math.min(2, u.tap) : 0,
        ultKill: u.od >= COST.ult && this.phase === 'fight' && this.o.mode !== 'train' && this.predict(v, ULT_DMG, u, true) >= v.hp,
        burn: u.burn > 0, mods: [...u.mods], ctrl: u.ctrl?.k ?? null, mash: !!u.pad && u.st === 'ctrl' && u.ctrl!.k !== 'broken',
      };
    };
    return {
      phase: this.phase, side: [side(this.units[0]), side(this.units[1])], clock: this.clock, round: this.round,
      teacher: !this.w.teacherOn ? 'none' : this.phase === 'warn' ? 'stop' : this.show && !this.w.writing ? 'look' : 'write',
      warn: this.phase === 'warn' ? clamp(this.warnT / this.warnDur) : 0, sat: [this.units[0].st === 'sit', this.units[1].st === 'sit'], human: [!!this.units[0].pad, !!this.units[1].pad],
      toast: this.toast, cards: this.cards, picker: this.picker, quiz: this.quiz ? { ...this.quiz } : null, winner: this.winner, stats: [{ ...this.units[0].stats }, { ...this.units[1].stats }],
      banner: this.banner, finish: this.finish, train: this.o.mode === 'train',
    };
  }

  leave() {
    this.ents.forEach((e) => e.end?.());
    this.ents = [];
    this.show = null;
    this.stage.clear();
    this.w.clearLens();
    this.w.reset();
  }
}
