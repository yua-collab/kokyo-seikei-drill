import { createContext, useContext, useEffect, useMemo, useState } from 'react';

// 要復習ピン（mark）と誤答（wrong）をブラウザ内（localStorage）に保存する。
// キー: STAGE A/C は問題ID、STAGE B は「問題ID#空欄ID（または設問ID）」
const KEY = 'kokyo-progress-v1';
const empty = { mark: {}, wrong: {} };

const load = () => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    return { mark: v?.mark ?? {}, wrong: v?.wrong ?? {} };
  } catch {
    return empty;
  }
};

const Ctx = createContext(null);
export const useProgress = () => useContext(Ctx);

export function ProgressProvider({ children }) {
  const [p, setP] = useState(load);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* 保存できない環境では何もしない */ }
  }, [p]);

  const api = useMemo(() => {
    const put = (field, k, v) => setP((s) => {
      const next = { ...s[field] };
      if (v) next[k] = v; else delete next[k];
      return { ...s, [field]: next };
    });
    return {
      ...p,
      setMark: (k, v) => put('mark', k, v),
      setWrong: (k, v) => put('wrong', k, v ? true : null),
      // 初回の答え合わせ結果を記録する（正解→OK、誤答→誤答リストへ。ピンは残す）
      answer: (k, ok) => setP((s) => {
        const mark = { ...s.mark };
        const wrong = { ...s.wrong };
        if (ok) { delete wrong[k]; if (mark[k] !== 'pin') mark[k] = 'ok'; }
        else { wrong[k] = true; if (mark[k] === 'ok') delete mark[k]; }
        return { mark, wrong };
      }),
      reset: () => setP(empty),
    };
  }, [p]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
