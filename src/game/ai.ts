import { AWAKE_AT, COST, type Btn, type Fight, type Unit } from './fight';
import { rng } from './util';

/** Four grade levels. Values are probabilities or reaction seconds. */
const LV = [
  { react: 0.42, guard: 0.16, sub: 0.12, sitFail: 0.38, pause: [0.55, 1.2], combo: 0.72, branch: 0.3, jutsu: 0.15, ult: 0.2, cdash: 0.12, grab: 0.12, tool: 0.2, counter: 0, rebound: 0.12, awaken: 0.3, tilt: 0.1 },
  { react: 0.3, guard: 0.34, sub: 0.3, sitFail: 0.2, pause: [0.32, 0.85], combo: 0.86, branch: 0.5, jutsu: 0.4, ult: 0.45, cdash: 0.28, grab: 0.3, tool: 0.35, counter: 0.04, rebound: 0.35, awaken: 0.65, tilt: 0.22 },
  { react: 0.2, guard: 0.5, sub: 0.52, sitFail: 0.09, pause: [0.18, 0.55], combo: 0.95, branch: 0.68, jutsu: 0.6, ult: 0.75, cdash: 0.42, grab: 0.55, tool: 0.45, counter: 0.1, rebound: 0.6, awaken: 0.9, tilt: 0.34 },
  { react: 0.13, guard: 0.66, sub: 0.72, sitFail: 0.03, pause: [0.05, 0.3], combo: 1, branch: 0.82, jutsu: 0.8, ult: 1, cdash: 0.55, grab: 0.75, tool: 0.55, counter: 0.2, rebound: 0.85, awaken: 1, tilt: 0.45 },
];

export class Brain {
  private wait = 0.5;
  private side = 1;
  private sideT = 0;
  private sitAt = -1;
  private seen: unknown = null;
  private plan: 'guard' | 'dodge' | 'counter' | 'none' = 'none';
  private planT = 0;
  private hold = 0;
  private subFor = -1;
  private idx = -1;
  private charging = false;
  constructor(readonly lv: number) {}

  think(f: Fight, u: Unit, v: Unit, dt: number) {
    const K = LV[Math.max(0, Math.min(3, this.lv))];
    u.held.delete('guard');
    u.held.delete('chakra');
    if (dt <= 0) return;
    u.mx = u.mz = 0;
    if (f.show || f.phase === 'ko' || f.phase === 'card' || f.phase === 'over') return;
    const dx = v.c.pos.x - u.c.pos.x;
    const dz = v.c.pos.z - u.c.pos.z;
    const d = Math.hypot(dx, dz) || 0.01;
    const nx = dx / d;
    const nz = dz / d;
    const go = (s: number, st = 0) => {
      const x = nx * s - nz * st;
      const z = nz * s + nx * st;
      const l = Math.hypot(x, z) || 1;
      u.mx = x / l;
      u.mz = z / l;
    };
    const press = (b: Btn) => f.press(u, b);
    const roll = (p: number) => rng.next() < p;

    if (f.phase === 'warn') {
      const warn = f.hud().warn;
      if (this.sitAt < 0) this.sitAt = roll(K.sitFail) ? 0 : rng.range(0.12, 0.62);
      if (u.st !== 'sit' && this.sitAt > 0 && warn < this.sitAt) press('sit');
      else if (u.st === 'idle' && d < 2 && v.st !== 'sit' && warn > this.sitAt + 0.15) press('atk');
      return;
    }
    this.sitAt = -1;
    if (u.st === 'sit') {
      if (u.t > 0.35) press('atk');
      return;
    }

    /* being hit: proxy attendance or rebound */
    if (u.st === 'hurt' || u.st === 'launch' || u.st === 'wall') {
      if (u.taken !== this.subFor) {
        this.subFor = u.taken;
        if (u.taken >= 2 && u.subs >= 1 && roll(K.sub * (u.taken > 4 ? 0.45 : 0.22))) press('guard');
      }
      if (u.st === 'launch' && !u.noRebound && u.t > 0.24 && roll(K.rebound * dt * 5)) press('jump');
      return;
    }
    this.subFor = -1;
    if (u.st === 'ctrl') {
      if (roll(0.03 + this.lv * 0.025)) press('atk');
      return;
    }
    if (u.st === 'down') {
      if (roll(0.02 * this.lv)) press('jump');
      return;
    }

    /* mid-combo decisions: one per hit */
    if (u.st === 'atk' && u.cur) {
      if (u.idx !== this.idx && (u.landed || u.blockedHit || u.t > 0.12)) {
        this.idx = u.idx;
        const golden = u.idx >= 1 && u.idx <= 3;
        if (u.landed && golden) {
          if (u.od >= COST.ult && roll(K.ult * (v.hp < 340 ? 0.6 : 0.16))) return f.cmd(u, 'ult');
          if (u.od >= COST.jutsu && roll(K.jutsu * 0.2)) {
            u.aiAlt = roll(0.3) && u.def.id !== 'rin';
            return f.cmd(u, 'jutsu');
          }
        }
        if (u.landed && u.idx >= 2 && u.idx <= 3 && u.od >= COST.cdash + 15 && roll(K.cdash * 0.2)) return f.cmd(u, 'cdash');
        if (u.blockedHit && roll(K.combo * 0.25)) return press('jump');
        if (roll(K.combo)) {
          if (u.idx === 1) u.aiDir = roll(K.branch) ? rng.pick(['u', 'd'] as const) : 'n';
          press('atk');
        }
      }
      if (u.idx === 4 && u.route === 'u' && u.landed) press('atk');
      return;
    }
    this.idx = -1;
    if (u.st === 'air') {
      if (!u.queue && (u.landed || roll(0.1))) press('atk');
      return;
    }
    if (u.st === 'jump' || u.st === 'rebound' || u.st === 'ndash') {
      if (d < 2.3 && roll(0.14)) press('atk');
      return;
    }
    if (u.st === 'charge') {
      if (this.charging && (u.od < 95 || (!u.awakeUsed && u.hp <= u.max * AWAKE_AT)) && d > 2.2 && v.st !== 'cdash') u.held.add('chakra');
      else this.charging = false;
      return;
    }
    if (u.st !== 'idle' && u.st !== 'guard' && u.st !== 'gstun' && u.st !== 'land') return;
    if (this.charging) {
      if (d > 2.6 && v.st !== 'cdash' && u.od < 95) {
        u.held.add('chakra');
        return;
      }
      this.charging = false;
    }

    /* defence */
    const danger = (v.st === 'atk' && !v.hit && d < 3) || (v.st === 'cdash' && d < 6) || (v.st === 'skill' && d < 4) || (v.st === 'chase');
    if (danger && this.seen !== v.cur) {
      this.seen = v.cur;
      const r = rng.next();
      this.plan = r < K.counter ? 'counter' : r < K.counter + K.guard ? 'guard' : r < K.counter + K.guard + 0.16 ? 'dodge' : 'none';
      this.planT = K.react * rng.range(0.4, 1);
    }
    if (!danger && v.st !== 'atk') this.seen = null;
    if (this.planT > 0) this.planT -= dt;
    else if (this.plan === 'guard') {
      this.hold = rng.range(0.25, 0.65);
      this.plan = 'none';
    } else if (this.plan === 'counter') {
      this.plan = 'none';
      if (u.od >= COST.counter && d < 3) {
        u.held.add('guard');
        press('jump');
        return;
      }
    } else if (this.plan === 'dodge') {
      this.plan = 'none';
      const r = rng.next();
      if (r < 0.2) press('sit');
      else if (r < 0.5) press('jump');
      else {
        go(-0.4, this.side);
        press('dash');
      }
      return;
    }
    if (this.hold > 0) {
      this.hold -= dt;
      u.held.add('guard');
      return;
    }

    /* awakening */
    if (!u.awakeUsed && u.hp <= u.max * AWAKE_AT && d > 2.4 && roll(K.awaken * dt * 1.4)) {
      this.charging = true;
      u.held.add('chakra');
      return;
    }

    /* neutral */
    if (u.od >= COST.ult && d < 4.5 && v.st !== 'guard' && !['down', 'up'].includes(v.st) && roll(K.ult * dt * 0.7)) return f.cmd(u, 'ult');
    if (v.st === 'guard' && d < 1.9 && roll(K.grab * dt * 5)) {
      u.held.add('guard');
      press('atk');
      return;
    }
    if (v.st === 'ctrl' && d > 1.6) this.wait = 0;
    this.wait -= dt;
    this.sideT -= dt;
    if (this.sideT <= 0) {
      this.sideT = rng.range(0.6, 1.6);
      this.side = roll(0.5) ? -1 : 1;
    }
    if (d > 4.4) {
      if (u.od >= COST.cdash + 10 && roll(K.cdash * dt * 1.4)) return f.cmd(u, 'cdash');
      if (roll(K.tool * dt * 1.3)) return u.od > 60 && roll(0.25) ? f.cmd(u, 'cshur') : press('shur');
      if (u.od < 45 && roll(dt * 0.5)) {
        this.charging = true;
        u.held.add('chakra');
        return;
      }
    } else if (d > 2) {
      if (u.od >= COST.jutsu && roll(K.jutsu * dt * 0.55)) {
        u.aiAlt = roll(0.4);
        return f.cmd(u, 'jutsu');
      }
      if (u.cdT <= 0 && roll(K.tilt * dt * 1.2)) return press('tilt');
    }
    if (this.wait > 0) {
      if (d > 4.4) go(1);
      else if (d < 1.7) go(-1, this.side * 0.6);
      else go(d > 3 ? 0.4 : 0, this.side);
      if (this.wait < 0.25 && roll(0.012)) press('jump');
      return;
    }
    if (['down', 'up'].includes(v.st) || v.inv > 0.1) {
      go(d < 2 ? -1 : 0, this.side);
      return;
    }
    if (d > 3.4) {
      go(1);
      if (roll(dt * 1.5)) press(roll(0.5) ? 'dash' : 'jump');
      return;
    }
    u.aiDir = 'n';
    go(1);
    press('atk');
    this.wait = rng.range(K.pause[0], K.pause[1]);
  }
}
