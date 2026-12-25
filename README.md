# ETFs

One searchable catalog of about 2,700 ETFs from 29 brands. Sort, screen and compare funds of every brand at once, pick funds into a Watchlist and see which holdings repeat across them. Live: <https://daggerok.github.io/ETFs/>

<!-- toc -->
<a id="toc"></a>

**Оглавление**

- [How to use](#how-to-use)
- [Features](#features)
- [Возможности](#vozmozhnosti)
- [Getting started](#getting-started)
- [Developer notes](#developer-notes)
- [Brands](#brands)
- [License](#license)
<!-- /toc -->

<a id="how-to-use"></a>
## How to use

1. Search or filter the catalog, or choose chips in the screener panel to keep only the funds you care about
2. Sort by any column, for example TR 1Y descending, to see the strongest funds of all brands together
3. Tick `Use` on the funds you want: they go to the Watchlist tab, where their holdings are added up by security
4. Open a fund row for its Overview, Holdings, History and Distributions
5. Copy tickers or export the shown rows from the `☰ Actions` menu. The 📖 button opens the Guide with every column explained

[к оглавлению](#toc)

<a id="features"></a>
## Features

**Catalog**
- All ETFs of 29 brands in one table with the same columns as the brand apps
- Sort by any column, unavailable values always last and shown as a dash
- Source badge for returns (`NAV`, `market`, `mixed`, `derived`, `n/a`) and the Return As Of date
- Yield Basis badge next to the yields, with the full label on hover
- Expense ratio net, gross in the tooltip
- Scores: Entry Score and Dividend Score as percentiles inside the fund category, with a Why column
- `Columns` menu to show or hide columns
- Sticky `#` rank that survives filtering
- Brands whose feed fails, or was last updated more than 5 days ago, are marked, the rest keeps working

**Search and filters**
- Search over ticker, name, brand, category, returns basis and exchange, with `brand:`, `category:`, `ticker:` and `basis:` prefixes and suggestions
- Brands and Categories multi-selects
- Hide stale returns older than N days
- Filter row under every column header: AND, OR, NOT, ranges, dates, regex and empty-value rules
- Column type badges with auto-detection, click to change
- Clear Filters, a button above the table while something narrows it: column filters, the search and the screener chips go in one click

**ETF screener**
- Preset chips with the count of passing funds, `All of` and `Any of`, narrowing `and` chips, exclusion with `¬`, and the funnel of every condition
- Presets: Gold, Stable growth, Volatile swings, Pays a dividend, Up over 1 year, Dividend growth
- Benchmark chips: Beats the benchmark, Steady income, High income no erosion, Monthly grower, Price growth, Rotation: lagging now, Best in sector
- ETF on sale: strong funds that are cheap now
- Chip pickers for benchmark, horizon, return, yield, risk, sector and family
- Market state line for SPY and QQQ
- Own presets: save, export, import and share by link

**Watchlist and detail tabs**
- Funds of any brand in one Watchlist, kept in the browser
- Holdings aggregated by security across the selected funds, with how many funds hold each; funds whose holdings did not load are named, with a Retry button
- Closed funds keep their row with a `Closed` badge and a link to the notice; a fund that moved to another issuer shows its new ticker, e.g. `Now TBIT`. They get no scores and pass no screens
- Overview, Holdings, History and Distributions tabs per fund

**Export and tools**
- Copy tickers
- Export CSV and TXT of exactly the shown rows
- Blacklist of funds to hide
- `Clear` dialog to reset chosen parts of the saved state
- Light, dark and system theme
- Content fades out softly where the table, the lists and the windows scroll under a still edge
- In-app Guide with a reference of every column

**For other apps**
- `brands.json`, the symbol -> brand feed index and the ETF buy criteria are published with the site, see Published files in the developer section

**Local data**
- `update-data.sh --tradingview` (local only, needs the private workspace scripts and your TradingView session) loads prices, NAV, AUM and dividend figures of the ETF brands, and prices, valuation and dividend figures of Stocks, for the local investments app; nothing is committed or published
- `update-data.sh --tradingview --publish` (only with the flag, never on its own) then writes the tickers that round checked into the data of their repos and publishes them: a commit and push per ETF brand, a `gh-pages` publish for Stocks. Name them with `TICKERS="SCHD AAPL"`; every other ticker keeps its published files, a run with nothing new commits nothing, and for 60 minutes the data runs on GitHub leave the published tickers alone (`api/<feed>/tradingview.json`). Not with `-l` or `--no-push`

[к оглавлению](#toc)

<a id="vozmozhnosti"></a>
## Возможности

**Каталог**
- Все ETF 29 брендов в одной таблице с теми же колонками, что в приложениях брендов
- Сортировка по любой колонке, недоступные значения всегда в конце и показаны прочерком
- Метка источника доходности (`NAV`, `market`, `mixed`, `derived`, `n/a`) и дата Return As Of
- Метка Yield Basis рядом с доходностями, полное название при наведении
- Коэффициент расходов нетто, брутто в подсказке
- Оценки: Entry Score и Dividend Score как процентили внутри категории фонда, колонка Why
- Меню `Columns` для показа и скрытия колонок
- Закреплённый ранг `#`, который не сбивается фильтрами
- Бренды с недоступной лентой или с лентой старше 5 дней помечены, остальные работают

**Поиск и фильтры**
- Поиск по тикеру, названию, бренду, категории, базе доходности и бирже, с префиксами `brand:`, `category:`, `ticker:`, `basis:` и подсказками
- Мультивыбор Brands и Categories
- Скрыть устаревшие доходности старше N дней
- Строка фильтров под каждой колонкой: И, ИЛИ, НЕ, диапазоны, даты, регулярки и правила для пустых значений
- Метки типов колонок с автоопределением, клик меняет тип
- Clear Filters, кнопка над таблицей, пока что-то её сужает: фильтры колонок, поиск и чипы скринера снимаются одним нажатием

**Скринер ETF**
- Чипы пресетов с числом подходящих фондов, `All of` и `Any of`, сужающие чипы `and`, исключение через `¬`, воронка по каждому условию
- Пресеты: Gold, Stable growth, Volatile swings, Pays a dividend, Up over 1 year, Dividend growth
- Чипы по бенчмарку: Beats the benchmark, Steady income, High income no erosion, Monthly grower, Price growth, Rotation: lagging now, Best in sector
- ETF on sale: сильные фонды, которые сейчас подешевели
- Выбор в чипах: бенчмарк, горизонт, доходность, yield, риск, сектор и семейство
- Строка состояния рынка для SPY и QQQ
- Свои пресеты: сохранить, экспортировать, импортировать и поделиться ссылкой

**Watchlist и вкладки фонда**
- Фонды любых брендов в одном Watchlist, хранится в браузере
- Позиции складываются по бумаге по всем выбранным фондам, видно, сколько фондов её держат; фонды, чьи позиции не загрузились, названы, рядом кнопка Retry
- Закрытые фонды остаются в списке с меткой `Closed` и ссылкой на уведомление; у фонда, который ушёл к другому эмитенту, метка показывает новый тикер, например `Now TBIT`. Они не получают оценок и не проходят скрины
- Вкладки Overview, Holdings, History и Distributions у каждого фонда

**Экспорт и инструменты**
- Копирование тикеров
- Экспорт CSV и TXT ровно показанных строк
- Чёрный список фондов для скрытия
- Диалог `Clear` для сброса выбранных частей сохранённого состояния
- Светлая, тёмная и системная тема
- Содержимое мягко исчезает там, где таблица, списки и окна прокручиваются под неподвижный край
- Встроенный Guide со справкой по каждой колонке

**Для других приложений**
- Вместе с сайтом публикуются `brands.json`, индекс символ -> бренд и критерии покупки ETF, см. Published files в разделе для разработчиков

**Локальные данные**
- `update-data.sh --tradingview` (только локально, нужны скрипты приватного workspace и ваша сессия TradingView) загружает цены, NAV, AUM и дивидендные показатели брендов ETF, а также цены, оценки и дивидендные показатели Stocks для локального приложения investments; ничего не коммитится и не публикуется
- `update-data.sh --tradingview --publish` (только с этим флагом, сам по себе никогда) после раунда записывает проверенные в нём тикеры в данные их репозиториев и публикует: коммит и push на каждый бренд ETF, публикация `gh-pages` для Stocks. Назовите их через `TICKERS="SCHD AAPL"`; файлы остальных тикеров не меняются, запуск без новых данных ничего не коммитит, и 60 минут запуски на GitHub не трогают опубликованные тикеры (`api/<feed>/tradingview.json`). Не работает с `-l` и `--no-push`

[к оглавлению](#toc)

<a id="getting-started"></a>
## Getting started

```bash
bunx degit daggerok/ETFs#main ./etfs && cd etfs
bun install
bun run serve      # dev server, http://localhost:1234
```

`bun run build` writes the static site to `dist`, `bun run build-github-pages` does the same for the `/ETFs/` public URL. Tests: `bun test`. The hub has no updater and no data files, its one workflow publishes the Pages site from `main`

Before a publish: `bun install --frozen-lockfile`, `bun run build`, `bun build --target=bun src/main.tsx --outfile=/dev/null`, `git diff --check`

[к оглавлению](#toc)

<a id="developer-notes"></a>
## Developer notes

- Data sources: each brand repo publishes `api/<slug>/index.json` plus per-fund `meta.json`, `holdings` and `history` pages, the hub only reads them. On `github.io` the base is `https://daggerok.github.io/<Repo>/api/<slug>/`, elsewhere `./<Repo>/api/<slug>/` (the sibling folder) with a fallback to the published feed. `?api=remote` forces the published feed, `?api=local` the sibling folder with no fallback. The feeds come from issuer pages, SEC EDGAR and Yahoo Finance, the per-brand sources are in each brand repo
- Local data: `./scripts/install.sh --depth 1` clones the 29 sibling repos next to the code (`-s` for SSH, `-p N` parallel clones), `./scripts/update.sh` fast-forwards them, `./scripts/update-data.sh` runs each updater and pushes the data (`-l N` for a test run on at most N funds per repo that commits nothing, `-p N` repos at once, `--list` only lists; env vars `UPDATE_DATA_LIMIT`, `UPDATE_DATA_PARALLEL`, `UPDATE_DATA_LIST=1`, `UPDATE_DATA_NO_PUSH=1`; a brand with local commits that are not `chore(data):`, or one another run is updating, is skipped), `./scripts/clean.sh` removes the clones without unsaved work or a linked git worktree (`-n` is a dry run); `./scripts/update-data.sh --tradingview` (next to the private workspace scripts) is local only: TradingView patches for the local investments app, nothing committed or published; `./scripts/update-data.sh --watch` runs again after each run until Ctrl-C, `--interval=N` sets N minutes between runs (default 0, 30 s after a failed run)
- Returns come from different sources and dates: compare funds with the Source badge and Return As Of in view. Unavailable data is a dash and sorts last, never `0`. Expense shows the net ratio, gross in the tooltip
- Scores and the screener panel come from the Stocks app: `package.json` pins `"stocks": "github:daggerok/Stocks#<commit>"`, nothing is copied. To bump it run `bun add "stocks@github:daggerok/Stocks#<commit>"`, then `bun install --frozen-lockfile` and `bun run build`
- Published files: `brands.json` (the brand list, must equal `BRANDS` in `src/main.tsx`, read by the Stocks screener), `api/feeds/index.json` (symbol -> brand index, `scripts/feed-index.ts`) and `api/criteria/etfs.json` (ETF buy criteria, `scripts/criteria-etfs.ts`) are written by `postbuild` and published with the site

[к оглавлению](#toc)

<a id="brands"></a>
## Brands

| Brand | Data source and app |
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

[к оглавлению](#toc)

<a id="license"></a>
## License

[MIT - same as all sibling ETF repositories.](./LICENSE)

ETFs is an independent, unofficial tool; it is not affiliated with, endorsed by, or sponsored by any ETF issuer. It only combines the public static feeds of the sibling repositories, which are generated from the issuers' public pages and downloads, public SEC EDGAR filings and Yahoo Finance. Fund names, tickers and brand names are trademarks of their respective owners. Nothing here is investment advice

[к оглавлению](#toc)
