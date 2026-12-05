/**
 * The search conversation on Discover: what was said, the results the user
 * saw (in order), and the listing they selected. Kept in memory only, so a
 * new app start begins a new conversation. The search criteria themselves
 * live in the listing search store, shared with the full search screen.
 */
import { create } from 'zustand';

import type { PreferenceField } from '@/features/discover/presentation';
import type { YieldAssumptions } from '@/features/listings/rentEvidence';

import type { ClarifyTopic, CriteriaPatch } from './plan';

export type InputMethod = 'voice' | 'text' | 'choice';
/** Who read the request: the AI assistant on the server, or the rules on this device. */
export type Interpreter = 'ai' | 'device';

export type AssistantCard =
  | { readonly kind: 'rent'; readonly listingId: string; readonly position?: number }
  | { readonly kind: 'compare'; readonly items: readonly { readonly listingId: string; readonly position?: number }[] };

export interface ClarifyChoice {
  readonly mode: 'new' | 'refine';
  readonly patch: CriteriaPatch;
  /** What the question was about, so the answer is labelled by what it settles ("Sofya" for the city). */
  readonly topic?: ClarifyTopic;
}

export interface Turn {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly text: string;
  readonly input?: InputMethod;
  readonly interpreter?: Interpreter;
  /** Why the AI assistant was not used for this turn, when it should have been. */
  readonly fallbackReason?: string;
  readonly cards?: readonly AssistantCard[];
  readonly choices?: readonly ClarifyChoice[];
}

interface AssistantState {
  readonly turns: readonly Turn[];
  /** A search has run in this conversation. */
  readonly hasSearch: boolean;
  /**
   * How many results are on screen. Positions ("the second one") count in
   * the list as shown, which is the search order cut at this length.
   */
  readonly shown: number;
  readonly selectedId?: string;
  readonly busy: boolean;
  /** Preferences the last request changed, marked on their chips until the next change. */
  readonly changed: readonly PreferenceField[];
  /** Per listing: the rent, vacancy and costs behind its yields. */
  readonly assumptions: Readonly<Record<string, Partial<YieldAssumptions>>>;
  addTurn(turn: Omit<Turn, 'id'>): void;
  setSearched(): void;
  select(id: string | undefined): void;
  setBusy(busy: boolean): void;
  setChanged(fields: readonly PreferenceField[]): void;
  setAssumption(listingId: string, patch: Partial<YieldAssumptions>): void;
  reset(): void;
}

/** Results shown on Keşfet, and in each "Başka evler göster" batch. */
export const PAGE_SIZE = 10;

let counter = 0;

export const useAssistantStore = create<AssistantState>()((set) => ({
  turns: [],
  hasSearch: false,
  shown: PAGE_SIZE,
  selectedId: undefined,
  busy: false,
  changed: [],
  assumptions: {},
  addTurn: (turn) => set((s) => ({ turns: [...s.turns, { ...turn, id: `t${++counter}` }].slice(-40) })),
  // A new result list starts at the first page again.
  setSearched: () => set({ hasSearch: true, shown: PAGE_SIZE }),
  select: (selectedId) => set({ selectedId }),
  setBusy: (busy) => set({ busy }),
  setChanged: (changed) => set({ changed }),
  setAssumption: (listingId, patch) =>
    set((s) => ({ assumptions: { ...s.assumptions, [listingId]: { ...s.assumptions[listingId], ...patch } } })),
  reset: () => set({ turns: [], hasSearch: false, shown: PAGE_SIZE, selectedId: undefined, busy: false, changed: [], assumptions: {} }),
}));
