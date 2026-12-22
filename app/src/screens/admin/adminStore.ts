import type { ForestFilters } from '../../api/types';
import { createStore } from '../../lib/store';

/** Shared between Show Food Forests, Filter Food Forests, export and Generate Notifications. */
export const adminStore = createStore<{ filters: ForestFilters; search: string; sort: string; selected: number[] }>({
  filters: {},
  search: '',
  sort: 'id',
  selected: [],
});

export function currentQuery(): ForestFilters {
  const s = adminStore.get();
  return { ...s.filters, search: s.search || undefined, sort: s.sort };
}

export function activeFilterCount(filters: ForestFilters) {
  return Object.values(filters).filter((v) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length)).length;
}
