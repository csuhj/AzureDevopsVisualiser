export interface BoardDimensions {
  boxWidth: number;
  boxHeight: number;
  boxGap: number;
  laneHeaderHeight: number;
  lanePadding: number;
}

export const NORMAL_DIMENSIONS: BoardDimensions = {
  boxWidth: 160,
  boxHeight: 58,
  boxGap: 6,
  laneHeaderHeight: 32,
  lanePadding: 8,
};

/** Small, detail-free boxes so all lanes fit on screen at once — a density/count view. */
export const COMPACT_DIMENSIONS: BoardDimensions = {
  boxWidth: 16,
  boxHeight: 16,
  boxGap: 3,
  laneHeaderHeight: 16,
  lanePadding: 4,
};

export function dimensionsFor(compact: boolean): BoardDimensions {
  return compact ? COMPACT_DIMENSIONS : NORMAL_DIMENSIONS;
}

export function laneWidthPx(columnsPerLane: number, dims: BoardDimensions): number {
  return columnsPerLane * (dims.boxWidth + dims.boxGap) + dims.lanePadding * 2;
}

export function laneX(laneIndex: number, columnsPerLane: number, dims: BoardDimensions): number {
  return laneIndex * laneWidthPx(columnsPerLane, dims);
}

export function cellX(
  laneIndex: number,
  col: number,
  columnsPerLane: number,
  dims: BoardDimensions,
): number {
  return laneX(laneIndex, columnsPerLane, dims) + dims.lanePadding + col * (dims.boxWidth + dims.boxGap);
}

export function cellY(row: number, dims: BoardDimensions): number {
  return dims.laneHeaderHeight + dims.lanePadding + row * (dims.boxHeight + dims.boxGap);
}

export const TOOLTIP_WIDTH = 260;
const TOOLTIP_OFFSET = 6;
/** Rough height of a tooltip with a two-line title; below this much room it opens upwards. */
const TOOLTIP_HEIGHT_ESTIMATE = 90;

/** The part of the board currently scrolled into view, in board coordinates. */
export interface VisibleArea {
  left: number;
  right: number;
  bottom: number;
}

/**
 * Where a box's tooltip goes, keeping it inside the visible part of the
 * board: beside the box on its right, or on its left when the right would run
 * out of view; top-aligned with the box, or (`above`) bottom-aligned with it
 * when there isn't room below. With `above`, `y` is the box's bottom edge and
 * the tooltip is drawn upwards from it.
 */
export function tooltipPosition(
  boxX: number,
  boxY: number,
  dims: BoardDimensions,
  visible: VisibleArea,
): { x: number; y: number; above: boolean } {
  const right = boxX + dims.boxWidth + TOOLTIP_OFFSET;
  const x =
    right + TOOLTIP_WIDTH <= visible.right
      ? right
      : Math.max(visible.left, boxX - TOOLTIP_OFFSET - TOOLTIP_WIDTH);
  const above = boxY + TOOLTIP_HEIGHT_ESTIMATE > visible.bottom;
  return { x, y: above ? boxY + dims.boxHeight : boxY, above };
}
