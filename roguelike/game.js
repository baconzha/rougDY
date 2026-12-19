'use strict';

// 方案 A · 三分钟割草 —— 入口：只做装配与生命周期

const platform = require('./platform/tt');
const probe = require('./core/probe');
const screen = require('./core/screen');
const tuning = require('./core/tuning');
const createLoop = require('./core/loop').createLoop;
const createInput = require('./core/input').createInput;
const createPlayer = require('./entities/player').createPlayer;
const bootScene = require('./core/boot_scene');

const RG = probe.state;
const systemInfo = platform.getSystemInfo();
const canvas = platform.createCanvas();

canvas.width = systemInfo.windowWidth;
canvas.height = systemInfo.windowHeight;

const ctx = canvas.getContext('2d');
const viewport = screen.createViewport(canvas);
const player = createPlayer({ width: viewport.width, height: viewport.height });
const input = createInput({
  toLogical: function (clientX, clientY) {
    return screen.toLogical(viewport, clientX, clientY);
  },
  dashButton: tuning.dashButton
});
const world = { player: player.state, joystick: input.getJoystick() };

function syncProbe() {
  const state = player.state;
  RG.player.x = state.x;
  RG.player.y = state.y;
  RG.player.moveX = state.moveX;
  RG.player.moveY = state.moveY;
  RG.player.dashCd = state.dashCd;
  RG.player.invincible = state.invincible;
  RG.player.dashing = state.dashing;

  const joystick = input.getJoystick();
  RG.input.joystickActive = joystick.active;
  RG.input.dirX = joystick.dirX;
  RG.input.dirY = joystick.dirY;
  RG.input.strength = joystick.strength;
}

function update(step) {
  RG.tick += 1;
  const move = input.getMove();
  player.update(step, move.x, move.y, input.consumeDash());
  syncProbe();
}

function render(alpha, fps) {
  RG.fps = fps;
  bootScene.render(ctx, viewport, RG, world, alpha);
}

const loop = createLoop({
  update: update,
  render: render,
  requestFrame: platform.requestFrame
});

platform.onTouchStart(input.handleTouchStart);
platform.onTouchMove(input.handleTouchMove);
platform.onTouchEnd(input.handleTouchEnd);
platform.onTouchCancel(input.handleTouchEnd);
platform.onKeyDown(input.handleKeyDown);
platform.onKeyUp(input.handleKeyUp);

platform.onHide(function () {
  if (loop.isPaused()) return;
  input.reset(); // 切后台取消所有触摸，回来角色不会自己走
  loop.pause();
  RG.paused = true;
  syncProbe();
  probe.mark('app_hide', { tick: RG.tick });
});

platform.onShow(function () {
  if (!loop.isPaused()) return;
  loop.resume();
  RG.paused = false;
  probe.mark('app_show', { tick: RG.tick });
});

RG.scene = 'boot';
syncProbe();
probe.mark('boot', {
  screen: [systemInfo.windowWidth, systemInfo.windowHeight],
  canvas: [canvas.width, canvas.height],
  design: [viewport.width, viewport.height]
});

loop.start();
