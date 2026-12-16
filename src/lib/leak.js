// 解説・要点から、まだ解いていない問題の分類名に触れる文を外す（全問解いたあとは全文が出る）
const tokens = (a) => [a, ...String(a).split(/[（）()／/・]/)].map((x) => x.trim()).filter((x) => x.length >= 2);

// own＝その設問の答え、hidden＝伏せたい分類名。戻り値 { text, cut }（cut＝外した文がある）
export function safeWhy(why, own, hidden) {
  const mine = tokens(own);
  const ng = hidden.filter((h) => h !== own).flatMap(tokens).filter((x) => !mine.some((m) => m.includes(x)));
  const all = String(why ?? '').match(/[^。]+。?/g) ?? [];
  const ok = all.filter((s) => !ng.some((x) => s.includes(x)));
  return { text: ok.join(''), cut: ok.length < all.length };
}
// 箱に出す要点＝最初の1文
export const firstSentence = (s) => String(s).match(/[^。]+。?/)?.[0] ?? '';
export const LATER = '解説は全問終了後に表示します';
