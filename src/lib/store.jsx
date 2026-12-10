import { createContext, useContext, useEffect, useMemo, useState } from 'react';

// 要復習ピン（mark）と誤答（wrong）をブラウザ内（localStorage）に保存する。
// キー: STAGE A/C は問題ID、STAGE B は「問題ID#空欄ID（または設問ID）」、ひっかけ対比は「trap:セットID#番号」
// 保存形式（KEY・{mark, wrong}）はステップ2から変えていない（保存済みの進捗がそのまま読める）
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
      // 習得済み（OK）にする：誤答の記録は消す。ピンは「OK」で置き換わる
      master: (keys, on = true) => setP((s) => {
        const mark = { ...s.mark };
        const wrong = { ...s.wrong };
        for (const k of [].concat(keys)) {
          if (on) { mark[k] = 'ok'; delete wrong[k]; } else if (mark[k] === 'ok') delete mark[k];
        }
        return { mark, wrong };
      }),
      // 要復習ピン：付ける→ピンのみ（OKは外れる）／外す
      pin: (keys, on = true) => setP((s) => {
        const mark = { ...s.mark };
        for (const k of [].concat(keys)) {
          if (on) mark[k] = 'pin'; else if (mark[k] === 'pin') delete mark[k];
        }
        return { ...s, mark };
      }),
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
