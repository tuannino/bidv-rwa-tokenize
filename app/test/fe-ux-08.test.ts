import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { isBelowFold, revealDelay, revealKind } from '@/components/motion/motion-math';
import { easeInOutCubic, rollCells, scrollDuration, shouldRoll, tweenTop } from '@/components/motion/landing-motion';
import { RollingValue } from '@/components/motion/rolling-value';
import { LandingPage, integer, oneDecimal } from '@/components/landing/landing-page';
import { WPT_ANNUAL_YIELD_PERCENT } from '@/lib/config/issue-terms';
import { MOCK_PROJECTS, MOCK_WIND_STATS } from '@/lib/mock-data';

vi.mock('@/app/actions/session', () => ({ setChannel: vi.fn() }));

/**
 * FE-UX-08: chuyển động hoàn thiện (design mục 3).
 */
const APP = path.resolve(__dirname, '..');
const read = (file: string) => readFileSync(path.join(APP, file), 'utf8');
const FORBIDDEN = /[\u00b7\u2014\u2192]/;

/** Sáu giá trị của hàng ô số liệu `/gioi-thieu`, tính từ hằng như trang (không viết cứng). */
const KPI_TEXTS = [
  integer(MOCK_PROJECTS.length),
  oneDecimal(MOCK_WIND_STATS.totalCapacityMw),
  integer(MOCK_WIND_STATS.cumulativeGenerationMwh),
  integer(MOCK_WIND_STATS.wptIssued),
  oneDecimal(MOCK_WIND_STATS.profitDistributedVndBn),
  oneDecimal(WPT_ANNUAL_YIELD_PERCENT),
];
const stripTags = (html: string) => html.replace(/<[^>]*>/g, '');

describe('FE-UX-08 nhóm 2: hàm thuần', () => {
  it('isBelowFold: đúng mép dưới là dưới mép; cao hơn 1 px hoặc âm thì không', () => {
    expect(isBelowFold({ top: 900, viewportHeight: 900 })).toBe(true);
    expect(isBelowFold({ top: 899, viewportHeight: 900 })).toBe(false);
    expect(isBelowFold({ top: -40, viewportHeight: 900 })).toBe(false);
  });

  it('revealDelay: đích đầu đợt ở mép trái 0,06; trần 0,6; tăng theo left và index', () => {
    const base = { left: 0, top: 1000, t0: 1000, vw: 1440, vh: 900, index: 0 };
    expect(revealDelay(base)).toBeCloseTo(0.06, 10);
    expect(revealDelay({ ...base, top: 9000 })).toBe(0.6);
    expect(revealDelay({ ...base, left: 400 })).toBeGreaterThan(revealDelay(base));
    expect(revealDelay({ ...base, index: 3 })).toBeGreaterThan(revealDelay({ ...base, index: 2 }));
  });

  it('revealKind: giá trị khai báo hợp lệ thì giữ; lạ hoặc rỗng thì gust cho ô số liệu, lift cho phần còn lại', () => {
    expect(revealKind({ declared: 'title', isKpi: true })).toBe('title');
    expect(revealKind({ declared: 'lift', isKpi: true })).toBe('lift');
    expect(revealKind({ declared: 'gust', isKpi: false })).toBe('gust');
    expect(revealKind({ declared: 'spin', isKpi: true })).toBe('gust');
    expect(revealKind({ declared: '', isKpi: false })).toBe('lift');
    expect(revealKind({ declared: null, isKpi: false })).toBe('lift');
  });

  it('shouldRoll: giảm chuyển động thì không; ô dưới mép thì lăn; ô đang thấy chỉ lăn khi số chưa hiện', () => {
    for (const inView of [true, false]) for (const opacity of [0, 0.5, 1]) {
      expect(shouldRoll({ inView, opacity, reduce: true })).toBe(false);
    }
    for (const opacity of [0, 0.5, 1]) expect(shouldRoll({ inView: false, opacity, reduce: false })).toBe(true);
    expect(shouldRoll({ inView: true, opacity: 0, reduce: false })).toBe(true);
    expect(shouldRoll({ inView: true, opacity: 0.05, reduce: false })).toBe(false);
    expect(shouldRoll({ inView: true, opacity: 1, reduce: false })).toBe(false);
  });

  it('rollCells: chữ số thành cột, ký tự khác giữ nguyên', () => {
    const cells = rollCells('412.680');
    expect(cells).toHaveLength(7);
    expect(cells[3]).toEqual({ char: '.' });
    expect(cells.filter((cell) => 'digit' in cell).map((cell) => ('digit' in cell ? cell.digit : -1))).toEqual([4, 1, 2, 6, 8, 0]);
    expect(rollCells('148,2')).toEqual([{ digit: 1 }, { digit: 4 }, { digit: 8 }, { char: ',' }, { digit: 2 }]);
    expect(rollCells('3')).toEqual([{ digit: 3 }]);
    expect(rollCells('5,8')).toEqual([{ digit: 5 }, { char: ',' }, { digit: 8 }]);
  });

  it('scrollDuration: 500 đến 1000 ms theo quãng đường', () => {
    expect(scrollDuration(0)).toBe(500);
    expect(scrollDuration(2000)).toBe(610);
    expect(scrollDuration(20000)).toBe(1000);
    expect(scrollDuration(-300)).toBe(500);
  });

  it('easeInOutCubic: 0, 0,5, 1 đúng điểm; đơn điệu trên 101 điểm', () => {
    expect(easeInOutCubic(0)).toBe(0);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBeCloseTo(0.5, 10);
    let prev = -Infinity;
    for (let i = 0; i <= 100; i++) {
      const value = easeInOutCubic(i / 100);
      expect(value).toBeGreaterThanOrEqual(prev);
      prev = value;
    }
  });

  it('tweenTop: bắt đầu ở from, hết thời lượng thì đúng 0, giảm dần, không âm', () => {
    const from = 4000;
    const duration = scrollDuration(from);
    expect(tweenTop({ from, elapsed: 0, duration })).toBe(from);
    expect(tweenTop({ from, elapsed: duration, duration })).toBe(0);
    expect(tweenTop({ from, elapsed: duration + 50, duration })).toBe(0);
    let prev = Infinity;
    for (let elapsed = 0; elapsed <= duration; elapsed += 10) {
      const top = tweenTop({ from, elapsed, duration });
      expect(top).toBeLessThanOrEqual(prev);
      expect(top).toBeGreaterThanOrEqual(0);
      prev = top;
    }
  });
});

describe('FE-UX-08 nhóm 3: RollingValue dựng ở máy chủ', () => {
  it.each(KPI_TEXTS)('%s: chữ đúng chuỗi cuối, mỗi chữ số có data-digit và --d, chưa có data-roll', (text) => {
    const html = renderToStaticMarkup(createElement(RollingValue, { text }));
    expect(stripTags(html)).toBe(text);
    const digits = [...html.matchAll(/<span data-digit="" style="--d:(\d)">(\d)<\/span>/g)];
    expect(digits.length).toBe([...text].filter((char) => char >= '0' && char <= '9').length);
    for (const [, d, shown] of digits) expect(d).toBe(shown);
    expect(html).not.toContain('data-roll=');
    expect(html).not.toContain('tabular-nums');
    expect(html).not.toMatch(FORBIDDEN);
  });
});

describe('FE-UX-08 nhóm 4: /gioi-thieu dựng ở máy chủ', () => {
  const html = renderToStaticMarkup(createElement(LandingPage));
  const source = read('src/components/landing/landing-page.tsx');

  it('đúng 6 ô số liệu có data-reveal="gust" và chứa số lăn đúng chữ', () => {
    const parts = html.split('data-kpi=""').slice(1);
    expect(parts).toHaveLength(6);
    parts.forEach((part, index) => {
      const openTag = part.slice(0, part.indexOf('>'));
      expect(openTag, `ô ${index + 1}`).toContain('data-reveal="gust"');
      expect(part, `ô ${index + 1}`).toContain('data-rolling=""');
      const value = part.slice(part.indexOf('data-rolling=""'));
      expect(stripTags('<span ' + value).startsWith(KPI_TEXTS[index]), `ô ${index + 1}`).toBe(true);
    });
  });

  it('section có id không có data-reveal; số data-reveal="title" bằng số SectionHead', () => {
    const sections = [...html.matchAll(/<section[^>]*>/g)].map((match) => match[0]);
    expect(sections.filter((tag) => tag.includes(' id=')).length).toBeGreaterThanOrEqual(4);
    for (const tag of sections) if (tag.includes(' id=')) expect(tag).not.toContain('data-reveal');
    const heads = (source.match(/<SectionHead\b/g) ?? []).length;
    expect(heads).toBe(4);
    expect((html.match(/data-reveal="title"/g) ?? []).length).toBe(heads);
  });

  it('máy chủ không ẩn gì: không phần tử nào có data-reveal-state', () => {
    expect(html).not.toContain('data-reveal-state');
    expect(html).toContain('data-scroll-hint');
  });
});
