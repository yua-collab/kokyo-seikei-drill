import { useEffect } from 'react';
import { X, ArrowDown, AlertTriangle, Flame } from 'lucide-react';
import { useNav } from '../lib/nav.js';
import { describeId } from '../lib/data.js';

// 深掘りボトムシート（知識シート／ダミー選択肢の1行メモ）
const first = (o, keys) => keys.map((k) => o[k]).find((v) => typeof v === 'string' && v);

export default function Sheet({ sheet, onClose }) {
  const { jump } = useNav();
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  if (!sheet) return null;

  const dummy = sheet.kind === 'dummy';
  const n = sheet.data;
  const title = dummy ? first(n, ['term', 'label', 'name', 'title']) : n.title;
  const body = dummy ? first(n, ['note', 'text', 'desc', 'summary', 'memo']) : first(n, ['summary', 'text', 'body']);
  const flow = Array.isArray(n.flow) ? n.flow : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="閉じる" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative max-h-[80vh] w-full overflow-y-auto rounded-t-3xl bg-white px-5 pb-8 pt-4 shadow-2xl" style={{ paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}>
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-300" />
        <button type="button" onClick={onClose} aria-label="閉じる" className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full active:bg-slate-100"><X /></button>
        <h2 className="pr-10 text-lg font-bold">{dummy && '🕵️ '}{title}</h2>

        {n.badges?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {n.badges.map((b) => <span key={b} className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">{b}</span>)}
          </div>
        )}
        {n.alias && (
          <div className="mt-3 rounded-xl bg-sky-50 p-3 text-sm text-sky-900">
            <div className="mb-0.5 text-xs font-bold text-sky-700">言い換え・語源</div>{n.alias}
          </div>
        )}
        {flow && (
          <ol className="mt-3 space-y-1 text-sm">
            {flow.map((f, i) => (
              <li key={i}>
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">{typeof f === 'string' ? f : JSON.stringify(f)}</div>
                {i < flow.length - 1 && <ArrowDown size={16} className="mx-auto my-0.5 text-slate-400" />}
              </li>
            ))}
          </ol>
        )}
        {body && <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-800">{body}</p>}
        {n.trap && (
          <div className="mt-3 flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <div><div className="text-xs font-bold">ひっかけ注意報</div>{n.trap}</div>
          </div>
        )}
        {n.relatedIds?.length > 0 && (
          <div className="mt-4">
            <div className="mb-1 text-xs font-bold text-slate-500">{dummy ? '共テ出題あり' : '関連する問題'}</div>
            <div className="space-y-1.5">
              {n.relatedIds.map((id) => (
                <button key={id} type="button" onClick={() => jump(id)} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-left text-sm active:bg-slate-50">
                  {dummy && <Flame size={16} className="shrink-0 text-orange-500" />}
                  <span className="flex-1">{describeId(id)}</span><span aria-hidden>›</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
