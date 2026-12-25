import * as THREE from 'three';
import { loadAssets } from '../game/assets';
import { World } from '../game/world';
import { Fight, type FightOpts, type Unit } from '../game/fight';
import type { FighterId } from '../game/cast';
import type { ClipName } from '../game/poses';
import { castUlt } from '../game/skills';
import { FIGHTERS } from '../game/fighters';
import { moveOf } from '../game/moves';

export async function start() {
  const c = document.getElementById('c') as HTMLCanvasElement;
  const A = await loadAssets();
  const w = await World.create(A, c);
  const sheet = (n: number, cols: number, W: number, H: number) => {
    const o = document.createElement('canvas');
    o.width = W * cols;
    o.height = H * Math.ceil(n / cols);
    const g = o.getContext('2d')!;
    g.font = 'bold 12px sans-serif';
    let i = 0;
    return {
      add(label: string) {
        w.render();
        const x = (i % cols) * W;
        const y = Math.floor(i / cols) * H;
        g.drawImage(c, x, y, W, H);
        g.fillStyle = '#000';
        g.fillText(label, x + 6, y + 15);
        g.fillStyle = '#ff3df2';
        g.fillText(label, x + 5, y + 14);
        i++;
      },
      url: (q = 0.82) => o.toDataURL('image/jpeg', q),
    };
  };
  const fight = (p: [FighterId, FighterId], o: Partial<FightOpts> = {}) => {
    const f = new Fight(w, { p, human: [null, null], level: 2, mode: 'train', intro: false, ...o } as FightOpts);
    w.runner = f;
    return f;
  };
  /** Bảng dáng: mỗi clip chụp tại vài mốc, máy quay nghiêng cố định. */
  const poses = (id: FighterId, list: [string, number[]][], cols = 8, W = 200, H = 210) => {
    w.resize(W, H, 1);
    w.reset();
    w.teacherOn = false;
    w.teacher.root.visible = false;
    w.runner = null;
    const a = w.actor(id, 0);
    w.clean(a);
    a.root.visible = true;
    const n = list.reduce((s, x) => s + x[1].length, 0);
    const sh = sheet(n, cols, W, H);
    w.bg(1, [0.9, 0.9, 0.94], [0.86, 0.86, 0.92]);
    for (const [clip, ts] of list) {
      for (const t of ts) {
        a.c.place(0, 0, Math.PI / 2);
        a.c.play(clip as ClipName, { fade: 0, restart: true });
        for (let k = 0; k <= Math.round(t * 60); k++) a.c.update(1 / 60);
        const s = w.dir.shot;
        s.p.set(0.9, 1.25, 4.3);
        s.l.set(0.1, 1.0, 0);
        s.fov = 40;
        s.roll = 0;
        w.dir.update(0, 0);
        a.c.light(w.dir.cam, 0);
        sh.add(`${clip} ${t}`);
      }
    }
    return sh.url();
  };
  /** Đánh đủ một chuỗi trong trận thật rồi chụp từng mốc. */
  const combo = (id: FighterId, route: 'n' | 'u' | 'd', foe: FighterId = 'rei', cols = 6, W = 300, H = 190, every = 5, total = 24) => {
    w.resize(W, H, 1);
    const f = fight([id, foe]);
    for (let i = 0; i < 30; i++) w.step(1 / 60);
    const u = f.units[0];
    const v = f.units[1];
    v.c.pos.set(0.7, 0, 0);
    u.c.pos.set(-0.7, 0, 0);
    const sh = sheet(total, cols, W, H);
    u.aiDir = route;
    f.attack(u, v);
    for (let i = 0; i < total * every; i++) {
      if (u.st === 'atk' && u.idx < 4) u.queue = route;
      w.step(1 / 60);
      if (i % every === every - 1) sh.add(`${id} ${route} ${u.st} ${u.idx} ${i}`);
    }
    return sh.url();
  };
  const ult = (id: FighterId, foe: FighterId, times: number[] | number, o: { cols?: number; W?: number; H?: number; lethal?: boolean } = {}) => {
    const { cols = 5, W = 384, H = 216 } = o;
    w.resize(W, H, 1);
    const f = fight([id, foe], o.lethal ? { mode: 'vs' } : {});
    for (let i = 0; i < 20; i++) w.step(1 / 60);
    const u = f.units[0];
    const v = f.units[1];
    u.od = 100;
    v.st = 'idle';
    if (o.lethal) v.hp = 40;
    castUlt(f, u, v);
    let g = 0;
    while (!f.show && g++ < 200) w.step(1 / 60);
    const t0 = 0;
    let T = 0;
    const ts = typeof times === 'number' ? Array.from({ length: times }, (_, i) => 0.05 + i * 0.4) : times;
    const sh = sheet(ts.length, cols, W, H);
    for (const t of ts) {
      while (f.show && f.show.t < t && T++ < 3000) w.step(1 / 60);
      if (!f.show) break;
      sh.add(`${id} ${f.show.t.toFixed(2)}`);
    }
    g = 0;
    while (f.show && g++ < 2500) w.step(1 / 60);
    return { url: sh.url(), end: f.show ? 'STUCK' : 'ok', frames: T + g + t0 };
  };
  /** Cho máy đấu máy không cần vẽ, đếm trạng thái và bắt lỗi. */
  const soak = (a: FighterId, b: FighterId, sec = 60) => {
    w.resize(160, 90, 1);
    const f = fight([a, b], { mode: 'vs', toWin: 3 });
    const seen: Record<string, number> = {};
    let ults = 0;
    let was = false;
    let bad = '';
    for (let i = 0; i < sec * 60; i++) {
      w.step(1 / 60);
      f.units.forEach((u) => {
        seen[u.st] = (seen[u.st] ?? 0) + 1;
        if (i % 600 === 599) u.od = 100;
        if (i === 900) u.hp = Math.min(u.hp, u.max * 0.3);
        if (!f.show && (!Number.isFinite(u.c.pos.x + u.c.pos.y + u.c.pos.z) || Math.abs(u.c.pos.x) > 14)) bad = `pos ${u.def.id} ${u.st}`;
      });
      if (f.show && !was) ults++;
      was = !!f.show;
    }
    return { bad, ults, phase: f.phase, round: f.round, leftovers: w.cine.children.length, st: Object.keys(seen).length, seen };
  };
  Object.assign(window as unknown as Record<string, unknown>, { THREE, w, Fight, fight, poses, combo, ult, soak, FIGHTERS, moveOf, castUlt, ready: true });
  return null as unknown as Unit;
}
