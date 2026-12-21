'use strict';

// 教程首局标记：首次启动显示三条提示，三条播完（11.5s）后才写入标记
// 首局秒退不会落标，下次启动仍会显示；存储读写只经 platform/tt.js

const platform = require('../platform/tt');
const STEP = require('../core/loop').STEP;

const STORAGE_KEY = 'roguelike_tutorial_seen_v1';
// 与 ui/tips.js 最后一条提示的结束时间对齐（由验收断言防漂移）
const SHOW_SECONDS = 11.5;
const DONE_TICK = Math.ceil(SHOW_SECONDS / STEP);

function createTutorial(options) {
  const storage = (options && options.storage) || platform;
  const state = {
    firstRun: false,
    show: false
  };
  let marked = false;

  // 开局调用一次：只读标记，决定本局是否显示；写入推迟到三条播完
  function begin() {
    let seen = false;
    try {
      seen = !!storage.getStorage(STORAGE_KEY);
    } catch (error) {
      seen = false;
    }
    state.firstRun = !seen;
    state.show = !seen;
    marked = false;
    return state.show;
  }

  // 主循环每 tick 调用：到 11.5s 才落标，避免首局秒退后教程不再出现
  function update(tick) {
    if (!state.show || marked) return false;
    if ((tick || 0) < DONE_TICK) return false;
    marked = true;
    try {
      storage.setStorage(STORAGE_KEY, 1);
    } catch (error) {
      // 写入失败本局不重试；下次启动仍按首局显示，不影响本局
    }
    return true;
  }

  return {
    state: state,
    begin: begin,
    update: update
  };
}

module.exports = {
  createTutorial: createTutorial,
  STORAGE_KEY: STORAGE_KEY,
  SHOW_SECONDS: SHOW_SECONDS,
  DONE_TICK: DONE_TICK
};
