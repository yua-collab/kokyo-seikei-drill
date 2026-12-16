import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronRight, FileText, Lightbulb, Pin, RotateCcw, Shuffle, StickyNote, Undo2 } from 'lucide-react';
import { useNav } from '../lib/nav.js';
import { useProgress } from '../lib/store.jsx';
import { sentencesOf } from '../lib/segments.js';
import { UnderlineQuotes } from './Quote.jsx';

// ---- 文章を「。」のあとで1文ずつに分けて出す（解説・メモ・知識シート・問題文）----
// 最初の1文は行の中（前に付く「問2」などと同じ行）、2文目からは新しい行で、文と文のあいだに少し余白を入れる。
// 「」『』（）の中の「。」では分けない。表のセルや空欄の並びには使わない（本文の空欄は Rich が同じ規則で分ける）
export function Prose({ text, className = '', gap = 'mt-1.5' }) {
  const lines = useMemo(() => sentencesOf(text), [text]);
  if (lines.length <= 1) return <span className={className}>{lines[0] ?? ''}</span>;
  return (
    <span className={className}>
      {lines.map((x, i) => (i === 0 ? <span key={i}>{x}</span> : <span key={i} className={`block ${gap}`}>{x}</span>))}
    </span>
  );
}

// ---- 設問の番号：「問4 ii」は、「問4」と小問の印「ii」に分けて、本文とはっきり離す ----
export const splitLabel = (label) => {
  const m = /^(\S+)\s+(.+)$/.exec(String(label ?? '').trim());
  return m ? { main: m[1], sub: m[2] } : { main: String(label ?? ''), sub: '' };
};
export function QLabel({ label, className = 'text-indigo-600' }) {
  const { main, sub } = splitLabel(label);
  return (
    <span className={`mr-2 whitespace-nowrap ${className}`}>
      {main}
      {sub && <span className="ml-1 rounded-md bg-indigo-50 px-1.5 py-px align-baseline text-[0.8em] font-extrabold text-indigo-700">{sub}</span>}
    </span>
  );
}

// ---- タップとスクロールの区別 ----
// スクロールを止めるために触れた指（直前に画面が動いていた）や、指が大きく動いたタップは、タップとして扱わない
let lastScrollAt = 0;
if (typeof window !== 'undefined') window.addEventListener('scroll', () => { lastScrollAt = performance.now(); }, { passive: true, capture: true });
export function useTapGuard() {
  const down = useRef(null);
  return {
    onPointerDown: (e) => { down.current = { x: e.clientX, y: e.clientY, afterScroll: performance.now() - lastScrollAt < 180 }; },
    // click の中で呼ぶ。false のときは何もしない
    ok: (e) => {
      const d = down.current;
      down.current = null;
      if (!d) return true; // キーボードの Enter など
      if (d.afterScroll) return false;
      return Math.hypot((e.clientX ?? d.x) - d.x, (e.clientY ?? d.y) - d.y) < 12;
    },
  };
}

// ---- アプリ内の確認ダイアログ（ブラウザ標準の confirm は端末によって出ないことがあるため）----
export function ConfirmDialog({ title, body, confirmLabel = 'OK', cancelLabel = 'キャンセル', danger = false, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/50 px-6" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="animate-fade-in w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="text-lg font-extrabold text-slate-900">{title}</h3>
        {body && <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button type="button" autoFocus onClick={onCancel} className="min-h-12 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 active:bg-slate-50">{cancelLabel}</button>
          <button type="button" onClick={onConfirm} className={`min-h-12 rounded-xl text-sm font-bold text-white active:scale-95 ${danger ? 'bg-rose-600' : 'bg-indigo-600'}`}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

// ---- 見出し・空表示 ----
export function Empty({ message = '該当する問題がありません。' }) {
  const { goHome } = useNav();
  return (
    <div className="py-16 px-6 text-center">
      <Pin className="mx-auto mb-3 h-10 w-10 text-slate-300" />
      <p className="font-medium text-slate-500">{message}</p>
      <button type="button" onClick={goHome} className="mt-6 h-12 rounded-xl bg-indigo-600 px-6 text-sm font-bold text-white active:scale-95">ホームで絞り込みを変える</button>
    </div>
  );
}

// ---- 切り替え（プロトタイプの「モード切替バー」の形） ----
export function Seg({ value, set, items, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl bg-slate-200/70 p-1">
      {items.map(([v, text, icon, tone]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => set(v)}
          className={`flex min-h-9 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${value === v ? `bg-white shadow-sm ${tone ?? 'text-indigo-600'}` : 'text-slate-600'}`}>
          {icon}{text}
        </button>
      ))}
    </div>
  );
}

// ---- 問題切替ピル（横並び・スクロール）----
// items: [{ id, label, sub?, done?, paper?, chapter?: { id, label } }]
// 章が2つ以上にまたがるときは、章が変わるところに章の見出し（「第3章」）を入れる。
// 選んだピルを見える位置へ寄せるときは、このバーの中だけを横に動かす（ページ全体は動かさない）
export function Pills({ items, activeId, onPick, flush = false }) {
  const ref = useRef(null);
  const place = () => {
    const box = ref.current;
    const el = box?.querySelector('[aria-current="true"]');
    if (!box || !el) return;
    const pad = 12; // 左右の余白（ボタンや端のぼかしに潜り込まない分）
    const w = box.clientWidth;
    let left = Math.max(0, el.offsetLeft - (w - el.offsetWidth) / 2);
    // 左端で半分切れた要素（章ラベル・ピル）があれば、その要素の頭にそろえる（選んだピルが右に収まる範囲で）
    const cut = [...box.children].find((c) => c.offsetLeft + c.offsetWidth > left + 1);
    if (cut && cut.offsetLeft < left) left = Math.max(0, cut.offsetLeft - pad);
    // 選んだピルは、右端でも全体が見える位置に
    left = Math.max(left, el.offsetLeft + el.offsetWidth + (flush ? 32 : pad) - w); // flush のときは右端のぼかし（幅32px）に潜り込まない分も取る
    box.scrollLeft = Math.max(0, left);
  };
  // 描画の直後と、文字・幅が落ち着いたあとの2回そろえる（初回に幅が未確定で、右端が切れたままになるのを防ぐ）
  useLayoutEffect(() => { place(); const id = requestAnimationFrame(place); return () => cancelAnimationFrame(id); }, [activeId, items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const multi = new Set(items.map((t) => t.chapter?.id).filter(Boolean)).size > 1;
  let prev = null;
  const bar = (
    <div ref={ref} className={`no-scrollbar relative flex items-center gap-1.5 overflow-x-auto pb-1.5 ${flush ? 'min-w-0 flex-1 pl-3 pr-8' : '-mx-4 mb-2 px-4'}`}>
      {items.map((t) => {
        const head = multi && t.chapter && t.chapter.id !== prev;
        prev = t.chapter?.id ?? prev;
        return (
          <Fragment key={t.id}>
            {head && <span data-chapter-divider={t.chapter.id} className="ml-1 shrink-0 rounded-md border border-emerald-200 bg-emerald-100 px-2 py-1.5 text-[11px] font-extrabold text-emerald-800 first:ml-0">{t.chapter.label}</span>}
            <button type="button" onClick={() => onPick(t.id)} aria-current={activeId === t.id}
              className={`flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs font-bold transition-all ${activeId === t.id ? 'bg-indigo-600 text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 active:bg-slate-50'}`}>
              {t.done && <span className={activeId === t.id ? 'text-emerald-300' : 'text-emerald-600'} aria-label="解き終わり">✓</span>}
              {t.label}
              {t.sub && <span className={`max-w-[6.5em] truncate text-[10px] font-medium ${activeId === t.id ? 'text-indigo-200' : 'text-slate-400'}`}>{t.sub}</span>}
              {t.paper && <span title="図は紙のワーク参照" aria-label="図は紙のワーク参照"><FileText className="h-3.5 w-3.5" aria-hidden /></span>}
            </button>
          </Fragment>
        );
      })}
    </div>
  );
  if (!flush) return bar;
  // 端のぼかしは、マスクではなく重ねたグラデーションで出す（iPadでマスク＋横スクロールが黒く描画されるため）
  return (
    <div className="relative flex min-w-0 flex-1 overflow-hidden">
      {bar}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-gradient-to-r from-slate-100 to-transparent" />
      <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-slate-100 to-transparent" />
    </div>
  );
}

// ---- シャッフル（アイコンだけの小さいボタン。ピルの行の右端に置く）----
export function ShuffleBtns({ shuffled, onShuffle, onUnshuffle }) {
  const cls = 'grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 active:bg-slate-50';
  return (
    <div className="mb-1.5 flex shrink-0 gap-1">
      <button type="button" onClick={onShuffle} data-shuffle aria-label="シャッフル" title="シャッフル" className={cls}><Shuffle className="h-4 w-4" /></button>
      {shuffled && <button type="button" onClick={onUnshuffle} aria-label="元の順" title="元の順" className={cls}><Undo2 className="h-4 w-4" /></button>}
    </div>
  );
}

// ---- 💡（知識シートを開く）----
// glow：答えを見たあとに、電球が1回だけぴょこんと上下に揺れて光の線が出る。tiny：STAGE A 用の小さい電球
const RAYS = [-72, -36, 0, 36, 72];
export function NoteBtn({ ids, notes, size = 'sm', glow = false, tiny = false }) {
  const { openNote } = useNav();
  if (!ids?.length) return null;
  return (
    <>
      {ids.map((id) => (
        <span key={id} className="relative mx-0.5 inline-grid align-middle">
          <button type="button" aria-label={`${notes[id].title}の知識シートを開く`} title="知識を広げる"
            onClick={(e) => { e.stopPropagation(); openNote(notes[id]); }}
            className={`inline-grid place-items-center rounded-full text-amber-500 transition-colors active:bg-amber-100 ${glow ? 'bulb-glow' : ''} ${tiny ? 'h-7 w-7' : size === 'sm' ? 'h-8 w-8' : 'h-10 w-10'}`}>
            <Lightbulb className={tiny ? 'h-3.5 w-3.5' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
          </button>
          {glow && RAYS.map((a) => <span key={a} aria-hidden className="bulb-ray" style={{ '--a': `${a}deg` }} />)}
        </span>
      ))}
    </>
  );
}

// ---- 要復習ピン（A・B・C 共通の見た目）----
export function PinBtn({ on, onClick, label = '要復習にピン留め', small = false }) {
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); onClick(); }} aria-pressed={on} aria-label={label} title={label}
      className={`grid place-items-center rounded-xl border transition-colors ${small ? 'h-9 w-9' : 'h-10 w-10'} ${on ? 'border-amber-300 bg-amber-50 text-amber-600' : small ? 'border-transparent text-slate-300' : 'border-slate-200 bg-white text-slate-400'}`}>
      <Pin className="h-4 w-4" />
    </button>
  );
}

// ---- 画面下の固定パネル：本文の最後にパネル分の余白（spacer）を自動で入れる ----
export function BottomPanel({ children, tone = 'border-indigo-500' }) {
  const ref = useRef(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const upd = () => setH(el.offsetHeight);
    upd();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <>
      <div aria-hidden style={{ height: h + 8 }} />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center">
        <div ref={ref} className={`pointer-events-auto animate-slide-up w-full max-w-lg border-t-2 bg-white/95 p-4 shadow-2xl backdrop-blur-md ${tone}`}
          style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))', maxHeight: '55vh', overflowY: 'auto' }}>
          {children}
        </div>
      </div>
    </>
  );
}

// ---- 「要確認」「タグ」 ----
export function ReviewFlags({ review }) {
  if (!review?.length) return null;
  // 内部コード名（unsupported_figure など）は画面に出さない。図表が無いものは「図表は紙のワーク参照」だけ
  const shown = [];
  for (const r of review) {
    const t = r.code === 'unsupported_figure' ? '図表は紙のワーク参照' : `${r.code ? `${r.code}：` : ''}${r.note ?? ''}`;
    if (!shown.includes(t)) shown.push(t);
  }
  return (
    <details className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
      <summary className="min-h-8 cursor-pointer leading-8"><AlertTriangle className="mr-1 inline-block h-3.5 w-3.5 align-[-0.2em]" aria-hidden />要確認（{shown.length}）</summary>
      <ul className="mt-1 space-y-1">{shown.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </details>
  );
}

export function TagChips({ tags }) {
  const { openTag } = useNav();
  if (!tags?.length) return null;
  return (
    <div className="mt-4 flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <button key={t} type="button" onClick={() => openTag(t)} className="h-9 rounded-full bg-white px-3 text-xs text-slate-600 ring-1 ring-slate-200 active:bg-slate-100">#{t}</button>
      ))}
    </div>
  );
}

// ---- 解説の箱（1件ずつ、対象のすぐ下に出す）----
export function ExplainBox({ items, footer }) {
  if (!items?.length && !footer) return null;
  return (
    <div className="animate-fade-in my-1.5 block rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 text-sm leading-relaxed text-slate-800" role="note">
      {(items ?? []).map((e, i) => (
        <div key={i} className={i ? 'mt-1.5' : ''}>
          <p className="flex gap-1.5">
            <span className="mt-[3px] shrink-0">{e.kind === 'memo' ? <StickyNote className="block h-4 w-4 text-slate-500" aria-hidden /> : <Lightbulb className="block h-4 w-4 text-amber-500" aria-hidden />}</span>
            <Prose text={e.text} className="min-w-0" />
          </p>
          <UnderlineQuotes text={e.text} className="ml-6 mt-1.5" />
        </div>
      ))}
      {footer}
    </div>
  );
}

// ---- 複数の記録キーをまとめて持つ問題（ひっかけ対比のセット・時事の仕分け・時事の1問）の、答え合わせ後のボタン ----
// STAGE C と同じ並び：「要復習にする」「次の◯◯」→「解き直す」
//   要復習にする … まちがえた設問（無ければ全設問）をピン留め。もう一度押すと、この問題のピンを全部外す
export function AfterRow({ keys, missed = [], onNext, nextLabel, nextDisabled = false, nextProps, onRetry, retryProps }) {
  const prog = useProgress();
  const pinned = keys.some((k) => prog.mark[k] === 'pin');
  return (
    <div className="animate-fade-in mt-4 grid grid-cols-2 gap-3">
      <button type="button" data-after-pin aria-pressed={pinned} onClick={() => prog.pin(pinned ? keys : missed.length ? missed : keys, !pinned)}
        className={`flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border text-sm font-bold active:scale-95 ${pinned ? 'border-amber-300 bg-amber-100 text-amber-900' : 'border-amber-200 bg-amber-50 text-amber-700'}`}><Pin className="h-4 w-4" aria-hidden />{pinned ? '要復習にした' : '要復習にする'}</button>
      <button type="button" disabled={nextDisabled} onClick={onNext} {...nextProps} className="flex min-h-12 items-center justify-center gap-1 rounded-2xl bg-indigo-600 text-sm font-bold text-white shadow-md shadow-indigo-200 active:scale-95 disabled:opacity-30">{nextLabel}<ChevronRight className="h-4 w-4" aria-hidden /></button>
      <button type="button" onClick={onRetry} {...retryProps} className="col-span-2 flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-600 active:bg-slate-50"><RotateCcw className="h-4 w-4" aria-hidden />解き直す（選択と解説をリセット）</button>
    </div>
  );
}
