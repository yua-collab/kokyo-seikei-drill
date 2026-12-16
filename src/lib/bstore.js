// STAGE B：問題ごとの「画面の状態」（開いた空欄・OKにした空欄・解説の開閉など）を残す。
// 再読み込みやホームへ戻ったあとに「すぐ演習に戻る」で開き直したとき、赤シートの空欄の開閉と OK の状態を引き継ぐため。
// 進捗（習得済み・誤答・ピン＝kokyo-progress-v1）の保存とは別のキー。形：{ 問題ID: { solved, open, shOk, exp, where } }
// 選択中の空欄（active）は保存しない（開き直したときに、語群が勝手に開かないように）
const KEY = 'kokyo-b-state-v1';
const MAX = 80; // 古いものから捨てる（保存が大きくなりすぎないように）

let cache = {};
try { cache = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { cache = {}; }
if (!cache || typeof cache !== 'object' || Array.isArray(cache)) cache = {};
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* 保存できない環境では何もしない */ } };

export const getBState = (id) => cache[id] ?? null;
export function setBState(id, st) {
  const { solved, open, shOk, exp, where } = st;
  const { [id]: _old, ...rest } = cache; // 入れ直して、いちばん新しい位置へ
  cache = { ...rest, [id]: { solved, open, shOk, exp, where } };
  const ids = Object.keys(cache);
  if (ids.length > MAX) for (const k of ids.slice(0, ids.length - MAX)) delete cache[k];
  persist();
}
export function clearBState(id) { const { [id]: _drop, ...rest } = cache; cache = rest; persist(); }
export function clearAllBState() { cache = {}; persist(); }
