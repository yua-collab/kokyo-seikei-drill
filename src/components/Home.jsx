import { useMemo, useState } from 'react';
import { BookOpen, Pin, Search } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { ConfirmDialog } from './ui.jsx';
import { clearAllCAns } from '../lib/cstore.js';
import {
  INDEX, SUBJECT_TOGGLES, refTitle, STAGES, STAGE_IDS, UNIT_NAME, FILTERS, chapterName, chaptersOfToggle, entries, subjectOf,
  tagList, tally, trapCount, trapTally, trapViews, weakCount,
} from '../lib/data.js';

function Bar({ t }) {
  const w = (n) => `${t.total ? (n / t.total) * 100 : 0}%`;
  return (
    <div className="flex h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
      <div className="bg-emerald-500" style={{ width: w(t.ok) }} />
      <div className="bg-yellow-400" style={{ width: w(t.pin) }} />
      <div className="bg-rose-500" style={{ width: w(t.wrong) }} />
    </div>
  );
}

// 何の数かが分かるように：Bは「115セット（小問1333）」、AとCは「479問」「246問」
const countText = (stage, n, t) => (stage === 'B' ? `${n}セット（小問${t.total}）` : `${n}問`);

function StageRow({ stage, list, prog, onStart }) {
  const t = tally(list, stage, prog);
  const disabled = list.length === 0;
  return (
    <button type="button" disabled={disabled} onClick={onStart} data-stage-row={stage} className="block w-full rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 text-left shadow-sm active:bg-slate-50 disabled:opacity-40">
      <div className="flex items-center justify-between gap-2">
        <span className="text-base font-bold"><span className={`mr-2 rounded-md px-2 py-0.5 text-xs text-white ${{ A: 'bg-sky-500', B: 'bg-indigo-600', C: 'bg-rose-500' }[stage]}`}>STAGE {stage}</span>{STAGES[stage].name}</span>
        <span className="shrink-0 text-sm text-slate-600">{countText(stage, list.length, t)} ›</span>
      </div>
      <div className="mt-2"><Bar t={t} /></div>
      <div className="mt-1 text-xs text-slate-600">✓OK {t.ok}／📌要復習 {t.pin}／✕誤答 {t.wrong}（全{t.total}{UNIT_NAME[stage]}）</div>
    </button>
  );
}

// 章をまたいで全体を解くとき：問題数を選んで、ランダムに出す
function CountPicker({ stage, total, onPick, onCancel }) {
  const opts = [10, 20, 30, 50].filter((n) => n < total);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50" role="dialog" aria-modal="true" aria-label="問題数を選ぶ">
      <div aria-hidden className="absolute inset-0" onClick={onCancel} />
      <div className="animate-slide-up relative w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
        <h3 className="text-lg font-extrabold">STAGE {stage}：何問解く？</h3>
        <p className="mt-1 text-xs leading-relaxed text-slate-500">章をまたいで、選んだ数だけランダムに選び、ランダムな順で出します。</p>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {opts.map((n) => <button key={n} type="button" data-pick-count={n} onClick={() => onPick(n)} className="min-h-12 rounded-xl bg-indigo-50 text-base font-extrabold text-indigo-700 active:bg-indigo-100">{n}問</button>)}
          <button type="button" data-pick-count="all" onClick={() => onPick(null)} className="min-h-12 rounded-xl border border-slate-200 text-sm font-bold text-slate-700 active:bg-slate-50">全部（{total}問）<span className="block text-[10px] font-medium text-slate-400">順番どおり</span></button>
        </div>
        <button type="button" onClick={onCancel} className="mt-3 min-h-11 w-full rounded-xl text-sm font-bold text-slate-500 active:bg-slate-100">キャンセル</button>
      </div>
    </div>
  );
}

// multi：複数の章をまとめる行（「すべての章をまとめて」など）。ここだけ問題数を選ぶ
export function Group({ title, chapterIds, filter, subject, prog, multi = false, badge }) {
  const { go } = useNav();
  const [pick, setPick] = useState(null);
  const scope = { chapterIds, filter, subject };
  return (
    <section className="mt-4 space-y-2.5" data-group={title}>
      <h2 className="px-1 text-lg font-extrabold">{badge && <span className="mr-1.5 rounded-md bg-slate-100 px-1.5 py-0.5 align-middle text-[11px] font-bold text-slate-500">{badge}</span>}{title}</h2>
      {STAGE_IDS.map((s) => {
        const list = entries(s, scope, prog);
        return (
          <StageRow key={s} stage={s} prog={prog} list={list}
            onStart={() => (multi && list.length > 10 ? setPick({ stage: s, total: list.length }) : go({ name: 'stage', stage: s, scope }))} />
        );
      })}
      {pick && (
        <CountPicker stage={pick.stage} total={pick.total} onCancel={() => setPick(null)}
          onPick={(n) => { setPick(null); go({ name: 'stage', stage: pick.stage, scope: n ? { ...scope, sample: n } : scope }); }} />
      )}
    </section>
  );
}

export default function Home() {
  const prog = useProgress();
  const { go, openTrap, openReview, resume, last } = useNav();
  const [toggle, setToggle] = useState('全部');
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const tags = useMemo(tagList, []);
  const shown = tags.filter((t) => t.tag.includes(q)).slice(0, q ? 60 : 30);

  const chs = chaptersOfToggle(toggle);
  const chapterIds = toggle === '全部' ? undefined : chs.map((c) => c.chapterId);
  const views = trapViews({ chapterIds, merge: true });
  const tt = trapTally(views, prog);
  const lastRec = last ? INDEX.get(last) : null;
  const lastInSel = lastRec && (toggle === '全部' || chs.some((c) => c.chapterId === lastRec.ch.chapterId));
  const resumeStage = lastInSel ? lastRec.stage : 'B';
  const weakN = weakCount(prog);
  const subjectName = toggle === '全部' ? 'すべての章' : toggle;

  return (
    <main className="mx-auto max-w-lg px-4 pb-16 pt-5">
      <h1 className="flex items-center gap-2 text-xl font-extrabold"><BookOpen className="text-indigo-600" />共通テスト「公共」最速周回ワーク</h1>
      <p className="mt-1 text-[11px] leading-relaxed text-slate-500">習得済み＝✓OKを付けた数。A＝用語1問、B＝小問（空欄・設問）1つ、C＝問題1問、ひっかけ対比＝設問1つ。分母は、その画面の範囲の総数です。</p>

      <button type="button" disabled={chs.length === 0} data-resume onClick={() => resume(lastInSel ? last : null, chapterIds)}
        className="mt-3 min-h-12 w-full rounded-2xl bg-indigo-600 px-3 text-sm font-bold text-white shadow-md shadow-indigo-200 active:scale-95 disabled:opacity-40">
        ▶ すぐ演習に戻る（STAGE {resumeStage}）
        {lastInSel && <span className="block text-[11px] font-medium text-indigo-200">最後に開いた問題：{refTitle(last)}</span>}
      </button>

      <button type="button" onClick={openReview} data-open-review className="mt-2 flex min-h-11 w-full items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-4 text-sm font-bold text-amber-800 active:bg-amber-100">
        <span className="flex items-center gap-1.5"><Pin className="h-4 w-4" />要復習の一覧（{weakN}件）</span><span>›</span>
      </button>

      <div className="mt-4 grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-100 p-1" role="radiogroup" aria-label="分野">
        {SUBJECT_TOGGLES.map((t) => (
          <button key={t.id} type="button" role="radio" aria-checked={toggle === t.id} onClick={() => setToggle(t.id)}
            className={`min-h-11 rounded-xl text-sm font-extrabold ${toggle === t.id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500'}`}>{t.label}</button>
        ))}
      </div>

      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="絞り込み">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}
            className={`h-11 shrink-0 rounded-full px-4 text-sm font-bold ${filter === f.id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>
            {filter === f.id && '✓ '}{f.label}
          </button>
        ))}
      </div>

      {views.length > 0 && (
        <button type="button" onClick={() => openTrap(null, { subject: toggle === '公共' || toggle === '経済' || toggle === '政治' ? toggle : '全部' })}
          className="mt-4 flex w-full items-center justify-between rounded-2xl border-2 border-indigo-200 bg-white px-4 py-3.5 text-left active:bg-indigo-50">
          <span><span className="block font-bold text-indigo-700">⚖ ひっかけ対比</span><span className="text-xs text-slate-500">似た用語を並べて、違いをタップで確かめる（{views.length}セット・設問{trapCount(views)}、正解{tt.ok}）</span></span>
          <span className="text-indigo-500">›</span>
        </button>
      )}

      {chs.length === 0 && <p className="mt-8 rounded-2xl bg-white p-6 text-center text-slate-500 ring-1 ring-slate-200">この分野の章はまだないよ。</p>}
      {chs.length > 1 && <Group multi title={toggle === '全部' ? 'すべての章をまとめて' : `${subjectName}をまとめて`} chapterIds={chapterIds} subject={toggle} filter={filter} prog={prog} />}
      {chs.map((ch) => <Group key={ch.chapterId} title={chapterName(ch)} badge={subjectOf(ch)} chapterIds={[ch.chapterId]} filter={filter} prog={prog} />)}

      <section className="mt-6">
        <h2 className="font-bold">タグで総ざらい</h2>
        <label className="mt-2 flex h-12 items-center gap-2 rounded-xl bg-white px-3 ring-1 ring-slate-200">
          <Search size={18} className="text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="人物・用語を検索（例：エリクソン）" className="h-full flex-1 bg-transparent text-sm outline-none" />
        </label>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {shown.map((t) => (
            <button key={t.tag} type="button" onClick={() => go({ name: 'tag', tag: t.tag })} className="h-10 rounded-full bg-white px-3 text-sm ring-1 ring-slate-200 active:bg-slate-50">
              #{t.tag}<span className="ml-1 text-xs text-slate-400">{t.n}</span>
            </button>
          ))}
          {shown.length === 0 && <p className="text-sm text-slate-500">一致するタグがありません。</p>}
        </div>
      </section>

      <button type="button" data-reset onClick={() => setConfirmReset(true)} className="mt-10 h-11 w-full rounded-xl text-sm text-slate-500 ring-1 ring-slate-200 active:bg-slate-100">進捗をリセット</button>
      {confirmReset && (
        <ConfirmDialog danger title="本当にリセットしますか？" body="要復習ピン・誤答・習得済み（✓OK）の記録と、STAGE C で選んだ答えをすべて消します。元に戻せません。"
          confirmLabel="リセットする" onCancel={() => setConfirmReset(false)}
          onConfirm={() => { prog.reset(); clearAllCAns(); setConfirmReset(false); }} />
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
      <section className="mt-4 space-y-2">
        {STAGE_IDS.map((s) => {
          const list = entries(s, { tag }, prog);
          return <StageRow key={s} stage={s} prog={prog} list={list} onStart={() => go({ name: 'stage', stage: s, scope: { tag } })} />;
        })}
      </section>
    </main>
  );
}
