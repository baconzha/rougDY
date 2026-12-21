'use strict';

// 教程首局标记：首次启动显示三条提示，写入标记后后续启动不再显示
// 存储读写只经 platform/tt.js；不参与 roguelike_save_v1 的角色/天赋存档

const platform = require('../platform/tt');

const STORAGE_KEY = 'roguelike_tutorial_seen_v1';

function createTutorial(options) {
  const storage = (options && options.storage) || platform;
  const state = {
    firstRun: false,
    show: false
  };

  // 开局调用一次：未看过则本次显示并在开局写入标记；存储异常时按首局处理，不阻塞
  function begin() {
    let seen = false;
    try {
      seen = !!storage.getStorage(STORAGE_KEY);
    } catch (error) {
      seen = false;
    }
    state.firstRun = !seen;
    state.show = !seen;
    if (!seen) {
      try {
        storage.setStorage(STORAGE_KEY, 1);
      } catch (error) {
        // 写入失败只影响下次是否再显示，不影响本局
      }
    }
    return state.show;
  }

  return {
    state: state,
    begin: begin
  };
}

module.exports = {
  createTutorial: createTutorial,
  STORAGE_KEY: STORAGE_KEY
};
