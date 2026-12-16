import { CheckCircle2, Circle, FileText, Flame, Lightbulb, PartyPopper, Pin, Scale, Shuffle, X } from 'lucide-react';

// 絵文字の代わりに、文中へそのまま置くアイコン（lucide-react）。
// 文字と同じ大きさ（1em強）で、色は周りの文字色を引き継ぐ。色を変えたいときは className に text-… を渡す
const inline = 'inline-block h-[1.1em] w-[1.1em] shrink-0 align-[-0.18em]';
const make = (Icon, name) => {
  const C = ({ className = '' }) => <Icon aria-hidden className={`${inline} ${className}`} />;
  C.displayName = name;
  return C;
};

export const IcPin = make(Pin, 'IcPin'); //          ピン留め
export const IcBulb = make(Lightbulb, 'IcBulb'); //  解説・知識シート
export const IcFlame = make(Flame, 'IcFlame'); //    頻出・共テで出題
export const IcScale = make(Scale, 'IcScale'); //    ひっかけ対比
export const IcFile = make(FileText, 'IcFile'); //   紙のワーク参照
export const IcShuffle = make(Shuffle, 'IcShuffle'); // シャッフル
export const IcParty = make(PartyPopper, 'IcParty'); // 終了のお祝い
export const IcOk = make(Circle, 'IcOk'); //         正解（○）
export const IcNg = make(X, 'IcNg'); //              不正解（×）
export const IcDone = make(CheckCircle2, 'IcDone'); // 習得済み

// 解説の行頭に置く電球（文の1行目の高さにそろえる。flex の行の先頭用）
export const BulbMark = () => <Lightbulb aria-hidden className="mt-[3px] h-4 w-4 shrink-0 text-amber-500" />;
