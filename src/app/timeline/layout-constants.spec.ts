import { COMPACT_DIMENSIONS, TOOLTIP_WIDTH, tooltipPosition } from './layout-constants';

describe('tooltipPosition', () => {
  const dims = COMPACT_DIMENSIONS;
  const visible = { left: 0, right: 1000, bottom: 700 };

  it('puts the tooltip to the right of the box, top-aligned', () => {
    expect(tooltipPosition(100, 40, dims, visible)).toEqual({
      x: 100 + dims.boxWidth + 6,
      y: 40,
      above: false,
    });
  });

  it('flips to the left of the box when the right would run out of view', () => {
    expect(tooltipPosition(900, 40, dims, visible).x).toBe(900 - 6 - TOOLTIP_WIDTH);
  });

  it('judges the right edge by what is scrolled into view, not the whole board', () => {
    const scrolled = { left: 2000, right: 3000, bottom: 700 };
    expect(tooltipPosition(2900, 40, dims, scrolled).x).toBe(2900 - 6 - TOOLTIP_WIDTH);
    expect(tooltipPosition(2050, 40, dims, scrolled).x).toBe(2050 + dims.boxWidth + 6);
  });

  it('never goes past the left edge of the view', () => {
    expect(tooltipPosition(20, 40, dims, { left: 0, right: 200, bottom: 700 }).x).toBe(0);
  });

  it('opens upwards from the box bottom when there is no room below', () => {
    expect(tooltipPosition(100, 650, dims, visible)).toEqual({
      x: 100 + dims.boxWidth + 6,
      y: 650 + dims.boxHeight,
      above: true,
    });
  });
});
