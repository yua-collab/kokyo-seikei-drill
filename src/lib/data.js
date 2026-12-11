import { isObj, lab, poolVals } from './util.js';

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

// scope: { chapterIds?, filter?, tag?, onlyId? } に合う問題を [{ item, ch }] で返す
export function entries(stage, scope = {}, prog) {
  const { chapterIds, filter = 'all', tag, onlyId } = scope;
  const out = [];
  for (const ch of chapters) {
    if (chapterIds && !chapterIds.includes(ch.chapterId)) continue;
    for (const item of ch[STAGES[stage].key]) {
      if (onlyId && item.id !== onlyId) continue;
      if (tag && !(item.tags ?? []).includes(tag)) continue;
      let ok = true;
      if (filter === 'weak') ok = unitsOf(stage, item).some((k) => isWeakKey(prog, k));
      else if (filter === 'person') ok = (stage === 'A' && item.cat === 'person') || (stage === 'B' && hasPerson(item));
      else if (filter === 'matrix') ok = stage === 'B' && hasMatrix(item);
      else if (filter === 'past') ok = stage === 'C';
      if (ok) out.push({ item, ch });
    }
  }
  return out;
}

export function tally(list, stage, prog) {
  let total = 0, ok = 0, pin = 0, wrong = 0;
  for (const e of list) {
    for (const k of unitsOf(stage, e.item)) {
      total++;
      if (prog.wrong[k]) wrong++;
      else if (prog.mark[k] === 'pin') pin++;
      else if (prog.mark[k] === 'ok') ok++;
    }
  }
  return { total, ok, pin, wrong };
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
// ジャンプボタン用：「C-1-(1) 共通 21特例追試（現社）」のように出す
export function refTitle(id) {
  const r = INDEX.get(id);
  if (!r) return id;
  const { stage, item } = r;
  if (stage === 'A') return `${aLabel(item)} ${item.answer ?? ''}`;
  if (stage === 'B') return `${bLabel(item)} ${item.title}`;
  return `${cLabel(item)} ${item.source?.label ?? ''}`.trim();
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
export const isWeakItem = (stage, item, prog) => unitsOf(stage, item).some((k) => isWeakKey(prog, k));
export const isPinnedItem = (stage, item, prog) => unitsOf(stage, item).some((k) => prog.mark[k] === 'pin');

export const unitKeys = unitsOf;

// 画面に出す問題リスト（開いた時点のIDで固定し、回答中に並びが変わらないようにする）
export function buildLists(scope, onlyWeak, prog) {
  const out = {};
  for (const s of STAGE_IDS) {
    let list = entries(s, scope, prog);
    if (onlyWeak) list = list.filter((e) => isWeakItem(s, e.item, prog));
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

export function progressOf(chapterIds, prog) {
  let total = 0, done = 0, weak = 0;
  for (const s of STAGE_IDS) {
    for (const { item } of entries(s, { chapterIds }, prog)) {
      total++;
      if (isMastered(s, item, prog)) done++;
      if (isWeakItem(s, item, prog)) weak++;
    }
  }
  return { total, done, weak };
}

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
      if (pool && poolVals(pool).some((v) => v === t) && b.answer !== t) return lab(b.id) ? `空欄${lab(b.id)} ダミー` : '語群のダミー';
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

// 章の短い呼び名：タイトルの先頭の「第2章」を使う。無ければ章番号（order）から「第N章」を作る
export const chapterShort = (ch) => ch.title?.match(/^\s*(第\s*[0-9０-９一二三四五六七八九十]+\s*章)/)?.[1]?.replace(/\s/g, '') ?? `第${ch.order}章`;

// ---- ひっかけ対比（trapSets） ----
export const traps = chapters.flatMap((ch) => (ch.trapSets ?? []).map((t) => ({ ...t, ch })));
export function trapsForNote(note) {
  const terms = (note.terms ?? []).map(norm);
  const rel = new Set(note.relatedIds ?? []);
  return traps.filter((t) =>
    t.items.some((it) => terms.some((x) => x && (x === norm(it) || x.includes(norm(it)) || norm(it).includes(x)))) ||
    new Set(t.prompts.flatMap((q) => q.relatedIds ?? []).filter((id) => rel.has(id))).size >= 2);
}
