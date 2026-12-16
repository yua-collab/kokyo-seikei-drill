import { useMemo, useRef, useState } from 'react';
import { ChevronRight, Lightbulb, Pin, RotateCcw } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { blanksOf, bLabel, cLabel, chapterShort, dummiesAskedIn, dummyTitle, isMastered, noteIdsForChoice, INDEX } from '../lib/data.js';
import { clearCAns, getCAns, setCAns } from '../lib/cstore.js';
import { circ, getPool, isObj, lab, poolVals } from '../lib/util.js';
import { Empty, NoteBtn, Pills, PinBtn, Prose, ReviewFlags, ShuffleBtns, TagChips } from './ui.jsx';
import { Figure } from './Figures.jsx';
import { Rich, RichCtx } from './rich.jsx';
import { UnderlineQuotes } from './Quote.jsx';
import { BulbMark, IcFile, IcFlame, IcNg, IcOk } from './icons.jsx';

// 「該当しないものを選べ」のように、選択肢が「その分類に当てはまるか」を問う問題では、
// 解説の頭の「正しい。／誤り。」を「該当する／該当しない」の見出しに読み替える（本文はそのまま）。問題文から自動で決める
const NEG_CLASS = /(該当しない|当てはまらない|あてはまらない|当たらない|あたらない|含まれない|属さない|属しない|分類されない)/;
export const askLabels = (prompt) => (NEG_CLASS.test(String(prompt ?? '')) ? { yes: '該当する', no: '該当しない' } : null);
function splitHead(text, labels) {
  const m = labels && /^(正しい|誤り)[。．]\s*/.exec(String(text ?? ''));
  return m ? { head: m[1] === '正しい' ? labels.yes : labels.no, body: String(text).slice(m[0].length) } : { head: null, body: String(text ?? '') };
}
function ExText({ text, labels }) {
  const { head, body } = splitHead(text, labels);
  return (
    <span className="min-w-0 flex-1">
      {head && <span data-ex-head className="mr-1.5 rounded bg-slate-200 px-1.5 py-0.5 align-baseline text-xs font-extrabold text-slate-800">{head}</span>}
      <Prose text={body} />
    </span>
  );
}

// ---- 共通：出典バッジ（問題の上）・問題文・関連する知識シート・B のダミーから出題された印 ----
function Head({ p, ch, kindLabel }) {
  const { openNote, jump } = useNav();
  const s = p.source;
  const src = s ? [s.label, s.year && !String(s.label).includes(String(s.year)) ? `${s.year}年` : null].filter(Boolean).join('　') : '';
  const prog = useProgress();
  const pinned = prog.mark[p.id] === 'pin';
  const asked = dummiesAskedIn(p);
  const notes = Object.values(ch.notes ?? {}).filter((n) => (n.relatedIds ?? []).includes(p.id));
  return (
    <>
      <div className="mb-1 flex items-start justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {src && <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">{src}</span>}
        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">{cLabel(p)}</span>
        {kindLabel && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">{kindLabel}</span>}
      </div>
      <PinBtn on={pinned} onClick={() => prog.pin(p.id, !pinned)} label={pinned ? '要復習を外す' : '要復習にピン留め'} />
      </div>
      <div className="text-xs text-slate-400">{p.sectionTitle}{p.page != null && `　ワーク p.${p.page}`}</div>
      <div className="mt-1.5 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <p className="text-base font-bold leading-relaxed text-slate-900"><Prose text={p.prompt} /></p>
        <UnderlineQuotes text={p.prompt} p={p} />
      </div>
      {(p.figures ?? []).map((f, i) => <Figure key={i} f={f} page={p.page} />)}
      {asked.map((d) => (
        <button key={d.id ?? d.term} type="button" onClick={() => jump(d.forId)} className="mt-2 flex min-h-10 w-full items-center justify-between rounded-xl bg-rose-50 px-3 py-2 text-left text-xs font-bold text-rose-700 active:bg-rose-100">
          <span><IcFlame className="mr-0.5" />{INDEX.get(d.forId) ? bLabel(INDEX.get(d.forId).item) : 'B'} のダミー選択肢「{dummyTitle(d)}」から出題！</span><ChevronRight className="h-4 w-4 shrink-0" />
        </button>
      ))}
      {notes.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {notes.map((n) => (
            <button key={n.id} type="button" onClick={() => openNote(n)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 active:bg-amber-200"><Lightbulb className="h-3.5 w-3.5" />{n.title}</button>
          ))}
        </div>
      )}
    </>
  );
}

// ---- 答え合わせ後の「要復習」「次の問題」（画面下に固定せず、本文の続きに置く）----
function After({ k, onNext, last, onRetry, endLabel }) {
  const prog = useProgress();
  const pinned = prog.mark[k] === 'pin';
  return (
    <div className="animate-fade-in mt-5 grid grid-cols-2 gap-3">
      <button type="button" aria-pressed={pinned} onClick={() => prog.pin(k, !pinned)}
        className={`flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border text-sm font-bold active:scale-95 ${pinned ? 'border-amber-300 bg-amber-100 text-amber-900' : 'border-amber-200 bg-amber-50 text-amber-700'}`}><Pin className="h-4 w-4" />{pinned ? '要復習にした' : '要復習にする'}</button>
      <button type="button" disabled={last} data-next-or-end onClick={onNext} className="flex min-h-12 items-center justify-center gap-1 rounded-2xl bg-indigo-600 text-sm font-bold text-white shadow-md shadow-indigo-200 active:scale-95 disabled:opacity-30">{endLabel ?? '次の問題'}<ChevronRight className="h-4 w-4" /></button>
      {onRetry && <button type="button" data-retry onClick={onRetry} className="col-span-2 flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-600 active:bg-slate-50"><RotateCcw className="h-4 w-4" />解き直す（選択と解説をリセット）</button>}
    </div>
  );
}

const Result = ({ ok }) => (
  <p className={`animate-fade-in mt-3 rounded-xl p-3 text-center font-bold ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{ok ? <><IcOk /> 正解！</> : <><IcNg /> 不正解</>}</p>
);

// 答え方の切替（割り当て／本番マーク）。ここだけ小さめ
function Seg({ value, set, items, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-2 inline-flex gap-0.5 rounded-lg bg-slate-200/70 p-0.5">
      {items.map(([v, t, icon]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => set(v)}
          className={`flex min-h-8 items-center justify-center gap-1 rounded-md px-2.5 text-[11px] font-bold transition-all ${value === v ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'}`}>{icon}{t}</button>
      ))}
    </div>
  );
}

// ---- 本番マーク（①〜⑥）の選択肢一覧：番号に応じた丸数字を出す ----
function MarkList({ p, fmt, picked, done, onPick }) {
  return (
    <div className="mt-3 space-y-2">
      {p.markOptions.map((o, i) => {
        const n = i + 1;
        let cls = picked === n ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white';
        let tag = null;
        if (done) {
          if (n === p.correctMark) { cls = 'border-emerald-500 bg-emerald-50'; tag = 'ok'; }
          else if (picked === n) { cls = 'border-rose-500 bg-rose-50'; tag = 'ng'; }
        }
        return (
          <button key={i} type="button" disabled={done} onClick={() => onPick(n)} className={`flex min-h-12 w-full items-center gap-2 rounded-xl border-2 px-3 py-2 text-left text-[15px] font-bold transition-all active:scale-[0.99] ${cls}`}>
            <span className="text-lg">{circ(n)}</span><span className="flex-1">{fmt(o)}</span><span>{tag === 'ok' ? <IcOk /> : tag === 'ng' ? <IcNg /> : null}</span>
          </button>
        );
      })}
    </div>
  );
}

// 本番マーク ⇄ 直接割り当て の2ボタン切替（切替えたあとも、いつでも元に戻れる）
function ModeSwitch({ mark, setMark, p }) {
  if (!p.markOptions?.length) return null;
  return (
    <>
      <Seg label="答え方" value={mark ? 'mark' : 'direct'} set={(v) => setMark(v === 'mark')} items={[
        ['direct', '割り当て'], ['mark', `本番 ①〜${circ(p.markOptions.length)}マーク`],
      ]} />
      <p className="mt-1 px-1 text-[11px] text-slate-500">{mark ? '「割り当て」を押すと、元の画面に戻れます。' : '共テ本番と同じ ①〜 のマーク形式で答えたいときは右のボタン。'}</p>
    </>
  );
}

// ---------------------------------------------------------------------------
// 正誤問題（error_correction）：4択で選ぶ → 誤りの語句が取り消し線＋「➔ 正しい語句」で出る
// ---------------------------------------------------------------------------
function spanRanges(text, errors) {
  const r = [];
  errors.forEach((e, idx) => {
    const s = text.indexOf(e.span);
    if (s >= 0) r.push({ s, e: s + e.span.length, idx });
  });
  return r.sort((a, b) => a.s - b.s).filter((x, i, a) => i === 0 || x.s >= a[i - 1].e);
}
// 誤りの語句：取り消し線 ＋ ➔ 正しい語句
const Fix = ({ e }) => (
  <span className="mx-0.5 inline">
    <s className="rounded bg-rose-50 px-0.5 text-rose-600 decoration-2">{e.span}</s>
    <b className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">➔ {e.fix}</b>
  </span>
);

// 4択：文の中の誤りは、選んだあとにインラインで訂正表示
function InlineText({ c, showFix }) {
  const ranges = spanRanges(c.text, c.errors);
  if (!showFix || !ranges.length) return <span>{c.text}</span>;
  const out = [];
  let pos = 0;
  ranges.forEach((r, i) => {
    if (r.s > pos) out.push(<span key={`p${i}`}>{c.text.slice(pos, r.s)}</span>);
    out.push(<Fix key={`e${i}`} e={c.errors[r.idx]} />);
    pos = r.e;
  });
  if (pos < c.text.length) out.push(<span key="end">{c.text.slice(pos)}</span>);
  return <>{out}</>;
}

function ErrorCorrection({ p, ch, onNext, last, onRetry, endLabel }) {
  const prog = useProgress();
  const saved = getCAns(p.id);
  const labels = askLabels(p.prompt);
  const [picked, setPicked] = useState(saved?.picked ?? null);
  const recorded = useRef(!!saved);
  const rec = (ok) => { if (!recorded.current) { recorded.current = true; prog.answer(p.id, ok); } };
  const done = picked != null;
  const ok = picked === p.correctChoice;
  const pick = (n) => { if (picked != null) return; setPicked(n); setCAns(p.id, { picked: n }); rec(n === p.correctChoice); };

  const choiceNote = (c, show) => show && c.note && (
    <p className="animate-fade-in mt-2 flex gap-1.5 border-t border-slate-200/70 pt-2 text-sm leading-relaxed text-slate-700">
      {c.correct ? <BulbMark /> : <span className="shrink-0">※</span>}<ExText text={c.note} labels={labels} />
    </p>
  );

  return (
    <>
      <Head p={p} ch={ch} kindLabel={p.ask === 'incorrect' ? '誤っているものを選ぶ' : '正しいものを選ぶ'} />

      <div className="mt-3 space-y-3">
        {p.choices.map((c) => {
          const isAns = done && c.n === p.correctChoice;
          const isBad = done && picked === c.n && !isAns;
          const cls = isAns ? 'border-emerald-500 bg-emerald-50' : isBad ? 'border-rose-400 bg-rose-50' : 'border-slate-200 bg-white';
          const nids = done ? noteIdsForChoice(c.text, ch, p.id) : [];
          const body = (
            <div className="flex gap-2.5 text-[15px] leading-loose">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-700">{c.n}</span>
              <span className="flex-1"><InlineText c={c} showFix={done} /></span>
            </div>
          );
          return (
            <div key={c.n} className={`rounded-2xl border-2 p-3 shadow-sm transition-all ${cls}`}>
              {!done
                ? <button type="button" onClick={() => pick(c.n)} className="block min-h-12 w-full text-left active:opacity-70">{body}</button>
                : body}
              {done && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold">
                  {isAns && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-white"><IcOk /> 正解</span>}
                  {isBad && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-white"><IcNg /> あなたの選択</span>}
                  <span className={`rounded-full px-2 py-0.5 ${c.correct ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{labels ? (c.correct ? `${labels.yes}文` : `${labels.no}文`) : c.correct ? '正しい文' : '誤りの文'}</span>
                  <NoteBtn ids={nids} notes={ch.notes} />
                </div>
              )}
              {choiceNote(c, done)}
            </div>
          );
        })}
      </div>

      {done && <Result ok={ok} />}
      {done && <After k={p.id} onNext={onNext} last={last} onRetry={onRetry} endLabel={endLabel} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// マッチング
// ---------------------------------------------------------------------------
const toMap = (v, keys) => (isObj(v) ? v : Array.isArray(v) && v.length === keys.length ? Object.fromEntries(keys.map((k, i) => [k, v[i]])) : null);

function Matching({ p, ch, onNext, last, onRetry, endLabel }) {
  const prog = useProgress();
  const keys = p.items.map((i) => i.key);
  const canon = (x) => p.targets.find((t) => t.key === x || t.label === x)?.key ?? x;
  const labelOf = (k) => p.targets.find((t) => t.key === k)?.label ?? k;
  const want = toMap(p.answer, keys);
  const reuse = p.targets.length < p.items.length || (want && new Set(Object.values(want).map(canon)).size < keys.length);
  const saved = getCAns(p.id);
  const [slots, setSlots] = useState(saved?.slots ?? {});
  const [active, setActive] = useState(saved ? null : keys[0]);
  const [judged, setJudged] = useState(!!saved?.judged);
  const [mark, setMark] = useState(!!saved?.mark);
  const [picked, setPicked] = useState(saved?.picked ?? null);
  const recorded = useRef(!!saved);
  const rec = (ok) => { if (!recorded.current) { recorded.current = true; prog.answer(p.id, ok); } };
  const used = new Set(Object.values(slots));
  const allFilled = keys.every((k) => slots[k]);
  const itemOk = (k) => want && slots[k] && canon(slots[k]) === canon(want[k]);
  const ok = judged && (mark ? picked === p.correctMark : keys.every(itemOk));
  const fillWith = (t) => {
    if (judged) return;
    const k = active && !slots[active] ? active : keys.find((x) => !slots[x]);
    if (!k) return;
    const next = { ...slots, [k]: t };
    setSlots(next);
    setActive(keys.find((x) => !next[x]) ?? null);
  };
  const clear = (k) => { setSlots((s) => { const n = { ...s }; delete n[k]; return n; }); setActive(k); };
  const judge = () => { setJudged(true); setCAns(p.id, { slots, mark: false, judged: true }); rec(keys.every(itemOk)); };
  const fmt = (o) => {
    const m = toMap(o, keys);
    return m ? p.items.map((it) => `${it.key}－${canon(m[it.key])}`).join('　') : String(o);
  };
  return (
    <>
      <Head p={p} ch={ch} kindLabel="マッチング" />
      <ModeSwitch mark={mark} setMark={setMark} p={p} />

      <div className="mt-3 space-y-2">
        {p.items.map((it) => (
          <div key={it.key} data-match-item={it.key} className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
            {/* 用語（答えの枠）を上に、説明を下に。長い用語でも、幅いっぱいで言葉のまとまりごとに折り返す */}
            <div className="flex items-start gap-2.5">
              <span className="mt-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-100 text-sm font-extrabold text-indigo-700">{it.key}</span>
              {!mark ? (
                <button type="button" disabled={judged} aria-label={slots[it.key] ? `${it.key}の答えを取り消す` : `${it.key}の答え枠`} onClick={() => (slots[it.key] ? clear(it.key) : setActive(it.key))}
                  className={`min-h-11 min-w-0 flex-1 whitespace-normal rounded-xl border-2 px-3 py-1.5 text-left text-sm font-bold leading-snug [overflow-wrap:anywhere] [word-break:auto-phrase] transition-all ${judged ? (itemOk(it.key) ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-rose-500 bg-rose-50 text-rose-800') : active === it.key ? 'border-indigo-600 bg-white ring-2 ring-indigo-300' : slots[it.key] ? 'border-indigo-300 bg-indigo-100 text-indigo-900' : 'border-dashed border-slate-300 text-slate-400'}`}>
                  {judged && (itemOk(it.key) ? <IcOk className="mr-1" /> : <IcNg className="mr-1" />)}{slots[it.key] ? labelOf(slots[it.key]) : 'タップして選ぶ'}
                </button>
              ) : <span className="flex-1" />}
            </div>
            <p className="mt-2 pl-[2.375rem] text-[15px] leading-relaxed [overflow-wrap:anywhere]"><Prose text={it.text} /></p>
            {judged && !mark && !itemOk(it.key) && want && <p className="mt-1.5 pl-[2.375rem] text-sm font-bold text-emerald-700">正解：{labelOf(canon(want[it.key]))}</p>}
            {judged && p.explanations?.[it.key] && (
              <p className="animate-fade-in mt-2 flex gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 text-sm leading-relaxed text-slate-800"><BulbMark /><span className="min-w-0 flex-1"><Prose text={p.explanations[it.key]} /></span></p>
            )}
          </div>
        ))}
      </div>

      {!mark ? (
        <>
          {!judged && <p className="mt-3 px-1 text-xs text-slate-500">埋めた枠をタップすると、消して選び直せます。</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            {p.targets.map((t) => {
              const gray = !reuse && used.has(t.key);
              return <button key={t.key} type="button" disabled={gray || judged} onClick={() => fillWith(t.key)} className={`min-h-12 rounded-xl border px-4 py-1.5 text-left text-sm font-bold [overflow-wrap:anywhere] [word-break:auto-phrase] transition-all ${gray || judged ? 'border-slate-200 bg-slate-100 text-slate-400' : 'border-indigo-200 bg-indigo-50 text-indigo-900 active:scale-95 active:bg-indigo-100'}`}>{t.label}</button>;
            })}
          </div>
          {!judged && (
            <div className="mt-3 grid grid-cols-[auto_1fr] gap-2">
              <button type="button" onClick={() => { setSlots({}); setActive(keys[0]); }} aria-label="全部消す" className="grid min-h-12 w-12 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500"><RotateCcw className="h-4 w-4" /></button>
              <button type="button" disabled={!allFilled} onClick={judge} className="min-h-12 rounded-xl bg-emerald-600 text-sm font-bold text-white shadow-md shadow-emerald-200 transition-all active:scale-95 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none">{allFilled ? '答え合わせ' : 'すべて埋めると答え合わせできます'}</button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5 text-xs">{p.targets.map((t) => <span key={t.key} className="rounded-full bg-slate-100 px-2.5 py-1 font-bold text-slate-700">{t.key}：{t.label}</span>)}</div>
          <MarkList p={p} fmt={fmt} picked={picked} done={judged} onPick={(n) => { setPicked(n); setJudged(true); setCAns(p.id, { slots, mark: true, picked: n, judged: true }); rec(n === p.correctMark); }} />
        </>
      )}
      {judged && <Result ok={ok} />}
      {judged && <After k={p.id} onNext={onNext} last={last} onRetry={onRetry} endLabel={endLabel} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// 空欄の組み合わせ（cloze_combo）
// ---------------------------------------------------------------------------
function Cloze({ p, ch, onNext, last, onRetry, endLabel }) {
  const prog = useProgress();
  const blanks = useMemo(() => blanksOf(p), [p]);
  const saved = getCAns(p.id);
  const [vals, setVals] = useState(saved?.vals ?? {});
  const [active, setActive] = useState(saved ? null : blanks[0]?.id);
  const [judged, setJudged] = useState(!!saved?.judged);
  const [mark, setMark] = useState(!!saved?.mark);
  const [picked, setPicked] = useState(saved?.picked ?? null);
  const recorded = useRef(!!saved);
  const rec = (ok) => { if (!recorded.current) { recorded.current = true; prog.answer(p.id, ok); } };
  const okOf = (b) => vals[b.id] === b.answer;
  const all = blanks.every((b) => vals[b.id]);
  const ok = judged && (mark ? picked === p.correctMark : blanks.every(okOf));
  const ab = blanks.find((b) => b.id === active);
  const chips = ab ? poolVals(getPool(p.pools, ab.pool)) : [];

  const renderBlank = (s) => {
    const b = blanks.find((x) => x.id === s.id) ?? s;
    const v = vals[b.id];
    const cls = judged ? (okOf(b) ? 'border-emerald-500 bg-emerald-50' : 'border-rose-500 bg-rose-50')
      : active === b.id ? 'border-indigo-600 bg-indigo-600 text-white ring-2 ring-indigo-300' : v ? 'border-indigo-300 bg-indigo-100' : 'border-indigo-200 bg-indigo-50 text-indigo-600';
    return (
      <button type="button" disabled={judged || mark} onClick={() => { setActive(b.id); if (v) setVals((x) => { const n = { ...x }; delete n[b.id]; return n; }); }}
        className={`mx-0.5 inline-block min-h-9 min-w-16 rounded-lg border px-3 py-0.5 align-baseline text-[15px] font-bold ${cls}`}>
        {judged && (okOf(b) ? <IcOk className="mr-1" /> : <IcNg className="mr-1" />)}{v ?? `${lab(b.id) || ''} ？？？`}
      </button>
    );
  };
  const fmt = (o) => {
    const m = toMap(o, blanks.map((b) => b.id));
    return m ? blanks.map((b) => `${lab(b.id) || b.id}－${m[b.id]}`).join('　') : String(o);
  };
  return (
    <>
      <Head p={p} ch={ch} kindLabel="空欄の組み合わせ" />
      <ModeSwitch mark={mark} setMark={setMark} p={p} />
      <RichCtx.Provider value={{ renderBlank, notes: {}, ch: null, ownerId: p.id }}>
        <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-base leading-[2.4] shadow-sm"><Rich v={p.segments} breaks /></div>
      </RichCtx.Provider>
      {!mark ? (
        <>
          {!judged && ab && (
            <div className="mt-3">
              <div className="mb-1 text-xs font-bold text-indigo-600">空欄 [{lab(ab.id) || ''}] を選択</div>
              <div className="flex flex-wrap gap-2">{chips.map((c) => <button key={c} type="button" onClick={() => { const next = { ...vals, [ab.id]: c }; setVals(next); setActive(blanks.find((b) => !next[b.id])?.id ?? null); }} className="min-h-11 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-sm font-bold text-indigo-900 active:scale-95">{c}</button>)}</div>
            </div>
          )}
          {!judged && <button type="button" disabled={!all} onClick={() => { setJudged(true); setCAns(p.id, { vals, mark: false, judged: true }); rec(blanks.every(okOf)); }} className="mt-3 min-h-12 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white disabled:bg-slate-200 disabled:text-slate-400">{all ? '答え合わせ' : 'すべて埋めると答え合わせできます'}</button>}
        </>
      ) : (
        <MarkList p={p} fmt={fmt} picked={picked} done={judged} onPick={(n) => { setPicked(n); setJudged(true); setCAns(p.id, { vals, mark: true, picked: n, judged: true }); rec(n === p.correctMark); }} />
      )}
      {judged && !mark && blanks.some((b) => !okOf(b)) && <p className="mt-3 text-sm font-bold text-emerald-800">正解：{blanks.map((b) => `${lab(b.id) || b.id}＝${b.answer}`).join('　')}</p>}
      {judged && p.explanations && Object.keys(p.explanations).some((k) => k !== '_all') && (
        <ul className="mt-2 space-y-1.5">{Object.entries(p.explanations).filter(([k]) => k !== '_all').map(([k, t]) => <li key={k} className="flex gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 text-sm"><BulbMark /><span className="min-w-0 flex-1"><b>{lab(k) || k}</b>　<Prose text={t} /></span></li>)}</ul>
      )}
      {/* 全体の解説（"_all"）は、「_all」という見出しを付けずに出す */}
      {judged && p.explanations?._all && <p className="animate-fade-in mt-2 flex gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-sm leading-relaxed text-slate-800"><BulbMark /><span className="min-w-0 flex-1"><Prose text={p.explanations._all} /></span></p>}
      {judged && <Result ok={ok} />}
      {judged && <After k={p.id} onNext={onNext} last={last} onRetry={onRetry} endLabel={endLabel} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// 4択（choice）：選ぶと、その場で各選択肢の下に1件ずつ解説
// ---------------------------------------------------------------------------
function Choice({ p, ch, onNext, last, onRetry, endLabel }) {
  const prog = useProgress();
  const saved = getCAns(p.id);
  const labels = askLabels(p.prompt);
  const [picked, setPicked] = useState(saved?.picked ?? null);
  const done = picked != null;
  const ex = p.explanations ?? {};
  // 選択肢番号（1〜）で引けないキー（A・B・C、ア・イ・ウ など）は、各選択肢の下ではなく、一覧でまとめて出す
  const nums = new Set(p.choices.map((c) => String(c.n)));
  const extra = Object.entries(ex).filter(([k]) => k !== '_all' && !nums.has(k));
  return (
    <>
      <Head p={p} ch={ch} kindLabel={`${p.choices.length}択`} />
      <div className="mt-3 space-y-2.5">
        {p.choices.map((c) => {
          let cls = 'border-slate-200 bg-white';
          let tag = null;
          if (done) {
            if (c.n === p.correctChoice) { cls = 'border-emerald-500 bg-emerald-50'; tag = 'ok'; }
            else if (picked === c.n) { cls = 'border-rose-400 bg-rose-50'; tag = 'ng'; }
          }
          const nids = done ? noteIdsForChoice(c.text, ch, p.id) : [];
          return (
            <div key={c.n} className={`rounded-2xl border-2 p-3 shadow-sm transition-all ${cls}`}>
              <button type="button" disabled={done} onClick={() => { setPicked(c.n); setCAns(p.id, { picked: c.n }); if (!saved) prog.answer(p.id, c.n === p.correctChoice); }} className="flex min-h-12 w-full gap-2.5 text-left text-[15px] leading-relaxed">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-700">{c.n}</span><span className="flex-1 whitespace-pre-line">{c.text}</span>
              </button>
              {(tag || nids.length > 0) && <div className="mt-1 flex items-center gap-1.5 text-xs font-bold">{tag && <span className={`rounded-full px-2 py-0.5 text-white ${tag === 'ok' ? 'bg-emerald-600' : 'bg-rose-600'}`}>{tag === 'ok' ? <><IcOk /> 正解</> : <><IcNg /> あなたの選択</>}</span>}<NoteBtn ids={nids} notes={ch.notes} /></div>}
              {done && (ex[String(c.n)] || c.note) && <p className="animate-fade-in mt-2 flex gap-1.5 border-t border-slate-200/70 pt-2 text-sm leading-relaxed text-slate-700"><BulbMark /><ExText text={ex[String(c.n)] ?? c.note} labels={labels} /></p>}
            </div>
          );
        })}
      </div>
      {done && extra.length > 0 && (
        <ul className="animate-fade-in mt-3 space-y-1.5" data-choice-extra>{extra.map(([k, t]) => <li key={k} className="flex gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 text-sm"><BulbMark /><span className="min-w-0 flex-1"><b>{k}</b>　<Prose text={t} /></span></li>)}</ul>
      )}
      {done && ex._all && <p className="animate-fade-in mt-3 flex gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-sm leading-relaxed text-slate-800"><BulbMark /><span className="min-w-0 flex-1"><Prose text={ex._all} /></span></p>}
      {done && <Result ok={picked === p.correctChoice} />}
      {done && <After k={p.id} onNext={onNext} last={last} onRetry={onRetry} endLabel={endLabel} />}
    </>
  );
}

function UnsupportedC({ p, ch, onNext, last, onRetry, endLabel }) {
  const prog = useProgress();
  const saved = getCAns(p.id);
  const [show, setShow] = useState(!!saved?.show);
  return (
    <>
      <Head p={p} ch={ch} kindLabel={<><IcFile /> 紙のワーク参照</>} />
      <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <span className="rounded-full bg-amber-500 px-2.5 py-1 text-xs font-bold text-white"><IcFile /> 紙のワーク{p.page != null ? ` p.${p.page}` : ''} 参照</span>
        <p className="mt-2 leading-relaxed"><Prose text={p.description} /></p>
      </div>
      {!show ? (
        <button type="button" onClick={() => { setShow(true); setCAns(p.id, { show: true }); }} aria-label="正解番号を表示" className="mt-3 min-h-12 w-full rounded-xl border-2 border-dashed border-slate-300 text-slate-500">{'\u00a0'}</button>
      ) : (
        <>
          <p className="mt-3 rounded-xl bg-indigo-50 p-3 text-center text-lg font-bold text-indigo-900">正解：{p.correctChoice ?? '（解答なし）'}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => prog.answer(p.id, true)} className="min-h-12 rounded-xl bg-emerald-600 font-bold text-white">✓ 合っていた</button>
            <button type="button" onClick={() => prog.answer(p.id, false)} className="min-h-12 rounded-xl bg-rose-600 font-bold text-white">✗ 違った</button>
          </div>
          <After k={p.id} onNext={onNext} last={last} onRetry={onRetry} endLabel={endLabel} />
        </>
      )}
    </>
  );
}

const VIEWS = { error_correction: ErrorCorrection, matching: Matching, cloze_combo: Cloze, choice: Choice, unsupported: UnsupportedC };

export default function StageC({ list, activeId, setActiveId, shuffled, onShuffle, onUnshuffle, local, onBatchEnd, batchSize }) {
  const prog = useProgress();
  const [tries, setTries] = useState({}); // 「解き直す」を押した回数（問題ごと）。画面をまっさらにするために使う
  if (!list.length) return <Empty message="STAGE C に表示できる問題がありません（要復習フィルタや絞り込みを確認してください）。" />;
  const i = Math.max(0, list.findIndex((e) => e.item.id === activeId));
  const { item, ch } = list[i];
  const go = (d) => { setActiveId(list[Math.min(list.length - 1, Math.max(0, i + d))].item.id); window.scrollTo?.({ top: 0, behavior: 'auto' }); };
  const View = VIEWS[item.type] ?? UnsupportedC;
  const pills = list.map((e) => ({ id: e.item.id, label: cLabel(e.item), chapter: { id: e.ch.chapterId, label: chapterShort(e.ch, local) }, done: isMastered('C', e.item, prog), paper: e.item.type === 'unsupported' }));
  const retry = () => { clearCAns(item.id); setTries((t) => ({ ...t, [item.id]: (t[item.id] ?? 0) + 1 })); window.scrollTo?.({ top: 0, behavior: 'auto' }); };
  return (
    <div className="pb-8">
      <div className="flex items-start gap-1.5">
        <Pills flush items={pills} activeId={item.id} onPick={(id) => { setActiveId(id); window.scrollTo?.({ top: 0, behavior: 'auto' }); }} />
        <ShuffleBtns shuffled={shuffled} onShuffle={onShuffle} onUnshuffle={onUnshuffle} />
      </div>
      <View key={`${item.id}:${tries[item.id] ?? 0}`} p={item} ch={ch} onNext={() => (i === list.length - 1 && onBatchEnd ? onBatchEnd() : go(1))} last={i === list.length - 1 && !onBatchEnd} endLabel={i === list.length - 1 && onBatchEnd ? `次の${batchSize}問へ` : undefined} onRetry={retry} />
      <ReviewFlags review={item.review} />
      <TagChips tags={item.tags} />
    </div>
  );
}
