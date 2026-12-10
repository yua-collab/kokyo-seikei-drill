import { isObj } from './util.js';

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
