/// <reference types="bun" />

/**
 * @file ETFs Hub Application
 * One page that works as every brand's ETF holdings-to-watchlist app at once.
 * It fetches the public static feeds (api/<slug>/**) of the 29 sibling
 * repositories at runtime, normalizes them into compact typed arrays and
 * offers the same columns, Watchlist aggregation and detail tabs as a
 * sibling app, over the union of all brands. Parcel bundles it from
 * src/index.html (package.json scripts `serve` and `build`).
 */

// The ETF screener (owner 2026-11-16: "on etfs only etfs"): panel, engine, presets and scoring come from the Stocks core as a git
// dependency (package.json "stocks": "github:daggerok/Stocks#<commit>"), never copied; README Developer notes says how to bump the pin
import { createScreenerUi, screenerStorageKeys } from 'stocks/src/core/screener-ui';
import { countFilters } from './clear-filters/count';
import { ClearFiltersPill, createClearFiltersPill } from './clear-filters/pill';
import { createI18n, pick as pickText } from 'stocks/src/core/i18n';
import { createUniverse, etfClasses, EtfClasses, etfRow, Preset, ScreenerRow, Universe } from 'stocks/src/core/screener';
import { etfMetrics as criteriaMetrics, isClosedFund, scoreFund, type EtfMaps } from './etf-criteria';
import { brandWarningText, failedHoldingsText, STALE_FEED_DAYS, staleFeedDays } from './data-health';
import { computeScoring, ScoringConfig, ScoringResult, validateScoringConfig, whyText, withScoreMetrics } from 'stocks/src/core/scoring';

// =========================================================================
// 1. Types, constants, brand registry & column tooltips
// =========================================================================

type ActiveTab = string;
type SortDirection = 'asc' | 'desc';
type TabInfo = { id: ActiveTab; label: string; count: number | string };
type BrandStatus = 'pending' | 'ok' | 'cached' | 'error';
type Brand = { repo: string; brand: string; slug: string; issuerLabel: string; issuerUrl: string };

type WatchlistRow = Record<string, any> & {
  key: string;
  symbol: string;
  ticker: string;
  name: string;
  funds: string[];
  fundCount: number;
  weightSum: number | null;
  maxWeight: number | null;
  cusips: string[];
  identifier: string;
  searchIndex: string;
};

// Brand registry: repo folder, display name and feed slug (api/<slug>/index.json).
// Generated from .claude/tools/etf-std/registry.json and the real api/<slug> folder names.
// The same list is published as src/brands.json (read by the Stocks screener); scripts/hub.test.ts keeps both equal.
const BRANDS: Brand[] = [
  { repo: "AAM", brand: "AAM", slug: "aam", issuerLabel: "aamlive.com", issuerUrl: "https://www.aamlive.com/ETF" },
  { repo: "aberdeen", brand: "abrdn (Aberdeen)", slug: "aberdeen", issuerLabel: "aberdeeninvestments.com", issuerUrl: "https://www.aberdeeninvestments.com/en-us/investor/funds/etfs" },
  { repo: "Amplify", brand: "Amplify", slug: "amplify", issuerLabel: "amplifyetfs.com", issuerUrl: "https://amplifyetfs.com/" },
  { repo: "ARK", brand: "ARK Invest", slug: "ark", issuerLabel: "ark-funds.com", issuerUrl: "https://www.ark-funds.com/our-etfs/" },
  { repo: "Capital-Group", brand: "Capital Group", slug: "capital-group", issuerLabel: "capitalgroup.com", issuerUrl: "https://www.capitalgroup.com/advisor/investments/exchange-traded-funds.html" },
  { repo: "Fidelity", brand: "Fidelity", slug: "fidelity", issuerLabel: "fidelity.com", issuerUrl: "https://www.fidelity.com/etfs" },
  { repo: "First-Trust", brand: "First Trust", slug: "firsttrust", issuerLabel: "ftportfolios.com", issuerUrl: "https://www.ftportfolios.com/Retail/etf/etflist.aspx" },
  { repo: "Franklin", brand: "Franklin Templeton", slug: "franklin", issuerLabel: "franklintempleton.com", issuerUrl: "https://www.franklintempleton.com/investments/options/exchange-traded-funds" },
  { repo: "Global-X", brand: "Global X", slug: "globalx", issuerLabel: "globalxetfs.com/explore", issuerUrl: "https://www.globalxetfs.com/explore" },
  { repo: "Goldman-Sachs", brand: "Goldman Sachs", slug: "goldmansachs", issuerLabel: "am.gs.com", issuerUrl: "https://am.gs.com/en-us/individual/funds?locale=en-us&audience=individual&sf=funds&filters=funds%7CETF&limit=100" },
  { repo: "Invesco", brand: "Invesco", slug: "invesco", issuerLabel: "invesco.com", issuerUrl: "https://www.invesco.com/us/en/financial-products/etfs.html" },
  { repo: "iShares", brand: "iShares", slug: "ishares", issuerLabel: "ishares.com", issuerUrl: "https://www.ishares.com/" },
  { repo: "JPMorgan", brand: "JPMorgan", slug: "jpmorgan", issuerLabel: "am.jpmorgan.com", issuerUrl: "https://am.jpmorgan.com/us/en/asset-management/adv/products/fund-explorer/etf" },
  { repo: "Neos", brand: "NEOS", slug: "neos", issuerLabel: "neosfunds.com", issuerUrl: "https://neosfunds.com/#explore-etfs" },
  { repo: "Northern-Trust", brand: "Northern Trust", slug: "northerntrust", issuerLabel: "etfs.ntam.northerntrust.com", issuerUrl: "https://etfs.ntam.northerntrust.com/us/en/individual/funds" },
  { repo: "Pacer", brand: "Pacer ETFs", slug: "pacer", issuerLabel: "paceretfs.com", issuerUrl: "https://www.paceretfs.com/products/" },
  { repo: "Parametric", brand: "Parametric", slug: "parametric", issuerLabel: "eatonvance.com", issuerUrl: "https://www.eatonvance.com/products/etfs.html" },
  { repo: "ProShares", brand: "ProShares", slug: "proshares", issuerLabel: "proshares.com", issuerUrl: "https://www.proshares.com/our-etfs/find-proshares-etfs" },
  { repo: "Schwab", brand: "Schwab", slug: "schwab", issuerLabel: "schwabassetmanagement.com", issuerUrl: "https://www.schwabassetmanagement.com/products" },
  { repo: "SP-Funds", brand: "SP Funds", slug: "spfunds", issuerLabel: "sp-funds.com", issuerUrl: "https://www.sp-funds.com/" },
  { repo: "SPDR", brand: "SPDR", slug: "spdr", issuerLabel: "ssga.com", issuerUrl: "https://www.ssga.com/us/en/intermediary/etfs/fund-finder" },
  { repo: "Sprott", brand: "Sprott ETFs", slug: "sprott", issuerLabel: "sprottetfs.com", issuerUrl: "https://sprottetfs.com/" },
  { repo: "Tema", brand: "Tema ETFs", slug: "tema", issuerLabel: "temaetfs.com", issuerUrl: "https://temaetfs.com/funds" },
  { repo: "Themes", brand: "Themes ETFs", slug: "themes", issuerLabel: "themesetfs.com/etfs", issuerUrl: "https://themesetfs.com/etfs" },
  { repo: "VanEck", brand: "VanEck", slug: "vaneck", issuerLabel: "vaneck.com", issuerUrl: "https://www.vaneck.com/us/en/etf-mutual-fund-finder/" },
  { repo: "Vanguard", brand: "Vanguard", slug: "vanguard", issuerLabel: "investor.vanguard.com", issuerUrl: "https://investor.vanguard.com/etf/list" },
  { repo: "VictoryShares", brand: "VictoryShares", slug: "victoryshares", issuerLabel: "vcm.com VictoryShares ETFs", issuerUrl: "https://www.vcm.com/products/victoryshares-etfs/victoryshares-etfs-list" },
  { repo: "WisdomTree", brand: "WisdomTree", slug: "wisdomtree", issuerLabel: "wisdomtree.com", issuerUrl: "https://www.wisdomtree.com/investments" },
  { repo: "Xtrackers", brand: "Xtrackers", slug: "xtrackers", issuerLabel: "etf.dws.com", issuerUrl: "https://etf.dws.com/en-us/etf-products/" },
];

const DASH = '–'; // placeholder for null / unavailable values, never 0
const THEME_KEY = 'etf-hub-theme';
const SELECTED_KEY = 'etf-hub-selected-etfs';
const BLACKLIST_KEY = 'etf-hub-blacklisted-etfs';
const ACTIVE_FUND_KEY = 'etf-hub-active-fund';
const FILTERS_KEY = 'etf-hub-tab-filters';
const SORTS_KEY = 'etf-hub-tab-sorts';
const SITE_STATE_KEY = 'etf-hub-site-state';
const VIEW_FILTERS_KEY = 'etf-hub-view-filters';
const COLUMN_FILTERS_KEY = 'etf-hub-column-filters';
const COLUMN_TYPES_KEY = 'etf-hub-column-types';
const SHOW_FILTERS_KEY = 'etf-hub-show-filters';
const STICKY_RANK_KEY = 'etf-hub-sticky-rank';
const SCREENER_PREFIX = 'etfs'; // ETF screener: localStorage etfs-screener, etfs-screener-variants, etfs-screener-pickers, etfs-screener-collapsed, etfs-screener-shown, etfs-own-presets
const SCREENER_KEYS = screenerStorageKeys(SCREENER_PREFIX);
const FILTER_DEBOUNCE_MS = 250;
const GITHUB_PAGES_ORIGIN = 'https://daggerok.github.io/';
const BRAND_CONCURRENCY = 8; // parallel brand index requests at startup
const BRAND_TIMEOUT_MS = 25000;
const FETCH_TIMEOUT_MS = 30000; // meta.json and holdings/history pages (headers and body)
const HOLDINGS_CONCURRENCY = 6; // bounded whole-selection aggregation workers
const WATCHLIST_CHUNK = 250; // rows per rendered Watchlist DOM chunk
const SHEET_CHUNK = 300; // rows per rendered Holdings / History DOM chunk (loaded pages beyond it mount on scroll)
let sheetChunkSig = '';
let sheetRenderedCount = 0;
let sheetShownTotal = 0; // filtered rows of the shown sheet at the last render (how far the DOM window can grow)
const CATALOG_CHUNK = 200; // rows per rendered catalog DOM chunk
const LARGE_SELECTION = 150; // ask before selecting more funds than this at once
const DEFAULT_STALE_DAYS = 45;
const IDB_NAME = 'etf-hub';
const IDB_STORE = 'indexes';
const DAY_MS = 86400000;

const DETAIL_TABS: Array<{ key: string; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'holdings', label: 'Holdings' },
  { key: 'history', label: 'History' },
  { key: 'distributions', label: 'Distributions' },
];

const NUMERIC_SHEET_HEADERS = ['Weight', 'Weight (%)', 'Market Weight', 'Shares Held', 'Shares Outstanding', 'Total Net Assets', 'Par Value', 'Market Value', 'Coupon', 'NAV'];

// Sortable numeric columns of the catalog: the metrics block of every feed row
// plus a few top level numbers. NaN means unavailable (always sorts last).
const METRIC_KEYS = ['ytd', 'tr1y', 'tr3y', 'tr5y', 'tr10y', 'cagr3y', 'cagr5y', 'cagr10y', 'siAnn', 'dividendYield', 'secYield', 'range52w', 'week52Low', 'week52High'];
const FUND_NUM_KEYS = ['aumValue', 'terValue', 'terGrossValue', 'navValue'];
const STRING_SORT_KEYS = ['ticker', 'name', 'brand', 'category', 'dividendFrequency', 'yieldBasis'];
const ASC_FIRST_KEYS = ['ticker', 'name', 'brand', 'category', 'dividendFrequency', 'yieldBasis', 'symbol', 'section', 'metric', 'identifier', 'label'];

// Hover explanations for table headers (native `title` tooltips).
const COLUMN_TOOLTIPS: Record<string, string> = {
  '#': 'Row number in the current table view (1, 2, 3...). Turn on Sticky # to keep each row\'s rank in the sorted table when column filters hide rows.',
  Use: 'Use / Multi-ETF Selection - check this box to include this ETF\'s underlying holdings in the combined Watchlist tab. Funds of different brands mix freely.',
  Ticker: 'Ticker Symbol - unique stock market identifier. For holdings: the exchange ticker resolved by the issuing brand\'s feed. A dash means the position has no exchange ticker (bond, private debt); then the Identifier is the key.',
  Brand: 'Brand - the ETF issuer whose sibling repository publishes this fund\'s static feed.',
  'Fund Name': 'Fund Name - official legal name of the exchange-traded fund (ETF), as published by the issuer.',
  Type: 'Category - the issuer\'s own grouping (asset class or strategy). Categories differ between brands.',
  Name: 'Security Name - full registered legal name of the company or underlying financial asset.',
  Identifier: 'CUSIP / ISIN / SEDOL - security identifier as published in the holdings sheet. Positions without an exchange ticker (bonds, cash, futures) are identified in the Watchlist by this.',
  SEDOL: 'SEDOL - Stock Exchange Daily Official List identifier.',
  NAV: 'NAV (Net Asset Value) - per-share dollar value of the fund.',
  '52W Range': '52W Range - where the last close sits between the 52-week low (0%) and high (100%) of the daily closes; sorts by that position. A fund with less than 52 weeks of history shows the range since its first close (amber bar). Brands that publish only NAV history use NAV.',
  '52W Low': '52W Low - lowest daily close of the last 52 weeks (or since the first close of a younger fund).',
  '52W High': '52W High - highest daily close of the last 52 weeks (or since the first close of a younger fund).',
  'Net Assets': 'Net Assets (AUM) - total market value of all fund assets minus liabilities.',
  Expense: 'Expense Ratio (TER), NET - total annual fund operating expenses after waivers as a % of assets, as published by the issuer. Hover a value for the gross ratio when published.',
  Weight: 'Weight - position weight as a percentage of the fund\'s total net assets.',
  'Weight (%)': 'Weight - position weight as a percentage of the fund\'s total net assets.',
  'Weight Sum': 'Weight Sum - summed weight of this holding across all selected ETFs (%).',
  'Max Weight': 'Max Weight - highest single-fund weight for this holding across selected ETFs (%).',
  '# ETFs': 'Number of selected ETFs (of any brand) that currently hold this security.',
  ETFs: 'Selected ETFs holding this security.',
  'Dividend Yield': 'Dividend Yield - as published by the brand feed (trailing 12-month yield or the indicated yield from the regular distributions of a year), in %.',
  'SEC Yield': 'SEC Yield (30-Day) - the 30-day SEC yield when the issuer publishes one; a dash otherwise.',
  'Yield Basis': 'Yield Basis (metrics.dividendYieldBasis) - which definition stands behind the Dividend Yield: 12M official trailing 12-month yield, DIST official distribution rate, OFFC official yield (other definition), CALC computed trailing 12-month, IND indicated (regular distributions of a year / last close). A dash means the feed does not carry the basis yet. Hover a badge for the full text.',
  Frequency: 'Frequency - sortable payment cadence from the published distribution schedule: 01 - Monthly, 04 - Quarterly, 06 - Semi-annually, 12 - Annually; 00 denotes unavailable and 99 irregular.',
  'YTD Return': 'YTD Return - total return since the start of the year. Source and as-of date differ per brand: see the Source badge and Return As Of.',
  'TR 1Y': 'TR 1Y (1-Year Total Return) - cumulative total return over the past year, including reinvested distributions. Official NAV return when the issuer publishes one, otherwise derived or estimated (see Source).',
  'TR 3Y': 'TR 3Y (3-Year Total Return) - cumulative total return over 3 years, published or derived exactly from the 3Y CAGR.',
  'TR 5Y': 'TR 5Y (5-Year Total Return) - cumulative total return over 5 years, published or derived exactly from the 5Y CAGR.',
  'TR 10Y': 'TR 10Y (10-Year Total Return) - cumulative total return over 10 years, published or derived exactly from the 10Y CAGR.',
  'CAGR 3Y': 'CAGR 3Y - annualized total return over 3 years.',
  'CAGR 5Y': 'CAGR 5Y - annualized total return over 5 years.',
  'CAGR 10Y': 'CAGR 10Y - annualized total return over 10 years.',
  'Entry Score': 'Entry point score 0-100 (Stocks core scoring): drop from the 52-week high and the all-time high, 52-week range position, sigma from the 60-day mean; a percentile inside the fund category over all 29 brands (all ETFs when the category is small). Higher = a better entry point. A closed fund has none.',
  'Dividend Score': 'Dividend score 0-100 (Stocks core scoring): payment streak, no cuts in 10 years, 5-year dividend growth, yield; a percentile inside the fund category over all 29 brands. Payers only, a dash for a fund without dividends.',
  Why: 'Why the fund got its scores and status: archetype, the status rule and the notes of the scoring config (Stocks core). Sorts by the total score behind it. Hover a cell for the full text.',
  'SI Ann.': 'Since-inception annualized total return (blank when the issuer publishes none and the available history is insufficient).',
  Source: 'Source of the returns (metrics.returnsBasis). NAV = official issuer NAV total returns; market = official issuer total returns at market price; mixed = official with gaps derived or estimated; derived = computed from price or NAV history (an estimate, not a standardized figure); n/a = unavailable. Hover a badge for the full text.',
  'Return As Of': 'performanceAsOf - the date the returns are calculated as of (issuer table date, or the last price date for derived returns). Not the NAV date. A dash means unknown.',
  Inception: 'Fund inception date.',
  Exchange: 'Primary listing exchange.',
  Close: 'Most recent closing market price.',
  'Prem/Disc': 'Premium / Discount - closing price versus NAV (%).',
  Holdings: 'Rows in the fund\'s latest holdings file.',
  History: 'Rows in the fund\'s NAV / price history file.',
  'As Of': 'NAV / AUM as-of date.',
  'Ex-Date': 'Ex-dividend date of the latest distribution.',
  Dividend: 'Latest dividend per share.',
  Coupon: 'Bond annual coupon rate (%).',
  Maturity: 'Bond maturity date.',
  'Market Value': 'Position market value in local currency.',
  Section: 'Section - grouping of the overview metric (Fund, Cost, Price, Assets, Returns, Distributions, Holdings).',
  Metric: 'Metric - overview metric name.',
  Value: 'Overview metric value.',
  Date: 'History date.',
  'Market Price': 'Closing market price on that date.',
  'Premium/Discount': 'Premium / Discount - closing market price versus NAV on that date (%).',
  'Shares Outstanding': 'Fund shares outstanding on that date.',
  'Total Net Assets': 'Fund total net assets on that date (USD).',
};

// =========================================================================
// 2. DOM references, application state & compact catalog store
// =========================================================================

function byId(id: string): any {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element;
}

const el = {
  themeToggle: byId('theme-toggle'),
  tickerCount: byId('ticker-count'),
  subtitle: byId('app-subtitle'),
  brandWarning: byId('brand-warning'),
  searchInput: byId('search-input'),
  searchClearBtn: byId('search-clear-btn'),
  searchSuggest: byId('search-suggest'),
  tabsBar: byId('tabs-bar'),
  selectedTabsPanel: byId('selected-tabs-panel'),
  selectedTabsBar: byId('selected-tabs-bar'),
  copyBtn: byId('copy-btn'),
  exportCsvBtn: byId('export-csv-btn'),
  exportTxtBtn: byId('export-txt-btn'),
  resetBtn: byId('reset-btn'),
  blacklistBtn: byId('blacklist-btn'),
  blacklistPanel: byId('blacklist-panel'),
  blacklistInput: byId('blacklist-input'),
  blacklistAddBtn: byId('blacklist-add-btn'),
  blacklistClearBtn: byId('blacklist-clear-btn'),
  blacklistChips: byId('blacklist-chips'),
  blacklistEmpty: byId('blacklist-empty'),
  brandBtn: byId('brand-btn'),
  brandPanel: byId('brand-panel'),
  brandSummary: byId('brand-summary'),
  brandBadge: byId('brand-badge'),
  categoryBtn: byId('category-btn'),
  categoryPanel: byId('category-panel'),
  categorySummary: byId('category-summary'),
  categoryBadge: byId('category-badge'),
  filtersBtn: byId('filters-btn'),
  filtersSummary: byId('filters-summary'),
  filtersBadge: byId('filters-badge'),
  clearFiltersBtn: byId('clear-filters-btn'),
  rankBtn: byId('rank-btn'),
  rankSummary: byId('rank-summary'),
  staleToggle: byId('stale-toggle'),
  staleDays: byId('stale-days'),
  loadProgress: byId('load-progress'),
  tableHead: byId('table-head'),
  tableBody: byId('table-body'),
  tableScroll: byId('table-scroll'),
  busyOverlay: byId('busy-overlay'),
  busyLabel: byId('busy-label'),
  staticLoadSentinel: byId('static-load-sentinel'),
  staticLoadStatus: byId('static-load-status'),
  screenerPanel: byId('screener-panel'),
};

type AppState = {
  selected: Set<string>; // fund keys "Repo:TICKER"
  blacklist: Set<string>;
  hiddenBrands: Set<string>; // repos unchecked in the brand filter
  hiddenCategories: Set<string>; // categories unchecked in the category filter (empty = no category filtering)
  hiddenCols: Set<string>; // catalog columns unchecked in the Columns menu (empty = every column shown)
  hideStale: boolean;
  staleDays: number;
  filters: Record<string, Record<string, string>>; // scope (catalog, watchlist, holdings, history, distributions) -> column key -> filter expression
  typeOverrides: Record<string, Record<string, ColType>>; // scope -> column key -> type chosen with the header badge
  showFilters: boolean;
  stickyRank: boolean; // # = rank in the sorted table before the column filters (gaps when filters hide rows) instead of 1..N
  activeTab: ActiveTab;
  activeFundKey: string | null;
  queryByTab: Record<string, string>;
  sortKey: string;
  sortDir: SortDirection;
  // Last sort the user explicitly chose (column-header click) per tab.
  sortByTab: Record<string, { key: string; dir: SortDirection }>;
  loading: boolean;
  loadDone: number;
};

const state: AppState = {
  selected: new Set(),
  blacklist: new Set(),
  hiddenBrands: new Set(),
  hiddenCategories: new Set(),
  hiddenCols: new Set(),
  hideStale: false,
  staleDays: DEFAULT_STALE_DAYS,
  filters: {},
  typeOverrides: {},
  showFilters: true,
  stickyRank: false,
  activeTab: 'All',
  activeFundKey: null,
  queryByTab: {},
  sortKey: 'aumValue',
  sortDir: 'desc',
  sortByTab: {},
  loading: true,
  loadDone: 0,
};

// Per-brand loading bookkeeping (indexed like BRANDS).
const brandFunds: any[][] = BRANDS.map(() => []);
const brandGeneratedAt: Array<string | null> = BRANDS.map(() => null);
const brandStatus: BrandStatus[] = BRANDS.map(() => 'pending');
const brandError: string[] = BRANDS.map(() => '');

/**
 * Compact in-memory catalog. Sortable numerics live in Float64Arrays (NaN =
 * unavailable); brand, category, frequency and returns-basis class are small
 * integer dictionary ids. Rebuilt whenever a brand index changes; the raw feed
 * rows stay referenced only for the overview tab and display strings.
 */
type Store = {
  version: number;
  n: number;
  raw: any[];
  brandIdx: Uint8Array;
  catId: Uint16Array;
  categories: string[];
  basisCls: Float64Array; // classifyBasis: 1 official NAV, 2 official market price, 3 mixed, 4 derived, NaN none
  num: Record<string, Float64Array>;
  ticker: string[];
  name: string[];
  keys: string[];
  search: string[];
  brandText: string[];
  categoryText: string[];
  freqText: string[];
  yieldBasis: string[]; // metrics.dividendYieldBasis code per row, '' when the feed has none (or an unknown code)
  fields: Record<SearchField, string[]>; // lower-cased text per searchable field (field:value syntax)
  keyIndex: Map<string, number>;
  tickerIndex: Map<string, number[]>;
  rankCache: Record<string, Float64Array>;
};

let store: Store | null = null;
let storeVersion = 0;
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

// Holdings pipeline bookkeeping: per-fund in-flight meta.json dedupe, one
// serialized page-load chain per fund, per-fund completion flags powering the
// Watchlist "Loading... / N+" label, and the chunked rendering cursors.
const metaInFlight: Map<string, Promise<any>> = new Map();
const holdingsChains: Map<string, Promise<void>> = new Map();
const holdingsComplete = new Set<string>();
const holdingsInFlight = new Set<string>();
const holdingsFailed = new Set<string>(); // fetch failed: not complete, loaded again by Retry on the Watchlist or when the fund is selected again
const metaFailures = new Set<string>();
let watchlistChunkSig = '';
let watchlistRenderedCount = 0;
let watchlistRefreshTimer: any = null;
let catalogChunkSig = '';
let catalogRenderedCount = 0;
let catalogVisibleIds: number[] = [];

type SheetEntry = {
  headers: string[];
  rows: string[][];
  nextPage: number;
  manifest: any;
  loading: boolean;
};

const fundMetaCache: Map<string, any> = new Map();
const sheetState: Map<string, SheetEntry> = new Map();
let sheetGeneration = 0;

// =========================================================================
// 3. Theme, storage & small helpers
// =========================================================================

// ---- ui-std theme: start (ui-std theme-block.tsx, ported by theme.ts) ----
// Pattern theme-toggle (.claude/docs/patterns/theme-toggle): one button cycles light -> dark -> system -> light.
// system follows the OS setting live and carries an "A" on the icon; the icon is the theme in use (sun = light, moon = dark).
// ?theme=dark|light in the address wins until the first click and is never saved (a page shown in a frame takes its host's theme).
// The boot script in index.html repeats themeIsDark() before the first paint; ui-std theme.test.ts keeps both in step
const DEFAULT_THEME_MODE = 'system';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function isThemeMode(value: unknown): boolean {
  return value === 'light' || value === 'dark' || value === 'system';
}

function nextThemeMode(mode: string): string {
  return mode === 'light' ? 'dark' : mode === 'dark' ? 'system' : 'light';
}

function isDarkTheme(mode: string, systemDark: boolean): boolean {
  return mode === 'system' ? systemDark : mode === 'dark';
}

function themeIcon(mode: string, systemDark: boolean): { icon: string; auto: boolean } {
  return { icon: isDarkTheme(mode, systemDark) ? '🌙' : '☀️', auto: mode === 'system' };
}

function themeTitle(mode: string, systemDark: boolean): string {
  if (mode === 'light') return 'Light theme. Click: dark theme';
  if (mode === 'dark') return 'Dark theme. Click: system theme';
  return systemDark ? 'System theme, now dark. Click: light theme' : 'System theme, now light. Click: light theme';
}

function forcedTheme(search: string): string | null {
  let value: string | null = null;
  try { value = new URLSearchParams(search).get('theme'); } catch { value = null; }
  return value === 'dark' || value === 'light' ? value : null;
}

function readThemeMode(): string {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return isThemeMode(value) ? String(value) : DEFAULT_THEME_MODE;
  } catch {
    return DEFAULT_THEME_MODE;
  }
}

function saveThemeMode(mode: string): void {
  try { localStorage.setItem(THEME_KEY, mode); } catch { /* blocked storage: the choice lives until reload */ }
}

const themeState = { mode: DEFAULT_THEME_MODE, systemDark: false, forced: forcedTheme(location.search) };
// called with the new look after it changed (Stocks redraws its ticker page and the frame inside it)
const themeListeners: Array<(dark: boolean) => void> = [];
// an app with translations replaces it (Stocks: text => t(text)); the English title is the key
let themeWords: (text: string) => string = text => text;

function themeIsDark(): boolean {
  return themeState.forced ? themeState.forced === 'dark' : isDarkTheme(themeState.mode, themeState.systemDark);
}

function paintTheme(dark: boolean): void {
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.backgroundColor = dark ? '#0f172a' : '#f8fafc';
  root.style.colorScheme = dark ? 'dark' : 'light';
}

function applyTheme(): void {
  const dark = themeIsDark();
  const root = document.documentElement;
  const changed = root.classList.contains('dark') !== dark;
  paintTheme(dark);
  root.dataset.themeMode = themeState.mode;
  const button = el.themeToggle;
  const icon = themeState.forced ? { icon: dark ? '🌙' : '☀️', auto: false } : themeIcon(themeState.mode, themeState.systemDark);
  const title = themeWords(themeState.forced ? (dark ? 'Dark theme. Click: system theme' : 'Light theme. Click: dark theme') : themeTitle(themeState.mode, themeState.systemDark));
  button.textContent = icon.icon;
  if (icon.auto) {
    const badge = document.createElement('span');
    badge.className = 'theme-auto';
    badge.setAttribute('aria-hidden', 'true');
    badge.setAttribute('data-auto', '');
    badge.textContent = 'A';
    button.appendChild(badge);
  }
  button.title = title;
  button.setAttribute('aria-label', title);
  button.setAttribute('data-theme-button', themeState.forced ? themeState.forced : themeState.mode);
  if (changed) themeListeners.forEach(listener => listener(dark));
}

function cycleTheme(): void {
  themeState.mode = themeState.forced ? nextThemeMode(themeState.forced) : nextThemeMode(themeState.mode);
  themeState.forced = null;
  saveThemeMode(themeState.mode);
  applyTheme();
}

function setupTheme(): void {
  themeState.mode = readThemeMode();
  let query: MediaQueryList | null = null;
  try { query = window.matchMedia(DARK_QUERY); } catch { query = null; }
  if (query) {
    themeState.systemDark = query.matches;
    query.addEventListener('change', event => { themeState.systemDark = event.matches; applyTheme(); });
  }
  // another tab of this app, or the investments shell, saved a mode under this app's key: follow it, write nothing
  window.addEventListener('storage', event => {
    if (event.key !== THEME_KEY || themeState.forced) return;
    themeState.mode = isThemeMode(event.newValue) ? String(event.newValue) : DEFAULT_THEME_MODE;
    applyTheme();
  });
  // paper is always light
  window.addEventListener('beforeprint', () => paintTheme(false));
  window.addEventListener('afterprint', () => applyTheme());
  el.themeToggle.addEventListener('click', cycleTheme);
  applyTheme();
}
// ---- ui-std theme: end ----

function lsGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}

function lsSet(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* quota, private mode or blocked storage */ }
}

function lsRemove(key: string): void {
  try { localStorage.removeItem(key); } catch { /* blocked storage */ }
}

function lsGetJson(key: string, fallback: any): any {
  try {
    const raw = lsGet(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  }[char] || char));
}

function numberOrNull(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '' || value.trim() === '-') return null;
  const parsed = Number(value.replace(/[$,%\s,]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function numberCell(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? '' : String(parsed);
}

function nanToNull(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}

function formatPercent(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null ? DASH : `${parsed.toFixed(2)}%`;
}

function formatDividendFrequency(value: unknown): string {
  const raw = String(value ?? '').trim();
  const normalized = raw.toLowerCase().replace(/[‐‑‒–—]/g, '-').replace(/\s+/g, ' ');
  if (!normalized || /^[\s-]+$/.test(normalized) || /^00\s*-\s*-+$/.test(normalized)) return '00 - None';
  if (normalized === 'monthly') return '01 - Monthly';
  if (normalized === 'quarterly') return '04 - Quarterly';
  if (normalized === 'semi-annual' || normalized === 'semi-annually' || normalized === 'semiannual' || normalized === 'semiannually') return '06 - Semi-annually';
  if (normalized === 'annual' || normalized === 'annually') return '12 - Annually';
  if (normalized === 'weekly') return '52 - Weekly';
  if (normalized === 'none') return '00 - None';
  if (normalized === 'unknown') return '00 - Unknown';
  if (normalized === 'irregular') return '99 - Irregular';
  return raw;
}

function formatInteger(value: unknown): string {
  const parsed = numberOrNull(value);
  return parsed === null || parsed === 0 ? DASH : parsed.toLocaleString('en-US');
}

function formatMoney(value: unknown): string {
  const parsed = numberOrNull(value);
  if (parsed === null) return DASH;
  if (Math.abs(parsed) >= 1e12) return `$${(parsed / 1e12).toFixed(2)}T`;
  if (Math.abs(parsed) >= 1e9) return `$${(parsed / 1e9).toFixed(2)}B`;
  if (Math.abs(parsed) >= 1e6) return `$${(parsed / 1e6).toFixed(2)}M`;
  if (Math.abs(parsed) >= 1e3) return `$${(parsed / 1e3).toFixed(2)}K`;
  return `$${parsed.toFixed(2)}`;
}

function sanitizeTicker(value: unknown): string {
  return String(value ?? '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function normalizeSearchText(value: string): string {
  return value.trim().toLowerCase();
}

function parseDateTs(value: unknown): number {
  if (typeof value !== 'string' || !/\d/.test(value)) return NaN;
  const day = parseDatePart(value); // UTC midnight, as the date filters compare; Date.parse reads `Dec 22 2026` as local midnight
  if (Number.isFinite(day)) return day;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? NaN : parsed;
}

function fundKey(repo: string, ticker: string): string {
  return `${repo}:${ticker}`;
}

function keyTicker(key: string): string {
  return key.slice(key.indexOf(':') + 1);
}

function keyRepo(key: string): string {
  return key.slice(0, key.indexOf(':'));
}

function brandByRepo(repo: string): Brand | null {
  return BRANDS.find(brand => brand.repo === repo) || null;
}

function getHeaderTooltip(header: string): string {
  if (!header) return '';
  if (COLUMN_TOOLTIPS[header]) return COLUMN_TOOLTIPS[header];
  const clean = String(header).trim();
  const keys = Object.keys(COLUMN_TOOLTIPS);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key.toLowerCase() === clean.toLowerCase()) return COLUMN_TOOLTIPS[key];
  }
  return clean;
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fall through to the legacy path.
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  textarea.remove();
  return ok;
}

function downloadText(text: string, fileName: string, mime: string): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000); // revoking at once can abort the download in Safari and Firefox
}

const PLAIN_NUMBER = /^[+-]?[$€£¥]?(\d[\d,]*\.?\d*|\.\d+)(e[+-]?\d+)?[%x]?$/i; // -5, -1,234.50, -$1,234.50, -9.28E-7, +1.2%, -2x

/** Spreadsheet formula injection guard: a text cell that starts with = + - @ TAB or CR gets a leading apostrophe (plain numbers and the - or -- of an empty cell are left alone). */
function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) && !/^--?$/.test(value) && !PLAIN_NUMBER.test(value) ? `'${value}` : value;
}

function toCsv(rows: string[][]): string {
  return rows
    .map(row => row.map(cell => {
      const value = neutralizeFormula(String(cell ?? ''));
      return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
    }).join(','))
    .join('\r\n');
}

function exportFileName(scope: string, extension: string): string {
  const stamp = new Date(wallClockNow()).toISOString().slice(0, 10); // the day of the browser clock
  return `etfs-hub-${scope.toLowerCase().replace(/\s+/g, '-')}-${stamp}.${extension}`;
}

function setStatus(message: string, tone: 'info' | 'success' | 'error'): void {
  console.debug(`[${tone}] ${message}`);
}

// =========================================================================
// 3b. Column types, auto-detection and the column filter engine (pure, no DOM)
// =========================================================================

/**
 * Every column of a table has a type that decides how its cells are compared:
 * text, number, percentage, money, date, date and time, or time of day. The type
 * is detected from a sample of the cell texts (80% of the filled cells must
 * agree) and can be overridden per column with the badge in the header.
 *
 * Filter expressions (one input under every column header):
 *   - the same grammar in every mode: space = AND, comma = OR, a leading ! = NOT,
 *     the words and, && = AND and or, || = OR between conditions (owner 2026-12-08; "or" in quotes is the word),
 *     ? = the value is empty or unavailable, !? = it has a value
 *   - text: word (contains), "two words", =exact, ^starts, ends$, /regex/
 *   - number, percentage, money: ranges 10..50 / ..50 / 10.. (both ends included; the short form of
 *     >=10 <=50), an end left out with > before the start or < before the end: >10..50, 10..<50,
 *     >10..<50 (= >10 <50), ..<50 (owner 2026-12-08); a trailing + or - is an open range with its end
 *     included: 10+ = 10.., 50- = ..50, so 10+ 50- = 10..50 (owner 2026-12-08); >10 >=10 <50 <=50 =22 !=22,
 *     K M B T suffixes (>10B), an optional $ or %
 *   - date, date and time: the same operators and ranges over dates written as 2024,
 *     2024-06, 2024-06-15 or 2024-06-15T14:30; a partial date is the whole period
 *     (=2024 is the whole year), keywords today, yesterday, tomorrow, now and relative
 *     offsets -7d, +2w, -3m, -1y
 *   - time: >09:30, 09:30..16:00, =12:00 (ranges of dates and times take > and <, + and - the same way)
 *   Values that are unavailable match only ? and negated conditions.
 */
type ColType = 'string' | 'number' | 'percent' | 'currency' | 'date' | 'datetime' | 'time';

const ALL_COL_TYPES: ColType[] = ['string', 'number', 'percent', 'currency', 'date', 'datetime', 'time'];

const COL_TYPE_LABELS: Record<ColType, string> = { string: 'ABC', number: '123', percent: '%', currency: '$', date: 'D', datetime: 'DT', time: 'T' };

const COL_TYPE_NAMES: Record<ColType, string> = { string: 'text', number: 'number', percent: 'percentage', currency: 'money', date: 'date', datetime: 'date and time', time: 'time of day' };

const COL_TYPE_CLASSES: Record<ColType, string> = {
  string: 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300',
  number: 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300',
  percent: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300',
  currency: 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300',
  date: 'bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300',
  datetime: 'bg-fuchsia-100 dark:bg-fuchsia-900/50 text-fuchsia-700 dark:text-fuchsia-300',
  time: 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300',
};

const COL_TYPE_PLACEHOLDERS: Record<ColType, string> = {
  string: 'apple !pie', number: '10..50', percent: '5..20', currency: '>1B', date: '>2024-06', datetime: '>2024-06-01T09:30', time: '09:30..16:00',
};

/**
 * The help of a filter (the title of its input and the Guide), one example a line with what it does after " - "
 * (owner 2026-12-07: "each example we can put as a separate line in tooltip, so it will be clean that comma is not a
 * divider for filter examples"): a comma appears only inside an example, where it is part of that one filter (OR)
 */
const COL_TYPE_HELP: Record<ColType, string> = {
  string: [
    'Text filter, one example a line:',
    'apple pie - a space = AND: both words',
    'apple,pear - a comma = OR: either word',
    'apple and pie - and or && = a space (AND)',
    'apple or pear - or or || = a comma (OR)',
    '"or" - the word or itself (quoted)',
    '!apple - without the word (NOT)',
    '"apple pie" - the exact phrase',
    '=apple - exactly this text',
    '^app - starts with',
    'pie$ - ends with',
    '/^a.*e$/ - a regular expression',
    '? - empty',
    '!? - has a value',
  ].join('\n'),
  number: [
    'Number filter, one example a line:',
    '10..50 - from 10 to 50 (10 and 50 included)',
    '..50 - up to 50 (50 included)',
    '10.. - from 10 (10 included)',
    '10+ - 10 and above (same as 10..)',
    '50- - 50 and below (same as ..50)',
    '10+ 50- - a space = AND: same as 10..50',
    '>10..50 - above 10 up to 50 (10 left out)',
    '10..<50 - from 10 below 50 (50 left out)',
    '..<50 - below 50',
    '>10 - above 10 (also >= < <= =22 !=22)',
    '>1.5K - suffixes K M B T',
    '>10 <50 - a space = AND: above 10 and below 50 (10 and 50 excluded)',
    '<10,>50 - a comma = OR: below 10 or above 50',
    '>10 and <50 - and or && = a space (AND)',
    '<10 or >50 - or or || = a comma (OR)',
    '!10..50 - NOT: outside 10 to 50',
    '? - unavailable',
    '!? - available',
  ].join('\n'),
  percent: [
    'Percentage filter, one example a line:',
    '10..15 - from 10% to 15% (10% and 15% included)',
    '>10..15 - above 10% up to 15% (10% left out)',
    '5+ - 5% and above (5% included)',
    '0- - 0% and below (0% included)',
    '..<0 - below 0%',
    '>5 - above 5%',
    '=12.5 - rounds like the shown value',
    '>5 <20 - a space = AND: above 5% and below 20% (5% and 20% excluded)',
    '<0,>10 - a comma = OR: below 0% or above 10%',
    '!10..15 - NOT: outside 10% to 15%',
    '? - unavailable',
    '!? - available',
  ].join('\n'),
  currency: [
    'Money filter, one example a line:',
    '10..20 - from $10 to $20 ($10 and $20 included)',
    '>10..<20 - above $10 and below $20 (both left out)',
    '..500M - up to 500 million (500 million included)',
    '1B+ - 1 billion and above (1 billion included)',
    '500M- - 500 million and below (same as ..500M)',
    '>1B - above 1 billion (suffixes K M B T)',
    '>$1B - the same: the $ is optional',
    '>10 <50 - a space = AND: above $10 and below $50 ($10 and $50 excluded)',
    '<10,>50 - a comma = OR: below $10 or above $50',
    '!10..20 - NOT: outside $10 to $20',
    '? - unavailable',
    '!? - available',
  ].join('\n'),
  date: [
    'Date filter, one example a line:',
    '>2024-06-01 - after the day',
    '2024 - the whole year',
    '2024-06 - the whole month',
    '2024-01..2024-06 - from January to June 2024',
    '2024-01..<2024-06 - from January until June 2024 (June left out)',
    '2024-06+ - from June 2024 on (June included)',
    '2024- - up to the end of 2024',
    'today - also yesterday',
    '-7d.. - the last 7 days (d w m y = days weeks months years; + ahead)',
    '>2024-01 <2024-07 - a space = AND: both hold',
    '2024-01,2024-03 - a comma = OR: January or March',
    '!2024 - NOT: outside 2024',
    '? - empty',
  ].join('\n'),
  datetime: [
    'Date and time filter, one example a line:',
    '>2024-06-01T09:30 - after that minute',
    '2024-06-01 - the whole day',
    '2024-01..2024-06 - from January to June 2024',
    '2024-06-01+ - from that day on (the day included)',
    'today - the whole day of today',
    '-7d.. - the last 7 days',
    '>2024-06-01T09:30 <2024-06-01T16:00 - a space = AND: both hold',
    '2024-06-01,2024-06-03 - a comma = OR: either day',
    '!today - NOT: any day but today',
    '? - empty',
  ].join('\n'),
  time: [
    'Time filter, one example a line:',
    '09:30..16:00 - from 09:30 to 16:00 (both minutes included)',
    '09:30..<16:00 - from 09:30 until 16:00 (16:00 left out)',
    '16:00+ - from 16:00 on (16:00 included)',
    '09:30- - up to 09:30 (09:30 included)',
    '>09:30 - after 09:30',
    '=12:00 - the whole minute',
    '>09:30 <16:00 - a space = AND: both hold',
    '<09:30,>16:00 - a comma = OR: before 09:30 or after 16:00',
    '!12:00 - NOT: any minute but 12:00',
    '? - empty',
  ].join('\n'),
};

const FILTER_DAY_MS = 86400000;
const EMPTY_CELLS = new Set(['', '-', '--', '–', '—', 'n/a', 'na', 'null', 'none', 'nan']);
const TYPE_SAMPLE_SIZE = 60;
const TYPE_AGREEMENT = 0.8;
const MONTH_ABBR = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MAGNITUDES: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 };

function isEmptyCell(value: string): boolean {
  return EMPTY_CELLS.has(value.trim().toLowerCase());
}

function monthFromName(name: string): number {
  const lower = name.toLowerCase().replace(/\.$/, '');
  const abbr = MONTH_ABBR.indexOf(lower === 'sept' ? 'sep' : lower);
  return abbr >= 0 ? abbr : MONTH_FULL.indexOf(lower);
}

/** UTC milliseconds of a calendar date; NaN when the date does not exist (2024-02-30). */
function utcMs(year: number, month: number, day: number): number {
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? time : NaN;
}

/** Date in one of the common written forms, as UTC midnight milliseconds; NaN when the text is not a date. */
function parseDatePart(text: string): number {
  const value = text.trim();
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(value);
  if (m) return utcMs(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(value); // US month/day/year unless the first number cannot be a month
  if (m) {
    const first = Number(m[1]);
    const second = Number(m[2]);
    const year = m[3].length === 2 ? (Number(m[3]) < 70 ? 2000 : 1900) + Number(m[3]) : Number(m[3]);
    return first > 12 ? utcMs(year, second, first) : utcMs(year, first, second);
  }
  m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(value);
  if (m) return utcMs(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{1,2})[-\s]([A-Za-z]{3,9})\.?[-\s,]*(\d{4})$/.exec(value);
  if (m && monthFromName(m[2]) >= 0) return utcMs(Number(m[3]), monthFromName(m[2]) + 1, Number(m[1]));
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/.exec(value);
  if (m && monthFromName(m[1]) >= 0) return utcMs(Number(m[3]), monthFromName(m[1]) + 1, Number(m[2]));
  return NaN;
}

/** Time of day in seconds since midnight (24-hour or AM/PM); NaN when the text is not a time. */
function parseTimePart(text: string): number {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d+))?)?\s*([AaPp][Mm])?$/.exec(text.trim());
  if (!m) return NaN;
  let hours = Number(m[1]);
  const minutes = Number(m[2]);
  const seconds = m[3] === undefined ? 0 : Number(m[3]);
  if (m[5]) {
    if (hours < 1 || hours > 12) return NaN;
    hours = (hours % 12) + (m[5].toLowerCase() === 'pm' ? 12 : 0);
  }
  if (hours > 23 || minutes > 59 || seconds > 59) return NaN;
  return hours * 3600 + minutes * 60 + seconds + (m[4] ? Number(`0.${m[4]}`) : 0);
}

type Temporal = { kind: 'date' | 'datetime' | 'time'; value: number };

/** A date (UTC midnight ms), a date with a time (UTC ms, an offset such as Z or +02:00 is honored) or a time of day (seconds). */
function parseTemporal(raw: string): Temporal | null {
  const text = raw.trim();
  if (!text) return null;
  const time = parseTimePart(text);
  if (Number.isFinite(time)) return { kind: 'time', value: time };
  const date = parseDatePart(text);
  if (Number.isFinite(date)) return { kind: 'date', value: date };
  const m = /^(.+?)(?:T|\s+)(\d{1,2}:\d{2}(?::\d{2}(?:[.,]\d+)?)?(?:\s*[AaPp][Mm])?)\s*(Z|[+-]\d{2}:?\d{2})?$/.exec(text);
  if (!m) return null;
  const day = parseDatePart(m[1]);
  const clock = parseTimePart(m[2]);
  if (!Number.isFinite(day) || !Number.isFinite(clock)) return null;
  let ms = day + clock * 1000;
  if (m[3] && m[3] !== 'Z') {
    const digits = m[3].slice(1).replace(':', '');
    ms -= (m[3][0] === '-' ? -1 : 1) * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2))) * 60000;
  }
  return { kind: 'datetime', value: ms };
}

type Magnitude = { value: number; decimals: number; scale: number; percent: boolean; currency: boolean };

/** $1,234.50, (12.5), -3.2%, 5B, +1.2 pp, 12x, 9.28E-7: the number with the precision and the unit it was written with. */
function parseMagnitude(raw: string): Magnitude | null {
  let text = raw.trim();
  let negative = false;
  const paren = /^\((.*)\)$/.exec(text);
  if (paren) { negative = true; text = paren[1].trim(); }
  // scientific notation has one digit before the point and a short exponent, so a CUSIP such as 03783E100 stays text
  const m = /^([+-]?)\s*([$€£¥]?)\s*([+-]?)\s*(?:(\d(?:\.\d+)?)e([+-]?\d{1,2})|(\d[\d,]*(?:\.\d*)?|\.\d+)\s*([kmbt])?)\s*(%|pp|bp|x)?$/i.exec(text);
  if (!m) return null;
  if (m[1] === '-' || m[3] === '-') negative = !negative;
  const digits = m[4] ?? m[6].replace(/,/g, '');
  const scale = m[5] ? 10 ** Number(m[5]) : m[7] ? MAGNITUDES[m[7].toLowerCase()] : 1;
  const value = m[5] ? Number(`${digits}e${m[5]}`) : Number(digits) * scale;
  if (!Number.isFinite(value)) return null;
  return { value: negative ? -value : value, decimals: digits.includes('.') ? digits.length - digits.indexOf('.') - 1 : 0, scale, percent: m[8] === '%', currency: m[2] !== '' };
}

/** The sortable and filterable number behind a cell text for its column type; NaN when there is none. */
function parseCellValue(text: string, type: ColType): number {
  if (type === 'string') return NaN;
  if (type === 'number' || type === 'percent' || type === 'currency') {
    const magnitude = parseMagnitude(text);
    return magnitude ? magnitude.value : NaN;
  }
  const temporal = parseTemporal(text);
  if (!temporal) return NaN;
  if (type === 'time') return temporal.kind === 'time' ? temporal.value : NaN;
  if (temporal.kind === 'time') return NaN;
  if (type === 'date') return Math.floor(temporal.value / 86400000) * 86400000;
  return temporal.value;
}

/** Detects the type of a column from sample cell texts: 80% of the filled cells must agree, otherwise text. */
function detectColType(samples: string[]): ColType {
  const values = samples.map(sample => String(sample ?? '').trim()).filter(value => !isEmptyCell(value)).slice(0, TYPE_SAMPLE_SIZE);
  if (!values.length) return 'string';
  const need = Math.ceil(values.length * TYPE_AGREEMENT);
  const count = { date: 0, datetime: 0, time: 0, percent: 0, currency: 0, number: 0 };
  values.forEach(value => {
    const temporal = parseTemporal(value);
    if (temporal) { count[temporal.kind] += 1; return; }
    const magnitude = parseMagnitude(value);
    if (!magnitude) return;
    if (magnitude.percent) count.percent += 1;
    else if (magnitude.currency) count.currency += 1;
    else count.number += 1;
  });
  if (count.date + count.datetime >= need) return count.datetime > 0 ? 'datetime' : 'date';
  if (count.time >= need) return 'time';
  if (count.percent >= need) return 'percent';
  if (count.currency >= need || count.currency + count.number >= need && count.currency > 0) return 'currency';
  if (count.number >= need) return 'number';
  return 'string';
}

// ---- filter expressions ---------------------------------------------------------

/**
 * A comma inside a number of a numeric column, 1,000 or $1,234.50, is part of it, not an OR: one to three digits before, three after.
 * `5, 100` with a space is still 5 or 100, and `10..50,100..200` two ranges
 */
function isThousandsComma(before: string, rest: string): boolean {
  if (!/(^|\.\.|[^\d.,])[1-9]\d{0,2}(,\d{3})*$/.test(before) || !/^,\d{3}(?!\d)/.test(rest)) return false;
  return !(before.includes('..') && /^[\d,.]*?\.\./.test(rest));
}

type FilterToken = { op: string; text: string; neg: boolean; quoted: boolean; regex: boolean; flags: string };

/** Splits an expression into AND tokens grouped by commas (OR groups); quotes keep spaces, !/>= prefixes may precede a quote. */
function tokenizeFilter(input: string, type: ColType = 'string'): FilterToken[][] {
  const numeric = type === 'number' || type === 'percent' || type === 'currency';
  const groups: FilterToken[][] = [[]];
  let i = 0;
  const length = input.length;
  while (i < length) {
    const char = input[i];
    if (char === ' ' || char === '\t') { i += 1; continue; }
    if (char === ',') { groups.push([]); i += 1; continue; }
    let neg = false;
    if (char === '!') { neg = true; i += 1; }
    let prefix = '';
    const op = /^(>=|<=|!=|==|=|>|<|\^)/.exec(input.slice(i));
    if (op) { prefix = op[1]; i += prefix.length; }
    let text = '';
    let quoted = false;
    let regex = false;
    let flags = '';
    if (input[i] === '"' || input[i] === "'") {
      const quote = input[i];
      quoted = true;
      i += 1;
      while (i < length && input[i] !== quote) { text += input[i]; i += 1; }
      if (i < length) i += 1;
    } else if (input[i] === '/' && prefix === '') {
      const end = input.indexOf('/', i + 1);
      if (end > i) {
        regex = true;
        text = input.slice(i + 1, end);
        i = end + 1;
        while (i < length && /[a-z]/i.test(input[i])) { flags += input[i]; i += 1; }
      }
    }
    if (!quoted && !regex) {
      while (i < length && input[i] !== ' ' && input[i] !== '\t' && (input[i] !== ',' || numeric && isThousandsComma(text, input.slice(i)))) { text += input[i]; i += 1; }
    }
    const word = !neg && prefix === '' && !quoted && !regex ? text.toLowerCase() : '';
    if (word === 'and' || word === '&&') continue;
    if (word === 'or' || word === '||') { groups.push([]); continue; }
    const token = { op: prefix, text, neg, quoted, regex, flags };
    if (token.text !== '' || token.op !== '' || token.neg || token.quoted || token.regex) groups[groups.length - 1].push(token);
  }
  return groups.filter(group => group.length > 0);
}

type Interval = { lo: number; hi: number };
type Condition =
  | { kind: 'empty'; neg: boolean }
  | { kind: 'text'; mode: 'contains' | 'exact' | 'starts' | 'ends' | 'regex'; value: string; re: RegExp | null; neg: boolean }
  | { kind: 'cmp'; op: '=' | '>' | '>=' | '<' | '<=' | 'range'; a: Interval | null; b: Interval | null; aOpen: boolean; bOpen: boolean; temporal: boolean; neg: boolean };

type CompiledFilter = { ok: true; test: (num: number, text: string) => boolean } | { ok: false; error: string };

function startOfUtcDay(ms: number): number {
  return Math.floor(ms / FILTER_DAY_MS) * FILTER_DAY_MS;
}

/**
 * The wall clock of the browser as UTC milliseconds, the way a written date or time is read: at 20:30 in New York the
 * words today, yesterday and now mean the New York day and hour, not the UTC ones (already tomorrow there)
 */
function wallClockNow(at: Date = new Date()): number {
  return at.getTime() - at.getTimezoneOffset() * 60000;
}

/** A UTC midnight moved by whole months; a day the month does not have is its last day (March 31 minus 1 month is February 28). */
function shiftMonths(ms: number, months: number): number {
  const date = new Date(ms);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.getTime();
}

/** A written date or time as the half-open interval [lo, hi) it denotes (2024 is the whole year); null when it is not valid for the column type. */
function temporalInterval(text: string, type: ColType, now: number): Interval | null {
  const word = text.trim().toLowerCase();
  if (type === 'time') {
    if (word === 'now') { const t = (now % FILTER_DAY_MS) / 1000; return { lo: t, hi: t + 1 }; }
    const t = parseTimePart(word);
    if (!Number.isFinite(t)) return null;
    return { lo: t, hi: t + (/^\d{1,2}:\d{2}(?:\s*[ap]m)?$/.test(word) ? 60 : 1) };
  }
  const today = startOfUtcDay(now);
  if (word === 'now') return { lo: now, hi: now + 1 };
  if (word === 'today') return { lo: today, hi: today + FILTER_DAY_MS };
  if (word === 'yesterday') return { lo: today - FILTER_DAY_MS, hi: today };
  if (word === 'tomorrow') return { lo: today + FILTER_DAY_MS, hi: today + 2 * FILTER_DAY_MS };
  const relative = /^([+-]?)(\d+)\s*([dwmy])$/.exec(word);
  if (relative) {
    const amount = (relative[1] === '-' ? -1 : 1) * Number(relative[2]);
    const unit = relative[3];
    const lo = unit === 'd' ? today + amount * FILTER_DAY_MS : unit === 'w' ? today + amount * 7 * FILTER_DAY_MS : shiftMonths(today, unit === 'm' ? amount : amount * 12);
    return { lo, hi: lo + FILTER_DAY_MS };
  }
  let m = /^(\d{4})$/.exec(word);
  if (m) return { lo: utcMs(Number(m[1]), 1, 1), hi: utcMs(Number(m[1]) + 1, 1, 1) };
  m = /^(\d{4})[-/.](\d{1,2})$/.exec(word);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    if (month < 1 || month > 12) return null;
    return { lo: utcMs(year, month, 1), hi: month === 12 ? utcMs(year + 1, 1, 1) : utcMs(year, month + 1, 1) };
  }
  const temporal = parseTemporal(text);
  if (!temporal || temporal.kind === 'time') return null;
  if (temporal.kind === 'date') return { lo: temporal.value, hi: temporal.value + FILTER_DAY_MS };
  if (type === 'date') { const day = startOfUtcDay(temporal.value); return { lo: day, hi: day + FILTER_DAY_MS }; }
  return { lo: temporal.value, hi: temporal.value + (/\d{1,2}:\d{2}:\d{2}/.test(text) ? 1000 : 60000) };
}

/** A written number as an interval: [value - half, value + half) for equality (matches the precision it was written with), the exact point otherwise. */
function numericInterval(text: string): Interval | null {
  const magnitude = parseMagnitude(text);
  if (!magnitude) return null;
  const half = 0.5 * 10 ** -magnitude.decimals * magnitude.scale;
  return { lo: magnitude.value - half, hi: magnitude.value + half };
}

function pointOf(interval: Interval): number {
  return (interval.lo + interval.hi) / 2;
}

function compileCondition(token: FilterToken, type: ColType, now: number): Condition | string {
  const text = token.text;
  if (!token.quoted && !token.regex && token.op === '' && text === '?') return { kind: 'empty', neg: token.neg };
  if (type === 'string') {
    if (token.regex) {
      const flags = token.flags.replace(/[gy]/g, ''); // g and y keep a position between cells and skip matches
      try { return { kind: 'text', mode: 'regex', value: text, re: new RegExp(text, flags === '' ? 'i' : flags), neg: token.neg }; } catch { return `invalid regular expression /${text}/`; }
    }
    const lower = text.toLowerCase();
    if (token.op === '=' || token.op === '==') return { kind: 'text', mode: 'exact', value: lower, re: null, neg: token.neg };
    if (token.op === '^') return { kind: 'text', mode: 'starts', value: lower, re: null, neg: token.neg };
    if (token.op === '' && !token.quoted && lower.length > 1 && lower.endsWith('$')) return { kind: 'text', mode: 'ends', value: lower.slice(0, -1), re: null, neg: token.neg };
    return { kind: 'text', mode: 'contains', value: token.op + lower, re: null, neg: token.neg };
  }
  const temporal = type === 'date' || type === 'datetime' || type === 'time';
  const literal = (value: string): Interval | null => (temporal ? temporalInterval(value, type, now) : numericInterval(value));
  // a trailing + or - is an open range with its end included (owner 2026-12-08: "for 10.. should be 10+ and for <10
  // should be 10-", then 10- = ..10 so + and - differ only in direction): 10+ = 10.., 10- = ..10; with .. it is a range end
  const open = token.op === '' && !text.includes('..') ? /^(.+?)([+-])$/.exec(text) : null;
  if (open) {
    const end = literal(open[1]);
    if (!end) return `cannot read "${open[1]}" as ${COL_TYPE_NAMES[type]}`;
    return { kind: 'cmp', op: 'range', a: open[2] === '+' ? end : null, b: open[2] === '-' ? end : null, aOpen: false, bOpen: false, temporal, neg: token.neg };
  }
  // a range: both ends included, > before the start or < before the end leaves that end out (owner 2026-12-08:
  // ">5..9 ... more than 5 to 9 including or ..<6 ... until 6"); >= and <= are the included ends written out
  const range = token.op === '' || token.op === '>' || token.op === '>=' ? /^(.*?)\.\.(.*)$/.exec(text) : null;
  if (range && (range[1] !== '' || range[2] !== '')) {
    if (token.op !== '' && range[1] === '') return `"${token.op}" needs a start before ..`;
    const endOp = /^(<=|<)/.exec(range[2]);
    const end = endOp ? range[2].slice(endOp[1].length) : range[2];
    if (endOp && end === '') return `"${endOp[1]}" needs an end after ..`;
    const a = range[1] === '' ? null : literal(range[1]);
    const b = end === '' ? null : literal(end);
    if (range[1] !== '' && !a) return `cannot read "${range[1]}" as ${COL_TYPE_NAMES[type]}`;
    if (end !== '' && !b) return `cannot read "${end}" as ${COL_TYPE_NAMES[type]}`;
    return { kind: 'cmp', op: 'range', a, b, aOpen: token.op === '>', bOpen: endOp !== null && endOp[1] === '<', temporal, neg: token.neg };
  }
  const interval = literal(text);
  if (!interval) return `cannot read "${text}" as ${COL_TYPE_NAMES[type]}`;
  const op = token.op === '' || token.op === '==' ? '=' : token.op;
  if (op === '=' || op === '>' || op === '>=' || op === '<' || op === '<=') return { kind: 'cmp', op, a: interval, b: null, aOpen: false, bOpen: false, temporal, neg: token.neg };
  return `unknown operator "${token.op}"`;
}

function evalCondition(condition: Condition, type: ColType, num: number, text: string): boolean {
  if (condition.kind === 'empty') {
    const empty = type === 'string' ? isEmptyCell(text) : Number.isNaN(num);
    return condition.neg ? !empty : empty;
  }
  if (condition.kind === 'text') {
    let hit: boolean;
    if (condition.mode === 'exact') hit = text === condition.value;
    else if (condition.mode === 'starts') hit = text.startsWith(condition.value);
    else if (condition.mode === 'ends') hit = text.endsWith(condition.value);
    else if (condition.mode === 'regex' && condition.re) hit = condition.re.test(text);
    else hit = text.includes(condition.value);
    return condition.neg ? !hit : hit;
  }
  if (Number.isNaN(num)) return condition.neg;
  const a = condition.a;
  const b = condition.b;
  let hit = false;
  if (condition.op === 'range') {
    // a date or time end is a whole period: an included start counts from its first moment, a left out one after its last
    const afterStart = a === null || (condition.temporal ? num >= (condition.aOpen ? a.hi : a.lo) : condition.aOpen ? num > pointOf(a) : num >= pointOf(a));
    const beforeEnd = b === null || (condition.temporal ? num < (condition.bOpen ? b.lo : b.hi) : condition.bOpen ? num < pointOf(b) : num <= pointOf(b));
    hit = afterStart && beforeEnd;
  } else if (a) {
    if (condition.op === '=') hit = num >= a.lo && num < a.hi;
    else if (condition.temporal) hit = condition.op === '>' ? num >= a.hi : condition.op === '>=' ? num >= a.lo : condition.op === '<' ? num < a.lo : num < a.hi;
    else hit = condition.op === '>' ? num > pointOf(a) : condition.op === '>=' ? num >= pointOf(a) : condition.op === '<' ? num < pointOf(a) : num <= pointOf(a);
  }
  return condition.neg ? !hit : hit;
}

/** Compiles a filter expression for a column type. `text` passed to test() must be lower-case; `num` is NaN when unavailable. Null for an empty expression. */
function compileFilter(input: string, type: ColType, now: number = wallClockNow()): CompiledFilter | null {
  if (input.trim() === '') return null;
  const groups = tokenizeFilter(input, type);
  if (!groups.length) return null;
  const compiled: Condition[][] = [];
  for (const group of groups) {
    const conditions: Condition[] = [];
    for (const token of group) {
      const condition = compileCondition(token, type, now);
      if (typeof condition === 'string') return { ok: false, error: condition };
      conditions.push(condition);
    }
    compiled.push(conditions);
  }
  return { ok: true, test: (num: number, text: string) => compiled.some(group => group.every(condition => evalCondition(condition, type, num, text))) };
}

// =========================================================================
// 4. Feed base URLs, brand index loading, IndexedDB cache & store build
// =========================================================================

/**
 * Where the feeds live. On github.io (or with ?api=remote) every brand is read
 * from its own GitHub Pages site, which serves access-control-allow-origin: *.
 * Anywhere else (local `bunx serve .` from the folder that holds the cloned
 * sibling repos) the feeds are read from the sibling folders next to the hub.
 * ?api=local forces the sibling folders, ?api=remote forces GitHub Pages.
 */
function resolveApiMode(): 'remote' | 'local' {
  try {
    const forced = new URLSearchParams(location.search).get('api');
    if (forced === 'remote' || forced === 'local') return forced;
  } catch {
    /* fall through to the hostname rule */
  }
  return /(^|\.)github\.io$/i.test(location.hostname) ? 'remote' : 'local';
}

const API_MODE = resolveApiMode();
// Fallback to GitHub Pages applies only to the automatic local mode, never to an explicit ?api=local.
const LOCAL_FALLBACK = API_MODE === 'local' && !/(^|[?&])api=local(&|$)/.test(location.search);

// Brands served from GitHub Pages although the page runs in local mode (the
// sibling folder is missing, e.g. after `bunx degit daggerok/ETFs`). Remembered
// per brand so its per-fund files use the base that worked.
const remoteFallback = new Set<string>();

function remoteBase(brand: Brand): string {
  return `${GITHUB_PAGES_ORIGIN}${encodeURIComponent(brand.repo)}/api/${brand.slug}/`;
}

function localBase(brand: Brand): string {
  return `./${encodeURIComponent(brand.repo)}/api/${brand.slug}/`;
}

function brandBase(brand: Brand): string {
  return API_MODE === 'remote' || remoteFallback.has(brand.repo) ? remoteBase(brand) : localBase(brand);
}

async function fetchJson(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<any> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller && timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-cache', signal: controller ? controller.signal : undefined });
    if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
    return await response.json();
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

let idbPromise: Promise<any> | null = null;

function openDb(): Promise<any> {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise(resolve => {
    try {
      if (typeof indexedDB === 'undefined') { resolve(null); return; }
      const request = indexedDB.open(IDB_NAME, 1);
      request.onupgradeneeded = () => {
        try { request.result.createObjectStore(IDB_STORE); } catch { /* already exists */ }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbPromise;
}

function idbGet(key: string): Promise<any> {
  return openDb().then(db => new Promise(resolve => {
    if (!db) { resolve(null); return; }
    try {
      const request = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  }));
}

function idbPut(key: string, value: any): Promise<void> {
  return openDb().then(db => new Promise<void>(resolve => {
    if (!db) { resolve(); return; }
    try {
      const request = db.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).put(value, key);
      request.onsuccess = () => resolve();
      request.onerror = () => resolve();
    } catch {
      resolve();
    }
  }));
}

/** Cache key: origin + api mode + repo (local and remote data differ). */
function cacheKey(brandIndex: number): string {
  return `${location.origin}|${API_MODE}|${BRANDS[brandIndex].repo}`;
}

/**
 * returnsBasis class: 1 official NAV, 2 official at market price, 3 mixed (official with gaps
 * filled from Yahoo or estimates), 4 derived/estimate (not official), NaN none. Texts that merely
 * NEGATE a source ("no Yahoo or market-price estimates", "not derived from Yahoo", "Yahoo ... is
 * not used", "stay null and are never estimated") do not count as gap filling, and exact math on
 * official figures ("derived from the published annualized values") stays official.
 */
function classifyBasis(text: unknown): number {
  const t = String(text ?? '').trim().toLowerCase();
  if (!t || t === 'unavailable' || t === '-' || t.startsWith('none')) return NaN;
  if (!/^(last published )?official/.test(t)) return 4;
  const positive = t
    .replace(/\bnot derived from yahoo[^;]*/g, '')
    .replace(/\byahoo[^;]*\bis not used[^;]*/g, '')
    .replace(/\bno yahoo[^;]*/g, '')
    .replace(/[^;]*\bstay null and are never estimated\b[^;]*/g, '');
  if (/(filled|missing|omits|where published|yahoo|estimat|does not publish|did not publish)/.test(positive)) return 3;
  return /\bmarket[- ]price\b/.test(positive) ? 2 : 1;
}

/** Plain-language words of the returns basis, so a search for "official" or "estimate" finds those funds. */
function basisSearchWords(cls: number): string {
  if (cls === 1) return 'official';
  if (cls === 2) return 'official market price';
  if (cls === 3) return 'official derived estimate mixed';
  if (cls === 4) return 'derived estimate';
  return '';
}

// ---- main search syntax: words are ANDed; field:value / field:"two words" restrict a word to one field ----

type SearchField = 'ticker' | 'name' | 'brand' | 'category' | 'basis' | 'exchange';
type SearchTerm = { field: SearchField | ''; value: string; start: number; end: number };

const SEARCH_FIELD_ALIASES: Record<string, SearchField> = {
  ticker: 'ticker', symbol: 'ticker', name: 'name', fund: 'name', brand: 'brand', issuer: 'brand',
  category: 'category', cat: 'category', type: 'category', basis: 'basis', source: 'basis', exchange: 'exchange',
};

/** Splits the search text into terms; unknown prefixes stay part of a plain word, quotes keep spaces together. */
function parseSearchTerms(text: string): SearchTerm[] {
  const terms: SearchTerm[] = [];
  const re = /(?:([A-Za-z]+):)?(?:"([^"]*)"?|(\S+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const alias = match[1] ? SEARCH_FIELD_ALIASES[match[1].toLowerCase()] : undefined;
    let field: SearchTerm['field'] = alias || '';
    let value = match[2] !== undefined ? match[2] : (match[3] ?? '');
    if (match[1] && !alias) { field = ''; value = `${match[1]}:${value}`; }
    value = value.trim().toLowerCase();
    if (value) terms.push({ field, value, start: match.index, end: match.index + match[0].length });
  }
  return terms;
}

function frequencyOf(fund: any): string {
  const fromDistributions = fund.distributions && typeof fund.distributions === 'object' ? fund.distributions.frequency : '';
  return formatDividendFrequency(fromDistributions || fund.distributionFrequency || '');
}

function buildStore(): Store {
  const items: Array<{ fund: any; b: number }> = [];
  const seen = new Set<string>();
  brandFunds.forEach((list, b) => {
    list.forEach(fund => {
      if (!fund || typeof fund.ticker !== 'string' || !fund.ticker) return;
      const key = fundKey(BRANDS[b].repo, fund.ticker);
      if (seen.has(key)) return;
      seen.add(key);
      items.push({ fund, b });
    });
  });
  items.sort((x, y) => collator.compare(x.fund.ticker, y.fund.ticker) || x.b - y.b);

  const n = items.length;
  const num: Record<string, Float64Array> = {};
  const newArray = (): Float64Array => new Float64Array(n).fill(NaN);
  [...METRIC_KEYS, ...FUND_NUM_KEYS, ...SCORE_NUM_KEYS, 'holdings', 'history', 'perfTs', 'asOfTs', 'inceptionTs'].forEach(key => { num[key] = newArray(); });
  const basisCls = newArray();
  const brandIdx = new Uint8Array(n);
  const catId = new Uint16Array(n);
  const categoryDict = new Map<string, number>();
  const categories: string[] = [];
  const result: Store = {
    version: ++storeVersion,
    n,
    raw: new Array(n),
    brandIdx,
    catId,
    categories,
    basisCls,
    num,
    ticker: new Array(n),
    name: new Array(n),
    keys: new Array(n),
    search: new Array(n),
    brandText: new Array(n),
    categoryText: new Array(n),
    freqText: new Array(n),
    yieldBasis: new Array(n),
    fields: { ticker: new Array(n), name: new Array(n), brand: new Array(n), category: new Array(n), basis: new Array(n), exchange: new Array(n) },
    keyIndex: new Map(),
    tickerIndex: new Map(),
    rankCache: {},
  };

  for (let i = 0; i < n; i++) {
    const fund = items[i].fund;
    const b = items[i].b;
    const brand = BRANDS[b];
    const metrics = fund.metrics && typeof fund.metrics === 'object' ? fund.metrics : {};
    const category = String(fund.category || '');
    let cid = categoryDict.get(category);
    if (cid === undefined) {
      cid = categories.length;
      categories.push(category);
      categoryDict.set(category, cid);
    }
    result.raw[i] = fund;
    brandIdx[i] = b;
    catId[i] = cid;
    result.ticker[i] = fund.ticker;
    result.name[i] = String(fund.name || '');
    result.keys[i] = fundKey(brand.repo, fund.ticker);
    result.brandText[i] = brand.brand;
    result.categoryText[i] = category;
    result.freqText[i] = frequencyOf(fund);
    result.yieldBasis[i] = yieldBasisCode(metrics.dividendYieldBasis);
    for (let k = 0; k < METRIC_KEYS.length; k++) {
      const value = numberOrNull(metrics[METRIC_KEYS[k]]);
      if (value !== null) num[METRIC_KEYS[k]][i] = value;
    }
    for (let k = 0; k < FUND_NUM_KEYS.length; k++) {
      const value = numberOrNull(fund[FUND_NUM_KEYS[k]]);
      if (value !== null) num[FUND_NUM_KEYS[k]][i] = value;
    }
    if (fund.holdings) num.holdings[i] = Number(fund.holdings);
    if (fund.history) num.history[i] = Number(fund.history);
    num.perfTs[i] = parseDateTs(metrics.performanceAsOf);
    num.asOfTs[i] = parseDateTs(fund.asOfDate);
    num.inceptionTs[i] = parseDateTs(fund.inceptionDate);
    basisCls[i] = classifyBasis(metrics.returnsBasis);
    const basisWords = basisSearchWords(basisCls[i]);
    result.fields.ticker[i] = String(fund.ticker).toLowerCase();
    result.fields.name[i] = String(fund.name ?? '').toLowerCase();
    result.fields.brand[i] = `${brand.brand} ${brand.repo}`.toLowerCase();
    result.fields.category[i] = category.toLowerCase();
    result.fields.basis[i] = `${BASIS_BADGES[Number.isFinite(basisCls[i]) ? String(basisCls[i]) : 'none'].label} ${basisWords} ${String(metrics.returnsBasis ?? '')}`.toLowerCase();
    result.fields.exchange[i] = String(fund.exchange ?? '').toLowerCase();
    result.search[i] = [
      fund.ticker, fund.name, brand.brand, brand.repo, category, fund.cusip, fund.isin, fund.exchange, basisWords, fundNameText('', fund),
    ].map(value => String(value ?? '').toLowerCase()).join(' ');
    result.keyIndex.set(result.keys[i], i);
    const clean = sanitizeTicker(fund.ticker);
    const list = result.tickerIndex.get(clean);
    if (list) list.push(i);
    else result.tickerIndex.set(clean, [i]);
  }
  return result;
}

let rebuildTimer: any = null;
let rebuildDirty = false;

/** Coalesces rebuilds while many brand indexes stream in (~150 ms). */
function scheduleRebuild(): void {
  rebuildDirty = true;
  if (rebuildTimer !== null) return;
  rebuildTimer = setTimeout(() => {
    rebuildTimer = null;
    rebuildNow();
  }, 150);
}

function rebuildNow(): void {
  if (rebuildTimer !== null) { clearTimeout(rebuildTimer); rebuildTimer = null; }
  if (!rebuildDirty && store) return;
  rebuildDirty = false;
  store = buildStore();
  viewCache = null;
  baselineCache = null;
  scoredUniverse(); // the score columns of the new store before anything reads them
  onStoreChanged();
}

function onStoreChanged(): void {
  if (!store) return;
  if (legacyCategory && store.categories.includes(legacyCategory)) {
    // Older versions saved one category name; keep exactly that one visible.
    state.hiddenCategories = new Set(store.categories.filter(name => name !== legacyCategory));
    legacyCategory = '';
  }
  const active = state.activeFundKey;
  if (!active || !state.selected.has(active) || !store.keyIndex.has(active)) {
    state.activeFundKey = selectedKeys()[0] || null;
  }
  el.searchInput.disabled = false;
  [el.copyBtn, el.exportCsvBtn, el.exportTxtBtn, el.resetBtn].forEach(button => { button.disabled = false; });
  applyRestoredTab();
  if (Object.keys(screener.scr.chips).length) {
    screener.render(); // chip counts over the new rows, before the table (its rows pass the chosen presets)
    render();
  } else {
    render(); // no chip chosen: the table does not need the presets, its rows come first and the chip counts one frame later
    requestAnimationFrame(() => screener.render());
  }
  void ensureHoldingsForSelection();
}

function loadedBrandCount(): number {
  return brandStatus.filter(status => status === 'ok' || status === 'cached').length;
}

/** Age in days of a brand's feed that stopped updating, else null. A cached feed counts only after its revalidation: before that it is old on every visit. */
function brandStaleDays(i: number): number | null {
  if (brandStatus[i] !== 'ok' && !(brandStatus[i] === 'cached' && !state.loading)) return null;
  return staleFeedDays(brandGeneratedAt[i], Date.now());
}

function staleFeedText(i: number, days: number): string {
  return `feed last updated ${new Date(String(brandGeneratedAt[i])).toLocaleString()}, ${days} days ago`;
}

function renderLoadProgress(): void {
  const failed = brandStatus.map((status, i) => (status === 'error' ? i : -1)).filter(i => i >= 0);
  const cachedOnly = brandStatus.filter(status => status === 'cached').length;
  const fromPages = API_MODE === 'local' ? remoteFallback.size : 0;
  if (state.loading) {
    el.loadProgress.textContent = `Loading brand feeds ${state.loadDone}/${BRANDS.length}${store ? ` · ${store.n.toLocaleString('en-US')} ETFs so far` : ''}…`;
  } else {
    // the Brands dropdown already says 'Brands: 29 of 29': only report what is worth knowing
    const parts: string[] = [];
    if (loadedBrandCount() < BRANDS.length) parts.push(`${loadedBrandCount()} of ${BRANDS.length} brands loaded`);
    if (cachedOnly) parts.push(`${cachedOnly} from cache only`);
    if (fromPages) parts.push(`${fromPages} remote (github.io)`);
    if (failed.length) parts.push(`${failed.length} unavailable`);
    el.loadProgress.textContent = parts.join(' · ');
  }
  el.loadProgress.hidden = !el.loadProgress.textContent;
  const outdated = BRANDS.map((_, i) => ({ i, days: brandStaleDays(i) })).filter(item => item.days !== null);
  el.brandWarning.textContent = brandWarningText(failed.length, outdated.length);
  el.brandWarning.hidden = !el.brandWarning.textContent;
  el.brandWarning.title = [
    ...failed.map(i => `${BRANDS[i].brand}: ${brandError[i]}`),
    ...outdated.map(item => `${BRANDS[item.i].brand}: ${staleFeedText(item.i, item.days || 0)}`),
  ].join('\n');
  renderBrandList();
}

/**
 * Startup prework: cached indexes first (first paint), then every brand index
 * is revalidated over the network by a pool of BRAND_CONCURRENCY workers. A
 * brand that fails is marked unavailable (or keeps serving its cache) and
 * never blocks the others.
 */
async function loadCatalog(): Promise<void> {
  el.tableBody.innerHTML = `<tr><td colspan="10" class="py-12 text-center text-slate-400 dark:text-slate-500">Loading ETF catalogs of ${BRANDS.length} brands…</td></tr>`;
  const cached: any[] = await Promise.race([
    Promise.all(BRANDS.map((_, i) => idbGet(cacheKey(i)))),
    new Promise<any[]>(resolve => setTimeout(() => resolve([]), 1500)),
  ]);
  let anyCached = false;
  cached.forEach((record, i) => {
    if (record && record.data && Array.isArray(record.data.funds)) {
      brandFunds[i] = record.data.funds;
      brandGeneratedAt[i] = record.generatedAt || record.data.generatedAt || null;
      brandStatus[i] = 'cached';
      if (API_MODE === 'local' && record.remote === true) remoteFallback.add(BRANDS[i].repo);
      anyCached = true;
    }
  });
  if (anyCached) {
    rebuildDirty = true;
    rebuildNow(); // first paint from cache
  }
  renderLoadProgress();

  const queue = BRANDS.map((_, i) => i);
  const workers = Array.from({ length: Math.min(BRAND_CONCURRENCY, queue.length) }, async () => {
    for (;;) {
      const next = queue.shift();
      if (next === undefined) break;
      await loadBrandIndex(next, cached[next]);
      state.loadDone += 1;
      renderLoadProgress();
    }
  });
  await Promise.all(workers);
  state.loading = false;
  rebuildDirty = rebuildDirty || !store;
  rebuildNow();
  if (!store) onStoreChanged();
  renderLoadProgress();
  renderSubtitle();
  if (!settledViewTabs.has(state.activeTab)) render(); // every feed is in: put the saved view back
  const active = state.activeFundKey;
  if (active) {
    void loadFundMeta(active).then(meta => {
      if (meta && state.activeTab === 'detail:holdings') void ensureSheet('holdings', meta.holdings);
    });
  }
}

async function loadBrandIndex(i: number, record: any): Promise<void> {
  const brand = BRANDS[i];
  try {
    let data: any = null;
    const readIndex = async (base: string): Promise<any> => {
      const loaded = await fetchJson(`${base}index.json`, BRAND_TIMEOUT_MS);
      if (!loaded || !Array.isArray(loaded.funds)) throw new Error('malformed index.json');
      return loaded;
    };
    if (API_MODE === 'remote') {
      data = await readIndex(remoteBase(brand));
    } else {
      try {
        data = await readIndex(localBase(brand));
        remoteFallback.delete(brand.repo);
      } catch (localError) {
        // ?api=local stays strict; the default local mode falls back to GitHub Pages per brand.
        if (!LOCAL_FALLBACK) throw localError;
        data = await readIndex(remoteBase(brand));
        remoteFallback.add(brand.repo);
      }
    }
    const unchanged = Boolean(record && record.generatedAt && record.generatedAt === data.generatedAt && brandFunds[i].length);
    if (!unchanged) {
      brandFunds[i] = data.funds;
      brandGeneratedAt[i] = data.generatedAt || null;
      void idbPut(cacheKey(i), { generatedAt: data.generatedAt || null, savedAt: Date.now(), remote: remoteFallback.has(brand.repo), data });
      scheduleRebuild();
    }
    brandStatus[i] = 'ok';
    brandError[i] = '';
  } catch (error) {
    const message = error instanceof Error ? (error.name === 'AbortError' ? 'timeout' : error.message) : String(error);
    brandError[i] = message;
    brandStatus[i] = brandFunds[i].length ? 'cached' : 'error';
    console.warn(`Brand ${brand.brand} (${brand.repo}) unavailable: ${message}`);
  }
}

// =========================================================================
// 5. Lazy per-fund data (meta.json, paginated sheets) from the fund's brand
// =========================================================================

function fundBaseUrl(key: string): string {
  const brand = brandByRepo(keyRepo(key));
  return brand ? brandBase(brand) : '';
}

function fundRaw(key: string): any {
  if (!store) return null;
  const id = store.keyIndex.get(key);
  return id === undefined ? null : store.raw[id];
}

function selectedKeys(): string[] {
  if (!store) return [];
  const present = store.keyIndex;
  return Array.from(state.selected).filter(key => present.has(key));
}

/**
 * meta.json requests are deduplicated per fund while in flight: the detail
 * view and the background Watchlist loader share one request. Catalog-only
 * funds (no holdings, no history) short-circuit to null; failed fetches are
 * not cached so they can retry.
 */
async function loadFundMeta(key: string): Promise<any> {
  const cached = fundMetaCache.get(key);
  if (cached !== undefined) return cached;
  const inflight = metaInFlight.get(key);
  if (inflight) return inflight;
  const known = fundRaw(key);
  if (!known) return null;
  if (known.dataFile === null || (!known.holdings && !known.history)) { // no per-fund files published
    fundMetaCache.set(key, null);
    return null;
  }
  const request = (async () => {
    try {
      const meta = await fetchJson(`${fundBaseUrl(key)}funds/${encodeURIComponent(keyTicker(key))}/meta.json`);
      if (!meta || typeof meta !== 'object') throw new Error('malformed meta.json');
      metaFailures.delete(key);
      fundMetaCache.set(key, meta);
      return meta;
    } catch (error) {
      metaFailures.add(key);
      console.warn(`Failed to load meta.json for ${key}:`, error);
      return null;
    }
  })();
  metaInFlight.set(key, request.finally(() => metaInFlight.delete(key)));
  return metaInFlight.get(key);
}

function sheetKey(sheet: string): string {
  return `${state.activeFundKey}:${sheet}`;
}

function resetSheetPaging(): void {
  sheetGeneration += 1;
}

async function fetchPage(key: string, pagePath: string): Promise<{ headers: string[]; rows: string[][] }> {
  const path = String(pagePath).replace(/^\.?\//, '');
  const page = await fetchJson(`${fundBaseUrl(key)}funds/${encodeURIComponent(keyTicker(key))}/${path}`);
  if (!page || typeof page !== 'object') throw new Error('malformed page');
  const headers: string[] = Array.isArray(page.headers) ? page.headers : [];
  const rows: any[] = Array.isArray(page.rows) ? page.rows : [];
  // Most brands publish rows as objects keyed by the header, iShares as arrays in header order (its feed is near the 1 GB Pages limit)
  return { headers, rows: rows.map(row => headers.map((header, index) => String((Array.isArray(row) ? row[index] : row && row[header]) ?? ''))) };
}

/** Loads the first page of a paginated sheet and prepares lazy appending. */
async function ensureSheet(sheet: 'holdings' | 'history', manifest: any): Promise<void> {
  const key = sheetKey(sheet);
  if (sheetState.has(key) || !manifest || !Array.isArray(manifest.pages) || !manifest.pages.length) return;
  sheetState.set(key, { headers: [], rows: [], nextPage: 0, manifest, loading: false });
  await loadNextSheetPage(sheet);
}

/**
 * Serializes page-load work per fund: the detail-view pager and the
 * background Watchlist loader enqueue onto the same chain, and each unit of
 * work re-checks `nextPage` while holding the chain, so two rapid selection
 * updates can never fetch the same holdings page twice or skip one.
 */
function withFundChain<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const previous = holdingsChains.get(key) ?? Promise.resolve();
  const work = previous.then(fn, fn);
  holdingsChains.set(key, work.then(() => undefined, () => undefined));
  return work;
}

async function fetchNextSheetPage(key: string, entry: SheetEntry): Promise<void> {
  if (entry.nextPage >= entry.manifest.pages.length) return;
  const page = await fetchPage(key, entry.manifest.pages[entry.nextPage]);
  if (!entry.headers.length && page.headers.length) entry.headers = page.headers;
  for (let i = 0; i < page.rows.length; i++) entry.rows.push(page.rows[i]); // in place: no O(n) copy per page, same array identity for the memoized views
  entry.nextPage += 1;
}

function appendSheetPage(key: string, entry: SheetEntry): Promise<void> {
  return withFundChain(key, () => fetchNextSheetPage(key, entry));
}

async function loadNextSheetPage(sheet: 'holdings' | 'history'): Promise<void> {
  const key = sheetKey(sheet);
  const entry = sheetState.get(key);
  const fund = state.activeFundKey;
  if (!entry || !fund || entry.loading || entry.nextPage >= entry.manifest.pages.length) return;
  entry.loading = true;
  renderStaticLoadSentinel();
  try {
    await appendSheetPage(fund, entry);
    if (state.activeFundKey === fund && state.activeTab === `detail:${sheet}`) render();
  } catch (error) {
    console.error(`Failed to load ${fund} ${sheet} page:`, error);
  } finally {
    entry.loading = false;
    renderStaticLoadSentinel();
  }
}

/** True while any selected ETF's holdings have not finished loading. */
function isHoldingsLoading(): boolean {
  for (const key of selectedKeys()) {
    if (!holdingsComplete.has(key) && !holdingsFailed.has(key)) return true;
  }
  return false;
}

/**
 * Loads every holdings page of one fund inside its chain (no duplicate or skipped pages).
 * Resolves true only when the fund's holdings are really complete (or the fund honestly has
 * none); false when it was deselected midway (the partial entry is kept and resumed later).
 * Throws when meta.json or a page could not be fetched.
 */
async function loadAllHoldingsForFund(key: string): Promise<boolean> {
  return withFundChain(key, async () => {
    if (!state.selected.has(key)) return false; // deselected while queued: skip
    const meta = await loadFundMeta(key);
    if (!meta) {
      if (metaFailures.has(key)) throw new Error('meta.json unavailable');
      return true; // catalog-only fund: no holdings published
    }
    if (!meta.holdings || !Array.isArray(meta.holdings.pages) || !meta.holdings.pages.length) return true;
    const sheet = `${key}:holdings`;
    let entry = sheetState.get(sheet);
    if (!entry) {
      entry = { headers: [], rows: [], nextPage: 0, manifest: meta.holdings, loading: false };
      sheetState.set(sheet, entry);
    }
    while (entry.nextPage < entry.manifest.pages.length) {
      if (!state.selected.has(key)) return false; // deselected mid-load: resume on the next selection
      await fetchNextSheetPage(key, entry); // chain already held: no re-queue
    }
    return true;
  });
}

/**
 * Watchlist aggregation needs every holdings page of every selected ETF.
 * Runs with bounded concurrency so a big cross-brand selection cannot
 * overload the static feeds; holdings are cached under each fund's own key.
 */
async function ensureHoldingsForSelection(): Promise<void> {
  holdingsFailed.forEach(key => { if (!state.selected.has(key)) holdingsFailed.delete(key); }); // deselect clears a failure: re-select retries
  const queue = selectedKeys().filter(key => !holdingsComplete.has(key) && !holdingsInFlight.has(key) && !holdingsFailed.has(key));
  if (!queue.length) return;
  queue.forEach(key => holdingsInFlight.add(key));
  const workers = Array.from({ length: Math.min(HOLDINGS_CONCURRENCY, queue.length) }, async () => {
    for (;;) {
      const key = queue.shift();
      if (!key) break;
      try {
        if (await loadAllHoldingsForFund(key)) holdingsComplete.add(key);
      } catch (error) {
        console.error(`Failed to load ${key} holdings:`, error);
        holdingsFailed.add(key);
      } finally {
        holdingsInFlight.delete(key);
        if (state.selected.size > 0) {
          if (state.activeTab === 'watchlist') scheduleWatchlistRefresh();
          else renderTabs();
        }
      }
    }
  });
  await Promise.all(workers);
  if (state.selected.size > 0) {
    renderTabs();
    if (state.activeTab === 'watchlist') renderWatchlistTable();
  }
}

function failedSelectedKeys(): string[] {
  return selectedKeys().filter(key => holdingsFailed.has(key));
}

/** Retry on the Watchlist: every failed fund goes on from the page that failed. */
function retryFailedHoldings(): void {
  holdingsFailed.clear();
  void ensureHoldingsForSelection();
  renderTabs();
  renderWatchlistTable();
}

function scheduleWatchlistRefresh(): void {
  if (state.activeTab !== 'watchlist') return;
  if (watchlistRefreshTimer !== null) return;
  watchlistRefreshTimer = setTimeout(() => {
    watchlistRefreshTimer = null;
    if (state.activeTab === 'watchlist') { renderTabs(); renderWatchlistTable(); }
  }, 500);
}

function activeSheetTab(): 'holdings' | 'history' | null {
  if (state.activeTab === 'detail:holdings') return 'holdings';
  if (state.activeTab === 'detail:history') return 'history';
  return null;
}

function maybeLoadMoreRows(): void {
  const sheet = activeSheetTab();
  if (!sheet) return;
  if (growSheetChunk()) return; // loaded rows first, the network second
  void loadNextSheetPage(sheet);
}

/** Mounts the next SHEET_CHUNK of already loaded sheet rows; false when every filtered row is in the DOM. */
function growSheetChunk(): boolean {
  const sheet = activeSheetTab();
  if (!sheet || sheetRenderedCount + SHEET_CHUNK >= sheetShownTotal) return false;
  sheetRenderedCount += SHEET_CHUNK;
  renderDetailTable(sheet);
  renderStaticLoadSentinel();
  return true;
}

function renderStaticLoadSentinel(): void {
  const sheet = activeSheetTab();
  if (!sheet || !state.activeFundKey) {
    el.staticLoadSentinel.classList.add('hidden');
    return;
  }
  const entry = sheetState.get(sheetKey(sheet));
  if (!entry) {
    el.staticLoadSentinel.classList.add('hidden');
    return;
  }
  const more = entry.nextPage < entry.manifest.pages.length || sheetRenderedCount + SHEET_CHUNK < sheetShownTotal;
  el.staticLoadSentinel.classList.toggle('hidden', !more);
  el.staticLoadStatus.textContent = entry.loading ? 'Loading more rows…' : more ? 'Scroll or click to load more rows…' : '';
}

// =========================================================================
// 6. Navigation tabs, filters & catalog view (filter + sort over typed arrays)
// =========================================================================

type FundRef = { key: string; id: number; ticker: string; name: string; brand: string; raw: any };

let viewCache: { sig: string; ids: number[] } | null = null;
let baselineCache: { sig: string; ids: number[]; rank: Int32Array } | null = null;
let blacklistVersion = 0;
let filtersSig = '';
let legacyCategory = ''; // single category saved by an older version, applied once the catalog is built
let brandListSig = '';

function fundRefById(id: number): FundRef | null {
  if (!store) return null;
  return { key: store.keys[id], id, ticker: store.ticker[id], name: store.name[id], brand: store.brandText[id], raw: store.raw[id] };
}

function getActiveFund(): FundRef | null {
  const key = state.activeFundKey;
  if (!key || !store || !state.selected.has(key)) return null;
  const id = store.keyIndex.get(key);
  return id === undefined ? null : fundRefById(id);
}

function catalogQuery(): string {
  return state.queryByTab.All || '';
}

function brandAllowedFlags(): Uint8Array {
  const flags = new Uint8Array(BRANDS.length);
  BRANDS.forEach((brand, i) => { flags[i] = state.hiddenBrands.has(brand.repo) ? 0 : 1; });
  return flags;
}

function hiddenCategoriesSig(): string {
  return Array.from(state.hiddenCategories).sort().join(',');
}

function hiddenBrandsSig(): string {
  return Array.from(state.hiddenBrands).sort().join(',');
}

function isStaleId(id: number): boolean {
  if (!store) return true;
  const ts = store.num.perfTs[id];
  return !(ts >= Date.now() - state.staleDays * DAY_MS); // NaN (unknown date) counts as stale
}

/** Brand filter + blacklist only: the scope of the All ETFs pill and of the category counts. */
function baseIds(): number[] {
  if (!store) return [];
  const allowed = brandAllowedFlags();
  const out: number[] = [];
  for (let i = 0; i < store.n; i++) {
    if (!allowed[store.brandIdx[i]]) continue;
    if (state.blacklist.has(store.keys[i])) continue;
    out.push(i);
  }
  return out;
}

function nonBlacklistedIds(): number[] {
  if (!store) return [];
  const out: number[] = [];
  for (let i = 0; i < store.n; i++) if (!state.blacklist.has(store.keys[i])) out.push(i);
  return out;
}

// ---- column filters of the catalog: column model, detected types, compiled expressions -------

type CatalogColumn = { key: string; label: string; kind: 'text' | 'num' | 'basis' | 'date'; fmt: 'text' | 'pct' | 'money' | 'int' | 'nav' | 'ter' | 'price' | 'score' };

/** The columns of the catalog table in display order; the header, the filter row and the filters all read this list (key = sort key). */
const CATALOG_COLUMNS: CatalogColumn[] = [
  { key: 'ticker', label: 'Ticker', kind: 'text', fmt: 'text' },
  { key: 'brand', label: 'Brand', kind: 'text', fmt: 'text' },
  { key: 'name', label: 'Fund Name', kind: 'text', fmt: 'text' },
  { key: 'category', label: 'Type', kind: 'text', fmt: 'text' },
  { key: 'scoreEntry', label: 'Entry Score', kind: 'num', fmt: 'score' },
  { key: 'scoreDividend', label: 'Dividend Score', kind: 'num', fmt: 'score' },
  { key: 'why', label: 'Why', kind: 'text', fmt: 'text' },
  { key: 'navValue', label: 'NAV', kind: 'num', fmt: 'nav' },
  { key: 'range52w', label: '52W Range', kind: 'num', fmt: 'pct' },
  { key: 'week52Low', label: '52W Low', kind: 'num', fmt: 'price' },
  { key: 'week52High', label: '52W High', kind: 'num', fmt: 'price' },
  { key: 'aumValue', label: 'Net Assets', kind: 'num', fmt: 'money' },
  { key: 'terValue', label: 'Expense', kind: 'num', fmt: 'ter' },
  { key: 'dividendYield', label: 'Dividend Yield', kind: 'num', fmt: 'pct' },
  { key: 'secYield', label: 'SEC Yield', kind: 'num', fmt: 'pct' },
  { key: 'yieldBasis', label: 'Yield Basis', kind: 'text', fmt: 'text' },
  { key: 'dividendFrequency', label: 'Frequency', kind: 'text', fmt: 'text' },
  { key: 'ytd', label: 'YTD Return', kind: 'num', fmt: 'pct' },
  { key: 'tr1y', label: 'TR 1Y', kind: 'num', fmt: 'pct' },
  { key: 'tr3y', label: 'TR 3Y', kind: 'num', fmt: 'pct' },
  { key: 'tr5y', label: 'TR 5Y', kind: 'num', fmt: 'pct' },
  { key: 'tr10y', label: 'TR 10Y', kind: 'num', fmt: 'pct' },
  { key: 'cagr3y', label: 'CAGR 3Y', kind: 'num', fmt: 'pct' },
  { key: 'cagr5y', label: 'CAGR 5Y', kind: 'num', fmt: 'pct' },
  { key: 'cagr10y', label: 'CAGR 10Y', kind: 'num', fmt: 'pct' },
  { key: 'siAnn', label: 'SI Ann.', kind: 'num', fmt: 'pct' },
  { key: 'basisCls', label: 'Source', kind: 'basis', fmt: 'text' },
  { key: 'perfTs', label: 'Return As Of', kind: 'date', fmt: 'text' },
  { key: 'inceptionTs', label: 'Inception', kind: 'date', fmt: 'text' },
  { key: 'holdings', label: 'Holdings', kind: 'num', fmt: 'int' },
  { key: 'history', label: 'History', kind: 'num', fmt: 'int' },
  { key: 'asOfTs', label: 'As Of', kind: 'date', fmt: 'text' },
];

function catalogFilterColumns(): CatalogColumn[] {
  return CATALOG_COLUMNS;
}

/** Expense text exactly as the cell shows it: the NET ratio (gross is only in the tooltip), or the feed's own text when no number exists. */
function terText(id: number): string {
  const s = store;
  if (!s) return '';
  const net = s.num.terValue[id];
  return Number.isFinite(net) ? `${net.toFixed(2)}%` : (s.raw[id].ter || DASH);
}

/** Lower-case text of a catalog cell, exactly what the table shows (a dash placeholder counts as empty). */
function catalogCellText(col: CatalogColumn, id: number): string {
  const s = store;
  if (!s) return '';
  const raw = s.raw[id];
  const metrics = raw.metrics || {};
  let text = '';
  if (col.kind === 'basis') text = BASIS_BADGES[Number.isFinite(s.basisCls[id]) ? String(s.basisCls[id]) : 'none'].label;
  else if (col.kind === 'date') text = String(col.key === 'perfTs' ? metrics.performanceAsOf || '' : col.key === 'inceptionTs' ? raw.inceptionDate || '' : raw.asOfDate || '');
  else if (col.kind === 'text') text = col.key === 'ticker' ? s.ticker[id] : col.key === 'brand' ? s.brandText[id] : col.key === 'name' ? fundNameText(s.name[id], raw) : col.key === 'category' ? s.categoryText[id] : col.key === 'yieldBasis' ? yieldBasisLabel(s.yieldBasis[id]) : col.key === 'why' ? scoringWhy(id) : s.freqText[id];
  else if (col.fmt === 'nav') text = String(raw.nav || '');
  else if (col.fmt === 'ter') text = terText(id);
  else {
    const value = s.num[col.key][id];
    text = col.fmt === 'score' ? scoreText(value) : col.fmt === 'pct' ? formatPercent(value) : col.fmt === 'money' ? formatMoney(value) : col.fmt === 'price' ? range52wPriceText(Number.isFinite(value) ? value : null) : formatInteger(value);
  }
  return text === DASH ? '' : text.toLowerCase();
}

let catalogTypeCache: { version: number; types: Map<string, ColType> } | null = null;

/** Type of a catalog column detected from the texts the table shows. */
function detectedCatalogType(col: CatalogColumn): ColType {
  const s = store;
  if (!s) return 'string';
  if (!catalogTypeCache || catalogTypeCache.version !== s.version) catalogTypeCache = { version: s.version, types: new Map() };
  const cached = catalogTypeCache.types.get(col.key);
  if (cached) return cached;
  const samples: string[] = [];
  for (let i = 0; i < s.n && samples.length < TYPE_SAMPLE_SIZE; i++) {
    const text = catalogCellText(col, i);
    if (!isEmptyCell(text)) samples.push(text);
  }
  const type = detectColType(samples);
  catalogTypeCache.types.set(col.key, type);
  return type;
}

function typeOverrideFor(scope: string, key: string): ColType | undefined {
  const map = state.typeOverrides[scope];
  return map ? map[key] : undefined;
}

function filterExpressionFor(scope: string, key: string): string {
  const map = state.filters[scope];
  return map && typeof map[key] === 'string' ? map[key] : '';
}

function catalogColumnType(col: CatalogColumn): ColType {
  return typeOverrideFor('catalog', col.key) || detectedCatalogType(col);
}

type ActiveFilter = { col: CatalogColumn; type: ColType; test: (num: number, text: string) => boolean };

let catalogFilterCache: { sig: string; list: ActiveFilter[] } | null = null;

function catalogFilterSig(): string {
  return [store ? store.version : 0, JSON.stringify(state.filters.catalog || {}), JSON.stringify(state.typeOverrides.catalog || {}), startOfUtcDay(wallClockNow())].join('|');
}

/** Compiled filters of the catalog columns; an expression that does not parse is ignored (the input shows the error). */
function activeCatalogFilters(): ActiveFilter[] {
  const sig = catalogFilterSig();
  if (catalogFilterCache && catalogFilterCache.sig === sig) return catalogFilterCache.list;
  const list: ActiveFilter[] = [];
  catalogFilterColumns().forEach(col => {
    const expression = filterExpressionFor('catalog', col.key);
    if (!expression.trim()) return;
    const type = catalogColumnType(col);
    const compiled = compileFilter(expression, type);
    if (compiled && compiled.ok) list.push({ col, type, test: compiled.test });
  });
  catalogFilterCache = { sig, list };
  return list;
}

/** Ids that pass the top panel (brands, categories, blacklist, hide stale, search): the baseline of the sticky rank. */
function filterCatalogIds(): number[] {
  if (!store) return [];
  const s = store;
  const allowed = brandAllowedFlags();
  const terms = parseSearchTerms(catalogQuery());
  const catAllowed = state.hiddenCategories.size ? Uint8Array.from(s.categories, (name: string) => (state.hiddenCategories.has(name) ? 0 : 1)) : null;
  const staleCut = Date.now() - state.staleDays * DAY_MS;
  const mask = storeScreenMask(); // rows that pass the chosen screener chips, null when none is chosen
  const out: number[] = [];
  for (let i = 0; i < s.n; i++) {
    if (mask && mask[i] !== 1) continue;
    if (!allowed[s.brandIdx[i]]) continue;
    if (state.blacklist.has(s.keys[i])) continue;
    if (catAllowed && !catAllowed[s.catId[i]]) continue;
    if (state.hideStale && !(s.num.perfTs[i] >= staleCut)) continue; // unknown date is stale too
    if (terms.length) {
      let ok = true;
      for (let t = 0; t < terms.length; t++) {
        const text = terms[t].field ? s.fields[terms[t].field as SearchField][i] : s.search[i];
        if (!text.includes(terms[t].value)) { ok = false; break; }
      }
      if (!ok) continue;
    }
    out.push(i);
  }
  return out;
}

function passesCatalogFilters(id: number, columnFilters: ActiveFilter[]): boolean {
  const s = store;
  if (!s) return false;
  for (let f = 0; f < columnFilters.length; f++) {
    const filter = columnFilters[f];
    const numeric = filter.type !== 'string' && filter.col.kind !== 'text' && filter.col.kind !== 'basis';
    if (!filter.test(numeric ? s.num[filter.col.key][id] : NaN, filter.type === 'string' ? catalogCellText(filter.col, id) : '')) return false;
  }
  return true;
}

/** Sort key -> Float64Array (numeric columns directly, text columns via cached ranks); NaN sorts last. */
function sortArrayFor(key: string): Float64Array | null {
  if (!store) return null;
  const s = store;
  if (key === 'basisCls') return s.basisCls;
  if (key === 'why') return s.num.statusScore; // Why sorts by the total score behind it, like Stocks
  if (s.num[key]) return s.num[key];
  if (!STRING_SORT_KEYS.includes(key)) return null;
  const cached = s.rankCache[key];
  if (cached) return cached;
  const texts = key === 'yieldBasis' ? s.yieldBasis.map(yieldBasisLabel) : key === 'ticker' ? s.ticker : key === 'name' ? s.name : key === 'brand' ? s.brandText : key === 'category' ? s.categoryText : s.freqText;
  const order = Array.from({ length: s.n }, (_, i) => i).sort((a, b) => collator.compare(texts[a], texts[b]) || a - b);
  const ranks = new Float64Array(s.n).fill(NaN);
  let rank = -1;
  let last: string | null = null;
  for (let k = 0; k < order.length; k++) {
    const id = order[k];
    const text = texts[id];
    if (!text) continue;
    if (last === null || collator.compare(last, text) !== 0) { rank += 1; last = text; }
    ranks[id] = rank;
  }
  s.rankCache[key] = ranks;
  return ranks;
}

/** Null / unavailable values ALWAYS sort last, in both directions. */
function sortIds(ids: number[], key: string, dir: SortDirection): number[] {
  const array = key === 'rank' ? null : sortArrayFor(key);
  if (!array) return ids;
  const direction = dir === 'asc' ? 1 : -1;
  return ids.slice().sort((a, b) => {
    const x = array[a];
    const y = array[b];
    const xn = x !== x;
    const yn = y !== y;
    if (xn || yn) return xn && yn ? a - b : xn ? 1 : -1;
    if (x === y) return a - b;
    return (x < y ? -1 : 1) * direction;
  });
}

/**
 * Sorted baseline of the sticky rank (top panel applied, column filters not), memoized as ONE entry:
 * rank[id] = 1-based position of the fund in it (0 = not in the baseline).
 */
function catalogBaseline(): { ids: number[]; rank: Int32Array } {
  const s = store;
  if (!s) return { ids: [], rank: new Int32Array(0) };
  const sig = [
    s.version, hiddenBrandsSig(), blacklistVersion, hiddenCategoriesSig(), catalogQuery(),
    state.hideStale ? state.staleDays : 'off', state.sortKey, state.sortDir,
    state.hideStale ? Math.floor(Date.now() / DAY_MS) : '', screener.sig(),
  ].join('|');
  if (baselineCache && baselineCache.sig === sig) return baselineCache;
  const ids = sortIds(filterCatalogIds(), state.sortKey, state.sortDir);
  const rank = new Int32Array(s.n);
  for (let i = 0; i < ids.length; i++) rank[ids[i]] = i + 1;
  baselineCache = { sig, ids, rank };
  return baselineCache;
}

/** Filtered + sorted catalog ids: the column filters only drop ids from the sorted baseline (order kept, no re-sort). */
function catalogIds(): number[] {
  if (!store) return [];
  const base = catalogBaseline();
  const sig = `${baselineCache ? baselineCache.sig : ''}|${catalogFilterSig()}`;
  if (viewCache && viewCache.sig === sig) return viewCache.ids;
  const columnFilters = activeCatalogFilters();
  const ids = columnFilters.length ? base.ids.filter(id => passesCatalogFilters(id, columnFilters)) : base.ids;
  viewCache = { sig, ids };
  return ids;
}

/** Number shown in the # column: the sticky rank (of the baseline catalogIds() just used), or the row number of the shown rows. */
function catalogRowNumber(id: number, index: number): number {
  return state.stickyRank && baselineCache ? baselineCache.rank[id] : index + 1;
}

function getTabs(): TabInfo[] {
  return [{ id: 'All', label: 'All ETFs', count: nonBlacklistedIds().length }];
}

function getSelectedTabs(): TabInfo[] {
  const tabs: TabInfo[] = [];
  const activeFund = getActiveFund();

  if (activeFund) {
    const hasFiles = activeFund.raw.dataFile !== null; // dataFile null: no per-fund meta.json, only the overview
    DETAIL_TABS.filter(tab => hasFiles || tab.key === 'overview').forEach(tab => {
      tabs.push({
        id: `detail:${tab.key}`,
        label: tab.key === 'overview' ? `${activeFund.ticker} ${tab.label}` : tab.label,
        count: getDetailCount(tab.key),
      });
    });
  }

  if (selectedKeys().length > 0) {
    const rowCount = watchlistTabCount();
    // While holdings are still loading, never show a misleading exact count.
    const incomplete = isHoldingsLoading() || selectedKeys().some(key => !holdingsComplete.has(key));
    const count = incomplete ? (rowCount ? `${rowCount}+` : isHoldingsLoading() ? 'Loading…' : 0) : rowCount;
    tabs.push({ id: 'watchlist', label: 'Watchlist', count });
  }

  return tabs;
}

function getAllTabIds(): ActiveTab[] {
  return [...getTabs(), ...getSelectedTabs()].map(tab => tab.id);
}

function getDetailCount(key: string): number {
  const activeFund = getActiveFund();
  if (!activeFund) return 0;
  if (key === 'holdings') return Number(activeFund.raw.holdings) || 0;
  if (key === 'history') return Number(activeFund.raw.history) || 0;
  if (key === 'distributions') {
    const meta = fundMetaCache.get(activeFund.key);
    return meta && meta.distributions && Array.isArray(meta.distributions.rows) ? meta.distributions.rows.length : 0;
  }
  return 0;
}

function ensureValidTab(): void {
  if (state.loading && state.selected.size > 0) return; // restored tab waits for its brands
  const tabIds = getAllTabIds();
  if (!tabIds.includes(state.activeTab)) {
    state.activeTab = 'All';
    applySortForTab(state.activeTab);
  }
}

function applyRestoredTab(): void {
  if (state.loading && state.selected.size > 0) { syncSearchInput(); return; }
  const tabIds = getAllTabIds();
  if (!tabIds.includes(state.activeTab)) state.activeTab = 'All';
  applySortForTab(state.activeTab);
  syncSearchInput();
}

function renderTabs(): void {
  renderTabButtons(el.tabsBar, getTabs(), true);
  const selectedTabs = getSelectedTabs();
  // The panel is always there, with the same buttons greyed out while nothing is selected, so the page does not jump when the first ETF is selected or the last one cleared.
  if (selectedTabs.length) renderTabButtons(el.selectedTabsBar, selectedTabs, true);
  else {
    el.selectedTabsBar.classList.remove('hidden');
    el.selectedTabsBar.innerHTML = [...DETAIL_TABS.map(tab => tab.label), 'Watchlist'].map(label =>
      `<button type="button" disabled title="Select an ETF with Use to open this tab" class="ui-chip">${label}</button>`).join('');
  }
}

// ---- ui-std switch: start (ui-std switch-block.tsx, ported by switch.ts) ----
// Pattern switch-toggle (.claude/docs/patterns/switch-toggle): the All pill holds a switch (input role="switch" class="ui-switch").
// Some but not all selected -> mixed: the native indeterminate property puts the knob in the middle; a click turns it on (selects all).
// role="switch" has no mixed value, so the accessible name carries the count. allSwitchLabel is replaced by an app with its own words (Stocks)
type AllState = 'on' | 'mixed' | 'off';
/** The state of a "select all" switch from the number of selected items out of total. */
function allState(selected: number, total: number): AllState {
  if (total <= 0 || selected <= 0) return 'off';
  return selected >= total ? 'on' : 'mixed';
}
let allSwitchLabel: (label: string, selected: number, total: number) => string = (label, selected, total) => `${label}, ${selected} of ${total} selected`;
/** After the pills are drawn: mixed state and accessible name of #select-all-toggle in container (nothing when it has none). */
function syncAllSwitch(container: any, selected: number, total: number): void {
  const input = container.querySelector('#select-all-toggle');
  if (!input) return;
  const button = container.querySelector('button[data-tab="All"]');
  const label = String(button ? button.textContent : '').replace(/\s*\(\d[\d,.]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
  input.indeterminate = allState(selected, total) === 'mixed';
  input.setAttribute('aria-label', allSwitchLabel(label, selected, total));
}
// ---- ui-std switch: end ----
function renderTabButtons(container: any, tabs: TabInfo[], alwaysShow: boolean): void {
  container.classList.toggle('hidden', !alwaysShow && tabs.length <= 1);
  // All ETFs pill switch: on iff EVERY non-blacklisted ETF of every brand is selected.
  const everyone = nonBlacklistedIds();
  const allSelected = store !== null && everyone.length > 0 && everyone.every(id => state.selected.has(store ? store.keys[id] : ''));
  container.innerHTML = tabs.map(tab => {
    const isActive = tab.id === state.activeTab;
    const activeClasses = 'is-current';
    const inactiveClasses = '';
    if (tab.id === 'All') {
      return `
        <div class="ui-chip ${isActive ? activeClasses : inactiveClasses}">
          <input type="checkbox" role="switch" id="select-all-toggle" ${allSelected ? 'checked' : ''} class="ui-switch" title="Select / Deselect all ETFs of all brands" />
          <button data-tab="All" class="font-medium hover:underline focus:outline-hidden">
            ${escapeHtml(tab.label)} (${tab.count})
          </button>
        </div>
      `;
    }
    return `
      <button
        data-tab="${escapeHtml(tab.id)}"
        class="ui-chip ${isActive ? activeClasses : inactiveClasses}">
        ${escapeHtml(tab.label)}<span${container === el.selectedTabsBar ? ' class="lg:max-xl:hidden"' : ''}> (${tab.count})</span>
      </button>
    `;
  }).join('');
  syncAllSwitch(container, store === null ? 0 : everyone.filter(id => state.selected.has(store ? store.keys[id] : '')).length, everyone.length);

  container.querySelectorAll('button[data-tab]').forEach((button: any) => {
    button.addEventListener('click', () => {
      const next = button.dataset.tab || 'All';
      if (state.activeTab && state.activeTab !== next) saveActiveTabQuery();
      state.activeTab = next;
      applySortForTab(state.activeTab);
      resetSheetPaging();
      syncSearchInput();
      persistSiteState();
      render();
      maybeLoadMoreRows();
    });
  });

  const selectAllToggle = container.querySelector('#select-all-toggle');
  if (selectAllToggle) {
    selectAllToggle.addEventListener('change', (event: any) => {
      event.stopPropagation();
      toggleAllCatalogEtfs(Boolean(event.target.checked));
    });
    selectAllToggle.addEventListener('click', (event: any) => event.stopPropagation());
  }
}

function applyDefaultSortForTab(tab: ActiveTab): void {
  if (tab === 'watchlist') {
    state.sortKey = 'weightSum';
    state.sortDir = 'desc';
  } else if (tab === 'detail:overview') {
    state.sortKey = 'section';
    state.sortDir = 'asc';
  } else if (isEtfCatalogTab(tab)) {
    // Load order means nothing in the catalog: largest funds first.
    state.sortKey = 'aumValue';
    state.sortDir = 'desc';
  } else {
    // Holdings, History and Distributions keep source order by default.
    state.sortKey = 'rank';
    state.sortDir = 'asc';
  }
}

function applySortForTab(tab: ActiveTab): void {
  const remembered = state.sortByTab[tab];
  // a stored catalog sort on a column that no longer exists falls back to the default
  if (remembered && (!isEtfCatalogTab(tab) || CATALOG_COLUMNS.some(col => col.key === remembered.key))) {
    state.sortKey = remembered.key;
    state.sortDir = remembered.dir;
    return;
  }
  applyDefaultSortForTab(tab);
}

function rememberSortForCurrentTab(): void {
  state.sortByTab[state.activeTab] = { key: state.sortKey, dir: state.sortDir };
  persistTabSorts();
}

function tabLabel(tab: ActiveTab): string {
  const match = /^detail:(.+)$/.exec(tab);
  if (match) {
    const found = DETAIL_TABS.find(item => item.key === match[1]);
    return found ? found.label : tab;
  }
  return tab === 'watchlist' ? 'Watchlist' : 'All ETFs';
}

function isEtfCatalogTab(tab: ActiveTab): boolean {
  return tab === 'All';
}

function isDetailTab(tab: ActiveTab): boolean {
  return /^detail:(overview|holdings|history|distributions)$/.test(tab);
}

function detailTabKey(tab: ActiveTab): string {
  const match = /^detail:(.+)$/.exec(tab);
  return match ? match[1] : 'overview';
}

// ---- filters bar: brand multi-select, category, hide stale returns --------

let brandDd: Dropdown | null = null;
let categoryDd: Dropdown | null = null;
let categoryItems: DropdownItem[] = [];

function applyBrandSelection(selected: Set<string>): void {
  state.hiddenBrands = new Set(BRANDS.map(brand => brand.repo).filter(repo => !selected.has(repo)));
  persistViewFilters();
  renderBusy();
}

function applyCategorySelection(selected: Set<string>): void {
  const known = new Set(categoryItems.map(item => item.id));
  const unseen = Array.from(state.hiddenCategories).filter(name => !known.has(name)); // categories of brands not loaded yet stay hidden
  state.hiddenCategories = new Set([...categoryItems.map(item => item.id).filter(name => !selected.has(name)), ...unseen]);
  persistViewFilters();
  renderBusy();
}

function filterSummary(selected: number, total: number): string {
  return selected === total ? `${selected} of ${total}` : `${selected} selected`;
}

function renderFilters(): void {
  const brandCount = BRANDS.length - state.hiddenBrands.size;
  const brandsFiltered = brandCount < BRANDS.length;
  el.brandSummary.textContent = filterSummary(brandCount, BRANDS.length);
  el.brandBadge.hidden = !brandsFiltered;
  el.brandBadge.textContent = `${brandCount}/${BRANDS.length}`;
  el.brandBtn.classList.toggle('is-filtered', brandsFiltered);
  if (document.activeElement !== el.staleDays) el.staleDays.value = String(state.staleDays);
  el.staleToggle.checked = state.hideStale;

  const sig = [store ? store.version : 0, hiddenBrandsSig(), blacklistVersion, hiddenCategoriesSig()].join('|');
  if (sig === filtersSig) return;
  filtersSig = sig;
  const items: DropdownItem[] = [];
  if (store) {
    const counts = new Map<number, number>();
    baseIds().forEach(id => counts.set(store ? store.catId[id] : 0, (counts.get(store ? store.catId[id] : 0) || 0) + 1));
    store.categories.forEach((name: string, cid: number) => {
      items.push({ id: name, label: name || '(no category)', count: counts.get(cid) || 0, selected: !state.hiddenCategories.has(name) });
    });
    items.sort((a, b) => collator.compare(a.id || '~', b.id || '~'));
  }
  categoryItems = items;
  const selected = items.filter(item => item.selected);
  const filtered = selected.length < items.length;
  el.categoryBtn.classList.toggle('is-filtered', filtered);
  el.categoryBadge.hidden = !filtered;
  el.categoryBadge.textContent = `${selected.length}/${items.length}`;
  el.categorySummary.textContent = items.length ? (selected.length === 1 ? selected[0].label : filterSummary(selected.length, items.length)) : '...';
  categoryDd?.refresh();
}

function brandDropdownItems(): DropdownItem[] {
  return BRANDS.map((brand, i) => {
    const status = brandStatus[i];
    const badge = status === 'error'
      ? `<span class="ui-badge is-bad" title="${escapeHtml(brandError[i])}">unavailable</span>`
      : status === 'cached'
        ? `<span class="text-[0.65rem] px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700/50" title="${escapeHtml(brandError[i] || 'showing cached data, revalidation pending')}">cached</span>`
        : status === 'pending'
          ? '<span class="text-[0.65rem] text-slate-400">loading…</span>'
          : '';
    const remoteBadge = API_MODE === 'local' && remoteFallback.has(brand.repo)
      ? '<span class="text-[0.65rem] px-1.5 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-700/50" title="Sibling folder not found locally; served from GitHub Pages">remote</span>'
      : '';
    const staleDays = brandStaleDays(i);
    const staleBadge = staleDays === null ? '' : `<span class="ui-badge is-warn" title="${escapeHtml(`${brand.brand}: ${staleFeedText(i, staleDays)}`)}">${staleDays} d old</span>`;
    return {
      id: brand.repo,
      label: brand.brand,
      count: brandFunds[i].length,
      selected: !state.hiddenBrands.has(brand.repo),
      badges: remoteBadge + staleBadge + badge,
    };
  });
}

// ---- the Columns menu: Use and Ticker are listed but locked, everything else is optional -------

const CATALOG_LEADING_CELLS = 2; // the # cell and the Use cell stand in front of CATALOG_COLUMNS

let columnsDd: Dropdown | null = null;

/** One row per column, first to last as in the table. */
function menuColumns(): Array<{ key: string; label: string; locked: boolean }> {
  return [{ key: 'use', label: 'Use', locked: true }]
    .concat(CATALOG_COLUMNS.map(col => ({ key: col.key, label: col.label, locked: col.key === 'ticker' })));
}

function columnMenuItems(): DropdownItem[] {
  return menuColumns().map((col, index) => ({ id: col.key, label: col.label, count: index + 1, selected: col.locked || !state.hiddenCols.has(col.key), locked: col.locked }));
}

/** Hidden cells are removed with CSS (header, filter row and body share the same cell positions), so sorting, filters, exports and Copy Tickers never change. */
function hiddenColumnsCss(): string {
  const selectors: string[] = [];
  CATALOG_COLUMNS.forEach((col, index) => {
    if (col.key === 'ticker' || !state.hiddenCols.has(col.key)) return;
    const position = index + CATALOG_LEADING_CELLS + 1;
    selectors.push(`#table-head > tr > :nth-child(${position}), #table-body > tr > :nth-child(${position})`);
  });
  return selectors.length ? `${selectors.join(',')}{display:none}` : '';
}

function renderColumnsButton(): void {
  const total = menuColumns().length;
  const shown = total - state.hiddenCols.size;
  const summary: any = document.getElementById('columns-summary');
  const badge: any = document.getElementById('columns-badge');
  const button: any = document.getElementById('columns-btn');
  if (!summary || !badge || !button) return;
  summary.textContent = filterSummary(shown, total);
  badge.hidden = shown === total;
  badge.textContent = `${shown}/${total}`;
  button.classList.toggle('is-filtered', shown < total);
}

/** The catalog tabs apply the hidden columns and show the menu; the Watchlist and the detail tabs show every cell. */
function setCatalogColumnStyle(on: boolean): void {
  // the style element is created here: src/index.html carries no inline <style> after the Parcel migration
  let style: any = document.getElementById('column-visibility-style');
  if (!style) { style = document.createElement('style'); style.id = 'column-visibility-style'; document.head.appendChild(style); }
  const root: any = document.getElementById('columns-root');
  if (style) style.textContent = on ? hiddenColumnsCss() : '';
  if (root) root.hidden = !on;
  if (!on && columnsDd) columnsDd.close();
  renderColumnsButton();
}

function applyColumnSelection(selected: Set<string>): void {
  state.hiddenCols = new Set(menuColumns().filter(col => !col.locked && !selected.has(col.key)).map(col => col.key));
  persistViewFilters();
  withBusy('Updating the columns…', () => setCatalogColumnStyle(true));
}

function renderBrandList(): void {
  const sig = [
    brandStatus.join(','), brandFunds.map(list => list.length).join(','), hiddenBrandsSig(), Array.from(remoteFallback).join(','),
    BRANDS.map((_, i) => brandStaleDays(i) ?? '').join(','),
  ].join('|');
  if (sig === brandListSig) return;
  brandListSig = sig;
  brandDd?.refresh();
}

// ---- filter dropdowns: one reusable MultiSelect (brands, categories) -------

type DropdownItem = { id: string; label: string; count: number; selected: boolean; badges?: string; locked?: boolean }; // locked: always selected, cannot be toggled

type Dropdown = { refresh(): void; open(query?: string): void; close(restoreFocus?: boolean): void; isOpen(): boolean };

type DropdownConfig = {
  trigger: any;
  panel: any;
  title: string; // "Exchanges"
  noun: string; // "exchanges", used in the search placeholder and the empty state
  unit: string; // what the row number counts: "stocks" or "columns"
  getItems(): DropdownItem[];
  /** Receives the complete new selection; the owner persists it and re-renders. */
  onChange(selected: Set<string>): void;
};

const DD_TICK = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>';

/**
 * Accessible multi-select popover. Layout, top to bottom: search field (first
 * line, autofocused), bulk actions (All / Clear / Toggle / Reset),
 * counts + "Selected only", the scrollable option list. The selection lives in
 * the owner's state and is independent of the search text: the search only
 * decides which rows are visible, bulk actions touch only the visible rows and
 * merge with the rest, Reset restores "everything selected".
 * Keyboard (focus stays in the search input; combobox + aria-activedescendant):
 * Up/Down/PageUp/PageDown move, Enter toggles the active row (Shift+Enter =
 * Only), Space toggles while the search is empty, Ctrl/Cmd+A selects all visible,
 * Esc clears the search, then closes and refocuses the trigger. Typing on the
 * closed trigger opens the list with that text as the query. Under 640px the
 * panel is a bottom sheet with a backdrop (see .dd-panel in index.html).
 */
function createDropdown(cfg: DropdownConfig): Dropdown {
  const { trigger, panel } = cfg;
  const uid = panel.id;
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', cfg.title);
  panel.innerHTML = `
    <div class="dd-search">
      <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.5 13.5 3.5 3.5"/></svg>
      <input type="text" class="dd-input" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="${uid}-list" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search ${escapeHtml(cfg.noun)}..." aria-label="Search ${escapeHtml(cfg.noun)}" />
      <button type="button" class="dd-qclear" hidden aria-label="Clear search" tabindex="-1">✕</button>
      <button type="button" class="dd-close" aria-label="Close ${escapeHtml(cfg.title)}">✕</button>
    </div>
    <div class="dd-actions" role="group" aria-label="Bulk actions for the shown ${escapeHtml(cfg.noun)}">
      <button type="button" class="dd-act" data-act="all" title="Select every shown row (Ctrl/Cmd+A)">All</button>
      <button type="button" class="dd-act" data-act="none" title="Deselect every shown row">Clear</button>
      <button type="button" class="dd-act" data-act="toggle" title="Invert the selection of the shown rows">Toggle</button>
      <button type="button" class="dd-act" data-act="reset" title="Back to the default: everything selected, whatever the search">Reset</button>
    </div>
    <div class="dd-meta">
      <span class="dd-count" aria-live="polite"></span>
      <button type="button" class="dd-seltoggle" aria-pressed="false" title="Show only the rows selected so far">Selected only</button>
    </div>
    <div class="dd-list themed-scroll" id="${uid}-list" tabindex="-1" role="listbox" aria-multiselectable="true" aria-label="${escapeHtml(cfg.title)}"></div>`;
  const backdrop = document.createElement('div');
  backdrop.className = 'dd-backdrop';
  // Portal both to <body>: no ancestor stacking context or overflow can cover or clip the popover.
  document.body.appendChild(backdrop);
  document.body.appendChild(panel);
  const input: any = panel.querySelector('.dd-input');
  const list: any = panel.querySelector('.dd-list');
  const count: any = panel.querySelector('.dd-count');
  const qClear: any = panel.querySelector('.dd-qclear');
  const selToggle: any = panel.querySelector('.dd-seltoggle');

  let isOpen = false;
  let query = '';
  let selectedOnly = false;
  let activeId: string | null = null;
  let shown: DropdownItem[] = [];
  let closeTimer: any = 0;

  const optionId = (index: number) => `${uid}-o${index}`;
  const inRoot = (node: any) => Boolean(node && (panel.contains(node) || trigger.contains(node) || backdrop.contains(node)));

  function matches(item: DropdownItem): boolean {
    if (selectedOnly && !item.selected) return false;
    const tokens = normalizeSearchText(query).split(/\s+/).filter(Boolean);
    if (!tokens.length) return true;
    const text = normalizeSearchText(item.label);
    return tokens.every(token => text.includes(token));
  }

  function paintActive(scroll: boolean): void {
    const rows: any[] = Array.from(list.querySelectorAll('.dd-opt'));
    let activeEl: any = null;
    rows.forEach(row => {
      const on = row.dataset.id === activeId;
      row.classList.toggle('is-active', on);
      if (on) activeEl = row;
    });
    if (activeEl) input.setAttribute('aria-activedescendant', activeEl.id);
    else input.removeAttribute('aria-activedescendant');
    if (scroll && activeEl) {
      const top = activeEl.offsetTop - list.offsetTop;
      if (top < list.scrollTop) list.scrollTop = top - 6;
      else if (top + activeEl.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + activeEl.offsetHeight - list.clientHeight + 6;
    }
  }

  function refresh(): void {
    const all = cfg.getItems();
    shown = all.filter(matches);
    if (!shown.some(item => item.id === activeId)) activeId = shown.length ? shown[0].id : null;
    const keepScroll = list.scrollTop;
    list.innerHTML = shown.length
      ? shown.map((item, i) => `
        <div class="dd-opt${item.count === 0 ? ' dd-zero' : ''}${item.locked ? ' dd-locked' : ''}" role="option" id="${optionId(i)}" data-id="${escapeHtml(item.id)}" aria-selected="${item.selected}"${item.locked ? ' aria-disabled="true" title="Always shown"' : ''}>
          <span class="dd-check">${DD_TICK}</span>
          <span class="dd-name" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>
          ${item.badges || ''}
          <span class="dd-num" title="${escapeHtml(cfg.unit)}">${item.count}</span>
          ${item.locked ? `<span class="dd-only dd-only-ghost" aria-hidden="true">Only</span>` : `<button type="button" class="dd-only" data-only tabindex="-1" aria-label="Only ${escapeHtml(item.label)}">Only</button>`}
        </div>`).join('')
      : `<div class="dd-empty">${selectedOnly && !query.trim() ? `Nothing selected` : `No ${escapeHtml(cfg.noun)} match “${escapeHtml(query.trim())}”`}</div>`;
    list.scrollTop = keepScroll;
    const selectedTotal = all.filter(item => item.selected).length;
    const narrowed = Boolean(query.trim()) || selectedOnly;
    count.textContent = `${selectedTotal} of ${all.length} selected${narrowed ? ` · ${shown.filter(item => item.selected).length} of ${shown.length} shown` : ''}`;
    qClear.hidden = !query;
    selToggle.setAttribute('aria-pressed', String(selectedOnly));
    selToggle.classList.toggle('is-on', selectedOnly);
    paintActive(false);
  }

  function apply(op: 'all' | 'none' | 'toggle' | 'reset' | 'flip' | 'only', id = ''): void {
    const all = cfg.getItems();
    let next = new Set(all.filter(item => item.selected).map(item => item.id));
    const visible = shown.map(item => item.id);
    if (op === 'all') visible.forEach(v => next.add(v));
    else if (op === 'none') visible.forEach(v => next.delete(v));
    else if (op === 'toggle') visible.forEach(v => { if (next.has(v)) next.delete(v); else next.add(v); });
    else if (op === 'reset') next = new Set(all.map(item => item.id));
    else if (op === 'flip') { if (next.has(id)) next.delete(id); else next.add(id); }
    else if (op === 'only') next = new Set([id]);
    all.forEach(item => { if (item.locked) next.add(item.id); }); // locked rows stay selected whatever the operation
    cfg.onChange(next);
    refresh();
  }

  function place(): void {
    panel.style.left = '';
    panel.style.top = '';
    panel.style.bottom = '';
    panel.style.maxHeight = '';
    if (window.matchMedia('(max-width: 639px)').matches) return; // bottom sheet, positioned by CSS
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth;
    const natural = panel.offsetHeight;
    const below = window.innerHeight - rect.bottom - 16;
    const above = rect.top - 16;
    const flip = below < Math.min(natural, 360) && above > below;
    panel.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))}px`;
    panel.style.maxHeight = `${Math.max(180, flip ? above : below) - 8}px`;
    if (flip) {
      panel.style.top = 'auto';
      panel.style.bottom = `${window.innerHeight - rect.top + 8}px`;
      panel.style.transformOrigin = 'bottom left';
    } else {
      panel.style.top = `${rect.bottom + 8}px`;
      panel.style.transformOrigin = 'top left';
    }
  }

  function open(initialQuery = ''): void {
    if (isOpen) return;
    isOpen = true;
    clearTimeout(closeTimer);
    query = initialQuery;
    selectedOnly = false;
    input.value = initialQuery;
    const firstSelected = cfg.getItems().find(item => item.selected && matches(item));
    activeId = firstSelected ? firstSelected.id : null;
    refresh();
    panel.hidden = false;
    place();
    void panel.offsetWidth; // reflow so the transition starts from the closed state
    panel.classList.add('is-open');
    backdrop.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    input.focus({ preventScroll: true });
    input.setSelectionRange(input.value.length, input.value.length);
    const row: any = Array.from(list.querySelectorAll('.dd-opt')).find((r: any) => r.dataset.id === activeId);
    if (row) list.scrollTop = Math.max(0, row.offsetTop - list.offsetTop - list.clientHeight / 3);
    paintActive(false);
  }

  function close(restoreFocus = false): void {
    if (!isOpen) return;
    isOpen = false;
    panel.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus({ preventScroll: true });
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => { if (!isOpen) panel.hidden = true; }, reduceMotion() ? 0 : 200);
  }

  function move(delta: number): void {
    if (!shown.length) return;
    const index = shown.findIndex(item => item.id === activeId);
    const next = index < 0 ? (delta > 0 ? 0 : shown.length - 1) : (index + delta + shown.length) % shown.length;
    activeId = shown[next].id;
    paintActive(true);
  }

  function setQuery(value: string): void {
    query = value;
    list.scrollTop = 0;
    refresh();
  }

  trigger.addEventListener('click', () => { if (isOpen) close(); else open(); });
  trigger.addEventListener('keydown', (event: any) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); open(); }
    else if (event.key.length === 1 && event.key !== ' ') { event.preventDefault(); open(event.key); }
  });
  input.addEventListener('input', () => setQuery(input.value));
  input.addEventListener('keydown', (event: any) => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'a') {
      event.preventDefault();
      apply('all');
      return;
    }
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); move(1); break;
      case 'ArrowUp': event.preventDefault(); move(-1); break;
      case 'PageDown': event.preventDefault(); move(8); break;
      case 'PageUp': event.preventDefault(); move(-8); break;
      case 'Enter':
        event.preventDefault();
        if (activeId !== null && shown.some(item => item.id === activeId)) apply(event.shiftKey ? 'only' : 'flip', activeId);
        break;
      case ' ':
        if (!input.value && activeId !== null) { event.preventDefault(); apply('flip', activeId); }
        break;
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        if (input.value) { input.value = ''; setQuery(''); } else close(true);
        break;
      default:
    }
  });
  panel.addEventListener('keydown', (event: any) => {
    if (event.key === 'Escape' && event.target !== input) { event.preventDefault(); event.stopPropagation(); close(true); }
  });
  list.addEventListener('mousedown', (event: any) => event.preventDefault()); // keep focus in the search field
  list.addEventListener('pointermove', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (row && row.dataset.id !== activeId) { activeId = row.dataset.id; paintActive(false); }
  });
  list.addEventListener('click', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (!row) return;
    apply(event.target.closest('[data-only]') ? 'only' : 'flip', row.dataset.id);
  });
  qClear.addEventListener('mousedown', (event: any) => event.preventDefault());
  qClear.addEventListener('click', () => { input.value = ''; setQuery(''); input.focus(); });
  panel.querySelector('.dd-close').addEventListener('click', () => close(true));
  backdrop.addEventListener('click', () => close());
  selToggle.addEventListener('click', () => { selectedOnly = !selectedOnly; list.scrollTop = 0; refresh(); input.focus({ preventScroll: true }); });
  panel.querySelectorAll('[data-act]').forEach((button: any) => {
    button.addEventListener('click', () => apply(button.dataset.act));
  });
  panel.addEventListener('focusout', (event: any) => {
    if (isOpen && event.relatedTarget && !inRoot(event.relatedTarget)) close();
  });
  document.addEventListener('pointerdown', (event: any) => {
    if (isOpen && !inRoot(event.target)) close();
  });
  window.addEventListener('resize', () => { if (isOpen) place(); });
  window.addEventListener('scroll', () => { if (isOpen) place(); }, { passive: true, capture: true });
  // The panel lives at the end of <body>, so Tab at its edges hands focus back to the page order around the trigger.
  panel.addEventListener('keydown', (event: any) => {
    if (event.key !== 'Tab') return;
    const focusable = Array.from(panel.querySelectorAll('input, button')).filter((node: any) => node.tabIndex >= 0 && node.offsetParent !== null);
    if (!focusable.length) return;
    const edge = event.shiftKey ? focusable[0] : focusable[focusable.length - 1];
    if (event.target !== edge) return;
    event.preventDefault();
    close();
    if (event.shiftKey) { trigger.focus({ preventScroll: true }); return; }
    const page = Array.from(document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]'))
      .filter((node: any) => !panel.contains(node) && node.tabIndex >= 0 && !node.disabled && (node.offsetParent !== null || node === trigger));
    const next: any = page[page.indexOf(trigger) + 1];
    if (next) next.focus();
  });

  return { refresh, open, close, isOpen: () => isOpen };
}

// ---- one custom tooltip for the whole app (top layer) -------------------------

/**
 * Replaces native `title` tooltips (which the layout can neither style nor keep
 * above popovers) with a single fixed element appended to <body> and sitting at
 * the highest z-index. Works by delegation, so rows and headers that re-render
 * need no wiring: on first hover or keyboard focus a `title` moves to `data-tip`
 * (and becomes the aria-label of an icon-only control). Shown after a short
 * hover delay or immediately on keyboard focus, flipped above the element when
 * there is no room below, clamped to the viewport, hidden on Esc, scroll or press.
 */
function initTooltips(): void {
  const tip = document.createElement('div');
  tip.id = 'hub-tooltip';
  tip.className = 'hub-tip';
  tip.setAttribute('role', 'tooltip');
  document.body.appendChild(tip);
  let current: any = null;
  let timer: any = 0;
  let pointerX = 0;

  const textOf = (node: any): string => {
    const title = node.getAttribute('title');
    if (title) {
      node.setAttribute('data-tip', title);
      node.removeAttribute('title');
      if (!node.hasAttribute('aria-label') && !(node.textContent || '').trim()) node.setAttribute('aria-label', title);
    }
    return node.getAttribute('data-tip') || '';
  };
  const targetOf = (node: any): any => (node && typeof node.closest === 'function' ? node.closest('[title], [data-tip]') : null);

  function hide(): void {
    clearTimeout(timer);
    if (current) current.removeAttribute('aria-describedby');
    current = null;
    tip.classList.remove('is-open');
  }

  function show(node: any): void {
    const text = textOf(node);
    if (!text || !document.contains(node)) { hide(); return; }
    current = node;
    node.setAttribute('aria-describedby', 'hub-tooltip');
    tip.textContent = text;
    tip.style.left = '0px';
    tip.style.top = '0px';
    const rect = node.getBoundingClientRect();
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const anchor = rect.width > 240 && pointerX >= rect.left && pointerX <= rect.right ? pointerX : rect.left + rect.width / 2;
    const left = Math.max(8, Math.min(anchor - width / 2, window.innerWidth - width - 8));
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) top = rect.top - height - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(8, top)}px`;
    tip.classList.add('is-open');
  }

  document.addEventListener('pointerover', (event: any) => {
    if (event.pointerType === 'touch') return;
    pointerX = event.clientX;
    const node = targetOf(event.target);
    if (node === current && tip.classList.contains('is-open')) return;
    hide();
    if (node) { textOf(node); timer = setTimeout(() => show(node), 350); }
  });
  document.addEventListener('pointerout', (event: any) => {
    if (current && !current.contains(event.relatedTarget)) hide();
    else if (!current) clearTimeout(timer);
  });
  document.addEventListener('focusin', (event: any) => {
    const node = targetOf(event.target);
    if (node && typeof node.matches === 'function' && node.matches(':focus-visible')) { hide(); show(node); }
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('keydown', (event: any) => { if (event.key === 'Escape') hide(); });
  document.addEventListener('pointerdown', hide);
  // A scroll hides an open tooltip but must not cancel one still waiting for its hover delay (layout code scrolls on its own).
  window.addEventListener('scroll', () => { if (tip.classList.contains('is-open')) hide(); }, { passive: true, capture: true });
  window.addEventListener('resize', hide);
}

// ---- facet suggestions under the main search input ---------------------------

type Suggestion = { kind: 'brand' | 'category'; id: string; label: string; count: number; selected: boolean };

/**
 * While the user types a word in the catalog search, offers the matching brand
 * and category values (with fund counts). Picking one adds it to the same
 * selection the checkbox dropdowns edit (or selects only it while nothing is
 * filtered yet; Shift+Enter or the "Only" button always means only it) and
 * removes the typed word. Down/Up move (nothing is active until then, so plain
 * typing and Enter are untouched), Enter picks, Esc closes.
 */
function initSearchSuggest(): void {
  const input = el.searchInput;
  const panel = el.searchSuggest;
  let items: Suggestion[] = [];
  let term: SearchTerm | null = null;
  let active = -1;

  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-controls', 'search-suggest');
  input.setAttribute('aria-expanded', 'false');

  const isOpen = () => !panel.hidden;
  function close(): void {
    items = [];
    active = -1;
    panel.hidden = true;
    panel.classList.remove('is-open');
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function paint(): void {
    panel.innerHTML = items.map((item, i) => `
      <div class="dd-opt${i === active ? ' is-active' : ''}" role="option" id="sg-o${i}" data-i="${i}" aria-selected="${item.selected}">
        <span class="sg-kind sg-${item.kind}">${item.kind === 'brand' ? 'Brand' : 'Category'}</span>
        <span class="dd-name" title="${escapeHtml(item.label)}">${escapeHtml(item.label)}</span>
        <span class="dd-num" title="${item.kind === 'brand' ? 'funds' : 'ETFs'}">${item.count}</span>
        <button type="button" class="dd-only" data-only tabindex="-1" aria-label="Only ${escapeHtml(item.label)}">Only</button>
      </div>`).join('') + '<div class="sg-hint">Enter adds to the selection, Shift+Enter shows only this</div>';
    if (active >= 0) input.setAttribute('aria-activedescendant', `sg-o${active}`);
    else input.removeAttribute('aria-activedescendant');
  }

  function update(): void {
    close();
    if (!isEtfCatalogTab(state.activeTab) || !store || document.activeElement !== input) return;
    const terms = parseSearchTerms(input.value);
    const last = terms[terms.length - 1];
    if (!last || last.end !== input.value.trimEnd().length) return; // only the word being typed
    if (last.field && last.field !== 'brand' && last.field !== 'category') return;
    const needle = last.value;
    const rank = (label: string) => (label.toLowerCase().startsWith(needle) ? 0 : 1);
    const pool: Suggestion[] = [];
    if (!last.field || last.field === 'brand') {
      brandDropdownItems().forEach(item => pool.push({ kind: 'brand', id: item.id, label: item.label, count: item.count, selected: item.selected }));
    }
    if (!last.field || last.field === 'category') {
      categoryItems.filter(item => item.id).forEach(item => pool.push({ kind: 'category', id: item.id, label: item.label, count: item.count, selected: item.selected }));
    }
    const matched = pool.filter(item => item.label.toLowerCase().includes(needle));
    const pick = (kind: string) => matched.filter(item => item.kind === kind).sort((a, b) => rank(a.label) - rank(b.label) || b.count - a.count || collator.compare(a.label, b.label)).slice(0, 5);
    items = [...pick('brand'), ...pick('category')];
    if (!items.length) return;
    term = last;
    paint();
    sizeSearchPanel(panel);
    panel.hidden = false;
    void panel.offsetWidth;
    panel.classList.add('is-open');
    input.setAttribute('aria-expanded', 'true');
  }

  function choose(index: number, only: boolean): void {
    const item = items[index];
    if (!item || !term) return;
    const kindItems = item.kind === 'brand' ? brandDropdownItems() : categoryItems;
    const current = new Set(kindItems.filter(entry => entry.selected).map(entry => entry.id));
    const everything = current.size === kindItems.length;
    const next = only || everything ? new Set([item.id]) : new Set(Array.from(current).concat(item.id));
    const value = input.value;
    input.value = `${value.slice(0, term.start)}${value.slice(term.end)}`.replace(/\s{2,}/g, ' ').trimStart();
    setCurrentQuery(input.value.trim());
    updateSearchClearBtn();
    close();
    if (item.kind === 'brand') applyBrandSelection(next);
    else applyCategorySelection(next);
    brandDd?.refresh();
    categoryDd?.refresh();
    input.focus();
  }

  input.addEventListener('input', update);
  input.addEventListener('focus', update);
  input.addEventListener('blur', () => close());
  input.addEventListener('keydown', (event: any) => {
    if (!isOpen()) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); active = (active + 1) % items.length; paint(); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); active = active <= 0 ? items.length - 1 : active - 1; paint(); }
    else if (event.key === 'Enter' && active >= 0) { event.preventDefault(); choose(active, event.shiftKey); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'Tab') close();
  });
  panel.addEventListener('mousedown', (event: any) => event.preventDefault()); // keep focus in the input
  panel.addEventListener('pointermove', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (row && Number(row.dataset.i) !== active) { active = Number(row.dataset.i); paint(); }
  });
  panel.addEventListener('click', (event: any) => {
    const row = event.target.closest && event.target.closest('.dd-opt');
    if (row) choose(Number(row.dataset.i), Boolean(event.target.closest('[data-only]')));
  });
  el.searchClearBtn.addEventListener('click', close);
}


// ---- busy overlay: spinner over the table while heavy work blocks the page ----

let busyCount = 0;

function setBusy(on: boolean, label = ''): void {
  busyCount = Math.max(0, busyCount + (on ? 1 : -1));
  if (on && label) el.busyLabel.textContent = label;
  el.busyOverlay.hidden = busyCount === 0;
}

/** Shows the spinner (CSS delays it ~150 ms, so quick work never flashes it), lets it paint, then runs the blocking work. */
function withBusy(label: string, work: () => void): void {
  setBusy(true, label);
  requestAnimationFrame(() => setTimeout(() => {
    try {
      work();
      void el.tableScroll.offsetHeight; // layout of the new rows happens now, under the spinner
    } finally {
      requestAnimationFrame(() => setTimeout(() => setBusy(false), 0));
    }
  }, 0));
}

/** A user action that re-renders the whole table: the spinner shows while it runs (only if it takes longer than a blink). */
function renderBusy(keepRows = true, after?: () => void): void {
  withBusy('Updating the table…', () => {
    render(keepRows);
    if (after) after();
  });
}

// =========================================================================
// 7. Table rendering, sorting & tooltips
// =========================================================================

function render(keepRows = true): void {
  const anchor = captureViewAnchor();
  ensureValidTab();
  updateSearchClearBtn();
  renderTabs();
  renderFilters();
  renderBrandList();
  renderBlacklistPanel();
  animateTableUpdate();
  if (state.activeTab === 'watchlist') renderWatchlistTable();
  else if (isDetailTab(state.activeTab)) renderDetailTable(detailTabKey(state.activeTab));
  else renderFundsTable();
  setCatalogColumnStyle(state.activeTab !== 'watchlist' && !isDetailTab(state.activeTab));
  el.screenerPanel.hidden = state.activeTab === 'watchlist' || isDetailTab(state.activeTab); // the screener narrows only the ETF table
  renderFilterControls();
  renderTableActions();
  fitTableHeight();
  syncHeadHeight();
  renderStaticLoadSentinel();
  restoreViewAnchor(anchor, keepRows);
  applySavedView();
  lastRenderedTab = state.activeTab;
}

let suppressTableAnimation = false;

function animateTableUpdate(): void {
  if (suppressTableAnimation) return;
  el.tableBody.classList.remove('table-content-enter');
  void el.tableBody.offsetWidth; // reflow to restart the animation
  el.tableBody.classList.add('table-content-enter');
}

// ---- keep the view where it was across re-renders (filter or search removed, columns changed) ----

type ViewAnchor = { tab: string; top: number; left: number; cols: number; col: number; colOffset: number; rows: { key: string; offset: number }[] };
let lastRenderedTab = '';

/** Right edge of the sticky leading columns: the first horizontally scrolling column starts here. */
/** The refresh animation of the table body moves every row by a few px for a moment: measure without it. */
function tbodyShift(): number {
  try { return new DOMMatrix(getComputedStyle(el.tableBody).transform).m42; } catch { return 0; }
}

function stickyEdge(): number {
  const box = el.tableScroll;
  const origin = box.getBoundingClientRect().left + box.clientLeft;
  let edge = origin;
  // from the CSS offset and width, not from the rect: a cell that has not stuck yet sits further right
  el.tableHead.querySelectorAll('tr:first-child th[class*="sticky-col"]').forEach((th: any) => {
    const left = parseFloat(getComputedStyle(th).left);
    if (Number.isFinite(left)) edge = Math.max(edge, origin + left + th.offsetWidth);
  });
  return edge;
}

/** Remembers the rows visible under the sticky header (with their offsets) and the first visible scrolling column. */
function captureViewAnchor(): ViewAnchor {
  const box = el.tableScroll;
  const boxRect = box.getBoundingClientRect();
  const headBottom = el.tableHead.getBoundingClientRect().bottom;
  const anchor: ViewAnchor = { tab: lastRenderedTab, top: box.scrollTop, left: box.scrollLeft, cols: 0, col: -1, colOffset: 0, rows: [] };
  for (const tr of Array.from(el.tableBody.rows) as any[]) {
    const rect = tr.getBoundingClientRect();
    if (rect.bottom <= headBottom) continue;
    if (rect.top >= boxRect.bottom || anchor.rows.length >= 40) break;
    const key = tr.dataset.key || tr.dataset.ticker;
    if (key) anchor.rows.push({ key, offset: rect.top - tbodyShift() - headBottom });
  }
  const cells = Array.from(el.tableHead.querySelectorAll('tr:first-child th')) as any[];
  const edge = stickyEdge();
  anchor.cols = cells.length;
  anchor.col = cells.findIndex(th => !/sticky-col/.test(th.className) && th.getBoundingClientRect().right > edge + 1);
  if (anchor.col >= 0) anchor.colOffset = cells[anchor.col].getBoundingClientRect().left - edge;
  return anchor;
}

/** Puts the first remembered row that still exists back at its old offset and the same column at its old place; falls back to the top when none of the visible rows survived. */
function restoreViewAnchor(anchor: ViewAnchor, keepRows: boolean): void {
  if (anchor.tab !== state.activeTab) return;
  const box = el.tableScroll;
  const atTop = anchor.top <= 0; // a view at the very top stays there while rows arrive above the first one (feeds still loading)
  if (keepRows && !atTop && state.activeTab === 'All' && store) {
    // the anchor row may sit beyond the first mounted chunk: mount chunks until it is in the DOM
    const position = new Map<string, number>();
    catalogVisibleIds.forEach((id, i) => position.set(store!.keys[id], i));
    const hit = anchor.rows.find(row => position.has(row.key));
    if (hit) while ((position.get(hit.key) as number) >= catalogRenderedCount && catalogRenderedCount < catalogVisibleIds.length) growCatalogChunk();
  }
  const headBottom = el.tableHead.getBoundingClientRect().bottom;
  if (keepRows && !atTop && anchor.rows.length) {
    const byKey = new Map<string, any>();
    for (const tr of Array.from(el.tableBody.rows) as any[]) {
      const key = tr.dataset.key || tr.dataset.ticker;
      if (key) byKey.set(key, tr);
    }
    const hit = anchor.rows.find(row => byKey.has(row.key));
    box.scrollTop = hit ? box.scrollTop + byKey.get(hit.key).getBoundingClientRect().top - tbodyShift() - headBottom - hit.offset : 0;
  } else if (!keepRows) box.scrollTop = anchor.top;
  const cells = Array.from(el.tableHead.querySelectorAll('tr:first-child th')) as any[];
  if (anchor.col >= 0 && cells.length === anchor.cols) box.scrollLeft += cells[anchor.col].getBoundingClientRect().left - stickyEdge() - anchor.colOffset;
  else box.scrollLeft = anchor.left;
}

// ---- remember the view per tab across page loads and tab switches ----

const VIEW_KEY = THEME_KEY.replace(/-theme$/, '') + '-view';
type SavedView = Pick<ViewAnchor, 'rows' | 'col' | 'colOffset' | 'cols'>;
let savedViews: Record<string, SavedView> = {};
try {
  const stored = JSON.parse(lsGet(VIEW_KEY) || '{}');
  if (stored && typeof stored === 'object') savedViews = stored;
} catch { /* unreadable storage: start from the top */ }
const settledViewTabs = new Set<string>();
let saveViewTimer: any = 0;

/**
 * A tab is restored once its rows exist (in the hub: once every feed is loaded, otherwise rows keep arriving above the saved one)
 * and their height has stopped changing for a few frames: right after the first render the CDN styles are not applied yet,
 * so positions measured then would be wrong.
 */
const restoringViewTabs = new Set<string>();

function applySavedView(): void {
  const tab = state.activeTab;
  if (!!state.loading || !el.tableBody.querySelector('tr[data-key], tr[data-ticker]')) return;
  const first = !settledViewTabs.has(tab);
  if (!first && lastRenderedTab === tab) return;
  if (restoringViewTabs.has(tab)) return;
  const saved = savedViews[tab];
  if (!saved || !Array.isArray(saved.rows)) { settledViewTabs.add(tab); return; }
  restoringViewTabs.add(tab);
  let lastHeight = -1;
  let stable = 0;
  let frames = 0;
  const step = (): void => {
    if (state.activeTab !== tab) { restoringViewTabs.delete(tab); return; }
    const row: any = el.tableBody.querySelector('tr[data-key], tr[data-ticker]');
    const height = row ? row.getBoundingClientRect().height : -1;
    stable = height === lastHeight ? stable + 1 : 0;
    lastHeight = height;
    if (stable < 3 && ++frames < 120) { requestAnimationFrame(step); return; }
    restoringViewTabs.delete(tab);
    settledViewTabs.add(tab);
    restoreViewAnchor({ tab, top: 1, left: 0, cols: saved.cols, col: saved.col, colOffset: saved.colOffset, rows: saved.rows }, true);
  };
  requestAnimationFrame(step);
}

function saveView(): void {
  const tab = state.activeTab;
  if (!settledViewTabs.has(tab)) return;
  const anchor = captureViewAnchor();
  if (!anchor.rows.length) return;
  savedViews[tab] = { cols: anchor.cols, col: anchor.col, colOffset: anchor.colOffset, rows: anchor.rows.slice(0, 5) };
  lsSet(VIEW_KEY, JSON.stringify(savedViews));
}

el.tableScroll.addEventListener('scroll', () => { clearTimeout(saveViewTimer); saveViewTimer = setTimeout(saveView, 250); }, { passive: true });
window.addEventListener('pagehide', saveView);

function currentQuery(): string {
  return state.queryByTab[state.activeTab] || '';
}

function setCurrentQuery(value: string): void {
  if (value) state.queryByTab[state.activeTab] = value;
  else delete state.queryByTab[state.activeTab];
  persistSearches();
}

function saveActiveTabQuery(): void {
  const query = (el.searchInput.value || '').trim();
  if (query) state.queryByTab[state.activeTab] = query;
  else delete state.queryByTab[state.activeTab];
  persistSearches();
}

function updateSearchClearBtn(): void {
  el.searchClearBtn.classList.toggle('hidden', !el.searchInput.value);
}

function syncSearchInput(): void {
  const query = currentQuery();
  if (document.activeElement !== el.searchInput && el.searchInput.value !== query) {
    el.searchInput.value = query;
  }
  syncSearchPlaceholder(isEtfCatalogTab(state.activeTab) ? '' : tabLabel(state.activeTab));
  updateSearchClearBtn();
}

function filterRows(rows: any[]): any[] {
  const tokens = normalizeSearchText(currentQuery()).split(/\s+/).filter(Boolean);
  if (!tokens.length) return rows;
  return rows.filter(row => {
    const text = String(row.searchIndex || '');
    return tokens.every(token => text.includes(token));
  });
}

function isEmptyValue(value: unknown): boolean {
  return value === null || value === undefined || value === '' || value === DASH || value === '—' || value === '-' || (typeof value === 'number' && Number.isNaN(value));
}

const SORT_COLLATOR = new Intl.Collator(undefined, { numeric: true });
type SortKeys = { empty: boolean; num: number | null; text: string; date: number };
type SortKeyed = SortKeys & { row: any };

/** The comparison keys of one cell, computed once per row (not once per comparison). The ETFs of a Watchlist row (fund keys `brand:ticker`) sort by the tickers the cell shows. */
function sortKeyOf(cell: unknown): SortKeys {
  const value = Array.isArray(cell) ? cell.map(keyTicker).join(', ') : cell;
  if (isEmptyValue(value)) return { empty: true, num: null, text: '', date: NaN };
  const text = String(value ?? '');
  const num = numberOrNull(value);
  return { empty: false, num, text, date: num === null ? parseDatePart(text) : NaN };
}

/** Generic sort for the small tabs (Watchlist, detail sheets); empty values always sort last. */
function sortRows(rows: any[]): any[] {
  if (state.sortKey === 'rank') return rows;
  const direction = state.sortDir === 'asc' ? 1 : -1;
  const key = state.sortKey;
  const keyed: SortKeyed[] = new Array(rows.length);
  for (let i = 0; i < rows.length; i++) keyed[i] = { row: rows[i], ...sortKeyOf(rows[i][key]) };
  keyed.sort((a, b) => {
    if (a.empty || b.empty) return a.empty && b.empty ? 0 : a.empty ? 1 : -1; // unavailable values last in both directions
    let order: number;
    if (a.num !== null && b.num !== null) order = a.num - b.num;
    else if (!Number.isNaN(a.date) && !Number.isNaN(b.date)) order = a.date - b.date; // dates in any of the brands' forms chronologically
    else order = SORT_COLLATOR.compare(a.text, b.text);
    return order * direction;
  });
  const out: any[] = new Array(keyed.length);
  for (let i = 0; i < keyed.length; i++) out[i] = keyed[i].row;
  return out;
}

function sortHeader(label: string, key: string, numeric = false, extraClass = '', badge = ''): string {
  const active = state.sortKey === key;
  const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
  const align = numeric ? ' text-right' : '';
  const tooltip = getHeaderTooltip(label);
  return `<th class="py-3.5 px-4${align}${extraClass ? ' ' + extraClass : ''}" title="${escapeHtml(tooltip)}"><div class="flex items-center gap-1.5${numeric ? ' justify-end' : ''}"><button data-sort="${escapeHtml(key)}" title="${escapeHtml(tooltip)}" class="uppercase tracking-wider hover:text-blue-600 dark:hover:text-blue-400 focus:outline-hidden focus:text-blue-600 dark:focus:text-blue-400">${escapeHtml(label)}${arrow}</button>${badge}</div></th>`;
}

/** Header badge with the column type (auto-detected or set by the user); click cycles the type, Shift+click returns to auto-detection. */
function typeBadgeHtml(scope: string, key: string, type: ColType, detected: ColType): string {
  const overridden = type !== detected;
  const title = `Column type: ${COL_TYPE_NAMES[type]} (${overridden ? 'set by you, detected: ' + COL_TYPE_NAMES[detected] : 'auto-detected'}). Click to cycle the type, Shift+click to return to auto-detection.`;
  return `<button type="button" data-type-col="${escapeHtml(key)}" data-filter-scope="${escapeHtml(scope)}" title="${escapeHtml(title)}" class="type-badge ${COL_TYPE_CLASSES[type]}${overridden ? ' is-override' : ''}">${COL_TYPE_LABELS[type]}</button>`;
}

type FilterCell = { key: string; label: string; type: ColType; extraClass: string };

/** The row of filter inputs under the column headers, one per column; a column whose expression does not parse shows the error in red. */
function filterRowHtml(scope: string, cells: FilterCell[], leading: string): string {
  return `<tr class="filter-row">${leading}${cells.map(cell => {
    const expression = filterExpressionFor(scope, cell.key);
    const active = expression.trim() !== '';
    const compiled = active ? compileFilter(expression, cell.type) : null;
    const error = compiled && !compiled.ok ? compiled.error : '';
    const help = `${error ? 'Cannot apply this filter: ' + error + '.\n' : ''}${COL_TYPE_HELP[cell.type]}`;
    return `<th class="filter-cell${cell.extraClass ? ' ' + cell.extraClass : ''}"><div class="filter-wrap"><input type="text" data-filter-col="${escapeHtml(cell.key)}" data-filter-scope="${escapeHtml(scope)}" value="${escapeHtml(expression)}" placeholder="${escapeHtml(COL_TYPE_PLACEHOLDERS[cell.type])}" spellcheck="false" autocomplete="off" aria-label="Filter ${escapeHtml(cell.label)}" title="${escapeHtml(help)}" class="filter-input${active ? ' is-active' : ''}${error ? ' is-invalid' : ''}" />${active ? `<button type="button" data-clear-filter="${escapeHtml(cell.key)}" data-filter-scope="${escapeHtml(scope)}" class="filter-clear" title="Clear this filter" aria-label="Clear the ${escapeHtml(cell.label)} filter">✕</button>` : ''}</div></th>`;
  }).join('')}</tr>`;
}

const STICKY_RANK_TIP = 'Sticky rank: the position of the row in the table sorted by the current column, before the column filters. Column filters only hide rows, so the numbers keep gaps (1, 4, 7...); the sort, the search and the top panel (brands, categories, blacklist, hide stale) rank again. Sticky # off: 1..N of the shown rows.';

function indexHeader(): string {
  return `<th class="py-3.5 px-4 w-12 text-center" title="${escapeHtml(state.stickyRank && currentFilterScope() ? STICKY_RANK_TIP : getHeaderTooltip('#'))}">#</th>`;
}

function useHeader(): string {
  const ids = catalogIds();
  const keys = store ? store.keys : [];
  const allSelected = ids.length > 0 && ids.every(id => state.selected.has(keys[id]));
  return `<th class="catalog-sticky-col catalog-sticky-use py-3.5 px-4 w-20 text-center" title="${escapeHtml(getHeaderTooltip('Use'))}">
    <div class="inline-flex items-center justify-center gap-1">
      <input type="checkbox" id="select-all-checkbox" ${allSelected ? 'checked' : ''} class="ui-check" title="Select / Deselect all visible ETFs" />
      <span>Use</span>
    </div>
  </th>`;
}

function bindSortHeaders(): void {
  el.tableHead.querySelectorAll('button[data-sort]').forEach((button: any) => {
    button.addEventListener('click', () => {
      const key = button.dataset.sort || 'rank';
      if (state.sortKey === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      else {
        state.sortKey = key;
        state.sortDir = ASC_FIRST_KEYS.includes(key) ? 'asc' : 'desc';
      }
      rememberSortForCurrentTab();
      renderBusy(false);
    });
  });
}

function bindSelectAllCheckbox(): void {
  const checkbox = el.tableHead.querySelector('#select-all-checkbox');
  if (!checkbox) return;
  checkbox.addEventListener('change', (event: any) => {
    event.stopPropagation();
    toggleVisibleSelection(Boolean(event.target.checked));
  });
  checkbox.addEventListener('click', (event: any) => event.stopPropagation());
}

const BASIS_BADGES: Record<string, { label: string; cls: string }> = {
  '1': { label: 'NAV', cls: 'src-official' },
  '2': { label: 'market', cls: 'src-official' },
  '3': { label: 'mixed', cls: 'src-mixed' },
  '4': { label: 'derived', cls: 'src-estimate' },
  none: { label: 'n/a', cls: 'src-none' },
};

/**
 * metrics.dividendYieldBasis: which definition stands behind dividendYield. A missing key (feeds not
 * refreshed yet) or an unknown code is "unknown": it never throws and is shown as a dash.
 */
const YIELD_BASES: Record<string, { badge: string; cls: string; label: string }> = {
  'official-trailing-12m': { badge: '12M', cls: 'src-official', label: 'Official trailing 12-month yield' },
  'official-distribution-rate': { badge: 'DIST', cls: 'src-official', label: 'Official distribution rate (latest distribution annualized / NAV)' },
  'official-other': { badge: 'OFFC', cls: 'src-official', label: 'Official yield (other definition)' },
  'computed-trailing-12m': { badge: 'CALC', cls: 'src-mixed', label: 'Computed trailing 12-month' },
  indicated: { badge: 'IND', cls: 'src-estimate', label: 'Indicated (regular distributions of a year / last close)' },
};
const YIELD_BASIS_MISSING = 'Basis not in the feed yet';

function yieldBasisCode(value: unknown): string {
  const code = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return Object.prototype.hasOwnProperty.call(YIELD_BASES, code) ? code : '';
}

/** Human label of a basis code, '' when unknown (filters, sorting and exports use the label). */
function yieldBasisLabel(code: string): string {
  return code ? YIELD_BASES[code].label : '';
}

function yieldBasisTip(id: number): string {
  return store ? yieldBasisLabel(store.yieldBasis[id]) || YIELD_BASIS_MISSING : YIELD_BASIS_MISSING;
}

function yieldCell(id: number): string {
  const s = store;
  if (!s) return '';
  return `<td class="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300" title="${escapeHtml(yieldBasisTip(id))}">${formatPercent(s.num.dividendYield[id])}</td>`;
}

function yieldBasisCell(id: number): string {
  const s = store;
  if (!s) return '';
  const code = s.yieldBasis[id];
  const badge = code ? `<span class="src-badge ${YIELD_BASES[code].cls}">${YIELD_BASES[code].badge}</span>` : `<span class="text-slate-400 dark:text-slate-500">${DASH}</span>`;
  return `<td class="py-2.5 px-4" title="${escapeHtml(yieldBasisTip(id))}">${badge}</td>`;
}

function sourceBadge(id: number): string {
  if (!store) return '';
  const cls = store.basisCls[id];
  const badge = BASIS_BADGES[Number.isFinite(cls) ? String(cls) : 'none'];
  const metrics = store.raw[id].metrics || {};
  const title = `${metrics.returnsBasis || 'unavailable'}${metrics.performanceAsOf ? ` (as of ${metrics.performanceAsOf})` : ''}`;
  return `<span class="src-badge ${badge.cls}" title="${escapeHtml(title)}">${badge.label}</span>`;
}

function fundRowHtml(id: number, index: number): string {
  const s = store;
  if (!s) return '';
  const raw = s.raw[id];
  const key = s.keys[id];
  const selected = state.selected.has(key);
  const metrics = raw.metrics || {};
  const num = s.num;
  const numCls = 'py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300';
  const pct = (name: string): string => `<td class="${numCls}">${formatPercent(num[name][id])}</td>`;
  const stale = isStaleId(id);
  const asOf = metrics.performanceAsOf || '';
  return `
        <tr data-key="${escapeHtml(key)}" class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30 ${selected ? 'selected-row' : ''}">
          <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${catalogRowNumber(id, index)}</td>
          <td class="catalog-sticky-col catalog-sticky-use py-2.5 px-4 text-center">
            <div class="inline-flex items-center justify-center gap-1.5">
              <input data-checkbox="${escapeHtml(key)}" type="checkbox" ${selected ? 'checked' : ''} class="ui-check" aria-label="Use ${escapeHtml(s.ticker[id])}" />
              <button data-blacklist="${escapeHtml(key)}" class="w-4 h-4 rounded-sm text-slate-300 dark:text-slate-600 hover:text-rose-500 dark:hover:text-rose-400 leading-none transition" title="Blacklist ${escapeHtml(s.ticker[id])} - hide it from All ETFs">✕</button>
            </div>
          </td>
          <td class="catalog-sticky-col catalog-sticky-ticker py-2.5 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400">${escapeHtml(s.ticker[id])}</td>
          <td class="py-2.5 px-4 text-slate-600 dark:text-slate-300" title="${escapeHtml(BRANDS[s.brandIdx[id]].repo)}">${escapeHtml(s.brandText[id])}</td>
          <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-medium" title="${escapeHtml(s.name[id])}">${escapeHtml(s.name[id])}${closedBadgeHtml(raw)}</td>
          <td class="py-2.5 px-4 text-slate-600 dark:text-slate-300">${escapeHtml(s.categoryText[id] || DASH)}</td>
          <td class="${numCls}">${scoreBadgeHtml(num.scoreEntry[id])}</td>
          <td class="${numCls}">${scoreBadgeHtml(num.scoreDividend[id])}</td>
          ${whyCellHtml(id)}
          <td class="${numCls}">${escapeHtml(raw.nav || DASH)}</td>
          ${range52wCellHtml(metrics, numCls)}
          <td class="${numCls}">${range52wPriceText(metrics.week52Low)}</td>
          <td class="${numCls}">${range52wPriceText(metrics.week52High)}</td>
          <td class="${numCls}">${formatMoney(num.aumValue[id])}</td>
          ${terCell(id)}
          ${yieldCell(id)}
          ${pct('secYield')}
          ${yieldBasisCell(id)}
          <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300">${escapeHtml(s.freqText[id] || DASH)}</td>
          ${pct('ytd')}
          ${pct('tr1y')}
          ${pct('tr3y')}
          ${pct('tr5y')}
          ${pct('tr10y')}
          ${pct('cagr3y')}
          ${pct('cagr5y')}
          ${pct('cagr10y')}
          ${pct('siAnn')}
          <td class="py-2.5 px-4">${sourceBadge(id)}</td>
          <td class="py-2.5 px-4 font-mono ${stale ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'}"${stale ? ` title="${asOf ? 'Returns are older than ' + state.staleDays + ' days' : 'Return as-of date is unknown'}"` : ''}>${escapeHtml(asOf || DASH)}</td>
          <td class="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400">${escapeHtml(raw.inceptionDate || DASH)}</td>
          <td class="${numCls}">${formatInteger(num.holdings[id])}</td>
          <td class="${numCls}">${formatInteger(num.history[id])}</td>
          <td class="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400">${escapeHtml(raw.asOfDate || DASH)}</td>
        </tr>
      `;
}

/** Expense ratio cell: NET (terValue) shown, GROSS (terGrossValue) in the tooltip when published. */
function terCell(id: number): string {
  const s = store;
  if (!s) return '';
  const gross = s.num.terGrossValue[id];
  const text = terText(id);
  const tip = Number.isFinite(gross) ? ` title="Net expense ratio. Gross (before waivers): ${gross.toFixed(2)}%"` : '';
  return `<td class="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300"${tip}>${escapeHtml(text)}</td>`;
}

const CATALOG_COLSPAN = CATALOG_COLUMNS.length + CATALOG_LEADING_CELLS;

function catalogMoreRowHtml(remaining: number): string {
  return `<tr id="catalog-more-row" class="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30 transition"><td colspan="${CATALOG_COLSPAN}" class="py-3 text-center text-xs text-slate-400 dark:text-slate-500">Scroll or click to load more rows… (${remaining.toLocaleString('en-US')} remaining)</td></tr>`;
}

/** Scroll/click extension of the mounted catalog chunk (bounded DOM, rows appended in place). */
function growCatalogChunk(): void {
  if (state.activeTab !== 'All') return;
  const ids = catalogVisibleIds;
  const from = Math.min(ids.length, catalogRenderedCount);
  if (from >= ids.length) return;
  const to = Math.min(ids.length, from + CATALOG_CHUNK);
  catalogRenderedCount = to;
  const more = el.tableBody.querySelector('#catalog-more-row');
  if (more) more.remove();
  let html = '';
  for (let i = from; i < to; i++) html += fundRowHtml(ids[i], i);
  if (to < ids.length) html += catalogMoreRowHtml(ids.length - to);
  el.tableBody.insertAdjacentHTML('beforeend', html);
}

function renderFundsTable(): void {
  const ids = catalogIds();
  catalogVisibleIds = ids;
  const sig = [state.sortKey, state.sortDir, catalogQuery(), hiddenCategoriesSig(), hiddenBrandsSig(), state.hideStale, state.staleDays, store ? store.version : 0, blacklistVersion, catalogFilterSig(), screener.sig()].join('|');
  if (sig !== catalogChunkSig) {
    catalogChunkSig = sig;
    catalogRenderedCount = CATALOG_CHUNK;
  }
  const mounted = Math.min(ids.length, catalogRenderedCount);

  const filterColumns = catalogFilterColumns();
  const badgeFor = (col: CatalogColumn): string => typeBadgeHtml('catalog', col.key, catalogColumnType(col), detectedCatalogType(col));
  const headerRow = `<tr>
      ${indexHeader()}
      ${useHeader()}
      ${filterColumns.map(col => sortHeader(col.label, col.key, col.kind === 'num', col.key === 'ticker' ? 'catalog-sticky-col catalog-sticky-ticker' : '', badgeFor(col))).join('')}
    </tr>`;
  const filterLeading = `<th class="filter-cell"></th><th class="filter-cell catalog-sticky-col catalog-sticky-use"><div class="flex items-center justify-center gap-1 text-slate-400 dark:text-slate-500 text-[0.65rem] uppercase tracking-wider"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h18l-7 8v6l-4 2v-8z"/></svg>filter</div></th>`;
  const filterRow = state.showFilters
    ? filterRowHtml('catalog', filterColumns.map(col => ({ key: col.key, label: col.label, type: catalogColumnType(col), extraClass: col.key === 'ticker' ? 'catalog-sticky-col catalog-sticky-ticker' : '' })), filterLeading)
    : '';
  el.tableHead.innerHTML = headerRow + filterRow;
  bindSortHeaders();
  bindSelectAllCheckbox();

  if (!ids.length) {
    const message = !store || (store.n === 0 && !state.loading && loadedBrandCount() === 0)
      ? (state.loading ? `Loading ETF catalogs of ${BRANDS.length} brands…` : 'No brand feed could be loaded. Check the network or serve this folder next to the cloned sibling repositories (bunx serve . -p 1234).')
      : 'No ETFs match your search and filters.';
    el.tableBody.innerHTML = `<tr><td colspan="${CATALOG_COLSPAN}" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(message)}</td></tr>`;
  } else {
    let html = '';
    for (let i = 0; i < mounted; i++) html += fundRowHtml(ids[i], i);
    if (mounted < ids.length) html += catalogMoreRowHtml(ids.length - mounted);
    el.tableBody.innerHTML = html;
  }

  renderCatalogStatus(ids);
}

/** Status line, ETF counter and subtitle of the catalog table: the part of the render that follows the selection. */
function renderCatalogStatus(ids: number[]): void {
  const selected = selectedKeys().length;
  const queryText = catalogQuery() ? ` matching “${catalogQuery()}”` : '';
  const rankText = state.stickyRank && ids.length ? ` # = rank among ${catalogBaseline().ids.length.toLocaleString('en-US')} before the column filters.` : '';
  const screenText = Object.keys(screener.scr.chips).length ? ` passing the screener (${screenerChoiceText()})` : '';
  setStatus(`Showing ${ids.length} ETF${ids.length === 1 ? '' : 's'}${queryText}${screenText}.${selected ? ` ${selected} selected.` : ' No ETFs selected yet.'}${rankText}`, selected ? 'success' : 'info');
  el.tickerCount.textContent = `${ids.length.toLocaleString('en-US')} ETFs`;
  renderSubtitle();
}

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

// ---- column filters: scope, commit, type overrides, toolbar -------------------------------------

type GridCol = { label: string; key: string; fkey: string; numeric: boolean; extraClass?: string }; // key = sort key, fkey = key of the filter and of the type override
type GridTypes = { keys: string[]; types: ColType[]; detected: ColType[] };

/** Per scope: the columns, detected types and effective types of the table that was rendered last. */
const gridTypeCache: Record<string, GridTypes> = {};

const WATCHLIST_COLS: GridCol[] = [
  { label: 'Ticker', key: 'symbol', fkey: 'symbol', numeric: false, extraClass: 'watchlist-sticky-col watchlist-sticky-ticker' },
  { label: 'Name', key: 'name', fkey: 'name', numeric: false },
  { label: 'ETFs', key: 'funds', fkey: 'funds', numeric: false },
  { label: '# ETFs', key: 'fundCount', fkey: 'fundCount', numeric: true },
  { label: 'Weight Sum', key: 'weightSum', fkey: 'weightSum', numeric: true },
  { label: 'Max Weight', key: 'maxWeight', fkey: 'maxWeight', numeric: true },
  { label: 'Identifier', key: 'identifier', fkey: 'identifier', numeric: false },
];

/** Columns of a sheet (holdings, history, distributions): filters and type overrides are keyed by the header text, because the headers differ between brands. */
function sheetCols(headers: string[], numericHeaders: string[]): GridCol[] {
  const seen = new Set<string>();
  return headers.map((header, index) => {
    const label = header || `Col ${index + 1}`;
    const fkey = seen.has(label) ? `${label} #${index + 1}` : label;
    seen.add(label);
    return { label, key: `col${index}`, fkey, numeric: numericHeaders.includes(header) };
  });
}

/** Detects the column types from `source` (`cells` = display strings), applies the filters of the scope to `rows` (order kept) and remembers the types for the header. */
function applyGridFilters(scope: string, cols: GridCol[], rows: any[], source: any[] = rows): any[] {
  const sample = source.slice(0, 200);
  const detected = cols.map((col, i) => detectColType(sample.map(row => String(row.cells[i] ?? ''))));
  const types = cols.map((col, i) => typeOverrideFor(scope, col.fkey) || detected[i]);
  gridTypeCache[scope] = { keys: cols.map(col => col.fkey), types, detected };
  const active: Array<{ index: number; type: ColType; test: (num: number, text: string) => boolean }> = [];
  cols.forEach((col, index) => {
    const expression = filterExpressionFor(scope, col.fkey);
    if (!expression.trim()) return;
    const compiled = compileFilter(expression, types[index]);
    if (compiled && compiled.ok) active.push({ index, type: types[index], test: compiled.test });
  });
  if (!active.length) return rows;
  return rows.filter(row => active.every(filter => {
    const cell = String(row.cells[filter.index] ?? '');
    return filter.type === 'string' ? filter.test(NaN, cell.toLowerCase()) : filter.test(parseCellValue(cell, filter.type), '');
  }));
}

/** ONE cached baseline of the shown grid table: its rows after the search, sorted, before the column filters, with the rank of each row. */
let gridBaselineCache: { sig: string; source: unknown[]; all: any[]; rows: any[]; rank: Map<any, number> } | null = null;

/** Rows of a grid table as shown: the sorted baseline is rebuilt only when the data, search or sort change; the column filters then only drop rows from it. */
function gridView(scope: string, cols: GridCol[], source: unknown[], build: () => any[]): any[] {
  const sig = [scope, state.sortKey, state.sortDir, currentQuery(), source.length].join('|');
  let cache = gridBaselineCache;
  if (!cache || cache.sig !== sig || cache.source !== source) {
    const all = build();
    const rows = sortRows(filterRows(all));
    const rank = new Map<any, number>();
    rows.forEach((row, index) => rank.set(row, index + 1));
    cache = gridBaselineCache = { sig, source, all, rows, rank };
  }
  return applyGridFilters(scope, cols, cache.rows, cache.all);
}

/** Number shown in the # column of a grid row: the sticky rank, or the row number of the shown rows. */
function gridRowNumber(row: any, index: number): number {
  const rank = state.stickyRank && gridBaselineCache ? gridBaselineCache.rank.get(row) : undefined;
  return rank === undefined ? index + 1 : rank;
}

/** Header row (sort buttons + type badges) and, when shown, the filter row of a grid table. */
function gridHeadHtml(scope: string, cols: GridCol[]): string {
  const info = gridTypeCache[scope];
  const types = info && info.keys.length === cols.length ? info : null;
  const badge = (col: GridCol, i: number): string => (types ? typeBadgeHtml(scope, col.fkey, types.types[i], types.detected[i]) : '');
  const filterRow = types && state.showFilters
    ? filterRowHtml(scope, cols.map((col, i) => ({ key: col.fkey, label: col.label, type: types.types[i], extraClass: col.extraClass && col.extraClass.includes('sticky') ? col.extraClass : '' })), '<th class="filter-cell"></th>')
    : '';
  return `<tr>${indexHeader()}${cols.map((col, i) => sortHeader(col.label, col.key, col.numeric, col.extraClass || '', badge(col, i))).join('')}</tr>${filterRow}`;
}

/** Which set of filters belongs to the shown table: All ETFs, Watchlist or a detail sheet (none for the overview). */
function currentFilterScope(): string {
  if (isEtfCatalogTab(state.activeTab)) return 'catalog';
  if (state.activeTab === 'watchlist') return 'watchlist';
  const key = detailTabKey(state.activeTab);
  return isDetailTab(state.activeTab) && (key === 'holdings' || key === 'history' || key === 'distributions') ? key : '';
}

function activeFilterCount(scope: string): number {
  const info = gridTypeCache[scope];
  const keys = scope === 'catalog' ? catalogFilterColumns().map(col => col.key) : info ? info.keys : [];
  return keys.filter(key => filterExpressionFor(scope, key).trim() !== '').length;
}

function renderFilterControls(): void {
  const scope = currentFilterScope();
  const count = scope ? activeFilterCount(scope) : 0;
  el.filtersBtn.disabled = !scope;
  el.filtersBtn.setAttribute('aria-pressed', String(state.showFilters));
  el.filtersBtn.classList.toggle('is-filtered', count > 0);
  el.filtersSummary.textContent = state.showFilters ? 'on' : 'off';
  el.filtersBadge.hidden = count === 0;
  el.filtersBadge.textContent = String(count);
  renderClearFilters();
  el.rankBtn.disabled = !scope; // the overview has no column filters: its # is always 1..N
  el.rankBtn.setAttribute('aria-pressed', String(state.stickyRank));
  el.rankBtn.classList.toggle('is-filtered', state.stickyRank && Boolean(scope));
  el.rankSummary.textContent = state.stickyRank ? 'on' : 'off';
}

let clearFiltersPill: ClearFiltersPill | null = null;

/** Everything that narrows the shown table: what the pill counts and clearShownFilters() takes out */
function renderClearFilters(): void {
  const scope = currentFilterScope();
  const n = countFilters({
    catalog: isEtfCatalogTab(state.activeTab),
    columns: scope ? activeFilterCount(scope) : 0,
    search: currentQuery(),
    chips: Object.keys(screener.scr.chips).length,
  });
  clearFiltersPill?.update(n, 'Clear Filters', `Clear all ${n} filters`);
}

/** The second header row sticks right below the first one: tell the CSS how tall the first row is. */
function syncHeadHeight(): void {
  const first = el.tableHead.querySelector('tr');
  if (first) el.tableScroll.style.setProperty('--head-h', `${first.getBoundingClientRect().height}px`);
}

/** Re-renders the table after a filter change and puts the caret back into the filter input that was being edited. */
function rerenderKeepingFilterFocus(): void {
  withBusy('Applying the filter…', () => {
    const active: any = document.activeElement; // read when the work runs, so a key typed meanwhile keeps its caret
    const key = active && active.dataset ? active.dataset.filterCol : undefined;
    const scope = active && active.dataset ? active.dataset.filterScope : undefined;
    const caret = key !== undefined && typeof active.selectionStart === 'number' ? active.selectionStart : 0;
    suppressTableAnimation = true;
    render();
    suppressTableAnimation = false;
    if (key === undefined) return;
    const next: any = Array.from(el.tableHead.querySelectorAll('input[data-filter-col]')).find((node: any) => node.dataset.filterCol === key && node.dataset.filterScope === scope);
    if (next) { next.focus(); try { next.setSelectionRange(caret, caret); } catch { /* not a text input */ } }
  });
}

const filterTimers: Map<string, any> = new Map();

function setFilter(scope: string, key: string, value: string): void {
  const next = { ...(state.filters[scope] || {}) };
  if (value.trim() === '') delete next[key];
  else next[key] = value;
  state.filters[scope] = next;
  persistColumnFilters();
  rerenderKeepingFilterFocus();
}

/** Typing applies the filter after a short pause (FILTER_DEBOUNCE_MS), also when the input loses focus meanwhile; Enter applies it at once (a re-render on blur-sm would swallow the click on a header). */
function scheduleFilter(scope: string, key: string, value: string): void {
  const id = `${scope}:${key}`;
  const pending = filterTimers.get(id);
  if (pending !== undefined) clearTimeout(pending);
  filterTimers.set(id, setTimeout(() => { filterTimers.delete(id); if (filterExpressionFor(scope, key) !== value) setFilter(scope, key, value); }, FILTER_DEBOUNCE_MS));
}

function flushFilter(scope: string, key: string, value: string): void {
  const id = `${scope}:${key}`;
  const pending = filterTimers.get(id);
  if (pending !== undefined) { clearTimeout(pending); filterTimers.delete(id); }
  if (filterExpressionFor(scope, key) !== value) setFilter(scope, key, value);
}

/** Column filters of the shown table and the tab's search; on All ETFs the screener chips too.
 * Own presets, sort, columns, brands, categories, hide stale, the blacklist and the selection stay */
function clearShownFilters(): void {
  filterTimers.forEach(timer => clearTimeout(timer));
  filterTimers.clear();
  const scope = currentFilterScope();
  if (scope) {
    state.filters[scope] = {};
    persistColumnFilters();
  }
  el.searchInput.value = '';
  setCurrentQuery('');
  updateSearchClearBtn();
  if (isEtfCatalogTab(state.activeTab) && Object.keys(screener.scr.chips).length) {
    screener.scr.chips = {};
    screener.changed(); // re-renders the table itself
    return;
  }
  renderBusy();
}

function detectedTypeFor(scope: string, key: string): ColType {
  if (scope === 'catalog') {
    const col = catalogFilterColumns().find(item => item.key === key);
    return col ? detectedCatalogType(col) : 'string';
  }
  const info = gridTypeCache[scope];
  const index = info ? info.keys.indexOf(key) : -1;
  return info && index >= 0 ? info.detected[index] : 'string';
}

/** Header badge click: next type in the cycle; Shift+click returns to auto-detection. */
function cycleColumnType(scope: string, key: string, reset: boolean): void {
  const detected = detectedTypeFor(scope, key);
  const current = typeOverrideFor(scope, key) || detected;
  const next = reset ? detected : ALL_COL_TYPES[(ALL_COL_TYPES.indexOf(current) + 1) % ALL_COL_TYPES.length];
  const map = { ...(state.typeOverrides[scope] || {}) };
  if (next === detected) delete map[key];
  else map[key] = next;
  state.typeOverrides[scope] = map;
  persistColumnTypes();
  renderBusy();
}

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

type HoldingPosition = { fund: string; name: string; identifier: string; weight: number | null; cells: Record<string, unknown> };

const MISSING_TOKENS = new Set(['', '-', '--', '—', '–', 'N/A', 'NA', 'NONE', 'NULL']);

/**
 * Treats blank / dash / N/A-style placeholders as missing. All-zero CUSIPs
 * (published as `000000000` verbatim by some EDGAR N-PORT filings) also count
 * as missing, so identifier-less rows fall through to the name instead of
 * collapsing into one garbage key.
 */
function cleanKeyPart(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text || MISSING_TOKENS.has(text.toUpperCase())) return '';
  if (/^0+$/.test(text)) return '';
  return text.toUpperCase();
}

// ---- security identity of a holding (ETF-C3): the Watchlist merges rows of one security, never rows that only share a ticker ----

/** Value of an identifier character: 0-9, then A-Z as 10..35, then the CUSIP extras * @ # (-1 for anything else). */
function idCharValue(c: string): number {
  return '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ*@#'.indexOf(c);
}

/** A 9-character CUSIP (or CINS) with a valid check digit. */
function isCusip(text: string): boolean {
  if (!/^[0-9A-Z*@#]{8}[0-9]$/.test(text)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const value = idCharValue(text.charAt(i)) * (i % 2 ? 2 : 1);
    sum += Math.floor(value / 10) + (value % 10);
  }
  return (10 - (sum % 10)) % 10 === Number(text.charAt(8));
}

/** A 12-character ISIN: country, 9-character national code, Luhn check digit over the letters expanded to numbers. */
function isIsin(text: string): boolean {
  if (!/^[A-Z]{2}[0-9A-Z]{9}[0-9]$/.test(text)) return false;
  let digits = '';
  for (let i = 0; i < text.length; i++) digits += String(idCharValue(text.charAt(i)));
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits.charAt(digits.length - 1 - i));
    if (i % 2) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** A 7-character SEDOL (no vowels) with a valid check digit. */
function isSedol(text: string): boolean {
  if (!/^[0-9B-DF-HJ-NP-TV-Z]{6}[0-9]$/.test(text)) return false;
  const weights = [1, 3, 1, 7, 3, 9, 1];
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += idCharValue(text.charAt(i)) * weights[i];
  return sum % 10 === 0;
}

/** A 12-character FIGI (BBG prefix, no vowels). */
function isFigi(text: string): boolean {
  return /^BBG[0-9B-DF-HJ-NP-TV-Z]{8}[0-9]$/.test(text);
}

const identifierKeyCache: Map<string, string[]> = new Map();

/**
 * Namespaced keys of one identifier cell (already cleaned and upper case), recognized by format and check digit whatever
 * column it came from (Vanguard's CUSIP column also holds SEDOLs and ISINs): `C:` CUSIP, `I:` ISIN, `F:` FIGI, `S:` SEDOL.
 * A U.S. or Canadian ISIN, or one built on a CINS, also gives its CUSIP, a British or Irish one its SEDOL, so brands that
 * publish different identifiers of one security still meet. All-digit CUSIPs and SEDOLs that lost a leading zero in a
 * spreadsheet are padded back. Anything else (cash lines, option symbols, swaps, internal codes) gives none.
 */
function identifierKeys(text: string): string[] {
  const cached = identifierKeyCache.get(text);
  if (cached) return cached;
  let keys: string[] = [];
  if (isFigi(text)) keys = [`F:${text}`];
  else if (isIsin(text)) {
    keys = [`I:${text}`];
    const national = text.slice(2, 11);
    if ((/^(US|CA)/.test(text) || /^[A-Z]/.test(national)) && isCusip(national)) keys.push(`C:${national}`);
    if (/^(GB|IE|GG|JE|IM)00/.test(text) && isSedol(text.slice(4, 11))) keys.push(`S:${text.slice(4, 11)}`);
  } else if (isCusip(text)) keys = [`C:${text}`];
  else if (/^\d{8}$/.test(text) && isCusip(`0${text}`)) keys = [`C:0${text}`];
  else if (isSedol(text)) keys = [`S:${text}`];
  else if (/^\d{6}$/.test(text) && isSedol(`0${text}`)) keys = [`S:0${text}`];
  identifierKeyCache.set(text, keys);
  return keys;
}

/** Cells that may hold a security identifier, in the order their values are tried. */
const SECURITY_ID_COLUMNS = ['CUSIP', 'ISIN', 'FIGI', 'SEDOL', 'Identifier', 'Security ID'];

/** Legal-form and share-class words dropped from a name before a match. */
const NAME_NOISE_WORDS = ['INC', 'INCORPORATED', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'LTD', 'LIMITED', 'PLC', 'LLC', 'THE', 'CL', 'CLASS', 'COM', 'COMMON', 'STOCK', 'SHS', 'SHARES', 'ORD', 'NPV'];

/** More words dropped when the ticker matches too: by name alone HULIC REIT is not HULIC. */
const TICKER_MATCH_NOISE_WORDS = ['COS', 'COMPANIES', 'CLAS', 'REIT', 'PUBLIC', 'SE', 'AG', 'SA', 'NV', 'ASA', 'SPA', 'AB', 'OYJ', 'LP', 'PARTNER'];

/** The depositary receipt wording and all after it (SAP ADR REPRESENTING = SAP SE): the ticker already says which listing. */
const RECEIPT_TAIL = /\b((SP|SPON|SPONS|SPONSORED|UNSPONSORED)[\s-]+)?(ADR|ADS|AMERICAN DEPOSIT[AO]RY)\b.*$/;

/** Abbreviations and variants some brands print, in one spelling for the ticker+name match. */
const NAME_ABBREVIATIONS: Record<string, string> = { PPTYS: 'PROPERTIES', FINANCE: 'FINANCIAL' };

/** US state after the legal form (Kimco Realty Corp/MD). Never a slash inside a name: USD/CHF FWD stays apart from USD/SGD FWD. */
const STATE_SUFFIX = /\b(INC|CORP|CO|LTD|BANCORP|TRUST|TR)\.?\s*\/[A-Z]{2}\s*$/;

/** Words of another issue of the same issuer (preferred, depositary and unit shares, notes), which shows the common stock's ticker. ADRs and LP units are not one. */
const OTHER_ISSUE = /%|\b(PREF\w*|PFD|PRF|PERP\w*|CUM|CUMU\w*|CONV\w*|DRC|REPSTG|CAP TR|CAPITAL TRUST|SERIES|SENIO\w*|NOTES?|SECS|FIXED)\b|(?<!\bAMERICAN )\bDEPOSI\w*|(?<!\b(LP|PARTNERS) )\bUNITS\b/i;

/** Name in upper case without punctuation or legal-form words (Apple Inc. = APPLE INC): the match of a row by its name alone. */
function plainNameKey(name: string): string {
  return name.toUpperCase().replace(/&/g, ' AND ').split(/[^A-Z0-9]+/).filter(word => word && NAME_NOISE_WORDS.indexOf(word) < 0).join(' ');
}

const securityNameCache: Map<string, string> = new Map();

/**
 * Name in one spelling for the ticker+name match: also no share-class letter or state suffix (ALPHABET CLASS A =
 * Alphabet Inc, McDonald's Corp = MCDONALDS). The class letter adds nothing here: the match also needs the same ticker,
 * and GOOGL and GOOG differ in it.
 */
function securityNameKey(name: string): string {
  const cached = securityNameCache.get(name);
  if (cached !== undefined) return cached;
  const text = name.toUpperCase().replace(/['’]/g, '').replace(STATE_SUFFIX, '$1').replace(RECEIPT_TAIL, ' ').replace(/\b(CLASS|CLAS|CL)\b[\s.-]*[A-Z]\b/g, ' ');
  const key = plainNameKey(text).split(' ').filter(word => TICKER_MATCH_NOISE_WORDS.indexOf(word) < 0).map(word => NAME_ABBREVIATIONS[word] || word).join(' ');
  securityNameCache.set(name, key);
  return key;
}

/**
 * True for two spellings of one company name: the shorter one starts the longer one, spaces aside (ILLINOIS TOOL =
 * ILLINOIS TOOL WORKS), or both start with the same two words (ROYAL CARIBBEAN GROUP = ROYAL CARIBBEAN CRUISES). Only
 * asked about rows of one ticker, never about another issue (`OTHER_ISSUE`).
 */
function isSameCompanyName(a: string, b: string): boolean {
  // two dates or numbers that differ are two contracts (USD CHF FWD 20261201 and 20261216)
  const numbers = (name: string): string => (name.match(/\d+/g) || []).join(' ');
  if (numbers(a) && numbers(b) && numbers(a) !== numbers(b)) return false;
  const [first, second] = a.split(' ');
  const words = b.split(' ');
  if (second && first.length > 2 && second.length > 2 && words[0] === first && words[1] === second) return true;
  const x = a.replace(/ /g, '');
  const y = b.replace(/ /g, '');
  const short = x.length < y.length ? x : y;
  return short.length >= 5 && (x.length < y.length ? y : x).startsWith(short);
}

/** Asset classes of debt (bonds, notes, bills, loans, mortgage and asset-backed) in the brands' Asset Class or Asset Category cells, N-PORT codes included. */
const DEBT_CLASS = /\b(fixed income|bonds?|treasur\w*|debt|dbt|notes?|bills?|govt|government|municipal|muni|loans?|lon|mbs|abs|cmo|remic|agency|sovereign|yankee|mortgage|asset backed|fnma|fhlmc|gnma|umbs)\b/i;

const debtClassCache: Map<string, boolean> = new Map();

/** True for a debt row: a debt asset class, a coupon or a maturity date. Its ticker is the issuer's, so it never meets the issuer's stock by ticker and name. */
function isDebtRow(cells: Record<string, unknown>): boolean {
  const classes = [cells['Asset Class'], cells['Asset Category'], cells['Security Type'], cells.Type];
  for (let i = 0; i < classes.length; i++) {
    const text = String(classes[i] ?? '');
    if (!text) continue;
    let debt = debtClassCache.get(text);
    if (debt === undefined) {
      debt = DEBT_CLASS.test(text);
      debtClassCache.set(text, debt);
    }
    if (debt) return true;
  }
  const coupon = cleanKeyPart(cells.Coupon) || cleanKeyPart(cells['Coupon (%)']);
  if (coupon && Number.isFinite(Number(coupon.replace(/[%,\s]/g, '')))) return true;
  return /\d/.test(cleanKeyPart(cells.Maturity) || cleanKeyPart(cells['Maturity Date']));
}

/** Ticker in one spelling for the ticker+name match: BRK/B, BRK.B, BRK-B are one; U.S. exchange codes (AAPL UW, NVDA.O) are dropped. */
function securityTickerKey(ticker: string): string {
  return ticker.replace(/\.(O|N|OQ)$/, '').replace(/[\s./-]+/g, ' ').replace(/ (US|UN|UW|UQ|UR|UA|UP|UF|UV)$/, '').trim();
}

/** Watchlist identity of one holding row: `key` merges rows, `shown` is the Ticker cell, `ticker` the real ticker for Copy Tickers ('' when none). */
type SecurityKey = { key: string; shown: string; ticker: string };

/**
 * Groups holding rows (header -> cell, from object and array pages alike) into securities and returns each row's key.
 * Rows are one security when they share a CUSIP, ISIN, FIGI or SEDOL (`identifierKeys`). A row without one of those
 * is matched by its other identifier text (cash lines, option symbols), or else by ticker and name.
 * Ticker and name (plus debt or not: a bond carries its issuer's ticker) also join identified groups that publish
 * different identifier kinds (one brand only SEDOLs, another only CUSIPs), but only when no two groups of that ticker
 * and name disagree on a CUSIP, ISIN or SEDOL (FIGIs are not compared: VanEck publishes the composite FIGI of a stock,
 * Schwab another level of it), and a row without identifiers joins an identified group only when exactly one group has
 * its ticker and name (or, failing that, another spelling of it, `isSameCompanyName`). The name as printed is matched
 * first, then in one spelling (`securityNameKey`). A mislabelled row takes no part. A ticker alone never merges anything: Vanguard's `T` on Treasuries stays apart from AT&T,
 * MRK GY from MRK, 000100 of Yuhan from 000100 of TCL. The key is the group's first identifier (CUSIP, else ISIN,
 * FIGI, SEDOL), the shown text its main ticker (else the identifier, else the name).
 */
function securityKeys(rows: Array<Record<string, unknown>>): SecurityKey[] {
  const count = rows.length;
  const parent: number[] = new Array(count);
  // per group root: the first CUSIP, ISIN, SEDOL and FIGI key seen in the group ('' = none)
  const cusip: string[] = new Array(count);
  const isin: string[] = new Array(count);
  const sedol: string[] = new Array(count);
  const figi: string[] = new Array(count);
  const strong: boolean[] = new Array(count);
  const primary: string[] = new Array(count);
  // ticker, name and debt or not: with the name as printed, and in one spelling
  const exactPairs: string[] = new Array(count);
  const pairs: string[] = new Array(count);
  const tickers: string[] = new Array(count);
  const names: string[] = new Array(count);
  const find = (index: number): number => {
    let root = index;
    while (parent[root] !== root) root = parent[root];
    let at = index;
    while (parent[at] !== root) {
      const next = parent[at];
      parent[at] = root;
      at = next;
    }
    return root;
  };
  const identified = (root: number): boolean => !!(cusip[root] || isin[root] || sedol[root] || figi[root]);
  const union = (a: number, b: number): void => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA === rootB) return;
    const low = rootA < rootB ? rootA : rootB;
    const high = rootA < rootB ? rootB : rootA;
    parent[high] = low;
    if (!cusip[low]) cusip[low] = cusip[high];
    if (!isin[low]) isin[low] = isin[high];
    if (!sedol[low]) sedol[low] = sedol[high];
    if (!figi[low]) figi[low] = figi[high];
  };
  const firstByLink: Map<string, number> = new Map();
  const link = (key: string, index: number): void => {
    const first = firstByLink.get(key);
    if (first === undefined) firstByLink.set(key, index);
    else union(first, index);
  };
  for (let i = 0; i < count; i++) {
    const cells = rows[i];
    parent[i] = i;
    cusip[i] = '';
    isin[i] = '';
    sedol[i] = '';
    figi[i] = '';
    let other = '';
    for (let c = 0; c < SECURITY_ID_COLUMNS.length; c++) {
      const raw = cells[SECURITY_ID_COLUMNS[c]];
      if (raw === undefined || raw === null || raw === '') continue;
      const value = cleanKeyPart(raw);
      if (!value) continue;
      const keys = identifierKeys(value);
      if (!keys.length && !other) other = value;
      for (let k = 0; k < keys.length; k++) {
        const key = keys[k];
        const kind = key.charAt(0);
        if (kind === 'C' && !cusip[i]) cusip[i] = key;
        else if (kind === 'I' && !isin[i]) isin[i] = key;
        else if (kind === 'S' && !sedol[i]) sedol[i] = key;
        else if (kind === 'F' && !figi[i]) figi[i] = key;
      }
    }
    const ticker = cleanKeyPart(cells.Ticker) || cleanKeyPart(cells.Symbol);
    const name = String(cells.Name || cells['Security Name'] || cells.Description || '').trim();
    const nameKey = securityNameKey(name);
    strong[i] = identified(i);
    tickers[i] = ticker;
    names[i] = name;
    const debt = ticker && isDebtRow(cells) ? 'debt' : '';
    exactPairs[i] = ticker ? `P:${securityTickerKey(ticker)}|${plainNameKey(name)}|${debt}` : '';
    pairs[i] = ticker ? `P:${securityTickerKey(ticker)}|${nameKey}|${debt}` : '';
    const plain = ticker || strong[i] || other ? '' : plainNameKey(name);
    primary[i] = strong[i] ? '' : other ? `D:${other}` : plain ? `N:${plain}` : '';
    if (cusip[i]) link(cusip[i], i);
    if (isin[i]) link(isin[i], i);
    if (sedol[i]) link(sedol[i], i);
    if (figi[i]) link(figi[i], i);
    if (primary[i]) link(primary[i], i);
  }
  // the ticker most rows of an identifier group carry names the group. One brand's mislabelled row (GOOGL on the GOOG
  // CUSIP) is a rare ticker there that is another group's own: it takes no part in the ticker+name match
  const tickerCounts: Array<Map<string, number> | undefined> = new Array(count);
  for (let i = 0; i < count; i++) {
    if (!tickers[i]) continue;
    const root = find(i);
    const counts = tickerCounts[root] || (tickerCounts[root] = new Map());
    const ticker = securityTickerKey(tickers[i]);
    counts.set(ticker, (counts.get(ticker) || 0) + 1);
  }
  const mainTicker: string[] = new Array(count);
  const mainCount: number[] = new Array(count);
  // per ticker the most rows an identified group whose own ticker it is has of it
  const ownCount: Map<string, number> = new Map();
  tickerCounts.forEach((counts, root) => {
    let best = 0;
    counts?.forEach((n, ticker) => {
      if (n > best) {
        best = n;
        mainTicker[root] = ticker;
      }
    });
    mainCount[root] = best;
    if (identified(root)) ownCount.set(mainTicker[root], Math.max(best, ownCount.get(mainTicker[root]) || 0));
  });
  const mislabelled: boolean[] = new Array(count);
  for (let i = 0; i < count; i++) {
    if (!tickers[i]) continue;
    const root = find(i);
    const ticker = securityTickerKey(tickers[i]);
    const here = tickerCounts[root]!.get(ticker)!;
    mislabelled[i] = here * 4 < mainCount[root] && (ownCount.get(ticker) || 0) > here * 10;
  }
  const nameOfPair = (pair: string): string => pair.split('|')[1];
  const tickerOfPair = (pair: string): string => `${pair.slice(0, pair.indexOf('|'))}${pair.slice(pair.lastIndexOf('|'))}`;
  const identifiedByKey = (keys: string[]): Map<string, number[]> => {
    const groups: Map<string, number[]> = new Map();
    for (let i = 0; i < count; i++) {
      if (!keys[i] || !strong[i] || mislabelled[i]) continue;
      const list = groups.get(keys[i]);
      if (list) list.push(i);
      else groups.set(keys[i], [i]);
    }
    return groups;
  };
  // ticker and name join identified groups of different identifier kinds, unless two of them disagree (then none join)
  const joinIdentified = (groups: Map<string, number[]>): void => groups.forEach(list => {
    if (list.length < 2) return;
    let seenCusip = '';
    let seenIsin = '';
    let seenSedol = '';
    for (let n = 0; n < list.length; n++) {
      const root = find(list[n]);
      if (cusip[root] && seenCusip && cusip[root] !== seenCusip) return;
      if (isin[root] && seenIsin && isin[root] !== seenIsin) return;
      if (sedol[root] && seenSedol && sedol[root] !== seenSedol) return;
      seenCusip = seenCusip || cusip[root];
      seenIsin = seenIsin || isin[root];
      seenSedol = seenSedol || sedol[root];
    }
    for (let n = 1; n < list.length; n++) union(list[0], list[n]);
  });
  // the name as printed first, then in one spelling: a looser name only adds matches, it never undoes an exact one
  const exactGroups = identifiedByKey(exactPairs);
  joinIdentified(exactGroups);
  const looseGroups = identifiedByKey(pairs);
  joinIdentified(looseGroups);
  // the identified rows by ticker and debt or not, for the other-spelling match below
  const groupsByTicker: Map<string, number[]> = identifiedByKey(pairs.map(pair => (pair ? tickerOfPair(pair) : '')));
  // the one group all these rows are in, else -1
  const onlyGroup = (list: number[] | undefined): number => {
    if (!list || !list.length) return -1;
    const target = find(list[0]);
    for (let n = 1; n < list.length; n++) if (find(list[n]) !== target) return -1;
    return target;
  };
  // a row without identifiers joins the one identified group of its ticker and name (else of its ticker and another
  // spelling of the name), else the other such rows
  const firstWeakByPair: Map<string, number> = new Map();
  for (let i = 0; i < count; i++) {
    if (!pairs[i] || strong[i] || identified(find(i))) continue; // its group may already have joined an identified one
    let list = exactGroups.get(exactPairs[i]);
    if (onlyGroup(list) < 0) list = looseGroups.get(pairs[i]);
    if (!list && !OTHER_ISSUE.test(names[i])) {
      list = groupsByTicker.get(tickerOfPair(pairs[i]))?.filter(n => !OTHER_ISSUE.test(names[n]) && isSameCompanyName(nameOfPair(pairs[n]), nameOfPair(pairs[i])));
    }
    const target = onlyGroup(list);
    if (target >= 0) {
      union(target, i);
      continue;
    }
    const first = firstWeakByPair.get(pairs[i]);
    if (first === undefined) firstWeakByPair.set(pairs[i], i);
    else union(first, i);
  }
  const byRoot: Array<SecurityKey | undefined> = new Array(count);
  const groupTicker: string[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const root = find(i);
    if (tickers[i] && !groupTicker[root] && (!mainTicker[root] || securityTickerKey(tickers[i]) === mainTicker[root])) groupTicker[root] = tickers[i];
  }
  const out: SecurityKey[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const root = find(i);
    let resolved = byRoot[root];
    if (!resolved) {
      const id = cusip[root] || isin[root] || figi[root] || sedol[root] || primary[root];
      const ticker = groupTicker[root] || '';
      resolved = { key: id || pairs[root] || `R:${root}`, shown: ticker || id.replace(/^[A-Z]:/, '') || names[root], ticker };
      byRoot[root] = resolved;
    }
    out[i] = resolved;
  }
  return out;
}

/** Copy Tickers of the Watchlist: the real tickers of the shown rows, each once (two securities may show one ticker), never a CUSIP or name stand-in. */
function watchlistTickers(rows: Array<{ ticker: string }>): string[] {
  const seen: Record<string, boolean> = {};
  return rows.map(row => row.ticker).filter(ticker => {
    if (!ticker || seen[ticker]) return false;
    seen[ticker] = true;
    return true;
  });
}

// ---- closed funds (Q21): index rows with `status: closed`, `closedDate` and `closedSource` stay listed with a badge ----
// A fund that left the issuer and trades on under another ticker also carries `renamedTo`: it is not called closed or liquidated.

/** `Closed <date>` for a closed fund's index row, `Delisted` for a delisted one, `Now <ticker> since <date>` for a renamed one, '' for any other fund. */
function closedFundText(fund: Record<string, unknown> | null | undefined): string {
  if (!fund || !isClosedFund(fund)) return '';
  const date = String(fund.closedDate ?? '').trim();
  const renamedTo = String(fund.renamedTo ?? '').trim();
  if (renamedTo) return date ? `Now ${renamedTo} since ${date}` : `Now ${renamedTo}`;
  const word = fund.status === 'delisted' ? 'Delisted' : 'Closed';
  return date ? `${word} ${date}` : word;
}

/** Fund Name text for the column filter and the search: the name plus the badge text, so `closed` finds the closed, delisted and renamed funds and `!closed` hides them. */
function fundNameText(name: unknown, fund: Record<string, unknown> | null | undefined): string {
  const closed = closedFundText(fund);
  const text = String(name ?? '');
  if (!closed) return text;
  return fund?.renamedTo || fund?.status === 'delisted' ? `${text} ${closed} closed` : `${text} ${closed}`;
}

/** Badge after the fund name: links the SEC filing or issuer notice of the closing (`closedSource`, https only). */
function closedBadgeHtml(fund: Record<string, unknown> | null | undefined): string {
  const text = closedFundText(fund);
  if (!text || !fund) return '';
  const source = String(fund.closedSource ?? '').trim();
  const renamedTo = String(fund.renamedTo ?? '').trim();
  const tip = renamedTo
    ? `The fund left this issuer and trades as ${renamedTo}: this row keeps its last published data`
    : fund.status === 'delisted'
      ? 'The issuer marks the fund as delisted: it keeps its last published data'
      : 'The fund is closed (liquidated): it keeps its last published data';
  if (/^https:\/\//i.test(source)) return ` <a class="closed-badge" href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(`${tip}. Source: ${source}`)}">${escapeHtml(text)}</a>`;
  return ` <span class="closed-badge" title="${escapeHtml(tip)}">${escapeHtml(text)}</span>`;
}

/** First cell among `names` whose value is not blank or a dash placeholder. */
function firstCell(cells: Record<string, unknown>, names: string[]): unknown {
  for (const name of names) {
    const value = cells[name];
    if (value !== undefined && value !== null && !MISSING_TOKENS.has(String(value).trim().toUpperCase())) return value;
  }
  return '';
}

function sheetPositions(key: string): HoldingPosition[] {
  const entry = sheetState.get(`${key}:holdings`);
  if (!entry || !entry.headers.length) return [];
  return entry.rows.map(row => {
    const cells: Record<string, unknown> = {};
    entry.headers.forEach((header, index) => {
      if (header) cells[header] = row[index] ?? '';
    });
    // Brands name the weight column differently ('Weight', 'Weight (%)', 'Market Weight').
    const weight = numberOrNull(firstCell(cells, ['Weight', 'Weight (%)', 'Market Weight', 'Market Value Percentage']));
    const rawIdentifier = String(firstCell(cells, ['Identifier', 'CUSIP', 'ISIN', 'SEDOL', 'Security ID'])).trim();
    return {
      fund: key,
      name: String(firstCell(cells, ['Name', 'Security Name', 'Description'])).trim(),
      identifier: cleanKeyPart(rawIdentifier) ? rawIdentifier : '',
      weight,
      cells,
    };
  });
}

let watchlistCache: { signature: string; rows: WatchlistRow[] } | null = null;

function watchlistSignature(keys: string[]): string {
  return keys.join('|') + '#' + keys.map(key => (sheetState.get(`${key}:holdings`)?.rows.length ?? 0)).join(',');
}

let watchlistCountShown = 0;
let watchlistCountTimer: any = null;

/**
 * Row count for the Watchlist tab label. The dedupe over every holding of every selected ETF is the heaviest
 * computation of the page, so it never runs on the click path: a stale count is shown until it is rebuilt
 * once (under the spinner) after holdings stopped loading. On the Watchlist tab itself the table needs the rows anyway.
 */
function watchlistTabCount(): number {
  if (state.activeTab === 'watchlist') return (watchlistCountShown = getDedupedWatchlistRows().length);
  const keys = selectedKeys().sort();
  if (watchlistCache && watchlistCache.signature === watchlistSignature(keys)) return (watchlistCountShown = watchlistCache.rows.length);
  if (watchlistCountTimer === null) {
    watchlistCountTimer = setTimeout(() => {
      watchlistCountTimer = null;
      if (isHoldingsLoading()) return; // ensureHoldingsForSelection renders the tabs again when it is done
      withBusy('Counting watchlist rows…', () => { getDedupedWatchlistRows(); renderTabs(); });
    }, 400);
  }
  return watchlistCountShown;
}

function getDedupedWatchlistRows(): WatchlistRow[] {
  // Memoized: recomputed only when the selection or the loaded row counts change.
  const keys = selectedKeys().sort();
  const signature = watchlistSignature(keys);
  if (watchlistCache && watchlistCache.signature === signature) return watchlistCache.rows;

  const map: Map<string, WatchlistRow> = new Map();
  const positions: HoldingPosition[] = [];
  keys.forEach(fundKeyValue => { sheetPositions(fundKeyValue).forEach(position => { positions.push(position); }); });
  const resolvedKeys = securityKeys(positions.map(position => position.cells));
  positions.forEach((position, index) => {
    const resolved = resolvedKeys[index];
    let row = map.get(resolved.key);
    if (!row) {
      row = {
        key: resolved.key,
        symbol: resolved.shown,
        ticker: resolved.ticker,
        name: position.name,
        funds: [],
        fundCount: 0,
        weightSum: null,
        maxWeight: null,
        cusips: [],
        identifier: '',
        searchIndex: '',
      };
      map.set(resolved.key, row);
    }
    if (!row.funds.includes(position.fund)) row.funds.push(position.fund);
    if (position.weight !== null) { // an unpublished weight stays unavailable, never 0
      row.weightSum = (row.weightSum ?? 0) + position.weight;
      row.maxWeight = row.maxWeight === null ? position.weight : Math.max(row.maxWeight, position.weight);
    }
    if (position.identifier && !row.cusips.includes(position.identifier)) row.cusips.push(position.identifier);
    if (position.name) row.name = position.name;
  });
  map.forEach(row => {
    row.fundCount = row.funds.length;
    row.funds.sort((a, b) => collator.compare(keyTicker(a), keyTicker(b)));
    row.cusips.sort();
    row.identifier = row.cusips[0] || '';
    row.searchIndex = [row.symbol, row.name, row.cusips.join(' '), row.funds.map(keyTicker).join(' ')].join(' ').toLowerCase();
    // display strings of the column filters (an unavailable value is an empty cell)
    row.cells = [row.symbol, row.name, row.funds.map(keyTicker).join(', '), String(row.fundCount), row.weightSum === null ? '' : `${row.weightSum.toFixed(3)}%`, row.maxWeight === null ? '' : `${row.maxWeight.toFixed(3)}%`, row.identifier];
  });
  const rows = Array.from(map.values());
  watchlistCache = { signature, rows };
  return rows;
}

function getVisibleWatchlistRows(): WatchlistRow[] {
  const rows = getDedupedWatchlistRows();
  return gridView('watchlist', WATCHLIST_COLS, rows, () => rows);
}

function watchlistChunkSignature(rows: WatchlistRow[]): string {
  return [state.sortKey, state.sortDir, currentQuery(), JSON.stringify(state.filters.watchlist || {}), JSON.stringify(state.typeOverrides.watchlist || {})].join('|'); // not the row count: rows stream in while loading
}

function growWatchlistChunk(): void {
  const rows = getVisibleWatchlistRows();
  if (watchlistRenderedCount + WATCHLIST_CHUNK >= rows.length) return;
  watchlistRenderedCount += WATCHLIST_CHUNK;
  renderWatchlistTable();
}

function fundChip(key: string): string {
  const brand = brandByRepo(keyRepo(key));
  const ticker = keyTicker(key);
  return `<a href="javascript:void(0)" data-activate-fund="${escapeHtml(key)}" title="Open ${escapeHtml(ticker)} (${escapeHtml(brand ? brand.brand : keyRepo(key))}) detail tabs" class="ui-badge is-accent font-mono hover:underline">${escapeHtml(ticker)}</a>`;
}

/** First row of the Watchlist while holdings of some selected funds are missing: which funds, and Retry. */
function failedHoldingsRow(failed: string[], selectedCount: number): string {
  if (!failed.length) return '';
  const text = failedHoldingsText(failed.map(keyTicker).sort(collator.compare), selectedCount);
  return `<tr id="watchlist-failed-row"><td colspan="8" class="py-2.5 px-4 text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20"><div class="sticky left-4 flex flex-wrap items-center gap-3 w-fit max-w-[min(80vw,64rem)]" role="status"><span class="min-w-0 whitespace-normal">${escapeHtml(text)}</span><button type="button" data-retry-holdings class="ui-btn shrink-0">Retry</button></div></td></tr>`;
}

function renderWatchlistTable(): void {
  const rows = getVisibleWatchlistRows();
  const signature = watchlistChunkSignature(rows);
  if (signature !== watchlistChunkSig) {
    watchlistChunkSig = signature;
    watchlistRenderedCount = 0;
  }
  const visibleRows = rows.slice(0, watchlistRenderedCount + WATCHLIST_CHUNK);
  const hasMore = rows.length > visibleRows.length;
  const selectedCount = selectedKeys().length;
  const loading = selectedCount > 0 && isHoldingsLoading();
  const failed = failedSelectedKeys();
  const failedRow = failedHoldingsRow(failed, selectedCount);

  el.tableHead.innerHTML = gridHeadHtml('watchlist', WATCHLIST_COLS);
  bindSortHeaders();

  if (!selectedCount) {
    el.tableBody.innerHTML = `<tr><td colspan="8" class="py-12 text-center text-slate-400 dark:text-slate-500">${state.loading ? 'Loading brand feeds…' : 'Select ETFs (of any brands) in All ETFs to build the aggregated Watchlist.'}</td></tr>`;
  } else if (!rows.length) {
    el.tableBody.innerHTML = `${failedRow}<tr><td colspan="8" class="py-12 text-center text-slate-400 dark:text-slate-500">${
      loading
        ? `Loading holdings of ${selectedCount} selected ETF${selectedCount === 1 ? '' : 's'}…`
        : 'Holdings data is not available for the selected ETFs.'
    }${currentQuery() || activeFilterCount('watchlist') ? ' No rows match your search and filters.' : ''}</td></tr>`;
  } else {
    let html = failedRow + visibleRows.map((row, index) => `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30">
        <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${gridRowNumber(row, index)}</td>
        <td class="watchlist-sticky-col watchlist-sticky-ticker py-2.5 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400">${escapeHtml(row.symbol)}</td>
        <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-medium" title="${escapeHtml(row.name)}">${escapeHtml(row.name || DASH)}</td>
        <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300">
          <div class="flex flex-wrap gap-1 max-w-md">
            ${row.funds.slice(0, 12).map((key: string) => fundChip(key)).join('')}${row.funds.length > 12 ? `<span class="text-xs text-slate-400" title="${escapeHtml(row.funds.map(keyTicker).join(', '))}">+${row.funds.length - 12}</span>` : ''}
          </div>
        </td>
        <td class="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300">${row.fundCount}</td>
        <td class="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300">${row.weightSum === null ? DASH : `${row.weightSum.toFixed(3)}%`}</td>
        <td class="py-2.5 px-4 text-right font-mono text-slate-700 dark:text-slate-300">${row.maxWeight === null ? DASH : `${row.maxWeight.toFixed(3)}%`}</td>
        <td class="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400 text-xs">${escapeHtml(row.identifier || DASH)}</td>
      </tr>
    `).join('');
    if (loading) {
      html += `<tr><td colspan="8" class="py-3 text-center text-xs text-slate-400 dark:text-slate-500">Loading holdings of the remaining selected ETFs…</td></tr>`;
    }
    if (hasMore) {
      html += `<tr id="watchlist-more-row" class="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30 transition"><td colspan="8" class="py-3 text-center text-xs text-slate-400 dark:text-slate-500">Scroll or click to load more rows… (${rows.length - visibleRows.length} remaining)</td></tr>`;
    }
    el.tableBody.innerHTML = html;
  }

  const queryText = currentQuery() ? ` matching “${currentQuery()}”` : '';
  const rankText = state.stickyRank && rows.length && gridBaselineCache ? ` # = rank among ${gridBaselineCache.rows.length} before the column filters.` : '';
  setStatus(`Watchlist built from ${selectedCount} selected ETF${selectedCount === 1 ? '' : 's'}: ${rows.length} ticker${rows.length === 1 ? '' : 's'}${queryText}. One row per security (CUSIP, ISIN, FIGI or SEDOL, else ticker and name), never merged by ticker alone.${rankText}`, 'success');
  el.tickerCount.textContent = `${rows.length} tickers`;
  renderSubtitle();
}

// - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -

function renderDetailTable(key: string): void {
  const activeFund = getActiveFund();
  if (!activeFund) {
    renderEmptyDetail(state.loading ? 'Loading brand feeds…' : 'Select an ETF row to see ETF details.');
    return;
  }

  if (key === 'overview') return renderOverviewTable(activeFund);
  if (key === 'distributions') return renderDistributionsTable(activeFund);
  return renderSheetTable(activeFund, key === 'history' ? 'history' : 'holdings');
}

function renderEmptyDetail(message: string): void {
  el.tableHead.innerHTML = `<tr>${indexHeader()}<th class="py-3.5 px-4">Details</th></tr>`;
  el.tableBody.innerHTML = `<tr><td colspan="2" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(message)}</td></tr>`;
  el.tickerCount.textContent = state.activeFundKey ? keyTicker(state.activeFundKey) : '0 ETFs';
}

/** Normalized copies of sheet rows that brands publish as objects keyed by the header text, one per raw rows array so gridView's identity cache still hits. */
const sheetRowsCache = new WeakMap<object, string[][]>();

/** Rows of a published sheet as string[][] in header order: array rows pass through unchanged, object rows (Franklin, Global-X, Neos, ProShares, Themes, VanEck distributions) are read by header. */
function sheetRows(headers: string[], raw: unknown): string[][] {
  if (!Array.isArray(raw)) return [];
  if (raw.every(row => Array.isArray(row))) return raw;
  const cached = sheetRowsCache.get(raw);
  if (cached) return cached;
  const rows: string[][] = raw.map((row: any) => Array.isArray(row)
    ? row
    : headers.map(header => (row && typeof row === 'object' && row[header] !== null && row[header] !== undefined ? String(row[header]) : '')));
  sheetRowsCache.set(raw, rows);
  return rows;
}

/** Filtered + sorted view of a sheet exactly as the table shows it (also used by the exports). */
function sheetView(headers: string[], sourceRows: string[][], scope: string, numericHeaders: string[] = []): any[] {
  return gridView(scope, sheetCols(headers, numericHeaders), sourceRows, () => sourceRows.map((row, sourceIndex) => {
    const cells: Record<string, unknown> = { values: row, cells: headers.map((header, index) => String(row[index] ?? '')), searchIndex: row.join(' ').toLowerCase(), rank: sourceIndex };
    headers.forEach((header, index) => { cells[`col${index}`] = row[index] ?? ''; });
    return cells;
  }));
}

/** Overview rows exactly as the table shows them (filtered + sorted). */
function overviewView(fund: FundRef): any[] {
  return sortRows(filterRows(overviewRows(fund).map(item => ({
    section: item.section,
    metric: item.metric,
    value: item.value === null || item.value === undefined || item.value === '' ? DASH : item.value,
    searchIndex: `${item.section} ${item.metric} ${item.value}`.toLowerCase(),
  }))));
}

function renderSheetTable(fund: FundRef, sheet: 'holdings' | 'history'): void {
  const catalogCount = Number(sheet === 'holdings' ? fund.raw.holdings : fund.raw.history) || 0;
  const entry = sheetState.get(sheetKey(sheet));

  if (!catalogCount) {
    el.tableHead.innerHTML = `<tr>${indexHeader()}<th class="py-3.5 px-4">${escapeHtml(fund.ticker)}</th></tr>`;
    el.tableBody.innerHTML = `<tr><td colspan="2" class="py-12 text-center text-slate-400 dark:text-slate-500">${escapeHtml(fund.ticker)} has no published static ${sheet === 'holdings' ? 'holdings sheet' : 'NAV history sheet'} yet (catalog-only until the brand's next feed refresh).</td></tr>`;
    el.tickerCount.textContent = fund.ticker;
    renderSubtitle(`${fund.ticker} (${fund.brand}) has no current static ${sheet} sheet.`);
    return;
  }

  if (!entry) {
    el.tableHead.innerHTML = `<tr>${indexHeader()}<th class="py-3.5 px-4">Loading…</th></tr>`;
    el.tableBody.innerHTML = `<tr><td colspan="2" class="py-12 text-center text-slate-400 dark:text-slate-500">Loading ${escapeHtml(fund.ticker)} ${sheet}…</td></tr>`;
    el.tickerCount.textContent = fund.ticker;
    void loadFundMeta(fund.key).then(meta => {
      if (state.activeTab !== `detail:${sheet}` || state.activeFundKey !== fund.key) return;
      if (!meta) {
        el.tableBody.innerHTML = `<tr><td colspan="2" class="py-12 text-center text-rose-500">Could not load ${escapeHtml(fund.ticker)} data: its meta.json is unavailable from ${escapeHtml(fund.brand)}. Reload to retry.</td></tr>`;
        return;
      }
      void ensureSheet(sheet, sheet === 'holdings' ? meta.holdings : meta.history).then(() => render());
    });
    return;
  }

  const headers = entry.headers;
  const rows = sheetView(headers, entry.rows, sheet, NUMERIC_SHEET_HEADERS);
  const chunkSig = [sheetKey(sheet), state.sortKey, state.sortDir, currentQuery(), JSON.stringify(state.filters[sheet] || {}), JSON.stringify(state.typeOverrides[sheet] || {})].join('|');
  if (chunkSig !== sheetChunkSig) { sheetChunkSig = chunkSig; sheetRenderedCount = 0; }
  sheetShownTotal = rows.length;
  const shownRows = rows.slice(0, sheetRenderedCount + SHEET_CHUNK);
  const cellClasses = headers.map(header => NUMERIC_SHEET_HEADERS.includes(header) ? 'text-right font-mono text-slate-700 dark:text-slate-300' : 'text-slate-700 dark:text-slate-300');

  el.tableHead.innerHTML = gridHeadHtml(sheet, sheetCols(headers, NUMERIC_SHEET_HEADERS));
  bindSortHeaders();

  if (!rows.length) {
    el.tableBody.innerHTML = `<tr><td colspan="${headers.length + 1}" class="py-12 text-center text-slate-400 dark:text-slate-500">No rows match your search and filters${entry.loading ? ' (still loading…)' : ''}.</td></tr>`;
  } else {
    const parts: string[] = new Array(shownRows.length);
    for (let index = 0; index < shownRows.length; index++) {
      const row = shownRows[index];
      const values: string[] = row.values || [];
      let cells = '';
      for (let columnIndex = 0; columnIndex < values.length; columnIndex++) {
        const cell = values[columnIndex];
        cells += `<td class="py-2.5 px-4 ${cellClasses[columnIndex] || cellClasses[0] || ''}">${escapeHtml(cell === '' ? DASH : cell)}</td>`;
      }
      parts[index] = `<tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30"><td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${gridRowNumber(row, index)}</td>${cells}</tr>`;
    }
    if (rows.length > shownRows.length) {
      parts.push(`<tr id="sheet-more-row" class="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30 transition"><td colspan="${headers.length + 1}" class="py-3 text-center text-xs text-slate-400 dark:text-slate-500">Scroll or click to show more rows… (${(rows.length - shownRows.length).toLocaleString('en-US')} loaded rows not shown yet)</td></tr>`);
    }
    el.tableBody.innerHTML = parts.join('');
  }

  el.tickerCount.textContent = fund.ticker;
  renderSubtitle(`${fund.ticker} (${fund.brand}) ${sheet === 'holdings' ? 'Holdings' : 'History'} · ${entry.rows.length.toLocaleString('en-US')} of ${(entry.manifest.totalRows || 0).toLocaleString('en-US')} rows loaded${entry.manifest.asOfDate ? ` (as of ${entry.manifest.asOfDate})` : ''}.`);
}

function overviewRows(fund: FundRef): Array<{ section: string; metric: string; value: unknown }> {
  const raw = fund.raw;
  const meta = fundMetaCache.get(fund.key);
  const metrics = raw.metrics || {};
  const monthEnd = (raw.returns && raw.returns.monthEnd) || {};
  const quarterEnd = (raw.returns && raw.returns.quarterEnd) || {};
  const ident = meta && meta.identifiers ? meta.identifiers : {};
  const source = meta && meta.source ? meta.source : {};
  const yields = meta && meta.yields ? meta.yields : {};
  const id = fund.id;
  const num = store ? store.num : {};
  const pct = (name: string): string => formatPercent(num[name] ? num[name][id] : null);
  const rows: Array<{ section: string; metric: string; value: unknown }> = [
    { section: 'Fund', metric: 'Ticker', value: fund.ticker },
    { section: 'Fund', metric: 'Fund Name', value: fund.name },
    { section: 'Fund', metric: 'Brand', value: fund.brand },
    { section: 'Fund', metric: 'Category', value: raw.category },
    { section: 'Fund', metric: 'Inception', value: raw.inceptionDate },
    { section: 'Fund', metric: 'Exchange', value: raw.exchange },
    { section: 'Fund', metric: 'Fund Page', value: raw.fundPage },
    { section: 'Fund', metric: 'CUSIP', value: ident.cusip || raw.cusip },
    { section: 'Fund', metric: 'ISIN', value: ident.isin || raw.isin },
    { section: 'Fund', metric: 'Benchmark Index', value: ident.indexTicker || raw.indexName },
    { section: 'Fund', metric: 'Holdings Source', value: source.holdingsSource || (meta && meta.holdings ? meta.holdings.source : null) },
    { section: 'Fund', metric: 'History Source', value: source.historySource || (meta && meta.history ? meta.history.source : null) },
    { section: 'Fund', metric: 'Provider', value: source.provider },
    { section: 'Cost', metric: 'TER (Expense Ratio, net)', value: raw.ter },
    { section: 'Cost', metric: 'TER Gross', value: store && Number.isFinite(store.num.terGrossValue[fund.id]) ? `${store.num.terGrossValue[fund.id].toFixed(2)}%` : raw.terGross },
    { section: 'Price', metric: 'NAV', value: raw.nav },
    { section: 'Price', metric: 'Close Price', value: raw.closePrice },
    { section: 'Price', metric: 'Premium / Discount', value: raw.premiumDiscount },
    { section: 'Price', metric: 'As Of', value: raw.asOfDate },
    { section: 'Assets', metric: 'Net Assets', value: formatMoney(num.aumValue ? num.aumValue[id] : null) },
    { section: 'Assets', metric: 'Net Assets (published)', value: raw.aum },
    { section: 'Returns', metric: 'Returns Source', value: metrics.returnsBasis },
    { section: 'Returns', metric: 'Return As Of', value: metrics.performanceAsOf },
    { section: 'Returns', metric: 'YTD', value: pct('ytd') },
    { section: 'Returns', metric: 'TR 1Y', value: pct('tr1y') },
    { section: 'Returns', metric: 'TR 3Y', value: pct('tr3y') },
    { section: 'Returns', metric: 'TR 5Y', value: pct('tr5y') },
    { section: 'Returns', metric: 'TR 10Y', value: pct('tr10y') },
    { section: 'Returns', metric: 'CAGR 3Y', value: pct('cagr3y') },
    { section: 'Returns', metric: 'CAGR 5Y', value: pct('cagr5y') },
    { section: 'Returns', metric: 'CAGR 10Y', value: pct('cagr10y') },
    { section: 'Returns', metric: 'SI Ann.', value: pct('siAnn') },
  ];
  if (monthEnd.asOfDate) {
    rows.push({ section: 'Returns', metric: 'Month-End As Of', value: monthEnd.asOfDate });
    ['ytd', 'yr1', 'yr3', 'yr5', 'yr10', 'sinceInception'].forEach(name => {
      if (name in monthEnd) rows.push({ section: 'Returns', metric: `${name} (ME)`, value: formatPercent(monthEnd[name]) });
    });
  }
  if (quarterEnd.asOfDate) {
    rows.push({ section: 'Returns', metric: 'Quarter-End As Of', value: quarterEnd.asOfDate });
    ['ytd', 'yr1', 'yr3', 'yr5', 'yr10', 'sinceInception'].forEach(name => {
      if (name in quarterEnd) rows.push({ section: 'Returns', metric: `${name} (QE)`, value: formatPercent(quarterEnd[name]) });
    });
  }
  rows.push(
    { section: 'Distributions', metric: 'Frequency', value: raw.distributions ? raw.distributions.frequency : null },
    { section: 'Distributions', metric: 'Ex-Date', value: raw.distributions ? raw.distributions.exDate : null },
    { section: 'Distributions', metric: 'Latest Dividend', value: raw.distributions ? raw.distributions.dividend : null },
    { section: 'Distributions', metric: 'Dividend Yield', value: pct('dividendYield') },
    { section: 'Distributions', metric: 'SEC Yield (30-day)', value: yields.secYieldText || pct('secYield') },
    { section: 'Distributions', metric: 'Dividend Yield Basis', value: yields.dividendYieldKind },
    { section: 'Distributions', metric: 'SEC Yield Basis', value: yields.secYieldKind },
    { section: 'Holdings', metric: 'Holdings Rows', value: raw.holdings },
    { section: 'Holdings', metric: 'Holdings As Of', value: meta && meta.holdings ? meta.holdings.asOfDate : null },
    { section: 'Holdings', metric: 'History Rows', value: raw.history },
  );
  return rows;
}

function renderOverviewTable(fund: FundRef): void {
  const rows = overviewView(fund);

  el.tableHead.innerHTML = `
    <tr>
      ${indexHeader()}
      ${sortHeader('Section', 'section')}
      ${sortHeader('Metric', 'metric')}
      ${sortHeader('Value', 'value')}
    </tr>
  `;
  bindSortHeaders();

  if (!rows.length) {
    el.tableBody.innerHTML = `<tr><td colspan="4" class="py-12 text-center text-slate-400 dark:text-slate-500">No overview metrics match your search.</td></tr>`;
  } else {
    el.tableBody.innerHTML = rows.map((row, index) => `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30">
        <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${index + 1}</td>
        <td class="py-2.5 px-4 text-slate-500 dark:text-slate-400">${escapeHtml(row.section)}</td>
        <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-medium">${escapeHtml(row.metric)}</td>
        <td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-mono">${
          /^https?:\/\//.test(String(row.value))
            ? `<a class="text-blue-600 dark:text-blue-400 hover:underline" href="${escapeHtml(row.value)}" target="_blank" rel="noopener noreferrer">open link</a>`
            : escapeHtml(row.value)
        }</td>
      </tr>
    `).join('');
  }

  el.tickerCount.textContent = fund.ticker;
  renderSubtitle(`${fund.ticker} (${fund.brand}) overview · ${rows.length} metrics. Returns come from the brand's feed; see Returns Source and Return As Of for how and when they were calculated.`);
}

function renderDistributionsTable(fund: FundRef): void {
  const meta = fundMetaCache.get(fund.key);
  const worksheet = meta && meta.distributions ? meta.distributions : { headers: [], rows: [] };
  const headers: string[] = Array.isArray(worksheet.headers) ? worksheet.headers : [];
  const sourceRows: string[][] = sheetRows(headers, worksheet.rows);
  const rows = sheetView(headers, sourceRows, 'distributions');

  el.tableHead.innerHTML = gridHeadHtml('distributions', sheetCols(headers, []));
  bindSortHeaders();

  if (!rows.length) {
    el.tableBody.innerHTML = `<tr><td colspan="${headers.length + 1}" class="py-12 text-center text-slate-400 dark:text-slate-500">${meta ? (sourceRows.length ? `No distributions of ${escapeHtml(fund.ticker)} match your search and filters.` : `No published distribution for ${escapeHtml(fund.ticker)}.`) : `Loading ${escapeHtml(fund.ticker)} distributions…`}</td></tr>`;
    if (!meta) {
      void loadFundMeta(fund.key).then(() => {
        if (state.activeTab === 'detail:distributions' && state.activeFundKey === fund.key) render();
      });
    }
  } else {
    el.tableBody.innerHTML = rows.map((row, index) => {
      const values: string[] = row.values || [];
      return `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition border-b border-slate-100 dark:border-slate-700/30">
        <td class="py-2.5 px-4 text-slate-400 dark:text-slate-500 text-xs text-center font-mono">${gridRowNumber(row, index)}</td>
        ${values.map(cell => `<td class="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-mono">${escapeHtml(cell || DASH)}</td>`).join('')}
      </tr>
    `;}).join('');
  }

  el.tickerCount.textContent = fund.ticker;
  renderSubtitle(`${fund.ticker} (${fund.brand}) distributions · the dividend schedule published by the brand's feed (ex-date, amount); frequency inferred from the payment cadence.`);
}

// =========================================================================
// 8. Subtitle & header summary
// =========================================================================

const SUBTITLE_TICKER_CAP = 12; // upper bound, the real number is what fits before the tabs
let subtitleRefit: (() => void) | null = null;
let subtitleObserved = false;

function renderHeaderSummary(subtitle: HTMLElement, keys: Iterable<string>, activeKey: string | null, activate: (key: string) => void): void {
  const panel = document.getElementById('app-summary');
  if (!panel) return;
  // Move existing nodes: provenance links and their handlers remain intact.
  panel.replaceChildren(...Array.from(subtitle.childNodes));
  subtitle.replaceChildren();
  const selected = Array.from(keys).sort((a, b) => collator.compare(keyTicker(a), keyTicker(b)));
  if (!selected.length) return;
  const paint = (count: number): void => {
    subtitle.replaceChildren();
    subtitle.append(document.createTextNode(`${selected.length} selected: `));
    selected.slice(0, count).forEach((key, index) => {
      if (index) subtitle.append(document.createTextNode(', '));
      const link = document.createElement('a');
      link.href = '#';
      link.dataset.headerFund = key;
      link.title = `View ${keyTicker(key)} details`;
      link.className = `font-semibold ${key === activeKey ? 'text-blue-700 dark:text-blue-300 underline' : 'text-blue-600 dark:text-blue-400 hover:underline'}`;
      link.textContent = keyTicker(key);
      link.addEventListener('click', event => { event.preventDefault(); activate(key); });
      subtitle.append(link);
    });
    if (selected.length > count) subtitle.append(document.createTextNode(` and ${selected.length - count} more`));
  };
  // as many tickers as fit on the title row before the tabs (the line never wraps, see the ellipsis in index.html)
  subtitleRefit = () => {
    let count = Math.min(selected.length, SUBTITLE_TICKER_CAP);
    paint(count);
    if (!subtitle.clientWidth) return;
    while (count > 1 && subtitle.scrollWidth > subtitle.clientWidth) {
      count -= 1;
      paint(count);
    }
    // not even one ticker fits: only the count, never a cut-off word
    if (subtitle.scrollWidth > subtitle.clientWidth) subtitle.replaceChildren(document.createTextNode(selected.length + ' selected'));
  };
  subtitleRefit();
  if (!subtitleObserved && typeof ResizeObserver === 'function') {
    subtitleObserved = true;
    new ResizeObserver(() => { if (subtitleRefit) subtitleRefit(); }).observe(subtitle);
  }
}

function latestGeneratedAt(): string {
  let latest = 0;
  brandGeneratedAt.forEach(value => {
    const ts = value ? Date.parse(value) : NaN;
    if (Number.isFinite(ts) && ts > latest) latest = ts;
  });
  return latest ? new Date(latest).toLocaleString() : '';
}

function renderSubtitleDetails(text?: string): void {
  const baseText = text ? String(text) : 'Search every ETF of every brand, select ETFs via the “Use” checkbox, then use the Watchlist tab.';
  const viewLabel = tabLabel(state.activeTab);
  const contextText = text ? baseText : `${baseText} ${viewLabel}: ${el.tickerCount.textContent || ''}.`;
  const keys = selectedKeys();
  let selectionItem = '';
  if (keys.length > 0 && store) {
    const everyone = nonBlacklistedIds();
    if (everyone.length === keys.length && everyone.every(id => state.selected.has(store ? store.keys[id] : ''))) {
      selectionItem = ` · All ${everyone.length} ETFs selected`;
    } else if (keys.length <= 12) {
      const badges = keys.sort((a, b) => collator.compare(keyTicker(a), keyTicker(b))).map(key => {
        const isActive = key === state.activeFundKey;
        return `<a href="javascript:void(0)" data-activate-fund="${escapeHtml(key)}" title="View ${escapeHtml(keyTicker(key))} details" class="font-semibold ${isActive ? 'text-blue-700 dark:text-blue-300 underline' : 'text-blue-600 dark:text-blue-400 hover:underline'}">${escapeHtml(keyTicker(key))}</a>`;
      }).join(', ');
      selectionItem = ` · ${keys.length} selected: ${badges}`;
    } else {
      selectionItem = ` · ${keys.length} selected`;
    }
  }
  const generated = latestGeneratedAt();
  const total = store ? store.n : 0;
  const modeText = API_MODE === 'remote'
    ? `read from each brand's GitHub Pages (${GITHUB_PAGES_ORIGIN}&lt;Repo&gt;/api/&lt;slug&gt;/)`
    : 'read from the sibling folders next to this page (./&lt;Repo&gt;/api/&lt;slug&gt;/), falling back to GitHub Pages per brand when a folder is missing';
  const brandLinks = BRANDS.map((brand, i) => {
    const staleDays = brandStaleDays(i);
    const mark = brandStatus[i] === 'error' ? ' (unavailable)' : staleDays !== null ? ` (${escapeHtml(staleFeedText(i, staleDays))})` : '';
    return `<a href="${GITHUB_PAGES_ORIGIN}${encodeURIComponent(brand.repo)}/" target="_blank" rel="noopener noreferrer" class="text-blue-600 dark:text-blue-400 hover:underline" title="${escapeHtml(brand.brand)} app (GitHub Pages)">${escapeHtml(brand.brand)}</a>${mark} <a href="https://github.com/daggerok/${encodeURIComponent(brand.repo)}" target="_blank" rel="noopener noreferrer" class="text-slate-400 hover:underline" title="${escapeHtml(brand.repo)} repository">[repo]</a>`;
  }).join(' · ');
  el.subtitle.innerHTML = `
    <span class="block sm:inline">${escapeHtml(contextText)}${selectionItem}</span>
    <span class="block sm:inline">· ${total.toLocaleString('en-US')} ETFs from ${loadedBrandCount()} of ${BRANDS.length} brands${generated ? ` · newest feed updated ${escapeHtml(generated)}` : ''}. Data: public static feeds of the sibling repositories, ${modeText}, generated from the issuers' public pages, SEC EDGAR and Yahoo Finance. Independent, unofficial tool; not affiliated with any issuer.</span>
    <span class="block mt-2">${brandLinks}</span>
  `;
  el.subtitle.querySelectorAll('a[data-activate-fund]').forEach((link: any) => {
    link.addEventListener('click', () => activateFund(link.dataset.activateFund || ''));
  });
}

function renderSubtitle(text?: string): void {
  renderSubtitleDetails(text);
  renderHeaderSummary(el.subtitle, selectedKeys(), state.activeFundKey, activateFund);
}

// =========================================================================
// 9. Selection & blacklist (keyed by brand + ticker)
// =========================================================================

function updateActiveFundFallback(): void {
  const keys = selectedKeys();
  if (!state.activeFundKey || !keys.includes(state.activeFundKey)) {
    state.activeFundKey = keys[0] || null;
  }
}

/** Shared trailer for every selection writer: keeps localStorage, tabs, subtitle and the Watchlist in sync. */
function afterSelectionChange(changed?: string[]): void {
  updateActiveFundFallback();
  persistSelection();
  const tabBefore = state.activeTab;
  ensureValidTab();
  if (changed && state.activeTab === tabBefore && isEtfCatalogTab(state.activeTab)) patchCatalogSelection(changed);
  else render();
  void ensureHoldingsForSelection();
}

/**
 * A selection change only moves the Use checkbox and the row highlight of the catalog table. Rebuilding every mounted row for it
 * costs more the further the table was scrolled (about 0.3 s at 1400 rows), so the changed rows are patched in place.
 */
function patchCatalogSelection(keys: string[]): void {
  for (const key of keys) {
    const row = el.tableBody.querySelector(`tr[data-key="${CSS.escape(key)}"]`);
    if (!row) continue;
    const on = state.selected.has(key);
    row.classList.toggle('selected-row', on);
    const box: any = row.querySelector('input[data-checkbox]');
    if (box) box.checked = on;
  }
  const ids = catalogIds();
  const head: any = el.tableHead.querySelector('#select-all-checkbox');
  if (head && store) {
    const all = store.keys;
    head.checked = ids.length > 0 && ids.every(id => state.selected.has(all[id]));
  }
  renderTabs();
  renderCatalogStatus(ids);
}

function toggleFund(key: string): void {
  if (!store || !store.keyIndex.has(key)) return;
  if (state.selected.has(key)) {
    state.selected.delete(key);
  } else {
    state.selected.add(key);
    state.activeFundKey = key;
  }

  afterSelectionChange([key]);
  const activeKey = state.activeFundKey;
  if (activeKey && state.activeTab.startsWith('detail:')) {
    void loadFundMeta(activeKey).then(meta => {
      if (meta && state.activeFundKey === activeKey && state.activeTab.startsWith('detail:')) render();
    });
  }
}

/** Asks before a bulk selection that would load holdings of a very large number of funds. */
function confirmBulk(newKeys: number): boolean {
  if (newKeys <= LARGE_SELECTION || typeof confirm !== 'function') return true;
  return confirm(`Select ${newKeys.toLocaleString('en-US')} more ETFs? Their holdings will be loaded from the brand feeds in the background (several requests per fund).`);
}

function toggleVisibleSelection(selectAll: boolean): void {
  if (!store) return;
  const ids = catalogIds();
  if (selectAll) {
    const fresh = ids.filter(id => !state.selected.has(store ? store.keys[id] : '')).length;
    if (!confirmBulk(fresh)) { render(); return; }
  }
  withBusy(selectAll ? 'Selecting ETFs…' : 'Clearing the selection…', () => {
    ids.forEach(id => {
      const key = store ? store.keys[id] : '';
      if (selectAll) state.selected.add(key);
      else state.selected.delete(key);
    });
    afterSelectionChange();
  });
}

/** All ETFs pill checkbox: every non-blacklisted ETF of every brand, from any tab. */
function toggleAllCatalogEtfs(selectAll: boolean): void {
  if (!store) return;
  const ids = nonBlacklistedIds();
  if (selectAll) {
    const fresh = ids.filter(id => !state.selected.has(store ? store.keys[id] : '')).length;
    if (!confirmBulk(fresh)) { render(); return; }
  }
  withBusy(selectAll ? 'Selecting ETFs…' : 'Clearing the selection…', () => {
    ids.forEach(id => {
      const key = store ? store.keys[id] : '';
      if (selectAll) state.selected.add(key);
      else state.selected.delete(key);
    });
    afterSelectionChange();
  });
}

function activateFund(key: string): void {
  if (!key || !state.selected.has(key)) return;
  state.activeFundKey = key;
  persistSelection();
  if (state.activeTab.startsWith('detail:')) {
    resetSheetPaging();
    render();
    maybeLoadMoreRows();
  } else {
    render();
  }
}

/**
 * Everything the Clear dialog can reset. Each item has a stable id (the remembered choice is stored by id), the saved keys that
 * are removed (a reload shows the first-visit view) and reset(), which puts the state back to its default. The theme is not
 * listed, so it is always kept.
 */
type ResetItem = { id: string; label: string; keys: string[]; reset(): void };
const CLEAR_CHOICES_KEY = `${THEME_KEY.replace(/-theme$/, '')}-clear-choices`; // what the Clear dialog had ticked at the last OK (not reset by Clear itself)
const RESET_ITEMS: ResetItem[] = [
  { id: 'selected-etfs', label: 'Selected ETFs', keys: [SELECTED_KEY, ACTIVE_FUND_KEY], reset: () => { state.selected.clear(); state.activeFundKey = null; } },
  { id: 'searches', label: 'Searches', keys: [FILTERS_KEY], reset: () => { state.queryByTab = {}; } },
  { id: 'sort-order', label: 'Sort order', keys: [SORTS_KEY], reset: () => { state.sortByTab = {}; } },
  { id: 'open-tab', label: 'Open tab', keys: [SITE_STATE_KEY], reset: () => { state.activeTab = 'All'; } },
  { id: 'brand-and-category-selection', label: 'Brand and category selection', keys: [VIEW_FILTERS_KEY], reset: () => { state.hiddenBrands = new Set(); state.hiddenCategories = new Set(); legacyCategory = ''; } },
  { id: 'shown-columns', label: 'Shown columns', keys: [VIEW_FILTERS_KEY], reset: () => { state.hiddenCols = new Set(); } },
  { id: 'hide-stale-returns', label: 'Hide stale returns', keys: [VIEW_FILTERS_KEY], reset: () => { state.hideStale = false; state.staleDays = DEFAULT_STALE_DAYS; } },
  { id: 'column-filters-and-types', label: 'Column filters and types', keys: [COLUMN_FILTERS_KEY, COLUMN_TYPES_KEY], reset: () => { state.filters = {}; state.typeOverrides = {}; } },
  { id: 'filters-on-off', label: 'Filters on/off', keys: [SHOW_FILTERS_KEY], reset: () => { state.showFilters = true; } },
  { id: 'sticky', label: 'Sticky #', keys: [STICKY_RANK_KEY], reset: () => { state.stickyRank = false; } },
  { id: 'remembered-table-views', label: 'Remembered table views', keys: [VIEW_KEY], reset: () => { savedViews = {}; settledViewTabs.clear(); restoringViewTabs.clear(); clearTimeout(saveViewTimer); } },
  { id: 'blacklist', label: 'Blacklist', keys: [BLACKLIST_KEY], reset: () => { state.blacklist.clear(); blacklistVersion += 1; } },
  { id: 'screener', label: 'Screener: chosen presets and edits (own presets are kept)', keys: [SCREENER_KEYS.screener], reset: () => screener.reset() },
  { id: 'screener-variants', label: 'Screener horizons (Stable growth 1Y to 10Y)', keys: [SCREENER_KEYS.variants], reset: () => screener.resetVariants() },
  { id: 'screener-pickers', label: 'Screener chip choices (benchmark, horizon, level)', keys: [SCREENER_KEYS.pickers], reset: () => screener.resetPickers() },
  { id: 'screener-collapsed', label: 'Screener panel collapsed (back to shown)', keys: [SCREENER_KEYS.collapsed], reset: () => screener.resetCollapsed() },
  { id: 'screener-shown', label: 'Screener panel shown (back to hidden)', keys: [SCREENER_KEYS.shown], reset: () => screener.resetHidden() },
];

/** Resets the chosen items to the first-visit state at once. */
function applyClear(ids: Set<string>): void {
  const picked = RESET_ITEMS.filter(item => ids.has(item.id));
  if (!picked.length) return;
  picked.forEach(item => item.reset());
  picked.forEach(item => { if (item.keys[0] !== VIEW_FILTERS_KEY) item.keys.forEach(lsRemove); });
  const viewFilterIds = RESET_ITEMS.filter(item => item.keys[0] === VIEW_FILTERS_KEY).map(item => item.id);
  if (viewFilterIds.some(id => ids.has(id))) {
    if (viewFilterIds.every(id => ids.has(id))) lsRemove(VIEW_FILTERS_KEY);
    else persistViewFilters();
  }
  [brandDd, categoryDd, columnsDd].forEach(dd => dd?.close());
  filterTimers.forEach(timer => clearTimeout(timer));
  filterTimers.clear();
  // caches keyed by the state that was just reset: rebuilt on the next render
  viewCache = null;
  baselineCache = null;
  gridBaselineCache = null;
  catalogFilterCache = null;
  watchlistCache = null;
  catalogChunkSig = '';
  filtersSig = '';
  applySortForTab(state.activeTab);
  resetSheetPaging();
  if (ids.has('searches')) el.searchInput.value = '';
  syncSearchInput();
  if (ids.has('remembered-table-views')) {
    el.tableScroll.scrollTop = 0;
    el.tableScroll.scrollLeft = 0;
  }
  renderBlacklistPanel();
  render(false);
}

/** Which items were ticked the last time OK was pressed; an item never seen before is ticked. */
function loadClearChoices(): Record<string, boolean> {
  try {
    const saved = JSON.parse(localStorage.getItem(CLEAR_CHOICES_KEY) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}

/**
 * The Clear button: a dialog in the style of the app lists what can be reset (all ticked the first time, afterwards as
 * it was left at the last OK). Enter is OK, Esc or a click outside is Cancel, Cancel changes and remembers nothing.
 */
function clearSelectionAndSearch(): void {
  if (document.getElementById('clear-dialog')) return;
  const saved = loadClearChoices();
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const backdrop = document.createElement('div');
  backdrop.id = 'clear-dialog';
  backdrop.className = 'clear-backdrop ui-modal-backdrop';
  backdrop.innerHTML = `
    <div class="clear-modal ui-modal ui-modal-sm" role="dialog" aria-modal="true" aria-labelledby="clear-title">
      <div class="ui-modal-head"><h2 id="clear-title" class="ui-modal-title">Clear</h2></div>
      <div class="ui-modal-body">
      <p class="ui-hint">Choose what to reset to the first-visit view. Your choice is remembered for the next time.</p>
      <div class="clear-tools">
        <button type="button" class="dd-act" data-clear-all>All</button>
        <button type="button" class="dd-act" data-clear-none>None</button>
      </div>
      <div class="clear-list">
        ${RESET_ITEMS.map(item => `<label class="clear-row dd-opt"><input type="checkbox" data-clear-id="${item.id}" class="ui-check" ${saved[item.id] === false ? '' : 'checked'} /><span>${escapeHtml(item.label)}</span></label>`).join('')}
      </div>
      </div>
      <div class="ui-modal-foot">
        <button type="button" class="ui-btn" data-clear-cancel>Cancel<kbd>Esc</kbd></button>
        <button type="button" class="ui-btn is-danger-solid" data-clear-ok>OK<kbd>Enter</kbd></button>
      </div>
    </div>`;
  document.body.appendChild(backdrop);
  const boxes = Array.from(backdrop.querySelectorAll<HTMLInputElement>('input[data-clear-id]'));
  const okBtn = backdrop.querySelector<HTMLButtonElement>('[data-clear-ok]');
  const allBtn = backdrop.querySelector<HTMLButtonElement>('[data-clear-all]');
  const noneBtn = backdrop.querySelector<HTMLButtonElement>('[data-clear-none]');
  const cancelBtn = backdrop.querySelector<HTMLButtonElement>('[data-clear-cancel]');
  if (!okBtn || !allBtn || !noneBtn || !cancelBtn) return;
  const syncOk = (): void => { okBtn.disabled = !boxes.some(box => box.checked); };
  const close = (): void => {
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    if (opener && typeof opener.focus === 'function') opener.focus();
  };
  const ok = (): void => {
    if (okBtn.disabled) return;
    const choices: Record<string, boolean> = {};
    boxes.forEach(box => { choices[box.dataset.clearId || ''] = box.checked; });
    try { localStorage.setItem(CLEAR_CHOICES_KEY, JSON.stringify(choices)); } catch { /* private mode: the choice is simply not remembered */ }
    close();
    applyClear(new Set(Object.keys(choices).filter(id => choices[id])));
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === 'Enter') {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && target.closest('[data-clear-cancel], [data-clear-all], [data-clear-none]')) return; // Enter on a focused button presses that button
      event.preventDefault();
      event.stopPropagation();
      ok();
    } else if (event.key === 'Tab') {
      const focusable = Array.from(backdrop.querySelectorAll<HTMLElement>('input, button:not(:disabled)'));
      const index = document.activeElement instanceof HTMLElement ? focusable.indexOf(document.activeElement) : -1;
      const next = event.shiftKey ? (index <= 0 ? focusable.length - 1 : index - 1) : (index === focusable.length - 1 ? 0 : index + 1);
      event.preventDefault();
      focusable[next].focus();
    }
  };
  document.addEventListener('keydown', onKey, true);
  backdrop.addEventListener('mousedown', event => { if (event.target === backdrop) close(); });
  backdrop.addEventListener('change', syncOk);
  allBtn.addEventListener('click', () => { boxes.forEach(box => { box.checked = true; }); syncOk(); });
  noneBtn.addEventListener('click', () => { boxes.forEach(box => { box.checked = false; }); syncOk(); });
  cancelBtn.addEventListener('click', close);
  okBtn.addEventListener('click', ok);
  syncOk();
  okBtn.focus();
}

function blacklistTickers(rawTickers: string[]): void {
  if (!store) return;
  rawTickers
    .flatMap(raw => String(raw || '').split(/[\s,;]+/))
    .map(sanitizeTicker)
    .filter(Boolean)
    .forEach(ticker => {
      (store ? store.tickerIndex.get(ticker) || [] : []).forEach(id => state.blacklist.add(store ? store.keys[id] : ''));
    });
  blacklistVersion += 1;
  Array.from(state.selected).forEach(key => { if (state.blacklist.has(key)) state.selected.delete(key); });
  if (state.activeFundKey && state.blacklist.has(state.activeFundKey)) {
    state.activeFundKey = selectedKeys()[0] || null;
  }
  persistBlacklist();
  persistSelection();
  ensureValidTab();
  render();
  void ensureHoldingsForSelection();
}

function submitBlacklistInput(): void {
  blacklistTickers([el.blacklistInput.value || '']);
  el.blacklistInput.value = '';
  fitTableHeight();
}

function unblacklistKey(key: string): void {
  state.blacklist.delete(key);
  blacklistVersion += 1;
  persistBlacklist();
  render();
}

function clearBlacklist(): void {
  state.blacklist.clear();
  blacklistVersion += 1;
  persistBlacklist();
  render();
}

function renderBlacklistPanel(): void {
  el.blacklistChips.innerHTML = '';
  const keys = Array.from(state.blacklist).sort((a, b) => collator.compare(keyTicker(a), keyTicker(b)));
  keys.forEach(key => {
    const brand = brandByRepo(keyRepo(key));
    const chip = document.createElement('span');
    chip.className = 'ui-chip is-danger';
    chip.title = brand ? brand.brand : keyRepo(key);
    chip.innerHTML = `${escapeHtml(keyTicker(key))}<button data-unblacklist="${escapeHtml(key)}" class="ui-x" title="Remove ${escapeHtml(keyTicker(key))} from blacklist">✕</button>`;
    el.blacklistChips.appendChild(chip);
  });
  el.blacklistEmpty.classList.toggle('hidden', keys.length > 0);
  el.blacklistChips.querySelectorAll('button[data-unblacklist]').forEach((button: any) => {
    button.addEventListener('click', () => unblacklistKey(button.dataset.unblacklist || ''));
  });
  syncBlacklistPanelHeight();
}

function syncBlacklistPanelHeight(): void {
  el.blacklistPanel.style.maxHeight = el.blacklistPanel.classList.contains('is-visible')
    ? `${el.blacklistPanel.scrollHeight}px`
    : '';
}

// =========================================================================
// 10. Actions & exports (CSV, TXT, Copy Tickers)
// =========================================================================

/** Rows are exactly the visible (filtered + sorted) table rows, led by the # the table shows; `warning` is set when they are not the whole data. */
function currentExportRows(): { headers: string[]; rows: string[][]; scope: string; warning?: string } {
  if (state.activeTab === 'watchlist') {
    const loading = selectedKeys().some(key => !holdingsComplete.has(key));
    return {
      warning: loading ? 'Holdings of some selected ETFs are still loading or failed to load, so the Watchlist is incomplete. Export it anyway?' : undefined,
      headers: ['#', 'Ticker', 'Name', 'ETFs', '# ETFs', 'Weight Sum (%)', 'Max Weight (%)', 'Identifiers'],
      rows: getVisibleWatchlistRows().map((row, index) => [
        String(gridRowNumber(row, index)),
        row.symbol,
        row.name,
        row.funds.map(keyTicker).join('|'),
        String(row.fundCount),
        row.weightSum === null ? '' : row.weightSum.toFixed(6), // unpublished weight: empty, never a crash
        row.maxWeight === null ? '' : row.maxWeight.toFixed(6),
        row.cusips.join('|'),
      ]),
      scope: 'watchlist',
    };
  }

  if (state.activeTab === 'detail:overview') {
    const fund = getActiveFund();
    const rows = fund ? overviewView(fund) : [];
    return {
      headers: ['#', 'Section', 'Metric', 'Value'],
      rows: rows.map((row, index) => [String(index + 1), row.section, row.metric, row.value === DASH ? '' : String(row.value ?? '')]),
      scope: fund ? `${fund.ticker}-overview` : 'overview',
    };
  }

  if (state.activeTab === 'detail:distributions') {
    const fund = getActiveFund();
    const meta = fund ? fundMetaCache.get(fund.key) : null;
    const worksheet = meta && meta.distributions ? meta.distributions : { headers: [], rows: [] };
    const dHeaders: string[] = Array.isArray(worksheet.headers) ? worksheet.headers : [];
    return {
      headers: ['#', ...dHeaders],
      rows: sheetView(dHeaders, sheetRows(dHeaders, worksheet.rows), 'distributions').map((row: any, index: number) => [String(gridRowNumber(row, index)), ...row.values]),
      scope: fund ? `${fund.ticker}-distributions` : 'distributions',
    };
  }

  if (state.activeTab === 'detail:holdings' || state.activeTab === 'detail:history') {
    const sheet = state.activeTab === 'detail:history' ? 'history' : 'holdings';
    const fund = getActiveFund();
    const entry = fund ? sheetState.get(sheetKey(sheet)) : null;
    if (entry) {
      const partial = entry.nextPage < entry.manifest.pages.length;
      return {
        headers: ['#', ...entry.headers],
        rows: sheetView(entry.headers, entry.rows, sheet, sheet === 'holdings' || sheet === 'history' ? NUMERIC_SHEET_HEADERS : []).map((row: any, index: number) => [String(gridRowNumber(row, index)), ...row.values]),
        scope: fund ? `${fund.ticker}-${sheet}` : sheet,
        warning: partial ? `Only ${entry.rows.length.toLocaleString('en-US')} of ${(entry.manifest.totalRows || 0).toLocaleString('en-US')} rows are loaded (scroll the table to load more). Export the loaded rows only?` : undefined,
      };
    }
    return { headers: [], rows: [], scope: sheet };
  }

  const s = store;
  const ids = catalogIds();
  const cell = (name: string, id: number): string => (s ? numberCell(nanToNull(s.num[name][id])) : '');
  return {
    headers: ['#', 'Selected', 'Ticker', 'Brand', 'Fund Name', 'Type', 'Entry Score', 'Dividend Score', 'Why', 'NAV', '52W Range (%)', '52W Low ($)', '52W High ($)', 'Net Assets ($)', 'Expense (%)', 'Dividend Yield (%)', 'SEC Yield (%)', 'Yield Basis', 'Frequency', 'YTD Return (%)', 'TR 1Y (%)', 'TR 3Y (%)', 'TR 5Y (%)', 'TR 10Y (%)', 'CAGR 3Y (%)', 'CAGR 5Y (%)', 'CAGR 10Y (%)', 'SI Ann. (%)', 'Returns Source', 'Return As Of', 'Inception', 'Holdings', 'History', 'As Of'],
    rows: s ? ids.map((id, index) => {
      const raw = s.raw[id];
      const metrics = raw.metrics || {};
      return [
        String(catalogRowNumber(id, index)),
        state.selected.has(s.keys[id]) ? 'yes' : 'no',
        s.ticker[id],
        s.brandText[id],
        s.name[id],
        s.categoryText[id],
        cell('scoreEntry', id),
        cell('scoreDividend', id),
        scoringWhy(id),
        raw.nav || '',
        cell('range52w', id),
        cell('week52Low', id),
        cell('week52High', id),
        cell('aumValue', id),
        cell('terValue', id),
        cell('dividendYield', id),
        cell('secYield', id),
        yieldBasisLabel(s.yieldBasis[id]),
        s.freqText[id] || '',
        cell('ytd', id),
        cell('tr1y', id),
        cell('tr3y', id),
        cell('tr5y', id),
        cell('tr10y', id),
        cell('cagr3y', id),
        cell('cagr5y', id),
        cell('cagr10y', id),
        cell('siAnn', id),
        String(metrics.returnsBasis || ''),
        String(metrics.performanceAsOf || ''),
        raw.inceptionDate || '',
        String(raw.holdings || 0),
        String(raw.history || 0),
        raw.asOfDate || '',
      ];
    }) : [],
    scope: 'etfs',
  };
}

/** The `Ticker` column of a detail table, -1 when it has none (Overview, History, Distributions, sheets without tickers). */
function tickerColumn(headers: string[]): number {
  return headers.findIndex(header => /^ticker$/i.test(String(header).trim()));
}

/** Tickers of the rows in their order: blank and dash cells out, each once. */
function tickerValues(rows: string[][], column: number): string[] {
  if (column < 0) return [];
  const values = rows.map(row => String(row[column] ?? '').trim()).filter(value => value && !/^(-+|—|–|n\/a)$/i.test(value));
  return Array.from(new Set(values));
}

/** Headers of the open detail table, without building its rows; empty while they are not loaded. */
function detailHeaders(): string[] {
  const fund = getActiveFund();
  if (!fund || state.activeTab === 'detail:overview') return []; // Overview lists Section, Metric and Value
  if (state.activeTab === 'detail:distributions') {
    const meta = fundMetaCache.get(fund.key);
    return (meta && meta.distributions && meta.distributions.headers) || [];
  }
  const entry = sheetState.get(sheetKey(state.activeTab === 'detail:history' ? 'history' : 'holdings'));
  return entry ? entry.headers : [];
}

/** Export .txt is off on a detail tab whose table has no Ticker column. */
function renderTableActions(): void {
  if (el.resetBtn.disabled) return; // the catalog is not loaded yet
  const txt = el.exportTxtBtn;
  const off = isDetailTab(state.activeTab) && tickerColumn(detailHeaders()) < 0;
  if (!txt.dataset.about) txt.dataset.about = txt.title; // the tooltip of index.html, kept for the Guide while the item is off
  txt.disabled = off;
  txt.title = off ? 'This table has no Ticker column' : txt.dataset.about;
}

/** The tickers of the shown rows in the shown order, each once (Export .txt). */
function shownTickers(exportData: { headers: string[]; rows: string[][] }): string[] {
  if (state.activeTab === 'watchlist') return watchlistTickers(getVisibleWatchlistRows()); // its Ticker column shows a CUSIP or a name for a row without a ticker
  return tickerValues(exportData.rows, tickerColumn(exportData.headers));
}

/** A short message at the bottom of the window, gone after `lifeMs` (the same as in the brand apps). */
function tableActionNote(message: string, lifeMs: number): void {
  let note = document.getElementById('table-action-note');
  if (!note) {
    note = document.createElement('div');
    note.id = 'table-action-note';
    note.setAttribute('role', 'status');
    note.className = 'ui-panel fixed bottom-10 left-1/2 z-50 -translate-x-1/2 px-4 py-2 text-sm shadow-lg';
    document.body.appendChild(note);
  }
  note.textContent = message;
  note.hidden = !message;
  clearTimeout(tableActionNoteTimer);
  if (message && lifeMs) tableActionNoteTimer = setTimeout(() => tableActionNote('', 0), lifeMs);
}
var tableActionNoteTimer: ReturnType<typeof setTimeout> | undefined; // var: hoisted, safe wherever the block stands

function copyTickers(): void {
  let values: string[] = [];
  if (state.activeTab === 'watchlist') values = watchlistTickers(getVisibleWatchlistRows()); // real tickers only, each once (two securities can show one ticker)
  else if (isDetailTab(state.activeTab)) { const fund = getActiveFund(); values = fund ? [fund.ticker] : []; } // a detail tab describes one fund: copy its ticker, never the tickers it holds (Export .txt saves those)
  else values = catalogIds().map(id => (store ? store.ticker[id] : ''));
  values = values.sort((a, b) => collator.compare(a, b));
  if (!values.length) return;
  void testHooks().copyText(values.join(', ')).then(ok => {
    const oldText = el.copyBtn.textContent;
    el.copyBtn.textContent = ok ? 'Copied!' : 'Copy failed';
    setTimeout(() => { el.copyBtn.textContent = oldText || 'Copy Tickers'; }, 1000);
  });
}

/** Copy and download go through window so the shared browser tests can replace them (the module scope hides the plain names). */
function testHooks(): { copyText: typeof copyText; downloadText: typeof downloadText } {
  return window as unknown as { copyText: typeof copyText; downloadText: typeof downloadText };
}

/** False when the rows are incomplete and the user declined the warning. */
function confirmExport(warning?: string): boolean {
  return !warning || typeof confirm !== 'function' || confirm(warning);
}

function exportCsv(): void {
  const exportData = currentExportRows();
  if (!exportData.rows.length || !confirmExport(exportData.warning)) return;
  testHooks().downloadText(
    '﻿' + toCsv([exportData.headers, ...exportData.rows.map(row => row.map(cell => String(cell ?? '')))]), // BOM: Excel reads UTF-8
    exportFileName(exportData.scope, 'csv'),
    'text/csv;charset=utf-8;',
  );
}

function exportTxt(): void {
  const exportData = currentExportRows();
  const values = shownTickers(exportData);
  if (!values.length) { tableActionNote('The shown rows have no tickers, so nothing was saved.', 6000); return; }
  if (!confirmExport(exportData.warning)) return;
  testHooks().downloadText(values.join('\n'), exportFileName(exportData.scope, 'txt'), 'text/plain;charset=utf-8;');
}

// =========================================================================
// 11. Scroll fix: only the table scrolls
// =========================================================================

function fitTableHeight(): void {
  const rect = el.tableScroll.getBoundingClientRect();
  // below the table: the border of its card, the bottom padding of main (one gutter) and the footer, so the footer ends at the bottom of the window
  const card = el.tableScroll.parentElement;
  const main = document.querySelector('main');
  const footer = document.querySelector('footer');
  const below = (card ? parseFloat(getComputedStyle(card).borderBottomWidth) : 0) + (main ? parseFloat(getComputedStyle(main).paddingBottom) : 0) + (footer ? footer.getBoundingClientRect().height : 0);
  const max = Math.max(240, window.innerHeight - rect.top - below);
  el.tableScroll.style.maxHeight = `${max}px`;
}

// =========================================================================
// 12. State persistence (every storage access is wrapped in try/catch)
// =========================================================================

function persistSelection(): void {
  lsSet(SELECTED_KEY, JSON.stringify(Array.from(state.selected)));
  if (state.activeFundKey) lsSet(ACTIVE_FUND_KEY, state.activeFundKey);
  else lsRemove(ACTIVE_FUND_KEY);
}

function persistBlacklist(): void {
  lsSet(BLACKLIST_KEY, JSON.stringify(Array.from(state.blacklist)));
}

function persistViewFilters(): void {
  lsSet(VIEW_FILTERS_KEY, JSON.stringify({
    hiddenBrands: Array.from(state.hiddenBrands),
    hiddenCategories: Array.from(state.hiddenCategories),
    hiddenCols: Array.from(state.hiddenCols),
    hideStale: state.hideStale,
    staleDays: state.staleDays,
  }));
}

function cleanFilterMap(source: Record<string, unknown>): Record<string, string> {
  const clean: Record<string, string> = {};
  for (const [tab, query] of Object.entries(source)) {
    if (typeof query === 'string' && query.length > 0) clean[tab] = query;
  }
  return clean;
}

function persistColumnFilters(): void {
  const clean: Record<string, Record<string, string>> = {};
  Object.keys(state.filters).forEach(scope => {
    const map = state.filters[scope] || {};
    const keys = Object.keys(map).filter(key => typeof map[key] === 'string' && map[key].trim() !== '');
    if (keys.length) clean[scope] = Object.fromEntries(keys.map(key => [key, map[key]]));
  });
  if (Object.keys(clean).length) lsSet(COLUMN_FILTERS_KEY, JSON.stringify(clean));
  else lsRemove(COLUMN_FILTERS_KEY);
}

function persistColumnTypes(): void {
  const clean: Record<string, Record<string, ColType>> = {};
  Object.keys(state.typeOverrides).forEach(scope => { if (Object.keys(state.typeOverrides[scope] || {}).length) clean[scope] = state.typeOverrides[scope]; });
  if (Object.keys(clean).length) lsSet(COLUMN_TYPES_KEY, JSON.stringify(clean));
  else lsRemove(COLUMN_TYPES_KEY);
}

function persistSearches(): void {
  const clean = cleanFilterMap(state.queryByTab);
  if (Object.keys(clean).length > 0) lsSet(FILTERS_KEY, JSON.stringify(clean));
  else lsRemove(FILTERS_KEY);
}

function persistSiteState(): void {
  lsSet(SITE_STATE_KEY, JSON.stringify({ activeTab: state.activeTab }));
}

function persistTabSorts(): void {
  lsSet(SORTS_KEY, JSON.stringify(state.sortByTab));
}

function restoreTabSorts(): void {
  const saved = lsGetJson(SORTS_KEY, {});
  const sorts: Record<string, { key: string; dir: SortDirection }> = {};
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    Object.keys(saved).forEach(tab => {
      const entry = saved[tab];
      if (entry && typeof entry.key === 'string' && entry.key !== '' && (entry.dir === 'asc' || entry.dir === 'desc')) {
        sorts[tab] = { key: entry.key, dir: entry.dir };
      }
    });
  }
  state.sortByTab = sorts;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(item => typeof item === 'string' && item.includes(':')) : [];
}

function restoreSelectedEtfs(): void {
  state.selected = new Set(stringList(lsGetJson(SELECTED_KEY, [])));
  const savedActive = lsGet(ACTIVE_FUND_KEY) || '';
  state.activeFundKey = savedActive && state.selected.has(savedActive) ? savedActive : (Array.from(state.selected)[0] || null);
}

function restoreBlacklist(): void {
  state.blacklist = new Set(stringList(lsGetJson(BLACKLIST_KEY, [])));
}

function restoreViewFilters(): void {
  const saved = lsGetJson(VIEW_FILTERS_KEY, {});
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return;
  const repos = new Set(BRANDS.map(brand => brand.repo));
  if (Array.isArray(saved.hiddenBrands)) state.hiddenBrands = new Set(saved.hiddenBrands.filter((repo: unknown) => typeof repo === 'string' && repos.has(repo)));
  if (Array.isArray(saved.hiddenCategories)) state.hiddenCategories = new Set(saved.hiddenCategories.filter((name: unknown) => typeof name === 'string'));
  else if (typeof saved.category === 'string' && saved.category) legacyCategory = saved.category;
  if (Array.isArray(saved.hiddenCols)) state.hiddenCols = new Set(saved.hiddenCols.filter((key: unknown) => typeof key === 'string' && menuColumns().some(col => col.key === key && !col.locked)));
  state.hideStale = saved.hideStale === true;
  const days = Number(saved.staleDays);
  if (Number.isFinite(days) && days >= 1 && days <= 3650) state.staleDays = Math.floor(days);
}

/** Restores the column filters and type overrides; a stored value of another shape (the funnel popover filters of an older version) is dropped. */
function restoreColumnFilters(): void {
  const saved = lsGetJson(COLUMN_FILTERS_KEY, {});
  const filters: Record<string, Record<string, string>> = {};
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    Object.keys(saved).forEach(scope => {
      const map = saved[scope];
      if (!map || typeof map !== 'object' || Array.isArray(map)) return;
      const clean: Record<string, string> = {};
      Object.keys(map).forEach(key => { if (typeof map[key] === 'string' && map[key].trim() !== '') clean[key] = map[key]; });
      if (Object.keys(clean).length) filters[scope] = clean;
    });
  }
  state.filters = filters;
  if (!Object.keys(filters).length && lsGet(COLUMN_FILTERS_KEY) !== null) lsRemove(COLUMN_FILTERS_KEY);
  const savedTypes = lsGetJson(COLUMN_TYPES_KEY, {});
  const overrides: Record<string, Record<string, ColType>> = {};
  if (savedTypes && typeof savedTypes === 'object' && !Array.isArray(savedTypes)) {
    Object.keys(savedTypes).forEach(scope => {
      const map = savedTypes[scope];
      if (!map || typeof map !== 'object' || Array.isArray(map)) return;
      const clean: Record<string, ColType> = {};
      Object.keys(map).forEach(key => { if (ALL_COL_TYPES.includes(map[key])) clean[key] = map[key]; });
      if (Object.keys(clean).length) overrides[scope] = clean;
    });
  }
  state.typeOverrides = overrides;
  state.showFilters = lsGet(SHOW_FILTERS_KEY) !== 'false';
  state.stickyRank = lsGet(STICKY_RANK_KEY) === 'true'; // off unless chosen: anything else stored reads as off
}

function restoreSiteState(): string | null {
  const saved = lsGetJson(SITE_STATE_KEY, null);
  return saved && typeof saved === 'object' && typeof saved.activeTab === 'string' && saved.activeTab ? saved.activeTab : null;
}

function restoreSearches(): void {
  const saved = lsGetJson(FILTERS_KEY, {});
  state.queryByTab = saved && typeof saved === 'object' && !Array.isArray(saved) ? cleanFilterMap(saved) : {};
}

// =========================================================================
// 13. Bootstrap lifecycle
// =========================================================================

function bindEvents(): void {
  el.searchInput.addEventListener('input', () => {
    setCurrentQuery(el.searchInput.value.trim());
    updateSearchClearBtn();
    render();
  });

  el.searchClearBtn.addEventListener('click', () => {
    el.searchInput.value = '';
    delete state.queryByTab[state.activeTab];
    persistSearches();
    updateSearchClearBtn();
    if (typeof el.searchInput.focus === 'function') el.searchInput.focus();
    render();
  });

  el.copyBtn.addEventListener('click', copyTickers);
  el.exportCsvBtn.addEventListener('click', exportCsv);
  el.exportTxtBtn.addEventListener('click', exportTxt);
  el.resetBtn.addEventListener('click', clearSelectionAndSearch);

  el.blacklistBtn.addEventListener('click', () => {
    const visible = el.blacklistPanel.classList.toggle('is-visible');
    el.blacklistBtn.setAttribute('aria-expanded', String(visible));
    renderBlacklistPanel();
    fitTableHeight();
  });
  el.blacklistAddBtn.addEventListener('click', submitBlacklistInput);
  el.blacklistInput.addEventListener('keydown', (event: any) => {
    if (event.key === 'Enter') submitBlacklistInput();
  });
  el.blacklistClearBtn.addEventListener('click', clearBlacklist);

  initTooltips();
  initSearchSuggest();

  // Column filters and type badges live in the table header (delegated: the header is rebuilt on every render).
  el.filtersBtn.addEventListener('click', () => {
    state.showFilters = !state.showFilters;
    lsSet(SHOW_FILTERS_KEY, String(state.showFilters));
    renderBusy();
  });
  el.rankBtn.addEventListener('click', () => {
    state.stickyRank = !state.stickyRank;
    lsSet(STICKY_RANK_KEY, String(state.stickyRank));
    renderBusy();
  });
  clearFiltersPill = createClearFiltersPill(el.clearFiltersBtn, clearShownFilters);
  el.tableHead.addEventListener('input', (event: any) => {
    const target = event.target;
    if (target && target.dataset && target.dataset.filterCol !== undefined) scheduleFilter(target.dataset.filterScope, target.dataset.filterCol, target.value);
  });
  el.tableHead.addEventListener('keydown', (event: any) => {
    const target = event.target;
    if (!target || !target.dataset || target.dataset.filterCol === undefined) return;
    if (event.key === 'Enter') { event.preventDefault(); flushFilter(target.dataset.filterScope, target.dataset.filterCol, target.value); }
    else if (event.key === 'Escape' && target.value !== '') { event.preventDefault(); event.stopPropagation(); flushFilter(target.dataset.filterScope, target.dataset.filterCol, ''); }
  });
  el.tableHead.addEventListener('click', (event: any) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const clear = target.closest('button[data-clear-filter]');
    if (clear) { event.stopPropagation(); flushFilter(clear.dataset.filterScope, clear.dataset.clearFilter, ''); return; }
    const badge = target.closest('button[data-type-col]');
    if (badge) { event.stopPropagation(); cycleColumnType(badge.dataset.filterScope, badge.dataset.typeCol, Boolean(event.shiftKey)); }
  });

  // Filters bar: brand and category multi-select popovers, hide stale returns.
  columnsDd = createDropdown({
    trigger: byId('columns-btn'),
    panel: byId('columns-panel'),
    title: 'Columns',
    noun: 'columns',
    unit: 'column position',
    getItems: columnMenuItems,
    onChange: applyColumnSelection,
  });
  brandDd = createDropdown({
    trigger: el.brandBtn,
    panel: el.brandPanel,
    title: 'Brands',
    noun: 'brands',
    unit: 'funds',
    getItems: brandDropdownItems,
    onChange: applyBrandSelection,
  });
  categoryDd = createDropdown({
    trigger: el.categoryBtn,
    panel: el.categoryPanel,
    title: 'Categories',
    noun: 'categories',
    unit: 'ETFs',
    getItems: () => categoryItems,
    onChange: applyCategorySelection,
  });
  el.staleToggle.addEventListener('change', () => {
    state.hideStale = Boolean(el.staleToggle.checked);
    persistViewFilters();
    renderBusy();
  });
  el.staleDays.addEventListener('input', () => {
    const days = Math.floor(Number(el.staleDays.value));
    if (!Number.isFinite(days) || days < 1 || days > 3650) return;
    state.staleDays = days;
    persistViewFilters();
    renderBusy();
  });

  // Delegated table events (the catalog mounts hundreds of rows).
  el.tableBody.addEventListener('change', (event: any) => {
    const target = event.target;
    if (target && target.dataset && target.dataset.checkbox) {
      event.stopPropagation();
      toggleFund(target.dataset.checkbox);
    }
  });
  el.tableBody.addEventListener('click', (event: any) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const blacklistButton = target.closest('button[data-blacklist]');
    if (blacklistButton) {
      event.stopPropagation();
      const key = blacklistButton.dataset.blacklist || '';
      blacklistTickers([keyTicker(key)]);
      return;
    }
    const link = target.closest('a[data-activate-fund]');
    if (link) {
      event.stopPropagation();
      activateFund(link.dataset.activateFund || '');
      return;
    }
    if (target.closest('button[data-retry-holdings]')) retryFailedHoldings();
    else if (target.closest('#watchlist-more-row')) growWatchlistChunk();
    else if (target.closest('#catalog-more-row')) growCatalogChunk();
    else if (target.closest('#sheet-more-row')) growSheetChunk();
  });

  // Paginated sheets: append more rows as the sentinel scrolls into view.
  if (typeof IntersectionObserver === 'function') {
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) maybeLoadMoreRows();
      },
      { root: el.tableScroll, rootMargin: '600px 0px' },
    );
    observer.observe(el.staticLoadSentinel);
  }
  el.staticLoadSentinel.addEventListener('click', () => maybeLoadMoreRows());
  el.tableScroll.addEventListener('scroll', () => {
    const distanceToBottom = el.tableScroll.scrollHeight - el.tableScroll.scrollTop - el.tableScroll.clientHeight;
    if (state.activeTab === 'watchlist') {
      if (distanceToBottom < 600) growWatchlistChunk();
      return;
    }
    if (state.activeTab === 'All') {
      if (distanceToBottom < 600) growCatalogChunk();
      return;
    }
    const sheet = activeSheetTab();
    if (!sheet || !state.activeFundKey) return;
    if (distanceToBottom >= 600) return;
    if (growSheetChunk()) return; // mount loaded rows before fetching the next page
    const entry = sheetState.get(sheetKey(sheet));
    if (!entry || entry.loading || entry.nextPage >= entry.manifest.pages.length) return;
    void loadNextSheetPage(sheet);
  }, { passive: true });

  window.addEventListener('resize', fitTableHeight);
  window.addEventListener('load', fitTableHeight);
  if (document.fonts && document.fonts.ready) void document.fonts.ready.then(fitTableHeight); // the first fit ran before the fonts were in
  if (typeof ResizeObserver === 'function') {
    // a block above the table that shrinks after the first fit does not change the page height (min-h-screen), only its own size tells
    const above = new ResizeObserver(() => fitTableHeight());
    document.querySelectorAll('main > *, #top-panels > *').forEach(child => { if (!child.contains(el.tableScroll)) above.observe(child, { box: 'border-box' }); });
  }
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => fitTableHeight()).observe(document.body);
  }
}

// =========================================================================
// 13. ETF screener and scores (owner 2026-11-16, stage H2): the Stocks core panel over the hub table
// =========================================================================
// Base presets: dist/presets (copied from node_modules/stocks at build and serve time), only those that apply to ETFs; the hub has
// no mine list, so Mine is left out. Own presets live in this browser (Export and Import). Scores: the core scoring over the ETFs
// of all 29 brands (category percentiles), Entry and Dividend plus Why in the table. No scores snapshot yet (stage H3)

const SCORING_URL = './scoring.json';
// ETF classes of the Stocks core (benchmark plan 5 and 6): geared, index family, sector or theme, qualified dividends; copied to dist at build
const ETF_CLASSES_URL = './etf-classes.json';
const ETF_METHOD_URL = './etf-method.json';
const ETF_TAX_URL = './etf-tax.json';
const QDI_URL = './qdi.json';
const SCORE_NUM_KEYS = ['scoreEntry', 'scoreDividend', 'statusScore'];
// English only: the hub has no language switch, and the Stocks locale key is shared on daggerok.github.io
const hubI18n = createI18n({ storage: null });

let scoringConfig: ScoringConfig | null = null; // node_modules/stocks/src/core/scoring/config.json as dist/scoring.json
let etfMaps: EtfMaps = { method: {}, tax: {} }; // etf-method.json and etf-tax.json: only `verified` entries score (src/etf-criteria.ts)
let classes: EtfClasses | null = null; // etf-classes.json and qdi.json compiled once; null until loaded (rows then have no classes)
// Closed funds take no part in the scores and the screens: `rows`, `universe` and `result` hold the open funds only.
// ids[k] = store id of open fund k, openIndex[store id] = k, -1 for a closed fund
type Scored = { version: number; universe: Universe; rows: ScreenerRow[]; result: ScoringResult | null; ids: number[]; openIndex: Int32Array };
let scored: Scored | null = null;
let whyCache: { version: number; texts: string[] } | null = null;

/** A base preset the hub shows: it applies to ETFs and does not need the owner's list (Mine reads the Stocks feed) */
function etfPreset(p: Preset): boolean {
  return p.appliesTo.indexOf('etf') >= 0 && !p.conditions.some(c => c.metric === 'isMine');
}

/** The engine universe over the open funds of the store (Scored maps its index to a store id), scored once per store version; fills the score columns */
function scoredUniverse(): Universe | null {
  const s = store;
  if (!s) return null;
  if (scored && scored.version === s.version) return scored.universe;
  const ids: number[] = [];
  const openIndex = new Int32Array(s.n).fill(-1);
  s.raw.forEach((raw: any, id: number) => { if (!isClosedFund(raw)) { openIndex[id] = ids.length; ids.push(id); } });
  const rows = ids.map(id => {
    const raw = s.raw[id];
    const row = etfRow(raw, null, classes);
    Object.assign(row.metrics, criteriaMetrics(scoreFund(raw, classes, etfMaps))); // the buy criteria of the ETF (Stocks core scoreEtf)
    return row;
  });
  let result: ScoringResult | null = null;
  let universe: Universe | null = null;
  const config = scoringConfig;
  if (config) {
    try {
      result = computeScoring(createUniverse(rows), config);
      universe = createUniverse(withScoreMetrics(rows, result));
      const r = result;
      r.rows.forEach((row, k) => {
        const i = ids[k];
        s.num.scoreEntry[i] = row.scores.entry === null ? NaN : row.scores.entry;
        s.num.scoreDividend[i] = row.scores.dividend === null ? NaN : row.scores.dividend;
        s.num.statusScore[i] = row.statusScore === null ? NaN : row.statusScore;
      });
    } catch (error) {
      result = null;
      console.warn('Scoring failed:', error instanceof Error ? error.message : error);
    }
  }
  scored = { version: s.version, universe: universe || createUniverse(rows), rows, result, ids, openIndex };
  return scored.universe;
}

/** 1 for a store id that passes the chosen screener chips, null when none is chosen; a closed fund passes no choice, not even an excluded chip */
function storeScreenMask(): Uint8Array | null {
  scoredUniverse(); // `scored` of the store the mask is about
  const mask = screener.screenMask();
  if (!mask || !store || !scored) return null;
  const out = new Uint8Array(store.n);
  scored.ids.forEach((id, k) => { out[id] = mask[k]; });
  return out;
}

/** Why of a row in English (archetype, status rule, notes), cached per store version */
function scoringWhy(id: number): string {
  const s = store;
  scoredUniverse();
  const sc = scored;
  const config = scoringConfig;
  if (!s || !sc || !sc.result || !config) return '';
  if (!whyCache || whyCache.version !== s.version) whyCache = { version: s.version, texts: new Array(s.n) };
  const cache = whyCache;
  if (cache.texts[id] === undefined) {
    const k = sc.openIndex[id];
    const r = sc.result.rows[k];
    cache.texts[id] = r && sc.rows[k] ? whyText(config, r, sc.rows[k], 'en') : '';
  }
  return cache.texts[id];
}

function scoreText(value: number): string {
  return Number.isFinite(value) ? String(Math.round(value)) : DASH;
}

/** A score 0-100 colored by the thresholds of the scoring config: green from colors.good, red below colors.bad */
function scoreBadgeHtml(value: number): string {
  if (!Number.isFinite(value)) return DASH;
  const colors = scoringConfig ? scoringConfig.colors : { good: 70, bad: 40 };
  const cls = value >= colors.good ? 'is-good' : value < colors.bad ? 'is-bad' : 'is-mid';
  return `<span class="scr-score ${cls}">${scoreText(value)}</span>`;
}

function whyCellHtml(id: number): string {
  const text = scoringWhy(id);
  const tip = text ? ` title="${escapeHtml(text.split('; ').join('\n'))}"` : '';
  return `<td class="py-2.5 px-4 scr-why text-slate-600 dark:text-slate-300"${tip}>${escapeHtml(text || DASH)}</td>`;
}

const screener = createScreenerUi({
  storagePrefix: SCREENER_PREFIX,
  panelId: 'screener-panel',
  types: ['etf'],
  presetsUrl: './presets/',
  ownPresetsUrl: '', // no user-data/ in the hub: own presets live in the browser, Export and Import move them
  peersUrl: '',
  peers: false,
  presetFilter: etfPreset,
  t: (key, params) => hubI18n.t(key, params),
  pick: (text, locale) => pickText(text, locale || 'en'),
  getLocale: () => hubI18n.getLocale(),
  escapeHtml, copyText, downloadText,
  storageGetJson: lsGetJson,
  storageSet: lsSet,
  fetchJson: url => fetchJson(url),
  universe: () => scoredUniverse(),
  rowsVersion: () => (store ? store.version : 0),
  rowCount: () => scoredUniverse()?.rows.length ?? 0,
  snapshotResult: () => null, // no scores snapshot yet (stage H3): every preset is evaluated in the browser
  knownTickers: () => [],
  rerender: () => render(),
  typeChosen: () => {},
  statusParts: () => screenerStatusParts(),
  headNote: () => marketStateHtml(),
  peersChanging: () => {},
  peersChanged: () => {},
  onHide: () => syncScreenerToggle(),
});

/** The status line of the panel: how many ETFs pass the chosen chips (before the brand, category, search and column filters) */
function screenerStatusParts(): string[] {
  if (!Object.keys(screener.scr.chips).length) return [];
  const mask = screener.screenMask();
  if (!mask) return [];
  let passed = 0;
  for (let i = 0; i < mask.length; i++) passed += mask[i];
  return [`${passed.toLocaleString('en-US')} of ${mask.length.toLocaleString('en-US')} open ETFs pass`];
}

/** Names of the chosen chips for the status line under the table ("Gold, not Volatile swings") */
function screenerChoiceText(): string {
  const chips = screener.scr.chips;
  const names = Object.keys(chips).map(id => {
    const p = screener.effectivePreset(id);
    if (!p) return '';
    const title = pickText(p.title, 'en');
    return chips[id] === 'out' ? `not ${title}` : title;
  }).filter(Boolean);
  return names.join(screener.scr.any ? ' or ' : ', ');
}

/**
 * Market state line (benchmark plan 4.3, owner request 5 "SPY at its ATH while other ETFs or sectors are down"): SPY and QQQ distance
 * from their all-time high close with a state word (at the high from -3%, pullback to -10%, correction to -20%, bear market below).
 * Source: pctFromAth and athDate of the SPY (SPDR) and QQQ (Invesco) rows of the brand feeds; a missing row or value hides that half
 */
function marketStateHtml(): string {
  const s = store;
  if (!s) return '';
  const parts: string[] = [];
  ['SPY', 'QQQ'].forEach(ticker => {
    const raw = s.raw.filter((r: any) => r && String(r.ticker).toUpperCase() === ticker)[0];
    const metrics = raw && raw.metrics ? raw.metrics : null;
    const pct = metrics && typeof metrics.pctFromAth === 'number' && Number.isFinite(metrics.pctFromAth) ? metrics.pctFromAth : null;
    if (pct === null) return;
    const state = pct >= -3 ? 'high' : pct >= -10 ? 'pullback' : pct >= -20 ? 'correction' : 'bear';
    const date = metrics && typeof metrics.athDate === 'string' ? metrics.athDate : DASH;
    const text = hubI18n.t('market.part', { ticker, pct: pct.toFixed(1), date, state: hubI18n.t(`market.${state}`) });
    const cut = text.lastIndexOf(': ');
    parts.push(`<span data-market="${ticker}">${escapeHtml(text.slice(0, cut + 2))}<span class="is-${state}">${escapeHtml(text.slice(cut + 2))}</span></span>`);
  });
  return parts.length ? `<span title="${escapeHtml(hubI18n.t('market.tip'))}">${parts.join(' · ')}</span>` : '';
}

/** etf-classes.json, qdi.json and the ETF method and tax maps next to the page; without them the rows have no classes (the chips on them show no matches) */
async function loadEtfClasses(): Promise<void> {
  try {
    const [file, qdi] = await Promise.all([fetchJson(ETF_CLASSES_URL), fetchJson(QDI_URL).catch(() => null)]);
    classes = etfClasses(file, qdi);
    const [method, tax] = await Promise.all([fetchJson(ETF_METHOD_URL), fetchJson(ETF_TAX_URL)]);
    etfMaps = { method, tax };
  } catch (error) {
    console.warn(`ETF classes unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** The scoring config next to the page; a missing or invalid one leaves the score columns empty with a warning */
async function loadScoringConfig(): Promise<void> {
  try {
    const config = await fetchJson(SCORING_URL);
    const problems = validateScoringConfig(config);
    if (problems.length) throw new Error(problems.slice(0, 5).join('; '));
    scoringConfig = config;
  } catch (error) {
    console.warn(`Scoring config unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function loadScreener(): Promise<void> {
  await Promise.all([loadScoringConfig(), loadEtfClasses(), screener.loadPresets()]);
  const message = screener.applyHashPreset();
  if (store && (scoringConfig || classes)) { rebuildDirty = true; rebuildNow(); } // new store version: the score columns are filled and their types detected
  screener.changed(message);
}

function init(): void {
  restoreSelectedEtfs();
  restoreBlacklist();
  restoreViewFilters();
  const savedTab = restoreSiteState();
  if (savedTab) state.activeTab = savedTab;
  restoreSearches();
  restoreColumnFilters();
  restoreTabSorts();
  screener.restore();
  applySortForTab(state.activeTab);
  setupTheme();
  bindEvents();
  screener.bindPanel(el.screenerPanel);
  screener.render();
  void loadScreener();
  syncSearchInput();
  fitTableHeight();
  renderFilters();
  renderBrandList();
  renderSubtitle();
  void loadCatalog().catch(error => {
    const message = error instanceof Error ? error.message : String(error);
    state.loading = false;
    el.tickerCount.textContent = 'Error';
    el.tableBody.innerHTML = `<tr><td colspan="10" class="py-12 text-center text-rose-500 dark:text-rose-300">${escapeHtml(`Unable to load the brand feeds: ${message}`)}</td></tr>`;
  });
}

// ---- 52-week range (owner 2026-10-29): index.json metrics week52Low, week52High, range52w, range52wClose, range52wAsOf, range52wSince, range52wBasis ----
// Shared block of .claude/tools/etfs/ui-std/range52w-block.tsx: never edit it in one repo. CSS: range52w.css.

/** A finite number or null (local copy, so the block needs nothing else from the app). */
function range52wNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = typeof value === 'number' ? value : Number(String(value).replace(/[$,%\s]/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

/** The three sortable row fields from a row's metrics: spread them into the flattened table row. */
function range52wRowFields(metrics: any): { range52w: number | null; week52Low: number | null; week52High: number | null } {
  const m = metrics && typeof metrics === 'object' ? metrics : {};
  return { range52w: range52wNumber(m.range52w), week52Low: range52wNumber(m.week52Low), week52High: range52wNumber(m.week52High) };
}

/** `42.25%` (the `%` type of the column filters), or an em dash. */
function range52wText(value: unknown): string {
  const parsed = range52wNumber(value);
  return parsed === null ? '—' : `${parsed.toFixed(2)}%`;
}

/** A 52-week low or high as a share price: `$25.29`, `$1,234.50`, or an em dash. */
function range52wPriceText(value: unknown): string {
  const parsed = range52wNumber(value);
  return parsed === null ? '—' : `$${parsed.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Tooltip: what the percent means, the close it is measured on, the range, the basis, and the note for a young fund. */
function range52wTitle(metrics: any): string {
  const m = metrics && typeof metrics === 'object' ? metrics : {};
  const position = range52wNumber(m.range52w);
  if (position === null) return '52-week range: not available (no price history, or the price did not move)';
  const lines = [
    `52-week range: ${range52wText(position)} (0% = at the 52-week low, 100% = at the 52-week high)`,
    `Close ${range52wPriceText(m.range52wClose)}${m.range52wAsOf ? ` on ${m.range52wAsOf}` : ''}`,
    `Low ${range52wPriceText(m.week52Low)}, high ${range52wPriceText(m.week52High)} (daily ${m.range52wBasis ? String(m.range52wBasis).toLowerCase() : 'close'} prices)`,
  ];
  if (m.range52wSince) lines.push(`Less than 52 weeks of history: range since ${m.range52wSince}`);
  return lines.join('\n');
}

/** The table cell: the percent as text (so sorting, filters and exports keep working) over a thin bar of the same value. */
function range52wCellHtml(metrics: any, tdClass: string): string {
  const m = metrics && typeof metrics === 'object' ? metrics : {};
  const position = range52wNumber(m.range52w);
  // a fund with less than 52 weeks of history gets an amber bar instead of a blue one; the text stays the bare percent
  const young = position !== null && m.range52wSince ? ' range52w-young' : '';
  const bar = position === null ? '' : ` range52w-cell${young}" style="--range52w:${Math.min(100, Math.max(0, position))}%`;
  return `<td class="${tdClass}${bar}" title="${escapeHtml(range52wTitle(m))}">${range52wText(position)}</td>`;
}
// ---- end of 52-week range ----

/**
 * Actions menu (owner 2026-11-14): the action buttons of the toolbar (Copy Tickers, Upload / Drop N-PORT XML where the app has it,
 * Export .csv, Export .txt, Clear, Blacklist) live in one ☰ menu at the right end of the toolbar (owner 2026-11-15; right of the
 * search on a phone). The buttons keep their ids
 * and their own click handlers: the menu only moves them into its panel, so Clear still opens its dialog, Export still downloads
 * and the file input still opens. Enter, Space or ArrowDown on ☰ opens the menu and focuses the first enabled item, the arrows,
 * Home and End move, Esc or Tab closes it (Esc returns focus to ☰), a click outside closes it. An item closes the menu when
 * clicked, except Copy Tickers (`data-am-keep`) so its "Copied!" feedback stays visible. Dragging a file over ☰ opens the menu
 * so the file can be dropped on the upload item. The panel moves to <body> (position: fixed under ☰, like the dropdown panels),
 * so no card or sticky wrapper clips it; its right edge lines up with the right edge of ☰ and it never leaves the window.
 */
function setupActionsMenu(): void {
  const trigger = document.getElementById('actions-btn');
  const panel = document.getElementById('actions-panel');
  if (!trigger || !panel || panel.dataset.amReady) return;
  panel.dataset.amReady = '1';
  document.body.appendChild(panel);
  const items = (): HTMLElement[] => Array.from(panel.querySelectorAll<HTMLElement>('[role="menuitem"]'));
  const enabled = (): HTMLElement[] => items().filter(item => !item.hasAttribute('disabled') && item.getAttribute('aria-disabled') !== 'true');
  const isOpen = (): boolean => !panel.hidden;
  const place = (): void => {
    const rect = trigger.getBoundingClientRect();
    const width = panel.offsetWidth;
    const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(rect.bottom + 6)}px`;
    panel.style.maxHeight = `${Math.max(160, Math.round(window.innerHeight - rect.bottom - 16))}px`;
  };
  const focusItem = (index: number): void => {
    const list = enabled();
    if (!list.length) return;
    const i = ((index % list.length) + list.length) % list.length;
    list[i].focus();
  };
  const open = (focusFirst: boolean): void => {
    if (isOpen()) return;
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    place();
    requestAnimationFrame(() => panel.classList.add('is-open'));
    if (focusFirst) focusItem(0);
  };
  const close = (returnFocus: boolean): void => {
    if (!isOpen()) return;
    panel.classList.remove('is-open');
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (returnFocus) trigger.focus();
  };
  items().forEach(item => { item.tabIndex = -1; });
  trigger.addEventListener('click', () => { if (isOpen()) close(false); else open(false); });
  trigger.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault();
      if (isOpen()) focusItem(0); else open(true);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      open(false);
      focusItem(-1);
    } else if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      close(true);
    }
  });
  trigger.addEventListener('dragenter', () => open(false));
  panel.addEventListener('keydown', (event: KeyboardEvent) => {
    const list = enabled();
    const current = document.activeElement instanceof HTMLElement ? list.indexOf(document.activeElement) : -1;
    if (event.key === 'ArrowDown') { event.preventDefault(); focusItem(current + 1); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); focusItem(current < 0 ? -1 : current - 1); }
    else if (event.key === 'Home') { event.preventDefault(); focusItem(0); }
    else if (event.key === 'End') { event.preventDefault(); focusItem(-1); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); }
    else if (event.key === 'Tab') close(true);
    else if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLElement && event.target.tagName !== 'BUTTON') {
      event.preventDefault();
      event.target.click(); // the upload item is a div: Enter and Space press it like a button
    }
  });
  // capture: the menu closes (focus back on ☰) before the item's own handler runs, so a dialog it opens returns focus to ☰
  panel.addEventListener('click', (event: MouseEvent) => {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>('[role="menuitem"]') : null;
    if (!item || item.hasAttribute('data-am-keep')) return;
    close(true);
  }, true);
  document.addEventListener('mousedown', (event: MouseEvent) => {
    const target = event.target instanceof Node ? event.target : null;
    if (isOpen() && target && !panel.contains(target) && !trigger.contains(target)) close(false);
  });
  window.addEventListener('resize', () => { if (isOpen()) place(); });
  window.addEventListener('scroll', () => { if (isOpen()) place(); }, true);
}
setupActionsMenu();

/**
 * The 🔍 button right before ☰ (owner 2026-11-16, the same as Stocks): hides and shows the whole screener panel with a slide, its SCREENER
 * title only collapses the panel to the head row (owner 2026-11-17); pressed (light blue) while the panel is shown. Hiding never changes the
 * filtering: while hidden the button label names the presets that still filter
 */
function syncScreenerToggle(): void {
  const button = document.getElementById('screener-toggle-btn');
  if (!button) return;
  const open = !screener.isHidden();
  const label = screener.hideLabel();
  button.setAttribute('aria-expanded', String(open));
  button.classList.toggle('is-on', open);
  button.setAttribute('aria-label', label);
  button.setAttribute('title', label);
}
function setupScreenerToggle(): void {
  const button = document.getElementById('screener-toggle-btn');
  if (button) button.addEventListener('click', () => screener.toggleHidden());
  syncScreenerToggle();
}
setupScreenerToggle();

// ---- ui-std guide: start (ui-std guide-block.tsx and the app part, ported by guide.ts) ----
// =========================================================================
// ui-std guide (owner 2026-12-04: "similarly to Stocks or investments we must add a guide ... and we will be doing the same
// everywhere"; pattern in-app-guide): the 📖 Guide, "How it works" and the column reference read from the definitions the
// table is drawn from, found by one search. Shared block .claude/tools/etfs/ui-std/guide-block.tsx, ported by guide.ts; the
// app part right below it (guide-brand.tsx or guide-hub.tsx) says what this app has: guideTopics() and guideReference()
// =========================================================================

type GuideTopic = { id: string; title: string; body: string[] };
type GuideItem = { name: string; about: string; type?: ColType };
type GuideGroup = { id: string; title: string; items: GuideItem[] };

// ---- guide: pure search (ui-std/guide.test.ts cuts this part out and runs it) ----

/** The words of a query, lower case; an empty query has none and matches everything. */
function guideQueryWords(query: string): string[] {
  return String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
}

/** The texts hold every word of the query, in any order and case, inside words too. */
function guideMatches(words: string[], texts: Array<string | undefined>): boolean {
  if (!words.length) return true;
  const hay = texts.filter(Boolean).join(' ').toLowerCase();
  return words.every(word => hay.indexOf(word) >= 0);
}

/** What the Guide shows for a query: the matching topics, and the groups with their matching items (empty groups dropped). */
function filterGuide(query: string, topics: GuideTopic[], groups: GuideGroup[]): { topics: GuideTopic[]; groups: GuideGroup[] } {
  const words = guideQueryWords(query);
  return {
    topics: topics.filter(topic => guideMatches(words, [topic.title].concat(topic.body))),
    groups: groups
      .map(group => ({ id: group.id, title: group.title, items: group.items.filter(item => guideMatches(words, [group.title, item.name, item.about])) }))
      .filter(group => group.items.length > 0),
  };
}

// ---- guide: end of pure search ----

/** The header tooltip of a column (COLUMN_TOOLTIPS, case-insensitive like the header); empty when the column has none. */
function guideTip(label: string): string {
  if (COLUMN_TOOLTIPS[label]) return COLUMN_TOOLTIPS[label];
  const wanted = String(label).toLowerCase();
  const keys = Object.keys(COLUMN_TOOLTIPS);
  for (let i = 0; i < keys.length; i++) if (keys[i].toLowerCase() === wanted) return COLUMN_TOOLTIPS[keys[i]];
  return '';
}

/** The header tooltips no listed group has yet: the columns of the detail tab sheets, whose headers come with each fund's files. */
function guideOtherTips(listed: GuideGroup[], typeOf: (label: string) => ColType | undefined): GuideItem[] {
  const seen: Record<string, boolean> = {};
  listed.forEach(group => group.items.forEach(item => { seen[item.name.toLowerCase()] = true; }));
  return Object.keys(COLUMN_TOOLTIPS)
    .filter(label => !seen[label.toLowerCase()])
    .map(label => ({ name: label, about: COLUMN_TOOLTIPS[label], type: typeOf(label) }));
}

/** The filter grammar of every column type (block 3b), one item per type with its badge. */
function guideGrammarGroup(): GuideGroup {
  return {
    id: 'grammar',
    title: 'Filter grammar',
    items: ALL_COL_TYPES.map(type => ({ name: COL_TYPE_NAMES[type].charAt(0).toUpperCase() + COL_TYPE_NAMES[type].slice(1), about: COL_TYPE_HELP[type], type })),
  };
}

/** Topics that read the same in every app of the family (the app part puts them in its order). */
function guideCommonTopics(): Record<string, GuideTopic> {
  const panel: any = document.getElementById('actions-panel');
  const items: any[] = panel ? Array.from(panel.querySelectorAll('[role="menuitem"]')) : [];
  const said: Record<string, string> = {
    'copy-btn': 'copies the tickers of the rows the table shows, after the search and the filters.',
  };
  const lines = items.map(item => {
    const label = String(item.textContent || '').replace(/\s+/g, ' ').trim();
    const about = said[item.id] || String(item.getAttribute('data-about') || item.getAttribute('title') || '').trim(); // data-about: the tooltip of an item that is off right now
    return about ? `${label}: ${about}` : label;
  });
  return {
    filters: {
      id: 'filters',
      title: 'Column filters and types',
      body: [
        'The row of inputs under the headers filters each column. Filters of different columns add up (AND), the search applies on top, and Copy Tickers and the exports take the filtered rows. Filters: on or off shows or hides that row. The Clear Filters button above the table appears while something narrows it and empties these filters' + (document.getElementById('screener-panel') ? ', the search and, on All ETFs, the screener chips.' : ' and the search.'),
        'Inside one filter a space means AND (>10 <50: both hold) and a comma means OR (<10,>50: either holds), so a comma inside a filter is part of it. A leading ! means NOT, ? an empty value and !? a value that is there. Every type lists its examples one a line in the reference below and in the tooltip of its filter.',
        'The badge next to a header is the column type: ABC text, 123 number, % percentage, $ money, D date, DT date and time, T time. It is detected from the cells; a click cycles it, Shift+click goes back to the detected one. Filters and types are remembered in this browser.',
      ],
    },
    columns: {
      id: 'columns',
      title: 'Columns menu',
      body: [
        'Columns lists every column of the catalog table in table order, with a search and All, Clear, Toggle, Reset and Only. Use and Ticker are always shown.',
        'A hidden column only hides its cells: the sort, the filters, the exports and Copy Tickers still use it. The choice is remembered in this browser.',
      ],
    },
    sort: {
      id: 'sort',
      title: 'Sort and Sticky #',
      body: [
        'A click on a header sorts by that column, a second click turns the order around. The catalog starts sorted by Net Assets, largest first; a missing value is a dash, never a zero, and sorts last both ways.',
        'Sticky #: on numbers the rows by their rank in the sorted table before the column filters, so a filtered fund keeps its rank and the numbers keep gaps (1, 4, 7). Off, # counts the shown rows 1..N.',
      ],
    },
    actions: {
      id: 'actions',
      title: '☰ actions menu',
      body: [`☰ at the right end of the toolbar opens the actions: ${items.map(item => String(item.textContent || '').replace(/\s+/g, ' ').trim()).join(', ')}. Enter, Space or the down arrow opens it, the arrows move, Esc or a click outside closes it.`].concat(lines),
    },
    advice: {
      id: 'advice',
      title: 'Not investment advice',
      body: [
        'The numbers are copied or computed from public issuer pages, SEC filings and Yahoo Finance; they can be late, incomplete or wrong, and a dash means the value is not available. Nothing here says what to buy or sell: check the issuer\'s own page before you trade.',
      ],
    },
  };
}

let guideOpen = false;
let guideData: { topics: GuideTopic[]; groups: GuideGroup[] } = { topics: [], groups: [] };
let guideRootOverflow = '';

/** The column type badge as in the header (same classes), without its click. */
function guideBadgeHtml(type?: ColType): string {
  return type ? `<span class="type-badge guide-badge ${COL_TYPE_CLASSES[type]}" title="Column type: ${escapeHtml(COL_TYPE_NAMES[type])}">${COL_TYPE_LABELS[type]}</span>` : '';
}

/** The body for the search typed: the topics, then the reference groups with a count each, or "Nothing found". */
function renderGuide(): void {
  const body: any = document.getElementById('guide-body');
  const input: any = document.getElementById('guide-search');
  if (!body || !input) return;
  const shown = filterGuide(String(input.value || ''), guideData.topics, guideData.groups);
  const topicHtml = shown.topics.map(topic => `<section class="guide-topic" data-guide-topic="${escapeHtml(topic.id)}"><h3 class="guide-h3">${escapeHtml(topic.title)}</h3>${topic.body.map(line => `<p>${escapeHtml(line)}</p>`).join('')}</section>`).join('');
  const groupHtml = shown.groups.map(group => `<section class="guide-group" data-guide-group="${escapeHtml(group.id)}"><h3 class="guide-h3">${escapeHtml(group.title)}<span class="ui-badge">${group.items.length}</span></h3>${group.items.map(item => `<div class="guide-item" data-guide-metric data-guide-name="${escapeHtml(item.name)}"><div class="guide-name">${guideBadgeHtml(item.type)}<span>${escapeHtml(item.name)}</span></div>${item.about ? `<p>${escapeHtml(item.about)}</p>` : ''}</div>`).join('')}</section>`).join('');
  body.innerHTML = topicHtml || groupHtml
    ? `${topicHtml ? `<h2 class="ui-label guide-h2">How it works</h2>${topicHtml}` : ''}${groupHtml ? `<h2 class="ui-label guide-h2">Column reference</h2>${groupHtml}` : ''}`
    : '<p class="ui-hint" data-guide-empty>Nothing found</p>';
}

/** Open: the topics and the reference read now (the table may have changed), a fresh search, the focus in it; close: the focus back on 📖. */
function setGuideOpen(open: boolean): void {
  const panel: any = document.getElementById('guide-panel');
  const button: any = document.getElementById('guide-btn');
  const input: any = document.getElementById('guide-search');
  const body: any = document.getElementById('guide-body');
  if (!panel || !button || !input || !body || open === guideOpen) return;
  guideOpen = open;
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  if (open) {
    guideRootOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    guideData = { topics: guideTopics(), groups: guideReference() };
    input.value = '';
    renderGuide();
    body.scrollTop = 0;
    input.focus();
  } else {
    document.documentElement.style.overflow = guideRootOverflow;
    button.focus();
  }
}

function setupGuide(): void {
  const panel: any = document.getElementById('guide-panel');
  const button: any = document.getElementById('guide-btn');
  const input: any = document.getElementById('guide-search');
  const close: any = document.getElementById('guide-close');
  if (!panel || !button || !input || !close) return;
  button.addEventListener('click', () => setGuideOpen(!guideOpen));
  close.addEventListener('click', () => setGuideOpen(false));
  // a press on the dim page around the window closes it
  panel.addEventListener('click', (event: any) => { if (event.target === panel) setGuideOpen(false); });
  input.addEventListener('input', renderGuide);
  document.addEventListener('keydown', (event: any) => {
    if (!guideOpen) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setGuideOpen(false); return; }
    if (event.key !== 'Tab') return;
    // Tab stays inside the window: the search field and ✕
    const stops: any[] = Array.from(panel.querySelectorAll('input, button, a[href]'));
    const at = stops.indexOf(document.activeElement);
    const next = at < 0 ? 0 : (at + (event.shiftKey ? stops.length - 1 : 1)) % stops.length;
    event.preventDefault();
    if (stops[next]) stops[next].focus();
  }, true);
}

// ---- ui-std guide, the app part of the ETFs hub (ui-std/guide-hub.tsx): what this page has, read from its own definitions ----

/** The type of a column of the Watchlist or a detail tab, when that table was shown in this visit (the header badge reads the same cache). */
function guideGridType(scope: string, label: string): ColType | undefined {
  const scopes = scope ? [scope] : Object.keys(gridTypeCache).filter(key => key !== 'watchlist');
  for (let s = 0; s < scopes.length; s++) {
    const cache = gridTypeCache[scopes[s]];
    if (!cache) continue;
    const at = cache.keys.indexOf(label);
    if (at >= 0) return cache.types[at];
  }
  return undefined;
}

/** The reference: the catalog columns (CATALOG_COLUMNS, the header, the filter row and the Columns menu read them), the Watchlist columns, the detail tab tooltips, the filter grammar. */
function guideReference(): GuideGroup[] {
  const lead: GuideItem[] = ['#', 'Use'].map(label => ({ name: label, about: guideTip(label) }));
  const groups: GuideGroup[] = [
    { id: 'catalog', title: 'ETF catalog (all brands)', items: lead.concat(CATALOG_COLUMNS.map(col => ({ name: col.label, about: guideTip(col.label), type: store ? catalogColumnType(col) : undefined }))) },
    { id: 'watchlist', title: 'Watchlist', items: WATCHLIST_COLS.map(col => ({ name: col.label, about: guideTip(col.label), type: guideGridType('watchlist', col.fkey) })) },
  ];
  const other = guideOtherTips(groups, label => guideGridType('', label));
  if (other.length) groups.push({ id: 'detail', title: `Detail tabs (${DETAIL_TABS.map(tab => tab.label).join(', ')}), when a fund's files have the column`, items: other });
  groups.push(guideGrammarGroup());
  return groups;
}

/** "How it works" in the order a newcomer meets the page; a topic shows only when the page has the feature. */
function guideTopics(): GuideTopic[] {
  const common = guideCommonTopics();
  const loaded = brandStatus.filter(status => status === 'ok' || status === 'cached').length;
  const stamps = brandGeneratedAt.filter(Boolean).map(stamp => Date.parse(String(stamp))).filter(ms => Number.isFinite(ms)).sort((a, b) => a - b);
  const when = (ms: number) => new Date(ms).toLocaleString();
  // the label of the stale control as the page shows it (Stale > since the switch, owner 2026-12-06: the toolbar stays one row at 1500)
  const staleNode = document.querySelector('#stale-control .dd-label');
  const stale = staleNode && staleNode.textContent ? staleNode.textContent.replace(/\s*>\s*$/, '').trim() : 'Hide stale';
  const topics: GuideTopic[] = [
    {
      id: 'what',
      title: 'What this page shows',
      body: [
        `The ETFs of all ${BRANDS.length} brands in one table: ${(store ? store.n : 0).toLocaleString('en-US')} funds, one row each, with costs, yields, returns, the 52-week range, scores and holdings counts.`,
        'Tick funds of any brands to merge their holdings in the Watchlist or open a fund\'s own tabs. Each brand also has its own page with the same table.',
      ],
    },
    {
      id: 'search',
      title: 'Search',
      body: [
        'Words in the search box must all appear in the ticker, name, brand, category, returns basis or exchange of a fund, in any order and case, inside words too: dividend growth finds the funds that have both words anywhere in these fields.',
        'field:value looks in one field only: ticker:, name:, brand:, category:, basis: and exchange: (also symbol:, fund:, issuer:, cat:, type: and source:). Quotes keep words together, as in category:"fixed income", and fields mix with plain words, as in brand:schwab dividend. An unknown prefix is searched as a plain word.',
      ].concat(document.getElementById('search-hint') ? [
        'Click the empty search box, or press / anywhere on the page outside a field, and a hint opens under it: what the search looks in, the field names and five examples. A click on an example, or the down arrow and Enter, puts it into the box and runs it; Esc, Tab, a click elsewhere or the first typed letter closes the hint.',
      ] : []).concat([
        'Typing a brand or a category name suggests it (Brand VanEck, Category Fixed Income): Enter adds it to the Brands or Categories choice, Shift+Enter shows only it. ✕ clears the search and keeps the cursor in the box.',
        'Every tab keeps its own search; on the Watchlist and the detail tabs it looks in the cells of their rows. Numbers and ranges go into the filter row under the headers: see Column filters and types.',
      ]),
    },
    {
      id: 'brands',
      title: `All ETFs, Brands, Categories and ${stale}`,
      body: [
        'All ETFs shows every fund of the chosen brands except the blacklist; ' + ((document.getElementById('select-all-toggle') || document.body).getAttribute('role') === 'switch'
          ? 'its switch selects or deselects all of them, with the knob in the middle while only some are selected.'
          : 'its checkbox selects or deselects all of them.'),
        'Brands and Categories are multi-selects with a search, All, Clear, Toggle, Reset and Only on each row. Categories are the issuers\' own groups, so they differ between brands. The choices are remembered in this browser.',
        `${stale} > N d hides the funds whose returns are older than N days or have no known date (off by default, 45 days).`,
      ],
    },
  ];
  if (document.getElementById('screener-toggle-btn')) {
    topics.push({
      id: 'screener',
      title: '🔍 Screener and scores',
      body: [
        '🔍 next to ☰ shows the screener: presets as chips with the number of funds that pass, All of or Any of, ¬ to exclude a preset, ▾ to open its conditions with the funnel. The table then keeps only the funds that pass; the search, the dropdowns and the column filters apply on top. Own presets can be saved, exported and imported.',
        'Entry Score and Dividend Score (0 to 100, a percentile inside the fund category over all brands, higher is better) and Why come from the Stocks scoring and are computed in this browser on every load.',
      ],
    });
  }
  return topics.concat([
    common.filters,
    common.columns,
    common.sort,
    common.actions,
    {
      id: 'selected',
      title: 'Selected funds and their tabs',
      body: [
        `Tick Use on a row to select a fund; funds of different brands mix freely and the selection is remembered. The first panel then shows Watchlist and the tabs of the active fund: ${DETAIL_TABS.map(tab => tab.label).join(', ')}, loaded from the fund's own brand.`,
        'Watchlist merges the holdings of every selected fund by security (CUSIP, ISIN, FIGI or SEDOL, else ticker and name, never by ticker alone): # ETFs counts the funds that hold it, Weight Sum adds their weights, Max Weight is the largest one. When holdings of a fund did not load, the first row names the fund and Retry loads it again.',
        'The count chip on the right says how many funds the table shows. On wide screens the line next to the title names the selected funds.',
      ],
    },
    {
      id: 'data',
      title: 'Where the data comes from and how fresh it is',
      body: [
        `The hub has no data of its own: it reads the published feed (api/<feed>/index.json and per-fund files) of each brand repository, ${loaded} of ${BRANDS.length} loaded now. A brand that fails gets a warning chip, everything else keeps working.`,
        `${stamps.length ? `The loaded feeds were generated between ${when(stamps[0])} and ${when(stamps[stamps.length - 1])} (your time). ` : ''}Each brand's data workflow refreshes its feed several times every workday at its own minutes (New York time, listed in that brand's Guide), so the brands sharing a source never all ask it at once; a copy kept in this browser (IndexedDB) paints the first view and is checked against the feed on every load.`,
        'Return As Of is the date a fund\'s returns are calculated as of, As Of the date of its NAV and net assets; Source says whether the returns are the issuer\'s official NAV returns or derived from price history.',
        `A brand whose feed is older than ${STALE_FEED_DAYS} days gets a badge with its age in the Brands list and is counted as outdated in the chip next to the title: its updates stopped, the page shows the last published data.`,
      ],
    },
    {
      id: 'theme',
      title: 'Theme and what this browser keeps',
      body: [
        'The theme button is the last one of the top panel. It has three modes and a click moves to the next: Light, then Dark, then Auto, then Light again.',
        'Light and Dark stay as you chose them. Auto follows the system setting of your device or browser and changes live, without a reload, when the system switches (for example at sunset); an A on the icon means Auto.',
        'The icon shows the theme in use now, ☀️ on a light page and 🌙 on a dark one; hover it to read the mode in words. The choice is kept per app in this browser: each app remembers its own, and before the first click the page starts in Auto.',
        'The theme, the selection, the searches, the sort, the filters, the columns, the brand and category choices, the screener choices and the blacklist are kept in this browser (localStorage keys starting with etf-hub- and etfs-); the brand feeds are cached in IndexedDB. ☰ Clear resets the choices, the theme is kept.',
      ],
    },
    common.advice,
  ]);
}

setupGuide();
// ---- ui-std guide: end ----

// ---- ui-std search hint: start (ui-std search-hint-block.tsx and the app part, ported by search-hint.ts) ----
// =========================================================================
// ui-std search hint (owner 2026-12-05: "do that in the way, that all our repos will be doing stuff similarly which are using the same
// solution template"; design .claude/reports/2026-12-05-search-hint-design.md): the empty search says only `Search <things>...`, and the
// manual is a hint panel under it that opens when the empty field gets the focus on a catalog tab (click, Tab or the `/` key): what the
// search looks in, examples that run when chosen, the field names (hub, Stocks) and a row that opens the 📖 Guide. Shared block
// .claude/tools/etfs/ui-std/search-hint-block.tsx, ported by search-hint.ts; the app part right below it (search-hint-brand.tsx,
// search-hint-hub.tsx or search-hint-stocks.tsx) says what this app searches: SEARCH_THINGS, searchHintContent(), openSearchGuide()
// =========================================================================

type SearchExample = { q: string; note: string };
type SearchHintContent = { sentence: string; examples: SearchExample[]; fields: string[]; more: string };

// ---- search hint: pure (ui-std/search-hint.test.ts cuts this part out and runs it) ----

/** The placeholder: `Search <things>...` on a catalog tab (tab ''), else `Search <tab label>...`. */
function searchPlaceholder(things: string, tab: string): string {
  return tab ? `Search ${tab}...` : `Search ${things}...`;
}

/** The accessible name of the field: the placeholder without its trailing dots. */
function searchLabel(placeholder: string): string {
  return String(placeholder || '').replace(/(\.\.\.|…)\s*$/, '').trim();
}

/** The placeholder text is whole inside the field: text <= field - left padding - right padding - 2 px of borders. */
function placeholderFits(textPx: number, fieldPx: number, padLeftPx: number, padRightPx: number): boolean {
  return textPx <= fieldPx - padLeftPx - padRightPx - 2;
}

/** Width of the hint and suggestion panels: never narrower than the field, else the room to the toolbar's right edge, at most maxPx. */
function searchPanelWidth(fieldPx: number, barInnerPx: number, maxPx: number): number {
  return Math.max(fieldPx, Math.min(barInnerPx, maxPx));
}

/** The hint panel shows while the field is empty, focused and on a catalog tab. */
function hintShown(value: string, catalogTab: boolean, focused: boolean): boolean {
  return value === '' && catalogTab && focused;
}

/** The next active option for a key (ArrowDown and ArrowUp wrap, Home, End); -1 means none. */
function hintMove(active: number, count: number, key: string): number {
  if (count <= 0) return -1;
  if (key === 'ArrowDown') return active < 0 || active >= count - 1 ? 0 : active + 1;
  if (key === 'ArrowUp') return active <= 0 ? count - 1 : active - 1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return active;
}

// ---- search hint: end of pure ----

// an app with translations replaces these (Stocks: text => L(text)); the English text is the key
let searchHintWords: (text: string) => string = text => text;
let searchHintPlaceholder: (things: string, tab: string) => string = searchPlaceholder;
const searchHintState = { open: false, active: -1, catalog: true, timer: 0 };
const SEARCH_HINT_GUIDE = '📖 Guide: search, column filters and types';
const SEARCH_HINT_FOOT = '↑ ↓ choose, Enter fills the search, Esc closes, / jumps to the search';

function searchHintInput(): any {
  return document.getElementById('search-input');
}

/** The screen reader description of the field (#search-help): the sentence of the panel, the fields, the arrow key. */
function searchHelpText(): string {
  if (!searchHintState.catalog) return searchHintWords('Keeps the rows of this tab that contain the typed text');
  const content = searchHintContent();
  const fields = content.fields.length ? ` ${searchHintWords('Fields')}: ${content.fields.join(' ')}.` : '';
  return `${content.sentence}.${fields} ${searchHintWords('Press the down arrow for examples')}`;
}

/** Placeholder and accessible name for the active tab (tab '' = a catalog tab); off the catalog the hint closes. */
function syncSearchPlaceholder(tab: string): void {
  const input = searchHintInput();
  if (!input) return;
  const text = searchHintPlaceholder(SEARCH_THINGS, tab);
  input.placeholder = text;
  input.setAttribute('aria-label', searchLabel(text));
  searchHintState.catalog = !tab;
  const help = document.getElementById('search-help');
  if (help) help.textContent = searchHelpText();
  if (searchHintState.open && !searchHintState.catalog) setSearchHintOpen(false);
  else if (searchHintState.open) renderSearchHint();
}

/** Sets panel.style.width by searchPanelWidth: the field, the room from the field's left edge to the toolbar's inner right edge, 26rem. */
function sizeSearchPanel(panel: any): void {
  const input = searchHintInput();
  if (!input || !panel) return;
  const field = input.getBoundingClientRect();
  let room = field.width;
  const bar: any = input.closest ? input.closest('.am-bar') : null;
  if (bar) {
    const box = bar.getBoundingClientRect();
    const style = getComputedStyle(bar);
    room = box.right - (parseFloat(style.borderRightWidth) || 0) - (parseFloat(style.paddingRight) || 0) - field.left;
  }
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  panel.style.width = `${Math.round(searchPanelWidth(field.width, room, 26 * rem) * 100) / 100}px`;
}

function searchHintCount(): number {
  return searchHintContent().examples.length + 1;
}

/** The active option: class, aria-selected and aria-activedescendant. */
function paintSearchHintActive(): void {
  const input = searchHintInput();
  const panel: any = document.getElementById('search-hint');
  if (!input || !panel) return;
  const rows: any[] = Array.prototype.slice.call(panel.querySelectorAll('[role="option"]'));
  rows.forEach((row, i) => {
    const on = i === searchHintState.active;
    row.classList.toggle('is-active', on);
    row.setAttribute('aria-selected', String(on));
  });
  const active = rows[searchHintState.active];
  if (active) {
    input.setAttribute('aria-activedescendant', active.id);
    if (active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  } else input.removeAttribute('aria-activedescendant');
}

/** The panel: the sentence, the fields line, the listbox (the examples and the Guide row), the more line, the keyboard footer. */
function renderSearchHint(): void {
  const panel: any = document.getElementById('search-hint');
  if (!panel) return;
  const content = searchHintContent();
  const options = content.examples.map((example, i) => `<div class="dd-opt sh-opt" role="option" id="sh-o${i}" data-sh="${i}" aria-selected="false"><span class="sh-q">${escapeHtml(example.q)}</span><span class="sh-note">${escapeHtml(example.note)}</span></div>`).join('')
    + `<div class="dd-opt sh-opt sh-guide" role="option" id="sh-o${content.examples.length}" data-sh="${content.examples.length}" aria-selected="false"><span class="sh-note sh-left">${escapeHtml(searchHintWords(SEARCH_HINT_GUIDE))}</span></div>`;
  const fields = content.fields.length
    ? `<p class="sh-text">${escapeHtml(searchHintWords('Fields'))}: ${content.fields.map(field => `<span class="sh-field">${escapeHtml(field)}</span>`).join(' ')}</p>`
    : '';
  panel.innerHTML = `<p class="sh-text">${escapeHtml(content.sentence)}</p>${fields}`
    + `<div id="search-hint-list" role="listbox" aria-label="${escapeHtml(searchHintWords('Search examples'))}">${options}</div>`
    + `${content.more ? `<p class="sh-text">${escapeHtml(content.more)}</p>` : ''}<p class="sh-foot">${escapeHtml(searchHintWords(SEARCH_HINT_FOOT))}</p>`;
  paintSearchHintActive();
}

function setSearchHintOpen(open: boolean): void {
  const input = searchHintInput();
  const panel: any = document.getElementById('search-hint');
  if (!input || !panel) return;
  if (open) {
    if (searchHintState.open) { sizeSearchPanel(panel); return; }
    searchHintState.open = true;
    searchHintState.active = -1;
    renderSearchHint();
    panel.hidden = false;
    panel.classList.add('is-open');
    sizeSearchPanel(panel);
    input.setAttribute('aria-controls', 'search-hint-list');
    input.setAttribute('aria-expanded', 'true');
    input.removeAttribute('aria-activedescendant');
    return;
  }
  if (!searchHintState.open) return;
  searchHintState.open = false;
  searchHintState.active = -1;
  panel.hidden = true;
  panel.classList.remove('is-open');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', document.getElementById('search-suggest') ? 'search-suggest' : 'search-hint-list');
  input.removeAttribute('aria-activedescendant');
}

/** Opens or closes the panel for the state of the field now. */
function syncSearchHint(): void {
  const input = searchHintInput();
  if (!input) return;
  setSearchHintOpen(hintShown(String(input.value), searchHintState.catalog, document.activeElement === input && !input.disabled));
}

// after the other listeners of the same event: the hub's and Stocks' suggestions close themselves (aria-expanded false) on focus and input
function scheduleSearchHint(): void {
  window.clearTimeout(searchHintState.timer);
  searchHintState.timer = window.setTimeout(syncSearchHint, 0);
}

/** An example goes into the field and runs like typed text; the last row opens the Guide. */
function chooseSearchHint(index: number): void {
  const input = searchHintInput();
  const content = searchHintContent();
  if (!input || index < 0 || index > content.examples.length) return;
  setSearchHintOpen(false);
  if (index === content.examples.length) { openSearchGuide(); return; }
  input.value = content.examples[index].q;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.focus();
}

/** A dialog or modal is open: `/` then stays with it. */
function searchHintDialogOpen(): boolean {
  const dialogs: any[] = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"], [aria-modal="true"], dialog[open]'));
  return dialogs.some(dialog => !dialog.hidden && !dialog.closest('[hidden]') && dialog.getClientRects().length > 0);
}

function setupSearchHint(): void {
  const input = searchHintInput();
  const panel: any = document.getElementById('search-hint');
  if (!input || !panel) return;
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', document.getElementById('search-suggest') ? 'search-suggest' : 'search-hint-list');
  input.removeAttribute('title');
  const help = document.getElementById('search-help');
  if (help) help.textContent = searchHelpText();
  input.addEventListener('focus', scheduleSearchHint);
  input.addEventListener('click', scheduleSearchHint);
  input.addEventListener('input', scheduleSearchHint);
  input.addEventListener('blur', () => setSearchHintOpen(false));
  input.addEventListener('keydown', (event: any) => {
    if (!searchHintState.open) {
      // the description promises it: the down arrow on the empty field opens the examples with the first one active
      if (event.key === 'ArrowDown' && hintShown(String(input.value), searchHintState.catalog, true) && !input.disabled) {
        event.preventDefault();
        setSearchHintOpen(true);
        searchHintState.active = 0;
        paintSearchHintActive();
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      searchHintState.active = hintMove(searchHintState.active, searchHintCount(), event.key);
      paintSearchHintActive();
    } else if (event.key === 'Enter' && searchHintState.active >= 0) {
      event.preventDefault();
      chooseSearchHint(searchHintState.active);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setSearchHintOpen(false);
    } else if (event.key === 'Tab') setSearchHintOpen(false);
  });
  panel.addEventListener('mousedown', (event: any) => event.preventDefault()); // the focus stays in the field
  panel.addEventListener('pointermove', (event: any) => {
    const row = event.target && event.target.closest ? event.target.closest('[data-sh]') : null;
    if (row && Number(row.getAttribute('data-sh')) !== searchHintState.active) { searchHintState.active = Number(row.getAttribute('data-sh')); paintSearchHintActive(); }
  });
  panel.addEventListener('click', (event: any) => {
    const row = event.target && event.target.closest ? event.target.closest('[data-sh]') : null;
    if (row) chooseSearchHint(Number(row.getAttribute('data-sh')));
  });
  window.addEventListener('resize', () => { if (searchHintState.open) sizeSearchPanel(panel); });
  // `/` anywhere outside a field or an open dialog jumps to the search (inside a column filter it stays a character: /regex/)
  document.addEventListener('keydown', (event: any) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    const target: any = event.target;
    const tag = target && target.tagName ? String(target.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || (target && target.isContentEditable)) return;
    if (input.disabled || searchHintDialogOpen()) return;
    event.preventDefault();
    input.focus();
    scheduleSearchHint();
  });
}

// ---- ui-std search hint, the app part of the ETFs hub (ui-std/search-hint-hub.tsx): what the hub searches, its field:value grammar ----

const SEARCH_THINGS = 'ETFs';

function searchHintContent(): SearchHintContent {
  return {
    sentence: 'Looks in ticker, name, brand, category, returns basis and exchange. Every word must match, in any order',
    examples: [
      { q: 'schd', note: 'a ticker' },
      { q: 'dividend growth', note: 'both words, any order' },
      { q: 'brand:vaneck', note: 'one field only' },
      { q: 'category:"fixed income"', note: 'quotes keep words together' },
      { q: 'brand:schwab dividend', note: 'a field and a word' },
    ],
    fields: ['ticker:', 'name:', 'brand:', 'category:', 'basis:', 'exchange:'],
    more: 'Numbers and ranges: the filter row under the headers',
  };
}

/** The Guide row of the hint: the 📖 Guide with `search` in its search box. */
function openSearchGuide(): void {
  setGuideOpen(true);
  const input: any = document.getElementById('guide-search');
  if (input) { input.value = 'search'; renderGuide(); }
}

setupSearchHint();
// ---- ui-std search hint: end ----

// ---- ui-std scroll-fade: start (ui-std scroll-fade-block.tsx, ported by scroll-fade.ts) ----
// Content fades out where it scrolls under a still edge: the table under its head and above the bottom, the lists of the dropdowns, the bodies of the windows
// (pattern scroll-edge-fade, owner 2026-12-25). CSS: scroll-fade.css. Never edit it in one repo

const SCROLL_FADE_BOXES = '#table-scroll, .ui-modal-body, .guide-body, .scr-table-wrap, .dd-list';

/** Which edges of a box hide something: a scroll lands on whole pixels, so a rest of a pixel is the end. */
function scrollFadeEdges(top: number, view: number, full: number): { under: boolean; more: boolean } {
  return { under: top > 1, more: full - view - top > 1 };
}

function setupScrollFade(): void {
  const mark = (box: any): void => {
    const { under, more } = scrollFadeEdges(box.scrollTop, box.clientHeight, box.scrollHeight);
    box.toggleAttribute('data-under', under);
    box.toggleAttribute('data-more', more);
  };
  // the head stuck in the box and its own scrollbars stay sharp
  const measure = (box: any): void => {
    const head: any = box.querySelector(':scope > table > thead');
    const style = getComputedStyle(box);
    const px = (value: string): number => parseFloat(value) || 0;
    box.style.setProperty('--stuck-head', `${head && getComputedStyle(head).position === 'sticky' ? head.offsetHeight : 0}px`);
    box.style.setProperty('--stuck-foot', `${Math.max(0, box.offsetHeight - box.clientHeight - px(style.borderTopWidth) - px(style.borderBottomWidth))}px`);
    box.style.setProperty('--bar-w', `${Math.max(0, box.offsetWidth - box.clientWidth - px(style.borderLeftWidth) - px(style.borderRightWidth))}px`);
    mark(box);
  };
  const sizes = new ResizeObserver(() => schedule());
  let waiting = false;
  const scan = (): void => {
    waiting = false;
    document.querySelectorAll(SCROLL_FADE_BOXES).forEach((box: any) => {
      if (!box.hasAttribute('data-scroll-fade')) {
        box.setAttribute('data-scroll-fade', '');
        sizes.observe(box);
        const table = box.querySelector(':scope > table');
        if (table) sizes.observe(table);
      }
      measure(box);
    });
  };
  const schedule = (): void => {
    if (waiting) return;
    waiting = true;
    requestAnimationFrame(scan);
  };
  // one listener for every box: a scroll does not bubble, but it is captured
  document.addEventListener('scroll', (event: any) => {
    if (event.target instanceof Element && event.target.hasAttribute('data-scroll-fade')) mark(event.target);
  }, { capture: true, passive: true });
  document.addEventListener('toggle', schedule, true); // a folded part of a window opens
  // rows that slide in make the box longer for a moment, and no size changes when they land
  document.addEventListener('animationend', schedule, true);
  document.addEventListener('transitionend', schedule, true);
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  schedule();
}

setupScrollFade();
// ---- ui-std scroll-fade: end ----

init();

// ---- header summary popover: hover, focus or click on the stock count opens it ----

(() => {
  const trigger = document.getElementById('ticker-count');
  const panel = document.getElementById('app-summary');
  if (!trigger || !panel) return;
  document.body.appendChild(panel); // top layer: the header's stacking context must not put it under later panels
  let pinned = false;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;
  const position = (): void => {
    const rect = trigger.getBoundingClientRect();
    panel.style.left = `${Math.max(16, Math.min(rect.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 16))}px`;
    panel.style.top = `${Math.max(16, Math.min(rect.bottom + 8, innerHeight - panel.offsetHeight - 16))}px`;
  };
  const show = (): void => {
    clearTimeout(closeTimer);
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    position();
  };
  const hide = (): void => {
    clearTimeout(closeTimer);
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  };
  const scheduleHide = (): void => {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      const focused = document.activeElement;
      if (!pinned && !trigger.matches(':hover') && !panel.matches(':hover') &&
          focused !== trigger && !panel.contains(focused)) hide();
    }, 150);
  };
  trigger.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') show(); });
  panel.addEventListener('pointerenter', () => clearTimeout(closeTimer));
  trigger.addEventListener('pointerleave', scheduleHide);
  panel.addEventListener('pointerleave', scheduleHide);
  trigger.addEventListener('focus', show);
  panel.addEventListener('focusin', show);
  trigger.addEventListener('blur', scheduleHide);
  panel.addEventListener('focusout', scheduleHide);
  trigger.addEventListener('click', () => { pinned = !pinned; if (pinned) show(); else hide(); });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    pinned = false;
    if (panel.contains(document.activeElement)) trigger.focus();
    hide();
  });
  document.addEventListener('pointerdown', event => {
    const target = event.target as Node;
    if (!trigger.contains(target) && !panel.contains(target)) { pinned = false; hide(); }
  });
  addEventListener('resize', () => { if (!panel.hidden) position(); });
  addEventListener('scroll', () => { if (!panel.hidden) position(); }, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (!panel.hidden) position(); }).observe(panel);
})();

// ---- browser test hooks: the module scope hides these from the page, the shared UI tests (ETFs/.claude/tools/ui-std) reach them through window ----

Object.assign(window, { screener, applyClear, scoredUniverse, scoringWhy, BRANDS, CATALOG_COLUMNS, COLUMN_TYPES_KEY, activateFund, afterSelectionChange, catalogCellText, catalogColumnType, catalogIds, copyText, currentExportRows, downloadText, filterExpressionFor, fundMetaCache, getDedupedWatchlistRows, getVisibleWatchlistRows, gridTypeCache, isHoldingsLoading, keyTicker, menuColumns, persistColumnFilters, persistViewFilters, render, setCatalogColumnStyle, sheetKey, sheetState, state });
Object.defineProperty(window, 'blacklistVersion', { get: () => blacklistVersion, set: value => { blacklistVersion = value; } });
Object.defineProperty(window, 'store', { get: () => store, set: value => { store = value; } });
