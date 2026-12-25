/** What Clear Filters counts and clears on the shown table (ported from daggerok/Stocks src/core/clear-filters) */
export type ShownFilters = {
  catalog: boolean; // All ETFs: the screener chips narrow only this table
  columns: number; // column header filters of the shown table, hidden columns too
  search: string; // the search of the shown tab
  chips: number; // chosen screener preset chips, included and excluded
};

export function countFilters(shown: ShownFilters): number {
  return shown.columns + (shown.search.trim() ? 1 : 0) + (shown.catalog ? shown.chips : 0);
}
