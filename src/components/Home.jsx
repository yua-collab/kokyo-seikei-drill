import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, Dices, Flame, Pin, Search } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { ConfirmDialog } from './ui.jsx';
import { clearAllCAns } from '../lib/cstore.js';
import { clearAllBState } from '../lib/bstore.js';
import {
  FORECAST_CASES, FORECAST_CORE_IDS, FORECAST_THEMES, caseTally, forecastTally, INDEX, SUBJECT_TOGGLES, refTitle, STAGES, STAGE_IDS, UNIT_NAME, FILTERS, chapterName, chapterShort, chapters, chaptersOfToggle, entries,
  normKana, searchNotes, searchTerms, tagList, tally, trapCount, trapTally, trapViews, weakCount,
} from '../lib/data.js';
import { IcBulb, IcPin, IcScale } from './icons.jsx';

export function Bar({ t }) {
  const w = (n) => `${t.total ? (n / t.total) * 100 : 0}%`;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
      <div className="bg-emerald-500" style={{ width: w(t.ok) }} />
      <div className="bg-yellow-400" style={{ width: w(t.pin) }} />
      <div className="bg-rose-500" style={{ width: w(t.wrong) }} />
    </div>
  );
}

// 何の数かが分かるように：Aは「479問」、Bは「115問」（1セット＝1問）、Cは「246問」
const countText = (stage, n) => `${n}問`;
const STAGE_COLOR = { A: 'bg-sky-500', B: 'bg-indigo-600', C: 'bg-rose-500' };
const STAGE_TEXT = { A: 'text-sky-600', B: 'text-indigo-600', C: 'text-rose-500' };

// ステージ1行（分野まとめ・タグの画面）：詳しい進捗はここだけに出す
export function StageRow({ stage, list, prog, onStart, flat = false }) {
  const t = tally(list, stage, prog);
  const disabled = list.length === 0;
  return (
    <button type="button" disabled={disabled} onClick={onStart} data-stage-row={stage} className={`block w-full text-left active:bg-slate-50 disabled:opacity-40 ${flat ? 'px-1 py-3' : 'rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-base font-bold"><span className={`mr-2 rounded-md px-2 py-0.5 text-xs text-white ${STAGE_COLOR[stage]}`}>STAGE {stage}</span>{STAGES[stage].name}</span>
        <span className="shrink-0 text-sm text-slate-600">{countText(stage, list.length)} ›</span>
      </div>
      <div className="mt-2"><Bar t={t} /></div>
      <div className="mt-1 text-xs text-slate-600">✓OK {t.ok}／<IcPin />{t.pin}／✕{t.wrong}（全{t.total}{UNIT_NAME[stage]}）</div>
    </button>
  );
}

// 章ごと：見出し1行＋STAGE A／B／C を横に並べる（枠も背景もなし。細い縦線で区切り、進捗は細いバーだけ）
function ChapterCard({ ch, local, scope, prog, go }) {
  return (
    <section className="px-1 py-3" data-chapter-card={ch.chapterId}>
      <h3 className="mb-1.5 text-sm font-extrabold leading-snug text-slate-800">{chapterName(ch, local)}</h3>
      <div className="grid grid-cols-3 divide-x divide-slate-200">
        {STAGE_IDS.map((s) => {
          const list = entries(s, scope, prog);
          const t = tally(list, s, prog);
          return (
            <button key={s} type="button" disabled={!list.length} data-stage-row={s} onClick={() => go({ name: 'stage', stage: s, scope })}
              className="px-2.5 py-1.5 text-left active:bg-slate-100 disabled:opacity-40 first:pl-0">
              <div className="flex items-baseline justify-between gap-1">
                <span className={`text-xs font-extrabold ${STAGE_TEXT[s]}`}>{s}</span>
                <span className="text-xs font-bold text-slate-700">{list.length}問</span>
              </div>
              <div className="mt-1.5"><Bar t={t} /></div>
              <div className="mt-1 text-[10px] font-semibold text-emerald-700">{t.ok > 0 ? `✓${t.ok}` : '\u00A0'}{t.wrong > 0 && <span className="ml-1 text-rose-600">✕{t.wrong}</span>}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// 問題数を選んで、ランダムに出す。「全部」だけはランダムにせず、順番どおり
export function CountPicker({ stage, total, onPick, onCancel, filterLabel, counts = [10, 20, 30, 50] }) {
  const opts = counts.filter((n) => n < total);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50" role="dialog" aria-modal="true" aria-label="問題数を選ぶ">
      <div aria-hidden className="absolute inset-0" onClick={onCancel} />
      <div className="animate-slide-up relative w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
        <h3 className="text-lg font-extrabold">STAGE {stage}：何問解く？</h3>
        {filterLabel && <p className="mt-1 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800">「{filterLabel}」で出題します</p>}
        <p className="mt-1 text-xs leading-relaxed text-slate-500">選んだ数だけランダムに出します。解き終わったら「次へ」で、被らない次の回へ進めます。</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {opts.map((n) => <button key={n} type="button" data-pick-count={n} onClick={() => onPick(n)} className="min-h-12 rounded-xl bg-indigo-50 text-base font-extrabold text-indigo-700 active:bg-indigo-100">{n}問</button>)}
          <button type="button" data-pick-count="all" onClick={() => onPick(null)} className="min-h-12 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 active:bg-slate-50">全部（{total}問）<span className="block text-[10px] font-medium text-slate-400">順番どおり</span></button>
        </div>
        <button type="button" onClick={onCancel} className="mt-3 min-h-11 w-full rounded-xl text-sm font-bold text-slate-500 active:bg-slate-100">キャンセル</button>
      </div>
    </div>
  );
}

// 全体ランダム出題：ステージを選ぶ → 問題数を選ぶ
function RandomAll({ filter, prog, go, onClose }) {
  const fLabel = FILTERS.find((f) => f.id === filter && f.id !== 'all')?.label;
  const [pick, setPick] = useState(null);
  const scope = { filter, subject: '全部' };
  if (pick) {
    return <CountPicker stage={pick.stage} total={pick.total} onCancel={onClose} filterLabel={fLabel}
      onPick={(n) => { onClose(); go({ name: 'stage', stage: pick.stage, scope: n ? { ...scope, sample: n } : scope }); }} />;
  }
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50" role="dialog" aria-modal="true" aria-label="ステージを選ぶ">
      <div aria-hidden className="absolute inset-0" onClick={onClose} />
      <div className="animate-slide-up relative w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
        <h3 className="text-lg font-extrabold">全体ランダム出題：どのステージ？</h3>
        {fLabel && <p className="mt-1 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800" data-random-filter>「{fLabel}」で出題します（ホームの絞り込み中）</p>}
        <div className="mt-3 space-y-2">
          {STAGE_IDS.map((s) => {
            const n = entries(s, scope, prog).length;
            return (
              <button key={s} type="button" disabled={!n} data-random-stage={s} onClick={() => setPick({ stage: s, total: n })}
                className="flex min-h-12 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-4 text-left active:bg-slate-50 disabled:opacity-40">
                <span className="font-bold"><span className={`mr-2 rounded-md px-2 py-0.5 text-xs text-white ${STAGE_COLOR[s]}`}>STAGE {s}</span>{STAGES[s].name}</span>
                <span className="text-sm text-slate-600">{n}問 ›</span>
              </button>
            );
          })}
        </div>
        <button type="button" onClick={onClose} className="mt-3 min-h-11 w-full rounded-xl text-sm font-bold text-slate-500 active:bg-slate-100">キャンセル</button>
      </div>
    </div>
  );
}

// 開いた分野の中身：分野まとめの STAGE A／B／C（問題数を選ぶ）と、各章のカード
function SubjectBody({ sub, filter, prog }) {
  const { go } = useNav();
  const [pick, setPick] = useState(null);
  const chs = chaptersOfToggle(sub);
  const chapterIds = chs.map((c) => c.chapterId);
  const scope = { chapterIds, filter, subject: sub };
  return (
    <div className="border-t border-slate-100 bg-slate-50/60 px-4 pb-2" data-subject-body={sub}>
      {chs.length > 1 && (
        <div data-group={`${sub}をまとめて`}>
          <h3 className="px-1 pb-1 pt-3 text-xs font-extrabold text-slate-500">{sub}をまとめて</h3>
          <div className="divide-y divide-slate-100">
          {STAGE_IDS.map((s) => {
            const list = entries(s, scope, prog);
            return <StageRow flat key={s} stage={s} prog={prog} list={list} onStart={() => (list.length > 10 ? setPick({ stage: s, total: list.length }) : go({ name: 'stage', stage: s, scope }))} />;
          })}
          </div>
        </div>
      )}
      <h3 className="border-t border-slate-100 px-1 pb-0 pt-3 text-xs font-extrabold text-slate-500">章ごと</h3>
      <div className="divide-y divide-slate-100">
      {chs.map((ch) => <ChapterCard key={ch.chapterId} ch={ch} local scope={{ chapterIds: [ch.chapterId], filter, subject: sub }} prog={prog} go={go} />)}
      </div>
      {pick && (
        <CountPicker stage={pick.stage} total={pick.total} onCancel={() => setPick(null)} filterLabel={FILTERS.find((f) => f.id === filter && f.id !== 'all')?.label}
          onPick={(n) => { setPick(null); go({ name: 'stage', stage: pick.stage, scope: n ? { ...scope, sample: n } : scope }); }} />
      )}
    </div>
  );
}

// 2027直前予想で総点検（ホームに置くのはこの1枚だけ）。コンパクトな1枚（他のボタン・カードの密度に合わせる）。
// 時事ケースの分母は直前予想の一覧と同じ（STEP3を含む全テーマ）。基礎ワークは STEP1＋STEP2 のテーマの合算（重複する問題は1回だけ数える）
function ForecastBanner({ prog, onOpen }) {
  const base = forecastTally(FORECAST_CORE_IDS, prog).base;
  const cases = caseTally(FORECAST_CASES, prog);
  const all = { total: cases.total + base.total, ok: cases.ok + base.ok, pin: cases.pin + base.pin, wrong: cases.wrong + base.wrong };
  const pct = all.total ? Math.round((all.ok / all.total) * 100) : 0;
  const nCore = FORECAST_CORE_IDS.length;
  const nStep1 = FORECAST_THEMES.filter((t) => t.group === 'step1').length;
  return (
    <button type="button" onClick={onOpen} data-forecast-banner className="mt-2 block w-full rounded-xl border border-rose-200/80 bg-rose-50/50 px-3 py-1.5 text-left active:bg-rose-50">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-slate-800"><Flame className="h-4 w-4 shrink-0 text-rose-500" aria-hidden />2027直前予想で総点検</span>
        <span className="shrink-0 text-xs font-bold text-slate-600">習得済み {pct}％ ›</span>
      </div>
      <div className="mt-1"><Bar t={all} /></div>
      <p className="mt-0.5 text-[10px] font-semibold leading-snug text-slate-500">鉄板{nStep1}＋穴埋め{nCore - nStep1}テーマ・時事 {cases.ok}/{cases.total}・基礎 {base.ok}/{base.total}</p>
    </button>
  );
}

export default function Home({ open, setOpen, filter, setFilter }) {
  const prog = useProgress();
  const { go, openTrap, openReview, resume, last, jump, openNote, openForecast } = useNav();
  const [q, setQ] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [randomAll, setRandomAll] = useState(false);
  const filterRow = useRef(null);
  // 選んでいる絞り込みのピルが、画面の外に隠れないように、行の中でそのピルを見える位置へ寄せる
  useLayoutEffect(() => {
    const box = filterRow.current;
    const el = box?.querySelector('[aria-checked="true"]');
    if (!box || !el) return;
    box.scrollLeft = Math.max(0, el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2);
  }, [filter]);
  const tags = useMemo(tagList, []);
  const shown = q ? tags.filter((t) => normKana(t.tag).includes(normKana(q))).slice(0, 60) : tags.slice(0, 30);
  const found = useMemo(() => searchTerms(q), [q]);
  const foundNotes = useMemo(() => searchNotes(q), [q]);

  const chs = open ? chaptersOfToggle(open) : chapters;
  const chapterIds = open ? chs.map((c) => c.chapterId) : undefined;
  const views = trapViews({ chapterIds, merge: true });
  const tt = trapTally(views, prog);
  const lastRec = last ? INDEX.get(last) : null;
  const lastInSel = lastRec && (!open || chs.some((c) => c.chapterId === lastRec.ch.chapterId));
  const resumeStage = lastInSel ? lastRec.stage : 'B';
  const weakN = weakCount(prog);

  return (
    <main className="mx-auto max-w-lg px-4 pb-16 pt-5">
      <h1 className="flex items-center gap-2 text-xl font-extrabold"><BookOpen className="text-indigo-600" />公共・政経ドリル</h1>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">習得済み＝✓OKの数。A＝用語1つ、B＝セット1つ、C＝問題1問、ひっかけ＝設問1つ。</p>

      <button type="button" disabled={chs.length === 0} data-resume onClick={() => resume(lastInSel ? last : null, chapterIds)}
        className="mt-3 min-h-12 w-full rounded-2xl bg-indigo-600 px-3 text-sm font-bold text-white shadow-md shadow-indigo-200 active:scale-95 disabled:opacity-40">
        ▶ すぐ演習に戻る（STAGE {resumeStage}）
        {lastInSel && <span className="block text-[11px] font-medium text-indigo-200">最後に開いた問題：{refTitle(last)}</span>}
      </button>

      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={openReview} data-open-review className="flex min-h-11 items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-3 text-sm font-bold text-amber-800 active:bg-amber-100">
          <span className="flex items-center gap-1.5"><Pin className="h-4 w-4" />要復習（{weakN}件）</span><span>›</span>
        </button>
        {views.length > 0 && (
          <button type="button" onClick={() => openTrap(null, { subject: open ?? '全部' })}
            className="row-span-2 flex items-center justify-between gap-2 rounded-2xl border-2 border-indigo-200 bg-white px-3 py-2 text-left active:bg-indigo-50">
            <span className="min-w-0"><span className="block text-sm font-bold text-indigo-700" data-trap-scope><IcScale className="mr-1" />{open ? `${open}のひっかけ対比` : 'ひっかけ対比'}</span>
              <span className="text-xs text-slate-500"><span className="whitespace-nowrap">{views.length}セット</span>・<span className="whitespace-nowrap">設問{trapCount(views)}</span>・<span className="whitespace-nowrap">正解{tt.ok}</span></span></span>
            <span className="shrink-0 text-indigo-500">›</span>
          </button>
        )}
        <button type="button" onClick={() => setRandomAll(true)} data-random-all className="flex min-h-11 items-center justify-between rounded-2xl border border-emerald-300 bg-emerald-50 px-3 text-sm font-bold text-emerald-800 active:bg-emerald-100">
          <span className="flex items-center gap-1.5"><Dices className="h-4 w-4" />全部（ランダム）</span><span>›</span>
        </button>
      </div>
      {randomAll && <RandomAll filter={filter} prog={prog} go={go} onClose={() => setRandomAll(false)} />}

      {FORECAST_THEMES.length > 0 && <ForecastBanner prog={prog} onOpen={openForecast} />}

      <div ref={filterRow} className="no-scrollbar relative -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="絞り込み">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}
            className={`h-11 shrink-0 rounded-full px-4 text-sm font-bold ${filter === f.id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>
            {filter === f.id && '✓ '}{f.label}
          </button>
        ))}
      </div>

      <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm" data-subject-accordion>
        {SUBJECT_TOGGLES.filter((t) => t.subjects).map((t) => {
          const isOpen = open === t.id;
          const n = chaptersOfToggle(t.id).length;
          return (
            <section key={t.id}>
              <button type="button" aria-expanded={isOpen} data-subject={t.id} onClick={() => setOpen(isOpen ? null : t.id)}
                className="flex min-h-14 w-full items-center justify-between gap-2 px-4 text-left">
                <span className="text-lg font-extrabold text-slate-900">{t.label}<span className="ml-2 text-xs font-bold text-slate-400">{n}章</span></span>
                {isOpen ? <ChevronDown className="h-5 w-5 text-emerald-600" aria-hidden /> : <ChevronRight className="h-5 w-5 text-emerald-500" aria-hidden />}
              </button>
              {isOpen && <SubjectBody sub={t.id} filter={filter} prog={prog} />}
            </section>
          );
        })}
      </div>

      <section className="mt-6">
        <h2 className="font-bold">タグで総ざらい</h2>
        <label className="mt-2 flex h-12 items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-slate-200">
          <Search size={18} className="text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="人物・用語を検索（例：エリクソン）" className="h-full flex-1 bg-transparent text-sm outline-none" />
        </label>
        {q && found.length > 0 && (
          <div className="mt-2" data-search-terms>
            <h3 className="mb-1 px-1 text-[11px] font-bold text-slate-400">用語・人物（STAGE A）{found.length}件</h3>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
              {found.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => jump(r.id)} data-search-term className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left active:bg-slate-50">
                    <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${r.person ? 'bg-rose-100 text-rose-700' : 'bg-sky-100 text-sky-700'}`}>{r.person ? '人物' : '用語'}</span>
                    <span className="min-w-0 flex-1 text-sm font-bold text-slate-800">{r.name}</span>
                    <span className="shrink-0 text-[11px] font-bold text-emerald-700">{chapterShort(r.ch)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {q && foundNotes.length > 0 && (
          <div className="mt-2" data-search-notes>
            <h3 className="mb-1 px-1 text-[11px] font-bold text-slate-400">知識シート（<IcBulb />）{foundNotes.length}件</h3>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl bg-white ring-1 ring-slate-200">
              {foundNotes.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => openNote(r.note)} data-search-note className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left active:bg-slate-50">
                    <span className="shrink-0 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">知識</span>
                    <span className="min-w-0 flex-1 text-sm font-bold text-slate-800">{r.note.title}</span>
                    <span className="shrink-0 text-[11px] font-bold text-emerald-700">{chapterShort(r.ch)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {(shown.length > 0 || !q) && q && <h3 className="mb-1 mt-3 px-1 text-[11px] font-bold text-slate-400">タグ {shown.length}件</h3>}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {shown.map((t) => (
            <button key={t.tag} type="button" onClick={() => go({ name: 'tag', tag: t.tag })} className="h-10 rounded-full bg-white px-3 text-sm ring-1 ring-slate-200 active:bg-slate-50">
              <span className="mr-1 text-[10px] font-bold text-indigo-400">タグ</span>#{t.tag}<span className="ml-1 text-xs text-slate-400">{t.n}</span>
            </button>
          ))}
          {shown.length === 0 && found.length === 0 && foundNotes.length === 0 && <p className="text-sm text-slate-500">一致するタグ・用語・人物がありません。</p>}
        </div>
      </section>

      <button type="button" data-reset onClick={() => setConfirmReset(true)} className="mt-10 h-11 w-full rounded-xl text-sm text-slate-500 ring-1 ring-slate-200 active:bg-slate-100">進捗をリセット</button>
      {confirmReset && (
        <ConfirmDialog danger title="本当にリセットしますか？" body="要復習ピン・誤答・習得済み（✓OK）の記録と、STAGE C で選んだ答えをすべて消します。元に戻せません。"
          confirmLabel="リセットする" onCancel={() => setConfirmReset(false)}
          onConfirm={() => { prog.reset(); clearAllCAns(); clearAllBState(); setConfirmReset(false); }} />
      )}
    </main>
  );
}

export function TagPage({ tag }) {
  const prog = useProgress();
  const { go, back } = useNav();
  return (
    <main className="mx-auto max-w-lg px-4 pb-16 pt-5">
      <button type="button" onClick={back} className="h-11 text-sm text-indigo-600">‹ ホームへ</button>
      <h1 className="text-xl font-bold">#{tag}</h1>
      <p className="mt-1 text-sm text-slate-600">この人物・用語に関係する問題を、STAGE A・B・Cからまとめて復習します。</p>
      <section className="mt-4 divide-y divide-slate-200 rounded-2xl bg-white px-3 ring-1 ring-slate-200">
        {STAGE_IDS.map((s) => {
          const list = entries(s, { tag }, prog);
          return <StageRow flat key={s} stage={s} prog={prog} list={list} onStart={() => go({ name: 'stage', stage: s, scope: { tag } })} />;
        })}
      </section>
    </main>
  );
}
