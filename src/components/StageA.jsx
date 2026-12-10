import { useState } from 'react';
import { Check, Pin, Lightbulb, RotateCcw } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { noteIdsFor, useLongPress } from '../lib/util.js';
import { Empty, Shell, TagChips, Thumb, thumbBtn, ReviewFlags } from './Shell.jsx';

export default function StageA({ list }) {
  const prog = useProgress();
  const { openNote, back } = useNav();
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const cur = list[i];

  const step = (d) => { setShown(false); setI((x) => Math.min(list.length, Math.max(0, x + d))); };
  const judge = (m) => { prog.setMark(cur.item.id, m); step(1); };
  const press = useLongPress(
    () => (shown ? judge('ok') : setShown(true)),
    () => shown && judge('pin')
  );

  if (!list.length) return <Empty />;
  if (!cur) {
    const weak = list.filter((e) => prog.mark[e.item.id] === 'pin').length;
    return (
      <Shell title="STAGE A 用語チェック" pos={list.length} total={list.length}>
        <div className="mt-8 rounded-2xl bg-white p-6 text-center ring-1 ring-slate-200">
          <p className="text-2xl font-bold">おつかれさま！</p>
          <p className="mt-2 text-slate-600">全{list.length}問のうち、要復習ピンは {weak} 問です。</p>
          <button type="button" onClick={() => { setI(0); setShown(false); }} className="mt-5 inline-flex h-12 items-center gap-2 rounded-xl bg-indigo-600 px-6 font-bold text-white"><RotateCcw size={18} />もう一周</button>
          <button type="button" onClick={back} className="mt-3 block h-12 w-full rounded-xl text-slate-600 ring-1 ring-slate-200">ホームへ戻る</button>
        </div>
      </Shell>
    );
  }

  const { item, ch } = cur;
  const ids = noteIdsFor(item, ch.notes);
  const m = prog.mark[item.id];
  return (
    <Shell title="STAGE A 用語チェック" pos={i + 1} total={list.length} onPrev={() => step(-1)} onNext={() => step(1)}>
      <div className="mb-2 text-xs text-slate-500">{item.sectionTitle}{item.no != null && `　No.${item.no}`}{item.page != null && `　p.${item.page}`}</div>
      <div {...press} role="button" tabIndex={0} aria-label={shown ? '答えを表示中。タップでOK、長押しで要復習' : 'タップで答えを表示'}
        className="flex min-h-72 cursor-pointer select-none flex-col justify-between rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200 active:bg-slate-50"
        style={{ WebkitTouchCallout: 'none', touchAction: 'manipulation' }}>
        <p className="text-lg font-bold leading-relaxed">{item.question}</p>
        <div className="mt-6">
          {shown ? (
            <div className="rounded-2xl bg-indigo-50 p-4">
              <div className="text-xs font-bold text-indigo-600">答え{item.anyOf ? '（どれか一つでOK）' : ''}</div>
              <div className="mt-1 text-2xl font-bold text-indigo-900">{item.answer ?? '（解答なし・紙面で確認）'}</div>
              {item.alt?.length > 0 && <div className="mt-2 text-sm text-indigo-800">別名・別の言い方：{item.alt.join('、')}</div>}
              <div className="mt-3 text-xs text-slate-500">タップ＝OK／長押し＝要復習</div>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-slate-300 p-4 text-center text-slate-500">タップで答えを表示</div>
          )}
        </div>
      </div>
      {m && <p className="mt-2 text-sm text-slate-600">{m === 'pin' ? '📌 要復習にしています' : '✓ OKにしています'}</p>}
      {ids.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {ids.map((id) => (
            <button key={id} type="button" onClick={() => openNote(ch.notes[id])} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-amber-50 px-4 text-sm font-bold text-amber-800 active:bg-amber-100"><Lightbulb size={16} />{ch.notes[id].title}</button>
          ))}
        </div>
      )}
      <ReviewFlags review={item.review} />
      <TagChips tags={item.tags} />
      <Thumb>
        {shown ? (
          <>
            <button type="button" onClick={() => judge('pin')} className={`${thumbBtn} flex items-center gap-1.5 bg-yellow-300 text-yellow-950`}><Pin size={18} />要復習</button>
            <button type="button" onClick={() => judge('ok')} className={`${thumbBtn} flex items-center gap-1.5 bg-emerald-600 text-white`}><Check size={18} />OK</button>
          </>
        ) : (
          <button type="button" onClick={() => setShown(true)} className={`${thumbBtn} bg-indigo-600 text-white`}>答えを見る</button>
        )}
      </Thumb>
    </Shell>
  );
}
