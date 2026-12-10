import { useCallback, useMemo, useState } from 'react';
import { ProgressProvider, useProgress } from './lib/store.jsx';
import { NavCtx } from './lib/nav.js';
import { INDEX, entries } from './lib/data.js';
import Home, { TagPage } from './components/Home.jsx';
import Sheet from './components/Sheet.jsx';
import StageA from './components/StageA.jsx';
import StageB from './components/StageB.jsx';
import StageC from './components/StageC.jsx';

function StageScreen({ s }) {
  const prog = useProgress();
  // 開いた時点の問題リストで固定する（回答中に並びが変わらないように）
  const [list] = useState(() => entries(s.stage, s.scope, prog));
  if (s.stage === 'A') return <StageA list={list} />;
  if (s.stage === 'B') return <StageB list={list} />;
  return <StageC list={list} />;
}

function Screen({ s }) {
  if (s.name === 'tag') return <TagPage tag={s.tag} />;
  if (s.name === 'stage') return <StageScreen s={s} />;
  return <Home />;
}

export default function App() {
  const [stack, setStack] = useState([{ name: 'home' }]);
  const [sheet, setSheet] = useState(null);

  const nav = useMemo(() => ({
    go: (s) => setStack((st) => [...st, s]),
    back: () => setStack((st) => (st.length > 1 ? st.slice(0, -1) : st)),
    openNote: (data) => setSheet({ kind: 'note', data }),
    openDummy: (data) => setSheet({ kind: 'dummy', data }),
    openTag: (tag) => setStack((st) => [...st, { name: 'tag', tag }]),
    jump: (id) => {
      const r = INDEX.get(id);
      if (!r) return;
      setSheet(null);
      setStack((st) => [...st, { name: 'stage', stage: r.stage, scope: { chapterIds: [r.ch.chapterId], onlyId: id } }]);
    },
  }), []);
  const close = useCallback(() => setSheet(null), []);
  const top = stack[stack.length - 1];

  return (
    <ProgressProvider>
      <NavCtx.Provider value={nav}>
        <Screen key={stack.length + JSON.stringify(top)} s={top} />
        <Sheet sheet={sheet} onClose={close} />
      </NavCtx.Provider>
    </ProgressProvider>
  );
}
