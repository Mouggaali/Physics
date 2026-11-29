import { useSyncExternalStore } from 'react';

/**
 * Tiny persisted store for per-user conveniences (favourites, recent runs).
 * Falls back to in-memory state when localStorage is unavailable.
 */
export interface RecentEntry {
  simId: string;
  at: number;
}

interface UserData {
  favorites: string[];
  recent: RecentEntry[];
}

const KEY = 'physics-playground:user:v1';
const listeners = new Set<() => void>();

function load(): UserData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<UserData>;
      return { favorites: d.favorites ?? [], recent: d.recent ?? [] };
    }
  } catch {
    /* storage unavailable */
  }
  return { favorites: [], recent: [] };
}

let state: UserData = load();

function commit(next: UserData) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useUserData(): UserData {
  return useSyncExternalStore(subscribe, () => state);
}

export function toggleFavorite(simId: string) {
  const has = state.favorites.includes(simId);
  commit({ ...state, favorites: has ? state.favorites.filter((f) => f !== simId) : [...state.favorites, simId] });
}

export function recordVisit(simId: string) {
  const recent = [{ simId, at: Date.now() }, ...state.recent.filter((r) => r.simId !== simId)].slice(0, 8);
  commit({ ...state, recent });
}
