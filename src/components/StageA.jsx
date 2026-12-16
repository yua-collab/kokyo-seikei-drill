import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Eye, EyeOff, List, Lightbulb, Pin, Shuffle, Undo2 } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { CAT_LABEL, CAT_STYLE, chapterShort, noteIdsForItem, sectionStyle } from '../lib/data.js';
import { Empty, NoteBtn, PinBtn, ReviewFlags, Seg, TagChips, useTapGuard } from './ui.jsx';
import { IcBulb, IcDone, IcParty, IcPin } from './icons.jsx';

const RAYS = [-72, -36, 0, 36, 72];

const Cat = ({ item }) => (
  <>
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${sectionStyle(item.section).chip}`}>{item.sectionTitle}</span>
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${CAT_STYLE[item.cat] ?? CAT_STYLE.other}`}>{CAT_LABEL[item.cat] ?? CAT_LABEL.other}</span>
  </>
);

const answerText = (item) => item.answer ?? '（解答なし・紙面で確認）';

export default function StageA({ list, activeId, setActiveId, shuffled, onShuffle, onUnshuffle, chap, setChap, focus, consumeFocus, local, onBatchEnd, batchSize }) {
  const prog = useProgress();
  const { goHome } = useNav();
  const guard = useTapGuard();
  const [mode, setMode] = useState('list'); // 'list'（一覧）| 'card'（1問1答カード）
  const [revealed, setRevealed] = useState(() => new Set());
  const [hlId, setHlId] = useState(null); // 関連リンクで飛んできたカードを強調する
  const [glowId, setGlowId] = useState(null); // 💡を光らせる用語（答えを見たとき）
  const [flipped, setFlipped] = useState(false);
  const [hideOk, setHideOk] = useState(false); // OKにした用語を表示から省く（記録は消さない）
  const [finished, setFinished] = useState(false);

  const mastered = (id) => prog.mark[id] === 'ok' && !prog.wrong[id];
  const pinned = (id) => prog.mark[id] === 'pin';

  // 章の絞り込み（データの章から自動で作る）
  const chapterList = useMemo(() => {
    const m = new Map();
    for (const e of list) if (!m.has(e.ch.chapterId)) m.set(e.ch.chapterId, e.ch);
    return [...m.values()].sort((a, b) => a.order - b.order); // ランダムでも章チップは章の順（出題の順番は変えない）
  }, [list]);
  const inChap = useMemo(() => (chap === 'all' ? list : list.filter((e) => e.ch.chapterId === chap)), [list, chap]);
  const okCount = inChap.filter((e) => mastered(e.item.id)).length;
  const view = hideOk ? inChap.filter((e) => !mastered(e.item.id)) : inChap;
  const idx = Math.max(0, view.findIndex((e) => e.item.id === activeId));

  useEffect(() => { setFinished(false); setFlipped(false); }, [mode, chap, shuffled]);

  // 関連チップなどで飛んできた用語：絞り込みを外して、その用語へ（一覧なら位置までスクロールして答えを開く）
  useEffect(() => {
    if (!focus) return undefined;
    // 章の絞り込みは保つ（飛び先がその章に入っていないときだけ、飛び先の章に切り替える。「全部」のままなら「全部」）
    if (chap !== 'all' && focus.ch && chap !== focus.ch) setChap(focus.ch);
    setHideOk(false); setFinished(false);
    setRevealed((s) => new Set(s).add(focus.id));
    setGlowId(focus.id); setHlId(focus.id);
    const t = setTimeout(() => {
      document.getElementById(`a-row-${focus.id}`)?.scrollIntoView({ block: 'center', behavior: 'auto' });
      consumeFocus?.();
    }, 80);
    const t2 = setTimeout(() => setHlId(null), 3000);
    return () => { clearTimeout(t); clearTimeout(t2); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.n]);

  if (!list.length) return <Empty message="STAGE A に表示できる問題がありません（絞り込みを確認してください）。" />;

  // round2 の tapRow：1回目で答え → もう1タップで OK（習得済み）／もう一度で取り消し（答えは出したまま）
  const tapRow = (id) => {
    setActiveId(id);
    if (!revealed.has(id)) { setRevealed((s) => new Set(s).add(id)); setGlowId(id); }
    else prog.master(id, !mastered(id));
  };

  return (
    <div className="pb-[calc(7rem+env(safe-area-inset-bottom))]">
      {chapterList.length > 1 && (
        <div className="no-scrollbar -mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="章で絞り込み">
          {[{ id: 'all', label: '全部', n: list.length }, ...chapterList.map((c) => ({ id: c.chapterId, label: chapterShort(c, local), n: list.filter((e) => e.ch.chapterId === c.chapterId).length }))].map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={chap === c.id} onClick={() => setChap(c.id)}
              className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-bold ${chap === c.id ? 'bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>
              {chap === c.id && '✓ '}{c.label}<span className={`ml-1 text-xs font-medium ${chap === c.id ? 'text-emerald-600' : 'text-slate-400'}`}>{c.n}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Seg label="表示モード" value={mode} set={setMode} items={[
          ['list', '一覧', <List key="l" className="h-3.5 w-3.5" />],
          ['card', '1問1答カード', <CreditCard key="c" className="h-3.5 w-3.5" />],
        ]} />
        <div className="flex flex-wrap gap-1.5">
          <button type="button" onClick={() => setHideOk((v) => !v)} aria-pressed={hideOk} data-hide-ok
            className={`flex min-h-9 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${hideOk ? 'border-emerald-400 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-600 active:bg-slate-50'}`}><CheckCircle2 className="h-3.5 w-3.5" />OKを省く{okCount > 0 && `（${okCount}）`}</button>
          <button type="button" onClick={onShuffle} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><Shuffle className="h-3.5 w-3.5" />シャッフル</button>
          {shuffled && <button type="button" onClick={onUnshuffle} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><Undo2 className="h-3.5 w-3.5" />元の順</button>}
          {mode === 'list' && (
            <>
              <button type="button" onClick={() => setRevealed(new Set())} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><EyeOff className="h-3.5 w-3.5" />隠す</button>
              <button type="button" onClick={() => { setGlowId(null); setRevealed(new Set(view.map((e) => e.item.id))); }} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><Eye className="h-3.5 w-3.5" />開く</button>
            </>
          )}
        </div>
      </div>

      {view.length === 0 ? (
        <Done title="OKでない用語はもうありません" sub={`この範囲の${inChap.length}問は、すべてOKです。`}
          actions={[['OKを省くをやめる', () => setHideOk(false)], ['ホームへ', goHome]]} />
      ) : mode === 'list' ? (
        <div className="space-y-2.5">
          <p className="px-1 text-xs text-slate-500"><IcBulb className="text-amber-500" /> 1タップで答え表示 → もう1タップで「OK（習得済み）」　／　<IcPin className="text-amber-600" /> で要復習</p>
          {view.map(({ item, ch }, i) => {
            const open = revealed.has(item.id);
            const ok = mastered(item.id);
            const pin = pinned(item.id);
            const nids = noteIdsForItem(item, ch);
            return (
              <div key={item.id} id={`a-row-${item.id}`} data-term-row role="button" tabIndex={0} {...{ onPointerDown: guard.onPointerDown }}
                onClick={(e) => { if (guard.ok(e)) tapRow(item.id); }}
                onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tapRow(item.id); } }}
                className={`scroll-mt-40 cursor-pointer select-none rounded-2xl border p-4 transition-all ${hlId === item.id ? 'border-indigo-500 bg-indigo-50 ring-4 ring-indigo-300' : ok ? 'border-emerald-200/70 bg-emerald-50/50 opacity-80' : pin ? 'border-amber-300 bg-amber-50/40 shadow-sm' : 'border-slate-200/80 bg-white shadow-sm'}`}>
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Cat item={item} />
                    <span className="text-[11px] font-bold text-slate-400">#{i + 1}</span>
                    {item.page != null && <span className="text-[10px] text-slate-400">p.{item.page}</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <NoteBtn tiny ids={nids} notes={ch.notes} glow={open && glowId === item.id} />
                    <PinBtn on={pin} onClick={() => prog.pin(item.id, !pin)} label={pin ? '要復習を外す' : '要復習にピン留め'} small />
                  </div>
                </div>
                <p className="mb-3 text-base font-medium leading-relaxed text-slate-800">{item.question}</p>
                <div className="flex items-center justify-between gap-2">
                  <div className={`flex-1 rounded-xl px-3 py-2.5 text-base font-bold transition-all ${open ? (ok ? 'bg-emerald-100/80 text-emerald-800' : 'bg-indigo-50 text-indigo-700') : 'bg-rose-500 text-white'}`}
                    aria-label={open ? undefined : '答えは隠れています。タップで表示'}>
                    {open ? (
                      <>
                        {answerText(item)}
                        {item.alt?.length > 0 && <span className="mt-0.5 block text-xs font-medium opacity-80">別名：{item.alt.join('、')}</span>}
                      </>
                    ) : '\u00a0'}
                  </div>
                  {ok && <span className="flex items-center gap-1 px-1 text-xs font-bold text-emerald-600"><CheckCircle2 className="h-4 w-4" />OK</span>}
                </div>
                {open && !ok && <p className="mt-2 animate-fade-in text-xs text-slate-500">もう1タップで「OK（習得済み）」にします</p>}
                {open && <div onClick={(e) => e.stopPropagation()}><ReviewFlags review={item.review} /></div>}
              </div>
            );
          })}
          {onBatchEnd && <button type="button" data-batch-end onClick={onBatchEnd} className="mt-2 min-h-12 w-full rounded-2xl bg-emerald-500 text-sm font-bold text-white shadow-sm active:scale-95">次の{batchSize}問へ ›</button>}
        </div>
      ) : finished ? (
        <Done title={<>この範囲を終えました <IcParty className="text-amber-500" /></>} sub={`OK ${okCount}／${inChap.length}問`}
          actions={[['最初からもう一度', () => { setFinished(false); setActiveId(view[0].item.id); }], ['一覧で見る', () => { setFinished(false); setMode('list'); }], ['ホームへ', goHome]]} />
      ) : (
        <Card view={view} idx={idx} setActiveId={setActiveId} flipped={flipped} setFlipped={setFlipped} prog={prog} mastered={mastered} guard={guard} onFinish={() => (onBatchEnd ? onBatchEnd() : setFinished(true))} />
      )}
    </div>
  );
}

function Done({ title, sub, actions }) {
  return (
    <div className="animate-fade-in rounded-3xl border-2 border-emerald-200 bg-emerald-50 px-6 py-10 text-center" data-done>
      <p className="text-xl font-extrabold text-emerald-800">{title}</p>
      <p className="mt-1 text-sm text-emerald-700">{sub}</p>
      <div className="mt-5 flex flex-col gap-2">
        {actions.map(([label, fn], i) => (
          <button key={label} type="button" onClick={fn} className={`min-h-12 rounded-xl text-sm font-bold active:scale-95 ${i === 0 ? 'bg-emerald-500 text-white' : 'border border-emerald-300 bg-white text-emerald-700'}`}>{label}</button>
        ))}
      </div>
    </div>
  );
}

function Card({ view, idx, setActiveId, flipped, setFlipped, prog, mastered, guard, onFinish }) {
  const { openNote } = useNav();
  const { item, ch } = view[idx];
  const nids = noteIdsForItem(item, ch);
  const isLast = idx === view.length - 1;
  // 次の用語は「押す前の一覧」で決める（OKを省く表示のとき、押した用語が一覧から消えても位置がずれない）
  const next = () => {
    setFlipped(false);
    if (isLast) onFinish(); else setActiveId(view[idx + 1].item.id);
  };
  // 1回目のタップで答え → もう1回タップでOK（習得済み）にして次へ
  const tapCard = () => { if (!flipped) setFlipped(true); else { prog.master(item.id, true); next(); } };
  const pin = prog.mark[item.id] === 'pin';
  return (
    <div className="mt-2 space-y-4 pb-6">
      <div className="flex items-center justify-between px-1 text-xs font-bold text-slate-400">
        <span className="flex items-center gap-1.5"><Cat item={item} /></span>
        <span data-card-pos>{idx + 1} / {view.length}</span>
      </div>
      <p className="px-1 text-xs text-slate-500" data-card-hint><IcBulb className="text-amber-500" /> 1タップで答え表示 → もう1タップでOK（次のカードへ）</p>

      <div role="button" tabIndex={0} data-card onPointerDown={guard.onPointerDown} onClick={(e) => { if (guard.ok(e)) tapCard(); }}
        onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tapCard(); } }}
        className="flex min-h-[210px] cursor-pointer flex-col justify-between rounded-3xl border-2 border-indigo-100 bg-white p-5 shadow-lg transition-all active:scale-[0.99]">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-500">{flipped ? 'ANSWER' : 'QUESTION'}</span>
          <div className="flex items-center gap-1.5">
            {nids.length > 0 && (
              <span className="relative inline-grid">
                <button type="button" onClick={(e) => { e.stopPropagation(); openNote(ch.notes[nids[0]]); }} className={`flex min-h-9 items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-700 ${flipped ? 'bulb-glow' : ''}`}>
                  <Lightbulb className="h-3 w-3" />深掘り
                </button>
                {flipped && RAYS.map((a) => <span key={a} aria-hidden className="bulb-ray" style={{ '--a': `${a}deg` }} />)}
              </span>
            )}
            <PinBtn small on={pin} onClick={() => prog.pin(item.id, !pin)} label={pin ? '要復習を外す' : '要復習にピン留め'} />
          </div>
        </div>
        <div className="my-3 text-center">
          <p className="mb-4 text-lg font-bold leading-relaxed text-slate-800">{item.question}</p>
          {flipped ? (
            <div className="animate-fade-in rounded-2xl bg-indigo-600 px-4 py-3.5 text-xl font-extrabold text-white shadow-md">
              {answerText(item)}
              {item.alt?.length > 0 && <div className="mt-1 text-xs font-medium opacity-80">別名：{item.alt.join('、')}</div>}
            </div>
          ) : <p className="mt-4 text-sm font-semibold text-slate-400">&nbsp;</p>}
          {flipped && <p className="mt-3 text-xs font-semibold text-slate-400">もう一度タップでOK → 次へ</p>}
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>{mastered(item.id) ? <><IcDone className="text-emerald-600" /> 習得済み</> : pin ? <><IcPin className="text-amber-600" /> 要復習</> : '未習得'}</span>
          {item.page != null && <span>p.{item.page}</span>}
        </div>
      </div>

      {/* 答えを表示するまでは判定ボタンを出さない。出したあとは、画面の下端に固定して、スクロールしなくても全体が見えるようにする */}
      {flipped ? (
        <div data-card-actions className="sticky z-20 grid grid-cols-2 gap-3 rounded-2xl bg-slate-100/95 p-1.5 backdrop-blur" style={{ bottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <button type="button" onClick={() => { prog.pin(item.id, true); next(); }}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-amber-200 bg-amber-50 py-3.5 text-sm font-bold text-amber-700 transition-all active:scale-95"><Pin className="h-4 w-4" />要復習にして次へ</button>
          <button type="button" data-card-ok onClick={() => { prog.master(item.id, true); next(); }}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-md shadow-emerald-200 transition-all active:scale-95"><CheckCircle2 className="h-4 w-4" />OK！次へ</button>
        </div>
      ) : <p className="text-center text-xs font-semibold text-slate-400">答えを表示すると、「OK」「要復習」のボタンが出ます</p>}
      <ReviewFlags review={item.review} />
      <TagChips tags={item.tags} />
    </div>
  );
}
