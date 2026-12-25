'use client';

import { create } from 'zustand';
import type { ChainKey } from '@bidv/shared';

interface ChainState {
  selected: ChainKey | null;
  setSelected: (chain: ChainKey) => void;
}

export const useChainStore = create<ChainState>((set) => ({
  selected: null,
  setSelected: (chain) => set({ selected: chain }),
}));
