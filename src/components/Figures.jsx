import { Fragment, useEffect, useState } from 'react';
import { ArrowRight, Eye, Layers, Maximize2, X } from 'lucide-react';
import { isObj } from '../lib/util.js';
import { Rich } from './rich.jsx';

// 図表（matrix / pyramid / chain / unsupported）。空欄は RichCtx 経由で、本文と同じカプセルで描画する

const hasBlank = (v) => Array.isArray(v) && v.some((s) => s?.type === 'blank');
const plain = (v) => (typeof v === 'string' ? v : Array.isArray(v) ? v.map((s) => s.value ?? s.content ?? '').join('') : '');

// ---- 表（比較表）：「○○を隠す」切り替え＋行タップでその行だけ開く（防衛機制の比較表の形）----
function Matrix({ f }) {
  const timeline = f.layout === 'timeline';
  const cols = f.headers?.length ?? f.rows?.[0]?.length ?? 0;
  const [hide, setHide] = useState(null); // null＝隠さない／列番号
  const [open, setOpen] = useState(() => new Set());
  const canHide = cols >= 2 && f.rows.length >= 2;
  const headName = (i) => plain(f.headers?.[i]) || `${i + 1}列目`;
  const toggle = (ri) => setOpen((s) => { const n = new Set(s); if (n.has(ri)) n.delete(ri); else n.add(ri); return n; });
  const pick = (i) => { setHide(i); setOpen(new Set()); };

  return (
    <div>
      {canHide && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5" role="radiogroup" aria-label="隠す列">
            <button type="button" role="radio" aria-checked={hide === null} onClick={() => pick(null)}
              className={`min-h-8 rounded-md px-2.5 py-1 text-[11px] font-bold ${hide === null ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>隠さない</button>
            {Array.from({ length: Math.min(cols, 3) }, (_, i) => (
              <button key={i} type="button" role="radio" aria-checked={hide === i} onClick={() => pick(i)}
                className={`min-h-8 rounded-md px-2.5 py-1 text-[11px] font-bold ${hide === i ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>{headName(i)}を隠す</button>
            ))}
          </div>
          {hide !== null && <span className="text-[11px] text-slate-500">行をタップするとその行だけ開きます</span>}
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full border-collapse text-[15px]">
          {f.headers && (
            <thead>
              <tr>{f.headers.map((h, i) => <th key={i} className="border-b border-slate-200 bg-indigo-50 px-2.5 py-2 text-left text-sm font-bold text-indigo-900"><Rich v={h} trim /></th>)}</tr>
            </thead>
          )}
          <tbody>
            {f.rows.map((r, ri) => {
              const rowOpen = open.has(ri);
              return (
                <tr key={ri} onClick={hide !== null ? () => toggle(ri) : undefined}
                  className={`border-b border-slate-100 last:border-0 ${hide !== null ? 'cursor-pointer' : ''}`}>
                  {r.map((c, ci) => {
                    const masked = hide === ci && !rowOpen && !hasBlank(c);
                    return (
                      <td key={ci} className={`px-2.5 py-3 align-top leading-loose ${timeline && ci === 0 ? 'whitespace-nowrap border-l-4 border-indigo-300 bg-slate-50 font-bold' : ''}`}>
                        {masked ? (
                          <span className={`inline-block select-none rounded-lg px-2 text-transparent ${ci === 0 ? 'bg-rose-500/90' : 'bg-slate-200'}`} aria-label="隠れています。タップで開く"><Rich v={c} trim /></span>
                        ) : <Rich v={c} trim />}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---- ピラミッド：層ごとに幅を変え、左にグループ名。空欄の層はタップして選んで埋める。文字だけの層は固定表示 ----
const levelBody = (lv) => (isObj(lv) ? lv.segments ?? lv.content ?? lv.text ?? lv.value ?? '' : lv);
function Pyramid({ f }) {
  const n = f.levels.length;
  const groups = f.levels.map((lv) => (isObj(lv) ? lv.group ?? null : null));
  return (
    <div className="my-2 flex flex-col items-center gap-1.5">
      {f.levels.map((lv, i) => {
        const body = levelBody(lv);
        const blank = hasBlank(body);
        const w = n === 1 ? 100 : Math.round(55 + (37 * i) / (n - 1));
        return (
          <div key={i} className="flex w-full items-center gap-2">
            <div className="w-16 shrink-0 text-right text-[10px] font-bold text-slate-400">
              {groups[i] && groups[i] !== groups[i - 1] && (
                <span className={i === 0 ? 'rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-600' : 'text-slate-500'}>{groups[i]}</span>
              )}
            </div>
            <div className="flex flex-1 justify-center">
              <div style={{ width: `${w}%` }}
                className={`rounded-xl border px-3 py-2.5 text-center text-sm font-bold leading-loose ${blank ? 'border-indigo-200 bg-indigo-50/70 text-indigo-700' : 'border-slate-200 bg-slate-100 text-slate-700'}`}>
                <Rich v={body} trim />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---- 系譜ツリー：学派ごとに箱を分け、矢印でつなぎ、空欄を文の中に埋め込む ----
const TONES = [
  'border-slate-200/70 bg-slate-50', 'border-indigo-100 bg-indigo-50/50', 'border-emerald-100 bg-emerald-50/60',
  'border-rose-100 bg-rose-50/50', 'border-sky-100 bg-sky-50/60',
];
const isNote = (nd) => typeof nd === 'string' && /^[（(].*[）)]$/.test(nd.trim());
function Branch({ b, idx }) {
  const nodes = b.nodes ?? [];
  return (
    <div className={`rounded-xl border p-3 ${TONES[idx % TONES.length]}`}>
      {b.label != null && <div className="mb-2 text-sm font-bold text-slate-700"><Rich v={b.label} trim /></div>}
      <div className="flex flex-wrap items-center gap-1.5 text-[15px]">
        {nodes.map((nd, i) => {
          if (isNote(nd)) {
            // （経験）のような括弧だけのノードは、矢印に付けるラベルとして出す
            return (
              <span key={i} className="inline-flex items-center gap-0.5 text-xs font-bold text-indigo-500">
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />{nd.replace(/^[（(]|[）)]$/g, '')}<ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </span>
            );
          }
          const prev = nodes[i - 1];
          return (
            <Fragment key={i}>
              {i > 0 && !isNote(prev) && <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden />}
              <span className="rounded-lg border border-white/80 bg-white px-2.5 py-1.5 leading-loose shadow-sm"><Rich v={nd} trim /></span>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

function Chain({ f }) {
  return <div className="space-y-2.5">{(f.branches ?? []).map((b, i) => <Branch key={i} b={b} idx={i} />)}</div>;
}

// ---- アプリ内に再現できない図：文字の説明＋紙のワーク参照 ----
function Unsupported({ f, page }) {
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-bold text-white"><Eye className="h-3.5 w-3.5" />📄 図は紙のワーク{page != null ? ` p.${page}` : ''} を見る</span>
      <p className="mt-2 whitespace-pre-line leading-relaxed">{f.description}</p>
      <p className="mt-2 text-xs text-amber-800">※ この図だけは紙の図が必要です。下の設問は、アプリの中でそのまま解けます。</p>
    </div>
  );
}

// ---- SVGファイルで用意した図（GeminiがHTML/SVGで再現した複雑な図など） ----
// 図をタップすると、画面いっぱいに拡大して表示する（もう一度タップで、さらに大きく／元の大きさ。閉じるで元の画面へ）。
// 図そのものの表示は、そのまま
function Lightbox({ src, alt, onClose }) {
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-900/95" role="dialog" aria-modal="true" aria-label={`${alt}（拡大）`}>
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2.5 text-white">
        <span className="min-w-0 truncate text-sm font-bold">{alt}</span>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" onClick={() => setZoom((z) => !z)} className="min-h-10 rounded-full bg-white/15 px-3 text-xs font-bold active:bg-white/25">{zoom ? '全体を見る' : 'さらに拡大'}</button>
          <button type="button" onClick={onClose} aria-label="閉じる" className="grid h-10 w-10 place-items-center rounded-full bg-white/15 active:bg-white/25"><X className="h-5 w-5" /></button>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-white" style={{ touchAction: 'pan-x pan-y pinch-zoom' }} onClick={() => setZoom((z) => !z)}>
        <img src={src} alt={alt} data-lightbox-img className="block max-w-none bg-white" style={{ width: zoom ? '260%' : '100%', height: 'auto' }} />
      </div>
      <button type="button" onClick={onClose} className="shrink-0 bg-indigo-600 py-3.5 text-sm font-bold text-white active:bg-indigo-500" style={{ paddingBottom: 'calc(0.875rem + env(safe-area-inset-bottom))' }}>閉じて元の画面に戻る</button>
    </div>
  );
}

function ImageFig({ f }) {
  const [open, setOpen] = useState(false);
  const raw = String(f.src ?? '');
  const src = /^(data:|https?:|\/)/.test(raw) ? raw : `${import.meta.env.BASE_URL}${raw.replace(/^\//, '')}`;
  const alt = typeof f.title === 'string' ? f.title : '図';
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)} aria-label={`${alt}：タップで拡大`} className="relative block w-full overflow-x-auto text-left">
        <img src={src} alt={alt} className="mx-auto block w-full max-w-[920px] bg-white" />
        <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-slate-900/70 px-2.5 py-1 text-[11px] font-bold text-white"><Maximize2 className="h-3 w-3" />タップで拡大</span>
      </button>
      {open && <Lightbox src={src} alt={alt} onClose={() => setOpen(false)} />}
    </div>
  );
}

export function Figure({ f, page }) {
  const body = f.type === 'matrix' ? <Matrix f={f} />
    : f.type === 'pyramid' ? <Pyramid f={f} />
    : f.type === 'chain' ? <Chain f={f} />
    : f.type === 'image' ? <ImageFig f={f} />
    : <Unsupported f={f} page={page} />;
  return (
    <section className="my-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      {f.title && <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-bold text-slate-800"><Layers className="h-4 w-4 text-indigo-500" /><Rich v={f.title} trim /></h3>}
      {body}
      {f.source && <p className="mt-2 text-xs text-slate-500">{f.source}</p>}
    </section>
  );
}
