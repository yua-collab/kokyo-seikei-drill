import { isObj, lab, poolVals, shuffled } from './util.js';
import forecastData from '../data/forecast-2027.json';

// 正規化済みJSON（scripts/build-data.mjs が出力）を読む
export const chapters = Object.values(
  import.meta.glob('../data/chapters/*.json', { eager: true, import: 'default' })
).sort((a, b) => a.order - b.order);

export const STAGES = {
  A: { key: 'stageA', name: '用語チェック' },
  B: { key: 'stageB', name: '問題演習' },
  C: { key: 'stageC', name: '共テ対策演習' },
};
export const STAGE_IDS = ['A', 'B', 'C'];

export const walk = (v, fn) => {
  if (Array.isArray(v)) v.forEach((x) => walk(x, fn));
  else if (isObj(v)) { fn(v); Object.values(v).forEach((x) => walk(x, fn)); }
};

const blankCache = new WeakMap();
// 本文・図表の中にある空欄（ID重複は1つにまとめる）
export function blanksOf(p) {
  if (blankCache.has(p)) return blankCache.get(p);
  const seen = new Map();
  walk([p.segments, p.figures], (o) => {
    if (o.type === 'blank' && !seen.has(o.id)) seen.set(o.id, o);
  });
  const list = [...seen.values()];
  blankCache.set(p, list);
  return list;
}

// 進捗を数える最小単位のキー
export const unitsOf = (stage, p) =>
  stage === 'B'
    ? [...blanksOf(p).map((b) => b.id), ...p.questions.map((q) => q.id)].map((id) => `${p.id}#${id}`)
    : [p.id];

export const isWeakKey = (prog, k) => !!prog.wrong[k] || prog.mark[k] === 'pin';

// id → { stage, ch, item }
export const INDEX = new Map();
for (const ch of chapters) {
  for (const s of STAGE_IDS) for (const item of ch[STAGES[s].key]) INDEX.set(item.id, { stage: s, ch, item });
}

export function describeId(id) {
  const r = INDEX.get(id);
  if (!r) return id;
  const { stage, item } = r;
  const head = stage === 'A' ? item.question : stage === 'B' ? item.title : item.prompt;
  return `STAGE ${stage}｜${String(head ?? id).replace(/\s+/g, ' ').slice(0, 28)}`;
}

const hasPerson = (p) => blanksOf(p).some((b) => b.cat === 'person');
const hasMatrix = (p) => {
  let f = false;
  walk(p.figures, (o) => { if (o.type === 'matrix') f = true; });
  return f;
};

export const FILTERS = [
  { id: 'all', label: '全問通し' },
  { id: 'weak', label: '苦手・要復習のみ' },
  { id: 'person', label: '人物名だけ' },
  { id: 'matrix', label: '比較表だけ' },
  { id: 'past', label: '共テ過去問だけ' },
];

// scope: { chapterIds?, filter?, tag?, onlyId?, forecast? } に合う問題を [{ item, ch }] で返す
//   scope.forecast = { themeIds, extraIds? } … 2027直前予想：そのテーマの該当問題IDだけに限る（extraIds は橋渡しで開いた問題の追加分）
//   filter 'unmastered' … まだ習得済みでない問題だけ（FILTERS 自体は増やさない）
export function entries(stage, scope = {}, prog) {
  const { chapterIds, filter = 'all', tag, onlyId, forecast } = scope;
  const fset = forecast
    ? new Set([...forecastIds(forecast.themeIds, stage), ...(forecast.extraIds ?? []).filter((id) => INDEX.get(id)?.stage === stage)])
    : null;
  const out = [];
  for (const ch of chapters) {
    if (chapterIds && !chapterIds.includes(ch.chapterId)) continue;
    for (const item of ch[STAGES[stage].key]) {
      if (onlyId && item.id !== onlyId) continue;
      if (fset && !fset.has(item.id)) continue;
      if (tag && !(item.tags ?? []).includes(tag)) continue;
      let ok = true;
      if (filter === 'weak') ok = unitsOf(stage, item).some((k) => isWeakKey(prog, k)) || (!!prog.keep?.[item.id] && !isMastered(stage, item, prog));
      else if (filter === 'person') ok = (stage === 'A' && item.cat === 'person') || (stage === 'B' && hasPerson(item));
      else if (filter === 'matrix') ok = stage === 'B' && hasMatrix(item);
      else if (filter === 'past') ok = stage === 'C';
      else if (filter === 'unmastered') ok = !isMastered(stage, item, prog);
      if (ok) out.push({ item, ch });
    }
  }
  return out;
}

// 1つの問題（STAGE B は1セット）の状態：誤答が1つでもあれば誤答／ピンが1つでもあれば要復習／すべて OK なら習得済み
export function itemStatus(stage, item, prog) {
  const ks = unitsOf(stage, item);
  if (ks.some((k) => prog.wrong[k])) return 'wrong';
  if (ks.some((k) => prog.mark[k] === 'pin')) return 'pin';
  if (ks.every((k) => prog.mark[k] === 'ok')) return 'ok';
  return 'none';
}

// 数える単位は、A＝用語1問、B＝セット1つ、C＝問題1問（記録そのものは小問ごとのまま）
export function tally(list, stage, prog) {
  let ok = 0, pin = 0, wrong = 0;
  for (const e of list) {
    const st = itemStatus(stage, e.item, prog);
    if (st === 'wrong') wrong++;
    else if (st === 'pin') pin++;
    else if (st === 'ok') ok++;
  }
  return { total: list.length, ok, pin, wrong };
}

export function tagList() {
  const m = new Map();
  for (const ch of chapters) {
    for (const s of STAGE_IDS) {
      for (const it of ch[STAGES[s].key]) {
        for (const t of it.tags ?? []) {
          const r = m.get(t) ?? { A: 0, B: 0, C: 0 };
          r[s]++;
          m.set(t, r);
        }
      }
    }
  }
  return [...m]
    .map(([tag, c]) => ({ tag, ...c, n: c.A + c.B + c.C }))
    .sort((a, b) => b.n - a.n || a.tag.localeCompare(b.tag, 'ja'));
}

// ---------------------------------------------------------------------------
// ステップ3で追加：ラベル・習得判定・知識シートの引き当て・ダミー回収・ひっかけ対比
// ---------------------------------------------------------------------------
const norm = (s) => String(s ?? '').replace(/[\s　]/g, '');

export const aLabel = (a) => `A-${a.section}-${String(a.no).padStart(2, '0')}`;
export const bLabel = (p) => `B-${p.no}`;
export const cLabel = (p) => `C-${p.section}-(${p.no})`;
export const refLabel = (id) => {
  const r = INDEX.get(id);
  if (!r) return id;
  return r.stage === 'A' ? aLabel(r.item) : r.stage === 'B' ? bLabel(r.item) : cLabel(r.item);
};
// ジャンプボタン用：「第3章｜C-1-(1) 共通 21特例追試（現社）」のように出す。
// B-16 や A-1-01 のような番号は章をまたいで重なるので、章の名前を先頭に付けて区別する
export function refTitle(id) {
  const r = INDEX.get(id);
  if (!r) return id;
  const { stage, item, ch } = r;
  const body = stage === 'A' ? `${aLabel(item)} ${item.answer ?? ''}`
    : stage === 'B' ? `${bLabel(item)} ${item.title}`
    : `${cLabel(item)} ${item.source?.label ?? ''}`;
  return `${chapterShort(ch)}｜${body.trim()}`;
}

// 章（節）ごとの色分け（STAGE A のカテゴリ表示）
export const SECTION_STYLE = {
  1: { chip: 'bg-sky-100 text-sky-700 border-sky-200', bar: 'bg-sky-400' },
  2: { chip: 'bg-emerald-100 text-emerald-700 border-emerald-200', bar: 'bg-emerald-400' },
  3: { chip: 'bg-violet-100 text-violet-700 border-violet-200', bar: 'bg-violet-400' },
};
export const sectionStyle = (n) => SECTION_STYLE[n] ?? SECTION_STYLE[1];
export const CAT_LABEL = { term: '用語', person: '人物', work: '著作', other: 'その他' };
export const CAT_STYLE = {
  term: 'bg-slate-100 text-slate-600',
  person: 'bg-rose-100 text-rose-700',
  work: 'bg-amber-100 text-amber-800',
  other: 'bg-slate-100 text-slate-600',
};

// 習得済み＝その問題のすべての単位が OK（誤答の記録が残っているものは除く）
export const isMastered = (stage, item, prog) =>
  unitsOf(stage, item).every((k) => prog.mark[k] === 'ok' && !prog.wrong[k]);
export const isWeakItem = (stage, item, prog) => unitsOf(stage, item).some((k) => isWeakKey(prog, k)) || (!!prog.keep?.[item.id] && !isMastered(stage, item, prog));
export const isPinnedItem = (stage, item, prog) => unitsOf(stage, item).some((k) => prog.mark[k] === 'pin');

export const unitKeys = unitsOf;

// 画面に出す問題リスト（開いた時点のIDで固定し、回答中に並びが変わらないようにする）
// scope.sample（数）があるときは、章をまたいでランダムにその数だけ選び、ランダムな順で出す
export function buildLists(scope, prog) {
  const out = {};
  for (const s of STAGE_IDS) {
    let list = entries(s, scope, prog);
    if (scope?.sample && scope.sample < list.length) list = shuffled(list).slice(0, scope.sample);
    else if (scope?.sample) list = shuffled(list);
    out[s] = list.map((e) => e.item.id);
  }
  return out;
}
export const resolveList = (ids, order) => {
  const list = ids.map((id) => INDEX.get(id)).filter(Boolean).map((r) => ({ item: r.item, ch: r.ch }));
  if (!order) return list;
  const pos = new Map(order.map((id, i) => [id, i]));
  return [...list].sort((a, b) => (pos.get(a.item.id) ?? 1e9) - (pos.get(b.item.id) ?? 1e9));
};

// ---------------------------------------------------------------------------
// 進捗の数え方（画面ぜんぶで同じ定義）
//   習得済み＝✓OK を付けた「単位」の数。単位は STAGE A＝用語1問、STAGE B＝セット1つ（小問がすべて OK なら習得済み）、
//   STAGE C＝問題1問、ひっかけ対比＝設問1つ。分母は「いま見ている画面（ステージ・範囲）」の総数。
//   記録そのもの（mark / wrong）は、ステップ2からの形のまま。
// ---------------------------------------------------------------------------
export const UNIT_NAME = { A: '用語', B: '問', C: '問', T: '設問', J: '小問' };
export const stageTally = (stage, scope, prog) => tally(entries(stage, scope, prog), stage, prog);

// ---- 分野（公共・政治・経済） ----
// 章データの subject から自動で決める。subject が無い章は公共として扱う
export const subjectOf = (ch) => ch?.subject ?? '公共';
// ホームの切り替え（この順に並べる）。subjects が null なら全部
export const SUBJECT_TOGGLES = [
  { id: '政治', label: '政治', subjects: ['政治'] },
  { id: '経済', label: '経済', subjects: ['経済'] },
  { id: '公共', label: '公共', subjects: ['公共'] },
  { id: '全部', label: '全部', subjects: null },
];
export const chaptersOfToggle = (id) => {
  const t = SUBJECT_TOGGLES.find((x) => x.id === id) ?? SUBJECT_TOGGLES.at(-1);
  return t.subjects ? chapters.filter((c) => t.subjects.includes(subjectOf(c))) : chapters;
};

// ---- 要復習（ピン留め・誤答）の一覧 ----
// A・B・C は問題ごと、ひっかけ対比は設問ごと。記録のキーから逆引きするので、章が増えてもそのまま動く
const ORDER = new Map();
let seq = 0;
for (const ch of chapters) for (const s of STAGE_IDS) for (const it of ch[STAGES[s].key]) ORDER.set(it.id, seq++);

export function weakSummary(prog) {
  const keys = new Set([...Object.keys(prog.wrong).filter((k) => prog.wrong[k]), ...Object.keys(prog.mark).filter((k) => prog.mark[k] === 'pin')]);
  const byId = new Map();
  // 一度要復習に入って、まだ全部は✓OKになっていない問題（途中）も残す
  for (const id of Object.keys(prog.keep ?? {})) {
    const r = INDEX.get(id);
    if (r && !isMastered(r.stage, r.item, prog)) byId.set(id, { id, stage: r.stage, item: r.item, ch: r.ch, pin: 0, wrong: 0, held: true });
  }
  const trapKeys = [];
  const jijiKeys = [];
  for (const k of keys) {
    if (k.startsWith('trap:')) { trapKeys.push(k); continue; }
    if (k.startsWith('jiji:')) { jijiKeys.push(k); continue; }
    const id = k.split('#')[0];
    const r = INDEX.get(id);
    if (!r) continue;
    const e = byId.get(id) ?? { id, stage: r.stage, item: r.item, ch: r.ch, pin: 0, wrong: 0 };
    delete e.held;
    // ピンと誤答は別々に数える（ピン留め済みの問題を間違えても、ピンの印とピンのボタンが消えないように）
    if (prog.mark[k] === 'pin') e.pin++;
    if (prog.wrong[k]) e.wrong++;
    byId.set(id, e);
  }
  const out = { A: [], B: [], C: [], T: [], J: [] };
  for (const e of byId.values()) out[e.stage].push(e);
  for (const s of STAGE_IDS) out[s].sort((a, b) => ORDER.get(a.id) - ORDER.get(b.id));
  for (const k of trapKeys) {
    const [setId, i] = k.slice(5).split('#');
    const set = traps.find((t) => t.id === setId);
    const prompt = set?.prompts[Number(i)];
    if (prompt) out.T.push({ key: k, set, idx: Number(i), prompt, pinned: prog.mark[k] === 'pin', wrong: !!prog.wrong[k] });
  }
  // 時事ケース：ox・data_choice は問題ID、sort は「問題ID#設問番号」が記録のキー
  for (const k of jijiKeys) {
    const [cid, i] = k.split('#');
    const caseItem = FORECAST_CASE_MAP.get(cid);
    if (!caseItem) continue;
    out.J.push({ key: k, caseItem, theme: FORECAST_MAP.get(caseItem.themeId), idx: i === undefined ? undefined : Number(i), pinned: prog.mark[k] === 'pin', wrong: !!prog.wrong[k] });
  }
  const jOrder = (e) => FORECAST_CASES.indexOf(e.caseItem) * 100 + (e.idx ?? 0);
  out.J.sort((a, b) => jOrder(a) - jOrder(b));
  return out;
}
export const weakCount = (prog) => { const w = weakSummary(prog); return w.A.length + w.B.length + w.C.length + w.T.length + w.J.length; };

// ---- 知識シート（notes）の引き当て ----
// 本文中の語句（空欄の答え・キーワード）に対応する知識シートのIDを返す
export function noteIdsForText(text, ch, ownerId) {
  const t = norm(text);
  if (!t || !ch?.notes) return [];
  const hit = (n, exactOnly) => (n.terms ?? []).some((x) => {
    const u = norm(x);
    if (!u) return false;
    if (u === t) return true;
    if (exactOnly) return false;
    return (u.length >= 2 && t.includes(u)) || (t.length >= 3 && u.includes(t));
  });
  const all = Object.values(ch.notes);
  const near = all.filter((n) => (n.relatedIds ?? []).includes(ownerId) && hit(n, false));
  if (near.length) return near.slice(0, 2).map((n) => n.id);
  return all.filter((n) => hit(n, true)).slice(0, 1).map((n) => n.id);
}
// STAGE A の1問に対応する知識シート（シート側の relatedIds から逆引き）
export const noteIdsForItem = (item, ch) =>
  Object.values(ch.notes ?? {}).filter((n) => (n.relatedIds ?? []).includes(item.id)).slice(0, 2).map((n) => n.id);
// STAGE C の選択肢・記述に対応する知識シート
export const noteIdsForChoice = (text, ch, problemId) =>
  Object.values(ch.notes ?? {})
    .filter((n) => (n.relatedIds ?? []).includes(problemId) && (n.terms ?? []).some((x) => norm(x).length >= 2 && norm(text).includes(norm(x))))
    .slice(0, 2).map((n) => n.id);

// ---- ダミー選択肢「ついでに回収」 ----
const dummyText = (d) => d.term ?? d.label ?? d.name ?? d.title ?? '';
export const dummyTitle = dummyText;
const isC = (id) => INDEX.get(id)?.stage === 'C';

export function dummiesFor(p, ch) {
  const used = new Set();
  const cand = new Set();
  walk([p.segments, p.figures], (o) => { if (o.type === 'blank' && o.answer) used.add(o.answer); });
  for (const q of p.questions) {
    for (const k of q.answerKeys ?? []) if (q.options?.[k]) used.add(q.options[k]);
    for (const [k, t] of Object.entries(q.options ?? {})) if (!(q.answerKeys ?? []).includes(k)) cand.add(t);
  }
  for (const pool of Object.values(p.pools ?? {})) for (const v of poolVals(pool)) if (!used.has(v)) cand.add(v);
  const seen = new Map();
  for (const d of ch.dummyNotes ?? []) {
    const t = dummyText(d);
    if (d.forId === p.id || (d.relatedIds ?? []).includes(p.id) || (t && [...cand].some((c) => c === t || c.includes(t)))) seen.set(d.id ?? t, d);
  }
  return [...seen.values()];
}

// 「問1 ダミー」のような出典バッジ
export function dummySource(d, p) {
  const t = dummyText(d);
  if (t) {
    for (const q of p.questions) {
      if (Object.values(q.options ?? {}).some((v) => v === t || v.includes(t))) return `${q.label} ダミー`;
    }
    for (const b of blanksOf(p)) {
      const pool = p.pools?.[b.pool];
      // 語群のダミーは、特定の空欄のものではない（その問題の語群に出ただけ）ので、空欄の番号は付けない
      if (pool && poolVals(pool).some((v) => v === t) && b.answer !== t) return '語群のダミー';
    }
  }
  if (isC(d.forId)) return `${refLabel(d.forId)} の選択肢`;
  return '関連ダミー';
}
// 🔥：このダミーが共テ（STAGE C）で出題された場所
export const dummyHotIds = (d) => [...new Set([...(d.relatedIds ?? []), d.forId].filter((id) => id && isC(id)))];

// STAGE C の問題に、B のダミー選択肢から出題されたものがあるか
export function dummiesAskedIn(cItem) {
  const out = [];
  for (const ch of chapters) {
    for (const d of ch.dummyNotes ?? []) {
      if (dummyHotIds(d).includes(cItem.id) && INDEX.get(d.forId)?.stage === 'B') out.push(d);
    }
  }
  return out;
}

// 分野の中での章番号（政治・経済・公共それぞれ 1 から）。表示だけに使う。章ID・順序・データは変えない
const LOCAL_NO = new Map();
{
  const cnt = {};
  for (const ch of chapters) { const sj = subjectOf(ch); cnt[sj] = (cnt[sj] ?? 0) + 1; LOCAL_NO.set(ch.chapterId, cnt[sj]); }
}
// 章の短い呼び名：タイトルの先頭の「第2章」を使う。無ければ章番号（order）から「第N章」を作る。
// local=true のときは、分野の中で 1 から振り直した番号（第1章〜）で出す
// ワークの章番号（タイトルの先頭の数字）に統一する。local は互換のため受け取るだけで、番号は変えない
export const chapterShort = (ch) => {
  const m = ch.title?.match(/^\s*(?:第\s*)?([0-9０-９]+)\s*章?/);
  const n = m ? `第${m[1].replace(/[０-９]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xfee0))}章` : `第${ch.order}章`;
  return `${subjectOf(ch)} ${n}`; // 章番号は科目ごとに別なので、科目名を付ける（公共 第1章／政治 第1章）
};

// ---- ひっかけ対比（trapSets） ----
export const traps = chapters.flatMap((ch) => (ch.trapSets ?? []).map((t) => ({ ...t, ch })));
// 「対比で確かめる」に出すセット：関係の強いものだけ（最大3件）。
//   ・用語がセットの項目とほぼ同じ（完全一致、または3文字以上で長さが近い包含）＝強い
//   ・セットの設問が、この知識シートの関連問題を2つ以上共有している＝強い
//   1文字だけの用語（「法」など）の部分一致は使わない
const strongTerm = (x, it) => {
  if (!x || !it) return 0;
  if (x === it) return 3;
  const [s, l] = x.length <= it.length ? [x, it] : [it, x];
  return s.length >= 3 && l.includes(s) && s.length / l.length >= 0.6 ? 2 : 0;
};
export function trapsForNote(note) {
  const terms = (note.terms ?? []).map(norm);
  const rel = new Set(note.relatedIds ?? []);
  return traps
    .map((t) => {
      const term = Math.max(0, ...t.items.flatMap((it) => terms.map((x) => strongTerm(x, norm(it)))));
      const shared = new Set(t.prompts.flatMap((q) => q.relatedIds ?? []).filter((id) => rel.has(id))).size;
      return { t, score: (term ? term + 1 : 0) + (shared >= 2 ? shared : 0) };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.t);
}

const trapPairKey = (t) => `${subjectOf(t.ch)}:${[...t.items].map(norm).sort().join('|')}`; // 分野ごとに1件にまとめる（全体の件数＝分野別の合計）
const trapPrompts = (t) => t.prompts.map((p, idx) => ({ ...p, setId: t.id, idx, key: `trap:${t.id}#${idx}` }));

// 画面に出す対比のセットを作る。
//   merge=false … 章ごとのセットをそのまま（章で絞ったとき）
//   merge=true  … 同じペア（用語の組）が複数の章にあるときは1件にまとめ、設問は全部あわせて出す。
//                 属する章は chs に全部入れる。同じ設問文は1つにする。データそのものは変えない。
// 各設問の記録キーは、元のセルのまま（trap:セットID#番号）
//   trapIds … 2027直前予想：そのテーマの対比セットIDだけに絞る（null / 未指定なら絞らない）
export function trapViews({ chapterIds, trapIds, merge = false } = {}) {
  const idSet = trapIds ? new Set(trapIds) : null;
  const src = traps.filter((t) => (!chapterIds || chapterIds.includes(t.ch.chapterId)) && (!idSet || idSet.has(t.id)));
  if (!merge) return src.map((t) => ({ id: t.id, items: t.items, chs: [t.ch], origIds: [t.id], prompts: trapPrompts(t) }));
  const m = new Map();
  for (const t of src) {
    const k = trapPairKey(t);
    const v = m.get(k);
    if (!v) { m.set(k, { id: t.id, items: t.items, chs: [t.ch], origIds: [t.id], prompts: trapPrompts(t) }); continue; }
    v.origIds.push(t.id);
    if (!v.chs.some((c) => c.chapterId === t.ch.chapterId)) v.chs.push(t.ch);
    const have = new Set(v.prompts.map((p) => norm(p.q)));
    for (const p of trapPrompts(t)) if (!have.has(norm(p.q))) v.prompts.push(p);
  }
  return [...m.values()];
}
export const trapCount = (views) => views.reduce((n, v) => n + v.prompts.length, 0);
export const trapTally = (views, prog) => {
  let total = 0, ok = 0;
  for (const v of views) for (const p of v.prompts) { total++; if (prog.mark[p.key] === 'ok' && !prog.wrong[p.key]) ok++; }
  return { total, ok };
};

// 章の名前：「第3章　日本国憲法と基本的人権」。タイトルの先頭の番号（「第2章」「2」など）は外して、章番号は chapterShort（order）にそろえる
export const chapterName = (ch, local = false) => {
  const rest = String(ch.title ?? '').replace(/^\s*(第\s*[0-9０-９一二三四五六七八九十]+\s*章|[0-9０-９]+)\s*/, '').trim();
  return `${chapterShort(ch, local)} ${rest || ch.title}`;
};

// ---- 検索（タグ名・STAGE A の用語名／人物名）----
// ひらがな／カタカナの違い・全角半角・大文字小文字・空白と中黒は吸収して比べる（「ろーれんつ」で「ローレンツ曲線」）
export const normKana = (s) => String(s ?? '').normalize('NFKC').toLowerCase()
  .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
  .replace(/[\s　・･]/g, '');
let TERM_INDEX = null;
export function searchTerms(q, limit = 40) {
  const k = normKana(q);
  if (!k) return [];
  if (!TERM_INDEX) {
    TERM_INDEX = [];
    for (const ch of chapters) {
      for (const item of ch.stageA) {
        const names = [item.answer, ...(item.alt ?? [])].filter(Boolean);
        if (names.length) TERM_INDEX.push({ item, ch, names, keys: names.map(normKana) });
      }
    }
  }
  const out = [];
  for (const e of TERM_INDEX) {
    let best = 9;
    e.keys.forEach((x) => { if (x === k) best = Math.min(best, 0); else if (x.startsWith(k)) best = Math.min(best, 1); else if (x.includes(k)) best = Math.min(best, 2); });
    if (best < 9) out.push({ id: e.item.id, item: e.item, ch: e.ch, name: e.item.answer ?? e.names[0], person: e.item.cat === 'person', rank: best });
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, limit);
}

// 知識シート（💡）の題名・用語でも引けるようにする（STAGE A にない語句用）
export function searchNotes(q, limit = 20) {
  const k = normKana(q);
  if (!k) return [];
  const out = [];
  for (const ch of chapters) {
    for (const note of Object.values(ch.notes ?? {})) {
      const names = [note.title, ...(note.terms ?? [])].filter(Boolean);
      let best = 9;
      for (const n of names) { const x = normKana(n); if (x === k) best = Math.min(best, 0); else if (x.startsWith(k)) best = Math.min(best, 1); else if (x.includes(k)) best = Math.min(best, 2); }
      if (best < 9) out.push({ id: note.id, note, ch, rank: best });
    }
  }
  return out.sort((a, b) => a.rank - b.rank).slice(0, limit);
}

// ---------------------------------------------------------------------------
// 2027直前予想（scripts/build-data.mjs が data-src/forecast-2027.json から src/data/forecast-2027.json を出力）
//   テーマごとの該当問題ID（items.A/B/C/T）と、時事ケース（cases）を持つ。
//   時事ケースの記録キー：ox・data_choice＝c.id、sort＝`${c.id}#${設問番号}`（どれも "jiji:" で始まる）
// ---------------------------------------------------------------------------
export const FORECAST = forecastData;
export const FORECAST_VIDEOS = forecastData.videos ?? {};
export const FORECAST_GROUPS = forecastData.groups ?? [];
export const FORECAST_THEMES = [...(forecastData.themes ?? [])].sort((a, b) => a.no - b.no);
export const FORECAST_MAP = new Map(FORECAST_THEMES.map((t) => [t.id, t]));
export const FORECAST_CASES = FORECAST_THEMES.flatMap((t) => (t.cases ?? []).map((c) => ({ ...c, themeId: t.id })));
export const FORECAST_CASE_MAP = new Map(FORECAST_CASES.map((c) => [c.id, c]));
// 総合の進捗（ホームのバナー）に数えるテーマ：STEP1＋STEP2（STEP3の補強は含めない）
export const FORECAST_CORE_IDS = FORECAST_THEMES.filter((t) => t.group !== 'step3').map((t) => t.id);

export const FORECAST_CASE_KIND = {
  // アイコンは表示側（Forecast.jsx の KindIcon）で lucide-react を使う。ここには絵文字を置かない
  ox: { label: '即答', badge: '即答ケース' },
  data_choice: { label: '数値表4択', badge: 'リアル数値表4択' },
  sort: { label: '仕分け', badge: '仕分けボード' },
};

export const caseUnitKeys = (c) => (c.type === 'sort' ? c.prompts.map((_, i) => `${c.id}#${i}`) : [c.id]);
export const isCaseMastered = (c, prog) => caseUnitKeys(c).every((k) => prog.mark[k] === 'ok' && !prog.wrong[k]);
export const isCaseWeak = (c, prog) => caseUnitKeys(c).some((k) => isWeakKey(prog, k));
export function caseStatus(c, prog) {
  const ks = caseUnitKeys(c);
  if (ks.some((k) => prog.wrong[k])) return 'wrong';
  if (ks.some((k) => prog.mark[k] === 'pin')) return 'pin';
  if (ks.every((k) => prog.mark[k] === 'ok')) return 'ok';
  return 'none';
}
// 時事ケースの数え方：1問（sort は1つのボード）が1単位。状態は itemStatus と同じ規則（誤答＞ピン＞OK）
export function caseTally(caseList, prog) {
  let ok = 0, pin = 0, wrong = 0;
  for (const c of caseList) {
    const st = caseStatus(c, prog);
    if (st === 'wrong') wrong++; else if (st === 'pin') pin++; else if (st === 'ok') ok++;
  }
  return { total: caseList.length, ok, pin, wrong };
}

// 複数テーマの該当ID（重複は1つにまとめる）。stage は 'A' | 'B' | 'C' | 'T'（T はひっかけ対比のセットID）
export function forecastIds(themeIds, stage) {
  const seen = new Set();
  const out = [];
  for (const tid of themeIds ?? []) {
    for (const id of FORECAST_MAP.get(tid)?.items?.[stage] ?? []) if (!seen.has(id)) { seen.add(id); out.push(id); }
  }
  return out;
}
export const forecastCases = (themeIds) => FORECAST_CASES.filter((c) => (themeIds ?? []).includes(c.themeId));

// テーマ群の進捗（テーマをまたいで重複する問題は1回だけ数える）
//   cases … 時事ケース／A・B・C … 基礎ワーク／T … 対比（設問単位）／base … A・B・C・T の合計／all … 全部の合計
export function forecastTally(themeIds, prog) {
  const out = { cases: caseTally(forecastCases(themeIds), prog) };
  for (const s of STAGE_IDS) out[s] = tally(forecastIds(themeIds, s).map((id) => INDEX.get(id)).filter(Boolean).map((r) => ({ item: r.item })), s, prog);
  let total = 0, ok = 0, pin = 0, wrong = 0;
  for (const v of trapViews({ trapIds: forecastIds(themeIds, 'T'), merge: true })) {
    for (const p of v.prompts) {
      total++;
      if (prog.wrong[p.key]) wrong++; else if (prog.mark[p.key] === 'pin') pin++; else if (prog.mark[p.key] === 'ok') ok++;
    }
  }
  out.T = { total, ok, pin, wrong };
  const sum = (keys) => keys.reduce((a, k) => ({ total: a.total + out[k].total, ok: a.ok + out[k].ok, pin: a.pin + out[k].pin, wrong: a.wrong + out[k].wrong }), { total: 0, ok: 0, pin: 0, wrong: 0 });
  out.base = sum(['A', 'B', 'C', 'T']);
  out.all = sum(['cases', 'A', 'B', 'C', 'T']);
  return out;
}
