import { Fragment, useEffect } from 'react';
import { X, ArrowRight, AlertTriangle, Flame, ChevronRight, Lightbulb, Scale } from 'lucide-react';
import { useNav } from '../lib/nav.js';
import { INDEX, cLabel, chapterShort, refTitle, trapsForNote } from '../lib/data.js';
import { parseFlow } from '../lib/util.js';
import { Prose } from './ui.jsx';
import { IcFlame } from './icons.jsx';

// 知識展開ボトムシート（プロトタイプの形：アンバーの💡見出し → 属性ラベル → 言い換え・イメージ補助
// → つながり・因果フロー → 要約 → 共テひっかけ注意報 → インディゴの全幅ジャンプボタン）
// 長いシートでも困らないように：
//   ・「関連する問題」のチップを上部にも置く（横にスクロールする1行）
//   ・下部に、いつでも見える「閉じる」ボタンを置く（下まで読んだあと、そのまま閉じられる）
//   ・本文は「。」のあとで1文ずつ分けて表示する
export default function Sheet({ note, onClose }) {
  const { jump, openTrap } = useNav();
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  if (!note) return null;

  const flow = parseFlow(note.flow);
  const related = (note.relatedIds ?? []).filter((id) => INDEX.has(id));
  const cIds = related.filter((id) => INDEX.get(id).stage === 'C');
  const otherIds = related.filter((id) => INDEX.get(id).stage !== 'C');
  const traps = trapsForNote(note);
  const chip = (id) => (
    <button key={id} type="button" onClick={() => jump(id)} data-related-chip={id}
      className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-2 text-xs font-bold ${INDEX.get(id).stage === 'C' ? 'border-indigo-600 bg-indigo-600 text-white active:bg-indigo-500' : 'border-indigo-200 bg-indigo-50 text-indigo-800 active:bg-indigo-100'}`}>
      {INDEX.get(id).stage === 'C' && <IcFlame className="mr-1" />}{refTitle(id)}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label={note.title}>
      <div aria-hidden className="absolute inset-0" onClick={onClose} />
      <div className="animate-slide-up relative flex max-h-[88dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl" style={{ maxHeight: '88dvh' }}>
        <div className="shrink-0 px-5 pt-4">
          <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-slate-200" />
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="rounded-xl bg-amber-100 p-2 text-amber-600"><Lightbulb className="h-5 w-5" /></span>
              <h3 className="text-lg font-bold leading-snug text-slate-900">{note.title}</h3>
            </div>
            <button type="button" onClick={onClose} aria-label="閉じる" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 active:bg-slate-200"><X className="h-5 w-5" /></button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4" data-sheet-scroll>
          {/* タップできないラベル：ハッシュタグ（丸い白のボタン）とは違う、四角い灰色の札にする */}
          {note.badges?.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5" aria-label="ラベル（タップできません）">
              {note.badges.map((b, i) => <span key={i} data-static-label className="cursor-default select-none rounded-md bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-600">◆ {b}</span>)}
            </div>
          )}

          {related.length > 0 && (
            <div className="-mx-5 mb-3">
              <div className="mb-1 px-5 text-[11px] font-bold text-slate-400">関連する問題（タップでジャンプ）</div>
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-5 pb-1" data-related-top>{[...cIds, ...otherIds].map(chip)}</div>
            </div>
          )}

          <div className="space-y-3">
            {note.alias && (
              <div className="rounded-2xl border border-slate-200/80 bg-slate-50 p-3.5">
                <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">言い換え・イメージ補助</div>
                <p className="text-base font-semibold leading-relaxed text-slate-800"><Prose text={note.alias} /></p>
              </div>
            )}

            {flow && flow.steps.length > 0 && (
              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3.5">
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-indigo-500">つながり・因果フロー</div>
                <div className="flex flex-col items-stretch gap-1.5">
                  {flow.steps.map((step, i) => (
                    <Fragment key={i}>
                      <div className="rounded-xl border border-indigo-100 bg-white px-3 py-2 text-sm font-medium leading-relaxed text-slate-800 shadow-sm">{step}</div>
                      {i < flow.steps.length - 1 && (
                        <div className="flex items-center justify-center gap-1 text-indigo-400">
                          {flow.joints[i] === '／' ? <span className="text-xs font-bold text-slate-400">／</span> : <ArrowRight className="h-4 w-4 rotate-90" />}
                          {flow.joints[i] === '↔' && <span className="text-[11px] font-bold">対比</span>}
                        </div>
                      )}
                    </Fragment>
                  ))}
                </div>
              </div>
            )}

            {note.summary && <p className="px-1 text-[15px] leading-relaxed text-slate-600"><Prose text={note.summary} gap="mt-2.5" /></p>}

            {note.trap && (
              <div className="rounded-2xl border border-rose-200/80 bg-rose-50 p-3.5">
                <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-rose-600"><AlertTriangle className="h-4 w-4" />共テひっかけ注意報</div>
                <p className="text-[15px] font-medium leading-relaxed text-rose-900"><Prose text={note.trap} gap="mt-2" /></p>
              </div>
            )}

            {traps.map((t) => (
              <button key={t.id} type="button" onClick={() => { onClose(); openTrap(t.id, { note }); }}
                className="flex w-full items-start gap-2 rounded-2xl border-2 border-indigo-200 bg-white px-4 py-3 text-left text-sm font-bold text-indigo-700 active:scale-[0.98]">
                <Scale className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1 text-left leading-snug">対比で確かめる：{t.items.join(' ／ ')}</span>
                <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" />
              </button>
            ))}

            {cIds.map((id) => (
              <button key={id} type="button" onClick={() => jump(id)}
                className="mt-2 flex w-full items-center justify-between rounded-2xl bg-indigo-600 px-4 py-3 text-left text-sm font-bold text-white shadow-md shadow-indigo-200 transition-all active:scale-[0.98]">
                <span className="flex items-center gap-2"><Flame className="h-4 w-4 shrink-0 text-amber-300" />{chapterShort(INDEX.get(id).ch)} {cLabel(INDEX.get(id).item)} 共テ過去問で確認する</span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </button>
            ))}

            {otherIds.length > 0 && (
              <div className="pt-1">
                <div className="mb-1.5 px-1 text-[11px] font-bold text-slate-400">関連する問題（タップでジャンプ）</div>
                <div className="flex flex-wrap gap-1.5" data-related-bottom>
                  {otherIds.map((id) => (
                    <button key={id} type="button" onClick={() => jump(id)} className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-800 active:bg-indigo-100">{refTitle(id)}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 border-t border-slate-100 bg-white px-5 pt-3" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
          <button type="button" onClick={onClose} data-sheet-close-bottom className="min-h-12 w-full rounded-xl bg-slate-100 text-sm font-bold text-slate-600 active:bg-slate-200">閉じる</button>
        </div>
      </div>
    </div>
  );
}
