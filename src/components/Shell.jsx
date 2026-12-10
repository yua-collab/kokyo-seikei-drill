import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useNav } from '../lib/nav.js';

export function Shell({ title, pos, total, onPrev, onNext, sub, children }) {
  const { back } = useNav();
  const btn = 'grid h-11 w-11 place-items-center rounded-full active:bg-slate-100 disabled:opacity-30';
  return (
    <div className="mx-auto min-h-dvh max-w-lg pb-44">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex items-center gap-1 px-2 py-1">
          <button type="button" onClick={back} aria-label="戻る" className={btn}><ChevronLeft /></button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold">{title}</div>
            <div className="text-xs text-slate-500">{pos}／{total}</div>
          </div>
          {onPrev && <button type="button" onClick={onPrev} disabled={pos <= 1} aria-label="前へ" className={btn}><ChevronLeft size={20} /></button>}
          {onNext && <button type="button" onClick={onNext} disabled={pos >= total} aria-label="次へ" className={btn}><ChevronRight size={20} /></button>}
        </div>
        <div className="h-1 bg-slate-100"><div className="h-1 bg-indigo-500" style={{ width: `${total ? (pos / total) * 100 : 0}%` }} /></div>
      </header>
      {sub && <div className="px-4 pt-3">{sub}</div>}
      <div className="px-4 pt-4">{children}</div>
    </div>
  );
}

export function Empty() {
  const { back } = useNav();
  return (
    <div className="mx-auto max-w-lg p-6 text-center">
      <p className="mt-16 text-slate-600">該当する問題がありません。</p>
      <button type="button" onClick={back} className="mt-6 h-12 rounded-xl bg-indigo-600 px-6 font-bold text-white">ホームへ戻る</button>
    </div>
  );
}

// 画面右下（親指位置）に固定するボタン群
export function Thumb({ children }) {
  return (
    <div className="fixed right-4 z-30 flex flex-col items-end gap-2" style={{ bottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
      {children}
    </div>
  );
}

export const thumbBtn = 'h-12 min-w-12 rounded-full px-5 text-sm font-bold shadow-lg active:scale-95';

export function TagChips({ tags }) {
  const { openTag } = useNav();
  if (!tags?.length) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <button key={t} type="button" onClick={() => openTag(t)} className="h-9 rounded-full bg-slate-100 px-3 text-xs text-slate-600 active:bg-slate-200">#{t}</button>
      ))}
    </div>
  );
}

export function ReviewFlags({ review }) {
  if (!review?.length) return null;
  return (
    <details className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
      <summary className="cursor-pointer">⚠ 要確認（{review.length}）</summary>
      <ul className="mt-1 space-y-1">{review.map((r, i) => <li key={i}>{r.code}：{r.note}</li>)}</ul>
    </details>
  );
}
