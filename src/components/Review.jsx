import { Pin, PinOff, X, Zap } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { STAGES, STAGE_IDS, aLabel, bLabel, cLabel, chapterShort, unitKeys, weakSummary } from '../lib/data.js';
import { circ } from '../lib/util.js';
import { IcScale } from './icons.jsx';

// 要復習の一覧：ピン留めした・まちがえた問題・用語・対比の設問を、ステージをまたいで並べる。
// 行をタップするとその問題・用語へ飛ぶ。ピン留めも、まちがいの記録も、行の右のボタンで外せる
const labelOf = (stage, item) =>
  stage === 'A' ? `${aLabel(item)} ${item.answer ?? ''}` : stage === 'B' ? `${bLabel(item)} ${item.title ?? ''}` : `${cLabel(item)} ${item.source?.label ?? ''}`;
const TONE = { A: 'bg-sky-500', B: 'bg-indigo-600', C: 'bg-rose-500', T: 'bg-indigo-600' };

// 行の右には、どの行も同じ2種類のボタンが並ぶ（説明文と実際のボタンを一致させる）：
//   ピンのボタン … ピン留めの付け外し（まだ留めていない行は「ピン留めする」、留めてある行は「ピン留めを外す」）。全行にある
//   赤い ✕ のボタン … まちがいの記録（「途中」の行は途中の記録）を消す。記録がある行だけに出る
// compact … 時事ケース用：行の中の印は「誤答」の文字にする（✕のボタンと二重に見えないように）
function Row({ ch, title, pin, wrong, held, onOpen, onTogglePin, onClearWrong, compact = false }) {
  const pinned = pin > 0;
  const pinLabel = pinned ? 'ピン留めを外す' : 'ピン留めする';
  const clearLabel = wrong > 0 ? 'まちがいの記録を消す' : '途中の記録を消す';
  return (
    <li className="flex items-stretch">
      <button type="button" onClick={onOpen} data-review-row className="flex min-h-12 min-w-0 flex-1 items-center gap-2 px-3 py-2 text-left active:bg-slate-50">
        <span className="shrink-0 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700">{ch}</span>
        <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-slate-800">{title}</span>
        <span className="flex shrink-0 gap-1 text-[11px] font-bold">
          {pin > 0 && <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-amber-800"><Pin className="h-3 w-3" aria-hidden />{pin > 1 ? pin : ''}</span>}
          {wrong > 0 && <span className="rounded-full bg-rose-100 px-1.5 py-0.5 text-rose-700">{compact ? '誤答' : '✕'}{wrong > 1 ? wrong : ''}</span>}
          {held && <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-slate-600">途中</span>}
        </span>
      </button>
      <span className="flex shrink-0 items-center gap-2.5 border-l border-slate-100 pl-2.5 pr-2">
        <button type="button" onClick={onTogglePin} data-pin-toggle aria-pressed={pinned} aria-label={pinLabel} title={pinLabel}
          className={`grid h-9 w-9 place-items-center rounded-lg border active:bg-amber-100 ${pinned ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-slate-200 bg-white text-slate-500'}`}>
          {pinned ? <PinOff className="h-4 w-4" aria-hidden /> : <Pin className="h-4 w-4" aria-hidden />}
        </button>
        {onClearWrong && <button type="button" onClick={onClearWrong} data-clear-wrong aria-label={clearLabel} title={clearLabel} className="grid h-9 w-9 place-items-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 active:bg-rose-100"><X className="h-4 w-4" aria-hidden /></button>}
      </span>
    </li>
  );
}

export default function Review() {
  const prog = useProgress();
  const { jump, openTrap, openForecastCase } = useNav();
  const w = weakSummary(prog);
  const total = w.A.length + w.B.length + w.C.length + w.T.length + w.J.length;
  const unpinItem = (e) => {
    // その問題・用語のピンを外す（B は空欄・設問ごとのキーなので、ピンのキーを全部外す）
    for (const k of Object.keys(prog.mark)) if (prog.mark[k] === 'pin' && (k === e.id || k.startsWith(`${e.id}#`))) prog.pin(k, false);
    prog.release(e.id);
  };
  // まだ留めていない行：その問題・用語（B は空欄・設問すべて）をピン留めする
  const pinItem = (s, e) => prog.pin(unitKeys(s, e.item), true);
  const clearWrong = (e) => {
    for (const k of Object.keys(prog.wrong)) if (prog.wrong[k] && (k === e.id || k.startsWith(`${e.id}#`))) prog.setWrong(k, false);
    prog.release(e.id);
  };
  return (
    <div className="pb-10">
      <h2 className="mb-1 flex items-center gap-1.5 text-lg font-extrabold"><Pin className="h-5 w-5 text-amber-500" />要復習の一覧<span className="text-sm font-bold text-slate-400">（{total}件）</span></h2>
      <p className="mb-4 text-xs leading-relaxed text-slate-500" data-review-help><Pin className="mr-0.5 inline-block h-3.5 w-3.5 align-[-0.2em] text-amber-500" aria-hidden />ピン留めした問題と、✕まちがえた問題です。タップするとその問題へ飛びます。右の <Pin className="inline-block h-3.5 w-3.5 align-[-0.2em] text-amber-600" aria-hidden /> のボタンでピン留めの付け外しを、赤い <X className="inline-block h-3.5 w-3.5 align-[-0.2em] text-rose-600" aria-hidden /> のボタンでまちがいの記録（「途中」の行は途中の記録）を消せます。赤い <X className="inline-block h-3.5 w-3.5 align-[-0.2em] text-rose-600" aria-hidden /> のボタンは、まちがい・途中の記録がある行だけに出ます。</p>
      {total === 0 && <p className="rounded-2xl bg-white p-8 text-center text-slate-500 ring-1 ring-slate-200" data-review-empty>要復習はありません。</p>}
      {STAGE_IDS.map((s) => w[s].length > 0 && (
        <section key={s} className="mb-5" data-review-stage={s}>
          <h3 className="mb-1.5 flex items-center gap-2 text-sm font-extrabold"><span className={`rounded-md px-2 py-0.5 text-xs text-white ${TONE[s]}`}>STAGE {s}</span>{STAGES[s].name}<span className="text-xs font-bold text-slate-400">{w[s].length}件</span></h3>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
            {w[s].map((e) => <Row key={e.id} ch={chapterShort(e.ch)} title={labelOf(s, e.item)} pin={e.pin} wrong={e.wrong} held={e.held} onOpen={() => jump(e.id, { weak: true, fresh: true })} onTogglePin={() => (e.pin ? unpinItem(e) : pinItem(s, e))} onClearWrong={e.wrong || e.held ? () => clearWrong(e) : null} />)}
          </ul>
        </section>
      ))}
      {w.T.length > 0 && (
        <section className="mb-5" data-review-stage="T">
          <h3 className="mb-1.5 flex items-center gap-2 text-sm font-extrabold"><span className={`rounded-md px-2 py-0.5 text-xs text-white ${TONE.T}`}><IcScale className="mr-1" />対比</span>ひっかけ対比<span className="text-xs font-bold text-slate-400">{w.T.length}件</span></h3>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
            {w.T.map((e) => <Row key={e.key} ch={chapterShort(e.set.ch)} title={`${e.set.items.slice(0, 2).join('／')}：Q${e.idx + 1}`} pin={e.pinned ? 1 : 0} wrong={e.wrong ? 1 : 0} onOpen={() => openTrap(e.set.id)} onTogglePin={() => prog.pin(e.key, !e.pinned)} onClearWrong={e.wrong ? () => prog.setWrong(e.key, false) : null} />)}
          </ul>
        </section>
      )}
      {w.J.length > 0 && (
        <section className="mb-5" data-review-stage="J">
          <h3 className="mb-1.5 flex items-center gap-2 text-sm font-extrabold"><span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs text-amber-900 ring-1 ring-amber-200"><Zap className="h-3 w-3" aria-hidden />時事</span>時事ケース<span className="text-xs font-bold text-slate-400">{w.J.length}件</span></h3>
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white ring-1 ring-slate-200">
            {w.J.map((e) => <Row key={e.key} compact ch={<span className="inline-flex items-center gap-0.5"><Zap className="h-3 w-3" aria-hidden />{circ(e.theme?.no ?? 0)}</span>} title={`${e.caseItem.title}${e.idx !== undefined ? `：Q${e.idx + 1}` : ''}`} pin={e.pinned ? 1 : 0} wrong={e.wrong ? 1 : 0} onOpen={() => openForecastCase(e.caseItem.id)} onTogglePin={() => prog.pin(e.key, !e.pinned)} onClearWrong={e.wrong ? () => prog.setWrong(e.key, false) : null} />)}
          </ul>
        </section>
      )}
    </div>
  );
}
