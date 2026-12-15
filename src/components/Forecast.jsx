import { useMemo } from 'react';
import forecast from '../data/forecast.json';
import { STAGES, chapters } from '../lib/data.js';
import { useNav } from '../lib/nav.js';

// 直前予想：miniいけ先生とマイ政経予備校の2027年向け予想を突き合わせたもの。
// both＝両方で扱われている最重要、miniike／myseikei＝片方だけの補完。
// 演習ボタンは章全体ではなく、テーマの関連用語を含む問題だけに絞る。
const LEVEL = {
  both: { label: '最重要（両方）', cls: 'bg-rose-500 text-white', card: 'border-rose-200' },
  miniike: { label: 'miniいけ先生のみ', cls: 'bg-sky-100 text-sky-800', card: 'border-slate-200' },
  myseikei: { label: 'マイ政経予備校のみ', cls: 'bg-emerald-100 text-emerald-800', card: 'border-slate-200' },
};

// 「政治 第3章」のような表示名から章IDを引く（章タイトルの先頭の数字＝ワークの章番号）
const chapterIdOf = (label) => {
  const [subject, num] = label.split(' ');
  const n = num.replace(/[^0-9]/g, '');
  return chapters.find((c) => (c.subject ?? '公共') === subject && c.title.startsWith(`${n} `))?.chapterId;
};

// 問題の中身（タグ・題名・本文・選択肢・解説）を1つの文字列にして、用語が含まれるか見る
const itemText = (item) => JSON.stringify(item);

// テーマごと、ステージごとに「関連用語を含む問題」のID一覧
function relatedIds(theme) {
  const cids = theme.chapters.map(chapterIdOf).filter(Boolean);
  const out = { A: [], B: [], C: [] };
  for (const ch of chapters) {
    if (!cids.includes(ch.chapterId)) continue;
    for (const stage of ['A', 'B', 'C']) {
      for (const item of ch[STAGES[stage].key]) {
        const text = itemText(item);
        if (theme.terms.some((term) => text.includes(term))) out[stage].push(item.id);
      }
    }
  }
  return out;
}

export default function Forecast() {
  const { go } = useNav();
  const related = useMemo(() => forecast.themes.map(relatedIds), []);
  const groups = [
    ['both', '最重要：両チャンネルで被っている'],
    ['miniike', '補完：miniいけ先生だけ'],
    ['myseikei', '補完：マイ政経予備校だけ'],
  ];
  return (
    <div>
      <p className="text-[11px] leading-relaxed text-slate-500">
        miniいけ先生「2027共通テスト公共、政治・経済出題予想 時事10選」と、マイ政経予備校「共テ公共政経FINAL2027」「時事FINAL2027」を突き合わせた予想です。演習ボタンは、関連用語を含む問題だけに絞って開きます。
      </p>
      {groups.map(([level, heading]) => {
        const items = forecast.themes.map((t, i) => ({ t, rel: related[i] })).filter(({ t }) => t.level === level);
        if (!items.length) return null;
        return (
          <section key={level} className="mt-5">
            <h2 className="text-sm font-extrabold text-slate-800">{heading}（{items.length}件）</h2>
            <div className="mt-2 space-y-2">
              {items.map(({ t, rel }) => (
                <article key={t.title} className={`rounded-2xl border bg-white px-4 py-3 shadow-sm ${LEVEL[level].card}`}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold leading-snug">{t.title}</h3>
                    <span className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-bold ${LEVEL[level].cls}`}>{LEVEL[level].label}</span>
                  </div>
                  {t.note && <p className="mt-1 text-[11px] font-medium text-slate-500">{t.note}</p>}
                  <p className="mt-2 text-[13px] leading-relaxed text-slate-700">{t.reason}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {t.terms.map((term) => (
                      <span key={term} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">{term}</span>
                    ))}
                  </div>
                  <p className="mt-3 text-[11px] text-slate-500">{t.chapters.join('・')}の中で、関連用語を含む問題だけ</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {['A', 'B', 'C'].map((stage) => (
                      <button key={stage} type="button" disabled={rel[stage].length === 0}
                        onClick={() => go({ name: 'stage', stage, scope: { onlyIds: [...rel.A, ...rel.B, ...rel.C], forecast: t.title } })}
                        className="min-h-9 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-indigo-700 active:bg-indigo-100 disabled:opacity-40">
                        STAGE {stage}（{rel[stage].length}問）›
                      </button>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
