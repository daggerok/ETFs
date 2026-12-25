/// <reference lib="esnext" />
// ETF buy criteria of the hub (plan buy-scorecards-f7ee2b56, sections 4 and 6.2): the pure part shared by src/main.tsx (the rows of
// the table) and scripts/criteria-etfs.ts (dist/api/criteria/etfs.json). No DOM, no fs. The levels, texts and icons live in the
// Stocks core (scoreEtf, ETF_DEFS); this file only turns a brand feed fund into its input and its result into a row.
import { classifyEtf, type EtfClasses } from 'stocks/src/core/screener/rows';
import {
  BUY_CONFIG, buyRankOf, ETF_DEFS, ETF_GROUPS, redFlagsOf, scoreEtf, STOP_ICONS, STOP_TITLES, type EtfInput, type Result,
} from 'stocks/src/core/scoring/buy-criteria';
import {
  CRITERIA_SCHEMA_VERSION, CRITERIA_VERSION, criteriaText, type CriteriaDef, type CriteriaRow, type CriteriaSnapshot,
} from 'stocks/src/core/scoring/buy-snapshot';

/** Budget of dist/api/criteria/etfs.json (plan 6.2): the build fails above it */
export const ETF_CRITERIA_MAX_BYTES = 2 * 1024 * 1024;
/** From this share of the budget on the build prints a warning, so the limit is raised before a deploy fails */
export const ETF_CRITERIA_WARN_SHARE = 0.9;

/** The warning about a file close to its budget, or null below the warning share */
export const etfCriteriaBudgetWarning = (bytes: number, max: number = ETF_CRITERIA_MAX_BYTES): string | null => (bytes < max * ETF_CRITERIA_WARN_SHARE
  ? null
  : `etfs.json is ${bytes} bytes, ${(100 * bytes / max).toFixed(1)}% of its budget of ${max}: the build fails above the budget`);

export type Fund = Record<string, unknown>;
export type MethodMap = Record<string, { class: string; status: string; source: string }>;
export type TaxMap = Record<string, { taxForm: '1099' | 'k1' | 'unknown'; status: string; source: string }>;
export type EtfMaps = { method: MethodMap; tax: TaxMap };

/** A fund that no longer trades under this ticker (liquidated, delisted or moved to another issuer): it keeps its last data, takes no score and passes no screen */
export const isClosedFund = (fund: Fund): boolean => fund.status === 'closed' || fund.status === 'delisted';

const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');
const ticker = (v: unknown): string => String(v ?? '').trim().toUpperCase().replace(/\./g, '-');

/**
 * The input of scoreEtf for one fund of a brand feed. A map entry scores only when its status is `verified` (plan E1: the maps are
 * drafts until checked against the issuer); a draft class gives "no data" in eMethod and a draft tax form "tax form unverified".
 * `allowDrafts` is for comparing with the phase 0 report, which scored drafts
 */
export function etfInput(fund: Fund, classes: EtfClasses | null, maps: EtfMaps, allowDrafts = false): EtfInput {
  const t = ticker(fund.ticker);
  const metrics = (fund.metrics && typeof fund.metrics === 'object' ? fund.metrics : {}) as Record<string, unknown>;
  const cl = classes ? classifyEtf(classes, t, text(fund.name), text(fund.category)) : null;
  const m = maps.method[t], x = maps.tax[t];
  const methodOk = !!m && (allowDrafts || m.status === 'verified');
  const taxOk = !!x && (allowDrafts || x.status === 'verified');
  return {
    ticker: t, name: text(fund.name), category: text(fund.category), terValue: num(fund.terValue), metrics,
    methodClass: methodOk ? m.class : null, taxForm: taxOk ? x.taxForm : 'unknown', taxVerified: taxOk,
    qualifiedDividendPct: cl ? cl.qualifiedDividendPct : null, qualifiedBasis: cl ? cl.qualifiedDividendBasis : null,
  };
}

export const scoreFund = (fund: Fund, classes: EtfClasses | null, maps: EtfMaps, allowDrafts = false): Result => scoreEtf(etfInput(fund, classes, maps, allowDrafts), BUY_CONFIG);

/** The integers by criterion id (null = no data or not applicable) and the number of active stops: what a screener row carries */
export function etfMetrics(r: Result): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  r.criteria.forEach((j) => { out[j.id] = j.score; });
  r.groups.forEach((g) => { out[`${g.id}Sum`] = g.sum; });
  out.buyStops = r.stops.length;
  return out;
}

// ---- the published file ----
const HEADER_FIELDS = ['ticker', 'name', 'brand', 'category', 'price', 'aum', 'terValue', 'dividendYield', 'range52w'];
const ids = (list: Array<{ id: string }>): string[] => list.map((d) => d.id);
/** The raw values the criteria read, once each, in definition order; `terValue`, the class and the tax form are not metrics of the feed */
const RAW_FIELDS = Array.from(new Set(ETF_DEFS.flatMap((d) => d.reads))).filter((id) => HEADER_FIELDS.indexOf(id) < 0);
const DERIVED_FIELDS = ['trCagr', 'trHorizon', 'yearsToDouble', 'priceCagr', 'priceHorizon', 'drawdown', 'ddHorizon'];
/** The order of a row of etfs.json (plan 6.2, the ETF groups) */
export const ETF_CRITERIA_FIELDS: string[] = [
  ...HEADER_FIELDS, ...RAW_FIELDS, ...DERIVED_FIELDS, ...ids(ETF_DEFS),
  ...ETF_GROUPS.flatMap((g) => [`${g}Sum`, `${g}Judged`]), 'redFlagCount', 'redFlags', 'tags', 'stops', 'rank',
];
const ETF_STOP_IDS = ['stopK1', 'stopNavErosion'];

/** "(+2..-2), else -3" of a levels text -> [-3, 2]; a criterion without levels text (a map, a count of wins) gets -3..+3 */
export function rangeOfLevels(levels: string): [number, number] {
  const m = /\(\+?(-?\d+)\.\.(-?\d+)\), else (-?\d+)/.exec(levels);
  if (!m) return [-3, 3];
  const first = Number(m[1]), last = Number(m[2]), rest = Number(m[3]);
  return [Math.min(rest, last), first];
}

const short = (v: number): number => (Math.abs(v) < 10 ? Math.round(v * 1e4) / 1e4 : Math.abs(v) < 1e6 ? Math.round(v * 100) / 100 : Math.round(v));
const raw = (v: unknown): number | string | boolean | null => (typeof v === 'number' ? (isFinite(v) ? short(v) : null) : typeof v === 'string' || typeof v === 'boolean' ? v : null);

export type FeedFund = { repo: string; fund: Fund };
export type EtfSnapshotOptions = { priceAsOf?: string | null; allowDrafts?: boolean };

/** One row per open fund (isClosedFund rows are left out), the first brand of a ticker wins; every row has as many cells as `fields`. `now` is the feed clock, the same feeds give the same text */
export function buildEtfCriteria(funds: readonly FeedFund[], classes: EtfClasses | null, maps: EtfMaps, now: string, options: EtfSnapshotOptions = {}): CriteriaSnapshot {
  const rows: CriteriaRow[] = [];
  const seen = new Set<string>();
  funds.forEach(({ repo, fund }) => {
    const t = ticker(fund.ticker);
    if (!t || seen.has(t) || isClosedFund(fund)) return;
    seen.add(t);
    const input = etfInput(fund, classes, maps, options.allowDrafts === true);
    const r = scoreEtf(input, BUY_CONFIG);
    const m = input.metrics;
    const score = (id: string): number | null => { const j = r.criteria.filter((c) => c.id === id)[0]; return j ? j.score : null; };
    const header: Record<string, unknown> = {
      ticker: t, name: input.name || null, brand: repo, category: input.category || null, price: num(fund.closePriceValue), aum: num(fund.aumValue),
      terValue: input.terValue, dividendYield: num(m.dividendYield), range52w: num(m.range52w),
    };
    const inputs: Record<string, unknown> = { methodClass: input.methodClass, taxForm: input.taxForm, qualifiedDividendPct: input.qualifiedDividendPct };
    const flags = redFlagsOf(r);
    rows.push([
      ...HEADER_FIELDS.map((id) => (typeof header[id] === 'number' ? raw(header[id]) : header[id] ?? null)),
      ...RAW_FIELDS.map((id) => raw(id in inputs ? inputs[id] : m[id])),
      ...DERIVED_FIELDS.map((id) => { const v = r.derived[id]; return v === undefined || v === null ? null : short(v); }),
      ...ETF_DEFS.map((d) => score(d.id)),
      ...r.groups.flatMap((g) => [g.sum, g.judged]),
      flags.length, flags.map((j) => j.id), r.tags, r.stops.map((s) => s.id), buyRankOf(r),
    ]);
  });
  const defs: CriteriaDef[] = ETF_DEFS.map((d) => ({
    icon: d.icon ?? '', id: d.id, group: d.group, reads: d.reads.slice(), range: rangeOfLevels(d.levels ?? ''), name: d.name, tip: d.tip, levels: d.levels ?? '', substitute: d.substitute === true,
  }));
  return {
    schemaVersion: CRITERIA_SCHEMA_VERSION, criteriaVersion: CRITERIA_VERSION, generatedAt: now, asOf: { feed: now, price: options.priceAsOf ?? null },
    defs, stops: ETF_STOP_IDS.map((id) => ({ id, icon: STOP_ICONS[id] ?? '', title: STOP_TITLES[id] })), presets: [], fields: ETF_CRITERIA_FIELDS.slice(), rows,
  };
}

/** The file text, one row a line; throws above ETF_CRITERIA_MAX_BYTES */
export const etfCriteriaText = (s: CriteriaSnapshot): string => criteriaText(s, ETF_CRITERIA_MAX_BYTES);
