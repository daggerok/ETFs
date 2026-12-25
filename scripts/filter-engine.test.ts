/// <reference types="bun" />
/// <reference lib="esnext" />
// The column filter engine, the CSV cells and the returns source of main.tsx: cut out of the page and run as they are, because
// main.tsx itself needs a DOM. The filter tests are the ones of Stocks src/filter-engine.test.ts plus the scientific notation
import { describe, expect, setSystemTime, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type ColType = 'string' | 'date' | 'number' | 'percent';
type Compiled = { ok: true; test: (num: number, text: string) => boolean } | { ok: false; error: string } | null;
const page = readFileSync(join(__dirname, '..', 'src', 'main.tsx'), 'utf8');
const cut = (from: string, to: string): string => {
  const start = page.indexOf(from);
  const end = page.indexOf(to, start);
  if (start < 0 || end < 0) throw new Error(`${from} .. ${to} not found in src/main.tsx`);
  return page.slice(start, end);
};
const run = <T>(code: string, names: string): T => new Function(`${new Bun.Transpiler({ loader: 'ts' }).transformSync(code)}\nreturn { ${names} };`)() as T;
const engine = run<{
  compileFilter: (input: string, type: ColType, now?: number) => Compiled;
  parseCellValue: (text: string, type: ColType) => number;
  detectColType: (samples: string[]) => string;
  parseDateTs: (value: unknown) => number;
  exportFileName: (scope: string, extension: string) => string;
}>([cut('// 3b. Column types', '// 4. Feed base URLs'), cut('function parseDateTs', 'function fundKey'), cut('function exportFileName', 'function setStatus')].join('\n'),
  'compileFilter, parseCellValue, detectColType, parseDateTs, exportFileName');
const kept = (filter: string, type: ColType, cells: string[], now?: number): string[] => {
  const compiled = engine.compileFilter(filter, type, now);
  if (!compiled || !compiled.ok) throw new Error(`${filter} does not compile`);
  return cells.filter(cell => compiled.test(engine.parseCellValue(cell, type), cell.toLowerCase()));
};
const inZone = (zone: string, at: string, check: () => void): void => {
  const before = process.env.TZ;
  try {
    process.env.TZ = zone;
    setSystemTime(new Date(at));
    check();
  } finally {
    setSystemTime();
    if (before === undefined) delete process.env.TZ; else process.env.TZ = before;
  }
};

describe('column filter engine', () => {
  test('a regular expression with g or y matches every row, not every second one', () => {
    const rows = ['Apple one', 'Apple two', 'Apple three', 'plum'];
    ['/apple/', '/apple/g', '/apple/y', '/apple/gi'].forEach(filter => expect(kept(filter, 'string', rows)).toEqual(rows.slice(0, 3)));
  });

  test('-1m and -1y stop at the last day of a shorter month', () => {
    const march = Date.UTC(2026, 2, 31, 12);
    expect(kept('-1m', 'date', ['2026-02-27', '2026-02-28', '2026-03-03'], march)).toEqual(['2026-02-28']);
    expect(kept('-13m', 'date', ['2025-02-28', '2025-03-03'], march)).toEqual(['2025-02-28']);
    expect(kept('+1m', 'date', ['2027-01-30', '2027-01-31'], Date.UTC(2026, 11, 31))).toEqual(['2027-01-31']);
    expect(kept('-1y', 'date', ['2027-02-28', '2027-03-01'], Date.UTC(2028, 1, 29))).toEqual(['2027-02-28']);
    expect(kept('-2w', 'date', ['2026-03-17', '2026-03-18'], march)).toEqual(['2026-03-17']);
  });

  test('today and the export file name follow the browser clock, not UTC', () => {
    const days = ['2026-12-06', '2026-12-07', '2026-12-08'];
    inZone('America/New_York', '2026-12-08T01:30:00Z', () => { // 20:30 on December 7
      expect(kept('today', 'date', days)).toEqual(['2026-12-07']);
      expect(kept('yesterday', 'date', days)).toEqual(['2026-12-06']);
      expect(engine.exportFileName('ETFs', 'csv')).toBe('etfs-hub-etfs-2026-12-07.csv');
    });
    inZone('Asia/Tokyo', '2026-12-07T23:00:00Z', () => { // 08:00 on December 8
      expect(kept('today', 'date', days)).toEqual(['2026-12-08']);
      expect(engine.exportFileName('ETFs', 'csv')).toBe('etfs-hub-etfs-2026-12-08.csv');
    });
  });

  test('a catalog date is the same day in every time zone', () => {
    inZone('Asia/Tokyo', '2026-12-07T23:00:00Z', () => {
      ['Dec 8 2026', '2026-12-08', '12/08/2026'].forEach(text => expect(engine.parseDateTs(text)).toBe(Date.UTC(2026, 11, 8)));
      expect(engine.parseDateTs('-')).toBeNaN();
    });
  });

  test('scientific notation is a number', () => {
    const cells = ['9.28E-7', '-3.1e-05', '0.5', '1.2e+3', '-'];
    expect(kept('<0.01', 'number', cells)).toEqual(['9.28E-7', '-3.1e-05']);
    expect(kept('>1K', 'number', cells)).toEqual(['1.2e+3']);
    expect(kept('=9.28e-7', 'number', cells)).toEqual(['9.28E-7']);
    expect(kept('<1e-6', 'percent', ['9.28E-7%', '0.2%'])).toEqual(['9.28E-7%']);
    expect(kept('1K..5M', 'number', ['1,234.50', '$2M', '6m'])).toEqual(['1,234.50', '$2M']);
    // made-up CUSIPs with an E are identifiers, not numbers
    expect(engine.detectColType(['11111E100', '22222E203', '3333E1104'])).toBe('string');
  });
});

describe('CSV cells', () => {
  const { toCsv } = run<{ toCsv: (rows: string[][]) => string }>(cut('const PLAIN_NUMBER', 'function exportFileName('), 'toCsv');

  test('numbers, a leverage and the dashes of an empty cell stay as they are', () => {
    ['-', '--', '-2x', '+3x', '-5', '-0.25%', '+1.2', '-9.28E-7', '-$12', '-.5'].forEach(cell => expect(toCsv([[cell]])).toBe(cell));
    ['-1,234.50', '-$1,234.50'].forEach(cell => expect(toCsv([[cell]])).toBe(`"${cell}"`));
  });

  test('a formula is still neutralized', () => {
    ['=1+1', '-A1', '-cmd|x', '-1+1', '+$A$1', '@SUM(A1)', '---', '-USD CASH-', '-1,A1'].forEach(cell => expect(toCsv([[cell]]).replace(/"/g, '')).toBe(`'${cell}`));
  });
});

describe('source of the returns', () => {
  const { classifyBasis } = run<{ classifyBasis: (text: unknown) => number }>(cut('function classifyBasis', '/** Plain-language words'), 'classifyBasis');

  test('the texts of the brand feeds', () => {
    const texts: Array<[number, string]> = [
      [1, 'official SSGA month-end NAV total returns (YTD, 1Y, annualized 3Y/5Y/10Y and since inception); no Yahoo or market-price estimates'],
      [1, 'official Goldman Sachs fund-page NAV returns (month-end table; performanceAsOf is its date); periods the page does not publish stay null and are never estimated from market prices'],
      [1, 'official VictoryShares (VCM) NAV returns from the published month-end performance table; Yahoo market-price history is not used for returns'],
      [2, 'official Franklin Templeton average annual total returns at market price (finder and product page); not derived from Yahoo Finance'],
      [3, 'official WisdomTree product-page Market Price Returns (month-end table); gaps filled with estimates derived from Yahoo Finance adjusted closes'],
      [3, 'official Schwab product-page NAV total returns (month-end) where published; Yahoo adjusted market-price closes for missing values'],
      [4, 'derived from Yahoo adjusted market-price closes (estimate), not official NAV returns'],
    ];
    texts.forEach(([cls, text]) => expect([text, classifyBasis(text)]).toEqual([text, cls]));
    expect(classifyBasis('unavailable')).toBeNaN();
  });
});

describe('a comma in a number filter', () => {
  const keeps = (filter: string, type: ColType, cells: string[]) => {
    const compiled = engine.compileFilter(filter, type);
    if (!compiled || !compiled.ok) throw new Error(`${filter} does not compile`);
    return cells.filter(cell => compiled.test(engine.parseCellValue(cell, type), cell.toLowerCase()));
  };

  test('between digit groups it is part of the number', () => {
    expect(keeps('>1,000', 'number', ['5', '999', '1,001'])).toEqual(['1,001']);
    expect(keeps('$1,000..$2,500', 'currency', ['$5', '$1,500', '$3,000'])).toEqual(['$1,500']);
  });

  test('anywhere else it is still OR', () => {
    expect(keeps('=5, =100', 'number', ['5', '100', '5100'])).toEqual(['5', '100']);
    expect(keeps('10..50,100..200', 'number', ['20', '70', '150'])).toEqual(['20', '150']);
    expect(keeps('1,000', 'string', ['a 1', 'b 000', 'c 2'])).toEqual(['a 1', 'b 000']);
  });
});
