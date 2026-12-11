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
}
console.log(`\n検証OK: ${chapters.length}章${CHECK_ONLY ? '（検証のみ）' : ' を出力しました'}`);
