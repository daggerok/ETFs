/// <reference types="node" />
/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildFeedIndex, feedSymbols, indexText } from './feed-index';
import { collectFunds, parseBrandFeed } from './criteria-etfs';
import { buildEtfCriteria, etfCriteriaText } from '../src/etf-criteria';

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
});
