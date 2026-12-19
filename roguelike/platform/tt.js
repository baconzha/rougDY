'use strict';

// 抖音平台能力唯一出口：业务层禁止直接调用 tt.*

function ttApi() {
  return globalThis.tt;
}

function getSystemInfo() {
  return ttApi().getSystemInfoSync();
}

function createCanvas() {
  return ttApi().createCanvas();
}

function requestFrame(callback) {
  if (typeof requestAnimationFrame === 'function') {
    return requestAnimationFrame(callback);
  }
  // 兜底：不支持时用 16ms 定时器，保证主循环仍能推进
  return setTimeout(function () {
    callback(Date.now());
  }, 16);
}

function onShow(handler) {
  ttApi().onShow(handler);
}

function onHide(handler) {
  ttApi().onHide(handler);
}

module.exports = {
  getSystemInfo: getSystemInfo,
  createCanvas: createCanvas,
  requestFrame: requestFrame,
  onShow: onShow,
  onHide: onHide
};
