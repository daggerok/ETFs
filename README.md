# ETFs

One searchable catalog of about 2,700 ETFs from 29 brands. Sort, screen and compare funds of every brand at once, pick funds into a Watchlist and see which holdings repeat across them. Live at https://daggerok.github.io/ETFs/

<a id="toc"></a>

- [Contents](#english)
  - [How to use](#how-to-use)
  - [Features](#features)
  - [Getting started](#getting-started)
  - [Developer notes](#developer-notes)
  - [Brands](#brands)
  - [Disclaimer](#disclaimer)
- [Оглавление](#russian)
  - [Как пользоваться](#kak-polzovatsya)
  - [Возможности](#vozmozhnosti)
  - [Запуск для разработки](#zapusk)
  - [Заметки для разработчика](#zametki-razrabotchika)
  - [Бренды](#brendy)
  - [Отказ от ответственности](#otkaz)

---

<a id="english"></a>

<a id="how-to-use"></a>
## How to use

1. Open https://daggerok.github.io/ETFs/ and wait until the catalogs of the brands are loaded
2. Search or filter the catalog, or press 🔍 and choose chips in the screener panel to keep only the funds you care about
3. Sort by any column, for example TR 1Y descending, to see the strongest funds of all brands together
4. Tick `Use` on the funds you want: they go to the Watchlist tab, where their holdings are added up by security
5. Open a fund row for its Overview, Holdings, History and Distributions
6. Copy tickers or export the shown rows from the `☰` menu. The 📖 button opens the Guide with every column explained

[back to contents](#toc)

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
- Presets: Gold, Stable growth, Volatile swings, Steady income, High income no erosion, Monthly grower, Price growth, Beats the benchmark, Best in sector, Rotation: lagging now
- ETF on sale: strong funds that are cheap now
- Narrowing chips: AUM from, Costs up to, Index family, Pays a dividend, Monthly payments, Dividend rising, Qualified dividends, Yield above the benchmark, Up over 1 year, Pullback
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
- `Export .csv` saves exactly the shown rows with all their columns, `Export .txt` only their tickers, one per line
- Blacklist of funds to hide
- `Clear` dialog to reset chosen parts of the saved state
- Light, dark and system theme
- Content fades out softly where the table, the lists and the windows scroll under a still edge
- In-app Guide with a reference of every column

**For other apps**
- `brands.json`, the symbol -> brand feed index and the ETF buy criteria are published with the site, see Published files in [Developer notes](#developer-notes)

**Local data**
- `update-data.sh` runs the updater of every cloned brand, commits and pushes the data
- `update-data.sh --tradingview` loads fresher prices, NAV, AUM, dividend figures, holdings and history days from your TradingView session for the local investments app, nothing is committed or published
- `update-data.sh --tradingview --publish` also writes the checked tickers into the data of their brands and pushes them, see [Developer notes](#developer-notes)

[back to contents](#toc)

<a id="getting-started"></a>
## Getting started

```bash
bunx degit daggerok/ETFs#main ./etfs && cd etfs
bun install
bun run serve      # http://localhost:1234
bun test
bun run build      # the static site into dist/
```

- Stack: Bun, Parcel, Tailwind CSS 4 and plain TypeScript, the app is `src/main.tsx`
- `bun run build-github-pages` builds for the `/ETFs/` public URL
- Before a publish: `bun install --frozen-lockfile`, `bun run build`, `bun build --target=bun src/main.tsx --outfile=/dev/null`, `git diff --check`
- Deploy: a push to `main` publishes the site to GitHub Pages. The hub has no data files and no data workflow of its own

[back to contents](#toc)

<a id="developer-notes"></a>
## Developer notes

- Data sources: each brand repo publishes `api/<slug>/index.json` plus per-fund `meta.json`, `holdings` and `history` pages, the hub only reads them. The feeds come from issuer pages, SEC EDGAR and Yahoo Finance, the per-brand sources are in each brand repo
- Where the feeds are read: on `github.io` from `https://daggerok.github.io/<Repo>/api/<slug>/`, elsewhere from `./<Repo>/api/<slug>/` (the sibling folder) with a fallback to the published feed. `?api=remote` forces the published feed, `?api=local` the sibling folder with no fallback
- Clones: `./scripts/install.sh --depth 1` clones the 29 brand repos next to the code (`-s` for SSH, `-p N` parallel clones), `./scripts/update.sh` fast-forwards them, `./scripts/clean.sh` removes the clones without unsaved work or a linked git worktree (`-n` is a dry run)
- Data: `./scripts/update-data.sh` is the same script as in the investments repo, only without Stocks here: `-l N` is a test on at most N funds per repo that commits nothing, `-p N` repos at once, `--no-push`, `--list`, `--watch` and `--interval=N`. A brand with local commits that are not `chore(data):`, or one another run is updating, is skipped. All flags and their environment variables: [Updating the data](https://github.com/daggerok/investments#updating-the-data)
- TradingView: `--tradingview` works only on your machine, next to the private workspace scripts, and keeps the values in the `.tradingview/` folder of the investments clone. With `--publish` each brand gets a commit and a push of the tickers this round checked (`TICKERS="SCHD SPY"` names them), other tickers keep their files, a run with nothing new commits nothing; not with `-l` or `--no-push`
- After a publish the data runs on GitHub leave those tickers alone for 60 minutes (`api/<slug>/tradingview.json`), then a run updates them from the brand's own sources again; a normal `update-data.sh` on your machine does not wait. More: [Values from TradingView](https://github.com/daggerok/investments#tradingview)
- Returns come from different sources and dates: compare funds with the Source badge and Return As Of in view. Unavailable data is a dash and sorts last, never `0`
- Scores and the screener panel come from the Stocks app: `package.json` pins `"stocks": "github:daggerok/Stocks#<commit>"`, nothing is copied. To bump it run `bun add "stocks@github:daggerok/Stocks#<commit>"`, then `bun install --frozen-lockfile` and `bun run build`
- Published files: `brands.json` (the brand list, must equal `BRANDS` in `src/main.tsx`, read by the Stocks screener), `api/feeds/index.json` (symbol -> brand index, `scripts/feed-index.ts`), `api/criteria/etfs.json` (ETF buy criteria) and `api/criteria/etf-profile.json` (strategy badges of the labelled funds, both `scripts/criteria-etfs.ts`) are written by `postbuild` and published with the site

[back to contents](#toc)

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

[back to contents](#toc)

<a id="disclaimer"></a>
## Disclaimer

ETFs is an independent, unofficial tool; it is not affiliated with, endorsed by, or sponsored by any ETF issuer. It only combines the public static feeds of the sibling repositories, which are generated from the issuers' public pages and downloads, public SEC EDGAR filings and Yahoo Finance, for some tickers also from TradingView. Fund names, tickers and brand names are trademarks of their respective owners. Nothing here is investment advice

[back to contents](#toc)

---

<a id="russian"></a>

Один каталог с поиском примерно на 2700 ETF от 29 брендов. Сортируй, отбирай и сравнивай фонды всех брендов сразу, добавляй их в Watchlist и смотри, какие позиции в них повторяются. Открыто на https://daggerok.github.io/ETFs/ - интерфейс только на английском

<a id="kak-polzovatsya"></a>
## Как пользоваться

1. Открой https://daggerok.github.io/ETFs/ и подожди, пока загрузятся каталоги брендов
2. Найди фонды поиском или фильтрами, или нажми 🔍 и выбери чипы в панели скринера, чтобы остались только нужные
3. Отсортируй по любой колонке, например TR 1Y по убыванию, чтобы увидеть самые сильные фонды всех брендов вместе
4. Отметь `Use` у нужных фондов: они попадут на вкладку Watchlist, где их позиции складываются по бумагам
5. Открой строку фонда, чтобы увидеть Overview, Holdings, History и Distributions
6. Скопируй тикеры или экспортируй показанные строки через меню `☰`. Кнопка 📖 открывает Guide с объяснением каждой колонки

[к оглавлению](#toc)

<a id="vozmozhnosti"></a>
## Возможности

**Каталог**
- Все ETF 29 брендов в одной таблице с теми же колонками, что в приложениях брендов
- Сортировка по любой колонке, недоступные значения всегда в конце и показаны прочерком
- Метка источника доходности (`NAV`, `market`, `mixed`, `derived`, `n/a`) и дата Return As Of
- Метка Yield Basis рядом с дивидендной доходностью, полное название при наведении
- Коэффициент расходов нетто, брутто в подсказке
- Оценки: Entry Score и Dividend Score как процентили внутри категории фонда, колонка Why
- Меню `Columns` для показа и скрытия колонок
- Закреплённый ранг `#`, который не сбивается фильтрами
- Бренды, чьи данные не загрузились или обновлялись больше 5 дней назад, помечены, остальные работают

**Поиск и фильтры**
- Поиск по тикеру, названию, бренду, категории, базе доходности и бирже, с префиксами `brand:`, `category:`, `ticker:`, `basis:` и подсказками
- Выбор нескольких брендов и категорий в Brands и Categories
- Скрыть устаревшие доходности старше N дней
- Строка фильтров под каждой колонкой: И, ИЛИ, НЕ, диапазоны, даты, регулярные выражения и правила для пустых значений
- Метки типов колонок с автоопределением, клик меняет тип
- Clear Filters, кнопка над таблицей, пока что-то её сужает: фильтры колонок, поиск и чипы скринера снимаются одним нажатием

**Скринер ETF**
- Чипы пресетов с числом подходящих фондов, `All of` и `Any of`, сужающие чипы `and`, исключение через `¬`, воронка по каждому условию
- Пресеты: Gold, Stable growth, Volatile swings, Steady income, High income no erosion, Monthly grower, Price growth, Beats the benchmark, Best in sector, Rotation: lagging now
- ETF on sale: сильные фонды, которые сейчас подешевели
- Сужающие чипы: AUM from, Costs up to, Index family, Pays a dividend, Monthly payments, Dividend rising, Qualified dividends, Yield above the benchmark, Up over 1 year, Pullback
- Выбор в чипах: бенчмарк, горизонт, доходность, дивидендная доходность, риск, сектор и семейство индекса
- Строка состояния рынка для SPY и QQQ
- Свои пресеты: сохранить, экспортировать, импортировать и поделиться ссылкой

**Watchlist и вкладки фонда**
- Фонды любых брендов в одном Watchlist, хранится в браузере
- Позиции складываются по бумаге по всем выбранным фондам, видно, сколько фондов её держат; фонды, чьи позиции не загрузились, названы, рядом кнопка Retry
- Закрытые фонды остаются в списке с меткой `Closed` и ссылкой на уведомление; у фонда, который ушёл к другому эмитенту, метка показывает новый тикер, например `Now TBIT`. Они не получают оценок и не проходят скрины
- Вкладки Overview, Holdings, History и Distributions у каждого фонда

**Экспорт и инструменты**
- Копирование тикеров
- `Export .csv` сохраняет ровно показанные строки со всеми колонками, `Export .txt` только их тикеры, по одному в строке
- Чёрный список фондов для скрытия
- Диалог `Clear` для сброса выбранных частей сохранённого состояния
- Светлая, тёмная и системная тема
- Содержимое мягко исчезает там, где таблица, списки и окна прокручиваются под неподвижный край
- Встроенный Guide со справкой по каждой колонке

**Для других приложений**
- Вместе с сайтом публикуются `brands.json`, индекс символ -> бренд и критерии покупки ETF, см. «Публикуемые файлы» в [заметках для разработчика](#zametki-razrabotchika)

**Локальные данные**
- `update-data.sh` запускает обновление каждого клонированного бренда, коммитит и пушит данные
- `update-data.sh --tradingview` загружает более свежие цены, NAV, AUM, дивидендные показатели, позиции и дни истории из твоей сессии TradingView для локального приложения investments, ничего не коммитится и не публикуется
- `update-data.sh --tradingview --publish` ещё записывает проверенные тикеры в данные их брендов и пушит их, см. [Заметки для разработчика](#zametki-razrabotchika)

[к оглавлению](#toc)

<a id="zapusk"></a>
## Запуск для разработки

```bash
bunx degit daggerok/ETFs#main ./etfs && cd etfs
bun install
bun run serve      # http://localhost:1234
bun test
bun run build      # статичный сайт в dist/
```

- Стек: Bun, Parcel, Tailwind CSS 4 и обычный TypeScript, всё приложение в `src/main.tsx`
- `bun run build-github-pages` собирает сайт для публичного адреса `/ETFs/`
- Перед публикацией: `bun install --frozen-lockfile`, `bun run build`, `bun build --target=bun src/main.tsx --outfile=/dev/null`, `git diff --check`
- Публикация: push в `main` выкладывает сайт на GitHub Pages. Своих данных и своего workflow данных у хаба нет

[к оглавлению](#toc)

<a id="zametki-razrabotchika"></a>
## Заметки для разработчика

- Источники данных: репозиторий каждого бренда публикует `api/<slug>/index.json` и для каждого фонда `meta.json`, страницы `holdings` и `history`, хаб их только читает. Данные собраны со страниц эмитентов, из SEC EDGAR и Yahoo Finance, источники каждого бренда описаны в его репозитории
- Откуда читаются данные: на `github.io` из `https://daggerok.github.io/<Repo>/api/<slug>/`, в остальных случаях из `./<Repo>/api/<slug>/` (соседняя папка), а если её нет, то опубликованные. `?api=remote` всегда берёт опубликованные, `?api=local` только соседнюю папку
- Клоны: `./scripts/install.sh --depth 1` клонирует 29 репозиториев брендов рядом с кодом (`-s` через SSH, `-p N` параллельно), `./scripts/update.sh` подтягивает их, `./scripts/clean.sh` удаляет клоны без несохранённой работы и без связанного git worktree (`-n` только показывает)
- Данные: `./scripts/update-data.sh` это тот же скрипт, что в репозитории investments, только здесь без Stocks: `-l N` - проба не больше чем на N фондах в каждом, без коммитов, `-p N` - сколько репозиториев сразу, ещё есть `--no-push`, `--list`, `--watch` и `--interval=N`. Бренд с локальными коммитами не `chore(data):` или занятый другим запуском пропускается. Все флаги и их переменные окружения: [Обновление данных](https://github.com/daggerok/investments#obnovlenie-dannyh)
- TradingView: `--tradingview` работает только на твоей машине, рядом со скриптами приватного workspace, и хранит значения в папке `.tradingview/` клона investments. С `--publish` каждый бренд получает коммит и push тикеров, проверенных в этом раунде (`TICKERS="SCHD SPY"` их называет), файлы остальных тикеров не меняются, запуск без новых данных ничего не коммитит; не работает с `-l` и `--no-push`
- После публикации запуски на GitHub 60 минут не трогают эти тикеры (`api/<slug>/tradingview.json`), потом запуск снова обновляет их из источников бренда; обычный `update-data.sh` на твоей машине этого не ждёт. Подробнее: [Значения из TradingView](https://github.com/daggerok/investments#tradingview-ru)
- Доходности взяты из разных источников и на разные даты: сравнивая фонды, смотри на метку Source и дату Return As Of. Недоступное значение это прочерк, оно стоит в конце и никогда не равно `0`
- Оценки и панель скринера взяты из приложения Stocks: `package.json` закрепляет `"stocks": "github:daggerok/Stocks#<commit>"`, ничего не копируется. Чтобы обновить версию, запусти `bun add "stocks@github:daggerok/Stocks#<commit>"`, потом `bun install --frozen-lockfile` и `bun run build`
- Публикуемые файлы: `brands.json` (список брендов, должен совпадать с `BRANDS` в `src/main.tsx`, его читает скринер Stocks), `api/feeds/index.json` (индекс символ -> бренд, `scripts/feed-index.ts`), `api/criteria/etfs.json` (критерии покупки ETF) и `api/criteria/etf-profile.json` (значки стратегии размеченных фондов, оба из `scripts/criteria-etfs.ts`) создаёт `postbuild`, они публикуются вместе с сайтом

[к оглавлению](#toc)

<a id="brendy"></a>
## Бренды

| Бренд | Источник данных и приложение |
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

<a id="otkaz"></a>
## Отказ от ответственности

ETFs это независимый неофициальный инструмент; он не связан ни с одним эмитентом ETF, не одобрен и не спонсируется ими. Он только объединяет публичные статичные данные соседних репозиториев, собранные с открытых страниц и файлов эмитентов, из открытых отчётов SEC EDGAR и Yahoo Finance, для некоторых тикеров ещё и из TradingView. Названия фондов, тикеры и названия брендов это товарные знаки их владельцев. Ничто здесь не является инвестиционной рекомендацией

[к оглавлению](#toc)
