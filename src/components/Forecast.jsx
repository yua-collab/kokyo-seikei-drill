import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { safeWhy, firstSentence, LATER } from '../lib/leak.js';
import { Check, ChevronLeft, ChevronRight, Circle, Dices, Lightbulb, Link2, Scale, Table2, X, Zap } from 'lucide-react';
import { useProgress } from '../lib/store.jsx';
import { useNav } from '../lib/nav.js';
import {
  FORECAST_CASES, FORECAST_CASE_KIND, FORECAST_CASE_MAP, FORECAST_CORE_IDS, FORECAST_GROUPS, FORECAST_MAP, FORECAST_THEMES, FORECAST_VIDEOS,
  STAGES, STAGE_IDS, caseStatus, caseTally, caseUnitKeys, chapters, entries, forecastIds, forecastTally, isCaseMastered, trapViews,
} from '../lib/data.js';
import { circ, mixedLayout } from '../lib/util.js';
import { AfterRow, ExplainBox, PinBtn, Prose, Seg } from './ui.jsx';
import { Bar, CountPicker, StageRow } from './Home.jsx';
import { BulbMark, IcPin } from './icons.jsx';

// 2027直前予想：一覧（forecast）／テーマ詳細（forecast-theme）／時事ケース演習（forecast-case）
// 配色：時事ケース＝淡いアンバー（枠線・淡い背景・Zapアイコン）／基礎ワーク＝青紫（既存アプリの色分け）。濃い面・強いグラデーションは使わない
const STEP1_IDS = FORECAST_THEMES.filter((t) => t.group === 'step1').map((t) => t.id);
const STAGE_COLOR = { A: 'bg-sky-500', B: 'bg-indigo-600', C: 'bg-rose-500' };

const BackPill = ({ onClick, children }) => (
  <button type="button" onClick={onClick} data-forecast-back className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-indigo-700 ring-1 ring-slate-200 active:bg-indigo-50">
    <ChevronLeft className="h-4 w-4" />{children}
  </button>
);
// 時事ケースの種類ごとのアイコン（絵文字は使わない）
const KIND_ICON = { ox: Circle, data_choice: Table2, sort: Scale };
const KindIcon = ({ type, className = 'h-3.5 w-3.5' }) => { const I = KIND_ICON[type]; return I ? <I className={`${className} shrink-0`} aria-hidden /> : null; };
const OkMark = ({ className = 'h-4 w-4' }) => <Circle className={`${className} shrink-0`} strokeWidth={3} aria-hidden />;
const NgMark = ({ className = 'h-4 w-4' }) => <X className={`${className} shrink-0`} strokeWidth={3} aria-hidden />;
const themeTag = (t) => `${circ(t.no)} ${t.title}`;
const kindsText = (cases) => [...new Set(cases.map((c) => FORECAST_CASE_KIND[c.type]?.label))].filter(Boolean).join('・');

// ---------------------------------------------------------------------------
// 一覧
// ---------------------------------------------------------------------------
let GROUP_OPEN = null; // 一覧を出入りしても、グループの開閉を保つ

function RandomSheet({ label, themeIds, onClose }) {
  const prog = useProgress();
  const { go } = useNav();
  const [pick, setPick] = useState(null);
  const base = { forecast: { themeIds, returnTo: 'list', label } };
  if (pick) {
    return <CountPicker stage={pick.stage} total={pick.total} counts={[10, 20, 30]} onCancel={onClose} filterLabel={label}
      onPick={(n) => { onClose(); go({ name: 'stage', stage: pick.stage, scope: n ? { ...base, sample: n } : base }); }} />;
  }
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50" role="dialog" aria-modal="true" aria-label="ステージを選ぶ">
      <div aria-hidden className="absolute inset-0" onClick={onClose} />
      <div className="animate-slide-up relative w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl" style={{ paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom))' }}>
        <h3 className="text-lg font-extrabold">{label}：どのステージ？</h3>
        <div className="mt-3 space-y-2">
          {STAGE_IDS.map((s) => {
            const n = entries(s, { forecast: { themeIds } }, prog).length;
            return (
              <button key={s} type="button" disabled={!n} data-forecast-random-stage={s} onClick={() => setPick({ stage: s, total: n })}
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

function ThemeCard({ t, prog, onOpen }) {
  const ct = caseTally(FORECAST_CASES.filter((c) => c.themeId === t.id), prog);
  const f = forecastTally([t.id], prog);
  const hasCases = ct.total > 0;
  const done = hasCases && ct.ok === ct.total;
  // 進捗バーは「時事ケースの進み」（時事ケースがないテーマは基礎ワークの進み）。基礎の大きな分母に埋もれないようにする
  const bar = hasCases ? ct : f.base;
  const badge = hasCases
    ? (done ? <><Check className="h-3 w-3" aria-hidden />時事済</> : <><Zap className="h-3 w-3" aria-hidden />時事 {ct.ok}/{ct.total}</>)
    : `残り${f.base.total - f.base.ok}`;
  return (
    <button type="button" onClick={onOpen} data-forecast-theme={t.id} className="block w-full rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-left shadow-sm active:bg-slate-50">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-base font-extrabold leading-snug text-slate-900"><span className="mr-1 text-amber-700">{t.no}.</span>{t.title}</p>
          <p className="mt-0.5 line-clamp-2 text-xs leading-snug text-slate-500" data-forecast-hook>{t.newsHook}</p>
        </div>
        <span data-forecast-badge className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${done ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'}`}>{badge}</span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <div className="min-w-0 flex-1"><Bar t={bar} /></div>
        <span className="shrink-0 text-[11px] font-bold text-slate-600" data-forecast-theme-count>{hasCases ? '時事' : '基礎'} {bar.ok}/{bar.total}問</span>
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
        <span className="min-w-0">{hasCases ? `時事${ct.total}問（${kindsText(t.cases)}）` : '時事ケースなし'}｜基礎 A:{f.A.total}・B:{f.B.total}・C:{f.C.total}・対比:{f.T.total}</span>
        <span className="shrink-0 text-slate-400">›</span>
      </div>
    </button>
  );
}

export function ForecastList() {
  const prog = useProgress();
  const { openForecastTheme, openForecastCases } = useNav();
  const [open, setOpenState] = useState(() => GROUP_OPEN ?? Object.fromEntries(FORECAST_GROUPS.map((g) => [g.id, !!g.defaultOpen])));
  const setOpen = (id) => setOpenState((o) => { const n = { ...o, [id]: !o[id] }; GROUP_OPEN = n; return n; });
  const [random, setRandom] = useState(null); // { label, themeIds }
  const remain = FORECAST_CASES.filter((c) => !isCaseMastered(c, prog)).length;
  const all = FORECAST_CASES.length;
  const btn = 'min-h-12 rounded-xl px-2 text-sm font-extrabold active:scale-95 disabled:opacity-40';
  return (
    <div className="pb-10">
      <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5" data-forecast-card="cases">
        <h2 className="flex items-start gap-1.5 text-base font-extrabold leading-snug text-slate-900"><Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden /><span className="min-w-0">動画のピンポイント題材をまとめて試す</span></h2>
        <p className="mt-0.5 text-xs text-slate-600">2025〜2026年の時事ケースを、正誤・データ読み取り・仕分けの3形式で一気に解きます。</p>
        {all === 0 && <p className="mt-2 text-xs font-bold text-amber-800">時事ケースは準備中です。</p>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" disabled={remain === 0} data-forecast-run="unmastered" onClick={() => openForecastCases({ unmasteredOnly: true })} className={`${btn} bg-indigo-600 text-white`}>未習得だけ（{remain}問）</button>
          <button type="button" disabled={all === 0} data-forecast-run="all" onClick={() => openForecastCases({})} className={`${btn} border border-amber-300 bg-white text-slate-700`}>全{all}問を通す</button>
        </div>
      </section>

      <section className="mt-3 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4" data-forecast-card="random">
        <h2 className="flex items-start gap-1.5 text-base font-extrabold leading-snug text-slate-900"><Dices className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden /><span className="min-w-0">予想テーマから基礎ワークをランダム出題</span></h2>
        <p className="mt-0.5 text-xs text-slate-600">該当する問題だけから、STAGE A／B／C を選んで出します。</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" data-forecast-random="step1" onClick={() => setRandom({ label: `鉄板${STEP1_IDS.length}テーマ`, themeIds: STEP1_IDS })} className={`${btn} bg-indigo-600 text-white`}>鉄板{STEP1_IDS.length}テーマ</button>
          <button type="button" data-forecast-random="core" onClick={() => setRandom({ label: `全${FORECAST_CORE_IDS.length}テーマ`, themeIds: FORECAST_CORE_IDS })} className={`${btn} border border-indigo-300 bg-white text-slate-700`}>全{FORECAST_CORE_IDS.length}テーマ</button>
        </div>
      </section>
      {random && <RandomSheet {...random} onClose={() => setRandom(null)} />}

      {FORECAST_GROUPS.map((g) => {
        const themes = FORECAST_THEMES.filter((t) => t.group === g.id);
        if (!themes.length) return null;
        const isOpen = !!open[g.id];
        return (
          <section key={g.id} className="mt-5" data-forecast-group={g.id}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpen(g.id)} className="flex min-h-11 w-full items-center justify-between gap-2 px-1 py-1 text-left">
              <span className="min-w-0 [word-break:auto-phrase]"><span className="block text-sm font-extrabold leading-snug text-slate-800 text-balance">{g.label}</span><span className="mt-0.5 block text-[11px] font-medium leading-snug text-slate-500 text-balance">{g.desc}</span></span>
              <ChevronRight className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-90' : ''}`} aria-hidden />
            </button>
            {isOpen && <div className="mt-1 space-y-2">{themes.map((t) => <ThemeCard key={t.id} t={t} prog={prog} onOpen={() => openForecastTheme(t.id)} />)}</div>}
          </section>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// テーマ詳細
// ---------------------------------------------------------------------------
const mmss = (sec) => (sec > 0 ? ` ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : '');

function VideoChips({ t }) {
  // videoId が null（未確定）の動画は出さない
  const chips = (t.videos ?? []).map((v) => ({ v, m: FORECAST_VIDEOS[v.ref] })).filter((x) => x.m?.videoId);
  if (!chips.length) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" data-forecast-videos>
      {chips.map(({ v, m }) => (
        <a key={`${v.ref}:${v.startSec}`} href={`https://youtu.be/${m.videoId}?t=${v.startSec}`} target="_blank" rel="noopener noreferrer"
          className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-bold active:opacity-70 ${m.short?.startsWith('時事FINAL') ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-slate-200 bg-white text-slate-700'}`}>
          ▶ {m.short}{v.label ? `｜${v.label}` : ''}{mmss(v.startSec)}
        </a>
      ))}
    </div>
  );
}

// チェックポイント：{ point: 要点, hint: 詳しい説明 }。文字列だけの旧形式は、要点としてそのまま出す（ヒントなし）
function CheckPoint({ value }) {
  const [open, setOpen] = useState(false);
  const point = typeof value === 'string' ? value : value?.point;
  const hint = typeof value === 'string' ? '' : value?.hint;
  return (
    <li className="text-sm leading-snug text-slate-800">
      <div className="flex gap-1.5">
        <Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
        <span className="min-w-0 flex-1">{point}</span>
        {hint && (
          <button type="button" data-checkpoint-hint aria-expanded={open} aria-label={open ? 'ヒントを閉じる' : 'ヒントを開く'} onClick={() => setOpen(!open)}
            className={`-my-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-amber-600 active:bg-amber-100 ${open ? 'bg-amber-100' : ''}`}><Lightbulb className="h-4 w-4" aria-hidden /></button>
        )}
      </div>
      {hint && open && <div className="ml-5"><ExplainBox items={[{ text: hint }]} /></div>}
    </li>
  );
}

const FILTER_ITEMS = [['unmastered', '未習得のみ'], ['all', 'すべて'], ['weak', '要復習のみ']];

export function ForecastTheme({ themeId }) {
  const prog = useProgress();
  const { openForecast, openForecastTheme, openForecastCases, go, openTrap, openNote } = useNav();
  const t = FORECAST_MAP.get(themeId);
  const ids = [themeId];
  const hasUnmastered = () => STAGE_IDS.some((s) => entries(s, { forecast: { themeIds: ids }, filter: 'unmastered' }, prog).length)
    || trapViews({ trapIds: forecastIds(ids, 'T'), merge: true }).some((v) => v.prompts.some((p) => !(prog.mark[p.key] === 'ok' && !prog.wrong[p.key])));
  const [filter, setFilter] = useState(() => (hasUnmastered() ? 'unmastered' : 'all'));
  const [moreNotes, setMoreNotes] = useState(false);
  if (!t) return null;

  const cases = FORECAST_CASES.filter((c) => c.themeId === themeId);
  const ct = caseTally(cases, prog);
  const remainCases = cases.filter((c) => !isCaseMastered(c, prog));
  const idx = FORECAST_THEMES.findIndex((x) => x.id === themeId);
  const prev = FORECAST_THEMES[idx - 1];
  const next = FORECAST_THEMES[idx + 1];

  const trapPred = { all: () => true, unmastered: (p) => !(prog.mark[p.key] === 'ok' && !prog.wrong[p.key]), weak: (p) => !!prog.wrong[p.key] || prog.mark[p.key] === 'pin' }[filter];
  const tViews = trapViews({ trapIds: forecastIds(ids, 'T'), merge: true }).filter((v) => v.prompts.some(trapPred));
  const tPrompts = tViews.flatMap((v) => v.prompts);
  const tT = { total: tPrompts.length, ok: 0, pin: 0, wrong: 0 };
  for (const p of tPrompts) { if (prog.wrong[p.key]) tT.wrong++; else if (prog.mark[p.key] === 'pin') tT.pin++; else if (prog.mark[p.key] === 'ok') tT.ok++; }

  const notes = t.items.notes.map(({ chapterId, noteId }) => chapters.find((c) => c.chapterId === chapterId)?.notes?.[noteId]).filter(Boolean);
  const shownNotes = moreNotes ? notes : notes.slice(0, 10);
  const startStage = (s) => go({ name: 'stage', stage: s, scope: { forecast: { themeIds: ids, returnTo: 'theme', label: t.title }, filter } });

  return (
    <div className="pb-10">
      <BackPill onClick={openForecast}>直前予想一覧に戻る</BackPill>

      <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5" data-forecast-step="1">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900 ring-1 ring-amber-200"><Zap className="h-3.5 w-3.5" aria-hidden />STEP 1：ピンポイント題材を試す</span>
          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${cases.length > 0 && ct.ok === ct.total ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-amber-800 ring-1 ring-amber-200'}`} data-forecast-mastered>{ct.ok}／{ct.total} 習得</span>
        </div>
        <h2 className="mt-2 text-lg font-extrabold leading-snug text-slate-900">{circ(t.no)} {t.title}</h2>
        <p className="mt-0.5 text-sm leading-snug text-slate-700">{t.newsHook}</p>
        <ul className="mt-2 space-y-1" data-forecast-checkpoints>
          {(t.checkPoints ?? []).map((p, i) => <CheckPoint key={i} value={p} />)}
        </ul>

        {cases.length > 0 ? (
          <>
            <div className="mt-3 space-y-1.5" data-forecast-cases>
              {cases.map((c) => {
                const k = FORECAST_CASE_KIND[c.type];
                const st = caseStatus(c, prog);
                const tone = st === 'ok' ? 'border-emerald-200 bg-emerald-50' : st === 'wrong' || st === 'pin' ? 'border-amber-300 bg-white' : 'border-amber-200 bg-white';
                return (
                  <button key={c.id} type="button" data-forecast-case-btn={c.id} data-status={st} onClick={() => openForecastCases({ themeIds: ids, themeId, startId: c.id })}
                    className={`flex min-h-11 w-full items-center gap-2 rounded-xl border px-3 py-2 text-left active:opacity-70 ${tone}`}>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-900"><KindIcon type={c.type} className="h-3 w-3" />{k?.badge}</span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-700">{c.tag}</span>
                        {st === 'ok' && <span className="text-xs font-extrabold text-emerald-600" aria-label="習得済み">✓</span>}
                      </span>
                      <span className="mt-0.5 block text-sm font-bold leading-snug text-slate-800">{c.title}</span>
                    </span>
                    <span className="shrink-0 text-xs font-extrabold text-amber-800">試す ›</span>
                  </button>
                );
              })}
            </div>
            <button type="button" data-forecast-run-theme onClick={() => openForecastCases({ themeIds: ids, themeId, startId: remainCases[0]?.id })}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl bg-indigo-600 px-3 text-sm font-extrabold text-white active:scale-95">
              <Zap className="h-4 w-4 shrink-0" aria-hidden />このテーマの時事ケースをまとめて解く（{ct.total}問） ›
            </button>
          </>
        ) : (
          <p className="mt-3 rounded-xl bg-white/70 px-3 py-2 text-xs font-bold text-amber-900">このテーマの時事ケースは準備中です。下の基礎ワークから、該当する問題だけを解けます。</p>
        )}
        <VideoChips t={t} />
      </section>

      <section className="mt-5" data-forecast-step="2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-800">STEP 2　該当する基礎ワーク</h3>
          <Seg label="絞り込み" value={filter} set={setFilter} items={FILTER_ITEMS} />
        </div>
        <div className="space-y-2">
          {STAGE_IDS.map((s) => <StageRow key={s} stage={s} prog={prog} list={entries(s, { forecast: { themeIds: ids }, filter }, prog)} onStart={() => startStage(s)} />)}
          <button type="button" disabled={tViews.length === 0} data-stage-row="T" data-forecast-trap onClick={() => openTrap(null, { trapIds: tViews.flatMap((v) => v.origIds), label: t.title, fOrigin: { kind: 'forecast-theme', label: `‹ ${t.title}に戻る` } })}
            className="block w-full rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-left shadow-sm active:bg-slate-50 disabled:opacity-40">
            <div className="flex items-center justify-between gap-2">
              <span className="text-base font-bold"><span className="mr-2 inline-flex items-center gap-1 rounded-md bg-violet-100 px-2 py-0.5 align-middle text-xs font-bold text-violet-800"><Scale className="h-3.5 w-3.5" aria-hidden />対比</span>ひっかけ対比</span>
              <span className="shrink-0 text-sm text-slate-600">{tViews.length}セット ›</span>
            </div>
            <div className="mt-2"><Bar t={tT} /></div>
            <div className="mt-1 text-xs text-slate-600">✓OK {tT.ok}／<IcPin />{tT.pin}／✕{tT.wrong}（全{tT.total}設問）</div>
          </button>
        </div>

        {notes.length > 0 && (
          <div className="mt-4" data-forecast-notes>
            <h4 className="mb-1.5 px-1 text-xs font-extrabold text-slate-500">関連知識シート（{notes.length}）</h4>
            <div className="flex flex-wrap gap-1.5">
              {shownNotes.map((n) => (
                <button key={n.id} type="button" onClick={() => openNote(n)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800 active:bg-amber-200"><Lightbulb className="h-3.5 w-3.5" />{n.title}</button>
              ))}
              {notes.length > 10 && <button type="button" onClick={() => setMoreNotes(!moreNotes)} className="min-h-9 rounded-full px-3 text-xs font-bold text-indigo-600 active:bg-indigo-50">{moreNotes ? '閉じる' : `ほか${notes.length - 10}件を表示`}</button>}
            </div>
          </div>
        )}
      </section>

      <div className="mt-8 grid grid-cols-2 gap-2" data-forecast-theme-nav>
        <button type="button" disabled={!prev} onClick={() => openForecastTheme(prev.id)} className="flex min-h-12 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 active:bg-slate-50 disabled:opacity-30"><ChevronLeft className="h-4 w-4" />前のテーマ</button>
        <button type="button" disabled={!next} onClick={() => openForecastTheme(next.id)} className="flex min-h-12 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 active:bg-slate-50 disabled:opacity-30">次のテーマ<ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 時事ケース演習
//   選んだ答えの画面状態は、この画面を離れて（橋渡しで work / trap へ行って）戻ってきても残す。
//   進捗（✓OK・✕・📌）の記録とは別物：記録が無くなっていたら（リセット・まちがい消去）画面状態も捨てる
// ---------------------------------------------------------------------------
const NUM = /^[＋+−\-]?\d[\d,.]*\s*(?:[%％兆億万円]|兆円|億円|万円)?$/;
const CASE_STATE = new Map();
// 要復習などから開くとき、前回の画面状態（選んだ答え・解説）を捨てて、すぐ解き直せる状態にする
export const resetCaseState = (id) => { CASE_STATE.delete(id); };
function useCaseState(c, prog, onChange) {
  const [st, setSt] = useState(() => {
    const s = CASE_STATE.get(c.id);
    if (s && caseUnitKeys(c).some((k) => prog.mark[k] || prog.wrong[k])) return s;
    CASE_STATE.delete(c.id);
    return null;
  });
  const ref = useRef(st);
  // 古い画面状態を捨てた場合も、親の下部ナビの出し方がそろうように知らせる
  useEffect(() => { onChange?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const update = (fn) => {
    const next = typeof fn === 'function' ? fn(ref.current) : fn;
    ref.current = next;
    if (next == null) CASE_STATE.delete(c.id); else CASE_STATE.set(c.id, next);
    setSt(next);
    onChange?.();
  };
  return [st, update];
}

const Fix = ({ span, fix }) => (
  <span className="mx-0.5 inline">
    <s className="rounded bg-rose-50 px-0.5 text-rose-700 line-through">{span}</s>
    <b className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 font-extrabold text-emerald-800">➔ {fix}</b>
  </span>
);
function WithFix({ text, span, fix, show }) {
  const i = show && span ? String(text).indexOf(span) : -1;
  if (i < 0) return <Prose text={text} />;
  return <span>{text.slice(0, i)}<Fix span={span} fix={fix} />{text.slice(i + span.length)}</span>;
}

function CaseHead({ c, theme, pin }) {
  const k = FORECAST_CASE_KIND[c.type];
  return (
    <div className="mb-2 flex items-start justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-200"><KindIcon type={c.type} />{k?.badge}</span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">{c.tag}</span>
        {theme && <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">{themeTag(theme)}</span>}
      </div>
      {pin}
    </div>
  );
}

function Bridge({ c }) {
  const { openBridge } = useNav();
  const list = [].concat(c.bridge ?? []);
  if (!list.length) return null;
  return (
    <div className="animate-fade-in mt-3 space-y-2" data-forecast-bridge>
      {list.map((b, i) => (
        <button key={i} type="button" onClick={() => openBridge(c, b)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-left text-sm font-bold text-indigo-800 active:bg-indigo-100">
          <span className="flex min-w-0 items-center gap-1.5"><Link2 className="h-4 w-4 shrink-0" aria-hidden />{b.label}</span><ChevronRight className="h-4 w-4 shrink-0" />
        </button>
      ))}
    </div>
  );
}

const Explain = ({ why, sourceNote }) => (
  <div className="animate-fade-in mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm leading-relaxed text-slate-800" data-forecast-explain>
    <p className="flex gap-1.5"><Lightbulb className="mt-1 h-4 w-4 shrink-0 text-amber-600" aria-hidden /><Prose text={why} className="min-w-0" /></p>
    {sourceNote && <p className="mt-1.5 text-[11px] text-slate-500">{sourceNote}</p>}
  </div>
);
const ResultBanner = ({ ok }) => (
  <p data-forecast-result={ok ? 'ok' : 'ng'} className={`animate-fade-in mt-3 flex items-center justify-center gap-1.5 rounded-xl p-3 text-center font-bold ${ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>{ok ? <><OkMark />正解！</> : <><NgMark />不正解</>}</p>
);

// 選択肢の文の真偽の印
const Truth = ({ ok }) => <span data-truth={ok ? 'true' : 'false'} className={`rounded-full px-2 py-0.5 ${ok ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{ok ? '正しい文' : '誤りの文'}</span>;
// データの note の頭の「正しい。」「誤り！」は、バッジと重なるので表示では落とす（データは変えない）
const NOTE_HEAD = /^\s*(正しい|誤り)[。．！!]\s*/;

// 答え合わせ後の下部（STAGE C と同じ並び）：要復習にする／次の問題 → 解き直す → 橋渡し
function CaseAfter({ c, nav, missed, onRetry }) {
  return (
    <>
      <AfterRow keys={caseUnitKeys(c)} missed={missed} onNext={nav.last ? nav.finish : nav.next} nextLabel={nav.last ? '完了して戻る' : '次の問題'}
        nextProps={nav.last ? { 'data-forecast-finish': true } : { 'data-forecast-next': true }} onRetry={onRetry} retryProps={{ 'data-forecast-retry': true }} />
      <Bridge c={c} />
    </>
  );
}

// ox：正しい／誤り
function OxCase({ c, theme, nav }) {
  const prog = useProgress();
  const [st, update] = useCaseState(c, prog, nav.changed);
  const done = st != null;
  const pinned = prog.mark[c.id] === 'pin';
  const pick = (v) => { if (done) return; prog.answer(c.id, v === c.answer); update({ picked: v }); };
  const ok = done && st.picked === c.answer;
  const btn = (v, label, tone) => {
    let cls = tone;
    if (done) cls = v === c.answer ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : st.picked === v ? 'border-rose-400 bg-rose-50 text-rose-800' : 'border-slate-200 bg-white text-slate-400';
    return <button type="button" disabled={done} data-forecast-ox={v ? 'yes' : 'no'} onClick={() => pick(v)} className={`flex min-h-14 items-center justify-center gap-1.5 rounded-2xl border-2 text-base font-extrabold transition-all active:scale-95 ${cls}`}>{label}</button>;
  };
  return (
    <div data-forecast-case={c.id}>
      <CaseHead c={c} theme={theme} pin={<PinBtn on={pinned} onClick={() => prog.pin(c.id, !pinned)} label={pinned ? '要復習を外す' : '要復習にピン留め'} />} />
      <h3 className="mb-1.5 text-sm font-extrabold text-slate-500">{c.title}</h3>
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <p className="text-base font-bold leading-loose text-slate-900"><WithFix text={c.q} span={c.errSpan} fix={c.fixSpan} show={done && c.answer === false} /></p>
        {done && <div className="mt-2 text-xs font-bold"><Truth ok={c.answer} /></div>}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {btn(true, <><OkMark />正しい</>, 'border-slate-200 bg-white text-slate-800')}
        {btn(false, <><NgMark />誤り</>, 'border-slate-200 bg-white text-slate-800')}
      </div>
      {done && (<>
        <Explain why={c.why} sourceNote={c.sourceNote} />
        <ResultBanner ok={ok} />
        <CaseAfter c={c} nav={nav} onRetry={() => update(null)} />
      </>)}
    </div>
  );
}

// data_choice：表（任意）＋4択
function DataChoiceCase({ c, theme, nav }) {
  const prog = useProgress();
  const [st, update] = useCaseState(c, prog, nav.changed);
  const done = st != null;
  const pinned = prog.mark[c.id] === 'pin';
  const pick = (n) => { if (done) return; prog.answer(c.id, n === c.correct); update({ picked: n }); };
  return (
    <div data-forecast-case={c.id}>
      <CaseHead c={c} theme={theme} pin={<PinBtn on={pinned} onClick={() => prog.pin(c.id, !pinned)} label={pinned ? '要復習を外す' : '要復習にピン留め'} />} />
      <h3 className="mb-1.5 text-sm font-extrabold text-slate-500">{c.title}</h3>
      {c.table && (
        <div className="mb-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm">
          {c.table.caption && <p className="mb-1.5 text-xs font-bold text-slate-500">{c.table.caption}</p>}
          <div className="overflow-x-auto" data-forecast-table>
            <table className="min-w-full border-collapse text-sm">
              <thead><tr>{c.table.headers.map((h, i) => <th key={i} className="whitespace-nowrap border border-slate-200 bg-indigo-50 px-3 py-1.5 text-left text-xs font-extrabold text-indigo-900">{h}</th>)}</tr></thead>
              <tbody>{c.table.rows.map((r, i) => <tr key={i}>{r.map((cell, j) => <td key={j} className={`whitespace-nowrap border border-slate-200 px-3 py-1.5 text-slate-800 ${NUM.test(String(cell).trim()) ? 'text-right font-bold tabular-nums' : ''}`}>{cell}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </div>
      )}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
        <p className="text-base font-bold leading-relaxed text-slate-900"><Prose text={c.prompt} /></p>
      </div>
      <div className="mt-3 space-y-3">
        {c.choices.map((ch) => {
          const isAns = done && ch.n === c.correct;
          const isBad = done && st.picked === ch.n && !isAns;
          const cls = isAns ? 'border-emerald-500 bg-emerald-50' : isBad ? 'border-rose-400 bg-rose-50' : 'border-slate-200 bg-white';
          const head = NOTE_HEAD.exec(ch.note ?? '');
          const truth = typeof ch.ok === 'boolean' ? ch.ok : head ? head[1] === '正しい' : undefined;
          const note = String(ch.note ?? '').replace(NOTE_HEAD, '');
          const body = (
            <span className="flex gap-2.5 text-[15px] leading-loose">
              <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-extrabold text-slate-700">{ch.n}</span>
              <span className="flex-1"><WithFix text={ch.text} span={ch.errSpan} fix={ch.fixSpan} show={done} /></span>
            </span>
          );
          return (
            <div key={ch.n} data-forecast-choice={ch.n} className={`rounded-2xl border-2 p-3 shadow-sm transition-all ${cls}`}>
              {done ? body : <button type="button" onClick={() => pick(ch.n)} className="block min-h-12 w-full text-left active:opacity-70">{body}</button>}
              {done && (
                <>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold">
                    {isAns && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-white"><OkMark className="h-3 w-3" />正解</span>}
                    {isBad && <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2 py-0.5 text-white"><NgMark className="h-3 w-3" />あなたの選択</span>}
                    {/* 「正しい文／誤りの文」は選択肢の文の真偽（ok）どおり。正解（correct）は「誤っているものを選べ」だと誤りの文になる。
                        ok が無いデータは note の頭の「正しい／誤り」から読み、どちらも無ければ出さない */}
                    {typeof truth === 'boolean' && <Truth ok={truth} />}
                  </div>
                  {note && <p className="animate-fade-in mt-2 flex gap-1.5 border-t border-slate-200/70 pt-2 text-sm leading-relaxed text-slate-700">{ch.n === c.correct && <BulbMark />}<span className="min-w-0 flex-1"><Prose text={note} /></span></p>}
                </>
              )}
            </div>
          );
        })}
      </div>
      {done && (<>
        <ResultBanner ok={st.picked === c.correct} />
        {c.sourceNote && <p className="mt-2 text-[11px] text-slate-500">{c.sourceNote}</p>}
        <CaseAfter c={c} nav={nav} onRetry={() => update(null)} />
      </>)}
    </div>
  );
}

// sort：仕分けボード（Trap.jsx の対比ボードと同じ見た目）。見出しは淡い面＋濃い文字（読みやすさ優先）
const TONE = [
  { chip: 'border-indigo-300 bg-indigo-50 text-indigo-800', head: 'bg-indigo-100 text-indigo-900', col: 'border-indigo-200 bg-indigo-50/50' },
  { chip: 'border-amber-300 bg-amber-50 text-amber-900', head: 'bg-amber-100 text-amber-900', col: 'border-amber-200 bg-amber-50/50' },
  { chip: 'border-emerald-300 bg-emerald-50 text-emerald-800', head: 'bg-emerald-100 text-emerald-900', col: 'border-emerald-200 bg-emerald-50/50' },
];

// 習得の条件：設問ごとに「その場で最初に選んだ答えが正解」のときだけ習得済み（✓OK）。まちがえたあとの選び直しは習得に数えない。
//   習得にしたいときは、全部仕分けたあとの「解き直す」で最初の状態に戻し、1回で正解する
function SortPrompt({ c, cols, p, i, ps, onPick }) {
  const prog = useProgress();
  const [shake, setShake] = useState(null);
  const k = `${c.id}#${i}`;
  const pinned = prog.mark[k] === 'pin';
  const tries = ps?.tries ?? 0;
  return (
    <div className="animate-fade-in rounded-2xl border border-slate-200 bg-white p-3" data-forecast-prompt={i}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <p className="text-base font-bold leading-relaxed text-slate-800"><Prose text={p.q} /></p>
        <PinBtn small on={pinned} onClick={() => prog.pin(k, !pinned)} />
      </div>
      <div className="flex flex-wrap gap-2">
        {cols.map((col, j) => (
          // まちがえた選択肢に色や取り消し線は残さない（次の選び直しのヒントにしない）
          <button key={col} type="button" data-forecast-col={col}
            onClick={() => { if (col !== p.ans) { setShake(col); setTimeout(() => setShake(null), 400); } onPick(col); }}
            className={`min-h-12 rounded-xl border px-4 py-2 text-sm font-bold transition-all active:scale-95 ${TONE[j % 3].chip} ${shake === col ? 'animate-shake' : ''}`}>{col}</button>
        ))}
      </div>
      {tries > 0 && <p className="animate-fade-in mt-2 flex items-center gap-1 text-sm font-bold text-rose-600"><NgMark className="h-4 w-4" />違います。もう一度選べます</p>}
    </div>
  );
}

// 分類の箱。解いた設問は、要点だけがその分類の箱に入る。タップすると、下に全文と解説を出す
// 下に出している1問は「下に表示中」にして、同じ文を2か所に並べない
const unsolvedCols = (c, pm) => c.prompts.filter((_, n) => !pm[n]?.solved).map((p) => p.ans);
function SortBoard({ c, cols, order, pm, shown, onShow }) {
  return (
    <div className="mb-3 grid grid-cols-2 gap-2" data-forecast-board>
      {cols.map((col, j) => (
        <div key={col} className={`min-w-0 rounded-2xl border p-1.5 ${TONE[j % 3].col} ${cols.length === 3 && j === 2 ? 'col-span-2' : ''}`} data-forecast-box={col}>
          <div className={`break-words rounded-lg px-1.5 py-1.5 text-center text-sm font-extrabold leading-snug ${TONE[j % 3].head}`}>{col}</div>
          <ul className="mt-1.5 min-h-6 space-y-1.5">
            {order.map((i) => {
              const p = c.prompts[i];
              if (p.ans !== col || !pm[i]?.solved) return null;
              const missed = pm[i].tries > 0;
              return (
                <li key={i} className="animate-fade-in">
                  <button type="button" data-forecast-placed={i} aria-pressed={i === shown} onClick={() => onShow(i)}
                    className={`block w-full rounded-lg border bg-white p-1.5 text-left text-xs font-medium leading-snug text-slate-800 ${i === shown ? 'border-indigo-500 ring-2 ring-indigo-200' : missed ? 'border-rose-300' : 'border-slate-200'}`}>
                    <span className="break-words">
                      {missed
                        ? <span className="mr-0.5 inline-block align-[-2px] text-rose-600"><NgMark className="h-3.5 w-3.5" /><span className="sr-only">最初の答えは不正解</span></span>
                        : <span className="mr-0.5 inline-block align-[-2px] text-emerald-600"><OkMark className="h-3 w-3" /><span className="sr-only">正解</span></span>}
                      {i === shown ? <span className="text-indigo-700">下に表示中</span>
                        : <Prose text={firstSentence(safeWhy(p.why, p.ans, unsolvedCols(c, pm)).text) || LATER} />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

// 箱に入れた1問の全文と解説（同時に出すのは1問だけ）
function SortDetail({ c, p, i, hidden, correct = false }) {
  const why = safeWhy(p.why, p.ans, hidden);
  const prog = useProgress();
  const k = `${c.id}#${i}`;
  const pinned = prog.mark[k] === 'pin';
  return (
    <div className={`animate-fade-in ${correct ? '' : 'mb-3'} rounded-2xl border border-indigo-200 bg-white p-3`} data-forecast-detail={i}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-bold leading-relaxed text-slate-800">{correct && <span className="mr-1 inline-flex items-center gap-0.5 align-[-2px] text-emerald-700"><OkMark className="h-3.5 w-3.5" />正解</span>}<span className="mr-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs">{p.ans}</span><Prose text={p.q} /></p>
        <PinBtn small on={pinned} onClick={() => prog.pin(k, !pinned)} />
      </div>
      {why.text && <ExplainBox items={[{ text: why.text }]} />}
      {why.cut && <p className="mt-1 text-xs text-slate-500">{why.text ? '解説の続きは全問終了後に表示します' : LATER}</p>}
    </div>
  );
}

// 仕分けの表示順（選択肢と設問）。途中・解答後の画面に戻ってきたときは同じ順、それ以外は開くたびに引き直す
const CASE_LAYOUT = new Map();
function sortLayout(c) {
  const { items, prompts } = mixedLayout(c.cols, c.prompts.map((_, i) => i), (i) => c.prompts[i].ans);
  const layout = { cols: items, order: prompts };
  CASE_LAYOUT.set(c.id, layout);
  return layout;
}

function SortCase({ c, theme, nav }) {
  const prog = useProgress();
  const [st, update] = useCaseState(c, prog, nav.changed);
  const pm = st?.p ?? {};
  const [picked, setPicked] = useState(null); // 解説を出す設問 { i, at: 'list'＝答えた位置 / 'board'＝箱の下 }
  const [{ cols, order }, setLayout] = useState(() => (st && CASE_LAYOUT.get(c.id)) || sortLayout(c));
  // 箱が伸びたり前の解説が閉じたりしても、いま答えた設問が画面上で動かないようにする（ひっかけ対比と同じ）
  const anchor = useRef(null);
  useLayoutEffect(() => {
    const a = anchor.current;
    anchor.current = null;
    if (a?.el.isConnected) window.scrollBy(0, a.el.getBoundingClientRect().top - a.top);
  });
  const pick = (i, col) => {
    const cur = pm[i];
    if (cur?.solved) return;
    const tries = cur?.tries ?? 0;
    const k = `${c.id}#${i}`;
    const el = document.querySelector(`[data-forecast-slot="${i}"]`);
    if (el) anchor.current = { el, top: el.getBoundingClientRect().top };
    if (col === c.prompts[i].ans) {
      if (tries === 0) prog.answer(k, true); // 最初の答えが正解のときだけ習得（✓OK）
      setPicked({ i, at: 'list' });
      update((s) => ({ p: { ...(s?.p ?? {}), [i]: { tries, solved: true } } }));
    } else {
      if (tries === 0) prog.answer(k, false);
      update((s) => ({ p: { ...(s?.p ?? {}), [i]: { tries: tries + 1, solved: false } } }));
    }
  };
  const rest = order.filter((i) => !pm[i]?.solved);
  // inList＝答えた位置に解説を出す設問。無いときは、箱の下に1問（shown）を出す
  const inList = picked?.at === 'list' && pm[picked.i]?.solved ? picked.i : null;
  const shown = inList != null ? null : picked != null && pm[picked.i]?.solved ? picked.i : order.filter((i) => pm[i]?.solved).at(-1);
  const hidden = unsolvedCols(c, pm);
  const allDone = !rest.length;
  // 正誤はこの画面で最初に選んだ答えで出す（ピン留めの有無では変えない）
  const missed = c.prompts.map((_, i) => i).filter((i) => pm[i]?.tries > 0);
  return (
    <div data-forecast-case={c.id}>
      <CaseHead c={c} theme={theme} />
      <h3 className="mb-1 text-sm font-extrabold text-slate-500">{c.title}</h3>
      <p className="mb-3 px-0.5 text-sm text-slate-700"><Prose text={c.lead} /></p>
      <p className="mb-1.5 px-0.5 text-xs text-slate-500">どの問いからでも、当てはまる分類をタップ。解いた問いは箱に入ります。</p>
      <SortBoard c={c} cols={cols} order={order} pm={pm} shown={inList ?? shown} onShow={(i) => setPicked({ i, at: 'board' })} />
      {shown != null && <SortDetail c={c} p={c.prompts[shown]} i={shown} hidden={hidden} />}
      {!allDone && <p className="mb-1.5 px-0.5 text-xs font-bold text-slate-500" data-forecast-rest>残り{rest.length}問</p>}
      <div className="space-y-2">
        {order.map((i) => {
          if (pm[i]?.solved && i !== inList) return null;
          return (
            <div key={i} data-forecast-slot={i}>
              {i === inList
                ? <SortDetail c={c} p={c.prompts[i]} i={i} hidden={hidden} correct />
                : <SortPrompt c={c} cols={cols} p={c.prompts[i]} i={i} ps={pm[i]} onPick={(col) => pick(i, col)} />}
            </div>
          );
        })}
      </div>
      {allDone && (<>
        <ResultBanner ok={!missed.length} />
        {missed.length > 0 && <p data-forecast-sort-pending className="mt-2 text-center text-xs font-bold text-amber-800">まちがえたあとの選び直しは、習得済みに数えません。</p>}
        {c.sourceNote && <p className="mt-2 text-[11px] text-slate-500">{c.sourceNote}</p>}
        <CaseAfter c={c} nav={nav} missed={missed.map((i) => `${c.id}#${i}`)} onRetry={() => { setPicked(null); setLayout(sortLayout(c)); update(null); }} />
      </>)}
    </div>
  );
}

const CASE_VIEWS = { ox: OxCase, data_choice: DataChoiceCase, sort: SortCase };

// ケース切替（アクティブは indigo-600＝既存の選択色。横断のときはテーマ番号付き、習得済みは ✓）
function CasePills({ items, activeId, onPick }) {
  const ref = useRef(null);
  // 現在のチップが見える位置へ寄せる。offsetLeft は「位置を持つ親」基準なので使わず、実際の座標の差で求める
  //（画面が広いとき、親までの余白ぶんずれて、現在のチップが画面の外になっていた）
  const place = () => {
    const box = ref.current;
    const el = box?.querySelector('[aria-current="true"]');
    if (!box || !el) return;
    const b = box.getBoundingClientRect();
    const e = el.getBoundingClientRect();
    box.scrollLeft = Math.max(0, box.scrollLeft + (e.left - b.left) - (box.clientWidth - e.width) / 2);
  };
  // 描画の直後と、幅が落ち着いたあとの2回そろえる
  useLayoutEffect(() => { place(); const id = requestAnimationFrame(place); return () => cancelAnimationFrame(id); }, [activeId, items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className="no-scrollbar relative -mx-4 mb-1 flex items-center gap-1.5 overflow-x-auto px-4 pb-1.5" data-forecast-pills>
      {items.map((t) => (
        <button key={t.id} type="button" onClick={() => onPick(t.id)} aria-current={activeId === t.id}
          className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-extrabold transition-colors ${activeId === t.id ? 'bg-indigo-600 text-white' : t.done ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
          {t.type && <KindIcon type={t.type} className="h-3 w-3" />}{t.label}{t.done && <Check className="h-3 w-3 shrink-0" aria-label="習得済み" />}
        </button>
      ))}
    </div>
  );
}

export function ForecastCase({ scope, activeId, setActiveId, onBack }) {
  const prog = useProgress();
  const [, setTick] = useState(0);
  const cases = scope.ids.map((id) => FORECAST_CASE_MAP.get(id)).filter(Boolean);
  const i = Math.max(0, cases.findIndex((c) => c.id === activeId));
  const c = cases[i];
  if (!c) return null;
  const theme = FORECAST_MAP.get(c.themeId);
  const ordinal = new Map();
  const pills = cases.map((x) => {
    const n = (ordinal.get(x.themeId) ?? 0) + 1;
    ordinal.set(x.themeId, n);
    return { x, type: scope.cross ? null : x.type, label: scope.cross ? `${circ(FORECAST_MAP.get(x.themeId).no)}・${n}` : `${n}` };
  });
  const go = (d) => { setActiveId(cases[Math.min(cases.length - 1, Math.max(0, i + d))].id); window.scrollTo?.({ top: 0, behavior: 'auto' }); };
  const View = CASE_VIEWS[c.type];
  const last = i === cases.length - 1;
  // 答え合わせ後は「次の問題」が解説の下に出るので、下のナビには重ねて出さない
  const state = CASE_STATE.get(c.id);
  const answered = !!state && (c.type !== 'sort' || c.prompts.every((_, n) => state.p?.[n]?.solved));
  return (
    <div className="pb-8">
      <BackPill onClick={onBack}>{scope.themeId ? `${FORECAST_MAP.get(scope.themeId)?.title}に戻る` : '直前予想一覧に戻る'}</BackPill>
      <CasePills items={pills.map((p) => ({ id: p.x.id, type: p.type, label: p.label, done: isCaseMastered(p.x, prog) }))} activeId={c.id}
        onPick={(id) => { setActiveId(id); window.scrollTo?.({ top: 0, behavior: 'auto' }); }} />
      <p className="mb-2 text-right text-[11px] font-bold text-slate-400" data-forecast-position>{i + 1}／{cases.length}</p>
      {View && <View key={c.id} c={c} theme={scope.cross ? theme : null} nav={{ last, next: () => go(1), finish: onBack, changed: () => setTick((n) => n + 1) }} />}
      <div className="mt-6 grid grid-cols-2 gap-2" data-forecast-case-nav>
        <button type="button" disabled={i === 0} onClick={() => go(-1)} className="flex min-h-12 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-700 active:bg-slate-50 disabled:opacity-30"><ChevronLeft className="h-4 w-4" />前のケース</button>
        {answered ? null : last
          ? <button type="button" data-forecast-finish disabled className="flex min-h-12 items-center justify-center gap-1 rounded-xl bg-slate-200 text-sm font-bold text-slate-400"><Check className="h-4 w-4" aria-hidden />完了して戻る</button>
          : <button type="button" data-forecast-next onClick={() => go(1)} className="flex min-h-12 items-center justify-center gap-1 rounded-xl bg-indigo-600 text-sm font-bold text-white active:scale-95">次のケース<ChevronRight className="h-4 w-4" /></button>}
      </div>
    </div>
  );
}
