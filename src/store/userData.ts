import { useSyncExternalStore } from 'react';

/**
 * Tiny persisted store for per-user data (favourites, recent runs, saved
 * experiments). Falls back to in-memory state when localStorage is unavailable.
 */
export interface RecentEntry {
  simId: string;
  at: number;
}

export interface SavedExperiment {
  id: string;
  simId: string;
  name: string;
  notes: string;
  params: Record<string, unknown>;
  savedAt: number;
}

interface UserData {
  favorites: string[];
  recent: RecentEntry[];
  saved: SavedExperiment[];
}

const KEY = 'physics-playground:user:v1';
const listeners = new Set<() => void>();

function load(): UserData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as Partial<UserData>;
      return {
        favorites: Array.isArray(d.favorites) ? d.favorites : [],
        recent: Array.isArray(d.recent) ? d.recent : [],
        saved: Array.isArray(d.saved) ? d.saved : [],
      };
    }
  } catch {
    /* storage unavailable or corrupt */
  }
  return { favorites: [], recent: [], saved: [] };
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

export function saveExperiment(e: Omit<SavedExperiment, 'id' | 'savedAt'>): SavedExperiment {
  const entry: SavedExperiment = { ...e, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, savedAt: Date.now() };
  commit({ ...state, saved: [entry, ...state.saved].slice(0, 200) });
  return entry;
}

export function deleteExperiment(id: string) {
  commit({ ...state, saved: state.saved.filter((s) => s.id !== id) });
}
