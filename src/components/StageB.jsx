import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, ChevronLeft, Lightbulb, Pin, RotateCcw, Sparkles, HelpCircle } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { clearBState, getBState, setBState } from '../lib/bstore.js';
import { useNav } from '../lib/nav.js';
import {
  blanksOf, bLabel, cLabel, chapterShort, dummiesFor, dummyHotIds, dummySource, dummyTitle, isMastered, noteIdsForText, unitKeys, walk,
} from '../lib/data.js';
import { getPool, lab, poolVals, splitByKeywords, circ } from '../lib/util.js';
import { Empty, ExplainBox, NoteBtn, Pills, Prose, QLabel, ReviewFlags, Seg, ShuffleBtns, TagChips, BottomPanel, PinBtn } from './ui.jsx';
import { Rich, RichCtx } from './rich.jsx';
import { Figure } from './Figures.jsx';
import { ProblemCtx, UnderlineQuotes } from './Quote.jsx';
import { IcFlame, IcNg, IcOk, IcPin } from './icons.jsx';

// ---------------------------------------------------------------------------
// 解説（explanations / memos）を、対応する空欄・設問に割り当てる。1件ずつ、そのすぐ下に出すため
// ---------------------------------------------------------------------------
function resolveExplanations(p) {
  const blankIds = new Set(blanksOf(p).map((b) => String(b.id)));
  const qById = new Map(p.questions.map((q) => [String(q.id), q]));
  const marks = new Set();
  walk([p.segments, p.figures], (o) => { if (o.type === 'keyword' && o.mark) marks.add(String(o.mark)); });
  const byBlank = {};
  const byQ = {};
  const rest = [];
  const add = (map, id, e) => { (map[id] ??= []).push(e); };
  for (const [arr, kind] of [[p.explanations ?? [], 'exp'], [p.memos ?? [], 'memo']]) {
    for (const e of arr) {
      const ref = String(e.ref ?? '');
      const item = { text: e.text, kind };
      let q;
      if (ref && blankIds.has(ref)) add(byBlank, ref, item);
      else if (ref && qById.has(ref)) add(byQ, qById.get(ref).id, item);
      else if (ref && marks.has(ref) && (q = p.questions.find((x) => x.prompt?.includes(`〔${ref}〕`) || x.label?.endsWith(ref)))) add(byQ, q.id, item);
      else if (ref && (q = p.questions.find((x) => x.label?.includes(ref)))) add(byQ, q.id, item);
      else rest.push(item);
    }
  }
  return { byBlank, byQ, rest };
}

// ---------------------------------------------------------------------------
// 空欄カプセル
// ---------------------------------------------------------------------------
function Cap({ b, text, mode, state, active, shaking, pinned, free, hasExp, expShown, onTap, onToggleExp, onPin, noteIds, notes, boxHere, expItems, capId, inPlace, judge }) {
  const { openNote } = useNav();
  const l = lab(b.id);
  const pre = ''; // 下線部の (a) の印は、本文側の帯（rich.jsx）に1つだけ出す
  // 長い答えでも画面の幅からはみ出さない（min(…, 100%)）。はみ出す分はカプセルの中で折り返す
  // showAnswer は、下の tools（ピン留めの条件）より前に宣言する（const の宣言前参照＝TDZ の ReferenceError で、赤シートの画面が真っ白になっていた）
  const showAnswer = mode === 'sheet' ? state === 'open' || state === 'ok' : !!state;
  const tools = [];
  if (hasExp) tools.push({ key: 'exp', bulb: true, label: '解説・知識を見る', expanded: expShown, run: onToggleExp, cls: `text-amber-500 ${expShown ? 'bg-amber-100' : 'active:bg-amber-100'}`, icon: <Lightbulb className="h-4 w-4" /> });
  else for (const id of noteIds) tools.push({ key: id, bulb: true, label: `${notes[id].title}の知識シートを開く`, run: () => openNote(notes[id]), cls: 'text-amber-500 active:bg-amber-100', icon: <Lightbulb className="h-4 w-4" /> });
  if (mode === 'sheet' && showAnswer) tools.push({ key: 'pin', label: pinned ? '要復習を外す' : '要復習にピン留め', run: onPin, cls: pinned ? 'bg-amber-100 text-amber-600' : 'text-slate-400 active:bg-slate-100', icon: <Pin className="h-4 w-4" /> });
  const width = { minWidth: `min(${Math.max(3.2, String(b.answer ?? '').length + 1.4) + tools.length * 1.6}em, 100%)`, scrollMarginTop: 220 };
  // 形で種類を区別する（色は正解・不正解・要復習などの状態に使う）：語群から選ぶ空欄＝丸いカプセル／自分で答える空欄＝角ばった四角の枠（点線）
  let cls = free ? 'border-2 border-dashed border-indigo-300 bg-white text-indigo-600 active:bg-indigo-50' : 'border border-indigo-200 bg-indigo-50 text-indigo-600 active:bg-indigo-100';
  if (shaking) cls = 'animate-shake border border-rose-400 bg-rose-100 text-rose-700';
  else if (showAnswer) {
    if (pinned) cls = 'border border-amber-400 bg-amber-100 text-amber-900';
    else if (state === 'shown' || state === 'open') cls = 'border border-indigo-300 bg-indigo-50 text-indigo-800';
    else if (mode === 'quiz' && state === 'peek') cls = 'border border-amber-300 bg-amber-50 text-amber-800';
    else if (mode === 'quiz' && state === 'ng') cls = 'border border-rose-300 bg-rose-100 text-rose-800';
    else cls = 'border border-emerald-300 bg-emerald-100/90 text-emerald-800';
  } else if (active) cls = 'border border-indigo-600 bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-300';

  const rating = state === 'ng' ? 'ng' : null;
  return (
    <>
      <span className="ml-0.5 mr-1.5 my-0.5 inline-flex max-w-full flex-col items-start align-baseline">
        <span className="inline-flex max-w-full items-center">
          <button id={capId} type="button" onClick={onTap} style={width} aria-label={showAnswer ? `空欄${l}：${text}${inPlace ? '（タップでOK／取り消し）' : ''}` : `空欄${l}${inPlace ? '：タップで答えを表示' : '：タップして選ぶ'}`}
            data-blank-kind={free ? 'free' : 'choice'}
            className={`inline-flex min-h-9 min-w-0 max-w-full items-center justify-center gap-1 px-2.5 py-0.5 text-left text-[15px] font-bold leading-snug transition-all ${free ? 'rounded-[3px]' : 'rounded-full'} ${cls}`}>
            {showAnswer ? (
              <span>{pinned && <IcPin className="mr-1" />}{state === 'ok' && inPlace && '✓ '}{pre}{text ?? '（解答なし）'}</span>
            ) : (
              <span className="flex items-center gap-1">
                {(l || pre || b.hint) && <span className="text-[11px] opacity-75">{pre}{l}{b.hint ? `${l || pre ? ' ' : ''}${b.hint}` : ''}</span>}
                <span>{inPlace ? 'タップ' : '？？？'}</span>
              </span>
            )}
            {/* 💡・📌は、空欄の枠の中（答えのすぐ右）に入れる。枠と一体なので、直後の助詞・読点に重ならず、文の途中で離れて折り返すこともない。
                解説があるときは、💡を押すと解説の箱が開き、その中から知識シートも開ける。解説がなく知識シートだけのときは、押すとシートが開く */}
            {tools.map((t) => (
              <span key={t.key} role="button" tabIndex={0} data-bulb={t.bulb ? '' : undefined} aria-label={t.label} aria-expanded={t.expanded}
                onClick={(e) => { e.stopPropagation(); t.run(); }}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); t.run(); } }}
                className={`-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors ${t.cls}`}>{t.icon}</span>
            ))}
          </button>
        </span>
        {/* 語群のない空欄：2回目のタップでOK。間違えたときだけ、答えのすぐ下の「✗違った」を押す */}
        {judge && showAnswer && state !== 'ok' && (
          <span className="mt-0.5 flex gap-0.5" role="group" aria-label={`空欄${l}の判定`}>
            <button type="button" aria-pressed={rating === 'ng'} onClick={judge.onNg}
              className={`min-h-8 whitespace-nowrap rounded-md px-1.5 text-[11px] font-bold transition-all active:scale-95 ${rating === 'ng' ? 'bg-rose-600 text-white' : 'border border-rose-300 bg-rose-50 text-rose-800'}`}>✗違った</button>
          </span>
        )}
      </span>
      {boxHere && expShown && hasExp && (
        <ExplainBox items={expItems}
          footer={noteIds.length > 0 && (
            <span className="mt-2 flex flex-wrap gap-1.5">{noteIds.map((id) => (
              <button key={id} type="button" data-note-link onClick={() => openNote(notes[id])} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 active:bg-amber-200">
                <Lightbulb className="h-3.5 w-3.5" />{notes[id].title}
              </button>
            ))}</span>
          )} />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// 設問（本文に空欄が無いもの）
// ---------------------------------------------------------------------------
const Label = ({ q }) => <QLabel label={q.label} />;

// 考える → 模範解答（キーワード強調）→ ◎／△／×（同じカードの中で完結）
function SelfJudge({ k, q, ex, sub, onJudged }) {
  const prog = useProgress();
  const [show, setShow] = useState(false);
  const rating = prog.wrong[k] ? 'ng' : prog.mark[k] === 'pin' ? 'pin' : prog.mark[k] === 'ok' ? 'ok' : null;
  useEffect(() => { onJudged?.(q.id, !!rating); }, [rating]); // eslint-disable-line react-hooks/exhaustive-deps
  const rate = (r) => {
    if (r === 'ok') prog.master(k, true);
    else if (r === 'pin') { prog.setWrong(k, false); prog.pin(k, true); } else prog.answer(k, false);
  };
  const parts = splitByKeywords(q.answer ?? '', q.keywords);
  const R = [['ok', '◎ バッチリ'], ['pin', '△ あやしい'], ['ng', '× もう一回']];
  const tone = { ok: 'border-emerald-600 bg-emerald-600 text-white', pin: 'border-amber-400 bg-amber-300 text-amber-950', ng: 'border-rose-600 bg-rose-600 text-white' };
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-indigo-600"><HelpCircle className="h-4 w-4" /><QLabel label={q.label} className="mr-1 text-indigo-600" />（要点タップ確認）</div>
      <p className="mb-3 text-base font-bold leading-relaxed text-slate-800"><Prose text={q.prompt} /></p>
      <UnderlineQuotes text={q.prompt} className="-mt-1 mb-3" />
      {!show ? (
        <button type="button" onClick={() => setShow(true)} aria-label="答えを確認" className="min-h-12 w-full rounded-xl bg-slate-100 py-3 text-sm font-bold text-slate-600 transition-colors active:bg-slate-200">{'\u00a0'}</button>
      ) : (
        <div className="animate-fade-in space-y-3">
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-3 text-[15px] leading-loose text-slate-800">
            {q.answer == null ? '（解答なし・紙面で確認）' : parts.map((x, i) => x.hit
              ? <span key={i} className="rounded bg-indigo-100 px-1 font-extrabold text-indigo-700">{x.text}</span>
              : <span key={i} className="whitespace-pre-line">{x.text}</span>)}
            {sub}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">理解度：</span>
            <div className="grid flex-1 grid-cols-3 gap-2">
              {R.map(([r, text]) => (
                <button key={r} type="button" aria-pressed={rating === r} onClick={() => rate(r)}
                  className={`min-h-11 rounded-lg border px-1 py-2 text-xs font-bold transition-all active:scale-95 ${rating === r ? tone[r] : 'border-slate-200 bg-white text-slate-600'}`}>{text}</button>
              ))}
            </div>
          </div>
          <ExplainBox items={ex} />
        </div>
      )}
    </div>
  );
}

// 語群のない語句：答えと「合っていた／違った」を同じ場所・同じ高さに出す（2段階にしない）
function AnswerJudge({ k, q, ex, onJudged, sheet = false }) {
  const prog = useProgress();
  const [open, setOpen] = useState(false);
  const rating = prog.wrong[k] ? 'ng' : prog.mark[k] === 'ok' ? 'ok' : null;
  useEffect(() => { onJudged?.(q.id, !!rating); }, [rating]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <p className="mb-3 text-base font-bold leading-relaxed text-slate-800"><Label q={q} /><Prose text={q.prompt} /></p>
      <UnderlineQuotes text={q.prompt} className="-mt-1 mb-3" />
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label={open ? '答えを隠す' : '答えを見る'}
        className={`mb-2 min-h-12 w-full rounded-xl px-3 py-3 text-center text-lg font-bold transition-all ${open ? 'bg-indigo-50 text-indigo-800' : 'bg-rose-500/90 text-white/90'}`}>
        {open ? (q.answer ?? '（解答なし・紙面で確認）') : '\u00a0'}
      </button>
      {/* 答えを開くまで、自己判定のボタンは出さない（演習・さらうとも） */}
      {open && <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={rating === 'ok'} onClick={() => { setOpen(true); prog.master(k, true); }}
          className={`min-h-12 rounded-xl text-sm font-bold transition-all active:scale-95 ${rating === 'ok' ? 'bg-emerald-600 text-white' : 'border border-emerald-300 bg-emerald-50 text-emerald-800'}`}>✓ 合っていた</button>
        <button type="button" aria-pressed={rating === 'ng'} onClick={() => { setOpen(true); prog.answer(k, false); }}
          className={`min-h-12 rounded-xl text-sm font-bold transition-all active:scale-95 ${rating === 'ng' ? 'bg-rose-600 text-white' : 'border border-rose-300 bg-rose-50 text-rose-800'}`}>✗ 違った</button>
      </div>}
      {rating && <div className="mt-2"><ExplainBox items={ex} /></div>}
    </div>
  );
}

// 選択式：選んだ瞬間に ⭕／❌。間違えたら揺れて、もう一度選べる
function ChoiceQ({ p, ch, q, k, ex, onJudged }) {
  const prog = useProgress();
  const multi = q.type === 'multi_choice';
  const want = q.answerKeys ?? [];
  const [sel, setSel] = useState([]);
  const [tries, setTries] = useState(0);
  const [done, setDone] = useState(false);
  const [peeked, setPeeked] = useState(false);
  const [shake, setShake] = useState(null);
  const [bad, setBad] = useState(() => new Set());
  useEffect(() => { onJudged?.(q.id, done); }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  const opts = Object.entries(q.options ?? {});
  const same = (a) => a.length === want.length && a.every((x) => want.includes(x));
  const record = (ok) => { if (tries === 0) prog.answer(k, ok); setTries((t) => t + 1); };
  const buzz = (id) => { setShake(id); setTimeout(() => setShake(null), 400); };

  const tap = (key) => {
    if (done) return;
    if (!multi) {
      if (want.includes(key)) { setSel([key]); record(true); setDone(true); } else { setBad((s) => new Set(s).add(key)); record(false); buzz(key); }
    } else setSel((s) => (s.includes(key) ? s.filter((x) => x !== key) : [...s, key]));
  };
  const check = () => {
    if (same(sel)) { record(true); setDone(true); } else { record(false); buzz('multi'); }
  };
  const peek = () => { record(false); setPeeked(true); setDone(true); setSel(want); }; // 答えを見たら誤答として記録（初回のみ。既に誤答済みならそのまま）

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
      <div className="mb-3 text-base font-bold leading-relaxed text-slate-800">
        <Label q={q} /><Prose text={q.prompt} />
        {q.negated && <span className="ml-1 rounded bg-rose-100 px-1.5 py-0.5 text-xs text-rose-700">適当でないもの</span>}
        {multi && <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">すべて選ぶ</span>}
      </div>
      <UnderlineQuotes text={q.prompt} className="-mt-1 mb-3" />
      <div className="grid grid-cols-1 gap-2">
        {opts.map(([key, text]) => {
          const isAns = want.includes(key);
          const on = sel.includes(key);
          const isBad = bad.has(key);
          let cls = on ? 'border-indigo-500 bg-indigo-50 text-indigo-900' : 'border-slate-200 bg-slate-50 text-slate-700 active:bg-slate-100';
          let tag = null;
          if (done && isAns) { cls = 'border-emerald-400 bg-emerald-50 text-emerald-800'; tag = peeked ? '正解' : <><IcOk /> 正解！</>; }
          else if (isBad) { cls = 'border-rose-400 bg-rose-50 text-rose-800'; tag = <><IcNg /> 不正解</>; }
          else if (done) cls = 'border-slate-200 bg-white text-slate-400';
          const nids = done && !multi ? noteIdsForText(text, ch, p.id) : [];
          return (
            <div key={key} className={`flex items-center gap-1 ${shake === key ? 'animate-shake' : ''}`}>
              <button type="button" disabled={done || isBad} onClick={() => tap(key)} aria-pressed={on}
                className={`flex min-h-12 flex-1 items-center justify-between gap-2 rounded-xl border p-3 text-left text-[15px] font-bold transition-all ${cls}`}>
                <span><span className="mr-1.5">{key}.</span>{text}</span>
                {tag && <span className="shrink-0 text-xs">{tag}</span>}
              </button>
              {nids.length > 0 && <NoteBtn ids={nids.slice(0, 1)} notes={ch.notes} />}
            </div>
          );
        })}
      </div>
      {multi && !done && (
        <button type="button" disabled={!sel.length} onClick={check} className={`mt-3 min-h-12 w-full rounded-xl bg-indigo-600 text-sm font-bold text-white transition-all disabled:opacity-40 ${shake === 'multi' ? 'animate-shake' : ''}`}>答え合わせ</button>
      )}
      {multi && !done && tries > 0 && <p className="mt-2 text-center text-sm font-bold text-rose-600"><IcNg /> 組み合わせが違います。もう一度選び直せます</p>}
      {!done && (
        <button type="button" onClick={peek} data-peek className="mt-3 min-h-12 w-full rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700 active:bg-slate-200">わからないので答えを見る</button>
      )}
      {done && (
        <div className="animate-fade-in mt-2 space-y-1.5">
          <p className={`text-sm font-bold ${peeked ? 'text-slate-600' : 'text-emerald-700'}`}>{peeked ? `答えを見ました：${want.join('、') || '（解答なし）'}` : <><IcOk /> 正解！</>}</p>
          <ExplainBox items={ex} />
        </div>
      )}
    </div>
  );
}

function Question({ p, ch, q, ex, onJudged, mode }) {
  const k = `${p.id}#${q.id}`;
  if (q.type === 'choice' || q.type === 'multi_choice') return <ChoiceQ p={p} ch={ch} q={q} k={k} ex={ex} onJudged={onJudged} />;
  if (q.type === 'short_text') {
    const sub = q.answerCode ? <div className="mt-1 text-xs text-indigo-700">表の記号：{q.answerCode}</div> : null;
    return <SelfJudge k={k} q={q} ex={ex} sub={sub} onJudged={onJudged} />;
  }
  return <AnswerJudge k={k} q={q} ex={ex} onJudged={onJudged} sheet={mode === 'sheet'} />;
}

// ---------------------------------------------------------------------------
// ダミー選択肢「ついでに回収」パネル
// ---------------------------------------------------------------------------
function DummyPanel({ p, ch }) {
  const { jump } = useNav();
  const list = useMemo(() => dummiesFor(p, ch), [p, ch]);
  const [openSet, setOpenSet] = useState(() => new Set());
  if (!list.length) return null;
  const toggle = (i) => setOpenSet((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return (
    <div className="mt-5 rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4">
      <div className="mb-1 flex items-center gap-1.5 text-sm font-extrabold text-amber-800"><Sparkles className="h-4 w-4 text-amber-500" />ダミー選択肢「ついでに回収」チップ</div>
      <p className="mb-3 text-xs text-amber-700/90">正解にならなかった選択肢こそ共テで狙われる！タップして1行で正体を回収しよう。</p>
      <div className="space-y-2">
        {list.map((d, i) => {
          const isOpen = openSet.has(i);
          const hot = dummyHotIds(d);
          return (
            <div key={d.id ?? i} className="overflow-hidden rounded-xl border border-amber-200/70 bg-white shadow-sm">
              <button type="button" aria-expanded={isOpen} onClick={() => toggle(i)} className="flex min-h-12 w-full items-center justify-between gap-2 p-3 text-left">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">{dummySource(d, p)}</span>
                  <span className="text-sm font-bold text-slate-800">{dummyTitle(d) || 'ダミー'}</span>
                  {hot.map((id) => <span key={id} className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700"><IcFlame className="mr-0.5" />{cLabel(ch.stageC.find((x) => x.id === id) ?? { section: '?', no: '?' })}で出題あり</span>)}
                </span>
                <ChevronRight className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
              </button>
              {isOpen && (
                <div className="animate-fade-in border-t border-slate-100 bg-slate-50/50 px-3 pb-3 pt-1 text-sm text-slate-600">
                  <p className="mt-2 leading-relaxed"><Prose text={d.desc} /></p>
                  {d.origin === 'ai' && <p className="mt-1 text-[11px] text-slate-400">※ 冊子に解説が無いため、一般知識で補った説明です</p>}
                  {hot.map((id) => (
                    <button key={id} type="button" onClick={() => jump(id)} className="mt-2 mr-2 inline-flex min-h-9 items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm active:bg-rose-700">
                      <IcFlame className="mr-0.5" />{cLabel(ch.stageC.find((x) => x.id === id) ?? { section: '?', no: '?' })}で出題あり<ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1問ぶんの画面
// ---------------------------------------------------------------------------
const initialState = { solved: {}, open: {}, shOk: {}, exp: {}, where: {}, active: null };

// 保存してあった画面の状態を開き直すときの下ごしらえ。
//   ・選択中の空欄（active）は引き継がない
//   ・赤シートの「OK」の印は、進捗の記録（習得済み）と合っているものだけ引き継ぐ
//     （進捗のリセット・まちがい消去・ピン留めで習得済みが外れていたら、OK の印も外す。空欄は開いたまま）
const restoreB = (saved, p, prog) => {
  if (!saved) return initialState;
  const isOk = (id) => prog.mark[`${p.id}#${id}`] === 'ok' && !prog.wrong[`${p.id}#${id}`];
  const shOk = Object.fromEntries(Object.entries(saved.shOk ?? {}).map(([id, v]) => [id, !!v && isOk(id)]));
  return { ...initialState, ...saved, shOk, active: null };
};

// 語群（選択肢）のある空欄か。無ければ「タップした瞬間にその場へ答えを出す」空欄になる
const chipsOf = (p, b) => {
  const pool = getPool(p.pools, b.pool);
  return pool ? [...new Set(poolVals(pool))] : null;
};

function ProblemB({ p, ch, mode, filter, saved, onSave, onPrev, onNext, onEnd, batchSize, hasPrev, hasNext }) {
  const prog = useProgress();
  const personOnly = filter === 'person';
  // 「人物名だけ」のときは、人物名の空欄だけを出題する。ほかの空欄は答えを表示した状態にする
  const blanks = useMemo(() => (personOnly ? blanksOf(p).filter((x) => x.cat === 'person') : blanksOf(p)), [p, personOnly]);
  const expl = useMemo(() => resolveExplanations(p), [p]);
  const [st, setSt] = useState(() => restoreB(saved, p, prog));
  const [shake, setShake] = useState(null);
  const [badChips, setBadChips] = useState({}); // 空欄ごとに、まちがえて選んだ語群チップ（正解は表示しない）
  // 設問ごとの判定済みか（設問に紐づかない「この問題の解説」を、全設問の判定後に出すため）
  const [judged, setJudged] = useState({});
  const onJudged = useCallback((id, v) => setJudged((j) => (!!j[id] === v ? j : { ...j, [id]: v })), []);
  const allJudged = p.questions.every((q) => judged[q.id]); // 設問が1つも無ければ true（最初から出す）
  const patch = (fn) => setSt((s) => ({ ...s, ...fn(s) }));
  useEffect(() => { onSave(st); }, [st]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = (id) => `${p.id}#${id}`;
  const units = unitKeys('B', p);
  const hasChips = (b) => !!chipsOf(p, b)?.length;
  // 同じ空欄IDが文中に2回出てくるとき、何回目の出現か（答え表示・判定・解説は、押した側の1か所に出す）
  const occ = useMemo(() => {
    const m = new Map();
    const cnt = {};
    walk([p.segments, p.figures], (o) => { if (o.type === 'blank') { cnt[o.id] = (cnt[o.id] ?? -1) + 1; m.set(o, cnt[o.id]); } });
    return m;
  }, [p]);

  // モードを切り替えたら、選択中の空欄は閉じる
  useEffect(() => { patch(() => ({ active: null })); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = mode === 'quiz' ? st.active : null;
  const ab = blanks.find((b) => b.id === active) ?? null;

  useEffect(() => {
    if (!ab) return;
    document.getElementById(`cap-${p.id}-${ab.id}-0`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  const nextAfter = (id, solved) => {
    const i = blanks.findIndex((b) => b.id === id);
    const order = [...blanks.slice(i + 1), ...blanks.slice(0, i)];
    return order.find((b) => !solved[b.id] && hasChips(b))?.id ?? null; // 自動で進むのは語群のある空欄だけ
  };
  const finish = (b, how) => {
    const solved = { ...st.solved, [b.id]: how };
    setSt((s) => ({ ...s, solved, active: nextAfter(b.id, solved) }));
  };
  // 初回の答えだけを記録する（誤答→要復習に入る。同じ画面で後から正解しても外さない。外れるのは、次に開いたときの初回正解や✓OK＝既存の仕組みどおり）
  const tried = useRef(new Set());
  const choose = (b, v) => {
    const first = !tried.current.has(b.id);
    tried.current.add(b.id);
    if (v === b.answer) { if (first) prog.answer(key(b.id), true); finish(b, 'ok'); }
    else {
      if (first) prog.answer(key(b.id), false);
      setBadChips((m) => ({ ...m, [b.id]: [...(m[b.id] ?? []), v] }));
      setShake(b.id); setTimeout(() => setShake(null), 400);
    }
  };
  // 語群のない空欄：間違えたとき用の「✗違った」（押したときだけ誤答として記録する）
  const judgeNg = (b) => { prog.answer(key(b.id), false); patch((s) => ({ solved: { ...s.solved, [b.id]: 'ng' } })); };
  const peek = (b) => { prog.answer(key(b.id), false); tried.current.add(b.id); finish(b, 'peek'); }; // 答えを見たら誤答として記録し要復習へ
  // OKにしたあと、次の未解答の空欄へ（語群のある空欄は語群を開き、語群のない空欄はそこまでスクロール）
  const goNextBlank = (id, solved) => {
    const i = blanks.findIndex((b) => b.id === id);
    const nb = [...blanks.slice(i + 1), ...blanks.slice(0, i)].find((b) => !solved[b.id]);
    if (!nb) return;
    if (hasChips(nb)) patch(() => ({ active: nb.id }));
    else setTimeout(() => document.getElementById(`cap-${p.id}-${nb.id}-0`)?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 30);
  };

  // 赤シート方式：1回目のタップ＝答えを出す／2回目＝OK（習得済み）／もう一度＝OKを取り消す。解説は💡で開く（空欄のタップでは開かない）
  const tapCap = (b, n = 0) => {
    const k = key(b.id);
    if (mode === 'sheet') {
      const open = !!st.open[b.id];
      const ok = !!st.shOk?.[b.id];
      if (!open) patch((s) => ({ open: { ...s.open, [b.id]: true }, where: { ...s.where, [b.id]: n } }));
      else if (!ok) { prog.master(k, true); patch((s) => ({ shOk: { ...s.shOk, [b.id]: true }, where: { ...s.where, [b.id]: n } })); }
      else { prog.master(k, false); patch((s) => ({ shOk: { ...s.shOk, [b.id]: false } })); }
      return;
    }
    if (!hasChips(b)) {
      const cur = st.solved[b.id];
      if (!cur) patch((s) => ({ solved: { ...s.solved, [b.id]: 'shown' }, where: { ...s.where, [b.id]: n } }));
      else if (cur === 'ok') { prog.master(k, false); patch((s) => ({ solved: { ...s.solved, [b.id]: 'shown' }, where: { ...s.where, [b.id]: n } })); }
      else {
        prog.master(k, true);
        const solved = { ...st.solved, [b.id]: 'ok' };
        patch((s) => ({ solved: { ...s.solved, [b.id]: 'ok' }, where: { ...s.where, [b.id]: n } }));
        goNextBlank(b.id, solved);
      }
      return;
    }
    if (st.solved[b.id]) patch((s) => ({ where: { ...s.where, [b.id]: n } })); else patch(() => ({ active: b.id }));
  };
  // 解説は、押したときだけ開く（空欄を押しただけでは開かない）
  const toggleExp = (id) => patch((s) => ({ exp: { ...s.exp, [id]: !(s.exp[id] ?? false) } }));

  const renderBlank = (s) => {
    if (personOnly && s.cat !== 'person') {
      return <span data-blank-shown className="font-bold text-slate-900 underline decoration-slate-300 decoration-2 underline-offset-4">{s.answer ?? '（解答なし）'}</span>;
    }
    const b = blanks.find((x) => x.id === s.id) ?? s;
    const k = key(b.id);
    const n = occ.get(s) ?? 0;
    const place = !hasChips(b);
    const state = mode === 'sheet' ? (st.open[b.id] ? (st.shOk?.[b.id] ? 'ok' : 'open') : null) : st.solved[b.id];
    const nIds = noteIdsForText(b.answer, ch, p.id);
    const items = expl.byBlank[b.id];
    const here = (st.where[b.id] ?? 0) === n;
    return (
      <Cap b={b} free={place} text={b.answer} mode={mode} state={state} active={active === b.id} shaking={shake === b.id}
        inPlace={mode === 'sheet' || place} judge={mode === 'quiz' && place && here ? { onNg: () => judgeNg(b) } : null}
        pinned={prog.mark[k] === 'pin'} hasExp={!!items?.length} expShown={st.exp[b.id] ?? false}
        onTap={() => tapCap(b, n)} onToggleExp={() => { patch((x) => ({ where: { ...x.where, [b.id]: n } })); toggleExp(b.id); }} onPin={() => prog.pin(k, prog.mark[k] !== 'pin')}
        noteIds={nIds} notes={ch.notes} boxHere={here} expItems={items} capId={`cap-${p.id}-${b.id}-${n}`} />
    );
  };

  const reset = () => { setSt(initialState); };
  const allPinned = units.length > 0 && units.every((u) => prog.mark[u] === 'pin');
  const anyPin = units.some((u) => prog.mark[u] === 'pin');
  const done = isMastered('B', p, prog);
  const okCount = units.filter((u) => prog.mark[u] === 'ok' && !prog.wrong[u]).length;
  const chips = ab ? chipsOf(p, ab) : null;
  // 語群のうち、ほかの空欄の答えとしてすでに使った語句（まだ解いていない空欄の答えでもあるものは、使用済みにしない）
  const usedChips = useMemo(() => {
    const solvedAns = new Set(blanks.filter((b) => b.id !== ab?.id && ['ok', 'peek'].includes(st.solved[b.id])).map((b) => b.answer));
    const needed = new Set(blanks.filter((b) => b.id === ab?.id || !['ok', 'peek'].includes(st.solved[b.id])).map((b) => b.answer));
    return new Set([...solvedAns].filter((a) => !needed.has(a)));
  }, [blanks, st.solved, ab]);
  const anyChips = blanks.some(hasChips);
  const anyPlace = blanks.some((b) => !hasChips(b));

  return (
    <ProblemCtx.Provider value={p}>
    <RichCtx.Provider value={{ renderBlank, notes: ch.notes, ch, ownerId: p.id }}>
      <div className="mb-3 flex items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-extrabold leading-snug text-slate-900">{bLabel(p)}　{p.title}</h2>
          {p.page != null && <div className="text-xs text-slate-400">ワーク p.{p.page}</div>}
          {done ? <p className="text-xs font-bold text-emerald-700" data-b-status="ok">✓ 習得済み</p>
            : okCount > 0 && <p className="text-xs font-bold text-amber-700" data-b-status="partial">途中（{okCount}／{units.length}）</p>}
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={reset} aria-label="この問題をやり直す" title="やり直す" className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 active:bg-slate-50"><RotateCcw className="h-4 w-4" /></button>
          <PinBtn on={anyPin} onClick={() => prog.pin(units, !allPinned)} label={anyPin ? '要復習を外す' : '要復習にピン留め'} />
        </div>
      </div>

      {blanks.length > 0 && (
        <p className="mb-2 px-1 text-xs text-slate-500">
          {mode === 'quiz'
            ? (anyChips && anyPlace ? '丸い空欄は、タップして下の語群から選びます。四角い点線の空欄は、1タップで答え → もう1タップでOK（間違えたときは「✗違った」）。'
              : anyPlace ? '四角い点線の空欄は、1タップでその場に答え → もう1タップでOK。間違えたときは「✗違った」を押します。'
                : '空欄をタップ → 下の語群から選びます。正解すると次の空欄へ自動で進みます。')
            : <>空欄を1タップで答えを表示 → もう1タップでOK（もう一度で取り消し）。開いた空欄の <IcPin className="text-amber-600" /> で要復習にできます。</>}
        </p>
      )}

      {p.segments.length > 0 && p.segments.some((s) => s.type !== 'text' || (s.value ?? '').trim()) && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 text-base leading-[2.3] text-slate-800 shadow-sm"><Rich v={p.segments} trim breaks /></div>
      )}
      {p.figures.map((f, i) => <Figure key={i} f={f} page={p.page} />)}

      {p.questions.length > 0 && (
        <div className="mt-4 space-y-3">
          {p.questions.map((q) => <Question key={q.id} p={p} ch={ch} q={q} ex={expl.byQ[q.id]} onJudged={onJudged} mode={mode} />)}
        </div>
      )}
      {expl.rest.length > 0 && allJudged && <div className="mt-4"><div className="mb-1 text-xs font-bold text-slate-500">この問題の解説</div><ExplainBox items={expl.rest} /></div>}

      <DummyPanel p={p} ch={ch} />
      <ReviewFlags review={p.review} />
      <TagChips tags={p.tags} />

      <div className="mt-6 flex items-center justify-between gap-3">
        <button type="button" disabled={!hasPrev} onClick={onPrev} className="flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-600 active:bg-slate-50 disabled:opacity-30"><ChevronLeft className="h-4 w-4" />前の問題</button>
        <button type="button" disabled={!hasNext && !onEnd} data-next-or-end onClick={hasNext ? onNext : onEnd} className={`flex min-h-12 flex-1 items-center justify-center gap-1 rounded-2xl text-sm font-bold active:scale-95 disabled:opacity-30 ${done ? 'bg-emerald-600 text-white' : 'bg-indigo-600 text-white'}`}>{!hasNext && onEnd ? `次の${batchSize}問へ` : done ? '✓ 次の問題へ' : '次の問題'}<ChevronRight className="h-4 w-4" /></button>
      </div>

      {/* 選択チップ：画面下のポップオーバー（本文の最後にこの分の余白を自動で入れる） */}
      {mode === 'quiz' && ab && chips && (
        <BottomPanel>
          <div className="mb-2.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-sm font-extrabold text-indigo-600">
              <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-500" />
              空欄 [{lab(ab.id) || ab.hint || '無印'}] を選択
            </span>
            <button type="button" onClick={() => patch(() => ({ active: null }))} className="min-h-9 px-2 text-sm font-semibold text-slate-400 active:text-slate-600">閉じる</button>
          </div>
          {(badChips[ab.id]?.length ?? 0) > 0 && <p className="mb-2 text-sm font-bold text-rose-600" data-chip-wrong><IcNg /> 違います（要復習に入りました）。もう一度選べます</p>}
          <div className="flex flex-wrap gap-2">
            {chips.map((c, ci) => (badChips[ab.id]?.includes(c)
              ? <button key={`${c}:${ci}`} type="button" disabled data-chip-bad aria-label={`${c}（不正解）`} className="min-h-11 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-bold text-rose-400 line-through">✕ {c}</button>
              : usedChips.has(c)
              ? <button key={`${c}:${ci}`} type="button" disabled data-chip-used aria-label={`${c}（使用済み）`} className="min-h-11 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm font-bold text-slate-400 line-through">{c}</button>
              : <button key={`${c}:${ci}`} type="button" onClick={() => choose(ab, c)} className="min-h-11 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-sm font-bold text-indigo-900 transition-all active:scale-95 active:bg-indigo-100">{c}</button>
            ))}
          </div>
          <button type="button" onClick={() => peek(ab)} data-peek className="mt-3 min-h-12 w-full rounded-xl border border-slate-300 bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700 active:bg-slate-200">わからないので答えを見る</button>
        </BottomPanel>
      )}
    </RichCtx.Provider>
    </ProblemCtx.Provider>
  );
}

// ---------------------------------------------------------------------------
// 問題ごとの画面の状態（ステージを切り替えて戻ってきても、解いた空欄の表示が残る）は lib/bstore.js に保存する。
// 再読み込みしても、ホームから「すぐ演習に戻る」で開き直しても残る
// 要復習・タグから開いたときは、前に解いた画面の状態（解いた空欄の表示）を捨てて、未回答の状態で開く
export const resetSavedB = (id) => clearBState(id);

// bMode / setBMode … モード（演習／赤シート）は App が持ち、位置の保存（kokyo-position-v1）に入れて、開き直しても引き継ぐ
export default function StageB({ filter, list, activeId, setActiveId, shuffled, onShuffle, onUnshuffle, local, onBatchEnd, batchSize, bMode, setBMode }) {
  const prog = useProgress();
  const [localMode, setLocalMode] = useState('quiz'); // 'quiz'（演習）| 'sheet'（さらう）。App から渡されないときだけ使う
  const mode = bMode ?? localMode;
  const setMode = setBMode ?? setLocalMode;
  if (!list.length) return <Empty message="STAGE B に表示できる問題がありません（要復習フィルタや絞り込みを確認してください）。" />;
  const idx = Math.max(0, list.findIndex((e) => e.item.id === activeId));
  const { item, ch } = list[idx];
  const go = (d) => { setActiveId(list[idx + d]?.item.id); window.scrollTo?.({ top: 0, behavior: 'auto' }); };
  const pills = list.map((e) => ({
    id: e.item.id,
    label: bLabel(e.item),
    sub: e.item.title,
    chapter: { id: e.ch.chapterId, label: chapterShort(e.ch, local) },
    done: isMastered('B', e.item, prog),
    paper: e.item.figures.some((f) => f.type === 'unsupported'),
  }));
  return (
    <div className="pb-8">
      <div className="flex items-start gap-1.5">
        <Pills flush items={pills} activeId={item.id} onPick={(id) => { setActiveId(id); window.scrollTo?.({ top: 0, behavior: 'auto' }); }} />
        <ShuffleBtns shuffled={shuffled} onShuffle={onShuffle} onUnshuffle={onUnshuffle} />
      </div>
      <div className="mb-3">
        <Seg label="モード" value={mode} set={setMode} items={[['quiz', '演習（選択）'], ['sheet', '赤シート', null, 'text-rose-600']]} />
      </div>
      <ProblemB key={item.id} p={item} ch={ch} mode={mode} filter={filter} saved={getBState(item.id)} onSave={(s) => setBState(item.id, s)}
        onPrev={() => go(-1)} onNext={() => go(1)} onEnd={onBatchEnd} batchSize={batchSize} hasPrev={idx > 0} hasNext={idx < list.length - 1} />
    </div>
  );
}
