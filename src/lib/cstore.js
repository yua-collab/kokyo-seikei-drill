// STAGE C：解き終わった問題の「自分の答え」を残す（開き直したとき、選んだ選択肢と解説をそのまま出すため）。
// 進捗（習得済み・誤答）の保存とは別のキー。形：{ 問題ID: 答えの記録（問題の型ごとの小さなオブジェクト） }
const KEY = 'kokyo-c-answers-v1';

let cache = {};
try { cache = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { cache = {}; }
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* 何もしない */ } };

export const getCAns = (id) => cache[id] ?? null;
export function setCAns(id, v) { cache = { ...cache, [id]: v }; persist(); }
export function clearCAns(id) { const { [id]: _drop, ...rest } = cache; cache = rest; persist(); }
export function clearAllCAns() { cache = {}; persist(); }
