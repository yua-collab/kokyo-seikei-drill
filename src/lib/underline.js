// 設問・解説の「下線部(a)」「下線部」「下線部（語句）」を、問題データの中の対応する文章に引き当てる。
// どの章でも同じルールで動く（特定の問題IDや文言は一切書かない）。React・Vite に依存しない純関数。
//
// 引き当ての順番：
//   下線部(a)    → segments / figures の keyword で mark が一致するもの
//   下線部       → mark なしの keyword（1つに特定できるときだけ）
//   下線部（語句）→ keyword → 本文・表のセルの文字の中で、その語句が出てくる箇所（1か所に特定できるときだけ）
// 特定できないとき・データに文言が無いときは、引用を作らず status:'missing' と理由を返す（推測しない）。

import { trimBlankParens } from './segments.js';

const nfkc = (s) => String(s ?? '').normalize('NFKC');
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isSeg = (o) => isObj(o) && ['text', 'blank', 'keyword'].includes(o.type);
const SKIP_KEYS = new Set(['type', 'layout', 'src', 'id', 'key', 'review']);
const BLANK_TEXT = '（　）';
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
// 空欄IDを紙面の表記に（"5"→⑤。x1 のような印なし空欄は空白）
const blankLabel = (id) => {
  const t = String(id);
  if (/^\d+$/.test(t) && +t >= 1 && +t <= 20) return CIRC[+t - 1];
  return /^x\d+$/.test(t) ? '' : t;
};
// 印(mark)付きの空欄は、あとで見つけられるよう目印（S…E）を付けて文字にする
const MS = '\uE000', ME = '\uE001';
const blankText = (o) => (o.mark ? `${MS}${o.mark}|${o.id}${ME}` : BLANK_TEXT);
const clean = (str) => str.replace(new RegExp(`${MS}[^|]*\\|([^${ME}]*)${ME}`, 'g'), (_, id) => `（${blankLabel(id) || '　'}）`);

// segments 配列・文字列を、読める1本の文字列にする（空欄は答えを出さず（　）にする）
export function plainOf(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) {
    // 「（」＋空欄＋「）」は、画面と同じく括弧を外してから文字にする
    const segs = v.length && v.every(isSeg) ? trimBlankParens(v) : v;
    return segs.map(plainOf).join('');
  }
  if (isObj(v)) {
    if (v.type === 'blank') return blankText(v);
    if (v.type === 'text' || v.type === 'keyword') return String(v.value ?? v.content ?? '');
  }
  return '';
}

const walkAll = (v, fn) => {
  if (Array.isArray(v)) v.forEach((x) => walkAll(x, fn));
  else if (isObj(v)) { fn(v); Object.entries(v).forEach(([k, x]) => { if (!SKIP_KEYS.has(k)) walkAll(x, fn); }); }
};

// segments の配列（本文・表のセル・図の中のものも）をすべて集める
function segArrays(v, out = []) {
  if (Array.isArray(v)) {
    if (v.length && v.every(isSeg)) out.push(v);
    else v.forEach((x) => segArrays(x, out));
  } else if (isObj(v)) {
    if (isSeg(v)) out.push([v]);
    else Object.entries(v).forEach(([k, x]) => { if (!SKIP_KEYS.has(k)) segArrays(x, out); });
  }
  return out;
}
const segText = (s) => String(s.value ?? s.content ?? '');

// 問題の中の「下線部になりうる文言」（本文・表のセルの中も含む）。
//   印(mark)付きの keyword／空欄が続いているところは、1つの下線部としてつなげる
//   （(a) の下線が空欄をまたいで何個かの keyword に分かれているデータでも、1文として引用できるように）。
//   つなげたとき、空欄は答えを出さず「（⑤）」の形にする。
//   印なしの keyword は、1つずつ別のものとして数える。
export function keywordsOf(p) {
  const out = [];
  for (const arr of segArrays([p?.segments, p?.figures])) {
    const segs = trimBlankParens(arr);
    let run = null;
    const close = () => { if (run) { out.push({ mark: run.mark, text: run.text.trim(), onlyBlank: !run.hasText }); run = null; } };
    for (const s of segs) {
      const mark = s.mark == null || s.mark === '' ? null : String(s.mark);
      if (s.type === 'text') { close(); continue; }
      if (mark == null) {
        close();
        if (s.type === 'keyword' && segText(s)) out.push({ mark: null, text: segText(s), onlyBlank: false });
        continue;
      }
      if (run && run.mark !== mark) close();
      run ??= { mark, text: '', hasText: false };
      if (s.type === 'blank') run.text += `（${blankLabel(s.id) || '\u3000'}）`;
      else { run.text += segText(s); run.hasText = true; }
    }
    close();
  }
  return out;
}

// 語句さがし用の「文字の塊」：本文全体を1つ、表などのセルを1つずつ
function textUnits(p) {
  const units = [];
  if (Array.isArray(p?.segments) && p.segments.length) units.push(plainOf(p.segments));
  const visit = (v) => {
    if (typeof v === 'string') { units.push(v); return; }
    if (Array.isArray(v)) {
      if (v.length && v.every(isSeg)) units.push(plainOf(v));
      else v.forEach(visit);
      return;
    }
    if (isObj(v)) Object.entries(v).forEach(([k, x]) => { if (!SKIP_KEYS.has(k)) visit(x); });
  };
  visit(p?.figures);
  return units.filter(Boolean);
}

// 見つけた位置の前後の文言（1文＝「。」「改行」で区切る。長いときは前後を切って … を付ける）
function around(unit, idx, len) {
  let s = idx, e = idx + len;
  while (s > 0 && !/[。\n]/.test(unit[s - 1])) s--;
  while (e < unit.length && !/[。\n]/.test(unit[e])) e++;
  if (e < unit.length && unit[e] === '。') e++;
  let head = '', tail = '';
  if (e - s > 60) {
    // 前後30字までに切り詰める。単語の途中で切れないよう、近くの「、」の位置にそろえる
    let s2 = Math.max(s, idx - 30), e2 = Math.min(e, idx + len + 30);
    if (s2 > s) { const k = unit.slice(s2, idx).search(/[、，]/); if (k >= 0) s2 += k + 1; }
    if (e2 < e) { const k = unit.slice(idx + len, e2).lastIndexOf('、'); if (k >= 0) e2 = idx + len + k + 1; }
    head = s2 > s ? '…' : '';
    tail = e2 < e ? '…' : '';
    s = s2; e = e2;
  }
  return { pre: head + unit.slice(s, idx), focus: unit.slice(idx, idx + len), post: unit.slice(idx + len, e) + tail };
}

const uniqBy = (arr, key) => [...new Map(arr.map((x) => [key(x), x])).values()];
const whole = (text) => ({ pre: '', focus: text, post: '' });

// 下線部の参照1つぶんを引き当てる。kind: 'mark'（(a)）/ 'term'（（語句））/ 'bare'（下線部だけ）
function resolveRef(ref, p, kws, units) {
  const miss = (reason) => ({ ...ref, status: 'missing', quote: null, reason });
  if (ref.kind === 'bare') {
    const plainKw = uniqBy(kws.filter((k) => !k.mark), (k) => k.text);
    if (plainKw.length === 1) return { ...ref, status: 'ok', quote: whole(plainKw[0].text) };
    if (plainKw.length === 0) {
      const marked = uniqBy(kws, (k) => k.text);
      if (marked.length === 1) return { ...ref, status: 'ok', quote: whole(marked[0].text) };
      return miss('この問題に下線部のキーワードがデータにありません');
    }
    return miss(`印なしのキーワードが${plainKw.length}個あり、どれが下線部か特定できません`);
  }
  if (ref.kind === 'mark') {
    const t = nfkc(ref.token);
    const hit = kws.filter((k) => k.mark != null && !k.onlyBlank && nfkc(k.mark) === t);
    const d = uniqBy(hit, (k) => k.text);
    if (d.length === 1) return { ...ref, status: 'ok', quote: whole(d[0].text) };
    if (d.length > 1) return miss(`印(${ref.token})のキーワードが複数あり、特定できません`);
    // 印が空欄に付いている場合（空欄の答えは出さず「（⑤）」の形で、前後の文ごと引用する）
    const found = [];
    for (const u of units) {
      for (const m of u.matchAll(new RegExp(`${MS}([^|${ME}]*)\\|[^${ME}]*${ME}`, 'g'))) {
        if (nfkc(m[1]) === t) found.push({ u, i: m.index, len: m[0].length });
      }
    }
    const ctxs = uniqBy(found.map((f) => around(f.u, f.i, f.len)), (c) => c.pre + c.focus + c.post);
    if (ctxs.length === 1) return { ...ref, status: 'ok', quote: { pre: clean(ctxs[0].pre), focus: clean(ctxs[0].focus), post: clean(ctxs[0].post) } };
    if (ctxs.length > 1) return miss(`印(${ref.token})の空欄が複数あり、特定できません`);
    const labelRe = new RegExp(`下線部\\s*[（(]\\s*${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[）)]`);
    const inText = units.some((u) => labelRe.test(nfkc(clean(u))));
    return miss(inText
      ? `データ不足：表・本文の文字の中に「下線部(${ref.token})」と書かれているだけで、どこからどこまでが下線部か（keyword／mark）がデータにありません`
      : `データ不足：印(${ref.token})のキーワードが、この問題のデータにありません`);
  }
  // term：下線部（語句）
  const term = ref.token;
  const kw = uniqBy(kws.filter((k) => k.text.includes(term)), (k) => k.text);
  if (kw.length === 1) {
    const i = kw[0].text.indexOf(term);
    return { ...ref, status: 'ok', quote: { pre: kw[0].text.slice(0, i), focus: term, post: kw[0].text.slice(i + term.length) } };
  }
  const found = [];
  for (const u of units.map(clean)) {
    let i = u.indexOf(term);
    while (i >= 0) {
      const tagged = /^\s*[（(]\s*下線部/.test(u.slice(i + term.length, i + term.length + 8));
      found.push({ u, i, tagged });
      i = u.indexOf(term, i + term.length);
    }
  }
  const pool = found.some((f) => f.tagged) ? found.filter((f) => f.tagged) : found;
  const ctxs = uniqBy(pool.map((f) => ({ ...around(f.u, f.i, term.length) })), (c) => c.pre + c.focus + c.post);
  if (ctxs.length === 1) return { ...ref, status: 'ok', quote: ctxs[0] };
  return miss(ctxs.length ? `「${term}」が${ctxs.length}か所に出てきて、どれが下線部か特定できません` : `「${term}」が本文・表の中に見つかりません`);
}

// 文の中の「下線部…」をすべて取り出す（同じ表記は1つにまとめる）
export function findRefs(text) {
  const s = String(text ?? '');
  const refs = [];
  const re = /下線部/g;
  let m;
  while ((m = re.exec(s))) {
    let pos = m.index + 3;
    const rest = s.slice(pos);
    const one = /^\s*(?:[（(]\s*([^）)\s]{1,20}?)\s*[）)]|([①-⑳]))/.exec(rest);
    if (!one) { refs.push({ label: '下線部', kind: 'bare', token: '' }); continue; }
    const tok = one[1] ?? one[2];
    const isMark = /^[A-Za-zＡ-Ｚａ-ｚ0-9０-９ⅠⅡⅢⅣⅤ①-⑳]{1,2}$/.test(tok);
    if (!isMark) { refs.push({ label: `下線部（${tok}）`, kind: 'term', token: tok }); pos += one[0].length; re.lastIndex = pos; continue; }
    const marks = [tok];
    pos += one[0].length;
    // 「下線部(a)(b)」「下線部(a)と(b)」のような並び
    for (;;) {
      const nx = /^\s*(?:[・、,，]|と|および|及び)?\s*[（(]\s*([A-Za-zＡ-Ｚａ-ｚ])\s*[）)]/.exec(s.slice(pos));
      if (!nx) break;
      marks.push(nx[1]);
      pos += nx[0].length;
    }
    re.lastIndex = pos;
    for (const t of marks) refs.push({ label: `下線部(${nfkc(t)})`, kind: 'mark', token: t });
  }
  return uniqBy(refs, (r) => r.label);
}

// 設問（または解説）の文 → 引用つきの結果リスト
export function underlineRefs(text, p) {
  const refs = findRefs(text);
  if (!refs.length) return [];
  const kws = keywordsOf(p);
  const units = textUnits(p);
  return refs.map((r) => resolveRef(r, p, kws, units));
}
