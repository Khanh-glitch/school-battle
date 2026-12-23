import { useEffect, useRef, useState } from 'react';
import { L } from '../i18n';
import { ROSTER } from '../game/cast';
import { LAB_DEFAULT, type Game, type LabState } from '../game/engine';
import { FIGHTERS } from '../game/fighters';
import { cx } from './kit';

export function LabControls({ s, set }: { s: LabState; set: (p: Partial<LabState>) => void }) {
  const T: [keyof LabState, string][] = [
    ['outline', L('Viền inverted hull', 'Inverted-hull outline')], ['normals', L('Normal chỉnh tay trên mặt', 'Hand-set face normals')], ['hatch', L('Gạch bóng vẽ tay', 'Hand-drawn hatching')],
    ['limited', L('Hoạt ảnh nhịp 12–24 hình', 'Limited animation, 12–24 fps')], ['grey', L('Tắt màu', 'Greyscale')], ['ink', L('Impact frame', 'Impact frame')], ['close', L('Cận mặt', 'Close-up')],
  ];
  return (
    <div className="lab-ctl">
      <div className="lab-who">{ROSTER.map((id) => <button key={id} type="button" className={cx(s.who === id && 'on')} style={{ ['--c' as string]: FIGHTERS[id].col }} onClick={() => set({ who: id })}>{FIGHTERS[id].name}</button>)}</div>
      <div className="lab-tog">{T.map(([k, t]) => <button key={k} type="button" aria-pressed={!!s[k]} className={cx(s[k] && 'on')} onClick={() => set({ [k]: !s[k] })}><i />{t}</button>)}</div>
    </div>
  );
}

export function useLab(game: Game, open = true) {
  const [s, setS] = useState<LabState>(LAB_DEFAULT);
  useEffect(() => {
    if (open) game.openLab(LAB_DEFAULT);
  }, [game, open]);
  const set = (p: Partial<LabState>) => {
    const n = { ...s, ...p };
    setS(n);
    game.setLab(n);
  };
  const x = useRef<number | null>(null);
  const drag = {
    onPointerDown: (e: React.PointerEvent) => { x.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); },
    onPointerMove: (e: React.PointerEvent) => { if (x.current !== null) { game.drag(e.clientX - x.current); x.current = e.clientX; } },
    onPointerUp: () => { x.current = null; },
    onPointerCancel: () => { x.current = null; },
  };
  return { s, set, drag };
}

export function Lab({ game, back }: { game: Game; back: () => void }) {
  const { s, set, drag } = useLab(game);
  return (
    <div className="lab">
      <div className="lab-drag" {...drag} />
      <header><button type="button" className="plain" onClick={back}>{L('Về sảnh', 'Back')}</button><h2>{L('Phòng kỹ thuật', 'Shader lab')}</h2><p>{L('Kéo để xoay. Tắt từng lớp để thấy nó gánh phần nào.', 'Drag to rotate. Turn layers off to see what each one carries.')}</p></header>
      <LabControls s={s} set={set} />
    </div>
  );
}
