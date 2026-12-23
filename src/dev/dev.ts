import * as THREE from 'three';
import '../index.css';
import { loadAssets } from '../game/assets';
import { Character } from '../game/character';
import { World } from '../game/world';
import { POSES, CLIPS } from '../game/poses';
import { Fight, newPad, type FightOpts } from '../game/fight';
import { ULTS } from '../game/ults';
import * as Shows from '../game/shows';
const c = document.getElementById('c') as HTMLCanvasElement;
(async () => {
  const A = await loadAssets();
  const w = await World.create(A, c);
  const sheet = (n: number, cols: number, W: number, H: number) => {
    const o = document.createElement('canvas');
    o.width = W * cols;
    o.height = H * Math.ceil(n / cols);
    const g = o.getContext('2d')!;
    g.font = 'bold 13px sans-serif';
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
  const fight = (o: Partial<FightOpts>) => {
    const f = new Fight(w, { p: ['shino', 'rei'], human: [null, null], level: 2, mode: 'vs', intro: false, ...o } as FightOpts);
    w.runner = f;
    return f;
  };
  /** Chạy một phân cảnh, chụp tại các mốc thời gian. */
  const film = (mk: (f: Fight) => Shows.Show, times: number[], o: { p?: [any, any]; W?: number; H?: number; cols?: number; mood?: any } = {}) => {
    const { W = 420, H = 236, cols = 4 } = o;
    w.resize(W, H, 1);
    const f = fight({ p: o.p ?? ['shino', 'rei'], mood: o.mood });
    for (let i = 0; i < 6; i++) w.step(1 / 60);
    const s = mk(f);
    f.play(s);
    const sh = sheet(times.length, cols, W, H);
    for (const t of times) {
      let g = 0;
      while (s.t < t && g++ < 1200) w.step(1 / 60);
      sh.add(`${s.constructor.name} ${s.t.toFixed(2)}`);
    }
    const url = sh.url();
    let g = 0;
    while (f.show && g++ < 1500) w.step(1 / 60);
    return url;
  };
  Object.assign(window as any, { THREE, A, w, Character, POSES, CLIPS, Fight, ULTS, Shows, newPad, sheet, fight, film, ready: true });
})();
