import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Scale, Search } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { safeWhy, firstSentence, LATER } from '../lib/leak.js';
import { useNav } from '../lib/nav.js';
import { mixedLayout } from '../lib/util.js';
import { INDEX, normKana, chapters, chapterName, chapterShort, cLabel, refTitle, subjectOf, trapViews } from '../lib/data.js';
import { AfterRow, ExplainBox, PinBtn, Prose } from './ui.jsx';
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

// 1問の状態 st：{ bad: まちがえて選んだ語, solved }。親が持つので、セットを切り替えても残る
function Prompt({ t, p, st, hint, onPick }) {
  const prog = useProgress();
  const k = p.key;
  const [shake, setShake] = useState(null);
  const bad = st?.bad ?? [];
  const solved = !!st?.solved;
  const tries = bad.length;
  const pick = (it) => {
    if (solved) return;
    const ok = it === p.answer;
    if (tries === 0) prog.answer(k, ok); // 習得は、最初に選んだ答えが正解のときだけ
    if (!ok) { setShake(it); setTimeout(() => setShake(null), 400); }
    onPick(it, ok);
  };
  const pinned = prog.mark[k] === 'pin';
  // 誤答時の要点は、ほかの分類名に触れる文を外してから、この問いの答えを伏せる
  const tip = safeWhy(p.why, p.answer, t.items).text;
  return (
    <div className="animate-fade-in rounded-2xl border border-slate-200 bg-white p-3" data-trap-prompt={p.idx}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <p className="text-base font-bold leading-relaxed text-slate-800"><Prose text={p.q} /></p>
        <PinBtn small on={pinned} onClick={() => prog.pin(k, !pinned)} />
      </div>
      <div className="flex flex-wrap gap-2">
        {t.items.map((it, j) => {
          let cls = `${TONE[j % 4].chip} active:scale-95`;
          if (bad.includes(it)) cls = 'border-slate-200 bg-slate-50 text-slate-400 line-through';
          return (
            <button key={it} type="button" disabled={bad.includes(it)} onClick={() => pick(it)}
              className={`min-h-12 rounded-xl border px-4 py-2 text-sm font-bold transition-all ${cls} ${shake === it ? 'animate-shake' : ''}`}>{it}</button>
          );
        })}
      </div>
      {tries > 0 && !solved && (
        <div className="animate-fade-in mt-2 space-y-2">
          <p className="text-sm font-bold text-rose-600"><IcNg /> 違います。もう一度選べます</p>
          {hint && tip && <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 text-sm leading-relaxed text-slate-800" data-trap-why-wrong><span className="mr-1 font-bold">対比の要点（答えは伏せています）：</span><Prose text={maskAnswer(tip, p.answer)} /></div>}
        </div>
      )}
    </div>
  );
}

// 分類の箱。解答した設問が、その分類の箱に入る。箱の中の設問をタップすると、下に全文と解説を出す
function Board({ t, stOf, hidden, shownKey, onShow }) {
  return (
    <div className={`mb-3 grid gap-2 ${t.items.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`} data-trap-board>
      {t.items.map((it, j) => (
        <div key={it} className={`min-w-0 rounded-2xl border p-1.5 ${TONE[j % 4].col}`} data-trap-box={it}>
          <div className={`break-words rounded-lg px-1.5 py-1.5 text-center text-sm font-extrabold leading-snug ${TONE[j % 4].head}`}>{it}</div>
          <ul className="mt-1.5 min-h-6 space-y-1.5">
            {t.prompts.filter((p) => p.answer === it && stOf(p).solved).map((p) => {
              const missed = stOf(p).bad.length > 0;
              return (
                <li key={p.key} className="animate-fade-in">
                  <button type="button" data-trap-placed={p.idx} aria-pressed={p.key === shownKey} onClick={() => onShow(p.key)}
                    className={`block w-full rounded-lg border bg-white p-1.5 text-left text-xs font-medium leading-snug text-slate-800 ${p.key === shownKey ? 'border-indigo-500 ring-2 ring-indigo-200' : missed ? 'border-rose-300' : 'border-slate-200'}`}>
                    <span className="break-words">
                      {missed && <span className="mr-0.5 text-rose-600"><IcNg /><span className="sr-only">最初の答えは不正解</span></span>}
                      <Prose text={firstSentence(safeWhy(p.why, p.answer, hidden).text) || LATER} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

// 解いた1問の全文と解説（同時に出すのは1問だけ）
function Detail({ p, hidden, correct = false }) {
  const why = safeWhy(p.why, p.answer, hidden);
  const gap = correct ? '' : 'mb-3';
  const prog = useProgress();
  const pinned = prog.mark[p.key] === 'pin';
  return (
    <div className={`animate-fade-in ${gap} rounded-2xl border border-indigo-200 bg-white p-3`} data-trap-detail={p.idx}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-bold leading-relaxed text-slate-800">{correct && <span className="mr-1 text-emerald-700"><IcOk /> 正解</span>}<span className="mr-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs">{p.answer}</span><Prose text={p.q} /></p>
        <PinBtn small on={pinned} onClick={() => prog.pin(p.key, !pinned)} />
      </div>
      {why.text && <ExplainBox items={[{ text: why.text }]} />}
      {why.cut && <p className="mt-1 text-xs text-slate-500" data-trap-later>{why.text ? '解説の続きは全問終了後に表示します' : LATER}</p>}
    </div>
  );
}

// 全問終了後：まとめ・注意・出典・関連を1回だけ出す（同じ出典・同じリンクは1つにまとめる）
function Summary({ t, stOf, onNext, nextLabel, onRetry }) {
  const { jump } = useNav();
  const keys = t.prompts.map((p) => p.key);
  const missedIdx = t.prompts.map((_, i) => i).filter((i) => stOf(t.prompts[i]).bad.length > 0);
  const tags = [...new Set(t.prompts.flatMap((p) => p.examTags ?? []))];
  const links = [...new Set(t.prompts.flatMap((p) => p.relatedIds ?? []))].filter((id) => INDEX.has(id));
  const ok = !missedIdx.length;
  return (
    <section className="animate-fade-in mt-5" data-trap-summary>
      <p data-trap-result={ok ? 'ok' : 'ng'} className={`rounded-xl p-3 text-center font-bold ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
        {ok ? <><IcOk /> 全問正解！</> : <><IcNg /> {t.prompts.length}問中 {t.prompts.length - missedIdx.length}問を1回で正解</>}
      </p>
      <div className="mt-3 rounded-xl border border-rose-200/80 bg-rose-50 p-3 text-sm leading-relaxed text-rose-900" data-trap-caution>
        <p><span className="mr-1 font-bold">共テひっかけ注意：</span>「{t.items.join('」「')}」の入れ替えに注意。</p>
        {!ok && <p className="mt-1">箱の中の×が付いた設問は、タップして解説を見直そう。まちがえたあとの選び直しは、習得済みに数えません。</p>}
      </div>
      {(tags.length > 0 || links.length > 0) && (
        <div className="mt-3 flex flex-wrap gap-1.5" data-trap-refs>
          {tags.map((x) => <span key={x} className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-700"><IcFlame />{x}</span>)}
          {links.map((id) => (
            <button key={id} type="button" onClick={() => jump(id)} className={`inline-flex min-h-9 items-center gap-0.5 rounded-full px-3 py-1.5 text-[11px] font-bold ${INDEX.get(id).stage === 'C' ? 'bg-indigo-600 text-white' : 'border border-indigo-200 bg-indigo-50 text-indigo-800'}`}>
              {INDEX.get(id).stage === 'C' ? <><IcFlame className="mr-1" />{cLabel(INDEX.get(id).item)}</> : refTitle(id)}<ChevronRight className="h-3 w-3" />
            </button>
          ))}
        </div>
      )}
      <AfterRow keys={keys} missed={missedIdx.map((i) => keys[i])} onNext={onNext} nextLabel={nextLabel} nextProps={{ 'data-trap-next': true }} onRetry={onRetry} retryProps={{ 'data-trap-retry': true }} />
    </section>
  );
}

const SUBJECT_ORDER = ['公共', '政治', '経済'];

// ひっかけ対比：分野 → 章 の2段で絞り込む。
//   「全部」の章では、複数の章に同じペアがあるときは1件にまとめて（属する章をバッジで併記）、重複して並べない。
//   章を選んだときは、その章のセットをそのまま出す。数えているもの：セット＝用語の組、設問＝その中の問い
export default function Trap({ setId, onPick, tf, setTf, origin, onBack, focus = null, local = false }) {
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
  const view = target ?? views[0];
  // 表示順はセットを開いた時点で固定する（解答中は変えない）。開き直し・解き直しで引き直す
  const [round, setRound] = useState(0);
  const layoutKey = view ? `${view.id}|${view.prompts.map((p) => p.key).join()}|${focus ?? ''}|${round}` : '';
  const t = useMemo(() => view && { ...view, ...mixedLayout(view.items, view.prompts, (p) => p.answer, (p) => p.q === focus) }, [layoutKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [search, setSearch] = useState(''); // セット選択の検索（用語・設問の文）
  const [answers, setAnswers] = useState({}); // 設問の答え方は、セットを切り替えても残す（この画面を開いている間）
  const [listOpen, setListOpen] = useState(false); // セット一覧はふだん畳んでおく
  const [picked, setPicked] = useState(null); // 解説を出す設問 { key, at: 'list'＝答えた位置 / 'board'＝箱の下 }
  const [hintKey, setHintKey] = useState(null); // 「対比の要点」は、最後にまちがえた1問にだけ出す
  // 箱が伸びたり前の解説が閉じたりしても、いま答えた設問が画面上で動かないようにする
  const anchor = useRef(null);
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (a?.el.isConnected) window.scrollBy(0, a.el.getBoundingClientRect().top - a.top);
  });
  if (!t) return <p className="py-16 text-center text-slate-500">ひっかけ対比のデータがありません。</p>;
  const stOf = (p) => answers[p.key] ?? { bad: [], solved: false };
  const pickAnswer = (p, it, ok) => {
    const el = document.querySelector(`[data-trap-slot="${p.key}"]`);
    if (el) anchor.current = { el, top: el.getBoundingClientRect().top };
    setListOpen(false); // 解き始めたら一覧は隠す
    if (ok) setPicked({ key: p.key, at: 'list' });
    else setHintKey(p.key);
    setAnswers((m) => { const s = m[p.key] ?? { bad: [], solved: false }; return { ...m, [p.key]: ok ? { ...s, solved: true } : { ...s, bad: [...s.bad, it] } }; });
  };
  const retrySet = () => { setAnswers((m) => { const n = { ...m }; for (const p of t.prompts) delete n[p.key]; return n; }); setPicked(null); setRound((r) => r + 1); window.scrollTo?.({ top: 0, behavior: 'auto' }); };
  const idx = views.indexOf(view);
  const openSet = (id) => { onPick(id); setListOpen(false); setSearch(''); window.scrollTo?.({ top: 0, behavior: 'auto' }); };
  const rest = t.prompts.filter((p) => !stOf(p).solved);
  const solvedList = t.prompts.filter((p) => stOf(p).solved);
  const inList = picked?.at === 'list' && solvedList.some((p) => p.key === picked.key) ? picked.key : null;
  const shown = inList ? null : solvedList.find((p) => p.key === picked?.key) ?? solvedList.at(-1);
  const allSolved = !rest.length;
  const hidden = [...new Set(rest.map((p) => p.answer))]; // まだ解いていない問いの答え
  const isLast = idx === views.length - 1;

  const sk = normKana(search);
  const hit = (x) => !sk || x.items.some((it) => normKana(it).includes(sk)) || x.prompts.some((p) => normKana(p.q).includes(sk) || normKana(p.answer).includes(sk));
  const shownViews = views.filter(hit);
  // 章の見出しは、章ごとに1回だけ
  const groups = [];
  for (const x of shownViews) {
    const label = x.chs.map((c) => chapterShort(c, local)).join('・');
    let g = groups.find((y) => y.label === label);
    if (!g) groups.push(g = { label, list: [] });
    g.list.push(x);
  }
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
      <h2 className="mb-2 flex items-center gap-1.5 text-lg font-extrabold text-slate-900"><Scale className="h-5 w-5 text-indigo-600" />ひっかけ対比
        <span className="ml-auto text-xs font-bold text-slate-400" data-trap-position>セット {idx + 1}／{views.length}</span></h2>
      <button type="button" data-trap-list-toggle aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}
        className="mb-2 flex min-h-11 w-full items-center gap-2 rounded-xl bg-white px-3 text-left text-sm font-bold text-indigo-700 ring-1 ring-slate-200 active:bg-indigo-50">
        <Search size={16} className="shrink-0 text-slate-400" />
        <span className="min-w-0 flex-1">{listOpen ? 'セット一覧を閉じる' : 'ほかのセットを探す'}</span>
        <ChevronRight className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${listOpen ? 'rotate-90' : ''}`} aria-hidden />
      </button>
      {listOpen && (
        <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 p-2" data-trap-list>
          <div className="px-2">
            {!themed && (
            <div className="no-scrollbar -mx-2 mb-1.5 flex gap-1.5 overflow-x-auto px-2 pb-1" role="radiogroup" aria-label="分野で絞り込み">
              {chip(tf.subject === '全部', () => pickSubject('全部'), '全部', count('全部'), 'radio')}
              {subjects.map((x) => <React.Fragment key={x}>{chip(tf.subject === x, () => pickSubject(x), x, count(x), 'radio')}</React.Fragment>)}
            </div>
            )}
            {!themed && chapterList.length > 1 && (
              <div className="no-scrollbar -mx-2 mb-2 flex gap-1.5 overflow-x-auto px-2 pb-1" role="radiogroup" aria-label="章で絞り込み">
                {chip(tf.chapter === 'all', () => pickChapter('all'), tf.subject === '全部' ? '全章' : `${tf.subject}の全章`, trapViews({ chapterIds: chapterList.map((c) => c.chapterId), merge: true }).length, 'radio')}
                {chapterList.map((c) => <React.Fragment key={c.chapterId}>{chip(tf.chapter === c.chapterId, () => pickChapter(c.chapterId), chapterShort(c, local), (c.trapSets ?? []).length, 'radio')}</React.Fragment>)}
              </div>
            )}
          </div>
          <label className="mb-2 flex h-11 items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-slate-200">
            <Search size={16} className="text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} data-trap-search placeholder="セットを検索（例：ロック、ろーれんつ、抵抗権）" className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none" />
            {search && <span className="shrink-0 text-xs font-bold text-slate-400">{shownViews.length}件</span>}
          </label>
          {shownViews.length === 0 ? (
            <p className="rounded-xl bg-white p-6 text-center text-sm font-bold text-slate-500" data-trap-none>「{search}」に該当するセットはありません。<span className="mt-1 block text-xs font-medium text-slate-400">別のことばで検索するか、分野・章の絞り込みを変えてください。</span></p>
          ) : (
            <div className="max-h-[55vh] overflow-y-auto">
              {groups.map((g) => (
                <div key={g.label} className="mb-2">
                  <p className="px-1 py-1 text-[11px] font-extrabold text-emerald-700">{g.label}</p>
                  <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
                    {g.list.map((x) => (
                      <li key={x.id}>
                        <button type="button" data-trap-set={x.id} aria-current={x.id === t.id} onClick={() => openSet(x.id)}
                          className={`flex min-h-11 w-full items-center gap-2 px-3 py-2 text-left text-sm font-bold leading-snug ${x.id === t.id ? 'bg-indigo-50 text-indigo-800' : 'text-slate-700 active:bg-slate-50'}`}>
                          <span className="min-w-0 flex-1">{x.items.join('／')}</span>
                          {x.prompts.every((p) => answers[p.key]?.solved) && <span className="shrink-0 text-emerald-600" aria-label="解き終わり">✓</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <p className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs" data-trap-chapter={t.chs.map((c) => c.chapterId).join(',')}>
        {t.chs.map((c) => (
          <span key={c.chapterId} className="inline-flex min-w-0 items-center gap-1">
            <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-700">{chapterShort(c, local)}</span>
            <span className="truncate text-slate-500">{chapterName(c, local).replace(chapterShort(c, local), '').trim()}</span>
          </span>
        ))}
      </p>
      <p className="mb-2 px-0.5 text-xs text-slate-500">どの問いからでも、当てはまる分類をタップ。解いた問いは箱に入ります。</p>
      <Board t={t} stOf={stOf} hidden={hidden} shownKey={inList ?? shown?.key} onShow={(key) => setPicked({ key, at: 'board' })} />
      {shown && <Detail p={shown} hidden={hidden} />}
      {!allSolved && <p className="mb-1.5 px-0.5 text-xs font-bold text-slate-500" data-trap-rest>残り{rest.length}問</p>}
      <div className="space-y-2">
        {t.prompts.map((p) => {
          if (stOf(p).solved && p.key !== inList) return null;
          return (
            <div key={p.key} data-trap-slot={p.key}>
              {p.key === inList ? <Detail p={p} hidden={hidden} correct /> : <Prompt t={t} p={p} st={answers[p.key]} hint={p.key === hintKey} onPick={(it, ok) => pickAnswer(p, it, ok)} />}
            </div>
          );
        })}
      </div>
      {allSolved && <Summary t={t} stOf={stOf} onRetry={retrySet}
        onNext={() => (isLast ? (setListOpen(true), window.scrollTo?.({ top: 0, behavior: 'auto' })) : openSet(views[idx + 1].id))}
        nextLabel={isLast ? 'セット一覧へ' : '次のセット'} />}
    </div>
  );
}
