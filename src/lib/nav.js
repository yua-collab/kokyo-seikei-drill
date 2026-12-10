import { createContext, useContext } from 'react';

// 画面遷移・知識シート・タグ移動を、どの画面からでも呼べるようにする
export const NavCtx = createContext(null);
export const useNav = () => useContext(NavCtx);
