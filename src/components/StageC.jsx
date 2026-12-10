import { useMemo, useState } from 'react';
import { Pin, ChevronRight } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { blanksOf } from '../lib/data.js';
import { circ, getPool, isObj, lab, poolVals } from '../lib/util.js';
import { Thumb, thumbBtn } from './Shell.jsx';
import { Empty, Pills, ReviewFlags, TagChips } from './ui.jsx';
import { cLabel, isMastered } from '../lib/data.js';
import { Rich, RichCtx } from './rich.jsx';

const KIND = {
  person_swap: '人物のすり替え', term_swap: '用語のすり替え', definition_error: '定義の誤り',
  scope_or_number: '範囲・数字の誤り', cause_or_relation: '因果・関係の誤り', other: 'その他',
};

function Header({ p }) {
  const s = p.source;
  const src = s ? [s.label, s.year && `${s.year}年`, s.session, s.subject].filter(Boolean).join('　') : '';
  return (
    <>
      {src && <div className="mb-1 inline-block rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">{src}</div>}
      <div className="text-xs text-slate-500">{p.sectionTitle}{p.no != null && `　問${p.no}`}{p.page != null && `　p.${p.page}`}</div>
      <p className="mt-2 whitespace-pre-line text-base font-bold leading-relaxed">{p.prompt}</p>
    </>
  );
}

// 答え合わせ後に右下へ出るボタン（要復習ピン・次へ）
function After({ k, onNext, last }) {
  const prog = useProgress();
  const pinned = prog.mark[k] === 'pin';
  return (
    <Thumb>
      <button type="button" onClick={() => prog.setMark(k, pinned ? null : 'pin')} aria-pressed={pinned} className={`${thumbBtn} flex items-center gap-1.5 ${pinned ? 'bg-yellow-300 text-yellow-950' : 'bg-white text-slate-800 ring-1 ring-slate-300'}`}><Pin size={18} />{pinned ? '要復習にした' : '要復習にする'}</button>
      {!last && <button type="button" onClick={onNext} className={`${thumbBtn} flex items-center gap-1 bg-indigo-600 text-white`}>次の問題<ChevronRight size={18} /></button>}
    </Thumb>
  );
}

const Result = ({ ok }) => (
  <p className={`mt-3 rounded-xl p-3 text-center font-bold ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{ok ? '○ 正解！' : '× 不正解'}</p>
);

const Seg = ({ value, set, items }) => (
  <div role="radiogroup" className="mt-3 flex gap-1 rounded-xl bg-slate-200 p-1">
    {items.map(([v, t]) => (
      <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => set(v)} className={`h-11 flex-1 rounded-lg text-sm font-bold ${value === v ? 'bg-indigo-600 text-white' : 'text-slate-600'}`}>{value === v && '✓ '}{t}</button>
    ))}
  </div>
);

// 本番マーク（①〜⑥）の選択肢一覧
function MarkList({ p, fmt, picked, done, onPick }) {
  return (
    <div className="mt-3 space-y-2">
      {p.markOptions.map((o, i) => {
        const n = i + 1;
        let cls = picked === n ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white';
        let mark = '';
        if (done) {
          if (n === p.correctMark) { cls = 'border-emerald-500 bg-emerald-50'; mark = '○ '; }
          else if (picked === n) { cls = 'border-rose-500 bg-rose-50'; mark = '× '; }
        }
        return (
          <button key={i} type="button" disabled={done} onClick={() => onPick(n)} className={`flex min-h-12 w-full gap-2 rounded-xl border-2 px-3 py-2 text-left text-sm ${cls}`}>
            <span className="font-bold">{mark}{circ(n)}</span><span className="flex-1">{fmt(o)}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- error_correction ----------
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
  return str.match(/.{1,2}/gs).map((t, i) => ({ t, s: offset + i * 2 }));
}

function ChoiceText({ c, hunt, done, found, onHit, onMiss }) {
  const ranges = spanRanges(c.text, c.errors);
  const parts = [];
  let pos = 0;
  for (const r of ranges) {
    if (r.s > pos) parts.push({ plain: c.text.slice(pos, r.s), s: pos });
    parts.push({ err: r });
    pos = r.e;
  }
  if (pos < c.text.length) parts.push({ plain: c.text.slice(pos), s: pos });
  return (
    <span className="leading-loose">
      {parts.map((pt, i) => {
        if (pt.err) {
          const e = c.errors[pt.err.idx];
          if (done || found[pt.err.idx]) {
            return <span key={i}><s className="text-rose-600 decoration-2">{e.span}</s><b className="mx-0.5 rounded bg-emerald-100 px-1 text-emerald-800">{e.fix}</b></span>;
          }
          return hunt ? <span key={i} role="button" tabIndex={0} onClick={() => onHit(pt.err.idx)} className="cursor-pointer rounded px-0.5 active:bg-rose-100">{e.span}</span> : <span key={i}>{e.span}</span>;
        }
        if (!hunt || done) return <span key={i}>{pt.plain}</span>;
        return tokenize(pt.plain, pt.s).map((tk, j) => (
          <span key={`${i}-${j}`} role="button" tabIndex={0} onClick={() => onMiss(tk.t)} className="cursor-pointer rounded active:bg-slate-200">{tk.t}</span>
        ));
      })}
    </span>
  );
}

function ErrorCorrection({ p, onNext, last }) {
  const prog = useProgress();
  const [mode, setMode] = useState('choose');
  const [picked, setPicked] = useState(null);
  const [found, setFound] = useState({});
  const [msg, setMsg] = useState({});
  const done = picked != null;
  const ok = picked === p.correctChoice;
  const pick = (n) => { if (done) return; setPicked(n); prog.answer(p.id, n === p.correctChoice); };
  const hunt = mode === 'hunt' && !done;
  return (
    <>
      <Header p={p} />
      <p className="mt-1 text-xs text-slate-500">{p.ask === 'incorrect' ? '誤っているものを選ぶ問題' : '正しいものを選ぶ問題'}</p>
      {!done && <Seg value={mode} set={setMode} items={[['choose', '4択で答える'], ['hunt', '誤文ハンター']]} />}
      {hunt && <p className="mt-2 text-xs text-slate-600">選択肢の文の中で「誤りだと思う語句」を直接タップ。見つけたら正しい語句が出ます。</p>}
      <div className="mt-3 space-y-3">
        {p.choices.map((c) => {
          const isAns = done && c.n === p.correctChoice;
          const isBad = done && picked === c.n && !isAns;
          const cls = isAns ? 'border-emerald-500 bg-emerald-50' : isBad ? 'border-rose-500 bg-rose-50' : 'border-slate-200 bg-white';
          const hits = (id) => (i) => {
            setFound((f) => ({ ...f, [`${id}:${i}`]: true }));
            const e = c.errors[i];
            setMsg((m) => ({ ...m, [id]: { ok: true, t: `✔ 誤りです。正しくは「${e.fix}」（${KIND[e.kind] ?? 'その他'}）` } }));
          };
          const f2 = Object.fromEntries(c.errors.map((_, i) => [i, !!found[`${c.n}:${i}`]]));
          const body = (
            <div className="flex gap-2 text-sm">
              <span className="font-bold">{isAns ? '○ ' : isBad ? '× ' : ''}{c.n}</span>
              <ChoiceText c={c} hunt={hunt} done={done} found={f2} onHit={hits(c.n)} onMiss={(t) => setMsg((m) => ({ ...m, [c.n]: { ok: false, t: `「${t.trim() || '　'}」は誤りではありません` } }))} />
            </div>
          );
          return (
            <div key={c.n} className={`rounded-xl border-2 p-3 ${cls}`}>
              {mode === 'choose' && !done
                ? <button type="button" onClick={() => pick(c.n)} className="block min-h-11 w-full text-left">{body}</button>
                : body}
              {hunt && (
                <>
                  {msg[c.n] && <p className={`mt-2 text-xs font-bold ${msg[c.n].ok ? 'text-emerald-700' : 'text-slate-600'}`}>{msg[c.n].t}</p>}
                  <button type="button" onClick={() => pick(c.n)} className="mt-2 h-10 rounded-lg bg-indigo-600 px-4 text-sm font-bold text-white">これを選ぶ</button>
                </>
              )}
              {done && (
                <div className="mt-2 border-t border-slate-200 pt-2 text-xs leading-relaxed">
                  {c.errors.length > 0
                    ? c.errors.map((e, i) => (
                      <div key={i}><b className="text-rose-700">誤</b>「<s>{e.span}</s>」→「<b className="text-emerald-700">{e.fix}</b>」（{KIND[e.kind] ?? 'その他'}{e.inferred ? '・推定' : ''}）</div>
                    ))
                    : <div className="font-bold text-emerald-700">✔ 正しい文</div>}
                  {c.note && <div className="mt-1 whitespace-pre-line text-slate-600">{c.note}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {done && <Result ok={ok} />}
      {done && <After k={p.id} onNext={onNext} last={last} />}
    </>
  );
}

// ---------- matching ----------
const toMap = (v, keys) => (isObj(v) ? v : Array.isArray(v) && v.length === keys.length ? Object.fromEntries(keys.map((k, i) => [k, v[i]])) : null);

function Matching({ p, onNext, last }) {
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
  const judge = () => { setJudged(true); prog.answer(p.id, keys.every(itemOk)); };
  const fmt = (o) => {
    const m = toMap(o, keys);
    if (m) return p.items.map((it) => `${it.key}：${labelOf(canon(m[it.key]))}`).join('　');
    return String(o);
  };
  return (
    <>
      <Header p={p} />
      {p.markOptions?.length > 0 && !judged && (
        <label className="mt-3 flex h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={mark} onChange={(e) => setMark(e.target.checked)} />本番マーク（①〜{circ(p.markOptions.length)}）で答える</label>
      )}
      <div className="mt-3 space-y-2">
        {p.items.map((it) => (
          <div key={it.key} className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
            <div className="flex items-start gap-2 text-sm">
              <span className="font-bold text-indigo-600">{it.key}</span><span className="flex-1 leading-relaxed">{it.text}</span>
              {!mark && (
                <button type="button" disabled={judged} aria-label={`${it.key}の答え枠`} onClick={() => (slots[it.key] ? (setSlots((s) => { const n = { ...s }; delete n[it.key]; return n; }), setActive(it.key)) : setActive(it.key))}
                  className={`h-11 min-w-16 shrink-0 rounded-lg border-2 px-2 text-sm font-bold ${judged ? (itemOk(it.key) ? 'border-emerald-500 bg-emerald-50' : 'border-rose-500 bg-rose-50') : active === it.key ? 'border-indigo-600 bg-white ring-2 ring-indigo-300' : slots[it.key] ? 'border-indigo-300 bg-indigo-100' : 'border-dashed border-slate-300'}`}>
                  {judged && (itemOk(it.key) ? '○ ' : '× ')}{slots[it.key] ? labelOf(slots[it.key]) : '　'}
                </button>
              )}
            </div>
            {judged && !mark && !itemOk(it.key) && want && <p className="mt-1 text-xs font-bold text-emerald-700">正解：{labelOf(canon(want[it.key]))}</p>}
            {judged && p.explanations?.[it.key] && <p className="mt-1 whitespace-pre-line text-xs text-slate-600">{p.explanations[it.key]}</p>}
          </div>
        ))}
      </div>
      {!mark ? (
        <>
          <div className="mt-3 flex flex-wrap gap-2">
            {p.targets.map((t) => {
              const gray = !reuse && used.has(t.key);
              return <button key={t.key} type="button" disabled={gray || judged} onClick={() => fillWith(t.key)} className={`min-h-12 rounded-full px-4 text-sm font-bold ${gray || judged ? 'bg-slate-100 text-slate-400' : 'bg-indigo-600 text-white active:bg-indigo-700'}`}>{t.label}</button>;
            })}
          </div>
          {!judged && allFilled && <Thumb><button type="button" onClick={judge} className={`${thumbBtn} bg-emerald-600 text-white`}>答え合わせ</button></Thumb>}
        </>
      ) : (
        <MarkList p={p} fmt={fmt} picked={picked} done={judged} onPick={(n) => { setPicked(n); setJudged(true); prog.answer(p.id, n === p.correctMark); }} />
      )}
      {judged && <Result ok={ok} />}
      {judged && <After k={p.id} onNext={onNext} last={last} />}
    </>
  );
}

// ---------- cloze_combo ----------
function Cloze({ p, onNext, last }) {
  const prog = useProgress();
  const blanks = useMemo(() => blanksOf(p), [p]);
  const [vals, setVals] = useState({});
  const [active, setActive] = useState(blanks[0]?.id);
  const [judged, setJudged] = useState(false);
  const [mark, setMark] = useState(false);
  const [picked, setPicked] = useState(null);
  const okOf = (b) => vals[b.id] === b.answer;
  const all = blanks.every((b) => vals[b.id]);
  const ok = judged && (mark ? picked === p.correctMark : blanks.every(okOf));
  const ab = blanks.find((b) => b.id === active);
  const chips = ab ? poolVals(getPool(p.pools, ab.pool)) : [];

  const renderBlank = (s) => {
    const b = blanks.find((x) => x.id === s.id) ?? s;
    const v = vals[b.id];
    const cls = judged ? (okOf(b) ? 'border-emerald-500 bg-emerald-50' : 'border-rose-500 bg-rose-50')
      : active === b.id ? 'border-indigo-600 bg-white ring-2 ring-indigo-300' : v ? 'border-indigo-300 bg-indigo-100' : 'border-sky-300 bg-sky-100';
    return (
      <button type="button" disabled={judged || mark} onClick={() => { setActive(b.id); if (v) setVals((x) => { const n = { ...x }; delete n[b.id]; return n; }); }}
        className={`mx-0.5 inline-block min-h-9 min-w-16 rounded-full border-2 px-3 py-1 align-middle text-sm font-bold ${cls}`}>
        {judged && (okOf(b) ? '○ ' : '× ')}{v ?? (lab(b.id) || '　')}
      </button>
    );
  };
  const pickChip = (c) => {
    if (judged || !ab) return;
    const next = { ...vals, [ab.id]: c };
    setVals(next);
    setActive(blanks.find((b) => !next[b.id])?.id ?? null);
  };
  const fmt = (o) => {
    const m = toMap(o, blanks.map((b) => b.id));
    return m ? blanks.map((b) => `${lab(b.id) || b.id}：${m[b.id]}`).join('　') : String(o);
  };
  return (
    <>
      <Header p={p} />
      {p.markOptions?.length > 0 && !judged && (
        <label className="mt-3 flex h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={mark} onChange={(e) => setMark(e.target.checked)} />本番マーク（①〜{circ(p.markOptions.length)}）で答える</label>
      )}
      <RichCtx.Provider value={{ renderBlank, notes: {} }}>
        <div className="mt-3 rounded-2xl bg-white p-4 text-sm leading-[2.5] ring-1 ring-slate-200"><Rich v={p.segments} /></div>
      </RichCtx.Provider>
      {!mark ? (
        <>
          {!judged && ab && (
            <div className="mt-3">
              <div className="mb-1 text-xs text-slate-500">空欄 {lab(ab.id) || ''} に入る語句</div>
              <div className="flex flex-wrap gap-2">{chips.map((c) => <button key={c} type="button" onClick={() => pickChip(c)} className="min-h-12 rounded-full bg-indigo-600 px-4 text-sm font-bold text-white active:bg-indigo-700">{c}</button>)}</div>
            </div>
          )}
          {!judged && all && <Thumb><button type="button" onClick={() => { setJudged(true); prog.answer(p.id, blanks.every(okOf)); }} className={`${thumbBtn} bg-emerald-600 text-white`}>答え合わせ</button></Thumb>}
        </>
      ) : (
        <MarkList p={p} fmt={fmt} picked={picked} done={judged} onPick={(n) => { setPicked(n); setJudged(true); prog.answer(p.id, n === p.correctMark); }} />
      )}
      {judged && !mark && blanks.some((b) => !okOf(b)) && (
        <p className="mt-3 text-sm text-emerald-800">正解：{blanks.map((b) => `${lab(b.id) || b.id}＝${b.answer}`).join('　')}</p>
      )}
      {judged && p.explanations && Object.keys(p.explanations).length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-slate-600">{Object.entries(p.explanations).map(([k, t]) => <li key={k} className="whitespace-pre-line"><b>{lab(k) || k}</b>　{t}</li>)}</ul>
      )}
      {judged && <Result ok={ok} />}
      {judged && <After k={p.id} onNext={onNext} last={last} />}
    </>
  );
}

// ---------- choice / unsupported ----------
function Choice({ p, onNext, last }) {
  const prog = useProgress();
  const [picked, setPicked] = useState(null);
  const done = picked != null;
  const ex = p.explanations ?? {};
  return (
    <>
      <Header p={p} />
      <div className="mt-3 space-y-2">
        {p.choices.map((c) => {
          let cls = 'border-slate-200 bg-white';
          let mark = '';
          if (done) {
            if (c.n === p.correctChoice) { cls = 'border-emerald-500 bg-emerald-50'; mark = '○ '; }
            else if (picked === c.n) { cls = 'border-rose-500 bg-rose-50'; mark = '× '; }
          }
          return (
            <div key={c.n} className={`rounded-xl border-2 p-3 ${cls}`}>
              <button type="button" disabled={done} onClick={() => { setPicked(c.n); prog.answer(p.id, c.n === p.correctChoice); }} className="flex min-h-11 w-full gap-2 text-left text-sm">
                <span className="font-bold">{mark}{c.n}</span><span className="flex-1 whitespace-pre-line">{c.text}</span>
              </button>
              {done && ex[String(c.n)] && <p className="mt-2 border-t border-slate-200 pt-2 text-xs text-slate-600 whitespace-pre-line">{ex[String(c.n)]}</p>}
            </div>
          );
        })}
      </div>
      {done && ex._all && <p className="mt-3 whitespace-pre-line rounded-xl bg-slate-100 p-3 text-xs text-slate-700">{ex._all}</p>}
      {done && <Result ok={picked === p.correctChoice} />}
      {done && <After k={p.id} onNext={onNext} last={last} />}
    </>
  );
}

function UnsupportedC({ p, onNext, last }) {
  const prog = useProgress();
  const [show, setShow] = useState(false);
  return (
    <>
      <Header p={p} />
      <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <span className="rounded-full bg-amber-500 px-2.5 py-1 text-xs font-bold text-white">📄 紙のワーク{p.page != null ? ` p.${p.page}` : ''} 参照</span>
        <p className="mt-2 whitespace-pre-line leading-relaxed">{p.description}</p>
      </div>
      {!show ? (
        <button type="button" onClick={() => setShow(true)} className="mt-3 h-12 w-full rounded-xl border-2 border-dashed border-slate-300 text-slate-500">紙で解いたら、タップで正解番号を表示</button>
      ) : (
        <>
          <p className="mt-3 rounded-xl bg-indigo-50 p-3 text-center text-lg font-bold text-indigo-900">正解：{p.correctChoice ?? '（解答なし）'}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => prog.answer(p.id, true)} className="h-12 rounded-xl bg-emerald-600 font-bold text-white">○ 合っていた</button>
            <button type="button" onClick={() => prog.answer(p.id, false)} className="h-12 rounded-xl bg-rose-600 font-bold text-white">× 違った</button>
          </div>
          <After k={p.id} onNext={onNext} last={last} />
        </>
      )}
    </>
  );
}

const VIEWS = { error_correction: ErrorCorrection, matching: Matching, cloze_combo: Cloze, choice: Choice, unsupported: UnsupportedC };

export default function StageC({ list, activeId, setActiveId }) {
  const prog = useProgress();
  if (!list.length) return <Empty message="STAGE C に表示できる問題がありません。" />;
  const i = Math.max(0, list.findIndex((e) => e.item.id === activeId));
  const { item } = list[i];
  const go = (d) => setActiveId(list[Math.min(list.length - 1, Math.max(0, i + d))].item.id);
  const View = VIEWS[item.type] ?? UnsupportedC;
  const pills = list.map((e) => ({ id: e.item.id, label: cLabel(e.item), done: isMastered('C', e.item, prog) }));
  return (
    <div>
      <Pills items={pills} activeId={item.id} onPick={setActiveId} />
      {item.source?.label && <span className="mb-3 inline-block rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700">{item.source.label}</span>}
      <View key={item.id} p={item} onNext={() => go(1)} last={i === list.length - 1} />
      <ReviewFlags review={item.review} />
      <TagChips tags={item.tags} />
    </div>
  );
}
