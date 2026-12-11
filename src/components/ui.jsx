import { useLayoutEffect, useRef, useState } from 'react';
import { Lightbulb, Pin } from 'lucide-react';
import { useNav } from '../lib/nav.js';
import { UnderlineQuotes } from './Quote.jsx';

// ---- 見出し・空表示 ----
export function Empty({ message = '該当する問題がありません。' }) {
  const { goHome } = useNav();
  return (
    <div className="py-16 px-6 text-center">
      <Pin className="mx-auto mb-3 h-10 w-10 text-slate-300" />
      <p className="font-medium text-slate-500">{message}</p>
      <button type="button" onClick={goHome} className="mt-6 h-12 rounded-xl bg-indigo-600 px-6 text-sm font-bold text-white active:scale-95">ホームで絞り込みを変える</button>
    </div>
  );
}

// ---- 切り替え（プロトタイプの「モード切替バー」の形） ----
export function Seg({ value, set, items, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-slate-200/70 p-1">
      {items.map(([v, text, icon, tone]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => set(v)}
          className={`flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${value === v ? `bg-white shadow-sm ${tone ?? 'text-indigo-600'}` : 'text-slate-600'}`}>
          {icon}{text}
        </button>
      ))}
    </div>
  );
}

// ---- 問題切替ピル（横並び・スクロール） ----
export function Pills({ items, activeId, onPick }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current?.querySelector('[aria-current="true"]');
    el?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [activeId]);
  return (
    <div ref={ref} className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-2">
      {items.map((t) => (
        <button key={t.id} type="button" onClick={() => onPick(t.id)} aria-current={activeId === t.id}
          className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs font-bold transition-all ${activeId === t.id ? 'bg-indigo-600 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 active:bg-slate-50'}`}>
          {t.done && <span className={activeId === t.id ? 'text-emerald-300' : 'text-emerald-600'} aria-label="解き終わり">✓</span>}
          {t.label}
          {t.paper && <span title="図は紙のワーク参照" aria-label="図は紙のワーク参照">📄</span>}
        </button>
      ))}
    </div>
  );
}

// ---- 💡（知識シートを開く）----
export function NoteBtn({ ids, notes, size = 'sm' }) {
  const { openNote } = useNav();
  if (!ids?.length) return null;
  return (
    <>
      {ids.map((id) => (
        <button key={id} type="button" aria-label={`${notes[id].title}の知識シートを開く`} title="知識を広げる"
          onClick={(e) => { e.stopPropagation(); openNote(notes[id]); }}
          className={`mx-0.5 inline-grid place-items-center rounded-full align-middle text-amber-500 transition-colors active:bg-amber-100 ${size === 'sm' ? 'h-8 w-8' : 'h-10 w-10'}`}>
          <Lightbulb className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
        </button>
      ))}
    </>
  );
}

// ---- 要復習ピン（A・B・C 共通の見た目）----
export function PinBtn({ on, onClick, label = '要復習にピン留め', small = false }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-pressed={on} aria-label={label} title={label}
      className={`grid place-items-center rounded-xl border transition-colors ${small ? 'h-9 w-9' : 'h-10 w-10'} ${on ? 'border-amber-300 bg-amber-50 text-amber-600' : small ? 'border-transparent text-slate-300' : 'border-slate-200 bg-white text-slate-400'}`}>
      <Pin className="h-4 w-4" />
    </button>
  );
}

// ---- 画面下の固定パネル：本文の最後にパネル分の余白（spacer）を自動で入れる ----
export function BottomPanel({ children, tone = 'border-indigo-500' }) {
  const ref = useRef(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const upd = () => setH(el.offsetHeight);
    upd();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <>
      <div aria-hidden style={{ height: h + 8 }} />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center">
        <div ref={ref} className={`pointer-events-auto animate-slide-up w-full max-w-lg border-t-2 bg-white/95 p-4 shadow-2xl backdrop-blur-md ${tone}`}
          style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))', maxHeight: '55vh', overflowY: 'auto' }}>
          {children}
        </div>
      </div>
    </>
  );
}

// ---- 「要確認」「タグ」 ----
export function ReviewFlags({ review }) {
  if (!review?.length) return null;
  return (
    <details className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
      <summary className="min-h-8 cursor-pointer leading-8">⚠ 要確認（{review.length}）</summary>
      <ul className="mt-1 space-y-1">{review.map((r, i) => <li key={i}>{r.code}：{r.note}</li>)}</ul>
    </details>
  );
}

export function TagChips({ tags }) {
  const { openTag } = useNav();
  if (!tags?.length) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <button key={t} type="button" onClick={() => openTag(t)} className="h-9 rounded-full bg-white px-3 text-xs text-slate-600 ring-1 ring-slate-200 active:bg-slate-100">#{t}</button>
      ))}
    </div>
  );
}

// ---- 解説の箱（1件ずつ、対象のすぐ下に出す）----
export function ExplainBox({ items, footer }) {
  if (!items?.length && !footer) return null;
  return (
    <div className="animate-fade-in my-1.5 block rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 text-sm leading-relaxed text-slate-800" role="note">
      {(items ?? []).map((e, i) => (
        <div key={i} className={i ? 'mt-1.5' : ''}>
          <p className="flex gap-1.5">
            <span className="shrink-0">{e.kind === 'memo' ? '📝' : '💡'}</span>
            <span className="whitespace-pre-line">{e.text}</span>
          </p>
          <UnderlineQuotes text={e.text} className="ml-6 mt-1.5" />
        </div>
      ))}
      {footer}
    </div>
  );
}
