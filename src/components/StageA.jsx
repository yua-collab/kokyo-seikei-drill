import { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, Eye, EyeOff, List, Lightbulb, Pin, Shuffle, Undo2 } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { CAT_LABEL, CAT_STYLE, noteIdsForItem, sectionStyle } from '../lib/data.js';
import { Empty, NoteBtn, PinBtn, ReviewFlags, Seg, TagChips } from './ui.jsx';

const Cat = ({ item }) => (
  <>
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${sectionStyle(item.section).chip}`}>{item.sectionTitle}</span>
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${CAT_STYLE[item.cat] ?? CAT_STYLE.other}`}>{CAT_LABEL[item.cat] ?? CAT_LABEL.other}</span>
  </>
);

const answerText = (item) => item.answer ?? '（解答なし・紙面で確認）';

export default function StageA({ list, shuffled, onShuffle, onUnshuffle }) {
  const prog = useProgress();
  const { openNote } = useNav();
  const [mode, setMode] = useState('list'); // 'list'（一覧さらう）| 'card'（1問1答カード）
  const [revealed, setRevealed] = useState(() => new Set());
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => { setIdx(0); setFlipped(false); }, [mode, list]);
  if (!list.length) return <Empty message="STAGE A に表示できる問題がありません（要復習フィルタや絞り込みを確認してください）。" />;

  const mastered = (id) => prog.mark[id] === 'ok' && !prog.wrong[id];
  const pinned = (id) => prog.mark[id] === 'pin';
  const tapRow = (id) => {
    if (!revealed.has(id)) setRevealed((s) => new Set(s).add(id));
    else prog.master(id, !mastered(id)); // もう1タップで OK（習得済み）／もう一度で取り消し
  };

  return (
    <div className="pb-24">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Seg label="表示モード" value={mode} set={setMode} items={[
          ['list', '一覧さらう', <List key="l" className="h-3.5 w-3.5" />],
          ['card', '1問1答カード', <CreditCard key="c" className="h-3.5 w-3.5" />],
        ]} />
        <div className="flex gap-1.5">
          <button type="button" onClick={onShuffle} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><Shuffle className="h-3.5 w-3.5" />シャッフル</button>
          {shuffled && <button type="button" onClick={onUnshuffle} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><Undo2 className="h-3.5 w-3.5" />元の順</button>}
          {mode === 'list' && (
            <>
              <button type="button" onClick={() => setRevealed(new Set())} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><EyeOff className="h-3.5 w-3.5" />隠す</button>
              <button type="button" onClick={() => setRevealed(new Set(list.map((e) => e.item.id)))} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><Eye className="h-3.5 w-3.5" />開く</button>
            </>
          )}
        </div>
      </div>

      {mode === 'list' ? (
        <div className="space-y-2.5">
          <p className="px-1 text-xs text-slate-500">💡 1タップで答え表示 → もう1タップで「OK（習得済み）」　／　📌 で要復習</p>
          {list.map(({ item, ch }, i) => {
            const open = revealed.has(item.id);
            const ok = mastered(item.id);
            const pin = pinned(item.id);
            const nids = noteIdsForItem(item, ch);
            return (
              <div key={item.id} role="button" tabIndex={0} onClick={() => tapRow(item.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tapRow(item.id); } }}
                className={`cursor-pointer select-none rounded-2xl border p-4 transition-all ${ok ? 'border-emerald-200/70 bg-emerald-50/50 opacity-80' : pin ? 'border-amber-300 bg-amber-50/40 shadow-sm' : 'border-slate-200/80 bg-white shadow-sm'}`}>
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Cat item={item} />
                    <span className="text-[11px] font-bold text-slate-400">#{i + 1}</span>
                    {item.page != null && <span className="text-[10px] text-slate-400">p.{item.page}</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <NoteBtn ids={nids} notes={ch.notes} />
                    <PinBtn on={pin} onClick={() => prog.pin(item.id, !pin)} label={pin ? '要復習を外す' : '要復習にピン留め'} small />
                  </div>
                </div>
                <p className="mb-3 text-base font-medium leading-relaxed text-slate-800">{item.question}</p>
                <div className="flex items-center justify-between gap-2">
                  <div className={`flex-1 rounded-xl px-3 py-2.5 text-base font-bold transition-all ${open ? (ok ? 'bg-emerald-100/80 text-emerald-800' : 'bg-indigo-50 text-indigo-700') : 'bg-rose-500/90 text-transparent'}`}
                    aria-label={open ? undefined : '答えは隠れています。タップで表示'}>
                    {open ? (
                      <>
                        {answerText(item)}
                        {item.alt?.length > 0 && <span className="mt-0.5 block text-xs font-medium opacity-80">別名：{item.alt.join('、')}</span>}
                      </>
                    ) : 'タップして答えを表示'}
                  </div>
                  {ok && <span className="flex items-center gap-1 px-1 text-xs font-bold text-emerald-600"><CheckCircle2 className="h-4 w-4" />OK</span>}
                </div>
                {open && !ok && <p className="mt-2 animate-fade-in text-xs text-slate-500">もう1タップで「OK（習得済み）」にします</p>}
                {open && <div onClick={(e) => e.stopPropagation()}><ReviewFlags review={item.review} /></div>}
              </div>
            );
          })}
        </div>
      ) : (
        <Card list={list} idx={Math.min(idx, list.length - 1)} setIdx={setIdx} flipped={flipped} setFlipped={setFlipped} prog={prog} mastered={mastered} openNote={openNote} />
      )}
    </div>
  );
}

function Card({ list, idx, setIdx, flipped, setFlipped, prog, mastered, openNote }) {
  const { item, ch } = list[idx];
  const nids = noteIdsForItem(item, ch);
  const next = () => { setFlipped(false); setIdx((i) => (i + 1) % list.length); };
  return (
    <div className="mt-2 space-y-4">
      <div className="flex items-center justify-between px-1 text-xs font-bold text-slate-400">
        <span className="flex items-center gap-1.5"><Cat item={item} /></span>
        <span>{idx + 1} / {list.length}</span>
      </div>

      <div role="button" tabIndex={0} onClick={() => setFlipped(!flipped)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFlipped(!flipped); } }}
        className="flex min-h-[280px] cursor-pointer flex-col justify-between rounded-3xl border-2 border-indigo-100 bg-white p-6 shadow-lg transition-all active:scale-[0.99]">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-500">{flipped ? 'ANSWER' : 'QUESTION'}</span>
          {nids.length > 0 && (
            <button type="button" onClick={(e) => { e.stopPropagation(); openNote(ch.notes[nids[0]]); }} className="flex min-h-9 items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
              <Lightbulb className="h-3.5 w-3.5" />深掘り
            </button>
          )}
        </div>
        <div className="my-6 text-center">
          <p className="mb-4 text-lg font-bold leading-relaxed text-slate-800">{item.question}</p>
          {flipped ? (
            <div className="animate-fade-in rounded-2xl bg-indigo-600 px-4 py-3.5 text-xl font-extrabold text-white shadow-md">
              {answerText(item)}
              {item.alt?.length > 0 && <div className="mt-1 text-xs font-medium opacity-80">別名：{item.alt.join('、')}</div>}
            </div>
          ) : <p className="mt-6 text-sm font-semibold text-slate-400">タップして答えを表示</p>}
        </div>
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>{mastered(item.id) ? '✅ 習得済み' : prog.mark[item.id] === 'pin' ? '📌 要復習' : '未習得'}</span>
          {item.page != null && <span>p.{item.page}</span>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => { prog.pin(item.id, true); next(); }}
          className="flex items-center justify-center gap-1.5 rounded-2xl border border-amber-200 bg-amber-50 py-4 text-sm font-bold text-amber-700 transition-all active:scale-95"><Pin className="h-4 w-4" />要復習にして次へ</button>
        <button type="button" onClick={() => { prog.master(item.id, true); next(); }}
          className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-4 text-sm font-bold text-white shadow-md shadow-emerald-200 transition-all active:scale-95"><CheckCircle2 className="h-4 w-4" />OK！次へ</button>
      </div>
      <ReviewFlags review={item.review} />
      <TagChips tags={item.tags} />
    </div>
  );
}
