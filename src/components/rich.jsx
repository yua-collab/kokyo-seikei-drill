import { createContext, useContext } from 'react';
import { Lightbulb } from 'lucide-react';
import { useNav } from '../lib/nav.js';
import { noteIdsForText } from '../lib/data.js';

// 本文・表のセル（文字列 or segments 配列）を描画する。空欄の見た目は renderBlank で差し替える
export const RichCtx = createContext({ renderBlank: () => null, notes: {}, ch: null, ownerId: null });
export const useRich = () => useContext(RichCtx);

export function Rich({ v }) {
  const { renderBlank, notes, ch, ownerId } = useRich();
  const { openNote } = useNav();
  if (v == null) return null;
  if (typeof v === 'string') return <span className="whitespace-pre-line">{v}</span>;
  if (!Array.isArray(v)) return null;
  return (
    <>
      {v.map((s, i) => {
        if (s.type === 'text') return <span key={i} className="whitespace-pre-wrap">{s.value ?? s.content}</span>;
        if (s.type === 'blank') return <span key={i}>{renderBlank(s)}</span>;
        if (s.type === 'keyword') {
          const text = s.value ?? s.content;
          if (s.mark) {
            // 下線部(a)(b)(c)：下の設問が「下線部(a)」と言うので、本文側にも (a) の印を出す。
            // 〔A〕のような記号（印の文字が本文にそのまま書かれているもの）は、印を重ねて出さない
            const badge = text.includes(`〔${s.mark}〕`) ? null : `(${s.mark})`;
            return (
              <span key={i} data-underline-mark={s.mark} className="mx-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900">
                {badge && <span className="mr-0.5 align-baseline text-[10px] font-extrabold text-amber-700">{badge}</span>}{text}
              </span>
            );
          }
          const ids = noteIdsForText(text, ch, ownerId);
          if (!ids.length) return <span key={i} className="border-b-2 border-dashed border-slate-300 font-bold text-slate-900">{text}</span>;
          return (
            <button key={i} type="button" onClick={() => openNote(notes[ids[0]])} aria-label={`${text}：知識シートを開く`}
              className="inline-flex items-center gap-0.5 rounded border-b-2 border-dashed border-amber-400 px-1 font-bold text-slate-900 transition-colors active:bg-amber-50">
              {text}<Lightbulb className="inline h-3.5 w-3.5 text-amber-500" />
            </button>
          );
        }
        return null;
      })}
    </>
  );
}
