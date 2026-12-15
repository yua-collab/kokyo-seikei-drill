import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ProgressProvider, useProgress } from './lib/store.jsx';
import { NavCtx } from './lib/nav.js';
import {
  FILTERS, INDEX, STAGE_IDS, UNIT_NAME, buildLists, chapterName, chapters, entries, isMastered, resolveList, tally,
  traps, trapTally, trapViews, weakCount,
} from './lib/data.js';
import { loadPosition, savePosition } from './lib/position.js';
import { shuffled } from './lib/util.js';
import Header from './components/Header.jsx';
import Home, { TagPage } from './components/Home.jsx';
import Review from './components/Review.jsx';
import Sheet from './components/Sheet.jsx';
import StageA from './components/StageA.jsx';
import StageB, { resetSavedB } from './components/StageB.jsx';
import { clearCAns } from './lib/cstore.js';
import StageC from './components/StageC.jsx';
import Trap from './components/Trap.jsx';

const toTop = () => window.scrollTo?.({ top: 0, behavior: 'auto' });
const isWeakItem = (stage, item, prog) => {
  const keys = stage === 'B' ? [] : [item.id];
  if (stage === 'B') {
    for (const k of new Set([...Object.keys(prog.mark), ...Object.keys(prog.wrong)])) if (k.startsWith(`${item.id}#`)) keys.push(k);
  }
  return keys.some((k) => prog.mark[k] === 'pin' || prog.wrong[k]);
};

function Main() {
  const prog = useProgress();
  const initial = useMemo(() => loadPosition((id, s) => { const r = INDEX.get(id); return !!r && (!s || r.stage === s); }), []);
  // view: 'home'（最初に開いたときはここ）| 'work'（STAGE A/B/C）| 'tag' | 'trap' | 'review'
  const [view, setView] = useState('home');
  const [homeFilter, setHomeFilter] = useState('all'); // ホームの絞り込み（戻っても保つ）
  const [openSubject, setOpenSubject] = useState(null); // ホームで開いている分野（ホームを出入りしても保つ）
  const [tag, setTag] = useState(null);
  const [trapId, setTrapId] = useState(traps[0]?.id);
  const [tf, setTf] = useState({ subject: '全部', chapter: 'all' });
  const [trapOrigin, setTrapOrigin] = useState(null);
  const [stage, setStage] = useState(initial.stage);
  const [scope, setScope] = useState({});
  const [ids, setIds] = useState(() => buildLists({}, prog)); // 開いた時点のIDで固定
  const [order, setOrder] = useState({ A: null, B: null, C: null });
  const [act, setAct] = useState(initial.act);
  const [last, setLast] = useState(initial.last);
  const [aChap, setAChap] = useState('all'); // STAGE A の章の絞り込み
  const [focus, setFocus] = useState(null); // STAGE A：関連チップで飛んできた用語 { id, n }
  const [toast, setToast] = useState(null);
  const [note, setNote] = useState(null);
  const [seen, setSeen] = useState({ A: [], B: [], C: [] }); // ランダム出題で、これまでに出た問題（被らない次の回分を選ぶため。進捗の記録とは別）
  const [batchDone, setBatchDone] = useState(false);

  // 前に解いた画面の状態（STAGE B の解いた空欄・STAGE C の選んだ答え）を捨てる：要復習・タグから開いたときは、未回答で開く
  const freshOne = (id) => { resetSavedB(id); clearCAns(id); };
  const rebuild = (sc, fresh = false) => {
    const built = buildLists(sc, prog);
    if (fresh) for (const s of ['B', 'C']) built[s].forEach(freshOne);
    setScope(sc); setIds(built); setOrder({ A: null, B: null, C: null }); setAChap('all'); setBatchDone(false);
    setSeen(sc.sample ? { A: [...built.A], B: [...built.B], C: [...built.C] } : { A: [], B: [], C: [] });
  };
  // ランダム出題：前の回分と被らない次の回分へ（残りが1回分に満たなければ残り全部）。出し切っていれば、全体を入れ直す
  const nextBatch = (s, restart = false) => {
    const { sample, ...rest } = scope;
    const done = new Set(restart ? [] : seen[s]);
    const pool = entries(s, rest, prog).map((e) => e.item.id).filter((id) => !done.has(id));
    if (!pool.length) return;
    const pick = shuffled(pool).slice(0, sample);
    setIds((x) => ({ ...x, [s]: pick }));
    setOrder((o) => ({ ...o, [s]: null }));
    setAct((a) => ({ ...a, [s]: pick[0] }));
    setSeen((x) => ({ ...x, [s]: [...(restart ? [] : x[s]), ...pick] }));
    setBatchDone(false); setAChap('all'); toTop();
  };
  const base = useMemo(() => ({ A: resolveList(ids.A, order.A), B: resolveList(ids.B, order.B), C: resolveList(ids.C, order.C) }), [ids, order]);
  // 一覧は入った時点で固定する（「要復習のみ」でピンを外しても、その場では消さない。入り直したときに反映）
  const lists = base;

  // ---- ブラウザの「戻る」：画面遷移（ホーム・STAGE A/B/C・タグ・ひっかけ・要復習）を履歴に積む。問題の切り替えは積まない ----
  const skipPush = useRef(false);
  const histKey = view === 'work' ? `work:${stage}` : view;
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const keyRef = useRef(histKey);
  keyRef.current = histKey;
  useEffect(() => {
    try { window.history.scrollRestoration = 'manual'; } catch { /* 何もしない */ }
    window.history.replaceState({ view: 'home' }, '');
    const onPop = (e) => {
      const s = e.state;
      const tv = s?.view ?? 'home';
      const ts = s?.stage;
      skipPush.current = (tv === 'work' ? `work:${ts ?? stageRef.current}` : tv) !== keyRef.current; // 変わらないなら、次の遷移を飛ばさない
      setNote(null);
      if (ts) setStage(ts);
      setView(tv);
      toTop();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (skipPush.current) { skipPush.current = false; return; }
    const cur = window.history.state;
    const curKey = cur?.view === 'work' ? `work:${cur.stage}` : cur?.view;
    if (curKey === histKey) return;
    window.history.pushState({ view, stage: view === 'work' ? stage : undefined }, '');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [histKey]);
  // ホームに戻ったら、いつも一番上から表示する（開いていた分野は openSubject で保たれる）
  useLayoutEffect(() => { if (view === 'home') toTop(); }, [view]);

  const nav = useMemo(() => ({
    last,
    openNote: (n) => setNote(n),
    openTag: (t) => { setTag(t); setView('tag'); },
    openReview: () => { setNote(null); setView('review'); toTop(); },
    openTrap: (id, opts) => {
      const origin = opts?.note ? { kind: 'note', note: opts.note, view, stage, label: `「${opts.note.title}」の知識シートに戻る` }
        : view === 'work' ? { kind: 'work', stage, label: `STAGE ${stage} の問題に戻る` }
        : view === 'home' ? { kind: 'home', label: 'ホームに戻る' } : null;
      setNote(null);
      if (opts?.subject) setTf({ subject: opts.subject, chapter: 'all' });
      if (id) setTrapId(id);
      else if (opts?.subject) {
        const sub = opts.subject;
        const first = trapViews({ chapterIds: sub === '全部' ? undefined : chapters.filter((c) => (c.subject ?? '公共') === sub).map((c) => c.chapterId), merge: true })[0];
        if (first) setTrapId(first.id);
      }
      setTrapOrigin(origin);
      setView('trap');
      toTop();
    },
    goHome: () => setView('home'),
    back: () => setView('home'),
    go: (s) => {
      if (s.name === 'stage') { rebuild(s.scope ?? {}, !!s.scope?.tag || s.scope?.filter === 'weak'); setStage(s.stage); setView('work'); toTop(); }
      else if (s.name === 'tag') { setTag(s.tag); setView('tag'); }
    },
    // opts.weak … 要復習の問題だけを巡回できる範囲で開く／opts.fresh … 未回答の状態で開く
    jump: (id, opts = {}) => {
      const r = INDEX.get(id);
      if (!r) return;
      setNote(null); setBatchDone(false);
      if (opts.weak) rebuild({ filter: 'weak' }, true);
      else if (view !== 'work') { rebuild({}, !!opts.fresh); setHomeFilter('all'); } // 作業画面の外（ホーム・タグなど）から：前の範囲は引き継がない
      else if (ids[r.stage].includes(id)) { if (opts.fresh) freshOne(id); } // 飛び先が今の範囲内：絞り込みを保つ
      else if (!scope.chapterIds || scope.chapterIds.includes(r.ch.chapterId)) {
        // 章は範囲内だが、「人物名だけ」などの絞り込みに入らない飛び先：絞り込みは保ったまま、その1問だけを加える（件数・ホームのピルと食い違わない）
        setIds((x) => ({ ...x, [r.stage]: [...x[r.stage], id] }));
        if (opts.fresh) freshOne(id);
      } else { rebuild({}, !!opts.fresh); setHomeFilter('all'); } // 範囲外：全体に広げる（ホームのピルも「全問通し」に合わせる）
      setStage(r.stage); setAct((a) => ({ ...a, [r.stage]: id }));
      if (r.stage === 'A') setFocus({ id, n: Date.now(), ch: r.ch.chapterId });
      setView('work');
      toTop();
    },
    // 「すぐ演習に戻る」：最後に開いた問題（ステージ問わず）へ。無ければ STAGE B の続きから
    resume: (id, chapterIds) => {
      if (id && INDEX.has(id)) nav.jump(id);
      else { rebuild({ chapterIds }); setStage('B'); setView('work'); toTop(); }
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [prog, view, stage, last, ids, scope]);

  // 分野を選んで入ったときは、章番号を分野の中で 1 から振り直して表示する（全部のときは通し番号）
  const local = ['政治', '経済', '公共'].includes(scope.subject);

  // ---- いま見ている範囲 ----
  const list = lists[stage];
  // 入ったとき、記憶している位置がこの一覧に無ければ「未完了の最初の問題」から始める（一度決めたら、解いても動かさない）
  useLayoutEffect(() => {
    if (view !== 'work' || !list.length) return;
    if (list.some((e) => e.item.id === act[stage])) return;
    const first = list.find((e) => !isMastered(stage, e.item, prog)) ?? list[0];
    setAct((a) => ({ ...a, [stage]: first.item.id }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, stage, ids, order]);
  const activeId = list.some((e) => e.item.id === act[stage]) ? act[stage] : list[0]?.item.id;

  // 最後に開いた問題（ステージ問わず）を覚える。再読み込みしても、ここから続けられる
  useEffect(() => { if (view === 'work' && activeId) setLast(activeId); }, [view, stage, activeId]);
  useEffect(() => { savePosition({ stage, act, last }); }, [stage, act, last]);

  const shuffleStage = (s) => {
    const o = shuffled(ids[s]);
    setOrder((x) => ({ ...x, [s]: o }));
    setAct((a) => ({ ...a, [s]: o[0] }));
    setToast({ text: `🔀 1／${lists[s].length}`, n: Date.now() });
    toTop();
  };
  const unshuffle = (s) => {
    setOrder((o) => ({ ...o, [s]: null }));
    setAct((a) => ({ ...a, [s]: ids[s][0] }));
    setToast({ text: `↩ 1／${lists[s].length}`, n: Date.now() });
    toTop();
  };
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 1600);
    return () => clearTimeout(t);
  }, [toast]);

  // ---- ヘッダー：範囲の名前・タグ・進捗 ----
  const filterName = FILTERS.find((f) => f.id === scope.filter && f.id !== 'all')?.label;
  const rangeName = (() => {
    if (scope.tag) return filterName ?? '';
    const parts = [];
    const cid = stage === 'A' && aChap !== 'all' ? [aChap] : scope.chapterIds;
    if (cid?.length === 1) parts.push(chapterName(chapters.find((c) => c.chapterId === cid[0]), local));
    else if (scope.subject && scope.subject !== '全部') parts.push(`${scope.subject}をまとめて`);
    else if (!cid) parts.push('すべての章');
    else parts.push(`${cid.length}章をまとめて`);
    if (filterName) parts.push(filterName);
    if (scope.sample) parts.push(stage === 'A' && aChap !== 'all' ? `ランダム${scope.sample}問のうちこの章` : `ランダム${scope.sample}問`);
    return parts.join('・');
  })();
  const clearTag = () => rebuild({ ...scope, tag: undefined });

  const rangeEntries = resolveList(ids[stage], null).filter((e) => stage !== 'A' || aChap === 'all' || e.ch.chapterId === aChap);
  let progress = null;
  let headTitle = rangeName;
  if (view === 'trap') {
    const cids = tf.chapter !== 'all' ? [tf.chapter] : tf.subject === '全部' ? undefined : chapters.filter((c) => (c.subject ?? '公共') === tf.subject).map((c) => c.chapterId);
    const t = trapTally(trapViews({ chapterIds: cids, merge: tf.chapter === 'all' }), prog);
    progress = { prefix: 'ひっかけ対比', unit: UNIT_NAME.T, ...t };
    headTitle = `ひっかけ対比・${tf.subject === '全部' ? 'すべての章' : tf.subject}${tf.chapter !== 'all' ? `・${chapterName(chapters.find((c) => c.chapterId === tf.chapter))}` : ''}`;
  } else if (view === 'review') {
    headTitle = '要復習の一覧';
  } else {
    progress = { prefix: `STAGE ${stage}`, unit: UNIT_NAME[stage], ...rangeTally(rangeEntries, stage, prog) };
  }
  const weakN = weakCount(prog);

  const common = {
    list, activeId, setActiveId: (id) => setAct((a) => ({ ...a, [stage]: id })),
    local, filter: scope.filter, onBatchEnd: scope.sample ? () => setBatchDone(true) : null,
    shuffled: !!order[stage], onShuffle: () => shuffleStage(stage), onUnshuffle: () => unshuffle(stage),
  };
  const sheet = <Sheet note={note} onClose={() => setNote(null)} />;
  const backFromTrap = () => {
    const o = trapOrigin;
    if (!o) { setView('home'); return; }
    if (o.kind === 'note') { setStage(o.stage); setView(o.view); setNote(o.note); }
    else if (o.kind === 'work') { setStage(o.stage); setView('work'); }
    else setView('home');
    toTop();
  };

  if (view === 'home') return <NavCtx.Provider value={nav}><Home open={openSubject} setOpen={setOpenSubject} filter={homeFilter} setFilter={setHomeFilter} />{sheet}{toastEl(toast)}</NavCtx.Provider>;
  if (view === 'tag') {
    return (
      <NavCtx.Provider value={nav}>
        <Header title={`タグ #${tag}`} showTabs={false} stage={null} onStage={() => {}} onWeak={() => nav.openReview()} weakActive={false} weak={weakN} progress={null} onHome={() => setView('home')} />
        <TagPage tag={tag} />{sheet}
      </NavCtx.Provider>
    );
  }

  return (
    <NavCtx.Provider value={nav}>
      <div className="min-h-dvh">
        <Header title={headTitle} tag={view === 'work' ? scope.tag : null} onClearTag={clearTag}
          stage={view === 'work' ? stage : null} showTabs={view === 'work'}
          onStage={(s) => { setStage(s); setView('work'); setBatchDone(false); toTop(); }}
          onWeak={() => nav.openReview()} weakActive={view === 'review'} weak={weakN}
          progress={view === 'review' ? null : progress} onHome={() => setView('home')} />
        <main className="mx-auto max-w-lg px-4 pb-24 pt-4">
          {view === 'trap' && <Trap local={tf.subject !== '全部'} setId={trapId} onPick={setTrapId} tf={tf} setTf={setTf} origin={trapOrigin} onBack={backFromTrap} />}
          {view === 'review' && <Review />}
          {view === 'work' && batchDone && scope.sample && (
            <BatchDone stage={stage} size={scope.sample} total={entries(stage, { ...scope, sample: undefined }, prog).length}
              seenN={seen[stage].length} ok={rangeTally(rangeEntries, stage, prog).ok} n={rangeEntries.length}
              onNext={() => nextBatch(stage)} onRestart={() => nextBatch(stage, true)} onHome={() => setView('home')} />
          )}
          {view === 'work' && !(batchDone && scope.sample) && stage === 'A' && <StageA {...common} chap={aChap} setChap={setAChap} focus={focus} consumeFocus={() => setFocus(null)} />}
          {view === 'work' && !(batchDone && scope.sample) && stage === 'B' && <StageB {...common} />}
          {view === 'work' && !(batchDone && scope.sample) && stage === 'C' && <StageC {...common} />}
        </main>
      </div>
      {sheet}
      {toastEl(toast)}
    </NavCtx.Provider>
  );
}

// ランダム出題：1回分を解き終わったときの画面。「次へ」で、これまでに出ていない問題の次の回分へ
function BatchDone({ stage, size, total, seenN, ok, n, onNext, onRestart, onHome }) {
  const remain = Math.max(0, total - seenN);
  const btn = 'min-h-12 rounded-xl text-sm font-bold active:scale-95';
  return (
    <div className="animate-fade-in rounded-3xl border-2 border-emerald-200 bg-emerald-50 px-6 py-10 text-center" data-done data-batch-done>
      <p className="text-xl font-extrabold text-emerald-800">{remain > 0 ? `この${n}問を終えました 🎉` : 'すべて解き終わりました 🎉'}</p>
      <p className="mt-1 text-sm text-emerald-700">この回の習得済み {ok}／{n}{UNIT_NAME[stage]}{remain > 0 ? `　／　残り${remain}${UNIT_NAME[stage]}` : ''}</p>
      <div className="mt-5 flex flex-col gap-2">
        {remain > 0
          ? <button type="button" data-batch-next onClick={onNext} className={`${btn} bg-emerald-500 text-white shadow-sm`}>次の{Math.min(size, remain)}問へ ›</button>
          : <button type="button" data-batch-restart onClick={onRestart} className={`${btn} bg-emerald-500 text-white shadow-sm`}>シャッフルし直して、もう一度</button>}
        <button type="button" onClick={onHome} className={`${btn} border border-emerald-300 bg-white text-emerald-700`}>ホームへ</button>
      </div>
    </div>
  );
}

// 範囲の進捗：✓OK の数／総数（A＝用語、B＝小問、C＝問題）。data.js の tally と同じ定義
function rangeTally(entries, stage, prog) {
  const t = tally(entries, stage, prog);
  return { ok: t.ok, total: t.total };
}

// シャッフルなどの短い合図（長い文は出さない）
function toastEl(t) {
  if (!t) return null;
  return (
    <div key={t.n} role="status" data-toast className="animate-fade-in pointer-events-none fixed inset-x-0 top-24 z-[65] flex justify-center">
      <span className="rounded-full bg-slate-900/85 px-4 py-2 text-sm font-extrabold text-white shadow-lg">{t.text}</span>
    </div>
  );
}

export default function App() {
  return <ProgressProvider><Main /></ProgressProvider>;
}
