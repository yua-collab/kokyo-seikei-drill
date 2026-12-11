import { createContext, useContext, useMemo } from 'react';
import { underlineRefs } from '../lib/underline.js';

// 「いま見ている問題」を、解説の箱など深いところからも使えるようにする
export const ProblemCtx = createContext(null);
export const useProblem = () => useContext(ProblemCtx);

// 設問・解説の文に出てくる「下線部(a)」「下線部」などに、対応する下線部の文章を引用して出す。
// データから自動で引き当てる（引き当て方は lib/underline.js）。特定できないものは何も出さない。
export function UnderlineQuotes({ text, p, className = 'mt-2' }) {
  const ctxP = useProblem();
  const prob = p ?? ctxP;
  const refs = useMemo(() => (prob ? underlineRefs(text, prob).filter((r) => r.status === 'ok') : []), [text, prob]);
  if (!refs.length) return null;
  return (
    <div className={`${className} space-y-1.5`}>
      {refs.map((r) => (
        <p key={r.label} data-underline-quote={r.label} className="rounded-lg border-l-4 border-amber-400 bg-amber-50 px-2.5 py-1.5 text-[13px] font-medium leading-relaxed text-amber-950">
          <span className="font-bold text-amber-700">{r.label}：</span>
          「{r.quote.pre}<b className="rounded bg-amber-200/70 px-0.5 font-extrabold">{r.quote.focus}</b>{r.quote.post}」
        </p>
      ))}
    </div>
  );
}
