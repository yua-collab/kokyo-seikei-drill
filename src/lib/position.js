// 最後に開いていた問題の位置を、再読み込み・バージョン更新をまたいで保つ。
// 進捗（習得済み・誤答・ピン）の保存（kokyo-progress-v1）とは別のキーに置く。形はこの2つだけ：
//   { stage: 'A'|'B'|'C', act: { A: 問題ID, B: 問題ID, C: 問題ID }, last: 問題ID }
// 問題IDがデータに無くなっていたら（章データの更新など）、そのIDだけ捨てる。
const KEY = 'kokyo-position-v1';

export function loadPosition(exists) {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    const act = {};
    for (const s of ['A', 'B', 'C']) if (v?.act?.[s] && exists(v.act[s], s)) act[s] = v.act[s];
    return {
      stage: ['A', 'B', 'C'].includes(v?.stage) ? v.stage : 'B',
      act,
      last: v?.last && exists(v.last) ? v.last : null,
    };
  } catch {
    return { stage: 'B', act: {}, last: null };
  }
}

export function savePosition(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* 保存できない環境では何もしない */ }
}
