import { describe, expect, it } from 'vitest';
import { isBelowFold, revealDelay, revealKind } from '@/components/motion/motion-math';
import { easeInOutCubic, rollCells, scrollDuration, shouldRoll, tweenTop } from '@/components/motion/landing-motion';

/**
 * FE-UX-08: chuyển động hoàn thiện (design mục 3).
 */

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
