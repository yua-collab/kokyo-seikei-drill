import { createContext, useContext } from 'react';
import { Lightbulb } from 'lucide-react';
import { useNav } from '../lib/nav.js';
import { noteIdsFor } from '../lib/util.js';

// 本文・表のセル（文字列 or segments 配列）を描画する。空欄の見た目は renderBlank で差し替える
export const RichCtx = createContext({ renderBlank: () => null, notes: {} });
export const useRich = () => useContext(RichCtx);

export function NoteBtn({ ids, notes }) {
  const { openNote } = useNav();
  if (!ids?.length) return null;
  return (
    <>
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          aria-label={`${notes[id].title}の解説を開く`}
          onClick={() => openNote(notes[id])}
          className="mx-0.5 inline-grid h-8 w-8 place-items-center rounded-full align-middle text-amber-600 active:bg-amber-100"
        >
          <Lightbulb size={16} />
        </button>
      ))}
    </>
  );
}

export function Rich({ v }) {
  const { renderBlank, notes } = useRich();
  if (v == null) return null;
  if (typeof v === 'string') return <span className="whitespace-pre-line">{v}</span>;
  if (!Array.isArray(v)) return null;
  return (
    <>
      {v.map((s, i) => {
        if (s.type === 'text') return <span key={i} className="whitespace-pre-wrap">{s.value ?? s.content}</span>;
        if (s.type === 'blank') return <span key={i}>{renderBlank(s)}</span>;
        if (s.type === 'keyword') {
          const ids = noteIdsFor(s, notes);
          return (
            <span key={i} className="underline decoration-dotted decoration-indigo-400 underline-offset-4">
              {s.value ?? s.content}
              <NoteBtn ids={ids} notes={notes} />
            </span>
          );
        }
        return null;
      })}
    </>
  );
}
