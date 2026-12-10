import { useMemo, useRef, useState } from 'react';
import { ChevronRight, Lightbulb, Pin, Crosshair, ListChecks, RotateCcw, Shuffle, Undo2 } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { blanksOf, bLabel, cLabel, dummiesAskedIn, dummyTitle, isMastered, noteIdsForChoice, unitKeys, INDEX } from '../lib/data.js';
import { circ, getPool, isObj, lab, poolVals } from '../lib/util.js';
import { Empty, NoteBtn, Pills, ReviewFlags, TagChips } from './ui.jsx';
import { Rich, RichCtx } from './rich.jsx';

const KIND = {
  person_swap: '人物のすり替え', term_swap: '用語のすり替え', definition_error: '定義の誤り',
  scope_or_number: '範囲・数字の誤り', cause_or_relation: '因果・関係の誤り', other: 'その他',
};

// ---- 共通：出典バッジ（問題の上）・問題文・関連する知識シート・B のダミーから出題された印 ----
function Head({ p, ch, kindLabel }) {
  const { openNote, jump } = useNav();
  const s = p.source;
  const src = s ? [s.label, s.year && !String(s.label).includes(String(s.year)) ? `${s.year}年` : null].filter(Boolean).join('　') : '';
  const asked = dummiesAskedIn(p);
  const notes = Object.values(ch.notes ?? {}).filter((n) => (n.relatedIds ?? []).includes(p.id));
  return (
    <>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {src && <span className="rounded-full bg-indigo-600 px-3 py-1 text-xs font-bold text-white">{src}</span>}
        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">{cLabel(p)}</span>
        {kindLabel && <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700">{kindLabel}</span>}
      </div>
      <div className="text-xs text-slate-400">{p.sectionTitle}{p.page != null && `　ワーク p.${p.page}`}</div>
      <div className="mt-2 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <p className="whitespace-pre-line text-base font-bold leading-relaxed text-slate-900">{p.prompt}</p>
      </div>
      {asked.map((d) => (
        <button key={d.id ?? d.term} type="button" onClick={() => jump(d.forId)} className="mt-2 flex min-h-10 w-full items-center justify-between rounded-xl bg-rose-50 px-3 py-2 text-left text-xs font-bold text-rose-700 active:bg-rose-100">
          <span>🔥 {INDEX.get(d.forId) ? bLabel(INDEX.get(d.forId).item) : 'B'} のダミー選択肢「{dummyTitle(d)}」から出題！</span><ChevronRight className="h-4 w-4 shrink-0" />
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
function After({ k, onNext, last }) {
  const prog = useProgress();
  const pinned = prog.mark[k] === 'pin';
  return (
    <div className="animate-fade-in mt-5 grid grid-cols-2 gap-3">
      <button type="button" aria-pressed={pinned} onClick={() => prog.pin(k, !pinned)}
        className={`flex min-h-12 items-center justify-center gap-1.5 rounded-2xl border text-sm font-bold active:scale-95 ${pinned ? 'border-amber-300 bg-amber-100 text-amber-900' : 'border-amber-200 bg-amber-50 text-amber-700'}`}><Pin className="h-4 w-4" />{pinned ? '要復習にした' : '要復習にする'}</button>
      <button type="button" disabled={last} onClick={onNext} className="flex min-h-12 items-center justify-center gap-1 rounded-2xl bg-indigo-600 text-sm font-bold text-white shadow-md shadow-indigo-200 active:scale-95 disabled:opacity-30">次の問題<ChevronRight className="h-4 w-4" /></button>
    </div>
  );
}

const Result = ({ ok }) => (
  <p className={`animate-fade-in mt-3 rounded-xl p-3 text-center font-bold ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{ok ? '⭕ 正解！' : '❌ 不正解'}</p>
);

function Seg({ value, set, items, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-3 grid gap-1 rounded-xl bg-slate-200/70 p-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map(([v, t, icon]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => set(v)}
          className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-all ${value === v ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-600'}`}>{icon}{t}</button>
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
        let tag = '';
        if (done) {
          if (n === p.correctMark) { cls = 'border-emerald-500 bg-emerald-50'; tag = '⭕'; }
          else if (picked === n) { cls = 'border-rose-500 bg-rose-50'; tag = '❌'; }
        }
        return (
          <button key={i} type="button" disabled={done} onClick={() => onPick(n)} className={`flex min-h-12 w-full items-center gap-2 rounded-xl border-2 px-3 py-2 text-left text-[15px] font-bold transition-all active:scale-[0.99] ${cls}`}>
            <span className="text-lg">{circ(n)}</span><span className="flex-1">{fmt(o)}</span><span>{tag}</span>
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
        ['direct', '直接割り当て（最速）'], ['mark', `本番 ①〜${circ(p.markOptions.length)}マーク`],
      ]} />
      <p className="mt-1.5 px-1 text-[11px] text-slate-500">{mark ? '「直接割り当て（最速）」を押すと、元の画面に戻れます。' : '共テ本番と同じ ①〜 のマーク形式で答えたいときは右のボタン。'}</p>
    </>
  );
}

// ---------------------------------------------------------------------------
// 正誤問題（error_correction）。4択 / 誤文ハンター は進め方がまったく別
// ---------------------------------------------------------------------------
function spanRanges(text, errors) {
  const r = [];
  errors.forEach((e, idx) => {
    const s = text.indexOf(e.span);
    if (s >= 0) r.push({ s, e: s + e.span.length, idx });
  });
  return r.sort((a, b) => a.s - b.s).filter((x, i, a) => i === 0 || x.s >= a[i - 1].e);
}
function tokenize(str, offset) {
  if (!str) return [];
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    return [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(str)].map((x) => ({ t: x.segment, s: offset + x.index }));
  }
  return (str.match(/.{1,2}/gs) ?? []).map((t, i) => ({ t, s: offset + i * 2 }));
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

// ハンター：文を「タップできる語句」に分けて表示。誤りの語句は直接タップして見つける
function HuntText({ c, found, onHit, onMiss, reveal }) {
  const ranges = spanRanges(c.text, c.errors);
  const parts = [];
  let pos = 0;
  for (const r of ranges) {
    if (r.s > pos) parts.push({ plain: c.text.slice(pos, r.s), s: pos });
    parts.push({ err: r });
    pos = r.e;
  }
  if (pos < c.text.length) parts.push({ plain: c.text.slice(pos), s: pos });
  const tokenCls = 'cursor-pointer rounded-md border-b-2 border-dashed border-slate-300 bg-slate-50 px-0.5 py-1 transition-colors active:bg-indigo-100';
  return (
    <span className="leading-[2.6]">
      {parts.map((pt, i) => {
        if (pt.err) {
          const e = c.errors[pt.err.idx];
          if (found[pt.err.idx] || reveal) return <Fix key={i} e={e} />;
          return tokenize(e.span, pt.err.s).map((tk, j) => (
            <button key={`${i}-${j}`} type="button" onClick={() => onHit(pt.err.idx)} className={tokenCls}>{tk.t}</button>
          ));
        }
        return tokenize(pt.plain, pt.s).map((tk, j) => (
          <button key={`${i}-${j}`} type="button" onClick={() => onMiss(tk.t.trim() || '　')} className={tokenCls}>{tk.t}</button>
        ));
      })}
    </span>
  );
}

function ErrorCorrection({ p, ch, onNext, last }) {
  const prog = useProgress();
  const totalErr = p.choices.reduce((a, c) => a + c.errors.length, 0);
  const canHunt = totalErr > 0;
  const [kind, setKind] = useState('choose'); // 'choose'＝4択 / 'hunt'＝誤文ハンター
  const [picked, setPicked] = useState(null);
  const recorded = useRef(false);
  const rec = (ok) => { if (!recorded.current) { recorded.current = true; prog.answer(p.id, ok); } };

  // ハンター用
  const [found, setFound] = useState({});
  const [miss, setMiss] = useState(0);
  const [msg, setMsg] = useState(null);
  const [shake, setShake] = useState(0);
  const [giveUp, setGiveUp] = useState(false);
  const foundN = Object.keys(found).length;
  const huntDone = canHunt && foundN >= totalErr;
  const reveal = giveUp;

  const hit = (n, i) => {
    if (found[`${n}:${i}`] || huntDone) return;
    const nf = { ...found, [`${n}:${i}`]: true };
    setFound(nf);
    const e = p.choices.find((c) => c.n === n).errors[i];
    setMsg({ ok: true, t: `✔ 誤りです！ 正しくは「${e.fix}」（${KIND[e.kind] ?? 'その他'}）` });
    if (Object.keys(nf).length >= totalErr) rec(true);
  };
  const missTap = (t) => { setMiss((m) => m + 1); setShake((s) => s + 1); setMsg({ ok: false, t: `「${t}」は誤りではありません` }); };

  const done = kind === 'choose' ? picked != null : huntDone || giveUp;
  const ok = picked === p.correctChoice;
  const pick = (n) => { if (picked != null) return; setPicked(n); rec(n === p.correctChoice); };

  const choiceNote = (c, showAll) => showAll && c.note && (
    <p className="animate-fade-in mt-2 flex gap-1.5 border-t border-slate-200/70 pt-2 text-sm leading-relaxed text-slate-700">
      <span className="shrink-0">{c.correct ? '💡' : '※'}</span><span className="whitespace-pre-line">{c.note}</span>
    </p>
  );

  return (
    <>
      <Head p={p} ch={ch} kindLabel={p.ask === 'incorrect' ? '誤っているものを選ぶ' : '正しいものを選ぶ'} />

      {/* 問題の種類：画面の上にはっきり表示 */}
      {canHunt && !done && (
        <Seg label="問題の種類" value={kind} set={setKind} items={[
          ['choose', '4択で解く', <ListChecks key="a" className="h-4 w-4" />],
          ['hunt', '誤文ハンターで解く', <Crosshair key="b" className="h-4 w-4" />],
        ]} />
      )}
      <div className={`mt-3 rounded-xl border-2 px-3 py-2.5 text-sm font-bold ${kind === 'hunt' ? 'border-rose-300 bg-rose-50 text-rose-800' : 'border-indigo-200 bg-indigo-50 text-indigo-800'}`}>
        {kind === 'hunt'
          ? <>🎯 誤文ハンター：文の中の<u>誤りだと思う語句</u>を直接タップ。誤りを<b>全部見つけたら完了</b>です。<span className="mt-0.5 block text-xs font-medium">見つけた誤り {foundN} / {totalErr}　　ミス {miss}</span></>
          : <>🔤 4択で解く問題：①〜④から1つ選びます。選ぶと、各文の誤りが取り消し線と「➔ 正しい語句」で出ます。</>}
      </div>

      {kind === 'choose' ? (
        <div className="mt-3 space-y-3">
          {p.choices.map((c) => {
            const isAns = picked != null && c.n === p.correctChoice;
            const isBad = picked != null && picked === c.n && !isAns;
            const cls = isAns ? 'border-emerald-500 bg-emerald-50' : isBad ? 'border-rose-400 bg-rose-50' : 'border-slate-200 bg-white';
            const nids = picked != null ? noteIdsForChoice(c.text, ch, p.id) : [];
            const body = (
              <div className="flex gap-2.5 text-[15px] leading-loose">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-700">{c.n}</span>
                <span className="flex-1"><InlineText c={c} showFix={picked != null} /></span>
              </div>
            );
            return (
              <div key={c.n} className={`rounded-2xl border-2 p-3 shadow-sm transition-all ${cls}`}>
                {picked == null
                  ? <button type="button" onClick={() => pick(c.n)} className="block min-h-12 w-full text-left active:opacity-70">{body}</button>
                  : body}
                {picked != null && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    {isAns && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-white">⭕ 正解</span>}
                    {isBad && <span className="rounded-full bg-rose-600 px-2 py-0.5 text-white">❌ あなたの選択</span>}
                    <span className={`rounded-full px-2 py-0.5 ${c.correct ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{c.correct ? '正しい文' : '誤りの文'}</span>
                    <NoteBtn ids={nids} notes={ch.notes} />
                  </div>
                )}
                {choiceNote(c, picked != null)}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {p.choices.map((c) => {
            const f2 = Object.fromEntries(c.errors.map((_, i) => [i, !!found[`${c.n}:${i}`]]));
            return (
              <div key={c.n} className="rounded-2xl border-2 border-slate-200 bg-white p-3 shadow-sm">
                <div className="flex gap-2.5 text-[15px]">
                  <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-700">{c.n}</span>
                  <span className="flex-1"><HuntText c={c} found={f2} reveal={reveal} onHit={(i) => hit(c.n, i)} onMiss={missTap} /></span>
                </div>
                {done && c.errors.length === 0 && <p className="mt-1.5 text-xs font-bold text-emerald-700">⭕ 誤りのない文</p>}
                {choiceNote(c, done)}
              </div>
            );
          })}
          {!done && (
            <div className={`rounded-xl border p-3 text-center text-sm font-bold ${msg ? (msg.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-slate-50 text-slate-600') : 'border-dashed border-slate-300 text-slate-400'} ${!msg?.ok && shake ? 'animate-shake' : ''}`} key={shake}>
              {msg ? msg.t : 'タップできる語句（点線の下線）から、誤りを探そう'}
            </div>
          )}
          {!done && <button type="button" onClick={() => setGiveUp(true)} className="min-h-10 w-full text-xs text-slate-500">わからないので誤りを見る（記録しません）</button>}
        </div>
      )}

      {done && kind === 'choose' && <Result ok={ok} />}
      {done && kind === 'hunt' && (
        <p className="animate-fade-in mt-3 rounded-xl bg-emerald-50 p-3 text-center font-bold text-emerald-800">
          {giveUp && !huntDone ? '誤りを表示しました' : `🎉 誤りを全部見つけました！ ミス${miss}回`}
          <span className="mt-1 block text-sm font-medium">この問題の答え：{p.correctChoice}（{p.ask === 'incorrect' ? '誤りを含む文' : '誤りのない文'}）</span>
        </p>
      )}
      {done && <After k={p.id} onNext={onNext} last={last} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// マッチング
// ---------------------------------------------------------------------------
const toMap = (v, keys) => (isObj(v) ? v : Array.isArray(v) && v.length === keys.length ? Object.fromEntries(keys.map((k, i) => [k, v[i]])) : null);

function Matching({ p, ch, onNext, last }) {
  const prog = useProgress();
  const keys = p.items.map((i) => i.key);
  const canon = (x) => p.targets.find((t) => t.key === x || t.label === x)?.key ?? x;
  const labelOf = (k) => p.targets.find((t) => t.key === k)?.label ?? k;
  const want = toMap(p.answer, keys);
  const reuse = p.targets.length < p.items.length || (want && new Set(Object.values(want).map(canon)).size < keys.length);
  const [slots, setSlots] = useState({});
  const [active, setActive] = useState(keys[0]);
  const [judged, setJudged] = useState(false);
  const [mark, setMark] = useState(false);
  const [picked, setPicked] = useState(null);
  const recorded = useRef(false);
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
  const judge = () => { setJudged(true); rec(keys.every(itemOk)); };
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
          <div key={it.key} className="rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
            <div className="flex items-start gap-2.5 text-[15px]">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-indigo-100 text-sm font-extrabold text-indigo-700">{it.key}</span>
              <span className="flex-1 leading-relaxed">{it.text}</span>
              {!mark && (
                <button type="button" disabled={judged} aria-label={slots[it.key] ? `${it.key}の答えを取り消す` : `${it.key}の答え枠`} onClick={() => (slots[it.key] ? clear(it.key) : setActive(it.key))}
                  className={`min-h-11 min-w-20 shrink-0 rounded-xl border-2 px-2 text-sm font-bold transition-all ${judged ? (itemOk(it.key) ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-rose-500 bg-rose-50 text-rose-800') : active === it.key ? 'border-indigo-600 bg-white ring-2 ring-indigo-300' : slots[it.key] ? 'border-indigo-300 bg-indigo-100 text-indigo-900' : 'border-dashed border-slate-300 text-slate-400'}`}>
                  {judged && (itemOk(it.key) ? '⭕ ' : '❌ ')}{slots[it.key] ? labelOf(slots[it.key]) : 'タップ'}
                </button>
              )}
            </div>
            {judged && !mark && !itemOk(it.key) && want && <p className="mt-1.5 text-sm font-bold text-emerald-700">正解：{labelOf(canon(want[it.key]))}</p>}
            {judged && p.explanations?.[it.key] && (
              <p className="animate-fade-in mt-2 flex gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 text-sm leading-relaxed text-slate-800"><span>💡</span><span className="whitespace-pre-line">{p.explanations[it.key]}</span></p>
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
              return <button key={t.key} type="button" disabled={gray || judged} onClick={() => fillWith(t.key)} className={`min-h-12 rounded-xl border px-4 text-sm font-bold transition-all ${gray || judged ? 'border-slate-200 bg-slate-100 text-slate-400' : 'border-indigo-200 bg-indigo-50 text-indigo-900 active:scale-95 active:bg-indigo-100'}`}>{t.label}</button>;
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
          <MarkList p={p} fmt={fmt} picked={picked} done={judged} onPick={(n) => { setPicked(n); setJudged(true); rec(n === p.correctMark); }} />
        </>
      )}
      {judged && <Result ok={ok} />}
      {judged && <After k={p.id} onNext={onNext} last={last} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// 空欄の組み合わせ（cloze_combo）
// ---------------------------------------------------------------------------
function Cloze({ p, ch, onNext, last }) {
  const prog = useProgress();
  const blanks = useMemo(() => blanksOf(p), [p]);
  const [vals, setVals] = useState({});
  const [active, setActive] = useState(blanks[0]?.id);
  const [judged, setJudged] = useState(false);
  const [mark, setMark] = useState(false);
  const [picked, setPicked] = useState(null);
  const recorded = useRef(false);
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
        {judged && (okOf(b) ? '⭕ ' : '❌ ')}{v ?? `${lab(b.id) || ''} ？？？`}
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
        <div className="mt-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-base leading-[2.4] shadow-sm"><Rich v={p.segments} /></div>
      </RichCtx.Provider>
      {!mark ? (
        <>
          {!judged && ab && (
            <div className="mt-3">
              <div className="mb-1 text-xs font-bold text-indigo-600">空欄 [{lab(ab.id) || ''}] を選択</div>
              <div className="flex flex-wrap gap-2">{chips.map((c) => <button key={c} type="button" onClick={() => { const next = { ...vals, [ab.id]: c }; setVals(next); setActive(blanks.find((b) => !next[b.id])?.id ?? null); }} className="min-h-11 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-sm font-bold text-indigo-900 active:scale-95">{c}</button>)}</div>
            </div>
          )}
          {!judged && <button type="button" disabled={!all} onClick={() => { setJudged(true); rec(blanks.every(okOf)); }} className="mt-3 min-h-12 w-full rounded-xl bg-emerald-600 text-sm font-bold text-white disabled:bg-slate-200 disabled:text-slate-400">{all ? '答え合わせ' : 'すべて埋めると答え合わせできます'}</button>}
        </>
      ) : (
        <MarkList p={p} fmt={fmt} picked={picked} done={judged} onPick={(n) => { setPicked(n); setJudged(true); rec(n === p.correctMark); }} />
      )}
      {judged && !mark && blanks.some((b) => !okOf(b)) && <p className="mt-3 text-sm font-bold text-emerald-800">正解：{blanks.map((b) => `${lab(b.id) || b.id}＝${b.answer}`).join('　')}</p>}
      {judged && p.explanations && Object.keys(p.explanations).length > 0 && (
        <ul className="mt-2 space-y-1.5">{Object.entries(p.explanations).map(([k, t]) => <li key={k} className="flex gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/70 p-2.5 text-sm"><span>💡</span><span className="whitespace-pre-line"><b>{lab(k) || k}</b>　{t}</span></li>)}</ul>
      )}
      {judged && <Result ok={ok} />}
      {judged && <After k={p.id} onNext={onNext} last={last} />}
    </>
  );
}

// ---------------------------------------------------------------------------
// 4択（choice）：選ぶと、その場で各選択肢の下に1件ずつ解説
// ---------------------------------------------------------------------------
function Choice({ p, ch, onNext, last }) {
  const prog = useProgress();
  const [picked, setPicked] = useState(null);
  const done = picked != null;
  const ex = p.explanations ?? {};
  return (
    <>
      <Head p={p} ch={ch} kindLabel="4択" />
      <div className="mt-3 rounded-xl border-2 border-indigo-200 bg-indigo-50 px-3 py-2.5 text-sm font-bold text-indigo-800">🔤 4択で解く問題：選ぶと、すぐ下に解説が出ます。</div>
      <div className="mt-3 space-y-2.5">
        {p.choices.map((c) => {
          let cls = 'border-slate-200 bg-white';
          let tag = null;
          if (done) {
            if (c.n === p.correctChoice) { cls = 'border-emerald-500 bg-emerald-50'; tag = '⭕ 正解'; }
            else if (picked === c.n) { cls = 'border-rose-400 bg-rose-50'; tag = '❌ あなたの選択'; }
          }
          const nids = done ? noteIdsForChoice(c.text, ch, p.id) : [];
          return (
            <div key={c.n} className={`rounded-2xl border-2 p-3 shadow-sm transition-all ${cls}`}>
              <button type="button" disabled={done} onClick={() => { setPicked(c.n); prog.answer(p.id, c.n === p.correctChoice); }} className="flex min-h-12 w-full gap-2.5 text-left text-[15px] leading-relaxed">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-700">{c.n}</span><span className="flex-1 whitespace-pre-line">{c.text}</span>
              </button>
              {(tag || nids.length > 0) && <div className="mt-1 flex items-center gap-1.5 text-xs font-bold">{tag && <span className={`rounded-full px-2 py-0.5 text-white ${tag.startsWith('⭕') ? 'bg-emerald-600' : 'bg-rose-600'}`}>{tag}</span>}<NoteBtn ids={nids} notes={ch.notes} /></div>}
              {done && (ex[String(c.n)] || c.note) && <p className="animate-fade-in mt-2 flex gap-1.5 border-t border-slate-200/70 pt-2 text-sm leading-relaxed text-slate-700"><span>💡</span><span className="whitespace-pre-line">{ex[String(c.n)] ?? c.note}</span></p>}
            </div>
          );
        })}
      </div>
      {done && ex._all && <p className="animate-fade-in mt-3 flex gap-1.5 whitespace-pre-line rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 text-sm leading-relaxed text-slate-800"><span>💡</span><span>{ex._all}</span></p>}
      {done && <Result ok={picked === p.correctChoice} />}
      {done && <After k={p.id} onNext={onNext} last={last} />}
    </>
  );
}

function UnsupportedC({ p, ch, onNext, last }) {
  const prog = useProgress();
  const [show, setShow] = useState(false);
  return (
    <>
      <Head p={p} ch={ch} kindLabel="📄 紙のワーク参照" />
      <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <span className="rounded-full bg-amber-500 px-2.5 py-1 text-xs font-bold text-white">📄 紙のワーク{p.page != null ? ` p.${p.page}` : ''} 参照</span>
        <p className="mt-2 whitespace-pre-line leading-relaxed">{p.description}</p>
      </div>
      {!show ? (
        <button type="button" onClick={() => setShow(true)} className="mt-3 min-h-12 w-full rounded-xl border-2 border-dashed border-slate-300 text-slate-500">紙で解いたら、タップで正解番号を表示</button>
      ) : (
        <>
          <p className="mt-3 rounded-xl bg-indigo-50 p-3 text-center text-lg font-bold text-indigo-900">正解：{p.correctChoice ?? '（解答なし）'}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => prog.answer(p.id, true)} className="min-h-12 rounded-xl bg-emerald-600 font-bold text-white">✓ 合っていた</button>
            <button type="button" onClick={() => prog.answer(p.id, false)} className="min-h-12 rounded-xl bg-rose-600 font-bold text-white">✗ 違った</button>
          </div>
          <After k={p.id} onNext={onNext} last={last} />
        </>
      )}
    </>
  );
}

const VIEWS = { error_correction: ErrorCorrection, matching: Matching, cloze_combo: Cloze, choice: Choice, unsupported: UnsupportedC };

export default function StageC({ list, activeId, setActiveId, shuffled, onShuffle, onUnshuffle }) {
  const prog = useProgress();
  if (!list.length) return <Empty message="STAGE C に表示できる問題がありません（要復習フィルタや絞り込みを確認してください）。" />;
  const i = Math.max(0, list.findIndex((e) => e.item.id === activeId));
  const { item, ch } = list[i];
  const go = (d) => { setActiveId(list[Math.min(list.length - 1, Math.max(0, i + d))].item.id); window.scrollTo?.({ top: 0, behavior: 'smooth' }); };
  const View = VIEWS[item.type] ?? UnsupportedC;
  const pills = list.map((e) => ({ id: e.item.id, label: cLabel(e.item), done: isMastered('C', e.item, prog), paper: e.item.type === 'unsupported' }));
  return (
    <div className="pb-8">
      <Pills items={pills} activeId={item.id} onPick={setActiveId} />
      <div className="mb-3 flex justify-end gap-1.5">
        <button type="button" onClick={onShuffle} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><Shuffle className="h-3.5 w-3.5" />シャッフル</button>
        {shuffled && <button type="button" onClick={onUnshuffle} className="flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 active:bg-slate-50"><Undo2 className="h-3.5 w-3.5" />元の順</button>}
      </div>
      <View key={item.id} p={item} ch={ch} onNext={() => go(1)} last={i === list.length - 1} />
      <ReviewFlags review={item.review} />
      <TagChips tags={item.tags} />
    </div>
  );
}
