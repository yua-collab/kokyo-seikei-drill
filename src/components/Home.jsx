import { useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import { traps, chapters, entries, FILTERS, STAGES, STAGE_IDS, tagList, tally } from '../lib/data.js';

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

function StageRow({ stage, list, prog, onStart }) {
  const t = tally(list, stage, prog);
  const disabled = list.length === 0;
  return (
    <button type="button" disabled={disabled} onClick={onStart} className="block w-full rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 text-left shadow-sm active:bg-slate-50 disabled:opacity-40">
      <div className="flex items-center justify-between">
        <span className="text-base font-bold"><span className={`mr-2 rounded-md px-2 py-0.5 text-xs text-white ${{ A: 'bg-sky-500', B: 'bg-indigo-600', C: 'bg-rose-500' }[stage]}`}>STAGE {stage}</span>{STAGES[stage].name}</span>
        <span className="text-sm text-slate-600">{list.length}問 ›</span>
      </div>
      <div className="mt-2"><Bar t={t} /></div>
      <div className="mt-1 text-xs text-slate-600">✓OK {t.ok}／📌要復習 {t.pin}／✕誤答 {t.wrong}（全{t.total}）</div>
    </button>
  );
}

export function Group({ title, chapterIds, filter, prog }) {
  const { go } = useNav();
  return (
    <section className="mt-4 space-y-2.5">
      <h2 className="px-1 text-lg font-extrabold">{title}</h2>
      {STAGE_IDS.map((s) => (
        <StageRow key={s} stage={s} prog={prog} list={entries(s, { chapterIds, filter }, prog)}
          onStart={() => go({ name: 'stage', stage: s, scope: { chapterIds, filter } })} />
      ))}
    </section>
  );
}

export default function Home() {
  const prog = useProgress();
  const { go, openTrap } = useNav();
  const goHomeToWork = () => go({ name: 'stage', stage: 'B', scope: {} });
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const tags = useMemo(tagList, []);
  const shown = tags.filter((t) => t.tag.includes(q)).slice(0, q ? 60 : 30);

  return (
    <main className="mx-auto max-w-lg px-4 pb-16 pt-5">
      <h1 className="flex items-center gap-2 text-xl font-extrabold"><BookOpen className="text-indigo-600" />共通テスト「公共」最速周回ワーク</h1>
      <button type="button" onClick={goHomeToWork} className="mt-3 min-h-12 w-full rounded-2xl bg-indigo-600 text-sm font-bold text-white shadow-md shadow-indigo-200 active:scale-95">▶ すぐ演習に戻る（STAGE B）</button>

      <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1" role="radiogroup" aria-label="絞り込み">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} onClick={() => setFilter(f.id)}
            className={`h-11 shrink-0 rounded-full px-4 text-sm font-bold ${filter === f.id ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>
            {filter === f.id && '✓ '}{f.label}
          </button>
        ))}
      </div>

      {traps.length > 0 && (
        <button type="button" onClick={() => openTrap(traps[0].id)} className="mt-4 flex w-full items-center justify-between rounded-2xl border-2 border-indigo-200 bg-white px-4 py-3.5 text-left active:bg-indigo-50">
          <span><span className="block font-bold text-indigo-700">⚖ ひっかけ対比</span><span className="text-xs text-slate-500">似た用語を並べて、違いをタップで確かめる（{traps.length}セット）</span></span>
          <span className="text-indigo-500">›</span>
        </button>
      )}
      {chapters.length === 0 && <p className="mt-8 text-center text-slate-500">データがありません（data-src を確認してください）。</p>}
      {chapters.length > 1 && <Group title="すべての章をまとめて" chapterIds={undefined} filter={filter} prog={prog} />}
      {chapters.map((ch) => <Group key={ch.chapterId} title={ch.title} chapterIds={[ch.chapterId]} filter={filter} prog={prog} />)}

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

      <button type="button" onClick={() => window.confirm('要復習ピンと誤答の記録をすべて消します。よろしいですか？') && prog.reset()}
        className="mt-10 h-11 w-full rounded-xl text-sm text-slate-500 ring-1 ring-slate-200 active:bg-slate-100">進捗をリセット</button>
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
