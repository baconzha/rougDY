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

// UI 图集等图片对象：只在这里取平台能力，业务层不直接 new Image
function createImage() {
  const api = ttApi();
  if (api && typeof api.createImage === 'function') return api.createImage();
  if (typeof Image === 'function') return new Image();
  return null;
}

// 本地存储：教程首局标记等轻量状态，读写都经这里，业务层不直接摸 tt.*
function getStorage(key) {
  const api = ttApi();
  if (api && typeof api.getStorageSync === 'function') return api.getStorageSync(key);
  return null;
}

function setStorage(key, value) {
  const api = ttApi();
  if (api && typeof api.setStorageSync === 'function') api.setStorageSync(key, value);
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

function onTouchStart(handler) {
  ttApi().onTouchStart(handler);
}

function onTouchMove(handler) {
  ttApi().onTouchMove(handler);
}

function onTouchEnd(handler) {
  ttApi().onTouchEnd(handler);
}

function onTouchCancel(handler) {
  ttApi().onTouchCancel(handler);
}

// 开发者工具键盘调试：优先 tt.onKeyDown，没有就退回全局 keydown
function onKeyDown(handler) {
  const api = ttApi();
  if (api && typeof api.onKeyDown === 'function') {
    api.onKeyDown(handler);
    return;
  }
  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('keydown', function (event) {
      handler({ key: event.key, code: event.code });
    });
  }
}

function onKeyUp(handler) {
  const api = ttApi();
  if (api && typeof api.onKeyUp === 'function') {
    api.onKeyUp(handler);
    return;
  }
  if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('keyup', function (event) {
      handler({ key: event.key, code: event.code });
    });
  }
}

module.exports = {
  getSystemInfo: getSystemInfo,
  createCanvas: createCanvas,
  createImage: createImage,
  getStorage: getStorage,
  setStorage: setStorage,
  requestFrame: requestFrame,
  onShow: onShow,
  onHide: onHide,
  onTouchStart: onTouchStart,
  onTouchMove: onTouchMove,
  onTouchEnd: onTouchEnd,
  onTouchCancel: onTouchCancel,
  onKeyDown: onKeyDown,
  onKeyUp: onKeyUp
};
