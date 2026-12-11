// 本文（segments）の表示用の下ごしらえ。React に依存しない純関数（underline.js からも使う）。
//   trimBlankParens … 空欄の直前の「（」と直後の「）」を外す（データは変えず、表示だけ）
//   splitLines      … 「。」のあとで行を分ける（「」『』（）の中の「。」では分けない）
//   sentencesOf     … 文字列を1文ずつに分ける
// どれも章・問題に依存しない一般のルールで動く。

const OPENERS = '「『（(［[〔【';
const CLOSERS = '」』）)］]〕】';
const isTextual = (s) => s && (s.type === 'text' || s.type === 'keyword');
const valueOf = (s) => String(s.value ?? s.content ?? '');

// ---- 空欄の前後の（ ）を外す ----
// 「（」＋空欄＋「）」の形（直前の文字が「（」、直後の文字が「）」）のときだけ、両方を外す。
// 片方しか無いとき（文の途中で閉じる括弧など）は触らない。空欄そのもの（オブジェクト）は同じまま返す。
export function trimBlankParens(segs) {
  if (!Array.isArray(segs)) return segs;
  const cut = segs.map(() => ({ head: false, tail: false }));
  segs.forEach((s, i) => {
    if (s?.type !== 'blank') return;
    const prev = segs[i - 1];
    const next = segs[i + 1];
    if (!isTextual(prev) || !isTextual(next)) return;
    if (/[（(]\s*$/.test(valueOf(prev)) && /^\s*[）)]/.test(valueOf(next))) {
      cut[i - 1].tail = true;
      cut[i + 1].head = true;
    }
  });
  const out = [];
  segs.forEach((s, i) => {
    if (!cut[i].head && !cut[i].tail) { out.push(s); return; }
    let v = valueOf(s);
    if (cut[i].tail) v = v.replace(/[（(]\s*$/, '');
    if (cut[i].head) v = v.replace(/^\s*[）)]/, '');
    if (v !== '') out.push({ ...s, value: v, content: undefined });
  });
  return out;
}

// ---- 文の区切り ----
// 状態（括弧の深さ・「。」の直後か）を持ちながら文字を1つずつ見る。
// 「。」のあとに閉じ括弧が続くときは、閉じ括弧まで含めて1文にする。括弧の中の「。」では区切らない。
export function createSplitter() {
  const st = { depth: 0, pending: false };
  return {
    // 次の文字の前で区切るか（true なら、その文字は次の行の先頭）
    breakBefore(ch) {
      if (!st.pending) return false;
      if (CLOSERS.includes(ch)) return false; // 閉じ括弧は前の文に付ける
      st.pending = false;
      return st.depth === 0;
    },
    feed(ch) {
      if (OPENERS.includes(ch)) st.depth++;
      else if (CLOSERS.includes(ch)) st.depth = Math.max(0, st.depth - 1);
      else if (ch === '。') st.pending = true;
    },
    // 空欄などの「文字ではない」ものの前
    breakBeforeNonText() { return this.breakBefore('\u0000'); },
    reset() { st.depth = 0; st.pending = false; },
  };
}

// 文字列 → 1文ずつの配列（改行は文の区切り。空の行は捨てる）
export function sentencesOf(text) {
  const out = [];
  for (const para of String(text ?? '').split(/\n+/)) {
    if (!para.trim()) continue;
    const sp = createSplitter();
    let cur = '';
    for (const ch of para) {
      if (sp.breakBefore(ch)) { if (cur.trim()) out.push(cur); cur = ''; }
      cur += ch;
      sp.feed(ch);
    }
    if (cur.trim()) out.push(cur);
  }
  return out;
}

// ---- segments を行ごとに分ける ----
// 戻り値：[[seg, seg, …], [seg, …]]（1行＝1文）。text / keyword は途中で分けることがある（元の属性は引き継ぐ）。
// 空欄（blank）は分けない。「。」で終わる文の直後に空欄が来ても、「。」のところで区切る。
// 本文の改行（\n）も区切りにする。
export function splitLines(segs) {
  const lines = [[]];
  const sp = createSplitter();
  const pushLine = () => { if (lines.at(-1).length) lines.push([]); };
  for (const s of segs) {
    if (!isTextual(s)) {
      if (sp.breakBeforeNonText()) pushLine();
      lines.at(-1).push(s);
      continue;
    }
    const v = valueOf(s);
    let buf = '';
    const flush = () => { if (buf !== '') { lines.at(-1).push({ ...s, value: buf, content: undefined }); buf = ''; } };
    for (const ch of v) {
      if (ch === '\n') { flush(); pushLine(); sp.reset(); continue; }
      if (sp.breakBefore(ch)) { flush(); pushLine(); }
      buf += ch;
      sp.feed(ch);
    }
    flush();
  }
  return lines.filter((l) => l.length && !l.every((s) => isTextual(s) && valueOf(s).trim() === ''));
}
