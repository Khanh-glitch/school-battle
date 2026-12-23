import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { L, tr } from '../i18n';
import { COST, MAX_SUBS, type Btn, type HudState, type SideHud } from '../game/fight';
import type { Game } from '../game/engine';
import { FIGHTERS } from '../game/fighters';
import type { Banner } from '../game/world';
import { Face, Key, RedCircle, cx, useNav } from './kit';

export const KEYS: [Record<Btn, string>, Record<Btn, string>] = [
  { atk: 'J', chakra: 'K', jump: 'Space', shur: 'L', tilt: 'H', ult: 'I', guard: 'U', dash: 'O', sit: 'C' },
  { atk: '1', chakra: '2', jump: '0', shur: '3', tilt: '7', ult: '5', guard: '4', dash: '6', sit: '.' },
];

function Ruler({ v, max, flip }: { v: number; max: number; flip: boolean }) {
  const k = Math.max(0, Math.min(1, v / max));
  return (
    <div className={cx('ruler', flip && 'flip', k < 0.38 && 'low')} role="meter" aria-valuenow={Math.round(k * 30)} aria-valuemin={0} aria-valuemax={30} aria-label="Health, in centimetres">
      <i className="ghost" style={{ width: `${k * 100}%` }} />
      <i className="fill" style={{ width: `${k * 100}%` }}>
        <b className="ticks" />
      </i>
      <span className="nums">{[5, 10, 15, 20, 25].map((n) => <em key={n} style={{ [flip ? 'right' : 'left']: `${(n / 30) * 100}%` }}>{n}</em>)}</span>
      <strong>{(k * 30).toFixed(1)}<small>cm</small></strong>
    </div>
  );
}

function Side({ game, s, i, need, human }: { game: Game; s: SideHud; i: 0 | 1; need: number; human: boolean }) {
  const f = FIGHTERS[s.id];
  const flip = i === 1;
  return (
    <div className={cx('sx-side', flip && 'flip', s.awake > 0 && 'awake')} style={{ '--c': f.col } as CSSProperties}>
      <div className="sx-port">
        <Face game={game} id={s.id} flip={flip} className={cx('hud-face', s.crit && 'crit')} />
        {s.awakeReady && s.awake <= 0 && <span className="sx-lamp">AWAKEN: HOLD {KEYS[i].chakra}</span>}
        {s.awake > 0 && <span className="sx-lamp on">{f.awaken.name}<i style={{ width: `${s.awake * 100}%` }} /></span>}
      </div>
      <div className="sx-body">
        <div className="side-name">
          <b>{f.name}</b>
          <span>{tr(f.subj)}</span>
          <span className="wins">{Array.from({ length: need }, (_, n) => <i key={n} className={cx(n < s.wins && 'on')} />)}</span>
        </div>
        <Ruler v={s.hp} max={s.max} flip={flip} />
        <div className="sx-od" role="meter" aria-label="Overdrive" aria-valuenow={Math.round(s.od)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${s.od}%` }} className={cx(s.od >= COST.ult && 'ult')} />
          <span className="tick" style={{ [flip ? 'right' : 'left']: `${COST.jutsu}%` }} />
          <span className="tick big" style={{ [flip ? 'right' : 'left']: `${COST.ult}%` }} />
          <em>OVERDRIVE {Math.floor(s.od)}</em>
        </div>
        <div className="sx-row">
          <span className="sx-subs" title="Proxy Attendance (substitution)">{Array.from({ length: MAX_SUBS }, (_, n) => <i key={n} className={cx(s.subs >= n + 1 && 'on')} style={{ '--k': Math.max(0, Math.min(1, s.subs - n)) } as CSSProperties} />)}</span>
          <span className={cx('sx-uni', s.broken && 'broken')} title="Uniform integrity">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l5 2 2 3 2-3 5-2 3 6-4 2v10H6V11L2 9z" /></svg>
            {s.broken ? 'RUINED' : `${Math.ceil(s.uni)}%`}
          </span>
          <span className="sx-guard"><i style={{ width: `${s.guard}%` }} className={cx(s.guard < 35 && 'low')} /></span>
          {s.burn && <span className="chip burn">ON FIRE</span>}
          {s.crit && <span className="chip crit">CRIT</span>}
          {s.ban && <span className="chip ban">BANNED {KEYS[i][s.ban]}</span>}
        </div>
        {human && s.armed > 0 && (
          <div className="sx-armed">
            <Key>{KEYS[i].chakra}</Key>{s.armed > 1 && <Key>{KEYS[i].chakra}</Key>}
            <span>{s.armed > 1 ? <><Key>{KEYS[i].atk}</Key> Secret Technique</> : <><Key>{KEYS[i].atk}</Key> Jutsu · <Key>{KEYS[i].jump}</Key> Chakra Dash · <Key>{KEYS[i].shur}</Key> Power Throw</>}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Commands({ s, i }: { s: SideHud; i: 0 | 1 }) {
  const f = FIGHTERS[s.id];
  const K = KEYS[i];
  const row = (keys: React.ReactNode, name: string, ready: boolean, k = 1) => (
    <li className={cx(!ready && 'off')}>
      <span className="keys">{keys}</span>
      <span className="nm">{name}</span>
      <i style={{ width: `${k * 100}%` }} />
    </li>
  );
  return (
    <ul className={cx('sx-cmds', i === 1 && 'flip')} style={{ '--c': f.col } as CSSProperties}>
      {row(<><Key>{K.chakra}</Key><Key>{K.atk}</Key></>, tr(f.k.name), s.od >= COST.jutsu && s.k >= 1, s.k)}
      {row(<><Key>{K.chakra}</Key><Key>{K.atk}</Key><small>hold</small></>, tr(f.l.name), s.od >= COST.jutsu && s.l >= 1, s.l)}
      {row(<><Key>{K.chakra}</Key><Key>{K.chakra}</Key><Key>{K.atk}</Key></>, tr(f.u.name), s.od >= COST.ult, Math.min(1, s.od / COST.ult))}
      {row(<Key>{K.tilt}</Key>, f.tilt.name, s.tilt >= 1, s.tilt)}
      {row(<><Key>{K.guard}</Key>+<Key>{K.atk}</Key></>, f.grab.name, true)}
    </ul>
  );
}

const RANK: [number, string][] = [[18, 'VALEDICTORIAN!'], [13, 'A+'], [9, 'A'], [6, 'B'], [3, 'C']];
function Combo({ s, i, route }: { s: SideHud; i: 0 | 1; route: string }) {
  const [last, setLast] = useState({ n: 0, d: 0, at: 0 });
  useEffect(() => {
    if (s.combo >= 2) setLast({ n: s.combo, d: s.comboDmg, at: performance.now() });
  }, [s.combo, s.comboDmg]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setNow(performance.now()), 300);
    return () => window.clearInterval(t);
  }, []);
  const live = last.n >= 2 && now - last.at <= 1300;
  if (!live && !route) return null;
  const r = RANK.find((x) => last.n >= x[0]);
  return (
    <div className={cx('sx-combo', i === 1 && 'flip')}>
      {route && <span className="route">{route}</span>}
      {live && (
        <div key={last.at} className="count">
          <b>{last.n}</b>
          <span>HITS</span>
          <em>−{((last.d / 1000) * 30).toFixed(1)} cm</em>
          {r && <strong>{r[1]}</strong>}
        </div>
      )}
    </div>
  );
}

function Teacher({ t }: { t: HudState['teacher'] }) {
  if (t === 'none') return null;
  return (
    <div className={cx('teacher', t)}>
      <span className="wave"><i /></span>
      <small>{t === 'write' ? 'Teacher is writing' : t === 'stop' ? 'The chalk stopped!' : 'He is looking'}</small>
    </div>
  );
}

function Banners({ b }: { b: Banner | null }) {
  if (!b) return null;
  switch (b.kind) {
    case 'problem': return <div className="bn-problem" key={b.text}><b>{b.no}</b><p>{b.text}</p></div>;
    case 'say': return <div className="bn-say" key={b.text}><b>{b.who}</b><p>{b.text}</p></div>;
    case 'title': return <div className="bn-title" key={b.name} style={{ '--c': b.col } as CSSProperties}><small>{b.sub}</small><b>{b.name}</b></div>;
    case 'formula': return <div className="bn-formula" key={b.text} style={{ '--c': b.tone ?? '#fff' } as CSSProperties}>{b.text}</div>;
    case 'qed': return <div className="bn-qed"><b>Q.E.D.</b><span>Quod erat demonstrandum</span></div>;
    case 'grade': return (
      <div className="bn-grade" key={b.q}>
        <small>Question</small>
        <p>{b.q}</p>
        <small>Answer</small>
        <p className="hand">{b.a}</p>
        <div className="mark"><b>{b.score}</b><RedCircle /></div>
      </div>
    );
    default: return null;
  }
}

/** Secret Technique Finish: ink-frame manga panel with the winner's closing line. */
function Finish({ f, skip }: { f: NonNullable<HudState['finish']>; skip: () => void }) {
  const d = FIGHTERS[f.id];
  return (
    <button type="button" className="sx-finish" onClick={skip} style={{ '--c': d.col } as CSSProperties}>
      <svg className="brush" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0H1600V900H0Z M58 64C360 30 640 58 930 40s470 6 612 22c-8 190 14 420-6 590-6 80-12 142 4 186-250 10-560-12-860 8-260 16-450-4-624-8 14-150-10-330 4-500 6-120-12-200-2-274z" fillRule="evenodd" />
        <path className="slash" d="M-40 760C300 700 620 640 1000 648c210 4 420-28 660-90l-6 26c-240 82-470 112-690 112-320 2-640 44-1004 104z" />
      </svg>
      <span className="tag">SECRET TECHNIQUE FINISH</span>
      <span className="quote">“{f.quote}”</span>
      <span className="who"><b>{f.name}</b>{f.tech}</span>
      <span className="stamp">K.O.</span>
    </button>
  );
}

function QuizPanel({ q, onPick }: { q: NonNullable<HudState['quiz']>; onPick: (i: number) => void }) {
  const ar = ['↑', '←', '↓', '→'];
  return (
    <div className={cx('quiz', q.res !== null && (q.res ? 'ok' : 'bad'))}>
      <div className="quiz-head"><b>POP QUIZ</b><span className="quiz-time"><i style={{ width: `${q.res === null ? Math.max(0, 1 - q.t / q.dur) * 100 : 0}%` }} /></span></div>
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
      <h2>{me ? 'Lost the round? Misremember something.' : `${f.name} is misremembering something…`}</h2>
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

export function Hud({ game, h, banner, need, tips }: { game: Game; h: HudState; banner: Banner | null; need: number; tips: boolean }) {
  const cine = h.phase === 'cine';
  const warn = h.phase === 'warn';
  const clock = Math.max(0, Math.ceil(h.clock));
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
  const chance = !cine && h.phase === 'fight' && h.side.some((s, i) => h.human[i] && s.ultKill);
  if (h.finish) {
    return (
      <div className="hud">
        <Finish f={h.finish} skip={() => game.fight?.skip()} />
      </div>
    );
  }
  return (
    <div className={cx('hud', cine && 'cine', warn && 'warned')}>
      <div className="bars" aria-hidden="true"><i /><i /></div>
      <div className="hud-top">
        <Side game={game} s={h.side[0]} i={0} need={need} human={h.human[0]} />
        <div className="hud-mid">
          <div className={cx('clock', h.clock < 15 && !h.train && 'low')}>{h.train ? '∞' : clock}</div>
          <Teacher t={h.teacher} />
        </div>
        <Side game={game} s={h.side[1]} i={1} need={need} human={h.human[1]} />
      </div>
      {/* combo counter sits on the attacker's side */}
      <Combo s={h.side[0]} i={0} route={h.side[0].route} />
      <Combo s={h.side[1]} i={1} route={h.side[1].route} />
      {!cine && (
        <div className="hud-bot">
          {h.human[0] ? <Commands s={h.side[0]} i={0} /> : <span />}
          {h.human[1] ? <Commands s={h.side[1]} i={1} /> : <span />}
        </div>
      )}
      {chance && <div className="sx-chance">SECRET TECHNIQUE<br />FINISH CHANCE!!</div>}
      {tips && !cine && h.phase === 'fight' && !h.human[1] && (
        <div className="sx-tips">
          <span><Key>J</Key>×5 combo</span>
          <span><Key>W</Key>/<Key>S</Key>+<Key>J</Key>up / down route</span>
          <span><Key wide>Space</Key>×2 ninja dash</span>
          <span><Key>K</Key><Key wide>Space</Key>chakra dash</span>
          <span><Key>U</Key>guard · tap while hit = proxy</span>
          <span><Key>C</Key>sit when the chalk stops</span>
        </div>
      )}
      {warn && (
        <div className="warn" style={{ '--k': h.warn } as CSSProperties}>
          {(seat[0] || seat[1]) && <b>SIT DOWN!</b>}
          {seat[0] && <span><Key wide>C</Key></span>}
          {seat[1] && <span className="p2"><Key>Num .</Key></span>}
          {!seat[0] && !seat[1] && <b className="ok">Act natural…</b>}
        </div>
      )}
      {h.side.map((s, i) => s.mash && <div key={i} className={cx('mash', i === 1 && 'flip')}>Mash everything!</div>)}
      {t && tid === t.id && <div key={t.id} className={cx('toast', t.tone, t.side === 0 && 'l', t.side === 1 && 'r')}>{t.text}</div>}
      {h.banner && !cine && <div className="round" key={h.banner.id}><b>{h.banner.text}</b>{h.banner.sub && <span>{h.banner.sub}</span>}</div>}
      <Banners b={banner} />
      {h.quiz && <QuizPanel q={h.quiz} onPick={(i) => h.quiz && h.human[h.quiz.side] && game.fight?.answer(i)} />}
      {h.phase === 'card' && <CardPick game={game} h={h} />}
      {cine && <button type="button" className="skip" onClick={() => game.fight?.skip()}><Key>Enter</Key>Skip</button>}
    </div>
  );
}

/** Virtual stick and buttons for touch screens. */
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
  if (cine) return null;
  const btn = (b: Btn, label: string) => (
    <button
      key={b}
      type="button"
      className={`sx-tb ${b}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        game.input.tap(0, b);
      }}
      onPointerUp={() => game.input.release(0, b)}
      onPointerCancel={() => game.input.release(0, b)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
  return (
    <div className="sx-touch">
      <div
        ref={pad}
        className="sx-stick"
        onPointerDown={(e) => {
          id.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <i style={{ transform: `translate(${knob.x * 40}%, ${knob.y * 40}%)` }} />
      </div>
      <div className="sx-btns">
        {btn('sit', 'SIT')}{btn('tilt', 'TILT')}{btn('ult', 'ULT')}
        {btn('guard', 'GUARD')}{btn('chakra', 'OD')}{btn('shur', 'THROW')}
        {btn('dash', 'DASH')}{btn('jump', 'JUMP')}{btn('atk', L('', 'HIT'))}
      </div>
    </div>
  );
}
