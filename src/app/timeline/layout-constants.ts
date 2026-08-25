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

/** Tiny, detail-free boxes so all lanes fit on screen at once — a density/count view. */
export const COMPACT_DIMENSIONS: BoardDimensions = {
  boxWidth: 8,
  boxHeight: 8,
  boxGap: 2,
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
