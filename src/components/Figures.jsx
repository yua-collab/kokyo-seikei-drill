import { useState } from 'react';
import { Rich } from './rich.jsx';

// 図表（matrix / pyramid / chain / unsupported）の専用UI。空欄はRichContext経由で描画する

function Matrix({ f }) {
  const timeline = f.layout === 'timeline';
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full border-collapse text-sm">
        {f.headers && (
          <thead>
            <tr>{f.headers.map((h, i) => <th key={i} className="border-b border-slate-200 bg-indigo-50 px-2 py-2 text-left font-bold text-indigo-900"><Rich v={h} /></th>)}</tr>
          </thead>
        )}
        <tbody>
          {f.rows.map((r, ri) => (
            <tr key={ri} className="border-b border-slate-100 last:border-0">
              {r.map((c, ci) => (
                <td key={ci} className={`px-2 py-2.5 align-top leading-loose ${timeline && ci === 0 ? 'whitespace-nowrap border-l-4 border-indigo-300 bg-slate-50 font-bold' : ''}`}><Rich v={c} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// 下の層からタップで積み上げる
function Pyramid({ f }) {
  const n = f.levels.length;
  const [built, setBuilt] = useState(0);
  return (
    <div className="space-y-1.5">
      {f.levels.map((lv, i) => {
        const fromBottom = n - 1 - i;
        const visible = fromBottom < built;
        const next = fromBottom === built;
        const width = `${Math.round(45 + (55 * (i + 1)) / n)}%`;
        return (
          <div key={i} className="mx-auto" style={{ width }}>
            {visible ? (
              <div className="rounded-lg bg-indigo-100 px-3 py-3 text-center text-sm font-bold leading-loose text-indigo-950"><Rich v={lv} /></div>
            ) : (
              <button type="button" disabled={!next} onClick={() => setBuilt((b) => b + 1)} aria-label={next ? 'この層を積む' : '下の層を先に積んでください'}
                className={`h-12 w-full rounded-lg border-2 border-dashed text-sm ${next ? 'border-indigo-400 text-indigo-600 active:bg-indigo-50' : 'border-slate-200 text-slate-300'}`}>
                {next ? 'タップで積む' : '？'}
              </button>
            )}
          </div>
        );
      })}
      {built < n && <button type="button" onClick={() => setBuilt(n)} className="mx-auto block h-10 text-sm text-indigo-600">すべて積む</button>}
    </div>
  );
}

// 系譜ツリー：ノードをタップして順に展開
function Branch({ b }) {
  const [shown, setShown] = useState(1);
  const nodes = b.nodes ?? [];
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      {b.label != null && <div className="mb-2 text-sm font-bold text-slate-700"><Rich v={b.label} /></div>}
      <div className="flex flex-col items-stretch gap-1">
        {nodes.slice(0, shown).map((nd, i) => (
          <div key={i}>
            {i > 0 && <div className="py-0.5 text-center text-slate-400" aria-hidden>↓</div>}
            <div className="rounded-lg bg-emerald-50 px-3 py-2.5 text-center text-sm leading-loose text-emerald-950"><Rich v={nd} /></div>
          </div>
        ))}
        {shown < nodes.length && (
          <button type="button" onClick={() => setShown((s) => s + 1)} className="mt-1 h-11 rounded-lg border-2 border-dashed border-emerald-400 text-sm text-emerald-700 active:bg-emerald-50">▼ タップで展開（残り{nodes.length - shown}）</button>
        )}
      </div>
    </div>
  );
}

function Chain({ f }) {
  return <div className="space-y-2">{(f.branches ?? []).map((b, i) => <Branch key={i} b={b} />)}</div>;
}

function Unsupported({ f, page }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <span className="rounded-full bg-amber-500 px-2.5 py-1 text-xs font-bold text-white">📄 紙のワーク{page != null ? ` p.${page}` : ''} 参照</span>
      <p className="mt-2 whitespace-pre-line leading-relaxed">{f.description}</p>
    </div>
  );
}

export function Figure({ f, page }) {
  const body = f.type === 'matrix' ? <Matrix f={f} />
    : f.type === 'pyramid' ? <Pyramid f={f} />
    : f.type === 'chain' ? <Chain f={f} />
    : <Unsupported f={f} page={page} />;
  return (
    <section className="my-4">
      {f.title && <div className="mb-1.5 text-sm font-bold"><Rich v={f.title} /></div>}
      {body}
      {f.source && <p className="mt-1 text-xs text-slate-500">{f.source}</p>}
    </section>
  );
}
