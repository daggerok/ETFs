/**
 * What the page says about data that is old or did not load. Pure, no DOM: main.tsx draws it, scripts/hub.test.ts checks it.
 */

const DAY_MS = 86400000;

/** Brand feeds refresh several times every workday; a long weekend is 4 days without a round, so older than 5 days means the updates stopped. */
export const STALE_FEED_DAYS = 5;

/** Whole days since the feed was generated when it is older than STALE_FEED_DAYS, else null (also for an unknown date). */
export function staleFeedDays(generatedAt: string | null, now: number): number | null {
  const age = (now - (generatedAt ? Date.parse(generatedAt) : NaN)) / DAY_MS;
  return age > STALE_FEED_DAYS ? Math.floor(age) : null;
}

/** Text of the chip next to the title; '' when every feed is loaded and fresh. */
export function brandWarningText(unavailable: number, outdated: number): string {
  const parts: string[] = [];
  if (unavailable) parts.push(`${unavailable} brand${unavailable === 1 ? '' : 's'} unavailable`);
  if (outdated) parts.push(`${outdated} brand${outdated === 1 ? '' : 's'} outdated`);
  return parts.join(' · ');
}

const NAMED_FUNDS = 12;

/** The notice over the Watchlist rows when holdings of selected funds did not load. */
export function failedHoldingsText(tickers: string[], selected: number): string {
  const named = tickers.slice(0, NAMED_FUNDS).join(', ') + (tickers.length > NAMED_FUNDS ? ` and ${tickers.length - NAMED_FUNDS} more` : '');
  return `Holdings of ${tickers.length} of ${selected} selected ETF${selected === 1 ? '' : 's'} did not load completely: ${named}. The numbers below may be too low.`;
}
