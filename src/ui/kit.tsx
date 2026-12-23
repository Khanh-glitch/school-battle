import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { FighterId } from '../game/cast';
import type { Game } from '../game/engine';
import { FIGHTERS } from '../game/fighters';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

export function Key({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <kbd className={cx('key', wide && 'wide')}>{children}</kbd>;
}

export function Face({ game, id, flip, className }: { game: Game; id: FighterId; flip?: boolean; className?: string }) {
  const f = FIGHTERS[id];
  return (
    <span className={cx('face', className)} style={{ background: f.col }}>
      <i lang="ja">{f.kanji}</i>
      <img src={game.faces[id]} alt={f.name} style={flip ? { transform: 'scaleX(-1)' } : undefined} draggable={false} />
    </span>
  );
}

/** Vòng bút đỏ khoanh đáp án, nét vẽ chạy dần. */
export function RedCircle() {
  return (
    <svg className="red-circle" viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true">
      <path d="M24 46 C 10 12, 120 4, 188 6 C 272 8, 296 26, 288 46 C 280 70, 150 78, 84 73 C 30 69, 4 58, 16 36 C 24 22, 60 12, 96 9" />
    </svg>
  );
}

const DIR: Record<string, 'l' | 'r' | 'u' | 'd'> = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };

/** Điều hướng menu bằng phím và tay cầm. `cols` = số cột của lưới. */
export function useNav(o: { n: number; cols?: number; start?: number; on?: boolean; pick: (i: number) => void; back?: () => void; move?: (i: number) => void; snd?: Game }) {
  const [i, setI] = useState(o.start ?? 0);
  const ref = useRef({ ...o, i });
  ref.current = { ...o, i };
  const go = useCallback((k: 'l' | 'r' | 'u' | 'd' | 'ok' | 'esc') => {
    const s = ref.current;
    if (s.on === false) return;
    if (k === 'esc') return s.back?.();
    if (k === 'ok') {
      s.snd?.w.snd.pick();
      return s.pick(s.i);
    }
    const c = s.cols ?? 1;
    const d = k === 'l' ? -1 : k === 'r' ? 1 : k === 'u' ? -c : c;
    if (c === 1 && (k === 'l' || k === 'r')) return;
    let j = s.i + d;
    if (j < 0) j += s.n;
    if (j >= s.n) j -= s.n;
    j = Math.max(0, Math.min(s.n - 1, j));
    if (j !== s.i) {
      s.snd?.w.snd.ui();
      setI(j);
      s.move?.(j);
    }
  }, []);
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.repeat && !DIR[e.code]) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT')) return;
      if (DIR[e.code]) {
        e.preventDefault();
        go(DIR[e.code]);
      } else if (e.code === 'Enter' || e.code === 'KeyJ' || e.code === 'Space') {
        if (t?.tagName === 'BUTTON' && t.dataset.nav === undefined && e.code !== 'KeyJ') return;
        e.preventDefault();
        go('ok');
      } else if (e.code === 'Escape' || e.code === 'Backspace') go('esc');
    };
    window.addEventListener('keydown', kd);
    let raf = 0;
    const was: Record<string, boolean> = {};
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const g = navigator.getGamepads?.()?.[0];
      if (!g) return;
      const now: Record<string, boolean> = {
        l: g.buttons[14]?.pressed || g.axes[0] < -0.6, r: g.buttons[15]?.pressed || g.axes[0] > 0.6, u: g.buttons[12]?.pressed || g.axes[1] < -0.6, d: g.buttons[13]?.pressed || g.axes[1] > 0.6, ok: g.buttons[0]?.pressed || g.buttons[2]?.pressed, esc: g.buttons[1]?.pressed,
      };
      for (const k of Object.keys(now)) {
        if (now[k] && !was[k]) go(k as 'ok');
        was[k] = now[k];
      }
    };
    raf = requestAnimationFrame(poll);
    return () => {
      window.removeEventListener('keydown', kd);
      cancelAnimationFrame(raf);
    };
  }, [go]);
  const bind = (k: number) => ({
    'data-nav': '',
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType === 'mouse' && ref.current.i !== k) {
        setI(k);
        ref.current.move?.(k);
      }
    },
    onClick: () => {
      setI(k);
      ref.current.move?.(k);
      ref.current.snd?.w.snd.pick();
      ref.current.pick(k);
    },
  });
  return { i, setI, bind };
}
