import { createContext, useContext } from 'react';

// 画面遷移・知識シート・ジャンプ・タグ・ひっかけ対比を、どの画面からでも呼べるようにする
export const NavCtx = createContext(null);
export const useNav = () => useContext(NavCtx);
