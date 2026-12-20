'use strict';

// 80px 空间网格：每帧清空后重建，桶数组复用；查询结果写入复用数组，避免每帧分配
// 网格按实体中心入格；查询时按 maxEntityRadius 扩大扫描范围，再做精确半径判定

function createGrid(options) {
  const cellSize = options.cellSize;
  const cols = Math.ceil(options.width / cellSize);
  const rows = Math.ceil(options.height / cellSize);
  const maxEntityRadius = options.maxEntityRadius || 0;

  const cells = [];
  for (let i = 0; i < cols * rows; i++) cells.push([]);

  const stats = {
    cellSize: cellSize,
    cols: cols,
    rows: rows,
    inserted: 0,
    queries: 0,
    candidates: 0,
    lastCandidates: 0,
    maxCandidates: 0
  };

  function clear() {
    for (let i = 0; i < cells.length; i++) cells[i].length = 0;
    stats.inserted = 0;
  }

  function indexOf(x, y) {
    let cx = Math.floor(x / cellSize);
    let cy = Math.floor(y / cellSize);
    if (cx < 0) cx = 0;
    if (cx >= cols) cx = cols - 1;
    if (cy < 0) cy = 0;
    if (cy >= rows) cy = rows - 1;
    return cy * cols + cx;
  }

  function insert(entity) {
    cells[indexOf(entity.state.x, entity.state.y)].push(entity);
    stats.inserted += 1;
  }

  // 返回写入 out 的候选数量；实体与查询圆的圆相交才算命中
  function queryCircle(x, y, radius, out) {
    out.length = 0;
    const search = radius + maxEntityRadius;
    let minX = Math.floor((x - search) / cellSize);
    let maxX = Math.floor((x + search) / cellSize);
    let minY = Math.floor((y - search) / cellSize);
    let maxY = Math.floor((y + search) / cellSize);
    if (minX < 0) minX = 0;
    if (minY < 0) minY = 0;
    if (minX >= cols) minX = cols - 1;
    if (minY >= rows) minY = rows - 1;
    if (maxX >= cols) maxX = cols - 1;
    if (maxY >= rows) maxY = rows - 1;

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = cells[cy * cols + cx];
        for (let i = 0; i < bucket.length; i++) {
          const entity = bucket[i];
          const dx = entity.state.x - x;
          const dy = entity.state.y - y;
          const reach = radius + entity.state.radius;
          if (dx * dx + dy * dy <= reach * reach) out.push(entity);
        }
      }
    }

    stats.queries += 1;
    stats.lastCandidates = out.length;
    stats.candidates += out.length;
    if (out.length > stats.maxCandidates) stats.maxCandidates = out.length;
    return out.length;
  }

  return {
    cellSize: cellSize,
    clear: clear,
    insert: insert,
    queryCircle: queryCircle,
    stats: stats
  };
}

module.exports = {
  createGrid: createGrid
};
