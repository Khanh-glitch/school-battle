import { useCallback, useEffect, useRef, useState } from 'react';
import { L, useLang } from './i18n';
import { CARDS, deal, type Card } from './game/cards';
import { ROSTER, type FighterId } from './game/cast';
import type { MoodId } from './game/classroom';
import { Game } from './game/engine';
import type { HudState } from './game/fight';
import type { Banner } from './game/world';
import { Blueprint } from './ui/Blueprint';
import { Hud, Touch } from './ui/Hud';
import { Lab } from './ui/Lab';
import { Draft, Gpa, Loading, Pause, Result, Select, SettingsPanel, Timetable, Title, markOf, type ModeId, type Pick, type Run } from './ui/Menus';

type Screen = 'title' | 'select' | 'fight' | 'result' | 'table' | 'draft' | 'gpa' | 'blueprint' | 'lab';
const MOODS: MoodId[] = ['day', 'dusk', 'night'];

export default function App() {
  useLang();
  const [game, setGame] = useState<Game | null>(null);
  const [load, setLoad] = useState(0);
  const [err, setErr] = useState('');
  const [scr, setScr] = useState<Screen>('title');
  const [mode, setMode] = useState<ModeId>('vs');
  const [pick, setPick] = useState<Pick>({ p: ['shino', 'rei'], level: 1, mood: 'dusk' });
  const [run, setRun] = useState<Run | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [hud, setHud] = useState<HudState | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [pause, setPause] = useState(false);
  const [sets, setSets] = useState(false);
  const [need, setNeed] = useState(2);
  const [fights, setFights] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

  useEffect(() => {
    let on = true;
    Game.load((d, n) => on && setLoad(d / n)).then(
      (g) => {
        if (!on) return;
        setGame(g);
        g.attract();
        (window as unknown as { game: Game }).game = g;
      },
      (e: unknown) => setErr(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      on = false;
    };
  }, []);

  useEffect(() => {
    if (game && host.current && scr !== 'blueprint') {
      game.mount(host.current);
      game.visible = true;
    } else if (game && scr === 'blueprint') game.visible = false; // don't burn GPU behind the dossier
  }, [game, scr]);

  const home = useCallback(() => {
    setPause(false);
    setHud(null);
    setScr('title');
    game?.attract();
  }, [game]);

  const fight = useCallback(
    (m: ModeId, p: Pick, r: Run | null) => {
      if (!game) return;
      const boss = m === 'arcade' && r && r.day === 5;
      const n = m === 'arcade' ? (boss ? 2 : 1) : 2;
      setNeed(n);
      setBanner(null);
      setPause(false);
      const f = game.start({ p: p.p, level: p.level, mode: m, mood: p.mood, players: m === 'duo' ? 2 : 1, toWin: n, mods: [r?.mods ?? [], []] });
      setHud(f.hud());
      setFights((x) => x + 1);
      setScr('fight');
    },
    [game],
  );

  /* nối sự kiện từ game sang giao diện */
  const over = useRef(false);
  useEffect(() => {
    if (!game) return;
    game.onBanner = setBanner;
    game.onHud = (h) => {
      setHud(h);
      if (h.phase === 'over' && !over.current) {
        over.current = true;
        window.setTimeout(() => {
          over.current = false;
          if (!game.fight) return;
          game.showResult();
          setBanner(null);
          setScr('result');
        }, 1700);
      }
    };
    game.input.onPause = () => {
      if (!game.fight || game.fight.attract || game.fight.phase === 'over') return;
      game.paused = !game.paused;
      setPause(game.paused);
    };
  }, [game]);

  useEffect(() => {
    if (scr !== 'fight' || !game) return;
    const kd = (e: KeyboardEvent) => {
      if (e.code === 'Enter' && game.fight?.show) game.fight.skip();
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, [scr, game]);

  if (err) return <div className="loading"><p>{L('Trình duyệt này không dựng được WebGL 2.', 'This browser cannot run WebGL 2.')}</p><p>{err}</p></div>;
  if (!game) return <Loading k={load} />;

  const beginDay = (r: Run) => {
    const lv = [0, 1, 1, 2, 2, 3][r.day];
    fight('arcade', { p: [r.me, r.order[r.day]], level: lv, mood: MOODS[r.day % 3] }, r);
  };
  const newRun = (me: FighterId): Run => {
    const rest = ROSTER.filter((x) => x !== 'sensei' && x !== me).sort(() => Math.random() - 0.5);
    const five = [...rest, me].slice(0, 5) as FighterId[];
    return { me, order: [...five, 'sensei'], day: 0, mods: [], marks: [], retry: 0 };
  };

  return (
    <div className={`app scr-${scr}`}>
      <div ref={host} className="stage" hidden={scr === 'blueprint'} />
      {scr === 'title' && !sets && (
        <Title
          game={game}
          go={(m) => {
            game.w.snd.unlock();
            if (m === 'settings') return setSets(true);
            if (m === 'blueprint') return setScr('blueprint');
            if (m === 'lab') return setScr('lab');
            setMode(m);
            setScr('select');
          }}
        />
      )}
      {scr === 'select' && (
        <Select
          key={mode}
          game={game}
          mode={mode}
          init={pick}
          back={home}
          done={(p) => {
            setPick(p);
            if (mode === 'arcade') {
              setRun(newRun(p.p[0]));
              setScr('table');
            } else fight(mode, p, null);
          }}
        />
      )}
      {scr === 'table' && run && <Timetable game={game} run={run} go={() => beginDay(run)} quit={home} />}
      {scr === 'draft' && run && (
        <Draft
          game={game}
          cards={cards}
          pick={(id) => {
            const r = { ...run, mods: [...run.mods, id], day: run.day + 1 };
            setRun(r);
            setScr('table');
          }}
        />
      )}
      {scr === 'gpa' && run && <Gpa game={game} run={run} home={home} />}
      {scr === 'fight' && hud && <Hud game={game} h={hud} banner={banner} need={need} tips={!touch && fights <= 2} />}
      {scr === 'fight' && hud && touch && !pause && <Touch game={game} cine={hud.phase === 'cine'} />}
      {scr === 'fight' && !pause && hud?.phase !== 'cine' && <button type="button" className="pause-btn" aria-label={L('Tạm dừng', 'Pause')} onClick={() => game.input.onPause()}>II</button>}
      {scr === 'fight' && pause && <Pause game={game} id={hud?.side[0].id ?? 'shino'} resume={() => { game.paused = false; setPause(false); }} quit={home} restart={() => fight(mode, mode === 'arcade' && run ? { p: [run.me, run.order[run.day]], level: [0, 1, 1, 2, 2, 3][run.day], mood: MOODS[run.day % 3] } : pick, run)} />}
      {scr === 'result' && hud && (
        <Result
          game={game}
          h={hud}
          me={mode === 'duo' ? hud.winner ?? 0 : 0}
          buttons={
            mode === 'arcade' && run
              ? hud.winner === 0
                ? [{ t: L('Tan học', 'Class dismissed'), red: true, f: () => {
                    const r = { ...run, marks: [...run.marks, markOf(hud, 0)] };
                    setRun(r);
                    if (r.day >= 5) return setScr('gpa');
                    setCards(deal(r.mods));
                    setScr('draft');
                  } }]
                : [{ t: L('Học lại', 'Retake'), red: true, f: () => { const r = { ...run, retry: run.retry + 1 }; setRun(r); beginDay(r); } }, { t: L('Bỏ học', 'Drop out'), f: home }]
              : [{ t: L('Đấu lại', 'Rematch'), red: true, f: () => fight(mode, pick, null) }, { t: L('Chọn lại', 'Reselect'), f: () => setScr('select') }, { t: L('Về sảnh', 'Lobby'), f: home }]
          }
        />
      )}
      {scr === 'lab' && <Lab game={game} back={home} />}
      {scr === 'blueprint' && <Blueprint game={game} back={home} play={() => { setMode('vs'); setScr('select'); }} />}
      {sets && <SettingsPanel game={game} close={() => setSets(false)} />}
      <span hidden>{CARDS.length}</span>
    </div>
  );
}
