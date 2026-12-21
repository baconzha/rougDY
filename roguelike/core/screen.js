'use strict';

// 逻辑分辨率与画布适配：所有玩法坐标都基于 720 × 1280

const DESIGN_WIDTH = 720;
const DESIGN_HEIGHT = 1280;

function createViewport(canvas) {
  const scale = Math.min(canvas.width / DESIGN_WIDTH, canvas.height / DESIGN_HEIGHT);
  return {
    canvasWidth: canvas.width,
    canvasHeight: canvas.height,
    width: DESIGN_WIDTH,
    height: DESIGN_HEIGHT,
    scale: scale,
    offsetX: (canvas.width - DESIGN_WIDTH * scale) / 2,
    offsetY: (canvas.height - DESIGN_HEIGHT * scale) / 2
  };
}

function toLogical(viewport, clientX, clientY) {
  return {
    x: (clientX - viewport.offsetX) / viewport.scale,
    y: (clientY - viewport.offsetY) / viewport.scale
  };
}

module.exports = {
  DESIGN_WIDTH: DESIGN_WIDTH,
  DESIGN_HEIGHT: DESIGN_HEIGHT,
  createViewport: createViewport,
  toLogical: toLogical
};
