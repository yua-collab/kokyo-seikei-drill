// 最後に開いていた問題の位置を、再読み込み・バージョン更新をまたいで保つ。
// 進捗（習得済み・誤答・ピン）の保存（kokyo-progress-v1）とは別のキーに置く。形は：
//   { stage: 'A'|'B'|'C', act: { A: 問題ID, B: 問題ID, C: 問題ID }, last: 問題ID,
//     bMode: 'quiz'|'sheet'（STAGE B のモード：演習／赤シート）, lastScope: 最後に開いた問題のときの出題範囲 }
// 問題IDがデータに無くなっていたら（章データの更新など）、そのIDだけ捨てる。bMode・lastScope は後から足した項目（無ければ既定値）
const KEY = 'kokyo-position-v1';

// 出題範囲：ランダム出題の件数（sample）は復元しない。それ以外は、JSON にできる素直なオブジェクトだけ受け入れる
const cleanScope = (sc) => {
  if (!sc || typeof sc !== 'object' || Array.isArray(sc)) return null;
  const { sample, ...rest } = sc; // eslint-disable-line no-unused-vars
  // 時事ケースから開いた範囲の「時事ケースに戻る」は、開き直したあとには戻り先（ケースの一覧）が無いので、保存しない（テーマ詳細へ戻る形になる）
  if (rest.forecast && typeof rest.forecast === 'object') { const { returnTo, ...fc } = rest.forecast; rest.forecast = fc; } // eslint-disable-line no-unused-vars
  return rest;
};
export const scopeForSave = cleanScope;

export function loadPosition(exists) {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    const act = {};
    for (const s of ['A', 'B', 'C']) if (v?.act?.[s] && exists(v.act[s], s)) act[s] = v.act[s];
    return {
      stage: ['A', 'B', 'C'].includes(v?.stage) ? v.stage : 'B',
      act,
      last: v?.last && exists(v.last) ? v.last : null,
      bMode: v?.bMode === 'sheet' ? 'sheet' : 'quiz',
      lastScope: cleanScope(v?.lastScope),
    };
  } catch {
    return { stage: 'B', act: {}, last: null, bMode: 'quiz', lastScope: null };
  }
}

export function savePosition(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* 保存できない環境では何もしない */ }
}
