import { newPad, type Btn, type Pad } from './fight';

/** `code` (physical keys) so IMEs never swallow inputs. */
const P1: Record<string, Btn> = { KeyJ: 'atk', KeyK: 'chakra', KeyL: 'shur', KeyH: 'tilt', KeyI: 'ult', KeyU: 'guard', KeyO: 'dash', ShiftLeft: 'dash', Space: 'jump', KeyC: 'sit' };
const P2: Record<string, Btn> = { Numpad1: 'atk', Numpad2: 'chakra', Numpad3: 'shur', Numpad7: 'tilt', Numpad5: 'ult', Numpad4: 'guard', Numpad6: 'dash', Numpad0: 'jump', NumpadDecimal: 'sit', Enter: 'atk', ShiftRight: 'dash', Slash: 'guard' };
/** Standard gamepad: A jump, X attack, Y chakra, B shuriken, RB dash, LB/LT guard, RT ultimate, Back/L3 sit, R3 tilt. */
const GP: [number, Btn][] = [[0, 'jump'], [2, 'atk'], [3, 'chakra'], [1, 'shur'], [7, 'ult'], [5, 'dash'], [4, 'guard'], [6, 'guard'], [8, 'sit'], [10, 'sit'], [11, 'tilt']];
const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

export class Input {
  readonly pads: [Pad, Pad] = [newPad(), newPad()];
  duo = false;
  active = false;
  private down = new Set<string>();
  private was: boolean[][] = [[], []];
  readonly stick = { x: 0, y: 0 };
  onPause: () => void = () => undefined;

  constructor() {
    window.addEventListener('keydown', (e) => {
      if (!this.active || e.ctrlKey || e.metaKey) return;
      if (MOVE.has(e.code) || P1[e.code] || (this.duo && P2[e.code])) e.preventDefault();
      if (e.repeat) return;
      this.down.add(e.code);
      if (e.code === 'Escape' || e.code === 'KeyP') this.onPause();
      const a = P1[e.code];
      if (a) this.tap(0, a);
      const b = this.duo ? P2[e.code] : undefined;
      if (b) this.tap(1, b);
    });
    window.addEventListener('keyup', (e) => {
      this.down.delete(e.code);
      const a = P1[e.code];
      if (a) this.pads[0].held.delete(a);
      const b = P2[e.code];
      if (b) this.pads[1].held.delete(b);
    });
    window.addEventListener('blur', () => this.clear());
  }
  tap(i: 0 | 1, b: Btn) {
    this.pads[i].pressed.add(b);
    this.pads[i].held.add(b);
  }
  release(i: 0 | 1, b: Btn) {
    this.pads[i].held.delete(b);
  }
  clear() {
    this.down.clear();
    this.stick.x = this.stick.y = 0;
    for (const p of this.pads) {
      p.held.clear();
      p.pressed.clear();
      p.x = p.y = 0;
    }
  }

  /** Every frame: merge keys, the virtual stick and gamepads. */
  poll() {
    const d = this.down;
    const ax = (n: string, p: string) => (d.has(p) ? 1 : 0) - (d.has(n) ? 1 : 0);
    const [a, b] = this.pads;
    a.x = ax('KeyA', 'KeyD') + (this.duo ? 0 : ax('ArrowLeft', 'ArrowRight')) + this.stick.x;
    a.y = ax('KeyW', 'KeyS') + (this.duo ? 0 : ax('ArrowUp', 'ArrowDown')) + this.stick.y;
    b.x = this.duo ? ax('ArrowLeft', 'ArrowRight') : 0;
    b.y = this.duo ? ax('ArrowUp', 'ArrowDown') : 0;
    const gs = (navigator.getGamepads?.() ?? []).filter((g): g is Gamepad => !!g && g.connected);
    gs.slice(0, 2).forEach((g, n) => {
      const i = this.duo && gs.length === 1 ? 1 : n;
      if (i === 1 && !this.duo) return;
      const p = this.pads[i as 0 | 1];
      const x = Math.abs(g.axes[0]) > 0.25 ? g.axes[0] : (g.buttons[15]?.pressed ? 1 : 0) - (g.buttons[14]?.pressed ? 1 : 0);
      const y = Math.abs(g.axes[1]) > 0.25 ? g.axes[1] : (g.buttons[13]?.pressed ? 1 : 0) - (g.buttons[12]?.pressed ? 1 : 0);
      p.x += x;
      p.y += y;
      for (const [k, act] of GP) {
        const on = !!g.buttons[k]?.pressed;
        if (on && !this.was[n][k]) this.tap(i as 0 | 1, act);
        if (!on && this.was[n][k]) this.release(i as 0 | 1, act);
        this.was[n][k] = on;
      }
      const st = !!g.buttons[9]?.pressed;
      if (st && !this.was[n][9]) this.onPause();
      this.was[n][9] = st;
    });
  }
}
