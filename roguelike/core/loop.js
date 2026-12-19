'use strict';

// 固定步长主循环：逻辑 60Hz，渲染跟随屏幕；切后台暂停，回来不补帧

const STEP = 1 / 60;
const MAX_CATCHUP_STEPS = 5;
const MAX_FRAME_DELTA = 0.25;

function createLoop(options) {
  const update = options.update;
  const render = options.render;
  const requestFrame = options.requestFrame;

  let accumulator = 0;
  let lastTime = 0;
  let paused = false;
  let scheduled = false;
  let frames = 0;
  let fpsTimer = 0;
  let fps = 0;
  let steps = 0;

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestFrame(frame);
  }

  function frame(now) {
    scheduled = false;

    if (!lastTime) lastTime = now;
    const delta = Math.min((now - lastTime) / 1000, MAX_FRAME_DELTA);
    lastTime = now;

    // 暂停期间不推进逻辑、不渲染，也不累积时间
    if (paused) return;

    accumulator += delta;
    let catchUp = 0;
    while (accumulator >= STEP && catchUp < MAX_CATCHUP_STEPS) {
      update(STEP);
      accumulator -= STEP;
      catchUp += 1;
      steps += 1;
    }
    // 超过补帧上限的剩余时间直接丢弃，避免恢复后雪崩
    if (accumulator >= STEP) accumulator = 0;

    // delta 为 0 的首帧（启动/恢复）不计入 FPS，避免统计虚高
    if (delta > 0) {
      frames += 1;
      fpsTimer += delta;
      if (fpsTimer >= 0.5) {
        fps = Math.round(frames / fpsTimer);
        frames = 0;
        fpsTimer = 0;
      }
    }

    render(accumulator / STEP, fps);
    schedule();
  }

  return {
    start: function () {
      lastTime = 0;
      schedule();
    },
    pause: function () {
      paused = true;
      accumulator = 0;
      frames = 0;
      fpsTimer = 0;
      fps = 0;
    },
    resume: function () {
      paused = false;
      lastTime = 0;
      accumulator = 0;
      schedule();
    },
    isPaused: function () {
      return paused;
    },
    getSteps: function () {
      return steps;
    },
    getFps: function () {
      return fps;
    }
  };
}

module.exports = {
  createLoop: createLoop,
  STEP: STEP,
  MAX_CATCHUP_STEPS: MAX_CATCHUP_STEPS
};
