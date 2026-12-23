import type { Btn, Fight, Unit } from './fight';
import { rng } from './util';

/** Bốn học lực. Con số là xác suất hoặc giây phản xạ. */
const LV = [
  { react: 0.42, guard: 0.18, sub: 0.1, sitFail: 0.38, pause: [0.7, 1.5], str: [1, 3], skill: 0.25, ult: 0.2, dodge: 0.05, crush: 0.15 },
  { react: 0.3, guard: 0.38, sub: 0.28, sitFail: 0.2, pause: [0.4, 1], str: [2, 4], skill: 0.45, ult: 0.5, dodge: 0.12, crush: 0.35 },
  { react: 0.2, guard: 0.58, sub: 0.5, sitFail: 0.09, pause: [0.2, 0.65], str: [3, 5], skill: 0.65, ult: 0.8, dodge: 0.22, crush: 0.6 },
  { react: 0.13, guard: 0.74, sub: 0.72, sitFail: 0.03, pause: [0.06, 0.4], str: [3, 6], skill: 0.85, ult: 1, dodge: 0.34, crush: 0.8 },
];

export class Brain {
  private wait = 0.6;
  private left = 0;
  private ender: 'n' | 'f' | 'b' = 'n';
  private side = 1;
  private sideT = 0;
  private sitAt = -1;
  private seen: unknown = null;
  private plan: 'guard' | 'dodge' | 'none' = 'none';
  private planT = 0;
  private hold = 0;
  private subFor = -1;
  private air = 0;
  constructor(readonly lv: number) {}

  think(f: Fight, u: Unit, v: Unit, dt: number) {
    const K = LV[Math.max(0, Math.min(3, this.lv))];
    u.held.delete('guard');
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

    /* thầy sắp quay lại */
    const h = f.hud();
    if (f.phase === 'warn') {
      if (this.sitAt < 0) this.sitAt = rng.next() < K.sitFail ? 0 : rng.range(0.12, 0.62);
      if (u.st !== 'sit' && this.sitAt > 0 && h.warn < this.sitAt) press('sit');
      else if (u.st === 'idle' && d < 2 && v.st !== 'sit' && h.warn > this.sitAt + 0.15) press('atk');
      return;
    }
    this.sitAt = -1;
    if (u.st === 'sit') {
      if (u.t > 0.35) press('atk');
      return;
    }

    /* đang ăn đòn */
    if (u.st === 'hurt' || u.st === 'launch' || u.st === 'wall') {
      if (u.taken !== this.subFor) {
        this.subFor = u.taken;
        if (u.taken >= 2 && u.subs >= 1 && rng.next() < K.sub * (u.taken > 4 ? 0.5 : 0.3)) press('guard');
      }
      return;
    }
    this.subFor = -1;
    if (u.st === 'ctrl') {
      if (rng.next() < 0.03 + this.lv * 0.025) press('atk');
      return;
    }
    if (u.st === 'down') {
      if (rng.next() < 0.02 * this.lv) press('dash');
      return;
    }

    /* đang trong chuỗi đòn */
    if (u.st === 'atk' && u.cur) {
      if (u.landed && u.sc >= 10 && rng.next() < K.ult * 0.12) return press('ult');
      if (u.landed && u.cdK <= 0 && u.chain >= 2 && rng.next() < K.skill * 0.06) return press('k');
      if (this.left > 0 && u.t > 0.06 && !u.queue) {
        this.left--;
        if (this.left === 0) go(this.ender === 'f' ? 1 : this.ender === 'b' ? -1 : 0);
        press('atk');
      } else if (u.cur === u.def.kit.launch && u.landed) {
        press('atk');
        this.air = rng.int(1, 4);
      }
      return;
    }
    if (u.st === 'air') {
      if (u.landed && !u.queue && this.air-- > -20) press('atk');
      return;
    }
    if (u.st !== 'idle' && u.st !== 'guard' && u.st !== 'gstun') return;

    /* phản xạ phòng thủ */
    const danger = (v.st === 'atk' && !v.hit && d < 2.9) || v.st === 'lunge' || (v.st === 'skill' && d < 4);
    if (danger && this.seen !== v.cur) {
      this.seen = v.cur;
      const r = rng.next();
      this.plan = r < K.guard ? 'guard' : r < K.guard + K.dodge ? 'dodge' : 'none';
      this.planT = K.react * rng.range(0.4, 1);
    }
    if (!danger && v.st !== 'atk') this.seen = null;
    if (this.planT > 0) this.planT -= dt;
    else if (this.plan === 'guard') {
      this.hold = rng.range(0.25, 0.7);
      this.plan = 'none';
    } else if (this.plan === 'dodge') {
      this.plan = 'none';
      if (rng.next() < 0.3) press('sit');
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

    /* tuyệt kỹ và chiêu */
    if (u.sc >= 10 && d < 4.2 && v.st !== 'guard' && !['down', 'up'].includes(v.st) && rng.next() < K.ult * 0.03) return press('ult');
    if (v.st === 'ctrl' && d > 1.6) this.wait = 0;
    this.wait -= dt;
    this.sideT -= dt;
    if (this.sideT <= 0) {
      this.sideT = rng.range(0.6, 1.6);
      this.side = rng.next() < 0.5 ? -1 : 1;
    }
    if (this.wait > 0) {
      if (d > 4.4) go(1);
      else if (d < 1.7) go(-1, this.side * 0.6);
      else go(d > 3 ? 0.3 : 0, this.side);
      if (this.wait < 0.25 && rng.next() < 0.02) press('dash');
      return;
    }
    if (d > 2.2 && d < 7 && u.cdL <= 0 && rng.next() < K.skill * 0.05) return this.done(K, () => press('l'));
    if (d > 1.4 && d < 6 && u.cdK <= 0 && rng.next() < K.skill * 0.06) return this.done(K, () => press('k'));
    if (['down', 'up'].includes(v.st) || v.inv > 0.1) {
      go(d < 2 ? -1 : 0, this.side);
      return;
    }
    if (d > 4.2) {
      go(1);
      if (rng.next() < 0.03) press('dash');
      return;
    }
    if (v.st === 'guard' && rng.next() < K.crush) {
      go(-1);
      this.left = 0;
      this.done(K, () => press('atk'));
      return;
    }
    const kit = u.def.kit.string.length;
    this.left = Math.min(kit, rng.int(K.str[0], K.str[1]));
    const r = rng.next();
    this.ender = r < 0.34 ? 'f' : r < 0.6 ? 'b' : 'n';
    go(1);
    press('atk');
    this.left = Math.max(0, this.left - 1);
    this.wait = rng.range(K.pause[0], K.pause[1]);
  }
  private done(K: (typeof LV)[number], go: () => void) {
    go();
    this.wait = rng.range(K.pause[0], K.pause[1]);
  }
}
