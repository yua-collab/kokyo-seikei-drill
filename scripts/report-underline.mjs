// 下線部の引用の確認レポート（どの章でも使える）。
//   node scripts/report-underline.mjs          … 全章を調べて、引用できたもの／できなかったもの（データ不足）を一覧にする
//   node scripts/report-underline.mjs --strict … 引用できないものが1つでもあれば終了コード1にする
// 先に `npm run build-data` を実行して src/data/chapters/*.json を作っておくこと。
import fs from 'node:fs';
import path from 'node:path';
import { underlineRefs } from '../src/lib/underline.js';

const DIR = 'src/data/chapters';
if (!fs.existsSync(DIR)) { console.error(`${DIR} がありません。先に npm run build-data を実行してください。`); process.exit(2); }

let total = 0, ok = 0;
const missing = [];
const show = (q) => (q.pre ?? '') + (q.focus ?? '') + (q.post ?? '');
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json')).sort()) {
  const ch = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  const items = [];
  for (const p of ch.stageB ?? []) {
    for (const q of p.questions ?? []) items.push({ p, where: `${p.id} ${q.id}`, text: q.prompt });
    for (const e of [...(p.explanations ?? []), ...(p.memos ?? [])]) items.push({ p, where: `${p.id} 解説(ref=${e.ref ?? '-'})`, text: e.text });
  }
  for (const p of ch.stageC ?? []) items.push({ p, where: `${p.id} 本文`, text: p.prompt });
  for (const { p, where, text } of items) {
    for (const r of underlineRefs(text, p)) {
      total++;
      if (r.status === 'ok') { ok++; console.log(`OK       ${where}  ${r.label}：「${show(r.quote)}」`); }
      else { missing.push(`${where}  ${r.label}：${r.reason}`); console.log(`MISSING  ${where}  ${r.label}`); }
    }
  }
}
console.log(`\n下線部の参照 ${total}か所 → 引用できた ${ok}／引用できない ${missing.length}`);
if (missing.length) { console.log('\n引用できなかったもの（推測では作りません）：'); missing.forEach((m) => console.log(`- ${m}`)); }
if (missing.length && process.argv.includes('--strict')) process.exit(1);
