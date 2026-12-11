import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Scale } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { INDEX, cLabel, chapterShort, refTitle, traps } from '../lib/data.js';
import { Pills, PinBtn } from './ui.jsx';

// ひっかけ対比：2〜4つの用語・考え方を並べ、設問ごとに「どちらの話か」をタップで確かめる
const TONE = [
  { chip: 'border-indigo-300 bg-indigo-50 text-indigo-800', head: 'bg-indigo-600 text-white', col: 'border-indigo-200 bg-indigo-50/60' },
  { chip: 'border-rose-300 bg-rose-50 text-rose-800', head: 'bg-rose-600 text-white', col: 'border-rose-200 bg-rose-50/60' },
  { chip: 'border-emerald-300 bg-emerald-50 text-emerald-800', head: 'bg-emerald-600 text-white', col: 'border-emerald-200 bg-emerald-50/60' },
  { chip: 'border-amber-300 bg-amber-50 text-amber-900', head: 'bg-amber-500 text-white', col: 'border-amber-200 bg-amber-50/60' },
];

function Prompt({ t, p, i, tone, onSolved, solved }) {
  const prog = useProgress();
  const { jump } = useNav();
  const k = `trap:${t.id}#${i}`;
  const [bad, setBad] = useState([]);
  const [shake, setShake] = useState(null);
  const [tries, setTries] = useState(0);
  const pick = (it) => {
    if (solved) return;
    if (it === p.answer) { if (tries === 0) prog.answer(k, true); onSolved(i); }
    else { if (tries === 0) prog.answer(k, false); setTries(tries + 1); setBad([...bad, it]); setShake(it); setTimeout(() => setShake(null), 400); }
  };
  const pinned = prog.mark[k] === 'pin';
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-start justify-between gap-2">
        <p className="text-base font-bold leading-relaxed text-slate-800"><span className="mr-1 text-indigo-600">Q{i + 1}</span>{p.q}</p>
        <PinBtn small on={pinned} onClick={() => prog.pin(k, !pinned)} />
      </div>
      <div className="flex flex-wrap gap-2">
        {t.items.map((it, j) => {
          const isAns = it === p.answer;
          let cls = `${TONE[j % 4].chip} active:scale-95`;
          if (solved && isAns) cls = 'border-emerald-500 bg-emerald-600 text-white';
          else if (solved || bad.includes(it)) cls = 'border-slate-200 bg-slate-50 text-slate-400 line-through';
          return (
            <button key={it} type="button" disabled={solved || bad.includes(it)} onClick={() => pick(it)}
              className={`min-h-12 rounded-xl border px-4 py-2 text-sm font-bold transition-all ${cls} ${shake === it ? 'animate-shake' : ''}`}>{it}</button>
          );
        })}
      </div>
      {tries > 0 && !solved && <p className="mt-2 text-sm font-bold text-rose-600">❌ 違います。もう一度選べます</p>}
      {solved && (
        <div className="animate-fade-in mt-3 space-y-2">
          <p className="text-sm font-bold text-emerald-700">⭕ 正解：{p.answer}</p>
          <div className="rounded-xl border border-rose-200/80 bg-rose-50 p-3 text-sm leading-relaxed text-rose-900"><span className="mr-1 font-bold">共テひっかけ注意：</span>{p.why}</div>
          <div className="flex flex-wrap gap-1.5">
            {(p.examTags ?? []).map((x) => <span key={x} className="rounded-full bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-700">🔥 {x}</span>)}
            {(p.relatedIds ?? []).filter((id) => INDEX.has(id)).map((id) => (
              <button key={id} type="button" onClick={() => jump(id)} className={`inline-flex min-h-9 items-center gap-0.5 rounded-full px-3 py-1.5 text-[11px] font-bold ${INDEX.get(id).stage === 'C' ? 'bg-indigo-600 text-white' : 'border border-indigo-200 bg-indigo-50 text-indigo-800'}`}>
                {INDEX.get(id).stage === 'C' ? `🔥 ${cLabel(INDEX.get(id).item)}` : refTitle(id)}<ChevronRight className="h-3 w-3" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Trap({ setId, onPick }) {
  // 章の絞り込み：'all' か chapterId。対比を持つ章を、章の並び順にデータから自動で出す
  const [filter, setFilter] = useState('all');
  const chapterList = useMemo(() => {
    const m = new Map();
    for (const t of traps) {
      const r = m.get(t.ch.chapterId) ?? { ch: t.ch, n: 0 };
      r.n++;
      m.set(t.ch.chapterId, r);
    }
    return [...m.values()].sort((a, b) => a.ch.order - b.ch.order);
  }, []);
  const target = traps.find((x) => x.id === setId) ?? traps[0];
  // 知識シートなどから、いまの絞り込みに入っていない章の対比へ飛んできたら、絞り込みを「全部」に戻す
  const outOfFilter = !!target && filter !== 'all' && target.ch.chapterId !== filter;
  useEffect(() => { if (outOfFilter) setFilter('all'); }, [outOfFilter]);
  const shown = filter === 'all' || outOfFilter ? traps : traps.filter((x) => x.ch.chapterId === filter);
  const t = shown.find((x) => x.id === setId) ?? shown[0];
  // 解いた設問は、セットを切り替えても残す（この画面を開いている間）
  const [solvedMap, setSolvedMap] = useState({});
  if (!t) return <p className="py-16 text-center text-slate-500">ひっかけ対比のデータがありません。</p>;
  const solved = solvedMap[t.id] ?? {};
  const mark = (i) => setSolvedMap((m) => ({ ...m, [t.id]: { ...(m[t.id] ?? {}), [i]: true } }));
  const multi = chapterList.length > 1;
  const pills = shown.map((x) => ({ id: x.id, label: `${multi && filter === 'all' ? `${chapterShort(x.ch)} ` : ''}${x.items.slice(0, 2).join('／')}`, done: x.prompts.every((_, i) => solvedMap[x.id]?.[i]) }));
  const pickFilter = (f) => {
    setFilter(f);
    const first = traps.find((x) => f === 'all' || x.ch.chapterId === f);
    if (first && !(f === 'all' || t.ch.chapterId === f)) onPick(first.id);
  };
  const chips = [{ id: 'all', label: '全部', n: traps.length }, ...chapterList.map((r) => ({ id: r.ch.chapterId, label: chapterShort(r.ch), n: r.n }))];
  const active = outOfFilter ? 'all' : filter;
  return (
    <div className="pb-10">
      <div className="no-scrollbar -mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="章で絞り込み">
        {chips.map((c) => (
          <button key={c.id} type="button" role="radio" aria-checked={active === c.id} onClick={() => pickFilter(c.id)}
            className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-bold ${active === c.id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>
            {active === c.id && '✓ '}{c.label}<span className={`ml-1 text-xs font-medium ${active === c.id ? 'text-indigo-200' : 'text-slate-400'}`}>{c.n}</span>
          </button>
        ))}
      </div>
      <Pills items={pills} activeId={t.id} onPick={onPick} />
      <h2 className="mb-1 flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><Scale className="h-5 w-5 text-indigo-600" />ひっかけ対比</h2>
      <p className="mb-1.5 flex min-w-0 items-center gap-1.5 text-xs" data-trap-chapter={t.ch.chapterId}>
        <span className="shrink-0 rounded-full bg-slate-200 px-2 py-0.5 font-bold text-slate-700">{chapterShort(t.ch)}</span>
        <span className="truncate text-slate-500">{t.ch.title.replace(chapterShort(t.ch), '').trim() || t.ch.title}</span>
      </p>
      <p className="mb-3 px-0.5 text-xs text-slate-500">設問ごとに「どちらの話か」をタップ。正解すると、下の対比ボードの該当する列に入ります。</p>

      <div className={`mb-4 grid gap-2 ${t.items.length > 2 ? 'grid-cols-2' : 'grid-cols-2'}`}>
        {t.items.map((it, j) => {
          const got = t.prompts.map((p, i) => ({ p, i })).filter(({ p, i }) => p.answer === it && solved[i]);
          return (
            <div key={it} className={`min-h-24 rounded-2xl border p-2.5 ${TONE[j % 4].col}`}>
              <div className={`mb-2 rounded-lg px-2 py-1.5 text-center text-sm font-extrabold ${TONE[j % 4].head}`}>{it}</div>
              {got.length === 0 && <p className="px-1 text-center text-[11px] text-slate-400">まだ空です</p>}
              {got.map(({ p, i }) => <p key={i} className="animate-fade-in mb-1.5 rounded-lg bg-white/90 p-2 text-xs leading-relaxed text-slate-700 shadow-sm">{p.why}</p>)}
            </div>
          );
        })}
      </div>

      <div className="space-y-3">
        {t.prompts.map((p, i) => <Prompt key={`${t.id}-${i}`} t={t} p={p} i={i} tone={i} solved={!!solved[i]} onSolved={mark} />)}
      </div>
    </div>
  );
}
