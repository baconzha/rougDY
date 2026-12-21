'use strict';

// UI 图集加载与 9-slice 绘制；平台图片对象只经 platform/tt.js 创建

const platform = require('../platform/tt');
const atlas = require('./atlas_ui');

const image = {
  el: null,
  state: 'idle' // idle | loading | ready | failed
};

function load() {
  if (image.state !== 'idle') return;
  let el = null;
  try {
    el = platform.createImage();
  } catch (error) {
    el = null;
  }
  if (!el) {
    image.state = 'failed';
    return;
  }
  image.state = 'loading';
  image.el = el;
  el.onload = function () {
    image.state = 'ready';
  };
  el.onerror = function () {
    image.state = 'failed';
  };
  el.src = atlas.IMAGE;
}

function isReady() {
  return image.state === 'ready';
}

// 整帧等比/按目标尺寸绘制：返回 false 表示图集未就绪，调用方走兜底
function drawFrame(ctx, name, x, y, w, h) {
  const frame = atlas.FRAMES[name];
  if (!frame || image.state !== 'ready' || !image.el) return false;
  ctx.drawImage(
    image.el,
    frame.x, frame.y, frame.w, frame.h,
    x, y, w === undefined ? frame.w : w, h === undefined ? frame.h : h
  );
  return true;
}

function drawNineSlice(ctx, name, x, y, w, h) {
  const frame = atlas.FRAMES[name];
  if (!frame || !frame.slice || image.state !== 'ready' || !image.el) return false;

  const slice = frame.slice;
  const width = Math.max(w, slice * 2);
  const height = Math.max(h, slice * 2);
  const sx = frame.x;
  const sy = frame.y;
  const sw = frame.w;
  const sh = frame.h;
  const middleW = sw - slice * 2;
  const middleH = sh - slice * 2;
  const destMiddleW = width - slice * 2;
  const destMiddleH = height - slice * 2;
  const img = image.el;

  // 四角 1:1
  ctx.drawImage(img, sx, sy, slice, slice, x, y, slice, slice);
  ctx.drawImage(img, sx + sw - slice, sy, slice, slice, x + width - slice, y, slice, slice);
  ctx.drawImage(img, sx, sy + sh - slice, slice, slice, x, y + height - slice, slice, slice);
  ctx.drawImage(img, sx + sw - slice, sy + sh - slice, slice, slice,
    x + width - slice, y + height - slice, slice, slice);

  // 四边只沿一个方向拉伸
  if (destMiddleW > 0) {
    ctx.drawImage(img, sx + slice, sy, middleW, slice, x + slice, y, destMiddleW, slice);
    ctx.drawImage(img, sx + slice, sy + sh - slice, middleW, slice,
      x + slice, y + height - slice, destMiddleW, slice);
  }
  if (destMiddleH > 0) {
    ctx.drawImage(img, sx, sy + slice, slice, middleH, x, y + slice, slice, destMiddleH);
    ctx.drawImage(img, sx + sw - slice, sy + slice, slice, middleH,
      x + width - slice, y + slice, slice, destMiddleH);
  }
  if (destMiddleW > 0 && destMiddleH > 0) {
    ctx.drawImage(img, sx + slice, sy + slice, middleW, middleH,
      x + slice, y + slice, destMiddleW, destMiddleH);
  }
  return true;
}

module.exports = {
  load: load,
  isReady: isReady,
  drawFrame: drawFrame,
  drawNineSlice: drawNineSlice
};
