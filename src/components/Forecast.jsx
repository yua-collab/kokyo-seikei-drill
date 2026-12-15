import forecast from '../data/forecast.json';
import { chapters } from '../lib/data.js';
import { useNav } from '../lib/nav.js';

// 直前予想：miniいけ先生とマイ政経予備校の2027年向け予想を突き合わせたもの。
// both＝両方で扱われている最重要、miniike／myseikei＝片方だけの補完。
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

export default function Forecast() {
  const { go } = useNav();
  const groups = [
    ['both', '最重要：両チャンネルで被っている'],
    ['miniike', '補完：miniいけ先生だけ'],
    ['myseikei', '補完：マイ政経予備校だけ'],
  ];
  return (
    <div>
      <p className="text-[11px] leading-relaxed text-slate-500">
        miniいけ先生「2027共通テスト公共、政治・経済出題予想 時事10選」と、マイ政経予備校「共テ公共政経FINAL2027」「時事FINAL2027」を突き合わせた予想です。章のボタンを押すと、その章のSTAGE Bに飛びます。
      </p>
      {groups.map(([level, heading]) => {
        const items = forecast.themes.filter((t) => t.level === level);
        if (!items.length) return null;
        return (
          <section key={level} className="mt-5">
            <h2 className="text-sm font-extrabold text-slate-800">{heading}（{items.length}件）</h2>
            <div className="mt-2 space-y-2">
              {items.map((t) => (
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
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {t.chapters.map((label) => {
                      const cid = chapterIdOf(label);
                      return (
                        <button key={label} type="button" disabled={!cid}
                          onClick={() => go({ name: 'stage', stage: 'B', scope: { chapterIds: [cid] } })}
                          className="min-h-9 rounded-xl border border-indigo-200 bg-indigo-50 px-3 text-xs font-bold text-indigo-700 active:bg-indigo-100 disabled:opacity-40">
                          {label}の演習へ ›
                        </button>
                      );
                    })}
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
