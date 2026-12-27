#!/usr/bin/env bun
/// <reference types="node" />
/// <reference types="bun" />
// ETF buy criteria of every fund of the 29 brand feeds -> dist/api/criteria/etfs.json (plan buy-scorecards-f7ee2b56, section 6.2),
// published at https://daggerok.github.io/ETFs/api/criteria/etfs.json with every hub deploy. Runs after the build (package.json
// postbuild) like scripts/feed-index.ts and reads the brand feeds the same way, from their Pages: api/<slug>/index.json of every brand
// of src/brands.json. The rows come from src/etf-criteria.ts (the Stocks core scoreEtf); the ETF maps and classes are the files of the
// pinned stocks package. A failed read is repeated (scripts/fetch-feed.ts); a brand whose feed
// still could not be read is left out (listed in the log), closed funds are left out too; when no feed could be read nothing is
// written. A file above the 2 MB budget fails the build, from 90% of it the build prints a warning.
// The same run writes api/criteria/etf-profile.json: the strategy badges of the labelled funds (label file, tax map and qualified
// dividend values of the pinned stocks package, buildEtfProfiles)
// `--local <dir>` reads <dir>/<repo>/api/<slug>/index.json instead (the workspace investments folder), for checks without the network
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { etfClasses } from 'stocks/src/core/screener/rows';
import { buildEtfProfiles, etfProfilesText, type EtfProfileFile } from 'stocks/src/core/scoring/buy-etf-profile';
import { buildEtfCriteria, etfCriteriaBudgetWarning, etfCriteriaText, type EtfMaps, type FeedFund } from '../src/etf-criteria';
import { fetchFeed } from './fetch-feed';

const NAME = /^[A-Za-z0-9._-]+$/;
const ROOT = join(__dirname, '..');
const SCREENER = join(ROOT, 'node_modules', 'stocks', 'src', 'core', 'screener');
const SCORING = join(ROOT, 'node_modules', 'stocks', 'src', 'core', 'scoring');

export interface Brand { repo: string; slug: string }
export interface BrandFeed { generatedAt: string; funds: Array<Record<string, unknown>> }

/** The funds array of a brand feed, or null for a foreign shape */
export function parseBrandFeed(json: unknown): BrandFeed | null {
  if (!json || typeof json !== 'object') return null;
  const j = json as Record<string, unknown>;
  if (!Array.isArray(j.funds)) return null;
  return { generatedAt: typeof j.generatedAt === 'string' ? j.generatedAt : '', funds: j.funds.filter((f): f is Record<string, unknown> => !!f && typeof f === 'object') };
}

/** Every fund of the feeds in brands.json order (the first brand of a ticker wins later), the feed clock (the newest generatedAt) and the newest price date */
export function collectFunds(brands: Brand[], feeds: Record<string, BrandFeed | null>): { funds: FeedFund[]; feedAt: string; priceAt: string | null; missing: string[] } {
  const funds: FeedFund[] = [];
  const missing: string[] = [];
  let feedAt = '';
  let priceAt: string | null = null;
  for (const b of brands) {
    const feed = feeds[b.repo];
    if (!feed) { missing.push(b.repo); continue; }
    if (feed.generatedAt > feedAt) feedAt = feed.generatedAt;
    feed.funds.forEach((fund) => {
      funds.push({ repo: b.repo, fund });
      const d = typeof fund.asOfDate === 'string' ? fund.asOfDate.slice(0, 10) : '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(d) && (!priceAt || d > priceAt)) priceAt = d;
    });
  }
  return { funds, feedAt, priceAt, missing };
}

async function readBrand(b: Brand, local: string | null): Promise<BrandFeed | null> {
  const url = `https://daggerok.github.io/${b.repo}/api/${b.slug}/index.json`;
  try {
    if (local) return parseBrandFeed(JSON.parse(readFileSync(join(local, b.repo, 'api', b.slug, 'index.json'), 'utf8')));
  } catch {
    console.log(`criteria-etfs: ${b.repo} could not be read from ${local}`);
    return null;
  }
  const feed = await fetchFeed(url, parseBrandFeed);
  if (!feed) console.log(`criteria-etfs: ${url} could not be read`);
  return feed;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const li = argv.indexOf('--local');
  const local = li >= 0 && argv[li + 1] ? resolve(argv[li + 1]) : null;
  const out = argv.indexOf('--out');
  const dir = out >= 0 && argv[out + 1] ? resolve(argv[out + 1]) : join(ROOT, 'dist', 'api', 'criteria');
  const drafts = argv.indexOf('--allow-drafts') >= 0; // only for the comparison with the phase 0 report
  const brands = (JSON.parse(readFileSync(join(ROOT, 'src', 'brands.json'), 'utf8')) as Brand[])
    .filter((b) => NAME.test(b.repo) && NAME.test(b.slug)).map((b) => ({ repo: b.repo, slug: b.slug }));
  const feeds: Record<string, BrandFeed | null> = {};
  await Promise.all(brands.map(async (b) => { feeds[b.repo] = await readBrand(b, local); }));
  const { funds, feedAt, priceAt, missing } = collectFunds(brands, feeds);
  if (!funds.length) {
    console.log('criteria-etfs: no brand feed could be read, no file written');
    return;
  }
  const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
  const maps: EtfMaps = { method: readJson(join(SCORING, 'buy-etf-method.json')), tax: readJson(join(SCORING, 'buy-etf-tax.json')) };
  const classes = etfClasses(readJson(join(SCREENER, 'etf-classes.json')), readJson(join(SCREENER, 'qdi.json')));
  const snapshot = buildEtfCriteria(funds, classes, maps, feedAt, { priceAsOf: priceAt, allowDrafts: drafts });
  const text = etfCriteriaText(snapshot); // throws above the budget: the build fails
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'etfs.json'), text);
  const qdi = readJson(join(SCREENER, 'qdi.json')) as { values?: Record<string, number> };
  const profiles = buildEtfProfiles(readJson(join(SCORING, 'buy-etf-profile.json')) as EtfProfileFile, maps.tax, qdi.values ?? {}, feedAt);
  const profilesText = etfProfilesText(profiles); // throws above the budget: the build fails
  writeFileSync(join(dir, 'etf-profile.json'), profilesText);
  console.log(`criteria-etfs: ${profiles.rows.length} labelled funds, ${profilesText.length} bytes -> ${dir}/etf-profile.json`);
  console.log(`criteria-etfs: ${snapshot.rows.length} funds of ${brands.length - missing.length} brands, missing ${missing.length ? missing.join(' ') : 'none'}, ${text.length} bytes -> ${dir}/etfs.json`);
  const warning = etfCriteriaBudgetWarning(new TextEncoder().encode(text).length);
  // `::warning::` makes GitHub Actions show the line on the run page
  if (warning) console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}criteria-etfs: ${warning}`);
}

if (require.main === module) main().catch((err: unknown) => { console.error('criteria-etfs: failed,', err); process.exit(1); });
