# Data sources

Each brand repository publishes the standard feed `api/<slug>/index.json` plus per-fund `funds/<TICKER>/meta.json`, `holdings/NNN.json` and `history/NNN.json` pages; the hub only reads them. The base URL of every brand is chosen like this:

| Situation | Base URL |
| --- | --- |
| `location.hostname` ends with `github.io` | `https://daggerok.github.io/<Repo>/api/<slug>/` |
| anything else, such as local `bun run serve` | `./<Repo>/api/<slug>/`, the sibling folder next to the hub; when that brand's `index.json` is missing or fails (for example after `degit`, where no sibling folders exist) the brand is retried from `https://daggerok.github.io/<Repo>/api/<slug>/`, and that base is then used for the brand's per-fund files too; such brands get a small `remote` badge in the brand filter |
| `?api=remote` | always `https://daggerok.github.io/<Repo>/api/<slug>/`, so local development can test production data |
| `?api=local` | strictly `./<Repo>/api/<slug>/`, no fallback |

GitHub Pages serves every site with `access-control-allow-origin: *`, so reading the feeds from the hub or from `localhost` needs no proxy. The feeds themselves come from the issuers' public pages, SEC EDGAR and Yahoo Finance.

How it works:

- Startup: the 29 brand indexes are fetched in parallel by a pool of 8 workers with a progress counter; a brand that fails (404, network, 25 s timeout) is marked unavailable with a small badge and everything else keeps working
- Cache: every brand index is stored in IndexedDB keyed by origin, api mode and repo together with its `generatedAt`, and revalidated with `fetch(url, { cache: 'no-cache' })`; the first paint comes from the cache when one exists. Every storage access is wrapped in try/catch
- Memory: rows are normalized once into Float64Arrays for the sortable numerics (NaN means unavailable) and small integer dictionaries for brand, category and returns basis, so about 2,500 funds sort and filter in a few milliseconds; the DOM is windowed (200 rows, more are appended while you scroll)
- Sorting: the catalog starts sorted by Net Assets, largest first; unavailable values always sort last, in both directions, and are shown as a dash, never as `0`
- Filters: search (words are ANDed across ticker, name, brand, category, returns basis and exchange; `brand:vaneck`, `category:"fixed income"`, `ticker:spy`, `basis:official` target one field; typing a brand or category also suggests it, and picking a suggestion edits the same selection as the dropdowns), brand and category multi-selects (search, All, Clear, Toggle, Reset, per-row Only; bulk actions act on the rows shown, the selection accumulates across searches) and `Hide stale returns (older than N days)`, which hides funds whose `performanceAsOf` is older than N days (default 45) or unknown; it is off by default
- Source badge: each row shows `metrics.returnsBasis` as a badge (`NAV` official, `mixed` official with derived gaps, `derived` computed from price or NAV history, `n/a`) and `performanceAsOf` as Return As Of
- Yield Basis column (right after SEC Yield): a short badge for `metrics.dividendYieldBasis` (`12M` official trailing 12-month, `DIST` official distribution rate, `OFFC` official other definition, `CALC` computed trailing 12-month, `IND` indicated); hovering the badge or the Dividend Yield value shows the full label, a dash and `Basis not in the feed yet` mean the feed does not carry the key. The column sorts, filters as text (the label, e.g. `trailing`) and is exported as the label
- Watchlist: Use checkboxes (persisted in `localStorage` per brand and ticker) select funds across brands; their holdings pages are loaded on demand from each fund's own brand base and aggregated by security: CUSIP, ISIN, FIGI or SEDOL, else ticker and name, never by ticker alone (Vanguard `T` on Treasuries is not AT&T); a closed fund keeps its row with a `Closed <date>` badge that links the closing notice; detail tabs (Overview, Holdings, History, Distributions) load on demand the same way

