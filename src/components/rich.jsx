import { createContext, useContext, useMemo } from 'react';
import { Lightbulb } from 'lucide-react';
import { useNav } from '../lib/nav.js';
import { noteIdsForText } from '../lib/data.js';
import { splitLines, trimBlankParens } from '../lib/segments.js';

// 本文・表のセル（文字列 or segments 配列）を描画する。空欄の見た目は renderBlank で差し替える
export const RichCtx = createContext({ renderBlank: () => null, notes: {}, ch: null, ownerId: null });
export const useRich = () => useContext(RichCtx);

const segValue = (s) => String(s.value ?? s.content ?? '');
const markOf = (s) => (s.mark == null || s.mark === '' ? null : String(s.mark));

// 描画の前の下ごしらえ（結果は配列ごとに覚えておく）
//   trim   … 空欄の直前の「（」と直後の「）」を表示しない（データは変えない）
//   breaks … 「。」のあとで行を分ける（本文・問題文だけ。表のセルでは使わない）
// 戻り値：行の配列。各行は「かたまり」の配列。かたまり＝同じ下線部の印(mark)が続く部分（印なしは1つずつ）
const cache = new WeakMap();
function prepare(v, trim, breaks) {
  const k = `${trim ? 1 : 0}${breaks ? 1 : 0}`;
  let m = cache.get(v);
  if (!m) { m = {}; cache.set(v, m); }
  if (m[k]) return m[k];
  let segs = trim ? trimBlankParens(v) : v;
  segs = segs.filter((s) => s && (s.type !== 'text' && s.type !== 'keyword' ? true : segValue(s) !== ''));
  const lines = breaks ? splitLines(segs) : [segs];
  // 下線部（印あり）は、行をまたいでも「ひとつづき」として数える。(a) の印は最初のかたまりにだけ付ける
  let runId = 0;
  let prevMark = null;
  const out = lines.map((line) => {
    const chunks = [];
    for (const s of line) {
      const mark = s.type === 'text' ? null : markOf(s);
      if (mark == null || mark !== prevMark) runId++;
      const first = mark != null && mark !== prevMark;
      prevMark = mark;
      const last = chunks.at(-1);
      if (mark != null && last && last.mark === mark && last.runId === runId) last.segs.push(s);
      else chunks.push({ mark, runId, first, segs: [s] });
    }
    return chunks;
  });
  m[k] = out;
  return out;
}

function Piece({ s, i }) {
  const { renderBlank, notes, ch, ownerId } = useRich();
  const { openNote } = useNav();
  if (s.type === 'text') return <span key={i} className="whitespace-pre-wrap">{segValue(s)}</span>;
  if (s.type === 'blank') return <span key={i}>{renderBlank(s)}</span>;
  if (s.type !== 'keyword') return null;
  const text = segValue(s);
  if (markOf(s)) return <span key={i}>{text}</span>; // 下線部の中の語句（かたまり側で強調する）
  const ids = noteIdsForText(text, ch, ownerId);
  if (!ids.length) return <span key={i} className="border-b-2 border-dashed border-slate-300 font-bold text-slate-900">{text}</span>;
  return (
    <button key={i} type="button" onClick={() => openNote(notes[ids[0]])} aria-label={`${text}：知識シートを開く`}
      className="inline-flex items-center gap-0.5 rounded border-b-2 border-dashed border-amber-400 px-1 font-bold text-slate-900 transition-colors active:bg-amber-50">
      {text}<Lightbulb className="inline h-3.5 w-3.5 text-amber-500" />
    </button>
  );
}

// 下線部(a)(b)(c)：つづく印つきの語句・空欄を1つの琥珀色の帯にまとめ、(a) の印は帯のはじめに1つだけ付ける。
// 印と最初の文字・空欄は折り返しで離れないようにする。〔A〕のような記号（印の文字が本文にそのまま書かれているもの）は、印を重ねて出さない
function Underlined({ chunk }) {
  const { mark, first, segs } = chunk;
  const firstText = segs.find((s) => s.type !== 'blank');
  const own = segs.some((s) => s.type !== 'blank' && segValue(s).includes(`〔${mark}〕`));
  const badge = first && !own ? `(${mark})` : null;
  // 印にくっつける先頭：先頭が空欄ならその空欄、文字なら最初の2文字
  const head = segs[0];
  const headIsText = head.type !== 'blank';
  const headChars = headIsText ? [...segValue(head)] : [];
  const lead = headIsText
    ? <span>{headChars.slice(0, 2).join('')}</span>
    : <Piece s={head} i="h" />;
  const rest = headIsText
    ? [{ ...head, value: headChars.slice(2).join(''), content: undefined }, ...segs.slice(1)]
    : segs.slice(1);
  void firstText;
  return (
    <span data-underline-mark={mark} className="mx-0.5 rounded-md bg-amber-100 px-1 py-0.5 font-bold text-amber-900 [box-decoration-break:clone]">
      <span className="whitespace-nowrap">
        {badge && <span className="mr-0.5 align-baseline text-[10px] font-extrabold text-amber-700">{badge}</span>}
        {lead}
      </span>
      {rest.map((s, i) => (s.type !== 'blank' && segValue(s) === '' ? null : <Piece key={i} s={s} i={i} />))}
    </span>
  );
}

function Chunk({ chunk }) {
  if (chunk.mark != null) return <Underlined chunk={chunk} />;
  return <>{chunk.segs.map((s, i) => <Piece key={i} s={s} i={i} />)}</>;
}

export function Rich({ v, trim = false, breaks = false }) {
  const lines = useMemo(() => (Array.isArray(v) ? prepare(v, trim, breaks) : null), [v, trim, breaks]);
  if (v == null) return null;
  if (typeof v === 'string') return <span className="whitespace-pre-line">{v}</span>;
  if (!lines) return null;
  if (!breaks) return <>{lines[0]?.map((c, i) => <Chunk key={i} chunk={c} />)}</>;
  return (
    <>
      {lines.map((chunks, li) => (
        <span key={li} className={li ? 'mt-1.5 block' : 'block'}>
          {chunks.map((c, i) => <Chunk key={i} chunk={c} />)}
        </span>
      ))}
    </>
  );
}
