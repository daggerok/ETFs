#!/usr/bin/env bun
/// <reference types="node" />
/// <reference types="bun" />
// Symbol -> brand index of the published price feeds (patterns price-ranges-feed and candles-feed, section "Index").
// The accounts viewer needs the ranges.json and candles.json entries of the symbols it holds only; without an index it reads
// all 29 brand files of a kind (31 requests with Stocks and brands.json). This script runs after the hub's build
// (package.json postbuild), reads both files of every brand in src/brands.json from their Pages and writes
// dist/api/feeds/index.json, published at https://daggerok.github.io/ETFs/api/feeds/index.json with every hub deploy.
// Stocks is not in the index: its file is always read by the viewer (one request, its universe would triple the index).
// A brand whose file could not be read is listed in `missing`, so the reader still reads that brand. When no brand file
// could be read at all no index is written: the reader then reads every brand, as before. Never fails the build.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const FEED_FILES = [
  { file: 'ranges.json', doc: 'ranges' },
  { file: 'candles.json', doc: 'candles' },
] as const;
const NAME = /^[A-Za-z0-9._-]+$/;
const TIMEOUT_MS = 30000;

export interface Brand { repo: string; slug: string }
/** what was read of one brand: the symbols of each file, or null when that file failed */
export type BrandFiles = Record<string, string[] | null>;
export interface FeedIndex {
  schemaVersion: 1;
  asOf: string;
  files: string[];
  brands: Record<string, string>; // repo -> slug, brands.json order
  missing: string[]; // brands with a file that could not be read: the reader reads them whatever it holds
  counts: { symbols: number; brands: number };
  sources: Record<string, string[]>; // symbol -> the brands (repos) whose files carry it, brands.json order
}

/** the symbols of a feed file (`ranges` or `candles` object keys), or null for a foreign shape */
export function feedSymbols(json: unknown, doc: string): string[] | null {
  if (!json || typeof json !== 'object') return null;
  const entries = (json as Record<string, unknown>)[doc];
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return null;
  return Object.keys(entries).filter((s) => NAME.test(s));
}

/** the index of what was read; null when no file of any brand was read (the reader then falls back to every brand) */
export function buildFeedIndex(brands: Brand[], read: Record<string, BrandFiles>, asOf: string): FeedIndex | null {
  const sources: Record<string, string[]> = {};
  const missing: string[] = [];
  let anyRead = false;
  for (const b of brands) {
    const files = read[b.repo] ?? {};
    const symbols = new Set<string>();
    let complete = true;
    for (const f of FEED_FILES) {
      const got = files[f.file];
      if (!got) { complete = false; continue; }
      anyRead = true;
      got.forEach((s) => symbols.add(s));
    }
    if (!complete) missing.push(b.repo);
    symbols.forEach((s) => { (sources[s] ??= []).push(b.repo); });
  }
  if (!anyRead) return null;
  const sorted: Record<string, string[]> = {};
  Object.keys(sources).sort().forEach((s) => { sorted[s] = sources[s]!; });
  return {
    schemaVersion: 1,
    asOf,
    files: FEED_FILES.map((f) => f.file),
    brands: Object.fromEntries(brands.map((b) => [b.repo, b.slug])),
    missing,
    counts: { symbols: Object.keys(sorted).length, brands: brands.length },
    sources: sorted,
  };
}

/** the text shape of the feeds: one top-level key a line, one line per symbol */
export function indexText(index: FeedIndex): string {
  const head = (['schemaVersion', 'asOf', 'files', 'brands', 'missing', 'counts'] as const).map((k) => `"${k}": ${JSON.stringify(index[k])}`);
  const lines = Object.keys(index.sources).map((s) => `${JSON.stringify(s)}: ${JSON.stringify(index.sources[s])}`);
  const sources = lines.length ? `"sources": {\n${lines.join(',\n')}\n}` : '"sources": {}';
  return `{\n${head.concat(sources).join(',\n')}\n}\n`;
}

async function readBrand(b: Brand): Promise<BrandFiles> {
  const out: BrandFiles = {};
  await Promise.all(FEED_FILES.map(async (f) => {
    const url = `https://daggerok.github.io/${b.repo}/api/${b.slug}/${f.file}`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      out[f.file] = res.ok ? feedSymbols(await res.json(), f.doc) : null;
    } catch {
      out[f.file] = null;
    }
    if (!out[f.file]) console.log(`feed-index: ${url} could not be read`);
  }));
  return out;
}

async function main(): Promise<void> {
  const root = join(__dirname, '..');
  const brands = (JSON.parse(readFileSync(join(root, 'src', 'brands.json'), 'utf8')) as Brand[])
    .filter((b) => NAME.test(b.repo) && NAME.test(b.slug)).map((b) => ({ repo: b.repo, slug: b.slug }));
  const read: Record<string, BrandFiles> = {};
  await Promise.all(brands.map(async (b) => { read[b.repo] = await readBrand(b); }));
  const index = buildFeedIndex(brands, read, new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'));
  if (!index) {
    console.log('feed-index: no brand file could be read, no index written (the reader falls back to every brand)');
    return;
  }
  const dir = join(root, 'dist', 'api', 'feeds');
  mkdirSync(dir, { recursive: true });
  const text = indexText(index);
  writeFileSync(join(dir, 'index.json'), text);
  console.log(`feed-index: ${index.counts.symbols} symbols of ${index.counts.brands} brands, missing ${index.missing.length ? index.missing.join(' ') : 'none'}, ${text.length} bytes -> dist/api/feeds/index.json`);
}

if (require.main === module) main().catch((err: unknown) => { console.error('feed-index: skipped,', err); });
