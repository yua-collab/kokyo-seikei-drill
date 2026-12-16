import fs from 'node:fs';
import path from 'node:path';
import Ajv from 'ajv';

const CHECK_ONLY = process.argv.includes('--check');
const SRC = 'data-src';
const OUT = 'src/data/chapters';
const REPORT = 'src/data/report.json';
const PASSES = ['A', 'B', 'C', 'N'];
const FLAGS = ['suspect_fact', 'answer_missing', 'answer_mismatch', 'ai_supplement'];

const errors = [];
const warnings = [];
const reviewList = [];
const err = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const def = (o, defaults) => {
  for (const [k, v] of Object.entries(defaults)) if (o[k] === undefined) o[k] = structuredClone(v);
};
const walk = (v, fn, at = '') => {
  if (Array.isArray(v)) v.forEach((x, i) => walk(x, fn, `${at}[${i}]`));
  else if (isObj(v)) {
    fn(v, at);
    for (const [k, x] of Object.entries(v)) walk(x, fn, `${at}.${k}`);
  }
};
const lacksAnswer = (o) => (o.review ?? []).some((r) => r.code === 'answer_missing');

// ---------- 必須フィールドと型 ----------
const itemSchema = (types) => ({
  type: 'array',
  items: {
    type: 'object',
    required: ['id', 'type'],
    properties: { id: { type: 'string' }, type: { enum: types } },
  },
});
const validateShape = new Ajv({ allErrors: true }).compile({
  type: 'object',
  required: ['chapterId', 'order', 'title'],
  properties: {
    chapterId: { type: 'string' },
    order: { type: 'integer' },
    subject: { type: 'string', enum: ['公共', '政治', '経済'] },
    title: { type: 'string' },
    stageA: itemSchema(['term_card']),
    stageB: itemSchema(['exercise']),
    stageC: itemSchema(['error_correction', 'matching', 'cloze_combo', 'choice', 'unsupported']),
  },
});

// ---------- 分割ファイルの結合 ----------
function mergeChapter(dir) {
  const files = fs.readdirSync(path.join(SRC, dir)).filter((f) => f.endsWith('.json')).sort();
  const parts = [];
  for (const file of files) {
    const where = `${dir}/${file}`;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(SRC, dir, file), 'utf8'));
      const { pass, part } = data._meta ?? {};
      if (!PASSES.includes(pass) || !Number.isInteger(part)) err(where, '_meta.pass または _meta.part が不正です');
      else parts.push({ where, data, pass, part });
    } catch (e) {
      err(where, `JSONを読めません（${e.message}）`);
    }
  }
  parts.sort((a, b) => PASSES.indexOf(a.pass) - PASSES.indexOf(b.pass) || a.part - b.part);

  for (const pass of PASSES) {
    const list = parts.filter((p) => p.pass === pass);
    list.forEach((p, i) => {
      if (i > 0 && list[i - 1].part === p.part) err(p.where, `パス${pass}の part ${p.part} が重複しています`);
      else if (p.part !== (i === 0 ? 1 : list[i - 1].part + 1)) warn(p.where, `パス${pass}の part に抜けがあります`);
    });
    const last = list.at(-1);
    if (last?.data._meta.hasMore) warn(last.where, `続き（${last.data._meta.next}）が未取り込みです`);
  }

  const ch = { chapterId: undefined, order: undefined, subject: undefined, title: undefined, stageA: [], stageB: [], stageC: [], notes: {}, dummyNotes: [], trapSets: [] };
  for (const { where, data } of parts) {
    for (const key of ['chapterId', 'order', 'subject', 'title']) {
      if (data[key] === undefined) continue;
      if (ch[key] === undefined) ch[key] = data[key];
      else if (ch[key] !== data[key]) err(where, `${key} が他のパートと一致しません`);
    }
    if (data._meta.missing?.length) warn(where, `不足ページ: ${JSON.stringify(data._meta.missing)}`);
    for (const key of ['stageA', 'stageB', 'stageC', 'dummyNotes', 'trapSets']) ch[key].push(...(data[key] ?? []));
    // notes は {id: note} と [{id, ...}] の両方を受け付ける
    const notes = Array.isArray(data.notes) ? data.notes.map((n) => [n.id, n]) : Object.entries(data.notes ?? {});
    for (const [id, note] of notes) {
      if (!id) err(where, 'id の無い note があります');
      else if (ch.notes[id]) err(where, `notes キー重複: ${id}`);
      else ch.notes[id] = note;
    }
  }
  if (ch.subject === undefined) ch.subject = '公共'; // subject 無しの既存データは公共として扱う
  if (ch.chapterId !== dir) err(dir, `chapterId（${ch.chapterId}）とフォルダ名が一致しません`);
  return ch;
}

// ---------- デフォルト補完 ----------
function fillDefaults(ch) {
  for (const q of ch.stageA) def(q, { review: [], alt: [], anyOf: false, tags: [] });

  for (const p of ch.stageB) {
    def(p, { review: [], tags: [], pools: {}, segments: [], figures: [], questions: [], explanations: [], memos: [] });
    walk([p.segments, p.figures], (o) => {
      if (o.type === 'blank' || o.type === 'keyword') def(o, { mark: null, review: [] });
    });
    for (const q of p.questions) {
      def(q, { review: [] });
      if (q.type !== 'choice' && q.type !== 'multi_choice') continue;
      def(q, { negated: false });
      if (q.pool) {
        const pool = p.pools[q.pool];
        if (!pool) err(p.id, `設問 ${q.id} の pool "${q.pool}" がありません`);
        else if (!q.options) q.options = structuredClone(pool);
        else {
          const same = Object.keys(pool).length === Object.keys(q.options).length &&
            Object.entries(pool).every(([k, v]) => q.options[k] === v);
          if (!same) err(p.id, `設問 ${q.id} の options と pool が不一致です`);
        }
      }
    }
  }

  for (const p of ch.stageC) {
    def(p, { review: [], tags: [] });
    for (const c of p.choices ?? []) {
      def(c, { review: [] });
      if (p.type !== 'error_correction') continue;
      def(c, { correct: false, note: null, errors: [] });
      for (const e of c.errors) def(e, { inferred: false });
    }
    if (['matching', 'cloze_combo', 'choice'].includes(p.type)) def(p, { explanations: {} });
  }

  for (const n of Object.values(ch.notes)) def(n, { review: [], badges: [], relatedIds: [], alias: null, flow: null, trap: null });
  for (const d of ch.dummyNotes) def(d, { review: [], relatedIds: [] });
  for (const t of ch.trapSets) {
    def(t, { review: [], prompts: [] });
    for (const q of t.prompts) def(q, { review: [], examTags: [], relatedIds: [] });
  }
}

// ---------- 組合せ問題の照合 ----------
function checkMarks(p) {
  if (!p.markOptions) return;
  const option = p.markOptions[p.correctMark - 1];
  if (option === undefined) {
    if (!lacksAnswer(p)) err(p.id, `correctMark（${p.correctMark}）が markOptions の範囲外です`);
    return;
  }
  const blanks = new Map();
  walk(p.segments ?? [], (o) => { if (o.type === 'blank') blanks.set(o.id, o); });
  const keys = p.type === 'matching' ? (p.items ?? []).map((i) => i.key) : [...blanks.keys()];
  const toMap = (v) => {
    if (isObj(v)) return v;
    if (Array.isArray(v) && v.length === keys.length && v.every((x) => typeof x === 'string'))
      return Object.fromEntries(keys.map((k, i) => [k, v[i]]));
    return null;
  };
  const got = toMap(option);
  const want = p.type === 'matching' ? toMap(p.answer) : Object.fromEntries([...blanks].map(([k, b]) => [k, b.answer]));
  if (!got || !want || !keys.length || keys.some((k) => got[k] === undefined || want[k] == null)) {
    warn(p.id, 'markOptions と正解を自動照合できない形式です。目で確認してください');
    return;
  }
  const canon = (x) => (p.targets ?? []).find((t) => t.label === x)?.key ?? x;
  const ok = keys.every((k) => p.type === 'matching'
    ? canon(got[k]) === canon(want[k])
    : got[k] === want[k] || got[k] === blanks.get(k).answerKey);
  if (!ok) err(p.id, `markOptions[${p.correctMark - 1}] が正解と一致しません（読み取りミスの疑い）`);
}

// ---------- 章内の意味検証 ----------
function checkChapter(ch) {
  const idRules = { stageA: /_A_\d+_\d{2}$/, stageB: /_B_\d{2}$/, stageC: /_C_\d+_\w+$/ };
  for (const [stage, re] of Object.entries(idRules)) {
    for (const p of ch[stage]) {
      if (!p.id.startsWith(`${ch.chapterId}_`) || !re.test(p.id)) err(p.id, 'ID規則に合っていません');
    }
  }
  for (const q of ch.stageA) {
    if (typeof q.question !== 'string') err(q.id, 'question がありません');
    if (typeof q.answer !== 'string' && !lacksAnswer(q)) err(q.id, 'answer がありません');
  }

  for (const p of ch.stageB) {
    const answers = new Map();
    walk([p.segments, p.figures], (o) => {
      if (o.type !== 'blank') return;
      const at = `${p.id} 空欄${o.id}`;
      if (typeof o.answer !== 'string' && !(o.answer === null && lacksAnswer(o) || lacksAnswer(p)))
        err(at, 'answer は文字列にしてください');
      if (answers.has(o.id) && answers.get(o.id) !== o.answer) err(at, '同じ id に異なる answer があります');
      answers.set(o.id, o.answer);
      if (o.kind === 'choice' && o.pool && o.answer !== null) {
        const pool = p.pools[o.pool];
        const keys = o.answerKeys ?? (o.answerKey ? [o.answerKey] : []);
        if (!pool) err(at, `pool "${o.pool}" がありません`);
        else if (!keys.length || keys.some((k) => !(k in pool))) err(at, 'answerKey が pool にありません');
        else if (!keys.some((k) => pool[k] === o.answer)) err(at, 'answer が pool の語句と一致しません');
      }
    });
    for (const q of p.questions) {
      if (q.options) for (const k of q.answerKeys ?? []) {
        if (!(k in q.options)) err(p.id, `設問 ${q.id} の answerKeys "${k}" が選択肢にありません`);
      }
    }
    for (const f of p.figures) {
      if (!['matrix', 'pyramid', 'chain', 'unsupported', 'image'].includes(f.type)) err(p.id, `未対応の図の型: ${f.type}`);
      if (f.type === 'image' && typeof f.src !== 'string') err(p.id, 'image 型の図には src が必要です');
      if (f.type !== 'matrix') continue;
      const width = f.headers?.length ?? f.rows?.[0]?.length;
      if (!f.rows?.every((r) => Array.isArray(r) && r.length === width)) err(p.id, 'matrix の列数が揃っていません');
    }
  }

  for (const p of ch.stageC) {
    if (p.type === 'error_correction') {
      for (const c of p.choices ?? []) {
        for (const e of c.errors) {
          if (!e.span || !c.text?.includes(e.span)) err(p.id, `選択肢${c.n} の span "${e.span}" が text にありません`);
        }
      }
      const picked = p.choices?.find((c) => c.n === p.correctChoice);
      if (!picked) { if (!lacksAnswer(p)) err(p.id, 'correctChoice が choices にありません'); }
      else if (picked.correct !== (p.ask === 'correct')) warn(p.id, 'ask / correctChoice / correct の組合せを確認してください');
    }
    if (p.type === 'matching' || p.type === 'cloze_combo') checkMarks(p);
  }
}

// ---------- 全章横断チェックと要確認リスト ----------
function checkAll(chapters) {
  const ids = new Set();
  const noteKeys = new Set();
  const unique = (set, id) => { if (set.has(id)) err(id, 'ID が重複しています'); set.add(id); };
  for (const ch of chapters) {
    for (const p of [...ch.stageA, ...ch.stageB, ...ch.stageC]) unique(ids, p.id);
    for (const key of Object.keys(ch.notes)) unique(noteKeys, key);
    const trapIds = new Set();
    for (const t of ch.trapSets) unique(trapIds, t.id);
  }
  for (const ch of chapters) {
    walk(ch, (o, at) => {
      for (const id of o.relatedIds ?? []) if (!ids.has(id)) err(`${ch.chapterId}${at}`, `relatedIds "${id}" が実在しません`);
      if (o.forId && !ids.has(o.forId)) err(`${ch.chapterId}${at}`, `forId "${o.forId}" が実在しません`);
      const flagged = (o.review ?? []).filter((r) => FLAGS.includes(r.code));
      if (o.uncertain === undefined && !flagged.length) return;
      const [, key, i] = at.match(/^\.(\w+)(?:\[(\d+)\]|\.(\w+))?/) ?? [];
      const top = i !== undefined ? ch[key][i] : null;
      const notes = flagged.map((r) => `${r.code}: ${r.note ?? ''}`);
      if (o.uncertain !== undefined) notes.push(`uncertain: ${JSON.stringify(o.uncertain)}`);
      reviewList.push(`${top?.id ?? ch.chapterId} (${at}) ${notes.join(' / ')}`);
    });
  }
}


// ---------- 2027直前予想（data-src/forecast-2027.json → src/data/forecast-2027.json） ----------
const FORECAST_SRC = 'data-src/forecast-2027.json';
const FORECAST_OUT = 'src/data/forecast-2027.json';
const FORECAST_MAX = 45; // 1テーマの A+B+C がこれを超えたら警告
let pendingForecast = null;

function buildForecast(chapters, checkOnly) {
  if (!fs.existsSync(FORECAST_SRC)) { err(FORECAST_SRC, 'ファイルがありません'); return; }
  let src;
  try { src = JSON.parse(fs.readFileSync(FORECAST_SRC, 'utf8')); } catch (e) { err(FORECAST_SRC, `JSONを読めません（${e.message}）`); return; }
  if (!Array.isArray(src.themes) || !Array.isArray(src.groups) || !isObj(src.videos)) { err(FORECAST_SRC, 'groups / themes / videos の形が不正です'); return; }

  const STAGE_KEY = { A: 'stageA', B: 'stageB', C: 'stageC' };
  const norm = (s) => String(s ?? '').replace(/[\s　]/g, '');
  const chOrder = new Map(chapters.map((c, i) => [c.chapterId, i]));
  const allIds = new Map(); // id → stage
  const tagsIn = new Map(); // tag → Set(chapterId)
  const trapIds = new Set();
  const noteIds = new Set();
  for (const ch of chapters) {
    for (const s of Object.keys(STAGE_KEY)) for (const it of ch[STAGE_KEY[s]]) {
      allIds.set(it.id, s);
      for (const t of it.tags ?? []) { if (!tagsIn.has(t)) tagsIn.set(t, new Set()); tagsIn.get(t).add(ch.chapterId); }
    }
    for (const t of ch.trapSets ?? []) trapIds.add(t.id);
    for (const k of Object.keys(ch.notes ?? {})) noteIds.add(k);
  }
  const idExists = (kind, id) => (kind === 'T' ? trapIds.has(id) : kind === 'notes' ? noteIds.has(id) : allIds.get(id) === kind);

  const groupIds = new Set(src.groups.map((g) => g.id));
  const caseIds = new Set();
  const themeIds = new Set();
  const nos = new Set();
  const report = [];
  const themes = [];

  for (const th of src.themes) {
    const at = `forecast:${th.id}`;
    if (!th.id || themeIds.has(th.id)) err(at, 'テーマID が無い、または重複しています');
    themeIds.add(th.id);
    if (!Number.isInteger(th.no) || nos.has(th.no)) err(at, 'no が整数でない、または重複しています');
    nos.add(th.no);
    if (!groupIds.has(th.group)) err(at, `group "${th.group}" が groups にありません`);
    for (const k of ['title', 'newsHook']) if (typeof th[k] !== 'string' || !th[k]) err(at, `${k} がありません`);
    if (!Array.isArray(th.checkPoints) || th.checkPoints.length < 2 || th.checkPoints.length > 4) warn(at, 'checkPoints は2〜4項目にしてください');
    for (const [i, p] of (Array.isArray(th.checkPoints) ? th.checkPoints : []).entries()) {
      const okShape = typeof p === 'string' ? !!p : isObj(p) && typeof p.point === 'string' && !!p.point && (p.hint === undefined || typeof p.hint === 'string');
      if (!okShape) err(at, `checkPoints[${i}] は文字列か { point, hint } にしてください`);
    }
    for (const v of th.videos ?? []) {
      if (!(v.ref in src.videos)) err(at, `videos.ref "${v.ref}" が動画マスターにありません`);
      if (!Number.isFinite(v.startSec)) err(at, `videos "${v.ref}" の startSec が数値ではありません`);
    }

    const m = th.match ?? {};
    const allowed = new Set(m.chapterIds ?? chapters.map((c) => c.chapterId));
    for (const c of m.chapterIds ?? []) if (!chOrder.has(c)) err(at, `match.chapterIds "${c}" が実在しません`);
    const tagSet = new Set(m.tags ?? []);
    for (const t of tagSet) {
      if (!tagsIn.has(t)) err(at, `match.tags "${t}" が全章のどのタグにも出てきません`);
      else if (![...tagsIn.get(t)].some((c) => allowed.has(c))) warn(at, `match.tags "${t}" は対象章（chapterIds）には出てきません`);
    }
    const secMap = new Map(); // chapterId → Set(sectionTitle)
    for (const sc of m.sections ?? []) {
      if (!allowed.has(sc.chapterId)) err(at, `match.sections の章 "${sc.chapterId}" が chapterIds にありません`);
      secMap.set(sc.chapterId, new Set(sc.sectionTitles ?? []));
      const ch = chapters.find((c) => c.chapterId === sc.chapterId);
      const have = new Set([...(ch?.stageA ?? []), ...(ch?.stageC ?? [])].map((x) => x.sectionTitle));
      for (const t of sc.sectionTitles ?? []) if (!have.has(t)) err(at, `match.sections "${t}" が ${sc.chapterId} の節にありません`);
    }
    const kws = (m.keywords ?? []).map(norm).filter(Boolean);
    const hasKw = (text) => kws.some((k) => norm(text).includes(k));

    const picked = { A: [], B: [], C: [] };
    for (const ch of chapters) {
      if (!allowed.has(ch.chapterId)) continue;
      for (const s of Object.keys(STAGE_KEY)) {
        for (const it of ch[STAGE_KEY[s]]) {
          const hit = (it.tags ?? []).some((t) => tagSet.has(t))
            || (secMap.get(ch.chapterId)?.has(it.sectionTitle) ?? false)
            || (s === 'A' && hasKw(it.answer))
            || (s === 'B' && hasKw(it.title));
          if (hit) picked[s].push(it.id);
        }
      }
    }
    const final = {};
    for (const s of ['A', 'B', 'C', 'T', 'notes']) {
      for (const [list, name] of [[th.includeIds?.[s], 'includeIds'], [th.excludeIds?.[s], 'excludeIds']]) {
        for (const id of list ?? []) if (!idExists(s, id)) err(at, `${name}.${s} "${id}" が実在しません`);
      }
    }
    const orderOf = (id) => { const r = lookup.get(id); return r ? chOrder.get(r.chapterId) * 1e6 + r.idx : 1e12; };
    const lookup = new Map();
    for (const ch of chapters) {
      for (const s of Object.keys(STAGE_KEY)) ch[STAGE_KEY[s]].forEach((it, idx) => lookup.set(it.id, { chapterId: ch.chapterId, idx }));
      (ch.trapSets ?? []).forEach((t, idx) => lookup.set(t.id, { chapterId: ch.chapterId, idx }));
      Object.keys(ch.notes ?? {}).forEach((k, idx) => lookup.set(`note:${k}`, { chapterId: ch.chapterId, idx }));
    }
    for (const s of ['A', 'B', 'C']) {
      const ex = new Set(th.excludeIds?.[s] ?? []);
      final[s] = [...new Set([...picked[s], ...(th.includeIds?.[s] ?? [])])].filter((id) => !ex.has(id)).sort((a, b) => orderOf(a) - orderOf(b));
    }
    const idSet = new Set([...final.A, ...final.B, ...final.C]);
    const trapList = [];
    const noteList = [];
    for (const ch of chapters) {
      for (const t of ch.trapSets ?? []) {
        const rel = (t.prompts ?? []).some((p) => (p.relatedIds ?? []).some((id) => idSet.has(id)));
        const kw = allowed.has(ch.chapterId) && (t.items ?? []).some(hasKw);
        if (rel || kw) trapList.push(t.id);
      }
      for (const n of Object.values(ch.notes ?? {})) {
        const rel = (n.relatedIds ?? []).some((id) => idSet.has(id));
        const kw = allowed.has(ch.chapterId) && hasKw(n.title);
        if (rel || kw) noteList.push(n.id);
      }
    }
    for (const [s, list] of [['T', trapList], ['notes', noteList]]) {
      const ex = new Set(th.excludeIds?.[s] ?? []);
      final[s] = [...new Set([...list, ...(th.includeIds?.[s] ?? [])])].filter((id) => !ex.has(id));
    }
    final.T.sort((a, b) => orderOf(a) - orderOf(b));
    final.notes.sort((a, b) => orderOf(`note:${a}`) - orderOf(`note:${b}`));
    const noteOwner = new Map();
    for (const ch of chapters) for (const k of Object.keys(ch.notes ?? {})) noteOwner.set(k, ch.chapterId);
    final.notes = final.notes.map((noteId) => ({ chapterId: noteOwner.get(noteId), noteId }));

    // ---- 時事ケース ----
    for (const c of th.cases ?? []) checkCase(c, th, at);

    const abc = final.A.length + final.B.length + final.C.length;
    if (abc === 0) warn(at, 'A+B+C が0件です（match を見直してください）');
    else if (abc > FORECAST_MAX) warn(at, `A+B+C が${abc}件で${FORECAST_MAX}件を超えています。STAGE B：${final.B.map((id) => `${id}「${lookupTitle(id)}」`).join('、')}`);
    const dupA = new Map();
    for (const id of final.A) {
      const a = chapters.flatMap((c) => c.stageA).find((x) => x.id === id);
      const k = norm(a.answer);
      dupA.set(k, [...(dupA.get(k) ?? []), id]);
    }
    for (const [k, ids] of dupA) if (ids.length > 1) warn(at, `STAGE A の answer「${k}」が複数章で重複しています（${ids.join('、')}）`);

    const trapPrompts = final.T.reduce((n, id) => n + (chapters.flatMap((c) => c.trapSets ?? []).find((t) => t.id === id)?.prompts.length ?? 0), 0);
    report.push(`${String(th.no).padStart(2, '0')} ${th.id.padEnd(18)} A:${String(final.A.length).padStart(2)} B:${String(final.B.length).padStart(2)} C:${String(final.C.length).padStart(2)} (計${String(abc).padStart(2)})  T:${final.T.length}セット/${trapPrompts}設問  notes:${final.notes.length}  時事:${(th.cases ?? []).length}`);

    const { match, includeIds, excludeIds, ...rest } = th;
    themes.push({ ...rest, items: final });
  }

  function lookupTitle(id) { for (const ch of chapters) { const p = ch.stageB.find((x) => x.id === id); if (p) return p.title; } return ''; }

  function checkCase(c, th, at0) {
    const at = `${at0}/${c?.id}`;
    if (typeof c?.id !== 'string' || !c.id.startsWith('jiji:')) { err(at0, `case.id "${c?.id}" は "jiji:" で始めてください`); return; }
    if (caseIds.has(c.id)) err(at, 'case.id が重複しています');
    caseIds.add(c.id);
    for (const k of ['tag', 'title']) if (typeof c[k] !== 'string' || !c[k]) err(at, `${k} がありません`);
    if (c.type === 'ox') {
      if (typeof c.q !== 'string') err(at, 'q がありません');
      if (typeof c.answer !== 'boolean') err(at, 'answer は true / false にしてください');
      if (typeof c.why !== 'string') err(at, 'why がありません');
      if (c.errSpan !== undefined && !c.q?.includes(c.errSpan)) err(at, `errSpan "${c.errSpan}" が q にありません`);
      if (c.errSpan !== undefined && !c.fixSpan) warn(at, 'errSpan があるのに fixSpan がありません');
    } else if (c.type === 'data_choice') {
      if (typeof c.prompt !== 'string') err(at, 'prompt がありません');
      if (c.table) {
        const w = c.table.headers?.length;
        if (!w || !c.table.rows?.every((r) => Array.isArray(r) && r.length === w)) err(at, 'table の列数が揃っていません');
      }
      const ns = (c.choices ?? []).map((x) => x.n);
      if (ns.length !== 4 || !ns.every((n, i) => n === i + 1)) err(at, 'choices は n=1〜4 の4択にしてください');
      if (!ns.includes(c.correct)) err(at, `correct ${c.correct} が choices[].n にありません`);
      for (const ch of c.choices ?? []) {
        if (ch.errSpan !== undefined && !ch.text?.includes(ch.errSpan)) err(at, `選択肢${ch.n} の errSpan "${ch.errSpan}" が text にありません`);
        // 正誤は correct（正解の選択肢番号）だけで決める。ok は任意の補助項目で、判定には使わない
        if (typeof ch.note !== 'string') err(at, `選択肢${ch.n} に note が必要です`);
        if (ch.ok !== undefined && ch.ok !== (ch.n === c.correct)) warn(at, `選択肢${ch.n} の ok が correct と食い違っています（判定は correct を使うので無視されます）`);
      }
    } else if (c.type === 'sort') {
      if (!Array.isArray(c.cols) || c.cols.length < 2 || c.cols.length > 3) err(at, 'cols は2〜3列にしてください');
      if (!Array.isArray(c.prompts) || !c.prompts.length) err(at, 'prompts がありません');
      for (const [i, p] of (c.prompts ?? []).entries()) if (!c.cols?.includes(p.ans)) err(at, `prompts[${i}].ans "${p.ans}" が cols にありません`);
    } else err(at, `type "${c.type}" は未対応です（ox / data_choice / sort）`);
    if (c.bridge) {
      for (const b of [].concat(c.bridge)) {
        if (!['A', 'B', 'C', 'T'].includes(b.stage)) err(at, `bridge.stage "${b.stage}" が不正です`);
        else if (b.id !== undefined && !idExists(b.stage, b.id)) err(at, `bridge.id "${b.id}" が実在しません（STAGE ${b.stage}）`);
        if (!b.label) err(at, 'bridge.label がありません');
      }
    }
  }

  if (src.themes.length !== 17) warn(FORECAST_SRC, `テーマが${src.themes.length}件です（仕様は17テーマ）`);
  console.log(`\n【2027直前予想 テーマ別件数】\n${report.join('\n')}`);
  const nCases = src.themes.reduce((n, t) => n + (t.cases ?? []).length, 0);
  console.log(`時事ケース合計 ${nCases} 問（動画マスター未確定（videoId=null）: ${Object.entries(src.videos).filter(([, v]) => !v.videoId).map(([k]) => k).join('、') || 'なし'}）`);
  if (!checkOnly) pendingForecast = { version: src.version, updatedAt: src.updatedAt, videos: src.videos, groups: src.groups, themes };
}

// ---------- 実行 ----------
const dirs = fs.existsSync(SRC)
  ? fs.readdirSync(SRC, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()
  : [];
if (!dirs.length) err(SRC, '章フォルダがありません');

const chapters = [];
for (const dir of dirs) {
  try {
    const ch = mergeChapter(dir);
    if (!validateShape(ch)) {
      for (const e of validateShape.errors) err(dir, `${e.instancePath || '/'} ${e.message}`);
      continue;
    }
    fillDefaults(ch);
    checkChapter(ch);
    chapters.push(ch);
  } catch (e) {
    err(dir, `想定外の形式です（${e.message}）`);
  }
}
try { checkAll(chapters); } catch (e) { err('全章チェック', e.message); }
try { buildForecast(chapters, CHECK_ONLY); } catch (e) { err('2027直前予想', e.message); }

const print = (title, list) => { if (list.length) console.log(`\n【${title}】${list.length}件\n- ${list.join('\n- ')}`); };
print('要確認リスト', reviewList);
print('警告', warnings);
print('エラー', errors);
if (errors.length) process.exit(1);

if (!CHECK_ONLY) {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const ch of chapters) fs.writeFileSync(path.join(OUT, `${ch.chapterId}.json`), JSON.stringify(ch, null, 2));
  fs.writeFileSync(REPORT, JSON.stringify({ warnings, reviewList }, null, 2));
  if (pendingForecast) fs.writeFileSync(FORECAST_OUT, JSON.stringify(pendingForecast, null, 2));
}
console.log(`\n検証OK: ${chapters.length}章${CHECK_ONLY ? '（検証のみ）' : ' を出力しました'}`);
