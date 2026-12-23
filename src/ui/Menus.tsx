import { useEffect, useRef, useState } from 'react';
import { L, tr } from '../i18n';
import { cardOf, type Card } from '../game/cards';
import { ROSTER, type FighterId } from '../game/cast';
import type { MoodId } from '../game/classroom';
import type { Game, Settings } from '../game/engine';
import type { HudState } from '../game/fight';
import { FIGHTERS } from '../game/fighters';
import { Face, Key, RedCircle, cx, useNav } from './kit';

export type ModeId = 'arcade' | 'vs' | 'duo' | 'train';

export function Loading({ k }: { k: number }) {
  return (
    <div className="loading">
      <div className="logo small"><Logo /></div>
      <div className="load-line"><i style={{ width: `${k * 100}%` }} /></div>
      <p>{L('Đang điểm danh cả lớp…', 'Taking attendance…')} {Math.round(k * 100)}%</p>
    </div>
  );
}

/** Tên gốc trong Drive thiếu chữ S. Thầy đã chấm: trừ một điểm. */
export function Logo() {
  return (
    <span className="logo-in" role="img" aria-label="Battle of Student">
      <b>BATTLE</b>
      <b><small>OF</small> STUDENT<i className="fix"><u>S</u><svg viewBox="0 0 40 60" aria-hidden="true"><path d="M4 4 L20 46 L36 6" /></svg><em>−1</em></i></b>
    </span>
  );
}

export function Title({ game, go }: { game: Game; go: (m: ModeId | 'blueprint' | 'lab' | 'settings') => void }) {
  const items: [ModeId | 'blueprint' | 'lab' | 'settings', string, string][] = [
    ['arcade', L('Thời khoá biểu', 'Timetable'), L('6 ngày, 6 đối thủ, mỗi ngày nhớ sai một thứ', '6 days, 6 rivals, one misconception per day')],
    ['vs', L('Đấu với máy', 'Versus CPU'), L('Chọn đối thủ, học lực và tiết học', 'Pick rival, grade level and time of day')],
    ['duo', L('Hai người một máy', 'Two players'), L('Bàn phím + tay cầm, hoặc chung bàn phím', 'Keyboard + gamepad, or shared keyboard')],
    ['train', L('Tự học', 'Study hall'), L('', 'Endless Overdrive: drill combos, cancels and ultimates')],
    ['blueprint', L('Bản thiết kế', 'Blueprint'), L('', 'Design dossier: combat, cinematics, roadmap (Vietnamese)')],
    ['lab', L('Phòng kỹ thuật', 'Shader lab'), L('Bật tắt từng lớp dựng hình', 'Toggle each rendering layer')],
  ];
  const nav = useNav({ n: items.length, snd: game, pick: (i) => go(items[i][0]) });
  return (
    <div className="title">
      <div className="title-panel">
        <h1 className="logo"><Logo /></h1>
        <div className="fusion-edition"><b>FUSION</b><span>{L('BẢN HỢP TUYỂN', 'CLASSROOM EDITION')}</span></div>
        <p className="title-q">{L('Câu 1. Khi thầy quay lưng viết bảng, em làm gì?', 'Q1. The teacher turns his back. What do you do?')}</p>
        <ol className="menu">
          {items.map(([id, a, b], i) => (
            <li key={id}>
              <button type="button" className={cx(nav.i === i && 'on')} {...nav.bind(i)}>
                <span className="let">{'ABCDEF'[i]}</span>
                <span><b>{a}</b><small>{b}</small></span>
                {nav.i === i && <RedCircle />}
              </button>
            </li>
          ))}
        </ol>
        <div className="title-foot">
          <button type="button" className="plain" onClick={() => go('settings')}>{L('Cài đặt', 'Settings')}</button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- chọn nhân vật ---------------- */

const LEVELS: [string, string][] = [['Yếu', 'Poor'], ['Trung bình', 'Average'], ['Khá', 'Good'], ['Giỏi', 'Excellent']];
const TIMES: [MoodId, string, string][] = [['dusk', 'Tiết 5, chiều muộn', 'Period 5, dusk'], ['day', 'Tiết 2, buổi sáng', 'Period 2, morning'], ['night', 'Lớp học thêm, 21 giờ', 'Cram school, 9 p.m.']];

function Info({ id, right }: { id: FighterId; right?: boolean }) {
  const f = FIGHTERS[id];
  const S = [L('Lực', 'Power'), L('Tốc', 'Speed'), L('Tầm', 'Range'), L('Bựa', 'Absurdity')];
  return (
    <div className={cx('info', right && 'right')} key={id} style={{ ['--c' as string]: f.col }}>
      <span className="info-kanji" lang="ja">{f.kanji}</span>
      <h3>{f.name}</h3>
      <p className="info-sub">{tr(f.subj)}. {tr(f.tag)}.</p>
      <dl className="stats">{S.map((n, i) => <div key={n}><dt>{n}</dt><dd>{[1, 2, 3, 4, 5].map((k) => <i key={k} className={cx(k <= f.stats[i] && 'on')} />)}</dd></div>)}</dl>
      <ul className="moves">
        <li><span className="keys"><Key>K</Key><Key>J</Key></span><div><b>{tr(f.k.name)}</b><small>{tr(f.k.desc)}</small></div></li>
        <li><span className="keys"><Key>K</Key><Key>J</Key> hold</span><div><b>{tr(f.l.name)}</b><small>{tr(f.l.desc)}</small></div></li>
        <li><span className="keys"><Key>K</Key><Key>K</Key><Key>J</Key></span><div><b>{tr(f.u.name)}</b><small>{tr(f.u.desc)}</small></div></li>
        <li><span className="keys"><Key>H</Key></span><div><b>{f.tilt.name}</b><small>{f.tilt.desc}</small></div></li>
        <li><span className="keys">AWAKEN</span><div><b>{f.awaken.name}</b><small>{f.awaken.desc}</small></div></li>
      </ul>
    </div>
  );
}

export interface Pick { p: [FighterId, FighterId]; level: number; mood: MoodId }
export function Select({ game, mode, init, done, back }: { game: Game; mode: ModeId; init: Pick; done: (p: Pick) => void; back: () => void }) {
  const [step, setStep] = useState(0);
  const [p, setP] = useState<[FighterId, FighterId | null]>([init.p[0], mode === 'arcade' ? null : init.p[1]]);
  const [level, setLevel] = useState(init.level);
  const [mood, setMood] = useState<MoodId>(init.mood);
  const scene = useRef<ReturnType<Game['select']> | null>(null);
  const cur = step === 0 ? p[0] : p[1] ?? 'rei';
  useEffect(() => {
    const s = game.select();
    scene.current = s;
    s.set(0, init.p[0], false, true);
    return () => {
      scene.current = null;
    };
  }, [game]); // eslint-disable-line react-hooks/exhaustive-deps
  const hover = (i: number) => {
    const id = ROSTER[i];
    if (step === 0) {
      setP([id, p[1]]);
      scene.current?.set(0, id);
    } else if (step === 1) {
      setP([p[0], id]);
      scene.current?.set(1, id, id === p[0]);
    }
  };
  const nav = useNav({
    n: ROSTER.length, cols: 6, start: ROSTER.indexOf(cur), on: step < 2, snd: game, move: hover,
    pick: (i) => {
      const id = ROSTER[i];
      scene.current?.confirm(step as 0 | 1);
      if (step === 0) {
        if (mode === 'arcade') return void window.setTimeout(() => done({ p: [id, 'rei'], level, mood }), 650);
        setStep(1);
        const n = p[1] ?? 'rei';
        nav.setI(ROSTER.indexOf(n));
        scene.current?.set(1, n, n === id);
      } else if (mode === 'vs') setStep(2);
      else window.setTimeout(() => done({ p: [p[0], id], level, mood }), 500);
    },
    back: () => {
      if (step === 0) back();
      else {
        setStep(0);
        nav.setI(ROSTER.indexOf(p[0]));
        scene.current?.set(1, null);
      }
    },
  });
  const opt = useNav({ n: 3, on: step === 2, snd: game, pick: (i) => { if (i === 0) setLevel((level + 1) % 4); else if (i === 1) setMood(TIMES[(TIMES.findIndex((t) => t[0] === mood) + 1) % 3][0]); else done({ p: [p[0], p[1]!], level, mood }); }, back: () => setStep(1), start: 2 });
  const T = TIMES.find((t) => t[0] === mood)!;
  return (
    <div className="select">
      <header>
        <button type="button" className="plain" onClick={back}>{L('Về sảnh', 'Back')}</button>
        <h2>{step === 0 ? (mode === 'duo' ? L('Người chơi 1 chọn môn', 'Player 1, pick a subject') : L('Chọn môn tủ của bạn', 'Pick your best subject')) : step === 1 ? (mode === 'duo' ? L('Người chơi 2 chọn môn', 'Player 2, pick a subject') : L('Chọn đối thủ', 'Pick your rival')) : L('Đề bài', 'Conditions')}</h2>
      </header>
      <Info id={p[0]} />
      {step > 0 && p[1] && <Info id={p[1]} right />}
      {step < 2 ? (
        <div className="roster">
          {ROSTER.map((id, i) => (
            <button key={id} type="button" className={cx('tile', nav.i === i && 'on', step === 1 && p[0] === id && 'taken')} {...nav.bind(i)}>
              <Face game={game} id={id} />
              <b>{FIGHTERS[id].name}</b>
              {nav.i === i && <span className="tag">{step === 0 ? 'P1' : mode === 'duo' ? 'P2' : 'CPU'}</span>}
            </button>
          ))}
        </div>
      ) : (
        <div className="opts">
          <button type="button" className={cx(opt.i === 0 && 'on')} {...opt.bind(0)}><span>{L('Học lực của máy', 'CPU grade')}</span><b>{L(...LEVELS[level])}</b></button>
          <button type="button" className={cx(opt.i === 1 && 'on')} {...opt.bind(1)}><span>{L('Tiết học', 'Time of day')}</span><b>{L(T[1], T[2])}</b></button>
          <button type="button" className={cx('go', opt.i === 2 && 'on')} {...opt.bind(2)}><b>{L('Vào lớp', 'Enter class')}</b></button>
        </div>
      )}
    </div>
  );
}

/* ---------------- thời khoá biểu ---------------- */

export interface Run { me: FighterId; order: FighterId[]; day: number; mods: string[]; marks: number[]; retry: number }
const DAYS: [string, string][] = [['Thứ hai', 'Mon'], ['Thứ ba', 'Tue'], ['Thứ tư', 'Wed'], ['Thứ năm', 'Thu'], ['Thứ sáu', 'Fri'], ['Thứ bảy', 'Sat']];
const fmt = (n: number) => L(n.toFixed(1).replace('.', ','), n.toFixed(1));

export function Timetable({ game, run, go, quit }: { game: Game; run: Run; go: () => void; quit: () => void }) {
  useNav({ n: 1, snd: game, pick: go, back: quit });
  const f = FIGHTERS[run.order[run.day]];
  return (
    <div className="sheet-wrap">
      <div className="sheet timetable">
        <h2>{L('Thời khoá biểu', 'Timetable')}</h2>
        <div className="week">
          {run.order.map((id, i) => {
            const d = FIGHTERS[id];
            const seen = i <= run.day;
            return (
              <div key={i} className={cx('day', i === run.day && 'now', i < run.day && 'done')} style={{ ['--c' as string]: d.col }}>
                <small>{L(...DAYS[i])}</small>
                {seen ? <Face game={game} id={id} /> : <span className="face unk">?</span>}
                <b>{seen ? tr(d.subj) : L('Chưa báo', 'TBA')}</b>
                {i < run.day && <span className="mark">{fmt(run.marks[i])}</span>}
              </div>
            );
          })}
        </div>
        <div className="sheet-row">
          <div className="have">
            <small>{L('Những điều bạn đang nhớ sai', 'What you currently misremember')}</small>
            {run.mods.length ? <ul>{run.mods.map((m) => <li key={m}>{tr(cardOf(m).name)}</li>)}</ul> : <p>{L('Chưa có gì. Kiến thức vẫn còn đúng.', 'Nothing yet. Your knowledge is still intact.')}</p>}
          </div>
          <div className="next">
            <p>{L('Hôm nay gặp', 'Today you face')} <b>{f.name}</b>. {tr(f.quote)}</p>
            <div className="sheet-btns">
              <button type="button" className="btn red" onClick={go}>{L('Vào học', 'Attend class')}</button>
              <button type="button" className="plain dark" onClick={quit}>{L('Bỏ học', 'Drop out')}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Draft({ game, cards, pick }: { game: Game; cards: Card[]; pick: (id: string) => void }) {
  const nav = useNav({ n: cards.length, cols: 3, snd: game, pick: (i) => pick(cards[i].id) });
  return (
    <div className="card-pick full">
      <h2>{L('Tan học. Hôm nay bạn nhớ sai điều gì?', 'Class dismissed. What did you misremember today?')}</h2>
      <div className="cards">
        {cards.map((c, i) => (
          <button key={c.id} type="button" className={cx('card', nav.i === i && 'on')} {...nav.bind(i)}>
            <small>{tr(c.tag)}</small>
            <b>{tr(c.name)}</b>
            <p>{tr(c.text)}</p>
            {nav.i === i && <RedCircle />}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- phiếu điểm ---------------- */

export function markOf(h: HudState, i: 0 | 1) {
  const s = h.stats[i];
  const me = h.side[i];
  const won = h.winner === i;
  return Math.max(0, Math.min(10, (won ? 7 : 2.5) + (me.hp / me.max) * 2 + Math.min(1.2, s.best * 0.09) + s.perfect * 0.4 - s.caught * 0.9));
}
const remark = (h: HudState, i: 0 | 1) => {
  const s = h.stats[i];
  const won = h.winner === i;
  if (s.caught >= 2) return L('Em có năng khiếu gây chú ý.', 'You have a gift for being noticed.');
  if (s.perfect >= 2) return L('Diễn xuất tốt. Nên cân nhắc trường sân khấu.', 'Fine acting. Consider drama school.');
  if (!won && s.dmg < 400) return L('Cần cố gắng. Đặc biệt là phần né.', 'Must try harder. Especially at dodging.');
  if (!won) return L('Có tinh thần. Chưa có kết quả.', 'Good spirit. No result.');
  if (s.best >= 12) return L('Combo dài hơn cả bài văn của em.', 'That combo was longer than your essay.');
  return L('Đánh nhau giỏi. Nhưng đây là lớp học.', 'Great fighter. But this is a classroom.');
};

export function Result({ game, h, me, buttons }: { game: Game; h: HudState; me: 0 | 1; buttons: { t: string; f: () => void; red?: boolean }[] }) {
  const nav = useNav({ n: buttons.length, snd: game, pick: (i) => buttons[i].f() });
  const s = h.stats[me];
  const f = FIGHTERS[h.side[me].id];
  const m = markOf(h, me);
  const conduct = s.caught === 0 ? L('Tốt', 'Good') : s.caught === 1 ? L('Khá', 'Fair') : L('Báo phụ huynh', 'Parents notified');
  const rows: [string, string][] = [
    [L('Sát thương gây ra', 'Damage dealt'), `${((s.dmg / 1000) * 30).toFixed(1)} cm`],
    [L('Combo dài nhất', 'Longest combo'), String(s.best)],
    [L('Diễn sâu', 'Perfect acting'), String(s.perfect)],
    [L('Nhờ điểm danh hộ', 'Proxy attendance used'), String(s.subs)],
    [L('Bị thầy bắt', 'Caught by teacher'), String(s.caught)],
    [L('Hạnh kiểm', 'Conduct'), conduct],
  ];
  return (
    <div className="result">
      <div className="sheet report">
        <header><h2>{h.winner === me ? L('Đậu', 'Passed') : L('Trượt', 'Failed')}</h2><span>{f.name}, {tr(f.subj)}</span></header>
        <dl>{rows.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
        <p className="hand">{remark(h, me)}</p>
        <div className="mark big"><b>{fmt(m)}</b><RedCircle /></div>
        <div className="sheet-btns">{buttons.map((b, i) => <button key={b.t} type="button" className={cx(b.red ? 'btn red' : 'btn', nav.i === i && 'on')} {...nav.bind(i)}>{b.t}</button>)}</div>
      </div>
    </div>
  );
}

export function Gpa({ game, run, home }: { game: Game; run: Run; home: () => void }) {
  useNav({ n: 1, snd: game, pick: home, back: home });
  const avg = Math.max(0, run.marks.reduce((a, b) => a + b, 0) / run.marks.length - run.retry * 0.4);
  const rank = avg >= 9 ? L('Xuất sắc', 'Outstanding') : avg >= 8 ? L('Giỏi', 'Excellent') : avg >= 6.5 ? L('Khá', 'Good') : avg >= 5 ? L('Trung bình', 'Average') : L('Yếu', 'Poor');
  return (
    <div className="sheet-wrap">
      <div className="sheet gpa">
        <h2>{L('Học bạ', 'Transcript')}</h2>
        <table><tbody>{run.order.map((id, i) => <tr key={i}><td>{L(...DAYS[i])}</td><td>{tr(FIGHTERS[id].subj)}</td><td>{fmt(run.marks[i])}</td></tr>)}</tbody></table>
        <p>{L('Học lại', 'Retakes')}: {run.retry}. {L('Điều nhớ sai', 'Misconceptions')}: {run.mods.length}.</p>
        <div className="mark big"><b>{fmt(avg)}</b><RedCircle /></div>
        <p className="hand">{L(`Xếp loại ${rank}. Được lên lớp. Thầy đi nghỉ mát.`, `Rank: ${rank}. You may graduate. The teacher needs a holiday.`)}</p>
        <div className="sheet-btns"><button type="button" className="btn red" onClick={home}>{L('Nghỉ hè', 'Summer break')}</button></div>
      </div>
    </div>
  );
}

/* ---------------- tạm dừng, cài đặt ---------------- */

export function Pause({ game, id, resume, quit, restart }: { game: Game; id: FighterId; resume: () => void; quit: () => void; restart: () => void }) {
  const items = [[L('Học tiếp', 'Resume'), resume], [L('Làm lại từ đầu', 'Restart'), restart], [L('Về sảnh', 'Quit to lobby'), quit]] as const;
  const nav = useNav({ n: 3, snd: game, pick: (i) => items[i][1](), back: resume });
  const f = FIGHTERS[id];
  const rows: [React.ReactNode, string][] = [
    [<><Key>W</Key><Key>A</Key><Key>S</Key><Key>D</Key></>, 'Move. While comboing, W / S picks the Up / Down route'],
    [<Key>J</Key>, `5-hit string “${f.routes[0]}”. Hits 2–4 are the Golden Zone`],
    [<><Key>W</Key>+<Key>J</Key></>, `“${f.routes[1]}”: launcher, press J to chase into a 4-hit air combo`],
    [<><Key>S</Key>+<Key>J</Key></>, `“${f.routes[2]}”: a slam that cannot be rebounded`],
    [<><Key>K</Key><Key>J</Key></>, `${tr(f.k.name)} (25 OD). Keep holding J for ${tr(f.l.name)}`],
    [<><Key>K</Key><Key>K</Key><Key>J</Key></>, `Secret Technique “${tr(f.u.name)}” (70 OD, the starter must connect). I also works`],
    [<><Key>K</Key><Key wide>Space</Key></>, 'Chakra Dash (12 OD, hold Space to charge). Swats tools; guard cancels it'],
    [<><Key>K</Key><Key>L</Key></>, 'Power Throw (10 OD). L alone throws your tool'],
    [<Key>H</Key>, `${f.tilt.name}: ${f.tilt.desc}`],
    [<><Key>U</Key>+<Key>J</Key></>, `Grab “${f.grab.name}” (beats guard)`],
    [<Key>U</Key>, 'Guard. On impact: perfect guard. While being hit: Proxy Attendance (substitution)'],
    [<><Key>U</Key>+<Key wide>Space</Key></>, 'Counterattack (10 OD), timed as the hit lands'],
    [<Key wide>Space</Key>, 'Jump. Twice: Ninja Dash. While launched: Rebound'],
    [<><Key>O</Key>/<Key>Shift</Key></>, 'Ninja Move: quick step with invulnerability'],
    [<Key>K</Key>, `Hold to charge Overdrive. Below 38% health keep holding: ${f.awaken.name}`],
    [<Key>C</Key>, 'Sit when the chalk stops. Last-second or dodge sits grant a crit'],
  ];
  return (
    <div className="sheet-wrap dim">
      <div className="sheet pause">
        <h2>{L('Giờ ra chơi', 'Recess')}</h2>
        <div className="pause-grid">
          <div className="pause-menu">{items.map(([t], i) => <button key={t} type="button" className={cx('btn', nav.i === i && 'on', i === 0 && 'red')} {...nav.bind(i)}>{t}</button>)}</div>
          <table className="cmdlist"><tbody>{rows.map(([k, t], i) => <tr key={i}><td>{k}</td><td>{t}</td></tr>)}</tbody></table>
        </div>
      </div>
    </div>
  );
}

export function SettingsPanel({ game, close }: { game: Game; close: () => void }) {
  const [s, set] = useState<Settings>(game.set);
  const up = (p: Partial<Settings>) => {
    const n = { ...s, ...p };
    set(n);
    game.apply(n);
  };
  const [fps, setFps] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setFps(Math.round(game.fps)), 500);
    return () => window.clearInterval(t);
  }, [game]);
  const Q = ['Low', 'Medium', 'High'];
  const rows: [string, string, () => void][] = [
    [L('Âm thanh', 'Sound'), s.sound ? L('Bật', 'On') : L('Tắt', 'Off'), () => up({ sound: !s.sound })],
    [L('Độ phân giải', 'Resolution'), Q[s.quality], () => up({ quality: ((s.quality + 1) % 3) as 0 | 1 | 2 })],
    [L('Giảm chớp đen trắng', 'Reduce black/white flashes'), s.safe ? L('Bật', 'On') : L('Tắt', 'Off'), () => up({ safe: !s.safe })],
    [L('Giảm rung máy quay', 'Reduce camera shake'), s.calm ? L('Bật', 'On') : L('Tắt', 'Off'), () => up({ calm: !s.calm })],
    [L('Xong', 'Done'), '', close],
  ];
  const nav = useNav({ n: rows.length, start: rows.length - 1, snd: game, pick: (i) => rows[i][2](), back: close });
  return (
    <div className="sheet-wrap dim">
      <div className="sheet settings">
        <h2>{L('Cài đặt', 'Settings')}</h2>
        <div className="set-rows">{rows.map(([a, b], i) => <button key={a} type="button" className={cx(nav.i === i && 'on')} {...nav.bind(i)}><span>{a}</span><b>{b}</b></button>)}</div>
        <p className="fps">{L('Tốc độ đo trên máy bạn', 'Measured on your machine')}: {fps} fps, {L('tỉ lệ dựng', 'render scale')} {Math.round(game.renderScale * 100)}%</p>
      </div>
    </div>
  );
}
