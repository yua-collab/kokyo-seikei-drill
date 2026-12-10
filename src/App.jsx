import { useMemo, useState } from 'react';
import { ProgressProvider, useProgress } from './lib/store.jsx';
import { NavCtx } from './lib/nav.js';
import { INDEX, buildLists, chapters, progressOf, resolveList, traps } from './lib/data.js';
import { shuffled } from './lib/util.js';
import Header from './components/Header.jsx';
import Home, { TagPage } from './components/Home.jsx';
import Sheet from './components/Sheet.jsx';
import StageA from './components/StageA.jsx';
import StageB from './components/StageB.jsx';
import StageC from './components/StageC.jsx';
import Trap from './components/Trap.jsx';

function Main() {
  const prog = useProgress();
  const allIds = useMemo(() => chapters.map((c) => c.chapterId), []);
  // view: 'work'（STAGE A/B/C。最初は STAGE B）| 'home' | 'tag' | 'trap'
  const [view, setView] = useState('work');
  const [tag, setTag] = useState(null);
  const [trapId, setTrapId] = useState(traps[0]?.id);
  const [stage, setStage] = useState('B');
  const [scope, setScope] = useState({});
  const [onlyWeak, setOnlyWeak] = useState(false);
  const [ids, setIds] = useState(() => buildLists({}, false, prog)); // 開いた時点のIDで固定
  const [order, setOrder] = useState({ A: null, B: null, C: null });
  const [act, setAct] = useState({});
  const [note, setNote] = useState(null);

  const rebuild = (sc, weak) => { setScope(sc); setOnlyWeak(weak); setIds(buildLists(sc, weak, prog)); };
  const lists = useMemo(() => ({
    A: resolveList(ids.A, order.A), B: resolveList(ids.B, order.B), C: resolveList(ids.C, order.C),
  }), [ids, order]);

  const nav = useMemo(() => ({
    openNote: (n) => setNote(n),
    openTag: (t) => { setTag(t); setView('tag'); },
    openTrap: (id) => { setNote(null); if (id) setTrapId(id); setView('trap'); },
    goHome: () => setView('home'),
    back: () => setView('home'),
    go: (s) => {
      if (s.name === 'stage') { rebuild(s.scope ?? {}, false); setStage(s.stage); setView('work'); }
      else if (s.name === 'tag') { setTag(s.tag); setView('tag'); }
    },
    jump: (id) => {
      const r = INDEX.get(id);
      if (!r) return;
      setNote(null);
      setScope({}); setOnlyWeak(false); setIds(buildLists({}, false, prog));
      setOrder({ A: null, B: null, C: null });
      setStage(r.stage); setAct((a) => ({ ...a, [r.stage]: id }));
      setView('work');
      window.scrollTo?.({ top: 0 });
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [prog.reset]);

  const { total, done, weak } = progressOf(allIds, prog);
  const toggleWeak = () => { setView('work'); rebuild(scope, !onlyWeak); };
  const shuffleStage = (s) => setOrder((o) => ({ ...o, [s]: shuffled(ids[s]) }));
  const unshuffle = (s) => setOrder((o) => ({ ...o, [s]: null }));
  const title = chapters.length === 1 ? chapters[0].title : 'すべての章';

  const list = lists[stage];
  const activeId = list.some((e) => e.item.id === act[stage]) ? act[stage] : list[0]?.item.id;
  const common = { list, activeId, setActiveId: (id) => setAct((a) => ({ ...a, [stage]: id })), shuffled: !!order[stage], onShuffle: () => shuffleStage(stage), onUnshuffle: () => unshuffle(stage) };

  if (view === 'home') return <NavCtx.Provider value={nav}><Home /><Sheet note={note} onClose={() => setNote(null)} /></NavCtx.Provider>;
  if (view === 'tag') return <NavCtx.Provider value={nav}><TagPage tag={tag} /><Sheet note={note} onClose={() => setNote(null)} /></NavCtx.Provider>;

  return (
    <NavCtx.Provider value={nav}>
      <div className="min-h-dvh">
        <Header title={view === 'trap' ? 'ひっかけ対比' : title} stage={view === 'trap' ? null : stage} showTabs
          onStage={(s) => { setStage(s); setView('work'); window.scrollTo?.({ top: 0 }); }}
          onlyWeak={onlyWeak} onToggleWeak={toggleWeak} weak={weak} done={done} total={total} onHome={() => setView('home')} />
        <main className="mx-auto max-w-lg px-4 pb-24 pt-4">
          {view === 'trap' && <Trap setId={trapId} onPick={setTrapId} />}
          {view === 'work' && stage === 'A' && <StageA {...common} />}
          {view === 'work' && stage === 'B' && <StageB {...common} />}
          {view === 'work' && stage === 'C' && <StageC {...common} />}
        </main>
      </div>
      <Sheet note={note} onClose={() => setNote(null)} />
    </NavCtx.Provider>
  );
}

export default function App() {
  return <ProgressProvider><Main /></ProgressProvider>;
}
