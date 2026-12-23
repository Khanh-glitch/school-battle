import { useEffect, useRef, useState } from 'react';
import { getLang, L, tr } from '../i18n';
import type { Btn, HudState, SideHud } from '../game/fight';
import type { Game } from '../game/engine';
import { FIGHTERS } from '../game/fighters';
import type { Banner } from '../game/world';
import { Face, Key, RedCircle, cx, useNav } from './kit';

const KEYS: [Record<Btn, string>, Record<Btn, string>] = [
  { atk: 'J', k: 'K', l: 'L', ult: 'I', guard: 'U', dash: 'O', sit: 'Space' },
  { atk: '1', k: '2', l: '3', ult: '5', guard: '4', dash: '6', sit: '0' },
];

function Ruler({ v, max, flip }: { v: number; max: number; flip: boolean }) {
  const k = Math.max(0, Math.min(1, v / max));
  return (
    <div className={cx('ruler', flip && 'flip', k < 0.25 && 'low')} role="meter" aria-valuenow={Math.round(k * 30)} aria-valuemin={0} aria-valuemax={30} aria-label={L('Máu, tính bằng xăng-ti-mét', 'Health, in centimetres')}>
      <i className="ghost" style={{ width: `${k * 100}%` }} />
      <i className="fill" style={{ width: `${k * 100}%` }}>
        <b className="ticks" />
      </i>
      <span className="nums">{[5, 10, 15, 20, 25].map((n) => <em key={n} style={{ [flip ? 'right' : 'left']: `${(n / 30) * 100}%` }}>{n}</em>)}</span>
      <strong>{(k * 30).toFixed(1)}<small>cm</small></strong>
    </div>
  );
}

function Side({ game, s, i, need }: { game: Game; s: SideHud; i: 0 | 1; need: number }) {
  const f = FIGHTERS[s.id];
  const flip = i === 1;
  return (
    <div className={cx('side', flip && 'flip')}>
      <Face game={game} id={s.id} flip={flip} className={cx('hud-face', s.crit && 'crit')} />
      <div className="side-body">
        <div className="side-name">
          <b>{f.name}</b>
          <span>{tr(f.subj)}</span>
          <span className="wins">{Array.from({ length: need }, (_, n) => <i key={n} className={cx(n < s.wins && 'on')} />)}</span>
        </div>
        <Ruler v={s.hp} max={s.max} flip={flip} />
        <div className="side-row">
          <span className="slips" title={L('Điểm danh hộ', 'Proxy attendance')}>{[0, 1, 2].map((n) => <i key={n} className={cx(s.subs >= n + 1 && 'on')} style={{ ['--k' as string]: Math.max(0, Math.min(1, s.subs - n)) }} />)}</span>
          <span className="guard"><i style={{ width: `${s.guard}%` }} className={cx(s.guard < 35 && 'low')} /></span>
          {s.crit && <span className="chip crit">{L('CHÍ MẠNG', 'CRIT')}</span>}
          {s.ban && <span className="chip ban">{L('CẤM', 'BANNED')} {KEYS[i][s.ban]}</span>}
        </div>
      </div>
    </div>
  );
}

function Gauge({ s, i, human }: { s: SideHud; i: 0 | 1; human: boolean }) {
  const f = FIGHTERS[s.id];
  const K = KEYS[i];
  const full = s.sc >= 10;
  const score = s.sc.toFixed(1);
  const btn = (b: 'k' | 'l', k: number, icon: string, name: string) => (
    <div className={cx('skill', k >= 1 && 'ready', s.ban === b && 'banned')} style={{ ['--k' as string]: k, ['--c' as string]: f.col }}>
      <span className="skill-ic">{icon}</span>
      <Key>{K[b]}</Key>
      <small>{name}</small>
    </div>
  );
  return (
    <div className={cx('gauge', i === 1 && 'flip', full && 'full')}>
      <div className="score">
        <b>{full ? '10' : getLang() === 'vi' ? score.replace('.', ',') : score}</b>
        <span>/10</span>
        {full && <RedCircle />}
      </div>
      <div className="gauge-body">
        <div className="notches">{Array.from({ length: 10 }, (_, n) => <i key={n} style={{ ['--k' as string]: Math.max(0, Math.min(1, s.sc - n)) }} />)}</div>
        {human ? (
          <div className="skills">
            {btn('k', s.k, f.k.icon, tr(f.k.name))}
            {btn('l', s.l, f.l.icon, tr(f.l.name))}
            <div className={cx('skill ult', full && 'ready')} style={{ ['--k' as string]: s.sc / 10, ['--c' as string]: f.col }}>
              <span className="skill-ic">10</span>
              <Key>{K.ult}</Key>
              <small>{tr(f.u.name)}</small>
            </div>
          </div>
        ) : full ? <div className="danger">{L('Coi chừng tuyệt kỹ!', 'Ultimate ready!')}</div> : null}
      </div>
    </div>
  );
}

const RANK: [number, string, string][] = [[20, 'THỦ KHOA', 'VALEDICTORIAN'], [14, 'XUẤT SẮC', 'A+'], [10, 'GIỎI', 'A'], [6, 'KHÁ', 'B'], [3, 'TRUNG BÌNH', 'C']];
function Combo({ s, i }: { s: SideHud; i: 0 | 1 }) {
  const [last, setLast] = useState({ n: 0, d: 0, at: 0 });
  useEffect(() => {
    if (s.combo >= 2) setLast({ n: s.combo, d: s.comboDmg, at: performance.now() });
  }, [s.combo, s.comboDmg]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setNow(performance.now()), 300);
    return () => window.clearInterval(t);
  }, []);
  if (last.n < 2 || now - last.at > 1300) return null;
  const r = RANK.find((x) => last.n >= x[0]);
  return (
    <div className={cx('combo', i === 1 && 'flip')} key={last.at}>
      <b>{last.n}</b>
      <span>HIT</span>
      <em>−{((last.d / 1000) * 30).toFixed(1)} cm</em>
      {r && <strong>{L(r[1], r[2])}</strong>}
    </div>
  );
}

function Teacher({ t }: { t: HudState['teacher'] }) {
  if (t === 'none') return null;
  return (
    <div className={cx('teacher', t)}>
      <span className="wave"><i /></span>
      <small>{t === 'write' ? L('Thầy đang viết', 'Teacher is writing') : t === 'stop' ? L('Phấn dừng!', 'The chalk stopped!') : L('Thầy đang nhìn', 'He is looking')}</small>
    </div>
  );
}

function Banners({ b }: { b: Banner | null }) {
  if (!b) return null;
  switch (b.kind) {
    case 'problem': return <div className="bn-problem" key={b.text}><b>{b.no}</b><p>{b.text}</p></div>;
    case 'say': return <div className="bn-say" key={b.text}><b>{b.who}</b><p>{b.text}</p></div>;
    case 'title': return <div className="bn-title" key={b.name} style={{ ['--c' as string]: b.col }}><small>{b.sub}</small><b>{b.name}</b></div>;
    case 'formula': return <div className="bn-formula" key={b.text + performance.now()} style={{ ['--c' as string]: b.tone ?? '#fff' }}>{b.text}</div>;
    case 'qed': return <div className="bn-qed"><b lang="ja">証明終了</b><span>{L('Điều phải chứng minh', 'Quod erat demonstrandum')}</span></div>;
    case 'grade': return (
      <div className="bn-grade" key={b.q}>
        <small>{L('Câu hỏi', 'Question')}</small>
        <p>{b.q}</p>
        <small>{L('Trả lời', 'Answer')}</small>
        <p className="hand">{b.a}</p>
        <div className="mark"><b>{b.score}</b><RedCircle /></div>
      </div>
    );
    default: return null;
  }
}

function QuizPanel({ q, onPick }: { q: NonNullable<HudState['quiz']>; onPick: (i: number) => void }) {
  const ar = ['↑', '←', '↓', '→'];
  return (
    <div className={cx('quiz', q.res !== null && (q.res ? 'ok' : 'bad'))}>
      <div className="quiz-head"><b>{L('KIỂM TRA ĐỘT XUẤT', 'POP QUIZ')}</b><span className="quiz-time"><i style={{ width: `${q.res === null ? Math.max(0, 1 - q.t / q.dur) * 100 : 0}%` }} /></span></div>
      <p>{tr(q.q.q)}</p>
      <div className="quiz-grid">
        {q.q.a.map((a, i) => (
          <button key={i} type="button" className={cx(`q${i}`, q.pick === i && 'pick', q.res !== null && i === q.q.ok && 'right')} onClick={() => onPick(i)}>
            <Key>{ar[i]}</Key>
            {tr(a)}
          </button>
        ))}
      </div>
      {q.res !== null && <strong className="quiz-res">{q.res ? '10' : '0'}</strong>}
    </div>
  );
}

function CardPick({ game, h }: { game: Game; h: HudState }) {
  const me = h.picker !== null && h.human[h.picker];
  const f = h.picker !== null ? FIGHTERS[h.side[h.picker].id] : null;
  const nav = useNav({ n: h.cards.length || 1, cols: 3, on: me, snd: game, pick: (i) => h.cards[i] && game.fight?.pick(h.cards[i].id) });
  if (!f) return null;
  return (
    <div className="card-pick">
      <h2>{me ? L('Thua hiệp này? Nhớ sai một thứ đi.', 'Lost the round? Misremember something.') : L(`${f.name} đang nhớ sai một thứ…`, `${f.name} is misremembering something…`)}</h2>
      <div className="cards">
        {h.cards.map((c, i) => (
          <button key={c.id} type="button" className={cx('card', me && nav.i === i && 'on')} disabled={!me} {...(me ? nav.bind(i) : {})}>
            <small>{tr(c.tag)}</small>
            <b>{tr(c.name)}</b>
            <p>{tr(c.text)}</p>
            {me && nav.i === i && <RedCircle />}
          </button>
        ))}
      </div>
    </div>
  );
}

const MOVES: Btn[] = ['atk', 'guard', 'dash', 'sit'];
export function Hud({ game, h, banner, need, tips }: { game: Game; h: HudState; banner: Banner | null; need: number; tips: boolean }) {
  const cine = h.phase === 'cine';
  const warn = h.phase === 'warn';
  const clock = Math.max(0, Math.ceil(h.clock * 30));
  const seat = h.human.map((x, i) => x && warn && !h.sat[i]);
  const t = h.toast;
  const [tid, setTid] = useState<number | null>(null);
  const tref = useRef(0);
  useEffect(() => {
    if (!t) return;
    setTid(t.id);
    window.clearTimeout(tref.current);
    tref.current = window.setTimeout(() => setTid(null), 1500);
  }, [t]);
  return (
    <div className={cx('hud', cine && 'cine', warn && 'warned')}>
      <div className="bars" aria-hidden="true"><i /><i /></div>
      <div className="hud-top">
        <Side game={game} s={h.side[0]} i={0} need={need} />
        <div className="hud-mid">
          <div className={cx('clock', h.clock < 15 && !h.train && 'low')}>{h.train ? '∞' : `${String(Math.floor(clock / 60)).padStart(2, '0')}:${String(clock % 60).padStart(2, '0')}`}</div>
          <Teacher t={h.teacher} />
        </div>
        <Side game={game} s={h.side[1]} i={1} need={need} />
      </div>
      <Combo s={h.side[0]} i={0} />
      <Combo s={h.side[1]} i={1} />
      <div className="hud-bot">
        <Gauge s={h.side[0]} i={0} human={h.human[0]} />
        <Gauge s={h.side[1]} i={1} human={h.human[1]} />
      </div>
      {tips && !cine && h.phase === 'fight' && (
        <div className="tips">
          {MOVES.map((b) => <span key={b}><Key wide={b === 'sit'}>{KEYS[0][b] === 'Space' ? L('Cách', 'Space') : KEYS[0][b]}</Key>{{ atk: L('đánh', 'attack'), guard: L('đỡ · thế thân', 'guard · swap'), dash: L('lướt', 'dash'), sit: L('ngồi', 'sit') }[b as 'atk']}</span>)}
          <span><Key>W</Key>+<Key>J</Key>{L('hất tung', 'launch')}</span>
          <span><Key>S</Key>+<Key>J</Key>{L('phá thủ', 'break')}</span>
        </div>
      )}
      {warn && (
        <div className="warn" style={{ ['--k' as string]: h.warn }}>
          {(seat[0] || seat[1]) && <b>{L('NGỒI XUỐNG!', 'SIT DOWN!')}</b>}
          {seat[0] && <span><Key wide>{L('Cách', 'Space')}</Key></span>}
          {seat[1] && <span className="p2"><Key>Num 0</Key></span>}
          {!seat[0] && !seat[1] && <b className="ok">{L('Diễn đi…', 'Act natural…')}</b>}
        </div>
      )}
      {h.side.map((s, i) => s.mash && <div key={i} className={cx('mash', i === 1 && 'flip')}>{L('Bấm loạn lên!', 'Mash everything!')}</div>)}
      {t && tid === t.id && <div key={t.id} className={cx('toast', t.tone, t.side === 0 && 'l', t.side === 1 && 'r')}>{t.text}</div>}
      {h.banner && !cine && <div className="round" key={h.banner.id}><b>{h.banner.text}</b>{h.banner.sub && <span>{h.banner.sub}</span>}</div>}
      <Banners b={banner} />
      {h.quiz && <QuizPanel q={h.quiz} onPick={(i) => h.quiz && h.human[h.quiz.side] && game.fight?.answer(i)} />}
      {h.phase === 'card' && <CardPick game={game} h={h} />}
      {cine && <button type="button" className="skip" onClick={() => game.fight?.skip()}><Key>Enter</Key>{L('Bỏ qua', 'Skip')}</button>}
    </div>
  );
}

/** Cần ảo và nút cho màn hình cảm ứng. */
export function Touch({ game, cine }: { game: Game; cine: boolean }) {
  const pad = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const id = useRef(-1);
  const move = (e: React.PointerEvent) => {
    if (e.pointerId !== id.current || !pad.current) return;
    const r = pad.current.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2);
    let y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    game.input.stick.x = x;
    game.input.stick.y = y;
    setKnob({ x, y });
  };
  const end = () => {
    id.current = -1;
    game.input.stick.x = game.input.stick.y = 0;
    setKnob({ x: 0, y: 0 });
  };
  const B = ({ b, c, t }: { b: Btn; c: string; t: string }) => (
    <button type="button" className={`tb ${c}`} onPointerDown={(e) => { e.preventDefault(); if (cine) game.fight?.skip(); game.input.tap(0, b); }} onPointerUp={() => game.input.release(0, b)} onPointerCancel={() => game.input.release(0, b)} onPointerLeave={() => game.input.release(0, b)}>{t}</button>
  );
  return (
    <div className="touch">
      <div ref={pad} className="stick" onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <i style={{ transform: `translate(${knob.x * 34}px, ${knob.y * 34}px)` }} />
      </div>
      <div className="btns">
        <B b="atk" c="a" t={L('Đánh', 'Hit')} />
        <B b="k" c="k" t="1" />
        <B b="l" c="l" t="2" />
        <B b="ult" c="u" t="10" />
        <B b="dash" c="d" t={L('Lướt', 'Dash')} />
        <B b="guard" c="g" t={L('Đỡ', 'Guard')} />
        <B b="sit" c="s" t={L('NGỒI', 'SIT')} />
      </div>
    </div>
  );
}
