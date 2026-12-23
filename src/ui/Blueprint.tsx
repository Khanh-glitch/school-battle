import { useEffect, useRef } from 'react';
import type { Game } from '../game/engine';
import doc from './blueprint.json';

type Block = { p?: string; h3?: string; code?: string; ul?: string[]; table?: { head: string[]; rows: string[][] } };

function Text({ s }: { s: string }) {
  const parts = s.split(/(https?:\/\/\S+)/g);
  return <>{parts.map((x, i) => (x.startsWith('http') ? <a key={i} href={x} target="_blank" rel="noreferrer">{x}</a> : x))}</>;
}

function Render({ b }: { b: Block }) {
  if (b.h3) return <h3>{b.h3}</h3>;
  if (b.p) return <p><Text s={b.p} /></p>;
  if (b.code) return <pre>{b.code}</pre>;
  if (b.ul) return <ul>{b.ul.map((x) => <li key={x}><Text s={x} /></li>)}</ul>;
  if (b.table) {
    return (
      <div className="bp-table">
        <table>
          <thead><tr>{b.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{b.table.rows.map((r) => <tr key={r.join('|')}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  return null;
}

/** The design dossier (Vietnamese, for the development team). Single source: blueprint.json. */
export function Blueprint({ back, play }: { game: Game; back: () => void; play: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.code === 'Escape') back();
    };
    window.addEventListener('keydown', kd);
    root.current?.focus();
    return () => window.removeEventListener('keydown', kd);
  }, [back]);
  return (
    <div className="bp" ref={root} tabIndex={-1} lang="vi">
      <nav>
        <button type="button" className="btn" onClick={back}>← Title</button>
        {doc.sections.map((s) => (
          <button key={s.id} type="button" className="bp-link" onClick={() => root.current?.querySelector(`#bp-${s.id}`)?.scrollIntoView({ behavior: 'smooth' })}>
            {s.h}
          </button>
        ))}
        <button type="button" className="btn red" onClick={play}>Play the build</button>
      </nav>
      <article>
        <header>
          <h1>{doc.title}</h1>
          <p>{doc.subtitle}</p>
        </header>
        {doc.sections.map((s) => (
          <section key={s.id} id={`bp-${s.id}`}>
            <h2>{s.h}</h2>
            {(s.blocks as Block[]).map((b, i) => <Render key={i} b={b} />)}
          </section>
        ))}
      </article>
    </div>
  );
}
