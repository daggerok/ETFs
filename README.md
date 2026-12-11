# ETFs

One of the app's features lets you select ETFs of any brand in the Watchlist and aggregate their holdings to see how often each ticker appears across the selected funds. Repeated holdings make overlapping exposure visible: the more selected funds include a ticker, the greater its potential influence on the portfolio; gains in that holding may help, while declines may hurt, and actual impact also depends on each fund's position size. Another feature makes it faster and easier to find funds with stronger growth over different periods, higher dividend yields or distributions, greater Total Return (price performance plus dividends), and other key performance metrics, across all brands at once: for example, sort every ETF of every brand by TR 1Y descending and build a Watchlist that mixes funds of different brands. A client-side app that reads the generated `api/<slug>` static feeds of the 29 sibling applications at runtime into one searchable ETF catalog with per-fund tabs, cross-brand watchlist aggregation, ticker copy and CSV/TXT export - the same look, feel, columns and business logic as the sibling applications, built with Parcel and Tailwind CSS into a static `dist`, with no data files and no aggregator; its only dependency is the screener core of [Stocks](https://github.com/daggerok/Stocks), bundled at build time

## Using Bun

```bash
bunx degit daggerok/ETFs#main ./12345 && cd $_
bun install
bun run serve
```

`bun run serve` starts the Parcel dev server (it prints the local URL, `http://localhost:1234` by default). `bun run build` writes the static site to `dist`, `bun run build-github-pages` does the same with the `/ETFs/` public URL used on GitHub Pages

The application is published at <https://daggerok.github.io/ETFs/>. The Pages deployment is made by `.github/workflows/github-pages.yml` (GitHub Actions) from `main`.

The degit quick start gives only the hub files, so the data is loaded from the sibling applications' GitHub Pages feeds. For fully local data, clone the hub and the sibling repositories next to it:

```bash
git clone https://github.com/daggerok/ETFs && cd ETFs
./scripts/install.sh --depth 1
bun install
bun run serve
```

`./scripts/install.sh` clones the 29 sibling repositories into subfolders of the hub folder (they are ignored by the hub's `.gitignore`):

- no arguments clones all of them with full history; `--depth 1` (`-d 1`) is the fastest and smallest way to just run the app
- repositories can be listed positionally, separated by spaces and/or commas, case-insensitive: `./scripts/install.sh VanEck Tema` or `./scripts/install.sh VanEck,Tema`
- `-s` / `--ssh` clones over SSH instead of HTTPS, `-p N` / `--parallel N` sets the parallel clones (default 3), `-h` / `--help` prints the usage

`./scripts/update.sh` fetches (with prune and tags) and fast-forwards `main` (or `master`) of every cloned repository to get fresh data. It switches every repository to that branch first: a clone sitting on a feature branch is moved off it (the checkout fails instead of overwriting when uncommitted changes conflict), so commit or stash work in progress before running it. It takes the same style of arguments: no arguments updates every cloned repository, repositories can be listed positionally (`./scripts/update.sh VanEck Tema` or `VanEck,Tema`), `-p N` / `--parallel N` sets how many are updated in parallel (default 3, `-p 1` goes one after another with live git output), `-l` / `--list` only prints the repositories that would be updated and `-h` / `--help` prints the usage. A repository listed twice is updated once, and the run ends with a list of the failed ones and how long it took. Git output streams live (with several parallel jobs each repository's block is printed as soon as it finishes) and the exit code is non-zero if any repository failed. All the scripts resolve the hub root from their own location, so they work from any working directory. Every cloned repository stays an independent git repository, so you can develop, commit and open pull requests in any of them separately.

`./scripts/update-data.sh` refreshes the data of the cloned repositories, up to 3 at a time, with each repository's own updater, then commits and pushes it the way its `update-data.yml` workflow does: pull `main` fast-forward, `bun install --frozen-lockfile`, `./scripts/update-data.ts`, `git add api/<feed>`, commit `chore(data): update <Brand> ETF data`, push (when `main` moved meanwhile it rebases the data commit and retries). The feed folder and the commit message are read from the repository's workflow. A repository that is not on `main` or has uncommitted changes outside its feed folder is skipped and reported, never touched; uncommitted changes inside the feed folder only are the leftover of an interrupted run and are discarded before the pull, since the updater regenerates them. Repositories can be listed like for the other scripts (`./scripts/update-data.sh VanEck Tema`), `--no-push` commits without pushing, `-l` / `--list` only prints the repositories in the order they would start, and update controls are environment variables passed to every updater (`REQUEST_SLEEP=1 ./scripts/update-data.sh VanEck`). The output streams live. A summary lists every repository at the end, a failed one with its reason (not on `main`, uncommitted changes, a failed pull, push or `update-data.ts` exit code), every repository and the whole run show when they started and finished and how long they took (`OK      SPDR: committed 1a2b3c4, pushed (10:02:11 -> 10:21:09, 18m58s)`), and the exit code is non-zero if any failed. Every run is saved in `logs/update-data/<date>_<time>/` (gitignored, the last 30 runs are kept): `<repo>.log` with the whole output of each repository and `summary.log`; the summary line of a failed repository names its log. `-p N` (`--parallel N`, `-j N`, `--jobs N`, default 3) updates up to N repositories at the same time and every output line then starts with `[<repo>]`; `-p 1` goes one after another in plain sections, like a run of a single repository; keep N at 3-4, the repositories share the SEC and Yahoo rate limits of your IP. `--help` lists every option. The same script is `scripts/update-data.sh` of the investments repository, which also updates and publishes Stocks. Useful where a provider blocks GitHub's runners, since the data comes from your own connection. The SEC contact (`SEC_UA`: your name and email, which SEC EDGAR asks of automated tools) is never kept in a repository: every updater takes the environment variable `SEC_UA`, else the one line of `~/.config/daggerok/sec-ua`. The first run in a terminal without both asks for it once and saves it there (mode 600, never printed); without a terminal it prints one warning and the brands skip their SEC EDGAR fallback. `scripts/sec-ua.sh` of the investments repository copies the file into the repository secrets

`./scripts/clean.sh` removes the cloned sibling repositories again (all of them, or only the listed ones: `./scripts/clean.sh VanEck Tema` or `VanEck,Tema`; `-p N` / `--parallel N`, default 1; `-n` / `--dry-run` only reports what would be removed and kept). A repository with uncommitted changes, untracked or ignored files other than build and tooling junk (`node_modules/`, `dist/`, `.parcel-cache/`, `.idea/`, `.venv/` and similar), unpushed commits, a detached-HEAD commit or stash entries is never removed, and neither is one on which git itself fails (a broken clone is reported, not deleted): it is kept with its path, the reason and the git command that shows it, so no work is lost. Every script takes `-p N` in the same forms (`--parallel N`, `-j N`, `--jobs N`, `-pN`, `--parallel=N`) and has `--help`. A repository listed twice is handled once. Only the known ETF repositories are touched, never the hub files.

`./scripts/install.sh` first checks that git is installed (it fails if it is not), installs bun with the official script when bun is missing, runs `bun i -E` for the hub packages and then clones the repositories.

### Data sources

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

### ETF screener

The panel above the table is the screener of the Stocks app, limited to ETFs: presets as chips with the number of funds that pass each one, `All of` or `Any of` for the chosen main presets, the dashed `and` chips (refinements) that always narrow further, `¬` to exclude a preset, and `▾` to open its conditions with the funnel (how many funds are left after each condition). The table shows only the funds that pass the chosen chips; the search, Brands, Categories, the stale toggle, the blacklist and the column filters apply on top, and the status line of the panel says how many of all ETFs pass. The presets are the ones that apply to ETFs: Gold, Stable growth (horizon 1Y to 10Y on the chip), Volatile swings, Pays a dividend, Up over 1 year and Dividend growth. Mine is left out because it needs the owner's list from the Stocks feed, and the stock-only presets (earnings, cash flow, debt) cannot match a fund

Benchmark screeners and ETF on sale (benchmark plan stage 2, hub plan H5): the chips Beats the benchmark, Steady income, High income no erosion, Monthly grower, Price growth, Rotation: lagging now, Best in sector and ETF on sale, and the refinements and Index family, and Yield above the benchmark, and Pullback, and Monthly payments, and Qualified dividends, and AUM from and and Costs up to. A chip carries its own selects (pickers): Benchmark SPY or QQQ, Horizon, Return, Yield from, Risk, Sector, Family, Depth or a level; the choice changes the chip's conditions and count and is remembered (`etfs-screener-pickers`, reset by the Clear item "Screener chip choices"). They read the benchmark metrics of the brand feeds (`vsSpy5y`, `maxDrawdown5y`, `beta1ySpy`, `relStrength3mSpy`, `stressReturnSpy`, `perf5y`, `payFrequency` and the rest, published by the shared benchmark and dividends blocks): a brand whose feed does not carry them yet shows no matches on those chips until its next data refresh. ETF on sale finds strong funds that are cheap now: at least 10% below the 52-week high, a CAGR of 10% a year or more on the horizon (10Y by default, a fund of 5 to 10 years is judged on 5Y), not behind SPY or QQQ over it, a drawdown no deeper than 35%, $1B of assets or more, no leveraged or inverse funds; add «and Pays a dividend» or «and Dividend growth» for income. The line under the head row is the market state: SPY and QQQ distance from their all-time high close with at the high, pullback, correction or bear market, from the SPY and QQQ rows of the feeds; Rotation: lagging now is meant for a market near its high. The page also loads `etf-classes.json` and `qdi.json` of the Stocks core (copied to `dist` at build): leveraged and inverse funds (`isGeared`), the index family and variant, a normalized sector or theme per fund (Best in sector ranks inside it) and the qualified dividend share of the last tax year (official for eight issuers, else an estimate by fund class)

A preset can be edited and saved as an own preset (`Save as my preset`, listed under `My presets`). Own presets live in this browser (`etfs-own-presets` in `localStorage`; the chosen chips, horizons and chip choices in `etfs-screener`, `etfs-screener-variants` and `etfs-screener-pickers`, reset by the Clear dialog); `Export` downloads a preset as JSON, `Import` adds such files back (also files exported from Stocks), `Copy link` copies a link that adds the preset on another browser

Scores: the hub scores its own funds in the browser with the Stocks scoring config. Entry Score (drop from the 52-week high and the all-time high, 52-week range position, sigma from the 60-day mean) and Dividend Score (streak, no cuts in 10 years, 5-year growth, yield; payers only) are percentiles 0-100 inside the fund category over all 29 brands (all ETFs when a category is too small), 100 is the best; Why tells the archetype, the status rule and the notes behind them. The columns sort (Why by the total score), filter and export like the others. No precomputed scores file is published yet, so every load computes them (about 2,500 funds in 25-35 ms)

Where the code comes from: `package.json` has `"stocks": "github:daggerok/Stocks#<commit>"`, a git dependency pinned to a commit of the Stocks `main` branch; nothing is copied into this repository. `src/main.tsx` imports the panel (`stocks/src/core/screener-ui`), the engine and presets (`stocks/src/core/screener`), the scoring (`stocks/src/core/scoring`) and the texts (`stocks/src/core/i18n`, English); `src/index.css` imports `stocks/src/core/screener-ui/screener.css`. `bun run build` and `bun run serve` copy the base presets (`node_modules/stocks/src/core/screener/presets` -> `dist/presets`) the scoring config (`node_modules/stocks/src/core/scoring/config.json` -> `dist/scoring.json`) and the ETF classes (`etf-classes.json`, `qdi.json` of `node_modules/stocks/src/core/screener`) next to the page (the `ncp` script). To take newer presets, scoring or panel code, bump the pin to the new Stocks `main` commit and rebuild:

```bash
bun add "stocks@github:daggerok/Stocks#$(git ls-remote https://github.com/daggerok/Stocks refs/heads/main | cut -f1)"
bun install --frozen-lockfile
bun run build
```

### Column types and filters

Every column of the ETF catalog and of the Watchlist, Holdings, History and Distributions tabs has a type: text (`ABC`), number (`123`), percentage (`%`), money (`$`), date (`D`), date and time (`DT`) or time of day (`T`). The type is detected from the texts the column shows (80% of the filled cells must agree, otherwise text) and is written in the badge next to the column title: click it to cycle the type, Shift+click to return to auto-detection. Dates are read as `2024-06-15`, `6/15/2024`, `15.06.2024`, `Jun 15, 2024` or `15-Jun-2024`, date and time as `2024-06-15T09:30:00Z` or `2024-06-15 09:30`, time as `09:30`, `16:00:00` or `9:30 PM`

A row of filter inputs sits under the column headers (the `Filters` button hides it, `Clear filters` empties it). Filters of different columns are combined with AND, the search box, the Brands and Categories dropdowns, the stale toggle and the blacklist apply on top, and Copy Tickers, the CSV and TXT exports and the `Use` select-all checkbox follow the filtered rows. Filters and type overrides are remembered in the browser (`etf-hub-column-filters`, `etf-hub-column-types`, `etf-hub-show-filters`); the Holdings, History and Distributions filters are keyed by the column title, because the sheets differ between brands

`Sticky #` (next to `Filters`, off by default, remembered as `etf-hub-sticky-rank`) changes the `#` column from 1..N of the shown rows to each row's rank in the table sorted by the current column before the column filters: the filters only hide rows, so a fund ranked 3rd by TR 1Y stays 3 and the numbers keep gaps. The sort, the search, the Brands and Categories dropdowns, the stale toggle and the blacklist rank again. It works on the catalog, the Watchlist and the Holdings, History and Distributions tabs. The action buttons (Copy Tickers, Export .csv, Export .txt, Clear, Blacklist) sit in the `☰ Actions` menu at the right end of the toolbar: `Enter`, `Space` or the down arrow opens it, the arrows move between the items, `Esc` or a click outside closes it. The 📖 button right before ☰ opens the Guide: how the page works and a reference of every column with its type badge and header tooltip, found by one search; ✕, `Esc` or a click on the dim page closes it. The red `Clear` item opens a dialog that lists what can be reset (the selection, searches, sort order, open tab, shown columns, column filters, remembered table views, the blacklist and the screener choice and horizons; own presets are kept), all ticked the first time and afterwards as they were left at the last OK; `Enter` confirms, `Esc` or a click outside cancels, the theme is always kept, so the page looks like a first visit (also after a reload)

The `Columns` menu (next to Brands and Categories) lists every column of the catalog table from the first to the last, all shown by default, with a search box and the `All`, `Clear`, `Toggle` and `Reset` buttons. `Use` and `Ticker` are listed but locked. Hiding a column only removes it from the table: the filters, the sorting, the exports and Copy Tickers still use it. The choice is remembered in the browser (`hiddenCols` in `etf-hub-view-filters`, never the data) and the menu is shown on the catalog tabs only

Inside one filter: a space means AND, a comma means OR, a leading `!` means NOT, `?` matches an empty or unavailable value and `!?` a value that is there; a value that is unavailable matches only `?` and negated conditions. An unquoted space ends the value, so quote values that contain one (`>="2024-06-15 09:30"`)

| Type | Examples |
| --- | --- |
| Text | `bank` contains, `"two words"`, `!bank`, `=exact`, `^starts`, `ends$`, `/regex/`, `tech, health` |
| Number, percentage, money | `>10`, `>=10 <50`, `=22` (matches what rounds to 22), `!=22`, `10..50`, `..50`, `10..`, `>1B` and `K` `M` `B` `T` suffixes, an optional `$` or `%` |
| Date, date and time | `>2024-06-01`, `2024` (the whole year), `2024-06` (the whole month), `2024-01..2024-06`, `today`, `yesterday`, `-7d..` (the last 7 days), `+2w`, `-3m`, `-1y` |
| Time | `>09:30`, `09:30..16:00`, `=12:00` (the whole minute) |

### Metrics and caveats

Returns come from different sources and different dates: an issuer's official NAV table, a month-end or quarter-end series, or an estimate derived from Yahoo Finance prices. Compare funds with the source badge and the Return As Of column in view, and use the stale toggle to drop old figures. Unavailable data is never published as zero: it is a dash in the table and sorts last.

The hub shows exactly what each brand feed publishes under the shared `metrics` contract (`ytd`, `tr1y`, `tr3y`, `tr5y`, `tr10y`, `cagr3y`, `cagr5y`, `cagr10y`, `siAnn`, `dividendYield`, `secYield`, `returnsBasis`, `performanceAsOf`), so it is only as fresh as the latest run of each brand's updater. Selecting more than 150 funds at once asks for confirmation, because holdings of every selected fund are loaded (several requests each).

Expense ratio: the Expense column shows the NET ratio (`terValue`, after waivers) and the tooltip shows the GROSS ratio (`terGrossValue`) when a brand publishes it; the CSV carries both. A fund whose feed row has `dataFile: null` (no per-fund files) only gets the Overview tab. Holdings of a fund count as loaded only when every page arrived: a failed request marks that fund as failed (the Watchlist count shows `N+`) and selecting it again retries; meta.json and page requests time out after 30 s. A holding without a published weight stays a dash in the Watchlist, never `0.000%`.

Exports (CSV and TXT) contain exactly the rows the table shows, in the same filter and sort, with a header row and the `#` column first (the sticky rank when `Sticky #` is on); the CSV is UTF-8 with a BOM, quotes CR/LF, commas and quotes, and prefixes text cells that start with `=`, `+`, `-` or `@` with an apostrophe. When the data is incomplete (a holdings or history sheet with unloaded pages, a Watchlist still loading) the export asks for confirmation first. Copy Tickers copies exchange tickers only (Watchlist rows keyed by CUSIP, ISIN or name are skipped) and the shown fund's ticker on detail tabs.

The Source badge reads `metrics.returnsBasis`: `NAV` when it starts with `official` and names no gap filling, `mixed` when official figures have gaps filled from Yahoo or estimates, `derived` for everything else that is not official, `n/a` when none. Wording that negates a source (`no Yahoo or market-price estimates`, `not derived from Yahoo`) and exact math on official figures (`derived from the published annualized values`) stay `NAV`.

## TypeScript and verification

The browser app is built by Parcel: `src/index.html` carries the markup, `src/index.css` the Tailwind CSS v4 styles and `src/main.tsx` is the TypeScript entry. There is no `tsconfig.json`; Bun runs TypeScript out of the box.

Verification before every publish:

```bash
bun install --frozen-lockfile
bun run build
bun build --target=bun src/main.tsx --outfile=/dev/null
git diff --check
```

The hub has no updater, data files or data workflow (its only workflow publishes the Pages site); the data is updated in the sibling repositories.

The brand list is also published as `brands.json` next to the page (`repo`, `brand`, `slug`, `issuerLabel`, `issuerUrl` per brand, the same order as the hub). The Stocks screener reads it from https://daggerok.github.io/ETFs/brands.json to load the 29 ETF feeds, so a new brand reaches Stocks with the next hub deploy. `src/brands.json` must stay equal to the `BRANDS` list in `src/main.tsx`; `bun test` checks it

Every build also writes a symbol -> brand index of the price feeds, `dist/api/feeds/index.json`, published at https://daggerok.github.io/ETFs/api/feeds/index.json (`scripts/feed-index.ts`, run by `postbuild`; also `bun run feed-index` after a build). It reads `ranges.json` and `candles.json` of every brand from its Pages and lists, per symbol, the brands whose files carry it, plus `brands` (repo -> feed slug), `asOf` (the build time) and `missing` (brands with a file that could not be read). The accounts viewer reads it to fetch only the brand files of the symbols it holds. The index is as fresh as the last hub deploy (push to `main` or a manual run of `github-pages.yml`); when no brand file can be read no index is written and readers fall back to every brand. Format: the Index section of the price-ranges-feed pattern

Every build also writes the ETF buy criteria of every fund of the brand feeds, `dist/api/criteria/etfs.json`, published at https://daggerok.github.io/ETFs/api/criteria/etfs.json (`scripts/criteria-etfs.ts`, run by `postbuild`; rows built by `src/etf-criteria.ts` over `scoreEtf` of the pinned Stocks core). One row per ticker (the first brand wins), the integer of every criterion, group sums, stops and the `defs` with icons and texts; a map entry of method class or tax form scores only when its status is `verified`. The file stays under 1 MB (`ETF_CRITERIA_MAX_BYTES`), a larger one fails the build

## Brands table

| Brand | Where to get the data |
| --- | --- |
| **AAM** | [aamlive.com](https://www.aamlive.com/ETF) \| [AAM](https://daggerok.github.io/AAM/) |
| **abrdn (Aberdeen)** | [aberdeeninvestments.com](https://www.aberdeeninvestments.com/en-us/investor/funds/etfs) \| [aberdeen](https://daggerok.github.io/aberdeen/) |
| **Amplify** | [amplifyetfs.com](https://amplifyetfs.com/) \| [Amplify](https://daggerok.github.io/Amplify/) |
| **ARK Invest** | [ark-funds.com](https://www.ark-funds.com/our-etfs/) \| [ARK](https://daggerok.github.io/ARK/) |
| **Capital Group** | [capitalgroup.com](https://www.capitalgroup.com/advisor/investments/exchange-traded-funds.html) \| [Capital-Group](https://daggerok.github.io/Capital-Group/) |
| **Fidelity** | [fidelity.com](https://www.fidelity.com/etfs) \| [Fidelity](https://daggerok.github.io/Fidelity/) |
| **First Trust** | [ftportfolios.com](https://www.ftportfolios.com/Retail/etf/etflist.aspx) \| [First-Trust](https://daggerok.github.io/First-Trust/) |
| **Franklin Templeton** | [franklintempleton.com](https://www.franklintempleton.com/investments/options/exchange-traded-funds) \| [Franklin](https://daggerok.github.io/Franklin/) |
| **Global X** | [globalxetfs.com/explore](https://www.globalxetfs.com/explore) \| [Global-X](https://daggerok.github.io/Global-X/) |
| **Goldman Sachs** | [am.gs.com](https://am.gs.com/en-us/individual/funds?locale=en-us&audience=individual&sf=funds&filters=funds%7CETF&limit=100) \| [Goldman-Sachs](https://daggerok.github.io/Goldman-Sachs/) |
| **Invesco** | [invesco.com](https://www.invesco.com/us/en/financial-products/etfs.html) \| [Invesco](https://daggerok.github.io/Invesco/) |
| **iShares** | [ishares.com](https://www.ishares.com/) \| [iShares](https://daggerok.github.io/iShares/) |
| **JPMorgan** | [am.jpmorgan.com](https://am.jpmorgan.com/us/en/asset-management/adv/products/fund-explorer/etf) \| [JPMorgan](https://daggerok.github.io/JPMorgan/) |
| **NEOS** | [neosfunds.com](https://neosfunds.com/#explore-etfs) \| [Neos](https://daggerok.github.io/Neos/) |
| **Northern Trust** | [etfs.ntam.northerntrust.com](https://etfs.ntam.northerntrust.com/us/en/individual/funds) \| [Northern-Trust](https://daggerok.github.io/Northern-Trust/) |
| **Pacer ETFs** | [paceretfs.com](https://www.paceretfs.com/products/) \| [Pacer](https://daggerok.github.io/Pacer/) |
| **Parametric** | [eatonvance.com](https://www.eatonvance.com/products/etfs.html) \| [Parametric](https://daggerok.github.io/Parametric/) |
| **ProShares** | [proshares.com](https://www.proshares.com/our-etfs/find-proshares-etfs) \| [ProShares](https://daggerok.github.io/ProShares/) |
| **Schwab** | [schwabassetmanagement.com](https://www.schwabassetmanagement.com/products) \| [Schwab](https://daggerok.github.io/Schwab/) |
| **SP Funds** | [sp-funds.com](https://www.sp-funds.com/) \| [SP-Funds](https://daggerok.github.io/SP-Funds/) |
| **SPDR** | [ssga.com](https://www.ssga.com/us/en/intermediary/etfs/fund-finder) \| [SPDR](https://daggerok.github.io/SPDR/) |
| **Sprott ETFs** | [sprottetfs.com](https://sprottetfs.com/) \| [Sprott](https://daggerok.github.io/Sprott/) |
| **Tema ETFs** | [temaetfs.com](https://temaetfs.com/funds) \| [Tema](https://daggerok.github.io/Tema/) |
| **Themes ETFs** | [themesetfs.com/etfs](https://themesetfs.com/etfs) \| [Themes](https://daggerok.github.io/Themes/) |
| **VanEck** | [vaneck.com](https://www.vaneck.com/us/en/etf-mutual-fund-finder/) \| [VanEck](https://daggerok.github.io/VanEck/) |
| **Vanguard** | [investor.vanguard.com](https://investor.vanguard.com/etf/list) \| [Vanguard](https://daggerok.github.io/Vanguard/) |
| **VictoryShares** | [vcm.com VictoryShares ETFs](https://www.vcm.com/products/victoryshares-etfs/victoryshares-etfs-list) \| [VictoryShares](https://daggerok.github.io/VictoryShares/) |
| **WisdomTree** | [wisdomtree.com](https://www.wisdomtree.com/investments) \| [WisdomTree](https://daggerok.github.io/WisdomTree/) |
| **Xtrackers** | [etf.dws.com](https://etf.dws.com/en-us/etf-products/) \| [Xtrackers](https://daggerok.github.io/Xtrackers/) |

## Sibling applications

| Application | Data provider | Repository |
| --- | --- | --- |
| AAM | Official AAM catalog/detail HTML + full holdings XLS + SEC N-PORT holdings fallback + Yahoo market history/dividends | [AAM](https://github.com/daggerok/AAM) |
| abrdn (Aberdeen) | Official Aberdeen gateway + SEC N-PORT holdings fallback + Yahoo history/dividends | [aberdeen](https://github.com/daggerok/aberdeen) |
| Amplify | Amplify ETFs Firestore data feed + SEC EDGAR N-PORT-P holdings fallback + Yahoo Finance history/dividends | [Amplify](https://github.com/daggerok/Amplify) |
| ARK Invest | ark-funds.com fund pages + overview/NAV-history/performance JSON + official daily holdings CSV + SEC EDGAR N-PORT-P holdings fallback + Yahoo Finance distributions/history fallback | [ARK](https://github.com/daggerok/ARK) |
| Capital Group | Official Capital Group fund data + SEC N-PORT holdings fallback + Yahoo history fallback | [Capital-Group](https://github.com/daggerok/Capital-Group) |
| Fidelity | SEC EDGAR N-PORT-P + Yahoo Finance | [Fidelity](https://github.com/daggerok/Fidelity) |
| First Trust | ftportfolios.com official ETF list + fund summary, holdings, distribution and price-history export pages + SEC EDGAR N-PORT-P holdings fallback + Yahoo Finance history fallback | [First-Trust](https://github.com/daggerok/First-Trust) |
| Franklin Templeton | franklintempleton.com ETF listings + product pages + SEC EDGAR N-PORT-P | [Franklin](https://github.com/daggerok/Franklin) |
| Global X | globalxetfs.com Next.js catalog and fund pages + dated full-holdings CSV | [Global-X](https://github.com/daggerok/Global-X) |
| Goldman Sachs | am.gs.com fund data API (catalog, fund details, daily full holdings) + SEC EDGAR N-PORT-P holdings fallback | [Goldman-Sachs](https://github.com/daggerok/Goldman-Sachs) |
| Invesco | invesco.com fund pages and sitemap + official Invesco fund API (monthly returns, NAV, AUM, yields, daily holdings, expense ratio) + SEC EDGAR N-PORT-P holdings fallback + Yahoo Finance history/dividends | [Invesco](https://github.com/daggerok/Invesco) |
| iShares | iShares (BlackRock) product workbooks | [iShares](https://github.com/daggerok/iShares) |
| JPMorgan | am.jpmorgan.com fund explorer + product-data JSON | [JPMorgan](https://github.com/daggerok/JPMorgan) |
| NEOS | neosfunds.com lineup table + official fund pages + daily holdings CSV | [Neos](https://github.com/daggerok/Neos) |
| Northern Trust | etfs.ntam.northerntrust.com funds list + per-fund CSV/JSON downloads | [Northern-Trust](https://github.com/daggerok/Northern-Trust) |
| Pacer ETFs | paceretfs.com product catalog and fund pages (Cloudflare WAF; r.jina.ai proxy fallback) + SEC EDGAR N-PORT-P (Pacer Funds Trust) + Yahoo Finance history/dividends | [Pacer](https://github.com/daggerok/Pacer) |
| Parametric | eatonvance.com ETF catalog and Parametric product pages + SEC EDGAR N-PORT-P holdings + Yahoo Finance history/dividends | [Parametric](https://github.com/daggerok/Parametric) |
| ProShares | proshares.com ETF finder + fund pages + official data host | [ProShares](https://github.com/daggerok/ProShares) |
| Schwab | schwabassetmanagement.com product pages + CSV exports | [Schwab](https://github.com/daggerok/Schwab) |
| SP Funds | sp-funds.com homepage catalog, fund pages and daily holdings CSV + SEC EDGAR N-PORT-P holdings fallback + Yahoo Finance history/dividends | [SP-Funds](https://github.com/daggerok/SP-Funds) |
| SPDR | SSGA / State Street public feeds | [SPDR](https://github.com/daggerok/SPDR) |
| Sprott ETFs | sprottetfs.com fund pages + SEC EDGAR N-PORT-P (Sprott Funds Trust) + Yahoo Finance history/dividends | [Sprott](https://github.com/daggerok/Sprott) |
| Tema ETFs | Tema official fund pages + dated daily holdings CSV; SEC EDGAR N-PORT-P holdings fallback only + Yahoo Finance price/history/dividend fallback | [Tema](https://github.com/daggerok/Tema) |
| Themes ETFs | themesetfs.com catalog + daily holdings CSV + Yahoo Finance history/dividends + SEC N-PORT-P holdings fallback | [Themes](https://github.com/daggerok/Themes) |
| VanEck | vaneck.com ETF finder + product pages | [VanEck](https://github.com/daggerok/VanEck) |
| Vanguard | Vanguard product pages + SEC EDGAR N-PORT-P | [Vanguard](https://github.com/daggerok/Vanguard) |
| VictoryShares | VCM VictoryShares catalog and product JSON + SEC EDGAR N-PORT-P holdings fallback + Yahoo Finance adjusted-market-price history | [VictoryShares](https://github.com/daggerok/VictoryShares) |
| WisdomTree | WisdomTree product table + SEC EDGAR N-PORT-P + Yahoo Finance | [WisdomTree](https://github.com/daggerok/WisdomTree) |
| Xtrackers | Official DWS catalog/US sitemap + PDP/XLSX + SEC N-PORT-P holdings fallback + Yahoo Finance daily prices/history/dividends | [Xtrackers](https://github.com/daggerok/Xtrackers) |

## License

[MIT - same as all sibling ETF repositories.](./LICENSE)

ETFs is an independent, unofficial tool; it is not affiliated with, endorsed by, or sponsored by any ETF issuer. It only combines the public static feeds of the sibling repositories, which are generated from the issuers' public pages and downloads, public SEC EDGAR filings and Yahoo Finance. Fund names, tickers and brand names are trademarks of their respective owners. Nothing here is investment advice
