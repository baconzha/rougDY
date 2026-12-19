'use strict';

// CD-02 临时数值集中地：GD-02 的 data/ 表落地后整体迁到 data/player.js，
// 业务代码只读这里，不再各自出现数字

module.exports = {
  player: {
    radius: 20,
    moveSpeed: 220 // px/s，以 720 逻辑宽为基准
  },
  dash: {
    cooldown: 8, // s
    distance: 120, // px
    duration: 0.15, // s，冲刺位移时长
    invincible: 0.3 // s
  },
  joystick: {
    radius: 60,
    deadZone: 8
  },
  // 占位冲刺按钮几何：正式 UI 由 P2 的 ui/ 接管，这里只保证输入可命中
  dashButton: {
    x: 584,
    y: 1120,
    radius: 64
  }
};
