'use strict';

// 方案 A · 三分钟割草 —— 入口：只做装配与生命周期

const platform = require('./platform/tt');
const probe = require('./core/probe');
const screen = require('./core/screen');
const createLoop = require('./core/loop').createLoop;
const bootScene = require('./core/boot_scene');

const RG = probe.state;
const systemInfo = platform.getSystemInfo();
const canvas = platform.createCanvas();

canvas.width = systemInfo.windowWidth;
canvas.height = systemInfo.windowHeight;

const ctx = canvas.getContext('2d');
const viewport = screen.createViewport(canvas);

function update(step) {
  // 每个逻辑帧固定 1/60 秒，tick 是主循环是否在跑的唯一判据
  RG.tick += 1;
}

function render(alpha, fps) {
  RG.fps = fps;
  bootScene.render(ctx, viewport, RG, alpha);
}

const loop = createLoop({
  update: update,
  render: render,
  requestFrame: platform.requestFrame
});

platform.onHide(function () {
  if (loop.isPaused()) return;
  loop.pause();
  RG.paused = true;
  probe.mark('app_hide', { tick: RG.tick });
});

platform.onShow(function () {
  if (!loop.isPaused()) return;
  loop.resume();
  RG.paused = false;
  probe.mark('app_show', { tick: RG.tick });
});

RG.scene = 'boot';
probe.mark('boot', {
  screen: [systemInfo.windowWidth, systemInfo.windowHeight],
  canvas: [canvas.width, canvas.height],
  design: [viewport.width, viewport.height]
});

loop.start();
