import { Home as HomeIcon, Pin } from 'lucide-react';
import { STAGES, STAGE_IDS } from '../lib/data.js';

const SUB = { A: '用語チェック', B: '問題演習', C: '共テ対策' };

// 画面の上に固定：タイトル／要復習フィルタ／進捗バー／STAGE タブ（プロトタイプの形）
export default function Header({ title, stage, onStage, onlyWeak, onToggleWeak, weak, done, total, onHome, showTabs = true }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-md">
      <div className="mx-auto max-w-lg px-4 pt-3">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" onClick={onHome} aria-label="ホーム" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600 active:bg-indigo-100"><HomeIcon className="h-5 w-5" /></button>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-extrabold leading-tight text-slate-900">共通テスト「公共」最速周回ワーク</h1>
              <p className="truncate text-[11px] text-slate-500">{title}</p>
            </div>
          </div>
          <button type="button" onClick={onToggleWeak} aria-pressed={onlyWeak}
            className={`flex min-h-10 shrink-0 items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${onlyWeak ? 'border-amber-400 bg-amber-100 text-amber-800' : 'border-slate-200 bg-white text-slate-600'}`}>
            <Pin className="h-3.5 w-3.5" />要復習（{weak}件）
          </button>
        </div>
        <div className="mb-2.5">
          <div className="mb-1 flex justify-between text-[11px] font-bold text-slate-500"><span>習得済み {done}／全体 {total}（{pct}％）</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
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
