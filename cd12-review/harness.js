'use strict';

// 极简测试壳：mock tt + 手控 RAF
const FRAME_MS = 1000 / 60;
const WIN_W = 390;
const WIN_H = 844;

function boot(root) {
  const scale = Math.min(WIN_W / 720, WIN_H / 1280);
  const offsetX = (WIN_W - 720 * scale) / 2;
  const offsetY = (WIN_H - 1280 * scale) / 2;
  let rafQueue = [];
  let now = 1000;
  const lifecycle = { hide: [], show: [], touchStart: [], keyDown: [], keyUp: [] };
  const errors = [];
  console.error = function () { errors.push('ERROR ' + Array.prototype.join.call(arguments, ' ')); };
  console.warn = function () { errors.push('WARN ' + Array.prototype.join.call(arguments, ' ')); };
  global.requestAnimationFrame = function (cb) { rafQueue.push(cb); return rafQueue.length; };
  const ctx = new Proxy({}, {
    get: function (t, k) { return k in t ? t[k] : function () {}; },
    set: function (t, k, v) { t[k] = v; return true; }
  });
  const canvas = { width: 0, height: 0, getContext: function () { return ctx; } };
  function collect(name) { return function (h) { lifecycle[name].push(h); }; }
  global.tt = {
    getSystemInfoSync: function () { return { windowWidth: WIN_W, windowHeight: WIN_H, pixelRatio: 2 }; },
    createCanvas: function () { return canvas; },
    onShow: collect('show'), onHide: collect('hide'),
    onTouchStart: collect('touchStart'), onTouchMove: function () {}, onTouchEnd: function () {}, onTouchCancel: function () {},
    onKeyDown: collect('keyDown'), onKeyUp: collect('keyUp')
  };
  require(require('path').join(root, 'game.js'));
  const RG = globalThis.__RG;

  function drive(n) {
    for (let i = 0; i < n; i++) {
      if (rafQueue.length === 0) throw new Error('RAF 队列为空');
      const pending = rafQueue;
      rafQueue = [];
      now += FRAME_MS;
      for (let j = 0; j < pending.length; j++) pending[j](now);
    }
  }
  function key(k) { lifecycle.keyDown.forEach(function (h) { h({ key: k }); }); }
  function keyUp(k) { lifecycle.keyUp.forEach(function (h) { h({ key: k }); }); }
  function tap(x, y) {
    lifecycle.touchStart.forEach(function (h) {
      h({ changedTouches: [{ identifier: 1, clientX: x * scale + offsetX, clientY: y * scale + offsetY }], touches: [] });
    });
  }
  const results = [];
  function check(name, pass, detail) {
    results.push({ name: name, pass: pass });
    console.log((pass ? 'PASS' : 'FAIL') + ' | ' + name + ' | ' + detail);
  }
  function finish(label) {
    const failed = results.filter(function (r) { return !r.pass; });
    console.log('---\n汇总[' + label + ']: ' + (results.length - failed.length) + '/' + results.length +
      ' 通过, errors=' + errors.length);
    if (errors.length) console.log('WARN/ERROR | ' + JSON.stringify(errors));
    process.exit(failed.length === 0 ? 0 : 1);
  }
  return { RG: RG, errors: errors, lifecycle: lifecycle, drive: drive, key: key, keyUp: keyUp, tap: tap, check: check, finish: finish };
}

module.exports = { boot: boot };
