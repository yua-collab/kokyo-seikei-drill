import { useRef } from 'react';

export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
// 空欄IDを紙面の表記に戻す（"1"→①、"x1"→空白）
export const lab = (id) => {
  const s = String(id);
  if (/^\d+$/.test(s) && +s >= 1 && +s <= 20) return CIRC[+s - 1];
  return /^x\d+$/.test(s) ? '' : s;
};
export const circ = (n) => (n >= 1 && n <= 20 ? CIRC[n - 1] : String(n));

// pool は {ア:"語句"} でも ["語句"] でも受け付ける
export const poolVals = (pool) => (Array.isArray(pool) ? pool : isObj(pool) ? Object.values(pool) : []);
export const getPool = (pools, name) => {
  if (!pools || name == null) return undefined;
  if (Array.isArray(pools)) return pools[Number(String(name).replace(/\D/g, '')) - 1];
  return pools[name];
};

// 語群チップは最大4個：正解＋他の候補（元の並び順を保つ）
export function pickChoices(values, answer, n = 4) {
  const uniq = [...new Set(values)];
  if (!uniq.includes(answer)) uniq.push(answer);
  if (uniq.length <= n) return uniq;
  const others = uniq.filter((v) => v !== answer).slice(0, n - 1);
  return uniq.filter((v) => v === answer || others.includes(v));
}

// noteRef / terms から知識シートを引く
export function noteIdsFor(o, notes) {
  if (!o || !notes) return [];
  const terms = Array.isArray(o.terms) ? o.terms : o.terms ? [o.terms] : [];
  const out = [];
  for (const r of [o.noteRef, ...terms].filter(Boolean)) {
    if (notes[r]) out.push(r);
    else {
      const k = Object.keys(notes).find((x) => notes[x].title?.includes(r));
      if (k) out.push(k);
    }
  }
  return [...new Set(out)];
}

// タップ＝onTap、長押し（0.5秒）＝onLong。スクロール中の指の動きは無視する
export function useLongPress(onTap, onLong, ms = 500) {
  const timer = useRef(null);
  const fired = useRef(false);
  const moved = useRef(false);
  const pos = useRef([0, 0]);
  const clear = () => clearTimeout(timer.current);
  return {
    onPointerDown: (e) => {
      fired.current = false;
      moved.current = false;
      pos.current = [e.clientX, e.clientY];
      clear();
      timer.current = setTimeout(() => {
        fired.current = true;
        navigator.vibrate?.(25);
        onLong?.();
      }, ms);
    },
    onPointerMove: (e) => {
      if (!moved.current && Math.hypot(e.clientX - pos.current[0], e.clientY - pos.current[1]) > 10) {
        moved.current = true;
        clear();
      }
    },
    onPointerUp: () => {
      clear();
      if (!fired.current && !moved.current) onTap?.();
    },
    onPointerLeave: clear,
    onPointerCancel: clear,
    onKeyDown: (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap?.(); }
    },
    onContextMenu: (e) => e.preventDefault(),
  };
}
