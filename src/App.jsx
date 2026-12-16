import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ProgressProvider, useProgress } from './lib/store.jsx';
import { NavCtx } from './lib/nav.js';
import {
  FILTERS, FORECAST_CASES, FORECAST_CASE_MAP, FORECAST_MAP, FORECAST_THEMES, INDEX, STAGE_IDS, UNIT_NAME, buildLists, chapterName, chapters, entries,
  caseTally, forecastIds, forecastTally, isCaseMastered, isMastered, resolveList, tally, traps, trapTally, trapViews, weakCount,
} from './lib/data.js';
import { loadPosition, savePosition, scopeForSave } from './lib/position.js';
import { circ, shuffled } from './lib/util.js';
import Header from './components/Header.jsx';
import { Zap } from 'lucide-react';
import { ForecastCase, ForecastList, ForecastTheme, resetCaseState } from './components/Forecast.jsx';
import Home, { TagPage } from './components/Home.jsx';
import Review from './components/Review.jsx';
import Sheet from './components/Sheet.jsx';
import StageA from './components/StageA.jsx';
import StageB, { resetSavedB } from './components/StageB.jsx';
import { clearCAns } from './lib/cstore.js';
import StageC from './components/StageC.jsx';
import Trap from './components/Trap.jsx';
import { IcParty, IcShuffle } from './components/icons.jsx';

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
  //       | 'forecast'（2027直前予想の一覧）| 'forecast-theme'（テーマ詳細）| 'forecast-case'（時事ケース演習）
  const [view, setView] = useState('home');
  const [homeFilter, setHomeFilter] = useState('all'); // ホームの絞り込み（戻っても保つ）
  const [openSubject, setOpenSubject] = useState(null); // ホームで開いている分野（ホームを出入りしても保つ）
  const [tag, setTag] = useState(null);
  const [trapId, setTrapId] = useState(traps[0]?.id);
  // trapIds / label：2027直前予想から開いたとき、そのテーマの対比セットだけに絞る（null なら従来どおり）
  const [tf, setTfRaw] = useState({ subject: '全部', chapter: 'all', trapIds: null, label: null });
  const setTf = (v) => setTfRaw({ trapIds: null, label: null, ...v });
  const [forecastThemeId, setForecastThemeId] = useState(null);
  const [caseScope, setCaseScope] = useState(null); // { key, ids, label, themeId, cross }：開いた時点のIDで固定
  const [caseActId, setCaseActId] = useState(null);
  const caseScopes = useRef({}); // 履歴から戻ったとき用：key → caseScope
  const [trapOrigin, setTrapOrigin] = useState(null);
  const [trapFocus, setTrapFocus] = useState(null); // 対比を開くとき、先に出す設問の文
  const [stage, setStage] = useState(initial.stage);
  const [scope, setScope] = useState({});
  const [ids, setIds] = useState(() => buildLists({}, prog)); // 開いた時点のIDで固定
  const [order, setOrder] = useState({ A: null, B: null, C: null });
  const [act, setAct] = useState(initial.act);
  const [last, setLast] = useState(initial.last);
  // 最後に開いた問題を開いていたときの出題範囲（章・絞り込みなど）。「すぐ演習に戻る」で同じ範囲に戻すため
  const [lastScope, setLastScope] = useState(initial.lastScope);
  const [bMode, setBMode] = useState(initial.bMode); // STAGE B のモード：'quiz'（演習）| 'sheet'（赤シート）。開き直しても引き継ぐ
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
  const keyOf = (v, st, themeId, caseKey) => (v === 'work' ? `work:${st}` : v === 'forecast-theme' ? `forecast-theme:${themeId}` : v === 'forecast-case' ? `forecast-case:${caseKey}` : v);
  const histKey = keyOf(view, stage, forecastThemeId, caseScope?.key);
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const keyRef = useRef(histKey);
  keyRef.current = histKey;
  useEffect(() => {
    try { window.history.scrollRestoration = 'manual'; } catch { /* 何もしない */ }
    window.history.replaceState({ view: 'home' }, '');
    const onPop = (e) => {
      const s = e.state;
      let tv = s?.view ?? 'home';
      const ts = s?.stage;
      if (tv === 'forecast-theme' && !s?.themeId) tv = 'forecast';
      if (tv === 'forecast-case') {
        const sc = caseScopes.current[s?.caseKey];
        if (sc?.ids?.length) setCaseScope(sc); else tv = 'forecast'; // 範囲を復元できなければ一覧へ
      }
      if (s?.themeId) setForecastThemeId(s.themeId);
      skipPush.current = keyOf(tv, ts ?? stageRef.current, s?.themeId, s?.caseKey) !== keyRef.current; // 変わらないなら、次の遷移を飛ばさない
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
    const curKey = keyOf(cur?.view, cur?.stage, cur?.themeId, cur?.caseKey);
    if (curKey === histKey) return;
    window.history.pushState({ view, stage: view === 'work' ? stage : undefined, themeId: forecastThemeId, caseKey: caseScope?.key }, '');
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
      const origin = opts?.fOrigin ? opts.fOrigin
        : opts?.note ? { kind: 'note', note: opts.note, view, stage, label: `「${opts.note.title}」の知識シートに戻る` }
        : view === 'work' ? { kind: 'work', stage, label: `STAGE ${stage} の問題に戻る` }
        : view === 'home' ? { kind: 'home', label: 'ホームに戻る' } : null;
      setNote(null);
      if (opts?.trapIds) setTf({ subject: '全部', chapter: 'all', trapIds: opts.trapIds, label: opts.label ?? null });
      else if (opts?.subject) setTf({ subject: opts.subject, chapter: 'all' });
      else if (tf.trapIds) setTf({ subject: '全部', chapter: 'all' });
      if (id) setTrapId(id);
      else if (opts?.trapIds) {
        const first = trapViews({ trapIds: opts.trapIds, merge: true })[0];
        if (first) setTrapId(first.id);
      } else if (opts?.subject) {
        const sub = opts.subject;
        const first = trapViews({ chapterIds: sub === '全部' ? undefined : chapters.filter((c) => (c.subject ?? '公共') === sub).map((c) => c.chapterId), merge: true })[0];
        if (first) setTrapId(first.id);
      }
      setTrapOrigin(origin);
      setTrapFocus(opts?.focus ?? null);
      setView('trap');
      toTop();
    },
    goHome: () => setView('home'),
    back: () => setView('home'),
    // 2027直前予想
    openForecast: () => { setNote(null); setView('forecast'); toTop(); },
    openForecastTheme: (id) => { setNote(null); setForecastThemeId(id); setView('forecast-theme'); toTop(); },
    // themeIds 省略＝全テーマ横断／unmasteredOnly＝未習得だけ／themeId＝1テーマの範囲（戻り先がそのテーマ詳細になる）
    openForecastCases: ({ themeIds, unmasteredOnly = false, startId, themeId, label } = {}) => {
      let list = FORECAST_CASES.filter((c) => !themeIds || themeIds.includes(c.themeId));
      if (unmasteredOnly) list = list.filter((c) => !isCaseMastered(c, prog));
      if (!list.length) return;
      const key = themeId ? `t:${themeId}` : unmasteredOnly ? 'all:unmastered' : 'all:all';
      const sc = { key, ids: list.map((c) => c.id), label: label ?? (themeId ? FORECAST_MAP.get(themeId)?.title : unmasteredOnly ? '未習得だけ' : '全問'), themeId: themeId ?? null, cross: !themeId };
      caseScopes.current[key] = sc;
      if (themeId) setForecastThemeId(themeId);
      setCaseScope(sc);
      setCaseActId(startId && sc.ids.includes(startId) ? startId : sc.ids[0]);
      setNote(null); setView('forecast-case'); toTop();
    },
    // 要復習の一覧から：その時事ケースがあるテーマの範囲で開く
    openForecastCase: (id) => {
      const c = FORECAST_CASE_MAP.get(id);
      resetCaseState(id); // 前回の誤答表示を捨てて、すぐ解き直せる状態で開く
      if (c) nav.openForecastCases({ themeIds: [c.themeId], themeId: c.themeId, startId: id });
    },
    // 時事ケースの解説から、既存ワークへ橋渡し（work はそのテーマの範囲のまま、戻りは「時事ケースに戻る」）
    openBridge: (c, b) => {
      const theme = FORECAST_MAP.get(c.themeId);
      if (b.stage === 'T') {
        nav.openTrap(b.id ?? null, { trapIds: forecastIds([c.themeId], 'T'), label: theme?.title, fOrigin: { kind: 'forecast-case', label: '‹ 時事ケースに戻る' } });
        return;
      }
      const focusId = b.id ?? forecastIds([c.themeId], b.stage)[0];
      nav.go({ name: 'stage', stage: b.stage, focusId, scope: { forecast: { themeIds: [c.themeId], extraIds: b.id ? [b.id] : [], returnTo: 'case', label: theme?.title }, filter: 'all' } });
    },
    go: (s) => {
      if (s.name === 'stage') {
        rebuild(s.scope ?? {}, !!s.scope?.tag || s.scope?.filter === 'weak' || !!s.scope?.forecast);
        setStage(s.stage);
        const f = s.focusId ? INDEX.get(s.focusId) : null;
        if (f) { setAct((a) => ({ ...a, [s.stage]: s.focusId })); if (s.stage === 'A') setFocus({ id: s.focusId, n: Date.now(), ch: f.ch.chapterId }); }
        setView('work'); toTop();
      }
      else if (s.name === 'tag') { setTag(s.tag); setView('tag'); }
    },
    // opts.weak … 要復習の問題だけを巡回できる範囲で開く／opts.fresh … 未回答の状態で開く
    jump: (id, opts = {}) => {
      const r = INDEX.get(id);
      if (!r) return;
      setNote(null); setBatchDone(false);
      if (opts.weak) rebuild({ filter: 'weak' }, true);
      else if (view !== 'work' && opts.restore && lastScope && buildLists(lastScope, prog)[r.stage].includes(id)) {
        // 「すぐ演習に戻る」：最後に開いた問題が入っていた範囲（章・絞り込み）をそのまま作り直す
        rebuild(lastScope, false);
        setHomeFilter(FILTERS.some((f) => f.id === lastScope.filter) ? lastScope.filter : 'all');
      }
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
      if (id && INDEX.has(id)) nav.jump(id, { restore: true });
      else { rebuild({ chapterIds }); setStage('B'); setView('work'); toTop(); }
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [prog, view, stage, last, lastScope, ids, scope, tf]);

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
  // （ステージ・章・問題。範囲 scope も一緒に覚えて、「すぐ演習に戻る」で同じ範囲に戻す）
  useEffect(() => { if (view === 'work' && activeId) { setLast(activeId); setLastScope(scopeForSave(scope)); } }, [view, stage, activeId, scope]);
  useEffect(() => { savePosition({ stage, act, last, bMode, lastScope }); }, [stage, act, last, bMode, lastScope]);

  const shuffleStage = (s) => {
    const o = shuffled(ids[s]);
    setOrder((x) => ({ ...x, [s]: o }));
    setAct((a) => ({ ...a, [s]: o[0] }));
    setToast({ text: <><IcShuffle /> 1／{lists[s].length}</>, n: Date.now() });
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
  const filterName = FILTERS.find((f) => f.id === scope.filter && f.id !== 'all')?.label ?? (scope.filter === 'unmastered' ? '未習得のみ' : undefined);
  const rangeName = (() => {
    if (scope.forecast) {
      const parts = [`直前予想・${scope.forecast.label ?? ''}`];
      if (filterName) parts.push(filterName);
      if (scope.sample) parts.push(`ランダム${scope.sample}問`);
      return parts.join('・');
    }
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
    const t = trapTally(tf.trapIds ? trapViews({ trapIds: tf.trapIds, merge: true }) : trapViews({ chapterIds: cids, merge: tf.chapter === 'all' }), prog);
    progress = { prefix: 'ひっかけ対比', unit: UNIT_NAME.T, ...t };
    headTitle = tf.trapIds ? `ひっかけ対比・${tf.label ?? ''}`
      : `ひっかけ対比・${tf.subject === '全部' ? 'すべての章' : tf.subject}${tf.chapter !== 'all' ? `・${chapterName(chapters.find((c) => c.chapterId === tf.chapter))}` : ''}`;
  } else if (view === 'forecast') {
    headTitle = '2027直前予想・総点検';
    const t = forecastTally(FORECAST_THEMES.map((x) => x.id), prog).cases;
    progress = { prefix: '時事ケース', unit: '問', ok: t.ok, total: t.total };
  } else if (view === 'forecast-theme') {
    const th = FORECAST_MAP.get(forecastThemeId);
    headTitle = th ? `直前予想・${circ(th.no)} ${th.title}` : '2027直前予想';
    // 時事ケースの件数（一覧・バナーと同じ「問」の数え方）。時事ケースのないテーマは基礎ワーク（A・B・C・対比の合計）
    const ft = forecastTally([forecastThemeId], prog);
    progress = ft.cases.total > 0
      ? { prefix: '時事ケース', unit: '問', ok: ft.cases.ok, total: ft.cases.total }
      : { prefix: '基礎ワーク', unit: '問', ok: ft.base.ok, total: ft.base.total };
  } else if (view === 'forecast-case') {
    headTitle = <span className="inline-flex items-center gap-1"><Zap className="h-3 w-3 shrink-0 text-amber-600" aria-hidden />時事ケース・{caseScope?.label ?? ''}</span>;
    // 件数は、開いた範囲（テーマ／全テーマ）の全ケースで数える。「未習得だけ」で開いても分母・分子の基準は変えない（一覧と同じ「問」）
    const ct = caseTally(FORECAST_CASES.filter((c) => !caseScope?.themeId || c.themeId === caseScope.themeId), prog);
    progress = { prefix: '時事ケース', unit: '問', ok: ct.ok, total: ct.total };
  } else if (view === 'review') {
    headTitle = '要復習の一覧';
  } else {
    progress = { prefix: `STAGE ${stage}`, unit: UNIT_NAME[stage], ...rangeTally(rangeEntries, stage, prog) };
  }
  const weakN = weakCount(prog);

  const common = {
    // 問題を切り替えたその場で「最後に開いた問題」も更新する（ホームの「すぐ演習に戻る」が、直近の問題を指すように）
    list, activeId, setActiveId: (id) => { setAct((a) => ({ ...a, [stage]: id })); if (id) setLast(id); },
    local, filter: scope.filter, batchSize: scope.sample ?? null,
    onBatchEnd: scope.sample ? () => { const { sample, ...rest } = scope; const remain = entries(stage, rest, prog).some((e) => !seen[stage].includes(e.item.id)); nextBatch(stage, !remain); } : null,
    shuffled: !!order[stage], onShuffle: () => shuffleStage(stage), onUnshuffle: () => unshuffle(stage),
  };
  const sheet = <Sheet note={note} onClose={() => setNote(null)} />;
  // 2027直前予想の範囲で開いた STAGE A/B/C：戻り先は「時事ケース」「テーマ詳細」「一覧」のどれか
  const fb = view === 'work' ? scope.forecast : null;
  const fbBack = !fb ? null
    : fb.returnTo === 'case' ? { label: '時事ケースに戻る', go: () => setView('forecast-case') }
    : fb.themeIds?.length === 1 ? { label: `${FORECAST_MAP.get(fb.themeIds[0])?.title ?? 'テーマ'}に戻る`, go: () => { setForecastThemeId(fb.themeIds[0]); setView('forecast-theme'); } }
    : { label: '直前予想一覧に戻る', go: () => setView('forecast') };
  const forecastBack = (onClick, label) => (
    <button type="button" onClick={() => { onClick(); toTop(); }} data-forecast-back className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-indigo-700 ring-1 ring-slate-200 active:bg-indigo-50">‹ {label}</button>
  );
  const finishCases = () => { setView(caseScope?.themeId ? 'forecast-theme' : 'forecast'); toTop(); };
  const backFromTrap = () => {
    const o = trapOrigin;
    if (!o) { setView('home'); return; }
    if (o.kind === 'note') { setStage(o.stage); setView(o.view); setNote(o.note); }
    else if (o.kind === 'work') { setStage(o.stage); setView('work'); }
    else if (o.kind === 'forecast-case') setView('forecast-case');
    else if (o.kind === 'forecast-theme') setView('forecast-theme');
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
          {fbBack && forecastBack(fbBack.go, fbBack.label)}
          {view === 'forecast' && <ForecastList />}
          {view === 'forecast-theme' && forecastThemeId && <ForecastTheme key={forecastThemeId} themeId={forecastThemeId} />}
          {view === 'forecast-case' && caseScope && <ForecastCase scope={caseScope} activeId={caseActId} setActiveId={setCaseActId} onBack={finishCases} />}
          {view === 'trap' && <Trap local={tf.subject !== '全部'} setId={trapId} onPick={setTrapId} tf={tf} setTf={setTf} origin={trapOrigin} onBack={backFromTrap} focus={trapFocus} />}
          {view === 'review' && <Review />}
          {view === 'work' && stage === 'A' && <StageA {...common} chap={aChap} setChap={setAChap} focus={focus} consumeFocus={() => setFocus(null)} />}
          {view === 'work' && stage === 'B' && <StageB {...common} bMode={bMode} setBMode={setBMode} />}
          {view === 'work' && stage === 'C' && <StageC {...common} />}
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
      <p className="text-xl font-extrabold text-emerald-800">{remain > 0 ? `この${n}問を終えました` : 'すべて解き終わりました'} <IcParty className="text-amber-500" /></p>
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
