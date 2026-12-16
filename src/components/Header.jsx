import { Home as HomeIcon, Pin, X } from 'lucide-react';
import { STAGES, STAGE_IDS } from '../lib/data.js';

const SUB = { A: '用語チェック', B: '問題演習', C: '共テ対策' };

// 画面の上に固定：タイトル／要復習／進捗バー／STAGE タブ（プロトタイプの形）
//   title … いま見ている範囲（章名・分野・絞り込み）。章を開いていなければ「すべての章」
//   tag   … タグで絞っているときのタグ名（×で絞り込みを解除）
//   progress … { prefix, unit, ok, total }：習得済み＝✓OK を付けた数（単位はステージごと：A=用語／B=小問／C=問題／対比=設問）。分母は今の画面の総数
export default function Header({ title, tag, onClearTag, stage, onStage, onWeak, weakActive, weak, progress, onHome, showTabs = true }) {
  const pct = progress?.total ? Math.round((progress.ok / progress.total) * 100) : 0;
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-md">
      <div className="mx-auto max-w-lg px-4 pt-3">
        <div className="mb-2.5 flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2">
            <button type="button" onClick={onHome} aria-label="ホーム" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 active:bg-indigo-100"><HomeIcon className="h-5 w-5" /></button>
            <div className="min-w-0">
              <h1 className="truncate whitespace-nowrap text-[clamp(12px,3.4vw,15px)] font-extrabold leading-tight tracking-tight text-slate-900">共通テスト 公共･政経ドリル</h1>
              <p data-header-scope className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] leading-snug text-slate-500">
                {tag && (
                  <button type="button" onClick={onClearTag} aria-label={`タグ「${tag}」の絞り込みを解除`}
                    className="inline-flex min-h-7 items-center gap-1 rounded-full bg-indigo-600 py-0.5 pl-2.5 pr-1.5 text-[11px] font-bold text-white active:bg-indigo-700">
                    #{tag}<X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
                {title && <span>{title}</span>}
              </p>
            </div>
          </div>
          <button type="button" onClick={onWeak} aria-pressed={weakActive}
            className={`flex min-h-10 shrink-0 items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${weakActive ? 'border-amber-400 bg-amber-100 text-amber-800' : 'border-slate-200 bg-white text-slate-600'}`}>
            <Pin className="h-3.5 w-3.5" />要復習（{weak}件）
          </button>
        </div>
        {progress && (
          <div className="mb-2.5">
            <div className="mb-1 flex justify-between text-[11px] font-bold text-slate-500" data-header-progress>
              <span>{progress.prefix}　習得済み {progress.ok}／{progress.total}{progress.unit}（{pct}％）</span>
            </div>
            {/* バーの長さはアニメーションさせず、最初から正しい割合で出す。
                （以前は transition で幅を動かしていたため、画面を切り替えた直後に、前の画面の割合から約0.5秒かけて動き、割合を取り違えやすかった。
                  key に画面ごとの内容を入れて、別の画面になったときは新しいバーとして描画する） */}
            <div className="h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div key={`${progress.prefix}:${progress.total}`} className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
        {showTabs && (
          <div className="flex gap-1" role="tablist">
            {STAGE_IDS.map((s) => (
              <button key={s} type="button" role="tab" aria-selected={stage === s} onClick={() => onStage(s)}
                className={`flex-1 rounded-t-xl border-b-4 px-1 py-2 text-center transition-all ${stage === s ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-transparent text-slate-500 active:bg-slate-50'}`}>
                <div className="text-sm font-extrabold">STAGE {s}</div>
                <div className="text-[10px] font-semibold">{SUB[s] ?? STAGES[s].name}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
