'use strict';

// 只读复核探针环境：mock tt / canvas / requestAnimationFrame，手动驱动帧。
// 不修改被复核分支的任何代码（.review-cd03 为 origin/feat/combat-autoattack 的 worktree）。

const path = require('path');
const Module = require('module');

const ROOT = path.resolve(__dirname, '../../.review-cd03/roguelike');

function createCtxRecorder() {
  const counts = {};
  const texts = [];
  const bump = function (name) {
    counts[name] = (counts[name] || 0) + 1;
  };
  const ctx = {
    setTransform: function () { bump('setTransform'); },
    save: function () { bump('save'); },
    restore: function () { bump('restore'); },
    clearRect: function () { bump('clearRect'); },
    fillRect: function () { bump('fillRect'); },
    strokeRect: function () { bump('strokeRect'); },
    beginPath: function () { bump('beginPath'); },
    closePath: function () { bump('closePath'); },
    moveTo: function () { bump('moveTo'); },
    lineTo: function () { bump('lineTo'); },
    arc: function () { bump('arc'); },
    fill: function () { bump('fill'); },
    stroke: function () { bump('stroke'); },
    fillText: function (text) {
      bump('fillText');
      texts.push(String(text));
      if (texts.length > 500) texts.shift();
    },
    measureText: function () { return { width: 10 }; }
  };
  return { ctx: ctx, counts: counts, texts: texts };
}

function clearModuleCache() {
  Object.keys(require.cache).forEach(function (key) {
    if (key.indexOf(ROOT) === 0) delete require.cache[key];
  });
}

function createEnv(options) {
  const opts = options || {};
  const width = opts.width || 720;
  const height = opts.height || 1280;

  const handlers = {};
  const frames = [];
  const clock = { now: 0 };
  const recorder = createCtxRecorder();
  const ctx = recorder.ctx;
  const canvas = {
    width: 0,
    height: 0,
    getContext: function () { return ctx; }
  };

  const originalRandom = Math.random;
  if (typeof opts.random === 'function') Math.random = opts.random;

  globalThis.requestAnimationFrame = function (callback) {
    frames.push(callback);
    return frames.length;
  };

  globalThis.tt = {
    getSystemInfoSync: function () {
      return { windowWidth: width, windowHeight: height };
    },
    createCanvas: function () { return canvas; },
    onShow: function (h) { handlers.show = h; },
    onHide: function (h) { handlers.hide = h; },
    onTouchStart: function (h) { handlers.touchstart = h; },
    onTouchMove: function (h) { handlers.touchmove = h; },
    onTouchEnd: function (h) { handlers.touchend = h; },
    onTouchCancel: function (h) { handlers.touchcancel = h; },
    onKeyDown: function (h) { handlers.keydown = h; },
    onKeyUp: function (h) { handlers.keyup = h; }
  };

  clearModuleCache();

  const env = {
    width: width,
    height: height,
    canvas: canvas,
    ctx: ctx,
    counts: recorder.counts,
    texts: recorder.texts,
    handlers: handlers,
    RG: null,
    mod: function (rel) {
      return require(path.join(ROOT, rel));
    },
    // 白盒加载：把测试钩子注入源码副本（仅在测试进程内存中，不落盘）
    modPatched: function (rel, replacements) {
      const file = path.join(ROOT, rel);
      let source = require('fs').readFileSync(file, 'utf8');
      replacements.forEach(function (pair) {
        if (source.indexOf(pair[0]) < 0) throw new Error('patch anchor not found: ' + pair[0]);
        source = source.replace(pair[0], pair[1]);
      });
      const m = new Module(file, null);
      m.filename = file;
      m.paths = Module._nodeModulePaths(path.dirname(file));
      m._compile(source, file);
      return m.exports;
    },
    loadApp: function (prepare) {
      clearModuleCache();
      if (typeof prepare === 'function') prepare(env);
      require(path.join(ROOT, 'game.js'));
      env.RG = globalThis.__RG;
      return env.RG;
    },
    // 手动推进一帧（真实入口用 requestAnimationFrame）
    frame: function (dtMs) {
      clock.now += (dtMs === undefined ? 1000 / 60 : dtMs);
      const cb = frames.shift();
      if (!cb) return false;
      cb(clock.now);
      return true;
    },
    frames: function (ms, dtMs) {
      const step = dtMs === undefined ? 1000 / 60 : dtMs;
      const total = Math.round(ms / step);
      for (let i = 0; i < total; i++) {
        if (!env.frame(step)) return i;
      }
      return total;
    },
    touch: function (type, points) {
      const list = points.map(function (p) {
        return { identifier: p.id, clientX: p.x, clientY: p.y };
      });
      const handler = handlers[type];
      if (!handler) throw new Error('no handler for ' + type);
      handler({ changedTouches: list, touches: list });
    },
    key: function (type, key) {
      const handler = handlers[type];
      if (!handler) throw new Error('no handler for ' + type);
      handler({ key: key, code: key });
    },
    restore: function () {
      Math.random = originalRandom;
    }
  };

  return env;
}

function approx(a, b, eps) {
  return Math.abs(a - b) <= (eps === undefined ? 1e-6 : eps);
}

function emit(result) {
  process.stdout.write('###RESULT###' + JSON.stringify(result) + '###END###\n');
}

module.exports = {
  ROOT: ROOT,
  createEnv: createEnv,
  approx: approx,
  emit: emit
};
