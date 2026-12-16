import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Scale, Search } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { INDEX, normKana, chapters, chapterName, chapterShort, cLabel, refTitle, subjectOf, trapViews } from '../lib/data.js';
import { Pills, PinBtn, Prose } from './ui.jsx';
import { IcFlame, IcNg, IcOk } from './icons.jsx';

// ひっかけ対比：2〜4つの用語・考え方を並べ、設問ごとに「どちらの話か」をタップで確かめる
const TONE = [
  { chip: 'border-indigo-300 bg-indigo-50 text-indigo-800', head: 'bg-indigo-600 text-white', col: 'border-indigo-200 bg-indigo-50/60' },
  { chip: 'border-rose-300 bg-rose-50 text-rose-800', head: 'bg-rose-600 text-white', col: 'border-rose-200 bg-rose-50/60' },
  { chip: 'border-emerald-300 bg-emerald-50 text-emerald-800', head: 'bg-emerald-600 text-white', col: 'border-emerald-200 bg-emerald-50/60' },
  { chip: 'border-amber-300 bg-amber-50 text-amber-900', head: 'bg-amber-500 text-white', col: 'border-amber-200 bg-amber-50/60' },
];

// 答えの語（括弧の中の別表記・「／」「・」で区切った名前も）を「○○」に伏せる。正解したあとに全文を出す
const maskAnswer = (text, answer) => {
  const toks = new Set([answer, ...String(answer).split(/[（）()／/・]/)].map((x) => x.trim()).filter((x) => x.length >= 2));
  let out = String(text ?? '');
  for (const x of [...toks].sort((a, b) => b.length - a.length)) out = out.split(x).join('○○');
  return out;
};

function Prompt({ t, p, i, tone, onSolved, onRetry, solved }) {
  const prog = useProgress();
  const { jump } = useNav();
  const k = p.key;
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
    <div className="border-b border-slate-200 pb-5 last:border-b-0">
      <div className="mb-3 flex items-start justify-between gap-2">
        <p className="text-base font-bold leading-relaxed text-slate-800"><span className="mr-1 text-indigo-600">Q{i + 1}</span><Prose text={p.q} /></p>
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
      {tries > 0 && !solved && (
        <div className="animate-fade-in mt-2 space-y-2">
          <p className="text-sm font-bold text-rose-600"><IcNg /> 違います。もう一度選べます</p>
          {p.why && <div className="rounded-xl border border-rose-200/80 bg-rose-50 p-3 text-sm leading-relaxed text-rose-900" data-trap-why-wrong><span className="mr-1 font-bold">対比の要点（答えは伏せています）：</span><Prose text={maskAnswer(p.why, p.answer)} /></div>}
        </div>
      )}
      {solved && (
        <div className="animate-fade-in mt-3 space-y-2">
          <p className="text-sm font-bold text-emerald-700"><IcOk /> 正解：{p.answer}</p>
          {tries > 0 && <button type="button" data-trap-retry onClick={() => { setBad([]); setTries(0); onRetry(); }} className="min-h-10 rounded-xl border border-indigo-200 bg-white px-3 text-xs font-bold text-indigo-700 active:bg-indigo-50">解き直す（正解すると習得済みに数えます）</button>}
          <div className="rounded-xl border border-rose-200/80 bg-rose-50 p-3 text-sm leading-relaxed text-rose-900"><span className="mr-1 font-bold">共テひっかけ注意：</span><Prose text={p.why} /></div>
          <div className="flex flex-wrap gap-1.5">
            {(p.examTags ?? []).map((x) => <span key={x} className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-700"><IcFlame />{x}</span>)}
            {(p.relatedIds ?? []).filter((id) => INDEX.has(id)).map((id) => (
              <button key={id} type="button" onClick={() => jump(id)} className={`inline-flex min-h-9 items-center gap-0.5 rounded-full px-3 py-1.5 text-[11px] font-bold ${INDEX.get(id).stage === 'C' ? 'bg-indigo-600 text-white' : 'border border-indigo-200 bg-indigo-50 text-indigo-800'}`}>
                {INDEX.get(id).stage === 'C' ? <><IcFlame className="mr-1" />{cLabel(INDEX.get(id).item)}</> : refTitle(id)}<ChevronRight className="h-3 w-3" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

const SUBJECT_ORDER = ['公共', '政治', '経済'];

// ひっかけ対比：分野 → 章 の2段で絞り込む。
//   「全部」の章では、複数の章に同じペアがあるときは1件にまとめて（属する章をバッジで併記）、重複して並べない。
//   章を選んだときは、その章のセットをそのまま出す。数えているもの：セット＝用語の組、設問＝その中の問い
export default function Trap({ setId, onPick, tf, setTf, origin, onBack, local = false }) {
  const subjects = useMemo(() => {
    const present = new Set(chapters.filter((c) => (c.trapSets ?? []).length).map(subjectOf));
    return SUBJECT_ORDER.filter((x) => present.has(x));
  }, []);
  const chapterList = useMemo(
    () => chapters.filter((c) => (c.trapSets ?? []).length && (tf.subject === '全部' || subjectOf(c) === tf.subject)).sort((a, b) => a.order - b.order),
    [tf.subject]);
  const chapterIds = tf.chapter !== 'all' ? [tf.chapter] : tf.subject === '全部' ? undefined : chapterList.map((c) => c.chapterId);
  // 2027直前予想：tf.trapIds があるときは、そのテーマの対比セットだけを出す（null のときは従来どおり）
  const themed = !!tf.trapIds;
  const views = useMemo(() => (themed ? trapViews({ trapIds: tf.trapIds, merge: true }) : trapViews({ chapterIds, merge: tf.chapter === 'all' })), [tf.subject, tf.chapter, tf.trapIds]);
  const target = views.find((v) => v.origIds.includes(setId));
  // 知識シートなどから、いまの絞り込みに入っていないセットへ飛んできたら、絞り込みを「全部」に戻す
  const outOfFilter = !themed && !target && !!trapViews({ merge: false }).find((v) => v.id === setId);
  useEffect(() => { if (outOfFilter) setTf({ subject: '全部', chapter: 'all' }); }, [outOfFilter]);
  const t = target ?? views[0];
  const [search, setSearch] = useState(''); // セット選択の検索（用語・設問の文）
  const [solvedMap, setSolvedMap] = useState({}); // 解いた設問は、セットを切り替えても残す（この画面を開いている間）
  if (!t) return <p className="py-16 text-center text-slate-500">ひっかけ対比のデータがありません。</p>;
  const solved = (p) => !!solvedMap[p.key];
  const mark = (p) => setSolvedMap((m) => ({ ...m, [p.key]: true }));
  const idx = views.indexOf(t);

  const sk = normKana(search);
  const hit = (x) => !sk || x.items.some((it) => normKana(it).includes(sk)) || x.prompts.some((p) => normKana(p.q).includes(sk) || normKana(p.answer).includes(sk));
  const shownViews = views.filter((x) => x.id === t.id || hit(x)); // 選んでいるセットは、検索に合わなくても残す
  const hitN = views.filter(hit).length;
  const none = !!sk && hitN === 0;
  const pills = shownViews.map((x) => ({
    id: x.id, label: x.items.slice(0, 2).join('／'), sub: x.chs.map((c) => chapterShort(c, local)).join('・'),
    done: x.prompts.every((p) => solvedMap[p.key]),
  }));
  const pickSubject = (sub) => {
    setTf({ subject: sub, chapter: 'all' });
    const first = trapViews({ chapterIds: sub === '全部' ? undefined : chapters.filter((c) => subjectOf(c) === sub).map((c) => c.chapterId), merge: true })[0];
    if (first) onPick(first.id);
  };
  const pickChapter = (c) => {
    setTf({ ...tf, chapter: c });
    const first = trapViews({ chapterIds: c === 'all' ? chapterList.map((x) => x.chapterId) : [c], merge: c === 'all' })[0];
    if (first) onPick(first.id);
  };
  const count = (sub) => trapViews({ chapterIds: sub === '全部' ? undefined : chapters.filter((c) => subjectOf(c) === sub).map((c) => c.chapterId), merge: true }).length;
  const chip = (on, onClick, label, n, role) => (
    <button type="button" role={role} aria-checked={on} onClick={onClick}
      className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-bold ${on ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>
      {on && '✓ '}{label}<span className={`ml-1 text-xs font-medium ${on ? 'text-indigo-200' : 'text-slate-400'}`}>{n}</span>
    </button>
  );
  const nQ = t.prompts.length;
  return (
    <div className="pb-10">
      {origin && (
        <button type="button" onClick={onBack} data-trap-back className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-indigo-700 ring-1 ring-slate-200 active:bg-indigo-50">
          <ChevronLeft className="h-4 w-4" />{origin.label}
        </button>
      )}
      {themed && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2" data-trap-themed>
          <span className="min-w-0 text-sm font-bold text-violet-900">{tf.label}のひっかけ対比（{views.length}セット）</span>
          <button type="button" data-trap-all onClick={() => { setTf({ subject: '全部', chapter: 'all' }); const first = trapViews({ merge: true })[0]; if (first) onPick(first.id); }} className="min-h-9 shrink-0 rounded-lg bg-white px-3 text-xs font-bold text-violet-700 ring-1 ring-violet-200 active:bg-violet-100">全セットを見る</button>
        </div>
      )}
      {!themed && (
      <div className="no-scrollbar -mx-4 mb-1.5 flex gap-1.5 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="分野で絞り込み">
        {chip(tf.subject === '全部', () => pickSubject('全部'), '全部', count('全部'), 'radio')}
        {subjects.map((x) => <React.Fragment key={x}>{chip(tf.subject === x, () => pickSubject(x), x, count(x), 'radio')}</React.Fragment>)}
      </div>
      )}
      {!themed && chapterList.length > 1 && (
        <div className="no-scrollbar -mx-4 mb-2 flex gap-1.5 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="章で絞り込み">
          {chip(tf.chapter === 'all', () => pickChapter('all'), tf.subject === '全部' ? '全章' : `${tf.subject}の全章`, trapViews({ chapterIds: chapterList.map((c) => c.chapterId), merge: true }).length, 'radio')}
          {chapterList.map((c) => <React.Fragment key={c.chapterId}>{chip(tf.chapter === c.chapterId, () => pickChapter(c.chapterId), chapterShort(c, local), (c.trapSets ?? []).length, 'radio')}</React.Fragment>)}
        </div>
      )}
      <label className="mb-2 flex h-11 items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-slate-200">
        <Search size={16} className="text-slate-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} data-trap-search placeholder="セットを検索（例：ロック、ろーれんつ、抵抗権）" className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none" />
        {search && <span className="shrink-0 text-xs font-bold text-slate-400">{hitN}件</span>}
      </label>
      {none ? (
        <p className="rounded-2xl bg-white p-8 text-center text-sm font-bold text-slate-500 ring-1 ring-slate-200" data-trap-none>「{search}」に該当するセットはありません。<span className="mt-1 block text-xs font-medium text-slate-400">別のことばで検索するか、分野・章の絞り込みを変えてください。</span></p>
      ) : (<>
      <Pills items={pills} activeId={t.id} onPick={onPick} />
      <h2 className="mb-1 flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><Scale className="h-5 w-5 text-indigo-600" />ひっかけ対比
        <span className="ml-auto text-xs font-bold text-slate-400" data-trap-position>セット {idx + 1}／{views.length}</span></h2>
      <p className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs" data-trap-chapter={t.chs.map((c) => c.chapterId).join(',')}>
        {t.chs.map((c) => (
          <span key={c.chapterId} className="inline-flex min-w-0 items-center gap-1">
            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">{chapterShort(c, local)}</span>
            <span className="truncate text-slate-500">{chapterName(c, local).replace(chapterShort(c, local), '').trim()}</span>
          </span>
        ))}
      </p>
      <p className="mb-3 px-0.5 text-xs text-slate-500">設問ごとに「どちらの話か」をタップ。正解すると、下の対比ボードの該当する列に入ります。（このセットの設問：{nQ}問）</p>

      <div className="mb-4 grid grid-cols-2 gap-2">
        {t.items.map((it, j) => {
          const got = t.prompts.filter((p) => p.answer === it && solved(p));
          return (
            <div key={it} className={`min-h-24 rounded-2xl border p-2.5 ${TONE[j % 4].col}`}>
              <div className={`mb-2 rounded-lg px-2 py-1.5 text-center text-sm font-extrabold ${TONE[j % 4].head}`}>{it}</div>
              {got.length === 0 && <p className="px-1 text-center text-[11px] text-slate-400">まだ空です</p>}
              {got.map((p) => <p key={p.key} className="animate-fade-in mb-1.5 rounded-lg bg-white/90 p-2 text-xs leading-relaxed text-slate-700 shadow-sm"><Prose text={p.why} /></p>)}
            </div>
          );
        })}
      </div>

      <div className="space-y-5">
        {t.prompts.map((p, i) => <Prompt key={p.key} t={t} p={p} i={i} tone={i} solved={solved(p)} onSolved={() => mark(p)} onRetry={() => setSolvedMap((m) => ({ ...m, [p.key]: false }))} />)}
      </div>
      </>)}
    </div>
  );
}
