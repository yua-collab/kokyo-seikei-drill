import { useEffect, useMemo, useState } from 'react';
import { Check, Eye, EyeOff, ChevronRight } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { blanksOf, walk } from '../lib/data.js';
import { getPool, lab, noteIdsFor, pickChoices, poolVals, useLongPress } from '../lib/util.js';
import { Empty, ReviewFlags, Shell, TagChips, Thumb, thumbBtn } from './Shell.jsx';
import { NoteBtn, Rich, RichCtx } from './rich.jsx';
import { Figure } from './Figures.jsx';

const dummyText = (d) => d.term ?? d.label ?? d.name ?? d.title ?? '';

// ---------- 空欄カプセル ----------
function Cap({ b, mode, isOpen, filled, active, mark, tries, onTap, onLong, noteIds, notes }) {
  const press = useLongPress(onTap, onLong);
  const width = { minWidth: `${Math.max(3, String(b.answer ?? '').length + 1)}em` };
  const l = lab(b.id);
  const pre = b.mark ? `(${b.mark})` : '';
  let cls = 'border-sky-300 bg-sky-100 text-sky-800';
  let text = `${pre}${l || '　　'}`;
  let shownAnswer = false;
  if (mode === 'study') {
    if (isOpen) {
      shownAnswer = true;
      cls = mark === 'pin' ? 'border-yellow-400 bg-yellow-200 text-yellow-950'
        : mark === 'ok' ? 'border-slate-200 bg-slate-50 text-slate-400 opacity-60'
        : 'border-indigo-300 bg-indigo-100 text-indigo-900';
    } else if (mark === 'pin') cls = 'border-yellow-400 bg-sky-100 text-sky-800 ring-2 ring-yellow-300';
  } else if (filled) {
    shownAnswer = true;
    cls = 'border-emerald-400 bg-emerald-100 text-emerald-900';
  } else if (active) cls = 'border-indigo-600 bg-white text-indigo-700 ring-2 ring-indigo-400';
  if (shownAnswer) text = `${pre}${b.answer ?? '（解答なし）'}`;
  return (
    <>
      <span
        {...press}
        role="button"
        tabIndex={0}
        aria-label={shownAnswer ? `空欄${l}：${b.answer}` : `空欄${l}`}
        className={`mx-0.5 inline-block min-h-9 cursor-pointer select-none rounded-full border px-3 py-1 text-center align-middle text-sm font-bold ${cls}`}
        style={{ ...width, touchAction: 'manipulation', WebkitTouchCallout: 'none' }}
      >
        {mode === 'study' && isOpen && mark === 'pin' && '📌'}
        {mode === 'practice' && filled && '✓ '}
        {text}
        {tries > 0 && !filled && <span className="ml-1 text-rose-600">✕</span>}
      </span>
      {shownAnswer && <NoteBtn ids={noteIds} notes={notes} />}
    </>
  );
}

// ---------- 設問（本文に空欄が無いもの） ----------
function useDone(key, prog) {
  const [done, setDone] = useState(false);
  const [tried, setTried] = useState(false);
  const finish = (ok) => { if (!tried) prog.answer(key, ok); setTried(true); setDone(true); };
  return { done, finish };
}

function SelfJudge({ k, label, prompt, answer, sub }) {
  const prog = useProgress();
  const [show, setShow] = useState(false);
  const [res, setRes] = useState(null);
  const judge = (r, m) => {
    setRes(r);
    if (m === 'ok') prog.answer(k, true);
    else if (m === 'pin') { prog.setMark(k, 'pin'); }
    else prog.answer(k, false);
  };
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
      <div className="text-sm font-bold"><span className="mr-1 text-indigo-600">{label}</span><span className="whitespace-pre-line">{prompt}</span></div>
      {!show ? (
        <button type="button" onClick={() => setShow(true)} className="mt-3 h-12 w-full rounded-xl border-2 border-dashed border-slate-300 text-slate-500 active:bg-slate-50">タップで模範解答を表示</button>
      ) : (
        <div className="mt-3">
          <div className="rounded-xl bg-indigo-50 p-3 text-sm leading-relaxed text-indigo-950"><div className="text-xs font-bold text-indigo-600">模範解答</div><span className="whitespace-pre-line">{answer ?? '（解答なし・紙面で確認）'}</span>{sub}</div>
          {res ? (
            <p className="mt-2 text-sm font-bold">{res === 'ok' ? '◎ できた' : res === 'pin' ? '△ あやしい（📌要復習）' : '× できなかった'}</p>
          ) : (
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button type="button" onClick={() => judge('ok', 'ok')} className="h-12 rounded-xl bg-emerald-600 font-bold text-white">◎</button>
              <button type="button" onClick={() => judge('pin', 'pin')} className="h-12 rounded-xl bg-yellow-300 font-bold text-yellow-950">△</button>
              <button type="button" onClick={() => judge('ng', 'ng')} className="h-12 rounded-xl bg-rose-600 font-bold text-white">×</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ChoiceQ({ p, q, k }) {
  const prog = useProgress();
  const { done, finish } = useDone(k, prog);
  const multi = q.type === 'multi_choice';
  const [sel, setSel] = useState([]);
  const opts = Object.entries(q.options ?? {});
  const want = q.answerKeys ?? [];
  const same = (a) => a.length === want.length && a.every((x) => want.includes(x));
  const tap = (key) => {
    if (done) return;
    if (!multi) { setSel([key]); finish(want.includes(key)); }
    else setSel((s) => (s.includes(key) ? s.filter((x) => x !== key) : [...s, key]));
  };
  const ok = same(sel);
  return (
    <div className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
      <div className="text-sm font-bold">
        <span className="mr-1 text-indigo-600">{q.label}</span><span className="whitespace-pre-line">{q.prompt}</span>
        {q.negated && <span className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 text-xs text-rose-700">適当でないもの</span>}
        {multi && <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">すべて選ぶ</span>}
      </div>
      <div className="mt-3 space-y-2">
        {opts.map(([key, text]) => {
          const isAns = want.includes(key);
          const on = sel.includes(key);
          let cls = on ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white';
          let mark = '';
          if (done) {
            if (isAns) { cls = 'border-emerald-500 bg-emerald-50'; mark = '○ '; }
            else if (on) { cls = 'border-rose-500 bg-rose-50'; mark = '× '; }
          }
          return (
            <button key={key} type="button" onClick={() => tap(key)} aria-pressed={on} className={`flex min-h-12 w-full items-start gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm ${cls}`}>
              <span className="font-bold">{mark}{key}</span><span className="flex-1">{text}</span>
            </button>
          );
        })}
      </div>
      {multi && !done && <button type="button" disabled={!sel.length} onClick={() => finish(same(sel))} className="mt-3 h-12 w-full rounded-xl bg-indigo-600 font-bold text-white disabled:opacity-40">答え合わせ</button>}
      {!done && !multi && <button type="button" onClick={() => finish(false)} className="mt-2 h-10 text-xs text-slate-500">わからないので答えを見る</button>}
      {multi && !done && <button type="button" onClick={() => { setSel(want); finish(false); }} className="mt-1 h-10 text-xs text-slate-500">わからないので答えを見る</button>}
      {done && <p className="mt-3 text-sm font-bold">{ok ? '○ 正解' : `× 正解：${want.join('、') || '（解答なし）'}`}</p>}
    </div>
  );
}

function Question({ p, q }) {
  const k = `${p.id}#${q.id}`;
  if (q.type === 'choice' || q.type === 'multi_choice') return <ChoiceQ p={p} q={q} k={k} />;
  const sub = q.type === 'short_text' && q.keywords?.length
    ? <div className="mt-2 text-xs text-indigo-700">チェックする語：{q.keywords.join('／')}</div>
    : q.answerCode ? <div className="mt-1 text-xs text-indigo-700">表の記号：{q.answerCode}</div> : null;
  return <SelfJudge k={k} label={q.label} prompt={q.prompt} answer={q.answer} sub={sub} />;
}

// ---------- 解説・メモ・ダミー回収 ----------
function Extras({ p, ch }) {
  const { openDummy } = useNav();
  const dummies = useMemo(() => {
    const used = new Set();
    const cand = new Set();
    walk([p.segments, p.figures], (o) => { if (o.type === 'blank' && o.answer) used.add(o.answer); });
    for (const q of p.questions) {
      for (const k of q.answerKeys ?? []) if (q.options?.[k]) used.add(q.options[k]);
      for (const [k, t] of Object.entries(q.options ?? {})) if (!(q.answerKeys ?? []).includes(k)) cand.add(t);
    }
    for (const pool of Object.values(p.pools ?? {})) for (const v of poolVals(pool)) if (!used.has(v)) cand.add(v);
    const seen = new Map();
    for (const d of ch.dummyNotes ?? []) {
      const t = dummyText(d);
      if (d.forId === p.id || (t && [...cand].some((c) => c === t || c.includes(t)))) seen.set(d.id ?? t, d);
    }
    return [...seen.values()];
  }, [p, ch]);

  const hasText = p.explanations.length || p.memos.length;
  return (
    <>
      {dummies.length > 0 && (
        <div className="mt-4">
          <div className="mb-1 text-xs font-bold text-slate-500">使わなかった選択肢（タップで正体が分かる）</div>
          <div className="flex flex-wrap gap-2">
            {dummies.map((d, i) => (
              <button key={i} type="button" onClick={() => openDummy(d)} className="h-11 rounded-full bg-slate-100 px-4 text-sm active:bg-slate-200">
                {d.relatedIds?.length ? '🔥 ' : '🕵️ '}{dummyText(d) || 'ダミー'}
              </button>
            ))}
          </div>
        </div>
      )}
      {hasText > 0 && (
        <details className="mt-4 rounded-xl bg-white p-3 ring-1 ring-slate-200">
          <summary className="min-h-9 cursor-pointer text-sm font-bold text-slate-700">解説・メモを見る</summary>
          <ul className="mt-2 space-y-2 text-sm leading-relaxed">
            {p.explanations.map((e, i) => (
              <li key={`e${i}`}><span className="mr-1 rounded bg-indigo-50 px-1.5 py-0.5 text-xs font-bold text-indigo-700">解説{e.ref ? `｜${lab(e.ref) || e.ref}` : ''}</span><span className="whitespace-pre-line">{e.text}</span></li>
            ))}
            {p.memos.map((m, i) => (
              <li key={`m${i}`}><span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-600">メモ{m.ref ? `｜${m.ref}` : ''}</span><span className="whitespace-pre-line">{m.text}</span></li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

// ---------- 1問ぶんの画面 ----------
function ProblemB({ p, ch, mode, onNext, last }) {
  const prog = useProgress();
  const blanks = useMemo(() => blanksOf(p), [p]);
  const [open, setOpen] = useState({});
  const [filled, setFilled] = useState({});
  const [tried, setTried] = useState({});
  const [active, setActive] = useState(null);
  const [peek, setPeek] = useState(false);
  const key = (id) => `${p.id}#${id}`;

  useEffect(() => {
    if (mode === 'practice') setActive((a) => a ?? blanks.find((b) => !filled[b.id])?.id ?? null);
    setPeek(false);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const advance = (f) => { setPeek(false); setActive(blanks.find((b) => !f[b.id])?.id ?? null); };
  const fill = (b, ok) => {
    if (!(tried[b.id]?.length)) prog.answer(key(b.id), ok);
    const f = { ...filled, [b.id]: true };
    setFilled(f);
    advance(f);
  };
  const choose = (b, v) => {
    if (v === b.answer) return fill(b, true);
    setTried((t) => ({ ...t, [b.id]: [...(t[b.id] ?? []), v] }));
    if (!tried[b.id]?.length) prog.answer(key(b.id), false);
  };

  const tapStudy = (b) => {
    const m = prog.mark[key(b.id)];
    if (!open[b.id]) setOpen((o) => ({ ...o, [b.id]: true }));
    else if (m !== 'ok') prog.setMark(key(b.id), 'ok');
    else setOpen((o) => ({ ...o, [b.id]: false }));
  };
  const longStudy = (b) => {
    if (open[b.id]) prog.setMark(key(b.id), prog.mark[key(b.id)] === 'pin' ? null : 'pin');
  };

  const renderBlank = (s) => {
    const b = blanks.find((x) => x.id === s.id) ?? s;
    const k = key(b.id);
    return (
      <Cap
        b={{ ...b, mark: s.mark }} mode={mode} isOpen={!!open[b.id]} filled={!!filled[b.id]} active={active === b.id}
        mark={prog.mark[k]} tries={tried[b.id]?.length ?? 0}
        onTap={() => (mode === 'study' ? tapStudy(b) : !filled[b.id] && (setActive(b.id), setPeek(false)))}
        onLong={() => mode === 'study' && longStudy(b)}
        noteIds={noteIdsFor(b, ch.notes)} notes={ch.notes}
      />
    );
  };

  const allOpen = blanks.length > 0 && blanks.every((b) => open[b.id]);
  const setAll = (v) => setOpen(Object.fromEntries(blanks.map((b) => [b.id, v])));
  const hidePins = () => setOpen((o) => {
    const n = { ...o };
    for (const b of blanks) if (prog.mark[key(b.id)] === 'pin') n[b.id] = false;
    return n;
  });

  const ab = blanks.find((b) => b.id === active);
  const pool = ab?.kind === 'choice' ? getPool(p.pools, ab.pool) : null;
  const chips = ab && pool ? pickChoices(poolVals(pool), ab.answer) : null;
  const allFilled = blanks.every((b) => filled[b.id]);
  const touched = Object.values(open).some(Boolean) || Object.keys(filled).length > 0;
  const figures = p.figures.map((f, i) => <Figure key={i} f={f} page={p.page} />);

  return (
    <RichCtx.Provider value={{ renderBlank, notes: ch.notes }}>
      <h2 className="text-base font-bold">問{p.no}　{p.title}</h2>
      {p.page != null && <div className="text-xs text-slate-500">ワーク p.{p.page}</div>}
      {p.segments.length > 0 && (
        <div className="mt-3 rounded-2xl bg-white p-4 text-base leading-[2.4] ring-1 ring-slate-200"><Rich v={p.segments} /></div>
      )}
      {figures}
      {p.questions.length > 0 && <div className="mt-4 space-y-3">{p.questions.map((q) => <Question key={q.id} p={p} q={q} />)}</div>}
      {touched && <Extras p={p} ch={ch} />}
      <ReviewFlags review={p.review} />
      <TagChips tags={p.tags} />

      {mode === 'study' ? (
        <Thumb>
          {blanks.length > 0 && (
            <>
              <button type="button" onClick={hidePins} className={`${thumbBtn} bg-yellow-300 text-yellow-950`}>📌 要復習だけ隠す</button>
              <button type="button" onClick={() => setAll(!allOpen)} className={`${thumbBtn} flex items-center gap-1.5 bg-white text-slate-800 ring-1 ring-slate-300`}>{allOpen ? <><EyeOff size={18} />すべて隠す</> : <><Eye size={18} />すべて開く</>}</button>
            </>
          )}
          {!last && <button type="button" onClick={onNext} className={`${thumbBtn} flex items-center gap-1 bg-indigo-600 text-white`}>次の問題<ChevronRight size={18} /></button>}
        </Thumb>
      ) : (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white px-4 pt-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
          <div className="mx-auto max-w-lg">
            {blanks.length === 0 || allFilled ? (
              <div className="flex items-center gap-3">
                <p className="flex-1 text-sm font-bold text-emerald-700">{blanks.length ? '✓ 空欄はすべて完了' : '下の設問に答えてください'}</p>
                {!last && <button type="button" onClick={onNext} className={`${thumbBtn} bg-indigo-600 text-white`}>次の問題 ›</button>}
              </div>
            ) : !ab ? (
              <p className="text-sm text-slate-600">空欄をタップしてください。</p>
            ) : chips ? (
              <>
                <div className="mb-2 text-xs text-slate-500">空欄 {lab(ab.id) || '（無印）'} に入る語句は？</div>
                <div className="grid grid-cols-2 gap-2">
                  {chips.map((c) => {
                    const bad = (tried[ab.id] ?? []).includes(c);
                    return (
                      <button key={c} type="button" disabled={bad} onClick={() => choose(ab, c)}
                        className={`min-h-12 rounded-xl px-2 text-sm font-bold ${bad ? 'bg-rose-100 text-rose-700 line-through' : 'bg-indigo-600 text-white active:bg-indigo-700'}`}>
                        {bad && '✕ '}{c}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="mb-2 text-xs text-slate-500">空欄 {lab(ab.id) || '（無印）'}：頭の中で答えてから確認</div>
                {!peek ? (
                  <button type="button" onClick={() => setPeek(true)} className="h-12 w-full rounded-xl bg-indigo-600 font-bold text-white">答えを見る</button>
                ) : (
                  <div>
                    <div className="mb-2 rounded-lg bg-indigo-50 p-2 text-center font-bold text-indigo-900">{ab.answer ?? '（解答なし）'}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => fill(ab, true)} className="h-12 rounded-xl bg-emerald-600 font-bold text-white"><Check className="mr-1 inline" size={16} />合っていた</button>
                      <button type="button" onClick={() => fill(ab, false)} className="h-12 rounded-xl bg-rose-600 font-bold text-white">✕ 違った</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </RichCtx.Provider>
  );
}

export default function StageB({ list }) {
  const [i, setI] = useState(0);
  const [mode, setMode] = useState('study');
  if (!list.length) return <Empty />;
  const { item, ch } = list[i];
  const go = (d) => setI((x) => Math.min(list.length - 1, Math.max(0, x + d)));
  const seg = (m, text) => (
    <button type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={`h-11 flex-1 rounded-lg text-sm font-bold ${mode === m ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>{mode === m && '✓ '}{text}</button>
  );
  return (
    <Shell title="STAGE B 問題演習" pos={i + 1} total={list.length} onPrev={() => go(-1)} onNext={() => go(1)}
      sub={<div role="radiogroup" aria-label="モード" className="flex gap-1 rounded-xl bg-slate-200 p-1">{seg('study', 'さらうモード')}{seg('practice', '演習モード')}</div>}>
      <ProblemB key={item.id} p={item} ch={ch} mode={mode} onNext={() => go(1)} last={i === list.length - 1} />
    </Shell>
  );
}
