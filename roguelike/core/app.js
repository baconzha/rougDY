'use strict';

// 应用装配：画布、输入、世界与主循环；game.js 只负责创建和启动

const platform = require('../platform/tt');
const probe = require('./probe');
const screen = require('./screen');
const tuning = require('./tuning');
const createLoop = require('./loop').createLoop;
const createInput = require('./input').createInput;
const createPlayer = require('../entities/player').createPlayer;
const bootScene = require('./boot_scene');

function createApp() {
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

  return {
    start: function () {
      loop.start();
    },
    loop: loop
  };
}

module.exports = {
  createApp: createApp
};
