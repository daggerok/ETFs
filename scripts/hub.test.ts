/// <reference types="node" />
/// <reference types="bun" />
import { afterEach, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildFeedIndex, feedSymbols, indexText } from './feed-index';
import { buildEtfProfiles, etfProfilesText } from 'stocks/src/core/scoring/buy-etf-profile';
import { collectFunds, parseBrandFeed } from './criteria-etfs';
import { fetchFeed } from './fetch-feed';
import { brandWarningText, failedHoldingsText, staleFeedDays } from '../src/data-health';
import { buildEtfCriteria, ETF_CRITERIA_MAX_BYTES, etfCriteriaBudgetWarning, etfCriteriaText } from '../src/etf-criteria';

const html = readFileSync(join(__dirname, '..', 'src', 'index.html'), 'utf8');
const main = readFileSync(join(__dirname, '..', 'src', 'main.tsx'), 'utf8');

// main.tsx reads its elements with byId('...') and throws at start when one is missing, so a moved or renamed element
// in index.html breaks the whole page. Only that contract is tested here: the hub updates no data.
describe('hub page', () => {
  test('every element main.tsx reads by id exists in index.html', () => {
    const wanted = Array.from(new Set(Array.from(main.matchAll(/\bbyId\('([^']+)'\)/g)).map((m) => m[1])));
    expect(wanted.length).toBeGreaterThan(10);
    const missing = wanted.filter((id) => !html.includes(`id="${id}"`));
    expect(missing).toEqual([]);
  });

  test('no page header; the title, count chip and theme toggle live in the first panel above the toolbar', () => {
    expect(html).not.toContain('<header');
    const top = html.indexOf('id="top-panels"');
    const panel = html.indexOf('id="selected-tabs-panel"');
    const toolbar = html.indexOf('id="search-input"');
    expect(top).toBeGreaterThan(0);
    expect(panel).toBeGreaterThan(top);
    expect(toolbar).toBeGreaterThan(panel);
    const panelHtml = html.slice(panel, toolbar);
    for (const id of ['ticker-count', 'theme-toggle', 'app-subtitle']) expect(panelHtml).toContain(`id="${id}"`);
    expect(panelHtml).toContain('<h1');
  });
});

// Export .txt saves only tickers (owner 2026-12-25). The two pure functions are cut out of main.tsx, because main.tsx itself needs a DOM.
describe('tickers of the shown rows (Export .txt)', () => {
  const start = main.indexOf('/** The `Ticker` column of a detail table');
  const end = main.indexOf('/** Headers of the open detail table');
  const source = start > 0 && end > start ? new Bun.Transpiler({ loader: 'ts' }).transformSync(main.slice(start, end)) : '';
  const { tickerColumn, tickerValues } = new Function(`${source}; return { tickerColumn, tickerValues };`)();

  test('finds the Ticker column, -1 without one', () => {
    expect(tickerColumn(['#', 'Name', ' ticker '])).toBe(2);
    expect(tickerColumn(['#', 'Date', 'NAV'])).toBe(-1);
    expect(tickerColumn(['#', 'Ticker Name'])).toBe(-1);
  });

  test('keeps the shown order, each ticker once, no blank and dash cells', () => {
    const rows = ['MSFT', 'AAPL', '', '-', '--', '—', 'N/A', ' MSFT ', 'BRK.B'].map((ticker, index) => [String(index + 1), ticker]);
    expect(tickerValues(rows, 1)).toEqual(['MSFT', 'AAPL', 'BRK.B']);
    expect(tickerValues(rows, -1)).toEqual([]);
  });
});

// Six brands (Franklin, Global-X, Neos, ProShares, Themes, VanEck) publish distribution rows as objects keyed by the header;
// the Distributions tab and its export threw on row.join(' ') for every fund of those brands. sheetRows() is cut out of
// main.tsx and run here, because main.tsx itself needs a DOM.
describe('distributions sheet', () => {
  const start = main.indexOf('const sheetRowsCache');
  const end = main.indexOf('/** Filtered + sorted view of a sheet');
  const source = start > 0 && end > start ? new Bun.Transpiler({ loader: 'ts' }).transformSync(main.slice(start, end)) : '';
  const sheetRows: (headers: string[], raw: unknown) => string[][] = source
    ? new Function(`${source}; return sheetRows;`)()
    : () => { throw new Error('sheetRows() not found in src/main.tsx'); };

  test('object rows become string arrays in header order, array rows pass through unchanged', () => {
    // VanEck AFK and Themes AGMI (keys in another order than the headers, Franklin adds a searchIndex key)
    const vaneck = [{ 'Ex-Date': 'Dec 22 2025', 'Payable Date': 'Dec 26 2025', Dividend: '$0.2716' }];
    expect(sheetRows(['Ex-Date', 'Payable Date', 'Dividend'], vaneck)).toEqual([['Dec 22 2025', 'Dec 26 2025', '$0.2716']]);
    const themes = [{ Amount: '$2.8700', 'Ex-Date': '2025-12-18', searchIndex: 'x' }, { 'Ex-Date': '2024-12-18', Amount: null }];
    expect(sheetRows(['Ex-Date', 'Amount'], themes)).toEqual([['2025-12-18', '$2.8700'], ['2024-12-18', '']]);
    // ARK ARKK publishes arrays: the very same array comes back
    const ark = [['2025-12-18', '0.5']];
    expect(sheetRows(['Ex-Date', 'Amount'], ark)).toBe(ark);
    expect(sheetRows(['Ex-Date'], undefined)).toEqual([]);
  });

  test('the normalized rows keep one identity per published array, so the grid cache is reused', () => {
    const raw = [{ 'Ex-Date': '2026-06-29', 'Amount ($)': '$0.155500' }];
    const first = sheetRows(['Ex-Date', 'Amount ($)'], raw);
    expect(sheetRows(['Ex-Date', 'Amount ($)'], raw)).toBe(first);
    expect(first.map((row) => row.join(' '))).toEqual(['2026-06-29 $0.155500']);
  });
});

// The Watchlist shows one row per security across brands, which print names and identifiers differently. securityKeys()
// is cut out of main.tsx like sheetRows() above. All rows here are made-up lists around public index names.
describe('watchlist securities', () => {
  const start = main.indexOf('const MISSING_TOKENS');
  const end = main.indexOf('/** Copy Tickers of the Watchlist');
  const source = start > 0 && end > start ? new Bun.Transpiler({ loader: 'ts' }).transformSync(main.slice(start, end)) : '';
  const securityKeys: (rows: Array<Record<string, string>>) => Array<{ key: string }> = source
    ? new Function(`${source}; return securityKeys;`)()
    : () => { throw new Error('securityKeys() not found in src/main.tsx'); };
  const row = (Ticker: string, Name: string, CUSIP = '') => ({ Ticker, Name, CUSIP });
  const keys = (...rows: Array<Record<string, string>>) => securityKeys(rows).map((found) => found.key);
  const rowsOf = (...rows: Array<Record<string, string>>) => new Set(keys(...rows)).size;

  test('a row without identifiers joins the identified security under another spelling of the name', () => {
    expect(rowsOf(row('GOOGL', 'Alphabet Inc', '02079K305'), row('GOOGL', 'ALPHABET CLASS A'))).toBe(1);
    expect(rowsOf(row('AMP', 'Ameriprise Financial Inc', '03076C106'), row('AMP', 'AMERIPRISE FINANCE INC'))).toBe(1);
    expect(rowsOf(row('SAP', 'SAP SE', '803054204'), row('SAP', 'SAP ADR REPRESENTING'))).toBe(1);
    expect(rowsOf(row('ITW', 'Illinois Tool Works Inc', '452308109'), row('ITW', 'ILLINOIS TOOL INC'))).toBe(1);
    expect(rowsOf(row('KIM', 'Kimco Realty Corp/MD', '49446R109'), row('KIM', 'KIMCO REALTY REIT CORP'))).toBe(1);
  });

  test('two share classes and two companies of one ticker stay apart', () => {
    expect(rowsOf(row('GOOGL', 'Alphabet Inc', '02079K305'), row('GOOG', 'Alphabet Inc', '02079K107'), row('GOOG', 'ALPHABET CLASS C'))).toBe(2);
    expect(rowsOf(row('SOC', 'Sable Offshore Corp', '78574H104'), row('SOC', 'SRAX INC'))).toBe(2);
  });

  test('a mislabelled row neither joins the other class nor keeps its rows apart', () => {
    const many = (count: number, ticker: string, cusip: string) => Array.from({ length: count }, () => row(ticker, 'Alphabet Inc', cusip));
    const found = keys(...many(12, 'GOOGL', '02079K305'), ...many(5, 'GOOG', '02079K107'), row('GOOGL', 'Alphabet Inc', '02079K107'), row('GOOGL', 'ALPHABET CLASS A'));
    expect(found[found.length - 1]).toBe(found[0]);
    expect(found[12]).not.toBe(found[0]);
  });

  test('preferred, unit and note rows do not join the common stock', () => {
    const common = row('NEE', 'NextEra Energy Inc', '65339F101');
    for (const name of ['NEXTERA ENERGY UNITS', 'NEXTERA ENERGY NON-CUMULATIVE PREF', 'NEXTERA ENERGY DEPOSITARY SHARES', 'NEXTERA ENERGY CAPITAL TRUST I', 'NEXTERA ENERGY .625% SENIOR']) {
      expect(rowsOf(common, row('NEE', name))).toBe(2);
    }
    expect(rowsOf(row('EPD', 'Enterprise Products Partners LP', '293792107'), row('EPD', 'ENTERPRISE PRODUCTS PARTNERS UNITS'))).toBe(1);
  });

  test('contracts of other currencies or dates stay apart', () => {
    const forward = row('USD', 'USD/CHF FWD 20261216', '02079K305');
    expect(rowsOf(forward, row('USD', 'USD/SGD FWD 20261216'))).toBe(2);
    expect(rowsOf(forward, row('USD', 'USD/CHF FWD 20261201'))).toBe(2);
  });

  test('rows with neither ticker nor identifier match by the printed name, class letter and REIT included', () => {
    expect(rowsOf(row('', 'VOLVO CLASS A'), row('', 'VOLVO CLASS B'))).toBe(2);
    expect(rowsOf(row('', 'HULIC REIT'), row('', 'HULIC'))).toBe(2);
    expect(rowsOf(row('', 'HULIC INC'), row('', 'Hulic'))).toBe(1);
  });
});

// Brands write dates as `Dec 22 2026`, `12/22/2026`, `21-Aug-2026` and more; History and Distributions must sort them by
// time. sortRows() and the date reader are cut out of main.tsx like sheetRows() above.
describe('date sorting', () => {
  const cut = (from: string, to: string) => {
    const start = main.indexOf(from);
    const end = main.indexOf(to, start);
    if (start < 0 || end < 0) throw new Error(`${from} .. ${to} not found in src/main.tsx`);
    return main.slice(start, end);
  };
  const sorted = (values: string[], sortDir: 'asc' | 'desc'): string[] => {
    const source = new Bun.Transpiler({ loader: 'ts' }).transformSync([
      cut('const DASH =', '\n'),
      cut('function numberOrNull', 'function numberCell'),
      cut('const MONTH_ABBR', 'const MAGNITUDES'),
      cut('function monthFromName', '/** Time of day'),
      cut('function isEmptyValue', 'function sortHeader'),
    ].join('\n'));
    const sortRows: (rows: Array<Record<string, string>>) => Array<Record<string, string>> =
      new Function('state', `${source}; return sortRows;`)({ sortKey: 'Date', sortDir });
    return sortRows(values.map((value) => ({ Date: value }))).map((row) => String(row.Date));
  };

  test('the ETFs of a Watchlist row sort by the tickers shown, not by the hidden brand', () => {
    const source = new Bun.Transpiler({ loader: 'ts' }).transformSync([cut('const DASH =', '\n'), cut('function numberOrNull', 'function numberCell'), cut('function keyTicker', 'function keyRepo'),
      cut('const MONTH_ABBR', 'const MAGNITUDES'), cut('function monthFromName', '/** Time of day'), cut('function isEmptyValue', 'function sortHeader')].join('\n'));
    const sortRows: (rows: Array<{ funds: string[] }>) => Array<{ funds: string[] }> = new Function('state', `${source}; return sortRows;`)({ sortKey: 'funds', sortDir: 'asc' });
    const rows = [['ARK:PRNT'], ['iShares:AAXJ'], ['SPDR:SPY'], ['Vanguard:BND']].map((funds) => ({ funds }));
    expect(sortRows(rows).map((row) => row.funds[0]!.split(':')[1])).toEqual(['AAXJ', 'BND', 'PRNT', 'SPY']);
  });

  // oldest first in every list
  const forms: Array<[string, string[]]> = [
    ['Dec 22 2026', ['Sep 30 2024', 'Sep 30 2025', 'Dec 1 2025', 'Apr 2 2026']],
    ['Dec 22, 2026', ['Sep 30, 2024', 'Sep 30, 2025', 'Dec 1, 2025', 'Apr 2, 2026']],
    ['12/22/2026', ['09/30/2024', '9/30/25', '12/01/2025', '04/02/2026']],
    ['21-Aug-2026', ['30-Sep-2024', '30-Sep-2025', '1-Dec-2025', '2-Apr-2026']],
    ['2026-12-22', ['2024-09-30', '2025-09-30', '2025-12-01', '2026-04-02']],
  ];
  for (const [form, oldestFirst] of forms) {
    test(`${form} sorts by time, empty values last`, () => {
      const mixed = [oldestFirst[2], '-', oldestFirst[0], oldestFirst[3], oldestFirst[1]];
      expect(sorted(mixed, 'asc')).toEqual([...oldestFirst, '-']);
      expect(sorted(mixed, 'desc')).toEqual([...oldestFirst].reverse().concat('-'));
    });
  }
});

// src/brands.json is published next to the page (https://daggerok.github.io/ETFs/brands.json); the Stocks screener reads its
// ETF brand list from there, so it must stay equal to the BRANDS list the hub itself uses (same entries, same order).
describe('brands.json', () => {
  test('equals the BRANDS list of main.tsx', () => {
    const published: unknown = JSON.parse(readFileSync(`${__dirname}/../src/brands.json`, 'utf8'));
    const start = main.indexOf('const BRANDS: Brand[] = ');
    const end = main.indexOf('];', start);
    const brands: unknown = start > 0 && end > start ? new Function(`return ${main.slice(start + 'const BRANDS: Brand[] = '.length, end + 1)};`)() : null;
    expect(Array.isArray(brands) && brands.length === 29).toBe(true);
    expect(published).toEqual(brands);
  });
});

// dist/api/feeds/index.json (scripts/feed-index.ts, run after the build): the accounts viewer reads it to fetch only the brand
// feeds that hold its symbols, and reads a brand listed in `missing` whatever it holds. Made-up symbols and brands
describe('feed index', () => {
  const brands = [{ repo: 'Alpha', slug: 'alpha' }, { repo: 'Beta', slug: 'beta' }, { repo: 'Gamma', slug: 'gamma' }];

  test('maps each symbol to the brands that publish it, lists a brand with a failed file as missing', () => {
    const index = buildFeedIndex(brands, {
      Alpha: { 'ranges.json': ['ZZZB', 'AAAA'], 'candles.json': ['AAAA', 'ZZZB', 'CCCC'] },
      Beta: { 'ranges.json': ['AAAA'], 'candles.json': null },
      Gamma: { 'ranges.json': [], 'candles.json': [] },
    }, '2026-12-08T20:00:00Z');
    expect(index).not.toBeNull();
    expect(index!.sources).toEqual({ AAAA: ['Alpha', 'Beta'], CCCC: ['Alpha'], ZZZB: ['Alpha'] });
    expect(Object.keys(index!.sources)).toEqual(['AAAA', 'CCCC', 'ZZZB']);
    expect(index!.missing).toEqual(['Beta']);
    expect(index!.brands).toEqual({ Alpha: 'alpha', Beta: 'beta', Gamma: 'gamma' });
    expect(index!.counts).toEqual({ symbols: 3, brands: 3 });
    expect(JSON.parse(indexText(index!))).toEqual(index);
    expect(indexText(index!).split('\n')).toContain('"AAAA": ["Alpha","Beta"],');
  });

  test('no index when no file of any brand was read; a foreign shape reads as a failed file', () => {
    expect(buildFeedIndex(brands, {}, '2026-12-08T20:00:00Z')).toBeNull();
    expect(feedSymbols({ ranges: { AAAA: {}, 'BAD KEY': {} } }, 'ranges')).toEqual(['AAAA']);
    expect(feedSymbols({ ranges: [] }, 'ranges')).toBeNull();
    expect(feedSymbols('<html>', 'candles')).toBeNull();
  });
});

// accounts reads dist/api/criteria/etfs.json by `fields`: a row of another width or a ticker twice would empty or shift its ETF columns.
// The made-up funds (DEMO, 1111) sit in two brand indexes, 1111 in both, so the first brand wins and every ticker is listed once.
describe('etf criteria file', () => {
  const feeds = {
    Alpha: parseBrandFeed({ generatedAt: '2026-12-01T00:00:00Z', funds: [{ ticker: 'DEMO', name: 'Demo Fund', category: 'Large Blend', terValue: 0.1, metrics: { cagr5y: 10 } }, { ticker: '1111', name: 'Demo Two', metrics: {} }] }),
    Beta: parseBrandFeed({ generatedAt: '2026-12-02T00:00:00Z', funds: [{ ticker: '1111', name: 'Demo Two Again', metrics: {} }, { ticker: 'DEMO3', name: 'Demo Three', metrics: { dividendYield: 7 } }] }),
  };
  const brands = [{ repo: 'Alpha', slug: 'alpha' }, { repo: 'Beta', slug: 'beta' }];

  test('rows list every ticker once, fields and row lengths are equal, the budget is enforced', () => {
    const { funds, feedAt } = collectFunds(brands, feeds);
    expect(feedAt).toBe('2026-12-02T00:00:00Z');
    const snap = buildEtfCriteria(funds, null, { method: {}, tax: {} }, feedAt);
    expect(snap.rows.map((r) => r[0])).toEqual(['DEMO', '1111', 'DEMO3']);
    expect(snap.rows.every((r) => r.length === snap.fields.length)).toBe(true);
    expect(snap.rows[1]![snap.fields.indexOf('brand')]).toBe('Alpha');
    expect(snap.defs.length).toBeGreaterThan(0);
    expect(JSON.parse(etfCriteriaText(snap)).rows.length).toBe(3);
  });

  test('closed and delisted funds are left out, an open fund of another brand takes the ticker', () => {
    const { funds, feedAt } = collectFunds(brands, {
      Alpha: parseBrandFeed({ generatedAt: '2026-12-01T00:00:00Z', funds: [{ ticker: 'DEMO', status: 'closed', closedDate: '2026-10-16' }, { ticker: 'DEMO2', status: 'delisted' }, { ticker: 'DEMO3', status: 'active' }] }),
      Beta: parseBrandFeed({ generatedAt: '2026-12-02T00:00:00Z', funds: [{ ticker: 'DEMO', name: 'Demo Fund' }] }),
    });
    const snap = buildEtfCriteria(funds, null, { method: {}, tax: {} }, feedAt);
    expect(snap.rows.map((r) => [r[0], r[snap.fields.indexOf('brand')]])).toEqual([['DEMO3', 'Alpha'], ['DEMO', 'Beta']]);
  });

  test('a warning from 90% of the budget', () => {
    const from = Math.ceil(ETF_CRITERIA_MAX_BYTES * 0.9);
    expect(etfCriteriaBudgetWarning(from - 1)).toBeNull();
    expect(etfCriteriaBudgetWarning(from)).toContain('90.0% of its budget');
  });

  test('a file above the budget fails', () => {
    const { funds, feedAt } = collectFunds(brands, feeds);
    const snap = buildEtfCriteria(funds, null, { method: {}, tax: {} }, feedAt);
    snap.rows[0]![snap.fields.indexOf('brand')] = 'x'.repeat(ETF_CRITERIA_MAX_BYTES);
    expect(() => etfCriteriaText(snap)).toThrow('above the budget');
  });

  // accounts reads etf-profile.json by `fields` too
  test('the profile file lists every labelled fund once with rows as wide as fields', () => {
    const s = buildEtfProfiles({ DEMO: { category: 'BROAD_INDEX' }, '1111': { category: 'OPTIONS_INCOME' } }, {}, {}, '2026-12-02T00:00:00Z');
    expect(s.rows.map((r) => r[0])).toEqual(['1111', 'DEMO']);
    expect(s.rows.every((r) => r.length === s.fields.length)).toBe(true);
    expect(JSON.parse(etfProfilesText(s)).enums.role.length).toBe(3);
  });
});

// A brand that fails to answer once must not drop out of the published files
describe('feed reads of the build', () => {
  const realFetch = globalThis.fetch;
  afterEach(() => { globalThis.fetch = realFetch; });
  const answers = (list: Array<() => Response>): (() => number) => {
    let calls = 0;
    globalThis.fetch = (async () => list[Math.min(calls++, list.length - 1)]!()) as unknown as typeof fetch;
    return () => calls;
  };
  const good = () => new Response('{"funds":[{"ticker":"DEMO"}]}');
  const down = () => { throw new Error('timeout'); };

  test('a failed read is repeated: an error, a 503, an html page', async () => {
    const calls = answers([down, () => new Response('', { status: 503 }), good]);
    expect((await fetchFeed('https://example.com/a', parseBrandFeed, [0, 0]))?.funds.length).toBe(1);
    expect(calls()).toBe(3);
    answers([() => new Response('<html>'), good]);
    expect(await fetchFeed('https://example.com/a', parseBrandFeed, [0, 0])).not.toBeNull();
  });

  test('null after the last read, one read when the first is good', async () => {
    const failed = answers([down]);
    expect(await fetchFeed('https://example.com/a', parseBrandFeed, [0, 0])).toBeNull();
    expect(failed()).toBe(3);
    const calls = answers([good]);
    await fetchFeed('https://example.com/a', parseBrandFeed, [0, 0]);
    expect(calls()).toBe(1);
  });
});

describe('old and missing data', () => {
  const now = Date.parse('2026-12-24T03:00:00Z');

  test('a feed is outdated after 5 days, a long weekend is not', () => {
    expect(staleFeedDays('2026-12-18T22:53:00Z', now)).toBe(5);
    expect(staleFeedDays('2026-12-10T03:00:00Z', now)).toBe(14);
    expect(staleFeedDays('2026-12-19T03:00:00Z', now)).toBe(null);
    expect(staleFeedDays('2026-12-20T03:00:00Z', now)).toBe(null);
    expect(staleFeedDays('2026-12-25T03:00:00Z', now)).toBe(null);
  });

  test('an unknown date is not called old', () => {
    expect(staleFeedDays(null, now)).toBe(null);
    expect(staleFeedDays('soon', now)).toBe(null);
  });

  test('the chip counts unavailable and outdated brands, empty when all is well', () => {
    expect(brandWarningText(0, 0)).toBe('');
    expect(brandWarningText(1, 0)).toBe('1 brand unavailable');
    expect(brandWarningText(0, 1)).toBe('1 brand outdated');
    expect(brandWarningText(2, 3)).toBe('2 brands unavailable · 3 brands outdated');
  });

  test('the Watchlist notice names the funds, at most 12 of them', () => {
    expect(failedHoldingsText(['BND'], 2)).toBe('Holdings of 1 of 2 selected ETFs did not load completely: BND. The numbers below may be too low.');
    const many = Array.from({ length: 14 }, (_, i) => `F${i + 1}`);
    expect(failedHoldingsText(many, 20)).toContain('F12 and 2 more.');
    expect(failedHoldingsText(many, 20)).not.toContain('F13');
  });
});
