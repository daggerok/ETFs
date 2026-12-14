# ETFs

One searchable catalog of about 2,500 ETFs from 29 brands. Sort, screen and compare funds of every brand at once, pick funds into a Watchlist and see which holdings repeat across them. Live: <https://daggerok.github.io/ETFs/>

## How to use

1. Search or filter the catalog, or choose chips in the screener panel to keep only the funds you care about
2. Sort by any column, for example TR 1Y descending, to see the strongest funds of all brands together
3. Tick `Use` on the funds you want: they go to the Watchlist tab, where their holdings are added up by security
4. Open a fund row for its Overview, Holdings, History and Distributions
5. Copy tickers or export the shown rows from the `☰ Actions` menu. The 📖 button opens the Guide with every column explained

## Features

**Catalog**
- All ETFs of 29 brands in one table with the same columns as the brand apps
- Sort by any column, unavailable values always last and shown as a dash
- Source badge for returns (`NAV`, `mixed`, `derived`, `n/a`) and the Return As Of date
- Yield Basis badge next to the yields, with the full label on hover
- Expense ratio net, gross in the tooltip
- Scores: Entry Score and Dividend Score as percentiles inside the fund category, with a Why column
- `Columns` menu to show or hide columns
- Sticky `#` rank that survives filtering
- Brands whose feed fails are marked, the rest keeps working

**Search and filters**
- Search over ticker, name, brand, category, returns basis and exchange, with `brand:`, `category:`, `ticker:` and `basis:` prefixes and suggestions
- Brands and Categories multi-selects
- Hide stale returns older than N days
- Filter row under every column header: AND, OR, NOT, ranges, dates, regex and empty-value rules
- Column type badges with auto-detection, click to change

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
- Holdings aggregated by security across the selected funds, with how many funds hold each
- Closed funds keep their row with a `Closed` badge and a link to the notice
- Overview, Holdings, History and Distributions tabs per fund

**Export and tools**
- Copy tickers
- Export CSV and TXT of exactly the shown rows
- Blacklist of funds to hide
- `Clear` dialog to reset chosen parts of the saved state
- Light, dark and system theme
- In-app Guide with a reference of every column

**For other apps**
- `brands.json`, the symbol -> brand feed index and the ETF buy criteria are published with the site, see [Published files](docs/published-files.md)

## Возможности

**Каталог**
- Все ETF 29 брендов в одной таблице с теми же колонками, что в приложениях брендов
- Сортировка по любой колонке, недоступные значения всегда в конце и показаны прочерком
- Метка источника доходности (`NAV`, `mixed`, `derived`, `n/a`) и дата Return As Of
- Метка Yield Basis рядом с доходностями, полное название при наведении
- Коэффициент расходов нетто, брутто в подсказке
- Оценки: Entry Score и Dividend Score как процентили внутри категории фонда, колонка Why
- Меню `Columns` для показа и скрытия колонок
- Закреплённый ранг `#`, который не сбивается фильтрами
- Бренды с недоступной лентой помечены, остальные работают

**Поиск и фильтры**
- Поиск по тикеру, названию, бренду, категории, базе доходности и бирже, с префиксами `brand:`, `category:`, `ticker:`, `basis:` и подсказками
- Мультивыбор Brands и Categories
- Скрыть устаревшие доходности старше N дней
- Строка фильтров под каждой колонкой: И, ИЛИ, НЕ, диапазоны, даты, регулярки и правила для пустых значений
- Метки типов колонок с автоопределением, клик меняет тип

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
- Позиции складываются по бумаге по всем выбранным фондам, видно, сколько фондов её держат
- Закрытые фонды остаются в списке с меткой `Closed` и ссылкой на уведомление
- Вкладки Overview, Holdings, History и Distributions у каждого фонда

**Экспорт и инструменты**
- Копирование тикеров
- Экспорт CSV и TXT ровно показанных строк
- Чёрный список фондов для скрытия
- Диалог `Clear` для сброса выбранных частей сохранённого состояния
- Светлая, тёмная и системная тема
- Встроенный Guide со справкой по каждой колонке

**Для других приложений**
- Вместе с сайтом публикуются `brands.json`, индекс символ -> бренд и критерии покупки ETF, см. [Published files](docs/published-files.md)

## Quick start

```bash
bunx degit daggerok/ETFs#main ./etfs && cd etfs
bun install
bun run serve      # dev server, http://localhost:1234
```

`bun run build` writes the static site to `dist`, `bun run build-github-pages` does the same for the `/ETFs/` public URL. The degit copy has only the hub files, so data comes from the sibling apps' GitHub Pages feeds. For fully local data clone the hub and run `./scripts/install.sh --depth 1` to clone the 29 sibling repos next to the code

Before a publish:

```bash
bun install --frozen-lockfile
bun run build
bun build --target=bun src/main.tsx --outfile=/dev/null
git diff --check
```

The hub has no updater and no data files, its one workflow publishes the Pages site from `main`. Tests: `bun test`

## More docs

- [Scripts](docs/scripts.md): install, update, update-data and clean of the sibling repos
- [Data sources](docs/data-sources.md): where each brand's feed is read from and how the page loads it
- [ETF screener](docs/screener.md): presets, chip pickers, scores and the Stocks dependency
- [Column types and filters](docs/tables-and-filters.md): filter syntax, `Sticky #`, `Columns`, `Actions` and `Clear`
- [Metrics and caveats](docs/metrics-and-caveats.md): where returns come from, exports, the Source badge
- [Published files](docs/published-files.md): `brands.json`, the feed index and the buy criteria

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
